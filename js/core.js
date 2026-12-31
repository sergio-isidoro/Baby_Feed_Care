'use strict';

// Storage key and limits
const STORAGE_KEY = 'baby-feed-care.v1';
const NAME_MAX_LEN = 16;
// Long enough for the statistics (about two months of feeds)
const HISTORY_LENGTH = 3000;
const NAP_LENGTH = 1500;
const DAY_LENGTH = 400;
const WEEK_DAYS = 7;
// The other logs, synced like feeds and naps (each record: id, mt, start = epoch seconds)
const MORE_LENGTH = { growth: 120, bottles: 600, diary: 60, pump: 400, diapers: 800, mood: 800, vitd: 400, temp: 400, meds: 400, solids: 600, visits: 120 };
const APP_MIN_NAP_S = 60;
const APP_MAX_FEED_MIN = 120;
const SIDE_LEFT = 0;
const SIDE_RIGHT = 1;
const SIDE_NONE = 2;
const GENDER_BOY = 0;
const GENDER_GIRL = 1;
const MIN_RECORD_SECONDS = 20;
const SAVE_PERIOD_S = 30;
const LIVE_FEED_SYNC_S = 5;
const LIVE_FEED_STALE_S = 3 * 3600;
const MAX_RESUME_GAP_S = 4 * 3600;
const LANG_COUNT = 6;
const LANG_NAMES = ['English', 'Português', 'Español', 'Français', 'Deutsch', 'Italiano'];

// Colour themes, same values as the device (ui_common.c). Auto: pink for a girl, blue for a boy.
const THEME_AUTO = 0;
const THEME_PINK = 1;
const THEME_BLUE = 2;
const THEME_COUNT = 6;
const THEMES = [
  null,
  { bg: '#FFF0F5', primary: '#FF7FA5', soft: '#FFD9E6', lip: '#FAD0DE', text: '#5A3345', muted: '#A8798A' },
  { bg: '#EEF6FF', primary: '#5FA8F5', soft: '#D3E6FD', lip: '#C8DEF7', text: '#2D4563', muted: '#7B93AD' },
  { bg: '#ECFAF4', primary: '#46C39A', soft: '#CDEFE1', lip: '#BFE6D5', text: '#2E5346', muted: '#76998B' },
  { bg: '#F5F0FF', primary: '#A98BF0', soft: '#E2D7FB', lip: '#D7C9F5', text: '#47386B', muted: '#8E7FB0' },
  { bg: '#FFF3EA', primary: '#FF9A6B', soft: '#FFDCC8', lip: '#F8D0B8', text: '#5E3A2A', muted: '#A9826F' },
];
const THEME_NAMES = [
  ['Auto', 'Pink', 'Blue', 'Mint', 'Lilac', 'Peach'],
  ['Auto', 'Rosa', 'Azul', 'Menta', 'Lilás', 'Pêssego'],
  ['Auto', 'Rosa', 'Azul', 'Menta', 'Lila', 'Melocotón'],
  ['Auto', 'Rose', 'Bleu', 'Menthe', 'Lilas', 'Pêche'],
  ['Auto', 'Rosa', 'Blau', 'Minze', 'Flieder', 'Pfirsich'],
  ['Auto', 'Rosa', 'Blu', 'Menta', 'Lilla', 'Pesca'],
];

let config = null;
let state = null;
let history = [];
let naps = [];
let days = [];
let removed = {};
let session = null;
let storageOk = true;
// Growth, bottles, milk stock, pumping and the diary: { kind: [records] }
let more = makeMore();
// Small synced facts, newest change wins per key: { key: { v, mt } } (vitamin D given, vaccines...)
let marks = {};

// ---------------------------------------------------------------- Storage

function makeConfig() {
  const today = new Date();

  return {
    setup_done: 0,
    gender: GENDER_GIRL,
    buzzer_on: 1,
    auto_night: 1,
    brightness: 100,
    swap_min: 15,
    feed_interval_min: 180,
    feed_adaptive: 0,
    feed_meal_ml: 90,
    feed_breast_ml_30: 90,
    sleep_s: 60,
    birth_year: today.getFullYear(),
    birth_month: today.getMonth() + 1,
    birth_day: today.getDate(),
    name: '',
    quiet_night: 1,
    bedside_clock: 1,
    night_brightness: 100,
    night_start: 22,
    night_end: 7,
    volume: 2,
    click_sound: 1,
    lullaby_song: 0,
    lullaby_min: 15,
    light_color: 0,
    light_level: 30,
    language: 0,
    theme: THEME_AUTO,
    fullscreen: 0,
    keep_on: 0,
    // Night light: stars turning over the colour, like a projector
    light_stars: 1,
    // Sleep sounds: which one and for how long (0 = until stopped)
    sound_id: 0,
    sound_min: 30,
    // Reminders: vitamin D every day at this hour (0 = off), a diaper check after so many hours (0 = off),
    // bath interval in days (0 = off) and preferred hour, stored milk expiry warning lead days
    vitd_hour: 0,
    diaper_hours: 0,
    bath_days: 0,
    bath_hour: 19,
    stock_fridge_warn: 1,
    stock_freezer_warn: 7,
    vaccine_remind: 1,
    // Country (COUNTRIES): vaccine schedule and Mother's Day
    country: 'PT',
    // Clock format: 0 = 24H, 1 = 12H AM/PM
    clock_12h: 0,
    // Night pure OLED black (#000000), one-hand midnight quick mode, temperature unit (0 = °C, 1 = °F)
    night_oled: 0,
    one_hand: 0,
    temp_unit: 0,
    // Parenting messages & mode: dad_messages includes Dad in annual daily messages (default ON),
    // dad_only enables single male parenting mode (hides breastfeeding & pumping, reversible anytime)
    dad_messages: 1,
    dad_only: 0,
  };
}

function isDadOnly() {
  return Boolean(config && config.dad_only !== 0);
}

function makeState() {
  return {
    last_feed_end: 0,
    nap_start: 0,
    nap_device: '',
    last_nap_seconds: 0,
    diaper_day: 0,
    last_side: SIDE_NONE,
    wet_today: 0,
    dirty_today: 0,
    cfg_mt: {},
    live_feed: null,
  };
}

function makeSession() {
  return {
    start: 0,
    last_tick: 0,
    seconds: [0, 0],
    stint: 0,
    active: 0,
    paused: 0,
    side: SIDE_LEFT,
    previous_last_side: SIDE_NONE,
    swap_alerted: 0,
  };
}

function makeMore() {
  const value = {};

  for (const kind of Object.keys(MORE_LENGTH)) {
    value[kind] = [];
  }
  return value;
}

function storeDefaults() {
  more = makeMore();
  marks = {};
  config = makeConfig();
  state = makeState();
  history = [];
  naps = [];
  days = [];
  removed = {};
  session = makeSession();
}

function storeInit() {
  let data = null;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);

    data = raw === null ? null : JSON.parse(raw);
  } catch (error) {
    storageOk = storageOk && !(error instanceof DOMException);
    data = null;
  }
  storeLoad(data);
}

