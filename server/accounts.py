"""
Accounts and per-account data for Baby Feed Care, kept as JSON files on the server.

    <data dir>/users.json         {"name": {"salt", "hash", "iterations", "created"}}
    <data dir>/sessions.json      {"sha256(token)": {"user", "created", "seen"}}
    <data dir>/data/<id>.json     {"rev": n, "updated": ms, "data": {...}}
    <data dir>/files/<id>/<name>  files the app sends (diary photos), raw bytes
                                  (<id> = the first 32 hex of sha256(user name), as for data)

The app owns the meaning of "data" (feeds, naps, day counters, baby details) and
merges it itself; the server only stores it and refuses an upload made from an
older revision (HTTP 409), so two phones never overwrite each other.

Passwords are hashed with PBKDF2-SHA256. Session tokens are random and stored
hashed. Only the standard library is used.
"""

import hashlib
import hmac
import json
import os
import queue
import re
import secrets
import tempfile
import threading
import time

PBKDF2_ITERATIONS = 240_000
NAME_RE = re.compile(r'^[a-z0-9._-]{3,32}$')
PASSWORD_MIN = 6
PASSWORD_MAX = 128
# The full history of a baby (or twins) with small diary photos
DATA_MAX_BYTES = 4_000_000
SESSION_DAYS = 365
# Files from the app (diary photos): a plain name, at most this size each
FILE_MAX_BYTES = 20_000_000
FILE_NAME_RE = re.compile(r'^[A-Za-z0-9_-][A-Za-z0-9._-]{0,119}$')
FILE_TYPES = {'.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
              '.pdf': 'application/pdf', '.zip': 'application/zip'}
# Failed logins per address: at most FAIL_LIMIT within FAIL_WINDOW_S
FAIL_LIMIT = 8
FAIL_WINDOW_S = 300
# Recovery codes: 12 letters/digits without look-alikes (no 0/O, 1/I), shown as XXXX-XXXX-XXXX
RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
RECOVERY_LENGTH = 12


class ApiError(Exception):
    def __init__(self, status, code):
        super().__init__(code)
        self.status = status
        self.code = code


def _now_ms():
    return int(time.time() * 1000)


def _write_json(path, value):
    """Writes through a temporary file, so a power cut never leaves half a file."""
    folder = os.path.dirname(path)
    os.makedirs(folder, exist_ok=True)
    fd, temp = tempfile.mkstemp(dir=folder, prefix='.tmp-', suffix='.json')
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as out:
            json.dump(value, out, ensure_ascii=False, separators=(',', ':'))
            out.flush()
            os.fsync(out.fileno())
        os.replace(temp, path)
    except BaseException:
        try:
            os.unlink(temp)
        except OSError:
            pass
        raise


def _write_bytes(path, body):
    """The same temporary-file dance for a binary file."""
    folder = os.path.dirname(path)
    os.makedirs(folder, exist_ok=True)
    fd, temp = tempfile.mkstemp(dir=folder, prefix='.tmp-')
    try:
        with os.fdopen(fd, 'wb') as out:
            out.write(body)
            out.flush()
            os.fsync(out.fileno())
        os.replace(temp, path)
    except BaseException:
        try:
            os.unlink(temp)
        except OSError:
            pass
        raise


def file_type(name):
    """The Content-Type of a stored file, from its name."""
    return FILE_TYPES.get(os.path.splitext(name)[1].lower(), 'application/octet-stream')


def _read_json(path, default):
    try:
        with open(path, encoding='utf-8') as source:
            return json.load(source)
    except FileNotFoundError:
        return default


def _hash_password(password, salt, iterations):
    return hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), bytes.fromhex(salt), iterations).hex()


def _new_recovery_code():
    raw = ''.join(secrets.choice(RECOVERY_ALPHABET) for _ in range(RECOVERY_LENGTH))
    return '-'.join(raw[i:i + 4] for i in range(0, RECOVERY_LENGTH, 4))


def _clean_code(code):
    return ''.join(ch for ch in str(code or '').upper() if ch.isalnum())


