#!/usr/bin/env python3
"""
Serves the Baby Feed Care web app on the local network as http://babycare.local

- The app: `index.html`, `sw.js`, `css/`, `js/` (art, icons, embedded fonts); `fonts/` has the licence.
- Accounts and synced data under /api (see accounts.py), kept in --data.
- HTTPS beside HTTP (see certs.py): phones that trust the local authority
  (/ca.crt) get a secure page, which can keep the screen on.
- Optionally a name every phone already trusts (see publiccert.py): <name>.duckdns.org with a
  Let's Encrypt certificate, so https works without installing anything on the phones.
- Notifications on the phone's notification bar while the app is closed (see push.py): served with
  the standalone service worker `sw.js` and icon extracted from `index.html` (`/push-icon.png`).
- Announces the name "<name>.local" over mDNS with python-zeroconf (Windows),
  or leaves that to avahi when started with --no-mdns (Raspberry Pi).

Only the Python standard library is needed to serve; zeroconf is optional.

Usage:
    python server/babycare_server.py                 # port 80, name babycare
    python server/babycare_server.py --port 8080
    python server/babycare_server.py --no-mdns       # avahi announces the name
"""

import argparse
import base64
import functools
import http.server
import json
import os
import queue
import re
import socket
import socketserver
import ssl
import sys
import threading
import time
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import accounts as accounts_module  # noqa: E402
from accounts import Accounts, ApiError  # noqa: E402
import certs  # noqa: E402
import publiccert  # noqa: E402
import push  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Files the browser may see. Everything else (server scripts, CLAUDE.md, ...) is hidden.
PUBLIC_DIRS = ('fonts/', 'css/', 'js/', 'icons/')
PUBLIC_FILES = ('index.html', 'sw.js', 'manifest.json', 'manifest.webmanifest')
BODY_MAX_BYTES = 4_200_000
TOUCH_ICON = re.compile(r'id="app-touch-icon" href="data:image/png;base64,([A-Za-z0-9+/=]+)"')


def from_index(root, pattern):
    """A piece of index.html (read each time: the app may be updated while the server runs)."""
    try:
        with open(os.path.join(root, 'index.html'), encoding='utf-8') as source:
            found = pattern.search(source.read())
    except OSError:
        return None
    return found.group(1) if found else None


