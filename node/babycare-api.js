'use strict';

/*
 * Baby Feed Care — accounts and sync for any Node.js web server. No dependencies.
 *
 * Plug it into an existing server:
 *
 *   const babycareApi = require('./babycare-api')({ dataDir: './babycare-data' });
 *
 *   http.createServer((req, res) => {
 *     if (babycareApi(req, res)) return;     // handled /api/*
 *     ...your static files (serve index.html)...
 *   });
 *
 *   // Express: app.use((req, res, next) => babycareApi(req, res) || next());
 *
 * API (JSON in, JSON out, the same as server/accounts.py):
 *   GET  /api/ping                  -> {ok, accounts: true, https: 0, files: true, files_max}
 *   POST /api/register {user, password}  -> {ok, token, user}
 *   POST /api/login    {user, password}  -> {ok, token, user}
 *   POST /api/logout   (Bearer token)    -> {ok}
 *   GET  /api/data     (Bearer token)    -> {ok, rev, updated, data}
 *   PUT  /api/data     {rev, data}       -> {ok, rev, updated} or 409 {error: "stale"}
 *   POST /api/recover  {user, code, password} -> {ok, token, user, recovery}   (forgotten password)
 *   POST /api/password {password} (Bearer)    -> {ok}   (other phones are signed out)
 *   POST /api/recovery (Bearer)               -> {ok, recovery}   (a new recovery code)
 *   PUT    /api/files/<name> (Bearer, body = the file's bytes, up to 20 MB) -> {ok, name, size, updated}
 *   GET    /api/files/<name> (Bearer) -> the bytes (Content-Type from the name), 404 no_file
 *   DELETE /api/files/<name> (Bearer) -> {ok};   GET /api/files (Bearer) -> {ok, files: [{name, size, updated}]}
 *   <name>: letters, digits, ".", "_", "-", up to 120, not starting with "." -> else 400 bad_name
 * register also returns "recovery": a code shown once, which can set a new password later.
 *
 * Files in dataDir:
 *   users.json        {"name": {salt, hash, iterations, created}}   (PBKDF2-SHA256)
 *   sessions.json     {"sha256(token)": {user, created, seen}}
 *   data/<id>.json    {rev, updated, data}
 *   files/<id>/<name> the files the app sends (diary photos), raw bytes
 *   (<id> = the first 32 hex characters of sha256(user name))
 * Never delete dataDir: it holds the family's accounts and logs.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PBKDF2_ITERATIONS = 240000;
const NAME_RE = /^[a-z0-9._-]{3,32}$/;
const PASSWORD_MIN = 6;
const PASSWORD_MAX = 128;
const BODY_MAX_BYTES = 4200000;
const DATA_MAX_BYTES = 4000000;
const SESSION_DAYS = 365;
// Files from the app (diary photos)
const FILE_MAX_BYTES = 20000000;
const FILE_NAME_RE = /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,119}$/;
const FILE_TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.pdf': 'application/pdf', '.zip': 'application/zip' };
const FAIL_LIMIT = 8;
const FAIL_WINDOW_MS = 300000;
const DAY_MS = 86400000;
// Recovery codes: 12 letters/digits without look-alikes (no 0/O, 1/I), shown as XXXX-XXXX-XXXX
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const RECOVERY_LENGTH = 12;

class ApiError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') {
      return fallback;
    }
    throw error;
  }
}

// Through a temporary file, so a power cut never leaves half a file
function writeJson(file, value) {
  const temp = path.join(path.dirname(file), `.tmp-${process.pid}-${crypto.randomBytes(4).toString('hex')}.json`);

  fs.mkdirSync(path.dirname(file), { recursive: true });
  const fd = fs.openSync(temp, 'w', 0o600);

  try {
    fs.writeSync(fd, JSON.stringify(value));
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(temp, file);
}

function writeBytes(file, body) {
  const temp = path.join(path.dirname(file), `.tmp-${process.pid}-${crypto.randomBytes(4).toString('hex')}`);

  fs.mkdirSync(path.dirname(file), { recursive: true });
  const fd = fs.openSync(temp, 'w', 0o600);

  try {
    fs.writeSync(fd, body);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(temp, file);
}

function fileType(name) {
  return FILE_TYPES[path.extname(name).toLowerCase()] || 'application/octet-stream';
}

function hashPassword(password, salt, iterations) {
  return new Promise((resolve, reject) => {
    crypto.pbkdf2(String(password), Buffer.from(salt, 'hex'), iterations, 32, 'sha256', (error, key) => {
      if (error) {
        reject(error);
      } else {
        resolve(key.toString('hex'));
      }
    });
  });
}

function newRecoveryCode() {
  let raw = '';

  while (raw.length < RECOVERY_LENGTH) {
    // Rejection sampling keeps every letter equally likely
    const byte = crypto.randomBytes(1)[0];

    if (byte < 256 - (256 % RECOVERY_ALPHABET.length)) {
      raw += RECOVERY_ALPHABET[byte % RECOVERY_ALPHABET.length];
    }
  }
  return raw.match(/.{4}/g).join('-');
}

function cleanCode(code) {
  return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

async function secretRecord(text) {
  const salt = crypto.randomBytes(16).toString('hex');

  return { salt: salt, hash: await hashPassword(text, salt, PBKDF2_ITERATIONS), iterations: PBKDF2_ITERATIONS };
}

function tokenKey(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function sameText(a, b) {
  const left = Buffer.from(a, 'hex');
  const right = Buffer.from(b, 'hex');

  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function cleanName(name) {
  const clean = String(name || '').trim().toLowerCase();

  if (!NAME_RE.test(clean)) {
    throw new ApiError(400, 'bad_name');
  }
  return clean;
}

function checkPassword(password) {
  const text = String(password || '');

  if (text.length < PASSWORD_MIN || text.length > PASSWORD_MAX) {
    throw new ApiError(400, 'bad_password');
  }
  return text;
}

function createStore(dataDir) {
  const folder = path.resolve(dataDir);
  const usersFile = path.join(folder, 'users.json');
  const sessionsFile = path.join(folder, 'sessions.json');
  const failures = new Map();
  const liveState = new Map();
  const subscribers = new Map();
  let queue = Promise.resolve();

  function liveEntry(name) {
    let entry = liveState.get(name);

    if (!entry) {
      entry = { live_rev: 0, babies: {} };
      liveState.set(name, entry);
    }
    return entry;
  }

  function broadcast(name, payload) {
    const subs = subscribers.get(name);

    if (!subs) {
      return;
    }
    for (const fn of subs) {
      try {
        fn(payload);
      } catch (e) {
        // Ignore closed stream
      }
    }
  }

  fs.mkdirSync(path.join(folder, 'data'), { recursive: true });

  // One change at a time: the files are read, changed and written as a whole
  function locked(work) {
    const run = queue.then(work, work);

    queue = run.catch(() => {});
    return run;
  }

  function userId(name) {
    return crypto.createHash('sha256').update(name).digest('hex').slice(0, 32);
  }

  function dataFile(name) {
    return path.join(folder, 'data', userId(name) + '.json');
  }

  function fileOf(name, fileName) {
    const text = String(fileName || '');

    if (!FILE_NAME_RE.test(text) || text.startsWith('.tmp-')) {
      throw new ApiError(400, 'bad_name');
    }
    return path.join(folder, 'files', userId(name), text);
  }

  function checkRate(address) {
    const now = Date.now();
    const recent = (failures.get(address) || []).filter((t) => now - t < FAIL_WINDOW_MS);

    failures.set(address, recent);
    if (recent.length >= FAIL_LIMIT) {
      throw new ApiError(429, 'too_many_attempts');
    }
  }

  function fail(address) {
    const list = failures.get(address) || [];

    list.push(Date.now());
    failures.set(address, list);
  }

  function dropSessions(name, keepToken) {
    const keep = keepToken ? tokenKey(keepToken) : null;
    const sessions = {};

    for (const [key, value] of Object.entries(readJson(sessionsFile, {}))) {
      if (value.user !== name || key === keep) {
        sessions[key] = value;
      }
    }
    writeJson(sessionsFile, sessions);
  }

  function newSession(name) {
    // base64url by hand: Node before 15.7 has no 'base64url' encoding
    const token = crypto.randomBytes(32).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const now = Date.now();
    const limit = now - SESSION_DAYS * DAY_MS;
    const sessions = {};

    for (const [key, value] of Object.entries(readJson(sessionsFile, {}))) {
      if ((value.seen || 0) > limit) {
        sessions[key] = value;
      }
    }
    sessions[tokenKey(token)] = { user: name, created: now, seen: now };
    writeJson(sessionsFile, sessions);
    return token;
  }

  return {
    register(user, password, address) {
      return locked(async () => {
        const name = cleanName(user);
        const secret = checkPassword(password);

        checkRate(address);

        const users = readJson(usersFile, {});

        if (users[name]) {
          fail(address);
          throw new ApiError(409, 'name_taken');
        }

        const salt = crypto.randomBytes(16).toString('hex');

        const code = newRecoveryCode();

        users[name] = { salt: salt, hash: await hashPassword(secret, salt, PBKDF2_ITERATIONS), iterations: PBKDF2_ITERATIONS, created: Date.now(), recovery: await secretRecord(cleanCode(code)) };
        writeJson(usersFile, users);
        return { token: newSession(name), user: name, recovery: code };
      });
    },

    login(user, password, address) {
      return locked(async () => {
        checkRate(address);

        let name = '';

        try {
          name = cleanName(user);
        } catch (error) {
          fail(address);
          throw new ApiError(401, 'wrong_login');
        }

        const entry = readJson(usersFile, {})[name];

        if (!entry) {
          // The same time as a real check, so names cannot be guessed by timing
          await hashPassword(String(password), crypto.randomBytes(16).toString('hex'), PBKDF2_ITERATIONS);
          fail(address);
          throw new ApiError(401, 'wrong_login');
        }
        if (!sameText(await hashPassword(String(password), entry.salt, entry.iterations), entry.hash)) {
          fail(address);
          throw new ApiError(401, 'wrong_login');
        }
        failures.delete(address);
        return { token: newSession(name), user: name };
      });
    },

    // Forgotten password: the recovery code sets a new one (and a new code); all phones sign out
    recover(user, code, password, address) {
      return locked(async () => {
        checkRate(address);

        let name = '';

        try {
          name = cleanName(user);
        } catch (error) {
          fail(address);
          throw new ApiError(401, 'wrong_code');
        }

        const secret = checkPassword(password);
        const users = readJson(usersFile, {});
        const entry = users[name];
        const stored = entry && entry.recovery;

        if (!stored) {
          await hashPassword('x', crypto.randomBytes(16).toString('hex'), PBKDF2_ITERATIONS);
          fail(address);
          throw new ApiError(401, 'wrong_code');
        }
        if (!sameText(await hashPassword(cleanCode(code), stored.salt, stored.iterations), stored.hash)) {
          fail(address);
          throw new ApiError(401, 'wrong_code');
        }
        failures.delete(address);

        const newCode = newRecoveryCode();

        Object.assign(entry, await secretRecord(secret));
        entry.recovery = await secretRecord(cleanCode(newCode));
        writeJson(usersFile, users);
        dropSessions(name, null);
        return { token: newSession(name), user: name, recovery: newCode };
      });
    },

    // From a signed-in phone; the other phones of the account have to sign in again
    changePassword(name, password, token) {
      return locked(async () => {
        const secret = checkPassword(password);
        const users = readJson(usersFile, {});

        Object.assign(users[name], await secretRecord(secret));
        writeJson(usersFile, users);
        dropSessions(name, token);
        return {};
      });
    },

    newRecovery(name) {
      return locked(async () => {
        const code = newRecoveryCode();
        const users = readJson(usersFile, {});

        users[name].recovery = await secretRecord(cleanCode(code));
        writeJson(usersFile, users);
        return { recovery: code };
      });
    },

    userFor(token) {
      return locked(() => {
        if (!token) {
          throw new ApiError(401, 'no_session');
        }

        const sessions = readJson(sessionsFile, {});
        const entry = sessions[tokenKey(token)];

        if (!entry) {
          throw new ApiError(401, 'no_session');
        }
        if (Date.now() - (entry.seen || 0) > DAY_MS) {
          entry.seen = Date.now();
          writeJson(sessionsFile, sessions);
        }
        return entry.user;
      });
    },

    logout(token) {
      return locked(() => {
        const sessions = readJson(sessionsFile, {});
        const key = tokenKey(token || '');

        if (sessions[key]) {
          delete sessions[key];
          writeJson(sessionsFile, sessions);
        }
        return {};
      });
    },

    subscribe(name, fn) {
      let subs = subscribers.get(name);

      if (!subs) {
        subs = new Set();
        subscribers.set(name, subs);
      }
      subs.add(fn);
      return () => {
        subs.delete(fn);
        if (subs.size === 0) {
          subscribers.delete(name);
        }
      };
    },

    getLive(name) {
      return locked(() => {
        const stored = readJson(dataFile(name), { rev: 0, updated: 0, data: null });
        const entry = liveEntry(name);
        const babies = Object.assign({}, entry.babies);

        if (Object.keys(babies).length === 0 && stored.data && typeof stored.data === 'object') {
          babies.main = { live_feed: stored.data.live_feed || null, nap: stored.data.nap || null };
          const twins = stored.data.twins && typeof stored.data.twins === 'object' ? stored.data.twins : {};

          for (const [tid, part] of Object.entries(twins)) {
            if (part && typeof part === 'object') {
              babies[tid] = { live_feed: part.live_feed || null, nap: part.nap || null };
            }
          }
        }
        return { rev: stored.rev, live_rev: entry.live_rev, babies: babies };
      });
    },

    putLive(name, babyId, liveFeed, nap) {
      return locked(() => {
        const bid = String(babyId || 'main').slice(0, 32);
        const stored = readJson(dataFile(name), { rev: 0, updated: 0, data: null });
        const entry = liveEntry(name);

        entry.live_rev++;
        const slot = entry.babies[bid] || {};

        if (liveFeed && typeof liveFeed === 'object') {
          slot.live_feed = liveFeed;
        }
        if (nap && typeof nap === 'object') {
          slot.nap = nap;
        }
        entry.babies[bid] = slot;
        const ev = { rev: stored.rev, live_rev: entry.live_rev, baby: bid, live_feed: slot.live_feed || null, nap: slot.nap || null };

        broadcast(name, ev);
        return { rev: ev.rev, live_rev: ev.live_rev };
      });
    },

    getData(name) {
      return locked(() => {
        const stored = readJson(dataFile(name), { rev: 0, updated: 0, data: null });

        return { rev: stored.rev, updated: stored.updated, data: stored.data };
      });
    },

    putData(name, baseRev, data, size) {
      return locked(() => {
        if (size > DATA_MAX_BYTES) {
          throw new ApiError(413, 'too_big');
        }
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
          throw new ApiError(400, 'bad_data');
        }

        const file = dataFile(name);
        const stored = readJson(file, { rev: 0, updated: 0, data: null });

        if (baseRev !== stored.rev) {
          // Another phone uploaded first: the app reads, merges and tries again
          throw new ApiError(409, 'stale');
        }

        const next = { rev: stored.rev + 1, updated: Date.now(), data: data };

        writeJson(file, next);
        const entry = liveEntry(name);

        entry.live_rev++;
        entry.babies.main = { live_feed: data.live_feed || null, nap: data.nap || null };
        broadcast(name, { rev: next.rev, live_rev: entry.live_rev, baby: 'main', live_feed: data.live_feed || null, nap: data.nap || null });
        return { rev: next.rev, updated: next.updated };
      });
    },

    // ---- files (diary photos): one folder per account
    putFile(name, fileName, body) {
      const file = fileOf(name, fileName);

      if (body.length === 0) {
        throw new ApiError(400, 'empty');
      }
      return locked(() => {
        writeBytes(file, body);
        return { name: fileName, size: body.length, updated: Date.now() };
      });
    },

    getFile(name, fileName) {
      const file = fileOf(name, fileName);

      try {
        return fs.readFileSync(file);
      } catch (error) {
        if (error.code === 'ENOENT') {
          throw new ApiError(404, 'no_file');
        }
        throw error;
      }
    },

    deleteFile(name, fileName) {
      const file = fileOf(name, fileName);

      return locked(() => {
        try {
          fs.unlinkSync(file);
        } catch (error) {
          if (error.code !== 'ENOENT') {
            throw error;
          }
        }
        return {};
      });
    },

    listFiles(name) {
      const dir = path.join(folder, 'files', userId(name));
      let entries = [];

      try {
        entries = fs.readdirSync(dir).sort();
      } catch (error) {
        if (error.code !== 'ENOENT') {
          throw error;
        }
      }
      return {
        files: entries.filter((entry) => !entry.startsWith('.')).map((entry) => {
          const info = fs.statSync(path.join(dir, entry));

          return info.isFile() ? { name: entry, size: info.size, updated: Math.floor(info.mtimeMs) } : null;
        }).filter(Boolean),
      };
    },
  };
}

// A file's bytes (PUT /api/files/<name>)
function readRaw(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;

    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > FILE_MAX_BYTES) {
        reject(new ApiError(413, 'too_big'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;

    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > BODY_MAX_BYTES) {
        reject(new ApiError(413, 'too_big'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (size === 0) {
        resolve({ value: {}, size: 0 });
        return;
      }
      try {
        const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));

        if (!value || typeof value !== 'object' || Array.isArray(value)) {
          throw new Error('not an object');
        }
        resolve({ value: value, size: size });
      } catch (error) {
        reject(new ApiError(400, 'bad_json'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, value, etag) {
  const body = Buffer.from(JSON.stringify(value));
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  };

  if (etag) {
    headers.ETag = etag;
  }
  res.writeHead(status, headers);
  res.end(body);
}

function bearer(req) {
  const header = req.headers.authorization || '';

  if (header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  const qIndex = (req.url || '').indexOf('?');

  if (qIndex >= 0) {
    try {
      const token = new URLSearchParams(req.url.slice(qIndex + 1)).get('token');

      if (token) {
        return token.trim();
      }
    } catch (e) {
      // Ignore
    }
  }
  return '';
}

/**
 * Returns a handler (req, res) => boolean: true when it answered (an /api/ request),
 * false for anything else, so the caller serves its own files.
 */
