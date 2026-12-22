"""
A small certificate authority for the home network, so the app can be served over
HTTPS as https://babycare.local. Browsers only allow the Screen Wake Lock (keep the
screen on), service workers and other features on secure pages.

    <data dir>/tls/ca.crt       the authority: installed and trusted once on each phone
    <data dir>/tls/ca.key       its private key, never served
    <data dir>/tls/server.crt   the server certificate, renewed automatically
    <data dir>/tls/server.key

Rules phones enforce: the CA has basicConstraints CA:TRUE; the server certificate
names the host in subjectAltName (DNS babycare.local and the IP addresses), has
extendedKeyUsage serverAuth and lasts at most 825 days (iOS). 397 days are used.

Needs the "cryptography" package (pip install cryptography, or apt install
python3-cryptography). Without it the server runs on HTTP only.
"""

import datetime
import ipaddress
import os

CA_NAME = 'Baby Feed Care local CA'
CA_DAYS = 3650
SERVER_DAYS = 397
RENEW_DAYS = 30


def available():
    try:
        import cryptography  # noqa: F401
    except ImportError:
        return False
    return True


def _write(path, data, private):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    flags = os.O_WRONLY | os.O_CREAT | os.O_TRUNC
    fd = os.open(path, flags, 0o600 if private else 0o644)
    with os.fdopen(fd, 'wb') as out:
        out.write(data)


def _now():
    return datetime.datetime.now(datetime.timezone.utc)


def _load_or_create_ca(folder):
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.x509.oid import NameOID

    cert_path = os.path.join(folder, 'ca.crt')
    key_path = os.path.join(folder, 'ca.key')
    if os.path.isfile(cert_path) and os.path.isfile(key_path):
        with open(key_path, 'rb') as source:
            key = serialization.load_pem_private_key(source.read(), password=None)
        with open(cert_path, 'rb') as source:
            cert = x509.load_pem_x509_certificate(source.read())
        return key, cert, False

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, CA_NAME),
                      x509.NameAttribute(NameOID.ORGANIZATION_NAME, 'Baby Feed Care')])
    now = _now()
    cert = (x509.CertificateBuilder()
            .subject_name(name).issuer_name(name)
            .public_key(key.public_key())
            .serial_number(x509.random_serial_number())
            .not_valid_before(now - datetime.timedelta(days=1))
            .not_valid_after(now + datetime.timedelta(days=CA_DAYS))
            .add_extension(x509.BasicConstraints(ca=True, path_length=0), critical=True)
            .add_extension(x509.KeyUsage(digital_signature=True, key_cert_sign=True, crl_sign=True,
                                         content_commitment=False, key_encipherment=False,
                                         data_encipherment=False, key_agreement=False,
                                         encipher_only=False, decipher_only=False), critical=True)
            .add_extension(x509.SubjectKeyIdentifier.from_public_key(key.public_key()), critical=False)
            .sign(key, hashes.SHA256()))
    _write(key_path, key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                                       serialization.NoEncryption()), True)
    _write(cert_path, cert.public_bytes(serialization.Encoding.PEM), False)
    return key, cert, True


def _server_names_ok(path, names, addresses):
    """True when the existing server certificate covers these names and is not about to expire."""
    from cryptography import x509

    try:
        with open(path, 'rb') as source:
            cert = x509.load_pem_x509_certificate(source.read())
        alt = cert.extensions.get_extension_for_class(x509.SubjectAlternativeName).value
    except (OSError, ValueError, x509.ExtensionNotFound):
        return False
    have_names = set(alt.get_values_for_type(x509.DNSName))
    have_ips = {str(ip) for ip in alt.get_values_for_type(x509.IPAddress)}
    left = cert.not_valid_after_utc - _now()
    return set(names) <= have_names and set(addresses) <= have_ips and left.days > RENEW_DAYS


def ensure(data_dir, names, addresses):
    """Creates or renews the files; returns (server.crt, server.key, ca.crt, notes)."""
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID

    folder = os.path.join(os.path.abspath(data_dir), 'tls')
    ca_key, ca_cert, ca_new = _load_or_create_ca(folder)
    cert_path = os.path.join(folder, 'server.crt')
    key_path = os.path.join(folder, 'server.key')
    notes = []
    if ca_new:
        notes.append('new certificate authority: install ca.crt on each phone')

    if ca_new or not os.path.isfile(key_path) or not _server_names_ok(cert_path, names, addresses):
        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        now = _now()
        alt = [x509.DNSName(name) for name in names]
        alt += [x509.IPAddress(ipaddress.ip_address(address)) for address in addresses]
        cert = (x509.CertificateBuilder()
                .subject_name(x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, names[0])]))
                .issuer_name(ca_cert.subject)
                .public_key(key.public_key())
                .serial_number(x509.random_serial_number())
                .not_valid_before(now - datetime.timedelta(days=1))
                .not_valid_after(now + datetime.timedelta(days=SERVER_DAYS))
                .add_extension(x509.SubjectAlternativeName(alt), critical=False)
                .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
                .add_extension(x509.KeyUsage(digital_signature=True, key_encipherment=True,
                                             content_commitment=False, data_encipherment=False,
                                             key_agreement=False, key_cert_sign=False, crl_sign=False,
                                             encipher_only=False, decipher_only=False), critical=True)
                .add_extension(x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH]), critical=False)
                .add_extension(x509.AuthorityKeyIdentifier.from_issuer_public_key(ca_key.public_key()), critical=False)
                .sign(ca_key, hashes.SHA256()))
        _write(key_path, key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                                           serialization.NoEncryption()), True)
        # The chain: server first, then the authority
        _write(cert_path, cert.public_bytes(serialization.Encoding.PEM) + ca_cert.public_bytes(serialization.Encoding.PEM), False)
        notes.append('server certificate for %s' % ', '.join(list(names) + list(addresses)))

    return cert_path, key_path, os.path.join(folder, 'ca.crt'), notes
