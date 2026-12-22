# Baby Feed Care in Node.js (no Python)

Two **zero-dependency** files (no `npm install` needed), Node.js 12 or newer:

| File | Purpose |
|---|---|
| `babycare-api.js` | Accounts, sign-in, and sync (`/api/*`) to plug into **your existing Node server** |
| `babycare-server.js` | Complete standalone server in one file (app + API + optional HTTPS) |

## 1. Plug into your existing Node server

Copy `babycare-api.js` next to your server and `index.html` into the folder it serves.
Add **two lines** to your server code:

```js
const babycareApi = require('./babycare-api')({ dataDir: './babycare-data' });

http.createServer((req, res) => {
  if (babycareApi(req, res)) return;   // handles /api/... ; everything else continues as before
  // ...your static file handler...
});
```

With Express:

```js
app.use((req, res, next) => babycareApi(req, res) || next());
```

- Works at the root (`/index.html`) or in a subfolder (`/baby/index.html` → `/baby/api/...`).
- Plays nicely with existing `OPTIONS` / CORS handling.
- `dataDir` stores the accounts: **do not delete it** and keep backups.
- If your server also serves HTTPS, pass the port:
  `require('./babycare-api')({ dataDir: './babycare-data', httpsPort: 443 })`.

To verify: `http://<server>:8080/api/ping` should return `{"accounts":true,...,"ok":true}`.
The app will then ask users to sign in on open.

## 2. Or use the standalone server

```bash
node node/babycare-server.js --port 8080 --data ./data
```

With HTTPS (recommended for iPhone Wake Lock, offline mode, voice, and notifications):

```bash
bash scripts/make-certs.sh ./data/tls babycare 192.168.1.179
node node/babycare-server.js --port 8080 --data ./data --cert ./data/tls/server.crt --key ./data/tls/server.key --https-port 8443
```

The standalone server also serves `/sw.js` (extracted from `index.html`), which caches the app for
offline use (HTTPS only). If you use your own server, serve the `<script type="text/plain" id="sw-source">`
block from `index.html` as `/sw.js` in the same folder.

`make-certs.sh` uses only `openssl` (available on Raspberry Pi OS, Linux, macOS, and Git Bash). Phones
download the local CA from `http://<server>:8080/ca.crt` and trust it once (see Settings → Keep the
screen on → How?). Include the server's LAN IP(s) in the command so the certificate matches.

## Protocol (matches the Python server)

| Request | Response |
|---|---|
| `GET /api/ping` | `{ok, accounts: true, https: <port or 0>, push: '', files: true, files_max: 20000000}` (Web Push is Python-server only) |
| `POST /api/register` `{user, password}` | `{ok, token, user, recovery}` · `400 bad_name/bad_password` · `409 name_taken` |
| `POST /api/login` `{user, password}` | `{ok, token, user}` · `401 wrong_login` · `429 too_many_attempts` |
| `POST /api/logout` (Bearer) | `{ok}` |
| `GET /api/data` (Bearer) | `{ok, rev, updated, data}` · `401 no_session` |
| `PUT /api/data` `{rev, data}` (Bearer) | `{ok, rev, updated}` · `409 stale` (another phone pushed first) |
| `POST /api/recover` `{user, code, password}` | `{ok, token, user, recovery}` · `401 wrong_code` · `400 bad_password` · `429` |
| `POST /api/password` `{password}` (Bearer) | `{ok}` — signs out the account's other devices |
| `POST /api/recovery` (Bearer) | `{ok, recovery}` — generates a new recovery code |
| `PUT /api/files/<name>` (Bearer, raw body, up to 20 MB) | `{ok, name, size, updated}` · `400 bad_name` · `413 too_big` |
| `GET /api/files/<name>` (Bearer) | raw bytes (`image/jpeg` for `.jpg`) · `404 no_file` |
| `DELETE /api/files/<name>` (Bearer) · `GET /api/files` | `{ok}` · `{ok, files: [{name, size, updated}]}` |

The recovery code (`XXXX-XXXX-XXXX`, letters and digits excluding `0/O` and `1/I`) is returned on
registration and after each recovery; only its hash is stored. Lowercase, spaces, and dashes are accepted.

Passwords use PBKDF2-SHA256; session tokens are stored hashed. Data files share the exact same layout
as the Python server, so one data folder works with both. Diary photos live in
`files/<id>/<name>.jpg` (`<id>` = first 32 hex chars of SHA-256 of the username, matching `data/`).
Allowed `<name>`: letters, digits, `.`, `_`, `-`, up to 120 chars, not starting with `.`.