class Handler(http.server.SimpleHTTPRequestHandler):
    accounts = None
    push = None
    ca_path = None
    https_port = 0
    # The public https address (Let's Encrypt for <name>.duckdns.org), '' until it has a certificate
    secure_url = ''
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        '.html': 'text/html; charset=utf-8',
        '.webmanifest': 'application/manifest+json',
        '.json': 'application/json',
        '.js': 'text/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.svg': 'image/svg+xml',
        '.png': 'image/png',
        '.ttf': 'font/ttf',
        '.woff2': 'font/woff2',
        '.txt': 'text/plain; charset=utf-8',
    }

    def _public(self):
        path = self.path.split('?', 1)[0].split('#', 1)[0].lstrip('/')
        if path == '':
            return True
        if '..' in path or '\\' in path:
            return False
        return path in PUBLIC_FILES or path.startswith(PUBLIC_DIRS)

    # ---- /api: JSON in, JSON out

    def _route(self):
        return self.path.split('?', 1)[0]

    def _send_json(self, status, value, etag=None):
        body = json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        if etag:
            self.send_header('ETag', etag)
        self.end_headers()
        self.wfile.write(body)

    def _send_not_modified(self, etag):
        self.send_response(304)
        self.send_header('ETag', etag)
        self.end_headers()

    def _send_sse(self, accounts, user):
        q = accounts.subscribe_events(user)
        try:
            self.send_response(200)
            self.send_header('Content-Type', 'text/event-stream; charset=utf-8')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Connection', 'keep-alive')
            self.send_header('X-Accel-Buffering', 'no')
            self.end_headers()
            init_live = accounts.get_live(user)
            self.wfile.write(('event: sync\ndata: %s\n\n' % json.dumps(init_live, ensure_ascii=False, separators=(',', ':'))).encode('utf-8'))
            self.wfile.flush()
            last_ping = time.monotonic()
            while True:
                try:
                    ev = q.get(timeout=2.0)
                    msg = 'event: sync\ndata: %s\n\n' % json.dumps(ev, ensure_ascii=False, separators=(',', ':'))
                    self.wfile.write(msg.encode('utf-8'))
                    self.wfile.flush()
                    last_ping = time.monotonic()
                except queue.Empty:
                    if time.monotonic() - last_ping >= 25.0:
                        self.wfile.write(b': keepalive\n\n')
                        self.wfile.flush()
                        last_ping = time.monotonic()
        except (BrokenPipeError, ConnectionError, OSError):
            pass
        finally:
            accounts.unsubscribe_events(user, q)

    def _read_body(self):
        try:
            length = int(self.headers.get('Content-Length') or 0)
        except ValueError:
            raise ApiError(400, 'bad_length')
        if length > BODY_MAX_BYTES:
            raise ApiError(413, 'too_big')
        raw = self.rfile.read(length) if length else b'{}'
        try:
            value = json.loads(raw.decode('utf-8'))
        except (UnicodeDecodeError, ValueError):
            raise ApiError(400, 'bad_json')
        if not isinstance(value, dict):
            raise ApiError(400, 'bad_json')
        return value, length

    def _read_raw(self):
        # A file's bytes (PUT /api/files/<name>)
        try:
            length = int(self.headers.get('Content-Length') or 0)
        except ValueError:
            raise ApiError(400, 'bad_length')
        if length > accounts_module.FILE_MAX_BYTES:
            raise ApiError(413, 'too_big')
        return self.rfile.read(length) if length else b''

    def _token(self):
        header = self.headers.get('Authorization') or ''
        if header.startswith('Bearer '):
            return header[7:].strip()
        query = urllib.parse.urlsplit(self.path).query
        if query:
            params = urllib.parse.parse_qs(query)
            if 'token' in params and params['token']:
                return params['token'][0].strip()
        return ''

    def _api(self, method):
        accounts = self.accounts
        route = self._route()
        try:
            if method == 'GET' and route == '/api/ping' and accounts is None:
                raise ApiError(404, 'no_accounts')
            if accounts is None:
                raise ApiError(404, 'no_accounts')
            if method == 'GET' and route == '/api/ping':
                result = {'accounts': True, 'https': self.https_port,
                          'push': self.push.public_key if self.push is not None else '',
                          'secure_url': self.secure_url, 'secure_public': bool(self.secure_url),
                          'files': True, 'files_max': accounts_module.FILE_MAX_BYTES,
                          'live': True, 'sse': True}
            elif method == 'GET' and route == '/api/events':
                user = accounts.user_for(self._token())
                self._send_sse(accounts, user)
                return
            elif method == 'GET' and route == '/api/live':
                result = accounts.get_live(accounts.user_for(self._token()))
                etag = '"live-%d-%d"' % (result['rev'], result['live_rev'])
                if (self.headers.get('If-None-Match') or '').strip() == etag:
                    self._send_not_modified(etag)
                    return
                result['ok'] = True
                self._send_json(200, result, etag=etag)
                return
            elif method == 'PUT' and route == '/api/live':
                user = accounts.user_for(self._token())
                body, _ = self._read_body()
                result = accounts.put_live(user, body.get('baby'), body.get('live_feed'), body.get('nap'))
            elif route == '/api/files' and method == 'GET':
                result = accounts.list_files(accounts.user_for(self._token()))
            elif route.startswith('/api/files/'):
                user = accounts.user_for(self._token())
                name = urllib.parse.unquote(route[len('/api/files/'):])
                if method == 'PUT':
                    result = accounts.put_file(user, name, self._read_raw())
                elif method == 'GET':
                    body = accounts.get_file(user, name)
                    self.send_response(200)
                    self.send_header('Content-Type', accounts_module.file_type(name))
                    self.send_header('Content-Length', str(len(body)))
                    self.end_headers()
                    self.wfile.write(body)
                    return
                elif method == 'DELETE':
                    result = accounts.delete_file(user, name)
                else:
                    raise ApiError(405, 'method')
            elif route.startswith('/api/push/') and method == 'POST':
                if self.push is None:
                    raise ApiError(404, 'no_push')
                user = accounts.user_for(self._token())
                body, _ = self._read_body()
                if route == '/api/push/subscribe':
                    result = self.push.subscribe(user, body.get('subscription'))
                elif route == '/api/push/unsubscribe':
                    result = self.push.unsubscribe(user, body.get('endpoint'))
                elif route == '/api/push/schedule':
                    result = self.push.schedule(user, body.get('events'))
                else:
                    raise ApiError(404, 'not_found')
            elif method == 'POST' and route == '/api/register':
                body, _ = self._read_body()
                result = accounts.register(body.get('user'), body.get('password'), self.client_address[0])
            elif method == 'POST' and route == '/api/login':
                body, _ = self._read_body()
                result = accounts.login(body.get('user'), body.get('password'), self.client_address[0])
            elif method == 'POST' and route == '/api/logout':
                result = accounts.logout(self._token())
            elif method == 'POST' and route == '/api/recover':
                body, _ = self._read_body()
                result = accounts.recover(body.get('user'), body.get('code'), body.get('password'), self.client_address[0])
            elif method == 'POST' and route == '/api/password':
                token = self._token()
                user = accounts.user_for(token)
                body, _ = self._read_body()
                result = accounts.change_password(user, body.get('password'), token)
            elif method == 'POST' and route == '/api/recovery':
                result = accounts.new_recovery(accounts.user_for(self._token()))
            elif method == 'GET' and route == '/api/data':
                result = accounts.get_data(accounts.user_for(self._token()))
                etag = '"rev-%d"' % result['rev']
                if (self.headers.get('If-None-Match') or '').strip() == etag:
                    self._send_not_modified(etag)
                    return
                result['ok'] = True
                self._send_json(200, result, etag=etag)
                return
            elif method == 'PUT' and route == '/api/data':
                user = accounts.user_for(self._token())
                body, size = self._read_body()
                base = body.get('rev')
                if not isinstance(base, int):
                    raise ApiError(400, 'bad_rev')
                result = accounts.put_data(user, base, body.get('data'), size)
                result['ok'] = True
                self._send_json(200, result, etag='"rev-%d"' % result['rev'])
                return
            else:
                raise ApiError(404, 'not_found')
        except ApiError as error:
            self._send_json(error.status, {'ok': False, 'error': error.code})
            return
        except Exception as error:  # Never leave the phone without an answer
            sys.stderr.write('api error: %r\n' % (error,))
            self._send_json(500, {'ok': False, 'error': 'server'})
            return
        result['ok'] = True
        self._send_json(200, result)

    def do_POST(self):
        if self._route().startswith('/api/'):
            self._api('POST')
        else:
            self.send_error(405)

    def do_PUT(self):
        if self._route().startswith('/api/'):
            self._api('PUT')
        else:
            self.send_error(405)

    def do_DELETE(self):
        if self._route().startswith('/api/'):
            self._api('DELETE')
        else:
            self.send_error(405)

    def _send_ca(self):
        # Only the authority's certificate: the phone installs and trusts it once
        try:
            with open(self.ca_path, 'rb') as source:
                body = source.read()
        except (OSError, TypeError):
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header('Content-Type', 'application/x-x509-ca-cert')
        self.send_header('Content-Disposition', 'attachment; filename="babycare-ca.crt"')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _send_bytes(self, body, content_type):
        self.send_response(200)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _send_from_index(self, route):
        # The notification icon lives inside index.html as app-touch-icon
        icon = from_index(self.directory, TOUCH_ICON)
        if icon is None:
            self.send_error(404)
            return
        self._send_bytes(base64.b64decode(icon), 'image/png')

    def do_GET(self):
        if self._route().startswith('/api/'):
            self._api('GET')
            return
        if self._route() == '/ca.crt':
            self._send_ca()
            return
        if self._route() == '/push-icon.png':
            self._send_from_index(self._route())
            return
        if not self._public():
            self.send_error(404)
            return
        super().do_GET()

    def do_HEAD(self):
        if not self._public():
            self.send_error(404)
            return
        super().do_HEAD()

    def end_headers(self):
        path = self.path.split('?', 1)[0]
        if path.startswith('/api/'):
            self.send_header('Cache-Control', 'no-store')
        elif path.startswith('/fonts/'):
            self.send_header('Cache-Control', 'public, max-age=86400')
        else:
            # Always fetch the latest app; the data lives in the phone's localStorage
            self.send_header('Cache-Control', 'no-cache')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'no-referrer')
        super().end_headers()

    def log_message(self, fmt, *args):
        # Never write tokens or passwords to the log: only the request line is printed
        sys.stdout.write('%s  %s\n' % (self.address_string(), fmt % args))
        sys.stdout.flush()


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def handle_error(self, request, client_address):
        # Phones close connections at any time (sleep, network change, untrusted certificate)
        error = sys.exc_info()[1]
        if isinstance(error, (ConnectionError, ssl.SSLError, TimeoutError)):
            return
        super().handle_error(request, client_address)