// Puts one baby's saved data (the object persist() writes) into the globals; null = a new baby
function storeLoad(data) {
  storeDefaults();
  if (!data || typeof data !== 'object') {
    return;
  }
  try {
    Object.assign(config, data.config);
    delete config.clock_offset_ms;
    Object.assign(state, data.state);
    Object.assign(session, data.session);
    history = Array.isArray(data.history) ? data.history.slice(0, HISTORY_LENGTH) : [];
    naps = Array.isArray(data.naps) ? data.naps.slice(0, NAP_LENGTH) : [];
    days = Array.isArray(data.days) ? data.days.slice(0, DAY_LENGTH) : [];
    // Version 1 kept today's diapers in the state: move them to the day counters
    if (!Array.isArray(data.days) && state.diaper_day !== 0 && (state.wet_today || state.dirty_today)) {
      days = [{ day: state.diaper_day, wet: state.wet_today, dirty: state.dirty_today, water: 0 }];
    }
    if (config.lullaby_song > 3) {
      config.lullaby_song = 0;
    }
    removed = data.removed && typeof data.removed === 'object' ? data.removed : {};
    for (const kind of Object.keys(MORE_LENGTH)) {
      more[kind] = data.more && Array.isArray(data.more[kind]) ? data.more[kind].slice(0, MORE_LENGTH[kind]) : [];
    }
    marks = data.marks && typeof data.marks === 'object' ? data.marks : {};
    // Synced records need an id and a change time; older saves had neither
    for (const record of history.concat(naps)) {
      record.id = record.id || newId();
      record.mt = record.mt || 1;
    }
    for (const record of days) {
      record.mt = record.mt || {};
      record.wet = Number(record.wet) || 0;
      record.dirty = Number(record.dirty) || 0;
    }
    diaperSyncAllFromDetails();
    // Details saved before sync existed count as older than any change made since
    state.cfg_mt = state.cfg_mt && typeof state.cfg_mt === 'object' ? state.cfg_mt : {};
    if (config.setup_done !== 0 && !state.baby_mt) {
      state.baby_mt = 1;
    }
  } catch (error) {
    storeDefaults();
  }
}

// A random id for a feed or a nap, so records from different phones never collide
function newId() {
  const bytes = new Uint8Array(9);

  if (window.crypto && window.crypto.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, function (value) {
    return (value % 36).toString(36);
  }).join('');
}

// Everything in config is kept with the account: the baby's details and every setting
// (Settings, the night light and the lullaby), so a phone that signs in again, the https page,
// a Home Screen app or another phone all get the same. Each key carries its own change time
// (state.cfg_mt), so changes made on two phones at once to different settings both survive.
const SHARED_KEYS = Object.keys(makeConfig());
let sharedSnapshot = {};

// The current value of every shared key, as text, to see which ones changed
function sharedValues() {
  const values = {};

  for (const key of SHARED_KEYS) {
    values[key] = JSON.stringify(config[key]);
  }
  return values;
}

function persist() {
  if (!storageOk) {
    return;
  }

  const shared = sharedValues();

  // Only a phone with a baby set up can claim newer settings: an empty phone (after sign out or a
  // new install, or in the wizard) must never win over the account's. Finishing the wizard stamps
  // every key, because all of them were chosen just now.
  if (!applyingRemote && config.setup_done !== 0) {
    const justSetUp = sharedSnapshot.setup_done !== undefined && sharedSnapshot.setup_done !== '1';
    const now = Date.now();
    let stamped = false;

    state.cfg_mt = state.cfg_mt || {};
    for (const key of SHARED_KEYS) {
      if (justSetUp || shared[key] !== sharedSnapshot[key]) {
        state.cfg_mt[key] = now;
        stamped = true;
      }
    }
    if (stamped) {
      state.baby_mt = now;
    }
  }
  sharedSnapshot = shared;

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(currentBlob()));
  } catch (error) {
    storageOk = false;
  }
  babiesSave();
  if (!applyingRemote) {
    syncSoon();
  }
}

function currentBlob() {
  return { v: 2, config: config, state: state, history: history, naps: naps, days: days, removed: removed, session: session, more: more, marks: marks };
}

// ---- More than one baby (twins): each baby has its own data; the one on screen is in the globals

const BABIES_KEY = 'baby-feed-care.babies';
// Settings that belong to the phone and the parents, not to one baby: they follow on a switch
const APP_KEYS = ['language', 'country', 'clock_12h', 'night_oled', 'one_hand', 'temp_unit', 'dad_messages', 'dad_only', 'volume', 'buzzer_on', 'click_sound', 'brightness', 'auto_night', 'night_start', 'night_end', 'night_brightness', 'quiet_night', 'bedside_clock', 'sleep_s', 'fullscreen', 'keep_on', 'light_color', 'light_level', 'light_stars', 'sound_id', 'sound_min', 'lullaby_song', 'lullaby_min'];
// { active, order: [ids], data: { id: blob of the babies not on screen }, gone: { id: ms } }
let babies = babiesEmpty();

function babiesEmpty() {
  return { active: 'main', order: ['main'], data: {}, gone: {} };
}

function babiesLoad() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(BABIES_KEY) || 'null');

    if (saved && Array.isArray(saved.order) && saved.order.indexOf('main') === 0) {
      babies = Object.assign(babiesEmpty(), saved);
    }
  } catch (error) {
    babies = babiesEmpty();
  }
}

function babiesSave() {
  try {
    if (babies.order.length === 1 && Object.keys(babies.gone).length === 0) {
      window.localStorage.removeItem(BABIES_KEY);
    } else {
      window.localStorage.setItem(BABIES_KEY, JSON.stringify(babies));
    }
  } catch (error) {
    // Private mode
  }
}

// Runs fn with another baby's data in the globals, then puts everything back; returns fn's result
function withBaby(id, fn) {
  if (id === babies.active) {
    return fn();
  }

  const mine = currentBlob();
  const snapshot = sharedSnapshot;
  let result;

  storeLoad(babies.data[id] || null);
  try {
    result = fn();
    babies.data[id] = currentBlob();
  } finally {
    storeLoad(mine);
    sharedSnapshot = snapshot;
  }
  return result;
}

function babyInfo(id) {
  if (id === babies.active) {
    return { name: config.name, gender: config.gender, feeding: feedActive() || feedRemoteLive() !== null, setup: config.setup_done !== 0 };
  }

  const blob = babies.data[id] || {};
  const babyConfig = blob.config || {};
  const otherLive = blob.state && blob.state.live_feed;
  const otherRemote = feedLiveActiveFor(otherLive, blob.history);

  return { name: babyConfig.name || '', gender: babyConfig.gender || 0, feeding: Boolean(blob.session && blob.session.active) || otherRemote, setup: babyConfig.setup_done === 1 };
}

// Shows another baby: its log, its feed timer, its details; the app settings stay as they are
function babySwitch(id) {
  if (id === babies.active || babies.order.indexOf(id) < 0) {
    return;
  }

  const appValues = {};

  for (const key of APP_KEYS) {
    appValues[key] = config[key];
  }
  persist();
  babies.data[babies.active] = currentBlob();
  storeLoad(babies.data[id] || null);
  delete babies.data[id];
  babies.active = id;
  sharedSnapshot = sharedValues();
  Object.assign(config, appValues);
  feedRestore();
  feedAlertLoad();
  persist();
  buzzerSetVolume(config.volume);
  applyTheme();
  applyBrightness();
  fxClear();
  alertClose();
  if (config.setup_done === 0) {
    wizardStart(true);
    showStep(STEP_GENDER);
  } else {
    go(feedActive() ? SCREEN_SESSION : SCREEN_HOME);
  }
}

