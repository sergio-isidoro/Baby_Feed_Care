"""
Notifications on the phone's notification bar when the app is closed or the screen is locked
(Web Push, RFC 8030 / 8291 / 8292). A page in the background is frozen by the phone, so only the
server can deliver "time to switch" or "time to feed" on time: the app sends the moments here,
and a thread sends the encrypted push to the phone's push service (Google, Apple, Mozilla) then.

    <data dir>/push/vapid.pem      this server's VAPID key (P-256), made once
    <data dir>/push/state.json     {"subs": {user: [subscription...]}, "events": {user: {id: event}}}

Needs the "cryptography" package (like https) and internet access from the server. On iPhone,
Web Push works only for a page added to the Home Screen (iOS 16.4+), and only on https.
"""

import base64
import json
import os
import struct
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

from accounts import ApiError, _read_json, _write_json

SUBS_PER_USER = 10
EVENTS_PER_USER = 12
TEXT_MAX = 200
CHECK_EVERY_S = 5
PUSH_TTL_S = 3600
# Who to contact about this sender (RFC 8292 "sub"): the push services want a mailto: or https:
# address. Nothing personal by default; --push-contact changes it.
DEFAULT_CONTACT = 'mailto:babycare@example.com'


def available():
    try:
        import cryptography  # noqa: F401
    except ImportError:
        return False
    return True


def b64u(data):
    return base64.urlsafe_b64encode(data).rstrip(b'=').decode('ascii')


def b64u_decode(text):
    text = str(text)
    return base64.urlsafe_b64decode(text + '=' * (-len(text) % 4))


def _hkdf(salt, ikm, info, length):
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.kdf.hkdf import HKDF
    return HKDF(algorithm=hashes.SHA256(), length=length, salt=salt, info=info).derive(ikm)


def encrypt(payload, p256dh, auth):
    """aes128gcm content coding for Web Push (RFC 8291): one record, no padding."""
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM

    ua_public = b64u_decode(p256dh)
    auth_secret = b64u_decode(auth)
    if len(ua_public) != 65 or len(auth_secret) < 16:
        raise ValueError('bad subscription keys')

    ua_key = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), ua_public)
    as_private = ec.generate_private_key(ec.SECP256R1())
    as_public = as_private.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    shared = as_private.exchange(ec.ECDH(), ua_key)

    ikm = _hkdf(auth_secret, shared, b'WebPush: info\x00' + ua_public + as_public, 32)
    salt = os.urandom(16)
    cek = _hkdf(salt, ikm, b'Content-Encoding: aes128gcm\x00', 16)
    nonce = _hkdf(salt, ikm, b'Content-Encoding: nonce\x00', 12)
    # 0x02: the last (and only) record
    ciphertext = AESGCM(cek).encrypt(nonce, payload + b'\x02', None)
    header = salt + struct.pack('>I', 4096) + bytes([len(as_public)]) + as_public
    return header + ciphertext