function createBabycareApi(options) {
  const settings = Object.assign({ dataDir: path.join(process.cwd(), 'babycare-data'), httpsPort: 0 }, options || {});
  const store = createStore(settings.dataDir);

  async function answer(req, res, route) {
    const method = req.method;
    const address = req.socket.remoteAddress || '';
    let result = null;

    if (method === 'GET' && route === '/api/ping') {
      // A number, or a function when the HTTPS port is only known after start
      const port = typeof settings.httpsPort === 'function' ? settings.httpsPort() : settings.httpsPort;

      result = { accounts: true, https: Number(port) || 0, files: true, files_max: FILE_MAX_BYTES, live: true, sse: true };
    } else if (method === 'GET' && route === '/api/events') {
      const user = await store.userFor(bearer(req));

      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      const initLive = await store.getLive(user);

      res.write(`event: sync\ndata: ${JSON.stringify(initLive)}\n\n`);
      const unsub = store.subscribe(user, (ev) => {
        try {
          res.write(`event: sync\ndata: ${JSON.stringify(ev)}\n\n`);
        } catch (e) {
          // Ignore
        }
      });
      const keepalive = setInterval(() => {
        try {
          res.write(': keepalive\n\n');
        } catch (e) {
          // Ignore
        }
      }, 25000);

      req.on('close', () => {
        clearInterval(keepalive);
        unsub();
      });
      return;
    } else if (method === 'GET' && route === '/api/live') {
      result = await store.getLive(await store.userFor(bearer(req)));
      const etag = `"live-${result.rev}-${result.live_rev}"`;

      if ((req.headers['if-none-match'] || '').trim() === etag) {
        res.writeHead(304, { ETag: etag, 'Cache-Control': 'no-store' });
        res.end();
        return;
      }
      result.ok = true;
      sendJson(res, 200, result, etag);
      return;
    } else if (method === 'PUT' && route === '/api/live') {
      const user = await store.userFor(bearer(req));
      const body = (await readBody(req)).value;

      result = await store.putLive(user, body.baby, body.live_feed, body.nap);
    } else if (method === 'GET' && route === '/api/files') {
      result = store.listFiles(await store.userFor(bearer(req)));
    } else if (route.startsWith('/api/files/')) {
      const user = await store.userFor(bearer(req));
      let name = '';

      try {
        name = decodeURIComponent(route.slice('/api/files/'.length));
      } catch (error) {
        throw new ApiError(400, 'bad_name');
      }
      if (method === 'PUT') {
        result = await store.putFile(user, name, await readRaw(req));
      } else if (method === 'GET') {
        const body = store.getFile(user, name);

        res.writeHead(200, {
          'Content-Type': fileType(name),
          'Content-Length': body.length,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(body);
        return;
      } else if (method === 'DELETE') {
        result = await store.deleteFile(user, name);
      } else {
        throw new ApiError(405, 'method');
      }
    } else if (method === 'POST' && route === '/api/register') {
      const body = (await readBody(req)).value;

      result = await store.register(body.user, body.password, address);
    } else if (method === 'POST' && route === '/api/login') {
      const body = (await readBody(req)).value;

      result = await store.login(body.user, body.password, address);
    } else if (method === 'POST' && route === '/api/recover') {
      const body = (await readBody(req)).value;

      result = await store.recover(body.user, body.code, body.password, address);
    } else if (method === 'POST' && route === '/api/password') {
      const token = bearer(req);
      const user = await store.userFor(token);
      const body = (await readBody(req)).value;

      result = await store.changePassword(user, body.password, token);
    } else if (method === 'POST' && route === '/api/recovery') {
      result = await store.newRecovery(await store.userFor(bearer(req)));
    } else if (method === 'POST' && route === '/api/logout') {
      result = await store.logout(bearer(req));
    } else if (method === 'GET' && route === '/api/data') {
      result = await store.getData(await store.userFor(bearer(req)));
      const etag = `"rev-${result.rev}"`;

      if ((req.headers['if-none-match'] || '').trim() === etag) {
        res.writeHead(304, { ETag: etag, 'Cache-Control': 'no-store' });
        res.end();
        return;
      }
      result.ok = true;
      sendJson(res, 200, result, etag);
      return;
    } else if (method === 'PUT' && route === '/api/data') {
      const user = await store.userFor(bearer(req));
      const body = await readBody(req);

      if (!Number.isInteger(body.value.rev)) {
        throw new ApiError(400, 'bad_rev');
      }
      result = await store.putData(user, body.value.rev, body.value.data, body.size);
      result.ok = true;
      sendJson(res, 200, result, `"rev-${result.rev}"`);
      return;
    } else {
      throw new ApiError(404, 'not_found');
    }
    result.ok = true;
    sendJson(res, 200, result);
  }

  return function babycareApi(req, res) {
    // Works with the page at the site root or in a sub-folder (…/babyfeed/api/ping).
    // Never throws: it runs inside someone else's server.
    const pathname = (req.url || '').split('?')[0];
    const index = pathname.indexOf('/api/');

    if (index < 0) {
      return false;
    }
    answer(req, res, pathname.slice(index)).catch((error) => {
      if (error instanceof ApiError) {
        sendJson(res, error.status, { ok: false, error: error.code });
      } else {
        console.error('babycare api error:', error);
        sendJson(res, 500, { ok: false, error: 'server' });
      }
    });
    return true;
  };
}

module.exports = createBabycareApi;
module.exports.createBabycareApi = createBabycareApi;