// A twin: same birthday as the baby on screen, then the wizard asks the rest
function babyAdd() {
  const birth = { birth_year: config.birth_year, birth_month: config.birth_month, birth_day: config.birth_day };
  const id = 'b' + newId().slice(0, 8);

  babies.order.push(id);
  babies.data[id] = { v: 2, config: Object.assign(makeConfig(), birth, { name: '' }) };
  babySwitch(id);
}

function babyRemove(id) {
  if (id === 'main' || babies.order.indexOf(id) < 0) {
    return;
  }
  if (babies.active === id) {
    babySwitch('main');
  }

  const blob = babies.data[id];

  for (const record of (blob && blob.more && blob.more.diary) || []) {
    photoForget(record);
  }
  babies.gone[id] = Date.now();
  babies.order = babies.order.filter(function (item) {
    return item !== id;
  });
  delete babies.data[id];
  persist();
}

function babiesMerge(remote) {
  let changed = false;

  for (const [id, when] of Object.entries(remote.twins_gone && typeof remote.twins_gone === 'object' ? remote.twins_gone : {})) {
    if (id === 'main' || typeof when !== 'number') {
      continue;
    }
    if (!babies.gone[id] || babies.gone[id] < when) {
      babies.gone[id] = when;
    }
    if (babies.order.indexOf(id) >= 0) {
      if (babies.active === id) {
        babySwitch('main');
      }
      babies.order = babies.order.filter(function (item) {
        return item !== id;
      });
      delete babies.data[id];
      changed = true;
    }
  }
  for (const id of Array.isArray(remote.twins_order) ? remote.twins_order : []) {
    if (typeof id === 'string' && /^b[a-z0-9]{1,12}$/.test(id) && babies.order.indexOf(id) < 0 && !babies.gone[id]) {
      babies.order.push(id);
      changed = true;
    }
  }
  return changed;
}

function storeSaveConfig() {
  persist();
}

function storeSaveState() {
  persist();
}

function storeSaveSession() {
  persist();
}

function storeUpdateFeed(index, record) {
  if (index >= history.length) {
    return;
  }
  record.id = history[index].id || newId();
  record.mt = Date.now();
  history[index] = record;
  persist();
}

function storeDeleteFeed(index) {
  if (index >= history.length) {
    return;
  }
  removed[history[index].id] = Date.now();
  history.splice(index, 1);
  persist();
}

// Feed log newest first, kept ordered by start time because feeds can be added by hand
function storeInsertFeed(record) {
  let index = 0;

  record.id = record.id || newId();
  record.mt = Date.now();
  while (index < history.length && history[index].start > record.start) {
    index++;
  }
  history.splice(index, 0, record);
  if (history.length > HISTORY_LENGTH) {
    history.length = HISTORY_LENGTH;
  }
  persist();
}

function storeAddNap(record) {
  record.id = newId();
  record.mt = Date.now();
  naps.unshift(record);
  if (naps.length > NAP_LENGTH) {
    naps.length = NAP_LENGTH;
  }
  persist();
}

// Sleep log newest first, kept ordered by start time because sleep can be added by hand
function storeInsertNap(record) {
  let index = 0;

  record.id = record.id || newId();
  record.mt = Date.now();
  while (index < naps.length && naps[index].start > record.start) {
    index++;
  }
  naps.splice(index, 0, record);
  if (naps.length > NAP_LENGTH) {
    naps.length = NAP_LENGTH;
  }
  if (naps.length > 0 && naps[0].id === record.id) {
    state.last_nap_seconds = record.seconds;
    state.nap_mt = Date.now();
  }
  persist();
}

function storeUpdateNap(index, record) {
  if (index < 0 || index >= naps.length) {
    storeInsertNap(record);
    return;
  }
  const existing = naps[index];
  const updated = {
    id: record.id || existing.id || newId(),
    start: record.start,
    seconds: record.seconds,
    mt: Date.now(),
  };

  naps.splice(index, 1);
  let pos = 0;

  while (pos < naps.length && naps[pos].start > updated.start) {
    pos++;
  }
  naps.splice(pos, 0, updated);
  if (naps.length > 0) {
    state.last_nap_seconds = naps[0].seconds;
    state.nap_mt = Date.now();
  }
  persist();
}

function storeDeleteNap(index) {
  if (index < naps.length) {
    removed[naps[index].id] = Date.now();
    naps.splice(index, 1);
    if (naps.length > 0) {
      state.last_nap_seconds = naps[0].seconds;
    } else {
      state.last_nap_seconds = 0;
    }
    state.nap_mt = Date.now();
    persist();
  }
}

// Counters of one calendar day, created on first use; only the last seven days are kept
function storeDay(day) {
  let record = storeDayFind(day);

  if (record === null) {
    record = { day: day, wet: 0, dirty: 0, water: 0, mt: {} };
    days.unshift(record);
    days.sort(function (a, b) {
      return b.day - a.day;
    });
    if (days.length > DAY_LENGTH) {
      days.length = DAY_LENGTH;
    }
  }
  return record;
}

// ---- the other logs (growth, bottles, stock, pumping, diary) and the marks

function moreList(kind) {
  return more[kind];
}

// Adds or replaces a record (same id), newest start first
function moreSave(kind, record) {
  const list = more[kind].filter(function (item) {
    return item.id !== record.id;
  });

  record.id = record.id || newId();
  record.mt = Date.now();
  list.push(record);
  list.sort(function (a, b) {
    return b.start - a.start;
  });
  more[kind] = list.slice(0, MORE_LENGTH[kind]);
  persist();
  return record;
}

function moreDelete(kind, id) {
  removed[id] = Date.now();
  more[kind] = more[kind].filter(function (item) {
    return item.id !== id;
  });
  persist();
}

function markGet(key, fallback) {
  const mark = marks[key];

  return mark && mark.v !== null && mark.v !== undefined ? mark.v : fallback;
}

function markSet(key, value) {
  marks[key] = { v: value, mt: Date.now() };
  persist();
}

function mergeMarks(remote) {
  for (const [key, theirs] of Object.entries(remote && typeof remote === 'object' ? remote : {})) {
    if (theirs && typeof theirs.mt === 'number' && theirs.mt > ((marks[key] && marks[key].mt) || 0)) {
      marks[key] = { v: theirs.v, mt: theirs.mt };
    }
  }
}

// Phone-only memory (which celebrations this phone already showed)
function phoneGet(key) {
  try {
    return JSON.parse(window.localStorage.getItem('baby-feed-care.' + key) || 'null');
  } catch (error) {
    return null;
  }
}

function phoneSet(key, value) {
  try {
    window.localStorage.setItem('baby-feed-care.' + key, JSON.stringify(value));
  } catch (error) {
    // Private mode
  }
}

function storeDayFind(day) {
  for (const record of days) {
    if (record.day === day) {
      return record;
    }
  }
  return null;
}

