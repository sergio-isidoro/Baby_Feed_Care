'use strict';

// ---------------------------------------------------------------- Little effects for the Extras buttons

// Music notes rising from a box while the lullaby plays
function notesFloat(anchor, count) {
  if (!anchor || !anchor.isConnected || reducedMotion() || document.visibilityState === 'hidden') {
    return;
  }

  const box = anchor.getBoundingClientRect();

  for (let i = 0; i < count; i++) {
    const note = image(fxEl, 'art_note', 'art note-float');
    const size = 16 + Math.random() * 12;

    note.style.cssText = `left:${(box.left + box.width * (0.15 + Math.random() * 0.7)).toFixed(0)}px;top:${(box.top + box.height * 0.6).toFixed(0)}px;`
      + `width:${size.toFixed(0)}px;height:${size.toFixed(0)}px;--dx:${((Math.random() - 0.5) * 60).toFixed(0)}px;--rise:${(90 + Math.random() * 80).toFixed(0)}px;`
      + `animation-delay:${(Math.random() * 600).toFixed(0)}ms`;
    setTimeout(function () {
      note.remove();
    }, 4000);
  }
}

// ---------------------------------------------------------------- Night light


function lightColor() {
  return LIGHT_COLORS[Math.min(config.light_color, LIGHT_COLORS.length - 1)];
}

function textOn(color) {
  const red = parseInt(color.slice(1, 3), 16);
  const green = parseInt(color.slice(3, 5), 16);
  const blue = parseInt(color.slice(5, 7), 16);

  return (red * 299 + green * 587 + blue * 114) / 1000 > 140 ? '#3A2A2A' : '#FFFFFF';
}

function lightUpdate() {
  if (lightRefs === null) {
    return;
  }
  lightRefs.root.style.background = lightColor();
  for (let i = 0; i < LIGHT_COLORS.length; i++) {
    lightRefs.swatches[i].classList.toggle('on', i === config.light_color);
  }
  lightRefs.slider.value = String(config.light_level);
  backlightSet(config.light_level);
}

function lightPanelShow(show) {
  lightRefs.panel.hidden = !show;
}

function lightTick() {
  if (lightRefs !== null && !lightRefs.panel.hidden && inactiveMs() > LIGHT_PANEL_HIDE_MS) {
    lightPanelShow(false);
  }
  lullabyUpdate();
  soundsUpdate();
  if (lightRefs !== null && lullabyPlaying() && Date.now() % 3000 < 1000) {
    notesFloat(lightRefs.notes, 2);
  }
}

// Stars and little moons turning slowly over the colour, like a projector
function lightSkyBuild(root) {
  const sky = add(root, el('div', 'light-sky'));
  const wheel = add(sky, el('div', 'wheel'));
  const star = '<svg viewBox="0 0 20 20" width="SIZE" height="SIZE"><path d="M10 1 L12.6 7 L19 7.5 L14 11.6 L15.7 18 L10 14.5 L4.3 18 L6 11.6 L1 7.5 L7.4 7 Z" fill="#fffbe8"/></svg>';
  const moon = '<svg viewBox="0 0 20 20" width="SIZE" height="SIZE"><path d="M13 2 A8.5 8.5 0 1 0 18 15 A7 7 0 0 1 13 2 Z" fill="#fffbe8"/></svg>';

  for (let i = 0; i < 46; i++) {
    const size = i % 9 === 0 ? 34 : 10 + Math.round(Math.random() * 16);

    wheel.insertAdjacentHTML('beforeend', (i % 9 === 0 ? moon : star).replace(/SIZE/g, String(size)));

    const node = wheel.lastElementChild;

    node.style.left = `${(Math.random() * 96).toFixed(1)}%`;
    node.style.top = `${(Math.random() * 96).toFixed(1)}%`;
    node.style.animationDelay = `${(Math.random() * 3).toFixed(1)}s`;
  }
  return sky;
}

function lightStarsCb() {
  config.light_stars = config.light_stars ? 0 : 1;
  storeSaveConfig();
  if (lightRefs !== null) {
    if (lightRefs.sky) {
      lightRefs.sky.remove();
      lightRefs.sky = null;
    }
    if (config.light_stars) {
      lightRefs.sky = lightSkyBuild(lightRefs.root);
      lightRefs.root.insertBefore(lightRefs.sky, lightRefs.root.firstChild);
    }
    lightRefs.starsButton.classList.toggle('primary', config.light_stars !== 0);
  }
}

function lightToggleCb(event) {
  if (lightRefs !== null && event.target === lightRefs.root) {
    lightPanelShow(lightRefs.panel.hidden);
  }
}

function lightSwatchCb(index) {
  return function () {
    config.light_color = index;
    storeSaveConfig();
    lightUpdate();
  };
}

// Follow the finger at once, but only save when it lets go
function lightLevelCb(event) {
  config.light_level = Number(event.target.value);
  backlightSet(config.light_level);
}

function lightLevelSaveCb() {
  storeSaveConfig();
}

function lightClose() {
  const layer = document.querySelector('.light');

  if (layer !== null) {
    layer.remove();
  }
  lightRefs = null;
  keepAwake(false);
  applyBrightness();
}

function extrasLightCb() {
  clickSound();
  go(SCREEN_LIGHT);
}

function lightExitCb() {
  go(SCREEN_EXTRAS);
}

function lightShow() {
  const root = add(document.body, el('div', 'light'));
  const panel = add(root, el('div', 'light-panel'));
  const swatches = add(panel, el('div', 'light-swatches'));
  const refs = { root: root, panel: panel, swatches: [] };

  root.addEventListener('click', lightToggleCb);
  if (config.light_stars) {
    refs.sky = lightSkyBuild(root);
    root.insertBefore(refs.sky, panel);
  }
  refs.notes = add(root, el('div', ''));
  refs.notes.style.cssText = 'position:absolute;left:30%;right:30%;top:30%;height:30%;pointer-events:none';
  for (let i = 0; i < LIGHT_COLORS.length; i++) {
    const swatch = button(swatches, 'swatch', undefined, lightSwatchCb(i));

    swatch.style.background = LIGHT_COLORS[i];
    refs.swatches.push(swatch);
  }
  buttonIcon(panel, 'dark light-exit small', 'close', T('Exit', 'Sair', 'Salir', 'Quitter', 'Beenden', 'Esci'), lightExitCb);
  refs.starsButton = button(swatches, config.light_stars ? 'primary small-text' : 'dark small-text', T(`Stars`, `Estrelas`, `Estrellas`, `Étoiles`, `Sterne`, `Stelle`), lightStarsCb);

  const lower = add(panel, el('div', 'light-lower'));
  const level = add(lower, el('div', 'light-level'));

  label(level, 'small', T('Brightness', 'Brilho', 'Brillo', 'Luminosité', 'Helligkeit', 'Luminosità'));
  refs.slider = add(level, el('input', 'slider'));
  refs.slider.type = 'range';
  refs.slider.min = '1';
  refs.slider.max = '100';
  refs.slider.addEventListener('input', lightLevelCb);
  refs.slider.addEventListener('change', lightLevelSaveCb);

  const song = add(lower, el('div', 'light-song'));
  const title = add(song, el('div', 'song-title'));

  image(title, 'art_note');

  const songLabel = el('button', 'song-name');

  songLabel.type = 'button';
  songLabel.style.color = '#fff';
  songLabel.addEventListener('click', lullabySongCb);
  pickerRow(title, songLabel, 'dark', lullabyStep).style.flex = '1';
  lullabyCreate(song, 'dark', songLabel);

  const sound = add(lower, el('div', 'light-song'));

  soundsCreate(sound, 'dark').style.color = '#fff';

  lightRefs = refs;
  screenEl.textContent = '';
  navBuild(-1);
  keepAwake(true);
  lightUpdate();
  setTick(lightTick);
}

// ---------------------------------------------------------------- Account and sync

/*
 * The server keeps one copy of the account's data with a revision number. A phone
 * reads it, merges it with its own (records by id, the newest change wins, deletions
 * are remembered), uploads the result with the revision it read, and starts again if
 * another phone uploaded in between (HTTP 409). Phones work offline and catch up later.
 * The running feed timer stays on the phone that started it; the feed appears
 * everywhere once it is finished.
 */

const ACCOUNT_KEY = 'baby-feed-care.account';
const SYNC_DELAY_MS = 1500;
const SYNC_PERIOD_MS = 5000;
const REMOVED_KEEP_MS = 90 * 86400000;
const API_TIMEOUT_MS = 10000;

let account = null;
let accountsAvailable = false;
// The server keeps diary photos as files (api/ping "files"), remembered for a start without the network
let serverFiles = phoneGet('server-files') === true;
// The largest file it takes (api/ping "files_max"; 0 = not said)
let serverFilesMax = Number(phoneGet('server-files-max')) || 0;
let serverLive = false;
let serverSse = false;
let dataEtag = '';
let liveEtag = '';
let lastSyncedPayload = '';
let sseSource = null;
// The server's HTTPS port (0 = none): a secure page can keep the screen on (Wake Lock)
let httpsPort = 0;
// A secure address with a certificate every phone trusts (Let's Encrypt for <name>.duckdns.org): no install
let secureLink = '';
let applyingRemote = false;
// The round in progress, and the one waiting for it (at most one: later calls share it)
let syncRunning = null;
let syncQueued = null;
let syncTimer = null;
let syncStatus = '';
let refreshPending = false;

function accountLoad() {
  try {
    const raw = window.localStorage.getItem(ACCOUNT_KEY);

    account = raw ? JSON.parse(raw) : null;
  } catch (error) {
    account = null;
  }
  if (account !== null && (typeof account.token !== 'string' || typeof account.user !== 'string')) {
    account = null;
  }
}

function accountSave() {
  try {
    if (account === null) {
      window.localStorage.removeItem(ACCOUNT_KEY);
    } else {
      window.localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
    }
  } catch (error) {
    // Private mode: the session lasts until the page closes
  }
}

function apiCall(method, path, body, token, extraHeaders) {
  const controller = window.AbortController ? new AbortController() : null;
  const timer = controller ? setTimeout(function () {
    controller.abort();
  }, API_TIMEOUT_MS) : null;
  const headers = Object.assign({ 'Content-Type': 'application/json' }, extraHeaders || {});

  const bearer = token !== undefined ? token : (account !== null ? account.token : '');

  if (bearer) {
    headers.Authorization = 'Bearer ' + bearer;
  }
  return fetch(path, {
    method: method,
    headers: headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
    signal: controller ? controller.signal : undefined,
  }).then(function (response) {
    if (response.status === 304) {
      return { ok: true, status: 304, notModified: true, etag: response.headers.get('ETag') || '' };
    }
    return response.json().catch(function () {
      return {};
    }).then(function (json) {
      json.status = response.status;
      json.etag = response.headers.get('ETag') || '';
      return json;
    });
  }).finally(function () {
    clearTimeout(timer);
  });
}

// ---- Signing in without the server (an account already used on this phone)
// Each sign-in with the server keeps, in IndexedDB, a key made from the password (PBKDF2; the
// password itself is never stored) and a small value locked with it. Signing out locks a copy of
// this phone's data with that key before the phone is emptied. Without the server, the same name
// and password open it again (a wrong password cannot unlock it); the first sync that reaches the
// server then signs in for real with the password typed, kept in memory only.
const VAULT_DB = 'baby-feed-care-vault';
const VAULT_ITERATIONS = 150000;
const VAULT_CHECK = 'baby-feed-care';
// Typed at a sign-in without the server: used once, when the server answers again
let offlinePassword = '';

function vaultSupported() {
  return Boolean(window.crypto && window.crypto.subtle && window.indexedDB && window.TextEncoder);
}

function vaultDb() {
  return new Promise(function (resolve, reject) {
    const request = window.indexedDB.open(VAULT_DB, 1);

    request.onupgradeneeded = function () {
      request.result.createObjectStore('users');
      request.result.createObjectStore('keys');
    };
    request.onsuccess = function () {
      resolve(request.result);
    };
    request.onerror = function () {
      reject(request.error);
    };
  });
}

// One read, write or delete in a store of the vault database
function vaultDo(store, mode, act) {
  return vaultDb().then(function (db) {
    return new Promise(function (resolve, reject) {
      const tx = db.transaction(store, mode);
      const request = act(tx.objectStore(store));

      tx.oncomplete = function () {
        db.close();
        resolve(request ? request.result : undefined);
      };
      tx.onerror = function () {
        db.close();
        reject(tx.error);
      };
    });
  });
}

function vaultGet(store, key) {
  return vaultDo(store, 'readonly', function (objects) {
    return objects.get(key);
  });
}

function vaultPut(store, key, value) {
  return vaultDo(store, 'readwrite', function (objects) {
    return objects.put(value, key);
  });
}

function vaultDelete(store, key) {
  return vaultDo(store, 'readwrite', function (objects) {
    return objects.delete(key);
  });
}

function vaultDerive(password, salt) {
  return window.crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']).then(function (base) {
    return window.crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: VAULT_ITERATIONS, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  });
}

function vaultEncrypt(key, text) {
  const iv = window.crypto.getRandomValues(new Uint8Array(12));

  return window.crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(text)).then(function (data) {
    return { iv: iv, data: data };
  });
}

function vaultDecrypt(key, box) {
  return window.crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.iv }, key, box.data).then(function (data) {
    return new TextDecoder().decode(data);
  });
}

// After a sign-in with the server (or a new password): a fresh key for this name
function vaultRemember(user, password) {
  if (!vaultSupported() || !user || !password) {
    return Promise.resolve();
  }

  const salt = window.crypto.getRandomValues(new Uint8Array(16));

  return vaultDerive(password, salt).then(function (key) {
    return vaultEncrypt(key, VAULT_CHECK).then(function (check) {
      return vaultPut('users', user, { salt: salt, check: check, box: null, saved: 0 });
    }).then(function () {
      return vaultPut('keys', user, key);
    });
  }).catch(noop);
}

// Signing out: this phone's data locked with the account's key, then the key is dropped
function vaultLock(user) {
  if (!vaultSupported() || !user) {
    return Promise.resolve();
  }

  const rev = account !== null ? account.rev : 0;
  const synced = account !== null ? account.synced : 0;

  return vaultGet('keys', user).then(function (key) {
    if (!key) {
      return null;
    }

    let snapshot = '';

    try {
      snapshot = JSON.stringify({ store: window.localStorage.getItem(STORAGE_KEY), babies: window.localStorage.getItem(BABIES_KEY), rev: rev, synced: synced });
    } catch (error) {
      return null;
    }
    return vaultEncrypt(key, snapshot).then(function (box) {
      return vaultGet('users', user).then(function (record) {
        if (!record) {
          return null;
        }
        record.box = box;
        record.saved = Date.now();
        return vaultPut('users', user, record);
      });
    });
  }).then(function () {
    return vaultDelete('keys', user);
  }).catch(noop);
}