def lan_addresses():
    """IPv4 addresses of this machine that other devices on the network can reach."""
    found = []

    # The interface used for the default route (no packet is sent by a UDP connect)
    try:
        probe = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        probe.connect(('192.0.2.1', 9))
        found.append(probe.getsockname()[0])
        probe.close()
    except OSError:
        pass

    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            found.append(info[4][0])
    except OSError:
        pass

    result = []
    for address in found:
        if address.startswith(('127.', '169.254.')) or address in result:
            continue
        result.append(address)
    return result


def start_mdns(name, port, addresses):
    """Answers "<name>.local" queries with this machine's address. Returns a stop function."""
    try:
        from zeroconf import IPVersion, ServiceInfo, Zeroconf
    except ImportError:
        print('  mDNS:    python-zeroconf is not installed (pip install zeroconf);')
        print('           %s.local will not resolve, use the IP address below.' % name)
        return None

    if not addresses:
        print('  mDNS:    no network address found, skipping.')
        return None

    info = ServiceInfo(
        '_http._tcp.local.',
        'Baby Feed Care._http._tcp.local.',
        addresses=[socket.inet_aton(a) for a in addresses],
        port=port,
        properties={'path': '/'},
        server='%s.local.' % name,
    )
    zc = Zeroconf(ip_version=IPVersion.V4Only)
    try:
        zc.register_service(info, allow_name_change=True)
    except Exception as error:  # Name taken by another device, network error...
        print('  mDNS:    could not announce %s.local (%s)' % (name, error))
        zc.close()
        return None

    print('  mDNS:    announcing %s.local -> %s' % (name, ', '.join(addresses)))

    def stop():
        try:
            zc.unregister_service(info)
        finally:
            zc.close()

    return stop