// Summarizes detailed diaper records (more.diapers) for one local calendar day
function diaperDetailForDay(day) {
  let count = 0;
  let wet = 0;
  let dirty = 0;
  let poop = null;

  for (const record of moreList('diapers')) {
    if (clockDayNumber(record.start) !== day) {
      continue;
    }
    count++;
    if (record.wet) {
      wet++;
    }
    if (record.dirty) {
      dirty++;
      if (poop === null) {
        poop = record.poopColor || '';
      }
    }
  }
  return { count: count, wet: wet, dirty: dirty, poop: poop || '' };
}

// Authoritative pee/poop counts for a day: derived from detailed records when present, else legacy days[]
function diaperCountsForDay(day) {
  const det = diaperDetailForDay(day);

  if (det.count > 0) {
    return { wet: det.wet, dirty: det.dirty, poop: det.dirty > 0 ? det.poop : '' };
  }

  const counters = storeDayFind(day);

  if (counters === null) {
    return { wet: 0, dirty: 0, poop: '' };
  }

  const wet = Number(counters.wet) || 0;
  const dirty = Number(counters.dirty) || 0;

  return { wet: wet, dirty: dirty, poop: dirty > 0 && counters.poop ? counters.poop : '' };
}

// Keeps the synced days[] summary aligned with detailed diaper entries for one calendar day
function diaperSyncDay(dayNumber, stampNow) {
  const det = diaperDetailForDay(dayNumber);
  const now = stampNow || Date.now();

  if (det.count === 0) {
    const existing = storeDayFind(dayNumber);

    if (existing !== null) {
      existing.mt = existing.mt || {};
      if (existing.wet !== 0 || !existing.mt.wet) {
        existing.wet = 0;
        existing.mt.wet = now;
      }
      if (existing.dirty !== 0 || !existing.mt.dirty) {
        existing.dirty = 0;
        existing.mt.dirty = now;
      }
      if ((existing.poop || '') !== '' || !existing.mt.poop) {
        existing.poop = '';
        existing.mt.poop = now;
      }
    }
    return;
  }

  const day = storeDay(dayNumber);
  const nextWet = Math.max(0, Math.min(99, det.wet));
  const nextDirty = Math.max(0, Math.min(99, det.dirty));
  const nextPoop = nextDirty > 0 ? det.poop : '';

  day.mt = day.mt || {};
  if (day.wet !== nextWet || !day.mt.wet) {
    day.wet = nextWet;
    day.mt.wet = now;
  }
  if (day.dirty !== nextDirty || !day.mt.dirty) {
    day.dirty = nextDirty;
    day.mt.dirty = now;
  }
  if ((day.poop || '') !== nextPoop || !day.mt.poop) {
    day.poop = nextPoop;
    day.mt.poop = now;
  }
}

// Reconciles every day that has detailed entries (leaves legacy days without more.diapers intact)
function diaperSyncAllFromDetails() {
  const seen = new Set();

  for (const record of moreList('diapers')) {
    if (record && typeof record.start === 'number') {
      seen.add(clockDayNumber(record.start));
    }
  }
  for (const dayNumber of seen) {
    diaperSyncDay(dayNumber);
  }
}

function storeFactoryReset() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(BABIES_KEY);
  } catch (error) {
    storageOk = false;
  }
  babies = babiesEmpty();
  storeDefaults();
  sharedSnapshot = sharedValues();
}

// ---------------------------------------------------------------- Language

function langCurrent() {
  const language = config.language;

  return language < LANG_COUNT ? language : 0;
}

function langIsPt() {
  return langCurrent() === 1;
}

// Picks the text for the current language: pass one text per language, in order
function T(...texts) {
  return texts[langCurrent()];
}

// Picks one of several lists, one per language
function TL(...lists) {
  return lists[langCurrent()];
}

// ---------------------------------------------------------------- Clock

const WEEKDAYS = [
  ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'],
  ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'],
  ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'],
  ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'],
  ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'],
];

const MONTHS = [
  ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'],
  ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
  ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc'],
  ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'],
  ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'],
];

function pad2(value) {
  return String(value).padStart(2, '0');
}

// Seconds since the epoch, shifted by the offset chosen in the clock setup
// The phone keeps the date and time (network time, time zone, summer time): never ask for it
function clockNow() {
  return Math.floor(Date.now() / 1000);
}

function clockSplit(epoch) {
  const date = new Date(epoch * 1000);

  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hour: date.getHours(),
    minute: date.getMinutes(),
    second: date.getSeconds(),
    // Monday = 0 .. Sunday = 6
    weekday: (date.getDay() + 6) % 7,
  };
}

// Number of the local calendar day, so it changes at local midnight
function clockDayNumber(epoch) {
  const parts = clockSplit(epoch);

  return Math.floor(Date.UTC(parts.year, parts.month - 1, parts.day) / 86400000);
}

function clockDaysInMonth(year, month) {
  const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

  if (month === 2 && leap) {
    return 29;
  }
  return days[month - 1];
}

function clockWeekdayName(weekday) {
  return WEEKDAYS[langCurrent()][((weekday % 7) + 7) % 7];
}

// Dates are always DD/MM/AAAA: from a local day number, or from epoch seconds
function dmy(dayNumber) {
  const date = new Date(dayNumber * 86400000 + 12 * 3600000);

  return `${pad2(date.getUTCDate())}/${pad2(date.getUTCMonth() + 1)}/${date.getUTCFullYear()}`;
}

function dmyOf(epoch) {
  return dmy(clockDayNumber(epoch));
}

function clockMonthName(month) {
  return MONTHS[langCurrent()][(month - 1) % 12];
}

function ageParts(year, month, day) {
  const today = clockSplit(clockNow());
  let totalMonths = (today.year - year) * 12 + (today.month - month);
  let days = today.day - day;

  if (days < 0) {
    const previousMonth = today.month === 1 ? 12 : today.month - 1;
    const previousYear = today.month === 1 ? today.year - 1 : today.year;

    totalMonths--;
    days += clockDaysInMonth(previousYear, previousMonth);
  }
  return { months: totalMonths, days: days };
}

function wordYear(count) {
  return count === 1 ? T('year', 'ano', 'año', 'an', 'Jahr', 'anno') : T('years', 'anos', 'años', 'ans', 'Jahre', 'anni');
}

function wordMonth(count) {
  return count === 1 ? T('month', 'mês', 'mes', 'mois', 'Monat', 'mese') : T('months', 'meses', 'meses', 'mois', 'Monate', 'mesi');
}

function wordDay(count) {
  return count === 1 ? T('day', 'dia', 'día', 'jour', 'Tag', 'giorno') : T('days', 'dias', 'días', 'jours', 'Tage', 'giorni');
}

function wordAnd() {
  return T('and', 'e', 'y', 'et', 'und', 'e');
}