// The name and password open the vault: { name, key, record }, or rejects with { error }
function vaultOpen(user, password) {
  const name = String(user || '').trim().toLowerCase();

  if (!vaultSupported() || name === '') {
    return Promise.reject({ error: 'offline_unknown' });
  }
  return vaultGet('users', name).then(function (record) {
    if (!record) {
      throw { error: 'offline_unknown' };
    }
    return vaultDerive(String(password || ''), record.salt).then(function (key) {
      return vaultDecrypt(key, record.check).then(function (text) {
        if (text !== VAULT_CHECK) {
          throw { error: 'wrong_login' };
        }
        return { name: name, key: key, record: record };
      }, function () {
        throw { error: 'wrong_login' };
      });
    });
  }, function (error) {
    throw error && error.error ? error : { error: 'offline_unknown' };
  });
}

// Signing in without the server: the copy kept at sign-out comes back (unless the phone still has
// this account's own data), and the account waits for the server with no session yet
function offlineSignIn(user, password) {
  return vaultOpen(user, password).then(function (opened) {
    const ownData = lostUser === opened.name && config.setup_done !== 0;
    const restore = !ownData && opened.record.box
      ? vaultDecrypt(opened.key, opened.record.box).then(JSON.parse)
      : Promise.resolve(null);

    return restore.then(function (snapshot) {
      if (snapshot !== null && snapshot.store) {
        try {
          window.localStorage.setItem(STORAGE_KEY, snapshot.store);
          if (snapshot.babies) {
            window.localStorage.setItem(BABIES_KEY, snapshot.babies);
          } else {
            window.localStorage.removeItem(BABIES_KEY);
          }
        } catch (error) {
          // No room: the phone starts empty and the sync brings the account
        }
        feedReset();
        babiesLoad();
        storeInit();
        sharedSnapshot = sharedValues();
        feedRestore();
        buzzerSetVolume(config.volume);
      } else if (!ownData && lostUser && lostUser !== opened.name) {
        feedReset();
        storeFactoryReset();
      }
      lostUser = '';
      offlinePassword = String(password || '');
      account = { user: opened.name, token: '', rev: snapshot ? snapshot.rev || 0 : 0, synced: snapshot ? snapshot.synced || 0 : 0, offline: true };
      accountSave();
      syncStatus = 'offline';
      return vaultPut('keys', opened.name, opened.key).catch(noop);
    });
  });
}

// The reply of a request that never reached the server (no network, server off or unreachable)
function replyUnreachable(reply) {
  return !reply || typeof reply.status !== 'number' || reply.status === 0 || reply.status === 502
    || reply.status === 503 || reply.status === 504;
}

// The login form: with the server, or without it for an account already used on this phone
function signInOrOffline(path, user, password) {
  return apiCall('POST', path, { user: user, password: password }).then(function (reply) {
    if (reply && reply.ok === true) {
      vaultRemember(reply.user, password);
      return accountSignedIn(reply);
    }
    // The server said no (wrong password, name taken...): that answer stands
    if (!replyUnreachable(reply)) {
      throw reply;
    }
    return signInOffline(path, user, password, reply);
  }, function (failure) {
    return signInOffline(path, user, password, failure);
  });
}

function signInOffline(path, user, password, failure) {
  if (path !== 'api/login') {
    throw failure;
  }
  return offlineSignIn(user, password).then(function () {
    loginDone();
    toast(T(`Signed in without a connection: everything stays on the phone and goes to the server as soon as it answers.`, `Entraste sem ligação: fica tudo no telemóvel e vai para o servidor assim que ele responder.`, `Entraste sin conexión: todo queda en el móvil y va al servidor en cuanto responda.`, `Connectée sans connexion : tout reste sur le téléphone et part au serveur dès qu'il répond.`, `Ohne Verbindung angemeldet: Alles bleibt auf dem Handy und geht an den Server, sobald er antwortet.`, `Accesso senza connessione: tutto resta sul telefono e va al server appena risponde.`));
  });
}

// Before a sync: a phone signed in without the server gets a real session first (with the password
// typed then, or a new sign-in when the page was reloaded meanwhile)
function syncStart() {
  if (account === null || !account.offline) {
    return syncRound(0);
  }
  if (offlinePassword !== '') {
    return apiCall('POST', 'api/login', { user: account.user, password: offlinePassword }, '').then(function (reply) {
      if (reply.ok !== true) {
        if (reply.status === 401) {
          // The password changed on another phone meanwhile
          offlinePassword = '';
          throw { status: 401, offline: true };
        }
        throw reply;
      }
      account.token = reply.token;
      delete account.offline;
      vaultRemember(account.user, offlinePassword);
      offlinePassword = '';
      accountSave();
      pushRestore();
      return syncRound(0);
    });
  }
  return apiCall('GET', 'api/ping', undefined, '').then(function (reply) {
    if (reply.ok === true) {
      throw { status: 401, offline: true };
    }
    throw reply;
  });
}

// The app is served by the babycare server (not opened from a file): it has /api
// 'yes', 'no' (served without accounts, or opened as a file) or 'offline'
function accountsCheck() {
  if (!/^https?:$/.test(window.location.protocol)) {
    return Promise.resolve('no');
  }
  return apiCall('GET', 'api/ping').then(function (reply) {
    accountsAvailable = reply.ok === true && reply.accounts === true;
    httpsPort = Number(reply.https) || 0;
    secureLink = typeof reply.secure_url === 'string' && /^https:\/\//.test(reply.secure_url) ? reply.secure_url : '';
    pushKey = typeof reply.push === 'string' ? reply.push : '';
    if (reply.ok === true) {
      serverFilesSet(reply.files === true, reply.files_max);
      serverLive = reply.live === true;
      serverSse = reply.sse === true;
      if (serverSse && account !== null && !account.offline) {
        sseStart();
      }
    }
    if (accountsAvailable) {
      return 'yes';
    }
    return reply.status === 404 ? 'no' : 'offline';
  }, function () {
    return 'offline';
  });
}

// ---- what is shared

// The whole account: the first baby at the top (as before twins), the others under "twins"
function syncPayload() {
  const payload = withBaby('main', babyPayload);
  const twins = {};

  for (const id of babies.order) {
    if (id !== 'main') {
      twins[id] = withBaby(id, babyPayload);
    }
  }
  return Object.assign(payload, { twins: twins, twins_order: babies.order.slice(), twins_gone: Object.assign({}, babies.gone) });
}

function babyPayload() {
  const baby = { mt: state.baby_mt || 0, fmt: state.cfg_mt || {} };

  for (const key of SHARED_KEYS) {
    baby[key] = config[key];
  }
  return {
    v: 1,
    feeds: history,
    naps: naps,
    days: days,
    removed: removed,
    baby: baby,
    nap: { start: state.nap_start, last: state.last_nap_seconds, mt: state.nap_mt || 0, device: state.nap_device || '' },
    live_feed: state.live_feed || null,
    more: serverFiles ? moreForSync() : more,
    marks: marks,
  };
}

function mergeRecords(local, remote, cap) {
  const byId = new Map();

  for (const record of local) {
    byId.set(record.id, record);
  }
  for (const record of Array.isArray(remote) ? remote : []) {
    if (!record || typeof record.id !== 'string' || typeof record.start !== 'number') {
      continue;
    }

    const mine = byId.get(record.id);

    if (mine === undefined || (record.mt || 0) > (mine.mt || 0)) {
      const copy = Object.assign({}, record);

      // A diary photo travels as a file: this phone's copy stays while the picture is the same
      if (mine !== undefined && mine.photo && !copy.photo && copy.photo_file && copy.photo_file === photoName(mine)) {
        copy.photo = mine.photo;
      }
      byId.set(record.id, copy);
    }
  }

  const list = Array.from(byId.values()).filter(function (record) {
    return !(record.id in removed);
  });

  list.sort(function (a, b) {
    return b.start - a.start;
  });
  return list.slice(0, cap);
}

function mergeDays(remote) {
  for (const record of Array.isArray(remote) ? remote : []) {
    if (!record || typeof record.day !== 'number') {
      continue;
    }

    let mine = storeDayFind(record.day);

    if (mine === null) {
      mine = { day: record.day, wet: 0, dirty: 0, water: 0, mt: {} };
      days.push(mine);
    }
    for (const key of DAY_FIELDS) {
      const theirs = (record.mt && record.mt[key]) || 0;

      if (theirs > (mine.mt[key] || 0)) {
        mine[key] = key === 'poop' ? (record.poop || '') : record[key];
        mine.mt[key] = theirs;
      }
    }
  }
  days.sort(function (a, b) {
    return b.day - a.day;
  });
  days = days.slice(0, DAY_LENGTH);
}

// The newest feed sets "last breast" and the next-feed countdown, as on the phone that logged it;
// a bottle given later counts for the countdown too
function recomputeLastFeedAll() {
  if (feedActive()) {
    return;
  }
  feedApplyLastEnd(computeLastFeedEnd());
}

function recomputeLastFeed() {
  if (feedActive()) {
    return false;
  }

  const newest = history[0];
  const end = computeLastFeedEnd();
  const side = newest ? (newest.endedRight ? SIDE_RIGHT : SIDE_LEFT) : SIDE_NONE;
  const sideChanged = side !== state.last_side;

  state.last_side = side;
  const endChanged = feedApplyLastEnd(end);

  return endChanged || sideChanged;
}

// Merges the account's copy into this phone; returns true when something here changed
function syncMerge(remote) {
  let changed = babiesMerge(remote);

  for (const id of babies.order.slice()) {
    const part = id === 'main' ? remote : remote.twins && remote.twins[id];

    if (part && typeof part === 'object') {
      changed = withBaby(id, function () {
        return babyMerge(part);
      }) || changed;
    }
  }
  babiesSave();
  return changed;
}

function babyMerge(remote) {
  const before = JSON.stringify(babyPayload());
  const now = Date.now();

  for (const [id, when] of Object.entries(remote.removed || {})) {
    removed[id] = Math.max(removed[id] || 0, Number(when) || 0);
  }
  for (const [id, when] of Object.entries(removed)) {
    if (now - when > REMOVED_KEEP_MS) {
      delete removed[id];
    }
  }
  history = mergeRecords(history, remote.feeds, HISTORY_LENGTH);
  naps = mergeRecords(naps, remote.naps, NAP_LENGTH);
  for (const kind of Object.keys(MORE_LENGTH)) {
    more[kind] = mergeRecords(more[kind], remote.more && remote.more[kind], MORE_LENGTH[kind]);
  }
  mergeMarks(remote.marks);
  mergeDays(remote.days);
  diaperSyncAllFromDetails();

  // Per setting, the newest change wins (times from older app versions fall back to the whole
  // group's time); a baby that is set up always wins over a phone that is still empty
  if (remote.baby) {
    const takeAll = config.setup_done === 0 && remote.baby.setup_done === 1;
    const theirs = remote.baby.fmt && typeof remote.baby.fmt === 'object' ? remote.baby.fmt : {};

    state.cfg_mt = state.cfg_mt || {};
    for (const key of SHARED_KEYS) {
      if (!(key in remote.baby)) {
        continue;
      }

      const theirTime = theirs[key] || remote.baby.mt || 0;
      const ourTime = state.cfg_mt[key] || state.baby_mt || 0;

      // takeAll only fills settings this phone never changed: "Start over" stamps setup_done, and
      // that newer choice must not be undone by the account's older set-up baby
      if ((takeAll && !state.cfg_mt[key]) || theirTime > ourTime) {
        config[key] = remote.baby[key];
        state.cfg_mt[key] = Math.max(theirTime, 1);
      }
    }
    state.baby_mt = Math.max(state.baby_mt || 0, remote.baby.mt || 0);
  }
  if (remote.nap && (remote.nap.mt || 0) > (state.nap_mt || 0)) {
    state.nap_start = remote.nap.start || 0;
    state.nap_device = remote.nap.device || '';
    state.last_nap_seconds = remote.nap.last || 0;
    state.nap_mt = remote.nap.mt;
  }
  if (remote.live_feed && typeof remote.live_feed === 'object') {
    const theirLive = remote.live_feed;
    const ourLive = state.live_feed && typeof state.live_feed === 'object' ? state.live_feed : null;
    const ourLiveMt = Number(ourLive && ourLive.mt) || 0;
    const theirMt = Number(theirLive.mt) || 0;
    const localOwnsActive = feedActive() && theirLive.device && theirLive.device !== feedDeviceId();
    const skewActiveWin = Boolean(
      theirLive.active &&
      !(ourLive && ourLive.active) &&
      theirLive.device &&
      ourLive &&
      theirLive.device !== ourLive.device &&
      Number(theirLive.start) > Number(ourLive.start || 0) &&
      Math.abs(clockNow() - (Number(theirLive.at) || 0)) <= LIVE_FEED_STALE_S
    );

    if (!localOwnsActive && (theirMt > ourLiveMt || skewActiveWin)) {
      state.live_feed = skewActiveWin && theirMt <= ourLiveMt
        ? Object.assign({}, theirLive, { mt: ourLiveMt + 1 })
        : theirLive;
    }
  }
  recomputeLastFeed();
  return JSON.stringify(babyPayload()) !== before;
}

// ---- Offline: the app opens from the service worker's copy (secure pages) and keeps working on
// the phone's data; every change has its own time, so the next sync that reaches the server sends
// all of them (and takes the other phones' ones). A small pill says so meanwhile.

let swReg = null;
let swReloading = false;

function offlineStart() {
  // The copy of the app for offline use lives in sw.js (served next to index.html)
  if (window.isSecureContext && 'serviceWorker' in navigator && location.protocol !== 'file:') {
    const hadController = Boolean(navigator.serviceWorker.controller);

    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (hadController && !swReloading && !feedActive()) {
        swReloading = true;
        location.reload();
      }
    });
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      swReg = reg;
    }).catch(noop);
  }
}

function offlineCheckUpdate() {
  if (swReg && typeof swReg.update === 'function') {
    swReg.update().catch(noop);
  }
}

// How many records, day fields, marks, deletions and settings changed since the last sync
function syncChangedSince(since) {
  let count = 0;

  function later(time) {
    if (typeof time === 'number' && time > since) {
      count++;
    }
  }

  function blobCount(blob) {
    for (const list of [blob.history, blob.naps]) {
      for (const record of list || []) {
        later(record && record.mt);
      }
    }
    for (const record of blob.days || []) {
      for (const time of Object.values(record && record.mt && typeof record.mt === 'object' ? record.mt : {})) {
        later(time);
      }
    }
    for (const list of Object.values(blob.more || {})) {
      for (const record of Array.isArray(list) ? list : []) {
        later(record && record.mt);
      }
    }
    for (const mark of Object.values(blob.marks || {})) {
      later(mark && mark.mt);
    }
    for (const time of Object.values(blob.removed || {})) {
      later(time);
    }
    for (const time of Object.values(blob.state && blob.state.cfg_mt ? blob.state.cfg_mt : {})) {
      later(time);
    }
  }

  blobCount(currentBlob());
  for (const blob of Object.values(babies.data)) {
    if (blob) {
      blobCount(blob);
    }
  }
  return count;
}