def start_https(args, handler, addresses):
    """Starts the HTTPS server in a thread; returns (port or 0, notes)."""
    if not args.https_port:
        return 0, []
    if not certs.available():
        return 0, ['off: install the "cryptography" package to serve https']
    try:
        cert, key, ca, notes = certs.ensure(args.data, ['%s.local' % args.name, 'localhost'], addresses + ['127.0.0.1'])
    except Exception as error:  # A broken tls folder must not stop the app
        return 0, ['off: %s' % (error,)]

    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.minimum_version = ssl.TLSVersion.TLSv1_2
    context.load_cert_chain(cert, key)
    public = start_public_cert(args, context, notes)

    server = None
    port = args.https_port
    for candidate in (args.https_port, 8443):
        try:
            server = Server((args.bind, candidate), handler)
            port = candidate
            break
        except OSError as error:
            notes.append('port %d not available (%s)' % (candidate, error.strerror or error))
    if server is None:
        return 0, notes

    # The handshake runs in each request's thread, so a slow phone never blocks the others
    server.socket = context.wrap_socket(server.socket, server_side=True, do_handshake_on_connect=False)
    Handler.ca_path = ca
    Handler.https_port = port
    threading.Thread(target=server.serve_forever, kwargs={'poll_interval': 0.5}, daemon=True).start()
    if public is not None:
        public.port = port
        if public.ready:
            Handler.secure_url = public.url()
        public.cert.start()
    return port, notes