function clockFormatAge(year, month, day) {
  const age = ageParts(year, month, day);

  if (age.months < 0) {
    // Before the birth: "almost here", and the days left to the date
    const left = Math.floor(Date.UTC(year, month - 1, day) / 86400000) - todayNumber();

    if (left === 1) {
      return T(`Almost here 💗 maybe tomorrow`, `Quase a chegar 💗 pode ser já amanhã`, `Ya casi llega 💗 quizá mañana`, `Bientôt là 💗 peut-être demain`, `Bald da 💗 vielleicht schon morgen`, `Quasi qui 💗 forse domani`);
    }
    if (left > 1) {
      return T(`Almost here 💗 maybe in ${left} days`, `Quase a chegar 💗 pode ser daqui a ${left} dias`, `Ya casi llega 💗 quizá en ${left} días`, `Bientôt là 💗 peut-être dans ${left} jours`, `Bald da 💗 vielleicht in ${left} Tagen`, `Quasi qui 💗 forse tra ${left} giorni`);
    }
    return T('Almost here', 'Quase a chegar', 'Ya casi llega', 'Bientôt là', 'Bald da', 'Quasi qui');
  }

  const years = Math.floor(age.months / 12);
  const rest = age.months % 12;

  if (years > 0) {
    return `${years} ${wordYear(years)} ${wordAnd()} ${rest} ${wordMonth(rest)}`;
  }
  if (rest > 0) {
    return `${rest} ${wordMonth(rest)} ${wordAnd()} ${age.days} ${wordDay(age.days)}`;
  }
  if (age.days === 0) {
    return T('Born today!', 'Nasceu hoje!', '¡Nació hoy!', 'Naissance aujourd\'hui !', 'Heute geboren!', 'Oggi è il primo giorno!');
  }
  return `${age.days} ${wordDay(age.days)}`;
}

function clockFormatDuration(seconds) {
  const minutes = Math.floor(seconds / 60);

  if (minutes < 60) {
    return `${minutes} min`;
  }
  if (minutes < 2880) {
    return `${Math.floor(minutes / 60)}h ${pad2(minutes % 60)}`;
  }
  return `${Math.floor(minutes / 1440)} ${T('days', 'dias', 'días', 'jours', 'Tage', 'giorni')}`;
}

function formatMmSs(seconds) {
  return `${pad2(Math.floor(seconds / 60))}:${pad2(seconds % 60)}`;
}

// ---------------------------------------------------------------- Buzzer

const NOTE = { G4: 392, C5: 523, D5: 587, E5: 659, F5: 698, G5: 784, A5: 880, B5: 988, C6: 1047, E6: 1319, G6: 1568, REST: 0 };
const LOOP_GAP_MS = 1500;
const MELODY_CLICK = 0;
const MELODY_SWAP = 1;
const MELODY_FEED = 2;
const MELODY_HAPPY = 3;
const MELODY_LULLABY = 4;
const MELODY_BRAHMS = 5;
const MELODY_FRERE = 6;
const MELODY_LAMB = 7;
const LULLABIES = [MELODY_LULLABY, MELODY_BRAHMS, MELODY_FRERE, MELODY_LAMB];
const VOLUME_GAIN = [0.03, 0.1, 0.22];

function mapNote(item) {
  return [NOTE[item[0]], item[1]];
}

function notes(list) {
  return list.map(mapNote);
}

const LULLABY_NOTES = [
  ['C5', 400], ['C5', 400], ['G5', 400], ['G5', 400], ['A5', 400], ['A5', 400], ['G5', 800],
  ['F5', 400], ['F5', 400], ['E5', 400], ['E5', 400], ['D5', 400], ['D5', 400], ['C5', 800],
  ['G5', 400], ['G5', 400], ['F5', 400], ['F5', 400], ['E5', 400], ['E5', 400], ['D5', 800],
  ['G5', 400], ['G5', 400], ['F5', 400], ['F5', 400], ['E5', 400], ['E5', 400], ['D5', 800],
  ['C5', 400], ['C5', 400], ['G5', 400], ['G5', 400], ['A5', 400], ['A5', 400], ['G5', 800],
  ['F5', 400], ['F5', 400], ['E5', 400], ['E5', 400], ['D5', 400], ['D5', 400], ['C5', 800],
];

const BRAHMS_NOTES = [
  ['E5', 300], ['E5', 300], ['G5', 900], ['E5', 300], ['E5', 300], ['G5', 900],
  ['E5', 300], ['G5', 300], ['C6', 600], ['B5', 600], ['A5', 600], ['A5', 600], ['G5', 600],
  ['D5', 300], ['E5', 300], ['F5', 600], ['D5', 600], ['D5', 300], ['E5', 300], ['F5', 1200],
  ['D5', 300], ['F5', 300], ['B5', 300], ['A5', 300], ['G5', 600], ['B5', 600], ['C6', 1200],
  ['C5', 300], ['C5', 300], ['C6', 1200], ['A5', 300], ['F5', 300], ['G5', 1200],
  ['E5', 300], ['C5', 300], ['F5', 600], ['G5', 600], ['A5', 600], ['G5', 1200],
  ['C5', 300], ['C5', 300], ['C6', 1200], ['A5', 300], ['F5', 300], ['G5', 1200],
  ['E5', 300], ['C5', 300], ['F5', 600], ['E5', 300], ['D5', 300], ['C5', 1500],
];

const FRERE_NOTES = [
  ['C5', 400], ['D5', 400], ['E5', 400], ['C5', 400], ['C5', 400], ['D5', 400], ['E5', 400], ['C5', 400],
  ['E5', 400], ['F5', 400], ['G5', 800], ['E5', 400], ['F5', 400], ['G5', 800],
  ['G5', 200], ['A5', 200], ['G5', 200], ['F5', 200], ['E5', 400], ['C5', 400],
  ['G5', 200], ['A5', 200], ['G5', 200], ['F5', 200], ['E5', 400], ['C5', 400],
  ['C5', 400], ['G4', 400], ['C5', 800], ['C5', 400], ['G4', 400], ['C5', 800],
];

const LAMB_NOTES = [
  ['E5', 400], ['D5', 400], ['C5', 400], ['D5', 400], ['E5', 400], ['E5', 400], ['E5', 800],
  ['D5', 400], ['D5', 400], ['D5', 800], ['E5', 400], ['G5', 400], ['G5', 800],
  ['E5', 400], ['D5', 400], ['C5', 400], ['D5', 400], ['E5', 400], ['E5', 400], ['E5', 400], ['E5', 400],
  ['D5', 400], ['D5', 400], ['E5', 400], ['D5', 400], ['C5', 1600],
];

const TUNES = [
  notes([['G6', 40]]),
  notes([['E6', 150], ['REST', 60], ['G6', 150], ['REST', 60], ['E6', 150], ['REST', 60], ['G6', 250]]),
  notes([['C6', 160], ['E6', 160], ['G6', 260], ['REST', 200], ['C6', 160], ['E6', 160], ['G6', 260]]),
  notes([['C5', 120], ['E5', 120], ['G5', 120], ['C6', 260]]),
  notes(LULLABY_NOTES),
  notes(BRAHMS_NOTES),
  notes(FRERE_NOTES),
  notes(LAMB_NOTES),
];

let audioContext = null;
let audioGain = null;
let audioOsc = null;
let currentMelody = -1;
let melodyPosition = 0;
let stepTimer = null;
let loopUntil = 0;
let volumeLevel = 2;

