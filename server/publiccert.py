"""
A certificate every phone already trusts, so nothing has to be installed on them: a free name at
DuckDNS (<name>.duckdns.org) that points at this server's address on the home network, and a
Let's Encrypt certificate for that name. Let's Encrypt checks a DNS TXT record (ACME DNS-01,
RFC 8555), which DuckDNS sets for us: no port is opened on the router and the app stays reachable
only inside the home network.

    <data dir>/acme/config.json   {"domain": "babycare-silva", "token": "...", "agreed": true}
    <data dir>/acme/account.key   the ACME account key (P-256), made once
    <data dir>/acme/cert.pem      the certificate chain for <domain>.duckdns.org (90 days,
    <data dir>/acme/cert.key      renewed 30 days before the end)

The DuckDNS token is a password: it is kept in config.json only and never printed.
Some routers refuse public names that point at a home address ("DNS rebind protection"); then
the name does not open on the phones and the router setting has to allow duckdns.org.

Needs the "cryptography" package and internet access from the server.
"""

import base64
import datetime
import hashlib
import json
import os
import re
import socket
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

LETSENCRYPT = 'https://acme-v02.api.letsencrypt.org/directory'
LETSENCRYPT_STAGING = 'https://acme-staging-v02.api.letsencrypt.org/directory'
TERMS_URL = 'https://letsencrypt.org/repository/'
DUCKDNS_UPDATE = 'https://www.duckdns.org/update'
DOMAIN_SUFFIX = '.duckdns.org'
RENEW_DAYS = 30
IP_CHECK_S = 600
RETRY_S = 3600
# Time for the TXT record to reach DuckDNS's name servers before Let's Encrypt looks
TXT_WAIT_S = 60
POLL_S = 3
POLL_TIMEOUT_S = 180
USER_AGENT = 'babycare-acme/1.0'


class AcmeError(Exception):
    pass


def b64u(data):
    return base64.urlsafe_b64encode(data).rstrip(b'=').decode('ascii')


def clean_domain(text):
    """'Babycare-Silva', 'babycare-silva.duckdns.org' or 'https://…' -> 'babycare-silva' (or '')."""
    name = str(text or '').strip().lower()
    name = re.sub(r'^https?://', '', name).split('/')[0]
    if name.endswith(DOMAIN_SUFFIX):
        name = name[:-len(DOMAIN_SUFFIX)]
    return name if re.fullmatch(r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?', name) else ''


def _folder(data):
    return os.path.join(os.path.abspath(data), 'acme')


def _write(path, data, private=True):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    temp = path + '.tmp'
    fd = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600 if private else 0o644)
    with os.fdopen(fd, 'wb') as out:
        out.write(data)
    os.replace(temp, path)


def load_config(data):
    try:
        with open(os.path.join(_folder(data), 'config.json'), encoding='utf-8') as source:
            config = json.load(source)
    except (OSError, ValueError):
        return None
    if not isinstance(config, dict) or not clean_domain(config.get('domain')) or not config.get('token'):
        return None
    config['domain'] = clean_domain(config['domain'])
    return config


def save_config(data, domain, token, agreed):
    domain = clean_domain(domain)
    token = str(token or '').strip()
    if not domain:
        raise ValueError('DuckDNS name: letters, digits and "-" only (e.g. babycare-silva)')
    if not re.fullmatch(r'[0-9a-fA-F-]{20,64}', token):
        raise ValueError('DuckDNS token: the long code shown at the top of duckdns.org after signing in')
    old = load_config(data) or {}
    config = {'domain': domain, 'token': token, 'agreed': bool(agreed or (old.get('agreed') and old.get('domain') == domain))}
    _write(os.path.join(_folder(data), 'config.json'), json.dumps(config, indent=1).encode('utf-8'))
    return config


def remove_config(data):
    try:
        os.remove(os.path.join(_folder(data), 'config.json'))
    except OSError:
        pass