// Each second: the pill while the server cannot be reached
function offlinePaint() {
  const show = account !== null && syncStatus === 'offline' && !loginOpen && config.setup_done !== 0;
  let pill = document.querySelector('.offline-pill');

  document.body.classList.toggle('offline', show);
  if (!show) {
    if (pill !== null) {
      pill.remove();
    }
    return;
  }
  if (pill === null) {
    pill = add(document.body, el('button', 'offline-pill'));
    pill.type = 'button';
    pill.addEventListener('click', offlinePillCb);
  }

  const waiting = syncChangedSince(account.synced || 0);
  const text = waiting > 0
    ? T(`Offline · ${waiting} to send`, `Sem ligação · ${waiting} por enviar`, `Sin conexión · ${waiting} por enviar`, `Hors ligne · ${waiting} à envoyer`, `Offline · ${waiting} zu senden`, `Offline · ${waiting} da inviare`)
    : T(`Offline · saved on the phone`, `Sem ligação · guardado no telemóvel`, `Sin conexión · guardado en el móvil`, `Hors ligne · enregistré sur le téléphone`, `Offline · auf dem Handy gespeichert`, `Offline · salvato sul telefono`);

  if (pill.textContent !== text) {
    pill.textContent = text;
  }
}

function offlinePillCb() {
  toast(T(`Everything is kept on the phone and sent as soon as the server answers.`, `Fica tudo guardado no telemóvel e é enviado assim que o servidor responder.`, `Todo queda guardado en el móvil y se envía en cuanto el servidor responda.`, `Tout reste sur le téléphone et part dès que le serveur répond.`, `Alles bleibt auf dem Handy und wird gesendet, sobald der Server antwortet.`, `Tutto resta sul telefono e viene inviato appena il server risponde.`));
  syncNow().then(offlinePaint);
}

// ---- the loop

let syncAlertHoldUntil = 0;

function syncHoldFeedAlerts(ms) {
  syncAlertHoldUntil = Math.max(syncAlertHoldUntil, Date.now() + (ms || 5000));
}

function syncHoldingFeedAlert() {
  return account !== null && !account.offline && (syncRunning !== null || Date.now() < syncAlertHoldUntil);
}

function syncSoon() {
  if (account === null) {
    return;
  }
  clearTimeout(syncTimer);
  syncTimer = setTimeout(syncNow, SYNC_DELAY_MS);
}

function applyLiveSlot(babyId, slot) {
  if (!slot || typeof slot !== 'object') {
    return;
  }
  const id = babyId || 'main';
  let changed = false;

  if (babies.order.indexOf(id) < 0) {
    return;
  }
  applyingRemote = true;
  try {
    withBaby(id, function () {
      if (slot.live_feed && typeof slot.live_feed === 'object') {
        const theirLive = slot.live_feed;
        const ourLive = state.live_feed && typeof state.live_feed === 'object' ? state.live_feed : null;
        const ourLiveMt = Number(ourLive && ourLive.mt) || 0;
        const theirMt = Number(theirLive.mt) || 0;
        const localOwnsActive = feedActive() && theirLive.device && theirLive.device !== feedDeviceId();
        const skewActiveWin = Boolean(
          theirLive.active &&
          !(ourLive && ourLive.active) &&
          theirLive.device &&
          ourLive &&
          theirLive.device !== ourLive.device &&
          Number(theirLive.start) > Number(ourLive.start || 0) &&
          Math.abs(clockNow() - (Number(theirLive.at) || 0)) <= LIVE_FEED_STALE_S
        );

        if (!localOwnsActive && (theirMt > ourLiveMt || skewActiveWin)) {
          state.live_feed = skewActiveWin && theirMt <= ourLiveMt
            ? Object.assign({}, theirLive, { mt: ourLiveMt + 1 })
            : theirLive;
          changed = true;
        }
      }
      if (slot.nap && typeof slot.nap === 'object' && (Number(slot.nap.mt) || 0) > (Number(state.nap_mt) || 0)) {
        state.nap_start = Number(slot.nap.start) || 0;
        state.nap_device = slot.nap.device || '';
        state.last_nap_seconds = Number(slot.nap.last) || 0;
        state.nap_mt = Number(slot.nap.mt) || 0;
        changed = true;
      }
      if (changed) {
        persist();
      }
    });
  } finally {
    applyingRemote = false;
  }
  if (changed) {
    if (typeof feedBarUpdate === 'function') {
      feedBarUpdate();
    }
    if (typeof bedsideUpdate === 'function') {
      bedsideUpdate();
    }
    if (currentScreen === SCREEN_HOME && typeof homeTick === 'function' && homeRefs !== null && homeRefs.center && homeRefs.center.isConnected) {
      homeTick();
    }
  }
}

function syncLivePush() {
  if (!serverLive || account === null || account.offline) {
    return syncNow();
  }
  return apiCall('PUT', 'api/live', {
    baby: babies.active,
    live_feed: state.live_feed || null,
    nap: { start: state.nap_start, last: state.last_nap_seconds, mt: state.nap_mt || 0, device: state.nap_device || '' },
  }).catch(noop);
}

function syncLivePoll() {
  if (!serverLive || account === null || account.offline) {
    return syncNow();
  }
  const hdr = liveEtag ? { 'If-None-Match': liveEtag } : {};

  return apiCall('GET', 'api/live', undefined, undefined, hdr).then(function (reply) {
    if (reply && reply.notModified) {
      return null;
    }
    if (reply && reply.ok === true) {
      if (reply.etag) {
        liveEtag = reply.etag;
      }
      if (reply.babies && typeof reply.babies === 'object') {
        for (const [bid, slot] of Object.entries(reply.babies)) {
          applyLiveSlot(bid, slot);
        }
      }
      if ((Number(reply.rev) || 0) > (Number(account.rev) || 0) || syncChangedSince(account.synced || 0) > 0) {
        return syncNow();
      }
      return null;
    }
    if (reply && reply.status === 404) {
      serverLive = false;
      return syncNow();
    }
    return null;
  }).catch(noop);
}

function sseStop() {
  if (sseSource !== null) {
    try {
      sseSource.close();
    } catch (e) {
      // Ignore
    }
    sseSource = null;
  }
}

function sseStart() {
  if (!serverSse || typeof EventSource === 'undefined' || account === null || account.offline || !account.token) {
    return;
  }
  if (sseSource !== null) {
    return;
  }
  try {
    sseSource = new EventSource('api/events?token=' + encodeURIComponent(account.token));
    sseSource.addEventListener('sync', function (ev) {
      if (!ev || !ev.data) {
        return;
      }
      try {
        const msg = JSON.parse(ev.data);

        if (msg.babies && typeof msg.babies === 'object') {
          for (const [bid, slot] of Object.entries(msg.babies)) {
            applyLiveSlot(bid, slot);
          }
        } else if (msg.live_feed || msg.nap) {
          applyLiveSlot(msg.baby || 'main', { live_feed: msg.live_feed, nap: msg.nap });
        }
        if (account !== null && (Number(msg.rev) || 0) > (Number(account.rev) || 0)) {
          syncNow();
        }
      } catch (e) {
        // Ignore bad event
      }
    });
    sseSource.addEventListener('error', function () {
      sseStop();
    });
  } catch (e) {
    sseStop();
  }
}

function syncPeriodicCb() {
  if (account !== null && document.visibilityState === 'visible') {
    if (serverSse && !account.offline && sseSource === null) {
      sseStart();
    }
    if (serverLive && !account.offline) {
      syncLivePoll();
    } else {
      syncNow();
    }
  }
}

// Resolves once a round that started after this call has finished, so the caller's latest
// changes are on the server (or the server could not be reached) when it continues
function syncNow() {
  if (account === null) {
    return Promise.resolve();
  }
  if (syncQueued !== null) {
    return syncQueued;
  }
  if (syncRunning !== null) {
    syncQueued = syncRunning.then(function () {
      syncQueued = null;
      return syncNow();
    });
    return syncQueued;
  }
  clearTimeout(syncTimer);
  syncRunning = syncStart().then(function () {
    const wasOffline = syncStatus === 'offline';

    syncStatus = 'ok';
    if (account !== null) {
      account.synced = Date.now();
    }
    if (wasOffline && !loginOpen) {
      toast(T(`Connected again: everything sent ✓`, `Ligação de volta: tudo enviado ✓`, `Conexión de vuelta: todo enviado ✓`, `Connexion revenue : tout est envoyé ✓`, `Wieder verbunden: alles gesendet ✓`, `Connessione tornata: tutto inviato ✓`));
    }
  }, function (error) {
    if (error && error.status === 401) {
      // Signed in without the server, now back: a real sign-in (the phone keeps its changes)
      accountLost(error.offline ? T(`Connected again: sign in once more to send what you saved.`, `Ligação de volta: entra outra vez para enviar o que guardaste.`, `Conexión de vuelta: entra otra vez para enviar lo guardado.`, `Connexion revenue : reconnecte-toi pour envoyer ce que tu as gardé.`, `Wieder verbunden: Melde dich erneut an, um das Gespeicherte zu senden.`, `Connessione tornata: accedi di nuovo per inviare ciò che hai salvato.`) : undefined);
    } else {
      syncStatus = 'offline';
    }
  }).finally(function () {
    syncRunning = null;
    syncAlertHoldUntil = 0;
    feedDismissStaleAlert();
    accountSave();
    offlinePaint();
    if (!loginOpen && config.setup_done !== 0 && typeof pushPlanUpdate === 'function') {
      pushPlanUpdate();
    }
  });
  return syncRunning;
}

function syncRound(attempt) {
  const hdr = dataEtag ? { 'If-None-Match': dataEtag } : {};

  return apiCall('GET', 'api/data', undefined, undefined, hdr).then(function (reply) {
    if (reply && reply.notModified) {
      const localCheck = JSON.stringify(syncPayload());

      if (lastSyncedPayload && localCheck === lastSyncedPayload) {
        return null;
      }
      return apiCall('GET', 'api/data').then(function (fresh) {
        if (fresh.ok !== true) {
          throw fresh;
        }
        if (fresh.etag) {
          dataEtag = fresh.etag;
        }
        if (fresh.data) {
          syncApply(fresh.data);
        }
        return photosUpload().then(function () {
          const local = syncPayload();
          const localStr = JSON.stringify(local);

          if (fresh.data && localStr === JSON.stringify(fresh.data)) {
            account.rev = fresh.rev;
            lastSyncedPayload = localStr;
            return null;
          }
          return apiCall('PUT', 'api/data', { rev: fresh.rev, data: local }).then(function (put) {
            if (put.status === 409 && attempt < 4) {
              dataEtag = '';
              lastSyncedPayload = '';
              return syncRound(attempt + 1);
            }
            if (put.ok !== true) {
              throw put;
            }
            account.rev = put.rev;
            lastSyncedPayload = localStr;
            if (put.etag) {
              dataEtag = put.etag;
            }
            return null;
          });
        });
      });
    }
    if (reply.ok !== true) {
      throw reply;
    }
    if (reply.etag) {
      dataEtag = reply.etag;
    }
    if (reply.data) {
      syncApply(reply.data);
    }
    // The small copies first, so the phones that read the new data can already fetch them
    return photosUpload().then(function () {
      const local = syncPayload();
      const localStr = JSON.stringify(local);

      if (reply.data && localStr === JSON.stringify(reply.data)) {
        account.rev = reply.rev;
        lastSyncedPayload = localStr;
        return null;
      }
      return apiCall('PUT', 'api/data', { rev: reply.rev, data: local }).then(function (put) {
        if (put.status === 409 && attempt < 4) {
          dataEtag = '';
          lastSyncedPayload = '';
          // Another phone uploaded in between: read, merge and try again
          return syncRound(attempt + 1);
        }
        if (put.ok !== true) {
          throw put;
        }
        account.rev = put.rev;
        lastSyncedPayload = localStr;
        if (put.etag) {
          dataEtag = put.etag;
        }
        return null;
      });
    });
  }).then(function () {
    photosDelete();
    photosFetch();
    // The big originals after the data, in the background
    photosUploadFull();
  });
}

// ---- Diary photos as files on the server (api/files/<name>, in the server's files/ folder):
// the synced data only carries the file name (photo_file). A record with photo_full = 1 has two
// files: <name> = the photo as the phone took it (kept on that phone in IndexedDB PHOTO_DB until
// it is up, and as a cache) and <base>.thumb.jpg = the small copy; older records have only <name>
// = the small copy. Each phone keeps the small copy in the record (photo) for the screen, offline
// use and the PDFs, and fetches the ones it lacks; the original is fetched when it is looked at
// or put in the ZIP. A server without files (api/ping has no "files") gets the small copies
// inside the data, and the originals stay on the phone that took them.

// The names the server has (listed once per page load), and the ones that could not be fetched
let serverPhotos = null;
const photoMissing = {};
let photoFetching = false;
let photoSending = false;

function serverFilesSet(value, max) {
  serverFiles = value === true;
  phoneSet('server-files', serverFiles);
  if (max !== undefined) {
    serverFilesMax = Number(max) > 0 ? Number(max) : 0;
    phoneSet('server-files-max', serverFilesMax);
  }
}

// Older photos had no file name yet: one made from the record's id, the same on every phone
function photoName(record) {
  return record.photo_file || 'diary-' + record.id + '.jpg';
}

function photoNewName(id, ext) {
  return 'diary-' + id + '-' + newId().slice(0, 6) + '.' + (ext || 'jpg');
}

function photoThumbName(name) {
  return name.replace(/\.[A-Za-z0-9]+$/, '') + '.thumb.jpg';
}

// The file that holds the small copy
function photoSmallName(record) {
  return record.photo_full ? photoThumbName(photoName(record)) : photoName(record);
}

// ---- The photos as taken, on this phone (IndexedDB, by account and file name)

const PHOTO_DB = 'baby-feed-care-photos';

function photoKey(name) {
  return (account !== null ? account.user : '') + '/' + name;
}