class PublicSite:
    """<name>.duckdns.org on this server: its certificate is chosen by the name the phone asks for (SNI)."""

    def __init__(self, cert):
        self.cert = cert
        self.context = None
        self.port = 0
        self.ready = False

    def url(self):
        return 'https://%s%s/' % (self.cert.hostname, '' if self.port == 443 else ':%d' % self.port)

    def install(self, cert_path, key_path):
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.minimum_version = ssl.TLSVersion.TLSv1_2
        context.load_cert_chain(cert_path, key_path)
        self.context = context
        self.ready = True
        if self.port:
            Handler.secure_url = self.url()

    def sni(self, ssl_socket, server_name, _context):
        if server_name and self.context is not None and server_name.lower().rstrip('.') == self.cert.hostname:
            ssl_socket.context = self.context


def start_public_cert(args, context, notes):
    """The DuckDNS name and its Let's Encrypt certificate, when set up (--duckdns)."""
    if publiccert.load_config(args.data) is None:
        return None
    try:
        site = PublicSite(None)
        site.cert = publiccert.PublicCert(args.data, lan_addresses, staging=args.acme_staging, on_cert=site.install)
        if site.cert.have_cert():
            site.install(site.cert.cert_path, site.cert.key_path)
    except Exception as error:  # A broken acme folder must not stop the app
        notes.append('public name off: %s' % (error,))
        return None
    context.sni_callback = site.sni
    if not site.cert.config.get('agreed'):
        notes.append('%s: start once with --accept-letsencrypt-terms (Let\'s Encrypt subscriber agreement, %s)'
                     % (site.cert.hostname, publiccert.TERMS_URL))
    return site