class Push:
    def __init__(self, folder, contact=DEFAULT_CONTACT):
        from cryptography.hazmat.primitives import serialization
        from cryptography.hazmat.primitives.asymmetric import ec

        self.folder = os.path.join(os.path.abspath(folder), 'push')
        os.makedirs(self.folder, exist_ok=True)
        self.state_path = os.path.join(self.folder, 'state.json')
        self.lock = threading.Lock()
        self.contact = contact or DEFAULT_CONTACT
        key_path = os.path.join(self.folder, 'vapid.pem')
        if os.path.isfile(key_path):
            with open(key_path, 'rb') as source:
                self.key = serialization.load_pem_private_key(source.read(), password=None)
        else:
            self.key = ec.generate_private_key(ec.SECP256R1())
            fd = os.open(key_path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
            with os.fdopen(fd, 'wb') as out:
                out.write(self.key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                                                 serialization.NoEncryption()))
        self.public_key = b64u(self.key.public_key().public_bytes(serialization.Encoding.X962,
                                                                  serialization.PublicFormat.UncompressedPoint))

    # ---- storage

    def _state(self):
        state = _read_json(self.state_path, {})
        state.setdefault('subs', {})
        state.setdefault('events', {})
        return state

    # ---- API (the user is already checked by the caller)

    def subscribe(self, user, subscription):
        if not isinstance(subscription, dict):
            raise ApiError(400, 'bad_subscription')
        endpoint = str(subscription.get('endpoint') or '')
        keys = subscription.get('keys') or {}
        if not endpoint.startswith('https://') or len(endpoint) > 1000 or not keys.get('p256dh') or not keys.get('auth'):
            raise ApiError(400, 'bad_subscription')
        try:
            if len(b64u_decode(keys['p256dh'])) != 65:
                raise ValueError
        except (ValueError, TypeError):
            raise ApiError(400, 'bad_subscription')
        with self.lock:
            state = self._state()
            # A phone belongs to one account: the last one that signed in on it
            for other in state['subs']:
                state['subs'][other] = [s for s in state['subs'][other] if s['endpoint'] != endpoint]
            subs = state['subs'].get(user, [])
            subs.append({'endpoint': endpoint, 'keys': {'p256dh': str(keys['p256dh']), 'auth': str(keys['auth'])},
                         'added': int(time.time() * 1000)})
            state['subs'][user] = subs[-SUBS_PER_USER:]
            _write_json(self.state_path, state)
        return {}

    def unsubscribe(self, user, endpoint):
        with self.lock:
            state = self._state()
            state['subs'][user] = [s for s in state['subs'].get(user, []) if s['endpoint'] != str(endpoint or '')]
            _write_json(self.state_path, state)
        return {}

    def schedule(self, user, events):
        """Sets or clears the account's upcoming notifications: [{id, at (ms), title, body, silent}]."""
        if not isinstance(events, list):
            raise ApiError(400, 'bad_events')
        with self.lock:
            state = self._state()
            mine = state['events'].get(user, {})
            for event in events[:EVENTS_PER_USER]:
                if not isinstance(event, dict):
                    continue
                event_id = str(event.get('id') or '')[:64]
                if not event_id:
                    continue
                at = event.get('at')
                if not isinstance(at, (int, float)) or at <= 0:
                    mine.pop(event_id, None)
                    continue
                mine[event_id] = {'at': int(at), 'title': str(event.get('title') or '')[:TEXT_MAX],
                                  'body': str(event.get('body') or '')[:TEXT_MAX], 'silent': bool(event.get('silent'))}
            # Keep the soonest ones only
            state['events'][user] = dict(sorted(mine.items(), key=lambda item: item[1]['at'])[:EVENTS_PER_USER])
            _write_json(self.state_path, state)
        return {}

    # ---- sending

    def _vapid_header(self, endpoint):
        from cryptography.hazmat.primitives import hashes
        from cryptography.hazmat.primitives.asymmetric import ec
        from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature

        parts = urllib.parse.urlsplit(endpoint)
        claims = {'aud': '%s://%s' % (parts.scheme, parts.netloc), 'exp': int(time.time()) + 12 * 3600, 'sub': self.contact}
        signing_input = b64u(json.dumps({'typ': 'JWT', 'alg': 'ES256'}, separators=(',', ':')).encode()) + '.' + \
            b64u(json.dumps(claims, separators=(',', ':')).encode())
        der = self.key.sign(signing_input.encode('ascii'), ec.ECDSA(hashes.SHA256()))
        r, s = decode_dss_signature(der)
        signature = r.to_bytes(32, 'big') + s.to_bytes(32, 'big')
        return 'vapid t=%s.%s, k=%s' % (signing_input, b64u(signature), self.public_key)

    def send(self, subscription, payload):
        """Returns the push service's HTTP status (201 = accepted), or 0 when it could not be reached."""
        body = encrypt(json.dumps(payload).encode('utf-8'), subscription['keys']['p256dh'], subscription['keys']['auth'])
        request = urllib.request.Request(subscription['endpoint'], data=body, method='POST', headers={
            'Authorization': self._vapid_header(subscription['endpoint']),
            'Content-Encoding': 'aes128gcm',
            'Content-Type': 'application/octet-stream',
            'TTL': str(PUSH_TTL_S),
            'Urgency': 'high',
        })
        try:
            with urllib.request.urlopen(request, timeout=10) as response:
                return response.status
        except urllib.error.HTTPError as error:
            return error.code
        except (urllib.error.URLError, OSError):
            return 0

    def run_due(self, now_ms=None):
        """Sends every event whose time has come; called by the thread. Returns how many were sent."""
        now_ms = now_ms or int(time.time() * 1000)
        with self.lock:
            state = self._state()
            due = []
            for user, events in state['events'].items():
                for event_id, event in list(events.items()):
                    if event['at'] <= now_ms:
                        due.append((user, event_id, event))
                        del events[event_id]
            if due:
                _write_json(self.state_path, state)
            subs = {user: list(state['subs'].get(user, [])) for user, _, _ in due}

        gone = []
        retry = []
        sent = 0
        for user, event_id, event in due:
            # Late by more than an hour (server was off): not worth waking anyone for
            if now_ms - event['at'] > PUSH_TTL_S * 1000:
                continue
            payload = {'title': event['title'], 'body': event['body'], 'tag': event_id.split(':')[0], 'silent': event['silent']}
            statuses = []
            for subscription in subs.get(user, []):
                status = self.send(subscription, payload)
                statuses.append(status)
                if status in (404, 410):
                    gone.append((user, subscription['endpoint']))
                elif 200 <= status < 300:
                    sent += 1
                else:
                    print('push: %s answered %s' % (urllib.parse.urlsplit(subscription['endpoint']).netloc, status or 'nothing (no internet?)'))
            # No push service answered (no internet): try again at the next check
            if statuses and not any(statuses):
                retry.append((user, event_id, event))
        for user, endpoint in gone:
            self.unsubscribe(user, endpoint)
        if retry:
            with self.lock:
                state = self._state()
                for user, event_id, event in retry:
                    # Unless the app has set it again meanwhile
                    state['events'].setdefault(user, {}).setdefault(event_id, event)
                _write_json(self.state_path, state)
        return sent

    def start(self):
        def loop():
            while True:
                try:
                    self.run_due()
                except Exception as error:  # Never let the thread die
                    print('push error: %r' % (error,))
                time.sleep(CHECK_EVERY_S)

        threading.Thread(target=loop, daemon=True, name='push').start()