function photoStoreDo(mode, act) {
  if (!window.indexedDB) {
    return Promise.reject(new Error('indexeddb'));
  }
  return new Promise(function (resolve, reject) {
    const request = window.indexedDB.open(PHOTO_DB, 1);

    request.onupgradeneeded = function () {
      request.result.createObjectStore('files');
    };
    request.onsuccess = function () {
      resolve(request.result);
    };
    request.onerror = function () {
      reject(request.error);
    };
  }).then(function (db) {
    return new Promise(function (resolve, reject) {
      const tx = db.transaction('files', mode);
      const result = act(tx.objectStore('files'));

      tx.oncomplete = function () {
        db.close();
        resolve(result ? result.result : undefined);
      };
      tx.onerror = function () {
        db.close();
        reject(tx.error);
      };
    });
  });
}

function photoStorePut(name, blob) {
  return photoStoreDo('readwrite', function (files) {
    return files.put(blob, photoKey(name));
  });
}

// Saved signed in or not (the page opened as a file): either key
function photoStoreGet(name) {
  return photoStoreDo('readonly', function (files) {
    return files.get(photoKey(name));
  }).then(function (blob) {
    return blob || photoStoreDo('readonly', function (files) {
      return files.get('/' + name);
    });
  }).then(function (blob) {
    return blob instanceof Blob ? blob : null;
  }).catch(function () {
    return null;
  });
}

function photoStoreDelete(name) {
  return photoStoreDo('readwrite', function (files) {
    files.delete('/' + name);
    return files.delete(photoKey(name));
  }).catch(noop);
}

// The photo as taken (Blob) or null: this phone first, then the server (kept here afterwards)
function photoOriginal(record) {
  if (!record.photo_full) {
    return Promise.resolve(null);
  }

  const name = photoName(record);

  return photoStoreGet(name).then(function (blob) {
    if (blob || !serverFiles || account === null || !account.token || photoMissing[name]) {
      return blob;
    }
    return fileRequest('GET', name, null, 180000).then(function (response) {
      if (response.status === 404) {
        return null;
      }
      return response.ok ? response.blob() : null;
    }).then(function (found) {
      if (!found || found.size === 0) {
        return null;
      }

      const ext = name.slice(name.lastIndexOf('.') + 1).toLowerCase();
      const type = Object.keys(PHOTO_TYPES).find(function (key) {
        return PHOTO_TYPES[key] === ext;
      }) || 'image/jpeg';
      const typed = found.type === type ? found : found.slice(0, found.size, type);

      photoStorePut(name, typed).catch(noop);
      return typed;
    }).catch(function () {
      return null;
    });
  });
}

function moreForSync() {
  const copy = Object.assign({}, more);

  copy.diary = (more.diary || []).map(function (record) {
    if (!record.photo && !record.photo_file) {
      return record;
    }

    const out = Object.assign({}, record, { photo_file: photoName(record) });

    delete out.photo;
    return out;
  });
  return copy;
}

// Every baby's diary records (twins too), with the baby's id
function diaryAll(fn) {
  for (const id of babies.order) {
    const blob = id === babies.active ? { more: more } : babies.data[id];
    const list = blob && blob.more && Array.isArray(blob.more.diary) ? blob.more.diary : [];

    for (const record of list) {
      fn(record, id);
    }
  }
}

function photoBlob(dataUrl) {
  const comma = dataUrl.indexOf(',');
  const binary = atob(dataUrl.slice(comma + 1));
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: dataUrl.slice(5, dataUrl.indexOf(';')) || 'image/jpeg' });
}

// fetch with the session and a time limit (longer for big files); resolves to the Response
function fileRequest(method, name, body, waitMs) {
  const controller = window.AbortController ? new AbortController() : null;
  const timer = controller ? setTimeout(function () {
    controller.abort();
  }, waitMs || API_TIMEOUT_MS * 3 + (body ? body.size / 50 : 0)) : null;
  const headers = { Authorization: 'Bearer ' + account.token };

  if (body) {
    headers['Content-Type'] = body.type || 'application/octet-stream';
  }
  return fetch(name === '' ? 'api/files' : 'api/files/' + encodeURIComponent(name), {
    method: method,
    headers: headers,
    body: body,
    cache: 'no-store',
    signal: controller ? controller.signal : undefined,
  }).finally(function () {
    clearTimeout(timer);
  });
}

// Before the data goes up: every picture the server does not have yet
function photosUpload() {
  if (!serverFiles || account === null || !account.token) {
    return Promise.resolve();
  }

  const listed = serverPhotos !== null ? Promise.resolve() : fileRequest('GET', '').then(function (response) {
    if (response.status === 404) {
      // An older server after all: the photos stay inside the data
      serverFilesSet(false);
      return null;
    }
    if (!response.ok) {
      throw { status: response.status };
    }
    return response.json().then(function (reply) {
      serverPhotos = new Set((reply.files || []).map(function (file) {
        return file.name;
      }));
    });
  });

  return listed.then(function () {
    if (!serverFiles || serverPhotos === null) {
      return null;
    }

    const waiting = [];

    diaryAll(function (record) {
      if (record.photo && !serverPhotos.has(photoSmallName(record))) {
        waiting.push(record);
      }
    });
    return waiting.reduce(function (chain, record) {
      return chain.then(function () {
        const name = photoSmallName(record);

        return fileRequest('PUT', name, photoBlob(record.photo)).then(function (response) {
          if (response.ok) {
            serverPhotos.add(name);
          } else if (response.status === 401 || response.status >= 500) {
            throw { status: response.status };
          }
          // 400 / 413: this one cannot go; the others and the data still do
        });
      });
    }, Promise.resolve());
  });
}

// After the data: the photos as taken that the server does not have yet (one at a time). A server
// with a smaller limit gets the largest JPEG that fits; the original stays on this phone.
function photosUploadFull() {
  if (!serverFiles || photoSending || serverPhotos === null || account === null || !account.token) {
    return;
  }

  const waiting = [];

  diaryAll(function (record) {
    if (record.photo_full && record.photo_file && !serverPhotos.has(record.photo_file)) {
      waiting.push(record.photo_file);
    }
  });
  if (waiting.length === 0) {
    return;
  }
  photoSending = true;
  waiting.reduce(function (chain, name) {
    return chain.then(function () {
      return photoStoreGet(name).then(function (blob) {
        if (!blob) {
          // Taken on another phone: that one sends it
          return null;
        }
        // Bigger than the server takes: the largest JPEG that fits goes up, the original stays here
        const fits = blob.size <= photoServerLimit() ? Promise.resolve(blob) : photoOriginalOf(blob, photoServerLimit());

        return fits.then(function (body) {
          return fileRequest('PUT', name, body);
        }).then(function (response) {
          if (response && response.ok) {
            serverPhotos.add(name);
            delete photoMissing[name];
          } else if (response && (response.status === 401 || response.status >= 500)) {
            throw { status: response.status };
          }
        });
      });
    });
  }, Promise.resolve()).catch(noop).finally(function () {
    photoSending = false;
  });
}

// What the server takes (a server that does not say: 2 MB, the first limit)
function photoServerLimit() {
  return serverFilesMax > 100000 ? serverFilesMax : 2000000;
}

// A deleted moment or a replaced picture: its files leave the server at the next sync
function photoForget(record) {
  if (!record || (!record.photo && !record.photo_file)) {
    return;
  }

  const gone = phoneGet('photos-gone') || [];
  const names = [photoName(record)];

  if (record.photo_full) {
    names.push(photoThumbName(photoName(record)));
    photoStoreDelete(photoName(record));
  }
  for (const name of names) {
    if (gone.indexOf(name) < 0) {
      gone.push(name);
    }
  }
  phoneSet('photos-gone', gone.slice(-200));
}

function photosDelete() {
  const gone = phoneGet('photos-gone') || [];

  if (!serverFiles || gone.length === 0 || account === null || !account.token) {
    return;
  }
  gone.reduce(function (chain, name) {
    return chain.then(function () {
      return fileRequest('DELETE', name).then(function (response) {
        if (response.ok || response.status === 404 || response.status === 400) {
          const left = (phoneGet('photos-gone') || []).filter(function (item) {
            return item !== name;
          });

          phoneSet('photos-gone', left);
          if (serverPhotos !== null) {
            serverPhotos.delete(name);
          }
        }
      });
    });
  }, Promise.resolve()).catch(noop);
}

// After a sync: the pictures another phone added (one at a time, in the background)
function photosFetch() {
  if (!serverFiles || photoFetching || account === null || !account.token) {
    return;
  }

  const wanted = [];

  diaryAll(function (record, baby) {
    if (!record.photo && record.photo_file && !photoMissing[photoSmallName(record)]) {
      wanted.push({ baby: baby, id: record.id, name: record.photo_file, small: photoSmallName(record), full: record.photo_full === 1 });
    }
  });
  if (wanted.length === 0) {
    return;
  }
  photoFetching = true;
  wanted.reduce(function (chain, job) {
    return chain.then(function () {
      return fileRequest('GET', job.small).then(function (response) {
        if (response.status === 404 || response.status === 400) {
          if (!job.full) {
            photoMissing[job.small] = true;
            return null;
          }
          // No small copy on the server: made here from the original
          return photoOriginal({ photo_full: 1, photo_file: job.name }).then(function (blob) {
            if (!blob) {
              photoMissing[job.small] = true;
              return null;
            }
            return photoRead(blob).then(function (data) {
              photoKeep(job, data);
            });
          });
        }
        if (!response.ok) {
          throw { status: response.status };
        }
        return response.blob().then(photoDataUrl).then(function (data) {
          photoKeep(job, data);
        });
      });
    });
  }, Promise.resolve()).catch(noop).finally(function () {
    photoFetching = false;
  });
}