function audioReady() {
  try {
    if (navigator.audioSession && navigator.audioSession.type !== 'playback') {
      navigator.audioSession.type = 'playback';
    }
  } catch (error) {
    // AudioSession API not supported on this browser
  }
  if (audioContext !== null && audioContext.state === 'closed') {
    audioContext = null;
    audioGain = null;
    audioUnlocked = false;
  }
  if (audioContext === null) {
    const AudioClass = window.AudioContext || window.webkitAudioContext;

    if (!AudioClass) {
      return false;
    }
    audioContext = new AudioClass();
    audioGain = audioContext.createGain();
    audioGain.gain.value = 0;
    audioGain.connect(audioContext.destination);
  }
  if (audioContext.state !== 'running' && audioContext.state !== 'closed') {
    audioContext.resume().then(function () {
      audioUnlocked = Boolean(audioContext && audioContext.state === 'running');
    }).catch(noop);
  }
  return true;
}

function noop() {}

// iOS Safari only unlocks Web Audio from touchend/click, not pointerdown: play one silent sample there
let audioUnlocked = false;

function audioUnlock() {
  if (!audioReady()) {
    return;
  }
  if (audioUnlocked && audioContext.state === 'running') {
    return;
  }

  try {
    if (audioContext.state !== 'running' && audioContext.state !== 'closed') {
      audioContext.resume().then(function () {
        audioUnlocked = Boolean(audioContext && audioContext.state === 'running');
      }).catch(noop);
    }
    const buffer = audioContext.createBuffer(1, 1, 22050);
    const source = audioContext.createBufferSource();

    source.buffer = buffer;
    source.connect(audioContext.destination);
    source.start(0);
    audioUnlocked = audioContext.state === 'running';
  } catch (error) {
    audioUnlocked = false;
  }
}

function toneOff() {
  if (audioOsc === null) {
    return;
  }

  const now = audioContext.currentTime;

  audioGain.gain.cancelScheduledValues(now);
  audioGain.gain.setTargetAtTime(0, now, 0.004);
  audioOsc.stop(now + 0.03);
  audioOsc = null;
}

function toneOn(frequency) {
  toneOff();

  const now = audioContext.currentTime;

  audioOsc = audioContext.createOscillator();
  audioOsc.type = 'square';
  audioOsc.frequency.value = frequency;
  audioOsc.connect(audioGain);
  audioGain.gain.cancelScheduledValues(now);
  audioGain.gain.setTargetAtTime(VOLUME_GAIN[volumeLevel], now, 0.004);
  audioOsc.start();
}

function melodyStep() {
  if (currentMelody < 0) {
    return;
  }

  const tune = TUNES[currentMelody];

  if (melodyPosition >= tune.length) {
    toneOff();
    if (loopUntil !== 0 && Date.now() < loopUntil) {
      melodyPosition = 0;
      stepTimer = setTimeout(melodyStep, LOOP_GAP_MS);
      return;
    }
    currentMelody = -1;
    loopUntil = 0;
    return;
  }

  const note = tune[melodyPosition++];

  if (note[0] === 0) {
    toneOff();
  } else {
    toneOn(note[0]);
  }
  stepTimer = setTimeout(melodyStep, note[1]);
}

function buzzerSetVolume(level) {
  volumeLevel = Math.min(level, VOLUME_GAIN.length - 1);
}

function buzzerStop() {
  clearTimeout(stepTimer);
  currentMelody = -1;
  loopUntil = 0;
  if (audioContext !== null) {
    toneOff();
  }
}

function buzzerPlay(melody) {
  if (!audioReady()) {
    return;
  }
  clearTimeout(stepTimer);
  toneOff();
  currentMelody = melody;
  melodyPosition = 0;
  loopUntil = 0;
  melodyStep();
}

function buzzerPlayFor(melody, seconds) {
  buzzerPlay(melody);
  loopUntil = Date.now() + seconds * 1000;
}

function buzzerIsPlaying() {
  return currentMelody >= 0;
}

function buzzerIsPlayingMelody(melody) {
  return currentMelody === melody;
}

function buzzerLoopRemainingS() {
  const left = loopUntil - Date.now();

  if (currentMelody < 0 || loopUntil === 0 || left <= 0) {
    return 0;
  }
  return Math.ceil(left / 1000);
}

// Synthesized baby giggle variations (Web Audio, zero external files)
// Plays on explicit user taps even during quiet night mode; still respects mute & active lullabies.
function babyGiggleSound(variant) {
  if (config.buzzer_on === 0 || (typeof lullabyPlaying === 'function' && lullabyPlaying())) {
    return;
  }
  audioUnlock();
  if (!audioContext || audioContext.state === 'closed') {
    return;
  }

  function playNow() {
    try {
      const now = audioContext.currentTime + 0.015;
      const baseVol = VOLUME_GAIN[volumeLevel] || 0.1;
      const vol = Math.min(0.45, Math.max(0.14, baseVol * 2.2));
      const patterns = [
        // 0: rising hehe-hee
        [{ f: 620, f2: 790, d: 0.08, t: 0.00 }, { f: 700, f2: 910, d: 0.08, t: 0.10 }, { f: 790, f2: 1080, d: 0.13, t: 0.21 }],
        // 1: bouncy giggle cascade
        [{ f: 960, f2: 780, d: 0.07, t: 0.00 }, { f: 880, f2: 710, d: 0.07, t: 0.09 }, { f: 820, f2: 1020, d: 0.09, t: 0.18 }, { f: 980, f2: 1180, d: 0.11, t: 0.29 }],
        // 2: sweet coo-hee
        [{ f: 540, f2: 740, d: 0.14, t: 0.00 }, { f: 840, f2: 1060, d: 0.12, t: 0.18 }],
        // 3: playful tickle trill
        [{ f: 740, f2: 920, d: 0.055, t: 0.00 }, { f: 810, f2: 990, d: 0.055, t: 0.07 }, { f: 880, f2: 1070, d: 0.055, t: 0.14 }, { f: 960, f2: 1180, d: 0.09, t: 0.21 }],
        // 4: happy double squeak
        [{ f: 780, f2: 1140, d: 0.09, t: 0.00 }, { f: 860, f2: 1260, d: 0.11, t: 0.13 }],
      ];
      const pat = patterns[(variant || 0) % patterns.length];
      const filter = audioContext.createBiquadFilter();

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3200, now);
      filter.connect(audioContext.destination);

      for (const p of pat) {
        const start = now + p.t;
        const holdEnd = start + Math.max(0.02, p.d * 0.65);
        const stopAt = start + p.d + 0.03;

        // Primary voice with brief sustain plateau for clear phone-speaker playback
        const osc = audioContext.createOscillator();
        const gain = audioContext.createGain();

        osc.type = variant % 2 === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(p.f, start);
        osc.frequency.exponentialRampToValueAtTime(p.f2, start + p.d);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(vol, start + 0.015);
        gain.gain.setValueAtTime(vol, holdEnd);
        gain.gain.exponentialRampToValueAtTime(0.0001, stopAt);
        osc.connect(gain);
        gain.connect(filter);
        osc.start(start);
        osc.stop(stopAt + 0.015);

        // Soft harmonic overtone so small phone speakers project giggles warmly
        const over = audioContext.createOscillator();
        const overGain = audioContext.createGain();

        over.type = 'sine';
        over.frequency.setValueAtTime(p.f * 2, start);
        over.frequency.exponentialRampToValueAtTime(p.f2 * 2, start + p.d);
        overGain.gain.setValueAtTime(0.0001, start);
        overGain.gain.linearRampToValueAtTime(vol * 0.22, start + 0.015);
        overGain.gain.setValueAtTime(vol * 0.22, holdEnd);
        overGain.gain.exponentialRampToValueAtTime(0.0001, stopAt);
        over.connect(overGain);
        overGain.connect(filter);
        over.start(start);
        over.stop(stopAt + 0.015);
      }
    } catch (error) {
      // AudioContext blocked until gesture or unavailable
    }
  }

  if (audioContext.state === 'running') {
    playNow();
  } else {
    audioContext.resume().then(function () {
      if (audioContext && audioContext.state === 'running') {
        audioUnlocked = true;
        playNow();
      }
    }).catch(noop);
  }
}