# ---------------------------------------------------------------- ACME (RFC 8555)

class Acme:
    """The few ACME steps needed for one DNS-01 certificate, signed with an ES256 account key."""

    def __init__(self, directory_url, account_key):
        self.directory_url = directory_url
        self.key = account_key
        self.directory = None
        self.nonce = None
        self.kid = None
        numbers = account_key.public_key().public_numbers()
        self.jwk = {'crv': 'P-256', 'kty': 'EC', 'x': b64u(numbers.x.to_bytes(32, 'big')),
                    'y': b64u(numbers.y.to_bytes(32, 'big'))}
        # RFC 7638: the required members in lexicographic order, no spaces
        canonical = json.dumps(self.jwk, sort_keys=True, separators=(',', ':')).encode('utf-8')
        self.thumbprint = b64u(hashlib.sha256(canonical).digest())

    @staticmethod
    def _http(url, method='GET', body=None, headers=None):
        request = urllib.request.Request(url, data=body, method=method, headers=dict(headers or {}, **{'User-Agent': USER_AGENT}))
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                return response.status, response.headers, response.read()
        except urllib.error.HTTPError as error:
            return error.code, error.headers, error.read()

    def _sign(self, url, payload):
        from cryptography.hazmat.primitives import hashes
        from cryptography.hazmat.primitives.asymmetric import ec
        from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature

        protected = {'alg': 'ES256', 'nonce': self.nonce, 'url': url}
        if self.kid:
            protected['kid'] = self.kid
        else:
            protected['jwk'] = self.jwk
        protected64 = b64u(json.dumps(protected, separators=(',', ':')).encode('utf-8'))
        # None = POST-as-GET (empty payload)
        payload64 = '' if payload is None else b64u(json.dumps(payload, separators=(',', ':')).encode('utf-8'))
        r, s = decode_dss_signature(self.key.sign((protected64 + '.' + payload64).encode('ascii'), ec.ECDSA(hashes.SHA256())))
        return json.dumps({'protected': protected64, 'payload': payload64,
                           'signature': b64u(r.to_bytes(32, 'big') + s.to_bytes(32, 'big'))}).encode('utf-8')

    def _new_nonce(self):
        status, headers, _ = self._http(self.directory['newNonce'], 'HEAD')
        self.nonce = headers.get('Replay-Nonce')
        if not self.nonce:
            raise AcmeError('no nonce (HTTP %s)' % status)

    def post(self, url, payload, accept=None):
        """Signed POST; returns (status, headers, body bytes). Retries once on badNonce."""
        for attempt in range(2):
            if not self.nonce:
                self._new_nonce()
            headers = {'Content-Type': 'application/jose+json'}
            if accept:
                headers['Accept'] = accept
            status, response_headers, body = self._http(url, 'POST', self._sign(url, payload), headers)
            self.nonce = response_headers.get('Replay-Nonce')
            if status < 400:
                return status, response_headers, body
            problem = {}
            try:
                problem = json.loads(body.decode('utf-8'))
            except ValueError:
                pass
            if problem.get('type', '').endswith(':badNonce') and attempt == 0:
                continue
            raise AcmeError('%s %s' % (status, problem.get('detail') or problem.get('type') or body[:200]))
        raise AcmeError('bad nonce')

    def post_json(self, url, payload):
        status, headers, body = self.post(url, payload)
        return status, headers, (json.loads(body.decode('utf-8')) if body else {})

    def start(self):
        status, _, body = self._http(self.directory_url)
        if status != 200:
            raise AcmeError('directory: HTTP %s' % status)
        self.directory = json.loads(body.decode('utf-8'))
        # Agreeing to the subscriber agreement was asked to the person (--accept-letsencrypt-terms).
        # No e-mail is sent: Let's Encrypt does not need one.
        _, headers, _ = self.post_json(self.directory['newAccount'], {'termsOfServiceAgreed': True})
        self.kid = headers.get('Location')
        if not self.kid:
            raise AcmeError('no account')

    def poll(self, url, done=('valid',), failed=('invalid',)):
        end = time.time() + POLL_TIMEOUT_S
        while True:
            _, headers, value = self.post_json(url, None)
            status = value.get('status')
            if status in done:
                return value
            if status in failed:
                raise AcmeError('%s: %s' % (status, json.dumps(value)[:400]))
            if time.time() > end:
                raise AcmeError('timeout waiting for %s (%s)' % (url, status))
            time.sleep(POLL_S)