function photoDataUrl(blob) {
  return new Promise(function (resolve, reject) {
    const reader = new FileReader();

    reader.onload = function () {
      resolve(String(reader.result).replace(/^data:[^;,]*/, 'data:image/jpeg'));
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

// The fetched picture goes into its record on this phone only (no new change time)
function photoKeep(job, data) {
  let found = false;

  applyingRemote = true;
  try {
    withBaby(job.baby, function () {
      for (const record of more.diary || []) {
        if (record.id === job.id && record.photo_file === job.name && !record.photo) {
          record.photo = data;
          found = true;
        }
      }
    });
    if (found) {
      babiesSave();
      persist();
    }
  } finally {
    applyingRemote = false;
  }
  if (found && currentScreen === SCREEN_PAGE && pageId === 'diary') {
    refreshSoon();
  }
}

function syncUiSignature(payload) {
  if (!payload || typeof payload !== 'object') {
    return '';
  }
  function babySig(part) {
    if (!part || typeof part !== 'object') {
      return null;
    }
    const copy = Object.assign({}, part);

    copy.live_feed = part.live_feed && part.live_feed.active ? 1 : 0;
    return copy;
  }

  const out = babySig(payload);

  if (payload.twins && typeof payload.twins === 'object') {
    out.twins = {};
    for (const id of Object.keys(payload.twins)) {
      out.twins[id] = babySig(payload.twins[id]);
    }
  }
  return JSON.stringify(out);
}

function syncApply(remote) {
  const wasSetUp = config.setup_done !== 0;
  const prevEnd = state.last_feed_end || 0;
  const uiBefore = syncUiSignature(syncPayload());
  let changed = false;

  applyingRemote = true;
  try {
    changed = syncMerge(remote);
    if (changed) {
      persist();
    }
  } finally {
    applyingRemote = false;
  }
  const uiChanged = changed && syncUiSignature(syncPayload()) !== uiBefore;

  feedDismissStaleAlert();
  if ((state.last_feed_end || 0) > prevEnd && typeof pushCloseShown === 'function') {
    pushCloseShown();
  }
  if (typeof feedBarUpdate === 'function') {
    feedBarUpdate();
  }
  if (typeof bedsideUpdate === 'function') {
    bedsideUpdate();
  }
  if (!changed) {
    return;
  }
  buzzerSetVolume(config.volume);
  updateWakeLock();
  if (loginOpen) {
    return;
  }
  applyTheme();
  applyBrightness();
  if (!wasSetUp && config.setup_done !== 0) {
    // A new phone joined an account that is already set up: skip the wizard
    alertClose();
    keepAwake(false);
    go(SCREEN_HOME);
  } else if (wasSetUp && config.setup_done === 0) {
    alertClose();
    wizardStart(false);
  } else {
    if (currentScreen === SCREEN_HOME && typeof homeTick === 'function' && homeRefs !== null && homeRefs.center && homeRefs.center.isConnected) {
      homeTick();
    }
    if (uiChanged) {
      refreshSoon();
    }
  }
}

// Rebuild the screen with the new data, but never under an open pop-up or the wizard
function refreshSoon() {
  if (config.setup_done === 0) {
    return;
  }
  if (alertBox !== null || document.activeElement && document.activeElement.tagName === 'INPUT') {
    refreshPending = true;
    return;
  }
  refreshPending = false;
  refresh();
}

function accountLost(message) {
  sseStop();
  dataEtag = '';
  liveEtag = '';
  lastSyncedPayload = '';
  lostUser = account !== null ? account.user : lostUser;
  account = null;
  accountSave();
  syncStatus = 'lost';
  loginShow(message || T('Signed out: sign in again.', 'Sessão terminada: entra de novo.', 'Sesión cerrada: entra de nuevo.', 'Déconnecté : reconnectez-vous.', 'Abgemeldet: bitte neu anmelden.', 'Disconnesso: accedi di nuovo.'));
}

// ---- screens

function accountErrorText(code) {
  switch (code) {
    case 'offline_unknown': {
      return T('No connection to the server. Without one, only an account already used on this phone can sign in (on the secure page).', 'Sem ligação ao servidor. Sem ligação só entra uma conta que já entrou neste telemóvel (na página segura).', 'Sin conexión con el servidor. Sin ella solo entra una cuenta ya usada en este móvil (en la página segura).', 'Pas de connexion au serveur. Sans elle, seul un compte déjà utilisé sur ce téléphone peut se connecter (page sécurisée).', 'Keine Verbindung zum Server. Ohne sie kann sich nur ein Konto anmelden, das schon auf diesem Handy war (sichere Seite).', 'Nessuna connessione al server. Senza, accede solo un account già usato su questo telefono (pagina sicura).');
    }
    case 'wrong_login': {
      return T('Wrong name or password.', 'Utilizador ou palavra-passe errados.', 'Usuario o contraseña incorrectos.', 'Identifiant ou mot de passe incorrect.', 'Name oder Passwort falsch.', 'Utente o password errati.');
    }
    case 'name_taken': {
      return T('That name is already used.', 'Esse nome já existe.', 'Ese nombre ya existe.', 'Ce nom est déjà pris.', 'Der Name ist schon vergeben.', 'Questo nome è già usato.');
    }
    case 'bad_name': {
      return T('Name: 3 to 32 letters or digits, no spaces.', 'Nome: 3 a 32 letras ou números, sem espaços.', 'Nombre: 3 a 32 letras o números, sin espacios.', 'Nom : 3 à 32 lettres ou chiffres, sans espace.', 'Name: 3 bis 32 Buchstaben oder Ziffern, ohne Leerzeichen.', 'Nome: da 3 a 32 lettere o cifre, senza spazi.');
    }
    case 'bad_password': {
      return T('Password: at least 6 characters.', 'Palavra-passe: pelo menos 6 caracteres.', 'Contraseña: al menos 6 caracteres.', 'Mot de passe : au moins 6 caractères.', 'Passwort: mindestens 6 Zeichen.', 'Password: almeno 6 caratteri.');
    }
    case 'wrong_code': {
      return T('Wrong name or recovery code.', 'Utilizador ou código errados.', 'Usuario o código incorrectos.', 'Identifiant ou code incorrect.', 'Name oder Code falsch.', 'Utente o codice errati.');
    }
    case 'too_many_attempts': {
      return T('Too many tries. Wait 5 minutes.', 'Demasiadas tentativas. Espera 5 minutos.', 'Demasiados intentos. Espera 5 minutos.', 'Trop d\'essais. Attendez 5 minutes.', 'Zu viele Versuche. Warte 5 Minuten.', 'Troppi tentativi. Aspetta 5 minuti.');
    }
    default: {
      return T('No connection to the server.', 'Sem ligação ao servidor.', 'Sin conexión con el servidor.', 'Pas de connexion au serveur.', 'Keine Verbindung zum Server.', 'Nessuna connessione al server.');
    }
  }
}

function accountField(parent, title, type, autocomplete) {
  const box = add(parent, el('label', 'field'));

  label(box, 'small muted', title);

  const input = add(box, el('input', 'text-input'));

  input.type = type;
  input.autocomplete = autocomplete;
  input.autocapitalize = 'none';
  input.spellcheck = false;
  input.setAttribute('autocorrect', 'off');
  input.maxLength = type === 'password' ? 128 : 32;
  return input;
}

// Sign in or create an account; `done` runs after the first sync
function accountShow(done) {
  const panel = modal('account');

  label(panel, 'title center', T('Account', 'Conta', 'Cuenta', 'Compte', 'Konto', 'Account'));
  label(panel, 'small muted center', T('Use the same account on every phone to see the same log.', 'Usa a mesma conta em todos os telemóveis para ver os mesmos registos.', 'Usa la misma cuenta en todos los móviles para ver el mismo registro.', 'Utilisez le même compte sur chaque téléphone pour voir le même journal.', 'Nutze dasselbe Konto auf jedem Handy, um dasselbe Protokoll zu sehen.', 'Usa lo stesso account su ogni telefono per vedere lo stesso registro.'));

  const form = add(panel, el('form', 'account-form'));
  const user = accountField(form, T('User name', 'Utilizador', 'Usuario', 'Identifiant', 'Benutzername', 'Utente'), 'text', 'username');
  const password = accountField(form, T('Password', 'Palavra-passe', 'Contraseña', 'Mot de passe', 'Passwort', 'Password'), 'password', 'current-password');
  const error = label(form, 'small primary-text center account-error', '');
  const row = add(form, el('div', 'modal-buttons'));
  const create = button(row, 'soft', T('Create account', 'Criar conta', 'Crear cuenta', 'Créer un compte', 'Konto erstellen', 'Crea account'), null);
  const signIn = add(row, el('button', 'btn primary', T('Sign in', 'Entrar', 'Entrar', 'Se connecter', 'Anmelden', 'Accedi')));

  signIn.type = 'submit';
  button(panel, 'surface small-text', wordCancel(), alertClose);

  function send(path) {
    error.textContent = '';
    create.disabled = true;
    signIn.disabled = true;
    if (path === 'api/register') {
      password.autocomplete = 'new-password';
    }
    apiCall('POST', path, { user: user.value.trim(), password: password.value }).then(function (reply) {
      if (reply.ok !== true) {
        throw reply;
      }
      vaultRemember(reply.user, password.value);
      account = { user: reply.user, token: reply.token, rev: 0, synced: 0 };
      accountSave();
      alertClose();
      return syncNow().then(function () {
        if (reply.recovery) {
          recoveryCodeShow(reply.recovery, null);
        }
      });
    }).then(function () {
      if (account !== null && done) {
        done();
      }
    }).catch(function (reply) {
      error.textContent = accountErrorText(reply && reply.error);
      create.disabled = false;
      signIn.disabled = false;
    });
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    send('api/login');
  });
  create.addEventListener('click', function () {
    send('api/register');
  });
  user.focus();
}

function accountStatusText() {
  if (account === null) {
    return syncStatus === 'lost' ? T('Signed out: sign in again.', 'Sessão terminada: entra de novo.', 'Sesión cerrada: entra de nuevo.', 'Déconnecté : reconnectez-vous.', 'Abgemeldet: bitte neu anmelden.', 'Disconnesso: accedi di nuovo.') : T('Not signed in', 'Sem conta', 'Sin cuenta', 'Pas de compte', 'Nicht angemeldet', 'Nessun account');
  }
  if (syncStatus === 'offline' || !account.synced) {
    return accountErrorText('offline');
  }

  const when = clockSplit(Math.floor(account.synced / 1000));
  const hhmm = formatClock(when.hour, when.minute);

  return T(`Synced at ${hhmm}`, `Sincronizado às ${hhmm}`, `Sincronizado a las ${hhmm}`, `Synchronisé à ${hhmm}`, `Synchronisiert um ${hhmm}`, `Sincronizzato alle ${hhmm}`);
}

// Leaving the account empties this phone; everything stays in the account
function accountSignOutConfirmCb() {
  const token = account !== null ? account.token : '';
  const user = account !== null ? account.user : '';

  alertClose();
  if (token) {
    // Logging out ends the token: the notifications of this phone are dropped before
    pushTurnOff().then(function () {
      return apiCall('POST', 'api/logout', {}, token);
    }).catch(noop);
  }
  // A locked copy of this phone's data stays for a sign-in without the server
  vaultLock(user).then(accountSignOutEmpty);
}

function accountSignOutEmpty() {
  account = null;
  syncStatus = '';
  accountSave();
  feedReset();

  // The phone keeps its language for the welcome screen
  const language = config.language;

  storeFactoryReset();
  config.language = language;
  config.lang_chosen = 1;
  persist();
  applyTheme();
  applyBrightness();
  loginShow();
}

function accountSignOutCb() {
  alertShow(MOOD_SLEEP, T('Sign out?', 'Sair da conta?', '¿Salir de la cuenta?', 'Se déconnecter ?', 'Abmelden?', 'Uscire dall\'account?'), T('The log stays in the account; this phone starts empty.', 'Os registos ficam na conta; este aparelho fica vazio.', 'El registro queda en la cuenta; este móvil se vacía.', 'Le journal reste dans le compte ; ce téléphone est vidé.', 'Das Protokoll bleibt im Konto; dieses Handy wird geleert.', 'Il registro resta nell\'account; questo telefono viene svuotato.'), T('Sign out', 'Sair', 'Salir', 'Se déconnecter', 'Abmelden', 'Esci'), accountSignOutConfirmCb, wordCancel(), null);
}

function accountSignInCb() {
  clickSound();
  accountShow(function () {
    if (currentScreen === SCREEN_SETTINGS) {
      refresh();
    }
  });
}

function addAccountRow(list) {
  if (!accountsAvailable && account === null) {
    return;
  }

  const control = addRow(list, account !== null ? `${T('Account', 'Conta', 'Cuenta', 'Compte', 'Konto', 'Account')}: ${account.user}` : T('Account', 'Conta', 'Cuenta', 'Compte', 'Konto', 'Account'));
  const row = control.parentNode;

  row.classList.add('with-note');
  label(row.querySelector('.row-title'), 'small muted row-note', accountStatusText());
  if (account !== null) {
    button(control, 'soft small-btn', T('Sign out', 'Sair', 'Salir', 'Se déconnecter', 'Abmelden', 'Esci'), accountSignOutCb);
    button(addRow(list, T('Password', 'Palavra-passe', 'Contraseña', 'Mot de passe', 'Passwort', 'Password')), 'soft small-btn', T('Change', 'Alterar', 'Cambiar', 'Modifier', 'Ändern', 'Modifica'), passwordChangeShow);
    button(addRow(list, T('Recovery code', 'Código de recuperação', 'Código de recuperación', 'Code de récupération', 'Wiederherstellungscode', 'Codice di recupero')), 'soft small-btn', T('New', 'Novo', 'Nuevo', 'Nouveau', 'Neu', 'Nuovo'), recoveryNewCb);
  } else {
    button(control, 'primary small-btn', T('Sign in', 'Entrar', 'Entrar', 'Se connecter', 'Anmelden', 'Accedi'), accountSignInCb);
  }
}

function passwordChangeShow() {
  clickSound();

  const panel = modal('account');

  label(panel, 'title center', T('Change password', 'Mudar a palavra-passe', 'Cambiar la contraseña', 'Changer le mot de passe', 'Passwort ändern', 'Cambia password'));
  label(panel, 'small muted center', T('The other phones of the account will have to sign in again.', 'Os outros telemóveis da conta vão ter de entrar de novo.', 'Los otros móviles de la cuenta tendrán que volver a entrar.', 'Les autres téléphones du compte devront se reconnecter.', 'Die anderen Handys des Kontos müssen sich neu anmelden.', 'Gli altri telefoni dell\'account dovranno accedere di nuovo.'));

  const form = add(panel, el('form', 'account-form'));
  const password = accountField(form, T('New password', 'Nova palavra-passe', 'Nueva contraseña', 'Nouveau mot de passe', 'Neues Passwort', 'Nuova password'), 'password', 'new-password');
  const error = label(form, 'small primary-text center account-error', '');
  const row = add(form, el('div', 'modal-buttons'));

  button(row, 'soft', wordCancel(), alertClose);

  const save = add(row, el('button', 'btn primary', T('Save', 'Guardar', 'Guardar', 'Valider', 'Speichern', 'Salva')));

  save.type = 'submit';
  form.addEventListener('submit', function (event) {
    event.preventDefault();
    error.textContent = '';
    save.disabled = true;
    apiCall('POST', 'api/password', { password: password.value }).then(function (reply) {
      if (reply.ok !== true) {
        throw reply;
      }
      vaultRemember(account.user, password.value);
      alertShow(MOOD_HAPPY, T('Password changed', 'Palavra-passe mudada', 'Contraseña cambiada', 'Mot de passe changé', 'Passwort geändert', 'Password cambiata'), '', 'OK', null, null, null);
    }).catch(function (reply) {
      if (reply && reply.status === 401) {
        alertClose();
        accountLost();
        return;
      }
      error.textContent = accountErrorText(reply && reply.error);
      save.disabled = false;
    });
  });
  password.focus();
}

function recoveryNewCb() {
  clickSound();
  apiCall('POST', 'api/recovery', {}).then(function (reply) {
    if (reply.ok !== true) {
      throw reply;
    }
    recoveryCodeShow(reply.recovery, null);
  }).catch(function (reply) {
    if (reply && reply.status === 401) {
      accountLost();
      return;
    }
    alertShow(MOOD_SLEEP, accountErrorText(reply && reply.error), '', 'OK', null, null, null);
  });
}

// "Start over" with an account: the account is emptied too, on every phone
function accountEraseAll() {
  const now = Date.now();

  if (babies.active !== 'main') {
    babySwitch('main');
  }
  // Every baby's diary photos leave the server (and this phone) too
  diaryAll(function (record) {
    photoForget(record);
  });
  for (const id of babies.order.slice(1)) {
    babies.gone[id] = now;
    delete babies.data[id];
  }
  babies.order = ['main'];

  for (const record of history.concat(naps)) {
    removed[record.id] = now;
  }
  history = [];
  naps = [];
  // The other logs (bottles, pumping, growth, diary) and the marks (vitamin D, vaccines...)
  for (const kind of Object.keys(MORE_LENGTH)) {
    for (const record of more[kind] || []) {
      removed[record.id] = now;
    }
    more[kind] = [];
  }
  for (const key of Object.keys(marks)) {
    marks[key] = { v: null, mt: now };
  }
  recomputeLastFeed();
  for (const record of days) {
    for (const key of DAY_FIELDS) {
      record[key] = key === 'poop' ? '' : 0;
      record.mt[key] = now;
    }
  }

  // The baby's details and every setting back to new (the language stays), newer than every
  // phone's copy, so they all go back to the wizard and nothing old comes back from the account
  const fresh = makeConfig();
  const language = config.language;

  state.cfg_mt = state.cfg_mt || {};
  for (const key of SHARED_KEYS) {
    if (key !== 'language') {
      config[key] = fresh[key];
    }
    state.cfg_mt[key] = now;
  }
  config.language = language;
  config.setup_done = 0;
  state.baby_mt = now;
  state.nap_start = 0;
  state.nap_mt = now;
  persist();
  return syncNow();
}

// ---------------------------------------------------------------- Welcome and sign in

/*
 * The first screen: every phone signs in (or creates the family account) before
 * anything else, so the log is the same everywhere. Cute scenes take turns above
 * the form. Only a server started without accounts, or the page opened as a file,
 * skips it.
 */

const SCENE_PERIOD_MS = 3800;
const SKIN = '#FFDEC8';
const SKIN_SHADE = '#F7C6AC';
const HAIR = '#8C5A3C';
const EYE = '#4A3A3E';
const MOUTH = '#C85A64';
const CHEEK = 'rgba(255, 140, 155, 0.6)';

let loginOpen = false;
let sceneTimer = null;
let lostUser = '';

// A baby asleep at the breast in mum's arms, drawn like the firmware art: flat, round, soft
function nursingSvg() {
  return `<svg class="scene-svg" viewBox="0 0 160 160" aria-hidden="true">
  <defs><clipPath id="nursing-clip"><circle cx="80" cy="86" r="70"/></clipPath></defs>
  <circle cx="80" cy="86" r="70" fill="var(--soft)"/>
  <g clip-path="url(#nursing-clip)">
  <path d="M26 160c0-44 22-66 54-66s54 22 54 66z" fill="var(--primary)"/>
  <path d="M68 84h24v14a12 12 0 0 1-24 0z" fill="${SKIN_SHADE}"/>
  <g transform="rotate(-10 80 58)">
    <circle cx="80" cy="26" r="11" fill="${HAIR}"/>
    <circle cx="80" cy="58" r="27" fill="${SKIN}"/>
    <path d="M53 56a27 27 0 0 1 54 0c-6-13-16-18-27-18s-21 5-27 18z" fill="${HAIR}"/>
    <path d="M66 61q4.5 4 9 0M85 61q4.5 4 9 0" fill="none" stroke="${EYE}" stroke-width="2.4" stroke-linecap="round"/>
    <ellipse cx="64" cy="69" rx="5.5" ry="3.4" fill="${CHEEK}"/>
    <ellipse cx="96" cy="69" rx="5.5" ry="3.4" fill="${CHEEK}"/>
    <path d="M75 73q5 4.5 10 0" fill="none" stroke="${MOUTH}" stroke-width="2.4" stroke-linecap="round"/>
  </g>
  <ellipse cx="78" cy="124" rx="40" ry="21" fill="#fff" transform="rotate(-12 78 124)"/>
  <path d="M42 132c18 10 46 8 66-8" fill="none" stroke="var(--lip)" stroke-width="3" stroke-linecap="round"/>
  <circle cx="104" cy="108" r="16" fill="${SKIN}"/>
  <path d="M96 97q8-6 15 0" fill="none" stroke="${HAIR}" stroke-width="3" stroke-linecap="round"/>
  <path d="M97 110q3 2.6 6 0M106 108q3 2.6 6 0" fill="none" stroke="${EYE}" stroke-width="1.8" stroke-linecap="round"/>
  <ellipse cx="98" cy="116" rx="3.6" ry="2.3" fill="${CHEEK}"/>
  <path d="M36 128c14 16 50 18 78 0" fill="none" stroke="${SKIN}" stroke-width="12" stroke-linecap="round"/>
  </g>
  </svg>`;
}

function sceneFace(parent, name, size) {
  const face = image(parent, name, 'art scene-face bob');

  face.style.width = size + 'px';
  face.style.height = size + 'px';
  return face;
}

function scenes(parent) {
  const box = add(parent, el('div', 'scenes'));
  const stage = add(box, el('div', 'scene-stage'));
  const caption = label(box, 'body scene-caption center', '');
  const dots = add(box, el('div', 'dots'));
  const list = [];

  // 1. At the breast
  const nursing = add(stage, el('div', 'scene'));

  nursing.innerHTML = nursingSvg();
  floatUp(nursing, 'art_heart', 3, 'scene-hearts nursing-hearts');
  list.push({ node: nursing, text: T('Feeds full of love', 'Mamadas cheias de amor', 'Tomas llenas de amor', 'Des tétées pleines d\'amour', 'Stillen voller Liebe', 'Poppate piene d\'amore') });

  // 2. Laughing
  const laugh = add(stage, el('div', 'scene'));

  add(laugh, el('div', 'scene-bg'));
  sceneFace(laugh, 'art_girl_happy', 132);
  for (const [x, y, delay] of [[16, 22, 0], [80, 14, 0.5], [86, 70, 1], [10, 74, 1.4]]) {
    const star = image(laugh, 'art_star', 'art scene-spark twinkle');

    star.style.left = x + '%';
    star.style.top = y + '%';
    star.style.animationDelay = delay + 's';
  }
  list.push({ node: laugh, text: T('Giggles and smiles', 'Gargalhadas e sorrisos', 'Risas y sonrisas', 'Des rires et des sourires', 'Kichern und Lächeln', 'Risate e sorrisi') });

  // 3. Asleep under the moon
  const sleep = add(stage, el('div', 'scene night'));

  add(sleep, el('div', 'scene-bg'));
  image(sleep, 'art_moon', 'art scene-moon bob-slow');
  sceneFace(sleep, 'art_boy_sleep', 126);
  floatUp(sleep, 'art_zzz', 1, 'scene-zzz');
  for (const [x, y, delay] of [[14, 20, 0], [78, 76, 0.7], [20, 78, 1.2]]) {
    const sparkle = maskIcon(sleep, 'art_sparkle', 'scene-spark twinkle');

    sparkle.style.left = x + '%';
    sparkle.style.top = y + '%';
    sparkle.style.animationDelay = delay + 's';
  }
  list.push({ node: sleep, text: T('Sweet dreams', 'Sonos tranquilos', 'Dulces sueños', 'Doux rêves', 'Süße Träume', 'Sogni d\'oro') });

  // 4. Cuddles: two babies and a cloud
  const cuddle = add(stage, el('div', 'scene'));

  add(cuddle, el('div', 'scene-bg'));
  image(cuddle, 'art_cloud', 'art scene-cloud bob-slow');
  const pair = add(cuddle, el('div', 'scene-pair'));

  sceneFace(pair, 'art_boy_happy', 96);
  sceneFace(pair, 'art_girl', 96).style.animationDelay = '0.6s';
  floatUp(cuddle, 'art_heart', 3, 'scene-hearts');
  list.push({ node: cuddle, text: T('Every little moment', 'Cada pequeno momento', 'Cada pequeño momento', 'Chaque petit moment', 'Jeder kleine Moment', 'Ogni piccolo momento') });

  const marks = list.map(function () {
    return add(dots, el('span', 'dot'));
  });
  let index = -1;

  function show(next) {
    index = next % list.length;
    list.forEach(function (scene, i) {
      scene.node.classList.toggle('on', i === index);
      marks[i].classList.toggle('on', i === index);
    });
    caption.textContent = list[index].text;
  }

  show(0);
  clearInterval(sceneTimer);
  sceneTimer = setInterval(function () {
    if (!box.isConnected) {
      clearInterval(sceneTimer);
      return;
    }
    show(index + 1);
  }, SCENE_PERIOD_MS);
  // A tap shows the next one
  stage.addEventListener('click', function () {
    show(index + 1);
  });
  return box;
}

function loginLanguageCb(event) {
  config.language = Number(event.target.value);
  config.lang_chosen = 1;
  persist();
  loginShow();
}

function loginShow(message) {
  loginOpen = true;
  alertClose();
  setTick(null);
  keepAwake(false);

  const root = screenRoot('login');
  const top = add(root, el('div', 'login-top'));
  const language = add(top, el('select', 'roller login-language'));

  language.setAttribute('aria-label', 'Language');
  LANG_NAMES.forEach(function (name, i) {
    const option = add(language, el('option', '', name));

    option.value = String(i);
  });
  language.value = String(langCurrent());
  language.addEventListener('change', loginLanguageCb);

  scenes(root);

  const panel = card(root, 'login-card', 60);

  label(panel, 'title center', 'Baby Feed Care');
  label(panel, 'small muted center', T('Sign in to keep the log on every phone.', 'Entra para teres os registos em todos os telemóveis.', 'Entra para tener el registro en todos los móviles.', 'Connectez-vous pour retrouver le journal sur chaque téléphone.', 'Melde dich an, um das Protokoll auf jedem Handy zu haben.', 'Accedi per avere il registro su ogni telefono.'));

  const form = add(panel, el('form', 'account-form'));
  const user = accountField(form, T('User name', 'Utilizador', 'Usuario', 'Identifiant', 'Benutzername', 'Utente'), 'text', 'username');
  const password = accountField(form, T('Password', 'Palavra-passe', 'Contraseña', 'Mot de passe', 'Passwort', 'Password'), 'password', 'current-password');
  const error = label(form, 'small primary-text center account-error', message || '');
  const signIn = add(form, el('button', 'btn primary wide body', T('Sign in', 'Entrar', 'Entrar', 'Se connecter', 'Anmelden', 'Accedi')));
  const create = button(form, 'soft wide', T('Create account', 'Criar conta', 'Crear cuenta', 'Créer un compte', 'Konto erstellen', 'Crea account'), null);

  signIn.type = 'submit';
  user.value = lostUser;

  function send(path) {
    error.textContent = '';
    signIn.disabled = true;
    create.disabled = true;
    password.autocomplete = path === 'api/register' ? 'new-password' : 'current-password';
    // Without the server, an account already used on this phone still signs in
    signInOrOffline(path, user.value.trim(), password.value).catch(function (reply) {
      error.textContent = accountErrorText(reply && reply.error);
      signIn.disabled = false;
      create.disabled = false;
    });
  }

  const forgot = add(panel, el('button', 'link-btn forgot-link', T('Forgot your password?', 'Esqueceste-te da palavra-passe?', '¿Olvidaste la contraseña?', 'Mot de passe oublié ?', 'Passwort vergessen?', 'Password dimenticata?')));

  forgot.type = 'button';
  forgot.addEventListener('click', function () {
    recoverShow(user.value.trim());
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    send('api/login');
  });
  create.addEventListener('click', function () {
    send('api/register');
  });

  loadScreen(root, -1);
}

// A sign-in, account creation or recovery answered: keep the session, sync, then show the
// recovery code when the server handed out a new one, and open the app
function accountSignedIn(reply) {
  if (reply.ok !== true) {
    throw reply;
  }
  // Another account on this phone: start from that account's data, not this phone's
  if (lostUser && lostUser !== reply.user) {
    feedReset();
    storeFactoryReset();
  }
  lostUser = '';
  account = { user: reply.user, token: reply.token, rev: 0, synced: 0 };
  accountSave();
  return syncNow().then(function () {
    pushRestore();
    if (reply.recovery) {
      recoveryCodeShow(reply.recovery, loginDone);
    } else {
      alertClose();
      loginDone();
    }
  });
}

// Forgotten password: user name + recovery code + a new password
function recoverShow(name) {
  const panel = modal('account');

  label(panel, 'title center', T('New password', 'Nova palavra-passe', 'Nueva contraseña', 'Nouveau mot de passe', 'Neues Passwort', 'Nuova password'));
  label(panel, 'small muted center', T('Use the recovery code you got when you created the account. No code? On a phone still signed in: Settings › Password.', 'Usa o código de recuperação que recebeste ao criar a conta. Sem código? Num telemóvel com a conta aberta: Ajustes › Palavra-passe.', 'Usa el código de recuperación que recibiste al crear la cuenta. ¿Sin código? En un móvil con la cuenta abierta: Ajustes › Contraseña.', 'Utilisez le code de récupération reçu à la création du compte. Pas de code ? Sur un téléphone encore connecté : Réglages › Mot de passe.', 'Nutze den Wiederherstellungscode, den du beim Erstellen bekommen hast. Kein Code? Auf einem angemeldeten Handy: Optionen › Passwort.', 'Usa il codice di recupero ricevuto alla creazione dell\'account. Nessun codice? Su un telefono ancora collegato: Opzioni › Password.'));

  const form = add(panel, el('form', 'account-form'));
  const user = accountField(form, T('User name', 'Utilizador', 'Usuario', 'Identifiant', 'Benutzername', 'Utente'), 'text', 'username');
  const code = accountField(form, T('Recovery code', 'Código de recuperação', 'Código de recuperación', 'Code de récupération', 'Wiederherstellungscode', 'Codice di recupero'), 'text', 'off');
  const password = accountField(form, T('New password', 'Nova palavra-passe', 'Nueva contraseña', 'Nouveau mot de passe', 'Neues Passwort', 'Nuova password'), 'password', 'new-password');
  const error = label(form, 'small primary-text center account-error', '');
  const row = add(form, el('div', 'modal-buttons'));

  user.value = name || '';
  code.maxLength = 20;
  code.placeholder = 'XXXX-XXXX-XXXX';
  code.autocapitalize = 'characters';
  button(row, 'soft', wordCancel(), alertClose);

  const save = add(row, el('button', 'btn primary', T('Change and sign in', 'Mudar e entrar', 'Cambiar y entrar', 'Changer et se connecter', 'Ändern und anmelden', 'Cambia e accedi')));

  save.type = 'submit';
  form.addEventListener('submit', function (event) {
    event.preventDefault();
    error.textContent = '';
    save.disabled = true;
    apiCall('POST', 'api/recover', { user: user.value.trim(), code: code.value, password: password.value }).then(function (reply) {
      if (reply && reply.ok === true) {
        vaultRemember(reply.user, password.value);
      }
      return accountSignedIn(reply);
    }).catch(function (reply) {
      error.textContent = accountErrorText(reply && reply.error);
      save.disabled = false;
    });
  });
  (user.value ? code : user).focus();
}

// Shown once, after creating the account or getting a new code: the only way back in
function recoveryCodeShow(code, done) {
  const panel = modal('account');

  label(panel, 'title center', T('Your recovery code', 'O teu código de recuperação', 'Tu código de recuperación', 'Votre code de récupération', 'Dein Wiederherstellungscode', 'Il tuo codice di recupero'));
  label(panel, 'small muted center', T('Keep it somewhere safe (a photo or a note). It is the only way to set a new password if you forget it. It is shown only now.', 'Guarda-o num sítio seguro (uma fotografia ou uma nota). É a única forma de definir uma nova palavra-passe se a esqueceres. Só aparece agora.', 'Guárdalo en un lugar seguro (una foto o una nota). Es la única forma de poner una contraseña nueva si la olvidas. Solo se muestra ahora.', 'Gardez-le en lieu sûr (une photo ou une note). C\'est le seul moyen de définir un nouveau mot de passe si vous l\'oubliez. Il n\'est affiché que maintenant.', 'Bewahre ihn sicher auf (Foto oder Notiz). Nur damit kannst du ein neues Passwort setzen, wenn du es vergisst. Er wird nur jetzt angezeigt.', 'Conservalo al sicuro (una foto o una nota). È l\'unico modo per impostare una nuova password se la dimentichi. Viene mostrato solo ora.'));

  const box = label(panel, 'recovery-code', code);

  box.setAttribute('aria-label', code.split('').join(' '));

  const tools = add(panel, el('div', 'modal-buttons'));
  const copy = button(tools, 'soft', T('Copy', 'Copiar', 'Copiar', 'Copier', 'Kopieren', 'Copia'), function () {
    copyText(`Baby Feed Care · ${account !== null ? account.user : ''} · ${code}`).then(function (ok) {
      copy.textContent = ok ? T('Copied', 'Copiado', 'Copiado', 'Copié', 'Kopiert', 'Copiato') : code;
    });
  });

  if (navigator.share) {
    button(tools, 'soft', T('Share', 'Partilhar', 'Compartir', 'Partager', 'Teilen', 'Condividi'), function () {
      navigator.share({ title: 'Baby Feed Care', text: `Baby Feed Care · ${account !== null ? account.user : ''} · ${code}` }).catch(noop);
    });
  }

  const row = add(panel, el('div', 'modal-buttons'));

  button(row, 'primary', T('I saved it', 'Já guardei', 'Ya lo guardé', 'C\'est noté', 'Gespeichert', 'Salvato'), function () {
    alertClose();
    if (done) {
      done();
    }
  });
}

// Clipboard API on secure pages; a hidden text field elsewhere (plain http)
function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text).then(function () {
      return true;
    }, function () {
      return false;
    });
  }

  const field = add(document.body, el('textarea', 'copy-field'));
  let ok = false;

  field.value = text;
  field.setAttribute('readonly', '');
  field.select();
  field.setSelectionRange(0, text.length);
  try {
    ok = document.execCommand('copy');
  } catch (error) {
    ok = false;
  }
  field.remove();
  return Promise.resolve(ok);
}