// ---------------------------------------------------------------- Feeding

let snoozeUntil = 0;
let alertedFor = 0;
let lastSave = 0;

function feedAlertKey(suffix) {
  const babyId = typeof babies !== 'undefined' && babies && babies.active ? babies.active : 'main';

  return 'feed-' + suffix + ':' + babyId;
}

function feedAlertSet(val) {
  alertedFor = Number(val) || 0;
  if (typeof phoneSet === 'function') {
    phoneSet(feedAlertKey('alerted'), alertedFor);
  }
}

function feedSnoozeSet(val) {
  snoozeUntil = Number(val) || 0;
  if (typeof phoneSet === 'function') {
    phoneSet(feedAlertKey('snooze'), snoozeUntil);
  }
}

function feedAlertLoad() {
  if (typeof phoneGet === 'function') {
    alertedFor = Number(phoneGet(feedAlertKey('alerted')) || 0) || 0;
    snoozeUntil = Number(phoneGet(feedAlertKey('snooze')) || 0) || 0;
  } else {
    alertedFor = 0;
    snoozeUntil = 0;
  }
}

function computeLastFeedEnd() {
  let latest = 0;

  for (const record of history || []) {
    if (!record) {
      continue;
    }
    const end = record.end || (record.start + (record.left || 0) + (record.right || 0));

    if (end > latest) {
      latest = end;
    }
  }
  const bottles = typeof more !== 'undefined' && more && Array.isArray(more.bottles) ? more.bottles : [];

  for (const bottle of bottles) {
    if (bottle && bottle.start > latest) {
      latest = bottle.start;
    }
  }
  return latest;
}

function feedDismissStaleAlert() {
  if (typeof alertBox !== 'undefined' && alertBox !== null && typeof alertKind !== 'undefined' && alertKind === 'feed'
    && (feedActive() || feedRemoteLive() !== null || !state.last_feed_end || feedSecondsToNext() > 0)) {
    if (typeof alertDismiss === 'function') {
      alertDismiss();
    }
  }
}

function feedApplyLastEnd(newEnd) {
  const prevEnd = state.last_feed_end || 0;

  if (newEnd === prevEnd) {
    feedDismissStaleAlert();
    return false;
  }
  state.last_feed_end = newEnd;
  if (newEnd > prevEnd) {
    feedSnoozeSet(0);
    feedAlertSet(0);
  } else if (newEnd > 0 && newEnd + feedIntervalSeconds() <= clockNow()) {
    feedAlertSet(newEnd);
  } else {
    feedAlertSet(0);
  }
  feedDismissStaleAlert();
  return true;
}

function feedDeviceId() {
  return typeof deviceId === 'function' ? deviceId() : '';
}

const liveFeedSeenAt = {};

function feedUpdateLive(activeFlag) {
  const prevMt = Number(state.live_feed && state.live_feed.mt) || 0;

  state.live_feed = {
    active: activeFlag ? 1 : 0,
    paused: session.paused ? 1 : 0,
    side: session.side,
    start: session.start,
    seconds: [Math.round(session.seconds[SIDE_LEFT] || 0), Math.round(session.seconds[SIDE_RIGHT] || 0)],
    stint: Math.round(session.stint || 0),
    at: clockNow(),
    mt: Math.max(Date.now(), prevMt + 1),
    device: feedDeviceId(),
  };
}

function feedSyncImmediate() {
  if (typeof syncNow === 'function') {
    syncNow();
  }
}

function feedSyncLiveOnly() {
  if (typeof syncLivePush === 'function') {
    syncLivePush();
  } else if (typeof syncNow === 'function') {
    syncNow();
  }
}

function feedLiveActiveFor(lf, list) {
  if (!lf || !lf.active) {
    return false;
  }
  const me = feedDeviceId();

  if (me && lf.device && lf.device === me) {
    return false;
  }
  const now = clockNow();

  if (!lf.at || Math.abs(now - lf.at) > LIVE_FEED_STALE_S) {
    return false;
  }
  if (Array.isArray(list) && lf.start && list.some(function (record) {
    return record && record.start === lf.start;
  })) {
    return false;
  }
  return true;
}

function feedRemoteLive() {
  if (feedActive()) {
    return null;
  }
  const lf = state.live_feed;

  if (!feedLiveActiveFor(lf, history)) {
    return null;
  }
  const now = clockNow();
  const seenKey = (lf.device || '') + ':' + (lf.mt || 0);

  if (!liveFeedSeenAt[seenKey]) {
    liveFeedSeenAt[seenKey] = now;
  }
  const skew = Math.abs(now - (lf.at || now));
  const extra = lf.paused ? 0 : Math.max(0, Math.min(skew > 60 ? now - liveFeedSeenAt[seenKey] : now - (lf.at || now), LIVE_FEED_STALE_S));
  const secs = Array.isArray(lf.seconds) ? lf.seconds : [0, 0];
  const side = lf.side === SIDE_RIGHT ? SIDE_RIGHT : SIDE_LEFT;
  const left = Math.max(0, Number(secs[SIDE_LEFT]) || 0) + (side === SIDE_LEFT ? extra : 0);
  const right = Math.max(0, Number(secs[SIDE_RIGHT]) || 0) + (side === SIDE_RIGHT ? extra : 0);

  return {
    side: side,
    paused: Boolean(lf.paused),
    start: lf.start || 0,
    left: left,
    right: right,
    total: left + right,
    stint: Math.max(0, Number(lf.stint) || 0) + extra,
    at: lf.at || now,
  };
}

function feedRemoteElapsedText(remote) {
  if (!remote || remote.total < 60) {
    return T('< 1 min', '< 1 min', '< 1 min', '< 1 min', '< 1 Min.', '< 1 min');
  }
  return clockFormatDuration(remote.total);
}

function feedSaveSession() {
  lastSave = clockNow();
  storeSaveSession();
}

function feedActive() {
  return session.active !== 0;
}

function feedPaused() {
  return session.paused !== 0;
}

function feedCurrentSide() {
  return feedActive() ? session.side : SIDE_NONE;
}

function feedSideSeconds(side) {
  return session.seconds[side];
}

function feedSideStintSeconds() {
  return session.stint;
}

function feedTotalSeconds() {
  return session.seconds[SIDE_LEFT] + session.seconds[SIDE_RIGHT];
}

function feedSwapAlerted() {
  return session.swap_alerted !== 0;
}

function rememberSide(side) {
  state.last_side = side;
  storeSaveState();
}