def _secret_record(text):
    salt = secrets.token_hex(16)
    return {'salt': salt, 'hash': _hash_password(text, salt, PBKDF2_ITERATIONS), 'iterations': PBKDF2_ITERATIONS}


def _token_key(token):
    return hashlib.sha256(token.encode('utf-8')).hexdigest()


class Accounts:
    def __init__(self, folder):
        self.folder = os.path.abspath(folder)
        self.lock = threading.Lock()
        self.failures = {}
        self.live = {}
        self.subscribers = {}
        os.makedirs(os.path.join(self.folder, 'data'), exist_ok=True)
        self.users_path = os.path.join(self.folder, 'users.json')
        self.sessions_path = os.path.join(self.folder, 'sessions.json')

    # ---- helpers

    def _users(self):
        return _read_json(self.users_path, {})

    def _sessions(self):
        return _read_json(self.sessions_path, {})

    @staticmethod
    def _user_id(name):
        # File and folder names never contain the user's text directly
        return hashlib.sha256(name.encode('utf-8')).hexdigest()[:32]

    def _data_path(self, name):
        return os.path.join(self.folder, 'data', self._user_id(name) + '.json')

    def _file_path(self, name, file_name):
        file_name = str(file_name or '')
        if not FILE_NAME_RE.match(file_name) or file_name.startswith('.tmp-'):
            raise ApiError(400, 'bad_name')
        return os.path.join(self.folder, 'files', self._user_id(name), file_name)

    def _check_rate(self, address):
        now = time.time()
        recent = [t for t in self.failures.get(address, []) if now - t < FAIL_WINDOW_S]
        self.failures[address] = recent
        if len(recent) >= FAIL_LIMIT:
            raise ApiError(429, 'too_many_attempts')

    def _fail(self, address):
        self.failures.setdefault(address, []).append(time.time())

    def _new_session(self, name):
        token = secrets.token_urlsafe(32)
        sessions = self._sessions()
        now = _now_ms()
        # Drop sessions that were not used for a year
        limit = now - SESSION_DAYS * 86_400_000
        sessions = {key: value for key, value in sessions.items() if value.get('seen', 0) > limit}
        sessions[_token_key(token)] = {'user': name, 'created': now, 'seen': now}
        _write_json(self.sessions_path, sessions)
        return token

    @staticmethod
    def _clean_name(name):
        name = str(name or '').strip().lower()
        if not NAME_RE.match(name):
            raise ApiError(400, 'bad_name')
        return name

    @staticmethod
    def _check_password(password):
        password = str(password or '')
        if not PASSWORD_MIN <= len(password) <= PASSWORD_MAX:
            raise ApiError(400, 'bad_password')
        return password

    # ---- API

    def register(self, name, password, address):
        name = self._clean_name(name)
        password = self._check_password(password)
        with self.lock:
            self._check_rate(address)
            users = self._users()
            if name in users:
                self._fail(address)
                raise ApiError(409, 'name_taken')
            code = _new_recovery_code()
            users[name] = dict(_secret_record(password), created=_now_ms(), recovery=_secret_record(_clean_code(code)))
            _write_json(self.users_path, users)
            return {'token': self._new_session(name), 'user': name, 'recovery': code}

    def login(self, name, password, address):
        with self.lock:
            self._check_rate(address)
            try:
                name = self._clean_name(name)
            except ApiError:
                self._fail(address)
                raise ApiError(401, 'wrong_login')
            user = self._users().get(name)
            if user is None:
                # Spend the same time as a real check, so names cannot be guessed by timing
                _hash_password(str(password), secrets.token_hex(16), PBKDF2_ITERATIONS)
                self._fail(address)
                raise ApiError(401, 'wrong_login')
            digest = _hash_password(str(password), user['salt'], user['iterations'])
            if not hmac.compare_digest(digest, user['hash']):
                self._fail(address)
                raise ApiError(401, 'wrong_login')
            self.failures.pop(address, None)
            return {'token': self._new_session(name), 'user': name}

    def _drop_sessions(self, name, keep_token=None):
        keep = _token_key(keep_token) if keep_token else None
        sessions = {key: value for key, value in self._sessions().items()
                    if value.get('user') != name or key == keep}
        _write_json(self.sessions_path, sessions)

    def recover(self, name, code, password, address):
        """Forgotten password: the account's recovery code sets a new one (and a new code)."""
        with self.lock:
            self._check_rate(address)
            try:
                name = self._clean_name(name)
            except ApiError:
                self._fail(address)
                raise ApiError(401, 'wrong_code')
            password = self._check_password(password)
            users = self._users()
            user = users.get(name)
            secret = user.get('recovery') if user else None
            if secret is None:
                _hash_password('x', secrets.token_hex(16), PBKDF2_ITERATIONS)
                self._fail(address)
                raise ApiError(401, 'wrong_code')
            digest = _hash_password(_clean_code(code), secret['salt'], secret['iterations'])
            if not hmac.compare_digest(digest, secret['hash']):
                self._fail(address)
                raise ApiError(401, 'wrong_code')
            self.failures.pop(address, None)
            new_code = _new_recovery_code()
            user.update(_secret_record(password))
            user['recovery'] = _secret_record(_clean_code(new_code))
            _write_json(self.users_path, users)
            # Whoever knew the old password is signed out everywhere
            self._drop_sessions(name)
            return {'token': self._new_session(name), 'user': name, 'recovery': new_code}

    def change_password(self, name, password, token):
        """From a signed-in phone; the other phones of the account have to sign in again."""
        password = self._check_password(password)
        with self.lock:
            users = self._users()
            users[name].update(_secret_record(password))
            _write_json(self.users_path, users)
            self._drop_sessions(name, keep_token=token)
        return {}

    def new_recovery(self, name):
        code = _new_recovery_code()
        with self.lock:
            users = self._users()
            users[name]['recovery'] = _secret_record(_clean_code(code))
            _write_json(self.users_path, users)
        return {'recovery': code}

    def user_for(self, token):
        if not token:
            raise ApiError(401, 'no_session')
        with self.lock:
            sessions = self._sessions()
            entry = sessions.get(_token_key(token))
            if entry is None:
                raise ApiError(401, 'no_session')
            now = _now_ms()
            # Note the last use about once a day, not on every request
            if now - entry.get('seen', 0) > 86_400_000:
                entry['seen'] = now
                _write_json(self.sessions_path, sessions)
            return entry['user']

    def logout(self, token):
        with self.lock:
            sessions = self._sessions()
            if sessions.pop(_token_key(token or ''), None) is not None:
                _write_json(self.sessions_path, sessions)
        return {}

    def _live_entry(self, name):
        entry = self.live.get(name)
        if entry is None:
            entry = {'live_rev': 0, 'babies': {}}
            self.live[name] = entry
        return entry

    def _broadcast(self, name, payload):
        subs = list(self.subscribers.get(name) or ())
        for q in subs:
            try:
                q.put_nowait(payload)
            except queue.Full:
                pass

    def subscribe_events(self, name):
        q = queue.Queue(maxsize=32)
        with self.lock:
            self.subscribers.setdefault(name, set()).add(q)
        return q

    def unsubscribe_events(self, name, q):
        with self.lock:
            subs = self.subscribers.get(name)
            if subs:
                subs.discard(q)
                if not subs:
                    del self.subscribers[name]

    def get_live(self, name):
        with self.lock:
            stored = _read_json(self._data_path(name), {'rev': 0, 'updated': 0, 'data': None})
            entry = self._live_entry(name)
            babies = {k: dict(v) for k, v in entry['babies'].items()}
            if not babies and isinstance(stored.get('data'), dict):
                d = stored['data']
                babies['main'] = {'live_feed': d.get('live_feed'), 'nap': d.get('nap')}
                twins = d.get('twins') if isinstance(d.get('twins'), dict) else {}
                for tid, part in twins.items():
                    if isinstance(part, dict):
                        babies[tid] = {'live_feed': part.get('live_feed'), 'nap': part.get('nap')}
            return {'rev': stored['rev'], 'live_rev': entry['live_rev'], 'babies': babies}

    def put_live(self, name, baby_id, live_feed, nap):
        bid = str(baby_id or 'main')[:32]
        with self.lock:
            stored = _read_json(self._data_path(name), {'rev': 0, 'updated': 0, 'data': None})
            entry = self._live_entry(name)
            entry['live_rev'] += 1
            slot = entry['babies'].setdefault(bid, {})
            if live_feed is not None and isinstance(live_feed, dict):
                slot['live_feed'] = live_feed
            if nap is not None and isinstance(nap, dict):
                slot['nap'] = nap
            ev = {'rev': stored['rev'], 'live_rev': entry['live_rev'], 'baby': bid,
                  'live_feed': slot.get('live_feed'), 'nap': slot.get('nap')}
            self._broadcast(name, ev)
        return {'rev': ev['rev'], 'live_rev': ev['live_rev']}

    def get_data(self, name):
        with self.lock:
            stored = _read_json(self._data_path(name), {'rev': 0, 'updated': 0, 'data': None})
        return {'rev': stored['rev'], 'updated': stored['updated'], 'data': stored['data']}

    def put_data(self, name, base_rev, data, size):
        if size > DATA_MAX_BYTES:
            raise ApiError(413, 'too_big')
        if not isinstance(data, dict):
            raise ApiError(400, 'bad_data')
        with self.lock:
            path = self._data_path(name)
            stored = _read_json(path, {'rev': 0, 'updated': 0, 'data': None})
            if base_rev != stored['rev']:
                # Someone else uploaded first: the app reads, merges and tries again
                raise ApiError(409, 'stale')
            stored = {'rev': stored['rev'] + 1, 'updated': _now_ms(), 'data': data}
            _write_json(path, stored)
            entry = self._live_entry(name)
            entry['live_rev'] += 1
            entry['babies']['main'] = {'live_feed': data.get('live_feed'), 'nap': data.get('nap')}
            twins = data.get('twins') if isinstance(data.get('twins'), dict) else {}
            for tid, part in twins.items():
                if isinstance(part, dict):
                    entry['babies'][tid] = {'live_feed': part.get('live_feed'), 'nap': part.get('nap')}
            self._broadcast(name, {'rev': stored['rev'], 'live_rev': entry['live_rev'],
                                   'baby': 'main', 'live_feed': data.get('live_feed'), 'nap': data.get('nap')})
        return {'rev': stored['rev'], 'updated': stored['updated']}

    # ---- files (diary photos): one folder per account, never shared between accounts

    def put_file(self, name, file_name, body):
        path = self._file_path(name, file_name)
        if len(body) > FILE_MAX_BYTES:
            raise ApiError(413, 'too_big')
        if not body:
            raise ApiError(400, 'empty')
        with self.lock:
            _write_bytes(path, body)
        return {'name': file_name, 'size': len(body), 'updated': _now_ms()}

    def get_file(self, name, file_name):
        path = self._file_path(name, file_name)
        try:
            with open(path, 'rb') as source:
                return source.read()
        except FileNotFoundError:
            raise ApiError(404, 'no_file')

    def delete_file(self, name, file_name):
        path = self._file_path(name, file_name)
        with self.lock:
            try:
                os.unlink(path)
            except FileNotFoundError:
                pass
        return {}

    def list_files(self, name):
        folder = os.path.join(self.folder, 'files', self._user_id(name))
        found = []
        try:
            entries = sorted(os.listdir(folder))
        except FileNotFoundError:
            entries = []
        for entry in entries:
            path = os.path.join(folder, entry)
            if entry.startswith('.') or not os.path.isfile(path):
                continue
            info = os.stat(path)
            found.append({'name': entry, 'size': info.st_size, 'updated': int(info.st_mtime * 1000)})
        return {'files': found}