// Signed in: an account that is set up opens on the home screen, a new one asks about the baby
function loginDone() {
  loginOpen = false;
  applyTheme();
  applyBrightness();
  if (config.setup_done !== 0) {
    go(feedActive() ? SCREEN_SESSION : SCREEN_HOME);
    return;
  }
  wizardStart(false);
  // The language was chosen on the welcome screen
  showStep(STEP_WELCOME);
}

function loginRequired() {
  return /^https?:$/.test(window.location.protocol) && account === null;
}

// The phone's language for a first start
function detectLanguage() {
  const code = String(navigator.language || 'en').slice(0, 2).toLowerCase();
  const index = ['en', 'pt', 'es', 'fr', 'de', 'it'].indexOf(code);

  return index < 0 ? 0 : index;
}

// ---------------------------------------------------------------- Secure page (https)

// Wake Lock exists only on secure pages: iPhone ignores every other trick
function secureAvailable() {
  return httpsPort > 0 || secureLink !== '';
}

// The public name when the server has one (same app folder), else this host on the https port
function secureUrl() {
  if (secureLink !== '') {
    return secureLink.replace(/\/$/, '') + window.location.pathname;
  }
  return `https://${window.location.hostname}${httpsPort === 443 ? '' : ':' + httpsPort}/`;
}