function feedStart(side) {
  const now = clockNow();

  session = makeSession();
  session.active = 1;
  session.side = side;
  session.previous_last_side = state.last_side;
  session.start = now;
  session.last_tick = now;
  rememberSide(side);
  feedUpdateLive(true);
  feedSaveSession();
  feedSyncImmediate();
  if (typeof feedMediaSessionUpdate === 'function') {
    feedMediaSessionUpdate(true);
  }
  feedDismissStaleAlert();
  if (typeof pushPlanUpdate === 'function') {
    pushPlanUpdate();
  }
}

function feedSwap() {
  if (!feedActive()) {
    return;
  }

  session.side = session.side === SIDE_LEFT ? SIDE_RIGHT : SIDE_LEFT;
  session.stint = 0;
  session.swap_alerted = 0;
  session.previous_last_side = session.side;
  rememberSide(session.side);
  feedUpdateLive(true);
  feedSaveSession();
  feedSyncImmediate();
  if (typeof feedMediaSessionUpdate === 'function') {
    feedMediaSessionUpdate(true);
  }
}

function feedTogglePause() {
  feedTick();
  session.paused = feedPaused() ? 0 : 1;
  session.last_tick = clockNow();
  feedUpdateLive(true);
  feedSaveSession();
  feedSyncImmediate();
  if (typeof feedMediaSessionUpdate === 'function') {
    feedMediaSessionUpdate(true);
  }
}

function feedFinish() {
  if (!feedActive()) {
    return;
  }

  feedTick();
  session.active = 0;
  feedUpdateLive(false);
  feedSaveSession();
  if (typeof feedMediaSessionClear === 'function') {
    feedMediaSessionClear();
  }

  const total = feedTotalSeconds();

  if (total < MIN_RECORD_SECONDS) {
    state.last_side = session.previous_last_side;
    storeSaveState();
    feedSyncImmediate();
    return;
  }

  const record = {
    start: session.start,
    left: session.seconds[SIDE_LEFT],
    right: session.seconds[SIDE_RIGHT],
    endedRight: session.side === SIDE_RIGHT,
    end: clockNow(),
  };

  storeInsertFeed(record);
  feedApplyLastEnd(Math.max(clockNow(), computeLastFeedEnd()));
  state.last_side = session.side;
  storeSaveState();
  feedSyncImmediate();
  if (typeof pushPlanUpdate === 'function') {
    pushPlanUpdate();
  }
}

// Continues a session that was running when the page was closed
function feedRestore() {
  if (!feedActive()) {
    return;
  }

  const now = clockNow();

  if (!feedPaused() && now > session.last_tick && now - session.last_tick < MAX_RESUME_GAP_S) {
    const gap = now - session.last_tick;

    session.seconds[session.side] += gap;
    session.stint += gap;
  }
  session.last_tick = now;
  feedUpdateLive(true);
  feedSaveSession();
}

// Recomputes the last feed after a breastfeed record was added, edited or deleted
function feedHistoryChanged() {
  state.last_side = history.length > 0 ? (history[0].endedRight ? SIDE_RIGHT : SIDE_LEFT) : SIDE_NONE;
  feedApplyLastEnd(computeLastFeedEnd());
  storeSaveState();
  if (typeof pushPlanUpdate === 'function') {
    pushPlanUpdate();
  }
}

function feedSuggestedSide() {
  return state.last_side === SIDE_LEFT ? SIDE_RIGHT : SIDE_LEFT;
}

function feedIntervalSeconds() {
  const baseSec = Math.max(60, Number(config.feed_interval_min || 180)) * 60;
  const lastEnd = state.last_feed_end || 0;

  if (!config.feed_adaptive || lastEnd === 0) {
    return baseSec;
  }

  let mealStart = lastEnd - 2700;
  const windowEnd = lastEnd + 60;
  let mealBreastSec = 0;

  for (const record of history || []) {
    if (!record) {
      continue;
    }
    const dur = (record.left || 0) + (record.right || 0);
    const end = record.end || (record.start + dur);

    if (dur > 0 && end >= mealStart && end <= windowEnd) {
      mealBreastSec += dur;
      if (record.start && record.start - 900 < mealStart) {
        mealStart = record.start - 900;
      }
    }
  }

  const bottles = typeof more !== 'undefined' && more && Array.isArray(more.bottles) ? more.bottles : [];
  let mealMl = 0;

  for (const bottle of bottles) {
    if (bottle && bottle.start >= mealStart && bottle.start <= windowEnd) {
      mealMl += Math.max(0, Number(bottle.ml) || 0);
    }
  }

  const targetMl = Math.max(30, Number(config.feed_meal_ml || 90));
  const breastMl30 = Math.max(20, Number(config.feed_breast_ml_30 || 90));
  const breastEstMl = (mealBreastSec / 1800) * breastMl30;
  const totalEstMl = mealMl + breastEstMl;

  if (totalEstMl <= 0) {
    return baseSec;
  }
  const clampedRatio = Math.min(Math.max(totalEstMl / targetMl, 0.25), 1.5);

  return Math.min(Math.max(Math.round((baseSec * clampedRatio) / 60) * 60, 30 * 60), 360 * 60);
}

function feedSecondsToNext() {
  const lastEnd = state.last_feed_end;

  if (lastEnd === 0) {
    return 0;
  }
  return lastEnd + feedIntervalSeconds() - clockNow();
}

function feedSnooze(seconds) {
  feedSnoozeSet(clockNow() + seconds);
  feedAlertSet(0);
  if (typeof pushPlanUpdate === 'function') {
    pushPlanUpdate();
  }
}

// Advances the timers and returns 'swap', 'feed' or '' when an alert is due
function feedTick() {
  const now = clockNow();

  if (feedActive()) {
    if (!feedPaused() && now > session.last_tick) {
      const delta = now - session.last_tick;

      session.seconds[session.side] += delta;
      session.stint += delta;
    }
    session.last_tick = now;

    if (now - Number((state.live_feed && state.live_feed.at) || 0) >= LIVE_FEED_SYNC_S) {
      feedUpdateLive(true);
      feedSaveSession();
      feedSyncLiveOnly();
      if (typeof feedMediaSessionUpdate === 'function') {
        feedMediaSessionUpdate(false);
      }
    } else if (now - lastSave >= SAVE_PERIOD_S) {
      feedSaveSession();
    }

    if (!feedSwapAlerted() && !feedPaused() && session.stint >= config.swap_min * 60) {
      session.swap_alerted = 1;
      feedSaveSession();
      return 'swap';
    }
    return '';
  }

  const trueEnd = computeLastFeedEnd();

  if (trueEnd > (state.last_feed_end || 0)) {
    feedApplyLastEnd(trueEnd);
    storeSaveState();
  }
  feedDismissStaleAlert();
  if (feedRemoteLive() !== null) {
    return '';
  }
  if (typeof syncHoldingFeedAlert === 'function' && syncHoldingFeedAlert()) {
    return '';
  }

  const lastEnd = state.last_feed_end;

  if (lastEnd === 0 || now < snoozeUntil) {
    return '';
  }

  if (feedSecondsToNext() <= 0 && alertedFor !== lastEnd) {
    feedAlertSet(lastEnd);
    return 'feed';
  }
  return '';
}