def main():
    parser = argparse.ArgumentParser(description='Serve Baby Feed Care on the local network.')
    parser.add_argument('--port', type=int, default=int(os.environ.get('BABYCARE_PORT', '80')))
    parser.add_argument('--name', default=os.environ.get('BABYCARE_NAME', 'babycare'),
                        help='mDNS name without .local (default: babycare)')
    parser.add_argument('--bind', default='0.0.0.0', help='address to listen on (default: all)')
    parser.add_argument('--root', default=ROOT, help='folder with index.html')
    parser.add_argument('--no-mdns', action='store_true', help='do not announce the name (avahi does it)')
    parser.add_argument('--data', default=os.environ.get('BABYCARE_DATA', os.path.join(ROOT, 'data')),
                        help='folder for accounts and synced data (default: ./data)')
    parser.add_argument('--no-accounts', action='store_true', help='serve the app only, without login and sync')
    parser.add_argument('--https-port', type=int, default=int(os.environ.get('BABYCARE_HTTPS_PORT', '443')),
                        help='HTTPS port (0 = HTTP only); busy or not allowed -> 8443')
    parser.add_argument('--fallback-port', type=int, default=8080,
                        help='port to try when --port is busy or not allowed (0 = none)')
    parser.add_argument('--no-push', action='store_true', help='no notifications on the phone (Web Push)')
    parser.add_argument('--duckdns', metavar='NAME', help='free name NAME.duckdns.org with a Let\'s Encrypt '
                        'certificate (https without installing anything on the phones); saved in --data')
    parser.add_argument('--duckdns-token', metavar='TOKEN', help='the DuckDNS account token (saved in --data, never printed)')
    parser.add_argument('--accept-letsencrypt-terms', action='store_true',
                        help='I accept the Let\'s Encrypt subscriber agreement (%s)' % publiccert.TERMS_URL)
    parser.add_argument('--duckdns-off', action='store_true', help='forget the DuckDNS settings')
    parser.add_argument('--setup-only', action='store_true', help='save the --duckdns settings and exit')
    parser.add_argument('--acme-staging', action='store_true', help='Let\'s Encrypt test server (certificates not trusted)')
    parser.add_argument('--push-contact', default=os.environ.get('BABYCARE_PUSH_CONTACT', push.DEFAULT_CONTACT),
                        help='mailto: or https: address sent to the push services (default: %s)' % push.DEFAULT_CONTACT)
    args = parser.parse_args()

    # Print the addresses at once, also when the output goes to a pipe, a log or systemd
    try:
        sys.stdout.reconfigure(line_buffering=True)
    except (AttributeError, ValueError):
        pass

    if not os.path.isfile(os.path.join(args.root, 'index.html')):
        sys.exit('index.html not found in %s' % args.root)

    if args.duckdns_off:
        publiccert.remove_config(args.data)
    elif args.duckdns or args.duckdns_token or args.accept_letsencrypt_terms:
        old = publiccert.load_config(args.data) or {}
        try:
            publiccert.save_config(args.data, args.duckdns or old.get('domain'), args.duckdns_token or old.get('token'),
                                   args.accept_letsencrypt_terms)
        except ValueError as error:
            sys.exit(str(error))
    if args.setup_only:
        config = publiccert.load_config(args.data)
        print('DuckDNS: %s' % ('%s%s, Let\'s Encrypt terms %s' % (config['domain'], publiccert.DOMAIN_SUFFIX,
              'accepted' if config.get('agreed') else 'NOT accepted') if config else 'off'))
        return

    push_note = 'off'
    if not args.no_accounts:
        Handler.accounts = Accounts(args.data)
        if args.no_push:
            pass
        elif not push.available():
            push_note = 'off: install the "cryptography" package for notifications'
        else:
            try:
                Handler.push = push.Push(args.data, args.push_contact)
                Handler.push.start()
                push_note = 'on (needs internet; phones: https page, iPhone: Home Screen app)'
            except Exception as error:  # A broken push folder must not stop the app
                push_note = 'off: %s' % (error,)
    handler = functools.partial(Handler, directory=args.root)
    port = args.port
    try:
        httpd = Server((args.bind, port), handler)
    except OSError as error:
        if not args.fallback_port or args.fallback_port == port:
            sys.exit('Cannot listen on port %d: %s' % (port, error))
        print('Port %d is not available (%s), using %d.' % (port, error.strerror or error, args.fallback_port))
        port = args.fallback_port
        httpd = Server((args.bind, port), handler)

    addresses = lan_addresses()
    suffix = '' if port == 80 else ':%d' % port
    https_port, tls_notes = start_https(args, handler, addresses)
    https_suffix = '' if https_port == 443 else ':%d' % https_port

    print()
    print('Baby Feed Care is running')
    print('  Folder:  %s' % args.root)
    print('  Data:    %s' % ('(accounts off)' if args.no_accounts else os.path.abspath(args.data)))
    # Only the default-route address: virtual adapters (VirtualBox, Hyper-V, WSL) are not
    # reachable from a phone and would make it try a dead address first.
    stop_mdns = None if args.no_mdns else start_mdns(args.name, port, addresses[:1])
    print()
    for note in tls_notes:
        print('  HTTPS:   %s' % note)
    public = publiccert.load_config(args.data) if https_port else None
    if not args.no_accounts:
        print('  Notify:  %s' % push_note)
    print('  Open on the phone:  http://%s.local%s' % (args.name, suffix))
    if https_port:
        print('  Secure (keeps the screen on, after installing the certificate):')
        print('                      https://%s.local%s' % (args.name, https_suffix))
        print('  Certificate:        http://%s.local%s/ca.crt' % (args.name, suffix))
    for address in addresses:
        print('  or by IP address:   http://%s%s' % (address, suffix))
    print('  On this computer:   http://localhost%s' % suffix)
    if public is not None:
        print('  No certificate to install (Let\'s Encrypt), once it is ready:')
        print('                      https://%s%s%s' % (public['domain'], publiccert.DOMAIN_SUFFIX, https_suffix))
    print()
    print('Press Ctrl+C to stop.')
    print()

    try:
        # serve_forever polls every 0.5 s, so Ctrl+C also works on Windows
        httpd.serve_forever(poll_interval=0.5)
    except KeyboardInterrupt:
        print('\nStopping...')
    finally:
        httpd.server_close()
        if stop_mdns is not None:
            stop_mdns()


if __name__ == '__main__':
    main()