# ---------------------------------------------------------------- DuckDNS + certificate

class PublicCert:
    """Keeps <domain>.duckdns.org pointing at this server and its certificate valid."""

    def __init__(self, data, address_fn, staging=False, on_cert=None, log=print):
        self.data = data
        self.folder = _folder(data)
        self.config = load_config(data)
        if self.config is None:
            raise ValueError('no DuckDNS settings')
        self.hostname = self.config['domain'] + DOMAIN_SUFFIX
        self.address_fn = address_fn
        self.directory_url = LETSENCRYPT_STAGING if staging else LETSENCRYPT
        self.on_cert = on_cert
        self.log = log
        self.cert_path = os.path.join(self.folder, 'cert.pem')
        self.key_path = os.path.join(self.folder, 'cert.key')
        self.last_ip = ''
        self.next_try = 0
        self.state = ''
        self.duckdns_url = DUCKDNS_UPDATE

    # ---- DuckDNS

    def _duckdns(self, **params):
        query = urllib.parse.urlencode(dict(params, domains=self.config['domain'], token=self.config['token']))
        request = urllib.request.Request(self.duckdns_url + '?' + query, headers={'User-Agent': USER_AGENT})
        try:
            with urllib.request.urlopen(request, timeout=20) as response:
                answer = response.read(200).decode('utf-8', 'replace').strip()
        except (urllib.error.URLError, OSError) as error:
            # The error text never holds the address with the token
            raise AcmeError('DuckDNS not reachable (%s)' % getattr(error, 'reason', error))
        if not answer.startswith('OK'):
            raise AcmeError('DuckDNS refused: wrong name or token')

    def update_ip(self):
        addresses = self.address_fn()
        address = addresses[0] if addresses else ''
        if not address or address == self.last_ip:
            return False
        self._duckdns(ip=address)
        self.last_ip = address
        self.log('  DuckDNS: %s -> %s' % (self.hostname, address))
        return True

    # ---- certificate

    def days_left(self):
        from cryptography import x509
        try:
            with open(self.cert_path, 'rb') as source:
                cert = x509.load_pem_x509_certificate(source.read())
        except (OSError, ValueError):
            return -1
        try:
            end = cert.not_valid_after_utc
        except AttributeError:  # cryptography < 42
            end = cert.not_valid_after.replace(tzinfo=datetime.timezone.utc)
        if self.hostname not in str(cert.subject) and not self._names(cert).count(self.hostname):
            return -1
        return (end - datetime.datetime.now(datetime.timezone.utc)).total_seconds() / 86400

    @staticmethod
    def _names(cert):
        from cryptography import x509
        try:
            return cert.extensions.get_extension_for_class(x509.SubjectAlternativeName).value.get_values_for_type(x509.DNSName)
        except x509.ExtensionNotFound:
            return []

    def have_cert(self):
        return self.days_left() > 0

    def _account_key(self):
        from cryptography.hazmat.primitives import serialization
        from cryptography.hazmat.primitives.asymmetric import ec
        path = os.path.join(self.folder, 'account.key')
        if os.path.isfile(path):
            with open(path, 'rb') as source:
                return serialization.load_pem_private_key(source.read(), password=None)
        key = ec.generate_private_key(ec.SECP256R1())
        _write(path, key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                                       serialization.NoEncryption()))
        return key

    def obtain(self):
        """Asks Let's Encrypt for a certificate (about a minute). Raises AcmeError on failure."""
        from cryptography import x509
        from cryptography.hazmat.primitives import hashes, serialization
        from cryptography.hazmat.primitives.asymmetric import ec
        from cryptography.x509.oid import NameOID

        if not self.config.get('agreed'):
            raise AcmeError('the Let\'s Encrypt subscriber agreement (%s) was not accepted: '
                            'start once with --accept-letsencrypt-terms' % TERMS_URL)
        acme = Acme(self.directory_url, self._account_key())
        acme.start()
        _, headers, order = acme.post_json(acme.directory['newOrder'],
                                           {'identifiers': [{'type': 'dns', 'value': self.hostname}]})
        order_url = headers.get('Location')
        try:
            for authz_url in order.get('authorizations', []):
                _, _, authz = acme.post_json(authz_url, None)
                if authz.get('status') == 'valid':
                    continue
                challenge = next((c for c in authz.get('challenges', []) if c.get('type') == 'dns-01'), None)
                if challenge is None:
                    raise AcmeError('no dns-01 challenge offered')
                key_authorization = challenge['token'] + '.' + acme.thumbprint
                self._duckdns(txt=b64u(hashlib.sha256(key_authorization.encode('ascii')).digest()), verbose='true')
                time.sleep(TXT_WAIT_S)
                acme.post_json(challenge['url'], {})
                acme.poll(authz_url)

            key = ec.generate_private_key(ec.SECP256R1())
            csr = (x509.CertificateSigningRequestBuilder()
                   .subject_name(x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, self.hostname)]))
                   .add_extension(x509.SubjectAlternativeName([x509.DNSName(self.hostname)]), critical=False)
                   .sign(key, hashes.SHA256()))
            acme.poll(order_url, done=('ready', 'valid'))
            acme.post_json(order['finalize'], {'csr': b64u(csr.public_bytes(serialization.Encoding.DER))})
            order = acme.poll(order_url)
            _, _, chain = acme.post(order['certificate'], None, accept='application/pem-certificate-chain')
            if b'BEGIN CERTIFICATE' not in chain:
                raise AcmeError('no certificate in the answer')
        finally:
            try:
                self._duckdns(txt='removed', clear='true')
            except AcmeError:
                pass

        _write(self.key_path, key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                                                serialization.NoEncryption()))
        _write(self.cert_path, chain, private=False)

    # ---- the loop

    def check(self):
        """One round: the address, then the certificate when missing or near its end."""
        try:
            self.update_ip()
        except AcmeError as error:
            self.state = str(error)
            self.log('  DuckDNS: %s' % error)
        if self.days_left() > RENEW_DAYS or time.time() < self.next_try:
            return
        self.log('  Certificate: asking Let\'s Encrypt for %s (about a minute)...' % self.hostname)
        try:
            self.obtain()
        except (AcmeError, OSError, ValueError, KeyError) as error:
            self.state = str(error)
            self.next_try = time.time() + RETRY_S
            self.log('  Certificate: failed (%s); trying again in an hour.' % error)
            return
        self.state = 'ok'
        self.log('  Certificate: ready for https://%s' % self.hostname)
        if self.on_cert is not None:
            self.on_cert(self.cert_path, self.key_path)

    def rebind_check(self):
        """True when this computer resolves the name to the home address (router allows it)."""
        try:
            found = {info[4][0] for info in socket.getaddrinfo(self.hostname, None, socket.AF_INET)}
        except OSError:
            return False
        return self.last_ip in found if self.last_ip else bool(found)

    def start(self):
        def loop():
            while True:
                try:
                    self.check()
                except Exception as error:  # Never let the thread die
                    self.log('  Certificate error: %r' % (error,))
                time.sleep(IP_CHECK_S)

        threading.Thread(target=loop, daemon=True, name='publiccert').start()