function isAndroid() {
  return /Android/.test(navigator.userAgent);
}

function linkButton(parent, className, text, href, download) {
  const link = add(parent, el('a', 'btn ' + className, text));

  link.href = href;
  if (download) {
    link.setAttribute('download', 'babycare-ca.crt');
  }
  return link;
}

// The server has a certificate every phone trusts: nothing to install, only another address
function publicSecureGuide() {
  const panel = modal('guide');
  const steps = add(panel, el('div', 'guide-steps'));
  const step = (number, text) => {
    const row = add(steps, el('div', 'guide-step text-only'));

    add(row, el('span', 'guide-number', String(number)));
    return label(row, 'body guide-text', text);
  };

  panel.insertBefore(label(panel, 'title center', T('Secure page (https)', 'Página segura (https)', 'Página segura (https)', 'Page sécurisée (https)', 'Sichere Seite (https)', 'Pagina sicura (https)')), steps);
  panel.insertBefore(label(panel, 'small muted center', T('Keeping the screen on and notifications need the secure page. This server has a certificate every phone already trusts: nothing to install.', 'Manter o ecrã ligado e as notificações precisam da página segura. Este servidor tem um certificado em que todos os telemóveis já confiam: não é preciso instalar nada.', 'Mantener la pantalla encendida y las notificaciones necesitan la página segura. Este servidor tiene un certificado en el que todos los móviles ya confían: no hay que instalar nada.', 'L\'écran allumé et les notifications ont besoin de la page sécurisée. Ce serveur a un certificat que tous les téléphones reconnaissent déjà : rien à installer.', 'Bildschirm an und Mitteilungen brauchen die sichere Seite. Dieser Server hat ein Zertifikat, dem jedes Handy schon vertraut: nichts zu installieren.', 'Schermo acceso e notifiche richiedono la pagina sicura. Questo server ha un certificato già riconosciuto da tutti i telefoni: niente da installare.')), steps);

  const open = step(1, T('Open the secure page:', 'Abre a página segura:', 'Abre la página segura:', 'Ouvrez la page sécurisée :', 'Öffne die sichere Seite:', 'Apri la pagina sicura:'));

  linkButton(open, 'primary small-text guide-action', secureUrl().replace(/^https:\/\//, '').replace(/\/$/, ''), secureUrl(), false);
  step(2, T('Sign in again: it is another page for the browser, the log comes back with the sync.', 'Entra de novo na conta: para o browser é outra página, os registos voltam com a sincronização.', 'Vuelve a entrar: para el navegador es otra página, el registro vuelve con la sincronización.', 'Reconnectez-vous : pour le navigateur c\'est une autre page, le journal revient avec la synchronisation.', 'Melde dich neu an: für den Browser ist es eine andere Seite, das Protokoll kommt per Synchronisierung.', 'Accedi di nuovo: per il browser è un\'altra pagina, il registro torna con la sincronizzazione.'));
  if (isAppleTouch()) {
    step(3, T('On iPhone, add it to the Home Screen from that page (Share › Add to Home Screen).', 'No iPhone, adiciona-a ao ecrã principal a partir dessa página (Partilhar › Adicionar ao ecrã principal).', 'En iPhone, añádela a la pantalla de inicio desde esa página (Compartir › Añadir a pantalla de inicio).', 'Sur iPhone, ajoutez-la à l\'écran d\'accueil depuis cette page (Partager › Sur l\'écran d\'accueil).', 'Auf dem iPhone von dieser Seite zum Home-Bildschirm hinzufügen (Teilen › Zum Home-Bildschirm).', 'Su iPhone, aggiungila alla Home da quella pagina (Condividi › Aggiungi alla schermata Home).'));
  }

  const row = add(panel, el('div', 'modal-buttons'));

  button(row, 'soft', T('Close', 'Fechar', 'Cerrar', 'Fermer', 'Schließen', 'Chiudi'), alertClose);
}

// Install the home network's certificate once, then use https://babycare.local
function secureGuide() {
  if (secureLink !== '') {
    publicSecureGuide();
    return;
  }

  const panel = modal('guide');
  const steps = add(panel, el('div', 'guide-steps'));
  const step = (number, text) => {
    const row = add(steps, el('div', 'guide-step text-only'));

    add(row, el('span', 'guide-number', String(number)));
    // Buttons of a step go under its text
    return label(row, 'body guide-text', text);
  };

  panel.insertBefore(label(panel, 'title center', T('Keep the screen on', 'Ecrã sempre ligado', 'Pantalla siempre encendida', 'Écran toujours allumé', 'Bildschirm immer an', 'Schermo sempre acceso')), steps);
  panel.insertBefore(label(panel, 'small muted center', T('Phones only keep the screen on for secure pages (https). Install the home network certificate once on this phone:', 'Os telemóveis só mantêm o ecrã ligado em páginas seguras (https). Instala uma vez o certificado da rede de casa neste telemóvel:', 'Los móviles solo mantienen la pantalla encendida en páginas seguras (https). Instala una vez el certificado de la red de casa en este móvil:', 'Les téléphones ne gardent l\'écran allumé que sur les pages sécurisées (https). Installez une fois le certificat du réseau de la maison sur ce téléphone :', 'Handys halten den Bildschirm nur bei sicheren Seiten (https) an. Installiere einmal das Zertifikat des Heimnetzes auf diesem Handy:', 'I telefoni tengono lo schermo acceso solo per le pagine sicure (https). Installa una volta il certificato della rete di casa su questo telefono:')), steps);

  linkButton(step(1, T('Download the certificate:', 'Descarrega o certificado:', 'Descarga el certificado:', 'Téléchargez le certificat :', 'Lade das Zertifikat:', 'Scarica il certificato:')), 'soft small-text guide-action', T('Download', 'Descarregar', 'Descargar', 'Télécharger', 'Laden', 'Scarica'), 'ca.crt', true);
  if (isAppleTouch()) {
    step(2, T('Settings › General › VPN & Device Management › tap the downloaded profile › Install.', 'Definições › Geral › VPN e gestão de dispositivos › toca no perfil descarregado › Instalar.', 'Ajustes › General › VPN y gestión de dispositivos › toca el perfil descargado › Instalar.', 'Réglages › Général › VPN et gestion de l\'appareil › touchez le profil téléchargé › Installer.', 'Einstellungen › Allgemein › VPN und Geräteverwaltung › geladenes Profil › Installieren.', 'Impostazioni › Generali › VPN e gestione dispositivo › tocca il profilo scaricato › Installa.'));
    step(3, T('Settings › General › About › Certificate Trust Settings: turn on the certificate you installed ("… local CA").', 'Definições › Geral › Informações › Definições de confiança de certificados: ativa o certificado que instalaste ("… local CA").', 'Ajustes › General › Información › Ajustes de confianza de certificados: activa el certificado instalado ("… local CA").', 'Réglages › Général › Informations › Réglages de confiance des certificats : activez le certificat installé (« … local CA »).', 'Einstellungen › Allgemein › Info › Zertifikatsvertrauenseinstellungen: das installierte Zertifikat („… local CA") einschalten.', 'Impostazioni › Generali › Info › Impostazioni attendibilità certificati: attiva il certificato installato ("… local CA").'));
  } else if (isAndroid()) {
    step(2, T('Settings › Security › Encryption & credentials › Install a certificate › CA certificate, and choose the downloaded file.', 'Definições › Segurança › Encriptação e credenciais › Instalar um certificado › Certificado CA, e escolhe o ficheiro descarregado.', 'Ajustes › Seguridad › Cifrado y credenciales › Instalar un certificado › Certificado de CA, y elige el archivo descargado.', 'Paramètres › Sécurité › Chiffrement et identifiants › Installer un certificat › Certificat CA, puis choisissez le fichier.', 'Einstellungen › Sicherheit › Verschlüsselung & Anmeldedaten › Zertifikat installieren › CA-Zertifikat, dann die Datei wählen.', 'Impostazioni › Sicurezza › Crittografia e credenziali › Installa un certificato › Certificato CA, poi scegli il file.'));
  } else {
    step(2, T('Open the file and trust it for websites.', 'Abre o ficheiro e confia nele para sites.', 'Abre el archivo y confía en él para sitios web.', 'Ouvrez le fichier et faites-lui confiance pour les sites.', 'Öffne die Datei und vertraue ihr für Websites.', 'Apri il file e consideralo attendibile per i siti.'));
  }

  const last = step(isAppleTouch() ? 4 : 3, T('Open the secure page and sign in again (on iPhone, add it to the Home Screen from there):', 'Abre a página segura e entra de novo na conta (no iPhone, adiciona-a ao ecrã principal a partir daí):', 'Abre la página segura y vuelve a entrar (en iPhone, añádela a la pantalla de inicio desde ahí):', 'Ouvrez la page sécurisée et reconnectez-vous (sur iPhone, ajoutez-la à l\'écran d\'accueil depuis là) :', 'Öffne die sichere Seite und melde dich neu an (auf dem iPhone von dort zum Home-Bildschirm):', 'Apri la pagina sicura e accedi di nuovo (su iPhone, aggiungila alla Home da lì):'));

  linkButton(last, 'primary small-text guide-action', secureUrl().replace(/\/$/, ''), secureUrl(), false);

  const row = add(panel, el('div', 'modal-buttons'));

  button(row, 'soft', T('Close', 'Fechar', 'Cerrar', 'Fermer', 'Schließen', 'Chiudi'), alertClose);
}

// ---------------------------------------------------------------- Notifications (Web Push)

/*
 * A page in the background or behind the lock screen is frozen by the phone, so "Time to switch!"
 * and "Time to feed" cannot ring from the page. With notifications on, the app tells the server
 * when they are due (api/push/schedule, recomputed every tick and sent when it changes); at that
 * time the server sends a Web Push (server/push.py) and the service worker (the "sw-source"
 * block above, served as sw.js) puts it on the notification bar.
 * Needs a secure page (https), the babycare server with push (api/ping gives its key) and an
 * account; on iPhone the Home Screen app (iOS 16.4+). The switch belongs to this phone: it is
 * kept apart from makeConfig() (a phone without permission cannot take it from the account).
 */
const PUSH_KEY = 'baby-feed-care.push';
const DEVICE_KEY = 'baby-feed-care.device';
const PUSH_RETRY_MS = 30000;
const PUSH_SUBSCRIBE_TIMEOUT_MS = 30000;

// The server's public key (VAPID) from api/ping; '' = the server has no notifications
let pushKey = '';
// This phone's subscription endpoint while notifications are on, '' = off
let pushEndpoint = storageGet(PUSH_KEY);
let pushSentPlan = '';
let pushSending = false;
let pushRetryAt = 0;
let pushNote = '';

function storageGet(key) {
  try {
    return window.localStorage.getItem(key) || '';
  } catch (error) {
    return '';
  }
}

function storageSet(key, value) {
  try {
    if (value) {
      window.localStorage.setItem(key, value);
    } else {
      window.localStorage.removeItem(key);
    }
  } catch (error) {
    // Private mode
  }
}

// Identifies this phone's own alerts (the switch alert of the feed running here)
function deviceId() {
  let id = storageGet(DEVICE_KEY);

  if (!id) {
    id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    storageSet(DEVICE_KEY, id);
  }
  return id;
}

function pushSupported() {
  return window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function pushOn() {
  return pushEndpoint !== '' && pushKey !== '' && account !== null && pushSupported() && Notification.permission === 'granted';
}

function base64UrlBytes(text) {
  const padded = (text + '==='.slice((text.length + 3) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(padded);
  const bytes = new Uint8Array(raw.length);

  for (let i = 0; i < raw.length; i++) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
}

function sameBytes(buffer, bytes) {
  if (!buffer) {
    return false;
  }

  const view = new Uint8Array(buffer);

  return view.length === bytes.length && view.every(function (value, index) {
    return value === bytes[index];
  });
}

// Registers sw.js, subscribes with the server's key (again if the key changed) and tells the server
// A failed step: which one (sw, push, server) and the browser's or server's own words
function pushError(step, error) {
  const detail = error && (error.message || error.error || (error.status ? 'HTTP ' + error.status : '')) || String(error);
  const failure = new Error(detail);

  failure.step = step;
  return failure;
}

function pushSubscribe() {
  const key = base64UrlBytes(pushKey);

  return navigator.serviceWorker.register('sw.js').then(function () {
    return navigator.serviceWorker.ready;
  }, function (error) {
    throw pushError('sw', error);
  }).then(function (registration) {
    return registration.pushManager.getSubscription().then(function (old) {
      if (old !== null && sameBytes(old.options && old.options.applicationServerKey, key)) {
        return old;
      }

      const drop = old !== null ? old.unsubscribe().catch(noop) : Promise.resolve();

      return drop.then(function () {
        return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      });
    }).catch(function (error) {
      throw error.step ? error : pushError('push', error);
    });
  }).then(function (subscription) {
    return apiCall('POST', 'api/push/subscribe', { subscription: subscription.toJSON() }).catch(function (error) {
      throw pushError('server', error);
    }).then(function (reply) {
      if (reply.ok !== true) {
        throw pushError('server', reply);
      }
      pushEndpoint = subscription.endpoint;
      storageSet(PUSH_KEY, pushEndpoint);
      pushSentPlan = '';
      pushRetryAt = 0;
      pushPlanUpdate();
    });
  });
}

// Signing out or the switch turned off: the server forgets this phone and its switch alert
function pushTurnOff() {
  const endpoint = pushEndpoint;
  // Sign out clears the account right after this call: the requests keep its token
  const token = account !== null ? account.token : '';

  pushEndpoint = '';
  storageSet(PUSH_KEY, '');
  pushSentPlan = '';

  const server = token && endpoint
    ? apiCall('POST', 'api/push/schedule', { events: [{ id: 'swap:' + deviceId(), at: 0 }] }, token).then(function () {
      return apiCall('POST', 'api/push/unsubscribe', { endpoint: endpoint }, token);
    }).catch(noop)
    : Promise.resolve();
  const browser = pushSupported()
    ? navigator.serviceWorker.getRegistration().then(function (registration) {
      return registration ? registration.pushManager.getSubscription() : null;
    }).then(function (subscription) {
      return subscription !== null ? subscription.unsubscribe() : false;
    }).catch(noop)
    : Promise.resolve();

  return Promise.all([server, browser]);
}

// After api/ping or a sign-in: a phone that had notifications on subscribes again (same or new
// server key, another account); permission was already given, so no tap is needed
function pushRestore() {
  if (pushEndpoint === '' || pushKey === '' || account === null || account.offline || !pushSupported() || Notification.permission !== 'granted') {
    return;
  }
  pushSubscribe().catch(noop);
}

// The alerts the server should send for this account, as they stand now
function pushPlan() {
  const events = [];
  const now = clockNow();
  const quiet = (at) => config.quiet_night !== 0 && isNight(at);

  // The switch alert of the feed running on this phone (the timer stays on its phone)
  let swapAt = 0;

  if (feedActive() && !feedPaused() && !feedSwapAlerted()) {
    // Fixed while the feed runs: last_tick and stint grow together
    swapAt = session.last_tick - session.stint + config.swap_min * 60;
    if (swapAt <= now) {
      swapAt = 0;
    }
  }

  const swap = { id: 'swap:' + deviceId(), at: swapAt * 1000 };

  if (swapAt !== 0) {
    Object.assign(swap, swapAlertText(), { silent: quiet(swapAt) });
  }
  events.push(swap);

  // "Time to feed": one for the account, the phone that changed something last sets it
  let feedAt = 0;

  if (!feedActive() && !feedRemoteLive() && config.setup_done !== 0 && state.last_feed_end !== 0) {
    feedAt = Math.max(state.last_feed_end + feedIntervalSeconds(), snoozeUntil);
    if (feedAt <= now || (alertedFor === state.last_feed_end && snoozeUntil <= now)) {
      feedAt = 0;
    }
  }

  const feed = { id: 'feed', at: feedAt * 1000 };

  if (feedAt !== 0) {
    Object.assign(feed, feedAlertText(), { silent: quiet(feedAt) });
  }
  events.push(feed);

  // The next monthly birthday, in the morning: "x months" / "x years" (one for the account)
  const party = partyNext(now);
  const partyEvent = { id: 'party', at: party !== null ? party.at * 1000 : 0 };

  if (party !== null) {
    Object.assign(partyEvent, partyText(party.months), { silent: quiet(party.at) });
  }
  events.push(partyEvent);

  const fest = festivalNext(now);
  const festEvent = { id: 'fest', at: fest !== null ? fest.at * 1000 : 0 };

  if (fest !== null) {
    Object.assign(festEvent, festivalText(fest.fest), { silent: quiet(fest.at) });
  }
  events.push(festEvent);
  // Nothing reaches the notification bar before the baby is born
  const bornAt = Math.floor(new Date(config.birth_year, config.birth_month - 1, config.birth_day, 0, 0, 0).getTime() / 1000);

  return events.concat(reminderEvents(now, quiet)).map(function (event) {
    return event.at && event.at / 1000 < bornAt ? { id: event.id, at: 0 } : event;
  });
}

// Called every tick: sends the plan when it changed (and again later after a failure)
function pushPlanUpdate() {
  if (!pushOn() || pushSending || loginOpen || Date.now() < pushRetryAt || (account !== null && account.offline) || syncHoldingFeedAlert()) {
    return;
  }

  const events = pushPlan();
  const plan = JSON.stringify(events);

  if (plan === pushSentPlan) {
    return;
  }
  pushSending = true;
  apiCall('POST', 'api/push/schedule', { events: events }).then(function (reply) {
    if (reply.ok !== true) {
      throw reply;
    }
    pushSentPlan = plan;
  }).catch(function () {
    pushRetryAt = Date.now() + PUSH_RETRY_MS;
  }).finally(function () {
    pushSending = false;
  });
}

// The app is on screen: the notifications it already shows as alerts go away
function pushCloseShown() {
  if (!pushSupported() || !navigator.serviceWorker.controller) {
    return;
  }
  navigator.serviceWorker.getRegistration().then(function (registration) {
    return registration ? registration.getNotifications() : [];
  }).then(function (list) {
    for (const notification of list) {
      notification.close();
    }
  }).catch(noop);
}

function pushTest() {
  return apiCall('POST', 'api/push/schedule', {
    events: [{
      id: 'test:' + deviceId(),
      at: Date.now(),
      title: 'Baby Feed Care',
      body: T('Notifications are on. The alerts also arrive with the app closed.', 'As notificações estão ligadas. Os avisos chegam mesmo com a app fechada.', 'Las notificaciones están activadas. Los avisos llegan aunque la app esté cerrada.', 'Les notifications sont activées. Les alertes arrivent même app fermée.', 'Mitteilungen sind an. Hinweise kommen auch bei geschlossener App.', 'Le notifiche sono attive. Gli avvisi arrivano anche ad app chiusa.'),
    }],
  }).catch(noop);
}

function pushSwitchCb(event) {
  const input = event.target;

  if (!input.checked) {
    pushTurnOff();
    paintPush(T('Off', 'Desligadas', 'Desactivadas', 'Désactivées', 'Aus', 'Disattivate'));
    return;
  }

  paintPush(T('Turning on…', 'A ligar…', 'Activando…', 'Activation…', 'Wird eingeschaltet…', 'Attivazione…'));
  // Asked straight from the tap: iPhone only shows the question for a tap
  let asking;

  try {
    asking = Promise.resolve(Notification.requestPermission());
  } catch (error) {
    asking = Promise.resolve(Notification.permission);
  }
  asking.then(function (permission) {
    if (permission !== 'granted') {
      throw new Error('denied');
    }
    // A phone without a push service (no internet, Chrome without Google Play) may never answer
    return Promise.race([pushSubscribe(), new Promise(function (resolve, reject) {
      setTimeout(function () {
        reject(pushError('push', new Error('timeout')));
      }, PUSH_SUBSCRIBE_TIMEOUT_MS);
    })]);
  }).then(function () {
    paintPush('');
    pushTest();
    refresh();
  }).catch(function (error) {
    input.checked = false;
    pushEndpoint = '';
    storageSet(PUSH_KEY, '');
    paintPush(pushFailureText(error));
  });
}

function pushFailureText(error) {
  const detail = error && error.message ? ` (${error.message})` : '';

  if (error && error.message === 'denied') {
    return T('Not allowed: allow notifications for this site in the browser or phone settings.', 'Não autorizado: permite as notificações deste site nas definições do browser ou do telemóvel.', 'No permitido: permite las notificaciones de este sitio en los ajustes del navegador o del móvil.', 'Refusé : autorisez les notifications de ce site dans les réglages du navigateur ou du téléphone.', 'Nicht erlaubt: Mitteilungen für diese Seite in den Browser- oder Handy-Einstellungen erlauben.', 'Non consentito: consenti le notifiche di questo sito nelle impostazioni del browser o del telefono.');
  }
  if (error && error.step === 'sw') {
    // No sw.js on this server, or a certificate the phone does not trust
    return T('The server did not give sw.js: update the server, and use the https page with the installed certificate.', 'O servidor não deu o sw.js: atualiza o servidor e usa a página https com o certificado instalado.', 'El servidor no dio sw.js: actualiza el servidor y usa la página https con el certificado instalado.', 'Le serveur n\'a pas fourni sw.js : mettez à jour le serveur et utilisez la page https avec le certificat installé.', 'Der Server lieferte kein sw.js: Server aktualisieren und die https-Seite mit installiertem Zertifikat nutzen.', 'Il server non ha fornito sw.js: aggiorna il server e usa la pagina https con il certificato installato.') + detail;
  }
  if (error && error.step === 'push') {
    return T('The phone\'s push service refused (no internet? Chrome without Google Play?)', 'O serviço de notificações do telemóvel recusou (sem internet? Chrome sem Google Play?)', 'El servicio de notificaciones del móvil se negó (¿sin internet? ¿Chrome sin Google Play?)', 'Le service de notifications du téléphone a refusé (pas d\'internet ? Chrome sans Google Play ?)', 'Der Mitteilungsdienst des Handys lehnte ab (kein Internet? Chrome ohne Google Play?)', 'Il servizio notifiche del telefono ha rifiutato (niente internet? Chrome senza Google Play?)') + detail;
  }
  if (error && error.step === 'server') {
    return T('The server did not accept it', 'O servidor não aceitou', 'El servidor no lo aceptó', 'Le serveur a refusé', 'Der Server lehnte ab', 'Il server non l\'ha accettato') + detail;
  }
  return T('Could not turn on', 'Não foi possível ligar', 'No se pudo activar', 'Activation impossible', 'Einschalten nicht möglich', 'Impossibile attivare') + detail;
}

function pushStateText() {
  if (pushOn()) {
    return T('Alerts arrive with the app closed or the screen locked.', 'Os avisos chegam com a app fechada ou o ecrã bloqueado.', 'Los avisos llegan con la app cerrada o la pantalla bloqueada.', 'Les alertes arrivent app fermée ou écran verrouillé.', 'Hinweise kommen bei geschlossener App oder gesperrtem Bildschirm.', 'Gli avvisi arrivano ad app chiusa o schermo bloccato.');
  }
  return T('On the notification bar when the app is closed.', 'Na barra de notificações quando a app está fechada.', 'En la barra de notificaciones con la app cerrada.', 'Dans la barre de notifications quand l\'app est fermée.', 'In der Mitteilungsleiste, wenn die App zu ist.', 'Nella barra delle notifiche quando l\'app è chiusa.');
}

function paintPush(text, into) {
  pushNote = text;

  // While Settings is being built its row is not in the page yet
  const target = into || document.getElementById('push-state');

  if (target !== null) {
    target.textContent = text || pushStateText();
  }
}

function addPushRow(list) {
  if (account === null) {
    return;
  }

  const title = T('Notifications', 'Notificações', 'Notificaciones', 'Notifications', 'Mitteilungen', 'Notifiche');
  const noteRow = (note) => {
    const control = addRow(list, title);
    const row = control.parentNode;

    row.classList.add('with-note');
    label(row.querySelector('.row-title'), 'small muted row-note', note);
    return control;
  };
  const guideRow = (note, guide) => {
    button(noteRow(note), 'soft small-btn', T('How?', 'Como?', '¿Cómo?', 'Comment ?', 'Wie?', 'Come?'), function () {
      clickSound();
      guide();
    });
  };

  // Notifications need a secure page; iPhone only gives them to the Home Screen app
  if (!window.isSecureContext) {
    if (secureAvailable()) {
      guideRow(T('Needs the secure page (https).', 'Precisa da página segura (https).', 'Necesita la página segura (https).', 'Il faut la page sécurisée (https).', 'Braucht die sichere Seite (https).', 'Serve la pagina sicura (https).'), secureGuide);
    } else {
      noteRow(T('Needs the secure page (https): turn on https on the server.', 'Precisa da página segura (https): liga o https no servidor.', 'Necesita la página segura (https): activa https en el servidor.', 'Il faut la page sécurisée (https) : activez https sur le serveur.', 'Braucht die sichere Seite (https): https am Server einschalten.', 'Serve la pagina sicura (https): attiva https sul server.'));
    }
    return;
  }
  if (pushKey === '') {
    noteRow(T('This server does not send notifications yet: update the babycare server.', 'Este servidor ainda não envia notificações: atualiza o servidor babycare.', 'Este servidor aún no envía notificaciones: actualízalo (servidor babycare).', 'Ce serveur n\'envoie pas encore de notifications : mettez à jour le serveur babycare.', 'Dieser Server sendet noch keine Mitteilungen: bitte den babycare-Server aktualisieren.', 'Questo server non invia ancora notifiche: aggiorna il server babycare.'));
    return;
  }
  if (isAppleTouch() && !runningStandalone()) {
    guideRow(T('On iPhone: open the app from the Home Screen.', 'No iPhone: abre a app pelo ecrã principal.', 'En iPhone: abre la app desde la pantalla de inicio.', 'Sur iPhone : ouvrez l\'app depuis l\'écran d\'accueil.', 'Auf dem iPhone: App vom Home-Bildschirm öffnen.', 'Su iPhone: apri l\'app dalla schermata Home.'), homeScreenGuide);
    return;
  }

  const supported = pushSupported();
  const input = addSwitch(list, title, supported && pushOn(), pushSwitchCb);
  const row = input.closest('.row');
  const note = label(row.querySelector('.row-title'), 'small muted row-note', '');

  const stateEl = add(note, el('span', '', ''));

  stateEl.id = 'push-state';
  row.classList.add('with-note');
  if (!supported) {
    input.disabled = true;
    paintPush(T('This browser cannot show them.', 'Este browser não as consegue mostrar.', 'Este navegador no puede mostrarlas.', 'Ce navigateur ne peut pas les afficher.', 'Dieser Browser kann sie nicht zeigen.', 'Questo browser non può mostrarle.'), stateEl);
  } else if (Notification.permission === 'denied') {
    input.disabled = true;
    paintPush(T('Blocked: allow them in the browser or phone settings.', 'Bloqueadas: permite-as nas definições do browser ou do telemóvel.', 'Bloqueadas: permítelas en los ajustes del navegador o del móvil.', 'Bloquées : autorisez-les dans les réglages du navigateur ou du téléphone.', 'Blockiert: in den Browser- oder Handy-Einstellungen erlauben.', 'Bloccate: consentile nelle impostazioni del browser o del telefono.'), stateEl);
  } else {
    // A message from the last attempt stays until Settings is opened again
    paintPush(pushNote, stateEl);
    pushNote = '';
  }
  if (supported && pushOn()) {
    const test = add(note, el('button', 'link-btn', T(' Test', ' Testar', ' Probar', ' Tester', ' Testen', ' Prova')));

    test.type = 'button';
    test.addEventListener('click', pushTestCb);
  }
}

function pushTestCb() {
  clickSound();
  paintPush(T('Sent: it should arrive in a few seconds.', 'Enviada: deve chegar dentro de segundos.', 'Enviada: debería llegar en unos segundos.', 'Envoyée : elle arrive dans quelques secondes.', 'Gesendet: kommt in wenigen Sekunden.', 'Inviata: arriva tra pochi secondi.'));
  pushTest();
}
