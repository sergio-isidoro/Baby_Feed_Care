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
const MORE_LENGTH = { growth: 120, bottles: 600, diary: 60, pump: 400, diapers: 800, mood: 800, vitd: 400 };
const APP_MIN_NAP_S = 60;
const APP_MAX_FEED_MIN = 120;
const SIDE_LEFT = 0;
const SIDE_RIGHT = 1;
const SIDE_NONE = 2;
const GENDER_BOY = 0;
const GENDER_GIRL = 1;
const MIN_RECORD_SECONDS = 20;
const SAVE_PERIOD_S = 30;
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
    // Reminders: vitamin D every day at this hour (0 = off), a diaper check after so many hours (0 = off)
    vitd_hour: 0,
    diaper_hours: 0,
    vaccine_remind: 1,
    // Country (COUNTRIES): vaccine schedule and Mother's Day
    country: 'PT',
    // Clock format: 0 = 24H, 1 = 12H AM/PM
    clock_12h: 0,
  };
}

function makeState() {
  return {
    last_feed_end: 0,
    nap_start: 0,
    last_nap_seconds: 0,
    diaper_day: 0,
    last_side: SIDE_NONE,
    wet_today: 0,
    dirty_today: 0,
    cfg_mt: {},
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
    }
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
const APP_KEYS = ['language', 'country', 'clock_12h', 'volume', 'buzzer_on', 'click_sound', 'brightness', 'auto_night', 'night_start', 'night_end', 'night_brightness', 'quiet_night', 'bedside_clock', 'sleep_s', 'fullscreen', 'keep_on', 'light_color', 'light_level', 'light_stars', 'sound_id', 'sound_min', 'lullaby_song', 'lullaby_min'];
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
    return { name: config.name, gender: config.gender, feeding: feedActive(), setup: config.setup_done !== 0 };
  }

  const blob = babies.data[id] || {};
  const babyConfig = blob.config || {};

  return { name: babyConfig.name || '', gender: babyConfig.gender || 0, feeding: Boolean(blob.session && blob.session.active), setup: babyConfig.setup_done === 1 };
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
  alertedFor = 0;
  snoozeUntil = 0;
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
    audioContext.resume().catch(noop);
  }
  return true;
}

function noop() {}

// iOS Safari only unlocks Web Audio from touchend/click, not pointerdown: play one silent sample there
let audioUnlocked = false;

function audioUnlock() {
  if (audioUnlocked || !audioReady()) {
    return;
  }

  const buffer = audioContext.createBuffer(1, 1, 22050);
  const source = audioContext.createBufferSource();

  source.buffer = buffer;
  source.connect(audioContext.destination);
  source.start(0);
  audioUnlocked = audioContext.state === 'running';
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

// ---------------------------------------------------------------- Feeding

let snoozeUntil = 0;
let alertedFor = 0;
let lastSave = 0;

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
  feedSaveSession();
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
  feedSaveSession();
}

function feedTogglePause() {
  feedTick();
  session.paused = feedPaused() ? 0 : 1;
  session.last_tick = clockNow();
  feedSaveSession();
}

function feedFinish() {
  if (!feedActive()) {
    return;
  }

  feedTick();
  session.active = 0;
  feedSaveSession();

  const total = feedTotalSeconds();

  if (total < MIN_RECORD_SECONDS) {
    state.last_side = session.previous_last_side;
    storeSaveState();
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
  state.last_feed_end = clockNow();
  state.last_side = session.side;
  storeSaveState();
  snoozeUntil = 0;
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
  feedSaveSession();
}

// Recomputes the last feed after the newest record was edited or deleted
function feedHistoryChanged() {
  if (history.length === 0) {
    state.last_feed_end = 0;
    state.last_side = SIDE_NONE;
  } else {
    const newest = history[0];

    state.last_feed_end = newest.end || newest.start + newest.left + newest.right;
    state.last_side = newest.endedRight ? SIDE_RIGHT : SIDE_LEFT;
  }
  storeSaveState();
  alertedFor = 0;
}

function feedSuggestedSide() {
  return state.last_side === SIDE_LEFT ? SIDE_RIGHT : SIDE_LEFT;
}

function feedSecondsToNext() {
  const lastEnd = state.last_feed_end;

  if (lastEnd === 0) {
    return 0;
  }
  return lastEnd + config.feed_interval_min * 60 - clockNow();
}

function feedSnooze(seconds) {
  snoozeUntil = clockNow() + seconds;
  alertedFor = 0;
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

    if (now - lastSave >= SAVE_PERIOD_S) {
      feedSaveSession();
    }

    if (!feedSwapAlerted() && !feedPaused() && session.stint >= config.swap_min * 60) {
      session.swap_alerted = 1;
      feedSaveSession();
      return 'swap';
    }
    return '';
  }

  const lastEnd = state.last_feed_end;

  if (lastEnd === 0 || now < snoozeUntil) {
    return '';
  }

  if (feedSecondsToNext() <= 0 && alertedFor !== lastEnd) {
    alertedFor = lastEnd;
    return 'feed';
  }
  return '';
}

// ---------------------------------------------------------------- UI base

const SCREEN_HOME = 'home';
const SCREEN_HISTORY = 'history';
const SCREEN_EXTRAS = 'extras';
const SCREEN_SETTINGS = 'settings';
const SCREEN_SESSION = 'session';
const SCREEN_LIGHT = 'light';
const SCREEN_PAGE = 'page';
const NAV_SCREENS = [SCREEN_HOME, SCREEN_HISTORY, SCREEN_EXTRAS, SCREEN_SETTINGS];
const FEED_SNOOZE_S = 15 * 60;
// Brightness of the clock on the sleeping screen (the rest of the screen is black)
const BEDSIDE_BRIGHTNESS = 40;
const DAY_CLOCK_BRIGHTNESS = 70;
const SVG_NS = 'http://www.w3.org/2000/svg';
const MOOD_NORMAL = 0;
const MOOD_SLEEP = 1;
const MOOD_HAPPY = 2;
const MOOD_HUNGRY = 3;
const HOLD_DELAY_MS = 450;
const HOLD_REPEAT_MS = 110;

const screenEl = document.getElementById('screen');
const navEl = document.getElementById('nav');
const topEl = document.getElementById('top');
const sleepEl = document.getElementById('sleep');
const dimEl = document.getElementById('dim');
const fxEl = document.getElementById('fx');

function fxClear() {
  fxEl.textContent = '';
}

let screenTick = null;
let asleep = false;
let keepAwakeFlag = false;
let nightNow = false;
let lastActivity = Date.now();
let wakeLock = null;
let bedsideTime = null;
let bedsideNext = null;
let bedsideOn = false;
let currentScreen = SCREEN_HOME;
let navLast = -1;

function art(name) {
  return ART[name];
}

// Web-only pictures in the same flat style, added next to the generated ones (the ART block is
// never edited by hand). The diary: a pink book with a photo of a heart (the white cloud it used
// did not show on a white card).
const WEB_ART = {
  art_diary: [32, 32, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
    + '<path d="M21 2h4v9l-2-1.6L21 11z" fill="#ffd54f" stroke="#5b4366" stroke-width="1.2" stroke-linejoin="round"/>'
    + '<rect x="5" y="4" width="22" height="25" rx="3.5" fill="#f78fb3" stroke="#5b4366" stroke-width="1.6"/>'
    + '<path d="M9.5 4.8v23.4" stroke="#d96a95" stroke-width="2.4"/>'
    + '<rect x="12.5" y="8.5" width="11" height="10" rx="1.6" fill="#fff" stroke="#5b4366" stroke-width="1.2"/>'
    + '<path d="M18 16.4c-2.6-1.7-3.6-2.9-3.6-4.1 0-1 .8-1.7 1.7-1.7.8 0 1.4.4 1.9 1.1.5-.7 1.1-1.1 1.9-1.1.9 0 1.7.7 1.7 1.7 0 1.2-1 2.4-3.6 4.1z" fill="#f06292"/>'
    + '<path d="M13 22.5h10M13 25.5h7" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>'
    + '</svg>'],
};

for (const name of Object.keys(WEB_ART)) {
  ART[name] = 'data:image/svg+xml,' + encodeURIComponent(WEB_ART[name][2]);
  ART_SIZE[name] = WEB_ART[name].slice(0, 2);
}

function el(tag, className, text) {
  const node = document.createElement(tag);

  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function add(parent, child) {
  parent.appendChild(child);
  return child;
}

function label(parent, className, text) {
  return add(parent, el('div', className, text));
}

// A coloured picture at its device size (ui_image)
function image(parent, name, className) {
  const node = add(parent, el('img', className || 'art'));

  node.src = art(name);
  node.width = ART_SIZE[name][0];
  node.height = ART_SIZE[name][1];
  node.alt = '';
  node.draggable = false;
  return node;
}

// A one-colour icon tinted with the text colour of its parent (ui_icon)
function maskIcon(parent, name, className, scale) {
  const node = add(parent, el('span', 'mask ' + (className || '')));
  const url = `url("${art(name)}")`;
  const size = scale || 1;

  node.style.webkitMaskImage = url;
  node.style.maskImage = url;
  node.style.width = ART_SIZE[name][0] * size + 'px';
  node.style.height = ART_SIZE[name][1] * size + 'px';
  return node;
}

function button(parent, className, text, handler) {
  const node = add(parent, el('button', 'btn ' + className, text));

  node.type = 'button';
  if (handler) {
    node.addEventListener('click', handler);
  }
  return node;
}

// LVGL symbols used by the device buttons (pause, play, stop, close, refresh)
function icon(name) {
  const paths = {
    mute: '<path d="M3 9v6h4l5 4V5L7 9z"/><path d="m15 9 6 6m0-6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/>',
    bell: '<path d="M12 22a2.6 2.6 0 0 0 2.6-2.6H9.4A2.6 2.6 0 0 0 12 22zm7-6.2V11a7 7 0 0 0-5.5-6.8V3a1.5 1.5 0 0 0-3 0v1.2A7 7 0 0 0 5 11v4.8l-2 2V19h18v-1.2z"/>',
    pause: '<rect x="6" y="4" width="4.5" height="16" rx="1.5"/><rect x="13.5" y="4" width="4.5" height="16" rx="1.5"/>',
    play: '<path d="M7 4.5v15l12-7.5z"/>',
    stop: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
    close: '<path d="m5 5 14 14M19 5 5 19" stroke="currentColor" stroke-width="3" stroke-linecap="round" fill="none"/>',
    swap: '<path d="M4 12a8 8 0 0 1 13.5-5.8L20 8.5V3m0 9a8 8 0 0 1-13.5 5.8L4 15.5V21" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
    minus: '<rect x="4" y="10.5" width="16" height="3.4" rx="1.7"/>',
    plus: '<rect x="4" y="10.5" width="16" height="3.4" rx="1.7"/><rect x="10.3" y="4" width="3.4" height="16" rx="1.7"/>',
    bottle: '<path d="M10.5 2h3a1 1 0 0 1 1 1v1.2a2 2 0 0 1-.6 1.4l-.3.3H10.4l-.3-.3a2 2 0 0 1-.6-1.4V3a1 1 0 0 1 1-1z"/><path d="M9.2 7.6h5.6A2.2 2.2 0 0 1 17 9.8V20a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V9.8a2.2 2.2 0 0 1 2.2-2.2zM9.5 11v1.6h2.6V11zm0 3.4V16h2.6v-1.6zm0 3.4v1.6h2.6v-1.6z" fill-rule="evenodd"/>',
    breast_left: '<path d="M18.5 5.2C14.8 5.4 10.6 7.4 7.6 11.2c-1.8 2.2-1.8 4.4-.2 6.2 1.7 1.9 5.5 2.4 11.1 1.4V5.2z" opacity="0.22"/><path d="M18.5 5.2C14.8 5.4 10.6 7.4 7.6 11.2c-1.8 2.2-1.8 4.4-.2 6.2 1.7 1.9 5.5 2.4 11.1 1.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="7.4" cy="14.2" r="2.2" opacity="0.45"/><circle cx="6.2" cy="14.2" r="1.2"/>',
    breast_right: '<path d="M5.5 5.2c3.7.2 7.9 2.2 10.9 6 1.8 2.2 1.8 4.4.2 6.2-1.7 1.9-5.5 2.4-11.1 1.4V5.2z" opacity="0.22"/><path d="M5.5 5.2c3.7.2 7.9 2.2 10.9 6 1.8 2.2 1.8 4.4.2 6.2-1.7 1.9-5.5 2.4-11.1 1.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16.6" cy="14.2" r="2.2" opacity="0.45"/><circle cx="17.8" cy="14.2" r="1.2"/>',
    diaper: '<path d="M4 5.5h16A1.5 1.5 0 0 1 21.5 7v2.8a1.2 1.2 0 0 1-1.2 1.2h-.6C16.9 11.6 15 14 14.5 17.2Q12 20.5 9.5 17.2C9 14 7.1 11.6 4.3 11h-.6a1.2 1.2 0 0 1-1.2-1.2V7A1.5 1.5 0 0 1 4 5.5zm1.2 2.1v1.7h3V7.6zm10.6 0v1.7h3V7.6z" fill-rule="evenodd"/>',
    moon: '<path d="M13.6 3.2a8.8 8.8 0 1 0 7.2 13.8 7.2 7.2 0 0 1-7.2-13.8z"/><path d="M18 4.2l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
    pump: '<path d="M12 2.5C9 6.6 5.5 10.6 5.5 14.5a6.5 6.5 0 0 0 13 0c0-3.9-3.5-7.9-6.5-12zm-2.2 13.3a2.6 2.6 0 0 1-1.6-2.4c0-.5.4-.9.9-.9s.9.4.9.9c0 .4.2.7.5.8.4.2.6.7.4 1.2s-.7.6-1.1.4z" fill-rule="evenodd"/>',
    mood: '<circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="9" cy="10" r="1.2"/><circle cx="15" cy="10" r="1.2"/><path d="M8.5 14.6c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    clock: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3.5 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    vitd: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2.2v2.4M12 19.4v2.4M2.2 12h2.4M19.4 12h2.4M5.1 5.1l1.7 1.7M17.2 17.2l1.7 1.7M18.9 5.1l-1.7 1.7M6.8 17.2l-1.7 1.7" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>',
  };
  const span = el('span', 'icon');

  span.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + paths[name] + '</svg>';
  return span;
}

function buttonIcon(parent, className, iconName, text, handler) {
  const node = button(parent, className, undefined, handler);

  node.appendChild(icon(iconName));
  if (text) {
    node.appendChild(el('span', 'btn-text', text));
  }
  return node;
}

// A tap calls `step`; holding the finger down keeps calling it (LV_EVENT_LONG_PRESSED_REPEAT)
function holdRepeat(node, step) {
  let timer = null;
  let repeated = false;

  function stop() {
    clearTimeout(timer);
    timer = null;
  }

  function again() {
    repeated = true;
    step();
    timer = setTimeout(again, HOLD_REPEAT_MS);
  }

  node.addEventListener('pointerdown', function () {
    repeated = false;
    stop();
    timer = setTimeout(again, HOLD_DELAY_MS);
  });
  node.addEventListener('pointerup', stop);
  node.addEventListener('pointercancel', stop);
  node.addEventListener('pointerleave', stop);
  node.addEventListener('contextmenu', preventDefaultCb);
  node.addEventListener('click', function () {
    if (!repeated) {
      step();
    }
  });
  return node;
}

function preventDefaultCb(event) {
  event.preventDefault();
}

// Ring from 0 to 1000, drawn clockwise from the top (ui_arc)
function makeRing(width) {
  const wrap = el('div', 'ring');
  const svg = document.createElementNS(SVG_NS, 'svg');
  const track = document.createElementNS(SVG_NS, 'circle');
  const bar = document.createElementNS(SVG_NS, 'circle');
  const stroke = width || 8;
  const radius = 50 - stroke / 2;
  const length = 2 * Math.PI * radius;

  svg.setAttribute('viewBox', '0 0 100 100');
  track.setAttribute('class', 'ring-track');
  bar.setAttribute('class', 'ring-bar');
  for (const circle of [track, bar]) {
    circle.setAttribute('cx', '50');
    circle.setAttribute('cy', '50');
    circle.setAttribute('r', String(radius));
    circle.setAttribute('stroke-width', String(stroke));
    svg.appendChild(circle);
  }
  bar.style.strokeDasharray = String(length);
  bar.style.strokeDashoffset = String(length);
  wrap.appendChild(svg);

  function set(value) {
    bar.style.strokeDashoffset = String(length * (1 - Math.max(0, Math.min(1000, value)) / 1000));
    bar.style.opacity = value > 0 ? '1' : '0';
  }

  return { wrap: wrap, set: set };
}

function faceName(mood) {
  const base = config.gender === GENDER_GIRL ? 'art_girl' : 'art_boy';

  return base + ['', '_sleep', '_happy', '_hungry'][mood || 0];
}

// The baby's face: blinks when its eyes are open, bobs gently (ui_mascot)
function mascot(parent, mood, className) {
  const box = add(parent, el('div', 'mascot bob ' + (className || '')));
  const face = image(box, faceName(mood), 'art face');

  image(box, 'art_blink', 'art lids');

  function setMood(next) {
    face.src = art(faceName(next));
    box.classList.toggle('blinks', next === MOOD_NORMAL || next === MOOD_HUNGRY);
  }

  setMood(mood);
  return { box: box, setMood: setMood };
}

// Pictures that rise and fade, one after the other (ui_float_up)
function floatUp(parent, name, count, className) {
  const box = add(parent, el('div', className || ''));

  for (let i = 0; i < count; i++) {
    const item = image(box, name, 'art float-up');

    item.style.left = i * 26 + 'px';
    item.style.animationDelay = i * 0.5 + 's';
  }
  return box;
}

// Six copies of a picture fly out of a button and fade (ui_burst)
function burst(anchor, name) {
  const directions = [[-34, -30], [-12, -46], [14, -44], [36, -26], [-40, 4], [42, 6]];
  const box = anchor.getBoundingClientRect();
  const size = ART_SIZE[name][0];
  const x = box.left + box.width / 2 - size / 2;
  const y = box.top + 4;

  for (const [dx, dy] of directions) {
    const item = image(fxEl, name, 'art');

    item.style.left = x + 'px';
    item.style.top = y + 'px';
    if (item.animate) {
      item.animate([{ transform: 'translate(0, 0)', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px)`, opacity: 0 }], { duration: 700, easing: 'ease-out', fill: 'forwards' });
    }
    setTimeout(function () {
      item.remove();
    }, 720);
  }
}

// A quick hop of a number that just changed (ui_anim_bump)
function bump(node) {
  if (node && node.animate) {
    node.animate([{ transform: 'none' }, { transform: 'translateY(-7px)', offset: 0.4 }, { transform: 'none' }], { duration: 270, easing: 'ease-out' });
  }
}

// Entrance: slides up with a small overshoot, one element after the other (ui_anim_pop)
function pop(node, delayMs) {
  node.classList.add('pop');
  node.style.animationDelay = (delayMs || 0) + 'ms';
  return node;
}

// Two breasts seen from the mother's side (her left on the left); the one in use is in the
// theme colour, gently pulsing, with the sleeping baby snuggled next to it.
function breasts(parent, className, onTap) {
  const box = add(parent, el('div', 'breasts ' + (className || '')));
  const sides = [];

  for (const side of [SIDE_LEFT, SIDE_RIGHT]) {
    const item = add(box, el(onTap ? 'button' : 'div', 'breast'));
    const shape = add(item, el('span', 'breast-shape'));

    shape.innerHTML = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle class="b-body" cx="32" cy="32" r="29"/>'
      + '<circle class="b-areola" cx="32" cy="38" r="9"/><circle class="b-nipple" cx="32" cy="38" r="3.6"/>'
      + '<path class="b-shine" d="M14 24a20 20 0 0 1 12-12" /></svg>';
    if (onTap) {
      item.type = 'button';
      item.addEventListener('click', function () {
        onTap(side);
      });
    }
    add(item, el('span', 'breast-name small', sideName(side)));
    sides.push(item);
  }

  const baby = add(box, el('div', 'breast-baby'));

  mascot(baby, MOOD_SLEEP, 'small');
  floatUp(baby, 'art_heart', 3, 'hearts');

  function set(side, paused) {
    for (let i = 0; i < sides.length; i++) {
      sides[i].classList.toggle('on', i === side);
      sides[i].setAttribute('aria-pressed', i === side ? 'true' : 'false');
    }
    box.classList.toggle('left', side === SIDE_LEFT);
    box.classList.toggle('right', side === SIDE_RIGHT);
    box.classList.toggle('none', side !== SIDE_LEFT && side !== SIDE_RIGHT);
    box.classList.toggle('paused', Boolean(paused));
  }

  return { box: box, set: set };
}

// Milk filling the inside of the ring from the bottom, as a watermark behind the timer, with a
// gently moving surface. set(0..1000), like the ring.
function milkFill(parent) {
  const box = el('div', 'milk');
  const level = add(box, el('div', 'milk-level'));

  level.innerHTML = '<svg class="milk-wave" viewBox="0 0 200 20" preserveAspectRatio="none" aria-hidden="true">'
    + '<path d="M0 10 Q 25 2 50 10 T 100 10 T 150 10 T 200 10 V 20 H 0 Z"/></svg>';
  parent.insertBefore(box, parent.querySelector('.ring-center'));

  function set(value) {
    level.style.height = Math.max(0, Math.min(1000, value)) / 10 + '%';
  }

  return { set: set };
}

// Many hearts rising from a box, spread over its width (each minute of a feed, a switch)
function heartShower(anchor, count) {
  if (!anchor || !anchor.isConnected || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    return;
  }

  const box = anchor.getBoundingClientRect();

  for (let i = 0; i < count; i++) {
    const heart = image(fxEl, 'art_heart', 'art');
    const size = 16 + Math.random() * 18;
    const x = box.left + box.width * (0.12 + Math.random() * 0.76) - size / 2;
    const y = box.top + box.height * (0.55 + Math.random() * 0.35);
    const rise = 120 + Math.random() * 140;
    const drift = (Math.random() - 0.5) * 70;
    const delay = Math.random() * 700;
    const duration = 1600 + Math.random() * 1200;

    // A CSS animation (.shower-heart) driven by custom properties, like the app's other animations
    heart.classList.add('shower-heart');
    heart.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px;`
      + `--dx:${drift.toFixed(0)}px;--rise:${rise.toFixed(0)}px;animation-duration:${duration.toFixed(0)}ms;animation-delay:${delay.toFixed(0)}ms`;
    setTimeout(function () {
      heart.remove();
    }, delay + duration + 100);
  }
}

function reducedMotion() {
  return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Stars flying out all around the baby, spinning (in party colours on a monthly birthday)
function starBurst(anchor, festive) {
  if (reducedMotion()) {
    return;
  }

  const box = anchor.getBoundingClientRect();
  const cx = box.left + box.width / 2;
  const cy = box.top + box.height / 2;
  const count = 9;

  for (let i = 0; i < count; i++) {
    const star = image(fxEl, 'art_star', 'art star-pop');
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    const distance = 70 + Math.random() * 40;
    const size = 18 + Math.random() * 14;

    star.style.cssText = `left:${cx - size / 2}px;top:${cy - size / 2}px;width:${size}px;height:${size}px;`
      + `--tx:${(Math.cos(angle) * distance).toFixed(0)}px;--ty:${(Math.sin(angle) * distance).toFixed(0)}px;`
      + `--rot:${(Math.random() > 0.5 ? 1 : -1) * (180 + Math.random() * 180).toFixed(0)}deg;animation-delay:${(Math.random() * 120).toFixed(0)}ms`;
    if (festive) {
      star.style.filter = `hue-rotate(${[0, 120, 180, 230, 300][i % 5]}deg) saturate(1.4)`;
    }
    setTimeout(function () {
      star.remove();
    }, 1300);
  }
}

// Soap bubbles rising from the baby, swaying
function soapBubbles(anchor) {
  if (reducedMotion()) {
    return;
  }

  const box = anchor.getBoundingClientRect();

  for (let i = 0; i < 9; i++) {
    const bubble = add(fxEl, el('span', 'bubble'));
    const size = 12 + Math.random() * 22;
    const x = box.left + box.width * (0.2 + Math.random() * 0.6) - size / 2;
    const y = box.top + box.height * (0.45 + Math.random() * 0.3);
    const delay = Math.random() * 600;
    const duration = 1800 + Math.random() * 1000;

    bubble.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px;`
      + `--dx:${((Math.random() - 0.5) * 60).toFixed(0)}px;--rise:${(110 + Math.random() * 90).toFixed(0)}px;`
      + `animation-duration:${duration.toFixed(0)}ms;animation-delay:${delay.toFixed(0)}ms`;
    setTimeout(function () {
      bubble.remove();
    }, delay + duration + 100);
  }
}

// ---- For mum: a welcome on the day the baby is born, or at the first log once the baby is born

const MUM_KEY = 'mum-welcome';

function babyBornDay() {
  return Math.floor(Date.UTC(config.birth_year, config.birth_month - 1, config.birth_day) / 86400000);
}

// Which births this phone already greeted: account and birth day, so another account, "Start over"
// or a corrected birth date greets again (twins share the birth day: one message)
function mumSeenKey() {
  return `${account !== null ? account.user : ''}|${babyBornDay()}`;
}

function mumSeen(key) {
  const list = phoneGet(key);

  return Array.isArray(list) && list.indexOf(mumSeenKey()) >= 0;
}

function mumSeenSet(key) {
  const list = Array.isArray(phoneGet(key)) ? phoneGet(key) : [];

  list.push(mumSeenKey());
  phoneSet(key, list.slice(-20));
}

// Shown on the first Home once the baby is set up: the mum-to-be message before the birth, the
// welcome from the birth day on (the birth-day words on that day). It comes before any other pop-up.
let mumAfterWizard = false;

function mumWelcomeCheck() {
  if (config.setup_done === 0 || alertBox !== null || loginOpen || currentScreen !== SCREEN_HOME
    || document.querySelector('.mum') !== null || document.visibilityState === 'hidden') {
    return false;
  }

  const today = todayNumber();
  const born = babyBornDay();
  // Right after the setup wizard it is shown again, even if this birth was already greeted
  const again = mumAfterWizard;

  mumAfterWizard = false;
  if (born > today) {
    if (mumSeen('mum-future') && !again) {
      return false;
    }
    if (!mumSeen('mum-future')) {
      mumSeenSet('mum-future');
    }
    mumFutureShow(born - today);
    return true;
  }
  if (mumSeen(MUM_KEY) && !again) {
    return false;
  }
  if (!mumSeen(MUM_KEY)) {
    mumSeenSet(MUM_KEY);
  }
  mumWelcomeShow(born === today);
  return true;
}

function mumText(birthDay) {
  const name = config.name;
  const girl = config.gender === GENDER_GIRL;
  const together = girl ? 'juntas' : 'juntos';
  const togetherEs = girl ? 'juntas' : 'juntos';
  const arrivedFr = girl ? 'arrivée' : 'arrivé';
  const arrivedIt = girl ? 'arrivata' : 'arrivato';
  const article = girl ? 'A' : 'O';
  const by = girl ? 'pela' : 'pelo';
  const between = girl ? 'a' : 'o';

  if (birthDay) {
    return {
      title: T(`Congratulations, mum!`, `Parabéns, mamã!`, `¡Enhorabuena, mamá!`, `Félicitations, maman !`, `Herzlichen Glückwunsch, Mama!`, `Congratulazioni, mamma!`),
      lines: [
        [T(`Today a mother was born, too.`, `Hoje nasceu também uma mãe.`, `Hoy también ha nacido una madre.`, `Aujourd'hui, une maman est née aussi.`, `Heute wurde auch eine Mutter geboren.`, `Oggi è nata anche una mamma.`), true],
        [T(`${name} has arrived, and you are the first home your baby knows: your scent, your voice, your heartbeat.`, `${article} ${name} chegou e o primeiro lar que conhece és tu: o teu cheiro, a tua voz, o bater do teu coração.`, `${name} ha llegado y su primer hogar eres tú: tu olor, tu voz, el latido de tu corazón.`, `${name} est ${arrivedFr}, et son premier foyer, c'est toi : ton odeur, ta voix, les battements de ton cœur.`, `${name} ist da, und du bist das erste Zuhause: dein Duft, deine Stimme, dein Herzschlag.`, `${name} è ${arrivedIt} e la sua prima casa sei tu: il tuo profumo, la tua voce, il battito del tuo cuore.`), false],
        [T(`You don't need to know everything. Nobody does. You will learn together, one feed at a time.`, `Não precisas de saber tudo. Ninguém sabe. Vão aprender ${together}, uma mamada de cada vez.`, `No necesitas saberlo todo. Nadie lo sabe. Aprenderéis ${togetherEs}, una toma cada vez.`, `Tu n'as pas besoin de tout savoir. Personne ne sait tout. Vous apprendrez ensemble, une tétée à la fois.`, `Du musst nicht alles wissen. Niemand weiß alles. Ihr lernt zusammen, eine Mahlzeit nach der anderen.`, `Non devi sapere tutto. Nessuno lo sa. Imparerete insieme, una poppata alla volta.`), false],
        [T(`On the hard days, remember: you are doing something huge and beautiful. Every drop counts. Every cuddle counts.`, `Nos dias difíceis, lembra-te: estás a fazer algo enorme e bonito. Cada gota conta. Cada abraço conta.`, `En los días difíciles, recuerda: estás haciendo algo enorme y precioso. Cada gota cuenta. Cada abrazo cuenta.`, `Les jours difficiles, souviens-toi : tu fais quelque chose d'immense et de beau. Chaque goutte compte. Chaque câlin compte.`, `An schweren Tagen denk daran: Du leistest etwas Großes und Wunderschönes. Jeder Tropfen zählt. Jede Umarmung zählt.`, `Nei giorni difficili ricorda: stai facendo qualcosa di immenso e bellissimo. Ogni goccia conta. Ogni abbraccio conta.`), false],
        [T(`Rest when you can, ask for help without fear, and be gentle with yourself.`, `Descansa quando puderes, pede ajuda sem medo e sê gentil contigo.`, `Descansa cuando puedas, pide ayuda sin miedo y sé amable contigo.`, `Repose-toi quand tu peux, demande de l'aide sans crainte et sois douce avec toi-même.`, `Ruh dich aus, wann immer du kannst, bitte ohne Scheu um Hilfe und sei sanft zu dir.`, `Riposa quando puoi, chiedi aiuto senza paura e sii gentile con te stessa.`), false],
        [T(`You are exactly the mum your baby needs.`, `És exatamente a mãe de que o teu bebé precisa.`, `Eres exactamente la mamá que tu bebé necesita.`, `Tu es exactement la maman dont ton bébé a besoin.`, `Du bist genau die Mama, die dein Baby braucht.`, `Sei esattamente la mamma di cui il tuo bambino ha bisogno.`), true],
      ],
    };
  }

  const first = history.length === 1;

  return {
    title: T(`What a lovely start, mum!`, `Que lindo começo, mamã!`, `¡Qué bonito comienzo, mamá!`, `Quel joli début, maman !`, `Was für ein schöner Anfang, Mama!`, `Che bell'inizio, mamma!`),
    lines: [
      [history.length === 0
        ? T(`Here begins a beautiful story between you and ${name}. Every feed, every nap, every cuddle will have its place here.`, `Começa aqui uma história linda entre ti e ${between} ${name}. Cada mamada, cada soninho e cada abraço vão ter aqui o seu lugar.`, `Aquí empieza una historia preciosa entre tú y ${name}. Cada toma, cada siesta y cada abrazo tendrán aquí su lugar.`, `Ici commence une belle histoire entre toi et ${name}. Chaque tétée, chaque sieste et chaque câlin auront leur place ici.`, `Hier beginnt eine wunderschöne Geschichte zwischen dir und ${name}. Jede Mahlzeit, jedes Schläfchen und jede Umarmung hat hier ihren Platz.`, `Qui comincia una storia bellissima tra te e ${name}. Ogni poppata, ogni nanna e ogni coccola avranno qui il loro posto.`)
        : first
        ? T(`Your first feed is logged: the beginning of a beautiful story between you and ${name}.`, `A primeira mamada está registada: o início de uma história linda entre ti e ${between} ${name}.`, `Ya está registrada la primera toma: el comienzo de una historia preciosa entre tú y ${name}.`, `La première tétée est notée : le début d'une belle histoire entre toi et ${name}.`, `Die erste Mahlzeit ist eingetragen: der Anfang einer wunderschönen Geschichte zwischen dir und ${name}.`, `La prima poppata è registrata: l'inizio di una storia bellissima tra te e ${name}.`)
        : T(`Every feed you log here is a small act of love for ${name}.`, `Cada mamada que registas aqui é um pequeno gesto de amor ${by} ${name}.`, `Cada toma que registras aquí es un pequeño gesto de amor por ${name}.`, `Chaque tétée notée ici est un petit geste d'amour pour ${name}.`, `Jede Mahlzeit, die du hier einträgst, ist ein kleiner Liebesbeweis für ${name}.`, `Ogni poppata che registri qui è un piccolo gesto d'amore per ${name}.`), true],
      [T(`Breastfeeding is something you both learn. Some days are easy, some are hard, and both are part of it.`, `Amamentar é uma aprendizagem a dois: há dias fáceis e dias difíceis, e ambos fazem parte.`, `Amamantar es algo que aprendéis los dos: hay días fáciles y días difíciles, y ambos forman parte.`, `L'allaitement s'apprend à deux : il y a des jours faciles et des jours difficiles, et les deux en font partie.`, `Stillen lernt ihr zu zweit: Es gibt leichte und schwere Tage, und beide gehören dazu.`, `L'allattamento si impara in due: ci sono giorni facili e giorni difficili, e fanno tutti parte del percorso.`), false],
      [T(`Trust your body and your baby. You are giving so much more than milk: warmth, comfort and love.`, `Confia no teu corpo e no teu bebé. Estás a dar-lhe muito mais do que leite: colo, calor e amor.`, `Confía en tu cuerpo y en tu bebé. Le das mucho más que leche: calor, consuelo y amor.`, `Fais confiance à ton corps et à ton bébé. Tu lui donnes bien plus que du lait : de la chaleur, du réconfort et de l'amour.`, `Vertraue deinem Körper und deinem Baby. Du gibst so viel mehr als Milch: Wärme, Trost und Liebe.`, `Fidati del tuo corpo e del tuo bambino. Gli stai dando molto più del latte: calore, conforto e amore.`), false],
      [T(`Drink water, eat well, and rest when your baby rests.`, `Bebe água, come bem e descansa quando o bebé descansar.`, `Bebe agua, come bien y descansa cuando tu bebé descanse.`, `Bois de l'eau, mange bien et repose-toi quand ton bébé se repose.`, `Trink Wasser, iss gut und ruh dich aus, wenn dein Baby schläft.`, `Bevi acqua, mangia bene e riposa quando riposa il tuo bambino.`), false],
      [T(`We are here with you, one feed at a time. You can do this!`, `Estamos aqui contigo, mamada a mamada. Tu consegues!`, `Estamos contigo, toma a toma. ¡Tú puedes!`, `Nous sommes là avec toi, tétée après tétée. Tu vas y arriver !`, `Wir sind bei dir, Mahlzeit für Mahlzeit. Du schaffst das!`, `Siamo qui con te, una poppata alla volta. Ce la puoi fare!`), true],
    ],
  };
}

const BUTTERFLY_SVG = '<svg class="mum-butterfly" viewBox="0 0 30 26" aria-hidden="true">'
  + '<g class="wing"><ellipse cx="8" cy="9" rx="7.5" ry="7" fill="COLOR"/><ellipse cx="9.5" cy="19" rx="5" ry="5" fill="COLOR" opacity="0.85"/></g>'
  + '<g class="wing right"><ellipse cx="22" cy="9" rx="7.5" ry="7" fill="COLOR"/><ellipse cx="20.5" cy="19" rx="5" ry="5" fill="COLOR" opacity="0.85"/></g>'
  + '<rect x="14" y="5" width="2" height="17" rx="1" fill="#7a4a5f"/>'
  + '<path d="M15 6 Q12 1 10 1 M15 6 Q18 1 20 1" fill="none" stroke="#7a4a5f" stroke-width="0.9" stroke-linecap="round"/></svg>';

function mumWelcomeShow(birthDay) {
  mumLayerShow(mumText(birthDay), nursingSvg());
}

function mumFutureText(daysLeft) {
  const name = config.name;
  const girl = config.gender === GENDER_GIRL;
  const who = name
    ? T(name, `${girl ? 'a' : 'o'} ${name}`, name, name, name, name)
    : T(`your baby`, `o teu bebé`, `tu bebé`, `ton bébé`, `dein Baby`, `il tuo bambino`);
  const lines = [
    [T(`There is a tiny heart beating inside you.`, `Há um coraçãozinho a bater dentro de ti.`, `Hay un corazoncito latiendo dentro de ti.`, `Un petit cœur bat tout contre le tien.`, `In dir schlägt ein kleines Herz.`, `C'è un piccolo cuore che batte dentro di te.`), true],
    [T(`Every day ${who} grows a little more, hears your voice and feels your love.`, `Todos os dias ${who} cresce mais um bocadinho, ouve a tua voz e sente o teu carinho.`, `Cada día ${who} crece un poco más, oye tu voz y siente tu cariño.`, `Chaque jour, ${who} grandit un peu plus, entend ta voix et sent ton amour.`, `Jeden Tag wächst ${who} ein bisschen, hört deine Stimme und spürt deine Liebe.`, `Ogni giorno ${who} cresce un po', sente la tua voce e il tuo amore.`), false],
  ];

  if (daysLeft > 0 && daysLeft <= 300) {
    lines.push([daysLeft === 1
      ? T(`Just 1 day to go until the big hello!`, `Falta só 1 dia para o grande encontro!`, `¡Solo falta 1 día para el gran encuentro!`, `Plus qu'un jour avant la grande rencontre !`, `Nur noch 1 Tag bis zum großen Kennenlernen!`, `Manca solo 1 giorno al grande incontro!`)
      : T(`${daysLeft} days to go until the big hello.`, `Faltam ${daysLeft} dias para o grande encontro.`, `Faltan ${daysLeft} días para el gran encuentro.`, `Plus que ${daysLeft} jours avant la grande rencontre.`, `Noch ${daysLeft} Tage bis zum großen Kennenlernen.`, `Mancano ${daysLeft} giorni al grande incontro.`), true]);
  }
  lines.push(
    [T(`Take it easy: nothing needs to be perfect. What your baby will want most is you.`, `Prepara-te com calma: nada precisa de ser perfeito. O que o teu bebé mais vai querer és tu.`, `Prepárate con calma: nada tiene que ser perfecto. Lo que tu bebé más querrá eres tú.`, `Prépare-toi en douceur : rien n'a besoin d'être parfait. Ce que ton bébé voudra le plus, c'est toi.`, `Lass dir Zeit: Nichts muss perfekt sein. Am meisten wird dein Baby dich wollen.`, `Preparati con calma: niente deve essere perfetto. Ciò che il tuo bambino vorrà di più sei tu.`), false],
    [T(`Rest, eat well and let others take care of you too.`, `Descansa, alimenta-te bem e deixa que também cuidem de ti.`, `Descansa, come bien y deja que también te cuiden.`, `Repose-toi, mange bien et laisse-toi chouchouter aussi.`, `Ruh dich aus, iss gut und lass dich auch umsorgen.`, `Riposa, mangia bene e lascia che si prendano cura anche di te.`), false],
    [T(`You are going to be a wonderful mum. You already are.`, `Vais ser uma mãe maravilhosa. Já és.`, `Vas a ser una mamá maravillosa. Ya lo eres.`, `Tu vas être une maman merveilleuse. Tu l'es déjà.`, `Du wirst eine wunderbare Mama. Du bist es schon.`, `Sarai una mamma meravigliosa. Lo sei già.`), true],
  );
  return {
    title: T(`Hello, mum-to-be!`, `Olá, futura mamã!`, `¡Hola, futura mamá!`, `Bonjour, future maman !`, `Hallo, werdende Mama!`, `Ciao, futura mamma!`),
    lines: lines,
  };
}

// A mum-to-be with her hands on the round belly, a little heart beating on it
function pregnantSvg() {
  return `<svg class="scene-svg" viewBox="0 0 160 160" aria-hidden="true">
  <defs><clipPath id="future-clip"><circle cx="80" cy="86" r="70"/></clipPath></defs>
  <circle cx="80" cy="86" r="70" fill="var(--soft)"/>
  <g clip-path="url(#future-clip)">
  <path d="M38 160c2-40 16-60 42-64c26 4 40 24 42 64z" fill="var(--primary)"/>
  <ellipse cx="94" cy="128" rx="31" ry="27" fill="var(--primary)"/>
  <ellipse cx="86" cy="118" rx="12" ry="7" fill="#ffffff" opacity="0.25"/>
  <path d="M70 84h20v12a10 10 0 0 1-20 0z" fill="${SKIN_SHADE}"/>
  <g transform="rotate(8 80 58)">
    <circle cx="74" cy="27" r="11" fill="${HAIR}"/>
    <circle cx="80" cy="58" r="26" fill="${SKIN}"/>
    <path d="M54 56a26 26 0 0 1 52 0c-6-13-15-18-26-18s-20 5-26 18z" fill="${HAIR}"/>
    <path d="M67 62q4.5 4 9 0M85 62q4.5 4 9 0" fill="none" stroke="${EYE}" stroke-width="2.4" stroke-linecap="round"/>
    <ellipse cx="65" cy="70" rx="5.5" ry="3.4" fill="${CHEEK}"/>
    <ellipse cx="96" cy="70" rx="5.5" ry="3.4" fill="${CHEEK}"/>
    <path d="M75 73q5 4.5 10 0" fill="none" stroke="${MOUTH}" stroke-width="2.4" stroke-linecap="round"/>
  </g>
  <path d="M56 106q2 26 30 30" fill="none" stroke="${SKIN}" stroke-width="10" stroke-linecap="round"/>
  <path d="M108 104q12 14 4 30" fill="none" stroke="${SKIN}" stroke-width="10" stroke-linecap="round"/>
  <g class="belly-heart"><path d="M98 128c-9-6-5-14 0-9c5-5 9 3 0 9z" fill="#ffffff"/></g>
  </g>
  </svg>`;
}

function mumFutureShow(daysLeft) {
  mumLayerShow(mumFutureText(daysLeft), pregnantSvg());
}

function mumLayerShow(text, svg) {
  const layer = add(document.body, el('div', 'mum'));
  const inner = add(layer, el('div', 'mum-inner'));
  const stage = add(inner, el('div', 'mum-stage'));

  add(stage, el('div', 'mum-halo'));
  stage.insertAdjacentHTML('beforeend', svg);

  const orbit = add(stage, el('div', 'mum-orbit'));

  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const sparkle = maskIcon(orbit, 'art_sparkle', 'sparkle twinkle');

    sparkle.style.left = `${(97 + Math.cos(angle) * 100).toFixed(0)}px`;
    sparkle.style.top = `${(97 + Math.sin(angle) * 100).toFixed(0)}px`;
    sparkle.style.animationDelay = `${(i * 0.4).toFixed(1)}s`;
  }
  for (let i = 0; i < 7; i++) {
    const heart = image(stage, 'art_heart', 'art mum-heart');

    heart.style.left = `${(30 + Math.random() * 150).toFixed(0)}px`;
    heart.style.setProperty('--dx', `${((Math.random() - 0.5) * 60).toFixed(0)}px`);
    heart.style.setProperty('--rot', `${((Math.random() - 0.5) * 40).toFixed(0)}deg`);
    heart.style.animationDelay = `${(i * 0.6).toFixed(1)}s`;
  }
  ['#ffb3cf', '#bfe3ff'].forEach(function (color, i) {
    stage.insertAdjacentHTML('beforeend', BUTTERFLY_SVG.replace(/COLOR/g, color));

    const fly = stage.lastElementChild;

    fly.style.left = i === 0 ? '-14px' : '120px';
    fly.style.top = i === 0 ? '40px' : '150px';
    fly.style.animationDelay = `${-i * 4}s`;
  });

  // Soft petals falling over the whole page
  if (!reducedMotion()) {
    for (let i = 0; i < 14; i++) {
      const petal = add(layer, el('span', 'mum-petal'));

      petal.style.left = `${(Math.random() * 100).toFixed(0)}%`;
      petal.style.background = ['#ffc2d6', '#ffe0a3', '#d9c7ff', '#c8f0d8'][i % 4];
      petal.style.setProperty('--dx', `${((Math.random() - 0.5) * 120).toFixed(0)}px`);
      petal.style.setProperty('--rot', `${(360 + Math.random() * 360).toFixed(0)}deg`);
      petal.style.animationDuration = `${(7 + Math.random() * 6).toFixed(1)}s`;
      petal.style.animationDelay = `${(Math.random() * 8).toFixed(1)}s`;
    }
  }

  add(inner, el('div', 'mum-title', text.title));

  let delay = 0.5;

  for (const [line, strong] of text.lines) {
    const node = add(inner, el('p', 'mum-line' + (strong ? ' strong' : ''), line));

    node.style.animationDelay = `${delay.toFixed(1)}s`;
    delay += 0.9;
  }

  const thanks = button(inner, 'primary', T(`Thank you`, `Obrigada`, `Gracias`, `Merci`, `Danke`, `Grazie`), function () {
    heartShower(stage, 24);
    confettiPop(stage, 30);
    layer.style.transition = 'opacity 0.8s';
    layer.style.opacity = '0';
    setTimeout(function () {
      layer.remove();
    }, 850);
  });

  thanks.style.animationDelay = `${delay.toFixed(1)}s`;
  add(inner, el('div', 'mum-sign', T(`With love, Baby Feed Care`, `Com carinho, Baby Feed Care`, `Con cariño, Baby Feed Care`, `Avec tendresse, Baby Feed Care`, `Alles Liebe, Baby Feed Care`, `Con affetto, Baby Feed Care`)));
  if (config.buzzer_on !== 0 && !(config.quiet_night !== 0 && isNight())) {
    buzzerPlay(MELODY_HAPPY);
  }
  setTimeout(function () {
    heartShower(stage, 16);
  }, 600);
}

// ---- Festive days: Christmas, New Year, Carnival, Easter, Mother's Day, Valentine's, Halloween

// Easter Sunday (Gregorian, "anonymous" algorithm) as { month, day }
function easterDate(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;

  return { month: month, day: day };
}

function dayNumberOf(year, month, day) {
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
}

// Mother's Day by the country (config.country): the first Sunday of May (PT, ES), the last Sunday
// of May (FR), Mothering Sunday three weeks before Easter (GB), otherwise the second Sunday of May
function mothersDay(year) {
  const rule = countryInfo().mothers;
  const first = new Date(Date.UTC(year, 4, 1)).getUTCDay();
  const firstSunday = 1 + ((7 - first) % 7);

  if (rule === 'may1') {
    return dayNumberOf(year, 5, firstSunday);
  }
  if (rule === 'lent4') {
    const easter = easterDate(year);

    return dayNumberOf(year, easter.month, easter.day) - 21;
  }
  if (rule === 'mayLast') {
    let day = firstSunday;

    while (day + 7 <= 31) {
      day += 7;
    }
    return dayNumberOf(year, 5, day);
  }
  return dayNumberOf(year, 5, firstSunday + 7);
}

const DECOR_SVG = {
  snow: '<svg viewBox="0 0 20 20"><g stroke="#9fd0f2" stroke-width="1.8" stroke-linecap="round"><path d="M10 1v18M2.2 5.5l15.6 9M2.2 14.5l15.6-9"/></g><circle cx="10" cy="10" r="2" fill="#dff1ff"/></svg>',
  egg: '<svg viewBox="0 0 20 24"><ellipse cx="10" cy="13" rx="8" ry="10" fill="COLOR"/><path d="M3 12 Q6.5 9 10 12 T17 12" fill="none" stroke="#fff" stroke-width="1.6"/><circle cx="7" cy="17" r="1.3" fill="#fff"/><circle cx="13" cy="17" r="1.3" fill="#fff"/></svg>',
  bat: '<svg viewBox="0 0 28 14"><path d="M14 4 Q12 1 10.5 3 Q7 0 1 3 Q4 5 3.5 8 Q7 6 9 9 Q11 7 14 11 Q17 7 19 9 Q21 6 24.5 8 Q24 5 27 3 Q21 0 17.5 3 Q16 1 14 4 Z" fill="#6b4a8a"/><circle cx="12.6" cy="5.8" r="0.9" fill="#fff"/><circle cx="15.4" cy="5.8" r="0.9" fill="#fff"/></svg>',
  pumpkin: '<svg viewBox="0 0 24 22"><path d="M12 5 Q13 1 16 1" fill="none" stroke="#5b8a3a" stroke-width="2" stroke-linecap="round"/><ellipse cx="7.5" cy="13" rx="6.5" ry="8" fill="#ff9a3c"/><ellipse cx="16.5" cy="13" rx="6.5" ry="8" fill="#ff9a3c"/><ellipse cx="12" cy="13" rx="6" ry="8.4" fill="#ffad55"/><path d="M8.5 11 l1.5 -2 l1.5 2 Z M12.5 11 l1.5 -2 l1.5 2 Z" fill="#7a4210"/><path d="M8.5 15 Q12 18.5 15.5 15" fill="none" stroke="#7a4210" stroke-width="1.4" stroke-linecap="round"/></svg>',
  heart: '<svg viewBox="0 0 20 18"><path d="M10 17 C-6 7 3 -4 10 4 C17 -4 26 7 10 17 Z" fill="COLOR"/></svg>',
  flower: '<svg viewBox="0 0 20 20"><g fill="COLOR"><circle cx="10" cy="4.5" r="4"/><circle cx="15.5" cy="8.5" r="4"/><circle cx="13.5" cy="15" r="4"/><circle cx="6.5" cy="15" r="4"/><circle cx="4.5" cy="8.5" r="4"/></g><circle cx="10" cy="10.5" r="3.2" fill="#ffd36b"/></svg>',
  star: '<svg viewBox="0 0 20 20"><path d="M10 1 L12.6 7 L19 7.5 L14 11.6 L15.7 18 L10 14.5 L4.3 18 L6 11.6 L1 7.5 L7.4 7 Z" fill="COLOR"/></svg>',
};

const HAT_SVG = {
  santa: '<svg class="fest-hat cap" viewBox="0 0 48 44" aria-hidden="true"><path d="M6 34 Q10 8 30 6 Q42 6 44 22 Q40 14 34 14 Q30 26 40 34 Z" fill="#e8455a" stroke="#b72a3d" stroke-width="1.4" stroke-linejoin="round"/><rect x="2" y="31" width="40" height="9" rx="4.5" fill="#ffffff" stroke="#e3e3ee" stroke-width="1"/><circle cx="43" cy="24" r="5" fill="#ffffff" stroke="#e3e3ee" stroke-width="1"/></svg>',
  ears: '<svg class="fest-hat ears" viewBox="0 0 60 40" aria-hidden="true"><g class="ear"><ellipse cx="18" cy="18" rx="8" ry="17" fill="#ffffff" stroke="#e8c9d6" stroke-width="1.4"/><ellipse cx="18" cy="19" rx="4" ry="12" fill="#ffc2d6"/></g><g class="ear" style="animation-delay:-1.3s"><ellipse cx="42" cy="18" rx="8" ry="17" fill="#ffffff" stroke="#e8c9d6" stroke-width="1.4"/><ellipse cx="42" cy="19" rx="4" ry="12" fill="#ffc2d6"/></g><rect x="6" y="33" width="48" height="6" rx="3" fill="#ffc2d6"/></svg>',
  witch: '<svg class="fest-hat cap" viewBox="0 0 48 44" aria-hidden="true"><path d="M10 34 L28 2 Q31 0 31 4 L36 34 Z" fill="#7b55b8" stroke="#563a87" stroke-width="1.4" stroke-linejoin="round"/><rect x="11" y="27" width="24" height="5" fill="#ffad55"/><ellipse cx="23" cy="36" rx="22" ry="5" fill="#7b55b8" stroke="#563a87" stroke-width="1.4"/><path d="M22 14 l1.2 2.6 2.8 .3 -2.1 1.8 .7 2.8 -2.6 -1.5 -2.5 1.5 .6 -2.8 -2 -1.8 2.8 -.3 Z" fill="#ffd36b"/></svg>',
  mask: '<svg class="fest-hat mask" viewBox="0 0 70 26" aria-hidden="true"><path d="M3 8 Q18 0 35 9 Q52 0 67 8 Q68 22 50 22 Q40 22 35 16 Q30 22 20 22 Q2 22 3 8 Z" fill="#b07cf0" stroke="#7d4fc0" stroke-width="1.4"/><ellipse cx="20" cy="12.5" rx="7" ry="4.5" fill="#fff8" /><ellipse cx="50" cy="12.5" rx="7" ry="4.5" fill="#fff8"/><circle cx="35" cy="5" r="2.4" fill="#ffd36b"/><circle cx="8" cy="7" r="1.8" fill="#ff7fa5"/><circle cx="62" cy="7" r="1.8" fill="#4fb3f0"/></svg>',
  crown: '<svg class="fest-hat crown" viewBox="0 0 80 22" aria-hidden="true"><path d="M4 16 Q40 4 76 16" fill="none" stroke="#7fbf6a" stroke-width="2.4" stroke-linecap="round"/><g><circle cx="10" cy="13" r="5" fill="#ff9cc0"/><circle cx="22" cy="9.5" r="5.5" fill="#ffd36b"/><circle cx="35" cy="7.5" r="5.5" fill="#c59bff"/><circle cx="48" cy="7.5" r="5.5" fill="#ff9cc0"/><circle cx="60" cy="9.5" r="5.5" fill="#8ed8f8"/><circle cx="71" cy="13" r="5" fill="#ffd36b"/></g><g fill="#fff" opacity="0.9"><circle cx="10" cy="13" r="1.6"/><circle cx="22" cy="9.5" r="1.8"/><circle cx="35" cy="7.5" r="1.8"/><circle cx="48" cy="7.5" r="1.8"/><circle cx="60" cy="9.5" r="1.8"/><circle cx="71" cy="13" r="1.6"/></g></svg>',
};

// The festive day of a date (local day number), or null. "big" days get a greeting and a notification.
function festivalOn(dayNumber) {
  const date = new Date(dayNumber * 86400000 + 12 * 3600000);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const easter = easterDate(year);
  const easterDay = dayNumberOf(year, easter.month, easter.day);
  const xmasEve = dayNumberOf(year, 12, 24);

  if ((month === 12 && day === 31) || (month === 1 && day === 1)) {
    return { id: 'newyear', big: month === 1, hat: null, party: true, decor: 'star', colors: PARTY_COLORS,
      greet: T(`Happy New Year!`, `Feliz Ano Novo!`, `¡Feliz Año Nuevo!`, `Bonne année !`, `Frohes neues Jahr!`, `Buon anno!`) };
  }
  if ((month === 12 && day >= 1) || (month === 1 && day <= 6)) {
    const big = dayNumber === xmasEve || dayNumber === xmasEve + 1;

    return { id: 'xmas', big: dayNumber === xmasEve + 1, hat: 'santa', decor: 'snow', colors: ['#ffffff'],
      greet: big ? T(`Merry Christmas!`, `Feliz Natal!`, `¡Feliz Navidad!`, `Joyeux Noël !`, `Frohe Weihnachten!`, `Buon Natale!`)
        : T(`Happy holidays!`, `Boas festas!`, `¡Felices fiestas!`, `Joyeuses fêtes !`, `Frohe Festtage!`, `Buone feste!`) };
  }
  if (dayNumber >= easterDay - 49 && dayNumber <= easterDay - 47) {
    return { id: 'carnival', big: dayNumber === easterDay - 47, hat: 'mask', party: true, decor: 'star', colors: PARTY_COLORS,
      greet: T(`Happy Carnival!`, `Bom Carnaval!`, `¡Feliz Carnaval!`, `Joyeux carnaval !`, `Fröhlichen Fasching!`, `Buon Carnevale!`) };
  }
  if (dayNumber >= easterDay - 2 && dayNumber <= easterDay + 1) {
    return { id: 'easter', big: dayNumber === easterDay, hat: 'ears', decor: 'egg', colors: ['#ffc2d6', '#bfe3ff', '#c8f0d8', '#ffe39a', '#d9c7ff'],
      greet: T(`Happy Easter!`, `Feliz Páscoa!`, `¡Felices Pascuas!`, `Joyeuses Pâques !`, `Frohe Ostern!`, `Buona Pasqua!`) };
  }
  if (dayNumber === mothersDay(year)) {
    return { id: 'mothers', big: true, hat: 'crown', decor: 'flower', colors: ['#ffb3cf', '#ffd36b', '#c59bff', '#8ed8f8'], mum: true,
      greet: T(`Happy Mother's Day!`, `Feliz Dia da Mãe!`, `¡Feliz Día de la Madre!`, `Bonne fête des mères !`, `Alles Liebe zum Muttertag!`, `Buona festa della mamma!`) };
  }
  if (month === 2 && day === 14) {
    return { id: 'valentine', big: false, hat: null, decor: 'heart', colors: ['#ff6f9c', '#ff9cc0', '#ffc2d6'],
      greet: T(`Lots of love today!`, `Muito amor hoje!`, `¡Mucho amor hoy!`, `Plein d'amour aujourd'hui !`, `Ganz viel Liebe heute!`, `Tanto amore oggi!`) };
  }
  if ((month === 10 && day >= 30) || (month === 11 && day === 1)) {
    return { id: 'halloween', big: month === 10 && day === 31, hat: 'witch', decor: 'bat', colors: ['#6b4a8a'], extra: 'pumpkin',
      greet: T(`Happy Halloween!`, `Feliz Halloween!`, `¡Feliz Halloween!`, `Joyeux Halloween !`, `Fröhliches Halloween!`, `Felice Halloween!`) };
  }
  return null;
}

function festivalToday() {
  return config.setup_done !== 0 ? festivalOn(todayNumber()) : null;
}

function festivalText(fest) {
  const name = config.name;

  if (fest.mum) {
    return {
      title: fest.greet,
      body: T(`Today is all about you. Thank you for every feed, every night and every cuddle. ${name} is so lucky to have you.`, `Hoje o dia é teu. Obrigada por cada mamada, cada noite e cada abraço. Que sorte tem ${config.gender === GENDER_GIRL ? 'a' : 'o'} ${name} em ter-te.`, `Hoy el día es tuyo. Gracias por cada toma, cada noche y cada abrazo. ${name} tiene mucha suerte de tenerte.`, `Aujourd'hui, c'est ta fête. Merci pour chaque tétée, chaque nuit et chaque câlin. ${name} a tellement de chance de t'avoir.`, `Heute ist dein Tag. Danke für jede Mahlzeit, jede Nacht und jede Umarmung. ${name} hat so ein Glück, dich zu haben.`, `Oggi è la tua festa. Grazie per ogni poppata, ogni notte e ogni abbraccio. ${name} è così fortunat${config.gender === GENDER_GIRL ? 'a' : 'o'} ad averti.`),
    };
  }
  return {
    title: fest.greet,
    body: T(`${name} wishes you a day full of cuddles.`, `${config.gender === GENDER_GIRL ? 'A' : 'O'} ${name} deseja-te um dia cheio de miminhos.`, `${name} te desea un día lleno de mimos.`, `${name} te souhaite une journée pleine de câlins.`, `${name} wünscht dir einen Tag voller Kuscheln.`, `${name} ti augura una giornata piena di coccole.`),
  };
}

function festHat(mascotRef, fest) {
  const box = mascotRef.box || mascotRef;

  if (fest.hat !== null && HAT_SVG[fest.hat] && box.querySelector('.fest-hat') === null) {
    box.insertAdjacentHTML('beforeend', HAT_SVG[fest.hat]);
  }
}

function decorPiece(fest, className, x, y, size, extra) {
  const kind = fest.extra && Math.random() < 0.35 ? fest.extra : fest.decor;
  const piece = add(fxEl, el('span', 'decor ' + className));
  const color = fest.colors[Math.floor(Math.random() * fest.colors.length)];

  piece.innerHTML = DECOR_SVG[kind].replace(/COLOR/g, color);
  piece.style.cssText = `left:${x.toFixed(0)}px;top:${y.toFixed(0)}px;width:${size.toFixed(0)}px;height:${size.toFixed(0)}px;` + extra;
  return piece;
}

// Snow, eggs, bats, flowers or hearts drifting down over a box
function decorRain(anchor, fest, count) {
  if (!anchor || !anchor.isConnected || reducedMotion()) {
    return;
  }

  const box = anchor.getBoundingClientRect();

  for (let i = 0; i < count; i++) {
    const delay = Math.random() * 2500;
    const duration = 3200 + Math.random() * 2400;
    const size = 12 + Math.random() * 12;
    const piece = decorPiece(fest, '', box.left + Math.random() * box.width, box.top - 16 - Math.random() * 24, size,
      `--dx:${((Math.random() - 0.5) * 70).toFixed(0)}px;--fall:${(box.height * (0.8 + Math.random() * 0.4)).toFixed(0)}px;`
      + `--rot:${((Math.random() - 0.5) * 300).toFixed(0)}deg;animation-duration:${duration.toFixed(0)}ms;animation-delay:${delay.toFixed(0)}ms`);

    setTimeout(function () {
      piece.remove();
    }, delay + duration + 100);
  }
}

function decorPop(anchor, fest, count) {
  if (!anchor || !anchor.isConnected || reducedMotion()) {
    return;
  }

  const box = anchor.getBoundingClientRect();

  for (let i = 0; i < count; i++) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.6;
    const distance = 50 + Math.random() * 80;
    const duration = 1800 + Math.random() * 900;
    const piece = decorPiece(fest, 'pop', box.left + box.width / 2 - 8, box.top + box.height / 2 - 8, 14 + Math.random() * 10,
      `--tx:${(Math.cos(angle) * distance).toFixed(0)}px;--ty:${(Math.sin(angle) * distance).toFixed(0)}px;`
      + `--dx:${((Math.random() - 0.5) * 40).toFixed(0)}px;--fall:${(80 + Math.random() * 90).toFixed(0)}px;`
      + `--rot:${((Math.random() - 0.5) * 400).toFixed(0)}deg;animation-duration:${duration.toFixed(0)}ms`);

    setTimeout(function () {
      piece.remove();
    }, duration + 100);
  }
}

// The greeting card of a big festive day, once a day on each phone
function festivalAlertCheck(fest) {
  if (fest === null || !fest.big || !babyBorn() || alertBox !== null || loginOpen || currentScreen !== SCREEN_HOME
    || document.visibilityState === 'hidden' || document.querySelector('.mum') !== null) {
    return;
  }

  const key = 'fest-' + todayNumber();

  if (phoneGet('fest') === key) {
    return;
  }
  phoneSet('fest', key);

  const text = festivalText(fest);

  alertShow(MOOD_HAPPY, text.title, text.body, T(`Yay!`, `Viva!`, `¡Bien!`, `Youpi !`, `Juhu!`, `Evviva!`), alertDismiss);
  alertKind = 'party';

  const peek = alertBox.querySelector('.mascot');

  if (peek !== null) {
    festHat(peek, fest);
  }
  alertBox.querySelector('.modal').classList.add('party');
  decorPop(alertBox.querySelector('.modal'), fest, 30);
}

// The next big festive day at PARTY_HOUR, within two months: { at, fest } or null
function festivalNext(now) {
  if (config.setup_done === 0) {
    return null;
  }

  const today = clockDayNumber(now);

  for (let i = 0; i < 64; i++) {
    const fest = festivalOn(today + i);

    if (fest !== null && fest.big) {
      const date = new Date((today + i) * 86400000 + 12 * 3600000);
      const at = Math.floor(new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), PARTY_HOUR, 0, 0).getTime() / 1000);

      if (at > now) {
        return { at: at, fest: fest };
      }
    }
  }
  return null;
}

// ---- Medals: days of life and number of feeds logged

const MEDAL_DAYS = [7, 100, 200, 365, 500, 1000];
const MEDAL_FEEDS = [10, 50, 100, 250, 500];

function medalSvg(text) {
  return '<svg class="medal" viewBox="0 0 92 112" aria-hidden="true">'
    + '<path d="M28 0 L46 34 L64 0 L78 0 L52 44 L40 44 L14 0 Z" fill="#ff7fa5"/><path d="M36 0 L46 20 L56 0 Z" fill="#4fb3f0"/>'
    + '<circle cx="46" cy="72" r="34" fill="#ffc94d" stroke="#e0a520" stroke-width="3"/>'
    + '<circle cx="46" cy="72" r="26" fill="#ffd975" stroke="#f0b93a" stroke-width="2"/>'
    + `<text x="46" y="80" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="600" font-size="${text.length > 3 ? 17 : 22}" fill="#a86a00">${text}</text>`
    + '<path class="shine" d="M26 58 Q34 46 46 44" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg>';
}

// Every medal reached so far, newest last: [{ key, kind, count }]
function medalsReached() {
  const list = [];
  const age = todayNumber() - babyBornDay();

  for (const days of MEDAL_DAYS) {
    if (age >= days) {
      list.push({ key: 'd' + days, kind: 'days', count: days });
    }
  }
  for (const feeds of MEDAL_FEEDS) {
    if (history.length >= feeds) {
      list.push({ key: 'f' + feeds, kind: 'feeds', count: feeds });
    }
  }
  return list;
}

function medalText(medal) {
  const name = config.name;

  if (medal.kind === 'days') {
    return {
      title: T(`${medal.count} days together!`, `${medal.count} dias juntos!`, `¡${medal.count} días juntos!`, `${medal.count} jours ensemble !`, `${medal.count} Tage zusammen!`, `${medal.count} giorni insieme!`),
      body: T(`${name} has been in your arms for ${medal.count} days. What a journey!`, `Há ${medal.count} dias que ${config.gender === GENDER_GIRL ? 'a' : 'o'} ${name} está nos teus braços. Que caminho lindo!`, `${name} lleva ${medal.count} días en tus brazos. ¡Qué camino tan bonito!`, `${name} est dans tes bras depuis ${medal.count} jours. Quel beau chemin !`, `Seit ${medal.count} Tagen liegt ${name} in deinen Armen. Was für ein Weg!`, `Da ${medal.count} giorni ${name} è tra le tue braccia. Che bel cammino!`),
    };
  }
  return {
    title: T(`${medal.count} feeds logged!`, `${medal.count} mamadas registadas!`, `¡${medal.count} tomas registradas!`, `${medal.count} tétées notées !`, `${medal.count} Mahlzeiten eingetragen!`, `${medal.count} poppate registrate!`),
    body: T(`Each one is love, patience and time. You deserve this medal!`, `Cada uma é amor, paciência e tempo. Mereces esta medalha!`, `Cada una es amor, paciencia y tiempo. ¡Te mereces esta medalla!`, `Chacune est amour, patience et temps. Tu mérites cette médaille !`, `Jede ist Liebe, Geduld und Zeit. Diese Medaille hast du verdient!`, `Ognuna è amore, pazienza e tempo. Ti meriti questa medaglia!`),
  };
}

// A new medal, once on each phone; the first time a phone looks, older medals are only recorded
function medalCheck() {
  if (config.setup_done === 0 || alertBox !== null || loginOpen || currentScreen !== SCREEN_HOME
    || document.visibilityState === 'hidden' || document.querySelector('.mum') !== null) {
    return;
  }

  const reached = medalsReached();
  let seen = phoneGet('medals');

  if (!Array.isArray(seen)) {
    phoneSet('medals', reached.map(function (medal) {
      return medal.key;
    }));
    return;
  }

  const fresh = reached.filter(function (medal) {
    return seen.indexOf(medal.key) < 0;
  });

  if (fresh.length === 0) {
    return;
  }
  seen = seen.concat(fresh.map(function (medal) {
    return medal.key;
  }));
  phoneSet('medals', seen);

  const medal = fresh[fresh.length - 1];
  const text = medalText(medal);

  alertShow(MOOD_HAPPY, text.title, text.body, T(`Yay!`, `Viva!`, `¡Bien!`, `Youpi !`, `Juhu!`, `Evviva!`), alertDismiss);
  alertKind = 'party';

  const card = alertBox.querySelector('.modal');

  card.classList.add('party');
  card.insertAdjacentHTML('afterbegin', medalSvg(String(medal.count)));
  if (config.buzzer_on !== 0 && !(config.quiet_night !== 0 && isNight())) {
    buzzerPlay(MELODY_HAPPY);
  }
  confettiPop(card, 50);
}

// ---- Party: every monthly birthday the Home baby wears a party hat, confetti falls, the tap
// animations turn festive, and the app (and the notification bar) says "x months" or "x years"

const PARTY_COLORS = ['#ff6f9c', '#ffc44d', '#4fb3f0', '#7fd99a', '#b07cf0', '#ff9a5c'];
const PARTY_KEY = 'baby-feed-care.party';
// The notification on the day comes at this hour
const PARTY_HOUR = 9;
const PARTY_RAIN_S = 12;

// Whole months on a monthly birthday: the day of the month the baby was born (or the month's last
// day when it is shorter, so a baby born on the 31st also has one in April), otherwise -1
function monthBirthday(parts) {
  const months = (parts.year - config.birth_year) * 12 + (parts.month - config.birth_month);
  const day = Math.min(config.birth_day, clockDaysInMonth(parts.year, parts.month));

  return months > 0 && parts.day === day ? months : -1;
}

function partyMonths() {
  return config.setup_done !== 0 ? monthBirthday(clockSplit(clockNow())) : -1;
}

function partyToday() {
  return partyMonths() > 0;
}

// "Happy birthday!" every 12 months, otherwise the monthly one
function partyText(months) {
  const name = config.name;
  const article = langIsPt() ? (config.gender === GENDER_GIRL ? 'A ' : 'O ') : '';

  if (months % 12 === 0) {
    const years = months / 12;
    const word = wordYear(years);

    return {
      title: T('Happy birthday!', 'Parabéns!', '¡Feliz cumpleaños!', 'Joyeux anniversaire !', 'Alles Gute zum Geburtstag!', 'Buon compleanno!'),
      body: T(`${name} is ${years} ${word} old today!`, `${article}${name} faz hoje ${years} ${word}!`, `¡${name} cumple hoy ${years} ${word}!`, `${name} a ${years} ${word} aujourd'hui !`, `${name} wird heute ${years} ${word} alt!`, `${name} compie oggi ${years} ${word}!`),
    };
  }

  const word = wordMonth(months);

  return {
    title: T('Happy month-birthday!', 'Parabéns pelo mesário!', '¡Feliz cumplemes!', 'Joyeux moisiversaire !', 'Alles Gute zum Monatstag!', 'Buon mesiversario!'),
    body: T(`${name} is ${months} ${word} old today!`, `${article}${name} faz hoje ${months} ${word}!`, `¡${name} cumple hoy ${months} ${word}!`, `${name} a ${months} ${word} aujourd'hui !`, `${name} ist heute ${months} ${word} alt!`, `${name} compie oggi ${months} ${word}!`),
  };
}

// The next monthly birthday at PARTY_HOUR, still to come: { at (epoch s), months } or null
function partyNext(now) {
  if (config.setup_done === 0) {
    return null;
  }

  const start = clockSplit(now);

  for (let i = 0; i < 64; i++) {
    const date = new Date(start.year, start.month - 1, start.day + i, PARTY_HOUR, 0, 0);
    const at = Math.floor(date.getTime() / 1000);

    if (at > now) {
      const months = monthBirthday({ year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() });

      if (months > 0) {
        return { at: at, months: months };
      }
    }
  }
  return null;
}

// A party hat on the baby's head (the same hand-drawn style as the art: soft outline, round shapes)
const PARTY_HAT_SVG = '<svg class="party-hat" viewBox="0 0 40 52" aria-hidden="true">'
  + '<path d="M7 44 L20 7 L33 44 Q20 49 7 44 Z" fill="#ff7fa5" stroke="#c9577c" stroke-width="1.6" stroke-linejoin="round"/>'
  + '<path d="M14.6 23 Q20 25 25.4 23 L27.5 29 Q20 31.6 12.5 29 Z" fill="#ffd36b"/>'
  + '<path d="M10.4 35 Q20 38.4 29.6 35 L31.4 40 Q20 44 8.6 40 Z" fill="#7cc8ff"/>'
  + '<circle cx="17" cy="17" r="1.5" fill="#fff" opacity="0.85"/><circle cx="23.5" cy="33" r="1.4" fill="#fff" opacity="0.8"/>'
  + '<path d="M5 44.5 Q20 51 35 44.5" fill="none" stroke="#ffd36b" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="0.1 4.2"/>'
  + '<circle cx="20" cy="6" r="4.6" fill="#ffd36b" stroke="#e0a520" stroke-width="1.2"/>'
  + '<circle cx="18.4" cy="4.6" r="1.4" fill="#fff" opacity="0.8"/></svg>';

function partyHat(mascotRef) {
  const box = mascotRef.box || mascotRef;

  if (box.querySelector('.party-hat') === null) {
    box.insertAdjacentHTML('beforeend', PARTY_HAT_SVG);
  }
}

// Little flags across the top of the Home ring card
function partyBunting(parent) {
  const flags = [];

  for (let i = 0; i < 9; i++) {
    const x = 6 + i * 11;
    const y = 3 + Math.sin((i / 8) * Math.PI) * 6;

    flags.push(`<path class="flag" style="animation-delay:${(i * 0.18).toFixed(2)}s" d="M${x - 4} ${y.toFixed(1)} L${x + 4} ${y.toFixed(1)} L${x} ${(y + 10).toFixed(1)} Z" fill="${PARTY_COLORS[i % PARTY_COLORS.length]}"/>`);
  }

  const box = add(parent, el('div', 'bunting'));

  box.innerHTML = '<svg viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">'
    + '<path d="M0 2 Q50 16 100 2" fill="none" stroke="rgba(150, 110, 130, 0.45)" stroke-width="0.8"/>' + flags.join('') + '</svg>';
}

function confettiPiece(className, x, y, extra) {
  const piece = add(fxEl, el('span', 'confetti ' + className));
  const round = Math.random() < 0.3;
  const width = round ? 7 : 5 + Math.random() * 4;
  const height = round ? width : 8 + Math.random() * 6;

  if (round) {
    piece.classList.add('round');
  }
  piece.style.cssText = `left:${x.toFixed(0)}px;top:${y.toFixed(0)}px;width:${width.toFixed(0)}px;height:${height.toFixed(0)}px;`
    + `background:${PARTY_COLORS[Math.floor(Math.random() * PARTY_COLORS.length)]};`
    + `--rot:${((Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 540)).toFixed(0)}deg;` + extra;
  return piece;
}

// Confetti falling over a box, from just above it
function confettiRain(anchor, count) {
  if (!anchor || !anchor.isConnected || reducedMotion()) {
    return;
  }

  const box = anchor.getBoundingClientRect();

  for (let i = 0; i < count; i++) {
    const delay = Math.random() * 1400;
    const duration = 2200 + Math.random() * 1400;
    const piece = confettiPiece('', box.left + Math.random() * box.width, box.top - 10 - Math.random() * 30,
      `--dx:${((Math.random() - 0.5) * 80).toFixed(0)}px;--fall:${(box.height * (0.7 + Math.random() * 0.5)).toFixed(0)}px;`
      + `animation-duration:${duration.toFixed(0)}ms;animation-delay:${delay.toFixed(0)}ms`);

    setTimeout(function () {
      piece.remove();
    }, delay + duration + 100);
  }
}

// A party popper: confetti shoots out of the middle of a box, then flutters down
function confettiPop(anchor, count) {
  if (!anchor || !anchor.isConnected || reducedMotion()) {
    return;
  }

  const box = anchor.getBoundingClientRect();
  const cx = box.left + box.width / 2;
  const cy = box.top + box.height / 2;

  for (let i = 0; i < count; i++) {
    // Mostly upwards, like a popper
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.5;
    const distance = 60 + Math.random() * 90;
    const delay = Math.random() * 150;
    const duration = 1800 + Math.random() * 900;
    const piece = confettiPiece('pop', cx, cy,
      `--tx:${(Math.cos(angle) * distance).toFixed(0)}px;--ty:${(Math.sin(angle) * distance).toFixed(0)}px;`
      + `--dx:${((Math.random() - 0.5) * 50).toFixed(0)}px;--fall:${(90 + Math.random() * 110).toFixed(0)}px;`
      + `animation-duration:${duration.toFixed(0)}ms;animation-delay:${delay.toFixed(0)}ms`);

    setTimeout(function () {
      piece.remove();
    }, delay + duration + 100);
  }
}

// Balloons rising from the baby, swaying (the festive soap bubbles)
function partyBalloons(anchor) {
  if (!anchor || !anchor.isConnected || reducedMotion()) {
    return;
  }

  const box = anchor.getBoundingClientRect();

  for (let i = 0; i < 6; i++) {
    const balloon = add(fxEl, el('span', 'balloon'));
    const scale = 0.8 + Math.random() * 0.45;
    const x = box.left + box.width * (0.12 + Math.random() * 0.76) - 12;
    const y = box.top + box.height * (0.4 + Math.random() * 0.3);
    const delay = Math.random() * 700;
    const duration = 2600 + Math.random() * 1200;

    balloon.style.cssText = `left:${x.toFixed(0)}px;top:${y.toFixed(0)}px;width:${(24 * scale).toFixed(0)}px;height:${(30 * scale).toFixed(0)}px;`
      + `--c:${PARTY_COLORS[i % PARTY_COLORS.length]};--dx:${((Math.random() - 0.5) * 70).toFixed(0)}px;--rise:${(170 + Math.random() * 110).toFixed(0)}px;`
      + `animation-duration:${duration.toFixed(0)}ms;animation-delay:${delay.toFixed(0)}ms`;
    setTimeout(function () {
      balloon.remove();
    }, delay + duration + 100);
  }
}

// Once a day on each phone, when Home opens: the "x months" / "x years" card with confetti
function partyAlertCheck(months) {
  if (months <= 0 || alertBox !== null || loginOpen || currentScreen !== SCREEN_HOME || document.visibilityState === 'hidden'
    || document.querySelector('.mum') !== null) {
    return;
  }

  const today = String(todayNumber());

  if (storageGet(PARTY_KEY) === today) {
    return;
  }
  storageSet(PARTY_KEY, today);

  const text = partyText(months);

  alertShow(MOOD_HAPPY, text.title, text.body, T('Yay!', 'Viva!', '¡Bien!', 'Youpi !', 'Juhu!', 'Evviva!'), partyAlertCloseCb);
  alertKind = 'party';

  const peek = alertBox.querySelector('.mascot');

  if (peek !== null) {
    partyHat(peek);
  }
  alertBox.querySelector('.modal').classList.add('party');
  if (!(config.quiet_night !== 0 && isNight())) {
    happySound();
  }
  confettiPop(alertBox.querySelector('.modal'), 60);
}

function partyAlertCloseCb() {
  const refs = homeRefs;

  alertDismiss();
  if (refs !== null && refs.center.isConnected) {
    confettiPop(refs.center, 40);
  }
}

function sideName(side) {
  if (side === SIDE_LEFT) {
    return T('Left', 'Esquerda', 'Izquierdo', 'Gauche', 'Links', 'Sinistro');
  }
  if (side === SIDE_RIGHT) {
    return T('Right', 'Direita', 'Derecho', 'Droit', 'Rechts', 'Destro');
  }
  return '-';
}

function songName(song) {
  return TL(...SONG_NAMES)[Math.min(song, SONG_NAMES[0].length - 1)];
}

const SONG_NAMES = [
  ['Twinkle Twinkle', 'Brahms', 'Frère Jacques', 'Little Lamb'],
  ['Brilha brilha', 'Brahms', 'Frei João', 'Cordeirinho'],
  ['Estrellita', 'Brahms', 'Fray Santiago', 'Corderito'],
  ['Petite étoile', 'Brahms', 'Frère Jacques', 'Petit agneau'],
  ['Funkel, funkel', 'Brahms', 'Bruder Jakob', 'Lämmchen'],
  ['Stellina', 'Brahms', 'Fra Martino', 'Agnellino'],
];

// ---------------------------------------------------------------- Theme and brightness

// auto_night: 0 off, 1 by the start and end hours, 2 always; at = epoch seconds (default: now)
function isNight(at) {
  if (config.setup_done === 0 || config.auto_night === 0) {
    return false;
  }
  if (config.auto_night === NIGHT_ALWAYS) {
    return true;
  }

  const now = clockSplit(at || clockNow());
  const start = config.night_start;
  const end = config.night_end;

  if (start === end) {
    return false;
  }
  if (start < end) {
    return now.hour >= start && now.hour < end;
  }
  return now.hour >= start || now.hour < end;
}

// lv_color_mix(a, b, mix): mix/255 of a plus the rest of b
function colorMix(a, b, mix) {
  const ca = parseInt(a.slice(1), 16);
  const cb = parseInt(b.slice(1), 16);
  let out = '#';

  for (let shift = 16; shift >= 0; shift -= 8) {
    const value = Math.round((((ca >> shift) & 0xff) * mix + ((cb >> shift) & 0xff) * (255 - mix)) / 255);

    out += (value < 16 ? '0' : '') + value.toString(16);
  }
  return out;
}

function themeIndex() {
  const index = config.theme;

  if (index > THEME_AUTO && index < THEME_COUNT) {
    return index;
  }
  return config.gender === GENDER_GIRL ? THEME_PINK : THEME_BLUE;
}

function applyTheme() {
  const theme = THEMES[themeIndex()];
  const root = document.documentElement.style;
  let pal = null;

  document.documentElement.lang = ['en-GB', 'pt-PT', 'es-ES', 'fr-FR', 'de-DE', 'it-IT'][langCurrent()] || 'pt-PT';
  nightNow = isNight();
  if (nightNow) {
    const bg = '#1C1930';
    const cardColor = '#2E2947';

    pal = {
      bg: bg, card: cardColor, lip: '#252040', primary: colorMix(theme.primary, bg, 215), soft: colorMix(theme.primary, cardColor, 64),
      accent: '#F2C879', text: '#F3ECF7', muted: '#A79DB8', onPrimary: bg,
    };
  } else {
    pal = {
      bg: theme.bg, card: '#FFFFFF', lip: theme.lip, primary: theme.primary, soft: theme.soft,
      accent: '#FFC44D', text: theme.text, muted: theme.muted, onPrimary: '#FFFFFF',
    };
  }

  root.setProperty('--bg', pal.bg);
  root.setProperty('--card', pal.card);
  root.setProperty('--lip', pal.lip);
  root.setProperty('--primary', pal.primary);
  root.setProperty('--soft', pal.soft);
  root.setProperty('--accent', pal.accent);
  root.setProperty('--on-accent', '#5A4014');
  root.setProperty('--text', pal.text);
  root.setProperty('--muted', pal.muted);
  root.setProperty('--on-primary', pal.onPrimary);
  // Milk in the feeding ring: cream on the white card, a faint glow at night
  root.setProperty('--milk', nightNow ? 'rgba(255, 244, 222, 0.13)' : 'rgba(255, 207, 140, 0.32)');
  root.setProperty('color-scheme', nightNow ? 'dark' : 'light');
  root.backgroundColor = pal.bg;
  // Colours the Android address bar and the iOS 15+ Safari toolbar
  document.querySelector('meta[name="theme-color"]').setAttribute('content', pal.bg);
}

// Dims the page with a black layer to imitate the backlight level
function backlightSet(percent) {
  if (percent <= 0) {
    dimEl.style.opacity = '1';
    return;
  }
  dimEl.style.opacity = String(((100 - Math.min(percent, 100)) / 100) * 0.9);
}

function applyBrightness() {
  let level = config.brightness;

  if (isNight()) {
    level = Math.min(level, config.night_brightness);
  }
  backlightSet(level);
}

function refreshNight(screen) {
  applyBrightness();
  if (isNight() !== nightNow) {
    applyTheme();
    go(screen);
  }
}

// ---------------------------------------------------------------- Activity, sleep and wake

function triggerActivity() {
  lastActivity = Date.now();
}

function inactiveMs() {
  return Date.now() - lastActivity;
}

function keepAwake(keep) {
  keepAwakeFlag = keep;
  triggerActivity();
  updateWakeLock();
}

// The phone must not lock or dim while: the wizard or the night light is open, the option is on,
// a feed is running, or the app's own screen sleep is in use (then the app itself goes dark after
// "Screen sleeps after", with the bedside clock at night, instead of the phone locking).
function wantAwake() {
  if (keepAwakeFlag || config.keep_on !== 0 || feedActive()) {
    return true;
  }
  return config.setup_done !== 0 && config.sleep_s > 0 && !loginOpen;
}

function updateWakeLock() {
  if (wantAwake()) {
    if (!wakeHeld()) {
      requestWakeLock();
    }
  } else {
    releaseWakeLock();
  }
  paintWake();
}

/*
 * Keeping the screen on, the same way as the Dashboard app, which works on iPhone and Android:
 * the Screen Wake Lock API on secure pages; otherwise, or when it is refused (no touch yet, an
 * iPhone Home Screen app before iOS 18.4), a tiny video with a silent sound track playing behind
 * the page. Safari ignores muted and looping videos for this, and Chrome only counts videos that
 * are on screen: so it is not muted, it covers the whole page (invisible, behind everything) and
 * it jumps back before its end instead of `loop`. Both need the page in front, and the video
 * needs a touch first: every touch tries again until one holds (touchEndCb, keyDownCb).
 */
let wakeBusy = false;
let awakeVideo = null;
const AWAKE_MP4 = 'AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAXBbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAfQAAAPoAAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAAAlt0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAPoAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAEAAAABAAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAD6AAAAAAAABAAAAAAHTbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAABAAAAAgABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABfm1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAT5zdGJsAAAAunN0c2QAAAAAAAAAAQAAAKphdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAEAAQABIAAAASAAAAAAAAAABFExhdmM2My4xLjEwMiBsaWJ4MjY0AAAAAAAAAAAAAAAAGP//AAAAMGF2Y0MBQsAe/+EAF2dCwB7ZBCbARAAAAwAEAAADAAg8WLkgAQAGaMuAZRMgAAAAEHBhc3AAAAABAAAAAQAAABRidHJ0AAAAAAAACnQAAAAAAAAAGHN0dHMAAAAAAAAAAQAAAAIAAEAAAAAAFHN0c3MAAAAAAAAAAQAAAAEAAAAcc3RzYwAAAAAAAAABAAAAAQAAAAEAAAABAAAAHHN0c3oAAAAAAAAAAAAAAAIAAAKSAAAACwAAABhzdGNvAAAAAAAAAAIAAAYEAAAItgAAApF0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAACAAAAAAAAPoAAAAAAAAAAAAAAAAEBAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAD6AAAAEAAABAAAAAAIJbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAAAfQAAAQoBVxAAAAAAALWhkbHIAAAAAAAAAAHNvdW4AAAAAAAAAAAAAAABTb3VuZEhhbmRsZXIAAAABtG1pbmYAAAAQc21oZAAAAAAAAAAAAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAAAAABAAABeHN0YmwAAAB+c3RzZAAAAAAAAAABAAAAbm1wNGEAAAAAAAAAAQAAAAAAAAAAAAEAEAAAAAAfQAAAAAAANmVzZHMAAAAAA4CAgCUAAgAEgICAF0AVAAAAAAAfQAAAATgFgICABRWIVuUABoCAgAECAAAAFGJ0cnQAAAAAAAAfQAAAATgAAAAgc3R0cwAAAAAAAAACAAAAEAAABAAAAAABAAACgAAAAChzdHNjAAAAAAAAAAIAAAABAAAAAQAAAAEAAAACAAAACAAAAAEAAABYc3RzegAAAAAAAAAAAAAAEQAAABMAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAAHHN0Y28AAAAAAAAAAwAABfEAAAiWAAAIwQAAABpzZ3BkAQAAAHJvbGwAAAACAAAAAf//AAAAHHNiZ3AAAAAAcm9sbAAAAAEAAAARAAAAAQAAAGF1ZHRhAAAAWW1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAG1kaXJhcHBsAAAAAAAAAAAAAAAALGlsc3QAAAAkqXRvbwAAABxkYXRhAAAAAQAAAABMYXZmNjMuMS4xMDIAAAAIZnJlZQAAAvhtZGF03ABMYXZjNjMuMS4xMDIAAjBADgAAAnIGBf//btxF6b3m2Ui3lizYINkj7u94MjY0IC0gY29yZSAxNjUgcjMyMjMgMDQ4MGNiMCAtIEguMjY0L01QRUctNCBBVkMgY29kZWMgLSBDb3B5bGVmdCAyMDAzLTIwMjUgLSBodHRwOi8vd3d3LnZpZGVvbGFuLm9yZy94MjY0Lmh0bWwgLSBvcHRpb25zOiBjYWJhYz0wIHJlZj0zIGRlYmxvY2s9MTotMzotMyBhbmFseXNlPTB4MToweDExMSBtZT1oZXggc3VibWU9NyBwc3k9MSBwc3lfcmQ9Mi4wMDowLjcwIG1peGVkX3JlZj0xIG1lX3JhbmdlPTE2IGNocm9tYV9tZT0xIHRyZWxsaXM9MSA4eDhkY3Q9MCBjcW09MCBkZWFkem9uZT0yMSwxMSBmYXN0X3Bza2lwPTEgY2hyb21hX3FwX29mZnNldD0tNCB0aHJlYWRzPTIgbG9va2FoZWFkX3RocmVhZHM9MSBzbGljZWRfdGhyZWFkcz0wIG5yPTAgZGVjaW1hdGU9MSBpbnRlcmxhY2VkPTAgYmx1cmF5X2NvbXBhdD0wIGNvbnN0cmFpbmVkX2ludHJhPTAgYmZyYW1lcz0wIHdlaWdodHA9MCBrZXlpbnQ9MjUwIGtleWludF9taW49MSBzY2VuZWN1dD00MCBpbnRyYV9yZWZyZXNoPTAgcmNfbG9va2FoZWFkPTQwIHJjPWNyZiBtYnRyZWU9MSBjcmY9NTEuMCBxY29tcD0wLjYwIHFwbWluPTAgcXBtYXg9NjkgcXBzdGVwPTQgaXBfcmF0aW89MS40MCBhcT0xOjEuMjAAgAAAABhliIQGc5yYoAAh5ycnJ1111111111114ABGCAHARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwAAAAdBmjgMZzhGARggBwEYIAcBGCAHARggBwEYIAcBGCAHARggBwEYIAc=';

function requestWakeLock() {
  if (document.hidden || wakeBusy || wakeLock !== null) {
    return;
  }
  if (navigator.wakeLock && window.isSecureContext) {
    wakeBusy = true;
    navigator.wakeLock.request('screen').then(function (lock) {
      wakeBusy = false;
      wakeLock = lock;
      lock.addEventListener('release', wakeLockReleasedCb);
      awakeVideoStop();
      if (!wantAwake()) {
        releaseWakeLock();
      }
      paintWake();
    }, function () {
      wakeBusy = false;
      awakeVideoStart();
    });
    return;
  }
  awakeVideoStart();
}

function awakeVideoStart() {
  // The microphone is listening: the video (with its sound track) would take the audio from it
  if (voiceRecognizer !== null) {
    return;
  }
  if (awakeVideo === null) {
    const bin = atob(AWAKE_MP4);
    const bytes = new Uint8Array(bin.length);

    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    awakeVideo = el('video', 'awake-video');
    awakeVideo.setAttribute('playsinline', '');
    awakeVideo.setAttribute('aria-hidden', 'true');
    awakeVideo.playsInline = true;
    awakeVideo.src = URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' }));
    awakeVideo.addEventListener('timeupdate', awakeVideoTimeCb);
    awakeVideo.addEventListener('ended', awakeVideoEndedCb);
    awakeVideo.addEventListener('playing', paintWake);
    awakeVideo.addEventListener('pause', paintWake);
    document.body.appendChild(awakeVideo);
  }
  if (awakeVideo.paused) {
    const result = awakeVideo.play();

    if (result && result.catch) {
      // Refused until the next touch
      result.catch(noop);
    }
  }
}

// Jump back before the end, so the video never stops (a `loop` video does not count on Safari)
function awakeVideoTimeCb() {
  if (awakeVideo.currentTime > 1) {
    awakeVideo.currentTime = Math.random() * 0.5;
  }
}

function awakeVideoEndedCb() {
  awakeVideo.currentTime = 0;
  awakeVideo.play().catch(noop);
}

function awakeVideoStop() {
  if (awakeVideo !== null && !awakeVideo.paused) {
    awakeVideo.pause();
  }
}

function wakeHeld() {
  return wakeLock !== null || (awakeVideo !== null && !awakeVideo.paused);
}

function wakeLockReleasedCb() {
  wakeLock = null;
  paintWake();
}

function releaseWakeLock() {
  if (wakeLock !== null) {
    wakeLock.release().catch(noop);
    wakeLock = null;
  }
  awakeVideoStop();
  paintWake();
}

// The state under "Keep the screen on", in Settings
function wakeText() {
  if (!wantAwake()) {
    return '';
  }
  if (wakeHeld()) {
    return T('The screen stays on.', 'O ecrã fica ligado.', 'La pantalla queda encendida.', 'L\'écran reste allumé.', 'Der Bildschirm bleibt an.', 'Lo schermo resta acceso.');
  }
  return T('Tap the screen once to turn it on.', 'Toca uma vez no ecrã para ativar.', 'Toca la pantalla una vez para activarlo.', 'Touchez l\'écran une fois pour l\'activer.', 'Tippe einmal auf den Bildschirm, um es zu aktivieren.', 'Tocca lo schermo una volta per attivarlo.');
}

function paintWake() {
  const target = document.getElementById('awake-state');

  if (target !== null) {
    target.textContent = wakeText();
  }
}

function bedsideUpdate() {
  if (!bedsideOn) {
    return;
  }

  const now = clockSplit(clockNow());
  const remaining = feedSecondsToNext();

  bedsideTime.textContent = formatClock(now.hour, now.minute);
  bedsideTime.classList.toggle('h12', Boolean(config && config.clock_12h));
  if (feedActive()) {
    bedsideNext.textContent = T('Feeding', 'A mamar', 'Tomando el pecho', 'Tétée en cours', 'Wird gestillt', 'In allattamento');
  } else if (state.last_feed_end === 0) {
    bedsideNext.textContent = '';
  } else if (remaining > 0) {
    const text = clockFormatDuration(remaining);

    bedsideNext.textContent = T(`Next feed or bottle in ${text}`, `Próxima mamada ou biberão em ${text}`, `Próxima toma o biberón en ${text}`, `Prochaine tétée ou biberon dans ${text}`, `Nächstes Stillen oder Fläschchen in ${text}`, `Prossima poppata o biberon tra ${text}`);
  } else {
    bedsideNext.textContent = T('Ready to feed', 'Pode mamar', 'Puede mamar', 'Peut téter', 'Kann gestillt werden', 'Può poppare');
  }
}

// The clock while the app sleeps: moon and purple at night, cloud and white by day
function bedsideShow(day) {
  sleepEl.textContent = '';
  sleepEl.classList.toggle('day', Boolean(day));
  bedsideOn = true;
  const moon = image(sleepEl, day ? 'art_cloud' : 'art_moon', 'art moon');

  moon.style.opacity = day ? '0.85' : '0.75';
  for (const [x, y, delay] of [[31, 14, 0], [66, 22, 0.6], [19, 72, 1.1], [80, 67, 0.3]]) {
    const sparkle = maskIcon(sleepEl, 'art_sparkle', 'bedside-sparkle twinkle');

    sparkle.style.left = x + '%';
    sparkle.style.top = y + '%';
    sparkle.style.animationDelay = delay + 's';
  }
  bedsideTime = label(sleepEl, 'bedside-time', '');
  bedsideNext = label(sleepEl, 'bedside-next', '');
  bedsideUpdate();
}

function sleepNow() {
  asleep = true;
  sleepEl.textContent = '';
  sleepEl.classList.remove('awake');
  sleepEl.classList.add('on');
  if (config.bedside_clock !== 0) {
    const night = isNight();

    bedsideShow(!night);
    backlightSet(night ? BEDSIDE_BRIGHTNESS : DAY_CLOCK_BRIGHTNESS);
    return;
  }
  sleepEl.classList.remove('day');
  backlightSet(0);
}

function wake(fromTouch) {
  triggerActivity();
  if (!asleep) {
    return;
  }

  asleep = false;
  bedsideOn = false;
  applyBrightness();
  if (fromTouch) {
    sleepEl.classList.add('awake');
    setTimeout(sleepRelease, 1500);
    return;
  }
  sleepEl.classList.remove('on');
  sleepEl.textContent = '';
}

// The touch that wakes the screen is swallowed: the layer stays until the finger is released
function sleepRelease() {
  if (!asleep) {
    sleepEl.classList.remove('on');
    sleepEl.classList.remove('awake');
    sleepEl.textContent = '';
  }
}

function sleepTimerCb() {
  const timeout = config.sleep_s;

  // Never while listening for a voice command (the panel is up)
  if (asleep || keepAwakeFlag || config.keep_on !== 0 || timeout === 0 || feedActive() || voiceRecognizer !== null) {
    return;
  }
  if (inactiveMs() > timeout * 1000) {
    sleepNow();
  }
}

// ---------------------------------------------------------------- Alerts and modals

let alertBox = null;
let alertKind = '';

function alertClose() {
  if (alertBox !== null) {
    alertBox.remove();
    alertBox = null;
    setTimeout(micFloatSync, 0);
  }
  alertKind = '';
}

// A dimmed layer with one card in the middle (ui_modal)
function modal(extraClass) {
  alertClose();
  alertBox = add(topEl, el('div', 'overlay'));
  // Covered: the microphone comes above the window
  setTimeout(micFloatSync, 0);

  const wrap = pop(add(alertBox, el('div', 'modal-wrap ' + (extraClass || ''))), 0);

  alertKind = 'other';
  return add(wrap, el('div', 'card modal'));
}

function alertDismiss() {
  buzzerStop();
  alertClose();
}

// The baby's face peeks out above the card (ui_alert)
function alertShow(mood, title, text, primary, primaryCb, secondary, secondaryCb) {
  const card = modal('alert');

  mascot(card.parentNode, mood, 'peek');
  label(card, 'title center', title);
  label(card, 'body muted center', text);

  const row = add(card, el('div', 'modal-buttons'));

  if (secondary !== undefined && secondary !== null) {
    button(row, 'soft', secondary, secondaryCb || alertDismiss);
  }
  button(row, 'primary', primary, primaryCb || alertDismiss);
}

function vibrate() {
  // Chrome only lets a page vibrate after the user has touched it once
  const touched = !navigator.userActivation || navigator.userActivation.hasBeenActive;

  if (navigator.vibrate && touched && !(config.quiet_night !== 0 && isNight())) {
    try {
      navigator.vibrate([200, 100, 200]);
    } catch (error) {
      // Some browsers block vibration until the page was touched
    }
  }
}

function feedDueSnoozeCb() {
  buzzerStop();
  alertClose();
  feedSnooze(FEED_SNOOZE_S);
}

function swapDueCb() {
  buzzerStop();
  alertClose();
  feedSwap();
  refresh();
  if (currentScreen === SCREEN_SESSION && sessionRefs !== null) {
    heartShower(sessionRefs.ringBox, 20);
  }
}

function handleEvent(event) {
  if (event === '' || config.setup_done === 0 || loginOpen || (event === 'feed' && !babyBorn())) {
    return;
  }

  const sound = config.buzzer_on !== 0 && !(isNight() && config.quiet_night !== 0);

  wake();
  vibrate();
  // The same alert may also be on the notification bar (sent by the server): the app shows it now
  pushCloseShown();
  if (event === 'swap') {
    if (sound) {
      buzzerPlay(MELODY_SWAP);
    }

    const text = swapAlertText();

    alertShow(MOOD_HAPPY, text.title, text.body, T('Switch', 'Trocar', 'Cambiar', 'Changer', 'Wechseln', 'Cambia'), swapDueCb, T('Later', 'Depois', 'Después', 'Plus tard', 'Später', 'Dopo'), null);
    alertKind = 'swap';
    return;
  }

  if (sound) {
    buzzerPlay(MELODY_FEED);
  }

  const text = feedAlertText();

  alertShow(MOOD_HUNGRY, text.title, text.body, T('OK', 'OK', 'OK', 'OK', 'OK', 'OK'), alertDismiss, T('15 more min', 'Mais 15 min', '15 min más', 'Encore 15 min', 'Noch 15 Min.', 'Altri 15 min'), feedDueSnoozeCb);
  alertKind = 'feed';
}

// "Time to switch!": the in-app alert and the notification say the same
function swapAlertText() {
  const next = feedCurrentSide() === SIDE_LEFT ? SIDE_RIGHT : SIDE_LEFT;
  const sideWord = next === SIDE_LEFT ? T('left', 'esquerda', 'izquierdo', 'gauche', 'linken', 'sinistro') : T('right', 'direita', 'derecho', 'droit', 'rechten', 'destro');
  const minutes = config.swap_min;

  return {
    title: T('Time to switch!', 'Hora de trocar!', '¡Hora de cambiar!', 'Il est temps de changer !', 'Zeit zum Wechseln!', 'Ora di cambiare!'),
    body: T(`${minutes} min have passed. You can move to the ${sideWord} breast.`, `Já passaram ${minutes} min. Podes passar para a mama ${sideWord}.`, `Han pasado ${minutes} min. Puedes pasar al pecho ${sideWord}.`, `${minutes} min écoulées. Vous pouvez passer au sein ${sideWord}.`, `${minutes} Min. vorbei. Du kannst zur ${sideWord} Seite wechseln.`, `Sono passati ${minutes} min. Puoi passare al seno ${sideWord}.`),
  };
}

function feedAlertText() {
  // Portuguese puts a gendered article before the name
  const article = langIsPt() ? (config.gender === GENDER_GIRL ? 'a ' : 'o ') : '';
  const suggested = feedSuggestedSide() === SIDE_LEFT;
  const sideWord = suggested ? T('left', 'esquerda', 'izquierdo', 'gauche', 'linke', 'sinistro') : T('right', 'direita', 'derecho', 'droit', 'rechte', 'destro');
  const name = config.name;
  const diaperNote = config.diaper_hours === -1
    ? ' ' + T('Check the diaper before feeding.', 'Verifica a fralda antes da alimentação.', 'Revisa el pañal antes de la toma.', 'Vérifiez la couche avant la tétée.', 'Prüfe die Windel vor dem Füttern.', 'Controlla il pannolino prima della poppata.')
    : '';

  return {
    title: T('Milk time', 'Hora do Leite', 'Hora de la leche', 'Heure du lait', 'Milchzeit', 'Ora del latte'),
    body: T(`It's milk time for ${name}. Suggestion: ${sideWord} breast or bottle.`, `Está na Hora do Leite para ${article}${name}. Sugestão: mama ${sideWord} ou biberão.`, `Es la hora de la leche para ${name}. Sugerencia: pecho ${sideWord} o biberón.`, `C'est l'heure du lait pour ${name}. Suggestion : sein ${sideWord} ou biberon.`, `Es ist Milchzeit für ${name}. Vorschlag: ${sideWord} Seite oder Fläschchen.`, `È l'ora del latte per ${name}. Consiglio: seno ${sideWord} o biberon.`) + diaperNote,
  };
}

function clickSound() {
  if (config.buzzer_on !== 0 && config.click_sound !== 0 && !buzzerIsPlaying()) {
    buzzerPlay(MELODY_CLICK);
  }
}

// ---------------------------------------------------------------- Actions (app.c)

function happySound() {
  if (config.buzzer_on !== 0) {
    buzzerPlay(MELODY_HAPPY);
  }
}

function todayNumber() {
  return clockDayNumber(clockNow());
}

// Today's daily totals: breastfeeds (left/right), bottles, feeding time, naps, sleep, and diapers
function appToday() {
  const day = todayNumber();
  const counters = storeDayFind(day);
  const today = { feeds: 0, breastFeeds: 0, leftFeeds: 0, rightFeeds: 0, bottles: 0, bottleMl: 0, feedSeconds: 0, naps: 0, sleepSeconds: 0, wet: 0, dirty: 0 };

  for (const record of history) {
    if (clockDayNumber(record.start) === day) {
      today.breastFeeds++;
      if (record.left > 0) {
        today.leftFeeds++;
      }
      if (record.right > 0) {
        today.rightFeeds++;
      }
      today.feeds++;
      today.feedSeconds += record.left + record.right;
    }
  }
  for (const record of moreList('bottles')) {
    if (clockDayNumber(record.start) === day) {
      today.bottles++;
      today.feeds++;
      today.bottleMl += record.ml || 0;
    }
  }
  for (const record of naps) {
    if (clockDayNumber(record.start) === day) {
      today.naps++;
      today.sleepSeconds += record.seconds;
    }
  }
  if (counters !== null) {
    today.wet = counters.wet;
    today.dirty = counters.dirty;
  }
  return today;
}

const SERIES_FEEDS = 0;
const SERIES_SLEEP = 1;
const SERIES_DIAPERS = 2;
const SERIES_MOOD = 3;

function appSeriesValue(series, day) {
  let value = 0;

  if (series === SERIES_FEEDS) {
    for (const record of history) {
      if (clockDayNumber(record.start) === day) {
        value++;
      }
    }
    for (const record of moreList('bottles')) {
      if (clockDayNumber(record.start) === day) {
        value++;
      }
    }
  } else if (series === SERIES_SLEEP) {
    for (const record of naps) {
      if (clockDayNumber(record.start) === day) {
        value += Math.floor(record.seconds / 60);
      }
    }
  } else if (series === SERIES_MOOD) {
    for (const record of moreList('mood')) {
      if (clockDayNumber(record.start) === day) {
        value++;
      }
    }
  } else {
    const counters = storeDayFind(day);

    if (counters !== null) {
      value = counters.wet + counters.dirty;
    }
  }
  return value;
}

// Left and right time over the last seven days
function appBalance() {
  const today = todayNumber();
  const balance = { left: 0, right: 0 };

  for (const record of history) {
    if (today - clockDayNumber(record.start) < WEEK_DAYS) {
      balance.left += record.left;
      balance.right += record.right;
    }
  }
  return balance;
}

function appFeedStart(side) {
  triggerActivity();
  buzzerStop();
  alertClose();
  if (!feedActive()) {
    happySound();
    feedStart(side);
  } else if (feedCurrentSide() !== side) {
    feedSwap();
  }
  go(SCREEN_SESSION);
}

function appFeedFinish() {
  if (!feedActive()) {
    return;
  }

  const before = history.length > 0 ? history[0].id : '';

  buzzerStop();
  alertClose();
  happySound();
  feedFinish();
  go(SCREEN_HOME);
  // A real feed was logged: a little summary, and time to burp
  if (history.length > 0 && history[0].id !== before) {
    feedDoneShow(history[0]);
  }
}

function feedDoneShow(record) {
  const panel = modal('alert feed-done');
  const face = mascot(panel.parentNode, MOOD_HAPPY, 'peek');
  const total = record.left + record.right;

  label(panel, 'title center', T(`Lovely feed!`, `Boa mamada!`, `¡Buena toma!`, `Belle tétée !`, `Schön gestillt!`, `Bella poppata!`));
  label(panel, 'done-line center', clockFormatDuration(total));

  const sides = add(panel, el('div', 'done-sides small muted'));

  add(sides, el('span', '', `${sideName(SIDE_LEFT)} ${Math.round(record.left / 60)} min`));
  add(sides, el('span', '', `${sideName(SIDE_RIGHT)} ${Math.round(record.right / 60)} min`));
  label(panel, 'small burp-tip center', T(`Burp time: hold the baby upright on your shoulder and pat the back gently.`, `Hora do arroto: põe o bebé ao ombro, direitinho, e dá palmadinhas suaves nas costas.`, `Hora del eructo: pon al bebé erguido en tu hombro y dale palmaditas suaves en la espalda.`, `C'est l'heure du rot : tiens bébé droit contre ton épaule et tapote doucement son dos.`, `Bäuerchen-Zeit: Halte das Baby aufrecht an der Schulter und klopfe sanft auf den Rücken.`, `Ora del ruttino: tieni il bambino dritto sulla spalla e dagli dei colpetti leggeri sulla schiena.`));

  const row = add(panel, el('div', 'modal-buttons'));

  button(row, 'soft', T(`Close`, `Fechar`, `Cerrar`, `Fermer`, `Schließen`, `Chiudi`), alertDismiss);
  button(row, 'primary', T(`Burped!`, `Arrotou!`, `¡Eructó!`, `Il a fait son rot !`, `Bäuerchen gemacht!`, `Ha fatto il ruttino!`), function () {
    const index = history.findIndex(function (item) {
      return item.id === record.id;
    });

    if (index >= 0) {
      history[index].burp = 1;
      history[index].mt = Date.now();
      persist();
    }
    soapBubbles(face.box);
    heartShower(face.box, 10);
    setTimeout(alertDismiss, 900);
  });
  alertKind = 'other';
  // A full tummy: hearts and milk drops rising
  setTimeout(function () {
    heartShower(panel, 14);
    burst(face.box, 'art_drop');
  }, 250);
}

function appLogAdd(start, leftMin, rightMin) {
  if (start === 0 || start > clockNow() || leftMin + rightMin === 0) {
    return false;
  }
  storeInsertFeed({ start: start, left: Math.min(leftMin, APP_MAX_FEED_MIN) * 60, right: Math.min(rightMin, APP_MAX_FEED_MIN) * 60, endedRight: rightMin > 0 });
  if (!feedActive()) {
    feedHistoryChanged();
  }
  return true;
}

function appLogUpdate(index, leftMin, rightMin) {
  const old = history[index];

  if (old === undefined) {
    return;
  }
  storeUpdateFeed(index, { start: old.start, left: Math.min(leftMin, APP_MAX_FEED_MIN) * 60, right: Math.min(rightMin, APP_MAX_FEED_MIN) * 60, endedRight: old.endedRight });
  if (index === 0 && !feedActive()) {
    feedHistoryChanged();
  }
}

function appLogDelete(index) {
  if (index >= history.length) {
    return;
  }
  storeDeleteFeed(index);
  if (index === 0 && !feedActive()) {
    feedHistoryChanged();
  }
}

function appNapToggle() {
  const now = clockNow();

  if (state.nap_start === 0) {
    state.nap_start = now;
  } else {
    const seconds = now > state.nap_start ? now - state.nap_start : 0;

    if (seconds >= APP_MIN_NAP_S) {
      storeAddNap({ start: state.nap_start, seconds: seconds });
      state.last_nap_seconds = seconds;
    }
    state.nap_start = 0;
  }
  state.nap_mt = Date.now();
  storeSaveState();
}

function lullabyMelody() {
  return LULLABIES[Math.min(config.lullaby_song, LULLABIES.length - 1)];
}

function lullabyPlaying() {
  return LULLABIES.some(buzzerIsPlayingMelody);
}

function appLullabyPlay(minutes) {
  if (config.lullaby_min !== minutes) {
    config.lullaby_min = minutes;
    storeSaveConfig();
  }
  buzzerPlayFor(lullabyMelody(), minutes * 60);
}

// ---------------------------------------------------------------- Fullscreen

// iPhone or iPod: Safari, Chrome and every iOS browser use WebKit, which keeps fullscreen for videos.
// iPad does support it (it reports itself as a Mac with a touch screen).
function isIPhone() {
  return /iPhone|iPod/.test(navigator.userAgent);
}

function fullscreenSupported() {
  const root = document.documentElement;

  if (isIPhone()) {
    return false;
  }
  return Boolean(root.requestFullscreen || root.webkitRequestFullscreen) && (document.fullscreenEnabled !== false && document.webkitFullscreenEnabled !== false);
}

// Opened from the home screen icon (iOS and Android): already without browser bars
function runningStandalone() {
  return window.navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches);
}

function isFullscreen() {
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

function enterFullscreen() {
  const root = document.documentElement;

  if (isFullscreen() || !fullscreenSupported()) {
    return;
  }
  try {
    const result = root.requestFullscreen ? root.requestFullscreen({ navigationUI: 'hide' }) : root.webkitRequestFullscreen();

    if (result && result.catch) {
      result.catch(noop);
    }
  } catch (error) {
    // Refused outside a tap: tried again at the next one
  }
}

function exitFullscreen() {
  if (!isFullscreen()) {
    return;
  }
  try {
    const result = document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen();

    if (result && result.catch) {
      result.catch(noop);
    }
  } catch (error) {
    // Already left
  }
}

// Browsers only allow fullscreen from a tap: with the option on, every tap puts it back
// A field the keyboard types into (not a switch, slider or button)
function isTextField(node) {
  if (!node || !node.tagName) {
    return false;
  }
  if (node.isContentEditable || node.tagName === 'TEXTAREA') {
    return true;
  }
  return node.tagName === 'INPUT' && !/^(checkbox|radio|range|button|submit|reset|color|file|image|hidden)$/.test(node.type);
}

// The tapped element is a text field, or a label that gives its field the focus
function tapsTextField(node) {
  if (isTextField(node)) {
    return true;
  }

  const holder = node && node.closest ? node.closest('label') : null;

  return holder !== null && isTextField(holder.control || holder.querySelector('input, textarea'));
}

function typing() {
  return isTextField(document.activeElement);
}

// iPhone, iPod and iPad (iPadOS presents itself as a Mac with a touch screen)
function isAppleTouch() {
  return /iP(hone|od|ad)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

// Without page fullscreen (iPhone), the app goes without bars when opened from a Home Screen icon
const SHARE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v11M8 7l4-4 4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M7 10H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const ADD_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

function guideStep(parent, number, iconHtml, text) {
  const row = add(parent, el('div', 'guide-step'));

  add(row, el('span', 'guide-number', String(number)));

  const iconBox = add(row, el('span', 'guide-icon'));

  if (iconHtml.startsWith('<svg')) {
    iconBox.innerHTML = iconHtml;
  } else {
    const img = add(iconBox, el('img', 'guide-app'));

    img.src = iconHtml;
    img.alt = '';
  }
  label(row, 'body guide-text', text);
}

// How to put the app on the Home Screen, for the browser in use
function homeScreenGuide() {
  const panel = modal('guide');
  const chrome = /CriOS/.test(navigator.userAgent);

  label(panel, 'title center', T('Fullscreen on iPhone', 'Ecrã inteiro no iPhone', 'Pantalla completa en iPhone', 'Plein écran sur iPhone', 'Vollbild auf dem iPhone', 'Schermo intero su iPhone'));
  label(panel, 'small muted center', T('iPhone does not let web pages go fullscreen, in Safari or in Chrome. Add the app to the Home Screen: it then opens without bars, like an app.', 'O iPhone não deixa páginas web ficarem em ecrã inteiro, nem no Safari nem no Chrome. Adiciona a app ao ecrã principal: passa a abrir sem barras, como uma app.', 'El iPhone no deja que las páginas web usen pantalla completa, ni en Safari ni en Chrome. Añade la app a la pantalla de inicio: se abrirá sin barras, como una app.', 'L\'iPhone ne permet pas le plein écran aux pages web, ni dans Safari ni dans Chrome. Ajoutez l\'app à l\'écran d\'accueil : elle s\'ouvrira sans barres, comme une app.', 'Das iPhone erlaubt Webseiten kein Vollbild, weder in Safari noch in Chrome. Füge die App zum Home-Bildschirm hinzu: Sie öffnet dann ohne Leisten, wie eine App.', 'L\'iPhone non permette lo schermo intero alle pagine web, né in Safari né in Chrome. Aggiungi l\'app alla schermata Home: si aprirà senza barre, come un\'app.'));

  const steps = add(panel, el('div', 'guide-steps'));

  guideStep(steps, 1, SHARE_SVG, chrome
    ? T('Tap Share, at the top next to the address.', 'Toca em Partilhar, em cima ao lado do endereço.', 'Toca Compartir, arriba junto a la dirección.', 'Touchez Partager, en haut à côté de l\'adresse.', 'Tippe oben neben der Adresse auf Teilen.', 'Tocca Condividi, in alto accanto all\'indirizzo.')
    : T('Tap Share at the bottom of Safari (or in the ··· menu).', 'Toca em Partilhar, em baixo no Safari (ou no menu ···).', 'Toca Compartir, abajo en Safari (o en el menú ···).', 'Touchez Partager, en bas de Safari (ou dans le menu ···).', 'Tippe unten in Safari auf Teilen (oder im Menü ···).', 'Tocca Condividi, in basso in Safari (o nel menu ···).'));
  guideStep(steps, 2, ADD_SVG, T('Choose "Add to Home Screen".', 'Escolhe "Adicionar ao ecrã principal".', 'Elige "Añadir a pantalla de inicio".', 'Choisissez « Sur l\'écran d\'accueil ».', 'Wähle „Zum Home-Bildschirm".', 'Scegli "Aggiungi alla schermata Home".'));
  guideStep(steps, 3, document.getElementById('app-touch-icon').href, T('Open Baby Feed from its icon and sign in again.', 'Abre a Baby Feed pelo ícone e entra de novo na conta.', 'Abre Baby Feed desde su icono y vuelve a entrar.', 'Ouvrez Baby Feed depuis son icône et reconnectez-vous.', 'Öffne Baby Feed über das Symbol und melde dich erneut an.', 'Apri Baby Feed dalla sua icona e accedi di nuovo.'));

  const row = add(panel, el('div', 'modal-buttons'));

  button(row, 'primary', T('Got it', 'Percebi', 'Entendido', 'Compris', 'Verstanden', 'Capito'), alertClose);
}

// Browsers only allow fullscreen from a tap: with the option on, every tap puts it back.
// Never from a tap on a text field or while typing: on iOS that steals the focus and
// the keyboard never opens.
function fullscreenTapCb(event) {
  if (config.fullscreen === 0 || config.setup_done === 0 || loginOpen || isFullscreen()) {
    return;
  }
  if ((event && tapsTextField(event.target)) || typing()) {
    return;
  }
  enterFullscreen();
}

// Safari on iPad/iPhone allows no keyboard in fullscreen: leave it before a text field
// takes the focus, in the same tap, so the keyboard opens; the next tap elsewhere goes back
function fullscreenTextFieldCb(event) {
  if (isAppleTouch() && isFullscreen() && tapsTextField(event.target)) {
    exitFullscreen();
  }
}

// ---------------------------------------------------------------- Navigation

function setTick(tick) {
  screenTick = tick;
  if (tick !== null) {
    tick();
  }
}

function tickCb() {
  handleEvent(feedTick());
  updateWakeLock();
  hotwordCheck();
  micFloatSync();
  offlinePaint();
  pushPlanUpdate();

  if (config.setup_done !== 0 && !keepAwakeFlag && isNight() !== nightNow) {
    applyBrightness();
    applyTheme();
    refresh();
    return;
  }

  bedsideUpdate();
  if (refreshPending && alertBox === null) {
    refreshSoon();
    return;
  }
  if (screenTick !== null) {
    screenTick();
  }
}

function navLabels() {
  return [
    T('Home', 'Início', 'Inicio', 'Accueil', 'Start', 'Home'),
    T('Log', 'Registo', 'Registro', 'Journal', 'Protokoll', 'Registro'),
    T('Extras', 'Extras', 'Extras', 'Extras', 'Extras', 'Extra'),
    T('Settings', 'Ajustes', 'Ajustes', 'Réglages', 'Optionen', 'Opzioni'),
  ];
}

function navHandler(target) {
  return function () {
    clickSound();
    go(target);
  };
}

// Four tabs; the highlight slides over from the tab the user came from (ui_nav_add)
function navBuild(selected) {
  const labels = navLabels();
  const icons = ['art_nav_home', 'art_nav_log', 'art_nav_extras', 'art_nav_settings'];

  navEl.textContent = '';
  if (selected < 0) {
    navEl.hidden = true;
    return;
  }
  navEl.hidden = false;

  const pill = add(navEl, el('div', 'nav-pill'));

  pill.style.transform = `translateX(${(navLast >= 0 ? navLast : selected) * 100}%)`;
  if (navLast >= 0 && navLast !== selected) {
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        pill.style.transform = `translateX(${selected * 100}%)`;
      });
    });
  }
  navLast = selected;

  for (let i = 0; i < NAV_SCREENS.length; i++) {
    const tab = add(navEl, el('button', 'nav-tab' + (i === selected ? ' on' : '')));

    tab.type = 'button';
    tab.addEventListener('click', navHandler(NAV_SCREENS[i]));
    maskIcon(tab, icons[i]);
    add(tab, el('span', '', labels[i]));
  }
}

// Replaces the current screen and its navigation bar
function loadScreen(root, selected) {
  screenEl.textContent = '';
  screenEl.scrollTop = 0;
  screenEl.appendChild(root);
  navBuild(selected);
  // Home and the feed have their own microphone; the other tabs get a floating one (voice
  // navigation works from anywhere)
  micFloatSync();
}

function micFloatRemove() {
  const old = document.querySelector('.mic-float');

  if (old !== null) {
    old.remove();
  }
}

function go(screen) {
  const leaving = currentScreen;

  micFloatRemove();
  screenTick = null;
  if (screen !== leaving) {
    fxClear();
    clearTimeout(babySmileTimer);
    babySmileTimer = null;
    babySmileUntil = 0;
    if (leaving === SCREEN_HOME) {
      homeRefs = null;
    } else if (leaving === SCREEN_SESSION) {
      sessionRefs = null;
    }
  }
  currentScreen = screen;
  lightRefs = null;
  extrasRefs = null;
  // Leaving the night light by any route gives the display back
  if (leaving === SCREEN_LIGHT && screen !== SCREEN_LIGHT) {
    lightClose();
  }
  switch (screen) {
    case SCREEN_HOME: {
      homeShow();
      break;
    }
    case SCREEN_HISTORY: {
      historyShow();
      break;
    }
    case SCREEN_EXTRAS: {
      extrasShow();
      break;
    }
    case SCREEN_SETTINGS: {
      settingsShow();
      break;
    }
    case SCREEN_SESSION: {
      sessionShow();
      break;
    }
    case SCREEN_LIGHT: {
      lightShow();
      break;
    }
    case SCREEN_PAGE: {
      pageShow();
      break;
    }
    default: {
      break;
    }
  }
  // The night light has no loadScreen: the microphone comes above it here
  micFloatSync();
}

// Rebuilds the screen on show, for theme, night or data changes (ui_refresh)
function refresh() {
  if (config.setup_done === 0 || loginOpen) {
    return;
  }
  if (currentScreen === SCREEN_SESSION || currentScreen === SCREEN_HOME) {
    go(feedActive() ? SCREEN_SESSION : SCREEN_HOME);
  } else if (currentScreen === SCREEN_LIGHT) {
    lightUpdate();
  } else {
    const scroll = screenEl.scrollTop;

    go(currentScreen);
    screenEl.scrollTop = scroll;
  }
}

function screenRoot(className) {
  return el('div', 'screen-root ' + className);
}

function card(parent, className, delayMs) {
  return pop(add(parent, el('div', 'card ' + (className || ''))), delayMs);
}

// ---- A message for the mum, every day of the year a different one: an affirmation (23) and a
// gentle idea for the day (16). Day d of the year (0..365) takes affirmation d % 23 and idea d % 16:
// 23 and 16 share no factor, so the pair is never the same twice within 368 days (a whole year,
// leap or not), and both sentences change every day.
const MUM_DAILY_A = [
  [`You are exactly the mum your baby needs.`, `És exatamente a mãe de que o teu bebé precisa.`, `Eres exactamente la mamá que tu bebé necesita.`, `Tu es exactement la maman dont ton bébé a besoin.`, `Du bist genau die Mama, die dein Baby braucht.`, `Sei esattamente la mamma di cui il tuo bambino ha bisogno.`],
  [`Your arms are your baby's favourite place in the world.`, `Os teus braços são o lugar preferido do teu bebé no mundo.`, `Tus brazos son el lugar favorito de tu bebé en el mundo.`, `Tes bras sont l'endroit préféré de ton bébé au monde.`, `Deine Arme sind der Lieblingsort deines Babys auf der Welt.`, `Le tue braccia sono il posto preferito del tuo bambino al mondo.`],
  [`Every feed is a conversation of love, even in silence.`, `Cada mamada é uma conversa de amor, mesmo em silêncio.`, `Cada toma es una conversación de amor, incluso en silencio.`, `Chaque tétée est une conversation d'amour, même en silence.`, `Jedes Stillen ist ein Gespräch voller Liebe, auch in der Stille.`, `Ogni poppata è una conversazione d'amore, anche in silenzio.`],
  [`Your tiredness is the size of your love.`, `O teu cansaço tem o tamanho do teu amor.`, `Tu cansancio tiene el tamaño de tu amor.`, `Ta fatigue a la taille de ton amour.`, `Deine Müdigkeit ist so groß wie deine Liebe.`, `La tua stanchezza è grande quanto il tuo amore.`],
  [`Your heartbeat is the song your baby knows best.`, `O teu coração é a canção que o teu bebé conhece melhor.`, `Tu corazón es la canción que tu bebé conoce mejor.`, `Ton cœur est la chanson que ton bébé connaît le mieux.`, `Dein Herzschlag ist das Lied, das dein Baby am besten kennt.`, `Il tuo cuore è la canzone che il tuo bambino conosce meglio.`],
  [`You don't have to be perfect to be wonderful.`, `Não precisas de ser perfeita para seres maravilhosa.`, `No necesitas ser perfecta para ser maravillosa.`, `Pas besoin d'être parfaite pour être merveilleuse.`, `Du musst nicht perfekt sein, um wunderbar zu sein.`, `Non devi essere perfetta per essere meravigliosa.`],
  [`Every day you know your baby a little better.`, `Cada dia conheces o teu bebé um bocadinho melhor.`, `Cada día conoces a tu bebé un poquito mejor.`, `Chaque jour, tu connais ton bébé un peu mieux.`, `Jeden Tag kennst du dein Baby ein bisschen besser.`, `Ogni giorno conosci il tuo bambino un po' meglio.`],
  [`Your calm is the safest home there is.`, `A tua calma é a casa mais segura que existe.`, `Tu calma es el hogar más seguro que existe.`, `Ton calme est la maison la plus sûre qui soit.`, `Deine Ruhe ist das sicherste Zuhause, das es gibt.`, `La tua calma è la casa più sicura che esista.`],
  [`You are growing too, one feed at a time.`, `Também tu estás a crescer, uma mamada de cada vez.`, `Tú también estás creciendo, toma a toma.`, `Toi aussi tu grandis, une tétée à la fois.`, `Auch du wächst, eine Mahlzeit nach der anderen.`, `Anche tu stai crescendo, una poppata alla volta.`],
  [`The nights are long, but your love is bigger.`, `As noites são longas, mas o teu amor é maior.`, `Las noches son largas, pero tu amor es más grande.`, `Les nuits sont longues, mais ton amour est plus grand.`, `Die Nächte sind lang, doch deine Liebe ist größer.`, `Le notti sono lunghe, ma il tuo amore è più grande.`],
  [`Your voice already calms a whole little world.`, `A tua voz já acalma um mundo inteiro, pequenino.`, `Tu voz ya calma un mundo entero, chiquitito.`, `Ta voix apaise déjà tout un petit monde.`, `Deine Stimme beruhigt schon eine ganze kleine Welt.`, `La tua voce calma già un intero piccolo mondo.`],
  [`What you give today stays in your baby forever.`, `O que dás hoje fica no teu bebé para sempre.`, `Lo que das hoy se queda en tu bebé para siempre.`, `Ce que tu donnes aujourd'hui reste en ton bébé pour toujours.`, `Was du heute gibst, bleibt für immer in deinem Baby.`, `Ciò che dai oggi resta nel tuo bambino per sempre.`],
  [`Nobody in the world smells of home like you.`, `Ninguém no mundo cheira tanto a casa como tu.`, `Nadie en el mundo huele tanto a hogar como tú.`, `Personne au monde ne sent la maison comme toi.`, `Niemand auf der Welt riecht so nach Zuhause wie du.`, `Nessuno al mondo profuma di casa come te.`],
  [`You are stronger than you think, and gentler than you know.`, `És mais forte do que pensas e mais doce do que imaginas.`, `Eres más fuerte de lo que crees y más dulce de lo que imaginas.`, `Tu es plus forte que tu ne le crois, et plus douce que tu ne l'imagines.`, `Du bist stärker, als du denkst, und sanfter, als du ahnst.`, `Sei più forte di quanto pensi e più dolce di quanto immagini.`],
  [`Every hard day is also a day of love.`, `Cada dia difícil é também um dia de amor.`, `Cada día difícil es también un día de amor.`, `Chaque jour difficile est aussi un jour d'amour.`, `Jeder schwere Tag ist auch ein Tag voller Liebe.`, `Ogni giorno difficile è anche un giorno d'amore.`],
  [`Small moments with you are your baby's big memories.`, `Os pequenos momentos contigo são as grandes memórias do teu bebé.`, `Los pequeños momentos contigo son los grandes recuerdos de tu bebé.`, `Les petits moments avec toi sont les grands souvenirs de ton bébé.`, `Kleine Momente mit dir sind die großen Erinnerungen deines Babys.`, `I piccoli momenti con te sono i grandi ricordi del tuo bambino.`],
  [`You are learning together, and that is beautiful.`, `Estão a aprender juntos, e isso é lindo.`, `Estáis aprendiendo juntos, y eso es precioso.`, `Vous apprenez ensemble, et c'est magnifique.`, `Ihr lernt zusammen, und das ist wunderschön.`, `State imparando insieme, ed è bellissimo.`],
  [`Your patience is writing a love story.`, `A tua paciência está a escrever uma história de amor.`, `Tu paciencia está escribiendo una historia de amor.`, `Ta patience écrit une histoire d'amour.`, `Deine Geduld schreibt eine Liebesgeschichte.`, `La tua pazienza sta scrivendo una storia d'amore.`],
  [`Every smile your baby gives began in yours.`, `Cada sorriso do teu bebé começou no teu.`, `Cada sonrisa de tu bebé empezó en la tuya.`, `Chaque sourire de ton bébé est né du tien.`, `Jedes Lächeln deines Babys hat in deinem begonnen.`, `Ogni sorriso del tuo bambino è nato dal tuo.`],
  [`Doing your best is already a lot.`, `Fazer o teu melhor já é muito.`, `Hacer lo mejor que puedes ya es mucho.`, `Faire de ton mieux, c'est déjà beaucoup.`, `Dein Bestes zu geben ist schon sehr viel.`, `Fare del tuo meglio è già tanto.`],
  [`There is no one like you in your baby's eyes.`, `Não há ninguém como tu nos olhos do teu bebé.`, `No hay nadie como tú en los ojos de tu bebé.`, `Personne ne te ressemble dans les yeux de ton bébé.`, `In den Augen deines Babys gibt es niemanden wie dich.`, `Non c'è nessuno come te negli occhi del tuo bambino.`],
  [`Your warmth was the first blanket your baby knew.`, `O teu calor foi o primeiro cobertor que o teu bebé conheceu.`, `Tu calor fue la primera manta que tu bebé conoció.`, `Ta chaleur a été la première couverture de ton bébé.`, `Deine Wärme war die erste Decke, die dein Baby kannte.`, `Il tuo calore è stata la prima coperta del tuo bambino.`],
  [`Love grows a little more with every cuddle.`, `O amor cresce mais um bocadinho a cada colinho.`, `El amor crece un poquito más con cada abrazo.`, `L'amour grandit un peu plus à chaque câlin.`, `Die Liebe wächst mit jedem Kuscheln ein bisschen mehr.`, `L'amore cresce un po' di più a ogni coccola.`],
];
const MUM_DAILY_B = [
  [`Today, take a quiet minute just for yourself.`, `Hoje, tira um minuto calmo só para ti.`, `Hoy, tómate un minuto tranquilo solo para ti.`, `Aujourd'hui, prends une minute calme rien que pour toi.`, `Nimm dir heute eine ruhige Minute nur für dich.`, `Oggi prenditi un minuto tranquillo solo per te.`],
  [`Today, rest without guilt when the baby sleeps.`, `Hoje, descansa sem culpa quando o bebé dormir.`, `Hoy, descansa sin culpa cuando el bebé duerma.`, `Aujourd'hui, repose-toi sans culpabiliser quand bébé dort.`, `Ruh dich heute ohne schlechtes Gewissen aus, wenn das Baby schläft.`, `Oggi riposa senza sensi di colpa quando il bambino dorme.`],
  [`Today, accept the help you are offered.`, `Hoje, aceita a ajuda que te oferecerem.`, `Hoy, acepta la ayuda que te ofrezcan.`, `Aujourd'hui, accepte l'aide qu'on te propose.`, `Nimm heute die Hilfe an, die man dir anbietet.`, `Oggi accetta l'aiuto che ti offrono.`],
  [`Today, take three deep breaths before the next feed.`, `Hoje, respira fundo três vezes antes da próxima mamada.`, `Hoy, respira hondo tres veces antes de la próxima toma.`, `Aujourd'hui, respire profondément trois fois avant la prochaine tétée.`, `Atme heute vor dem nächsten Stillen dreimal tief durch.`, `Oggi fai tre respiri profondi prima della prossima poppata.`],
  [`Today, look into your baby's eyes a moment longer.`, `Hoje, fica mais um momento a olhar nos olhos do teu bebé.`, `Hoy, quédate un momento más mirando a los ojos de tu bebé.`, `Aujourd'hui, regarde ton bébé dans les yeux un instant de plus.`, `Schau deinem Baby heute einen Moment länger in die Augen.`, `Oggi guarda il tuo bambino negli occhi un attimo in più.`],
  [`Today, eat something you really like.`, `Hoje, come algo de que gostes mesmo.`, `Hoy, come algo que te guste de verdad.`, `Aujourd'hui, mange quelque chose que tu aimes vraiment.`, `Iss heute etwas, das du wirklich magst.`, `Oggi mangia qualcosa che ti piace davvero.`],
  [`Today, sing something softly, even out of tune.`, `Hoje, canta baixinho, mesmo que desafinada.`, `Hoy, canta bajito, aunque desafines.`, `Aujourd'hui, chante tout bas, même faux.`, `Sing heute leise etwas, auch wenn es schief klingt.`, `Oggi canta piano, anche se stonata.`],
  [`Today, say out loud one thing you did well.`, `Hoje, diz em voz alta uma coisa que fizeste bem.`, `Hoy, di en voz alta algo que hiciste bien.`, `Aujourd'hui, dis à voix haute une chose que tu as bien faite.`, `Sag heute laut eine Sache, die du gut gemacht hast.`, `Oggi di' ad alta voce una cosa che hai fatto bene.`],
  [`Today, let the house wait: you come first.`, `Hoje, a casa pode esperar: tu estás primeiro.`, `Hoy, la casa puede esperar: tú vas primero.`, `Aujourd'hui, la maison peut attendre : toi d'abord.`, `Heute kann der Haushalt warten: Du kommst zuerst.`, `Oggi la casa può aspettare: prima vieni tu.`],
  [`Today, get a few minutes of fresh air.`, `Hoje, apanha ar fresco uns minutos.`, `Hoy, toma aire fresco unos minutos.`, `Aujourd'hui, prends l'air frais quelques minutes.`, `Geh heute ein paar Minuten an die frische Luft.`, `Oggi prendi un po' d'aria fresca per qualche minuto.`],
  [`Today, ask for a hug: it does you good too.`, `Hoje, pede um abraço: também te faz bem.`, `Hoy, pide un abrazo: también te hace bien.`, `Aujourd'hui, demande un câlin : ça te fait du bien aussi.`, `Bitte heute um eine Umarmung: Das tut auch dir gut.`, `Oggi chiedi un abbraccio: fa bene anche a te.`],
  [`Today, keep in the diary a moment you never want to forget.`, `Hoje, guarda no diário um momento que não queres esquecer.`, `Hoy, guarda en el diario un momento que no quieras olvidar.`, `Aujourd'hui, garde dans le journal un moment à ne jamais oublier.`, `Halte heute im Tagebuch einen Moment fest, den du nie vergessen willst.`, `Oggi annota nel diario un momento da non dimenticare.`],
  [`Today, put the phone down and just breathe in your baby's smell.`, `Hoje, pousa o telemóvel e sente só o cheirinho do teu bebé.`, `Hoy, deja el móvil y huele la cabecita de tu bebé.`, `Aujourd'hui, pose ton téléphone et respire juste l'odeur de ton bébé.`, `Leg heute das Handy weg und riech einfach am Köpfchen deines Babys.`, `Oggi metti giù il telefono e annusa la testolina del tuo bambino.`],
  [`Today, be as kind to yourself as you are to your baby.`, `Hoje, sê tão gentil contigo como és com o teu bebé.`, `Hoy, sé tan amable contigo como lo eres con tu bebé.`, `Aujourd'hui, sois aussi douce avec toi qu'avec ton bébé.`, `Sei heute so liebevoll zu dir wie zu deinem Baby.`, `Oggi sii gentile con te come lo sei con il tuo bambino.`],
  [`Today, stretch your shoulders after each feed.`, `Hoje, estica os ombros depois de cada mamada.`, `Hoy, estira los hombros después de cada toma.`, `Aujourd'hui, étire tes épaules après chaque tétée.`, `Dehne heute nach jedem Stillen deine Schultern.`, `Oggi allunga le spalle dopo ogni poppata.`],
  [`Today, celebrate something small: it counts too.`, `Hoje, celebra uma coisa pequenina: também conta.`, `Hoy, celebra algo pequeñito: también cuenta.`, `Aujourd'hui, fête une petite chose : ça compte aussi.`, `Feiere heute etwas Kleines: Auch das zählt.`, `Oggi festeggia una piccola cosa: conta anche quella.`],
];

// Day of the year on the phone's calendar: 1 January = 0 ... 31 December = 364 or 365
function dayOfYear(date) {
  const when = date || new Date();

  return Math.round((Date.UTC(when.getFullYear(), when.getMonth(), when.getDate()) - Date.UTC(when.getFullYear(), 0, 1)) / 86400000);
}

function mumDailyText(date) {
  const day = dayOfYear(date);
  const language = langCurrent();

  return `${MUM_DAILY_A[day % MUM_DAILY_A.length][language]} ${MUM_DAILY_B[day % MUM_DAILY_B.length][language]}`;
}

// The card under the tips on Home (from the birth day on)
function mumDailyCard(root) {
  const box = add(root, el('div', 'home-daily'));

  add(box, el('div', 'home-daily-title', T(`For you, mum 💗`, `Para ti, mamã 💗`, `Para ti, mamá 💗`, `Pour toi, maman 💗`, `Für dich, Mama 💗`, `Per te, mamma 💗`)));
  return add(box, el('div', 'home-daily-text', mumDailyText()));
}

// ---------------------------------------------------------------- Home

const HAPPY_AFTER_S = 120;
const TIP_PERIOD_S = 12;
const TIPS = [
  ['Drink a glass of water.', 'You are doing great.', 'A cushion behind your back helps.', 'Rest when the baby sleeps.', 'Every baby has their own rhythm.', 'A cuddle fixes almost everything.', 'Take a deep, calm breath.'],
  ['Bebe um copinho de água.', 'Estás a ir muito bem.', 'Uma almofada nas costas ajuda.', 'Descansa quando o bebé dorme.', 'Cada bebé tem o seu ritmo.', 'Um colinho resolve quase tudo.', 'Respira fundo, com calma.'],
  ['Bebe un vaso de agua.', 'Lo estás haciendo muy bien.', 'Un cojín en la espalda ayuda.', 'Descansa cuando el bebé duerma.', 'Cada bebé tiene su ritmo.', 'Un abrazo lo arregla casi todo.', 'Respira hondo, con calma.'],
  ['Buvez un verre d\'eau.', 'Vous vous en sortez très bien.', 'Un coussin dans le dos aide.', 'Reposez-vous quand bébé dort.', 'Chaque bébé a son rythme.', 'Un câlin arrange presque tout.', 'Respirez lentement.'],
  ['Trink ein Glas Wasser.', 'Du machst das großartig.', 'Ein Kissen im Rücken hilft.', 'Schlaf, wenn das Baby schläft.', 'Jedes Baby hat seinen Rhythmus.', 'Kuscheln hilft fast immer.', 'Atme tief und ruhig durch.'],
  ['Bevi un bicchiere d\'acqua.', 'Stai andando benissimo.', 'Un cuscino dietro aiuta.', 'Riposa quando il bebè dorme.', 'Ogni bebè ha il suo ritmo.', 'Un abbraccio aiuta sempre.', 'Respira a fondo, con calma.'],
];

let homeRefs = null;
let homeTickCount = 0;

function homeStartCb(side) {
  return function () {
    appFeedStart(side);
  };
}

function homeSleepCb() {
  clickSound();
  buzzerStop();
  alertClose();
  sleepNow();
}

// The "last breast" card: from the newest breastfeed in the log (a bottle is not a breast)
function homeLastPaint(refs, epoch) {
  const newest = history[0];

  if (!newest) {
    const bottle = more.bottles && more.bottles[0] ? more.bottles[0].start : 0;

    refs.lastTitle.textContent = T(`No feeds yet`, `Ainda sem mamadas`, `Aún sin tomas`, `Pas encore de tétée`, `Noch kein Stillen`, `Ancora nessuna poppata`);
    refs.lastSide.textContent = '';
    refs.lastSide.hidden = true;
    refs.lastBreasts.set(SIDE_NONE, true);
    if (bottle > 0 && epoch >= bottle) {
      const ago = clockFormatDuration(epoch - bottle);

      refs.ago.textContent = T(`Bottle ${ago} ago`, `Biberão há ${ago}`, `Biberón hace ${ago}`, `Biberon il y a ${ago}`, `Fläschchen vor ${ago}`, `Biberon ${ago} fa`);
    } else {
      refs.ago.textContent = T(`Tap a side below to start`, `Toca numa mama aqui em baixo para começar`, `Toca un lado abajo para empezar`, `Touchez un côté ci-dessous pour commencer`, `Tippe unten auf eine Seite, um zu beginnen`, `Tocca un lato qui sotto per iniziare`);
    }
    return;
  }

  const side = newest.endedRight ? SIDE_RIGHT : SIDE_LEFT;
  const end = newest.end || newest.start + newest.left + newest.right;
  const ago = clockFormatDuration(Math.max(0, epoch - end));

  refs.lastTitle.textContent = T('Last breast', 'Última mama', 'Último pecho', 'Dernier sein', 'Letzte Seite', 'Ultimo seno');
  refs.lastSide.hidden = false;
  refs.lastSide.textContent = sideName(side);
  refs.lastBreasts.set(side, true);
  refs.ago.textContent = T(`Ended ${ago} ago`, `Terminou há ${ago}`, `Terminó hace ${ago}`, `Terminée il y a ${ago}`, `Vor ${ago} beendet`, `Finita ${ago} fa`);
}

function homeTick() {
  const refs = homeRefs;
  const epoch = clockNow();
  const now = clockSplit(epoch);
  const months = partyMonths();
  let mood = MOOD_NORMAL;

  // The day turned into (or out of) a monthly birthday or a festive day while Home was open: rebuild it
  const dayPart = isNight() ? 'night' : (now.hour >= 6 && now.hour < 11 ? 'morning' : 'day');

  if ((months > 0) !== refs.party || (!refs.party && (festivalToday() || { id: '' }).id !== refs.festId) || dayPart !== refs.dayPart) {
    refresh();
    return;
  }

  refs.clock.textContent = formatClock(now.hour, now.minute);
  if (refs.clockBox) {
    refs.clockBox.classList.toggle('h12', Boolean(config && config.clock_12h));
  }
  refs.date.textContent = `${clockWeekdayName(now.weekday)}, ${dmy(clockDayNumber(epoch))}`;

  if (months > 0 && months % 12 === 0) {
    const years = months / 12;
    const word = wordYear(years);

    refs.age.textContent = T(`${years} ${word} old today! Happy birthday!`, `Hoje faz ${years} ${word}! Parabéns!`, `¡Hoy cumple ${years} ${word}! ¡Felicidades!`, `${years} ${word} aujourd'hui ! Joyeux anniversaire !`, `Heute ${years} ${word} alt! Alles Gute!`, `Oggi compie ${years} ${word}! Auguri!`);
    mood = MOOD_HAPPY;
  } else if (months > 0) {
    const word = wordMonth(months);

    refs.age.textContent = T(`${months} ${word} old today!`, `Hoje faz ${months} ${word}!`, `¡Hoy cumple ${months} ${word}!`, `${months} ${word} aujourd'hui !`, `Heute ${months} ${word} alt!`, `Oggi compie ${months} ${word}!`);
    mood = MOOD_HAPPY;
  } else {
    refs.age.textContent = clockFormatAge(config.birth_year, config.birth_month, config.birth_day);
  }

  if (!feedActive() && recomputeLastFeed()) {
    storeSaveState();
  }
  if (state.last_feed_end === 0) {
    refs.nextLabel.textContent = T('First feed / bottle', 'Primeira mamada/biberão', 'Primera toma / biberón', 'Première tétée / biberon', 'Erstes Stillen / Fläschchen', 'Prima poppata / biberon');
    refs.nextValue.className = 'body next-value';
    refs.nextValue.textContent = T('whenever you like', 'quando quiser', 'cuando quieras', 'quand vous voulez', 'wann du willst', 'quando vuoi');
    refs.ring.set(0);
  } else {
    const remaining = feedSecondsToNext();
    const interval = config.feed_interval_min * 60;

    if (remaining > 0) {
      refs.nextLabel.textContent = T('Next feed or bottle in', 'Próxima mamada ou biberão em', 'Próxima toma o biberón en', 'Prochaine tétée ou biberon dans', 'Nächstes Stillen oder Fläschchen in', 'Prossima poppata o biberon tra');
      refs.nextValue.className = 'title next-value';
      refs.nextValue.textContent = clockFormatDuration(remaining);
      refs.ring.set(Math.floor(((interval - Math.min(remaining, interval)) * 1000) / interval));
    } else {
      refs.nextLabel.textContent = T('Ready to feed', 'Pode mamar', 'Puede mamar', 'Peut téter', 'Kann gestillt werden', 'Può poppare');
      refs.nextValue.className = 'body next-value';
      refs.nextValue.textContent = T('any time now', 'a qualquer momento', 'en cualquier momento', 'à tout moment', 'jederzeit', 'in qualsiasi momento');
      refs.ring.set(1000);
      mood = MOOD_HUNGRY;
    }

    if (epoch - state.last_feed_end < HAPPY_AFTER_S) {
      mood = MOOD_HAPPY;
    }
  }
  if (state.nap_start !== 0) {
    mood = MOOD_SLEEP;
  }
  if (Date.now() < babySmileUntil) {
    mood = MOOD_HAPPY;
  }
  if (refs.mood !== mood) {
    refs.mascot.setMood(mood);
    refs.mood = mood;
  }

  homeLastPaint(refs, epoch);

  const today = appToday();
  const napNow = state.nap_start !== 0 && epoch > state.nap_start ? epoch - state.nap_start : 0;

  refs.leftFeeds.textContent = String(today.leftFeeds);
  refs.rightFeeds.textContent = String(today.rightFeeds);
  refs.bottles.textContent = String(today.bottles);
  refs.wet.textContent = String(today.wet);
  refs.dirty.textContent = String(today.dirty);
  refs.sleep.textContent = clockFormatDuration(today.sleepSeconds + napNow);
  if (refs.vitdChip) {
    const vitdDay = todayNumber();
    const vitdToday = vitdGiven(vitdDay);
    const vitdTs = vitdTimeForDay(vitdDay);

    refs.vitdChip.classList.toggle('done', vitdToday);
    refs.vitdChip.classList.toggle('pending', !vitdToday);
    refs.vitd.textContent = vitdToday ? 'D ✓' : 'D –';
    refs.vitdChip.setAttribute('title', vitdToday
      ? (vitdTs ? `${T('Vitamin D', 'Vitamina D', 'Vitamina D', 'Vitamine D', 'Vitamin D', 'Vitamina D')} · ${timeOf(vitdTs)}` : `${T('Vitamin D', 'Vitamina D', 'Vitamina D', 'Vitamine D', 'Vitamin D', 'Vitamina D')} ✓`)
      : T('Vitamin D', 'Vitamina D', 'Vitamina D', 'Vitamine D', 'Vitamin D', 'Vitamina D'));
  }

  // The message for mum comes first; the other pop-ups wait until it is closed
  const mumNow = homeTickCount >= 1 && mumWelcomeCheck();

  if (refs.party) {
    if (homeTickCount === 1) {
      confettiPop(refs.center, 36);
    } else if (homeTickCount > 1 && homeTickCount % PARTY_RAIN_S === 0) {
      confettiRain(refs.ringBox, 16);
    }
    partyAlertCheck(months);
  } else if (refs.fest !== null) {
    if (homeTickCount === 1) {
      decorPop(refs.center, refs.fest, 18);
    } else if (homeTickCount > 1 && homeTickCount % PARTY_RAIN_S === 0) {
      decorRain(refs.ringBox, refs.fest, 12);
    }
    festivalAlertCheck(refs.fest);
  }
  if (homeTickCount >= 2 && !mumNow) {
    medalCheck();
  }
  // In the morning the baby stretches and yawns now and then
  if (refs.dayPart === 'morning' && homeTickCount % 25 === 5 && mood !== MOOD_SLEEP) {
    babyStretch(refs);
  }
  if (homeTickCount >= 2) {
    reminderCheck();
  }

  if (homeTickCount % TIP_PERIOD_S === 0) {
    const tips = TL(...TIPS);

    refs.tip.textContent = tips[Math.floor(homeTickCount / TIP_PERIOD_S) % tips.length];
    // Past midnight: the next day's message
    if (refs.daily && homeTickCount % 30 === 0 && refs.daily.textContent !== mumDailyText()) {
      refs.daily.textContent = mumDailyText();
    }
  }
  homeTickCount++;
}

const NIGHT_CAP_SVG = '<svg class="night-cap" viewBox="0 0 54 40" aria-hidden="true">'
  + '<path d="M6 32 Q14 6 34 6 Q46 8 48 26 Q42 18 36 20 Q40 28 40 32 Z" fill="#8fb5ff" stroke="#5f86d6" stroke-width="1.4" stroke-linejoin="round"/>'
  + '<path d="M16 16 Q24 12 32 14 M12 24 Q24 18 37 22" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity="0.8"/>'
  + '<rect x="3" y="29" width="40" height="8" rx="4" fill="#ffffff" stroke="#dfe6f5" stroke-width="1"/>'
  + '<circle cx="48" cy="28" r="5" fill="#ffd36b" stroke="#e0a520" stroke-width="1"/></svg>';

function babyStretch(refs) {
  const box = refs.mascot.box;

  box.classList.remove('stretch');
  void box.offsetWidth;
  box.classList.add('stretch');

  const yawn = add(box, el('span', 'yawn', T(`yawn~`, `aaah~`, `aaah~`, `aaah~`, `gähn~`, `aaah~`)));

  setTimeout(function () {
    yawn.remove();
  }, 2300);
}

// Name chips of every baby on top of Home and the feeding screen (only with twins)
function babySwitcher(root) {
  if (babies.order.length < 2) {
    return null;
  }

  const row = el('div', 'baby-switch');

  for (const id of babies.order) {
    const info = babyInfo(id);
    const chip = button(row, id === babies.active ? 'primary' : 'soft', undefined, function () {
      clickSound();
      babySwitch(id);
    });

    image(chip, info.gender === GENDER_GIRL ? 'art_girl' : 'art_boy');
    add(chip, el('span', '', info.name || '…'));
    if (info.feeding && id !== babies.active) {
      add(chip, el('span', 'feeding-dot'));
    }
  }
  root.insertBefore(row, root.firstChild);
  root.classList.add('has-twins');
  return row;
}

// Tapping the baby on Home: a smile, a jelly hop, hearts, and in turn a star burst or soap bubbles
const BABY_SMILE_MS = 2600;
let babySmileUntil = 0;
let babySmileTimer = null;
let babyTaps = 0;

function babyTapCb() {
  const refs = homeRefs;

  if (refs === null || !refs.center.isConnected) {
    return;
  }
  clickSound();
  babySmileUntil = Date.now() + BABY_SMILE_MS;
  refs.mascot.setMood(MOOD_HAPPY);
  refs.mood = MOOD_HAPPY;

  // Restart the hop even on quick taps
  refs.center.classList.remove('squish');
  void refs.center.offsetWidth;
  refs.center.classList.add('squish');

  heartShower(refs.ringBox, refs.party ? 5 : 8);
  if (refs.party) {
    // A party: confetti with every tap, coloured stars, and balloons instead of soap bubbles
    confettiPop(refs.center, 26);
    if (babyTaps % 2 === 0) {
      starBurst(refs.center, true);
    } else {
      partyBalloons(refs.center);
    }
  } else if (refs.fest !== null) {
    // A festive day: its own things pop out, and the stars turn festive
    decorPop(refs.center, refs.fest, 16);
    if (babyTaps % 2 === 0) {
      starBurst(refs.center, true);
    } else {
      soapBubbles(refs.center);
    }
  } else if (babyTaps % 2 === 0) {
    starBurst(refs.center);
  } else {
    soapBubbles(refs.center);
  }
  babyTaps++;
  clearTimeout(babySmileTimer);
  babySmileTimer = setTimeout(homeSmileEndCb, BABY_SMILE_MS + 50);
}

function homeSmileEndCb() {
  if (homeRefs !== null && Date.now() >= babySmileUntil && homeRefs.center.isConnected) {
    homeTick();
  }
}

function homeSideButton(parent, side, suggested, delayMs) {
  const node = pop(button(parent, (suggested ? 'primary' : 'soft') + ' side', undefined, homeStartCb(side)), delayMs);
  const labelText = side === SIDE_LEFT
    ? T('Left breast', 'Mama esquerda', 'Pecho izquierdo', 'Sein gauche', 'Linke Brust', 'Seno sinistro')
    : T('Right breast', 'Mama direita', 'Pecho derecho', 'Sein droit', 'Rechte Brust', 'Seno destro');

  add(node, el('span', 'body', labelText));
  if (suggested) {
    add(node, el('span', 'hint', T('suggested', 'sugerida', 'sugerido', 'suggéré', 'empfohlen', 'consigliato')));
  }
}

function homeChip(parent) {
  return pop(add(parent, el('span', 'chip')), 160);
}

function homeShow() {
  const root = screenRoot('home');
  const refs = { mood: -1 };
  const head = add(root, el('div', 'home-head'));
  const sky = add(head, el('div', 'home-sky'));

  // A little sky behind the header, changing through the day: moon and stars at night, the sun in
  // the morning, clouds drifting by in the afternoon
  const hour = clockSplit(clockNow()).hour;
  const nightTime = isNight();

  image(sky, 'art_cloud', 'art cloud bob-slow');
  if (nightTime) {
    image(sky, 'art_moon', 'art moon-mini');
    maskIcon(sky, 'art_sparkle', 'sparkle twinkle').style.cssText += 'left:-44px;top:44px;animation-delay:1.2s';
  } else if (hour >= 6 && hour < 11) {
    sky.insertAdjacentHTML('beforeend', '<svg class="sun" viewBox="0 0 44 44" aria-hidden="true"><g class="rays" stroke="#ffc44d" stroke-width="3" stroke-linecap="round">'
      + '<path d="M22 2v6M22 36v6M2 22h6M36 22h6M7.9 7.9l4.2 4.2M31.9 31.9l4.2 4.2M7.9 36.1l4.2-4.2M31.9 12.1l4.2-4.2"/></g>'
      + '<circle cx="22" cy="22" r="9.5" fill="#ffd36b"/><circle cx="19" cy="21" r="1.2" fill="#a86a00"/><circle cx="25" cy="21" r="1.2" fill="#a86a00"/>'
      + '<path d="M19.5 25 Q22 27.4 24.5 25" fill="none" stroke="#a86a00" stroke-width="1.3" stroke-linecap="round"/></svg>');
  } else {
    image(sky, 'art_cloud', 'art drift');
  }
  maskIcon(sky, 'art_sparkle', 'sparkle twinkle').style.cssText += 'left:0;top:14px';
  maskIcon(sky, 'art_sparkle', 'sparkle twinkle').style.cssText += 'left:78px;top:50px;animation-delay:0.7s';

  const hello = add(head, el('div', 'home-hello'));

  label(hello, 'title', T(`Hello, ${config.name}!`, `Olá, ${config.name}!`, `¡Hola, ${config.name}!`, `Bonjour, ${config.name} !`, `Hallo, ${config.name}!`, `Ciao, ${config.name}!`));
  refs.age = label(hello, 'small muted', '');

  // Screen off (the bedside clock at night) at a tap
  const sleepButton = button(head, 'soft sleep-btn', undefined, homeSleepCb);

  sleepButton.setAttribute('aria-label', T('Screen off', 'Apagar ecrã', 'Apagar pantalla', 'Éteindre l\'écran', 'Bildschirm aus', 'Spegni schermo'));
  maskIcon(sleepButton, 'art_sleep');
  micButton(head, '');

  const clockBox = add(head, el('div', 'home-clock'));

  refs.clockBox = clockBox;
  clockBox.classList.toggle('h12', Boolean(config && config.clock_12h));
  refs.clock = label(clockBox, 'large primary-text', '--:--');
  refs.date = label(clockBox, 'small muted', '');

  const ringCard = card(root, 'home-ring', 0);
  const ringBox = add(ringCard, el('div', 'ring-box'));
  const center = add(ringBox, el('div', 'ring-center'));

  refs.ring = makeRing(8);
  ringBox.insertBefore(refs.ring.wrap, center);
  refs.mascot = mascot(center, MOOD_NORMAL);
  refs.center = center;
  refs.ringBox = ringBox;
  center.classList.add('baby-tap');
  center.setAttribute('role', 'button');
  center.setAttribute('aria-label', T('Tickle the baby', 'Fazer cócegas ao bebé', 'Hacer cosquillas al bebé', 'Chatouiller bébé', 'Baby kitzeln', 'Fare il solletico al bebè'));
  center.addEventListener('click', babyTapCb);
  refs.nextLabel = label(ringCard, 'small muted center', '');
  refs.nextValue = label(ringCard, 'title next-value center', '');

  const last = add(ringCard, el('div', 'home-last'));

  refs.lastBreasts = breasts(last, 'mini', null);
  refs.lastTitle = label(last, 'small muted', '');
  refs.lastSide = label(last, 'body', '');
  refs.ago = label(last, 'small muted last-ago', '');

  const sides = add(root, el('div', 'home-sides'));
  const suggested = feedSuggestedSide();

  homeSideButton(sides, SIDE_LEFT, suggested === SIDE_LEFT, 80);
  homeSideButton(sides, SIDE_RIGHT, suggested === SIDE_RIGHT, 120);

  // Quick-add sub-window: bottle, pumping, diaper, mood and sleep
  const addLogButton = pop(buttonIcon(sides, 'soft home-action-btn', 'plus', T(`Add entry`, `Adicionar registo`, `Añadir registro`, `Ajouter un suivi`, `Eintrag hinzufügen`, `Aggiungi registro`), homeAddLogCb), 160);

  addLogButton.classList.add('body');

  const chips = add(root, el('div', 'chips'));
  const feeds = homeChip(chips);

  feeds.setAttribute('title', `${sideName(SIDE_LEFT)} / ${sideName(SIDE_RIGHT)}`);
  feeds.appendChild(icon('breast_left'));
  refs.leftFeeds = add(feeds, el('span', '', ''));
  add(feeds, el('span', 'chip-sep', ''));
  feeds.appendChild(icon('breast_right'));
  refs.rightFeeds = add(feeds, el('span', '', ''));

  const bottles = homeChip(chips);

  bottles.setAttribute('title', T('Bottles', 'Biberões', 'Biberones', 'Biberons', 'Fläschchen', 'Biberon'));
  bottles.appendChild(icon('bottle'));
  refs.bottles = add(bottles, el('span', '', ''));

  const diapers = homeChip(chips);

  image(diapers, 'art_drop');
  refs.wet = add(diapers, el('span', '', ''));
  image(diapers, 'art_poop');
  refs.dirty = add(diapers, el('span', '', ''));

  const sleep = homeChip(chips);

  image(sleep, 'art_zzz');
  refs.sleep = add(sleep, el('span', '', ''));

  const vitdChip = pop(add(chips, el('button', 'chip chip-vitd')), 160);

  vitdChip.type = 'button';
  vitdChip.appendChild(icon('vitd'));
  refs.vitd = add(vitdChip, el('span', '', 'D –'));
  refs.vitdChip = vitdChip;
  vitdChip.addEventListener('click', function () {
    clickSound();
    vitdEditor(vitdEntryForDay(todayNumber()));
  });

  refs.tip = label(root, 'small muted home-tip', '');
  // A new message for the mum every day of the year (not before the birth)
  refs.daily = babyBorn() ? mumDailyCard(root) : null;
  babySwitcher(root);

  // A monthly birthday: party hat, flags, and confetti now and then
  refs.party = partyToday();
  refs.fest = refs.party ? null : festivalToday();
  if (refs.party) {
    partyHat(refs.mascot);
    ringCard.classList.add('party');
    partyBunting(ringCard);
    refs.age.classList.add('party-age');
  } else if (refs.fest !== null) {
    // A festive day: its hat (Santa, bunny ears, a mask...), a greeting, and things drifting down
    festHat(refs.mascot, refs.fest);
    if (refs.fest.party) {
      partyHat(refs.mascot);
      ringCard.classList.add('party');
      partyBunting(ringCard);
    }
    label(hello, 'small fest-greet', refs.fest.greet);
  }
  refs.festId = refs.fest !== null ? refs.fest.id : '';
  refs.dayPart = nightTime ? 'night' : (hour >= 6 && hour < 11 ? 'morning' : 'day');
  // At night, a sleeping cap (unless a festive hat is already on)
  if (nightTime && refs.mascot.box.querySelector('.party-hat, .fest-hat') === null) {
    refs.mascot.box.insertAdjacentHTML('beforeend', NIGHT_CAP_SVG);
  }

  homeRefs = refs;
  homeTickCount = 0;
  loadScreen(root, 0);
  setTick(homeTick);
}

// ---------------------------------------------------------------- Session

let sessionRefs = null;

function sessionTick() {
  const refs = sessionRefs;
  const stint = feedSideStintSeconds();
  const swapS = config.swap_min * 60;

  // The big time and the milk count the whole feed: switching breasts does not start them again.
  // The outer ring still counts to the next switch ("Switch in ...").
  const total = feedTotalSeconds();

  refs.stint.textContent = formatMmSs(total);
  refs.side.textContent = feedPaused() ? T('Paused', 'Em pausa', 'En pausa', 'En pause', 'Pausiert', 'In pausa') : sideName(feedCurrentSide());
  refs.ring.set(Math.floor((Math.min(stint, swapS) * 1000) / swapS));
  // Full after both breasts: twice "Switch breast after"
  refs.milk.set(Math.floor((Math.min(total, 2 * swapS) * 1000) / (2 * swapS)));

  // A shower of hearts at every full minute of the feed
  const minute = Math.floor(feedTotalSeconds() / 60);

  if (minute > refs.minute && !feedPaused()) {
    heartShower(refs.ringBox, 12);
  }
  refs.minute = minute;
  refs.breasts.set(feedCurrentSide(), feedPaused());
  refs.total.textContent = formatMmSs(feedTotalSeconds());
  refs.left.textContent = formatMmSs(feedSideSeconds(SIDE_LEFT));
  refs.right.textContent = formatMmSs(feedSideSeconds(SIDE_RIGHT));

  if (stint >= swapS) {
    refs.hint.textContent = T('You can switch breasts', 'Podes trocar de mama', 'Puedes cambiar de pecho', 'Vous pouvez changer de sein', 'Du kannst wechseln', 'Puoi cambiare seno');
  } else {
    const remaining = swapS - stint;
    const text = `${Math.floor(remaining / 60)}:${pad2(remaining % 60)}`;

    refs.hint.textContent = T(`Switch in ${text}`, `Troca em ${text}`, `Cambio en ${text}`, `Changement dans ${text}`, `Wechsel in ${text}`, `Cambio tra ${text}`);
  }
  if (refs.shownPaused !== feedPaused()) {
    const next = icon(feedPaused() ? 'play' : 'pause');

    refs.pauseIcon.replaceWith(next);
    refs.pauseIcon = next;
    refs.shownPaused = feedPaused();
  }
}

function sessionSwapCb() {
  clickSound();
  buzzerStop();
  alertClose();
  feedSwap();
  bump(sessionRefs.side);
  sessionTick();
  heartShower(sessionRefs.ringBox, 20);
}

function sessionBreastCb(side) {
  if (side !== feedCurrentSide()) {
    sessionSwapCb();
  }
}

function sessionPauseCb() {
  clickSound();
  feedTogglePause();
  sessionTick();
}

function sessionShow() {
  const root = screenRoot('session');
  const refs = {};
  const ringCard = card(root, 'session-ring', 0);
  const ringBox = add(ringCard, el('div', 'ring-box big'));

  refs.ring = makeRing(7);
  ringBox.appendChild(refs.ring.wrap);
  refs.milk = milkFill(ringBox);

  const center = add(ringBox, el('div', 'ring-center'));

  refs.side = label(center, 'body muted', '');
  refs.stint = label(center, 'huge', '00:00');
  refs.hint = label(center, 'small muted', '');

  refs.breasts = breasts(ringCard, 'session-breasts', sessionBreastCb);
  ringCard.style.position = 'relative';
  micButton(ringCard, 'session-mic');

  const totals = card(root, 'session-totals', 40);

  label(totals, 'small muted', 'Total');
  refs.total = label(totals, 'large primary-text', '00:00');

  const split = add(totals, el('div', 'totals-split'));
  const leftBox = add(split, el('div'));
  const rightBox = add(split, el('div'));

  label(leftBox, 'small muted', sideName(SIDE_LEFT));
  refs.left = label(leftBox, 'body', '00:00');
  label(rightBox, 'small muted', sideName(SIDE_RIGHT));
  refs.right = label(rightBox, 'body', '00:00');

  const swap = pop(buttonIcon(root, 'primary session-swap title', 'swap', T('Switch', 'Trocar', 'Cambiar', 'Changer', 'Wechseln', 'Cambia'), sessionSwapCb), 80);

  swap.style.fontSize = '';

  const actions = add(root, el('div', 'session-actions'));
  const pause = pop(button(actions, 'soft', undefined, sessionPauseCb), 120);

  refs.pauseIcon = pause.appendChild(icon('pause'));
  refs.shownPaused = false;
  pop(button(actions, 'accent body', T('Finish', 'Terminar', 'Terminar', 'Terminer', 'Beenden', 'Fine'), appFeedFinish), 140);

  refs.ringBox = ringBox;
  refs.minute = Math.floor(feedTotalSeconds() / 60);
  babySwitcher(root);
  sessionRefs = refs;
  loadScreen(root, -1);
  setTick(sessionTick);
}

// ---------------------------------------------------------------- Log

const TAB_FEEDS = 0;
const TAB_DIAPERS = 1;
const TAB_MOOD = 2;
const TAB_SLEEP = 3;
const TAB_VITD = 4;
const MAX_ROWS = 24;
const CHART_HEIGHT = 50;
const ADD_STEP_S = 300;
const ADD_MAX_BACK_S = 2 * 86400;

let logTab = TAB_FEEDS;
let napNowLabel = null;
let edit = null;

function formatWhen(epoch) {
  return `${dmyOf(epoch)} ${timeOf(epoch)}`;
}

function formatHms(seconds) {
  return `${pad2(Math.floor(seconds / 3600))}:${pad2(Math.floor(seconds / 60) % 60)}:${pad2(seconds % 60)}`;
}

function wordToday() {
  return T('Today', 'Hoje', 'Hoy', 'Aujourd\'hui', 'Heute', 'Oggi');
}

function wordCancel() {
  return T('Cancel', 'Cancelar', 'Cancelar', 'Annuler', 'Abbrechen', 'Annulla');
}

function wordDelete() {
  return T('Delete', 'Apagar', 'Borrar', 'Supprimer', 'Löschen', 'Elimina');
}

// Seven bars, today's on the right in the theme colour
function chart(parent, series) {
  const today = todayNumber();
  const values = [];
  const box = add(parent, el('div', 'chart'));

  for (let age = WEEK_DAYS - 1; age >= 0; age--) {
    values.push(appSeriesValue(series, today - age));
  }

  const peak = Math.max(1, ...values);

  for (const value of values) {
    add(box, el('i')).style.height = Math.max(5, Math.floor((value * CHART_HEIGHT) / peak)) + 'px';
  }
}

// "Today", a big value and its unit, on the left of the summary card
function summaryToday(parent, value, unit) {
  const box = add(parent, el('div', 'summary-today'));

  label(box, 'small muted', wordToday());

  const number = add(box, el('div', 'summary-number'));

  add(number, el('span', 'large primary-text', value));
  add(number, el('span', 'small muted', unit));
}

function counter(parent, name, value) {
  const box = add(parent, el('span', 'counter'));

  image(box, name);
  add(box, el('span', '', String(value)));
  return box;
}

function emptyState(parent, text) {
  const box = add(parent, el('div', 'log-empty'));

  mascot(box, MOOD_SLEEP);
  label(box, 'small muted', text);
}

function logRow(list, className, handler) {
  const row = add(list, el(handler ? 'button' : 'div', 'log-row ' + (className || '')));

  if (handler) {
    row.type = 'button';
    row.addEventListener('click', handler);
  }
  return row;
}

function showEditValues() {
  if (edit.startLabel !== null) {
    edit.startLabel.textContent = formatWhen(edit.start);
  }
  edit.leftLabel.textContent = `${edit.left} min`;
  edit.rightLabel.textContent = `${edit.right} min`;
}

function editStep(what, direction) {
  return function () {
    clickSound();
    if (what === 'start') {
      const now = clockNow();
      const latest = now - (now % ADD_STEP_S);

      edit.start = Math.max(now - ADD_MAX_BACK_S, Math.min(latest, edit.start + direction * ADD_STEP_S));
    } else {
      edit[what] = Math.max(0, Math.min(APP_MAX_FEED_MIN, edit[what] + direction));
    }
    showEditValues();
  };
}

function editStepper(parent, title, what) {
  const row = add(parent, el('div', 'edit-row'));

  label(row, 'body edit-title', title);
  holdRepeat(button(row, 'soft round', undefined, null), editStep(what, -1)).appendChild(icon('minus'));

  const value = label(row, 'body primary-text edit-value', '');

  holdRepeat(button(row, 'soft round', undefined, null), editStep(what, 1)).appendChild(icon('plus'));
  return value;
}

function editSaveCb() {
  if (edit.adding) {
    if (!appLogAdd(edit.start, edit.left, edit.right)) {
      return;
    }
  } else {
    appLogUpdate(edit.index, edit.left, edit.right);
  }
  alertClose();
  go(SCREEN_HISTORY);
}

function editDeleteCb() {
  appLogDelete(edit.index);
  alertClose();
  go(SCREEN_HISTORY);
}

function openEditor(title) {
  const panel = modal('edit');

  label(panel, 'title center', title);
  edit.startLabel = edit.adding ? editStepper(panel, T('Started', 'Início', 'Inicio', 'Début', 'Beginn', 'Inizio'), 'start') : null;
  edit.leftLabel = editStepper(panel, sideName(SIDE_LEFT), 'left');
  edit.rightLabel = editStepper(panel, sideName(SIDE_RIGHT), 'right');
  showEditValues();

  const row = add(panel, el('div', 'modal-buttons'));

  if (!edit.adding) {
    button(row, 'accent', wordDelete(), editDeleteCb);
  }
  button(row, 'soft', wordCancel(), alertClose);
  button(row, 'primary', T('Save', 'Guardar', 'Guardar', 'Valider', 'Speichern', 'Salva'), editSaveCb);
}

function historyEdit(index) {
  const record = history[index];

  if (record === undefined) {
    return;
  }
  edit = { adding: false, index: index, start: record.start, left: Math.floor(record.left / 60), right: Math.floor(record.right / 60) };

  const when = formatWhen(record.start);

  openEditor(T(`Feed: ${when}`, `Mamada: ${when}`, `Toma: ${when}`, `Tétée : ${when}`, `Stillen: ${when}`, `Poppata: ${when}`));
}

function historyAdd() {
  const now = clockNow();

  edit = { adding: true, index: -1, start: now - (now % ADD_STEP_S) - 6 * ADD_STEP_S, left: 10, right: 10 };
  openEditor(T('Add a feed', 'Adicionar mamada', 'Añadir toma', 'Ajouter une tétée', 'Stillen eintragen', 'Aggiungi poppata'));
}

function feedRowCb(index) {
  return function () {
    clickSound();
    historyEdit(index);
  };
}

function addRowCb() {
  clickSound();
  historyAdd();
}

function napRowCb(index) {
  return function () {
    const record = naps[index];

    if (record === undefined) {
      return;
    }
    clickSound();
    sleepHomeEditor(record, index);
  };
}

function showFeeds(summary, list) {
  const today = appToday();
  const balance = appBalance();
  const both = balance.left + balance.right;

  summary.classList.add('feeds-summary');

  const box = add(summary, el('div', 'summary-feeds'));

  label(box, 'small muted', wordToday());

  // Breastfeeds summary
  const breastGroup = add(box, el('div', 'summary-feed-group'));
  const breastLine = add(breastGroup, el('div', 'summary-feed-line'));

  add(breastLine, el('span', 'summary-count primary-text', String(today.breastFeeds)));
  add(breastLine, el('span', 'small muted', today.breastFeeds === 1 ? T(`feed`, `mamada`, `toma`, `tétée`, `Mahlzeit`, `poppata`) : T(`feeds`, `mamadas`, `tomas`, `tétées`, `Mahlzeiten`, `poppate`)));
  add(breastLine, el('span', 'small muted', '·'));
  add(breastLine, el('span', 'small', clockFormatDuration(today.feedSeconds)));

  // Left and right balance over the last seven days
  const row = add(breastGroup, el('div', 'balance small muted'));

  add(row, el('span', '', T('L', 'E', 'I', 'G', 'L', 'S')));

  const bar = add(row, el('span', 'balance-bar' + (both === 0 ? ' empty' : '')));

  if (both !== 0) {
    add(bar, el('i')).style.width = Math.round((balance.left * 100) / both) + '%';
  }
  add(row, el('span', '', T('R', 'D', 'D', 'D', 'R', 'D')));

  // Bottles summary
  const bottleGroup = add(box, el('div', 'summary-feed-group summary-feed-sep'));
  const bottleLine = add(bottleGroup, el('div', 'summary-feed-line'));

  add(bottleLine, el('span', 'summary-count primary-text', String(today.bottles)));
  add(bottleLine, el('span', 'small muted', today.bottles === 1 ? T(`bottle`, `biberão`, `biberón`, `biberon`, `Fläschchen`, `biberon`) : T(`bottles`, `biberões`, `biberones`, `biberons`, `Fläschchen`, `biberon`)));
  add(bottleLine, el('span', 'small muted', '·'));
  add(bottleLine, el('span', 'small', `${today.bottleMl} ml`));

  chart(summary, SERIES_FEEDS);

  const addRow = add(list, el('div', 'log-add-row'));

  add(logRow(addRow, 'add', addRowCb), el('span', 'small', T('+  Add a feed', '+  Adicionar mamada', '+  Añadir toma', '+  Ajouter une tétée', '+  Stillen eintragen', '+  Aggiungi poppata')));
  add(logRow(addRow, 'add', homeBottleCb), el('span', 'small', T('+  Add a bottle', '+  Adicionar biberão', '+  Añadir biberón', '+  Ajouter un biberon', '+  Fläschchen eintragen', '+  Aggiungi biberon')));

  // Breastfeeds and bottles together, newest first
  const entries = history.map(function (record, i) {
    return { start: record.start, index: i, bottle: null };
  }).concat(moreList('bottles').map(function (record) {
    return { start: record.start, index: -1, bottle: record };
  })).sort(function (a, b) {
    return b.start - a.start;
  }).slice(0, MAX_ROWS);

  let prevDay = null;

  for (const entry of entries) {
    const entryDay = clockDayNumber(entry.start);
    const rowClass = prevDay !== null && entryDay !== prevDay ? 'day-gap' : '';

    prevDay = entryDay;
    if (entry.bottle !== null) {
      const bottle = entry.bottle;
      const rowB = logRow(list, rowClass, function () {
        clickSound();
        bottleHomeEditor(bottle);
      });

      add(rowB, el('span', '', formatWhen(bottle.start)));
      add(rowB, el('span', 'muted', `${T('Bottle', 'Biberão', 'Biberón', 'Biberon', 'Fläschchen', 'Biberon')} · ${bottle.kind === 'formula' ? T('Formula', 'Fórmula', 'Fórmula', 'Lait inf.', 'Pre', 'Artificiale') : T('Breast milk', 'Materno', 'Materna', 'Maternel', 'Muttermilch', 'Materno')}`));
      add(rowB, el('span', 'total', `${bottle.ml} ml`));
      continue;
    }

    const i = entry.index;
    const record = history[i];
    const row2 = logRow(list, rowClass, feedRowCb(i));
    const leftMin = Math.floor(record.left / 60);
    const rightMin = Math.floor(record.right / 60);

    add(row2, el('span', '', formatWhen(record.start)));
    add(row2, el('span', 'muted', T(`L ${leftMin}  R ${rightMin}`, `E ${leftMin}  D ${rightMin}`, `I ${leftMin}  D ${rightMin}`, `G ${leftMin}  D ${rightMin}`, `L ${leftMin}  R ${rightMin}`, `S ${leftMin}  D ${rightMin}`)));
    add(row2, el('span', 'total', `${Math.floor((record.left + record.right) / 60)} min`));
  }
  if (history.length === 0 && moreList('bottles').length === 0) {
    emptyState(list, T('No feeds logged yet', 'Ainda sem mamadas registadas', 'Aún no hay tomas registradas', 'Aucune tétée enregistrée', 'Noch kein Stillen erfasst', 'Nessuna poppata registrata'));
  }
}

function napTick() {
  if (napNowLabel !== null && state.nap_start !== 0) {
    napNowLabel.textContent = formatHms(Math.max(0, clockNow() - state.nap_start));
  }
}

function showSleep(summary, list) {
  const today = appToday();
  const unit = `${today.naps} ${today.naps === 1 ? T('nap', 'sesta', 'siesta', 'sieste', 'Schläfchen', 'nanna') : T('naps', 'sestas', 'siestas', 'siestes', 'Schläfchen', 'nanne')}`;

  summaryToday(summary, clockFormatDuration(today.sleepSeconds), unit);

  const mid = add(summary, el('div', 'summary-mid'));

  napNowLabel = null;
  if (state.nap_start !== 0) {
    label(mid, 'small muted', T('Sleeping now', 'A dormir agora', 'Durmiendo ahora', 'Dort en ce moment', 'Schläft gerade', 'Dorme adesso'));
    napNowLabel = label(mid, 'body', '');
    floatUp(mid, 'art_zzz', 1, 'nap-zzz').style.cssText = 'position:absolute;left:84px;top:22px';
  } else if (state.last_nap_seconds !== 0) {
    label(mid, 'small muted', T('Last nap', 'Última sesta', 'Última siesta', 'Dernière sieste', 'Letztes Schläfchen', 'Ultima nanna'));
    label(mid, 'body', clockFormatDuration(state.last_nap_seconds));
  }
  chart(summary, SERIES_SLEEP);

  add(logRow(list, 'add', homeSleepLogCb), el('span', 'small', T('+  Add sleep', '+  Adicionar sono', '+  Añadir sueño', '+  Ajouter un sommeil', '+  Schlaf eintragen', '+  Aggiungi sonno')));

  let prevDay = null;

  for (let i = 0; i < naps.length; i++) {
    const record = naps[i];
    const entryDay = clockDayNumber(record.start);
    const rowClass = prevDay !== null && entryDay !== prevDay ? 'nap day-gap' : 'nap';

    prevDay = entryDay;
    const row = logRow(list, rowClass, napRowCb(i));

    image(row, 'art_zzz');
    add(row, el('span', '', `${formatWhen(record.start)} – ${timeOf(record.start + record.seconds)}`));
    add(row, el('span', 'total', clockFormatDuration(record.seconds)));
  }
  if (naps.length === 0) {
    emptyState(list, T('No naps logged yet', 'Ainda sem sestas registadas', 'Aún no hay siestas registradas', 'Aucune sieste enregistrée', 'Noch kein Schläfchen erfasst', 'Nessuna nanna registrata'));
  }
}

function diaperDetailRow(parent, kindText, items) {
  const row = add(parent, el('div', 'diaper-entry-detail small'));

  add(row, el('span', 'diaper-entry-kind', kindText));

  const tags = add(row, el('div', 'diaper-entry-tags'));

  for (const item of items) {
    if (!item.value) {
      continue;
    }

    const tag = add(tags, el('span', 'diaper-entry-tag'));

    add(tag, el('span', 'muted', `${item.label}:`));
    if (item.hex) {
      const dot = add(tag, el('span', 'poop-dot' + (item.warn ? ' warn' : '')));

      dot.style.background = item.hex;
    }
    add(tag, el('span', item.warn ? 'primary-text' : '', item.value));
  }
}

function showDiapers(summary, list) {
  const today = appToday();
  const total = today.wet + today.dirty;
  const number = todayNumber();

  summaryToday(summary, String(total), total === 1 ? T('diaper', 'fralda', 'pañal', 'couche', 'Windel', 'pannolino') : T('diapers', 'fraldas', 'pañales', 'couches', 'Windeln', 'pannolini'));

  const mid = add(summary, el('div', 'summary-mid counters'));

  counter(mid, 'art_drop', today.wet);
  counter(mid, 'art_poop', today.dirty);
  chart(summary, SERIES_DIAPERS);

  add(logRow(list, 'add', homeDiaperCb), el('span', 'small', T('+  Add diapers', '+  Adicionar fraldas', '+  Añadir pañales', '+  Ajouter des couches', '+  Windeln eintragen', '+  Aggiungi pannolini')));

  const entries = moreList('diapers').slice(0, 60);
  let shown = 0;

  if (entries.length > 0) {
    const labelAmount = T(`Amount`, `Quantidade`, `Cantidad`, `Quantité`, `Menge`, `Quantità`);
    const labelColour = T(`Colour`, `Cor`, `Color`, `Couleur`, `Farbe`, `Colore`);
    const labelConsistency = T(`Consistency`, `Consistência`, `Consistencia`, `Consistance`, `Konsistenz`, `Consistenza`);
    let prevDay = null;

    label(list, 'small muted log-section-title', T('Diaper log', 'Registo de fraldas', 'Registro de pañales', 'Journal des couches', 'Windelprotokoll', 'Registro pannolini'));
    for (const record of entries) {
      const entryDay = clockDayNumber(record.start);
      const rowClass = prevDay !== null && entryDay !== prevDay ? 'diaper-entry day-gap' : 'diaper-entry';

      prevDay = entryDay;
      const row = logRow(list, rowClass, function () {
        clickSound();
        diaperHomeEditor(record);
      });
      const icons = add(row, el('div', 'diaper-entry-icons'));
      const dropSlot = add(icons, el('span', 'diaper-entry-icon-slot'));
      const poopSlot = add(icons, el('span', 'diaper-entry-icon-slot'));

      if (record.wet) {
        image(dropSlot, 'art_drop');
      }
      if (record.dirty) {
        image(poopSlot, 'art_poop');
      }

      const main = add(row, el('div', 'diaper-entry-main'));
      const top = add(main, el('div', 'diaper-entry-top'));

      add(top, el('span', '', formatWhen(record.start)));
      if (record.wet) {
        const pColor = peeColor(record.peeColor);

        diaperDetailRow(main, T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`), [
          { label: labelAmount, value: optionLabel(peeAmountOptions(), record.peeAmount) },
          { label: labelColour, value: peeColorName(record.peeColor), hex: pColor.hex, warn: Boolean(pColor.warn) },
        ]);
      }
      if (record.dirty) {
        const warn = poopWarn(record.poopColor, entryDay);

        diaperDetailRow(main, T(`Poop`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`), [
          { label: labelColour, value: poopColorName(record.poopColor), hex: poopColor(record.poopColor).hex, warn: warn },
          { label: labelConsistency, value: optionLabel(poopTextureOptions(), record.poopTexture) },
          { label: labelAmount, value: optionLabel(poopAmountOptions(), record.poopAmount) },
        ]);
      }
      if (record.note) {
        label(main, 'small muted', record.note);
      }
      shown++;
    }
  }

  // Only the days with something logged: a day cleared with "Delete" goes away
  let daysShown = 0;

  for (let age = 0; age < DAY_LENGTH; age++) {
    const day = storeDayFind(number - age);

    if (day === null || day.wet + day.dirty === 0) {
      continue;
    }
    if (entries.length > 0 && daysShown === 0) {
      label(list, 'small muted log-section-title', T('Daily totals', 'Totais por dia', 'Totales por día', 'Totaux par jour', 'Tagessummen', 'Totali giornalieri'));
    }

    const row = logRow(list, 'day', dayEditCb(number - age));

    add(row, el('span', '', dayName(number - age)));
    counter(row, 'art_drop', day.wet);
    const dirty = counter(row, 'art_poop', day.dirty);

    if (day.dirty > 0 && day.poop) {
      const dot = add(dirty, el('span','poop-dot' + (poopWarn(day.poop, number - age) ? ' warn' : '')));

      dot.style.background = poopColor(day.poop).hex;
      dot.title = poopColorName(day.poop);
    }
    daysShown++;
    shown++;
  }
  if (shown === 0) {
    emptyState(list, T('No diapers logged yet', 'Ainda sem fraldas registadas', 'Aún no hay pañales registrados', 'Aucune couche enregistrée', 'Noch keine Windeln erfasst', 'Nessun pannolino registrato'));
  }
}

// "Today", or "Sat, 14 Nov": day numbers count local days from the epoch (clockDayNumber)
function dayName(number) {
  return dmy(number);
}

// Diapers of one day: correct or clear the counters
function dayEditCb(number) {
  return function () {
    clickSound();
    dayEditor(number, false);
  };
}

// ---- Poop colour of a day (diaper editor and report). '' = normal (mustard yellow, the usual
// colour of a breastfed baby). `warn`: worth showing the doctor (black only after the first days,
// when it is no longer meconium). Kept per day in `day.poop`, synced like the counters (day.mt.poop).
const POOP_COLORS = [
  { id: '', hex: '#d8a62a', name: [`Normal (yellow)`, `Normal (amarelo)`, `Normal (amarillo)`, `Normal (jaune)`, `Normal (gelb)`, `Normale (giallo)`] },
  { id: 'green', hex: '#7a9a3a', name: [`Green`, `Verde`, `Verde`, `Vert`, `Grün`, `Verde`] },
  { id: 'brown', hex: '#8a5a2e', name: [`Brown`, `Castanho`, `Marrón`, `Marron`, `Braun`, `Marrone`] },
  { id: 'orange', hex: '#e08a2c', name: [`Orange`, `Laranja`, `Naranja`, `Orange`, `Orange`, `Arancione`] },
  { id: 'black', hex: '#2e2a28', warn: 'late', name: [`Black`, `Preto`, `Negro`, `Noir`, `Schwarz`, `Nero`] },
  { id: 'red', hex: '#c0392b', warn: 'always', name: [`Red`, `Vermelho`, `Rojo`, `Rouge`, `Rot`, `Rosso`] },
  { id: 'white', hex: '#e6e2d6', warn: 'always', name: [`White / grey`, `Branco / cinzento`, `Blanco / gris`, `Blanc / gris`, `Weiß / grau`, `Bianco / grigio`] },
];

function poopColor(id) {
  return POOP_COLORS.find(function (color) {
    return color.id === (id || '');
  }) || POOP_COLORS[0];
}

function poopColorName(id) {
  return poopColor(id).name[langCurrent()];
}

// A colour to show the doctor on that day (black is normal in the first days: meconium)
function poopWarn(id, day) {
  const color = poopColor(id);

  return color.warn === 'always' || (color.warn === 'late' && day - babyBornDay() > 4);
}

// The round swatches of the editor; `values.poop` changes on a tap
function poopPicker(panel, values) {
  const row = add(panel, el('div', 'edit-row poop-row'));
  const head = add(row, el('div', 'edit-title day-edit-title'));

  image(head, 'art_poop');
  add(head, el('span', 'body', T(`Colour`, `Cor`, `Color`, `Couleur`, `Farbe`, `Colore`)));

  const swatches = add(row, el('div', 'poop-swatches'));
  const name = label(panel, 'small muted center poop-name', '');

  function paint() {
    for (const node of swatches.children) {
      node.classList.toggle('on', node.dataset.id === (values.poop || ''));
    }
    name.textContent = poopColorName(values.poop);
    name.classList.toggle('primary-text', poopWarn(values.poop, values.day));
  }

  for (const color of POOP_COLORS) {
    const swatch = add(swatches, el('button', 'poop-swatch'));

    swatch.type = 'button';
    swatch.dataset.id = color.id;
    swatch.style.background = color.hex;
    swatch.setAttribute('aria-label', color.name[langCurrent()]);
    swatch.addEventListener('click', function poopSwatchCb() {
      clickSound();
      values.poop = color.id;
      paint();
    });
  }
  paint();
  return { row: row, name: name, paint: paint };
}

// Diapers of one day: correct, clear, or (adding) pick a day of the last week
function dayEditor(start, adding) {
  let number = start;
  const values = {};
  const labels = {};
  const panel = modal('edit');
  const title = label(panel, 'title center', '');
  let dayLabel = null;

  let picker = null;

  // The colour row only while there is a dirty diaper that day
  function colourShown() {
    if (picker !== null) {
      picker.row.hidden = values.dirty === 0;
      picker.name.hidden = values.dirty === 0;
    }
  }

  function load() {
    const day = storeDayFind(number);

    for (const key of ['wet', 'dirty']) {
      values[key] = day !== null ? day[key] : 0;
      if (labels[key]) {
        labels[key].textContent = String(values[key]);
      }
    }
    values.water = 0;
    values.poop = day !== null && day.poop ? day.poop : '';
    values.day = number;
    if (picker !== null) {
      picker.paint();
      colourShown();
    }
    title.textContent = adding ? T('Add diapers', 'Adicionar fraldas', 'Añadir pañales', 'Ajouter des couches', 'Windeln eintragen', 'Aggiungi pannolini') : T(`Diapers: ${dayName(number)}`, `Fraldas: ${dayName(number)}`, `Pañales: ${dayName(number)}`, `Couches : ${dayName(number)}`, `Windeln: ${dayName(number)}`, `Pannolini: ${dayName(number)}`);
    if (dayLabel !== null) {
      dayLabel.textContent = dayName(number);
    }
  }

  if (adding) {
    const row = add(panel, el('div', 'edit-row'));
    const today = todayNumber();
    const move = (direction) => function () {
      clickSound();
      number = Math.max(today - (WEEK_DAYS - 1), Math.min(today, number + direction));
      load();
    };

    label(row, 'body edit-title', T('Day', 'Dia', 'Día', 'Jour', 'Tag', 'Giorno'));
    button(row, 'soft round', undefined, move(-1)).appendChild(icon('minus'));
    dayLabel = label(row, 'body primary-text edit-value', '');
    button(row, 'soft round', undefined, move(1)).appendChild(icon('plus'));
  }

  const rows = [
    ['wet', 'art_drop', T('Wet', 'Xixi', 'Pis', 'Pipi', 'Nass', 'Pipì')],
    ['dirty', 'art_poop', T('Dirty', 'Cocó', 'Caca', 'Selles', 'Stuhl', 'Cacca')],
  ];

  for (const [key, picture, text] of rows) {
    const row = add(panel, el('div', 'edit-row'));
    const head = add(row, el('div', 'edit-title day-edit-title'));

    image(head, picture);
    add(head, el('span', 'body', text));
    holdRepeat(button(row, 'soft round', undefined, null), dayStep(values, labels, key, -1, colourShown)).appendChild(icon('minus'));
    labels[key] = label(row, 'body primary-text edit-value', '');
    holdRepeat(button(row, 'soft round', undefined, null), dayStep(values, labels, key, 1, colourShown)).appendChild(icon('plus'));
    if (key === 'dirty') {
      picker = poopPicker(panel, values);
    }
  }
  load();

  const buttons = add(panel, el('div', 'modal-buttons'));

  if (!adding) {
    button(buttons, 'accent', wordDelete(), function () {
      daySave(number, { wet: 0, dirty: 0, water: 0, poop: '' });
    });
  }
  button(buttons, 'soft', wordCancel(), alertClose);
  button(buttons, 'primary', T('Save', 'Guardar', 'Guardar', 'Valider', 'Speichern', 'Salva'), function () {
    daySave(number, values);
  });
}

function dayStep(values, labels, key, direction, changed) {
  return function () {
    clickSound();
    values[key] = Math.max(0, Math.min(99, values[key] + direction));
    labels[key].textContent = String(values[key]);
    if (changed) {
      changed();
    }
  };
}

// What a day keeps (each field has its own change time in day.mt)
const DAY_FIELDS = ['wet', 'dirty', 'water', 'poop'];

function daySave(number, values) {
  const day = storeDay(number);
  const now = Date.now();

  // No dirty diaper: no colour either
  if (values.dirty === 0) {
    values.poop = '';
  }
  for (const key of DAY_FIELDS) {
    if (values[key] === undefined) {
      continue;
    }

    const current = day[key] === undefined ? (key === 'poop' ? '' : 0) : day[key];

    if (current !== values[key]) {
      day[key] = values[key];
      day.mt[key] = now;
    }
  }
  persist();
  alertClose();
  go(SCREEN_HISTORY);
}

function tabCb(tab) {
  return function () {
    clickSound();
    logTab = tab;
    go(SCREEN_HISTORY);
  };
}

function historyShow() {
  const root = screenRoot('log');
  const tabs = add(root, el('div', 'segment log-tabs'));
  const names = [
    T(`Feeds/Bottles`, `Mamadas/Biberões`, `Tomas/Biberones`, `Tétées/Biberons`, `Stillen/Flasche`, `Poppate/Biberon`),
    T(`Diapers`, `Fraldas`, `Pañales`, `Couches`, `Windeln`, `Pannolini`),
    T(`Mood`, `Disposição`, `Ánimo`, `Humeur`, `Befinden`, `Umore`),
    T(`Sleep`, `Sono`, `Sueño`, `Sommeil`, `Schlaf`, `Sonno`),
  ];

  for (let i = 0; i < names.length; i++) {
    button(tabs, i === logTab ? 'on' : '', names[i], tabCb(i));
  }

  const vitdTabBtn = button(tabs, 'log-tab-vitd' + (logTab === TAB_VITD ? ' on' : '') + (vitdGiven(todayNumber()) ? ' vitd-done' : ''), undefined, tabCb(TAB_VITD));
  const vitdLabel = T(`Vitamin D`, `Vitamina D`, `Vitamina D`, `Vitamine D`, `Vitamin D`, `Vitamina D`);

  vitdTabBtn.setAttribute('aria-label', vitdLabel);
  vitdTabBtn.setAttribute('title', vitdLabel);
  vitdTabBtn.appendChild(icon('vitd'));
  add(vitdTabBtn, el('span', '', 'D'));

  const summary = card(root, 'log-summary', 0);
  const list = pop(add(root, el('div', 'log-list')), 60);

  napNowLabel = null;
  if (logTab === TAB_DIAPERS) {
    showDiapers(summary, list);
  } else if (logTab === TAB_MOOD) {
    showMood(summary, list);
  } else if (logTab === TAB_SLEEP) {
    showSleep(summary, list);
  } else if (logTab === TAB_VITD) {
    showVitd(summary, list);
  } else {
    showFeeds(summary, list);
  }
  loadScreen(root, 1);
  setTick(napTick);
}

// ---------------------------------------------------------------- Extras

const LIGHT_COLORS = ['#FF0000', '#FF5A00', '#FFB040', '#FF4F9A', '#A060FF', '#2F6BFF', '#20D060', '#FFFFFF'];
const LULLABY_MINUTES = [5, 15, 30];
const LIGHT_PANEL_HIDE_MS = 8000;

let extrasRefs = null;
let lullaby = null;
let lightRefs = null;

function lullabyUpdate() {
  if (lullaby === null || !lullaby.chips.isConnected) {
    return;
  }
  if (lullaby.song !== null) {
    lullaby.song.textContent = songName(config.lullaby_song);
  }
  if (lullabyPlaying()) {
    lullaby.chips.hidden = true;
    lullaby.stop.hidden = false;
    lullaby.stopText.textContent = formatMmSs(buzzerLoopRemainingS());
    return;
  }
  lullaby.chips.hidden = false;
  lullaby.stop.hidden = true;
  for (let i = 0; i < LULLABY_MINUTES.length; i++) {
    const on = LULLABY_MINUTES[i] === config.lullaby_min;

    lullaby.buttons[i].classList.toggle('primary', on);
    lullaby.buttons[i].classList.toggle(lullaby.offClass, !on);
  }
}

function lullabyStartCb(minutes) {
  return function () {
    appLullabyPlay(minutes);
    lullabyUpdate();
  };
}

function lullabyStopCb() {
  if (lullabyPlaying()) {
    buzzerStop();
  }
  lullabyUpdate();
}

// The next song; one that is playing goes on with the new tune for the time left
function lullabySongCb() {
  lullabyStep(1);
}

// The previous or next song; one that is playing goes on with the new tune for the time left
function lullabyStep(direction) {
  const playing = lullabyPlaying();
  const left = buzzerLoopRemainingS();

  config.lullaby_song = (config.lullaby_song + direction + LULLABIES.length) % LULLABIES.length;
  storeSaveConfig();
  if (playing) {
    buzzerPlayFor(lullabyMelody(), left);
  } else {
    clickSound();
  }
  lullabyUpdate();
}

// ‹ name ›: the arrows change the song or the sound right on the card (also while it plays)
function pickerRow(parent, nameEl, arrowClass, step) {
  const row = add(parent, el('div', 'picker-row'));
  const prev = button(row, arrowClass + ' picker-arrow', '‹', function () {
    step(-1);
  });

  prev.setAttribute('aria-label', T(`Previous`, `Anterior`, `Anterior`, `Précédent`, `Zurück`, `Precedente`));
  row.appendChild(nameEl);

  const next = button(row, arrowClass + ' picker-arrow', '›', function () {
    step(1);
  });

  next.setAttribute('aria-label', T(`Next`, `Seguinte`, `Siguiente`, `Suivant`, `Weiter`, `Successivo`));
  return row;
}

// Three "minutes" buttons that turn into one stop button while it plays
function lullabyCreate(parent, offClass, songLabel) {
  const chips = add(parent, el('div', 'lullaby-chips'));
  const buttons = [];

  for (const minutes of LULLABY_MINUTES) {
    buttons.push(button(chips, offClass, `${minutes}'`, lullabyStartCb(minutes)));
  }

  const stop = buttonIcon(parent, 'primary lullaby-stop', 'stop', '', lullabyStopCb);

  lullaby = { chips: chips, buttons: buttons, stop: stop, stopText: stop.lastChild, song: songLabel, offClass: offClass };
  lullabyUpdate();
}

function extrasTick() {
  const refs = extrasRefs;

  if (refs === null) {
    return;
  }
  lullabyUpdate();
  soundsUpdate();
  extrasTickCount++;
  if (lullabyPlaying() && extrasTickCount % 2 === 0 && refs.music && !refs.music.closest('[hidden]')) {
    notesFloat(refs.music, 2);
  }
}

let extrasTickCount = 0;
let extrasTab = 'all';

function extrasCard(parent, index, iconName, title, extraClass) {
  const node = card(parent, 'extra' + (extraClass ? ' ' + extraClass : ''), index * 30);
  const head = add(node, el('div', 'extra-head'));

  image(head, iconName);
  label(head, 'small', title);
  return add(node, el('div', 'extra-body'));
}

function extrasSection(parent, group, title) {
  const sec = add(parent, el('section', 'extras-section'));

  sec.dataset.group = group;
  label(sec, 'extras-sec-title', title);
  return sec;
}

function extrasPageMenu(parent, ids, delayMs) {
  const valid = ids.filter(function (id) {
    return Boolean(PAGES[id]);
  });

  if (valid.length === 0) {
    return;
  }

  const menu = card(parent, 'extras-menu', delayMs);

  for (const id of valid) {
    const page = PAGES[id];
    const item = add(menu, el('button', 'extras-item'));

    item.type = 'button';
    item.addEventListener('click', function () {
      openPage(id);
    });
    image(item, pageIcon(page));

    const text = add(item, el('div', 'extras-item-text'));

    add(text, el('span', 'body', page.title()));
    if (page.note) {
      add(text, el('span', 'small muted', page.note()));
    }
    add(item, el('span', 'extras-item-arrow', '›'));
  }
}

function extrasShow() {
  const root = screenRoot('extras');
  const refs = {};
  const sections = [];

  // Filter tabs at the top so the parent can view everything or jump straight to one category
  const tabs = add(root, el('div', 'segment extras-tabs'));
  const tabButtons = {};
  const tabDefs = [
    ['all', T('All', 'Tudo', 'Todo', 'Tout', 'Alle', 'Tutto')],
    ['night', T('Night', 'Noite', 'Noche', 'Nuit', 'Nacht', 'Notte')],
    ['track', T('Tracking', 'Saúde', 'Seguimiento', 'Suivi', 'Verlauf', 'Salute')],
    ['memory', T('Memories', 'Memórias', 'Recuerdos', 'Souvenirs', 'Erinnerungen', 'Ricordi')],
  ];

  if (!tabDefs.some(function (item) {
    return item[0] === extrasTab;
  })) {
    extrasTab = 'all';
  }

  function applyTab() {
    for (const [id] of tabDefs) {
      tabButtons[id].classList.toggle('on', id === extrasTab);
    }
    for (const sec of sections) {
      sec.hidden = extrasTab !== 'all' && sec.dataset.group !== extrasTab;
    }
  }

  for (const [id, text] of tabDefs) {
    tabButtons[id] = button(tabs, id === extrasTab ? 'on' : '', text, function () {
      clickSound();
      extrasTab = id;
      applyTab();
    });
  }

  // ---- 1. Night & comfort
  const nightSec = extrasSection(root, 'night', T('Night & comfort', 'Noite e calma', 'Noche y calma', 'Nuit et calme', 'Nacht & Ruhe', 'Notte e relax'));

  sections.push(nightSec);

  const nightGrid = add(nightSec, el('div', 'extras-grid'));
  const light = extrasCard(nightGrid, 0, 'art_star', T('Night light', 'Luz de presença', 'Luz nocturna', 'Veilleuse', 'Nachtlicht', 'Luce notturna'), 'extra-wide');
  const lightButton = button(light, 'body', T('Turn on', 'Ligar', 'Encender', 'Allumer', 'Einschalten', 'Accendi'), extrasLightCb);

  lightButton.style.background = lightColor();
  lightButton.style.color = textOn(lightColor());

  const music = extrasCard(nightGrid, 1, 'art_note', T('Lullaby', 'Canção de embalar', 'Canción de cuna', 'Berceuse', 'Schlaflied', 'Ninna nanna'), 'extra-wide');
  const song = el('button', 'song-name');

  song.type = 'button';
  song.addEventListener('click', lullabySongCb);
  pickerRow(music, song, 'soft', lullabyStep);
  lullabyCreate(music, 'soft', song);

  const sounds = extrasCard(nightGrid, 2, 'art_zzz', T(`Sleep sounds`, `Sons para dormir`, `Sonidos para dormir`, `Sons pour dormir`, `Einschlafgeräusche`, `Suoni per dormire`), 'extra-wide');

  soundsCreate(sounds, 'soft');
  refs.music = music;

  // ---- 2 & 3. Baby tracking, health, memories and reports (clean grouped menu lists)
  const trackIds = ['milk', 'growth', 'reminders', 'stats'];
  const memoryIds = ['diary', 'report', 'history'];
  const restIds = PAGE_ORDER.filter(function (id) {
    return trackIds.indexOf(id) < 0 && memoryIds.indexOf(id) < 0;
  });

  const trackSec = extrasSection(root, 'track', T('Tracking & health', 'Acompanhamento', 'Seguimiento', 'Suivi et santé', 'Entwicklung & Gesundheit', 'Monitoraggio e salute'));

  sections.push(trackSec);
  extrasPageMenu(trackSec, trackIds, 120);

  const memSec = extrasSection(root, 'memory', T('Memories & reports', 'Memórias e relatórios', 'Recuerdos e informes', 'Souvenirs et rapports', 'Erinnerungen & Berichte', 'Ricordi e resoconti'));

  sections.push(memSec);
  extrasPageMenu(memSec, memoryIds.concat(restIds), 160);

  applyTab();
  extrasRefs = refs;
  loadScreen(root, 2);
  setTick(extrasTick);
}

// ---------------------------------------------------------------- Pages (opened from Extras)

// id -> { icon, title(), note(), show(root) }; each feature registers its page; Extras lists them
const PAGES = {};
const PAGE_ORDER = [];
let pageId = '';

function pageRegister(id, page) {
  PAGES[id] = page;
  PAGE_ORDER.push(id);
}

function pageIcon(page) {
  return typeof page.icon === 'function' ? page.icon() : page.icon;
}

function openPage(id) {
  clickSound();
  pageId = id;
  go(SCREEN_PAGE);
}

function pageBackCb() {
  clickSound();
  go(SCREEN_EXTRAS);
}

function pageShow() {
  const page = PAGES[pageId];

  if (!page) {
    go(SCREEN_EXTRAS);
    return;
  }

  const root = screenRoot('page page-' + pageId);
  const head = add(root, el('div', 'page-head'));
  const back = button(head, 'soft round', '‹', pageBackCb);

  back.setAttribute('aria-label', T(`Back`, `Voltar`, `Atrás`, `Retour`, `Zurück`, `Indietro`));
  image(head, pageIcon(page));
  label(head, 'title', page.title());
  page.show(root);
  loadScreen(root, 2);
}

// ---------------------------------------------------------------- Sleep sounds (Web Audio, no files)

const SOUND_MINUTES = [15, 30, 60, 0];
const SOUND_GAIN = [0.16, 0.32, 0.55];
let soundGraph = null;
let soundUntil = 0;
let soundTimer = null;
let soundsUi = null;

function soundNames() {
  return [
    T(`White noise`, `Ruído branco`, `Ruido blanco`, `Bruit blanc`, `Weißes Rauschen`, `Rumore bianco`),
    T(`Rain`, `Chuva`, `Lluvia`, `Pluie`, `Regen`, `Pioggia`),
    T(`Waves`, `Ondas do mar`, `Olas`, `Vagues`, `Meereswellen`, `Onde`),
    T(`Heartbeat`, `Coração da mãe`, `Latido`, `Battements de cœur`, `Herzschlag`, `Battito`),
    T(`Shush`, `Shhh`, `Shhh`, `Chut`, `Schhh`, `Shhh`),
  ];
}

function noiseBuffer(kind) {
  const ctx = audioContext;
  const length = ctx.sampleRate * 4;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;

  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;

    if (kind === 'brown') {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    } else if (kind === 'pink') {
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.16;
    } else {
      data[i] = white * 0.5;
    }
  }
  return buffer;
}

function noiseSource(kind) {
  const source = audioContext.createBufferSource();

  source.buffer = noiseBuffer(kind);
  source.loop = true;
  return source;
}

// A slow wave on a gain (waves, shush): base +- depth, period in seconds
function lfo(target, base, depth, seconds) {
  const osc = audioContext.createOscillator();
  const amount = audioContext.createGain();

  target.gain.value = base;
  osc.frequency.value = 1 / seconds;
  amount.gain.value = depth;
  osc.connect(amount);
  amount.connect(target.gain);
  osc.start();
  return osc;
}

function soundBuild(id, out) {
  const ctx = audioContext;
  const nodes = [];
  const filter = function (type, frequency, q) {
    const node = ctx.createBiquadFilter();

    node.type = type;
    node.frequency.value = frequency;
    if (q) {
      node.Q.value = q;
    }
    return node;
  };

  if (id === 0) {
    const source = noiseSource('white');
    const soft = filter('lowpass', 9000);

    source.connect(soft);
    soft.connect(out);
    nodes.push(source);
  } else if (id === 1) {
    const source = noiseSource('pink');
    const high = filter('highpass', 300);
    const low = filter('lowpass', 7000);
    const drops = ctx.createGain();

    source.connect(high);
    high.connect(low);
    low.connect(drops);
    drops.connect(out);
    nodes.push(source, lfo(drops, 0.85, 0.15, 3.3));
  } else if (id === 2) {
    const source = noiseSource('brown');
    const low = filter('lowpass', 900);
    const swell = ctx.createGain();

    source.connect(low);
    low.connect(swell);
    swell.connect(out);
    nodes.push(source, lfo(swell, 0.55, 0.45, 8));
  } else if (id === 3) {
    // The womb: a low whoosh and a calm heartbeat (lub-dub, 66 per minute)
    const bed = noiseSource('brown');
    const low = filter('lowpass', 260);
    const bedGain = ctx.createGain();

    bedGain.gain.value = 0.35;
    bed.connect(low);
    low.connect(bedGain);
    bedGain.connect(out);
    nodes.push(bed);

    const beat = ctx.createGain();

    beat.gain.value = 0;
    beat.connect(out);

    const osc = ctx.createOscillator();

    osc.type = 'sine';
    osc.frequency.value = 52;
    osc.connect(beat);
    osc.start();
    nodes.push(osc);

    let next = ctx.currentTime + 0.2;
    const thump = function (at, level) {
      beat.gain.setValueAtTime(0, at);
      beat.gain.linearRampToValueAtTime(level, at + 0.025);
      beat.gain.exponentialRampToValueAtTime(0.001, at + 0.18);
    };
    const schedule = function () {
      while (next < ctx.currentTime + 1.5) {
        thump(next, 1.6);
        thump(next + 0.28, 1.1);
        next += 60 / 66;
      }
    };

    schedule();
    nodes.push({ timer: setInterval(schedule, 500) });
  } else {
    const source = noiseSource('white');
    const band = filter('bandpass', 2600, 0.7);
    const breath = ctx.createGain();

    source.connect(band);
    band.connect(breath);
    breath.connect(out);
    nodes.push(source, lfo(breath, 0.5, 0.5, 1.8));
  }
  return nodes;
}

function soundPlaying() {
  return soundGraph !== null;
}

function soundStart(minutes) {
  if (!audioReady()) {
    return;
  }
  soundStop();

  const out = audioContext.createGain();

  out.gain.value = 0;
  out.connect(audioContext.destination);
  out.gain.setTargetAtTime(SOUND_GAIN[Math.min(config.volume, SOUND_GAIN.length - 1)], audioContext.currentTime, 0.9);
  const all = soundBuild(config.sound_id, out);

  for (const node of all) {
    if (node.buffer) {
      node.start();
    }
  }
  soundGraph = { out: out, all: all };
  soundUntil = minutes > 0 ? Date.now() + minutes * 60000 : 0;
  clearTimeout(soundTimer);
  if (minutes > 0) {
    soundTimer = setTimeout(soundFadeOut, minutes * 60000);
  }
}

function soundFadeOut() {
  if (soundGraph === null) {
    return;
  }
  soundGraph.out.gain.setTargetAtTime(0, audioContext.currentTime, 2.5);
  setTimeout(soundStop, 9000);
}

function soundStop() {
  clearTimeout(soundTimer);
  if (soundGraph !== null) {
    const graph = soundGraph;

    soundGraph = null;
    graph.out.gain.setTargetAtTime(0, audioContext.currentTime, 0.15);
    setTimeout(function () {
      try {
        graph.out.disconnect();
      } catch (error) {
        // Already gone
      }
      for (const node of graph.all || []) {
        if (node.timer) {
          clearInterval(node.timer);
        } else {
          try {
            node.stop();
          } catch (error) {
            // Never started
          }
        }
      }
    }, 600);
  }
  soundUntil = 0;
  soundsUpdate();
}

function soundsUpdate() {
  const ui = soundsUi;

  if (ui === null || !ui.chips.isConnected) {
    return;
  }
  ui.name.textContent = soundNames()[config.sound_id] || soundNames()[0];
  ui.chips.hidden = soundPlaying();
  ui.stop.hidden = !soundPlaying();
  if (soundPlaying()) {
    ui.stopText.textContent = soundUntil > 0 ? formatMmSs(Math.max(0, Math.ceil((soundUntil - Date.now()) / 1000))) : '∞';
  }
  for (let i = 0; i < SOUND_MINUTES.length; i++) {
    const on = SOUND_MINUTES[i] === config.sound_min;

    ui.buttons[i].classList.toggle('primary', on);
    ui.buttons[i].classList.toggle(ui.offClass, !on);
  }
}

function soundsStartCb(minutes) {
  return function () {
    if (config.sound_min !== minutes) {
      config.sound_min = minutes;
      storeSaveConfig();
    }
    soundStart(minutes);
    soundsUpdate();
  };
}

function soundsNextCb() {
  soundsStep(1);
}

function soundsStep(direction) {
  const playing = soundPlaying();
  const left = soundUntil > 0 ? Math.max(1, Math.round((soundUntil - Date.now()) / 60000)) : 0;
  const count = soundNames().length;

  config.sound_id = (config.sound_id + direction + count) % count;
  storeSaveConfig();
  if (playing) {
    soundStart(left);
  } else {
    clickSound();
  }
  soundsUpdate();
}

function soundsCreate(parent, offClass) {
  const name = el('button', 'song-name');

  name.type = 'button';
  name.addEventListener('click', soundsNextCb);
  pickerRow(parent, name, offClass, soundsStep);

  const chips = add(parent, el('div', 'lullaby-chips sound-chips'));
  const buttons = [];

  for (const minutes of SOUND_MINUTES) {
    buttons.push(button(chips, offClass, minutes > 0 ? `${minutes}'` : '∞', soundsStartCb(minutes)));
  }

  const stop = buttonIcon(parent, 'primary lullaby-stop', 'stop', '', function () {
    soundStop();
  });

  soundsUi = { name: name, chips: chips, buttons: buttons, stop: stop, stopText: stop.lastChild, offClass: offClass };
  soundsUpdate();
  return name;
}

// ---------------------------------------------------------------- Statistics

const STAT_TABS = ['feeds', 'sleep', 'diapers', 'milk', 'medals'];
const STAT_PERIODS = [7, 14, 30];
let statTab = 'feeds';
let statPeriod = 7;

// The last days up to today, never before the day the baby was born (at least today)
function daysSinceBirth(count) {
  const today = todayNumber();
  const first = Math.max(today - count + 1, Math.min(babyBornDay(), today));
  const list = [];

  for (let day = first; day <= today; day++) {
    list.push(day);
  }
  return list;
}

function babyBorn() {
  return config.setup_done !== 0 && babyBornDay() <= todayNumber();
}

function statDays() {
  return daysSinceBirth(statPeriod);
}

function statDayLabel(day) {
  const date = new Date(day * 86400000 + 12 * 3600000);

  return statPeriod <= 7 ? clockWeekdayName((date.getUTCDay() + 6) % 7).slice(0, 3) : `${pad2(date.getUTCDate())}/${pad2(date.getUTCMonth() + 1)}`;
}

// Stacked bars, one per day: series = [{ values, color, name }]
function barChart(parent, days, series, format) {
  const width = 320;
  const height = 150;
  const left = 30;
  const bottom = 18;
  const totals = days.map(function (day, i) {
    return series.reduce(function (sum, item) {
      return sum + item.values[i];
    }, 0);
  });
  const top = Math.max(1, ...totals);
  const step = (width - left) / days.length;
  const barWidth = Math.max(3, Math.min(22, step * 0.62));
  const y = function (value) {
    return height - bottom - (value / top) * (height - bottom - 12);
  };
  let svg = `<svg class="stat-chart" viewBox="0 0 ${width} ${height}" aria-hidden="true">`;

  for (const fraction of [0, 0.5, 1]) {
    const value = top * fraction;

    svg += `<line class="grid" x1="${left}" x2="${width}" y1="${y(value).toFixed(1)}" y2="${y(value).toFixed(1)}"/>`;
    svg += `<text x="${left - 4}" y="${(y(value) + 3).toFixed(1)}" text-anchor="end">${format(value)}</text>`;
  }
  days.forEach(function (day, i) {
    const x = left + i * step + (step - barWidth) / 2;
    let base = 0;

    for (const item of series) {
      const value = item.values[i];

      if (value > 0) {
        svg += `<rect x="${x.toFixed(1)}" y="${y(base + value).toFixed(1)}" width="${barWidth.toFixed(1)}" height="${(y(base) - y(base + value)).toFixed(1)}" rx="${Math.min(4, barWidth / 2).toFixed(1)}" fill="${item.color}"><animate attributeName="height" from="0" to="${(y(base) - y(base + value)).toFixed(1)}" dur="0.5s"/></rect>`;
      }
      base += value;
    }
    if (statPeriod <= 14 || i % 3 === 0) {
      svg += `<text x="${(x + barWidth / 2).toFixed(1)}" y="${height - 4}" text-anchor="middle">${statDayLabel(day)}</text>`;
    }
  });
  svg += '</svg>';
  parent.insertAdjacentHTML('beforeend', svg);
  if (series.length > 1) {
    const legend = add(parent, el('div', 'legend small muted'));

    for (const item of series) {
      const entry = add(legend, el('span', ''));

      add(entry, el('i', '')).style.background = item.color;
      entry.appendChild(document.createTextNode(item.name));
    }
  }
}

function statBox(grid, title, value) {
  const box = add(grid, el('div', 'stat'));

  label(box, 'small muted', title);
  label(box, 'large', value);
}

function perDay(days, list, valueOf) {
  const index = new Map(days.map(function (day, i) {
    return [day, i];
  }));
  const values = days.map(function () {
    return 0;
  });

  for (const record of list) {
    const i = index.get(clockDayNumber(record.start));

    if (i !== undefined) {
      values[i] += valueOf(record);
    }
  }
  return values;
}

function statsFeeds(root, days) {
  const first = days[0];
  const feeds = history.filter(function (record) {
    return clockDayNumber(record.start) >= first;
  });
  const count = perDay(days, feeds, function () {
    return 1;
  });
  const minutes = perDay(days, feeds, function (record) {
    return (record.left + record.right) / 60;
  });
  const total = feeds.reduce(function (sum, record) {
    return sum + record.left + record.right;
  }, 0);
  const left = feeds.reduce(function (sum, record) {
    return sum + record.left;
  }, 0);
  const sorted = feeds.slice().sort(function (a, b) {
    return a.start - b.start;
  });
  const gaps = [];

  for (let i = 1; i < sorted.length; i++) {
    const gap = sorted[i].start - sorted[i - 1].start;

    if (gap > 0 && gap < 12 * 3600) {
      gaps.push(gap);
    }
  }

  const grid = add(card(root, 'page-card', 40), el('div', 'stat-grid'));
  const activeDays = count.filter(function (value) {
    return value > 0;
  }).length || 1;

  statBox(grid, T(`Feeds a day`, `Mamadas por dia`, `Tomas al día`, `Tétées par jour`, `Mahlzeiten pro Tag`, `Poppate al giorno`), (feeds.length / activeDays).toFixed(1));
  statBox(grid, T(`Average feed`, `Duração média`, `Duración media`, `Durée moyenne`, `Ø Dauer`, `Durata media`), feeds.length ? clockFormatDuration(Math.round(total / feeds.length)) : '--');
  statBox(grid, T(`Time between feeds`, `Intervalo médio`, `Intervalo medio`, `Intervalle moyen`, `Ø Abstand`, `Intervallo medio`), gaps.length ? clockFormatDuration(Math.round(gaps.reduce(function (a, b) {
    return a + b;
  }, 0) / gaps.length)) : '--');
  statBox(grid, T(`Feeding time a day`, `Tempo por dia`, `Tiempo al día`, `Temps par jour`, `Zeit pro Tag`, `Tempo al giorno`), clockFormatDuration(Math.round(total / activeDays)));

  const balance = card(root, 'page-card', 60);
  const leftShare = total > 0 ? Math.round((left * 100) / total) : 50;

  label(balance, 'small muted', T(`Left and right`, `Esquerda e direita`, `Izquierdo y derecho`, `Gauche et droite`, `Links und rechts`, `Sinistro e destro`));

  const bar = add(balance, el('div', 'lr-bar'));

  add(bar, el('span', '')).style.cssText = `width:${leftShare}%;background:var(--primary)`;
  add(bar, el('span', '')).style.cssText = `width:${100 - leftShare}%;background:#7cc8ff`;

  const legend = add(balance, el('div', 'legend small'));

  add(legend, el('span', '', `${sideName(SIDE_LEFT)} ${leftShare}%`));
  add(legend, el('span', '', `${sideName(SIDE_RIGHT)} ${100 - leftShare}%`));

  const chart = card(root, 'page-card', 80);

  label(chart, 'small muted', T(`Feeds per day`, `Mamadas por dia`, `Tomas por día`, `Tétées par jour`, `Mahlzeiten pro Tag`, `Poppate al giorno`));
  barChart(chart, days, [{ values: count, color: 'var(--primary)' }], function (value) {
    return String(Math.round(value));
  });

  const chart2 = card(root, 'page-card', 100);

  label(chart2, 'small muted', T(`Minutes per day`, `Minutos por dia`, `Minutos por día`, `Minutes par jour`, `Minuten pro Tag`, `Minuti al giorno`));
  barChart(chart2, days, [{ values: minutes, color: '#ffb84d' }], function (value) {
    return String(Math.round(value));
  });
}

function statsSleep(root, days) {
  const first = days[0];
  const list = naps.filter(function (record) {
    return clockDayNumber(record.start) >= first;
  });
  const minutes = perDay(days, list, function (record) {
    return record.seconds / 60;
  });
  const total = list.reduce(function (sum, record) {
    return sum + record.seconds;
  }, 0);
  const grid = add(card(root, 'page-card', 40), el('div', 'stat-grid'));

  statBox(grid, T(`Sleep a day`, `Sono por dia`, `Sueño al día`, `Sommeil par jour`, `Schlaf pro Tag`, `Sonno al giorno`), clockFormatDuration(Math.round(total / days.length)));
  statBox(grid, T(`Longest nap`, `Sesta mais longa`, `Siesta más larga`, `Plus longue sieste`, `Längster Schlaf`, `Nanna più lunga`), list.length ? clockFormatDuration(Math.max(...list.map(function (record) {
    return record.seconds;
  }))) : '--');

  const chart = card(root, 'page-card', 60);

  label(chart, 'small muted', T(`Minutes of sleep per day`, `Minutos de sono por dia`, `Minutos de sueño por día`, `Minutes de sommeil par jour`, `Schlafminuten pro Tag`, `Minuti di sonno al giorno`));
  barChart(chart, days, [{ values: minutes, color: '#b07cf0' }], function (value) {
    return String(Math.round(value));
  });
}

function statsDiapers(root, days) {
  const wet = days.map(function (day) {
    const record = storeDayFind(day);

    return record ? record.wet : 0;
  });
  const dirty = days.map(function (day) {
    const record = storeDayFind(day);

    return record ? record.dirty : 0;
  });
  const sum = function (list) {
    return list.reduce(function (a, b) {
      return a + b;
    }, 0);
  };
  const grid = add(card(root, 'page-card', 40), el('div', 'stat-grid'));

  statBox(grid, T(`Wet a day`, `Xixi por dia`, `Pis al día`, `Pipi par jour`, `Nass pro Tag`, `Pipì al giorno`), (sum(wet) / days.length).toFixed(1));
  statBox(grid, T(`Dirty a day`, `Cocó por dia`, `Caca al día`, `Selles par jour`, `Stuhl pro Tag`, `Cacca al giorno`), (sum(dirty) / days.length).toFixed(1));

  const chart = card(root, 'page-card', 60);

  label(chart, 'small muted', T(`Diapers per day`, `Fraldas por dia`, `Pañales por día`, `Couches par jour`, `Windeln pro Tag`, `Pannolini al giorno`));
  barChart(chart, days, [
    { values: wet, color: '#7cc8ff', name: T(`Wet`, `Xixi`, `Pis`, `Pipi`, `Nass`, `Pipì`) },
    { values: dirty, color: '#c9a36b', name: T(`Dirty`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`) },
  ], function (value) {
    return String(Math.round(value));
  });
}

function statsMilk(root, days) {
  const first = days[0];
  const bottles = moreList('bottles').filter(function (record) {
    return clockDayNumber(record.start) >= first;
  });
  const pumped = moreList('pump').filter(function (record) {
    return clockDayNumber(record.start) >= first;
  });
  const breastMl = perDay(days, bottles, function (record) {
    return record.kind === 'formula' ? 0 : record.ml;
  });
  const formulaMl = perDay(days, bottles, function (record) {
    return record.kind === 'formula' ? record.ml : 0;
  });
  const pumpMl = perDay(days, pumped, function (record) {
    return record.ml;
  });
  const sum = function (list) {
    return list.reduce(function (a, b) {
      return a + b;
    }, 0);
  };
  const grid = add(card(root, 'page-card', 40), el('div', 'stat-grid'));

  statBox(grid, T(`Bottles a day`, `Biberão por dia`, `Biberón al día`, `Biberon par jour`, `Fläschchen pro Tag`, `Biberon al giorno`), `${Math.round((sum(breastMl) + sum(formulaMl)) / days.length)} ml`);
  statBox(grid, T(`Pumped a day`, `Extraído por dia`, `Extraído al día`, `Tiré par jour`, `Abgepumpt pro Tag`, `Tirato al giorno`), `${Math.round(sum(pumpMl) / days.length)} ml`);

  const chart = card(root, 'page-card', 60);

  label(chart, 'small muted', T(`Bottles (ml)`, `Biberão (ml)`, `Biberón (ml)`, `Biberon (ml)`, `Fläschchen (ml)`, `Biberon (ml)`));
  barChart(chart, days, [
    { values: breastMl, color: 'var(--primary)', name: T(`Breast milk`, `Leite materno`, `Leche materna`, `Lait maternel`, `Muttermilch`, `Latte materno`) },
    { values: formulaMl, color: '#ffb84d', name: T(`Formula`, `Fórmula`, `Fórmula`, `Lait infantile`, `Pre-Nahrung`, `Latte artificiale`) },
  ], function (value) {
    return String(Math.round(value));
  });

  const chart2 = card(root, 'page-card', 80);

  label(chart2, 'small muted', T(`Pumped (ml)`, `Leite extraído (ml)`, `Leche extraída (ml)`, `Lait tiré (ml)`, `Abgepumpt (ml)`, `Latte tirato (ml)`));
  barChart(chart2, days, [{ values: pumpMl, color: '#7fd99a' }], function (value) {
    return String(Math.round(value));
  });
}

function statsMedals(root) {
  const box = card(root, 'page-card', 40);
  const grid = add(box, el('div', 'medal-grid'));
  const reached = medalsReached().map(function (medal) {
    return medal.key;
  });

  for (const [kind, list] of [['days', MEDAL_DAYS], ['feeds', MEDAL_FEEDS]]) {
    for (const count of list) {
      const key = (kind === 'days' ? 'd' : 'f') + count;
      const cell = add(grid, el('div', reached.indexOf(key) >= 0 ? '' : 'locked'));

      cell.insertAdjacentHTML('beforeend', medalSvg(String(count)));
      label(cell, 'small muted', kind === 'days'
        ? T(`days`, `dias`, `días`, `jours`, `Tage`, `giorni`)
        : T(`feeds`, `mamadas`, `tomas`, `tétées`, `Mahlzeiten`, `poppate`));
    }
  }
}

function statsShow(root) {
  const tabs = add(root, el('div', 'segment'));
  const names = [
    T(`Feeds`, `Mamadas`, `Tomas`, `Tétées`, `Stillen`, `Poppate`),
    T(`Sleep`, `Sono`, `Sueño`, `Sommeil`, `Schlaf`, `Sonno`),
    T(`Diapers`, `Fraldas`, `Pañales`, `Couches`, `Windeln`, `Pannolini`),
    T(`Milk`, `Leite`, `Leche`, `Lait`, `Milch`, `Latte`),
    T(`Medals`, `Medalhas`, `Medallas`, `Médailles`, `Medaillen`, `Medaglie`),
  ];

  STAT_TABS.forEach(function (id, i) {
    button(tabs, id === statTab ? 'on' : '', names[i], function () {
      statTab = id;
      clickSound();
      refresh();
    });
  });
  if (statTab !== 'medals') {
    const periods = add(root, el('div', 'segment'));

    for (const days of STAT_PERIODS) {
      button(periods, days === statPeriod ? 'on' : '', T(`${days} days`, `${days} dias`, `${days} días`, `${days} jours`, `${days} Tage`, `${days} giorni`), function () {
        statPeriod = days;
        clickSound();
        refresh();
      });
    }
  }

  const days = statDays();

  if (statTab === 'sleep') {
    statsSleep(root, days);
  } else if (statTab === 'diapers') {
    statsDiapers(root, days);
  } else if (statTab === 'milk') {
    statsMilk(root, days);
  } else if (statTab === 'medals') {
    statsMedals(root);
  } else {
    statsFeeds(root, days);
  }
}

pageRegister('stats', {
  icon: 'art_star',
  title: function () {
    return T(`Statistics`, `Estatísticas`, `Estadísticas`, `Statistiques`, `Statistik`, `Statistiche`);
  },
  note: function () {
    return T(`Charts and medals`, `Gráficos e medalhas`, `Gráficos y medallas`, `Graphiques et médailles`, `Diagramme und Medaillen`, `Grafici e medaglie`);
  },
  show: statsShow,
});

// ---------------------------------------------------------------- Voice commands (hands busy while feeding)

const MIC_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="8.5" y="2.5" width="7" height="12" rx="3.5" fill="currentColor"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5M8.5 21.5h7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const VOICE_LANGS = ['en-GB', 'pt-PT', 'es-ES', 'fr-FR', 'de-DE', 'it-IT'];

// The app's language, with the accent of the country when it has its own (Brazil, United States)
function voiceLang() {
  const language = langCurrent();

  if (language === 1 && config.country === 'BR') {
    return 'pt-BR';
  }
  if (language === 0 && config.country === 'US') {
    return 'en-US';
  }
  return VOICE_LANGS[language] || 'en-GB';
}
let voiceRecognizer = null;
let voiceButton = null;
// Set while listening: does what was heard so far and stops (a second tap on the microphone)
let voiceFinishNow = null;
const VOICE_QUIET_MS = 900;
// Keyboard dictation: run the command this long after the last word typed in
const VOICE_TYPE_PAUSE_MS = 1500;
const VOICE_LIMIT_MS = 9000;

function voiceSupported() {
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

// ---- Language packs: recognition on the phone itself (Chrome: no internet, more reliable)

// Languages offered as "already on this phone" (the app's six, with the Brazil / US accents)
const VOICE_PACK_LANGS = ['pt-PT', 'pt-BR', 'en-GB', 'en-US', 'es-ES', 'fr-FR', 'de-DE', 'it-IT'];

// The browser's on-device API: `available` / `install` with `processLocally` (current spec), or the
// older `availableOnDevice` / `installOnDevice`. null = only the browser's own (online) service.
function voicePackApi() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!Recognition) {
    return null;
  }
  if (typeof Recognition.available === 'function' && typeof Recognition.install === 'function') {
    return {
      status: function (lang) {
        return Recognition.available({ langs: [lang], processLocally: true });
      },
      install: function (lang) {
        return Recognition.install({ langs: [lang], processLocally: true });
      },
    };
  }
  if (typeof Recognition.availableOnDevice === 'function' && typeof Recognition.installOnDevice === 'function') {
    return {
      status: function (lang) {
        return Recognition.availableOnDevice(lang);
      },
      install: function (lang) {
        return Recognition.installOnDevice(lang);
      },
    };
  }
  return null;
}

// 'available' | 'downloadable' | 'downloading' | 'unavailable' (any failure = unavailable)
function voicePackStatus(lang) {
  const api = voicePackApi();

  if (api === null) {
    return Promise.resolve('unavailable');
  }
  return Promise.resolve().then(function () {
    return api.status(lang);
  }).then(function (status) {
    return String(status);
  }, function () {
    return 'unavailable';
  });
}

// How this phone recognises the voice, per app voice language: { lang, mode } or null (not asked).
// mode: 'edge' = the voice downloaded for the phone (Vosk, see voiceEdgeListen), 'pack' = the
// browser's language pack, 'online' = the browser's online service, 'keyboard' = the keyboard's
// own dictation (Gboard / iPhone Dictation, with the phone's own packs).
// Older saves had { lang, local }.
function voicePackChoice() {
  const all = phoneGet('voice-pack');
  const saved = all !== null && typeof all === 'object' ? all[voiceLang()] : null;

  if (!saved || typeof saved !== 'object') {
    return null;
  }

  const mode = ['pack', 'online', 'keyboard', 'edge'].indexOf(saved.mode) >= 0 ? saved.mode
    : saved.local ? 'pack' : 'online';

  return { lang: saved.lang || voiceLang(), mode: mode, local: mode === 'pack' };
}

function voicePackSave(lang, mode) {
  const all = phoneGet('voice-pack');
  const next = all !== null && typeof all === 'object' ? all : {};

  next[voiceLang()] = { lang: lang, mode: mode };
  phoneSet('voice-pack', next);
}

// A language code in the app's language ("português (Portugal)")
function voiceLangName(lang) {
  try {
    const names = new Intl.DisplayNames([VOICE_LANGS[langCurrent()]], { type: 'language' });
    const name = names.of(lang);

    return name.charAt(0).toUpperCase() + name.slice(1);
  } catch (error) {
    return lang;
  }
}

// Where the phone's own voice packs are downloaded (used by the keyboard's dictation)
function voicePhonePackHelp() {
  if (isAppleTouch()) {
    return T(`iPhone: Settings › General › Keyboard › Enable Dictation (and the language under Dictation Languages). It is downloaded by the iPhone.`, `iPhone: Definições › Geral › Teclado › Ativar ditado (e o idioma em Idiomas do ditado). O iPhone descarrega-o sozinho.`, `iPhone: Ajustes › General › Teclado › Activar Dictado (y el idioma en Idiomas del dictado). El iPhone lo descarga solo.`, `iPhone : Réglages › Général › Clavier › Activer la dictée (et la langue dans Langues de dictée). L'iPhone la télécharge.`, `iPhone: Einstellungen › Allgemein › Tastatur › Diktierfunktion aktivieren (und die Sprache unter Diktiersprachen). Das iPhone lädt sie selbst.`, `iPhone: Impostazioni › Generali › Tastiera › Abilita dettatura (e la lingua in Lingue dettatura). L'iPhone la scarica da solo.`);
  }
  return T(`Android: Gboard settings › Voice typing › Offline speech recognition (or "Faster voice typing") › download your language. Then the 🎤 on the keyboard works without the internet.`, `Android: definições do Gboard › Escrita por voz › Reconhecimento de voz offline (ou "Escrita por voz mais rápida") › descarrega o teu idioma. Depois o 🎤 do teclado funciona sem internet.`, `Android: ajustes de Gboard › Dictado por voz › Reconocimiento de voz sin conexión (o "Dictado por voz más rápido") › descarga tu idioma. Luego el 🎤 del teclado funciona sin internet.`, `Android : paramètres de Gboard › Saisie vocale › Reconnaissance vocale hors connexion (ou « Saisie vocale plus rapide ») › téléchargez votre langue. Le 🎤 du clavier marche alors sans internet.`, `Android: Gboard-Einstellungen › Spracheingabe › Offline-Spracherkennung (oder „Schnellere Spracheingabe“) › Sprache herunterladen. Dann geht das 🎤 der Tastatur ohne Internet.`, `Android: impostazioni di Gboard › Digitazione vocale › Riconoscimento vocale offline (o "Digitazione vocale più veloce") › scarica la tua lingua. Poi il 🎤 della tastiera funziona senza internet.`);
}

// Asks how to recognise the voice: the browser's language pack (download it, or one the browser
// already has), the browser's online service, or the keyboard's dictation (the phone's own packs).
// `then(choice)` runs after a choice ({ lang, mode, local }).
function voicePackShow(then) {
  const lang = voiceLang();
  const api = voicePackApi();
  const hasRecognizer = voiceSupported();
  const others = VOICE_PACK_LANGS.filter(function (code) {
    return code !== lang;
  });

  Promise.all([voicePackStatus(lang)].concat(others.map(voicePackStatus))).then(function (statuses) {
    const panel = modal('voice-pack');
    const current = voicePackChoice();

    function chooseCb(code, mode) {
      return function () {
        voicePackSave(code, mode);
        alertClose();
        if (then) {
          then({ lang: code, mode: mode, local: mode === 'pack' });
        }
      };
    }

    function chosen(code, mode) {
      return current !== null && current.mode === mode && (mode === 'keyboard' || current.lang === code) ? ' ✓' : '';
    }

    label(panel, 'title center', T(`Voice recognition`, `Reconhecimento de voz`, `Reconocimiento de voz`, `Reconnaissance vocale`, `Spracherkennung`, `Riconoscimento vocale`));
    label(panel, 'small muted center', T(`How should this phone understand the voice?`, `Como é que este telemóvel percebe a voz?`, `¿Cómo entiende la voz este móvil?`, `Comment ce téléphone comprend-il la voix ?`, `Wie soll dieses Handy die Stimme verstehen?`, `Come capisce la voce questo telefono?`));

    const list = add(panel, el('div', 'voice-packs'));
    const own = statuses[0];
    const ready = others.filter(function (code, index) {
      return statuses[index + 1] === 'available';
    });
    const edge = voiceEdgeSupported();

    // 0. The voice downloaded for the phone: works everywhere with a microphone, no internet
    if (edge) {
      const here = voiceEdgeReady(langCurrent());
      const mb = EDGE_MODELS[langCurrent()].mb + Math.round(EDGE_LIB_MB);

      button(list, 'primary', here ? voiceEdgeTitle() + chosen(lang, 'edge')
        : T(`Download the voice for the phone (${mb} MB)`, `Descarregar a voz para o telemóvel (${mb} MB)`, `Descargar la voz para el móvil (${mb} MB)`, `Télécharger la voix pour le téléphone (${mb} Mo)`, `Stimme fürs Handy laden (${mb} MB)`, `Scarica la voce per il telefono (${mb} MB)`),
        here ? chooseCb(lang, 'edge') : function voiceEdgeGetCb() {
          if (!window.isSecureContext) {
            voiceProblem('insecure');
            return;
          }
          voiceEdgeDownload(then);
        });
      label(list, 'small muted center', T(`Runs on the phone itself, without the internet, and listens only for the app's commands.`, `Corre no próprio telemóvel, sem internet, e só ouve os comandos da app.`, `Funciona en el propio móvil, sin internet, y solo escucha las órdenes de la app.`, `Fonctionne sur le téléphone lui-même, sans internet, et n'écoute que les commandes de l'app.`, `Läuft auf dem Handy selbst, ohne Internet, und hört nur auf die Befehle der App.`, `Funziona sul telefono stesso, senza internet, e ascolta solo i comandi dell'app.`));
    }

    // 1. The browser's own language packs
    if (own === 'available') {
      button(list, edge ? 'soft' : 'primary', T(`Use the ${voiceLangName(lang)} pack`, `Usar o pacote ${voiceLangName(lang)}`, `Usar el paquete ${voiceLangName(lang)}`, `Utiliser le pack ${voiceLangName(lang)}`, `Paket ${voiceLangName(lang)} nutzen`, `Usa il pacchetto ${voiceLangName(lang)}`) + chosen(lang, 'pack'), chooseCb(lang, 'pack'));
    } else if (own === 'downloadable' || own === 'downloading') {
      button(list, edge ? 'soft' : 'primary', T(`Download ${voiceLangName(lang)}`, `Descarregar ${voiceLangName(lang)}`, `Descargar ${voiceLangName(lang)}`, `Télécharger ${voiceLangName(lang)}`, `${voiceLangName(lang)} herunterladen`, `Scarica ${voiceLangName(lang)}`), function voicePackDownloadCb() {
        voicePackSave(lang, 'pack');
        alertClose();
        voicePackInstall(lang, then);
      });
    }
    if (ready.length > 0) {
      label(list, 'small muted center', T(`Packs already in the browser:`, `Pacotes já no browser:`, `Paquetes ya en el navegador:`, `Packs déjà dans le navigateur :`, `Pakete schon im Browser:`, `Pacchetti già nel browser:`));
      for (const code of ready) {
        button(list, 'soft', voiceLangName(code) + chosen(code, 'pack'), chooseCb(code, 'pack'));
      }
    }
    if (own !== 'available' && own !== 'downloadable' && own !== 'downloading' && ready.length === 0) {
      label(list, 'small muted center', api === null
        ? T(`This browser cannot download language packs.`, `Este browser não deixa descarregar pacotes de idioma.`, `Este navegador no permite descargar paquetes de idioma.`, `Ce navigateur ne permet pas de télécharger des packs de langue.`, `Dieser Browser kann keine Sprachpakete laden.`, `Questo browser non permette di scaricare pacchetti lingua.`)
        : T(`The browser has no language pack for this phone.`, `O browser não tem pacotes de idioma para este telemóvel.`, `El navegador no tiene paquetes de idioma para este móvil.`, `Le navigateur n'a pas de pack de langue pour ce téléphone.`, `Der Browser hat kein Sprachpaket für dieses Handy.`, `Il browser non ha pacchetti lingua per questo telefono.`));
    }

    // 2. The keyboard's dictation: the phone's own packs (works where the browser has none)
    button(list, edge || own === 'available' || own === 'downloadable' || own === 'downloading' ? 'soft' : 'primary',
      T(`Keyboard dictation (phone's packs)`, `Ditado do teclado (pacotes do telemóvel)`, `Dictado del teclado (paquetes del móvil)`, `Dictée du clavier (packs du téléphone)`, `Tastatur-Diktat (Pakete des Handys)`, `Dettatura della tastiera (pacchetti del telefono)`) + chosen(lang, 'keyboard'), chooseCb(lang, 'keyboard'));
    label(list, 'small muted center', voicePhonePackHelp());

    // 3. The browser's online service
    if (hasRecognizer) {
      button(list, 'surface', T(`Browser's online service`, `Serviço online do browser`, `Servicio en línea del navegador`, `Service en ligne du navigateur`, `Online-Dienst des Browsers`, `Servizio online del browser`) + chosen(lang, 'online'), chooseCb(lang, 'online'));
    }
    // Frees the space of the downloaded voice
    if (edge && voiceEdgeAny()) {
      button(list, 'surface small-text', T(`Erase the voice from the phone`, `Apagar a voz do telemóvel`, `Borrar la voz del móvil`, `Effacer la voix du téléphone`, `Stimme vom Handy löschen`, `Cancella la voce dal telefono`), function voiceEdgeEraseCb() {
        voiceEdgeErase();
        alertClose();
        refresh();
      });
    }
  });
}

// Downloads the pack (needs the tap that chose it), then listens; meanwhile the online service is used
function voicePackInstall(lang, then) {
  const api = voicePackApi();

  toast(T(`Downloading the language pack… it can take a minute.`, `A descarregar o pacote de idioma… pode demorar um minuto.`, `Descargando el paquete de idioma… puede tardar un minuto.`, `Téléchargement du pack de langue… cela peut prendre une minute.`, `Sprachpaket wird geladen… das kann eine Minute dauern.`, `Scarico il pacchetto lingua… può volerci un minuto.`));
  Promise.resolve().then(function () {
    return api.install(lang);
  }).then(function (ok) {
    if (ok === false) {
      throw new Error('refused');
    }
    toast(T(`Language pack ready.`, `Pacote de idioma pronto.`, `Paquete de idioma listo.`, `Pack de langue prêt.`, `Sprachpaket bereit.`, `Pacchetto lingua pronto.`));
    if (then) {
      then({ lang: lang, mode: 'pack', local: true });
    }
  }).catch(function () {
    voicePackSave(lang, 'online');
    toast(T(`The pack could not be downloaded: the online service will be used.`, `Não foi possível descarregar o pacote: vou usar o serviço online.`, `No se pudo descargar el paquete: se usará el servicio en línea.`, `Le pack n'a pas pu être téléchargé : le service en ligne sera utilisé.`, `Das Paket konnte nicht geladen werden: der Online-Dienst wird genutzt.`, `Impossibile scaricare il pacchetto: userò il servizio online.`));
  });
}

// The choice for this listen: a chosen pack only while it is really on the phone
function voicePackForListen() {
  const choice = voicePackChoice();

  if (choice === null || choice.mode !== 'pack') {
    return Promise.resolve({ lang: choice !== null ? choice.lang : voiceLang(), mode: 'online', local: false });
  }
  return voicePackStatus(choice.lang).then(function (status) {
    if (status === 'available') {
      return choice;
    }
    if (status === 'downloading') {
      toast(T(`The pack is still downloading: using the online service.`, `O pacote ainda está a descarregar: uso o serviço online.`, `El paquete aún se descarga: uso el servicio en línea.`, `Le pack se télécharge encore : service en ligne.`, `Das Paket lädt noch: Online-Dienst wird genutzt.`, `Il pacchetto si sta ancora scaricando: uso il servizio online.`));
    }
    return { lang: choice.lang, mode: 'online', local: false };
  });
}

// Settings › General: how the voice is recognised on this phone
function addVoicePackRow(list) {
  const choice = voicePackChoice();
  const control = addRow(list, T(`Voice recognition`, `Reconhecimento de voz`, `Reconocimiento de voz`, `Reconnaissance vocale`, `Spracherkennung`, `Riconoscimento vocale`));
  let text = T(`Choose`, `Escolher`, `Elegir`, `Choisir`, `Wählen`, `Scegli`);

  if (choice !== null && choice.mode === 'edge') {
    text = T(`On the phone`, `No telemóvel`, `En el móvil`, `Sur le téléphone`, `Auf dem Handy`, `Sul telefono`);
  } else if (choice !== null && choice.mode === 'pack') {
    text = voiceLangName(choice.lang);
  } else if (choice !== null && choice.mode === 'keyboard') {
    text = T(`Keyboard`, `Teclado`, `Teclado`, `Clavier`, `Tastatur`, `Tastiera`);
  } else if (choice !== null) {
    text = T(`Online`, `Online`, `En línea`, `En ligne`, `Online`, `Online`);
  }
  button(control, 'soft small-btn', text, function voicePackRowCb() {
    voicePackShow(function () {
      refresh();
    });
  });
}

// ---- Voice on the phone (edge): Vosk, Kaldi speech recognition in WebAssembly, downloaded once
// (library + one small model of the app's language) and kept in this phone's storage. It listens
// only for the command words (a grammar), works without the internet and without the browser's
// speech service. The model is stored extracted by the library itself (IndexedDB "/vosk").
const EDGE_LIB_URL = 'https://cdn.jsdelivr.net/npm/vosk-browser@0.0.8/dist/vosk.js';
const EDGE_LIB_MB = 5.8;
const EDGE_MODEL_BASE = 'https://ccoreilly.github.io/vosk-browser/models/';
// One small model per app language (en, pt, es, fr, de, it); mb = download size
const EDGE_MODELS = [
  { file: 'vosk-model-small-en-us-0.15.tar.gz', mb: 41 },
  { file: 'vosk-model-small-pt-0.3.tar.gz', mb: 32 },
  { file: 'vosk-model-small-es-0.3.tar.gz', mb: 34 },
  { file: 'vosk-model-small-fr-pguyot-0.3.tar.gz', mb: 46 },
  { file: 'vosk-model-small-de-0.15.tar.gz', mb: 46 },
  { file: 'vosk-model-small-it-0.4.tar.gz', mb: 34 },
];
const EDGE_DB = 'baby-feed-care-voice';
// The only words the engine listens for, as each language writes them (accents kept: they are the
// model's words). Each phrase matches a command in VOICE_WORDS; all were checked against the
// vocabulary of the model (words a model lacks, like Italian "cacca", are left out).
const VOICE_SAY = [
  'finish|finished|done|stop|end|that is it|pause|wait|hold on|hold|resume|continue|go on|carry on|keep going|switch|swap|change|other side|other breast|left|right|poop|poo|dirty|dirty diaper|dirty nappy|pee|wee|wet|wet diaper|wet nappy|woke|woke up|awake|wake up|is up|asleep|sleep|sleeping|nap|fell asleep|lullaby|song|music|sing|noise|white noise|sounds|shush',
  'terminar|termina|terminou|terminamos|acabar|acaba|acabou|acabamos|parar|fim|chega|já está|pausa|pausar|espera|esperar|continuar|continua|retomar|retoma|seguir|trocar|troca|troquei|mudar|muda|mudei|outra mama|outro lado|outra maminha|esquerda|esquerdo|direita|direito|direitinha|cocó|caca|fralda suja|xixi|chichi|fralda molhada|xixizinho|acordou|acordar|acordado|acordada|despertou|dormiu|dormir|dorme|adormeceu|adormecer|sesta|a dormir|canção|música|canta|cantar|embalar|ruído|ruído branco|sons|barulho',
  'terminar|termina|terminó|terminamos|acabar|acaba|acabó|parar|fin|basta|listo|ya está|pausa|pausar|espera|esperar|continuar|continúa|seguir|sigue|reanudar|reanuda|cambiar|cambia|cambio|otro pecho|otro lado|izquierda|izquierdo|derecha|derecho|caca|pañal sucio|sucio|pis|pipí|pañal mojado|mojado|despierto|despierta|despertó|se despertó|dormido|dormida|duerme|dormir|siesta|se durmió|canción|nana|música|canta|cantar|ruido|ruido blanco|sonidos',
  `terminer|terminé|terminée|fini|finie|finir|fin|arrêter|arrête|stop|c'est fini|pause|attends|attendre|attendez|reprendre|reprends|reprend|continuer|continue|changer|change|autre sein|autre côté|gauche|droite|droit|caca|selles|couche sale|pipi|couche mouillée|mouillée|réveillé|réveillée|réveil|s'est réveillé|dort|dormir|sieste|endormi|endormie|s'est endormi|berceuse|chanson|musique|chante|chanter|bruit|bruit blanc|sons`,
  'fertig|beenden|beende|ende|stopp|stop|aufhören|schluss|pause|pausieren|warte|warten|weiter|weitermachen|fortsetzen|fortfahren|wechseln|wechsel|wechsle|andere seite|andere brust|links|linke|linken|rechts|rechte|rechten|kaka|kacke|stuhl|volle windel|pipi|nass|nasse windel|pinkeln|aufgewacht|wach|aufgestanden|schläft|schlafen|eingeschlafen|schläfchen|nickerchen|schlaflied|lied|musik|singen|sing|rauschen|geräusche',
  `finito|finita|finire|fine|basta|stop|termina|terminare|terminato|ferma|abbiamo finito|pausa|aspetta|aspettare|riprendiamo|ricomincia|riprendere|continua|continuare|vai avanti|cambia|cambiare|cambio|altro seno|altro lato|sinistra|sinistro|destra|destro|pannolino sporco|sporco|pannolino bagnato|bagnato|sveglio|sveglia|svegliato|svegliata|si è svegliato|dorme|dormire|nanna|addormentato|addormentata|ninna nanna|canzone|musica|canta|cantare|rumore|rumore bianco|suoni`,
];
// Spoken numbers and measurement units so offline speech recognition detects "biberão 60 ml", "dormiu 30 minutos", etc.
const VOICE_NUMBERS = [
  'one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|twenty five|thirty|thirty five|forty|forty five|fifty|sixty|seventy|eighty|ninety|hundred|two hundred|ml|milliliters|millilitres|minute|minutes|hour|hours|half an hour|breast milk|formula',
  'um|uma|dois|duas|três|quatro|cinco|seis|sete|oito|nove|dez|quinze|vinte|vinte e cinco|trinta|trinta e cinco|quarenta|quarenta e cinco|cinquenta|sessenta|setenta|oitenta|noventa|cem|cento|duzentos|trezentos|ml|mililitro|mililitros|minuto|minutos|hora|horas|meia hora|biberão de|leite materno|fórmula|dei|bebeu|tomou',
  'uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|quince|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|doscientos|ml|mililitros|minuto|minutos|hora|horas|media hora',
  'un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|quinze|vingt|trente|quarante|cinquante|soixante|soixante dix|quatre vingt|quatre vingt dix|cent|deux cents|ml|millilitres|minute|minutes|heure|heures|demi heure',
  'eins|eine|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|fünfzehn|zwanzig|dreißig|vierzig|fünfzig|sechzig|siebzig|achtzig|neunzig|hundert|zweihundert|ml|milliliter|minute|minuten|stunde|stunden|halbe stunde',
  'uno|una|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|quindici|venti|trenta|quaranta|cinquanta|sessanta|settanta|ottanta|novanta|cento|duecento|ml|millilitri|minuto|minuti|ora|ore|mezz ora',
];
// The later commands (stop the sound, next song, light, last feed, pages), same rules as VOICE_SAY
const VOICE_SAY_MORE = [
  `stop song|stop the song|stop music|stop the music|stop noise|stop the noise|stop sounds|music off|sound off|silence|be quiet|quiet|next song|another song|other song|change song|change the song|different song|next sound|another sound|other sound|change sound|night light|light on|turn on the light|light off|lights off|turn off the light|last feed|next feed|how long|summary|last breast|status|home|go home|go back|back|log|history|records|list|extras|settings|options|statistics|stats|charts|chart|growth|weight|height|milk|bottle|bottles|add bottle|formula|pump|pumping|reminders|vaccines|vaccine|vitamin|vitamin d|diary|photos|pictures|report|print|doctor|full history|pdf|add diaper|diaper|pee and poop|both|green|brown|yellow|liquid|soft|firm|hard|add sleep|burp|burped|snooze|fifteen more minutes|screen off|switch baby|other baby`,
  `parar canção|parar a canção|para a canção|parar música|parar a música|para a música|parar ruído|parar o ruído|parar sons|desligar o som|desliga o som|desligar a música|desliga a música|silêncio|cala|próxima canção|outra canção|canção seguinte|muda a canção|mudar a canção|próxima música|outra música|outro som|próximo som|mudar som|luz de presença|luz de noite|ligar a luz|liga a luz|acender a luz|acende a luz|luz|desligar a luz|desliga a luz|apagar a luz|apaga a luz|última mamada|próxima mamada|quanto tempo|resumo|última mama|quando mamou|ponto da situação|início|ecrã inicial|página inicial|casa|voltar|registo|registos|histórico|lista|extras|ajustes|definições|configurações|opções|estatísticas|gráficos|gráfico|crescimento|peso|altura|leite|biberão|biberões|adicionar biberão|fórmula|leite materno|bomba|tirar leite|lembretes|vacinas|vacina|vitamina|vitamina d|diário|fotos|fotografias|relatório|imprimir|médico|pediatra|história completa|histórico completo|pdf|está a dormir|já dorme|adicionar fralda|fralda|xixi e cocó|ambos|verde|castanho|amarelo|líquido|pastoso|firme|duro|adicionar sono|registar sono|arrotou|arroto|adiar|mais 15 minutos|apagar ecrã|trocar bebé|outro bebé|meia hora|uma hora|duas horas`,
  `parar canción|parar la canción|para la canción|parar música|parar la música|para la música|parar ruido|parar el ruido|apaga la música|apagar sonido|apaga el sonido|silencio|siguiente canción|otra canción|cambia la canción|cambiar canción|próxima canción|otro sonido|siguiente sonido|luz nocturna|encender la luz|enciende la luz|luz|apagar la luz|apaga la luz|última toma|próxima toma|cuánto tiempo|resumen|último pecho|inicio|pantalla inicial|casa|volver|atrás|registro|registros|historial|lista|extras|ajustes|configuración|opciones|estadísticas|gráficos|gráfico|crecimiento|peso|altura|leche|biberón|biberones|añadir biberón|fórmula|recordatorios|vacunas|vacuna|vitamina|vitamina d|diario|fotos|informe|imprimir|médico|pediatra|historial completo|pdf|añadir pañal|pañal|pis y caca|verde|líquido|pastoso|añadir sueño|eructó|posponer|15 minutos más|apagar pantalla|cambiar bebé`,
  `arrêter la chanson|arrête la chanson|arrêter la musique|arrête la musique|arrêter le bruit|arrête le bruit|coupe le son|couper le son|silence|chut|chanson suivante|autre chanson|change de chanson|changer de chanson|autre son|son suivant|veilleuse|allumer la lumière|allume la lumière|lumière|éteindre la lumière|éteins la lumière|éteins la veilleuse|combien de temps|résumé|dernier sein|accueil|maison|retour|journal|historique|liste|extras|réglages|paramètres|options|statistiques|graphique|croissance|poids|taille|lait|biberon|biberons|ajouter biberon|rappels|vaccins|vaccin|vitamine|vitamine d|carnet|photos|album|rapport|imprimer|médecin|pédiatre|historique complet|dernier repas|prochain repas|ajouter couche|couche|pipi et caca|rot|encore 15 minutes|éteindre écran|changer bébé`,
  `lied aus|musik aus|stopp musik|musik stopp|rauschen aus|ton aus|ruhe|leise|nächstes lied|anderes lied|lied wechseln|neues lied|anderes geräusch|nächstes geräusch|nachtlicht|licht an|licht|licht aus|nachtlicht aus|letztes stillen|nächstes stillen|wie lange|zusammenfassung|letzte seite|status|startseite|start|zuhause|zurück|protokoll|verlauf|liste|einträge|extras|einstellungen|optionen|statistik|statistiken|diagramm|grafik|wachstum|gewicht|größe|milch|flasche|fläschchen|erinnerungen|impfungen|impfung|vitamin|vitamin d|tagebuch|fotos|bilder|bericht|drucken|arzt|kinderarzt|ganzer verlauf|gesamter verlauf|pdf|nasse windel|volle windel|windel|bäuerchen|noch 15 minuten|bildschirm aus|baby wechseln`,
  `ferma la canzone|ferma la musica|ferma il rumore|silenzio|prossima canzone|altra canzone|cambia canzone|cambia la canzone|altro suono|suono successivo|luce notturna|luce|ultima poppata|prossima poppata|quanto tempo|riepilogo|ultimo seno|quando ha mangiato|home|inizio|schermata iniziale|casa|indietro|registro|cronologia|storico|lista|extra|impostazioni|opzioni|statistiche|grafici|grafico|crescita|peso|altezza|latte|biberon|aggiungi biberon|promemoria|vaccini|vaccino|vitamina|vitamina d|diario|foto|rapporto|resoconto|stampa|medico|pediatra|storico completo|cronologia completa|pdf|basta musica|aggiungi pannolino|pannolino|ruttino|altri 15 minuti|spegni schermo|cambia bebè`,
];
// Common words that are not commands (pronouns, "open", "show me", "go to"…), so other speech lands
// on them (or on "[unk]") instead of being pushed onto a command word ("she" heard as "shush",
// "open" as "over"); voiceMatch ignores them
const VOICE_FILLERS = [
  'she|he|it|the|a|baby|did|is|has|now|please|and|just|hello|good|morning|okay|yes|no|open|show|show me|me|go|to|play|put|turn|see|let|tell|what|when|was|my|on|of|can|you|want|i',
  'ela|ele|o|a|bebé|fez|está|agora|por|favor|e|de|sim|não|olá|bom|dia|mamã|papá|abrir|abre|abra|mostra|mostrar|mostre|ir|vai|vamos|ver|vê|põe|pôr|toca|tocar|quero|qual|foi|quando|me|os|as|ao|à|para|do|da|no|na',
  'ella|él|el|la|bebé|hizo|está|ahora|por|favor|y|de|sí|no|hola|buenos|días|abrir|abre|muestra|mostrar|ir|ve|vamos|ver|pon|poner|toca|quiero|cuál|fue|cuándo|me|lo|los|las|al|a|para|del|en',
  `elle|il|le|la|bébé|a|fait|est|maintenant|et|de|oui|non|bonjour|s'il|plaît|ouvrir|ouvre|montre|montrer|aller|va|allons|voir|mets|mettre|joue|veux|quelle|quand|était|me|moi|les|au|à|pour|du|des|en`,
  'sie|er|es|das|der|die|baby|hat|ist|jetzt|bitte|und|ja|nein|hallo|guten|morgen|öffne|öffnen|zeig|zeige|zeigen|gehe|geh|zu|zum|zur|mach|spiel|will|wann|war|was|mir|mich|den|dem|ein|eine|auf',
  'lei|lui|il|la|bambino|bambina|ha|fatto|è|adesso|per|favore|e|di|sì|no|ciao|buongiorno|apri|aprire|mostra|vai|andiamo|vedi|vedere|metti|suona|voglio|quale|quando|era|mi|i|le|al|alla|del|della|in',
];
// Loaded models, per language (a promise each; kept while the page is open)
const voiceEdgeModels = {};

function voiceEdgeSupported() {
  return typeof WebAssembly === 'object' && Boolean(window.indexedDB) && typeof Worker === 'function'
    && Boolean(window.AudioContext || window.webkitAudioContext) && typeof ReadableStream === 'function';
}

// This phone already downloaded the voice for this app language
function voiceEdgeReady(lang) {
  const done = phoneGet('voice-edge');

  return done !== null && typeof done === 'object' && done[lang] === EDGE_MODELS[lang].file;
}

function voiceEdgeAny() {
  const done = phoneGet('voice-edge');

  return done !== null && typeof done === 'object' && Object.keys(done).length > 0;
}

function voiceGrammar(lang) {
  return VOICE_SAY[lang].split('|').concat(VOICE_SAY_MORE[lang].split('|'), VOICE_NUMBERS[lang].split('|'), voiceLayerWords(lang), VOICE_FILLERS[lang].split('|'), ['[unk]']);
}

// The library file is kept in this phone's IndexedDB (works offline after the download)
function voiceEdgeDb() {
  return new Promise(function (resolve, reject) {
    const request = window.indexedDB.open(EDGE_DB, 1);

    request.onupgradeneeded = function () {
      request.result.createObjectStore('files');
    };
    request.onsuccess = function () {
      resolve(request.result);
    };
    request.onerror = function () {
      reject(request.error);
    };
  });
}

function voiceEdgeFile(key, value) {
  return voiceEdgeDb().then(function (db) {
    return new Promise(function (resolve, reject) {
      const tx = db.transaction('files', value === undefined ? 'readonly' : 'readwrite');
      const store = tx.objectStore('files');
      const request = value === undefined ? store.get(key) : store.put(value, key);

      request.onsuccess = function () {
        resolve(value === undefined ? request.result : value);
      };
      request.onerror = function () {
        reject(request.error);
      };
      tx.oncomplete = function () {
        db.close();
      };
    });
  });
}

// Reads a download in pieces, telling how many bytes came; `keep` returns them as a Blob
function voiceFetchProgress(url, onBytes, keep) {
  return fetch(url).then(function (response) {
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const reader = response.body.getReader();
    const parts = [];

    function pump() {
      return reader.read().then(function (step) {
        if (step.done) {
          return keep ? new Blob(parts, { type: 'application/javascript' }) : null;
        }
        if (keep) {
          parts.push(step.value);
        }
        onBytes(step.value.length);
        return pump();
      });
    }
    return pump();
  });
}

// Loads the library (from this phone, or from the internet when it is not here yet)
function voiceEdgeLib(onBytes) {
  if (window.Vosk && window.Vosk.Model) {
    return Promise.resolve(window.Vosk);
  }
  return voiceEdgeFile('vosk.js').catch(function () {
    return null;
  }).then(function (blob) {
    if (blob) {
      return blob;
    }
    return voiceFetchProgress(EDGE_LIB_URL, onBytes || noop, true).then(function (fresh) {
      return voiceEdgeFile('vosk.js', fresh).catch(function () {
        return fresh;
      });
    });
  }).then(function (blob) {
    return new Promise(function (resolve, reject) {
      const script = document.createElement('script');

      script.src = URL.createObjectURL(blob);
      script.onload = function () {
        if (window.Vosk && window.Vosk.Model) {
          resolve(window.Vosk);
        } else {
          reject(new Error('vosk'));
        }
      };
      script.onerror = function () {
        reject(new Error('vosk'));
      };
      document.head.appendChild(script);
    });
  });
}

// The model of a language, ready to listen (the first load extracts it into this phone's storage)
function voiceEdgeModel(lang) {
  if (!voiceEdgeModels[lang]) {
    voiceEdgeModels[lang] = voiceEdgeLib().then(function (Vosk) {
      return new Promise(function (resolve, reject) {
        const model = new Vosk.Model(EDGE_MODEL_BASE + EDGE_MODELS[lang].file, -1);
        const timer = setTimeout(function () {
          reject(new Error('timeout'));
        }, 180000);

        model.on('load', function (message) {
          clearTimeout(timer);
          if (message.result) {
            resolve(model);
          } else {
            reject(new Error('load'));
          }
        });
        model.on('error', function (message) {
          clearTimeout(timer);
          reject(new Error(message.error || 'error'));
        });
      });
    });
    voiceEdgeModels[lang].catch(function () {
      delete voiceEdgeModels[lang];
    });
  }
  return voiceEdgeModels[lang];
}

function voiceEdgeTitle() {
  return T(`Voice on the phone`, `Voz no telemóvel`, `Voz en el móvil`, `Voix sur le téléphone`, `Stimme auf dem Handy`, `Voce sul telefono`);
}

// Downloads the library and the model of the app's language, with a progress bar, then `then()`
function voiceEdgeDownload(then) {
  const lang = langCurrent();
  const total = (EDGE_LIB_MB + EDGE_MODELS[lang].mb) * 1048576;
  const panel = modal('voice-edge');
  let got = 0;

  label(panel, 'title center', voiceEdgeTitle());
  label(panel, 'small muted center', T(`Downloading the voice for this phone. Afterwards it works without the internet.`, `A descarregar a voz para este telemóvel. Depois funciona sem internet.`, `Descargando la voz para este móvil. Después funciona sin internet.`, `Téléchargement de la voix pour ce téléphone. Ensuite, elle marche sans internet.`, `Die Stimme wird für dieses Handy geladen. Danach geht es ohne Internet.`, `Scarico la voce per questo telefono. Dopo funziona senza internet.`));

  const bar = add(panel, el('div', 'edge-bar'));
  const fill = add(bar, el('div', 'edge-fill'));
  const status = label(panel, 'small center edge-status', '');
  const row = add(panel, el('div', 'modal-buttons'));

  function paint() {
    const share = Math.min(1, got / total);

    fill.style.width = `${Math.round(share * 100)}%`;
    status.textContent = `${(got / 1048576).toFixed(1)} / ${Math.round(total / 1048576)} MB`;
  }

  function bytes(count) {
    got += count;
    paint();
  }

  paint();
  if (navigator.storage && navigator.storage.persist) {
    // Ask the browser not to clear it when space runs low
    navigator.storage.persist().catch(noop);
  }
  voiceEdgeLib(bytes).then(function () {
    got = Math.max(got, EDGE_LIB_MB * 1048576);
    paint();
    // Fetched here for the progress bar; the engine then reads it from the browser's cache
    return voiceFetchProgress(EDGE_MODEL_BASE + EDGE_MODELS[lang].file, bytes, false);
  }).then(function () {
    got = total;
    paint();
    bar.classList.add('busy');
    status.textContent = T(`Getting it ready on the phone…`, `A preparar no telemóvel…`, `Preparándola en el móvil…`, `Préparation sur le téléphone…`, `Wird auf dem Handy vorbereitet…`, `La preparo sul telefono…`);
    return voiceEdgeModel(lang);
  }).then(function () {
    const done = phoneGet('voice-edge');
    const next = done !== null && typeof done === 'object' ? done : {};

    next[lang] = EDGE_MODELS[lang].file;
    phoneSet('voice-edge', next);
    voicePackSave(voiceLang(), 'edge');
    bar.classList.remove('busy');
    status.textContent = T(`Ready. Tap the microphone and say "left".`, `Pronto. Toca no microfone e diz "esquerda".`, `Listo. Toca el micrófono y di "izquierda".`, `Prêt. Touchez le micro et dites « gauche ».`, `Fertig. Tippe aufs Mikrofon und sag „links“.`, `Pronto. Tocca il microfono e di' "sinistra".`);
    button(row, 'primary', T(`OK`, `Ok`, `OK`, `OK`, `OK`, `OK`), function voiceEdgeDoneCb() {
      alertClose();
      if (then) {
        then({ lang: voiceLang(), mode: 'edge', local: false });
      }
    });
  }).catch(function (error) {
    bar.classList.remove('busy');
    status.textContent = T(`Could not download (${error.message}). Check the internet and try again.`, `Não foi possível descarregar (${error.message}). Vê a internet e tenta outra vez.`, `No se pudo descargar (${error.message}). Revisa internet y vuelve a intentarlo.`, `Téléchargement impossible (${error.message}). Vérifiez internet et réessayez.`, `Laden fehlgeschlagen (${error.message}). Prüfe das Internet und versuch es nochmal.`, `Download non riuscito (${error.message}). Controlla internet e riprova.`);
    button(row, 'soft', T(`Close`, `Fechar`, `Cerrar`, `Fermer`, `Schließen`, `Chiudi`), alertClose);
  });
}

// Frees the space: the library, every model and the marks
function voiceEdgeErase() {
  hotwordStop();
  for (const key of Object.keys(voiceEdgeModels)) {
    voiceEdgeModels[key].then(function (model) {
      model.terminate();
    }, noop);
    delete voiceEdgeModels[key];
  }
  phoneSet('voice-edge', {});
  for (const name of [EDGE_DB, '/vosk']) {
    try {
      window.indexedDB.deleteDatabase(name);
    } catch (error) {
      // Nothing stored
    }
  }

  const all = phoneGet('voice-pack');

  if (all !== null && typeof all === 'object') {
    for (const key of Object.keys(all)) {
      if (all[key] && all[key].mode === 'edge') {
        delete all[key];
      }
    }
    phoneSet('voice-pack', all);
  }
  toast(T(`Voice on the phone erased.`, `Voz no telemóvel apagada.`, `Voz en el móvil borrada.`, `Voix sur le téléphone effacée.`, `Stimme auf dem Handy gelöscht.`, `Voce sul telefono cancellata.`));
}

// Listens with the voice on the phone: microphone → Web Audio → the engine (command words only)
function voiceEdgeListen(node) {
  if (voiceRecognizer !== null) {
    return;
  }
  if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    voiceProblem('insecure');
    return;
  }

  const lang = langCurrent();
  const AudioClass = window.AudioContext || window.webkitAudioContext;
  // Made inside the tap, so it may run on iPhone
  const context = new AudioClass();
  const trail = [];
  let stream = null;
  let recognizer = null;
  let processor = null;
  let source = null;
  let phrases = [];
  let handled = false;
  let micOpen = false;
  let quietTimer = 0;
  let limitTimer = 0;

  voiceButton = node && node.isConnected ? node : document.querySelector('.mic-btn');
  if (voiceButton !== null) {
    voiceButton.classList.add('listening');
  }

  function cleanup() {
    clearTimeout(quietTimer);
    clearTimeout(limitTimer);
    if (processor !== null) {
      processor.onaudioprocess = null;
      processor.disconnect();
    }
    if (source !== null) {
      source.disconnect();
    }
    if (stream !== null) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
    }
    if (recognizer !== null) {
      try {
        recognizer.remove();
      } catch (error) {
        // Already gone
      }
      recognizer = null;
    }
    if (context.state !== 'closed') {
      context.close().catch(noop);
    }
  }

  const handle = {
    abort: cleanup,
  };

  function finish(problem) {
    if (handled) {
      return;
    }
    handled = true;
    if (voiceRecognizer === handle) {
      voiceFinishNow = null;
      voiceStop();
    }
    cleanup();
    if (phrases.length > 0) {
      voiceAction(phrases);
    } else if (problem === 'edge') {
      toast(T(`The voice on the phone did not start. Try again, or download it again in Settings › General.`, `A voz no telemóvel não arrancou. Tenta outra vez, ou volta a descarregá-la em Ajustes › Geral.`, `La voz en el móvil no arrancó. Inténtalo otra vez o vuelve a descargarla en Ajustes › General.`, `La voix sur le téléphone n'a pas démarré. Réessayez, ou retéléchargez-la dans Réglages › Général.`, `Die Stimme auf dem Handy startete nicht. Versuch es nochmal oder lade sie in Einstellungen › Allgemein neu.`, `La voce sul telefono non è partita. Riprova, o riscaricala in Impostazioni › Generali.`));
    } else if (problem && problem !== 'no-speech') {
      voiceProblem(problem);
    } else {
      voiceNothingHeard(micOpen, `${VOICE_LANGS[lang]} · ${voiceEdgeTitle()} · ${trail.join(' › ')}`, true);
    }
  }

  // The engine's text without "[unk]" (anything that is not a command word)
  function clean(text) {
    return String(text || '').replace(/\[unk\]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  // The engine's last words for what it heard so far, then done (a tap, or the time limit)
  function wrapUp(why) {
    trail.push(why);
    clearTimeout(limitTimer);
    if (recognizer === null) {
      finish();
      return;
    }
    try {
      recognizer.retrieveFinalResult();
    } catch (error) {
      // Gone already
    }
    quietTimer = setTimeout(function () {
      finish(why === '9s' ? 'no-speech' : undefined);
    }, 600);
  }

  voiceRecognizer = handle;
  voiceFinishNow = function () {
    wrapUp('tap');
  };
  voiceCancelNow = function () {
    handled = true;
    if (voiceRecognizer === handle) {
      voiceFinishNow = null;
      voiceStop();
    }
    cleanup();
  };
  voiceAudioHold();
  voicePanelShow(voiceEdgeModels[lang] ? T(`Opening the microphone…`, `A abrir o microfone…`, `Abriendo el micrófono…`, `Ouverture du micro…`, `Mikrofon wird geöffnet…`, `Apro il microfono…`)
    : T(`Getting the voice ready…`, `A preparar a voz…`, `Preparando la voz…`, `Préparation de la voix…`, `Stimme wird vorbereitet…`, `Preparo la voce…`));
  Promise.all([
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 }, video: false }),
    voiceEdgeModel(lang),
  ]).then(function (ready) {
    stream = ready[0];
    if (handled) {
      cleanup();
      return;
    }
    trail.push('mic');
    micOpen = true;
    recognizer = new ready[1].KaldiRecognizer(context.sampleRate, JSON.stringify(voiceGrammar(lang)));
    // Partial results only show that words come in: half-way through other speech they can be a
    // command word ("hello" → "hold"); the final result of each phrase decides
    recognizer.on('partialresult', function (message) {
      const text = clean(message.result && message.result.partial);

      if (text !== '' && !handled) {
        voicePanelHeard(text);
        if (trail.indexOf('partial') < 0) {
          trail.push('partial');
        }
      }
    });
    recognizer.on('result', function (message) {
      const text = clean(message.result && message.result.text);

      trail.push(text === '' ? 'result:-' : 'result');
      if (text === '' || handled) {
        // Only "[unk]": keep listening for a command
        return;
      }
      const combined = phrases.length > 0 ? `${phrases[0]} ${text}`.trim() : text;

      phrases = [combined];
      voicePanelHeard(combined);
      clearTimeout(quietTimer);
      if (voiceIsPrefixOnly(combined)) {
        quietTimer = setTimeout(function () {
          finish();
        }, 1600);
        return;
      }
      // A command, or words that are none (then "did not understand" names them)
      finish();
    });
    recognizer.on('error', function (message) {
      trail.push(`error:${message.error}`);
      finish('edge');
    });
    source = context.createMediaStreamSource(stream);
    processor = context.createScriptProcessor(4096, 1, 1);
    processor.onaudioprocess = function (event) {
      if (recognizer !== null) {
        try {
          recognizer.acceptWaveform(event.inputBuffer);
        } catch (error) {
          // A chunk lost
        }
      }
    };
    source.connect(processor);
    // Chrome only runs the processor when it leads somewhere; it outputs silence
    processor.connect(context.destination);
    if (context.state === 'suspended') {
      context.resume().catch(noop);
    }
    voicePanelStatus(voiceListeningText());
    limitTimer = setTimeout(function () {
      wrapUp('9s');
    }, VOICE_LIMIT_MS);
  }).catch(function (error) {
    const name = error && error.name ? error.name : String(error && error.message ? error.message : error);

    trail.push(`fail:${name}`);
    finish(name === 'NotAllowedError' || name === 'SecurityError' ? 'not-allowed'
      : name === 'NotFoundError' ? 'audio-capture' : 'edge');
  });
}

// ---- Calling the baby by name (hands-free). With "Call by name" on (phone memory `hotword`), the
// voice on the phone keeps listening while the app is open and visible, but acts only after a
// baby's name: "Lia, pee" does it at once, "Lia" alone opens the panel for a command. With twins
// the name picks the baby. Words that are no name are ignored (ordinary talk does nothing).
// Each baby's name is also "taught" by voice (`hotword-words` = { babyId: [words the model heard
// for it] }), so names the model does not know still work through the words it hears instead.
let hotword = null;
let hotwordStarting = null;
let hotwordRetryAt = 0;

function hotwordOn() {
  return phoneGet('hotword') === true;
}

function hotwordWanted() {
  return hotwordOn() && config.setup_done !== 0 && !loginOpen && document.visibilityState === 'visible'
    && window.isSecureContext && Boolean(navigator.mediaDevices) && voiceEdgeSupported()
    && voiceEdgeReady(langCurrent());
}

// [{ id, name }] for every baby (the one on screen and the twins kept aside)
function hotwordBabies() {
  return babies.order.map(function (id) {
    const blob = babies.data[id];
    const name = id === babies.active ? config.name : (blob && blob.config ? blob.config.name : '');

    return { id: id, name: String(name || '').trim() };
  }).filter(function (baby) {
    return baby.name !== '';
  });
}

function hotwordLearned(id) {
  const all = phoneGet('hotword-words');

  return all !== null && typeof all === 'object' && Array.isArray(all[id]) ? all[id] : [];
}

// The words that wake it: { words: [as the model writes them], map: { plain word: baby id } }
function hotwordWords() {
  const words = [];
  const map = {};

  for (const baby of hotwordBabies()) {
    const own = baby.name.toLowerCase().split(/[\s,.;-]+/).concat(hotwordLearned(baby.id));

    for (const word of own) {
      const plain = plainText(word).replace(/[^a-z0-9]+/g, '');

      if (plain.length >= 2 && map[plain] === undefined) {
        map[plain] = baby.id;
        words.push(word);
      }
    }
  }
  return { words: words, map: map };
}

// A name in what was heard: { id, rest } (the words around the name), or null
function hotwordFind(text) {
  const map = hotwordWords().map;
  const tokens = String(text).split(/[\s,.;!?]+/).filter(Boolean);
  let id = null;
  const rest = [];

  for (const token of tokens) {
    const plain = plainText(token).replace(/[^a-z0-9]+/g, '');

    if (map[plain] !== undefined) {
      id = id === null ? map[plain] : id;
    } else {
      rest.push(token);
    }
  }
  return id === null ? null : { id: id, rest: rest.join(' ') };
}

function hotwordGrammar() {
  return JSON.stringify(voiceGrammar(hotword.lang).concat(hotwordWords().words));
}

// A recognizer for the current phase: the command words and the names, or anything (teaching)
function hotwordRecognizer(free) {
  if (hotword.recognizer !== null) {
    try {
      hotword.recognizer.remove();
    } catch (error) {
      // Gone already
    }
  }

  const grammar = free ? '' : hotwordGrammar();
  const recognizer = free ? new hotword.model.KaldiRecognizer(hotword.context.sampleRate)
    : new hotword.model.KaldiRecognizer(hotword.context.sampleRate, grammar);

  hotword.recognizer = recognizer;
  hotword.grammar = grammar;
  recognizer.on('partialresult', function (message) {
    if (hotword !== null && hotword.recognizer === recognizer && hotword.phase === 'command') {
      const found = hotwordFind(message.result && message.result.partial || '');
      const text = found !== null ? found.rest : String(message.result && message.result.partial || '').replace(/\[unk\]/g, ' ').trim();

      voicePanelHeard(text);
    }
  });
  recognizer.on('result', function (message) {
    if (hotword !== null && hotword.recognizer === recognizer) {
      hotwordResult(String(message.result && message.result.text || '').replace(/\[unk\]/g, ' ').replace(/\s+/g, ' ').trim());
    }
  });
  return recognizer;
}

function hotwordResult(text) {
  if (hotword.phase === 'teach') {
    hotwordTeachHeard(text);
    return;
  }

  const found = hotwordFind(text);

  if (hotword.phase === 'command') {
    // The name may be said again: only the other words count
    const words = found !== null ? found.rest : text;

    if (words !== '') {
      hotwordCommandEnd(words);
    }
    return;
  }
  if (found === null) {
    // Ordinary talk, no name: nothing happens
    return;
  }
  // Called by name: the screen comes back from sleep (the app's black screen or bedside clock)
  wake(false);
  if (voiceMatch(found.rest) !== '') {
    hotwordFor(found.id);
    hotwordChime();
    voiceAction(found.rest);
  } else {
    hotwordCommand(found.id);
  }
}

function hotwordChime() {
  if (navigator.vibrate) {
    navigator.vibrate(40);
  }
  if (config.buzzer_on !== 0 && !buzzerIsPlaying()) {
    buzzerPlay(MELODY_CLICK);
  }
}

// The named baby comes on screen (twins)
function hotwordFor(id) {
  if (id !== babies.active && babies.order.indexOf(id) >= 0) {
    babySwitch(id);
  }
}

// Microphone on, engine loaded, listening for a name; resolves when listening
function hotwordStart() {
  if (hotword !== null) {
    return Promise.resolve(hotword);
  }
  if (hotwordStarting !== null) {
    return hotwordStarting;
  }
  if (!hotwordWanted()) {
    return Promise.reject(new Error('off'));
  }

  const AudioClass = window.AudioContext || window.webkitAudioContext;
  // Inside a tap it may run at once; otherwise the next tap resumes it (touchEndCb)
  const context = new AudioClass();
  const lang = langCurrent();

  if (context.state === 'suspended') {
    context.resume().catch(noop);
  }
  hotwordStarting = Promise.all([
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 }, video: false }),
    voiceEdgeModel(lang),
  ]).then(function (ready) {
    hotwordStarting = null;
    if (!hotwordWanted() || lang !== langCurrent()) {
      for (const track of ready[0].getTracks()) {
        track.stop();
      }
      context.close().catch(noop);
      throw new Error('off');
    }
    hotword = { context: context, stream: ready[0], model: ready[1], lang: lang, phase: 'listen', recognizer: null, grammar: '', timer: 0, limit: 0, teach: null };
    hotword.source = context.createMediaStreamSource(hotword.stream);
    hotword.processor = context.createScriptProcessor(4096, 1, 1);
    hotword.processor.onaudioprocess = function (event) {
      if (hotword !== null && hotword.recognizer !== null) {
        try {
          hotword.recognizer.acceptWaveform(event.inputBuffer);
        } catch (error) {
          // A chunk lost
        }
      }
    };
    hotword.source.connect(hotword.processor);
    hotword.processor.connect(context.destination);
    hotwordRecognizer(false);
    hotwordPaint();
    return hotword;
  }, function (error) {
    hotwordStarting = null;
    context.close().catch(noop);
    // Not again for a minute (no prompt loop); a refused microphone is said once
    hotwordRetryAt = Date.now() + 60000;
    if (error && (error.name === 'NotAllowedError' || error.name === 'SecurityError')) {
      voiceProblem('not-allowed');
    }
    throw error;
  });
  return hotwordStarting;
}

function hotwordStop() {
  if (hotword === null) {
    return;
  }

  const old = hotword;

  hotword = null;
  clearTimeout(old.timer);
  clearTimeout(old.limit);
  if (voiceRecognizer !== null && voiceRecognizer.hotword) {
    voiceFinishNow = null;
    voiceCancelNow = null;
    voiceStop();
  }
  old.processor.onaudioprocess = null;
  old.processor.disconnect();
  old.source.disconnect();
  for (const track of old.stream.getTracks()) {
    track.stop();
  }
  if (old.recognizer !== null) {
    try {
      old.recognizer.remove();
    } catch (error) {
      // Gone already
    }
  }
  old.context.close().catch(noop);
  hotwordPaint();
}

// Each second (with the screen's wake lock check): stop when it should not listen; start again
// when it should (a refused or failed start waits a minute)
function hotwordCheck() {
  if (hotword !== null) {
    if (!hotwordWanted() || hotword.lang !== langCurrent()) {
      hotwordStop();
    } else if (hotword.phase === 'listen' && hotword.grammar !== hotwordGrammar()) {
      // A name changed, a twin came or a name was taught
      hotwordRecognizer(false);
    }
  } else if (hotwordWanted() && hotwordStarting === null && Date.now() > hotwordRetryAt) {
    hotwordStart().catch(noop);
  }
}

// A tap: the browser may now run the audio it kept paused
function hotwordTouch() {
  if (hotword !== null && hotword.context.state === 'suspended') {
    hotword.context.resume().catch(noop);
  }
}

// The small green dot on the microphone buttons while it listens for a name
function hotwordPaint() {
  for (const node of document.querySelectorAll('.mic-btn')) {
    node.classList.toggle('hotword', hotword !== null);
  }
}

// "Lia" alone (or a tap on the microphone while it listens for names): the panel, then a command
function hotwordCommand(id) {
  hotwordFor(id);
  hotwordChime();
  hotword.phase = 'command';

  const handle = {
    hotword: true,
    abort: hotwordBackToListen,
  };

  voiceRecognizer = handle;
  voiceFinishNow = function () {
    try {
      hotword.recognizer.retrieveFinalResult();
    } catch (error) {
      // Gone already
    }
    clearTimeout(hotword.timer);
    hotword.timer = setTimeout(function () {
      hotwordCommandEnd('');
    }, 700);
  };
  voiceCancelNow = function () {
    hotwordCommandEnd(null);
  };
  for (const node of document.querySelectorAll('.mic-btn')) {
    node.classList.add('listening');
  }
  voicePanelShow(voiceListeningText());
  clearTimeout(hotword.limit);
  hotword.limit = setTimeout(function () {
    hotwordCommandEnd('');
  }, VOICE_LIMIT_MS);
}

function hotwordBackToListen() {
  if (hotword !== null) {
    clearTimeout(hotword.timer);
    clearTimeout(hotword.limit);
    hotword.phase = 'listen';
  }
}

// `text`: the command heard ('' = nothing, null = cancelled); back to listening for names
function hotwordCommandEnd(text) {
  hotwordBackToListen();
  if (voiceRecognizer !== null && voiceRecognizer.hotword) {
    voiceFinishNow = null;
    voiceCancelNow = null;
    voiceStop();
  }
  if (text === null) {
    return;
  }
  if (text !== '') {
    voiceAction([text]);
  } else {
    toast(T(`I heard nothing.`, `Não ouvi nada.`, `No oí nada.`, `Je n'ai rien entendu.`, `Nichts gehört.`, `Non ho sentito nulla.`));
  }
}

// ---- Teaching a name: the engine listens with no word list; what it writes for the name becomes
// that baby's wake words
function hotwordTeachShow(id) {
  const baby = hotwordBabies().find(function (one) {
    return one.id === id;
  });
  const name = baby ? baby.name : config.name;
  const panel = modal('hotword-teach');

  label(panel, 'title center', T(`Teach the name`, `Ensinar o nome`, `Enseñar el nombre`, `Apprendre le prénom`, `Namen beibringen`, `Insegnare il nome`));
  label(panel, 'body center', T(`Say "${name}" three times, with a short pause each time.`, `Diz «${name}» três vezes, com uma pequena pausa entre cada.`, `Di «${name}» tres veces, con una pausa entre cada una.`, `Dites « ${name} » trois fois, avec une petite pause à chaque fois.`, `Sag „${name}“ dreimal, jeweils mit einer kurzen Pause.`, `Di' «${name}» tre volte, con una breve pausa ogni volta.`));

  const dots = add(panel, el('div', 'teach-dots'));

  for (let i = 0; i < 3; i++) {
    add(dots, el('i'));
  }

  const status = label(panel, 'small muted center teach-status', T(`Opening the microphone…`, `A abrir o microfone…`, `Abriendo el micrófono…`, `Ouverture du micro…`, `Mikrofon wird geöffnet…`, `Apro il microfono…`));
  const row = add(panel, el('div', 'modal-buttons'));

  button(row, 'soft', T(`Close`, `Fechar`, `Cerrar`, `Fermer`, `Schließen`, `Chiudi`), function hotwordTeachCloseCb() {
    hotwordTeachEnd(false);
    alertClose();
  });
  hotwordStart().then(function () {
    if (!panel.isConnected) {
      return;
    }
    hotwordTouch();
    hotword.phase = 'teach';
    hotword.teach = { id: id, name: name, heard: [], dots: dots, status: status, row: row, panel: panel };
    hotwordRecognizer(true);
    status.textContent = voiceListeningText();
    clearTimeout(hotword.limit);
    hotword.limit = setTimeout(function () {
      hotwordTeachEnd(true);
    }, 15000);
  }, function () {
    status.textContent = T(`The microphone did not open.`, `O microfone não abriu.`, `El micrófono no se abrió.`, `Le micro ne s'est pas ouvert.`, `Das Mikrofon ging nicht an.`, `Il microfono non si è aperto.`);
  });
}

// Words that can never be a name: commands and the common words
function hotwordUsable(word) {
  const plain = plainText(word).replace(/[^a-z0-9]+/g, '');
  const fillers = VOICE_FILLERS[hotword.lang].split('|').map(function (one) {
    return plainText(one);
  });

  return plain.length >= 2 && voiceMatch(word) === '' && fillers.indexOf(plain) < 0;
}

function hotwordTeachHeard(text) {
  const teach = hotword.teach;

  if (teach === null || text === '') {
    return;
  }

  const words = text.split(' ').filter(hotwordUsable);

  if (words.length === 0) {
    return;
  }
  teach.heard.push(words);
  for (let i = 0; i < teach.dots.children.length; i++) {
    teach.dots.children[i].classList.toggle('on', i < teach.heard.length);
  }
  teach.status.textContent = `«${words.join(' ')}»`;
  if (teach.heard.length >= 3) {
    hotwordTeachEnd(true);
  }
}

// Keeps what was heard (the most frequent words, up to three) and listens for names again
function hotwordTeachEnd(keep) {
  if (hotword === null || hotword.teach === null) {
    return;
  }

  const teach = hotword.teach;
  const count = {};

  hotword.teach = null;
  clearTimeout(hotword.limit);
  for (const words of teach.heard) {
    for (const word of words) {
      count[word] = (count[word] || 0) + 1;
    }
  }

  const best = Object.keys(count).sort(function (a, b) {
    return count[b] - count[a];
  }).slice(0, 3);

  hotword.phase = 'listen';
  if (keep && best.length > 0) {
    const all = phoneGet('hotword-words');
    const next = all !== null && typeof all === 'object' ? all : {};

    next[teach.id] = best;
    phoneSet('hotword-words', next);
  }
  hotwordRecognizer(false);
  if (!keep || !teach.panel.isConnected) {
    return;
  }
  teach.row.textContent = '';
  if (best.length > 0) {
    teach.status.textContent = T(`Done. It wakes up on: ${best.join(', ')}. Try "${teach.name}, pee".`, `Pronto. Acorda com: ${best.join(', ')}. Experimenta «${teach.name}, xixi».`, `Listo. Se activa con: ${best.join(', ')}. Prueba «${teach.name}, pis».`, `C'est fait. Il réagit à : ${best.join(', ')}. Essayez « ${teach.name}, pipi ».`, `Fertig. Reagiert auf: ${best.join(', ')}. Probier „${teach.name}, nasse Windel“.`, `Fatto. Si attiva con: ${best.join(', ')}. Prova «${teach.name}, pannolino bagnato».`);
    button(teach.row, 'primary', T(`OK`, `Ok`, `OK`, `OK`, `OK`, `OK`), alertClose);
  } else {
    teach.status.textContent = T(`I did not hear the name. Speak close to the phone and try again.`, `Não ouvi o nome. Fala perto do telemóvel e tenta outra vez.`, `No oí el nombre. Habla cerca del móvil e inténtalo otra vez.`, `Je n'ai pas entendu le prénom. Parlez près du téléphone et réessayez.`, `Ich habe den Namen nicht gehört. Sprich nah am Handy und versuch es nochmal.`, `Non ho sentito il nome. Parla vicino al telefono e riprova.`);
    button(teach.row, 'soft', T(`Close`, `Fechar`, `Cerrar`, `Fermer`, `Schließen`, `Chiudi`), alertClose);
    button(teach.row, 'primary', T(`Try again`, `Tentar outra vez`, `Reintentar`, `Réessayer`, `Nochmal`, `Riprova`), function hotwordTeachAgainCb() {
      hotwordTeachShow(teach.id);
    });
  }
}

// Settings › General: the switch, what it does, and "Teach the name"
function addHotwordRow(list) {
  if (!voiceEdgeSupported()) {
    return;
  }

  const name = config.name || T(`Baby`, `Bebé`, `Bebé`, `Bébé`, `Baby`, `Bebè`);
  const input = addSwitch(list, T(`Call by name`, `Chamar pelo nome`, `Llamar por el nombre`, `Appeler par le prénom`, `Beim Namen rufen`, `Chiamare per nome`), hotwordOn(), hotwordSwitchCb);

  addRowNote(input, T(`Say "${name}, pee" without touching the phone. The microphone stays on while the app is open (more battery).`, `Diz «${name}, xixi» sem tocar no telemóvel. O microfone fica ligado enquanto a app está aberta (gasta mais bateria).`, `Di «${name}, pis» sin tocar el móvil. El micrófono queda encendido mientras la app está abierta (gasta más batería).`, `Dites « ${name}, pipi » sans toucher le téléphone. Le micro reste allumé tant que l'app est ouverte (plus de batterie).`, `Sag „${name}, nasse Windel“, ohne das Handy zu berühren. Das Mikrofon bleibt an, solange die App offen ist (mehr Akku).`, `Di' «${name}, pannolino bagnato» senza toccare il telefono. Il microfono resta acceso mentre l'app è aperta (più batteria).`));
  if (hotwordOn()) {
    for (const baby of hotwordBabies()) {
      const control = addRow(list, T(`Teach the name`, `Ensinar o nome`, `Enseñar el nombre`, `Apprendre le prénom`, `Namen beibringen`, `Insegnare il nome`) + (hotwordBabies().length > 1 ? ` · ${baby.name}` : ''));

      button(control, 'soft small-btn', hotwordLearned(baby.id).length > 0 ? hotwordLearned(baby.id).join(', ') : T(`Teach`, `Ensinar`, `Enseñar`, `Apprendre`, `Beibringen`, `Insegna`), function hotwordTeachCb() {
        hotwordTeachShow(baby.id);
      });
    }
  }
}

function hotwordSwitchCb(event) {
  const input = event.target;

  if (!input.checked) {
    phoneSet('hotword', false);
    hotwordStop();
    refresh();
    return;
  }
  if (!window.isSecureContext || !navigator.mediaDevices) {
    input.checked = false;
    voiceProblem('insecure');
    return;
  }
  phoneSet('hotword', true);
  hotwordRetryAt = 0;

  function ready() {
    hotwordStart().then(function () {
      refresh();
      if (hotwordLearned(babies.active).length === 0) {
        hotwordTeachShow(babies.active);
      }
    }, function () {
      refresh();
    });
  }

  if (!voiceEdgeReady(langCurrent())) {
    // The voice on the phone is needed first
    voiceEdgeDownload(ready);
    return;
  }
  ready();
}

function toast(text) {
  const old = document.querySelector('.toast');

  if (old !== null) {
    old.remove();
  }

  const node = add(document.body, el('div', 'toast', text));

  // Long messages (what went wrong, the command list) stay longer
  setTimeout(function () {
    node.remove();
  }, 2900 + Math.max(0, String(text).length - 40) * 45);
}

function plainText(text) {
  return String(text).toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '');
}

// The words for each command in each language (en, pt, es, fr, de, it), lower case and without
// accents. The app's language is tried first, then the others; the first command that matches wins,
// in this order (so "woke" comes before "nap", "wet" and "dirty" before the rest)
const VOICE_WORDS = [
  ['finish', [
    'finish|finished|done|stop|end|that is it',
    'terminar|termina|terminou|terminamos|acabar|acaba|acabou|acabamos|parar|fim|chega|ja esta',
    'terminar|termina|termino|terminamos|acabar|acaba|acabo|parar|fin|basta|listo|ya esta',
    'terminer|termine|terminee|fini|finie|finir|fin|arreter|arrete|stop|c est fini',
    'fertig|beenden|beende|ende|stopp|stop|aufhoren|schluss',
    'finito|finita|finire|fine|basta|stop|termina|terminare|terminato|ferma|abbiamo finito',
  ]],
  ['pause', [
    'pause|wait|hold on|hold',
    'pausa|pausar|espera|esperar',
    'pausa|pausar|espera|esperar',
    'pause|attends|attendre|attendez',
    'pause|pausieren|warte|warten',
    'pausa|aspetta|aspettare',
  ]],
  ['resume', [
    'resume|continue|go on|carry on|keep going',
    'continuar|continua|retomar|retoma|seguir',
    'continuar|continua|seguir|sigue|reanudar|reanuda',
    'reprendre|reprends|reprend|continuer|continue',
    'weiter|weitermachen|fortsetzen|fortfahren',
    'riprendi|riprendiamo|ricomincia|riprendere|continua|continuare|vai avanti',
  ]],
  ['swap', [
    'switch|swap|change|other side|other breast',
    'trocar|troca|troquei|mudar|muda|mudei|outra mama|outro lado|outra maminha',
    'cambiar|cambia|cambio|otro pecho|otro lado',
    'changer|change|autre sein|autre cote',
    'wechseln|wechsel|wechsle|andere seite|andere brust',
    'cambia|cambiare|cambio|altro seno|altro lato',
  ]],
  ['left', [
    'left',
    'esquerda|esquerdo|esquerdinha',
    'izquierda|izquierdo',
    'gauche',
    'links|linke|linken',
    'sinistra|sinistro',
  ]],
  ['right', [
    'right',
    'direita|direito|direitinha',
    'derecha|derecho',
    'droite|droit',
    'rechts|rechte|rechten',
    'destra|destro',
  ]],
  ['both_diaper', [
    'pee and poop|poop and pee|wet and dirty|dirty and wet|both diapers|full diaper',
    'xixi e coco|coco e xixi|fralda completa|fralda cheia|xixi com coco|coco com xixi',
    'pis y caca|caca y pis|pipi y caca|caca y pipi|panal completo',
    'pipi et caca|caca et pipi|pipi et selles|couche complete',
    'pipi und kacka|nass und voll|volle und nasse windel',
    'pipi e cacca|cacca e pipi|pannolino completo',
  ]],
  ['open_diaper', [
    'add diaper|new diaper|log diaper|open diaper|change diaper|diaper',
    'adicionar fralda|nova fralda|registar fralda|abrir fralda|mudar fralda|fralda',
    'anadir panal|nuevo panal|registrar panal|cambiar panal|panal',
    'ajouter couche|nouvelle couche|changer couche|couche',
    'windel eintragen|neue windel|windel wechseln|windel',
    'aggiungi pannolino|nuovo pannolino|cambia pannolino|pannolino',
  ]],
  ['dirty', [
    'poop|poo|pooh|dirty|dirty diaper|dirty nappy',
    'coco|caca|fralda suja|cocozinho',
    'caca|popo|panal sucio|sucio',
    'caca|selles|couche sale',
    'kacka|kaka|kacke|stuhl|volle windel|stinkewindel',
    'cacca|popo|pannolino sporco|sporco',
  ]],
  ['wet', [
    'pee|wee|wet|wet diaper|wet nappy',
    'xixi|chichi|fralda molhada|xixizinho',
    'pis|pipi|panal mojado|mojado',
    'pipi|couche mouillee|mouillee',
    'pipi|nass|nasse windel|pinkeln',
    'pipi|pannolino bagnato|bagnato',
  ]],
  ['open_bottle', [
    'add bottle|new bottle|log bottle|give bottle|bottle now',
    'adicionar biberao|novo biberao|registar biberao|dar biberao|dar o biberao',
    'anadir biberon|nuevo biberon|registrar biberon|dar biberon',
    'ajouter biberon|nouveau biberon|donner biberon',
    'flaschchen eintragen|neues flaschchen|flasche geben',
    'aggiungi biberon|nuovo biberon|dare biberon',
  ]],
  ['open_sleep', [
    'add sleep|log sleep|new sleep|add nap|log nap',
    'adicionar sono|registar sono|novo sono|adicionar sesta|registar sesta',
    'anadir sueno|registrar sueno|anadir siesta',
    'ajouter sommeil|ajouter sieste|noter sommeil',
    'schlaf eintragen|nickerchen eintragen',
    'aggiungi sonno|aggiungi nanna|registra sonno',
  ]],
  ['snooze', [
    'snooze|15 more minutes|fifteen more minutes|15 more min|later 15|delay feed',
    'adiar|mais 15 minutos|mais 15 min|mais 15|mais quinze minutos|mais quinze|daqui a 15 minutos',
    'posponer|15 minutos mas|15 min mas|quince minutos mas',
    'reporter|encore 15 minutes|encore 15 min|quinze minutes de plus',
    'schlummern|noch 15 minuten|noch 15 min|spater erinnern',
    'rimanda|altri 15 minuti|altri 15 min',
  ]],
  ['vitd', [
    'gave vitamin d|vitamin d given|vitamin d drops|take vitamin d',
    'dei vitamina d|vitamina d dada|dar vitamina d|gotas vitamina d|gotas de vitamina',
    'di vitamina d|vitamina d dada|gotas vitamina d',
    'vitamine d donnee|donne vitamine d|gouttes vitamine d',
    'vitamin d gegeben|vitamin d tropfen',
    'vitamina d data|gocce vitamina d',
  ]],
  ['burp', [
    'burp|burped|baby burped',
    'arrotou|arroto|fez arroto|ja arrotou',
    'eructo|hizo eructo|ya eructo',
    'rot|a fait son rot|fait son rot',
    'bauerchen|bauerchen gemacht',
    'ruttino|ha fatto il ruttino',
  ]],
  ['woke', [
    'woke|woke up|awake|wake up|is up',
    'acordou|acordar|acordado|acordada|despertou',
    'desperto|desperta|despierto|despierta|se desperto',
    'reveille|reveillee|reveil|s est reveille',
    'aufgewacht|wach|aufgestanden',
    'sveglio|sveglia|svegliato|svegliata|si e svegliato',
  ]],
  ['nap', [
    'asleep|sleep|sleeping|nap|fell asleep|slept',
    'dormiu|dormir|dorme|adormeceu|adormecer|sesta|soninho|sono|a dormir|esta a dormir|ja dorme',
    'dormido|dormida|duerme|dormir|siesta|se durmio|durmio',
    'dort|dormir|sieste|endormi|endormie|s est endormi|a dormi',
    'schlaft|schlafen|eingeschlafen|schlafchen|nickerchen|geschlafen',
    'dorme|dormire|nanna|addormentato|addormentata|pisolino|ha dormito',
  ]],
  ['lullaby', [
    'lullaby|song|music|sing',
    'cancao|musica|canta|cantar|cancaozinha|embalar',
    'cancion|nana|musica|canta|cantar',
    'berceuse|chanson|musique|chante|chanter',
    'schlaflied|lied|musik|singen|sing',
    'ninna nanna|ninnananna|canzone|musica|canta|cantare',
  ]],
  ['next_sound', [
    'next sound|another sound|other sound|change sound|change noise|another noise|next noise',
    'outro som|proximo som|som seguinte|mudar som|mudar o som|muda o som|outro ruido|proximo ruido',
    'otro sonido|siguiente sonido|cambiar sonido|cambia el sonido',
    'autre son|son suivant|changer de son|autre bruit',
    'anderes gerausch|nachstes gerausch|gerausch wechseln|anderes rauschen',
    'altro suono|suono successivo|cambia suono|altro rumore',
  ]],
  ['noise', [
    'noise|white noise|sounds|shush',
    'ruido|ruido branco|sons|barulho|sons para dormir',
    'ruido|ruido blanco|sonidos',
    'bruit|bruit blanc|sons',
    'rauschen|gerausche|weisses rauschen',
    'rumore|rumore bianco|suoni',
  ]],
  ['stop_sound', [
    'stop song|stop the song|stop music|stop the music|stop noise|stop the noise|stop sounds|stop the sounds|music off|sound off|silence|be quiet|quiet',
    'parar cancao|parar a cancao|para a cancao|parar musica|parar a musica|para a musica|parar ruido|parar o ruido|para o ruido|parar sons|parar os sons|desligar som|desligar o som|desliga o som|desligar musica|desligar a musica|desliga a musica|desligar cancao|desliga a cancao|desligar ruido|desliga o ruido|silencio|calar|cala',
    'parar cancion|parar la cancion|para la cancion|parar musica|parar la musica|para la musica|parar ruido|parar el ruido|para el ruido|apagar musica|apaga la musica|apagar sonido|apaga el sonido|silencio',
    'arreter chanson|arreter la chanson|arrete la chanson|arreter musique|arreter la musique|arrete la musique|arreter le bruit|arrete le bruit|coupe le son|couper le son|silence|chut',
    'lied aus|musik aus|stopp musik|musik stopp|lied stopp|rauschen aus|ton aus|gerausche aus|ruhe|leise',
    'ferma canzone|ferma la canzone|ferma musica|ferma la musica|ferma il rumore|ferma rumore|spegni musica|spegni la musica|spegni il rumore|basta musica|silenzio',
  ]],
  ['next_song', [
    'next song|another song|other song|change song|change the song|different song',
    'proxima cancao|outra cancao|cancao seguinte|muda a cancao|mudar a cancao|mudar cancao|troca a cancao|trocar cancao|proxima musica|outra musica',
    'siguiente cancion|otra cancion|cambia la cancion|cambiar cancion|cambiar la cancion|proxima cancion',
    'chanson suivante|autre chanson|change de chanson|changer de chanson|changer la chanson',
    'nachstes lied|anderes lied|lied wechseln|neues lied',
    'prossima canzone|altra canzone|cambia canzone|cambia la canzone|cambiare canzone',
  ]],
  ['screen_off', [
    'screen off|turn off screen|dark screen|bedside clock',
    'apagar ecra|apaga o ecra|desligar ecra|escurecer ecra|relogio de noite',
    'apagar pantalla|apaga la pantalla|oscurecer pantalla',
    'eteindre ecran|eteins l ecran|ecran noir',
    'bildschirm aus|display aus',
    'spegni schermo|schermo spento',
  ]],
  ['switch_baby', [
    'switch baby|other baby|next baby|change baby',
    'trocar bebe|outro bebe|proximo bebe|mudar de bebe',
    'cambiar bebe|otro bebe|siguiente bebe',
    'changer bebe|autre bebe|bebe suivant',
    'baby wechseln|anderes baby|nachstes baby',
    'cambia bebe|altro bebe',
  ]],
  ['light', [
    'night light|nightlight|light on|turn on the light',
    'luz de presenca|luz de noite|ligar a luz|liga a luz|acender a luz|acende a luz|luz',
    'luz nocturna|encender la luz|enciende la luz|luz',
    'veilleuse|allumer la lumiere|allume la lumiere|lumiere',
    'nachtlicht|licht an|licht',
    'luce notturna|accendi la luce|accendere la luce|luce',
  ]],
  ['light_off', [
    'light off|lights off|turn off the light|switch off the light',
    'desligar a luz|desliga a luz|apagar a luz|apaga a luz',
    'apagar la luz|apaga la luz',
    'eteindre la lumiere|eteins la lumiere|eteindre la veilleuse|eteins la veilleuse',
    'licht aus|nachtlicht aus',
    'spegni la luce|spegnere la luce',
  ]],
  ['info', [
    'last feed|next feed|when is the next|how long|summary|last breast|status|milk time',
    'ultima mamada|proxima mamada|hora do leite|quando e a proxima|quanto tempo|resumo|ultima mama|quando mamou|ponto da situacao',
    'ultima toma|proxima toma|hora de la leche|cuanto tiempo|resumen|ultimo pecho|cuando comio',
    'derniere tetee|prochaine tetee|heure du lait|dernier repas|prochain repas|combien de temps|resume|dernier sein',
    'letztes stillen|nachstes stillen|milchzeit|wie lange|zusammenfassung|letzte seite|status',
    'ultima poppata|prossima poppata|ora del latte|quanto tempo|riepilogo|ultimo seno|quando ha mangiato',
  ]],
  // Pages: the four tabs, then the pages of Extras (page_<id>)
  ['go_home', [
    'home|home screen|main screen|go home|go back|back|start screen',
    'inicio|ecra inicial|pagina inicial|casa|voltar|voltar atras|principal',
    'inicio|pantalla inicial|pagina principal|casa|volver|atras',
    'accueil|ecran d accueil|page d accueil|maison|retour',
    'startseite|start|zuhause|zuruck|hauptseite',
    'home|inizio|schermata iniziale|pagina iniziale|casa|indietro',
  ]],
  ['go_log', [
    'log|history|records|list',
    'registo|registos|historico|lista|lista de mamadas',
    'registro|registros|historial|lista',
    'journal|historique|liste',
    'protokoll|verlauf|liste|eintrage',
    'registro|cronologia|storico|lista',
  ]],
  ['go_extras', [
    'extras|extra',
    'extras',
    'extras',
    'extras',
    'extras',
    'extra|extras',
  ]],
  ['go_settings', [
    'settings|options|preferences|setup',
    'ajustes|definicoes|configuracoes|configuracao|opcoes',
    'ajustes|configuracion|opciones|preferencias',
    'reglages|parametres|options|preferences',
    'einstellungen|optionen',
    'impostazioni|opzioni',
  ]],
  ['page_stats', [
    'statistics|stats|charts|chart|graphs',
    'estatisticas|graficos|grafico',
    'estadisticas|graficos|grafico',
    'statistiques|graphiques|graphique',
    'statistik|statistiken|diagramm|grafik',
    'statistiche|grafici|grafico',
  ]],
  ['page_growth', [
    'growth|weight|height|percentiles|percentile',
    'crescimento|peso|altura|percentis|percentil',
    'crecimiento|peso|altura|percentiles',
    'croissance|poids|taille|percentiles',
    'wachstum|gewicht|grosse|perzentile',
    'crescita|peso|altezza|percentili',
  ]],
  ['page_milk', [
    'milk|bottle|bottles|pump|pumping|breast milk',
    'leite|biberao|biberoes|bomba|extracao|tirar leite|leite materno',
    'leche|biberon|biberones|sacaleches|extraccion',
    'lait|biberon|biberons|tire lait|tirelait',
    'milch|flasche|flaschchen|abpumpen|pumpe',
    'latte|biberon|tiralatte|pompa',
  ]],
  ['page_reminders', [
    'reminders|reminder|vaccines|vaccine|vitamin|vitamin d',
    'lembretes|lembrete|vacinas|vacina|vitamina|vitamina d',
    'recordatorios|recordatorio|vacunas|vacuna|vitamina',
    'rappels|rappel|vaccins|vaccin|vitamine',
    'erinnerungen|erinnerung|impfungen|impfung|vitamin',
    'promemoria|vaccini|vaccino|vitamina',
  ]],
  ['page_diary', [
    'diary|photos|pictures|photo',
    'diario|fotos|fotografias|foto',
    'diario|fotos|foto',
    'carnet|photos|album|photo',
    'tagebuch|fotos|bilder|foto',
    'diario|foto|fotografie',
  ]],
  ['page_report', [
    'report|print|doctor',
    'relatorio|imprimir|medico|pediatra',
    'informe|imprimir|medico|pediatra',
    'rapport|imprimer|medecin|pediatre',
    'bericht|drucken|arzt|kinderarzt',
    'rapporto|resoconto|stampa|medico|pediatra',
  ]],
  ['page_history', [
    'full history|whole history|pdf|export',
    'historia completa|historico completo|pdf|exportar',
    'historial completo|pdf|exportar',
    'historique complet|pdf|exporter',
    'ganzer verlauf|gesamter verlauf|pdf|exportieren',
    'storico completo|cronologia completa|pdf|esportare',
  ]],
];

// What the listening panel shows, in the app's language: [title, phrases] per group. Each phrase
// is a command (tapping it does it too)
function voiceHelp() {
  return [
    [T(`Feed`, `Mamada`, `Toma`, `Tétée`, `Stillen`, `Poppata`),
      T(`left|right|switch|pause|continue|finish|burped|15 more min`, `esquerda|direita|trocar|pausa|continuar|terminar|arrotou|mais 15 min`, `izquierda|derecha|cambiar|pausa|continuar|terminar|eructó|15 min más`, `gauche|droite|changer|pause|reprendre|terminer|rot|encore 15 min`, `links|rechts|wechseln|Pause|weiter|fertig|Bäuerchen|noch 15 Min.`, `sinistra|destra|cambia|pausa|continua|fine|ruttino|altri 15 min`)],
    [T(`Bottle & Diaper`, `Biberão e Fralda`, `Biberón y Pañal`, `Biberon et Couche`, `Fläschchen & Windel`, `Biberon e Pannolino`),
      T(`bottle 60 ml|bottle 90 ml|add bottle|pee|poop|pee and poop|add diaper`, `biberão 60 ml|biberão 90 ml|adicionar biberão|xixi|cocó|xixi e cocó|adicionar fralda`, `biberón 60 ml|biberón 90 ml|añadir biberón|pis|caca|pis y caca|añadir pañal`, `biberon 60 ml|biberon 90 ml|ajouter biberon|pipi|caca|pipi et caca|ajouter couche`, `Fläschchen 60 ml|Fläschchen 90 ml|nasse Windel|volle Windel|Windel`, `biberon 60 ml|biberon 90 ml|aggiungi biberon|pipì|cacca|pipì e cacca|aggiungi pannolino`)],
    [T(`Sleep & Care`, `Sono e Cuidados`, `Sueño y Cuidados`, `Sommeil et Soins`, `Schlaf & Pflege`, `Sonno e Cura`),
      T(`asleep|woke up|slept 30 min|add sleep|gave vitamin d`, `adormeceu|acordou|dormiu 30 min|adicionar sono|dei vitamina d`, `dormido|despertó|durmió 30 min|añadir sueño|di vitamina d`, `endormi|réveillé|a dormi 30 min|ajouter sommeil|vitamine d donnée`, `schläft|wach|30 Min. geschlafen|Schlaf eintragen|Vitamin D gegeben`, `dorme|sveglio|ha dormito 30 min|aggiungi sonno|vitamina d data`)],
    [T(`Sounds & Light`, `Sons e Luz`, `Sonidos y Luz`, `Sons et Lumière`, `Töne & Licht`, `Suoni e Luce`),
      T(`song|next song|white noise|next sound|stop music|night light`, `canção|outra canção|ruído branco|outro som|parar canção|luz de presença`, `canción|otra canción|ruido blanco|otro sonido|parar música|luz nocturna`, `berceuse|autre chanson|bruit blanc|autre son|arrête la musique|veilleuse`, `Schlaflied|anderes Lied|Rauschen|anderes Geräusch|Musik aus|Nachtlicht`, `ninna nanna|altra canzone|rumore bianco|altro suono|ferma la musica|luce notturna`)],
    [T(`Go to`, `Ir para`, `Ir a`, `Aller à`, `Gehe zu`, `Vai a`),
      T(`home|log|extras|settings|statistics|growth|milk|reminders|diary|report`, `início|registo|extras|ajustes|estatísticas|crescimento|leite|lembretes|diário|relatório`, `inicio|registro|extras|ajustes|estadísticas|crecimiento|leche|recordatorios|diario|informe`, `accueil|journal|extras|réglages|statistiques|croissance|lait|rappels|carnet|rapport`, `Start|Protokoll|Extras|Einstellungen|Statistik|Wachstum|Milch|Erinnerungen|Tagebuch|Bericht`, `home|registro|extra|impostazioni|statistiche|crescita|latte|promemoria|diario|rapporto`)],
    [T(`Ask`, `Saber`, `Saber`, `Savoir`, `Fragen`, `Sapere`),
      T(`summary|last feed|next feed`, `resumo|última mamada|hora do leite`, `resumen|última toma|hora de la leche`, `résumé|dernier repas|heure du lait`, `Zusammenfassung|letztes Stillen|Milchzeit`, `riepilogo|ultima poppata|ora del latte`)],
  ].map(function (group) {
    return { title: group[0], items: group[1].split('|') };
  });
}

// Spoken feedback (TTS) for voice commands, off during quiet night or when muted in the voice panel
function voiceSpeakEnabled() {
  const saved = phoneGet('voice-speak');

  return saved === null ? true : Boolean(saved);
}

function voiceSpeak(text) {
  if (!text || !voiceSpeakEnabled() || config.buzzer_on === 0 || (isNight() && config.quiet_night !== 0)) {
    return;
  }
  if (!window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== 'function') {
    return;
  }
  try {
    window.speechSynthesis.cancel();

    const utter = new window.SpeechSynthesisUtterance(String(text).replace(/·/g, ', '));

    utter.lang = VOICE_LANGS[langCurrent()] || 'pt-PT';
    utter.rate = 1.02;
    utter.volume = [0.45, 0.75, 1][config.volume] || 0.8;
    window.speechSynthesis.speak(utter);
  } catch (error) {
    // Unsupported browser speech engine
  }
}

// General spoken-number & unit normalizer so "biberão 60 ml", "60ml", "biberão sessenta mililitros",
// "biberão cento e vinte", "biberão 6 0 m l" and "meia hora" all become clean digits + units
function voiceNormalizeNumbers(text) {
  let out = ` ${plainText(text)
    .replace(/(\d+)\s*[.,]\s*0+\b/g, '$1')
    .replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;

  // Normalize spoken/split units first
  const unitMap = [
    ['meia hora', '30 min'], ['half an hour', '30 min'], ['half hour', '30 min'], ['media hora', '30 min'], ['demi heure', '30 min'], ['halbe stunde', '30 min'], ['mezz ora', '30 min'],
    ['uma hora', '1 hora'], ['one hour', '1 hour'], ['una hora', '1 hora'], ['une heure', '1 heure'], ['eine stunde', '1 stunde'], ['un ora', '1 ora'],
    ['duas horas', '2 horas'], ['two hours', '2 hours'], ['dos horas', '2 horas'], ['deux heures', '2 heures'], ['zwei stunden', '2 stunden'], ['due ore', '2 ore'],
    ['tres horas', '3 horas'], ['three hours', '3 hours'],
    ['m l', 'ml'], ['eme ele', 'ml'], ['em ele', 'ml'], ['mililitros', 'ml'], ['mililitro', 'ml'], ['milliliters', 'ml'], ['milliliter', 'ml'], ['millilitres', 'ml'], ['millilitre', 'ml'], ['millilitri', 'ml'],
  ];

  for (const [words, rep] of unitMap) {
    out = out.split(` ${words} `).join(` ${rep} `);
  }

  // Convert arbitrary spoken numbers (units, tens, hundreds, e.g. "cento e vinte e cinco" -> "125")
  const numTokens = {
    zero: 0,
    um: 1, uma: 1, one: 1, uno: 1, un: 1, une: 1, eins: 1, eine: 1,
    dois: 2, duas: 2, two: 2, dos: 2, deux: 2, zwei: 2, due: 2,
    tres: 3, three: 3, trois: 3, drei: 3, tre: 3,
    quatro: 4, four: 4, cuatro: 4, quatre: 4, vier: 4, quattro: 4,
    cinco: 5, five: 5, cinq: 5, funf: 5, cinque: 5,
    seis: 6, six: 6, sechs: 6, sei: 6,
    sete: 7, seven: 7, siete: 7, sept: 7, sieben: 7, sette: 7,
    oito: 8, eight: 8, ocho: 8, huit: 8, acht: 8, otto: 8,
    nove: 9, nine: 9, nueve: 9, neuf: 9, neun: 9,
    dez: 10, ten: 10, diez: 10, dix: 10, zehn: 10, dieci: 10,
    onze: 11, eleven: 11, once: 11, elf: 11, undici: 11,
    doze: 12, twelve: 12, doce: 12, douze: 12, zwolf: 12, dodici: 12,
    treze: 13, thirteen: 13, trece: 13, treize: 13,
    catorze: 14, quatorze: 14, fourteen: 14,
    quinze: 15, fifteen: 15, quince: 15, funfzehn: 15, quindici: 15,
    dezasseis: 16, dezesseis: 16, sixteen: 16,
    dezassete: 17, dezessete: 17, seventeen: 17,
    dezoito: 18, eighteen: 18,
    dezanove: 19, dezenove: 19, nineteen: 19,
    vinte: 20, twenty: 20, veinte: 20, vingt: 20, zwanzig: 20, venti: 20,
    trinta: 30, thirty: 30, treinta: 30, trente: 30, dreissig: 30, trenta: 30,
    quarenta: 40, forty: 40, cuarenta: 40, quarante: 40, vierzig: 40, quaranta: 40,
    cinquenta: 50, fifty: 50, cincuenta: 50, cinquante: 50, funfzig: 50, cinquanta: 50,
    sessenta: 60, sixty: 60, sesenta: 60, soixante: 60, sechzig: 60, sessanta: 60,
    setenta: 70, seventy: 70, setenta_es: 70, siebzig: 70, settanta: 70,
    oitenta: 80, eighty: 80, ochenta: 80, achtzig: 80, ottanta: 80,
    noventa: 90, ninety: 90, noventa_es: 90, neunzig: 90, novanta: 90,
    cem: 100, cento: 100, hundred: 100, cien: 100, ciento: 100, cent: 100, hundert: 100,
    duzentos: 200, doscientos: 200, duecento: 200,
    trezentos: 300, trescientos: 300, trecento: 300,
    quatrocentos: 400,
  };
  const connectors = { e: true, and: true, y: true, et: true, und: true };
  const parts = out.trim().split(' ').filter(Boolean);
  const rebuilt = [];

  for (let i = 0; i < parts.length; i++) {
    const w = parts[i];

    // French 70/80/90 idioms
    if (w === 'quatre' && parts[i + 1] === 'vingt') {
      let val = 80;
      let j = i + 2;

      if (parts[j] && numTokens[parts[j]] !== undefined && numTokens[parts[j]] < 20) {
        val += numTokens[parts[j]];
        j++;
      }
      rebuilt.push(String(val));
      i = j - 1;
      continue;
    }
    if (numTokens[w] !== undefined) {
      let total = 0;
      let j = i;

      while (j < parts.length) {
        const cur = parts[j];

        if (connectors[cur] && j + 1 < parts.length && numTokens[parts[j + 1]] !== undefined) {
          j++;
          continue;
        }
        const v = numTokens[cur];

        if (v === undefined) {
          break;
        }
        if (v === 100 && total > 0 && total < 10) {
          total *= 100;
        } else {
          total += v;
        }
        j++;
      }
      rebuilt.push(String(total));
      i = j - 1;
    } else {
      rebuilt.push(w);
    }
  }

  // Merge ASR-split single digits right before "ml" (e.g. "6 0 ml" -> "60 ml", "1 2 0 ml" -> "120 ml")
  out = ` ${rebuilt.join(' ')} `
    .replace(/\b(\d)\s+(\d)\s+(\d)\s+ml\b/g, '$1$2$3 ml')
    .replace(/\b(\d)\s+(\d)\s+ml\b/g, '$1$2 ml');

  return out;
}

// Extracts a bottle ml amount and kind from a spoken phrase (e.g. "biberão 60 ml", "60ml fórmula", "leite 90")
function voiceParseBottle(phrase) {
  const norm = voiceNormalizeNumbers(phrase);
  const hasBottle = /\b(bottle|bottles|biberao|biberoes|biberon|biberones|beberao|beberon|viberao|viberon|biberam|biberom|mamadeira|mamadera|flasche|flaschchen|formula|leite|milk|leche|lait|milch|latte)\b/.test(norm);
  const hasExplicitMl = /\b(\d{1,3})\s*ml\b/.test(norm);
  const isSleepOrDiaper = /\b(dormiu|dormir|sono|sesta|sleep|slept|nap|fralda|xixi|coco|diaper|pee|poop)\b/.test(norm);

  if (!hasBottle && !(hasExplicitMl && !isSleepOrDiaper)) {
    return null;
  }

  // Prefer a number explicitly paired with "ml", else a 2-3 digit number in a bottle phrase
  const mlMatch = /\b(\d{1,3})\s*ml\b/.exec(norm) || (hasBottle ? /\b(\d{2,3})\b/.exec(norm) : null);

  if (!mlMatch) {
    return null;
  }

  const ml = Number(mlMatch[1]);

  if (ml < 5 || ml > 500) {
    return null;
  }

  const isFormula = /\b(formula|artificial|artificiale|infantile|pre|po)\b/.test(norm);
  const isBreast = /\b(materno|materna|maternel|breast|muttermilch)\b/.test(norm);

  return { ml: ml, kind: isFormula ? 'formula' : (isBreast ? 'breast' : bottleKind) };
}

// True when the user has only spoken a bare prefix word (e.g. "biberão") and is probably about to say "60 ml"
function voiceIsPrefixOnly(phrase) {
  const clean = plainText(phrase).replace(/[^a-z0-9]+/g, ' ').trim();

  return /^(biberao|biberon|beberao|bottle|flasche|flaschchen|leite|milk|formula|dormiu|sono|sleep|slept|fralda|diaper)$/.test(clean);
}

// Extracts sleep duration from phrases like "dormiu 45 minutos", "sono 1 hora e 30"
function voiceParseSleepDuration(phrase) {
  const norm = voiceNormalizeNumbers(phrase);
  const hasSleep = /\b(sleep|slept|nap|asleep|dormiu|dormir|sono|sesta|soninho|durmio|siesta|dormi|sieste|geschlafen|schlaf|dormito|nanna)\b/.test(norm);

  if (!hasSleep) {
    return 0;
  }

  let totalSec = 0;
  const hm = /\b(\d{1,2})\s*(h|hora|horas|hour|hours|heure|heures|stunde|stunden|ora|ore)\b(?:\s*(?:e|and|y|et|und)?\s*(\d{1,2}))?/.exec(norm);

  if (hm) {
    totalSec += Number(hm[1]) * 3600;
    if (hm[3]) {
      totalSec += Number(hm[3]) * 60;
    }
  } else {
    const mm = /\b(\d{1,3})\s*(min|m|minuto|minutos|minute|minutes|minuten|minuti)\b/.exec(norm);

    if (mm) {
      totalSec += Number(mm[1]) * 60;
    }
  }
  return totalSec >= APP_MIN_NAP_S && totalSec <= 18 * 3600 ? totalSec : 0;
}

// Extracts optional diaper characteristics (pee/poop colour, consistency, amount) from a spoken phrase
function voiceParseDiaper(phrase, wet, dirty) {
  const norm = ` ${plainText(phrase).replace(/[^a-z0-9]+/g, ' ').trim()} `;
  const record = { start: clockNow(), wet: wet ? 1 : 0, dirty: dirty ? 1 : 0 };

  if (wet) {
    record.peeAmount = /\b(pouco|light|poco|peu|wenig)\b/.test(norm) ? 'light'
      : (/\b(muito|muita|heavy|mucho|beaucoup|viel|tanto|cheia)\b/.test(norm) ? 'heavy' : 'normal');
    record.peeColor = /\b(vermelho|red|rojo|rouge|rot|rosso)\b/.test(norm) ? 'red'
      : (/\b(rosado|rosa|pink|alaranjado)\b/.test(norm) ? 'pink'
        : (/\b(escuro|dark|oscuro|fonce|dunkel|scuro)\b/.test(norm) ? 'dark' : ''));
  }
  if (dirty) {
    record.poopColor = /\b(verde|green|vert|grun)\b/.test(norm) ? 'green'
      : (/\b(castanho|marrom|marron|brown|braun|marrone)\b/.test(norm) ? 'brown'
        : (/\b(laranja|orange|naranja|arancione)\b/.test(norm) ? 'orange'
          : (/\b(preto|black|negro|noir|schwarz|nero)\b/.test(norm) ? 'black'
            : (/\b(vermelho|red|rojo|rouge|rot|rosso)\b/.test(norm) ? 'red'
              : (/\b(branco|cinzento|white|grey|gray|blanco|gris|blanc|weiss|bianco)\b/.test(norm) ? 'white' : '')))));
    record.poopTexture = /\b(liquido|liquida|diarreia|liquid|watery|liquide|flussig)\b/.test(norm) ? 'liquid'
      : (/\b(firme|firm|ferme|fest|solido)\b/.test(norm) ? 'firm'
        : (/\b(duro|dura|bolinhas|hard|dur|hart)\b/.test(norm) ? 'hard' : 'soft'));
    record.poopAmount = /\b(pouco|pequeno|small|poco|peu|wenig)\b/.test(norm) ? 'small'
      : (/\b(muito|grande|large|mucho|beaucoup|viel|tanto|cheia)\b/.test(norm) ? 'large' : 'normal');
  }
  return record;
}

// The command a phrase asks for: the app's language first, then the others
function voiceMatch(heard) {
  if (voiceParseBottle(heard) !== null) {
    return 'bottle_log';
  }
  if (voiceParseSleepDuration(heard) > 0) {
    return 'sleep_log';
  }

  const text = ` ${plainText(heard).replace(/[^a-z0-9]+/g, ' ').trim()} `;
  const order = [langCurrent()];

  for (let i = 0; i < LANG_COUNT; i++) {
    if (order.indexOf(i) < 0) {
      order.push(i);
    }
  }
  // The longest phrase heard wins ("parar canção" over "parar"); on a tie, the first command
  for (const language of order) {
    let best = '';
    let bestWords = 0;

    for (const [name, lists] of VOICE_WORDS) {
      for (const word of lists[language].split('|')) {
        const words = word.split(' ').length;

        if (words > bestWords && text.indexOf(` ${word} `) >= 0) {
          best = name;
          bestWords = words;
        }
      }
    }
    // Each page's own title ("Relatório História Completa" is the history, not the report)
    if (language === langCurrent()) {
      for (const id of PAGE_ORDER) {
        const title = plainText(PAGES[id].title()).replace(/[^a-z0-9]+/g, ' ').trim();
        const words = title.split(' ').length;

        if (title !== '' && words > bestWords && text.indexOf(` ${title} `) >= 0) {
          best = 'page_' + id;
          bestWords = words;
        }
      }
    }
    if (best !== '') {
      return best;
    }
  }
  return '';
}

// ---- Windows on top: the alerts and cards (feed done, editors), the report, the mum's message,
// the night light and the pages. Their buttons can be said by their own words ("Fechar",
// "Arrotou", "Guardar", "Imprimir"); the generic words below close or confirm them.
const VOICE_CLOSE = [
  'close|exit|cancel|dismiss|no thanks|never mind|go back|back',
  'fechar|fecha|sair|sai|cancelar|cancela|voltar|não obrigada|não obrigado|esquece',
  'cerrar|cierra|salir|sal|cancelar|cancela|volver',
  'fermer|ferme|sortir|sors|annuler|annule|retour',
  'schließen|schließe|abbrechen|beenden|zurück',
  'chiudi|chiudere|esci|uscire|annulla|indietro',
];
const VOICE_OK = [
  'ok|okay|yes|confirm|save|accept',
  'ok|sim|confirmar|confirma|guardar|guarda|gravar|aceitar',
  'ok|vale|sí|confirmar|guardar|aceptar',
  `ok|oui|confirmer|enregistrer|accepter|d'accord`,
  'ok|ja|bestätigen|speichern|akzeptieren',
  'ok|sì|conferma|salva|accetta',
];

function voicePlain(text) {
  return plainText(text).replace(/[^a-z0-9]+/g, ' ').trim();
}

// The window on top, if any: { kind, root }
function voiceLayer() {
  const mum = document.querySelector('.mum');
  const report = document.querySelector('.report');
  const light = document.querySelector('.light');

  if (mum !== null) {
    return { kind: 'mum', root: mum };
  }
  if (report !== null) {
    return { kind: 'report', root: report };
  }
  if (alertBox !== null) {
    return { kind: 'alert', root: alertBox };
  }
  if (light !== null) {
    return { kind: 'light', root: light };
  }
  if (currentScreen === SCREEN_PAGE) {
    return { kind: 'page', root: screenEl };
  }
  return null;
}

// What a button says: its text, or its label when it shows only a sign ("‹" = "Back")
function voiceButtonLabel(node) {
  const text = String(node.innerText || node.textContent || '').replace(/\s+/g, ' ').trim();

  return /[a-z]/.test(voicePlain(text)) ? text : String(node.getAttribute('aria-label') || '').trim();
}

function voiceLayerButtons(layer) {
  return Array.prototype.filter.call(layer.root.querySelectorAll('button'), function (node) {
    if (node.disabled || node.closest('.voice-panel') !== null || node.classList.contains('mic-btn')
      || node.getClientRects().length === 0) {
      return false;
    }
    return voicePlain(voiceButtonLabel(node)).length >= 2;
  });
}

// Presses the button the phrase asks for in the window on top; returns its words ('' = none)
function voiceLayerPress(text) {
  const layer = voiceLayer();

  if (layer === null) {
    return '';
  }

  const heard = ` ${voicePlain(text)} `;
  const buttons = voiceLayerButtons(layer);
  let best = null;
  let bestWords = 0;

  // 1. A button said by its words: the longest wins
  for (const node of buttons) {
    const words = voicePlain(voiceButtonLabel(node));

    if (heard.indexOf(` ${words} `) >= 0 && words.split(' ').length > bestWords) {
      best = node;
      bestWords = words.split(' ').length;
    }
  }
  // A longer name said in part ("imprimir" for "Imprimir / PDF"), when only one button has it
  if (best === null && layer.kind !== 'page') {
    const hits = buttons.filter(function (node) {
      return voicePlain(voiceButtonLabel(node)).split(' ').some(function (word) {
        return word.length >= 4 && heard.indexOf(` ${word} `) >= 0;
      });
    });

    if (hits.length === 1) {
      best = hits[0];
    }
  }
  if (best !== null) {
    const words = voiceButtonLabel(best);

    best.click();
    return words;
  }

  // 2. "Close" or "OK" words, unless the phrase is another command (going to a page is not)
  const command = voiceMatch(text);
  const lang = langCurrent();

  function says(list) {
    return list.split('|').some(function (word) {
      return heard.indexOf(` ${voicePlain(word)} `) >= 0;
    });
  }

  if (command !== '' && command.indexOf('go_') !== 0 && command.indexOf('page_') !== 0) {
    return '';
  }
  if (says(VOICE_CLOSE[lang])) {
    return voiceLayerClose(layer, buttons);
  }
  if (says(VOICE_OK[lang]) && layer.kind !== 'page') {
    const primary = buttons.find(function (node) {
      return node.classList.contains('primary');
    }) || (buttons.length === 1 ? buttons[0] : null);

    if (primary) {
      const words = voiceButtonLabel(primary);

      primary.click();
      return words;
    }
  }
  return '';
}

function voiceLayerClose(layer, buttons) {
  const closeWords = VOICE_CLOSE[langCurrent()].split('|').map(voicePlain);
  const named = buttons.find(function (node) {
    return closeWords.indexOf(voicePlain(voiceButtonLabel(node))) >= 0;
  });

  if (named !== undefined) {
    const words = voiceButtonLabel(named);

    named.click();
    return words;
  }
  if (layer.kind === 'alert') {
    alertDismiss();
  } else if (layer.kind === 'report') {
    layer.root.remove();
  } else if (layer.kind === 'light') {
    lightExitCb();
  } else if (layer.kind === 'page') {
    pageBackCb();
  } else if (buttons.length > 0) {
    // The mum's message: its one button
    buttons[buttons.length - 1].click();
  }
  return T(`Closed`, `Fechado`, `Cerrado`, `Fermé`, `Geschlossen`, `Chiuso`);
}

// Going somewhere by voice closes what is open on top first
function voiceCloseLayers() {
  alertClose();

  const report = document.querySelector('.report');

  if (report !== null) {
    report.remove();
  }
}

// The words of the window on top and of the pages, for the on-phone engine's word list
function voiceLayerWords(lang) {
  const words = VOICE_CLOSE[lang].split('|').concat(VOICE_OK[lang].split('|'));
  const layer = voiceLayer();

  function spoken(text) {
    return String(text).toLowerCase().replace(/[^\p{L}\s']+/gu, ' ').replace(/\s+/g, ' ').trim();
  }

  if (lang === langCurrent()) {
    for (const id of PAGE_ORDER) {
      words.push(spoken(PAGES[id].title()));
    }
    if (layer !== null) {
      for (const node of voiceLayerButtons(layer)) {
        words.push(spoken(voiceButtonLabel(node)));
      }
    }
  }
  return words.filter(Boolean);
}

// The floating microphone: on the Log, Extras, Settings and pages, and above any window on top
// (an alert, the report, the mum's message, the night light), where the screen's own is covered
function micFloatSync() {
  const layer = voiceLayer();
  const over = layer !== null && layer.kind !== 'page';
  const want = config.setup_done !== 0 && !loginOpen
    && (over || [SCREEN_HISTORY, SCREEN_EXTRAS, SCREEN_SETTINGS, SCREEN_PAGE].indexOf(currentScreen) >= 0);
  let node = document.querySelector('.mic-float');

  if (want && node === null) {
    node = micButton(document.body, 'mic-float');
  } else if (!want && node !== null) {
    node.remove();
    node = null;
  }
  if (node !== null) {
    node.classList.toggle('over', over);
  }
}

// Stops the lullaby and the sleep sound; says what happened
function voiceSoundStop() {
  const was = lullabyPlaying() || soundPlaying();

  if (lullabyPlaying()) {
    buzzerStop();
  }
  soundStop();
  refresh();
  return was ? T(`Sound stopped`, `Som parado`, `Sonido parado`, `Son arrêté`, `Ton aus`, `Suono fermato`)
    : T(`Nothing is playing`, `Nada a tocar`, `No suena nada`, `Rien ne joue`, `Es läuft nichts`, `Non suona niente`);
}

// "Last feed?": when it ended, the side, the next one, bottles, sleep and today's totals
function voiceInfoText() {
  const now = clockNow();
  const parts = [];
  const today = appToday();
  const todayDay = todayNumber();
  const todayBottles = moreList('bottles').filter(function (record) {
    return clockDayNumber(record.start) === todayDay;
  });
  const todayBottleMl = todayBottles.reduce(function (sum, record) {
    return sum + record.ml;
  }, 0);

  if (feedActive()) {
    const time = clockFormatDuration(feedTotalSeconds());

    parts.push(T(`Feeding now, ${time} (${sideName(feedCurrentSide())})`, `A mamar agora, ${time} (${sideName(feedCurrentSide())})`, `Tomando ahora, ${time} (${sideName(feedCurrentSide())})`, `Tétée en cours, ${time} (${sideName(feedCurrentSide())})`, `Wird gerade gestillt, ${time} (${sideName(feedCurrentSide())})`, `Poppata in corso, ${time} (${sideName(feedCurrentSide())})`));
  } else if (state.last_feed_end === 0) {
    parts.push(T(`No feeds yet`, `Ainda sem mamadas`, `Aún sin tomas`, `Pas encore de tétée`, `Noch kein Stillen`, `Ancora nessuna poppata`));
  } else {
    const ago = clockFormatDuration(Math.max(0, now - state.last_feed_end));
    const newestFeed = history[0] ? (history[0].end || history[0].start + history[0].left + history[0].right) : 0;
    const newestBottle = more.bottles && more.bottles[0] ? more.bottles[0].start : 0;
    const wasBottle = newestBottle > newestFeed;
    const side = !wasBottle && state.last_side !== SIDE_NONE ? ` (${sideName(state.last_side)})` : '';
    const remaining = feedSecondsToNext();
    const next = remaining > 0 ? clockFormatDuration(remaining) : '';

    if (wasBottle) {
      parts.push(T(`Last bottle ${ago} ago (${more.bottles[0].ml} ml)`, `Último biberão há ${ago} (${more.bottles[0].ml} ml)`, `Último biberón hace ${ago} (${more.bottles[0].ml} ml)`, `Dernier biberon il y a ${ago} (${more.bottles[0].ml} ml)`, `Letztes Fläschchen vor ${ago} (${more.bottles[0].ml} ml)`, `Ultimo biberon ${ago} fa (${more.bottles[0].ml} ml)`));
    } else {
      parts.push(T(`Last feed ended ${ago} ago${side}`, `A última mamada terminou há ${ago}${side}`, `La última toma terminó hace ${ago}${side}`, `Dernière tétée finie il y a ${ago}${side}`, `Letztes Stillen vor ${ago} beendet${side}`, `Ultima poppata finita ${ago} fa${side}`));
    }
    parts.push(next !== '' ? T(`milk time in ${next}`, `Hora do Leite em ${next}`, `hora de la leche en ${next}`, `heure du lait dans ${next}`, `Milchzeit in ${next}`, `ora del latte tra ${next}`)
      : T(`ready for milk`, `na Hora do Leite`, `hora de la leche`, `prêt pour le lait`, `bereit für Milch`, `ora del latte`));
  }
  if (state.nap_start !== 0) {
    const nap = clockFormatDuration(Math.max(0, now - state.nap_start));

    parts.push(T(`asleep for ${nap}`, `a dormir há ${nap}`, `dormido hace ${nap}`, `endormi depuis ${nap}`, `schläft seit ${nap}`, `dorme da ${nap}`));
  } else if (today.sleepSeconds > 0) {
    parts.push(T(`sleep ${clockFormatDuration(today.sleepSeconds)}`, `sono ${clockFormatDuration(today.sleepSeconds)}`, `sueño ${clockFormatDuration(today.sleepSeconds)}`, `sommeil ${clockFormatDuration(today.sleepSeconds)}`, `Schlaf ${clockFormatDuration(today.sleepSeconds)}`, `sonno ${clockFormatDuration(today.sleepSeconds)}`));
  }

  const bottleBit = today.bottles > 0 ? `, ${today.bottles} ${T(`bottles`, `biberões`, `biberones`, `biberons`, `Fläschchen`, `biberon`)} (${today.bottleMl} ml)` : '';

  parts.push(T(`today: ${today.breastFeeds} feeds${bottleBit}, ${today.wet} wet, ${today.dirty} dirty`, `hoje: ${today.breastFeeds} mamadas${bottleBit}, ${today.wet} xixis, ${today.dirty} cocós`, `hoy: ${today.breastFeeds} tomas${bottleBit}, ${today.wet} pis, ${today.dirty} cacas`, `aujourd'hui : ${today.breastFeeds} tétées${bottleBit}, ${today.wet} pipis, ${today.dirty} cacas`, `heute: ${today.breastFeeds}× gestillt${bottleBit}, ${today.wet} nass, ${today.dirty} voll`, `oggi: ${today.breastFeeds} poppate${bottleBit}, ${today.wet} pipì, ${today.dirty} cacche`));
  return parts.join(' · ');
}

// Runs the command; returns what was done ('' = nothing understood)
function voiceRun(action, phrase) {
  const said = phrase || '';

  // Navigation: the four tabs and the pages of Extras
  const tabs = { go_home: 0, go_log: 1, go_extras: 2, go_settings: 3 };

  if (tabs[action] !== undefined) {
    const screen = NAV_SCREENS[tabs[action]];

    voiceCloseLayers();
    go(screen === SCREEN_HOME && feedActive() ? SCREEN_SESSION : screen);
    return navLabels()[tabs[action]];
  }
  if (action.indexOf('page_') === 0 && PAGES[action.slice(5)]) {
    voiceCloseLayers();
    openPage(action.slice(5));
    return PAGES[action.slice(5)].title();
  }
  if (action === 'info') {
    return voiceInfoText();
  }
  if (action === 'bottle_log') {
    const parsed = voiceParseBottle(said);

    if (parsed !== null) {
      bottleMl = parsed.ml;
      bottleKind = parsed.kind;
      moreSave('bottles', { start: clockNow(), ml: parsed.ml, kind: parsed.kind });
      bottleChanged();
      happySound();
      refresh();
      const kindText = parsed.kind === 'formula' ? T(`Formula`, `Fórmula`, `Fórmula`, `Lait inf.`, `Pre`, `Artificiale`) : T(`Breast milk`, `Leite materno`, `Leche materna`, `Lait maternel`, `Muttermilch`, `Latte materno`);

      return T(`Bottle saved: ${parsed.ml} ml (${kindText})`, `Biberão guardado: ${parsed.ml} ml (${kindText})`, `Biberón guardado: ${parsed.ml} ml (${kindText})`, `Biberon enregistré : ${parsed.ml} ml (${kindText})`, `Fläschchen gespeichert: ${parsed.ml} ml (${kindText})`, `Biberon salvato: ${parsed.ml} ml (${kindText})`);
    }
  }
  if (action === 'open_bottle') {
    voiceCloseLayers();
    bottleHomeEditor();
    return T(`Add a bottle`, `Adicionar biberão`, `Añadir biberón`, `Ajouter un biberon`, `Fläschchen eintragen`, `Aggiungi biberon`);
  }
  if (action === 'open_diaper') {
    voiceCloseLayers();
    diaperHomeEditor(null);
    return T(`Add a diaper`, `Adicionar fralda`, `Añadir pañal`, `Ajouter une couche`, `Windel eintragen`, `Aggiungi pannolino`);
  }
  if (action === 'open_sleep') {
    voiceCloseLayers();
    sleepHomeEditor();
    return T(`Add sleep`, `Adicionar sono`, `Añadir sueño`, `Ajouter un sommeil`, `Schlaf eintragen`, `Aggiungi sonno`);
  }
  if (action === 'sleep_log') {
    const seconds = voiceParseSleepDuration(said);

    if (seconds > 0) {
      const now = clockNow();

      storeInsertNap({ start: now - seconds, seconds: seconds });
      happySound();
      refresh();
      const dur = clockFormatDuration(seconds);

      return T(`Sleep saved: ${dur}`, `Sono guardado: ${dur}`, `Sueño guardado: ${dur}`, `Sommeil enregistré : ${dur}`, `Schlaf gespeichert: ${dur}`, `Sonno salvato: ${dur}`);
    }
  }
  if (action === 'snooze') {
    buzzerStop();
    alertClose();
    feedSnooze(FEED_SNOOZE_S);
    return T(`Snoozed 15 min`, `Adiado 15 min`, `Pospuesto 15 min`, `Reporté de 15 min`, `Um 15 Min. verschoben`, `Rimandato di 15 min`);
  }
  if (action === 'vitd') {
    const today = todayNumber();

    if (vitdGiven(today)) {
      return T(`Vitamin D already logged today`, `Vitamina D já registada hoje`, `Vitamina D ya anotada hoy`, `Vitamine D déjà notée aujourd'hui`, `Vitamin D heute schon eingetragen`, `Vitamina D già segnata oggi`);
    }
    vitdSave(clockNow(), null);
    happySound();
    refresh();
    return T(`Vitamin D given today ✓`, `Vitamina D dada hoje ✓`, `Vitamina D dada hoy ✓`, `Vitamine D donnée aujourd'hui ✓`, `Vitamin D heute gegeben ✓`, `Vitamina D data oggi ✓`);
  }
  if (action === 'burp') {
    if (history.length > 0) {
      history[0].burp = 1;
      history[0].mt = Date.now();
      persist();
      happySound();
      refresh();
      return T(`Burp logged ✓`, `Arroto registado ✓`, `Eructo anotado ✓`, `Rot noté ✓`, `Bäuerchen notiert ✓`, `Ruttino segnato ✓`);
    }
    return T(`No feeds yet`, `Ainda sem mamadas`, `Aún sin tomas`, `Pas encore de tétée`, `Noch kein Stillen`, `Ancora nessuna poppata`);
  }
  if (action === 'stop_sound' || (action === 'finish' && !feedActive() && (lullabyPlaying() || soundPlaying()))) {
    return voiceSoundStop();
  }
  if (action === 'next_song') {
    const playing = lullabyPlaying();

    lullabyStep(1);
    if (!playing) {
      appLullabyPlay(config.lullaby_min);
      lullabyUpdate();
    }
    return songName(config.lullaby_song);
  }
  if (action === 'next_sound') {
    const playing = soundPlaying();

    soundsStep(1);
    if (!playing) {
      soundStart(config.sound_min);
      soundsUpdate();
    }
    return soundNames()[config.sound_id];
  }
  if (action === 'screen_off') {
    voiceCloseLayers();
    sleepNow();
    return T(`Screen off`, `Ecrã apagado`, `Pantalla apagada`, `Écran éteint`, `Bildschirm aus`, `Schermo spento`);
  }
  if (action === 'switch_baby') {
    if (babies.order.length < 2) {
      return T(`Only one baby`, `Apenas um bebé`, `Solo un bebé`, `Un seul bébé`, `Nur ein Baby`, `Solo un bebè`);
    }
    const nextIdx = (babies.order.indexOf(babies.active) + 1) % babies.order.length;
    const nextId = babies.order[nextIdx];

    babySwitch(nextId);
    return babyInfo(nextId).name || '…';
  }
  if (action === 'light') {
    go(SCREEN_LIGHT);
    return T(`Night light`, `Luz de presença`, `Luz nocturna`, `Veilleuse`, `Nachtlicht`, `Luce notturna`);
  }
  if (action === 'light_off') {
    if (currentScreen === SCREEN_LIGHT) {
      go(SCREEN_EXTRAS);
    }
    return T(`Light off`, `Luz desligada`, `Luz apagada`, `Lumière éteinte`, `Licht aus`, `Luce spenta`);
  }
  if (action === 'finish' && feedActive()) {
    appFeedFinish();
    return T(`Feed finished`, `Mamada terminada`, `Toma terminada`, `Tétée terminée`, `Mahlzeit beendet`, `Poppata finita`);
  }
  if ((action === 'pause' && feedActive() && !feedPaused()) || (action === 'resume' && feedActive() && feedPaused())) {
    feedTogglePause();
    refresh();
    return feedPaused() ? T(`Paused`, `Em pausa`, `En pausa`, `En pause`, `Pausiert`, `In pausa`) : T(`Going on`, `A continuar`, `Continuando`, `On continue`, `Weiter`, `Si continua`);
  }
  if (action === 'swap' && feedActive()) {
    feedSwap();
    refresh();
    return sideName(feedCurrentSide());
  }
  if (action === 'left' || action === 'right') {
    const side = action === 'left' ? SIDE_LEFT : SIDE_RIGHT;

    if (feedActive()) {
      if (feedCurrentSide() !== side) {
        feedSwap();
        refresh();
      }
    } else {
      appFeedStart(side);
    }
    return sideName(side);
  }
  if (action === 'wet' || action === 'dirty' || action === 'both_diaper') {
    const wet = action === 'wet' || action === 'both_diaper';
    const dirty = action === 'dirty' || action === 'both_diaper';
    const record = voiceParseDiaper(said, wet, dirty);

    diaperAdjustDay(record, 1);
    moreSave('diapers', record);
    markSet('diaper_at', record.start);
    happySound();
    refresh();
    if (wet && dirty) {
      return T(`Pee & poop saved`, `Xixi e cocó guardados`, `Pis y caca guardados`, `Pipi et caca enregistrés`, `Windel gespeichert`, `Pipì e cacca salvati`);
    }
    if (dirty) {
      const detail = record.poopColor ? ` (${poopColorName(record.poopColor)})` : '';

      return T(`Poop +1${detail}`, `Cocó +1${detail}`, `Caca +1${detail}`, `Selles +1${detail}`, `Stuhl +1${detail}`, `Cacca +1${detail}`);
    }
    return T(`Pee +1`, `Xixi +1`, `Pis +1`, `Pipi +1`, `Nass +1`, `Pipì +1`);
  }
  if ((action === 'nap' && state.nap_start === 0) || (action === 'woke' && state.nap_start !== 0)) {
    appNapToggle();
    refresh();
    return state.nap_start !== 0 ? T(`Nap started`, `Soninho a contar`, `Siesta empezada`, `Sieste commencée`, `Schläfchen läuft`, `Nanna iniziata`) : T(`Woke up`, `Acordou`, `Despertó`, `Réveillé`, `Aufgewacht`, `Sveglio`);
  }
  if (action === 'nap' || action === 'woke') {
    return state.nap_start !== 0 ? T(`Already asleep`, `Já está a dormir`, `Ya duerme`, `Dort déjà`, `Schläft schon`, `Dorme già`) : T(`Already awake`, `Já está acordado`, `Ya está despierto`, `Déjà réveillé`, `Schon wach`, `Già sveglio`);
  }
  if (action === 'lullaby') {
    appLullabyPlay(config.lullaby_min);
    return songName(config.lullaby_song);
  }
  if (action === 'noise') {
    soundStart(config.sound_min);
    return soundNames()[config.sound_id];
  }
  if (action !== '') {
    return T(`No feed running`, `Não há mamada a decorrer`, `No hay toma en curso`, `Pas de tétée en cours`, `Keine Mahlzeit läuft`, `Nessuna poppata in corso`);
  }
  return '';
}

function voiceActionScore(action, phrase) {
  if (!action) {
    return 0;
  }
  if (action === 'bottle_log' || action === 'sleep_log') {
    return 100;
  }
  if (action === 'both_diaper') {
    return 80;
  }
  if (action.indexOf('page_') === 0) {
    return 10 + String(phrase || '').trim().split(/\s+/).length;
  }
  return 40 + String(phrase || '').trim().split(/\s+/).length;
}

// `heard` is one phrase or the list of what the browser thinks it heard (best first)
function voiceAction(heard) {
  const phrases = Array.isArray(heard) ? heard : [heard];
  let action = '';
  let said = phrases[0] || '';
  let bestScore = 0;

  // A voice command is activity: the screen sleep starts counting again
  triggerActivity();
  // A window on top: its own buttons first ("Fechar", "Arrotou")
  for (const phrase of phrases) {
    const pressed = voiceLayerPress(phrase);

    if (pressed !== '') {
      toast(`«${phrase}» → ${pressed}`);
      voiceSpeak(pressed);
      micFloatSync();
      return;
    }
  }

  // Score all alternatives so "biberão 60 ml" always beats a truncated "biberão" alternative
  for (const phrase of phrases) {
    const candidate = voiceMatch(phrase);
    const score = voiceActionScore(candidate, phrase);

    if (score > bestScore) {
      bestScore = score;
      action = candidate;
      said = phrase;
    }
  }

  const done = voiceRun(action, said);

  if (done) {
    toast(`«${said}» → ${done}`);
    // Speak back answers unless a lullaby/sleep sound was just started
    if (action !== 'lullaby' && action !== 'noise' && action !== 'next_song' && action !== 'next_sound') {
      voiceSpeak(done);
    }
  } else {
    toast(T(`Did not understand: «${said}»`, `Não percebi: «${said}»`, `No entendí: «${said}»`, `Pas compris : «${said}»`, `Nicht verstanden: «${said}»`, `Non ho capito: «${said}»`));
  }
}

// ---- The small panel while listening: what is happening, what was heard, and what can be said
// (tapping a phrase does it). Closed by voiceStop.
let voicePanel = null;
// Set while listening: stops without doing anything (the panel's ×, or a tapped phrase)
let voiceCancelNow = null;

function voiceListeningText() {
  return T(`Listening… speak now`, `A ouvir… fala agora`, `Escuchando… habla ahora`, `J'écoute… parlez`, `Ich höre… sprich jetzt`, `Ascolto… parla ora`);
}

// The phrases of voiceHelp() as small buttons, by group; `run(phrase)` on a tap
function voiceHelpChips(parent, run) {
  const help = add(parent, el('div', 'voice-help'));

  for (const group of voiceHelp()) {
    const row = add(help, el('div', 'voice-group'));

    add(row, el('span', 'voice-group-title', group.title));
    for (const phrase of group.items) {
      const chip = add(row, el('button', 'voice-chip', phrase));

      chip.type = 'button';
      chip.addEventListener('click', function voiceChipCb() {
        run(phrase);
      });
    }
  }
  return help;
}

function voicePanelShow(status) {
  voicePanelClose();

  const root = add(document.body, el('div', 'voice-panel'));
  const head = add(root, el('div', 'voice-panel-head'));

  add(head, el('span', 'voice-dot'));

  const statusEl = add(head, el('span', 'voice-status', status));

  // Toggle spoken voice answers (TTS)
  const speakBtn = add(head, el('button', 'voice-tool' + (voiceSpeakEnabled() ? ' on' : ''), voiceSpeakEnabled() ? '🔊' : '🔇'));

  speakBtn.type = 'button';
  speakBtn.setAttribute('aria-label', T(`Spoken feedback`, `Resposta falada`, `Respuesta hablada`, `Réponse vocale`, `Sprachausgabe`, `Risposta vocale`));
  speakBtn.addEventListener('click', function () {
    const next = !voiceSpeakEnabled();

    phoneSet('voice-speak', next);
    speakBtn.classList.toggle('on', next);
    speakBtn.textContent = next ? '🔊' : '🔇';
    clickSound();
  });

  // Switch to keyboard dictation / typing anytime
  const typeBtn = add(head, el('button', 'voice-tool', '⌨'));

  typeBtn.type = 'button';
  typeBtn.setAttribute('aria-label', T(`Type command`, `Escrever comando`, `Escribir comando`, `Écrire commande`, `Befehl tippen`, `Scrivi comando`));
  typeBtn.addEventListener('click', function () {
    voiceCancel();
    voiceTypeShow();
  });

  const close = add(head, el('button', 'voice-close', '×'));

  close.type = 'button';
  close.setAttribute('aria-label', wordCancel());
  close.addEventListener('click', voiceCancel);

  const heard = add(root, el('div', 'voice-heard', ''));

  heard.hidden = true;

  // A window on top: its buttons (only those, so the panel stays small); a page: then the rest
  const layer = voiceLayer();
  const seen = {};
  // Each name once (two pickers both have "Next")
  const pressable = (layer !== null ? voiceLayerButtons(layer) : []).filter(function (node) {
    const words = voicePlain(voiceButtonLabel(node));
    const fresh = seen[words] === undefined;

    seen[words] = true;
    return fresh;
  }).slice(0, 8);

  if (pressable.length > 0) {
    const row = add(add(root, el('div', 'voice-help')), el('div', 'voice-group'));

    add(row, el('span', 'voice-group-title', layer.kind === 'page' ? T(`This page`, `Nesta página`, `En esta página`, `Sur cette page`, `Diese Seite`, `In questa pagina`)
      : T(`This window`, `Nesta janela`, `En esta ventana`, `Dans cette fenêtre`, `Dieses Fenster`, `In questa finestra`)));
    for (const node of pressable) {
      const chip = add(row, el('button', 'voice-chip', voiceButtonLabel(node)));

      chip.type = 'button';
      chip.addEventListener('click', function voiceLayerChipCb() {
        voiceCancel();
        node.click();
        micFloatSync();
      });
    }
  }
  if (layer === null || layer.kind === 'page') {
    voiceHelpChips(root, function (phrase) {
      voiceCancel();
      voiceAction(phrase);
    });
  }
  voicePanel = { root: root, status: statusEl, heard: heard };
}

function voicePanelStatus(text) {
  if (voicePanel !== null) {
    voicePanel.status.textContent = text;
  }
}

// What the recognizer hears so far (shown only: the final words decide)
function voicePanelHeard(text) {
  if (voicePanel !== null && text) {
    voicePanel.heard.hidden = false;
    voicePanel.heard.textContent = `«${text}»`;
  }
}

function voicePanelClose() {
  if (voicePanel !== null) {
    voicePanel.root.remove();
    voicePanel = null;
  }
}

function voiceCancel() {
  if (voiceCancelNow !== null) {
    voiceCancelNow();
  } else {
    voiceStop();
  }
}

function voiceStop() {
  if (voiceRecognizer !== null) {
    const old = voiceRecognizer;

    voiceRecognizer = null;
    try {
      old.abort();
    } catch (error) {
      // Already stopped
    }
  }
  voiceFinishNow = null;
  voiceCancelNow = null;
  voicePanelClose();
  voiceAudioRelease();
  // The screen may have been rebuilt while listening: clear every microphone button
  for (const node of document.querySelectorAll('.mic-btn.listening')) {
    node.classList.remove('listening');
  }
  voiceButton = null;
}

// While listening, the app plays nothing: on iPhone the silent "keep awake" video and Web Audio hold
// the audio session, and the recognizer then gets no sound at all ("heard nothing")
let voiceAudioHeld = false;

function voiceAudioHold() {
  voiceAudioHeld = true;
  awakeVideoStop();
  if (audioContext !== null && audioContext.state === 'running') {
    audioContext.suspend().catch(noop);
  }
}

function voiceAudioRelease() {
  if (!voiceAudioHeld) {
    return;
  }
  voiceAudioHeld = false;
  if (audioContext !== null && audioContext.state === 'suspended') {
    audioContext.resume().catch(noop);
  }
  if (wantAwake() && !wakeHeld()) {
    requestWakeLock();
  }
}

// Fallback that always works: the keyboard's own dictation (🎤 on the iPhone / Android keyboard)
// into a text field, then the same words as the voice commands
function voiceTypeShow() {
  const panel = modal('voice-type');

  label(panel, 'title center', T(`Voice commands`, `Comandos de voz`, `Comandos de voz`, `Commandes vocales`, `Sprachbefehle`, `Comandi vocali`));
  label(panel, 'small muted center', T(`Tap 🎤 on the keyboard, say the command, then OK. You can also type it.`, `Toca no 🎤 do teclado, diz o comando e depois Ok. Também o podes escrever.`, `Toca 🎤 en el teclado, di la orden y luego OK. También puedes escribirla.`, `Touchez 🎤 sur le clavier, dites la commande, puis OK. Vous pouvez aussi l'écrire.`, `Tippe auf 🎤 der Tastatur, sag den Befehl, dann OK. Du kannst ihn auch tippen.`, `Tocca 🎤 sulla tastiera, di' il comando, poi OK. Puoi anche scriverlo.`));

  const form = add(panel, el('form', 'account-form'));
  const input = add(form, el('input', 'text-input'));
  const row = add(form, el('div', 'modal-buttons'));

  input.type = 'text';
  input.autocomplete = 'off';
  input.setAttribute('autocorrect', 'off');
  input.maxLength = 80;
  input.placeholder = T(`e.g. bottle 60 ml, pee and poop, slept 30 min`, `ex.: biberão 60 ml, xixi e cocó, dormiu 30 min`, `ej.: biberón 60 ml, pis y caca, durmió 30 min`, `ex. : biberon 60 ml, pipi et caca, a dormi 30 min`, `z. B. Fläschchen 60 ml, Pipi, 30 Min. geschlafen`, `es.: biberon 60 ml, pipì e cacca, ha dormito 30 min`);
  button(row, 'soft', wordCancel(), alertClose);

  const ok = add(row, el('button', 'btn primary', T(`OK`, `Ok`, `OK`, `OK`, `OK`, `OK`)));

  ok.type = 'submit';
  input.enterKeyHint = 'go';

  let autoTimer = 0;

  function run() {
    const text = input.value.trim();

    clearTimeout(autoTimer);
    if (text === '') {
      input.focus();
      return;
    }
    input.blur();
    alertClose();
    voiceAction(text);
  }

  form.addEventListener('submit', function voiceTypeSubmitCb(event) {
    event.preventDefault();
    run();
  });
  // Dictation types the words in: wait longer if only a bare prefix like "biberão" was dictated
  input.addEventListener('input', function voiceTypeInputCb() {
    clearTimeout(autoTimer);
    if (voiceMatch(input.value) !== '' && !voiceIsPrefixOnly(input.value)) {
      autoTimer = setTimeout(function () {
        if (input.isConnected) {
          run();
        }
      }, VOICE_TYPE_PAUSE_MS);
    }
  });
  voiceHelpChips(panel, function (phrase) {
    clearTimeout(autoTimer);
    alertClose();
    voiceAction(phrase);
  });
  // Inside the tap that opened it, so the keyboard opens on iPhone too
  input.focus();
}

// Nothing came back from the recognizer: say how far it got and offer the keyboard's dictation
function voiceNothingHeard(soundSeen, details, onPhone) {
  let text;

  if (!soundSeen && isAppleTouch()) {
    text = runningStandalone()
      ? T(`The microphone did not open. In the Home Screen app the iPhone often keeps it from the page: use the keyboard's dictation, or open the app in Safari.`, `O microfone não abriu. Na app do ecrã principal o iPhone muitas vezes não o dá à página: usa o ditado do teclado ou abre a app no Safari.`, `El micrófono no se abrió. En la app de la pantalla de inicio el iPhone a menudo no lo da a la página: usa el dictado del teclado o abre la app en Safari.`, `Le micro ne s'est pas ouvert. Dans l'app de l'écran d'accueil, l'iPhone le refuse souvent à la page : utilisez la dictée du clavier ou ouvrez l'app dans Safari.`, `Das Mikrofon ging nicht an. In der Home-Bildschirm-App gibt das iPhone es der Seite oft nicht: nutze das Diktieren der Tastatur oder öffne die App in Safari.`, `Il microfono non si è aperto. Nell'app della schermata Home l'iPhone spesso non lo dà alla pagina: usa la dettatura della tastiera o apri l'app in Safari.`)
      : T(`The microphone did not open. Check that Siri or Dictation is on (Settings › General › Keyboard) and that Safari may use the microphone, or use the keyboard's dictation.`, `O microfone não abriu. Vê se a Siri ou o Ditado estão ligados (Definições › Geral › Teclado) e se o Safari pode usar o microfone, ou usa o ditado do teclado.`, `El micrófono no se abrió. Mira que Siri o el Dictado estén activados (Ajustes › General › Teclado) y que Safari pueda usar el micrófono, o usa el dictado del teclado.`, `Le micro ne s'est pas ouvert. Vérifiez que Siri ou la Dictée sont activés (Réglages › Général › Clavier) et que Safari peut utiliser le micro, ou utilisez la dictée du clavier.`, `Das Mikrofon ging nicht an. Prüfe, ob Siri oder Diktieren an ist (Einstellungen › Allgemein › Tastatur) und Safari das Mikrofon nutzen darf, oder nutze das Diktieren der Tastatur.`, `Il microfono non si è aperto. Controlla che Siri o la Dettatura siano attivi (Impostazioni › Generali › Tastiera) e che Safari possa usare il microfono, o usa la dettatura della tastiera.`);
  } else if (!soundSeen) {
    text = T(`The microphone did not open. Allow it for this site in the browser, or use the keyboard's dictation.`, `O microfone não abriu. Permite-o a este site no browser, ou usa o ditado do teclado.`, `El micrófono no se abrió. Permítelo a este sitio en el navegador, o usa el dictado del teclado.`, `Le micro ne s'est pas ouvert. Autorisez-le pour ce site dans le navigateur, ou utilisez la dictée du clavier.`, `Das Mikrofon ging nicht an. Erlaube es dieser Seite im Browser oder nutze das Diktieren der Tastatur.`, `Il microfono non si è aperto. Consentilo a questo sito nel browser, o usa la dettatura della tastiera.`);
  } else {
    text = T(`The microphone was on but no words came back. Speak close to the phone after "Listening…", or use the keyboard's dictation.`, `O microfone abriu mas não chegaram palavras. Fala perto do telemóvel depois de aparecer "A ouvir…", ou usa o ditado do teclado.`, `El micrófono se abrió pero no llegaron palabras. Habla cerca del móvil después de "Escuchando…", o usa el dictado del teclado.`, `Le micro était ouvert mais aucun mot n'est revenu. Parlez près du téléphone après « J'écoute… », ou utilisez la dictée du clavier.`, `Das Mikrofon war an, aber es kamen keine Wörter. Sprich nah am Handy, nachdem „Ich höre…“ erscheint, oder nutze das Diktieren der Tastatur.`, `Il microfono era aperto ma non sono arrivate parole. Parla vicino al telefono dopo "Ascolto…", o usa la dettatura della tastiera.`);
  }
  if (!isAppleTouch() && !onPhone) {
    // Chrome on Android hands the voice to the phone's speech service
    text += ' ' + T(`On Android the phone's speech service must be Google (Settings › Apps › Default apps › voice input) with your language.`, `No Android o serviço de voz do telemóvel tem de ser o Google (Definições › Apps › Apps predefinidas › entrada de voz) com o teu idioma.`, `En Android el servicio de voz del móvil debe ser Google (Ajustes › Aplicaciones › Aplicaciones predeterminadas › entrada de voz) con tu idioma.`, `Sur Android, le service vocal du téléphone doit être Google (Paramètres › Applis › Applis par défaut › saisie vocale) avec votre langue.`, `Unter Android muss der Sprachdienst des Handys Google sein (Einstellungen › Apps › Standard-Apps › Spracheingabe), mit deiner Sprache.`, `Su Android il servizio vocale del telefono deve essere Google (Impostazioni › App › App predefinite › input vocale) con la tua lingua.`);
  }
  text += ' ' + T(`You can choose the keyboard's dictation for good in Settings › General › Voice recognition.`, `Podes escolher sempre o ditado do teclado em Ajustes › Geral › Reconhecimento de voz.`, `Puedes elegir siempre el dictado del teclado en Ajustes › General › Reconocimiento de voz.`, `Vous pouvez choisir la dictée du clavier pour de bon dans Réglages › Général › Reconnaissance vocale.`, `Du kannst das Tastatur-Diktat dauerhaft in Einstellungen › Allgemein › Spracherkennung wählen.`, `Puoi scegliere sempre la dettatura della tastiera in Impostazioni › Generali › Riconoscimento vocale.`);
  alertShow(MOOD_NORMAL, T(`I heard nothing`, `Não ouvi nada`, `No oí nada`, `Je n'ai rien entendu`, `Nichts gehört`, `Non ho sentito nulla`), text,
    T(`Dictate`, `Ditar`, `Dictar`, `Dicter`, `Diktieren`, `Dettare`), voiceTypeShow,
    T(`Close`, `Fechar`, `Cerrar`, `Fermer`, `Schließen`, `Chiudi`), alertDismiss);
  // What the recognizer did (language · pack/online · events), to tell why on this phone
  if (details && alertBox !== null) {
    const card = alertBox.querySelector('.modal');
    const buttons = card !== null ? card.querySelector('.modal-buttons') : null;

    if (buttons !== null) {
      card.insertBefore(el('div', 'small muted center voice-details', details), buttons);
    }
  }
}

// Why the microphone could not listen, in words a parent understands
function voiceProblem(code) {
  if (code === 'insecure') {
    alertShow(MOOD_NORMAL, T(`Voice commands`, `Comandos de voz`, `Comandos de voz`, `Commandes vocales`, `Sprachbefehle`, `Comandi vocali`),
      T(`The browser only lets the microphone work on the secure page (https). Or choose the keyboard's dictation in Settings › General › Voice recognition.`, `O browser só deixa usar o microfone na página segura (https). Ou escolhe o ditado do teclado em Ajustes › Geral › Reconhecimento de voz.`, `El navegador solo deja usar el micrófono en la página segura (https). O elige el dictado del teclado en Ajustes › General › Reconocimiento de voz.`, `Le navigateur n'autorise le micro que sur la page sécurisée (https). Ou choisissez la dictée du clavier dans Réglages › Général › Reconnaissance vocale.`, `Der Browser erlaubt das Mikrofon nur auf der sicheren Seite (https). Oder wähle das Tastatur-Diktat in Einstellungen › Allgemein › Spracherkennung.`, `Il browser consente il microfono solo sulla pagina sicura (https). Oppure scegli la dettatura della tastiera in Impostazioni › Generali › Riconoscimento vocale.`),
      secureAvailable() ? T(`How?`, `Como?`, `¿Cómo?`, `Comment ?`, `Wie?`, `Come?`) : T(`OK`, `Ok`, `Vale`, `OK`, `OK`, `OK`),
      secureAvailable() ? function () {
        alertClose();
        secureGuide();
      } : alertDismiss,
      secureAvailable() ? T(`Close`, `Fechar`, `Cerrar`, `Fermer`, `Schließen`, `Chiudi`) : null, null);
    return;
  }

  const texts = {
    'not-allowed': T(`Allow the microphone for this site in the browser settings.`, `Permite o microfone a este site nas definições do browser.`, `Permite el micrófono a este sitio en los ajustes del navegador.`, `Autorisez le micro pour ce site dans les réglages du navigateur.`, `Erlaube das Mikrofon für diese Seite in den Browser-Einstellungen.`, `Consenti il microfono a questo sito nelle impostazioni del browser.`),
    'service-not-allowed': isAppleTouch()
      ? T(`On iPhone, turn on Settings › Siri › "Listen for…" or Dictation (Settings › General › Keyboard), and use Safari (not the Home Screen app).`, `No iPhone, ativa a Siri ou o Ditado (Definições › Geral › Teclado › Ativar ditado) e usa o Safari (não a app no ecrã principal).`, `En iPhone, activa Siri o el Dictado (Ajustes › General › Teclado) y usa Safari (no la app de la pantalla de inicio).`, `Sur iPhone, activez Siri ou la Dictée (Réglages › Général › Clavier) et utilisez Safari (pas l'app de l'écran d'accueil).`, `Am iPhone Siri oder Diktieren einschalten (Einstellungen › Allgemein › Tastatur) und Safari nutzen (nicht die Home-Bildschirm-App).`, `Su iPhone attiva Siri o la Dettatura (Impostazioni › Generali › Tastiera) e usa Safari (non l'app nella schermata Home).`)
      : T(`This browser has no voice service here. Try Chrome or Safari.`, `Este browser não tem serviço de voz aqui. Experimenta o Chrome ou o Safari.`, `Este navegador no tiene servicio de voz aquí. Prueba Chrome o Safari.`, `Ce navigateur n'a pas de service vocal ici. Essayez Chrome ou Safari.`, `Dieser Browser hat hier keinen Sprachdienst. Versuch Chrome oder Safari.`, `Questo browser non ha il servizio vocale qui. Prova Chrome o Safari.`),
    'no-speech': T(`I heard nothing. Tap the microphone and speak right away.`, `Não ouvi nada. Toca no microfone e fala logo a seguir.`, `No oí nada. Toca el micrófono y habla enseguida.`, `Je n'ai rien entendu. Touchez le micro et parlez tout de suite.`, `Nichts gehört. Tippe aufs Mikrofon und sprich gleich.`, `Non ho sentito nulla. Tocca il microfono e parla subito.`),
    'audio-capture': T(`No microphone found.`, `Não encontrei o microfone.`, `No encuentro el micrófono.`, `Micro introuvable.`, `Kein Mikrofon gefunden.`, `Microfono non trovato.`),
    'network': T(`Voice recognition needs the internet.`, `O reconhecimento de voz precisa de internet.`, `El reconocimiento de voz necesita internet.`, `La reconnaissance vocale a besoin d'internet.`, `Die Spracherkennung braucht Internet.`, `Il riconoscimento vocale ha bisogno di internet.`),
    'language-not-supported': T(`This browser cannot listen in this language.`, `Este browser não reconhece voz neste idioma.`, `Este navegador no reconoce voz en este idioma.`, `Ce navigateur ne reconnaît pas cette langue.`, `Dieser Browser erkennt diese Sprache nicht.`, `Questo browser non riconosce questa lingua.`),
  };

  if (texts[code]) {
    toast(texts[code]);
  }
}

function voiceListenCb(event) {
  // A second tap while listening: do what was heard so far
  if (voiceRecognizer !== null) {
    if (voiceFinishNow !== null) {
      voiceFinishNow();
    } else {
      voiceStop();
    }
    return;
  }
  // Already listening for the baby's name: the same microphone now waits for a command
  if (hotword !== null && hotword.phase === 'listen') {
    hotwordTouch();
    hotwordCommand(babies.active);
    return;
  }
  const node = event.currentTarget;
  const choice = voicePackChoice();

  // The voice downloaded for the phone (asks again when this language was not downloaded)
  if (choice !== null && choice.mode === 'edge') {
    if (voiceEdgeReady(langCurrent())) {
      voiceEdgeListen(node);
    } else {
      voicePackShow(function (picked) {
        voicePicked(node, picked);
      });
    }
    return;
  }
  // The keyboard's dictation (also the only way without a recognizer, e.g. Firefox)
  if ((choice !== null && choice.mode === 'keyboard') || !voiceSupported()) {
    voiceTypeShow();
    return;
  }
  // Chrome and Safari give the microphone only to secure pages
  if (!window.isSecureContext) {
    voiceProblem('insecure');
    return;
  }
  // The browser's online service: listen now, inside the tap
  if (choice !== null && choice.mode === 'online') {
    voiceListenStart(node, choice);
    return;
  }
  if (choice !== null) {
    voicePackForListen().then(function (now) {
      voiceListenStart(node, now);
    });
    return;
  }
  // First time on this phone (for this language): the browser's pack is used when it is there;
  // otherwise ask (download a pack, one the browser has, the keyboard's dictation, or online)
  const lang = voiceLang();

  voicePackStatus(lang).then(function (status) {
    if (status === 'available') {
      voicePackSave(lang, 'pack');
      voiceListenStart(node, { lang: lang, mode: 'pack', local: true });
      return;
    }
    voicePackShow(function (picked) {
      voicePicked(node, picked);
    });
  });
}

// Listens the way just chosen (called from the tap on the choice)
function voicePicked(node, picked) {
  if (picked.mode === 'keyboard') {
    voiceTypeShow();
  } else if (picked.mode === 'edge') {
    voiceEdgeListen(node);
  } else if (voiceSupported()) {
    voiceListenStart(node, picked);
  }
}

// Listens once with `choice` = { lang, local } (local = the language pack on the phone)
function voiceListenStart(node, choice) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (voiceRecognizer !== null) {
    return;
  }
  voiceButton = node && node.isConnected ? node : document.querySelector('.mic-btn');
  if (voiceButton !== null) {
    voiceButton.classList.add('listening');
  }

  const recognizer = new Recognition();
  let phrases = [];
  let handled = false;
  let quietTimer = 0;
  let limitTimer = 0;
  // The microphone really opened (audiostart): tells "no microphone" from "no words"
  let soundSeen = false;
  // What the recognizer did, shown when nothing was heard (to find out why on a given phone)
  const trail = [];

  // Runs once: the command heard (or "nothing heard"), then the microphone is released
  function finish(problem) {
    clearTimeout(quietTimer);
    clearTimeout(limitTimer);
    if (handled) {
      return;
    }
    handled = true;
    if (recognizer === voiceRecognizer) {
      voiceFinishNow = null;
      voiceStop();
    }
    if (phrases.length > 0) {
      voiceAction(phrases);
    } else if (choice.local && problem && ['no-speech', 'not-allowed', 'audio-capture'].indexOf(problem) < 0) {
      // The pack did not work here: back to the online service on this phone
      voicePackSave(choice.lang, 'online');
      toast(T(`The language pack did not work: the online service will be used. Tap the microphone again.`, `O pacote de idioma não funcionou: vou usar o serviço online. Toca outra vez no microfone.`, `El paquete de idioma no funcionó: se usará el servicio en línea. Toca otra vez el micrófono.`, `Le pack de langue n'a pas marché : le service en ligne sera utilisé. Touchez à nouveau le micro.`, `Das Sprachpaket ging nicht: der Online-Dienst wird genutzt. Tippe nochmal aufs Mikrofon.`, `Il pacchetto lingua non ha funzionato: userò il servizio online. Tocca di nuovo il microfono.`));
    } else if (problem && problem !== 'no-speech') {
      voiceProblem(problem);
    } else {
      voiceNothingHeard(soundSeen, `${choice.lang} · ${choice.local ? 'pack' : 'online'} · ${trail.join(' › ')}`);
    }
  }

  recognizer.lang = choice.lang;
  if (choice.local) {
    // Current spec: processLocally; older Chrome: mode
    if ('processLocally' in recognizer) {
      recognizer.processLocally = true;
    } else {
      recognizer.mode = 'ondevice-only';
    }
  }
  recognizer.continuous = false;
  // Safari (iPhone) often never ends and never marks a result "final": the latest guess is used
  // after a short pause, or as soon as it is final
  recognizer.interimResults = true;
  recognizer.maxAlternatives = 5;
  recognizer.onresult = function (result) {
    const list = result.results;
    const last = list[list.length - 1];

    trail.push('result');
    if (!last || handled) {
      return;
    }
    // Every phrase heard so far, then each alternative of the last one
    let before = '';

    for (let i = 0; i < list.length - 1; i++) {
      if (list[i][0] && list[i][0].transcript) {
        before += list[i][0].transcript + ' ';
      }
    }
    phrases = [];
    for (let i = 0; i < last.length; i++) {
      if (last[i] && last[i].transcript) {
        phrases.push((before + last[i].transcript).trim());
      }
    }
    if (phrases.length === 0) {
      return;
    }
    voicePanelHeard(phrases[0]);
    clearTimeout(quietTimer);
    if (last.isFinal) {
      finish();
      return;
    }
    // Wait longer if only a bare prefix ("biberão") was heard so the user can finish saying "60 ml"
    const onlyPrefix = phrases.every(voiceIsPrefixOnly);
    const hasMatch = !onlyPrefix && phrases.some(function (phrase) {
      return voiceMatch(phrase) !== '';
    });

    quietTimer = setTimeout(finish, hasMatch ? VOICE_QUIET_MS : (onlyPrefix ? Math.round(VOICE_QUIET_MS * 2.5) : VOICE_QUIET_MS * 2));
  };
  recognizer.onerror = function (problem) {
    trail.push(`error:${problem.error}`);
    if (problem.error === 'aborted') {
      finish();
      return;
    }
    finish(problem.error);
  };
  recognizer.onend = function () {
    trail.push('end');
    finish();
  };
  // Speak only once the microphone is really open
  recognizer.onaudiostart = function () {
    trail.push('audio');
    if (!handled) {
      soundSeen = true;
      voicePanelStatus(voiceListeningText());
    }
  };
  recognizer.onsoundstart = function () {
    trail.push('sound');
    soundSeen = true;
  };
  recognizer.onspeechstart = function () {
    trail.push('speech');
    soundSeen = true;
  };
  recognizer.onnomatch = function () {
    trail.push('nomatch');
  };
  voiceRecognizer = recognizer;
  voiceFinishNow = function () {
    trail.push('tap');
    finish();
  };
  voiceCancelNow = function () {
    handled = true;
    clearTimeout(quietTimer);
    clearTimeout(limitTimer);
    if (recognizer === voiceRecognizer) {
      voiceFinishNow = null;
      voiceStop();
    }
  };
  // Never listen forever (Safari keeps the microphone open)
  limitTimer = setTimeout(function () {
    trail.push('9s');
    finish('no-speech');
  }, VOICE_LIMIT_MS);
  voicePanelShow(T(`Opening the microphone…`, `A abrir o microfone…`, `Abriendo el micrófono…`, `Ouverture du micro…`, `Mikrofon wird geöffnet…`, `Apro il microfono…`));
  voiceAudioHold();
  try {
    recognizer.start();
    trail.push('start');
  } catch (error) {
    trail.push(`start:${error.name || error}`);
    finish('service-not-allowed');
  }
}

// Without a recognizer in the browser the button opens the keyboard's dictation
function micButton(parent, className) {
  const node = button(parent, 'soft mic-btn ' + (className || ''), undefined, voiceListenCb);

  node.insertAdjacentHTML('beforeend', MIC_SVG);
  node.setAttribute('aria-label', T(`Voice commands`, `Comandos de voz`, `Comandos de voz`, `Commandes vocales`, `Sprachbefehle`, `Comandi vocali`));
  // Still listening after the screen was rebuilt (a tick, a sync)
  if (voiceRecognizer !== null) {
    node.classList.add('listening');
    voiceButton = node;
  }
  node.classList.toggle('hotword', hotword !== null);
  return node;
}

// ---------------------------------------------------------------- Reminders: vitamin D, diaper check, vaccines

// Each country's routine childhood schedule from birth to 5 years, with the names used in that
// country's own vaccine booklet (shown as guidance: the health centre has the final word).
// `id` is kept in the synced marks (`vac:<id>`); Portugal keeps its first ids.
// Portugal: Plano Nacional de Vacinação (DGS): hexavalente at 2 and 6 months, pentavalente at 4 and
// 18 months, pneumococcal and meningitis B at 2, 4 and 12 months, MenC and MMR at 12 months,
// tetravalente and MMR 2 at 5 years
const COUNTRIES = {
  PT: {
    name: [`Portugal`, `Portugal`, `Portugal`, `Portugal`, `Portugal`, `Portogallo`],
    plan: `Programa Nacional de Vacinação (PNV 2025/2026) + Opcionais`,
    vaccines: [
      {
        id: 'v0',
        months: 0,
        list: 'Vacina contra a Hepatite B — 1.ª dose (VHB 1) · Imunização contra o Vírus Sincicial Respiratório — sazonal outono/inverno (VSR / Nirsevimab) · Vacina contra a Tuberculose — grupos de risco (BCG - opcional)',
      },
      {
        id: 'v2',
        months: 2,
        list: 'Vacina Hexavalente: Difteria, Tétano, Tosse Convulsa, Haemophilus influenzae b, Poliomielite e Hepatite B — 1.ª dose (DTPaHibVIPVHB 1) · Vacina Pneumocócica 20-valente — 1.ª dose (Pn20 1) · Vacina contra a Doença Invasiva Meningocócica B — 1.ª dose (MenB 1) · Vacina contra o Rotavírus — 1.ª dose (Rota 1 - opcional)',
      },
      {
        id: 'v4',
        months: 4,
        list: 'Vacina Pentavalente: Difteria, Tétano, Tosse Convulsa, Haemophilus influenzae b e Poliomielite — 2.ª dose (DTPaHibVIP 2) · Vacina Pneumocócica 20-valente — 2.ª dose (Pn20 2) · Vacina contra a Doença Invasiva Meningocócica B — 2.ª dose (MenB 2) · Vacina contra o Rotavírus — 2.ª dose (Rota 2 - opcional)',
      },
      {
        id: 'v6',
        months: 6,
        list: 'Vacina Hexavalente: Difteria, Tétano, Tosse Convulsa, Haemophilus influenzae b, Poliomielite e Hepatite B — 3.ª dose (DTPaHibVIPVHB 3) · Vacina contra o Rotavírus — 3.ª dose, se esquema de 3 doses (Rota 3 - opcional) · Vacina contra a Gripe — anual sazonal a partir dos 6 meses (Gripe - opcional)',
      },
      {
        id: 'v12',
        months: 12,
        list: 'Vacina contra a Doença Invasiva Meningocócica ACWY — dose única (MenACWY) · Vacina contra Sarampo, Parotidite Epidémica e Rubéola — 1.ª dose (VASPR 1) · Vacina Pneumocócica 20-valente — 3.ª dose (Pn20 3) · Vacina contra a Doença Invasiva Meningocócica B — 3.ª dose (MenB 3) · Vacina contra a Varicela — 1.ª dose (Varicela 1 - opcional) · Vacina contra a Hepatite A — 1.ª dose (VHA 1 - opcional)',
      },
      {
        id: 'v18',
        months: 18,
        list: 'Vacina Pentavalente: Difteria, Tétano, Tosse Convulsa, Haemophilus influenzae b e Poliomielite — 4.ª dose (DTPaHibVIP 4) · Vacina contra a Hepatite A — 2.ª dose, 6 a 12 meses após a 1.ª (VHA 2 - opcional)',
      },
      {
        id: 'v60',
        months: 60,
        list: 'Vacina Tetravalente: Difteria, Tétano, Tosse Convulsa e Poliomielite — 5.ª dose (DTPaVIP 5) · Vacina contra Sarampo, Parotidite Epidémica e Rubéola — 2.ª dose (VASPR 2) · Vacina contra a Varicela — 2.ª dose (Varicela 2 - opcional)',
      },
    ],
    legend: 'PNV 2025/2026 (DGS): Pn20 substituiu Pn13 e MenACWY substituiu MenC aos 12 meses. A imunização contra o Vírus Sincicial Respiratório (VSR / Nirsevimab) é gratuita sazonalmente no outono/inverno. As vacinas assinaladas com "(... - opcional)" são extra-PNV recomendadas pela Sociedade Portuguesa de Pediatria ou para grupos de risco.',
    // Dia da Mãe: first Sunday of May
    mothers: 'may1',
  },
  BR: {
    name: [`Brazil`, `Brasil`, `Brasil`, `Brésil`, `Brasilien`, `Brasile`],
    plan: `Calendário Nacional de Vacinação (PNI)`,
    vaccines: [
      { id: 'br0', months: 0, list: 'BCG · Hepatite B' },
      { id: 'br2', months: 2, list: 'Penta 1 · VIP 1 · Pneumo 10 1 · Rotavírus 1' },
      { id: 'br3', months: 3, list: 'Meningo C 1' },
      { id: 'br4', months: 4, list: 'Penta 2 · VIP 2 · Pneumo 10 2 · Rotavírus 2' },
      { id: 'br5', months: 5, list: 'Meningo C 2' },
      { id: 'br6', months: 6, list: 'Penta 3 · VIP 3' },
      { id: 'br9', months: 9, list: 'Febre amarela' },
      { id: 'br12', months: 12, list: 'Tríplice viral 1 · Pneumo 10 reforço · Meningo C reforço' },
      { id: 'br15', months: 15, list: 'DTP reforço 1 · VIP reforço · Hepatite A · Tetra viral' },
      { id: 'br48', months: 48, list: 'DTP reforço 2 · Varicela · Febre amarela reforço' },
    ],
    legend: 'Penta: difteria, tétano, coqueluche, Hib, hepatite B · VIP: poliomielite · Tríplice viral: sarampo, caxumba, rubéola · Tetra viral: + varicela',
    mothers: 'may2',
  },
  ES: {
    name: [`Spain`, `Espanha`, `España`, `Espagne`, `Spanien`, `Spagna`],
    plan: `Calendario común de vacunación`,
    vaccines: [
      { id: 'es2', months: 2, list: 'Hexavalente 1 · Neumococo 1 · MenB 1' },
      { id: 'es4', months: 4, list: 'Hexavalente 2 · Neumococo 2 · MenC · MenB 2' },
      { id: 'es11', months: 11, list: 'Hexavalente 3 · Neumococo 3' },
      { id: 'es12', months: 12, list: 'Triple vírica 1 · MenACWY · MenB 3' },
      { id: 'es15', months: 15, list: 'Varicela 1' },
      { id: 'es36', months: 36, list: 'Triple vírica 2 · Varicela 2' },
    ],
    legend: 'Hexavalente: difteria, tétanos, tosferina, polio, Hib, hepatitis B · Triple vírica: sarampión, rubeola, parotiditis · MenB / MenC / MenACWY: meningococo',
    mothers: 'may1',
  },
  FR: {
    name: [`France`, `França`, `Francia`, `France`, `Frankreich`, `Francia`],
    plan: `Calendrier des vaccinations`,
    vaccines: [
      { id: 'fr2', months: 2, list: 'Hexavalent 1 · Pneumocoque 1' },
      { id: 'fr3', months: 3, list: 'Méningocoque B 1' },
      { id: 'fr4', months: 4, list: 'Hexavalent 2 · Pneumocoque 2' },
      { id: 'fr5', months: 5, list: 'Méningocoque B 2' },
      { id: 'fr6', months: 6, list: 'Méningocoque ACWY 1' },
      { id: 'fr11', months: 11, list: 'Hexavalent 3 · Pneumocoque 3' },
      { id: 'fr12', months: 12, list: 'ROR 1 · Méningocoque ACWY 2 · Méningocoque B 3' },
      { id: 'fr16', months: 16, list: 'ROR 2' },
    ],
    legend: 'Hexavalent : diphtérie, tétanos, coqueluche, polio, Hib, hépatite B · ROR : rougeole, oreillons, rubéole',
    mothers: 'mayLast',
  },
  DE: {
    name: [`Germany`, `Alemanha`, `Alemania`, `Allemagne`, `Deutschland`, `Germania`],
    plan: `STIKO-Impfkalender`,
    vaccines: [
      { id: 'de2', months: 2, list: '6-fach 1 · Pneumokokken 1 · MenB 1 · Rotaviren' },
      { id: 'de4', months: 4, list: '6-fach 2 · Pneumokokken 2 · MenB 2' },
      { id: 'de11', months: 11, list: '6-fach 3 · Pneumokokken 3 · MMR 1 · Varizellen 1' },
      { id: 'de12', months: 12, list: 'MenC · MenB 3' },
      { id: 'de15', months: 15, list: 'MMR 2 · Varizellen 2' },
    ],
    legend: '6-fach: Diphtherie, Tetanus, Keuchhusten, Polio, Hib, Hepatitis B · MMR: Masern, Mumps, Röteln',
    mothers: 'may2',
  },
  IT: {
    name: [`Italy`, `Itália`, `Italia`, `Italie`, `Italien`, `Italia`],
    plan: `Calendario vaccinale (PNPV)`,
    vaccines: [
      { id: 'it2', months: 2, list: 'Esavalente 1 · Pneumococco 1 · MenB 1 · Rotavirus' },
      { id: 'it4', months: 4, list: 'Esavalente 2 · Pneumococco 2 · MenB 2' },
      { id: 'it10', months: 10, list: 'Esavalente 3 · Pneumococco 3' },
      { id: 'it12', months: 12, list: 'MPRV 1 · MenACWY · MenB 3' },
      { id: 'it60', months: 60, list: 'DTPa-IPV · MPRV 2' },
    ],
    legend: 'Esavalente: difterite, tetano, pertosse, polio, Hib, epatite B · MPRV: morbillo, parotite, rosolia, varicella',
    mothers: 'may2',
  },
  GB: {
    name: [`United Kingdom`, `Reino Unido`, `Reino Unido`, `Royaume-Uni`, `Vereinigtes Königreich`, `Regno Unito`],
    plan: `NHS vaccination schedule`,
    vaccines: [
      { id: 'gb2', months: 2, list: '6-in-1 1 · MenB 1 · Rotavirus 1' },
      { id: 'gb3', months: 3, list: '6-in-1 2 · Pneumococcal 1 · Rotavirus 2' },
      { id: 'gb4', months: 4, list: '6-in-1 3 · MenB 2' },
      { id: 'gb12', months: 12, list: 'MMR 1 · Pneumococcal 2 · MenB 3' },
      { id: 'gb18', months: 18, list: '6-in-1 4 · MMRV' },
      { id: 'gb40', months: 40, list: '4-in-1 pre-school booster' },
    ],
    legend: '6-in-1: diphtheria, tetanus, whooping cough, polio, Hib, hepatitis B · MMR(V): measles, mumps, rubella (and chickenpox)',
    // Mothering Sunday: three weeks before Easter
    mothers: 'lent4',
  },
  US: {
    name: [`United States`, `Estados Unidos`, `Estados Unidos`, `États-Unis`, `USA`, `Stati Uniti`],
    plan: `CDC immunization schedule`,
    vaccines: [
      { id: 'us0', months: 0, list: 'HepB 1' },
      { id: 'us2', months: 2, list: 'DTaP 1 · Hib 1 · IPV 1 · PCV 1 · RV 1 · HepB 2' },
      { id: 'us4', months: 4, list: 'DTaP 2 · Hib 2 · IPV 2 · PCV 2 · RV 2' },
      { id: 'us6', months: 6, list: 'DTaP 3 · PCV 3 · RV 3 · HepB 3 · IPV 3 · Flu' },
      { id: 'us12', months: 12, list: 'MMR 1 · Varicella 1 · HepA 1 · Hib 4 · PCV 4' },
      { id: 'us15', months: 15, list: 'DTaP 4' },
      { id: 'us18', months: 18, list: 'HepA 2' },
      { id: 'us48', months: 48, list: 'DTaP 5 · IPV 4 · MMR 2 · Varicella 2' },
    ],
    legend: 'DTaP: diphtheria, tetanus, whooping cough · IPV: polio · PCV: pneumococcal · RV: rotavirus · MMR: measles, mumps, rubella',
    mothers: 'may2',
  },
  // Another country: the WHO's basic schedule
  XX: {
    name: [`Other country`, `Outro país`, `Otro país`, `Autre pays`, `Anderes Land`, `Altro paese`],
    plan: `WHO`,
    vaccines: [
      { id: 'who0', months: 0, list: 'BCG · HepB · OPV 0' },
      { id: 'who2', months: 2, list: 'DTP-HepB-Hib 1 · Polio 1 · PCV 1 · Rota 1' },
      { id: 'who3', months: 3, list: 'DTP-HepB-Hib 2 · Polio 2 · PCV 2 · Rota 2' },
      { id: 'who4', months: 4, list: 'DTP-HepB-Hib 3 · Polio 3 · IPV · PCV 3' },
      { id: 'who9', months: 9, list: 'Measles 1' },
      { id: 'who15', months: 15, list: 'Measles 2' },
      { id: 'who18', months: 18, list: 'DTP booster' },
    ],
    legend: 'DTP: diphtheria, tetanus, pertussis · HepB: hepatitis B · Hib: Haemophilus influenzae b · PCV: pneumococcal · Rota: rotavirus',
    mothers: 'may2',
  },
};
const COUNTRY_ORDER = ['PT', 'BR', 'ES', 'FR', 'DE', 'IT', 'GB', 'US', 'XX'];

// Round little flags (emoji flags show as letters on Windows)
const FLAG_SVG = {
  PT: '<rect width="24" height="24" fill="#E8333B"/><rect width="9.6" height="24" fill="#1F8A3B"/><circle cx="9.6" cy="12" r="4.2" fill="#FFD43B"/><circle cx="9.6" cy="12" r="2.4" fill="#fff" stroke="#E8333B" stroke-width="1"/>',
  BR: '<rect width="24" height="24" fill="#2BA84A"/><path d="M12 3.5 22 12 12 20.5 2 12z" fill="#FFD43B"/><circle cx="12" cy="12" r="4.6" fill="#2A4FA8"/><path d="M7.6 11.2q4.4-1.4 8.8 1.2" stroke="#fff" stroke-width="1" fill="none"/>',
  ES: '<rect width="24" height="24" fill="#E8333B"/><rect y="6" width="24" height="12" fill="#FFD43B"/>',
  FR: '<rect width="24" height="24" fill="#fff"/><rect width="8" height="24" fill="#2A4FA8"/><rect x="16" width="8" height="24" fill="#E8333B"/>',
  DE: '<rect width="24" height="8" fill="#2b2b2b"/><rect y="8" width="24" height="8" fill="#E8333B"/><rect y="16" width="24" height="8" fill="#FFD43B"/>',
  IT: '<rect width="24" height="24" fill="#fff"/><rect width="8" height="24" fill="#2BA84A"/><rect x="16" width="8" height="24" fill="#E8333B"/>',
  GB: '<rect width="24" height="24" fill="#2A4FA8"/><path d="M0 0 24 24M24 0 0 24" stroke="#fff" stroke-width="5"/><path d="M0 0 24 24M24 0 0 24" stroke="#E8333B" stroke-width="1.8"/><path d="M12 0v24M0 12h24" stroke="#fff" stroke-width="7"/><path d="M12 0v24M0 12h24" stroke="#E8333B" stroke-width="4"/>',
  US: '<rect width="24" height="24" fill="#fff"/><path d="M0 1.7h24M0 5.1h24M0 8.5h24M0 11.9h24M0 15.3h24M0 18.7h24M0 22.1h24" stroke="#E8333B" stroke-width="1.7"/><rect width="11" height="11.9" fill="#2A4FA8"/><g fill="#fff"><circle cx="3" cy="3" r="0.9"/><circle cx="7" cy="3" r="0.9"/><circle cx="5" cy="6" r="0.9"/><circle cx="3" cy="9" r="0.9"/><circle cx="7" cy="9" r="0.9"/></g>',
  XX: '<rect width="24" height="24" fill="#7CC4F2"/><path d="M5 6q4-2 6 1t-1 5-1 6-4-4-3-4 3-4zM14 4q5 1 6 5-2 2-4 1-3 2-1 5t2 5q-4 0-5-3t1-6-1-4 2-3z" fill="#5CB85C"/>',
};

function flagSvg(code) {
  return `<svg class="flag" viewBox="0 0 24 24" aria-hidden="true"><defs><clipPath id="flag-${code}"><circle cx="12" cy="12" r="12"/></clipPath></defs>`
    + `<g clip-path="url(#flag-${code})">${FLAG_SVG[code] || FLAG_SVG.XX}</g><circle cx="12" cy="12" r="11.4" fill="none" stroke="rgba(0,0,0,0.12)" stroke-width="1.2"/></svg>`;
}

function countryInfo() {
  return COUNTRIES[config.country] || COUNTRIES.PT;
}

function countryName(code) {
  const info = COUNTRIES[code] || COUNTRIES.PT;

  return info.name[langCurrent()];
}

function vaccines() {
  return countryInfo().vaccines;
}

// What the short names mean (as in that country's vaccine booklet)
function vaccineNames() {
  return countryInfo().legend;
}

function vaccineTitle() {
  const info = countryInfo();

  return `${T(`Vaccines`, `Vacinas`, `Vacunas`, `Vaccins`, `Impfungen`, `Vaccini`)} (${info.plan})`;
}

function ageWords(months) {
  if (months === 0) {
    return T(`At birth`, `Ao nascer`, `Al nacer`, `À la naissance`, `Bei Geburt`, `Alla nascita`);
  }
  if (months % 12 === 0) {
    return `${months / 12} ${wordYear(months / 12)}`;
  }
  if (months > 12) {
    return `${Math.floor(months / 12)} ${wordYear(Math.floor(months / 12))} ${wordAnd()} ${months % 12} ${wordMonth(months % 12)}`;
  }
  return `${months} ${wordMonth(months)}`;
}

// The day number a vaccine visit is due: the same day of the month, months after birth
function vaccineDay(vaccine) {
  const month = config.birth_month - 1 + vaccine.months;
  const year = config.birth_year + Math.floor(month / 12);
  const realMonth = (month % 12) + 1;

  return dayNumberOf(year, realMonth, Math.min(config.birth_day, clockDaysInMonth(year, realMonth)));
}

function vaccineDone(vaccine) {
  return markGet('vac:' + vaccine.id, 0);
}

// The first visit not marked done, if it is due within a week or late by up to two months
function vaccineDue() {
  const today = todayNumber();

  for (const vaccine of vaccines()) {
    if (vaccineDone(vaccine)) {
      continue;
    }

    const day = vaccineDay(vaccine);

    if (day - today <= 7 && today - day <= 60) {
      return vaccine;
    }
    if (day > today) {
      return null;
    }
  }
  return null;
}

function vaccineName(vaccine) {
  return T(`Vaccines ${vaccine.months === 0 ? 'at birth' : 'at ' + ageWords(vaccine.months)}`, `Vacinas ${vaccine.months === 0 ? 'ao nascer' : 'dos ' + ageWords(vaccine.months)}`, `Vacunas ${vaccine.months === 0 ? 'al nacer' : 'de los ' + ageWords(vaccine.months)}`, `Vaccins ${vaccine.months === 0 ? 'de naissance' : 'des ' + ageWords(vaccine.months)}`, `Impfungen ${vaccine.months === 0 ? 'bei Geburt' : 'mit ' + ageWords(vaccine.months)}`, `Vaccini ${vaccine.months === 0 ? 'alla nascita' : 'dei ' + ageWords(vaccine.months)}`);
}

function vitdEntryForDay(day) {
  for (const record of moreList('vitd')) {
    if (clockDayNumber(record.start) === day) {
      return record;
    }
  }
  return null;
}

function vitdTimeForDay(day) {
  const entry = vitdEntryForDay(day);

  if (entry !== null) {
    return entry.start;
  }
  const value = Number(markGet('vitd:' + day, 0));

  return value > 1000000000 ? value : 0;
}

function vitdGiven(day) {
  return vitdEntryForDay(day) !== null || markGet('vitd:' + day, 0) !== 0;
}

function vitdAllEntries() {
  const result = [];
  const seenDays = {};

  for (const record of moreList('vitd')) {
    const day = clockDayNumber(record.start);

    if (seenDays[day]) {
      continue;
    }
    seenDays[day] = true;
    result.push({ id: record.id, start: record.start, day: day, legacy: false });
  }
  for (const [key, entry] of Object.entries(marks)) {
    if (!key.startsWith('vitd:') || !entry || !entry.v) {
      continue;
    }
    const day = Number(key.slice(5));

    if (!Number.isFinite(day) || seenDays[day]) {
      continue;
    }
    const value = Number(entry.v);

    seenDays[day] = true;
    result.push({ id: null, start: value > 1000000000 ? value : 0, day: day, legacy: true });
  }
  result.sort(function (a, b) {
    if (b.day !== a.day) {
      return b.day - a.day;
    }
    return b.start - a.start;
  });
  return result;
}

function vitdSave(startEpoch, existingRecord) {
  const newDay = clockDayNumber(startEpoch);
  const existingId = existingRecord && existingRecord.id ? existingRecord.id : null;
  const oldDay = existingRecord ? (existingRecord.start ? clockDayNumber(existingRecord.start) : existingRecord.day) : null;

  if (oldDay !== null && oldDay !== newDay) {
    markSet('vitd:' + oldDay, 0);
  }
  let targetId = existingId;

  for (const record of moreList('vitd').slice()) {
    if (clockDayNumber(record.start) === newDay && record.id !== existingId) {
      if (targetId === null) {
        targetId = record.id;
      } else {
        moreDelete('vitd', record.id);
      }
    }
  }
  const saved = moreSave('vitd', Object.assign({ start: startEpoch }, targetId ? { id: targetId } : {}));

  markSet('vitd:' + newDay, startEpoch);
  return saved;
}

function vitdDelete(record) {
  if (!record) {
    return;
  }
  const day = record.start ? clockDayNumber(record.start) : record.day;

  if (record.id) {
    moreDelete('vitd', record.id);
  }
  markSet('vitd:' + day, 0);
}

function vitdGiveCb() {
  vitdSave(clockNow(), null);
  happySound();
  alertClose();
  toast(T(`Vitamin D given today ✓`, `Vitamina D dada hoje ✓`, `Vitamina D dada hoy ✓`, `Vitamine D donnée aujourd'hui ✓`, `Vitamin D heute gegeben ✓`, `Vitamina D data oggi ✓`));
  refresh();
}

// Pop-ups on Home when a reminder is due, once each on this phone
function reminderCheck() {
  if (!babyBorn() || alertBox !== null || loginOpen || currentScreen !== SCREEN_HOME
    || document.visibilityState === 'hidden' || document.querySelector('.mum') !== null || feedActive()) {
    return;
  }

  const now = clockNow();
  const today = todayNumber();
  const hour = clockSplit(now).hour;

  if (config.vitd_hour > 0 && hour >= config.vitd_hour && !vitdGiven(today)) {
    const lastAsked = Number(phoneGet('vitd-asked-at') || 0);

    if (lastAsked === 0 || clockDayNumber(lastAsked) !== today || (now - lastAsked) >= 3600) {
      phoneSet('vitd-asked-at', now);
      alertShow(MOOD_HAPPY, T(`Vitamin D`, `Vitamina D`, `Vitamina D`, `Vitamine D`, `Vitamin D`, `Vitamina D`), T(`Time for ${config.name}'s vitamin D drops.`, `Está na hora das gotinhas de vitamina D.`, `Es la hora de las gotitas de vitamina D.`, `C'est l'heure des gouttes de vitamine D.`, `Zeit für die Vitamin-D-Tropfen.`, `È l'ora delle gocce di vitamina D.`), T(`Given`, `Já dei`, `Ya se la di`, `C'est fait`, `Gegeben`, `Fatto`), vitdGiveCb, T(`Remind in 1h`, `Lembrar em 1h`, `Recordar en 1h`, `Rappeler dans 1h`, `In 1 Std. erinnern`, `Ricorda tra 1h`), null);
      return;
    }
  }

  const last = markGet('diaper_at', 0);

  if (config.diaper_hours > 0 && last > 0 && now >= last + config.diaper_hours * 3600 && phoneGet('diaper-asked') !== last) {
    phoneSet('diaper-asked', last);
    alertShow(MOOD_NORMAL, T(`Diaper check`, `Ver a fralda`, `Revisar el pañal`, `Vérifier la couche`, `Windel prüfen`, `Controlla il pannolino`), T(`It has been ${config.diaper_hours} h since the last change.`, `Já passaram ${config.diaper_hours} h desde a última muda.`, `Han pasado ${config.diaper_hours} h desde el último cambio.`, `${config.diaper_hours} h depuis le dernier change.`, `${config.diaper_hours} Std. seit dem letzten Wechsel.`, `Sono passate ${config.diaper_hours} ore dall'ultimo cambio.`), T(`OK`, `Ok`, `Vale`, `OK`, `OK`, `OK`), alertDismiss);
    return;
  }

  const vaccine = config.vaccine_remind ? vaccineDue() : null;

  if (vaccine !== null && phoneGet('vac-asked') !== today) {
    phoneSet('vac-asked', today);

    const day = vaccineDay(vaccine);
    const when = dmy(day);

    alertShow(MOOD_HAPPY, vaccineName(vaccine), `${vaccine.list} · ${when}`, T(`Done`, `Já levou`, `Ya puesta`, `Fait`, `Erledigt`, `Fatto`), function () {
      markSet('vac:' + vaccine.id, today);
      alertDismiss();
      heartShower(homeRefs ? homeRefs.ringBox : null, 12);
    }, T(`Later`, `Depois`, `Después`, `Plus tard`, `Später`, `Dopo`), null);
  }
}

// The next moments for the notification bar: { id: at (epoch s) } with their texts
function reminderEvents(now, quiet) {
  const events = [];
  const today = clockDayNumber(now);
  const at = function (day, hour) {
    const date = new Date(day * 86400000 + 12 * 3600000);

    return Math.floor(new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), hour, 0, 0).getTime() / 1000);
  };

  const VITD_FOLLOWUPS = 8;
  const vitdSlots = [];

  if (config.setup_done !== 0 && config.vitd_hour > 0) {
    if (vitdGiven(today)) {
      vitdSlots.push(at(today + 1, config.vitd_hour));
    } else {
      for (let h = config.vitd_hour; h <= 23; h++) {
        const ts = at(today, h);

        if (ts > now) {
          vitdSlots.push(ts);
        }
      }
      if (vitdSlots.length === 0) {
        vitdSlots.push(at(today + 1, config.vitd_hour));
      }
    }
  }
  for (let i = 0; i <= VITD_FOLLOWUPS; i++) {
    const ts = vitdSlots[i] || 0;
    const id = i === 0 ? 'vitd' : `vitd_${i}`;

    events.push(Object.assign({ id: id, at: ts * 1000 }, ts ? {
      title: T(`Vitamin D`, `Vitamina D`, `Vitamina D`, `Vitamine D`, `Vitamin D`, `Vitamina D`),
      body: T(`Time for the vitamin D drops.`, `Está na hora das gotinhas de vitamina D.`, `Es la hora de las gotitas de vitamina D.`, `C'est l'heure des gouttes de vitamine D.`, `Zeit für die Vitamin-D-Tropfen.`, `È l'ora delle gocce di vitamina D.`),
      silent: quiet(ts),
    } : {}));
  }

  const last = markGet('diaper_at', 0);
  let diaper = config.setup_done !== 0 && config.diaper_hours > 0 && last > 0 ? last + config.diaper_hours * 3600 : 0;

  if (diaper <= now) {
    diaper = 0;
  }
  events.push(Object.assign({ id: 'diaper', at: diaper * 1000 }, diaper ? {
    title: T(`Diaper check`, `Ver a fralda`, `Revisar el pañal`, `Vérifier la couche`, `Windel prüfen`, `Controlla il pannolino`),
    body: T(`It has been ${config.diaper_hours} h since the last change.`, `Já passaram ${config.diaper_hours} h desde a última muda.`, `Han pasado ${config.diaper_hours} h desde el último cambio.`, `${config.diaper_hours} h depuis le dernier change.`, `${config.diaper_hours} Std. seit dem letzten Wechsel.`, `Sono passate ${config.diaper_hours} ore dall'ultimo cambio.`),
    silent: quiet(diaper),
  } : {}));

  let vaccineAt = 0;
  let next = null;

  if (config.setup_done !== 0 && config.vaccine_remind) {
    for (const vaccine of vaccines()) {
      const when = at(vaccineDay(vaccine), PARTY_HOUR);

      if (!vaccineDone(vaccine) && when > now) {
        next = vaccine;
        vaccineAt = when;
        break;
      }
    }
  }
  events.push(Object.assign({ id: 'vaccine', at: vaccineAt * 1000 }, next ? {
    title: vaccineName(next),
    body: next.list,
    silent: quiet(vaccineAt),
  } : {}));
  return events;
}

function remindersShow(root) {
  const today = todayNumber();
  const vit = card(root, 'page-card', 40);

  label(vit, 'body', T(`Vitamin D`, `Vitamina D`, `Vitamina D`, `Vitamine D`, `Vitamin D`, `Vitamina D`));

  const hourRow = add(vit, el('div', 'page-row'));

  label(hourRow, 'small muted grow', T(`Remind me every day at`, `Lembrar todos os dias às`, `Recordar cada día a las`, `Me le rappeler chaque jour à`, `Täglich erinnern um`, `Ricordamelo ogni giorno alle`));

  const hourValue = el('span', 'small primary-text stepper-value', config.vitd_hour > 0 ? formatHour(config.vitd_hour, true) : T(`Off`, `Desligado`, `Apagado`, `Désactivé`, `Aus`, `Spento`));
  const stepHour = function (direction) {
    return function () {
      const options = [0, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];
      const index = Math.max(0, options.indexOf(config.vitd_hour));

      config.vitd_hour = options[clamp(index + direction, 0, options.length - 1)];
      storeSaveConfig();
      clickSound();
      refresh();
    };
  };

  button(hourRow, 'soft round', '−', stepHour(-1));
  hourRow.appendChild(hourValue);
  button(hourRow, 'soft round', '+', stepHour(1));
  if (config.vitd_hour > 0) {
    label(vit, 'small muted', T(`If logged early, today's alert is turned off; otherwise it reminds every 1h.`, `Se registada antes, o alerta de hoje é desativado; senão relembra a cada 1h.`, `Si se anota antes, se desactiva el aviso de hoy; si no, recuerda cada 1h.`, `Si notée avant, l'alerte du jour est coupée ; sinon rappel toutes les 1h.`, `Bei früherer Gabe entfällt der heutige Hinweis; sonst jede Std. erinnern.`, `Se segnata prima, l'avviso di oggi si spegne; altrimenti ricorda ogni 1h.`));
  }
  if (vitdGiven(today)) {
    const vitdRow = add(vit, el('div', 'vitd-given-row'));
    const vitdTs = vitdTimeForDay(today);

    label(vitdRow, 'small primary-text', vitdTs
      ? T(`Given today · ${timeOf(vitdTs)} ✓`, `Dada hoje · ${timeOf(vitdTs)} ✓`, `Dada hoy · ${timeOf(vitdTs)} ✓`, `Donnée aujourd'hui · ${timeOf(vitdTs)} ✓`, `Heute gegeben · ${timeOf(vitdTs)} ✓`, `Data oggi · ${timeOf(vitdTs)} ✓`)
      : T(`Given today ✓`, `Dada hoje ✓`, `Dada hoy ✓`, `Donnée aujourd'hui ✓`, `Heute gegeben ✓`, `Data oggi ✓`));
    button(vitdRow, 'soft', T(`Edit`, `Editar`, `Editar`, `Modifier`, `Bearbeiten`, `Modifica`), function () {
      clickSound();
      vitdEditor(vitdEntryForDay(today) || { id: null, start: vitdTs, day: today, legacy: true });
    });
  } else {
    button(vit, 'primary', T(`Given today`, `Dei hoje`, `Dada hoy`, `Donnée aujourd'hui`, `Heute gegeben`, `Data oggi`), vitdGiveCb);
  }

  const diaper = card(root, 'page-card', 60);
  const diaperRow = add(diaper, el('div', 'page-row'));

  label(diaperRow, 'small grow', T(`Diaper check`, `Ver a fralda após`, `Revisar el pañal tras`, `Vérifier la couche après`, `Windel prüfen nach`, `Controlla il pannolino dopo`));

  const diaperOpts = [0, -1, 1, 2, 3, 4, 5, 6];
  const stepDiaper = function (direction) {
    return function () {
      const idx = diaperOpts.indexOf(config.diaper_hours);
      const next = clamp((idx < 0 ? 0 : idx) + direction, 0, diaperOpts.length - 1);

      config.diaper_hours = diaperOpts[next];
      storeSaveConfig();
      clickSound();
      refresh();
    };
  };
  const diaperValueText = config.diaper_hours === -1
    ? T(`Before feeding`, `Antes da alimentação`, `Antes de la toma`, `Avant la tétée`, `Vor dem Stillen`, `Prima della poppata`)
    : (config.diaper_hours > 0 ? `${config.diaper_hours} h` : T(`Off`, `Desligado`, `Apagado`, `Désactivé`, `Aus`, `Spento`));

  button(diaperRow, 'soft round', '−', stepDiaper(-1));
  diaperRow.appendChild(el('span', 'small primary-text stepper-value', diaperValueText));
  button(diaperRow, 'soft round', '+', stepDiaper(1));

  const lastDiaper = markGet('diaper_at', 0);

  if (config.diaper_hours === -1) {
    label(diaper, 'small muted', T(`Reminds you to check the diaper before feeding, together with the Milk time alert.`, `Lembra de ver a fralda antes da alimentação, junto com o aviso da Hora do Leite.`, `Te recuerda revisar el pañal antes de la toma, junto con el aviso de Hora de la leche.`, `Rappelle de vérifier la couche avant la tétée, avec l'alerte Heure du lait.`, `Erinnert vor dem Füttern an die Windel, zusammen mit dem Milchzeit-Hinweis.`, `Ricorda di controllare il pannolino prima della poppata, insieme all'avviso Ora del latte.`));
  } else {
    label(diaper, 'small muted', lastDiaper > 0
      ? T(`Last change ${clockFormatDuration(clockNow() - lastDiaper)} ago`, `Última muda há ${clockFormatDuration(clockNow() - lastDiaper)}`, `Último cambio hace ${clockFormatDuration(clockNow() - lastDiaper)}`, `Dernier change il y a ${clockFormatDuration(clockNow() - lastDiaper)}`, `Letzter Wechsel vor ${clockFormatDuration(clockNow() - lastDiaper)}`, `Ultimo cambio ${clockFormatDuration(clockNow() - lastDiaper)} fa`)
      : T(`Counts from the next diaper logged in Home or Log.`, `Conta a partir da próxima fralda registada no Início ou Registo.`, `Cuenta desde el próximo pañal anotado en Inicio o Registro.`, `Compte à partir de la prochaine couche notée dans Accueil ou Journal.`, `Zählt ab der nächsten Windel in Start oder Protokoll.`, `Conta dal prossimo pannolino segnato in Home o Registro.`));
  }

  const vac = card(root, 'page-card', 80);
  const vacHead = add(vac, el('div', 'page-row'));

  label(vacHead, 'body grow', vaccineTitle());

  const remind = add(vacHead, el('label', 'switch'));
  const input = add(remind, el('input'));

  input.type = 'checkbox';
  input.checked = config.vaccine_remind !== 0;
  add(remind, el('span', 'knob'));
  input.addEventListener('change', function () {
    config.vaccine_remind = input.checked ? 1 : 0;
    storeSaveConfig();
  });
  label(vac, 'small muted', T(`Tap a visit to mark it done. Always check the vaccine booklet with your health centre.`, `Toca numa consulta para a marcar como feita. Confirma sempre no boletim de vacinas com o centro de saúde.`, `Toca una visita para marcarla como hecha. Confírmalo siempre con tu centro de salud.`, `Touchez une visite pour la marquer faite. Vérifiez toujours avec votre centre de santé.`, `Tippe auf einen Termin, um ihn abzuhaken. Prüfe immer den Impfpass mit der Praxis.`, `Tocca una visita per segnarla come fatta. Controlla sempre con il tuo centro vaccinale.`));

  const list = add(vac, el('div', 'log-list'));

  for (const vaccine of vaccines()) {
    const day = vaccineDay(vaccine);
    const done = vaccineDone(vaccine);
    const row = logRow(list, 'vac-row' + (done ? ' done' : '') + (!done && day - today <= 7 && today - day <= 60 ? ' due' : ''), function () {
      clickSound();
      markSet('vac:' + vaccine.id, done ? 0 : today);
      if (!done) {
        heartShower(row, 8);
      }
      setTimeout(refresh, done ? 0 : 500);
    });

    add(row, el('span', 'vac-check', done ? '✓' : ''));

    const text = add(row, el('span', ''));

    add(text, el('div', '', ageWords(vaccine.months)));

    const itemsBox = add(text, el('div', 'vac-items'));

    for (const part of vaccine.list.split(' · ')) {
      const isOpt = /opcional\)/i.test(part);
      const itemEl = add(itemsBox, el('div', 'vac-item' + (isOpt ? ' opt' : '')));

      if (isOpt) {
        const match = /^(.*?)(\([^)]*opcional\))$/i.exec(part);

        if (match) {
          itemEl.appendChild(document.createTextNode('• ' + match[1].trim()));
          add(itemEl, el('span', 'vac-opt-tag', match[2]));
        } else {
          itemEl.textContent = '• ' + part;
        }
      } else {
        itemEl.textContent = '• ' + part;
      }
    }
    add(row, el('span', 'small vac-when', done ? dayName(done) : dayName(day)));
  }
  label(vac, 'small muted', vaccineNames());
}

pageRegister('reminders', {
  icon: 'art_heart',
  title: function () {
    return T(`Reminders`, `Lembretes`, `Recordatorios`, `Rappels`, `Erinnerungen`, `Promemoria`);
  },
  note: function () {
    return T(`Vitamin D, diaper, vaccines`, `Vitamina D, fralda, vacinas`, `Vitamina D, pañal, vacunas`, `Vitamine D, couche, vaccins`, `Vitamin D, Windel, Impfungen`, `Vitamina D, pannolino, vaccini`);
  },
  show: remindersShow,
});

// ---------------------------------------------------------------- Small form helpers for the pages

function isoToDmy(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));

  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

// Custom Monday-first calendar popup returning YYYY-MM-DD while displaying DD/MM/AAAA everywhere
function openDatePicker(currentIso, maxIso, onPick) {
  const nowParts = clockSplit(clockNow());
  const parsed = /^(\d{4})-(\d{2})-(\d{2})$/.exec(currentIso || '');
  let viewYear = parsed ? Number(parsed[1]) : nowParts.year;
  let viewMonth = parsed ? Number(parsed[2]) : nowParts.month;
  const selectedIso = parsed ? currentIso : `${nowParts.year}-${pad2(nowParts.month)}-${pad2(nowParts.day)}`;
  const todayIso = `${nowParts.year}-${pad2(nowParts.month)}-${pad2(nowParts.day)}`;
  const maxVal = maxIso || '';
  const backdrop = add(document.body, el('div', 'cal-backdrop'));
  const pop = add(backdrop, el('div', 'cal-pop'));
  const head = add(pop, el('div', 'cal-head'));
  const prevBtn = button(head, 'soft round', '‹', function () {
    clickSound();
    viewMonth--;
    if (viewMonth < 1) {
      viewMonth = 12;
      viewYear--;
    }
    render();
  });
  const titleEl = add(head, el('div', 'cal-title', ''));
  const nextBtn = button(head, 'soft round', '›', function () {
    clickSound();
    viewMonth++;
    if (viewMonth > 12) {
      viewMonth = 1;
      viewYear++;
    }
    render();
  });

  prevBtn.setAttribute('aria-label', T('Previous month', 'Mês anterior', 'Mes anterior', 'Mois précédent', 'Vorheriger Monat', 'Mese precedente'));
  nextBtn.setAttribute('aria-label', T('Next month', 'Mês seguinte', 'Mes siguiente', 'Mois suivant', 'Nächster Monat', 'Mese successivo'));

  const weekRow = add(pop, el('div', 'cal-weekdays'));

  // Always starts on Monday (WEEKDAYS[lang][0] = Mon / seg / ...)
  for (let w = 0; w < 7; w++) {
    add(weekRow, el('span', '', WEEKDAYS[langCurrent()][w]));
  }

  const grid = add(pop, el('div', 'cal-days'));
  const foot = add(pop, el('div', 'cal-foot'));

  function close() {
    backdrop.remove();
  }

  backdrop.addEventListener('click', function (event) {
    if (event.target === backdrop) {
      close();
    }
  });

  button(foot, 'soft', wordToday(), function () {
    clickSound();
    const pick = maxVal && todayIso > maxVal ? maxVal : todayIso;

    onPick(pick);
    close();
  });
  button(foot, 'soft', T('Close', 'Fechar', 'Cerrar', 'Fermer', 'Schließen', 'Chiudi'), function () {
    clickSound();
    close();
  });

  function render() {
    titleEl.textContent = `${clockMonthName(viewMonth)} ${viewYear}`;
    grid.textContent = '';

    const firstWeekday = (new Date(viewYear, viewMonth - 1, 1).getDay() + 6) % 7;
    const totalDays = clockDaysInMonth(viewYear, viewMonth);

    for (let i = 0; i < firstWeekday; i++) {
      add(grid, el('span', ''));
    }
    for (let d = 1; d <= totalDays; d++) {
      const iso = `${viewYear}-${pad2(viewMonth)}-${pad2(d)}`;
      const btn = add(grid, el('button', 'cal-day' + (iso === selectedIso ? ' selected' : '') + (iso === todayIso ? ' today' : ''), String(d)));

      btn.type = 'button';
      if (maxVal && iso > maxVal) {
        btn.disabled = true;
      } else {
        btn.addEventListener('click', function () {
          clickSound();
          onPick(iso);
          close();
        });
      }
    }
  }
  render();
}

// Custom time picker respecting config.clock_12h (24H vs 12H AM/PM) everywhere
function openTimePicker(currentHHMM, onPick) {
  const nowParts = clockSplit(clockNow());
  const parsed = /^(\d{1,2}):(\d{2})/.exec(String(currentHHMM || ''));
  let hour = parsed ? clamp(Number(parsed[1]), 0, 23) : nowParts.hour;
  let minute = parsed ? clamp(Number(parsed[2]), 0, 59) : nowParts.minute;
  const is12 = Boolean(config && config.clock_12h);
  const backdrop = add(document.body, el('div', 'cal-backdrop'));
  const pop = add(backdrop, el('div', 'cal-pop time-pop'));

  const preview = label(pop, 'time-preview', '');
  const steppers = add(pop, el('div', 'time-steppers'));

  const hourCol = add(steppers, el('div', 'time-col'));
  const hourUp = button(hourCol, 'soft round', '+', null);
  const hourVal = label(hourCol, 'time-val', '');
  const hourDown = button(hourCol, 'soft round', '−', null);

  label(steppers, 'time-sep', ':');

  const minCol = add(steppers, el('div', 'time-col'));
  const minUp = button(minCol, 'soft round', '+', null);
  const minVal = label(minCol, 'time-val', '');
  const minDown = button(minCol, 'soft round', '−', null);

  let amBtn = null;
  let pmBtn = null;

  if (is12) {
    const ampm = add(steppers, el('div', 'segment time-ampm'));

    amBtn = button(ampm, '', 'AM', function () {
      clickSound();
      if (hour >= 12) {
        hour -= 12;
        paint();
      }
    });
    pmBtn = button(ampm, '', 'PM', function () {
      clickSound();
      if (hour < 12) {
        hour += 12;
        paint();
      }
    });
  }

  const quickRow = add(pop, el('div', 'time-quick'));
  const quickBtns = {};

  for (const m of [0, 15, 30, 45]) {
    quickBtns[m] = button(quickRow, 'soft', `:${pad2(m)}`, function () {
      clickSound();
      minute = m;
      paint();
    });
  }

  const foot = add(pop, el('div', 'cal-foot'));

  function close() {
    backdrop.remove();
  }

  function paint() {
    preview.textContent = formatClock(hour, minute);
    hourVal.textContent = is12 ? String(hour % 12 || 12) : pad2(hour);
    minVal.textContent = pad2(minute);
    if (amBtn && pmBtn) {
      amBtn.classList.toggle('on', hour < 12);
      pmBtn.classList.toggle('on', hour >= 12);
    }
    for (const [m, btn] of Object.entries(quickBtns)) {
      const active = Number(m) === minute;

      btn.classList.toggle('primary', active);
      btn.classList.toggle('soft', !active);
    }
  }

  function stepHour(delta) {
    clickSound();
    if (is12) {
      const pm = hour >= 12;
      const h12 = ((hour % 12) + 12 + delta) % 12;

      hour = pm ? h12 + 12 : h12;
    } else {
      hour = (hour + 24 + delta) % 24;
    }
    paint();
  }

  function stepMin(delta) {
    clickSound();
    minute = (minute + 60 + delta) % 60;
    paint();
  }

  holdRepeat(hourUp, function () { stepHour(1); });
  holdRepeat(hourDown, function () { stepHour(-1); });
  holdRepeat(minUp, function () { stepMin(1); });
  holdRepeat(minDown, function () { stepMin(-1); });

  backdrop.addEventListener('click', function (event) {
    if (event.target === backdrop) {
      close();
    }
  });
  button(foot, 'soft', T(`Now`, `Agora`, `Ahora`, `Maintenant`, `Jetzt`, `Ora`), function () {
    clickSound();
    const cur = clockSplit(clockNow());

    hour = cur.hour;
    minute = cur.minute;
    paint();
  });
  button(foot, 'soft', wordCancel(), function () {
    clickSound();
    close();
  });
  button(foot, 'primary', T(`OK`, `OK`, `OK`, `OK`, `OK`, `OK`), function () {
    clickSound();
    onPick(`${pad2(hour)}:${pad2(minute)}`);
    close();
  });
  paint();
}

function inputField(parent, title, type, value, attributes) {
  const box = add(parent, el('label', 'field'));

  label(box, 'small muted', title);

  if (type === 'date') {
    const hidden = add(box, el('input'));
    const btn = add(box, el('button', 'text-input date-input date-pick-btn'));
    const textEl = add(btn, el('span', '', ''));

    add(btn, el('span', 'date-pick-ico', '📅'));
    hidden.type = 'hidden';
    btn.type = 'button';
    for (const [key, val] of Object.entries(attributes || {})) {
      if (key === 'class') {
        btn.className = `${val} date-pick-btn`;
      } else {
        hidden.setAttribute(key, val);
      }
    }

    const syncLabel = function () {
      textEl.textContent = isoToDmy(hidden.value) || 'DD/MM/AAAA';
    };

    hidden.value = value === undefined || value === null ? '' : String(value);
    syncLabel();
    btn.addEventListener('click', function () {
      clickSound();
      openDatePicker(hidden.value, hidden.getAttribute('max') || '', function (picked) {
        hidden.value = picked;
        syncLabel();
        hidden.dispatchEvent(new Event('change', { bubbles: true }));
      });
    });
    return hidden;
  }

  if (type === 'time') {
    const hidden = add(box, el('input'));
    const btn = add(box, el('button', 'text-input date-input date-pick-btn time-pick-btn'));
    const textEl = add(btn, el('span', '', ''));
    const icoWrap = add(btn, el('span', 'date-pick-ico'));

    icoWrap.appendChild(icon('clock'));
    hidden.type = 'hidden';
    btn.type = 'button';
    for (const [key, val] of Object.entries(attributes || {})) {
      if (key === 'class') {
        btn.className = `${val} date-pick-btn time-pick-btn`;
      } else {
        hidden.setAttribute(key, val);
      }
    }

    const syncLabel = function () {
      const m = /^(\d{1,2}):(\d{2})/.exec(String(hidden.value || ''));

      textEl.textContent = m ? formatClock(Number(m[1]), Number(m[2])) : '--:--';
    };

    hidden.value = value === undefined || value === null ? '' : String(value);
    syncLabel();
    btn.addEventListener('click', function () {
      clickSound();
      openTimePicker(hidden.value, function (picked) {
        hidden.value = picked;
        syncLabel();
        hidden.dispatchEvent(new Event('input', { bubbles: true }));
        hidden.dispatchEvent(new Event('change', { bubbles: true }));
      });
    });
    return hidden;
  }

  const input = add(box, el(type === 'textarea' ? 'textarea' : 'input', 'text-input'));

  if (type !== 'textarea') {
    input.type = type;
  }
  input.value = value === undefined || value === null ? '' : String(value);
  for (const [key, val] of Object.entries(attributes || {})) {
    input.setAttribute(key, val);
  }
  return input;
}

function isoDay(dayNumber) {
  return new Date(dayNumber * 86400000).toISOString().slice(0, 10);
}

// "2026-11-18" -> epoch seconds at local noon of that day (0 when empty or wrong)
function noonOf(text) {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text || '');

  if (!parts) {
    return 0;
  }
  return Math.floor(new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]), 12, 0, 0).getTime() / 1000);
}

function decimal(text) {
  const value = parseFloat(String(text || '').replace(',', '.'));

  return Number.isFinite(value) && value > 0 ? value : 0;
}

function ageMonthsAt(epoch) {
  return (clockDayNumber(epoch) - babyBornDay()) / 30.4375;
}

function shortDate(epoch) {
  return dmyOf(epoch);
}

function confirmDelete(text, onDelete) {
  alertShow(MOOD_HUNGRY, T(`Delete?`, `Apagar?`, `¿Borrar?`, `Supprimer ?`, `Löschen?`, `Eliminare?`), text, wordDelete(), function () {
    onDelete();
    alertDismiss();
    refresh();
  }, wordCancel(), null);
}

// ---------------------------------------------------------------- Growth (WHO child growth standards, 0-12 months)

// LMS by month 0..12: { L, M, S } for weight (kg), length (cm) and head circumference (cm)
const WHO = {
  weight: {
    boy: { L: [0.3487, 0.2297, 0.1970, 0.1738, 0.1553, 0.1395, 0.1257, 0.1134, 0.1021, 0.0917, 0.0820, 0.0730, 0.0644], M: [3.3464, 4.4709, 5.5675, 6.3762, 7.0023, 7.5105, 7.9340, 8.2970, 8.6151, 8.9014, 9.1649, 9.4122, 9.6479], S: [0.14602, 0.13395, 0.12385, 0.11727, 0.11316, 0.11080, 0.10958, 0.10902, 0.10882, 0.10881, 0.10891, 0.10906, 0.10925] },
    girl: { L: [0.3809, 0.1714, 0.0962, 0.0402, -0.0050, -0.0430, -0.0756, -0.1039, -0.1288, -0.1507, -0.1700, -0.1872, -0.2024], M: [3.2322, 4.1873, 5.1282, 5.8458, 6.4237, 6.8985, 7.2970, 7.6422, 7.9487, 8.2254, 8.4800, 8.7192, 8.9481], S: [0.14171, 0.13724, 0.13000, 0.12619, 0.12402, 0.12274, 0.12204, 0.12178, 0.12181, 0.12199, 0.12223, 0.12247, 0.12268] },
  },
  length: {
    boy: { L: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], M: [49.8842, 54.7244, 58.4249, 61.4292, 63.8860, 65.9026, 67.6236, 69.1645, 70.5994, 71.9687, 73.2812, 74.5388, 75.7488], S: [0.03795, 0.03557, 0.03424, 0.03328, 0.03257, 0.03204, 0.03165, 0.03139, 0.03124, 0.03117, 0.03118, 0.03125, 0.03137] },
    girl: { L: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], M: [49.1477, 53.6872, 57.0673, 59.8029, 62.0899, 64.0301, 65.7311, 67.2873, 68.7498, 70.1435, 71.4818, 72.7710, 74.0150], S: [0.03790, 0.03640, 0.03568, 0.03520, 0.03486, 0.03463, 0.03448, 0.03441, 0.03440, 0.03444, 0.03452, 0.03464, 0.03479] },
  },
  head: {
    boy: { L: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], M: [34.4618, 37.2759, 39.1285, 40.5135, 41.6317, 42.5576, 43.3306, 43.9803, 44.5300, 44.9998, 45.4051, 45.7573, 46.0661], S: [0.03686, 0.03133, 0.02997, 0.02918, 0.02868, 0.02837, 0.02817, 0.02804, 0.02796, 0.02792, 0.02790, 0.02789, 0.02789] },
    girl: { L: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], M: [33.8787, 36.5463, 38.2521, 39.5328, 40.5817, 41.4590, 42.1995, 42.8290, 43.3671, 43.8300, 44.2319, 44.5844, 44.8965], S: [0.03496, 0.03210, 0.03168, 0.03140, 0.03119, 0.03102, 0.03087, 0.03075, 0.03063, 0.03053, 0.03044, 0.03035, 0.03027] },
  },
};
const GROWTH_KINDS = ['weight', 'length', 'head'];
const PERCENTILE_Z = { 3: -1.881, 15: -1.036, 50: 0, 85: 1.036, 97: 1.881 };
let growthKind = 'weight';

function whoLms(kind, months) {
  const table = WHO[kind][config.gender === GENDER_GIRL ? 'girl' : 'boy'];
  const at = clamp(months, 0, 12);
  const low = Math.floor(at);
  const high = Math.min(12, low + 1);
  const part = at - low;
  const mix = function (list) {
    return list[low] + (list[high] - list[low]) * part;
  };

  return { L: mix(table.L), M: mix(table.M), S: mix(table.S) };
}

function whoValue(kind, months, z) {
  const lms = whoLms(kind, months);

  return Math.abs(lms.L) < 1e-6 ? lms.M * Math.exp(lms.S * z) : lms.M * Math.pow(1 + lms.L * lms.S * z, 1 / lms.L);
}

function whoZ(kind, months, value) {
  const lms = whoLms(kind, months);

  return Math.abs(lms.L) < 1e-6 ? Math.log(value / lms.M) / lms.S : (Math.pow(value / lms.M, lms.L) - 1) / (lms.L * lms.S);
}

// Normal distribution: z -> percentile (Abramowitz-Stegun)
function percentileOf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp(-z * z / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));

  return Math.round((z > 0 ? 1 - p : p) * 100);
}

function growthValue(record, kind) {
  if (kind === 'weight') {
    return record.weight ? record.weight / 1000 : 0;
  }
  return record[kind] ? record[kind] / 10 : 0;
}

function growthUnit(kind) {
  return kind === 'weight' ? 'kg' : 'cm';
}

function growthName(kind) {
  if (kind === 'weight') {
    return T(`Weight`, `Peso`, `Peso`, `Poids`, `Gewicht`, `Peso`);
  }
  if (kind === 'length') {
    return T(`Length`, `Comprimento`, `Longitud`, `Taille`, `Länge`, `Lunghezza`);
  }
  return T(`Head`, `Perímetro cefálico`, `Perímetro cefálico`, `Périmètre crânien`, `Kopfumfang`, `Circonferenza cranica`);
}

function growthPercentileText(record, kind) {
  const value = growthValue(record, kind);
  const months = ageMonthsAt(record.start);

  if (!value || months < 0 || months > 12.5) {
    return '';
  }
  return `P${clamp(percentileOf(whoZ(kind, months, value)), 1, 99)}`;
}

function growthChart(parent, kind) {
  const width = 320;
  const height = 200;
  const left = 30;
  const bottom = 20;
  const points = moreList('growth').filter(function (record) {
    return growthValue(record, kind) > 0;
  }).map(function (record) {
    return { x: ageMonthsAt(record.start), y: growthValue(record, kind) };
  }).filter(function (point) {
    return point.x >= 0 && point.x <= 12.5;
  }).sort(function (a, b) {
    return a.x - b.x;
  });
  const low = Math.min(whoValue(kind, 0, -2.4), ...points.map(function (point) {
    return point.y;
  }));
  const high = Math.max(whoValue(kind, 12, 2.4), ...points.map(function (point) {
    return point.y;
  }));
  const x = function (months) {
    return left + (months / 12) * (width - left - 6);
  };
  const y = function (value) {
    return height - bottom - ((value - low) / (high - low)) * (height - bottom - 8);
  };
  const curve = function (z) {
    const list = [];

    for (let m = 0; m <= 12; m += 0.5) {
      list.push(`${x(m).toFixed(1)},${y(whoValue(kind, m, z)).toFixed(1)}`);
    }
    return list;
  };
  let svg = `<svg class="stat-chart growth-chart" viewBox="0 0 ${width} ${height}" style="aspect-ratio:${width}/${height}" aria-hidden="true">`;

  for (let i = 0; i <= 4; i++) {
    const value = low + ((high - low) * i) / 4;

    svg += `<line class="grid" x1="${left}" x2="${width}" y1="${y(value).toFixed(1)}" y2="${y(value).toFixed(1)}"/>`;
    svg += `<text x="${left - 4}" y="${(y(value) + 3).toFixed(1)}" text-anchor="end">${value.toFixed(kind === 'weight' ? 1 : 0)}</text>`;
  }
  for (let m = 0; m <= 12; m += 2) {
    svg += `<text x="${x(m).toFixed(1)}" y="${height - 5}" text-anchor="middle">${m}</text>`;
  }
  // Bands: P3-P97 and P15-P85, the median dashed
  svg += `<polygon class="band" points="${curve(PERCENTILE_Z[3]).concat(curve(PERCENTILE_Z[97]).reverse()).join(' ')}"/>`;
  svg += `<polygon class="band" points="${curve(PERCENTILE_Z[15]).concat(curve(PERCENTILE_Z[85]).reverse()).join(' ')}"/>`;
  for (const p of [3, 97]) {
    svg += `<polyline class="edge" points="${curve(PERCENTILE_Z[p]).join(' ')}"/>`;
  }
  svg += `<polyline class="p50" points="${curve(0).join(' ')}"/>`;
  for (const p of [3, 50, 97]) {
    svg += `<text x="${width - 2}" y="${(y(whoValue(kind, 12, PERCENTILE_Z[p])) - 3).toFixed(1)}" text-anchor="end">P${p}</text>`;
  }
  if (points.length > 1) {
    svg += `<polyline class="baby-line" points="${points.map(function (point) {
      return `${x(point.x).toFixed(1)},${y(point.y).toFixed(1)}`;
    }).join(' ')}"/>`;
  }
  for (const point of points) {
    svg += `<circle class="baby-dot" cx="${x(point.x).toFixed(1)}" cy="${y(point.y).toFixed(1)}" r="4"/>`;
  }
  svg += '</svg>';
  parent.insertAdjacentHTML('beforeend', svg);
  label(parent, 'small muted', T(`Months · WHO child growth standards (0-12 months). Always talk to your paediatrician.`, `Meses · Curvas de crescimento da OMS (0-12 meses). Fala sempre com o teu pediatra.`, `Meses · Patrones de crecimiento de la OMS (0-12 meses). Consulta siempre a tu pediatra.`, `Mois · Courbes de croissance de l'OMS (0-12 mois). Parlez-en toujours à votre pédiatre.`, `Monate · WHO-Wachstumskurven (0-12 Monate). Sprich immer mit deinem Kinderarzt.`, `Mesi · Curve di crescita OMS (0-12 mesi). Parlane sempre con il pediatra.`));
}

function growthEditor(record) {
  const panel = modal('edit');
  const today = todayNumber();
  const editing = record !== null;

  label(panel, 'title center', editing ? T(`Measurement`, `Medição`, `Medición`, `Mesure`, `Messung`, `Misurazione`) : T(`New measurement`, `Nova medição`, `Nueva medición`, `Nouvelle mesure`, `Neue Messung`, `Nuova misurazione`));

  const grid = add(panel, el('div', 'field-grid'));
  const date = inputField(grid, T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`), 'date', editing ? isoDay(clockDayNumber(record.start)) : isoDay(today), { max: isoDay(today), class: 'text-input date-input' });
  const weight = inputField(grid, `${growthName('weight')} (kg)`, 'text', editing && record.weight ? (record.weight / 1000).toFixed(3).replace(/0+$/, '') : '', { inputmode: 'decimal', placeholder: '4,2' });
  const length = inputField(grid, `${growthName('length')} (cm)`, 'text', editing && record.length ? record.length / 10 : '', { inputmode: 'decimal', placeholder: '55' });
  const head = inputField(grid, `${growthName('head')} (cm)`, 'text', editing && record.head ? record.head / 10 : '', { inputmode: 'decimal', placeholder: '37' });
  const error = label(panel, 'small primary-text center', '');
  const buttons = add(panel, el('div', 'modal-buttons'));

  if (editing) {
    button(buttons, 'accent', wordDelete(), function () {
      moreDelete('growth', record.id);
      alertDismiss();
      refresh();
    });
  }
  button(buttons, 'soft', wordCancel(), alertClose);
  button(buttons, 'primary', T(`Save`, `Guardar`, `Guardar`, `Valider`, `Speichern`, `Salva`), function () {
    const start = noonOf(date.value);
    const values = { weight: Math.round(decimal(weight.value) * 1000), length: Math.round(decimal(length.value) * 10), head: Math.round(decimal(head.value) * 10) };

    if (!start || (!values.weight && !values.length && !values.head)) {
      error.textContent = T(`Write at least one value.`, `Escreve pelo menos um valor.`, `Escribe al menos un valor.`, `Indiquez au moins une valeur.`, `Mindestens einen Wert eintragen.`, `Scrivi almeno un valore.`);
      return;
    }
    if (values.weight > 30000 || values.length > 1300 || values.head > 700) {
      error.textContent = T(`Check the values (kg and cm).`, `Confirma os valores (kg e cm).`, `Revisa los valores (kg y cm).`, `Vérifiez les valeurs (kg et cm).`, `Werte prüfen (kg und cm).`, `Controlla i valori (kg e cm).`);
      return;
    }
    moreSave('growth', Object.assign(editing ? { id: record.id } : {}, { start: start }, values));
    alertDismiss();
    happySound();
    refresh();
    confettiPop(screenEl.querySelector('.growth-chart') || screenEl, 24);
  });
}

function growthShow(root) {
  const list = moreList('growth');
  const latest = card(root, 'page-card', 40);
  const grid = add(latest, el('div', 'stat-grid'));

  for (const kind of GROWTH_KINDS) {
    const record = list.find(function (item) {
      return growthValue(item, kind) > 0;
    });

    statBox(grid, growthName(kind), record ? `${growthValue(record, kind).toFixed(kind === 'weight' ? 2 : 1)} ${growthUnit(kind)} ${growthPercentileText(record, kind)}` : '--');
  }
  button(latest, 'primary', T(`+ Add measurement`, `+ Nova medição`, `+ Nueva medición`, `+ Nouvelle mesure`, `+ Neue Messung`, `+ Nuova misurazione`), function () {
    clickSound();
    growthEditor(null);
  });

  const tabs = add(root, el('div', 'segment'));

  for (const kind of GROWTH_KINDS) {
    button(tabs, kind === growthKind ? 'on' : '', kind === 'head' ? T(`Head`, `Cabeça`, `Cabeza`, `Tête`, `Kopf`, `Testa`) : growthName(kind), function () {
      growthKind = kind;
      clickSound();
      refresh();
    });
  }
  growthChart(card(root, 'page-card', 60), growthKind);

  const rows = pop(add(root, el('div', 'log-list')), 80);

  for (const record of list) {
    const row = logRow(rows, 'growth-row', function () {
      clickSound();
      growthEditor(record);
    });

    add(row, el('span', '', shortDate(record.start)));
    add(row, el('span', 'small muted', [record.weight ? `${(record.weight / 1000).toFixed(2)} kg` : '', record.length ? `${record.length / 10} cm` : '', record.head ? `⌀ ${record.head / 10} cm` : ''].filter(Boolean).join(' · ')));
    add(row, el('span', 'small total', growthPercentileText(record, 'weight')));
  }
}

pageRegister('growth', {
  icon: function () {
    return config.gender === GENDER_GIRL ? 'art_girl_happy' : 'art_boy_happy';
  },
  title: function () {
    return T(`Growth`, `Crescimento`, `Crecimiento`, `Croissance`, `Wachstum`, `Crescita`);
  },
  note: function () {
    const record = moreList('growth')[0];

    return record && record.weight ? `${(record.weight / 1000).toFixed(2)} kg` : T(`Weight, length, head`, `Peso, comprimento, cabeça`, `Peso, longitud, cabeza`, `Poids, taille, tête`, `Gewicht, Länge, Kopf`, `Peso, lunghezza, testa`);
  },
  show: growthShow,
});

// ---------------------------------------------------------------- Bottles, pumping and the milk stock

const FRIDGE_DAYS = 4;
const FREEZER_DAYS = 180;
let milkTab = 'pump';
let bottleMl = 60;
let bottleKind = 'breast';
let pumpMl = 80;
let pumpPlace = 'fridge';

// A bottle counts as a feed for the "next feed" countdown
function bottleChanged() {
  recomputeLastFeedAll();
  alertedFor = 0;
  snoozeUntil = 0;
  persist();
}

function mlStepper(parent, value, onChange) {
  const row = add(parent, el('div', 'page-row'));
  const shown = el('span', 'large primary-text grow center', `${value} ml`);
  const step = function (direction) {
    return function () {
      value = clamp(value + direction * 10, 10, 400);
      shown.textContent = `${value} ml`;
      onChange(value);
    };
  };

  holdRepeat(button(row, 'soft round', undefined, null), step(-1)).appendChild(icon('minus'));
  row.appendChild(shown);
  holdRepeat(button(row, 'soft round', undefined, null), step(1)).appendChild(icon('plus'));
}

function choiceRow(parent, options, current, onPick) {
  const row = add(parent, el('div', 'segment'));

  for (const [value, text] of options) {
    button(row, value === current ? 'on' : '', text, function () {
      clickSound();
      onPick(value);
      refresh();
    });
  }
}

function formatClock(hour, minute) {
  if (config && config.clock_12h) {
    return `${hour % 12 || 12}:${pad2(minute)} ${hour >= 12 ? 'PM' : 'AM'}`;
  }
  return `${pad2(hour)}:${pad2(minute)}`;
}

function formatHour(hour, withMinutes) {
  if (config && config.clock_12h) {
    return `${hour % 12 || 12}${withMinutes ? ':00' : ''} ${hour >= 12 ? 'PM' : 'AM'}`;
  }
  return withMinutes ? `${pad2(hour)}:00` : `${hour} h`;
}

function timeOf(epoch) {
  const parts = clockSplit(epoch);

  return formatClock(parts.hour, parts.minute);
}

// ---- Quick-add sub-window on Home: bottle, pumping, diaper, mood and sleep

function homePumpCb() {
  clickSound();
  pumpHomeEditor(null);
}

function homeMoodCb() {
  clickSound();
  moodEditor(null);
}

function homeVitdCb() {
  clickSound();
  vitdEditor(null);
}

function homeAddLogCb() {
  clickSound();
  homeAddLogMenu();
}

function homeAddLogMenu() {
  const panel = modal('edit');

  label(panel, 'title center', T(`Add entry`, `Adicionar registo`, `Añadir registro`, `Ajouter un suivi`, `Eintrag hinzufügen`, `Aggiungi registro`));

  const menu = add(panel, el('div', 'home-add-menu'));

  buttonIcon(menu, 'soft body home-menu-btn', 'bottle', T(`Bottle`, `Biberão`, `Biberón`, `Biberon`, `Fläschchen`, `Biberon`), homeBottleCb);
  buttonIcon(menu, 'soft body home-menu-btn', 'pump', T(`Pumping`, `Extração`, `Extracción`, `Tirage`, `Abpumpen`, `Estrazione`), homePumpCb);
  buttonIcon(menu, 'soft body home-menu-btn', 'diaper', T(`Diaper`, `Fralda`, `Pañal`, `Couche`, `Windel`, `Pannolino`), homeDiaperCb);
  buttonIcon(menu, 'soft body home-menu-btn', 'mood', T(`Mood`, `Disposição`, `Ánimo`, `Humeur`, `Befinden`, `Umore`), homeMoodCb);
  buttonIcon(menu, 'soft body home-menu-btn', 'moon', T(`Sleep`, `Sono`, `Sueño`, `Sommeil`, `Schlaf`, `Sonno`), homeSleepLogCb);
  buttonIcon(menu, 'soft body home-menu-btn', 'vitd', T(`Vitamin D`, `Vitamina D`, `Vitamina D`, `Vitamine D`, `Vitamin D`, `Vitamina D`), homeVitdCb);

  const buttons = add(panel, el('div', 'modal-buttons'));

  button(buttons, 'soft', wordCancel(), alertClose);
}

function vitdEditor(existing) {
  const editing = existing !== undefined && existing !== null;
  const panel = modal('edit');
  const now = clockNow();
  const baseEpoch = editing
    ? (existing.start || Math.floor(new Date(new Date(existing.day * 86400000 + 12 * 3600000).getUTCFullYear(), new Date(existing.day * 86400000 + 12 * 3600000).getUTCMonth(), new Date(existing.day * 86400000 + 12 * 3600000).getUTCDate(), 12, 0, 0).getTime() / 1000))
    : now;
  const today = localDateInputValue(now);

  label(panel, 'title center', editing
    ? T(`Edit Vitamin D`, `Editar Vitamina D`, `Editar Vitamina D`, `Modifier Vitamine D`, `Vitamin D bearbeiten`, `Modifica Vitamina D`)
    : T(`Add Vitamin D`, `Adicionar Vitamina D`, `Añadir Vitamina D`, `Ajouter Vitamine D`, `Vitamin D eintragen`, `Aggiungi Vitamina D`));

  const grid = add(panel, el('div', 'field-grid'));
  const date = inputField(grid, T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`), 'date', localDateInputValue(baseEpoch), { max: today, class: 'text-input date-input' });
  const time = inputField(grid, T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`), 'time', localTimeInputValue(baseEpoch), { class: 'text-input date-input' });

  if (config.vitd_hour > 0) {
    label(panel, 'small muted', T(
      `Daily reminder at ${formatHour(config.vitd_hour, true)} — logging today turns it off (otherwise reminds every 1h).`,
      `Alerta diário às ${formatHour(config.vitd_hour, true)} — registar hoje desativa-o (senão relembra a cada 1h).`,
      `Aviso diario a las ${formatHour(config.vitd_hour, true)} — anotarlo hoy lo desactiva (si no, recuerda cada 1h).`,
      `Rappel quotidien à ${formatHour(config.vitd_hour, true)} — noter aujourd'hui le désactive (sinon rappel toutes les 1h).`,
      `Tägliche Erinnerung um ${formatHour(config.vitd_hour, true)} — Eintrag heute schaltet sie ab (sonst jede Std.).`,
      `Avviso giornaliero alle ${formatHour(config.vitd_hour, true)} — segnarlo oggi lo spegne (altrimenti ricorda ogni 1h).`
    ));
  }

  const error = label(panel, 'small primary-text center', '');
  const buttons = add(panel, el('div', 'modal-buttons'));

  if (editing) {
    button(buttons, 'accent', wordDelete(), function () {
      vitdDelete(existing);
      alertClose();
      refresh();
    });
  }
  button(buttons, 'soft', wordCancel(), alertClose);
  button(buttons, 'primary', T(`Save`, `Guardar`, `Guardar`, `Valider`, `Speichern`, `Salva`), function () {
    const start = parseLocalDateTime(date.value, time.value);

    if (start === null) {
      error.textContent = T(`Choose a date and a time.`, `Escolhe a data e a hora.`, `Elige la fecha y la hora.`, `Choisissez la date et l'heure.`, `Wähle Datum und Uhrzeit.`, `Scegli data e ora.`);
      return;
    }
    if (start > clockNow()) {
      error.textContent = T(`The time cannot be in the future.`, `A hora não pode ser no futuro.`, `La hora no puede estar en el futuro.`, `L'heure ne peut pas être dans le futur.`, `Die Uhrzeit darf nicht in der Zukunft liegen.`, `L'ora non può essere nel futuro.`);
      return;
    }
    vitdSave(start, existing);
    alertClose();
    happySound();
    refresh();
    if (!editing && homeRefs !== null && homeRefs.center.isConnected) {
      heartShower(homeRefs.ringBox, 10);
    }
    toast(T(`Vitamin D saved · ${timeOf(start)}`, `Vitamina D guardada · ${timeOf(start)}`, `Vitamina D guardada · ${timeOf(start)}`, `Vitamine D enregistrée · ${timeOf(start)}`, `Vitamin D gespeichert · ${timeOf(start)}`, `Vitamina D salvata · ${timeOf(start)}`));
  });
}

function showVitd(summary, list) {
  const today = todayNumber();
  const givenToday = vitdGiven(today);
  const todayTs = vitdTimeForDay(today);
  const weekDays = [];
  let weekCount = 0;

  for (let i = 6; i >= 0; i--) {
    const day = today - i;
    const ok = vitdGiven(day);

    if (ok) {
      weekCount++;
    }
    weekDays.push({ day: day, ok: ok });
  }

  const wrap = add(summary, el('div', 'vitd-summary'));
  const main = add(wrap, el('div', 'vitd-summary-main'));
  const title = add(main, el('div', 'vitd-summary-title'));

  title.appendChild(icon('vitd'));
  add(title, el('span', 'body', T(`Vitamin D`, `Vitamina D`, `Vitamina D`, `Vitamine D`, `Vitamin D`, `Vitamina D`)));
  label(main, givenToday ? 'small primary-text' : 'small muted', givenToday
    ? (todayTs
      ? T(`Given today · ${timeOf(todayTs)} ✓`, `Dada hoje · ${timeOf(todayTs)} ✓`, `Dada hoy · ${timeOf(todayTs)} ✓`, `Donnée aujourd'hui · ${timeOf(todayTs)} ✓`, `Heute gegeben · ${timeOf(todayTs)} ✓`, `Data oggi · ${timeOf(todayTs)} ✓`)
      : T(`Given today ✓`, `Dada hoje ✓`, `Dada hoy ✓`, `Donnée aujourd'hui ✓`, `Heute gegeben ✓`, `Data oggi ✓`))
    : T(`Not given today`, `Ainda não dada hoje`, `Aún no dada hoy`, `Pas encore donnée`, `Heute noch nicht gegeben`, `Non ancora data oggi`));
  label(main, 'small muted', T(`Last 7 days: ${weekCount} / 7`, `Últimos 7 dias: ${weekCount} / 7`, `Últimos 7 días: ${weekCount} / 7`, `7 derniers jours : ${weekCount} / 7`, `Letzte 7 Tage: ${weekCount} / 7`, `Ultimi 7 giorni: ${weekCount} / 7`));

  const week = add(wrap, el('div', 'vitd-week'));

  for (const item of weekDays) {
    const col = add(week, el('div', 'vitd-week-day'));
    const dt = new Date(item.day * 86400000 + 12 * 3600000);
    const letter = clockWeekdayName((dt.getUTCDay() + 6) % 7).slice(0, 1);

    add(col, el('span', 'vitd-week-dot' + (item.ok ? ' done' : '')));
    add(col, el('span', '', letter));
  }

  add(logRow(list, 'add', homeVitdCb), el('span', 'small', T(`+  Add Vitamin D`, `+  Adicionar Vitamina D`, `+  Añadir Vitamina D`, `+  Ajouter Vitamine D`, `+  Vitamin D eintragen`, `+  Aggiungi Vitamina D`)));

  const entries = vitdAllEntries();
  let prevDay = null;

  for (const record of entries) {
    const rowClass = prevDay !== null && record.day !== prevDay ? 'vitd-row day-gap' : 'vitd-row';

    prevDay = record.day;
    const row = logRow(list, rowClass, function () {
      clickSound();
      vitdEditor(record);
    });

    row.appendChild(icon('vitd'));
    add(row, el('span', '', record.start ? formatWhen(record.start) : dmy(record.day)));
    add(row, el('span', 'total primary-text', '✓'));
  }
  if (entries.length === 0) {
    emptyState(list, T(`No Vitamin D logged yet`, `Ainda sem Vitamina D registada`, `Aún no hay Vitamina D registrada`, `Aucune vitamine D enregistrée`, `Noch kein Vitamin D erfasst`, `Nessuna Vitamina D registrata`));
  }
}

function pumpHomeEditor(existing) {
  const editing = existing !== undefined && existing !== null;
  const panel = modal('edit');
  const now = clockNow();
  const baseEpoch = editing ? existing.start : now;
  const today = localDateInputValue(now);
  let ml = editing ? existing.ml : pumpMl;
  let place = editing ? (existing.place || 'fridge') : pumpPlace;

  label(panel, 'title center', editing
    ? T(`Edit pumping`, `Editar extração`, `Editar extracción`, `Modifier le tirage`, `Abpumpen bearbeiten`, `Modifica estrazione`)
    : T(`Add pumping`, `Adicionar extração`, `Añadir extracción`, `Ajouter un tirage`, `Abpumpen eintragen`, `Aggiungi estrazione`));

  const places = add(panel, el('div', 'segment'));
  const placeButtons = {};
  const placeOptions = [
    ['fridge', T(`Fridge`, `Frigorífico`, `Nevera`, `Frigo`, `Kühlschrank`, `Frigo`)],
    ['freezer', T(`Freezer`, `Congelador`, `Congelador`, `Congélateur`, `Gefrierfach`, `Freezer`)],
    ['none', T(`Use now`, `Usar já`, `Usar ya`, `Tout de suite`, `Sofort`, `Subito`)],
  ];

  for (const [value, text] of placeOptions) {
    placeButtons[value] = button(places, value === place ? 'on' : '', text, function () {
      clickSound();
      place = value;
      for (const key of Object.keys(placeButtons)) {
        placeButtons[key].classList.toggle('on', key === place);
      }
    });
  }
  label(panel, 'small muted', T(`Amount`, `Quantidade`, `Cantidad`, `Quantité`, `Menge`, `Quantità`));
  mlStepper(panel, ml, function (value) {
    ml = value;
  });

  const grid = add(panel, el('div', 'field-grid'));
  const date = inputField(grid, T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`), 'date', localDateInputValue(baseEpoch), { max: today, class: 'text-input date-input' });
  const time = inputField(grid, T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`), 'time', localTimeInputValue(baseEpoch), { class: 'text-input date-input' });
  const error = label(panel, 'small primary-text center', '');
  const buttons = add(panel, el('div', 'modal-buttons'));

  if (editing) {
    button(buttons, 'accent', wordDelete(), function () {
      moreDelete('pump', existing.id);
      alertClose();
      refresh();
    });
  }
  button(buttons, 'soft', wordCancel(), alertClose);
  button(buttons, 'primary', T(`Save`, `Guardar`, `Guardar`, `Valider`, `Speichern`, `Salva`), function () {
    const start = parseLocalDateTime(date.value, time.value);

    if (start === null) {
      error.textContent = T(`Choose a date and a time.`, `Escolhe a data e a hora.`, `Elige la fecha y la hora.`, `Choisissez la date et l'heure.`, `Wähle Datum und Uhrzeit.`, `Scegli data e ora.`);
      return;
    }
    if (start > clockNow()) {
      error.textContent = T(`The time cannot be in the future.`, `A hora não pode ser no futuro.`, `La hora no puede estar en el futuro.`, `L'heure ne peut pas être dans le futur.`, `Die Uhrzeit darf nicht in der Zukunft liegen.`, `L'ora non può essere nel futuro.`);
      return;
    }
    pumpMl = ml;
    pumpPlace = place;
    const record = {
      start: start,
      ml: ml,
      place: place,
      used: place === 'none' ? 1 : (editing ? (existing.used || 0) : 0),
    };

    if (editing) {
      record.id = existing.id;
    }
    moreSave('pump', record);
    alertClose();
    happySound();
    refresh();
    if (!editing && homeRefs !== null && homeRefs.center.isConnected) {
      heartShower(homeRefs.ringBox, 10);
    }
    toast(T(`Pumping saved: ${ml} ml`, `Extração guardada: ${ml} ml`, `Extracción guardada: ${ml} ml`, `Tirage enregistré : ${ml} ml`, `Abpumpen gespeichert: ${ml} ml`, `Estrazione salvata: ${ml} ml`));
  });
}

// ---- The Bottle button on Home: amount, kind, date and time in one window

function homeBottleCb() {
  clickSound();
  bottleHomeEditor();
}

function bottleHomeEditor(existing) {
  const editing = existing !== undefined && existing !== null;
  const panel = modal('edit');
  const now = clockNow();
  const baseEpoch = editing ? existing.start : now;
  const here = clockSplit(baseEpoch);
  const today = localDateInputValue(now);
  let ml = editing ? existing.ml : bottleMl;
  let kind = editing ? (existing.kind || 'breast') : bottleKind;

  label(panel, 'title center', editing
    ? T(`Edit bottle`, `Editar biberão`, `Editar biberón`, `Modifier le biberon`, `Fläschchen bearbeiten`, `Modifica biberon`)
    : T(`Add a bottle`, `Adicionar biberão`, `Añadir biberón`, `Ajouter un biberon`, `Fläschchen eintragen`, `Aggiungi biberon`));

  const kinds = add(panel, el('div', 'segment'));
  const kindButtons = {};

  for (const [value, text] of [['breast', T(`Breast milk`, `Leite materno`, `Leche materna`, `Lait maternel`, `Muttermilch`, `Latte materno`)], ['formula', T(`Formula`, `Fórmula`, `Fórmula`, `Lait infantile`, `Pre-Nahrung`, `Latte artificiale`)]]) {
    kindButtons[value] = button(kinds, value === kind ? 'on' : '', text, function () {
      clickSound();
      kind = value;
      for (const key of Object.keys(kindButtons)) {
        kindButtons[key].classList.toggle('on', key === kind);
      }
    });
  }
  label(panel, 'small muted', T(`Amount`, `Quantidade`, `Cantidad`, `Quantité`, `Menge`, `Quantità`));
  mlStepper(panel, ml, function (value) {
    ml = value;
  });

  const grid = add(panel, el('div', 'field-grid'));
  const date = inputField(grid, T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`), 'date', localDateInputValue(baseEpoch), { max: today, class: 'text-input date-input' });
  const time = inputField(grid, T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`), 'time', `${pad2(here.hour)}:${pad2(here.minute)}`, { class: 'text-input date-input' });
  const error = label(panel, 'small primary-text center', '');
  const buttons = add(panel, el('div', 'modal-buttons'));

  if (editing) {
    button(buttons, 'accent', wordDelete(), function () {
      moreDelete('bottles', existing.id);
      bottleChanged();
      alertClose();
      refresh();
    });
  }
  button(buttons, 'soft', wordCancel(), alertClose);
  button(buttons, 'primary', T(`Save`, `Guardar`, `Guardar`, `Valider`, `Speichern`, `Salva`), function () {
    const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.value);
    const clock = /^(\d{2}):(\d{2})/.exec(time.value);

    if (!day || !clock) {
      error.textContent = T(`Choose a date and a time.`, `Escolhe a data e a hora.`, `Elige la fecha y la hora.`, `Choisissez la date et l'heure.`, `Wähle Datum und Uhrzeit.`, `Scegli data e ora.`);
      return;
    }

    const start = Math.floor(new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3]), Number(clock[1]), Number(clock[2]), 0).getTime() / 1000);

    if (start > clockNow()) {
      error.textContent = T(`The time cannot be in the future.`, `A hora não pode ser no futuro.`, `La hora no puede estar en el futuro.`, `L'heure ne peut pas être dans le futur.`, `Die Uhrzeit darf nicht in der Zukunft liegen.`, `L'ora non può essere nel futuro.`);
      return;
    }
    bottleMl = ml;
    bottleKind = kind;
    const record = { start: start, ml: ml, kind: kind };

    if (editing) {
      record.id = existing.id;
    }
    moreSave('bottles', record);
    bottleChanged();
    alertClose();
    happySound();
    refresh();
    if (!editing && homeRefs !== null && homeRefs.center.isConnected) {
      heartShower(homeRefs.ringBox, 10);
    }
    toast(T(`Bottle saved: ${ml} ml`, `Biberão guardado: ${ml} ml`, `Biberón guardado: ${ml} ml`, `Biberon enregistré : ${ml} ml`, `Fläschchen gespeichert: ${ml} ml`, `Biberon salvato: ${ml} ml`));
  });
}

// ---- Mood & symptoms (Disposição): colic, reflux, crying, gas, fussy, fever, calm

const MOOD_TAGS = [
  { id: 'colic', kind: 'symptom', hex: '#e67e22', name: [`Colic`, `Cólicas`, `Cólicos`, `Coliques`, `Koliken`, `Coliche`] },
  { id: 'reflux', kind: 'symptom', hex: '#8e6bd6', name: [`Reflux / spit-up`, `Refluxo / bolçar`, `Reflujo / regurgitación`, `Reflux / régurgitation`, `Reflux / Spucken`, `Reflusso / rigurgito`] },
  { id: 'crying', kind: 'symptom', hex: '#e0507f', name: [`Crying`, `Choro`, `Llanto`, `Pleurs`, `Weinen`, `Pianto`] },
  { id: 'gas', kind: 'symptom', hex: '#d4a017', name: [`Gas`, `Gases`, `Gases`, `Gaz`, `Blähungen`, `Aria / gas`] },
  { id: 'irritable', kind: 'symptom', hex: '#d96b43', name: [`Fussy / restless`, `Irritado / agitado`, `Irritado / inquieto`, `Agité / grognon`, `Unruhig / quengelig`, `Irritabile / agitato`] },
  { id: 'fever', kind: 'symptom', hex: '#c0392b', warn: true, name: [`Fever`, `Febre`, `Fiebre`, `Fièvre`, `Fieber`, `Febbre`] },
  { id: 'calm', kind: 'calm', hex: '#46c39a', name: [`Calm / happy`, `Calmo / bem`, `Tranquilo / bien`, `Calme / bien`, `Ruhig / zufrieden`, `Calmo / sereno`] },
];

const MOOD_INTENSITIES = [
  { id: 'mild', hex: '#e6a817', name: [`Mild`, `Ligeiro`, `Leve`, `Léger`, `Leicht`, `Lieve`] },
  { id: 'moderate', hex: '#e67e22', name: [`Moderate`, `Moderado`, `Moderado`, `Modéré`, `Mittel`, `Moderato`] },
  { id: 'intense', hex: '#c0392b', warn: true, name: [`Intense`, `Intenso`, `Intenso`, `Intense`, `Stark`, `Intenso`] },
];

function moodTag(id) {
  return MOOD_TAGS.find(function (tag) {
    return tag.id === id;
  }) || null;
}

function moodTagName(id) {
  const tag = moodTag(id);

  return tag ? tag.name[langCurrent()] : String(id || '');
}

function moodIntensity(id) {
  return MOOD_INTENSITIES.find(function (item) {
    return item.id === id;
  }) || null;
}

function moodIntensityName(id) {
  const item = moodIntensity(id);

  return item ? item.name[langCurrent()] : '';
}

function moodTagsList(record) {
  return Array.isArray(record && record.tags) ? record.tags.filter(function (id) {
    return moodTag(id) !== null;
  }) : [];
}

function moodHasSymptom(tags) {
  return tags.some(function (id) {
    const tag = moodTag(id);

    return tag !== null && tag.kind === 'symptom';
  });
}

function moodIsWarn(record) {
  const tags = moodTagsList(record);

  return record.intensity === 'intense' || tags.indexOf('fever') >= 0;
}

function moodRecordText(record) {
  const tags = moodTagsList(record).map(moodTagName).join(', ');
  const intensity = record.intensity ? moodIntensityName(record.intensity) : '';

  return [tags, intensity].filter(Boolean).join(' · ');
}

function showMood(summary, list) {
  const today = todayNumber();
  const entries = moreList('mood').slice(0, 60);
  const todayEntries = entries.filter(function (record) {
    return clockDayNumber(record.start) === today;
  });

  summaryToday(summary, String(todayEntries.length), todayEntries.length === 1
    ? T(`entry`, `registo`, `registro`, `entrée`, `Eintrag`, `voce`)
    : T(`entries`, `registos`, `registros`, `entrées`, `Einträge`, `voci`));

  const mid = add(summary, el('div', 'summary-mid'));

  if (todayEntries.length === 0) {
    label(mid, 'small muted', T(`No entries today`, `Sem registos hoje`, `Sin registros hoy`, `Aucune entrée aujourd'hui`, `Heute keine Einträge`, `Nessuna voce oggi`));
  } else {
    const counts = {};
    let intenseCount = 0;

    for (const record of todayEntries) {
      if (record.intensity === 'intense') {
        intenseCount++;
      }
      for (const id of moodTagsList(record)) {
        counts[id] = (counts[id] || 0) + 1;
      }
    }

    const parts = MOOD_TAGS.filter(function (tag) {
      return counts[tag.id];
    }).map(function (tag) {
      return `${tag.name[langCurrent()]} ${counts[tag.id]}`;
    });

    label(mid, 'small muted', parts.slice(0, 3).join(' · '));
    if (intenseCount > 0) {
      label(mid, 'small primary-text', `${intenseCount} ${intenseCount === 1 ? T(`intense`, `intenso`, `intenso`, `intense`, `stark`, `intenso`) : T(`intense`, `intensos`, `intensos`, `intenses`, `stark`, `intensi`)}`);
    } else if (parts.length > 3) {
      label(mid, 'small muted', parts.slice(3).join(' · '));
    }
  }
  chart(summary, SERIES_MOOD);

  add(logRow(list, 'add', function () {
    clickSound();
    moodEditor(null);
  }), el('span', 'small', T(`+  Add mood / symptoms`, `+  Adicionar disposição`, `+  Añadir ánimo`, `+  Ajouter humeur`, `+  Befinden eintragen`, `+  Aggiungi umore`)));

  let prevDay = null;

  for (const record of entries) {
    const entryDay = clockDayNumber(record.start);
    const rowClass = prevDay !== null && entryDay !== prevDay ? 'mood-entry day-gap' : 'mood-entry';

    prevDay = entryDay;
    const row = logRow(list, rowClass, function () {
      clickSound();
      moodEditor(record);
    });
    const top = add(row, el('div', 'mood-entry-top'));

    add(top, el('span', '', formatWhen(record.start)));

    const tags = moodTagsList(record);

    if (record.intensity && moodHasSymptom(tags)) {
      const intensityObj = moodIntensity(record.intensity);

      if (intensityObj) {
        add(top, el('span', `mood-badge ${intensityObj.id}`, intensityObj.name[langCurrent()]));
      }
    } else if (tags.indexOf('calm') >= 0) {
      add(top, el('span', 'mood-badge calm', moodTagName('calm')));
    }

    const tagsBox = add(row, el('div', 'small mood-entry-tags'));

    for (const id of tags) {
      const tag = moodTag(id);

      if (!tag) {
        continue;
      }

      const item = add(tagsBox, el('span', 'mood-entry-tag'));
      const dot = add(item, el('span', 'poop-dot' + (tag.warn ? ' warn' : '')));

      dot.style.background = tag.hex;
      add(item, el('span', tag.warn ? 'primary-text' : '', tag.name[langCurrent()]));
    }
    if (record.note) {
      label(row, 'small muted', record.note);
    }
  }
  if (entries.length === 0) {
    emptyState(list, T(`No mood entries yet`, `Ainda sem registos de disposição`, `Aún sin registros de ánimo`, `Aucune entrée d'humeur`, `Noch keine Einträge`, `Ancora nessun registro`));
  }
}

function moodEditor(existing) {
  const editing = existing !== null && existing !== undefined;
  const panel = modal('edit');
  const now = clockNow();
  const today = localDateInputValue(now);
  const baseEpoch = editing ? existing.start : now;
  let selected = editing ? moodTagsList(existing) : [];
  let intensity = editing && existing.intensity ? existing.intensity : 'mild';

  label(panel, 'title center', editing
    ? T(`Edit mood / symptoms`, `Editar disposição`, `Editar ánimo`, `Modifier l'humeur`, `Befinden bearbeiten`, `Modifica umore`)
    : T(`Add mood / symptoms`, `Adicionar disposição`, `Añadir ánimo`, `Ajouter humeur`, `Befinden eintragen`, `Aggiungi umore`));

  label(panel, 'small muted', T(`What did you notice?`, `O que notou?`, `¿Qué notaste?`, `Qu'avez-vous remarqué ?`, `Was wurde bemerkt?`, `Cosa hai notato?`));

  const picker = add(panel, el('div', 'mood-picker'));
  const chipButtons = {};
  let intensityBox = null;

  function syncMoodUi() {
    for (const tag of MOOD_TAGS) {
      chipButtons[tag.id].classList.toggle('on', selected.indexOf(tag.id) >= 0);
    }
    if (intensityBox !== null) {
      intensityBox.hidden = !moodHasSymptom(selected);
    }
  }

  for (const tag of MOOD_TAGS) {
    const chip = button(picker, 'soft mood-chip', undefined, function () {
      clickSound();
      if (tag.id === 'calm') {
        selected = selected.indexOf('calm') >= 0 ? [] : ['calm'];
      } else {
        selected = selected.filter(function (id) {
          return id !== 'calm';
        });
        const at = selected.indexOf(tag.id);

        if (at >= 0) {
          selected.splice(at, 1);
        } else {
          selected.push(tag.id);
        }
      }
      syncMoodUi();
    });
    const dot = add(chip, el('span', 'poop-dot' + (tag.warn ? ' warn' : '')));

    dot.style.background = tag.hex;
    add(chip, el('span', '', tag.name[langCurrent()]));
    chipButtons[tag.id] = chip;
  }

  intensityBox = add(panel, el('div', 'diaper-section'));
  label(intensityBox, 'small muted', T(`Intensity`, `Intensidade`, `Intensidad`, `Intensité`, `Intensität`, `Intensità`));

  const intensityRow = add(intensityBox, el('div', 'segment compact'));
  const intensityButtons = {};

  for (const item of MOOD_INTENSITIES) {
    intensityButtons[item.id] = button(intensityRow, item.id === intensity ? 'on' : '', item.name[langCurrent()], function () {
      clickSound();
      intensity = item.id;
      for (const key of Object.keys(intensityButtons)) {
        intensityButtons[key].classList.toggle('on', key === intensity);
      }
    });
  }
  syncMoodUi();

  const grid = add(panel, el('div', 'field-grid'));
  const date = inputField(grid, T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`), 'date', localDateInputValue(baseEpoch), { max: today, class: 'text-input date-input' });
  const time = inputField(grid, T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`), 'time', localTimeInputValue(baseEpoch), { class: 'text-input date-input' });
  const note = inputField(panel, T(`Notes (optional)`, `Notas (opcional)`, `Notas (opcional)`, `Notes (facultatif)`, `Notizen (optional)`, `Note (opzionale)`), 'text', editing && existing.note ? existing.note : '', {
    maxlength: '160',
    placeholder: T(`e.g. after feeding, massage helped...`, `ex.: após a mamada, massagem ajudou...`, `ej.: tras la toma, masaje ayudó...`, `ex. : après la tétée, massage utile...`, `z. B. nach dem Stillen, Massage half...`, `es.: dopo la poppata, massaggio utile...`),
  });
  const error = label(panel, 'small primary-text center', '');
  const buttons = add(panel, el('div', 'modal-buttons'));

  if (editing) {
    button(buttons, 'accent', wordDelete(), function () {
      moreDelete('mood', existing.id);
      alertClose();
      refresh();
    });
  }
  button(buttons, 'soft', wordCancel(), alertClose);
  button(buttons, 'primary', T(`Save`, `Guardar`, `Guardar`, `Valider`, `Speichern`, `Salva`), function () {
    if (selected.length === 0) {
      error.textContent = T(`Choose at least one option.`, `Escolhe pelo menos uma opção.`, `Elige al menos una opción.`, `Choisissez au moins une option.`, `Wähle mindestens eine Option.`, `Scegli almeno un'opzione.`);
      return;
    }

    const start = parseLocalDateTime(date.value, time.value);

    if (start === null) {
      error.textContent = T(`Choose a date and a time.`, `Escolhe a data e a hora.`, `Elige la fecha y la hora.`, `Choisissez la date et l'heure.`, `Wähle Datum und Uhrzeit.`, `Scegli data e ora.`);
      return;
    }
    if (start > clockNow()) {
      error.textContent = T(`The time cannot be in the future.`, `A hora não pode ser no futuro.`, `La hora no puede estar en el futuro.`, `L'heure ne peut pas être dans le futur.`, `Die Uhrzeit darf nicht in der Zukunft liegen.`, `L'ora non può essere nel futuro.`);
      return;
    }

    const record = { start: start, tags: selected.slice() };
    const trimmed = note.value.trim();

    if (editing) {
      record.id = existing.id;
    }
    if (moodHasSymptom(selected)) {
      record.intensity = intensity;
    }
    if (trimmed) {
      record.note = trimmed;
    }
    moreSave('mood', record);
    alertClose();
    happySound();
    refresh();
    toast(T(`Entry saved`, `Registo guardado`, `Registro guardado`, `Entrée enregistrée`, `Eintrag gespeichert`, `Voce salvata`));
  });
}

// ---- The Diaper and Sleep buttons on Home: full characteristics for pee/poop, and start/end for sleep

const PEE_COLORS = [
  { id: '', hex: '#f4e79c', name: [`Pale / normal`, `Claro / normal`, `Claro / normal`, `Clair / normal`, `Hell / normal`, `Chiaro / normale`] },
  { id: 'dark', hex: '#d9a426', name: [`Dark yellow`, `Amarelo escuro`, `Amarillo oscuro`, `Jaune foncé`, `Dunkelgelb`, `Giallo scuro`] },
  { id: 'pink', hex: '#e8938b', warn: 'always', name: [`Pink / orange`, `Rosado / alaranjado`, `Rosado / naranja`, `Rosé / orange`, `Rosa / orange`, `Rosa / arancione`] },
  { id: 'red', hex: '#c0392b', warn: 'always', name: [`Red`, `Vermelho`, `Rojo`, `Rouge`, `Rot`, `Rosso`] },
];

function peeColor(id) {
  return PEE_COLORS.find(function (color) {
    return color.id === (id || '');
  }) || PEE_COLORS[0];
}

function peeColorName(id) {
  return peeColor(id).name[langCurrent()];
}

function peeAmountOptions() {
  return [
    ['light', T(`Light`, `Pouco`, `Poco`, `Peu`, `Wenig`, `Poco`)],
    ['normal', T(`Normal`, `Normal`, `Normal`, `Normal`, `Normal`, `Normale`)],
    ['heavy', T(`Heavy`, `Muito`, `Mucho`, `Beaucoup`, `Viel`, `Tanto`)],
  ];
}

function poopTextureOptions() {
  return [
    ['liquid', T(`Liquid`, `Líquido`, `Líquido`, `Liquide`, `Flüssig`, `Liquido`)],
    ['soft', T(`Soft`, `Pastoso`, `Pastoso`, `Mou`, `Weich`, `Morbido`)],
    ['firm', T(`Firm`, `Firme`, `Firme`, `Ferme`, `Fest`, `Solido`)],
    ['hard', T(`Hard`, `Duro`, `Duro`, `Dur`, `Hart`, `Duro`)],
  ];
}

function poopAmountOptions() {
  return [
    ['small', T(`Small`, `Pouco`, `Poco`, `Peu`, `Wenig`, `Poco`)],
    ['normal', T(`Normal`, `Normal`, `Normal`, `Normal`, `Normal`, `Normale`)],
    ['large', T(`Large`, `Muito`, `Mucho`, `Beaucoup`, `Viel`, `Tanto`)],
  ];
}

function optionLabel(options, value) {
  const found = options.find(function (item) {
    return item[0] === value;
  });

  return found ? found[1] : '';
}

function localDateInputValue(epoch) {
  const parts = clockSplit(epoch);

  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

function localTimeInputValue(epoch) {
  const parts = clockSplit(epoch);

  return `${pad2(parts.hour)}:${pad2(parts.minute)}`;
}

function parseLocalDateTime(dateValue, timeValue) {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateValue || '');
  const clock = /^(\d{2}):(\d{2})/.exec(timeValue || '');

  if (!day || !clock) {
    return null;
  }
  return Math.floor(new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3]), Number(clock[1]), Number(clock[2]), 0).getTime() / 1000);
}

// Keeps the calendar-day counters (and poop colour) in sync with detailed diaper entries
function diaperAdjustDay(record, delta) {
  const day = storeDay(clockDayNumber(record.start));
  const now = Date.now();

  if (record.wet) {
    day.wet = clamp(day.wet + delta, 0, 99);
    day.mt.wet = now;
  }
  if (record.dirty) {
    day.dirty = clamp(day.dirty + delta, 0, 99);
    day.mt.dirty = now;
    if (delta > 0) {
      day.poop = record.poopColor || '';
      day.mt.poop = now;
    } else if (day.dirty === 0) {
      day.poop = '';
      day.mt.poop = now;
    }
  }
}

function homeDiaperCb() {
  clickSound();
  diaperHomeEditor(null);
}

function diaperHomeEditor(existing) {
  const editing = existing !== null && existing !== undefined;
  const panel = modal('edit');
  const now = clockNow();
  const today = localDateInputValue(now);
  const baseEpoch = editing ? existing.start : now;

  let kind = editing ? (existing.wet && existing.dirty ? 'both' : (existing.dirty ? 'dirty' : 'wet')) : 'both';
  let peeAmount = editing && existing.peeAmount ? existing.peeAmount : 'normal';
  let peeColorId = editing && existing.peeColor !== undefined ? existing.peeColor : '';
  let poopColorId = editing && existing.poopColor !== undefined ? existing.poopColor : '';
  let poopTexture = editing && existing.poopTexture ? existing.poopTexture : 'soft';
  let poopAmount = editing && existing.poopAmount ? existing.poopAmount : 'normal';

  label(panel, 'title center', editing
    ? T(`Edit diaper`, `Editar fralda`, `Editar pañal`, `Modifier la couche`, `Windel bearbeiten`, `Modifica pannolino`)
    : T(`Add a diaper`, `Adicionar fralda`, `Añadir pañal`, `Ajouter une couche`, `Windel eintragen`, `Aggiungi pannolino`));

  // Helper for a local segment group inside the modal
  function segmentPicker(parent, options, initial, compact, onChange) {
    const row = add(parent, el('div', 'segment' + (compact ? ' compact' : '')));
    const buttons = {};
    let current = initial;

    for (const [value, text] of options) {
      buttons[value] = button(row, value === current ? 'on' : '', text, function () {
        clickSound();
        current = value;
        for (const key of Object.keys(buttons)) {
          buttons[key].classList.toggle('on', key === current);
        }
        onChange(current);
      });
    }
    return row;
  }

  let peeBox = null;
  let poopBox = null;

  function syncSections() {
    if (peeBox !== null) {
      peeBox.hidden = kind === 'dirty';
    }
    if (poopBox !== null) {
      poopBox.hidden = kind === 'wet';
    }
  }

  segmentPicker(panel, [
    ['wet', T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`)],
    ['dirty', T(`Poop`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`)],
    ['both', T(`Both`, `Ambos`, `Ambos`, `Les deux`, `Beides`, `Entrambi`)],
  ], kind, false, function (value) {
    kind = value;
    syncSections();
  });

  // ---- Pee (Xixi) characteristics
  peeBox = add(panel, el('div', 'diaper-section'));

  const peeHead = add(peeBox, el('div', 'diaper-section-head'));

  image(peeHead, 'art_drop');
  add(peeHead, el('span', 'body', T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`)));
  label(peeBox, 'small muted', T(`Amount`, `Quantidade`, `Cantidad`, `Quantité`, `Menge`, `Quantità`));
  segmentPicker(peeBox, peeAmountOptions(), peeAmount, true, function (value) {
    peeAmount = value;
  });
  label(peeBox, 'small muted', T(`Colour`, `Cor`, `Color`, `Couleur`, `Farbe`, `Colore`));

  const peeSwatches = add(peeBox, el('div', 'diaper-swatches'));
  const peeColorText = label(peeBox, 'small muted diaper-color-note', '');

  function paintPeeColor() {
    for (const node of peeSwatches.children) {
      node.classList.toggle('on', node.dataset.id === (peeColorId || ''));
    }
    peeColorText.textContent = peeColorName(peeColorId);
    peeColorText.classList.toggle('primary-text', Boolean(peeColor(peeColorId).warn));
  }

  for (const color of PEE_COLORS) {
    const swatch = add(peeSwatches, el('button', 'poop-swatch'));

    swatch.type = 'button';
    swatch.dataset.id = color.id;
    swatch.style.background = color.hex;
    swatch.setAttribute('aria-label', color.name[langCurrent()]);
    swatch.addEventListener('click', function () {
      clickSound();
      peeColorId = color.id;
      paintPeeColor();
    });
  }
  paintPeeColor();

  // ---- Poop (Cocó) characteristics
  poopBox = add(panel, el('div', 'diaper-section'));

  const poopHead = add(poopBox, el('div', 'diaper-section-head'));

  image(poopHead, 'art_poop');
  add(poopHead, el('span', 'body', T(`Poop`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`)));
  label(poopBox, 'small muted', T(`Colour`, `Cor`, `Color`, `Couleur`, `Farbe`, `Colore`));

  const poopSwatches = add(poopBox, el('div', 'diaper-swatches'));
  const poopColorText = label(poopBox, 'small muted diaper-color-note', '');

  function paintPoopColor() {
    for (const node of poopSwatches.children) {
      node.classList.toggle('on', node.dataset.id === (poopColorId || ''));
    }
    poopColorText.textContent = poopColorName(poopColorId);
    poopColorText.classList.toggle('primary-text', poopWarn(poopColorId, clockDayNumber(baseEpoch)));
  }

  for (const color of POOP_COLORS) {
    const swatch = add(poopSwatches, el('button', 'poop-swatch'));

    swatch.type = 'button';
    swatch.dataset.id = color.id;
    swatch.style.background = color.hex;
    swatch.setAttribute('aria-label', color.name[langCurrent()]);
    swatch.addEventListener('click', function () {
      clickSound();
      poopColorId = color.id;
      paintPoopColor();
    });
  }
  paintPoopColor();

  label(poopBox, 'small muted', T(`Consistency`, `Consistência`, `Consistencia`, `Consistance`, `Konsistenz`, `Consistenza`));
  segmentPicker(poopBox, poopTextureOptions(), poopTexture, true, function (value) {
    poopTexture = value;
  });
  label(poopBox, 'small muted', T(`Amount`, `Quantidade`, `Cantidad`, `Quantité`, `Menge`, `Quantità`));
  segmentPicker(poopBox, poopAmountOptions(), poopAmount, true, function (value) {
    poopAmount = value;
  });

  syncSections();

  // ---- Date, time and optional note
  const grid = add(panel, el('div', 'field-grid'));
  const date = inputField(grid, T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`), 'date', localDateInputValue(baseEpoch), { max: today, class: 'text-input date-input' });
  const time = inputField(grid, T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`), 'time', localTimeInputValue(baseEpoch), { class: 'text-input date-input' });
  const note = inputField(panel, T(`Notes (optional)`, `Notas (opcional)`, `Notas (opcional)`, `Notes (facultatif)`, `Notizen (optional)`, `Note (opzionale)`), 'text', editing && existing.note ? existing.note : '', {
    maxlength: '120',
    placeholder: T(`e.g. leak, mucus, rash...`, `ex.: fuga, muco, assadura...`, `ej.: fuga, moco, irritación...`, `ex. : fuite, mucus, rougeur...`, `z. B. ausgelaufen, Schleim...`, `es.: perdita, muco, arrossamento...`),
  });
  const error = label(panel, 'small primary-text center', '');
  const buttons = add(panel, el('div', 'modal-buttons'));

  if (editing) {
    button(buttons, 'accent', wordDelete(), function () {
      diaperAdjustDay(existing, -1);
      moreDelete('diapers', existing.id);
      alertClose();
      refresh();
    });
  }
  button(buttons, 'soft', wordCancel(), alertClose);
  button(buttons, 'primary', T(`Save`, `Guardar`, `Guardar`, `Valider`, `Speichern`, `Salva`), function () {
    const start = parseLocalDateTime(date.value, time.value);

    if (start === null) {
      error.textContent = T(`Choose a date and a time.`, `Escolhe a data e a hora.`, `Elige la fecha y la hora.`, `Choisissez la date et l'heure.`, `Wähle Datum und Uhrzeit.`, `Scegli data e ora.`);
      return;
    }
    if (start > clockNow()) {
      error.textContent = T(`The time cannot be in the future.`, `A hora não pode ser no futuro.`, `La hora no puede estar en el futuro.`, `L'heure ne peut pas être dans le futur.`, `Die Uhrzeit darf nicht in der Zukunft liegen.`, `L'ora non può essere nel futuro.`);
      return;
    }

    const wet = kind === 'wet' || kind === 'both' ? 1 : 0;
    const dirty = kind === 'dirty' || kind === 'both' ? 1 : 0;
    const trimmed = note.value.trim();
    const record = { start: start, wet: wet, dirty: dirty };

    if (editing) {
      record.id = existing.id;
    }
    if (wet) {
      record.peeAmount = peeAmount;
      record.peeColor = peeColorId;
    }
    if (dirty) {
      record.poopColor = poopColorId;
      record.poopTexture = poopTexture;
      record.poopAmount = poopAmount;
    }
    if (trimmed) {
      record.note = trimmed;
    }

    if (editing) {
      diaperAdjustDay(existing, -1);
    }
    diaperAdjustDay(record, 1);
    moreSave('diapers', record);
    if (start > markGet('diaper_at', 0)) {
      markSet('diaper_at', start);
    }
    alertClose();
    happySound();
    refresh();
    if (homeRefs !== null && homeRefs.center.isConnected) {
      heartShower(homeRefs.ringBox, 10);
    }
    toast(T(`Diaper saved`, `Fralda guardada`, `Pañal guardado`, `Couche enregistrée`, `Windel gespeichert`, `Pannolino salvato`));
  });
}

function homeSleepLogCb() {
  clickSound();
  sleepHomeEditor();
}

function sleepHomeEditor(existing, index) {
  const editing = existing !== undefined && existing !== null;
  const panel = modal('edit');
  const now = clockNow();
  const today = localDateInputValue(now);
  const defaultStart = editing ? existing.start : (state.nap_start !== 0 && state.nap_start < now ? state.nap_start : now - 3600);
  const defaultEnd = editing ? (existing.start + existing.seconds) : now;

  label(panel, 'title center', editing
    ? T(`Edit sleep`, `Editar sono`, `Editar sueño`, `Modifier le sommeil`, `Schlaf bearbeiten`, `Modifica sonno`)
    : T(`Add sleep`, `Adicionar sono`, `Añadir sueño`, `Ajouter un sommeil`, `Schlaf eintragen`, `Aggiungi sonno`));

  const startBox = add(panel, el('div', 'sleep-group'));

  label(startBox, 'body', T(`Start`, `Início`, `Inicio`, `Début`, `Beginn`, `Inizio`));

  const startGrid = add(startBox, el('div', 'field-grid'));
  const startDate = inputField(startGrid, T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`), 'date', localDateInputValue(defaultStart), { max: today, class: 'text-input date-input' });
  const startTime = inputField(startGrid, T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`), 'time', localTimeInputValue(defaultStart), { class: 'text-input date-input' });

  const endBox = add(panel, el('div', 'sleep-group'));

  label(endBox, 'body', T(`End`, `Fim`, `Fin`, `Fin`, `Ende`, `Fine`));

  const endGrid = add(endBox, el('div', 'field-grid'));
  const endDate = inputField(endGrid, T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`), 'date', localDateInputValue(defaultEnd), { max: today, class: 'text-input date-input' });
  const endTime = inputField(endGrid, T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`), 'time', localTimeInputValue(defaultEnd), { class: 'text-input date-input' });

  const durationLabel = label(panel, 'small primary-text sleep-duration', '');
  const error = label(panel, 'small primary-text center', '');

  function updateDuration() {
    const start = parseLocalDateTime(startDate.value, startTime.value);
    const end = parseLocalDateTime(endDate.value, endTime.value);

    error.textContent = '';
    if (start !== null && end !== null && end > start) {
      const dur = clockFormatDuration(end - start);

      durationLabel.textContent = T(`Duration: ${dur}`, `Duração: ${dur}`, `Duración: ${dur}`, `Durée : ${dur}`, `Dauer: ${dur}`, `Durata: ${dur}`);
    } else {
      durationLabel.textContent = T(`Duration: --`, `Duração: --`, `Duración: --`, `Durée : --`, `Dauer: --`, `Durata: --`);
    }
  }

  for (const field of [startDate, startTime, endDate, endTime]) {
    field.addEventListener('input', updateDuration);
    field.addEventListener('change', updateDuration);
  }
  updateDuration();

  const buttons = add(panel, el('div', 'modal-buttons'));

  if (editing) {
    button(buttons, 'accent', wordDelete(), function () {
      storeDeleteNap(index);
      alertClose();
      refresh();
    });
  }
  button(buttons, 'soft', wordCancel(), alertClose);
  button(buttons, 'primary', T(`Save`, `Guardar`, `Guardar`, `Valider`, `Speichern`, `Salva`), function () {
    const start = parseLocalDateTime(startDate.value, startTime.value);
    const end = parseLocalDateTime(endDate.value, endTime.value);

    if (start === null || end === null) {
      error.textContent = T(`Choose start and end date and time.`, `Escolhe a data e a hora de início e fim.`, `Elige la fecha y la hora de inicio y fin.`, `Choisissez les dates et heures de début et de fin.`, `Wähle Start- und Endzeit.`, `Scegli data e ora di inizio e fine.`);
      return;
    }
    if (end > clockNow()) {
      error.textContent = T(`End time cannot be in the future.`, `A hora de fim não pode ser no futuro.`, `La hora de fin no puede estar en el futuro.`, `L'heure de fin ne peut pas être dans le futur.`, `Die Endzeit darf nicht in der Zukunft liegen.`, `L'ora di fine non può essere nel futuro.`);
      return;
    }
    if (end <= start) {
      error.textContent = T(`End must be after start.`, `O fim tem de ser depois do início.`, `El fin debe ser después del inicio.`, `La fin doit être après le début.`, `Das Ende muss nach dem Beginn liegen.`, `La fine deve essere dopo l'inizio.`);
      return;
    }

    const seconds = end - start;

    if (seconds < APP_MIN_NAP_S) {
      error.textContent = T(`Sleep must be at least 1 minute.`, `O sono tem de durar pelo menos 1 minuto.`, `El sueño debe durar al menos 1 minuto.`, `Le sommeil doit durer au moins 1 minute.`, `Der Schlaf muss mindestens 1 Minute dauern.`, `Il sonno deve durare almeno 1 minuto.`);
      return;
    }

    if (editing) {
      storeUpdateNap(index, { id: existing.id, start: start, seconds: seconds });
    } else {
      if (state.nap_start !== 0 && Math.abs(start - state.nap_start) < 60) {
        state.nap_start = 0;
        state.nap_mt = Date.now();
      }
      storeInsertNap({ start: start, seconds: seconds });
    }
    alertClose();
    happySound();
    refresh();
    if (!editing && homeRefs !== null && homeRefs.center.isConnected) {
      heartShower(homeRefs.ringBox, 10);
    }

    const dur = clockFormatDuration(seconds);

    toast(T(`Sleep saved: ${dur}`, `Sono guardado: ${dur}`, `Sueño guardado: ${dur}`, `Sommeil enregistré : ${dur}`, `Schlaf gespeichert: ${dur}`, `Sonno salvato: ${dur}`));
  });
}

function pumpShow(root) {
  const box = card(root, 'page-card', 40);

  mlStepper(box, pumpMl, function (value) {
    pumpMl = value;
  });
  choiceRow(box, [['fridge', T(`Fridge`, `Frigorífico`, `Nevera`, `Frigo`, `Kühlschrank`, `Frigo`)], ['freezer', T(`Freezer`, `Congelador`, `Congelador`, `Congélateur`, `Gefrierfach`, `Freezer`)], ['none', T(`Use now`, `Usar já`, `Usar ya`, `Tout de suite`, `Sofort`, `Subito`)]], pumpPlace, function (value) {
    pumpPlace = value;
  });
  button(box, 'primary', T(`Log pumping`, `Registar extração`, `Anotar extracción`, `Noter le tirage`, `Abpumpen eintragen`, `Segna estrazione`), function (event) {
    moreSave('pump', { start: clockNow(), ml: pumpMl, place: pumpPlace, used: pumpPlace === 'none' ? 1 : 0 });
    happySound();
    burst(event.currentTarget, 'art_drop');
    setTimeout(refresh, 400);
  });

  const rows = pop(add(root, el('div', 'log-list')), 60);

  for (const record of moreList('pump').slice(0, 40)) {
    const row = logRow(rows, '', function () {
      confirmDelete(`${shortDate(record.start)} ${timeOf(record.start)} · ${record.ml} ml`, function () {
        moreDelete('pump', record.id);
      });
    });

    add(row, el('span', '', `${dayName(clockDayNumber(record.start))} ${timeOf(record.start)}`));
    add(row, el('span', 'small muted', placeName(record.place)));
    add(row, el('span', 'total', `${record.ml} ml`));
  }
}

function placeName(place) {
  if (place === 'freezer') {
    return T(`Freezer`, `Congelador`, `Congelador`, `Congélateur`, `Gefrierfach`, `Freezer`);
  }
  if (place === 'fridge') {
    return T(`Fridge`, `Frigorífico`, `Nevera`, `Frigo`, `Kühlschrank`, `Frigo`);
  }
  return T(`Used`, `Usado`, `Usado`, `Utilisé`, `Verbraucht`, `Usato`);
}

function stockList() {
  return moreList('pump').filter(function (record) {
    return !record.used && (record.place === 'fridge' || record.place === 'freezer');
  }).sort(function (a, b) {
    return a.start - b.start;
  });
}

function stockShow(root) {
  const stock = stockList();
  const total = stock.reduce(function (sum, record) {
    return sum + record.ml;
  }, 0);
  const box = card(root, 'page-card', 40);

  label(box, 'large primary-text center', `${total} ml`);
  label(box, 'small muted center', T(`Use the oldest first. Fridge: up to ${FRIDGE_DAYS} days. Freezer: up to 6 months.`, `Usa primeiro o mais antigo. Frigorífico: até ${FRIDGE_DAYS} dias. Congelador: até 6 meses.`, `Usa primero la más antigua. Nevera: hasta ${FRIDGE_DAYS} días. Congelador: hasta 6 meses.`, `Utilisez d'abord le plus ancien. Frigo : ${FRIDGE_DAYS} jours max. Congélateur : 6 mois max.`, `Das Älteste zuerst. Kühlschrank: bis ${FRIDGE_DAYS} Tage. Gefrierfach: bis 6 Monate.`, `Usa prima il più vecchio. Frigo: fino a ${FRIDGE_DAYS} giorni. Freezer: fino a 6 mesi.`));

  const rows = pop(add(root, el('div', 'log-list')), 60);

  for (const record of stock) {
    const ageDays = todayNumber() - clockDayNumber(record.start);
    const limit = record.place === 'freezer' ? FREEZER_DAYS : FRIDGE_DAYS;
    const row = logRow(rows, 'stock-row', null);
    const text = add(row, el('span', ''));

    add(text, el('div', '', `${shortDate(record.start)} · ${record.ml} ml`));
    add(text, el('div', 'small ' + (ageDays > limit ? 'old' : 'muted'), `${placeName(record.place)} · ${ageDays > limit ? T(`too old`, `fora de prazo`, `caducada`, `trop ancien`, `zu alt`, `scaduto`) : T(`${limit - ageDays} days left`, `faltam ${limit - ageDays} dias`, `quedan ${limit - ageDays} días`, `encore ${limit - ageDays} jours`, `noch ${limit - ageDays} Tage`, `ancora ${limit - ageDays} giorni`)}`));
    button(row, 'soft small-btn', T(`Use`, `Usar`, `Usar`, `Utiliser`, `Nutzen`, `Usa`), function () {
      moreSave('pump', Object.assign({}, record, { used: 1 }));
      moreSave('bottles', { start: clockNow(), ml: record.ml, kind: 'breast' });
      bottleChanged();
      happySound();
      toast(T(`Bottle of ${record.ml} ml logged`, `Biberão de ${record.ml} ml registado`, `Biberón de ${record.ml} ml anotado`, `Biberon de ${record.ml} ml noté`, `Fläschchen mit ${record.ml} ml eingetragen`, `Biberon da ${record.ml} ml segnato`));
      refresh();
    });
    button(row, 'soft small-btn', '✕', function () {
      confirmDelete(`${shortDate(record.start)} · ${record.ml} ml`, function () {
        moreSave('pump', Object.assign({}, record, { used: 1 }));
      });
    });
  }
  if (stock.length === 0) {
    emptyState(rows, T(`No milk stored`, `Sem leite guardado`, `Sin leche guardada`, `Pas de lait stocké`, `Keine Milch gelagert`, `Nessun latte conservato`));
  }
}

function milkShow(root) {
  if (milkTab !== 'stock') {
    milkTab = 'pump';
  }
  choiceRow(root, [['pump', T(`Pumping`, `Extração`, `Extracción`, `Tirage`, `Abpumpen`, `Estrazione`)], ['stock', `${T(`Stock`, `Stock`, `Reserva`, `Réserve`, `Vorrat`, `Scorta`)} (${stockList().length})`]], milkTab, function (value) {
    milkTab = value;
  });
  if (milkTab === 'stock') {
    stockShow(root);
  } else {
    pumpShow(root);
  }
}

pageRegister('milk', {
  icon: 'art_glass',
  title: function () {
    return T(`Pumping and stock`, `Extração e stock`, `Extracción y reserva`, `Tirage et réserve`, `Abpumpen und Vorrat`, `Estrazione e scorta`);
  },
  note: function () {
    const total = stockList().reduce(function (sum, record) {
      return sum + record.ml;
    }, 0);

    return T(`Stock: ${total} ml`, `Stock: ${total} ml`, `Reserva: ${total} ml`, `Réserve : ${total} ml`, `Vorrat: ${total} ml`, `Scorta: ${total} ml`);
  },
  show: milkShow,
});

// ---------------------------------------------------------------- Diary of first times, with a photo

// The small copy in the record (the list, the PDFs, servers without files)
const PHOTO_SIZE = 480;
const PHOTO_QUALITY = 0.72;
const PHOTOS_MAX_CHARS = 1200000;
// The photo itself goes to the server as a file, as the phone took it (up to the servers' limit)
const PHOTO_FILE_MAX = 20000000;
const PHOTO_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

function diaryPresets() {
  return [
    T(`😊 First smile`, `😊 Primeiro sorriso`, `😊 Primera sonrisa`, `😊 Premier sourire`, `😊 Erstes Lächeln`, `😊 Primo sorriso`),
    T(`😂 First laugh`, `😂 Primeira gargalhada`, `😂 Primera carcajada`, `😂 Premier éclat de rire`, `😂 Erstes Lachen`, `😂 Prima risata`),
    T(`💪 Holds the head`, `💪 Segura a cabeça`, `💪 Sostiene la cabeza`, `💪 Tient sa tête`, `💪 Hält den Kopf`, `💪 Tiene la testa`),
    T(`🔄 Rolled over`, `🔄 Rebolou`, `🔄 Se dio la vuelta`, `🔄 S'est retourné`, `🔄 Umgedreht`, `🔄 Si è girato`),
    T(`🦷 First tooth`, `🦷 Primeiro dente`, `🦷 Primer diente`, `🦷 Première dent`, `🦷 Erster Zahn`, `🦷 Primo dentino`),
    T(`🪑 Sits up`, `🪑 Senta-se sozinho`, `🪑 Se sienta solo`, `🪑 S'assoit seul`, `🪑 Sitzt allein`, `🪑 Sta seduto`),
    T(`🥣 First solid food`, `🥣 Primeira papa`, `🥣 Primera papilla`, `🥣 Première purée`, `🥣 Erster Brei`, `🥣 Prima pappa`),
    T(`🐣 Crawls`, `🐣 Gatinhou`, `🐣 Gatea`, `🐣 Marche à quatre pattes`, `🐣 Krabbelt`, `🐣 Gattona`),
    T(`💬 First word`, `💬 Primeira palavra`, `💬 Primera palabra`, `💬 Premier mot`, `💬 Erstes Wort`, `💬 Prima parola`),
    T(`👣 First steps`, `👣 Primeiros passos`, `👣 Primeros pasos`, `👣 Premiers pas`, `👣 Erste Schritte`, `👣 Primi passi`),
    T(`🛁 First bath`, `🛁 Primeiro banho`, `🛁 Primer baño`, `🛁 Premier bain`, `🛁 Erstes Bad`, `🛁 Primo bagnetto`),
    T(`🌙 Slept all night`, `🌙 Dormiu a noite toda`, `🌙 Durmió toda la noche`, `🌙 Première nuit complète`, `🌙 Durchgeschlafen`, `🌙 Dormito tutta la notte`),
    T(`✈️ First outing`, `✈️ Primeiro passeio`, `✈️ Primer paseo`, `✈️ Première sortie`, `✈️ Erster Ausflug`, `✈️ Prima uscita`),
    T(`🎂 Monthly milestone`, `🎂 Mesversário`, `🎂 Cumplemés`, `🎂 Moisiversaire`, `🎂 Monatstag`, `🎂 Mesiversario`),
  ];
}

// Photos of every baby (twins share the account's 1 MB on the server)
function photosChars(except) {
  const count = function (list) {
    return (list || []).reduce(function (sum, record) {
      return sum + (record.id !== except && record.photo ? record.photo.length : 0);
    }, 0);
  };
  let total = count(moreList('diary'));

  for (const id of Object.keys(babies.data)) {
    const blob = babies.data[id];

    total += blob && blob.more ? count(blob.more.diary) : 0;
  }
  return total;
}

// A picture drawn again at most `side` pixels: a data URL, or a Blob with `asBlob`
function photoDraw(file, side, quality, asBlob) {
  return new Promise(function (resolve, reject) {
    const url = URL.createObjectURL(file);
    const img = new Image();

    img.onload = function () {
      const scale = Math.min(1, side / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');

      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      if (!asBlob) {
        resolve(canvas.toDataURL('image/jpeg', quality));
        return;
      }
      canvas.toBlob(function (blob) {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('image'));
        }
      }, 'image/jpeg', quality);
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      reject(new Error('image'));
    };
    img.src = url;
  });
}

// The small copy kept in the record
function photoRead(file) {
  return photoDraw(file, PHOTO_SIZE, PHOTO_QUALITY, false);
}

// The photo to keep: the phone's own file when it is a JPEG / PNG / WebP within the limit,
// otherwise (HEIC, too big) a sharp JPEG as large as fits
function photoOriginalOf(file, limit) {
  const max = limit || PHOTO_FILE_MAX;

  if (PHOTO_TYPES[file.type] && file.size > 0 && file.size <= max) {
    return Promise.resolve(file.slice(0, file.size, file.type));
  }

  const tries = [[4096, 0.92], [3072, 0.88], [2048, 0.85], [1600, 0.8], [1200, 0.75]];

  return tries.reduce(function (chain, step) {
    return chain.then(function (found) {
      return found || photoDraw(file, step[0], step[1], true).then(function (blob) {
        return blob.size <= max ? blob : null;
      });
    });
  }, Promise.resolve(null)).then(function (blob) {
    if (!blob) {
      throw new Error('image');
    }
    return blob;
  });
}

let diaryFilter = 'all';
let diaryQuery = '';

function diaryAgeText(epoch) {
  const born = babyBornDay();
  const when = clockDayNumber(epoch);
  const diffDays = Math.max(0, when - born);

  if (diffDays === 0) {
    return T(`Day of birth`, `Dia do nascimento`, `Día de nacimiento`, `Jour de naissance`, `Geburtstag`, `Giorno della nascita`);
  }
  const months = Math.floor(diffDays / 30.4375);

  if (months <= 0) {
    return `${diffDays} ${wordDay(diffDays)}`;
  }
  return ageWords(months);
}

function diaryEditor(record) {
  const panel = modal('edit');
  const editing = record !== null;
  let photo = editing ? record.photo || '' : '';
  // The photo as taken (a Blob), only when a new one was chosen
  let original = null;

  label(panel, 'title center', editing ? T(`Edit moment`, `Editar momento`, `Editar momento`, `Modifier le moment`, `Moment bearbeiten`, `Modifica momento`) : T(`New moment`, `Novo momento`, `Nuevo momento`, `Nouveau moment`, `Neuer Moment`, `Nuovo momento`));

  const chips = add(panel, el('div', 'chips-wrap'));
  const title = inputField(panel, T(`What happened?`, `O que aconteceu?`, `¿Qué pasó?`, `Que s'est-il passé ?`, `Was ist passiert?`, `Cosa è successo?`), 'text', editing ? record.title : '', { maxlength: '60' });

  for (const preset of diaryPresets()) {
    button(chips, 'soft', preset, function () {
      clickSound();
      title.value = preset;
    });
  }

  const date = inputField(panel, T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`), 'date', editing ? isoDay(clockDayNumber(record.start)) : isoDay(todayNumber()), { max: isoDay(todayNumber()), class: 'text-input date-input' });
  const note = inputField(panel, T(`Tell the story`, `Conta a história`, `Cuenta la historia`, `Racontez ce moment`, `Erzähl die Geschichte`, `Racconta il momento`), 'textarea', editing ? record.note || '' : '', { maxlength: '400' });
  const preview = add(panel, el('img', 'photo-preview'));
  const file = add(panel, el('input'));
  const error = label(panel, 'small primary-text center', '');
  const photoRow = add(panel, el('div', 'diary-photo-actions'));
  const pickBtn = button(photoRow, 'soft', '', function () {
    file.click();
  });
  const clearBtn = button(photoRow, 'soft', T(`Remove photo`, `Remover foto`, `Quitar foto`, `Retirer la photo`, `Foto entfernen`, `Rimuovi foto`), function () {
    clickSound();
    photo = '';
    original = null;
    file.value = '';
    syncPhotoUi();
  });

  function syncPhotoUi() {
    preview.hidden = !photo;
    preview.src = photo || '';
    clearBtn.hidden = !photo;
    pickBtn.textContent = photo
      ? T(`Change photo`, `Mudar fotografia`, `Cambiar foto`, `Changer la photo`, `Foto ändern`, `Cambia foto`)
      : T(`Add photo`, `Adicionar fotografia`, `Añadir foto`, `Ajouter une photo`, `Foto hinzufügen`, `Aggiungi foto`);
  }

  preview.alt = '';
  file.type = 'file';
  file.accept = 'image/*';
  file.hidden = true;
  file.addEventListener('change', function () {
    if (!file.files || !file.files[0]) {
      return;
    }
    const picked = file.files[0];

    error.textContent = '';
    Promise.all([photoRead(picked), photoOriginalOf(picked)]).then(function (both) {
      const data = both[0];

      if (photosChars(editing ? record.id : '') + data.length > PHOTOS_MAX_CHARS) {
        error.textContent = T(`Too many photos: delete an old one first.`, `Demasiadas fotos: apaga uma antiga primeiro.`, `Demasiadas fotos: borra una antigua primero.`, `Trop de photos : supprimez-en une ancienne.`, `Zu viele Fotos: lösche zuerst ein altes.`, `Troppe foto: eliminane prima una vecchia.`);
        return;
      }
      photo = data;
      original = both[1];
      syncPhotoUi();
    }, function () {
      error.textContent = T(`Could not read that picture.`, `Não consegui ler essa imagem.`, `No pude leer esa imagen.`, `Image illisible.`, `Bild nicht lesbar.`, `Immagine non leggibile.`);
    });
  });
  syncPhotoUi();

  const buttons = add(panel, el('div', 'modal-buttons'));

  if (editing) {
    button(buttons, 'accent', wordDelete(), function () {
      photoForget(record);
      moreDelete('diary', record.id);
      alertDismiss();
      refresh();
    });
  }
  button(buttons, 'soft', wordCancel(), alertClose);
  button(buttons, 'primary', T(`Save`, `Guardar`, `Guardar`, `Valider`, `Speichern`, `Salva`), function () {
    const start = noonOf(date.value);

    if (!title.value.trim() || !start) {
      error.textContent = T(`Write what happened.`, `Escreve o que aconteceu.`, `Escribe qué pasó.`, `Écrivez ce qui s'est passé.`, `Schreib, was passiert ist.`, `Scrivi cosa è successo.`);
      return;
    }
    const id = editing ? record.id : newId();
    // A new or changed picture gets a new file name, so the other phones fetch it again
    const changed = photo !== (editing ? record.photo || '' : '');
    const photoFile = !photo ? '' : changed ? photoNewName(id, original ? PHOTO_TYPES[original.type] || 'jpg' : 'jpg') : photoName(record);
    const full = !photo ? 0 : changed ? (original ? 1 : 0) : record.photo_full || 0;

    if (editing && changed) {
      photoForget(record);
    }
    if (changed && original) {
      // Kept on this phone until it is on the server (and after, for the full view offline)
      photoStorePut(photoFile, original).catch(noop);
    }
    moreSave('diary', { id: id, start: start, title: title.value.trim().slice(0, 60), note: note.value.trim().slice(0, 400), photo: photo, photo_file: photoFile, photo_full: full });
    alertDismiss();
    happySound();
    refresh();
    confettiPop(screenEl.querySelector('.diary-card') || screenEl, 30);
  });
}

function diaryShow(root) {
  const list = moreList('diary');
  const photosCount = list.filter(function (item) {
    return Boolean(item.photo);
  }).length;
  const hero = card(root, 'page-card diary-hero', 30);
  const heroTop = add(hero, el('div', 'diary-hero-top'));
  const heroText = add(heroTop, el('div', ''));

  label(heroText, 'body primary-text', T(`${config.name}'s memories`, `Memórias de ${config.name}`, `Recuerdos de ${config.name}`, `Souvenirs de ${config.name}`, `Erinnerungen von ${config.name}`, `Ricordi di ${config.name}`));
  label(heroText, 'small muted', T(`Every smile, milestone and little story.`, `Cada sorriso, conquista e pequena história.`, `Cada sonrisa, logro y pequeña historia.`, `Chaque sourire, étape et petite histoire.`, `Jedes Lächeln, jeder Meilenstein und jede Geschichte.`, `Ogni sorriso, traguardo e piccola storia.`));

  const statsRow = add(hero, el('div', 'diary-hero-stats'));

  add(statsRow, el('span', 'diary-pill', `✨ ${list.length} ${list.length === 1 ? T(`moment`, `momento`, `momento`, `moment`, `Moment`, `momento`) : T(`moments`, `momentos`, `momentos`, `moments`, `Momente`, `momenti`)}`));
  add(statsRow, el('span', 'diary-pill', `📷 ${photosCount} ${photosCount === 1 ? T(`photo`, `foto`, `foto`, `photo`, `Foto`, `foto`) : T(`photos`, `fotos`, `fotos`, `photos`, `Fotos`, `foto`)}`));
  button(hero, 'primary', T(`+ New moment`, `+ Novo momento`, `+ Nuevo momento`, `+ Nouveau moment`, `+ Neuer Moment`, `+ Nuovo momento`), function () {
    clickSound();
    diaryEditor(null);
  });

  if (list.length === 0) {
    emptyState(root, T(`Keep the first times here: a smile, a tooth, the first steps...`, `Guarda aqui as primeiras vezes: um sorriso, um dente, os primeiros passos...`, `Guarda aquí las primeras veces: una sonrisa, un diente, los primeros pasos...`, `Gardez ici les premières fois : un sourire, une dent, les premiers pas...`, `Halte hier die ersten Male fest: ein Lächeln, ein Zahn, die ersten Schritte...`, `Conserva qui le prime volte: un sorriso, un dentino, i primi passi...`));
    return;
  }

  const toolbar = card(root, 'page-card diary-toolbar', 45);
  const filterBar = add(toolbar, el('div', 'segment'));
  const allBtn = button(filterBar, diaryFilter === 'all' ? 'on' : '', T(`All`, `Todos`, `Todos`, `Tous`, `Alle`, `Tutti`), function () {
    clickSound();
    diaryFilter = 'all';
    allBtn.classList.add('on');
    photoBtn.classList.remove('on');
    renderList();
  });
  const photoBtn = button(filterBar, diaryFilter === 'photos' ? 'on' : '', T(`With photo`, `Com foto`, `Con foto`, `Avec photo`, `Mit Foto`, `Con foto`), function () {
    clickSound();
    diaryFilter = 'photos';
    photoBtn.classList.add('on');
    allBtn.classList.remove('on');
    renderList();
  });
  const search = add(toolbar, el('input', 'text-input diary-search'));

  search.type = 'search';
  search.value = diaryQuery;
  search.placeholder = T(`Search moments…`, `Pesquisar momentos…`, `Buscar momentos…`, `Rechercher…`, `Momente suchen…`, `Cerca momenti…`);

  const timeline = add(root, el('div', 'diary-timeline'));

  function renderList() {
    const q = plainText(diaryQuery).trim();
    const filtered = list.filter(function (record) {
      if (diaryFilter === 'photos' && !record.photo) {
        return false;
      }
      if (q !== '') {
        const hay = plainText(`${record.title || ''} ${record.note || ''} ${shortDate(record.start)}`);

        return hay.indexOf(q) >= 0;
      }
      return true;
    });

    timeline.textContent = '';
    if (filtered.length === 0) {
      emptyState(timeline, T(`No moments match your filter.`, `Nenhum momento corresponde ao filtro.`, `Ningún momento coincide con el filtro.`, `Aucun moment ne correspond au filtre.`, `Keine Momente passen zum Filter.`, `Nessun momento corrisponde al filtro.`));
      return;
    }
    filtered.forEach(function (record, i) {
      const box = pop(add(timeline, el('button', 'card diary-card')), 50 + Math.min(i, 6) * 25);

      box.type = 'button';
      box.addEventListener('click', function () {
        clickSound();
        diaryEditor(record);
      });
      if (record.photo) {
        const wrap = add(box, el('div', 'diary-photo-wrap'));
        const img = add(wrap, el('img'));

        img.src = record.photo;
        img.alt = '';
        add(wrap, el('span', 'diary-photo-zoom', T(`View`, `Ver foto`, `Ver`, `Voir`, `Ansehen`, `Vedi`)));
        wrap.addEventListener('click', function (event) {
          event.stopPropagation();
          clickSound();
          photoViewer(record);
        });
      }

      const head = add(box, el('div', 'diary-card-head'));

      add(head, el('div', 'diary-card-title', record.title));

      const badges = add(box, el('div', 'diary-badges'));

      add(badges, el('span', 'diary-badge', `📅 ${shortDate(record.start)}`));
      add(badges, el('span', 'diary-badge', `🌱 ${diaryAgeText(record.start)}`));
      if (record.note) {
        add(box, el('div', 'diary-note', record.note));
      }
    });
  }

  search.addEventListener('input', function () {
    diaryQuery = search.value;
    renderList();
  });
  renderList();
}

let photoViewUrl = '';

// The photo whole: from this phone, else from the server, else the small copy
function photoViewer(record) {
  const panel = modal('photo-view');
  const img = add(panel, el('img'));
  const info = label(panel, 'small muted center', T(`Opening the photo…`, `A abrir a fotografia…`, `Abriendo la foto…`, `Ouverture de la photo…`, `Foto wird geöffnet…`, `Apro la foto…`));
  const buttons = add(panel, el('div', 'modal-buttons'));
  let blob = null;

  if (photoViewUrl) {
    URL.revokeObjectURL(photoViewUrl);
    photoViewUrl = '';
  }
  img.src = record.photo;
  img.alt = record.title || '';
  button(buttons, 'soft', T(`Close`, `Fechar`, `Cerrar`, `Fermer`, `Schließen`, `Chiudi`), alertClose);

  const save = button(buttons, 'primary', T(`Save`, `Guardar`, `Guardar`, `Enregistrer`, `Speichern`, `Salva`), function () {
    if (blob) {
      downloadBlob(blob, `${dmyFile(clockDayNumber(record.start))}-${fileSafe(record.title)}.${PHOTO_TYPES[blob.type] || 'jpg'}`);
    }
  });

  save.disabled = true;
  photoOriginal(record).then(function (found) {
    if (!img.isConnected) {
      return;
    }
    blob = found || photoBlob(record.photo);
    save.disabled = false;
    if (found && (record.photo_full || 0) === 1) {
      photoViewUrl = URL.createObjectURL(found);
      img.src = photoViewUrl;
      info.textContent = T(`Original photo · ${photoSizeText(found.size)}`, `Fotografia original · ${photoSizeText(found.size)}`, `Foto original · ${photoSizeText(found.size)}`, `Photo d'origine · ${photoSizeText(found.size)}`, `Originalfoto · ${photoSizeText(found.size)}`, `Foto originale · ${photoSizeText(found.size)}`);
    } else if ((record.photo_full || 0) === 1 && !serverFiles) {
      info.textContent = T(`Only the small copy here: this server does not keep photo files, so the original stays on the phone that took it.`, `Aqui só a cópia pequena: este servidor não guarda ficheiros de fotografias, por isso o original fica no telemóvel que a tirou.`, `Aquí solo la copia pequeña: este servidor no guarda archivos de fotos, así que el original queda en el móvil que la hizo.`, `Ici seulement la petite copie : ce serveur ne garde pas les fichiers photo, l'original reste sur le téléphone qui l'a prise.`, `Hier nur die kleine Kopie: Dieser Server speichert keine Fotodateien, das Original bleibt auf dem Handy, das es gemacht hat.`, `Qui solo la copia piccola: questo server non conserva i file delle foto, l'originale resta sul telefono che l'ha scattata.`);
    } else if ((record.photo_full || 0) === 1) {
      info.textContent = T(`Only the small copy for now: the original is still on the phone that took it (it goes up at its next sync).`, `Por agora só a cópia pequena: o original ainda está no telemóvel que a tirou (sobe na próxima sincronização dele).`, `Por ahora solo la copia pequeña: el original sigue en el móvil que la hizo (se sube en su próxima sincronización).`, `Pour l'instant, seulement la petite copie : l'original est encore sur le téléphone qui l'a prise (envoyé à sa prochaine synchronisation).`, `Vorerst nur die kleine Kopie: Das Original ist noch auf dem Handy, das es gemacht hat (es wird bei dessen nächster Synchronisierung hochgeladen).`, `Per ora solo la copia piccola: l'originale è ancora sul telefono che l'ha scattata (si carica alla sua prossima sincronizzazione).`);
    } else {
      info.textContent = T(`This photo was saved small, by an older version of the app.`, `Esta fotografia foi guardada pequena, por uma versão antiga da app.`, `Esta foto se guardó pequeña, con una versión antigua de la app.`, `Cette photo a été enregistrée en petit, par une ancienne version de l'app.`, `Dieses Foto wurde von einer älteren App-Version klein gespeichert.`, `Questa foto è stata salvata piccola, da una versione precedente dell'app.`);
    }
  });
}

function photoSizeText(bytes) {
  return bytes >= 1000000 ? `${(bytes / 1000000).toFixed(1).replace('.', langCurrent() === 0 ? '.' : ',')} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

pageRegister('diary', {
  icon: 'art_diary',
  title: function () {
    return T(`Diary`, `Diário`, `Diario`, `Journal intime`, `Tagebuch`, `Diario`);
  },
  note: function () {
    return T(`First times and photos`, `Primeiras vezes e fotos`, `Primeras veces y fotos`, `Premières fois et photos`, `Erste Male und Fotos`, `Prime volte e foto`);
  },
  show: diaryShow,
});

// ---------------------------------------------------------------- Report for the paediatrician (print / PDF, CSV)

let reportDays = 14;

function reportRows(days) {
  return days.map(function (day) {
    const feeds = history.filter(function (record) {
      return clockDayNumber(record.start) === day;
    });
    const counters = storeDayFind(day);
    const bottles = moreList('bottles').filter(function (record) {
      return clockDayNumber(record.start) === day;
    }).sort(function (a, b) {
      return a.start - b.start;
    });
    const bottleEach = bottles.map(function (record) {
      return record.ml;
    });
    const moodEntries = moreList('mood').filter(function (record) {
      return clockDayNumber(record.start) === day;
    });
    const moodTagSet = [];
    let moodWarn = false;

    for (const entry of moodEntries) {
      if (moodIsWarn(entry)) {
        moodWarn = true;
      }
      for (const id of moodTagsList(entry)) {
        if (moodTagSet.indexOf(id) < 0) {
          moodTagSet.push(id);
        }
      }
    }

    return {
      day: day,
      feeds: feeds.length + bottles.length,
      breastFeeds: feeds.length,
      bottleCount: bottles.length,
      bottleEach: bottleEach,
      bottleBreastMl: bottles.reduce(function (sum, record) {
        return sum + (record.kind === 'formula' ? 0 : record.ml);
      }, 0),
      bottleFormulaMl: bottles.reduce(function (sum, record) {
        return sum + (record.kind === 'formula' ? record.ml : 0);
      }, 0),
      minutes: Math.round(feeds.reduce(function (sum, record) {
        return sum + record.left + record.right;
      }, 0) / 60),
      left: Math.round(feeds.reduce(function (sum, record) {
        return sum + record.left;
      }, 0) / 60),
      right: Math.round(feeds.reduce(function (sum, record) {
        return sum + record.right;
      }, 0) / 60),
      sleep: Math.round(naps.filter(function (record) {
        return clockDayNumber(record.start) === day;
      }).reduce(function (sum, record) {
        return sum + record.seconds;
      }, 0) / 60),
      wet: counters ? counters.wet : 0,
      dirty: counters ? counters.dirty : 0,
      // null: no dirty diaper that day (no colour)
      poop: counters && counters.dirty > 0 ? counters.poop || '' : null,
      bottles: bottles.reduce(function (sum, record) {
        return sum + record.ml;
      }, 0),
      moodCount: moodEntries.length,
      moodText: moodTagSet.map(moodTagName).join(', '),
      moodWarn: moodWarn,
      vitd: vitdGiven(day) ? 1 : 0,
      vitdTime: vitdTimeForDay(day),
    };
  });
}

// The colour of a day in the report: a dot and its name, highlighted when worth asking about
function reportPoopCell(row) {
  if (row.poop === null) {
    return '';
  }

  const warn = poopWarn(row.poop, row.day);

  return `<span class="poop-dot${warn ? ' warn' : ''}" style="background:${poopColor(row.poop).hex}"></span> ${warn ? '<b>' : ''}${escapeHtml(poopColorName(row.poop))}${warn ? '</b>' : ''}`;
}

// The colours of the period: how many days each, and the days worth showing the doctor
function reportPoopSummary(rows) {
  const counts = {};
  const warnDays = [];

  for (const row of rows) {
    if (row.poop === null) {
      continue;
    }
    counts[row.poop] = (counts[row.poop] || 0) + 1;
    if (poopWarn(row.poop, row.day)) {
      warnDays.push(row);
    }
  }

  const parts = POOP_COLORS.filter(function (color) {
    return counts[color.id];
  }).map(function (color) {
    return `${color.name[langCurrent()]} ${counts[color.id]} ${wordDay(counts[color.id])}`;
  });

  return { text: parts.join(' · '), warnDays: warnDays };
}

function reportPeeSummary(entries) {
  const counts = {};
  const warnDates = [];

  for (const record of entries) {
    if (!record.wet) {
      continue;
    }

    const id = record.peeColor || '';

    counts[id] = (counts[id] || 0) + 1;
    if (peeColor(id).warn) {
      warnDates.push(`${peeColorName(id)} ${dmyOf(record.start)}`);
    }
  }

  const parts = PEE_COLORS.filter(function (color) {
    return counts[color.id];
  }).map(function (color) {
    return `${color.name[langCurrent()]} (${counts[color.id]})`;
  });

  return { text: parts.join(' · '), warnDates: warnDates };
}

function reportMoodSummary(entries) {
  const tagCounts = {};
  const intCounts = { mild: 0, moderate: 0, intense: 0 };
  const warnItems = [];

  for (const record of entries) {
    const tags = moodTagsList(record);

    for (const id of tags) {
      tagCounts[id] = (tagCounts[id] || 0) + 1;
    }
    if (record.intensity && intCounts[record.intensity] !== undefined) {
      intCounts[record.intensity]++;
    }
    if (moodIsWarn(record)) {
      warnItems.push(`${dmyOf(record.start)} ${timeOf(record.start)} (${moodRecordText(record)})`);
    }
  }

  const tagParts = MOOD_TAGS.filter(function (tag) {
    return tagCounts[tag.id];
  }).map(function (tag) {
    return `${tag.name[langCurrent()]} ${tagCounts[tag.id]}`;
  });
  const intParts = MOOD_INTENSITIES.filter(function (item) {
    return intCounts[item.id] > 0;
  }).map(function (item) {
    return `${item.name[langCurrent()]} ${intCounts[item.id]}`;
  });

  return {
    text: tagParts.join(' · '),
    intensityText: intParts.join(' · '),
    intenseCount: intCounts.intense,
    feverCount: tagCounts.fever || 0,
    warnItems: warnItems,
  };
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function reportBottleDayText(row) {
  if (row.bottleCount === 0) {
    return '0';
  }
  const counts = new Map();

  for (const ml of row.bottleEach) {
    counts.set(ml, (counts.get(ml) || 0) + 1);
  }
  return Array.from(counts.entries()).map(function (entry) {
    return `${entry[1]}x ${entry[0]}ml`;
  }).join(', ');
}

function reportHeaders() {
  return [
    T(`Day`, `Dia`, `Día`, `Jour`, `Tag`, `Giorno`),
    T(`Breastfeeds`, `Mamadas`, `Tomas pecho`, `Tétées`, `Stillen`, `Poppate`),
    T(`Bottles`, `Biberões`, `Biberones`, `Biberons`, `Fläschchen`, `Biberon`),
    T(`Min`, `Min`, `Min`, `Min`, `Min`, `Min`),
    sideName(SIDE_LEFT),
    sideName(SIDE_RIGHT),
    T(`Sleep (min)`, `Sono (min)`, `Sueño (min)`, `Sommeil (min)`, `Schlaf (min)`, `Sonno (min)`),
    T(`Wet`, `Xixi`, `Pis`, `Pipi`, `Nass`, `Pipì`),
    T(`Dirty`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`),
    T(`Poop colour`, `Cor do cocó`, `Color de la caca`, `Couleur des selles`, `Stuhlfarbe`, `Colore della cacca`),
    T(`Mood`, `Disposição`, `Ánimo`, `Humeur`, `Befinden`, `Umore`),
    T(`Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`),
  ];
}

function reportCsvCb(rows) {
  return function () {
    const csvDailyHeaders = [
      T(`Day`, `Dia`, `Día`, `Jour`, `Tag`, `Giorno`),
      T(`Total feedings`, `Total alimentações`, `Total tomas`, `Total repas`, `Mahlzeiten gesamt`, `Pasti totali`),
      T(`Breastfeeds`, `Mamadas`, `Tomas pecho`, `Tétées`, `Stillen`, `Poppate`),
      T(`Bottles (count)`, `Biberões (n.º)`, `Biberones (n.º)`, `Biberons (nb)`, `Fläschchen (Anz.)`, `Biberon (n.)`),
      T(`Bottles (ml each)`, `Biberões (ml cada)`, `Biberones (ml cada)`, `Biberons (ml chacun)`, `Fläschchen (ml einzeln)`, `Biberon (ml ciascuno)`),
      T(`Bottles (total ml)`, `Biberões (total ml)`, `Biberones (total ml)`, `Biberons (total ml)`, `Fläschchen (gesamt ml)`, `Biberon (totale ml)`),
      T(`Min`, `Min`, `Min`, `Min`, `Min`, `Min`),
      sideName(SIDE_LEFT),
      sideName(SIDE_RIGHT),
      T(`Sleep (min)`, `Sono (min)`, `Sueño (min)`, `Sommeil (min)`, `Schlaf (min)`, `Sonno (min)`),
      T(`Wet`, `Xixi`, `Pis`, `Pipi`, `Nass`, `Pipì`),
      T(`Dirty`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`),
      T(`Poop colour`, `Cor do cocó`, `Color de la caca`, `Couleur des selles`, `Stuhlfarbe`, `Colore della cacca`),
      T(`Mood (count)`, `Disposição (n.º)`, `Ánimo (n.º)`, `Humeur (nb)`, `Befinden (Anz.)`, `Umore (n.)`),
      T(`Mood (summary)`, `Disposição (resumo)`, `Ánimo (resumen)`, `Humeur (résumé)`, `Befinden (Übersicht)`, `Umore (riepilogo)`),
      T(`Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`),
    ];
    const lines = [csvDailyHeaders.join(';')];

    for (const row of rows) {
      lines.push([dmy(row.day), row.feeds, row.breastFeeds, row.bottleCount, row.bottleCount ? reportBottleDayText(row) : '', row.bottles, row.minutes, row.left, row.right, row.sleep, row.wet, row.dirty, row.poop === null ? '' : poopColorName(row.poop), row.moodCount, row.moodText, row.vitd ? (row.vitdTime ? timeOf(row.vitdTime) : '✓') : ''].join(';'));
    }
    lines.push('');
    lines.push([
      T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`),
      T(`Type`, `Tipo`, `Tipo`, `Type`, `Typ`, `Tipo`),
      `${sideName(SIDE_LEFT)} (min)`,
      `${sideName(SIDE_RIGHT)} (min)`,
      'ml',
      T(`Burp`, `Arroto`, `Eructo`, `Rot`, `Bäuerchen`, `Ruttino`),
    ].join(';'));

    const firstDay = rows[0].day;
    const csvEntries = history.filter(function (item) {
      return clockDayNumber(item.start) >= firstDay;
    }).map(function (record) {
      return {
        start: record.start,
        type: T(`Breastfeed`, `Mamada`, `Toma pecho`, `Tétée`, `Stillen`, `Poppata`),
        left: Math.round(record.left / 60),
        right: Math.round(record.right / 60),
        ml: '',
        burp: record.burp ? 1 : 0,
      };
    }).concat(moreList('bottles').filter(function (item) {
      return clockDayNumber(item.start) >= firstDay;
    }).map(function (record) {
      const kindText = record.kind === 'formula'
        ? T(`Bottle (formula)`, `Biberão (fórmula)`, `Biberón (fórmula)`, `Biberon (lait inf.)`, `Fläschchen (Pre)`, `Biberon (artificiale)`)
        : T(`Bottle (breast milk)`, `Biberão (leite materno)`, `Biberón (leche materna)`, `Biberon (lait maternel)`, `Fläschchen (Muttermilch)`, `Biberon (latte materno)`);

      return { start: record.start, type: kindText, left: '', right: '', ml: record.ml, burp: '' };
    })).sort(function (a, b) {
      return a.start - b.start;
    });

    for (const entry of csvEntries) {
      lines.push([`${dmyOf(entry.start)} ${timeOf(entry.start)}`, entry.type, entry.left, entry.right, entry.ml, entry.burp].join(';'));
    }

    const csvDiapers = moreList('diapers').filter(function (item) {
      return clockDayNumber(item.start) >= firstDay;
    }).sort(function (a, b) {
      return a.start - b.start;
    });

    if (csvDiapers.length > 0) {
      lines.push('');
      lines.push([
        T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`),
        T(`Diaper type`, `Tipo de fralda`, `Tipo de pañal`, `Type de couche`, `Windeltyp`, `Tipo pannolino`),
        T(`Pee amount`, `Xixi quantidade`, `Pis cantidad`, `Pipi quantité`, `Pipi Menge`, `Pipì quantità`),
        T(`Pee colour`, `Xixi cor`, `Pis color`, `Pipi couleur`, `Pipi Farbe`, `Pipì colore`),
        T(`Poop colour`, `Cocó cor`, `Caca color`, `Selles couleur`, `Stuhl Farbe`, `Cacca colore`),
        T(`Poop consistency`, `Cocó consistência`, `Caca consistencia`, `Selles consistance`, `Stuhl Konsistenz`, `Cacca consistenza`),
        T(`Poop amount`, `Cocó quantidade`, `Caca cantidad`, `Selles quantité`, `Stuhl Menge`, `Cacca quantità`),
        T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`),
      ].join(';'));
      for (const d of csvDiapers) {
        const type = d.wet && d.dirty
          ? `${T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`)} + ${T(`Poop`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`)}`
          : (d.dirty ? T(`Poop`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`) : T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`));

        lines.push([
          `${dmyOf(d.start)} ${timeOf(d.start)}`,
          type,
          d.wet ? optionLabel(peeAmountOptions(), d.peeAmount) : '',
          d.wet ? peeColorName(d.peeColor) : '',
          d.dirty ? poopColorName(d.poopColor) : '',
          d.dirty ? optionLabel(poopTextureOptions(), d.poopTexture) : '',
          d.dirty ? optionLabel(poopAmountOptions(), d.poopAmount) : '',
          (d.note || '').replace(/;/g, ','),
        ].join(';'));
      }
    }

    const csvMood = moreList('mood').filter(function (item) {
      return clockDayNumber(item.start) >= firstDay;
    }).sort(function (a, b) {
      return a.start - b.start;
    });

    if (csvMood.length > 0) {
      lines.push('');
      lines.push([
        T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`),
        T(`Mood / symptoms`, `Disposição / sintomas`, `Ánimo / síntomas`, `Humeur / symptômes`, `Befinden / Symptome`, `Umore / sintomi`),
        T(`Intensity`, `Intensidade`, `Intensidad`, `Intensité`, `Intensität`, `Intensità`),
        T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`),
      ].join(';'));
      for (const m of csvMood) {
        lines.push([
          `${dmyOf(m.start)} ${timeOf(m.start)}`,
          moodTagsList(m).map(moodTagName).join(', '),
          m.intensity ? moodIntensityName(m.intensity) : '',
          (m.note || '').replace(/;/g, ','),
        ].join(';'));
      }
    }

    const csvVitd = vitdAllEntries().filter(function (item) {
      return item.day >= firstDay;
    }).sort(function (a, b) {
      return a.day - b.day;
    });

    if (csvVitd.length > 0) {
      lines.push('');
      lines.push([
        T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`),
        T(`Vitamin D`, `Vitamina D`, `Vitamina D`, `Vitamine D`, `Vitamin D`, `Vitamina D`),
      ].join(';'));
      for (const v of csvVitd) {
        lines.push([
          v.start ? `${dmy(v.day)} ${timeOf(v.start)}` : dmy(v.day),
          T(`Vitamin D given`, `Vitamina D dada`, `Vitamina D dada`, `Vitamine D donnée`, `Vitamin D gegeben`, `Vitamina D data`),
        ].join(';'));
      }
    }

    const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');

    link.href = URL.createObjectURL(blob);
    link.download = `${reportFileBase()}.csv`;
    document.body.appendChild(link);
    link.click();
    setTimeout(function () {
      URL.revokeObjectURL(link.href);
      link.remove();
    }, 1000);
  };
}

function reportFileBase() {
  const prefix = T('doctor-report', 'relatorio-pediatra', 'informe-pediatra', 'rapport-pediatre', 'kinderarzt-bericht', 'resoconto-pediatra');

  return `${prefix}-${fileSafe(config.name)}-${dmyFile(todayNumber())}`;
}

function doctorReportPdf(days, rows) {
  const sum = function (key) {
    return rows.reduce(function (total, row) {
      return total + row[key];
    }, 0);
  };
  const totalFeedings = sum('feeds');
  const totalBreast = sum('breastFeeds');
  const totalBottleCount = sum('bottleCount');
  const totalBottleMl = sum('bottles');
  const totalBreastMl = sum('bottleBreastMl');
  const totalFormulaMl = sum('bottleFormulaMl');
  const firstDay = days[0];
  const growth = moreList('growth')[0];
  const done = vaccines().filter(vaccineDone).length;
  const ageMonths = Math.max(0, Math.floor(ageMonthsAt(clockNow())));
  const poops = reportPoopSummary(rows);
  const periodMood = moreList('mood').filter(function (item) {
    return clockDayNumber(item.start) >= firstDay;
  }).sort(function (a, b) {
    return b.start - a.start;
  });
  const periodMoodSum = reportMoodSummary(periodMood);
  const detailEntries = history.filter(function (item) {
    return clockDayNumber(item.start) >= firstDay;
  }).map(function (record) {
    return { start: record.start, kind: 'breast', record: record };
  }).concat(moreList('bottles').filter(function (item) {
    return clockDayNumber(item.start) >= firstDay;
  }).map(function (record) {
    return { start: record.start, kind: 'bottle', record: record };
  })).sort(function (a, b) {
    return b.start - a.start;
  });
  const periodDiapers = moreList('diapers').filter(function (item) {
    return clockDayNumber(item.start) >= firstDay;
  }).sort(function (a, b) {
    return b.start - a.start;
  });
  const periodVitd = vitdAllEntries().filter(function (item) {
    return item.day >= firstDay;
  });

  function renderAt(scale) {
    const margin = Math.round(24 * Math.max(0.85, scale));
    const width = PDF_W - 2 * margin;
    const headerH = Math.round(42 * scale);
    const titleSize = 14 * scale;
    const subSize = 7.8 * scale;
    const hSize = 8.6 * scale;
    const bodySize = 6.9 * scale;
    const lineH = 9.2 * scale;
    const padX = 3;
    const padY = Math.max(1.5, 2.2 * scale);
    const doc = new PdfDoc();
    let page = 0;
    let y = 0;

    function newPage() {
      doc.addPage();
      page++;
      doc.rect(0, 0, PDF_W, headerH, '#ffe3ee');
      doc.text(margin, headerH * 0.48, `${config.name} - ${T(`Report for the doctor`, `Relatório para o pediatra`, `Informe para el pediatra`, `Rapport pour le pédiatre`, `Bericht für den Kinderarzt`, `Resoconto per il pediatra`)}`, titleSize, { bold: true, color: '#e0507f' });
      doc.text(margin, headerH * 0.80, `${T(`Born`, `Nascimento`, `Nacimiento`, `Naissance`, `Geboren`, `Nascita`)}: ${dmy(babyBornDay())} · ${clockFormatAge(config.birth_year, config.birth_month, config.birth_day)} · ${T(`Period`, `Período`, `Periodo`, `Période`, `Zeitraum`, `Periodo`)}: ${dmy(days[0])} -> ${dmy(days[days.length - 1])} (${days.length} ${wordDay(days.length)})`, subSize, { color: '#7a4d61' });
      doc.text(margin, PDF_H - 16, 'Baby Feed Care', 7, { color: '#aaaaaa' });
      doc.text(PDF_W - margin, PDF_H - 16, String(page), 7, { color: '#aaaaaa', align: 'right' });
      y = headerH + 10 * scale;
    }

    function ensure(height) {
      if (y + height > PDF_H - 26) {
        newPage();
      }
    }

    function heading(text) {
      ensure(hSize + 18);
      y += 6 * scale;
      doc.text(margin, y + hSize, text, hSize, { bold: true, color: '#e0507f' });
      y += hSize + 3.5 * scale;
    }

    function table(headers, tableRows, ratios, aligns, fontSize) {
      const fs = fontSize || bodySize;
      const lh = fs * 1.28;
      const cols = ratios.map(function (r) {
        return width * r;
      });
      const drawHeader = function () {
        if (!headers) {
          return;
        }
        const hLines = headers.map(function (cell, i) {
          return pdfWrap(cell, cols[i] - padX * 2, fs, true);
        });
        const rowH = Math.max(1, ...hLines.map(function (l) { return l.length; })) * lh + padY * 2;

        doc.rect(margin, y, width, rowH, '#fff1f6');
        let x = margin;

        headers.forEach(function (cell, i) {
          const ax = aligns && aligns[i] === 'r' ? x + cols[i] - padX : x + padX;
          const opts = { bold: true, color: '#8a3a5c', align: aligns && aligns[i] === 'r' ? 'right' : 'left' };

          hLines[i].forEach(function (ln, li) {
            doc.text(ax, y + padY + fs + li * lh, ln, fs, opts);
          });
          x += cols[i];
        });
        y += rowH;
      };

      ensure(lh * 2 + 8);
      drawHeader();
      tableRows.forEach(function (r, ri) {
        const wrapped = r.map(function (cell, i) {
          return pdfWrap(cell, cols[i] - padX * 2, fs, false);
        });
        const rowH = Math.max(1, ...wrapped.map(function (l) { return l.length; })) * lh + padY * 2;

        if (y + rowH > PDF_H - 26) {
          newPage();
          drawHeader();
        }
        if (ri % 2 === 1) {
          doc.rect(margin, y, width, rowH, '#faf8f9');
        }
        let x = margin;

        wrapped.forEach(function (linesList, i) {
          const ax = aligns && aligns[i] === 'r' ? x + cols[i] - padX : x + padX;
          const opts = { color: '#2b2b2b', align: aligns && aligns[i] === 'r' ? 'right' : 'left' };

          linesList.forEach(function (ln, li) {
            doc.text(ax, y + padY + fs + li * lh, ln, fs, opts);
          });
          x += cols[i];
        });
        doc.line(margin, y + rowH, margin + width, y + rowH, '#ececec', 0.4);
        y += rowH;
      });
      y += 3 * scale;
    }

    newPage();

    // Summary
    heading(T(`Summary`, `Resumo`, `Resumen`, `Résumé`, `Zusammenfassung`, `Riepilogo`));
    const bottleBreakdown = totalBottleCount > 0
      ? ` (${[totalBreastMl > 0 ? `${T(`Breast milk`, `Materno`, `Materna`, `Maternel`, `Muttermilch`, `Materno`)} ${totalBreastMl} ml` : '', totalFormulaMl > 0 ? `${T(`Formula`, `Fórmula`, `Fórmula`, `Lait inf.`, `Pre`, `Artificiale`)} ${totalFormulaMl} ml` : ''].filter(Boolean).join(' · ')}; ${T(`avg`, `média`, `media`, `moy.`, `Ø`, `media`)} ${Math.round(totalBottleMl / totalBottleCount)} ml/${T(`bottle`, `biberão`, `biberón`, `biberon`, `Fläschchen`, `biberon`)})`
      : '';
    const sumRows = [
      [T(`Total feedings`, `Total de alimentações`, `Total de tomas`, `Total des repas`, `Mahlzeiten gesamt`, `Pasti totali`), `${totalFeedings} (${totalBreast} ${T(`breastfeeds`, `mamadas`, `tomas pecho`, `tétées`, `Stillmahlzeiten`, `poppate`)} · ${totalBottleCount} ${T(`bottles`, `biberões`, `biberones`, `biberons`, `Fläschchen`, `biberon`)}) · ${(totalFeedings / days.length).toFixed(1)}/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)}`],
      [T(`Breastfeeding`, `Mamadas (peito)`, `Tomas al pecho`, `Allaitement`, `Stillen`, `Poppate al seno`), `${totalBreast} · ${(totalBreast / days.length).toFixed(1)}/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)} · ${Math.round(sum('minutes') / days.length)} min/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)} (${sideName(SIDE_LEFT)} ${Math.round(sum('left') / days.length)} / ${sideName(SIDE_RIGHT)} ${Math.round(sum('right') / days.length)})`],
      [T(`Bottles`, `Biberões`, `Biberones`, `Biberons`, `Fläschchen`, `Biberon`), `${totalBottleCount} · ${totalBottleMl} ml ${T(`total`, `total`, `total`, `total`, `gesamt`, `totale`)}${bottleBreakdown} · ${Math.round(totalBottleMl / days.length)} ml/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)}`],
      [T(`Sleep a day`, `Sono por dia`, `Sueño al día`, `Sommeil par jour`, `Schlaf pro Tag`, `Sonno al giorno`), clockFormatDuration(Math.round((sum('sleep') * 60) / days.length))],
      [T(`Diapers a day (wet / dirty)`, `Fraldas por dia (xixi / cocó)`, `Pañales al día (pis / caca)`, `Couches par jour (pipi / selles)`, `Windeln pro Tag (nass / Stuhl)`, `Pannolini al giorno (pipì / cacca)`), `${(sum('wet') / days.length).toFixed(1)} / ${(sum('dirty') / days.length).toFixed(1)}`],
    ];

    if (poops.text !== '') {
      sumRows.push([T(`Poop colour`, `Cor do cocó`, `Color de la caca`, `Couleur des selles`, `Stuhlfarbe`, `Colore della cacca`), poops.text + (poops.warnDays.length > 0 ? ` | ${T(`Doctor: `, `Pediatra: `, `Pediatra: `, `Pédiatre : `, `Arzt: `, `Pediatra: `)}${poops.warnDays.map(function (r) { return `${poopColorName(r.poop)} ${dmy(r.day)}`; }).join(', ')}` : '')]);
    }
    if (periodMood.length > 0) {
      sumRows.push([T(`Mood & symptoms`, `Disposição e sintomas`, `Ánimo y síntomas`, `Humeur et symptômes`, `Befinden & Symptome`, `Umore e sintomi`), `${periodMood.length} · ${[periodMoodSum.text, periodMoodSum.intensityText].filter(Boolean).join(' · ')}`]);
    }
    sumRows.push([T(`Vitamin D days`, `Dias com vitamina D`, `Días con vitamina D`, `Jours avec vitamine D`, `Tage mit Vitamin D`, `Giorni con vitamina D`), `${sum('vitd')} / ${days.length} (${Math.round((sum('vitd') * 100) / days.length)}%)`]);
    if (growth) {
      sumRows.push([`${T(`Last measurement`, `Última medição`, `Última medición`, `Dernière mesure`, `Letzte Messung`, `Ultima misurazione`)} (${shortDate(growth.start)})`, [growth.weight ? `${(growth.weight / 1000).toFixed(2)} kg ${growthPercentileText(growth, 'weight')}` : '', growth.length ? `${growth.length / 10} cm ${growthPercentileText(growth, 'length')}` : '', growth.head ? `Ø ${growth.head / 10} cm ${growthPercentileText(growth, 'head')}` : ''].filter(Boolean).join(' · ')]);
    }
    sumRows.push([T(`Vaccine visits marked done`, `Vacinas marcadas como feitas`, `Vacunas marcadas`, `Vaccins notés`, `Impftermine erledigt`, `Vaccini segnati`), `${done} / ${vaccines().filter(function (v) { return v.months <= ageMonths; }).length}`]);
    table(null, sumRows, [0.30, 0.70], ['', ''], bodySize);

    // Day by day (12 columns balanced for portrait A4)
    heading(T(`Day by day`, `Dia a dia`, `Día a día`, `Jour par jour`, `Tag für Tag`, `Giorno per giorno`));
    const dailyRows = rows.slice().reverse().map(function (row) {
      return [
        dayName(row.day),
        String(row.breastFeeds),
        reportBottleDayText(row),
        String(row.minutes),
        String(row.left),
        String(row.right),
        String(row.sleep),
        String(row.wet),
        String(row.dirty),
        row.poop === null ? '' : poopColorName(row.poop) + (poopWarn(row.poop, row.day) ? ' (!)' : ''),
        row.moodCount > 0 ? `${row.moodText}${row.moodWarn ? ' (!)' : ''}` : '',
        row.vitd ? (row.vitdTime ? `✓ ${timeOf(row.vitdTime)}` : '✓') : '',
      ];
    });

    dailyRows.push([
      T(`Total`, `Total`, `Total`, `Total`, `Gesamt`, `Totale`),
      String(totalBreast),
      `${totalBottleCount} (${totalBottleMl} ml)`,
      String(sum('minutes')),
      String(sum('left')),
      String(sum('right')),
      String(sum('sleep')),
      String(sum('wet')),
      String(sum('dirty')),
      '',
      String(sum('moodCount')),
      String(sum('vitd')),
    ]);
    table(reportHeaders(), dailyRows, [0.10, 0.055, 0.12, 0.055, 0.05, 0.05, 0.065, 0.045, 0.045, 0.145, 0.17, 0.10], ['', 'r', '', 'r', 'r', 'r', 'r', 'r', 'r', '', '', ''], Math.max(5.5, bodySize * 0.90));

    // Feedings detail
    if (detailEntries.length > 0) {
      heading(T(`Feedings detail (breastfeeds & bottles)`, `Detalhe de mamadas e biberões`, `Detalle de tomas y biberones`, `Détail des tétées et biberons`, `Details zu Stillen & Fläschchen`, `Dettaglio poppate e biberon`));
      table([
        T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`),
        T(`Type`, `Tipo`, `Tipo`, `Type`, `Typ`, `Tipo`),
        T(`Details`, `Detalhe`, `Detalle`, `Détail`, `Details`, `Dettaglio`),
        T(`Amount / Time`, `Quantidade / Tempo`, `Cantidad / Tiempo`, `Quantité / Durée`, `Menge / Dauer`, `Quantità / Durata`),
      ], detailEntries.map(function (entry) {
        if (entry.kind === 'bottle') {
          const b = entry.record;
          const kindLabel = b.kind === 'formula'
            ? T(`Formula`, `Fórmula`, `Fórmula`, `Lait inf.`, `Pre`, `Artificiale`)
            : T(`Breast milk`, `Leite materno`, `Leche materna`, `Lait maternel`, `Muttermilch`, `Latte materno`);

          return [formatWhen(b.start), T(`Bottle`, `Biberão`, `Biberón`, `Biberon`, `Fläschchen`, `Biberon`), kindLabel, `${b.ml} ml`];
        }
        const r = entry.record;
        const burpTag = r.burp ? ` · ${T(`burp`, `arroto`, `eructo`, `rot`, `Bäuerchen`, `ruttino`)} ✓` : '';

        return [formatWhen(r.start), T(`Breastfeed`, `Mamada`, `Toma pecho`, `Tétée`, `Stillen`, `Poppata`), `${sideName(SIDE_LEFT)} ${Math.round(r.left / 60)} min · ${sideName(SIDE_RIGHT)} ${Math.round(r.right / 60)} min${burpTag}`, `${Math.round((r.left + r.right) / 60)} min`];
      }), [0.24, 0.16, 0.42, 0.18], ['', '', '', 'r'], bodySize * 0.94);
    }

    // Diapers detail
    if (periodDiapers.length > 0) {
      heading(T(`Diapers detail`, `Detalhe de fraldas`, `Detalle de pañales`, `Détail des couches`, `Windeldetails`, `Dettaglio pannolini`));
      table([
        T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`),
        T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`),
        T(`Poop`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`),
        T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`),
      ], periodDiapers.map(function (d) {
        const peeText = d.wet ? [optionLabel(peeAmountOptions(), d.peeAmount), peeColorName(d.peeColor)].filter(Boolean).join(' · ') : '';
        const poopText = d.dirty ? [poopColorName(d.poopColor), optionLabel(poopTextureOptions(), d.poopTexture), optionLabel(poopAmountOptions(), d.poopAmount)].filter(Boolean).join(' · ') : '';

        return [formatWhen(d.start), peeText, poopText, d.note || ''];
      }), [0.22, 0.24, 0.30, 0.24], ['', '', '', ''], bodySize * 0.94);
    }

    // Mood detail
    if (periodMood.length > 0) {
      heading(T(`Mood & symptoms detail`, `Detalhe de disposição e sintomas`, `Detalle de ánimo y síntomas`, `Détail humeur et symptômes`, `Befinden & Symptome`, `Dettaglio umore e sintomi`));
      table([
        T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`),
        T(`Mood / symptoms`, `Disposição / sintomas`, `Ánimo / síntomas`, `Humeur / symptômes`, `Befinden / Symptome`, `Umore / sintomi`),
        T(`Intensity`, `Intensidade`, `Intensidad`, `Intensité`, `Intensität`, `Intensità`),
        T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`),
      ], periodMood.map(function (m) {
        return [formatWhen(m.start), moodTagsList(m).map(moodTagName).join(', '), m.intensity ? moodIntensityName(m.intensity) : '', m.note || ''];
      }), [0.22, 0.32, 0.16, 0.30], ['', '', '', ''], bodySize * 0.94);
    }

    // Vitamin D detail
    if (periodVitd.length > 0) {
      heading(T(`Vitamin D detail`, `Detalhe de Vitamina D`, `Detalle de Vitamina D`, `Détail Vitamine D`, `Vitamin-D-Details`, `Dettaglio Vitamina D`));
      table([
        T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`),
        T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`),
        T(`Status`, `Estado`, `Estado`, `Statut`, `Status`, `Stato`),
      ], periodVitd.map(function (v) {
        return [dmy(v.day), v.start ? timeOf(v.start) : '-', T(`Given`, `Dada`, `Dada`, `Donnée`, `Gegeben`, `Data`)];
      }), [0.30, 0.30, 0.40], ['', '', ''], bodySize * 0.94);
    }

    return { pages: page, doc: doc };
  }

  let result = renderAt(1.0);

  for (const s of [0.92, 0.85, 0.78, 0.72]) {
    if (result.pages <= 1) {
      break;
    }
    result = renderAt(s);
  }
  return result.doc.output(`${config.name} - ${T(`Report for the doctor`, `Relatório para o pediatra`, `Informe para el pediatra`, `Rapport pour le pédiatre`, `Bericht für den Kinderarzt`, `Resoconto per il pediatra`)}`);
}

function reportOpen() {
  if (!babyBorn()) {
    alertShow(MOOD_SLEEP, T(`Nothing yet`, `Ainda não há nada`, `Aún no hay nada`, `Rien pour l'instant`, `Noch nichts`, `Ancora niente`), T(`The report starts on the day the baby is born.`, `O relatório começa no dia em que o bebé nasce.`, `El informe empieza el día en que nace el bebé.`, `Le rapport commence le jour de la naissance.`, `Der Bericht beginnt am Tag der Geburt.`, `Il resoconto inizia il giorno della nascita.`), 'OK', null, null, null);
    return;
  }

  const days = daysSinceBirth(reportDays);
  const rows = reportRows(days);
  const sum = function (key) {
    return rows.reduce(function (total, row) {
      return total + row[key];
    }, 0);
  };
  const totalFeedings = sum('feeds');
  const totalBreast = sum('breastFeeds');
  const totalBottleCount = sum('bottleCount');
  const totalBottleMl = sum('bottles');
  const totalBreastMl = sum('bottleBreastMl');
  const totalFormulaMl = sum('bottleFormulaMl');
  const layer = add(document.body, el('div', 'report'));
  const page = add(layer, el('div', 'report-page'));
  const actions = add(page, el('div', 'report-actions'));

  button(actions, 'primary', T(`Print / PDF`, `Imprimir / PDF`, `Imprimir / PDF`, `Imprimer / PDF`, `Drucken / PDF`, `Stampa / PDF`), function () {
    const prevTitle = document.title;

    document.title = reportFileBase();
    // Measure at portrait A4 printable width (~194mm = 733px) and scale to fit 1 A4 page (~281mm = 1062px)
    page.style.width = '733px';
    page.style.padding = '0';
    page.style.fontSize = '9px';
    const measuredH = page.scrollHeight;

    page.style.width = '';
    page.style.padding = '';
    page.style.fontSize = '';
    const scale = measuredH > 0 ? clamp(Math.min(1, 1020 / measuredH), 0.55, 1) : 1;

    page.style.setProperty('--report-print-scale', scale.toFixed(3));
    const restore = function () {
      document.title = prevTitle;
      page.style.removeProperty('--report-print-scale');
      window.removeEventListener('afterprint', restore);
    };

    window.addEventListener('afterprint', restore);
    window.print();
    setTimeout(restore, 1500);
  });
  button(actions, 'soft', 'PDF', function () {
    clickSound();
    downloadBlob(new Blob([doctorReportPdf(days, rows)], { type: 'application/pdf' }), `${reportFileBase()}.pdf`);
  });
  button(actions, 'soft', 'CSV', reportCsvCb(rows));
  button(actions, 'soft', T(`Close`, `Fechar`, `Cerrar`, `Fermer`, `Schließen`, `Chiudi`), function () {
    layer.remove();
  });

  const growth = moreList('growth')[0];
  const done = vaccines().filter(vaccineDone).length;
  const ageMonths = Math.max(0, Math.floor(ageMonthsAt(clockNow())));
  let html = `<h1>${escapeHtml(config.name)}</h1>`;

  html += `<div>${T(`Born`, `Nascimento`, `Nacimiento`, `Naissance`, `Geboren`, `Nascita`)}: ${dmy(babyBornDay())} · ${escapeHtml(clockFormatAge(config.birth_year, config.birth_month, config.birth_day))}</div>`;
  html += `<div>${T(`Period`, `Período`, `Periodo`, `Période`, `Zeitraum`, `Periodo`)}: ${dmy(days[0])} → ${dmy(days[days.length - 1])} (${days.length} ${wordDay(days.length)})</div>`;
  html += `<h2>${T(`Summary`, `Resumo`, `Resumen`, `Résumé`, `Zusammenfassung`, `Riepilogo`)}</h2><table>`;
  html += `<tr><td>${T(`Total feedings`, `Total de alimentações`, `Total de tomas`, `Total des repas`, `Mahlzeiten gesamt`, `Pasti totali`)}</td><td><b>${totalFeedings}</b> (${totalBreast} ${T(`breastfeeds`, `mamadas`, `tomas pecho`, `tétées`, `Stillmahlzeiten`, `poppate`)} · ${totalBottleCount} ${T(`bottles`, `biberões`, `biberones`, `biberons`, `Fläschchen`, `biberon`)}) · ${(totalFeedings / days.length).toFixed(1)}/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)}</td></tr>`;
  html += `<tr><td>${T(`Breastfeeding`, `Mamadas (peito)`, `Tomas al pecho`, `Allaitement`, `Stillen`, `Poppate al seno`)}</td><td><b>${totalBreast}</b> · ${(totalBreast / days.length).toFixed(1)}/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)} · ${Math.round(sum('minutes') / days.length)} min/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)} (${escapeHtml(sideName(SIDE_LEFT))} ${Math.round(sum('left') / days.length)} / ${escapeHtml(sideName(SIDE_RIGHT))} ${Math.round(sum('right') / days.length)})</td></tr>`;

  const bottleBreakdown = totalBottleCount > 0
    ? ` (${[totalBreastMl > 0 ? `${T(`Breast milk`, `Materno`, `Materna`, `Maternel`, `Muttermilch`, `Materno`)} ${totalBreastMl} ml` : '', totalFormulaMl > 0 ? `${T(`Formula`, `Fórmula`, `Fórmula`, `Lait inf.`, `Pre`, `Artificiale`)} ${totalFormulaMl} ml` : ''].filter(Boolean).join(' · ')}; ${T(`avg`, `média`, `media`, `moy.`, `Ø`, `media`)} ${Math.round(totalBottleMl / totalBottleCount)} ml/${T(`bottle`, `biberão`, `biberón`, `biberon`, `Fläschchen`, `biberon`)})`
    : '';

  html += `<tr><td>${T(`Bottles`, `Biberões`, `Biberones`, `Biberons`, `Fläschchen`, `Biberon`)}</td><td><b>${totalBottleCount}</b> · <b>${totalBottleMl} ml ${T(`total`, `total`, `total`, `total`, `gesamt`, `totale`)}</b>${escapeHtml(bottleBreakdown)} · ${Math.round(totalBottleMl / days.length)} ml/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)}</td></tr>`;
  html += `<tr><td>${T(`Sleep a day`, `Sono por dia`, `Sueño al día`, `Sommeil par jour`, `Schlaf pro Tag`, `Sonno al giorno`)}</td><td>${clockFormatDuration(Math.round((sum('sleep') * 60) / days.length))}</td></tr>`;
  html += `<tr><td>${T(`Diapers a day (wet / dirty)`, `Fraldas por dia (xixi / cocó)`, `Pañales al día (pis / caca)`, `Couches par jour (pipi / selles)`, `Windeln pro Tag (nass / Stuhl)`, `Pannolini al giorno (pipì / cacca)`)}</td><td>${(sum('wet') / days.length).toFixed(1)} / ${(sum('dirty') / days.length).toFixed(1)}</td></tr>`;

  const poops = reportPoopSummary(rows);

  if (poops.text !== '') {
    html += `<tr><td>${T(`Poop colour`, `Cor do cocó`, `Color de la caca`, `Couleur des selles`, `Stuhlfarbe`, `Colore della cacca`)}</td><td>${escapeHtml(poops.text)}${poops.warnDays.length > 0 ? `<div class="report-warn">${escapeHtml(T(`Worth showing the doctor: `, `Para mostrar ao pediatra: `, `Para enseñar al pediatra: `, `À montrer au pédiatre : `, `Dem Kinderarzt zeigen: `, `Da mostrare al pediatra: `))}${poops.warnDays.map(function (row) {
      return escapeHtml(`${poopColorName(row.poop)} ${dmy(row.day)}`);
    }).join(', ')}</div>` : ''}</td></tr>`;
  }

  const firstDay = days[0];
  const periodMood = moreList('mood').filter(function (item) {
    return clockDayNumber(item.start) >= firstDay;
  }).sort(function (a, b) {
    return b.start - a.start;
  });
  const periodMoodSum = reportMoodSummary(periodMood);

  if (periodMood.length > 0) {
    const intBit = periodMoodSum.intensityText ? ` · ${periodMoodSum.intensityText}` : '';

    html += `<tr><td>${T(`Mood & symptoms`, `Disposição e sintomas`, `Ánimo y síntomas`, `Humeur et symptômes`, `Befinden & Symptome`, `Umore e sintomi`)}</td><td><b>${periodMood.length}</b> · ${escapeHtml(periodMoodSum.text + intBit)}${periodMoodSum.warnItems.length > 0 ? `<div class="report-warn">${escapeHtml(T(`Intense / fever: `, `Intenso / febre: `, `Intenso / fiebre: `, `Intense / fièvre : `, `Stark / Fieber: `, `Intenso / febbre: `))}${escapeHtml(periodMoodSum.warnItems.slice(0, 6).join(', '))}</div>` : ''}</td></tr>`;
  }
  html += `<tr><td>${T(`Vitamin D days`, `Dias com vitamina D`, `Días con vitamina D`, `Jours avec vitamine D`, `Tage mit Vitamin D`, `Giorni con vitamina D`)}</td><td><b>${sum('vitd')}</b> / ${days.length} (${Math.round((sum('vitd') * 100) / days.length)}%)</td></tr>`;
  if (growth) {
    html += `<tr><td>${T(`Last measurement`, `Última medição`, `Última medición`, `Dernière mesure`, `Letzte Messung`, `Ultima misurazione`)} (${shortDate(growth.start)})</td><td>${[growth.weight ? `${(growth.weight / 1000).toFixed(2)} kg ${growthPercentileText(growth, 'weight')}` : '', growth.length ? `${growth.length / 10} cm ${growthPercentileText(growth, 'length')}` : '', growth.head ? `⌀ ${growth.head / 10} cm ${growthPercentileText(growth, 'head')}` : ''].filter(Boolean).join(' · ')}</td></tr>`;
  }
  html += `<tr><td>${T(`Vaccine visits marked done`, `Vacinas marcadas como feitas`, `Vacunas marcadas`, `Vaccins notés`, `Impftermine erledigt`, `Vaccini segnati`)}</td><td>${done} / ${vaccines().filter(function (vaccine) {
    return vaccine.months <= ageMonths;
  }).length}</td></tr></table>`;

  html += `<h2>${T(`Day by day`, `Dia a dia`, `Día a día`, `Jour par jour`, `Tag für Tag`, `Giorno per giorno`)}</h2><div class="table-scroll"><table class="report-daily-table"><colgroup><col style="width:10%"><col style="width:6%"><col style="width:12%"><col style="width:5.5%"><col style="width:5%"><col style="width:5%"><col style="width:6.5%"><col style="width:4.5%"><col style="width:4.5%"><col style="width:14%"><col style="width:17%"><col style="width:10%"></colgroup><tr>${reportHeaders().map(function (head) {
    return `<th>${escapeHtml(head)}</th>`;
  }).join('')}</tr>`;
  for (const row of rows.slice().reverse()) {
    const moodCell = row.moodCount > 0
      ? (row.moodWarn ? `<b>${escapeHtml(row.moodText)}</b>` : escapeHtml(row.moodText))
      : '';

    html += `<tr><td>${escapeHtml(dayName(row.day))}</td><td>${row.breastFeeds}</td><td>${escapeHtml(reportBottleDayText(row))}</td><td>${row.minutes}</td><td>${row.left}</td><td>${row.right}</td><td>${row.sleep}</td><td>${row.wet}</td><td>${row.dirty}</td><td>${reportPoopCell(row)}</td><td>${moodCell}</td><td>${row.vitd ? (row.vitdTime ? `✓ ${escapeHtml(timeOf(row.vitdTime))}` : '✓') : ''}</td></tr>`;
  }
  html += `<tr class="report-total-row"><td>${T(`Total`, `Total`, `Total`, `Total`, `Gesamt`, `Totale`)}</td><td>${totalBreast}</td><td>${totalBottleCount} (${totalBottleMl} ml)</td><td>${sum('minutes')}</td><td>${sum('left')}</td><td>${sum('right')}</td><td>${sum('sleep')}</td><td>${sum('wet')}</td><td>${sum('dirty')}</td><td></td><td>${sum('moodCount')}</td><td>${sum('vitd')}</td></tr>`;
  html += '</table></div>';

  // Detailed chronological list of every breastfeed and bottle in the period
  const detailEntries = history.filter(function (item) {
    return clockDayNumber(item.start) >= firstDay;
  }).map(function (record) {
    return { start: record.start, kind: 'breast', record: record };
  }).concat(moreList('bottles').filter(function (item) {
    return clockDayNumber(item.start) >= firstDay;
  }).map(function (record) {
    return { start: record.start, kind: 'bottle', record: record };
  })).sort(function (a, b) {
    return b.start - a.start;
  });

  if (detailEntries.length > 0) {
    html += `<h2>${T(`Feedings detail (breastfeeds & bottles)`, `Detalhe de mamadas e biberões`, `Detalle de tomas y biberones`, `Détail des tétées et biberons`, `Details zu Stillen & Fläschchen`, `Dettaglio poppate e biberon`)}</h2><div class="table-scroll"><table><tr>`;
    html += `<th>${escapeHtml(T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`))}</th>`;
    html += `<th>${escapeHtml(T(`Type`, `Tipo`, `Tipo`, `Type`, `Typ`, `Tipo`))}</th>`;
    html += `<th>${escapeHtml(T(`Details`, `Detalhe`, `Detalle`, `Détail`, `Details`, `Dettaglio`))}</th>`;
    html += `<th>${escapeHtml(T(`Amount / Time`, `Quantidade / Tempo`, `Cantidad / Tiempo`, `Quantité / Durée`, `Menge / Dauer`, `Quantità / Durata`))}</th></tr>`;

    for (const entry of detailEntries) {
      if (entry.kind === 'bottle') {
        const b = entry.record;
        const kindLabel = b.kind === 'formula'
          ? T(`Formula`, `Fórmula`, `Fórmula`, `Lait inf.`, `Pre`, `Artificiale`)
          : T(`Breast milk`, `Leite materno`, `Leche materna`, `Lait maternel`, `Muttermilch`, `Latte materno`);

        html += `<tr><td>${escapeHtml(formatWhen(b.start))}</td><td><span class="report-badge bottle">${escapeHtml(T(`Bottle`, `Biberão`, `Biberón`, `Biberon`, `Fläschchen`, `Biberon`))}</span></td><td>${escapeHtml(kindLabel)}</td><td><b>${b.ml} ml</b></td></tr>`;
      } else {
        const r = entry.record;
        const lMin = Math.round(r.left / 60);
        const rMin = Math.round(r.right / 60);
        const totMin = Math.round((r.left + r.right) / 60);
        const burpTag = r.burp ? ` · ${T(`burp`, `arroto`, `eructo`, `rot`, `Bäuerchen`, `ruttino`)} ✓` : '';

        html += `<tr><td>${escapeHtml(formatWhen(r.start))}</td><td><span class="report-badge breast">${escapeHtml(T(`Breastfeed`, `Mamada`, `Toma pecho`, `Tétée`, `Stillen`, `Poppata`))}</span></td><td>${escapeHtml(`${sideName(SIDE_LEFT)} ${lMin} min · ${sideName(SIDE_RIGHT)} ${rMin} min${burpTag}`)}</td><td><b>${totMin} min</b></td></tr>`;
      }
    }
    html += `<tr class="report-total-row"><td colspan="2">${escapeHtml(T(`Total`, `Total`, `Total`, `Total`, `Gesamt`, `Totale`))}</td><td>${totalBreast} ${escapeHtml(T(`breastfeeds`, `mamadas`, `tomas pecho`, `tétées`, `Stillmahlzeiten`, `poppate`))} · ${totalBottleCount} ${escapeHtml(T(`bottles`, `biberões`, `biberones`, `biberons`, `Fläschchen`, `biberon`))}</td><td>${sum('minutes')} min · ${totalBottleMl} ml</td></tr>`;
    html += '</table></div>';
  }

  // Detailed chronological list of diapers in the period
  const periodDiapers = moreList('diapers').filter(function (item) {
    return clockDayNumber(item.start) >= firstDay;
  }).sort(function (a, b) {
    return b.start - a.start;
  });

  if (periodDiapers.length > 0) {
    html += `<h2>${T(`Diapers detail`, `Detalhe de fraldas`, `Detalle de pañales`, `Détail des couches`, `Windeldetails`, `Dettaglio pannolini`)}</h2><div class="table-scroll"><table><tr>`;
    html += `<th>${escapeHtml(T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`))}</th>`;
    html += `<th>${escapeHtml(T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`))}</th>`;
    html += `<th>${escapeHtml(T(`Poop`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`))}</th>`;
    html += `<th>${escapeHtml(T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`))}</th></tr>`;

    for (const d of periodDiapers) {
      const peeHtml = d.wet
        ? `<span class="poop-dot${peeColor(d.peeColor).warn ? ' warn' : ''}" style="background:${peeColor(d.peeColor).hex}"></span> ${escapeHtml([optionLabel(peeAmountOptions(), d.peeAmount), peeColorName(d.peeColor)].filter(Boolean).join(' · '))}`
        : '';
      const pWarn = d.dirty && poopWarn(d.poopColor, clockDayNumber(d.start));
      const poopHtml = d.dirty
        ? `<span class="poop-dot${pWarn ? ' warn' : ''}" style="background:${poopColor(d.poopColor).hex}"></span> ${pWarn ? '<b>' : ''}${escapeHtml([poopColorName(d.poopColor), optionLabel(poopTextureOptions(), d.poopTexture), optionLabel(poopAmountOptions(), d.poopAmount)].filter(Boolean).join(' · '))}${pWarn ? '</b>' : ''}`
        : '';

      html += `<tr><td>${escapeHtml(formatWhen(d.start))}</td><td>${peeHtml}</td><td>${poopHtml}</td><td>${escapeHtml(d.note || '')}</td></tr>`;
    }
    html += '</table></div>';
  }

  // Detailed chronological list of mood / symptoms in the period
  if (periodMood.length > 0) {
    html += `<h2>${T(`Mood & symptoms detail`, `Detalhe de disposição e sintomas`, `Detalle de ánimo y síntomas`, `Détail humeur et symptômes`, `Befinden & Symptome`, `Dettaglio umore e sintomi`)}</h2><div class="table-scroll"><table><tr>`;
    html += `<th>${escapeHtml(T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Uhrzeit`, `Data e ora`))}</th>`;
    html += `<th>${escapeHtml(T(`Mood / symptoms`, `Disposição / sintomas`, `Ánimo / síntomas`, `Humeur / symptômes`, `Befinden / Symptome`, `Umore / sintomi`))}</th>`;
    html += `<th>${escapeHtml(T(`Intensity`, `Intensidade`, `Intensidad`, `Intensité`, `Intensität`, `Intensità`))}</th>`;
    html += `<th>${escapeHtml(T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`))}</th></tr>`;

    for (const m of periodMood) {
      const tagsText = moodTagsList(m).map(moodTagName).join(', ');
      const badge = m.intensity && moodHasSymptom(moodTagsList(m))
        ? `<span class="report-badge ${m.intensity}">${escapeHtml(moodIntensityName(m.intensity))}</span>`
        : (moodTagsList(m).indexOf('calm') >= 0 ? `<span class="report-badge calm">${escapeHtml(moodTagName('calm'))}</span>` : '');

      html += `<tr><td>${escapeHtml(formatWhen(m.start))}</td><td>${escapeHtml(tagsText)}</td><td>${badge}</td><td>${escapeHtml(m.note || '')}</td></tr>`;
    }
    html += '</table></div>';
  }

  // Detailed chronological list of Vitamin D in the period
  const periodVitd = vitdAllEntries().filter(function (item) {
    return item.day >= firstDay;
  });

  if (periodVitd.length > 0) {
    html += `<h2>${T(`Vitamin D detail`, `Detalhe de Vitamina D`, `Detalle de Vitamina D`, `Détail Vitamine D`, `Vitamin-D-Details`, `Dettaglio Vitamina D`)}</h2><div class="table-scroll"><table><tr>`;
    html += `<th>${escapeHtml(T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`))}</th>`;
    html += `<th>${escapeHtml(T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`))}</th>`;
    html += `<th>${escapeHtml(T(`Status`, `Estado`, `Estado`, `Statut`, `Status`, `Stato`))}</th></tr>`;

    for (const v of periodVitd) {
      html += `<tr><td>${escapeHtml(dmy(v.day))}</td><td>${escapeHtml(v.start ? timeOf(v.start) : '—')}</td><td>${escapeHtml(T(`Given ✓`, `Dada ✓`, `Dada ✓`, `Donnée ✓`, `Gegeben ✓`, `Data ✓`))}</td></tr>`;
    }
    html += '</table></div>';
  }
  page.insertAdjacentHTML('beforeend', html);
}

function reportShow(root) {
  const box = card(root, 'page-card', 40);

  label(box, 'small muted', T(`A summary of the last days to show at the appointment, print or save as PDF, or export as CSV.`, `Um resumo dos últimos dias para mostrar na consulta: imprime ou guarda em PDF, ou exporta em CSV.`, `Un resumen de los últimos días para la consulta: imprime o guarda en PDF, o exporta en CSV.`, `Un résumé des derniers jours pour la consultation : imprimez, enregistrez en PDF ou exportez en CSV.`, `Eine Übersicht der letzten Tage für den Termin: drucken, als PDF speichern oder als CSV exportieren.`, `Un riepilogo degli ultimi giorni per la visita: stampa, salva in PDF o esporta in CSV.`));
  choiceRow(box, [[7, T(`7 days`, `7 dias`, `7 días`, `7 jours`, `7 Tage`, `7 giorni`)], [14, T(`14 days`, `14 dias`, `14 días`, `14 jours`, `14 Tage`, `14 giorni`)], [30, T(`30 days`, `30 dias`, `30 días`, `30 jours`, `30 Tage`, `30 giorni`)]], reportDays, function (value) {
    reportDays = value;
  });
  button(box, 'primary', T(`See the report`, `Ver relatório`, `Ver informe`, `Voir le rapport`, `Bericht ansehen`, `Vedi il resoconto`), function () {
    clickSound();
    reportOpen();
  });
}

pageRegister('report', {
  icon: 'art_phone',
  title: function () {
    return T(`Report for the doctor`, `Relatório para o pediatra`, `Informe para el pediatra`, `Rapport pour le pédiatre`, `Bericht für den Kinderarzt`, `Resoconto per il pediatra`);
  },
  note: function () {
    return T(`Print, PDF or CSV`, `Imprimir, PDF ou CSV`, `Imprimir, PDF o CSV`, `Imprimer, PDF ou CSV`, `Drucken, PDF oder CSV`, `Stampa, PDF o CSV`);
  },
  show: reportShow,
});

// ---------------------------------------------------------------- PDF and ZIP writers (no library)

const PDF_W = 595.28;
const PDF_H = 841.89;
const PDF_MARGIN = 40;
// Characters of the standard fonts' WinAnsi encoding outside Latin-1
const WIN_ANSI = { '€': 128, '‚': 130, 'ƒ': 131, '„': 132, '…': 133, '†': 134, '‡': 135, 'ˆ': 136, '‰': 137, 'Š': 138, '‹': 139, 'Œ': 140, 'Ž': 142, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '˜': 152, '™': 153, 'š': 154, '›': 155, 'œ': 156, 'ž': 158, 'Ÿ': 159 };
const PDF_REPLACE = { '→': '->', '✓': 'v', '⌀': 'Ø', '✕': 'x', '≤': '<=', '≥': '>=', '♡': '<3' };

// A PDF string in the WinAnsi encoding of Helvetica, escaped so the file stays plain ASCII
function pdfString(text) {
  let out = '(';

  for (const original of String(text)) {
    for (const c of PDF_REPLACE[original] || original) {
      let code = WIN_ANSI[c] || c.charCodeAt(0);

      if (code > 255 || (code >= 128 && code < 160 && !WIN_ANSI[c])) {
        code = 63;
      }
      if (c === '(' || c === ')' || c === '\\') {
        out += '\\' + c;
      } else if (code < 32 || code > 126) {
        out += '\\' + code.toString(8).padStart(3, '0');
      } else {
        out += String.fromCharCode(code);
      }
    }
  }
  return out + ')';
}

// Helvetica widths (in 1/1000 of the size), close enough to align and wrap
function pdfWidth(text, size, bold) {
  let units = 0;

  for (const c of String(text)) {
    if ('ijl.,:;|!\''.indexOf(c) >= 0) {
      units += 240;
    } else if ('ftrI()[]-/ '.indexOf(c) >= 0) {
      units += 300;
    } else if (c >= '0' && c <= '9') {
      units += 556;
    } else if ('mwMW'.indexOf(c) >= 0) {
      units += 860;
    } else if (c.toUpperCase() === c && c.toLowerCase() !== c) {
      units += 690;
    } else {
      units += 530;
    }
  }
  return (units * size * (bold ? 1.06 : 1)) / 1000;
}

function pdfRgb(color) {
  const value = parseInt(color.slice(1), 16);

  return `${(((value >> 16) & 255) / 255).toFixed(3)} ${(((value >> 8) & 255) / 255).toFixed(3)} ${((value & 255) / 255).toFixed(3)}`;
}

function asciiBytes(text) {
  const bytes = new Uint8Array(text.length);

  for (let i = 0; i < text.length; i++) {
    bytes[i] = text.charCodeAt(i) & 255;
  }
  return bytes;
}

function dataUrlBytes(url) {
  const raw = window.atob(url.slice(url.indexOf(',') + 1));
  const bytes = new Uint8Array(raw.length);

  for (let i = 0; i < raw.length; i++) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
}

// Width, height and colour channels of a JPEG (its SOF marker)
function jpegInfo(bytes) {
  let i = 2;

  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) {
      i++;
      continue;
    }

    const marker = bytes[i + 1];

    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: (bytes[i + 5] << 8) | bytes[i + 6], width: (bytes[i + 7] << 8) | bytes[i + 8], channels: bytes[i + 9] };
    }
    i += 2 + ((bytes[i + 2] << 8) | bytes[i + 3]);
  }
  return null;
}

// A4 pages with Helvetica text, lines, filled boxes and JPEG pictures; y grows downwards
function PdfDoc() {
  this.pages = [];
  this.images = [];
  this.ops = null;
}

PdfDoc.prototype.addPage = function () {
  this.ops = [];
  this.pages.push(this.ops);
};

PdfDoc.prototype.text = function (x, y, text, size, options) {
  const opts = options || {};
  const width = pdfWidth(text, size, opts.bold);
  let left = x;

  if (opts.align === 'right') {
    left = x - width;
  } else if (opts.align === 'center') {
    left = x - width / 2;
  }
  this.ops.push(`BT /${opts.bold ? 'F2' : 'F1'} ${size} Tf ${pdfRgb(opts.color || '#333333')} rg ${left.toFixed(2)} ${(PDF_H - y).toFixed(2)} Td ${pdfString(text)} Tj ET`);
};

PdfDoc.prototype.rect = function (x, y, w, h, color) {
  this.ops.push(`${pdfRgb(color)} rg ${x.toFixed(2)} ${(PDF_H - y - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
};

PdfDoc.prototype.line = function (x1, y1, x2, y2, color, width) {
  this.ops.push(`${pdfRgb(color)} RG ${width || 1} w ${x1.toFixed(2)} ${(PDF_H - y1).toFixed(2)} m ${x2.toFixed(2)} ${(PDF_H - y2).toFixed(2)} l S`);
};

PdfDoc.prototype.polyline = function (points, color, width, dash) {
  if (points.length < 2) {
    return;
  }
  this.ops.push(`${pdfRgb(color)} RG ${width || 1} w ${dash ? '[3 2] 0 d' : '[] 0 d'} ` + points.map(function (point, i) {
    return `${point[0].toFixed(2)} ${(PDF_H - point[1]).toFixed(2)} ${i === 0 ? 'm' : 'l'}`;
  }).join(' ') + ' S [] 0 d');
};

PdfDoc.prototype.image = function (bytes, x, y, w, h) {
  const info = jpegInfo(bytes);

  if (info === null) {
    return;
  }

  const name = 'Im' + (this.images.length + 1);

  this.images.push({ name: name, bytes: bytes, info: info });
  this.ops.push(`q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${(PDF_H - y - h).toFixed(2)} cm /${name} Do Q`);
};

PdfDoc.prototype.output = function (title) {
  const chunks = [];
  const offsets = [];
  let size = 0;
  const put = function (part) {
    const bytes = typeof part === 'string' ? asciiBytes(part) : part;

    chunks.push(bytes);
    size += bytes.length;
  };
  const objects = [];
  const reserve = function () {
    objects.push(null);
    return objects.length;
  };
  const catalog = reserve();
  const pagesId = reserve();
  const font1 = reserve();
  const font2 = reserve();
  const info = reserve();
  const imageIds = this.images.map(function () {
    return reserve();
  });
  const pageIds = [];
  const contentIds = [];

  for (let i = 0; i < this.pages.length; i++) {
    pageIds.push(reserve());
    contentIds.push(reserve());
  }

  const xobjects = this.images.map(function (image, i) {
    return `/${image.name} ${imageIds[i]} 0 R`;
  }).join(' ');
  const resources = `<< /Font << /F1 ${font1} 0 R /F2 ${font2} 0 R >>${xobjects ? ` /XObject << ${xobjects} >>` : ''} >>`;

  objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map(function (id) {
    return `${id} 0 R`;
  }).join(' ')}] /Count ${pageIds.length} >>`;
  objects[font1 - 1] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objects[font2 - 1] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  objects[info - 1] = `<< /Title ${pdfString(title || 'Baby Feed Care')} /Producer (Baby Feed Care) >>`;
  this.images.forEach(function (image, i) {
    objects[imageIds[i] - 1] = { head: `<< /Type /XObject /Subtype /Image /Width ${image.info.width} /Height ${image.info.height} /ColorSpace /${image.info.channels === 1 ? 'DeviceGray' : 'DeviceRGB'} /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.bytes.length} >>`, data: image.bytes };
  });
  this.pages.forEach(function (ops, i) {
    const stream = ops.join('\n');

    objects[pageIds[i] - 1] = `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PDF_W} ${PDF_H}] /Resources ${resources} /Contents ${contentIds[i]} 0 R >>`;
    objects[contentIds[i] - 1] = { head: `<< /Length ${stream.length} >>`, data: asciiBytes(stream) };
  });

  put('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
  objects.forEach(function (object, i) {
    offsets.push(size);
    put(`${i + 1} 0 obj\n`);
    if (typeof object === 'string') {
      put(object + '\nendobj\n');
    } else {
      put(object.head + '\nstream\n');
      put(object.data);
      put('\nendstream\nendobj\n');
    }
  });

  const xref = size;

  put(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  for (const offset of offsets) {
    put(`${String(offset).padStart(10, '0')} 00000 n \n`);
  }
  put(`trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(size);
  let at = 0;

  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
};

// A report on top of PdfDoc: a pink band with the title on every page, a cursor, headings,
// paragraphs and tables that continue on a new page
function PdfReport(title, subtitle) {
  this.doc = new PdfDoc();
  this.title = title;
  this.subtitle = subtitle;
  this.page = 0;
  this.y = 0;
  this.newPage();
}

PdfReport.prototype.newPage = function () {
  const doc = this.doc;

  doc.addPage();
  this.page++;
  doc.rect(0, 0, PDF_W, 66, '#ffe3ee');
  doc.text(PDF_MARGIN, 32, this.title, 18, { bold: true, color: '#e0507f' });
  doc.text(PDF_MARGIN, 52, this.subtitle, 10, { color: '#8a5a6f' });
  doc.text(PDF_MARGIN, PDF_H - 22, 'Baby Feed Care', 8, { color: '#aaaaaa' });
  doc.text(PDF_W - PDF_MARGIN, PDF_H - 22, String(this.page), 8, { color: '#aaaaaa', align: 'right' });
  this.y = 92;
};

PdfReport.prototype.ensure = function (height) {
  if (this.y + height > PDF_H - 48) {
    this.newPage();
    return true;
  }
  return false;
};

PdfReport.prototype.heading = function (text) {
  this.ensure(48);
  this.y += 10;
  this.doc.text(PDF_MARGIN, this.y + 12, text, 14, { bold: true, color: '#e0507f' });
  this.doc.line(PDF_MARGIN, this.y + 18, PDF_W - PDF_MARGIN, this.y + 18, '#ffc2d6', 1);
  this.y += 30;
};

PdfReport.prototype.para = function (text, size, color, bold, indent) {
  const fontSize = size || 10;
  const left = PDF_MARGIN + (indent || 0);
  const width = PDF_W - PDF_MARGIN - left;
  const words = String(text).split(/\s+/);
  let line = '';
  const flush = function (self) {
    self.ensure(fontSize * 1.5);
    self.doc.text(left, self.y + fontSize, line, fontSize, { color: color || '#333333', bold: bold });
    self.y += fontSize * 1.45;
  };

  for (const word of words) {
    const next = line ? `${line} ${word}` : word;

    if (line && pdfWidth(next, fontSize, bold) > width) {
      flush(this);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) {
    flush(this);
  }
};

function pdfWrap(text, maxWidth, size, bold) {
  const raw = String(text === undefined || text === null ? '' : text);

  if (raw === '') {
    return [''];
  }

  const out = [];

  for (const part of raw.split(/\n/)) {
    const words = part.split(/\s+/).filter(Boolean);

    if (words.length === 0) {
      out.push('');
      continue;
    }

    let line = '';

    for (const word of words) {
      const next = line ? `${line} ${word}` : word;

      if (!line || pdfWidth(next, size, bold) <= maxWidth) {
        line = next;
      } else {
        out.push(line);
        if (pdfWidth(word, size, bold) <= maxWidth) {
          line = word;
        } else {
          let chunk = '';

          for (const ch of word) {
            if (chunk && pdfWidth(chunk + ch, size, bold) > maxWidth) {
              out.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          line = chunk;
        }
      }
    }
    if (line) {
      out.push(line);
    }
  }
  return out.length ? out : [''];
}

// widths are fractions of the line; numbers are right aligned when align[i] is 'r'
PdfReport.prototype.table = function (headers, rows, widths, align) {
  const total = PDF_W - 2 * PDF_MARGIN;
  const xs = [];
  let x = PDF_MARGIN;

  for (const fraction of widths) {
    xs.push(x);
    x += fraction * total;
  }

  const self = this;
  const fontSize = 8;
  const lineH = 10.5;
  const measureRow = function (row, bold) {
    const wrapped = row.map(function (value, i) {
      const room = Math.max(12, widths[i] * total - 6);

      return pdfWrap(value, room, fontSize, bold);
    });
    const maxLines = wrapped.reduce(function (m, lines) {
      return Math.max(m, lines.length);
    }, 1);

    return { wrapped: wrapped, height: maxLines * lineH + 5 };
  };
  const drawRow = function (measured, bold, background) {
    if (background) {
      self.doc.rect(PDF_MARGIN, self.y, total, measured.height, background);
    }
    measured.wrapped.forEach(function (lines, i) {
      const right = align && align[i] === 'r';
      const anchor = right ? xs[i] + widths[i] * total - 3 : xs[i] + 3;

      lines.forEach(function (line, li) {
        self.doc.text(anchor, self.y + 10.5 + li * lineH, line, fontSize, { bold: bold, color: bold ? '#8a3a5c' : '#333333', align: right ? 'right' : 'left' });
      });
    });
    self.y += measured.height;
  };
  const headMeasured = headers ? measureRow(headers, true) : null;
  const head = function () {
    if (headMeasured) {
      drawRow(headMeasured, true, '#fff0f5');
    }
  };

  this.ensure(headMeasured ? headMeasured.height + 24 : 40);
  head();
  rows.forEach(function (row, i) {
    const measured = measureRow(row, false);

    if (self.ensure(measured.height)) {
      head();
    }
    drawRow(measured, false, i % 2 ? '#fcf7f9' : null);
  });
  this.y += 6;
};

PdfReport.prototype.output = function () {
  return this.doc.output(this.title);
};

// ZIP with stored files (no compression): [{ name, bytes }] -> Blob
const CRC_TABLE = (function () {
  const table = new Uint32Array(256);

  for (let n = 0; n < 256; n++) {
    let c = n;

    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;

  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zipBlob(files) {
  const encoder = new TextEncoder();
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts = [];
  const central = [];
  let offset = 0;

  for (const file of files) {
    const name = encoder.encode(file.name);
    const crc = crc32(file.bytes);
    const local = new DataView(new ArrayBuffer(30));

    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(8, 0, true);
    local.setUint16(10, time, true);
    local.setUint16(12, date, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, file.bytes.length, true);
    local.setUint32(22, file.bytes.length, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);
    parts.push(local.buffer, name, file.bytes);

    const entry = new DataView(new ArrayBuffer(46));

    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    entry.setUint16(6, 20, true);
    entry.setUint16(8, 0x0800, true);
    entry.setUint16(10, 0, true);
    entry.setUint16(12, time, true);
    entry.setUint16(14, date, true);
    entry.setUint32(16, crc, true);
    entry.setUint32(20, file.bytes.length, true);
    entry.setUint32(24, file.bytes.length, true);
    entry.setUint16(28, name.length, true);
    entry.setUint32(42, offset, true);
    central.push(entry.buffer, name);
    offset += 30 + name.length + file.bytes.length;
  }

  const centralSize = central.reduce(function (sum, part) {
    return sum + (part.byteLength !== undefined ? part.byteLength : part.length);
  }, 0);
  const end = new DataView(new ArrayBuffer(22));

  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob(parts.concat(central, [end.buffer]), { type: 'application/zip' });
}

function downloadBlob(blob, name) {
  const link = document.createElement('a');

  link.href = URL.createObjectURL(blob);
  link.download = name;
  document.body.appendChild(link);
  link.click();
  setTimeout(function () {
    URL.revokeObjectURL(link.href);
    link.remove();
  }, 4000);
}

// ---------------------------------------------------------------- Full history: PDFs and photos in a ZIP

function fileSafe(text) {
  return plainText(text).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || T('baby', 'bebe', 'bebe', 'bebe', 'baby', 'bebe');
}

function dmyFile(dayNumber) {
  return dmy(dayNumber).replace(/\//g, '-');
}

// Month k of life (k = 1 is the first): its first and last day
function lifeMonth(k) {
  const start = function (index) {
    const month = config.birth_month - 1 + index;
    const year = config.birth_year + Math.floor(month / 12);
    const real = (month % 12) + 1;

    return dayNumberOf(year, real, Math.min(config.birth_day, clockDaysInMonth(year, real)));
  };

  return { first: start(k - 1), last: start(k) - 1 };
}

function ordinalMonth(k) {
  return T(`Month ${k}`, `${k}.º mês`, `Mes ${k}`, `${k}${k === 1 ? 'er' : 'e'} mois`, `${k}. Monat`, `${k}° mese`);
}

// The baby's face on a soft circle, as a JPEG for the cover
function faceJpeg() {
  return new Promise(function (resolve) {
    const canvas = document.createElement('canvas');
    const g = canvas.getContext('2d');
    const img = new Image();

    canvas.width = 240;
    canvas.height = 240;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 240, 240);
    g.fillStyle = '#ffe3ee';
    g.beginPath();
    g.arc(120, 120, 116, 0, Math.PI * 2);
    g.fill();
    img.onload = function () {
      g.drawImage(img, 30, 30, 180, 180);
      resolve(dataUrlBytes(canvas.toDataURL('image/jpeg', 0.9)));
    };
    img.onerror = function () {
      resolve(null);
    };
    img.src = art(config.gender === GENDER_GIRL ? 'art_girl_happy' : 'art_boy_happy');
  });
}

function historyRange() {
  const born = babyBornDay();
  const today = todayNumber();

  return { first: Math.min(born, today), last: today };
}

function sumBy(list, valueOf) {
  return list.reduce(function (sum, item) {
    return sum + valueOf(item);
  }, 0);
}

function inDays(list, first, last) {
  return list.filter(function (record) {
    const day = clockDayNumber(record.start);

    return day >= first && day <= last;
  });
}

function minutes(seconds) {
  return Math.round(seconds / 60);
}

function historyMainPdf(face) {
  const range = historyRange();
  const daysCount = Math.max(1, range.last - range.first + 1);
  const allDaysList = [];

  for (let d = range.first; d <= range.last; d++) {
    allDaysList.push(d);
  }

  const allRows = reportRows(allDaysList);
  const feeds = inDays(history, range.first, range.last);
  const allNaps = inDays(naps, range.first, range.last);
  const bottles = inDays(moreList('bottles'), range.first, range.last);
  const pumped = inDays(moreList('pump'), range.first, range.last);
  const detailDiapers = inDays(moreList('diapers'), range.first, range.last);
  const allMood = inDays(moreList('mood'), range.first, range.last);
  const dayRecords = days.filter(function (record) {
    return record.day >= range.first && record.day <= range.last;
  });
  const stock = stockList();
  const stockFridge = stock.filter(function (item) {
    return item.place === 'fridge';
  });
  const stockFreezer = stock.filter(function (item) {
    return item.place === 'freezer';
  });
  const fridgeMl = sumBy(stockFridge, function (item) {
    return item.ml;
  });
  const freezerMl = sumBy(stockFreezer, function (item) {
    return item.ml;
  });
  const diaryAll = moreList('diary').slice().reverse();
  const photoCount = diaryAll.filter(function (item) {
    return Boolean(item.photo);
  }).length;
  const ageMonths = Math.max(0, Math.floor(ageMonthsAt(clockNow())));
  const vacDone = vaccines().filter(vaccineDone).length;
  const vacDue = vaccines().filter(function (vaccine) {
    return vaccine.months <= ageMonths;
  }).length;
  const report = new PdfReport(
    T(`The story of ${config.name}`, `A história de ${config.name}`, `La historia de ${config.name}`, `L'histoire de ${config.name}`, `Die Geschichte von ${config.name}`, `La storia di ${config.name}`),
    T(`Full history`, `História completa`, `Historia completa`, `Histoire complète`, `Ganze Geschichte`, `Storia completa`) + ` · ${dmy(range.first)} - ${dmy(range.last)} (${daysCount} ${wordDay(daysCount)})`
  );
  const doc = report.doc;

  if (face) {
    doc.image(face, PDF_W - PDF_MARGIN - 110, 84, 110, 110);
  }
  report.para(config.name, 24, '#e0507f', true);
  report.para(`${config.gender === GENDER_GIRL ? T(`Girl`, `Menina`, `Niña`, `Fille`, `Mädchen`, `Bambina`) : T(`Boy`, `Menino`, `Niño`, `Garçon`, `Junge`, `Bambino`)} · ${T(`Born`, `Nasceu a`, `Nació el`, `Né(e) le`, `Geboren am`, `Nato il`)} ${dmy(babyBornDay())} · ${clockFormatAge(config.birth_year, config.birth_month, config.birth_day)}`, 10.5);
  report.para(`${T(`Country / schedule`, `País / plano`, `País / calendario`, `Pays / calendrier`, `Land / Impfplan`, `Paese / calendario`)}: ${countryName(config.country)}`, 9, '#666666');
  report.para(`${T(`Made on`, `Feito a`, `Hecho el`, `Fait le`, `Erstellt am`, `Creato il`)} ${dmy(todayNumber())} ${timeOf(clockNow())}`, 9, '#888888');
  report.y = Math.max(report.y, 210);

  report.heading(T(`Since birth`, `Desde o nascimento`, `Desde el nacimiento`, `Depuis la naissance`, `Seit der Geburt`, `Dalla nascita`));

  const leftSeconds = sumBy(feeds, function (record) {
    return record.left;
  });
  const rightSeconds = sumBy(feeds, function (record) {
    return record.right;
  });
  const feedSeconds = leftSeconds + rightSeconds;
  const burpsCount = feeds.filter(function (record) {
    return Boolean(record.burp);
  }).length;
  const totalFeeds = feeds.length + bottles.length;
  const totalBottleMl = sumBy(bottles, function (record) {
    return record.ml;
  });
  const bottleBreastMl = sumBy(bottles, function (record) {
    return record.kind === 'formula' ? 0 : record.ml;
  });
  const bottleFormulaMl = sumBy(bottles, function (record) {
    return record.kind === 'formula' ? record.ml : 0;
  });
  const totalSleepSec = sumBy(allNaps, function (record) {
    return record.seconds;
  });
  const longestNapSec = allNaps.reduce(function (best, record) {
    return Math.max(best, record.seconds || 0);
  }, 0);
  const totalWet = sumBy(dayRecords, function (record) {
    return record.wet;
  });
  const totalDirty = sumBy(dayRecords, function (record) {
    return record.dirty;
  });
  const vitdDays = sumBy(allRows, function (row) {
    return row.vitd;
  });
  const poopsSum = reportPoopSummary(allRows);
  const peeSum = reportPeeSummary(detailDiapers);
  const moodSum = reportMoodSummary(allMood);
  const summary = [
    [T(`Feedings logged`, `Alimentações registadas`, `Tomas registradas`, `Repas notés`, `Mahlzeiten gesamt`, `Pasti registrati`), `${totalFeeds} (${feeds.length} ${T(`breastfeeds`, `mamadas`, `pecho`, `tétées`, `Stillen`, `poppate`)} · ${bottles.length} ${T(`bottles`, `biberões`, `biberones`, `biberons`, `Fläschchen`, `biberon`)}) · ${(totalFeeds / daysCount).toFixed(1)}/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)}`],
    [T(`Breastfeeding time`, `Tempo ao peito`, `Tiempo al pecho`, `Temps au sein`, `Stillzeit`, `Tempo al seno`), `${clockFormatDuration(feedSeconds)} · ${T(`avg`, `média`, `media`, `moy.`, `Ø`, `media`)} ${feeds.length ? clockFormatDuration(Math.round(feedSeconds / feeds.length)) : '-'} · ${T(`burps`, `arrotos`, `eructos`, `rots`, `Bäuerchen`, `ruttini`)} ${burpsCount}/${feeds.length}`],
    [T(`Left / right`, `Esquerda / direita`, `Izquierdo / derecho`, `Gauche / droite`, `Links / rechts`, `Sinistro / destro`), feedSeconds ? `${Math.round((leftSeconds * 100) / feedSeconds)}% (${minutes(leftSeconds)} min) / ${Math.round((rightSeconds * 100) / feedSeconds)}% (${minutes(rightSeconds)} min)` : '-'],
    [T(`Bottles, in all`, `Biberões, no total`, `Biberones, en total`, `Biberons, au total`, `Fläschchen gesamt`, `Biberon in totale`), bottles.length > 0 ? `${bottles.length} · ${totalBottleMl} ml (${T(`avg`, `média`, `media`, `moy.`, `Ø`, `media`)} ${Math.round(totalBottleMl / bottles.length)} ml) · ${T(`Breast milk`, `Materno`, `Materna`, `Maternel`, `Muttermilch`, `Materno`)} ${bottleBreastMl} ml · ${T(`Formula`, `Fórmula`, `Fórmula`, `Lait inf.`, `Pre`, `Artificiale`)} ${bottleFormulaMl} ml` : '0 · 0 ml'],
    [T(`Pumping & stock`, `Extrações e stock`, `Extracciones y reserva`, `Tirages et réserve`, `Abpumpen & Vorrat`, `Estrazioni e scorta`), `${pumped.length} ${T(`sessions`, `extrações`, `extracciones`, `tirages`, `Sitzungen`, `sessioni`)} · ${sumBy(pumped, function (r) {
      return r.ml;
    })} ml | ${T(`Stock`, `Stock`, `Reserva`, `Réserve`, `Vorrat`, `Scorta`)}: ${fridgeMl + freezerMl} ml (${T(`Fridge`, `Frig.`, `Nevera`, `Frigo`, `Kühls.`, `Frigo`)} ${fridgeMl} ml/${stockFridge.length} · ${T(`Freezer`, `Cong.`, `Cong.`, `Cong.`, `Gefr.`, `Freezer`)} ${freezerMl} ml/${stockFreezer.length})`],
    [T(`Sleep`, `Sono`, `Sueño`, `Sommeil`, `Schlaf`, `Sonno`), `${allNaps.length} ${T(`naps`, `sestas`, `siestas`, `siestes`, `Schläfchen`, `nanne`)} · ${clockFormatDuration(totalSleepSec)} total · ${clockFormatDuration(Math.round(totalSleepSec / daysCount))}/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)} · ${T(`avg`, `média`, `media`, `moy.`, `Ø`, `media`)} ${allNaps.length ? clockFormatDuration(Math.round(totalSleepSec / allNaps.length)) : '-'} · ${T(`max`, `máx.`, `máx.`, `max`, `max.`, `max`)} ${longestNapSec ? clockFormatDuration(longestNapSec) : '-'}`],
    [T(`Diapers (wet / dirty)`, `Fraldas (xixi / cocó)`, `Pañales (pis / caca)`, `Couches (pipi / selles)`, `Windeln (nass / Stuhl)`, `Pannolini (pipì / cacca)`), `${totalWet} / ${totalDirty} (${(totalWet / daysCount).toFixed(1)} / ${(totalDirty / daysCount).toFixed(1)}/${T(`day`, `dia`, `día`, `j`, `Tag`, `g`)}) · ${detailDiapers.length} ${T(`detailed`, `detalhadas`, `detallados`, `détaillées`, `detailliert`, `dettagliati`)}`],
    [T(`Poop & pee colours`, `Cores do cocó e xixi`, `Colores caca y pis`, `Couleurs selles/pipi`, `Stuhl- & Urinfarben`, `Colori cacca e pipì`), `${[poopsSum.text ? `${T(`Poop`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`)}: ${poopsSum.text}` : '', peeSum.text ? `${T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`)}: ${peeSum.text}` : ''].filter(Boolean).join(' | ') || '-'}`],
    [T(`Mood & symptoms`, `Disposição e sintomas`, `Ánimo y síntomas`, `Humeur et symptômes`, `Befinden & Symptome`, `Umore e sintomi`), allMood.length > 0 ? `${allMood.length} · ${[moodSum.text, moodSum.intensityText].filter(Boolean).join(' | ')}` : '0'],
    [T(`Vitamin D & vaccines`, `Vitamina D e vacinas`, `Vitamina D y vacunas`, `Vitamine D et vaccins`, `Vitamin D & Impfungen`, `Vitamina D e vaccini`), `${T(`Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`)}: ${vitdDays}/${daysCount} ${T(`days`, `dias`, `días`, `jours`, `Tage`, `giorni`)} (${Math.round((vitdDays * 100) / daysCount)}%) · ${T(`Vaccines`, `Vacinas`, `Vacunas`, `Vaccins`, `Impfungen`, `Vaccini`)}: ${vacDone}/${vacDue}`],
    [T(`Diary`, `Diário`, `Diario`, `Journal`, `Tagebuch`, `Diario`), `${diaryAll.length} ${T(`moments`, `momentos`, `momentos`, `moments`, `Momente`, `momenti`)} · ${photoCount} ${T(`photos`, `fotos`, `fotos`, `photos`, `Fotos`, `foto`)}`],
  ];

  report.table(null, summary, [0.32, 0.68], ['', '']);
  if (poopsSum.warnDays.length > 0 || peeSum.warnDates.length > 0) {
    const warnParts = [];

    if (poopsSum.warnDays.length > 0) {
      warnParts.push(`${T(`Poop`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`)}: ${poopsSum.warnDays.map(function (row) {
        return `${poopColorName(row.poop)} ${dmy(row.day)}`;
      }).join(', ')}`);
    }
    if (peeSum.warnDates.length > 0) {
      warnParts.push(`${T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`)}: ${peeSum.warnDates.join(', ')}`);
    }
    report.para(`${T(`Worth showing the doctor`, `Para mostrar ao pediatra`, `Para enseñar al pediatra`, `À montrer au pédiatre`, `Dem Kinderarzt zeigen`, `Da mostrare al pediatra`)}: ${warnParts.join(' · ')}`, 9, '#b02e20', true);
  }

  const medals = medalsReached().map(function (medal) {
    return medal.kind === 'days' ? `${medal.count} ${T(`days`, `dias`, `días`, `jours`, `Tage`, `giorni`)}` : `${medal.count} ${T(`feeds`, `mamadas`, `tomas`, `tétées`, `Mahlzeiten`, `poppate`)}`;
  });

  if (medals.length) {
    report.para(`${T(`Medals`, `Medalhas`, `Medallas`, `Médailles`, `Medaillen`, `Medaglie`)}: ${medals.join(', ')}`, 9.5, '#8a3a5c', true);
  }
  if (history.length >= HISTORY_LENGTH) {
    report.para(T(`Feeds older than the last ${HISTORY_LENGTH} are no longer kept.`, `As mamadas anteriores às últimas ${HISTORY_LENGTH} já não estão guardadas.`, `Las tomas anteriores a las últimas ${HISTORY_LENGTH} ya no se guardan.`, `Les tétées avant les ${HISTORY_LENGTH} dernières ne sont plus gardées.`, `Ältere Mahlzeiten als die letzten ${HISTORY_LENGTH} sind nicht mehr gespeichert.`, `Le poppate prima delle ultime ${HISTORY_LENGTH} non sono più salvate.`), 8, '#888888');
  }

  // Month by month
  report.heading(T(`Month by month`, `Mês a mês`, `Mes a mes`, `Mois par mois`, `Monat für Monat`, `Mese per mese`));

  const monthRows = [];

  for (let k = 1; lifeMonth(k).first <= range.last; k++) {
    const month = lifeMonth(k);
    const last = Math.min(month.last, range.last);
    const count = last - month.first + 1;
    const monthFeeds = inDays(history, month.first, last);
    const monthBottles = inDays(moreList('bottles'), month.first, last);
    const monthMood = inDays(moreList('mood'), month.first, last);
    let monthVitdCount = 0;

    for (let vd = month.first; vd <= last; vd++) {
      if (vitdGiven(vd)) {
        monthVitdCount++;
      }
    }
    const monthDays = days.filter(function (record) {
      return record.day >= month.first && record.day <= last;
    });

    monthRows.push([
      ordinalMonth(k),
      `${dmy(month.first)} - ${dmy(last)}`,
      ((monthFeeds.length + monthBottles.length) / count).toFixed(1),
      String(Math.round(sumBy(monthBottles, function (record) {
        return record.ml;
      }) / count)),
      String(minutes(sumBy(monthFeeds, function (record) {
        return record.left + record.right;
      }) / count)),
      clockFormatDuration(Math.round(sumBy(inDays(naps, month.first, last), function (record) {
        return record.seconds;
      }) / count)),
      (sumBy(monthDays, function (record) {
        return record.wet;
      }) / count).toFixed(1),
      (sumBy(monthDays, function (record) {
        return record.dirty;
      }) / count).toFixed(1),
      String(monthMood.length),
      `${monthVitdCount}/${count}`,
    ]);
  }
  report.table([
    T(`Month`, `Mês`, `Mes`, `Mois`, `Monat`, `Mese`),
    T(`Days`, `Dias`, `Días`, `Jours`, `Tage`, `Giorni`),
    T(`Feeds/d`, `Mam./d`, `Tom./d`, `Tét./j`, `Mahl./T`, `Pop./g`),
    T(`Bot. ml/d`, `Bib. ml/d`, `Bib. ml/d`, `Bib. ml/j`, `Fl. ml/T`, `Bib. ml/g`),
    T(`Min/d`, `Min/d`, `Min/d`, `Min/j`, `Min/T`, `Min/g`),
    T(`Sleep/d`, `Sono/d`, `Sueño/d`, `Som./j`, `Schl./T`, `Son./g`),
    T(`Wet/d`, `Xixi/d`, `Pis/d`, `Pipi/j`, `Nass/T`, `Pipì/g`),
    T(`Dirty/d`, `Cocó/d`, `Caca/d`, `Sel./j`, `St./T`, `Cac./g`),
    T(`Mood`, `Disp.`, `Ánimo`, `Hum.`, `Bef.`, `Um.`),
    T(`Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`, `Vit. D`),
  ], monthRows, [0.09, 0.21, 0.085, 0.095, 0.08, 0.105, 0.075, 0.075, 0.085, 0.10], ['', '', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r']);

  // Growth
  const growth = moreList('growth').slice().reverse();

  report.heading(T(`Growth`, `Crescimento`, `Crecimiento`, `Croissance`, `Wachstum`, `Crescita`));
  if (growth.length === 0) {
    report.para(T(`No measurements yet.`, `Ainda sem medições.`, `Aún sin mediciones.`, `Pas encore de mesures.`, `Noch keine Messungen.`, `Ancora nessuna misurazione.`), 10, '#888888');
  } else {
    report.table([
      T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`),
      T(`Age`, `Idade`, `Edad`, `Âge`, `Alter`, `Età`),
      `${growthName('weight')} (kg)`,
      `${growthName('length')} (cm)`,
      `${growthName('head')} (cm)`,
    ], growth.map(function (record) {
      const months = Math.max(0, Math.floor(ageMonthsAt(record.start)));

      return [
        dmyOf(record.start),
        months > 0 ? ageWords(months) : T(`first month`, `1.º mês`, `primer mes`, `premier mois`, `erster Monat`, `primo mese`),
        record.weight ? `${(record.weight / 1000).toFixed(2)} ${growthPercentileText(record, 'weight')}` : '',
        record.length ? `${(record.length / 10).toFixed(1)} ${growthPercentileText(record, 'length')}` : '',
        record.head ? `${(record.head / 10).toFixed(1)} ${growthPercentileText(record, 'head')}` : '',
      ];
    }), [0.16, 0.24, 0.2, 0.2, 0.2], ['', '', 'r', 'r', 'r']);
    growthPdfChart(report, growth);
  }

  // Vaccines
  report.heading(T(`Vaccines`, `Vacinas`, `Vacunas`, `Vaccins`, `Impfungen`, `Vaccini`));
  report.table([
    T(`Age`, `Idade`, `Edad`, `Âge`, `Alter`, `Età`),
    T(`Vaccines`, `Vacinas`, `Vacunas`, `Vaccins`, `Impfungen`, `Vaccini`),
    T(`Due`, `Prevista`, `Prevista`, `Prévue`, `Fällig`, `Prevista`),
    T(`Done`, `Feita`, `Puesta`, `Faite`, `Erledigt`, `Fatta`),
  ], vaccines().map(function (vaccine) {
    const done = vaccineDone(vaccine);

    return [ageWords(vaccine.months), vaccine.list, dmy(vaccineDay(vaccine)), done ? dmy(done) : ''];
  }), [0.18, 0.5, 0.16, 0.16], ['', '', '', '']);
  report.para(vaccineNames(), 7.5, '#888888');

  // Current Milk Stock
  if (stock.length > 0) {
    report.heading(`${T(`Current milk stock`, `Stock atual de leite`, `Reserva actual de leche`, `Réserve actuelle de lait`, `Aktueller Milchvorrat`, `Scorta attuale di latte`)} (${fridgeMl + freezerMl} ml)`);
    report.table([
      T(`Date & time`, `Data e hora`, `Fecha y hora`, `Date et heure`, `Datum & Zeit`, `Data e ora`),
      T(`Place`, `Local`, `Lugar`, `Lieu`, `Ort`, `Luogo`),
      'ml',
      T(`Age (days)`, `Idade (dias)`, `Edad (días)`, `Âge (jours)`, `Alter (Tage)`, `Età (giorni)`),
      T(`Status`, `Estado`, `Estado`, `Statut`, `Status`, `Stato`),
    ], stock.map(function (record) {
      const ageDays = todayNumber() - clockDayNumber(record.start);
      const limit = record.place === 'freezer' ? FREEZER_DAYS : FRIDGE_DAYS;
      const statusText = ageDays > limit
        ? T(`Expired`, `Fora de prazo`, `Caducada`, `Expiré`, `Abgelaufen`, `Scaduto`)
        : T(`${limit - ageDays} days left`, `faltam ${limit - ageDays} dias`, `quedan ${limit - ageDays} días`, `encore ${limit - ageDays} jours`, `noch ${limit - ageDays} Tage`, `ancora ${limit - ageDays} giorni`);

      return [`${dmyOf(record.start)} ${timeOf(record.start)}`, placeName(record.place), record.ml, ageDays, statusText];
    }), [0.24, 0.18, 0.14, 0.14, 0.30], ['', '', 'r', 'r', '']);
  }

  // Mood / Disposição summary and highlights (intense or fever)
  if (allMood.length > 0) {
    const highlights = allMood.filter(moodIsWarn).slice().sort(function (a, b) {
      return a.start - b.start;
    });

    report.heading(`${T(`Mood & symptoms`, `Disposição e sintomas`, `Ánimo y síntomas`, `Humeur et symptômes`, `Befinden & Symptome`, `Umore e sintomi`)} (${allMood.length})`);
    report.para(`${[moodSum.text, moodSum.intensityText].filter(Boolean).join(' · ')}`, 9.5, '#555555');
    if (highlights.length > 0) {
      report.para(T(`Intense episodes & fever:`, `Episódios intensos e febre:`, `Episodios intensos y fiebre:`, `Épisodes intenses et fièvre :`, `Starke Episoden & Fieber:`, `Episodi intensi e febbre:`), 9, '#b02e20', true);
      report.table([
        T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`),
        T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`),
        T(`Mood / symptoms`, `Disposição / sintomas`, `Ánimo / síntomas`, `Humeur / symptômes`, `Befinden / Symptome`, `Umore / sintomi`),
        T(`Intensity`, `Intensidade`, `Intensidad`, `Intensité`, `Intensität`, `Intensità`),
        T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`),
      ], highlights.map(function (m) {
        return [dmyOf(m.start), timeOf(m.start), moodTagsList(m).map(moodTagName).join(', '), m.intensity ? moodIntensityName(m.intensity) : '', m.note || ''];
      }), [0.13, 0.11, 0.28, 0.14, 0.34], ['', '', '', '', '']);
    }
  }

  // Diary with the photos
  report.heading(T(`Diary`, `Diário`, `Diario`, `Journal intime`, `Tagebuch`, `Diario`));
  if (diaryAll.length === 0) {
    report.para(T(`No moments yet.`, `Ainda sem momentos.`, `Aún sin momentos.`, `Pas encore de moments.`, `Noch keine Momente.`, `Ancora nessun momento.`), 10, '#888888');
  }
  for (const record of diaryAll) {
    const photo = record.photo ? dataUrlBytes(record.photo) : null;
    const info = photo ? jpegInfo(photo) : null;
    const height = info ? Math.min(150, (200 * info.height) / info.width) : 0;
    const width = info ? (height * info.width) / info.height : 0;
    const months = Math.max(0, Math.floor(ageMonthsAt(record.start)));

    report.ensure(Math.max(height, 60) + 16);

    const top = report.y;

    if (info) {
      doc.image(photo, PDF_MARGIN, top, width, height);
    }

    const textLeft = info ? width + 14 : 0;

    report.para(record.title, 12, '#e0507f', true, textLeft);
    report.para(`${dmyOf(record.start)} ${timeOf(record.start)} · ${months > 0 ? ageWords(months) : T(`first month`, `1.º mês`, `primer mes`, `premier mois`, `erster Monat`, `primo mese`)}`, 9, '#888888', false, textLeft);
    if (record.note) {
      report.para(record.note, 10, '#333333', false, textLeft);
    }
    report.y = Math.max(report.y, top + height) + 14;
  }
  return report.output(`${config.name} - ${T(`Full history`, `História completa`, `Historia completa`, `Histoire complète`, `Ganze Geschichte`, `Storia completa`)}`);
}

// Weight on the WHO bands (0-12 months), drawn with lines
function growthPdfChart(report, growth) {
  const points = growth.filter(function (record) {
    return record.weight;
  }).map(function (record) {
    return [ageMonthsAt(record.start), record.weight / 1000];
  }).filter(function (point) {
    return point[0] >= 0 && point[0] <= 12.5;
  });

  if (points.length === 0) {
    return;
  }

  const doc = report.doc;
  const left = PDF_MARGIN + 30;
  const width = PDF_W - 2 * PDF_MARGIN - 40;
  const height = 170;

  report.ensure(height + 30);

  const top = report.y + 6;
  const low = Math.min(whoValue('weight', 0, -2.4), ...points.map(function (point) {
    return point[1];
  }));
  const high = Math.max(whoValue('weight', 12, 2.4), ...points.map(function (point) {
    return point[1];
  }));
  const x = function (months) {
    return left + (months / 12) * width;
  };
  const y = function (value) {
    return top + height - ((value - low) / (high - low)) * height;
  };

  for (let i = 0; i <= 4; i++) {
    const value = low + ((high - low) * i) / 4;

    doc.line(left, y(value), left + width, y(value), '#eeeeee', 0.6);
    doc.text(left - 4, y(value) + 3, value.toFixed(1), 7, { align: 'right', color: '#888888' });
  }
  for (let m = 0; m <= 12; m += 2) {
    doc.text(x(m), top + height + 12, String(m), 7, { align: 'center', color: '#888888' });
  }
  for (const [p, dash] of [[3, false], [50, true], [97, false]]) {
    const curve = [];

    for (let m = 0; m <= 12; m += 0.5) {
      curve.push([x(m), y(whoValue('weight', m, PERCENTILE_Z[p]))]);
    }
    doc.polyline(curve, '#f2a6c0', dash ? 1.2 : 0.8, dash);
    doc.text(left + width + 2, y(whoValue('weight', 12, PERCENTILE_Z[p])) + 3, `P${p}`, 7, { color: '#c97b98' });
  }
  doc.polyline(points.map(function (point) {
    return [x(point[0]), y(point[1])];
  }), '#4fb3f0', 1.8);
  for (const point of points) {
    doc.rect(x(point[0]) - 2.5, y(point[1]) - 2.5, 5, 5, '#4fb3f0');
  }
  doc.text(left, top - 4, `${growthName('weight')} (kg) · ${T(`months`, `meses`, `meses`, `mois`, `Monate`, `mesi`)} · OMS/WHO`, 8, { color: '#888888' });
  report.y = top + height + 24;
}

// One PDF per month of life: full summary, day by day, then EVERY feed, bottle, nap, diaper, mood, pump, growth, vaccine and diary moment
function historyMonthPdf(k) {
  const month = lifeMonth(k);
  const last = Math.min(month.last, todayNumber());
  const report = new PdfReport(`${config.name} · ${ordinalMonth(k)}`, `${dmy(month.first)} - ${dmy(last)}`);
  const dayList = [];

  for (let day = month.first; day <= last; day++) {
    dayList.push(day);
  }

  const rows = reportRows(dayList);
  const feeds = inDays(history, month.first, last).slice().reverse();
  const bottles = inDays(moreList('bottles'), month.first, last).slice().reverse();
  const monthNaps = inDays(naps, month.first, last).slice().reverse();
  const monthDiapers = inDays(moreList('diapers'), month.first, last).slice().reverse();
  const monthMood = inDays(moreList('mood'), month.first, last).slice().reverse();
  const pumped = inDays(moreList('pump'), month.first, last).slice().reverse();
  const monthGrowth = inDays(moreList('growth'), month.first, last).slice().reverse();
  const monthVaccines = vaccines().filter(function (vaccine) {
    const done = vaccineDone(vaccine);

    return done && done >= month.first && done <= last;
  });
  const monthBottleMl = sumBy(bottles, function (record) {
    return record.ml;
  });
  const monthBreastMl = sumBy(bottles, function (record) {
    return record.kind === 'formula' ? 0 : record.ml;
  });
  const monthFormulaMl = sumBy(bottles, function (record) {
    return record.kind === 'formula' ? record.ml : 0;
  });
  const monthFeedSec = sumBy(feeds, function (record) {
    return record.left + record.right;
  });
  const monthLeftSec = sumBy(feeds, function (record) {
    return record.left;
  });
  const monthRightSec = sumBy(feeds, function (record) {
    return record.right;
  });
  const monthBurps = feeds.filter(function (record) {
    return Boolean(record.burp);
  }).length;
  const monthNapSec = sumBy(monthNaps, function (record) {
    return record.seconds;
  });
  const monthWet = sumBy(rows, function (row) {
    return row.wet;
  });
  const monthDirty = sumBy(rows, function (row) {
    return row.dirty;
  });
  const monthVitd = sumBy(rows, function (row) {
    return row.vitd;
  });
  const monthPoops = reportPoopSummary(rows);
  const monthPee = reportPeeSummary(monthDiapers);
  const monthMoodSum = reportMoodSummary(monthMood);

  // Month summary
  report.heading(T(`Month summary`, `Resumo do mês`, `Resumen del mes`, `Résumé du mois`, `Monatsübersicht`, `Riepilogo del mese`));
  report.table(null, [
    [T(`Breastfeeds`, `Mamadas`, `Tomas pecho`, `Tétées`, `Stillen`, `Poppate`), `${feeds.length} · ${clockFormatDuration(monthFeedSec)} (${T('L', 'E', 'I', 'G', 'L', 'S')} ${minutes(monthLeftSec)} / ${T('R', 'D', 'D', 'D', 'R', 'D')} ${minutes(monthRightSec)} min) · ${T(`burps`, `arrotos`, `eructos`, `rots`, `Bäuerchen`, `ruttini`)} ${monthBurps}/${feeds.length}`],
    [T(`Bottles`, `Biberões`, `Biberones`, `Biberons`, `Fläschchen`, `Biberon`), `${bottles.length} · ${monthBottleMl} ml (${T(`Breast milk`, `Materno`, `Materna`, `Maternel`, `Muttermilch`, `Materno`)} ${monthBreastMl} ml · ${T(`Formula`, `Fórmula`, `Fórmula`, `Lait inf.`, `Pre`, `Artificiale`)} ${monthFormulaMl} ml)`],
    [T(`Pumping`, `Extrações`, `Extracciones`, `Tirages`, `Abpumpen`, `Estrazioni`), `${pumped.length} · ${sumBy(pumped, function (r) {
      return r.ml;
    })} ml`],
    [T(`Sleep`, `Sono`, `Sueño`, `Sommeil`, `Schlaf`, `Sonno`), `${monthNaps.length} ${T(`naps`, `sestas`, `siestas`, `siestes`, `Schläfchen`, `nanne`)} · ${clockFormatDuration(monthNapSec)} · ${T(`avg`, `média`, `media`, `moy.`, `Ø`, `media`)} ${monthNaps.length ? clockFormatDuration(Math.round(monthNapSec / monthNaps.length)) : '-'}`],
    [T(`Diapers`, `Fraldas`, `Pañales`, `Couches`, `Windeln`, `Pannolini`), `${T(`Wet`, `Xixi`, `Pis`, `Pipi`, `Nass`, `Pipì`)} ${monthWet} · ${T(`Dirty`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`)} ${monthDirty}${monthPoops.text ? ` | ${monthPoops.text}` : ''}${monthPee.text ? ` | ${T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`)}: ${monthPee.text}` : ''}`],
    [T(`Mood & symptoms`, `Disposição e sintomas`, `Ánimo y síntomas`, `Humeur et symptômes`, `Befinden & Symptome`, `Umore e sintomi`), monthMood.length ? `${monthMood.length} · ${[monthMoodSum.text, monthMoodSum.intensityText].filter(Boolean).join(' | ')}` : '0'],
    [T(`Vitamin D`, `Vitamina D`, `Vitamina D`, `Vitamine D`, `Vitamin D`, `Vitamina D`), `${monthVitd} / ${dayList.length} ${T(`days`, `dias`, `días`, `jours`, `Tage`, `giorni`)}`],
  ], [0.28, 0.72], ['', '']);

  report.heading(T(`Day by day`, `Dia a dia`, `Día a día`, `Jour par jour`, `Tag für Tag`, `Giorno per giorno`));
  const monthHeaders = reportHeaders();

  monthHeaders[4] = T(`L`, `E`, `I`, `G`, `L`, `S`);
  monthHeaders[5] = T(`R`, `D`, `D`, `D`, `R`, `D`);
  report.table(monthHeaders, rows.map(function (row) {
    return [
      dmy(row.day),
      row.breastFeeds,
      reportBottleDayText(row),
      row.minutes,
      row.left,
      row.right,
      row.sleep,
      row.wet,
      row.dirty,
      row.poop === null ? '' : poopColorName(row.poop) + (poopWarn(row.poop, row.day) ? ' (!)' : ''),
      row.moodCount > 0 ? `${row.moodText}${row.moodWarn ? ' (!)' : ''}` : '',
      row.vitd ? 'v' : '',
    ];
  }), [0.10, 0.065, 0.14, 0.055, 0.055, 0.055, 0.075, 0.05, 0.05, 0.145, 0.155, 0.055], ['', 'r', '', 'r', 'r', 'r', 'r', 'r', 'r', '', '', '']);

  const allMonthFeeds = feeds.map(function (record) {
    return { start: record.start, bottle: null, record: record };
  }).concat(bottles.map(function (record) {
    return { start: record.start, bottle: record, record: null };
  })).sort(function (a, b) {
    return a.start - b.start;
  });

  report.heading(`${T(`Every feed & bottle`, `Todas as mamadas e biberões`, `Todas las tomas y biberones`, `Toutes les tétées et biberons`, `Alle Mahlzeiten & Fläschchen`, `Tutte le poppate e biberon`)} (${allMonthFeeds.length})`);
  if (allMonthFeeds.length === 0) {
    report.para(T(`No feeds logged this month.`, `Sem mamadas registadas neste mês.`, `Sin tomas registradas este mes.`, `Aucune tétée notée ce mois-ci.`, `Keine Mahlzeiten in diesem Monat.`, `Nessuna poppata registrata questo mese.`), 10, '#888888');
  } else {
    report.table([
      T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`),
      T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`),
      T(`Type`, `Tipo`, `Tipo`, `Type`, `Typ`, `Tipo`),
      T(`Details`, `Detalhe`, `Detalle`, `Détail`, `Details`, `Dettaglio`),
      T(`Total`, `Total`, `Total`, `Total`, `Gesamt`, `Totale`),
      T(`Burp`, `Arroto`, `Eructo`, `Rot`, `Bäuerchen`, `Ruttino`),
    ], allMonthFeeds.map(function (item) {
      if (item.bottle !== null) {
        const b = item.bottle;
        const labelText = b.kind === 'formula' ? T(`Formula`, `Fórmula`, `Fórmula`, `Lait inf.`, `Pre`, `Artificiale`) : T(`Breast milk`, `Leite materno`, `Leche materna`, `Lait maternel`, `Muttermilch`, `Latte materno`);

        return [dmyOf(b.start), timeOf(b.start), T(`Bottle`, `Biberão`, `Biberón`, `Biberon`, `Fläschchen`, `Biberon`), labelText, `${b.ml} ml`, ''];
      }
      const record = item.record;
      const ended = record.endedRight ? sideName(SIDE_RIGHT) : sideName(SIDE_LEFT);

      return [dmyOf(record.start), timeOf(record.start), T(`Breastfeed`, `Mamada`, `Toma pecho`, `Tétée`, `Stillen`, `Poppata`), `${T('L', 'E', 'I', 'G', 'L', 'S')} ${minutes(record.left)} / ${T('R', 'D', 'D', 'D', 'R', 'D')} ${minutes(record.right)} min · ${T(`end`, `fim`, `fin`, `fin`, `Ende`, `fine`)}: ${ended}`, `${minutes(record.left + record.right)} min`, record.burp ? 'v' : ''];
    }), [0.13, 0.11, 0.15, 0.34, 0.16, 0.11], ['', '', '', '', 'r', '']);
  }

  if (monthNaps.length) {
    report.heading(`${T(`Every sleep / nap`, `Todos os sonos e sestas`, `Todos los sueños y siestas`, `Tous les sommeils et siestes`, `Alle Schläfchen`, `Tutti i sonnellini`)} (${monthNaps.length})`);
    report.table([
      T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`),
      T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`),
      T(`Duration`, `Duração`, `Duración`, `Durée`, `Dauer`, `Durata`),
    ], monthNaps.map(function (record) {
      return [dmyOf(record.start), `${timeOf(record.start)} - ${timeOf(record.start + record.seconds)}`, clockFormatDuration(record.seconds)];
    }), [0.24, 0.44, 0.32], ['', '', 'r']);
  }

  if (monthDiapers.length) {
    report.heading(`${T(`Every detailed diaper`, `Todas as fraldas detalhadas`, `Todos los pañales detallados`, `Toutes les couches détaillées`, `Alle detaillierten Windeln`, `Tutti i pannolini dettagliati`)} (${monthDiapers.length})`);
    report.table([
      T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`),
      T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`),
      T(`Type`, `Tipo`, `Tipo`, `Type`, `Typ`, `Tipo`),
      T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`),
      T(`Poop`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`),
      T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`),
    ], monthDiapers.map(function (d) {
      const type = d.wet && d.dirty
        ? `${T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`)} + ${T(`Poop`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`)}`
        : (d.dirty ? T(`Poop`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`) : T(`Pee`, `Xixi`, `Pis`, `Pipi`, `Pipi`, `Pipì`));
      const peeText = d.wet
        ? [optionLabel(peeAmountOptions(), d.peeAmount), peeColorName(d.peeColor)].filter(Boolean).join(' · ') + (peeColor(d.peeColor).warn ? ' (!)' : '')
        : '';
      const poopText = d.dirty
        ? [poopColorName(d.poopColor), optionLabel(poopTextureOptions(), d.poopTexture), optionLabel(poopAmountOptions(), d.poopAmount)].filter(Boolean).join(' · ') + (poopWarn(d.poopColor, clockDayNumber(d.start)) ? ' (!)' : '')
        : '';

      return [dmyOf(d.start), timeOf(d.start), type, peeText, poopText, d.note || ''];
    }), [0.12, 0.10, 0.14, 0.21, 0.23, 0.20], ['', '', '', '', '', '']);
  }

  if (monthMood.length) {
    report.heading(`${T(`Every mood entry`, `Todos os registos de disposição`, `Todos los registros de ánimo`, `Toutes les entrées d'humeur`, `Alle Befindenseinträge`, `Tutti i registri umore`)} (${monthMood.length})`);
    report.table([
      T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`),
      T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`),
      T(`Mood / symptoms`, `Disposição / sintomas`, `Ánimo / síntomas`, `Humeur / symptômes`, `Befinden / Symptome`, `Umore / sintomi`),
      T(`Intensity`, `Intensidade`, `Intensidad`, `Intensité`, `Intensität`, `Intensità`),
      T(`Notes`, `Notas`, `Notas`, `Notes`, `Notizen`, `Note`),
    ], monthMood.map(function (m) {
      return [dmyOf(m.start), timeOf(m.start), moodTagsList(m).map(moodTagName).join(', '), m.intensity ? moodIntensityName(m.intensity) : '', m.note || ''];
    }), [0.13, 0.11, 0.28, 0.14, 0.34], ['', '', '', '', '']);
  }

  const monthVitdEntries = vitdAllEntries().filter(function (item) {
    return item.day >= month.first && item.day <= last;
  }).slice().reverse();

  if (monthVitdEntries.length) {
    report.heading(`${T(`Vitamin D`, `Vitamina D`, `Vitamina D`, `Vitamine D`, `Vitamin D`, `Vitamina D`)} (${monthVitdEntries.length})`);
    report.table([
      T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`),
      T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`),
      T(`Status`, `Estado`, `Estado`, `Statut`, `Status`, `Stato`),
    ], monthVitdEntries.map(function (v) {
      return [dmy(v.day), v.start ? timeOf(v.start) : '-', T(`Given`, `Dada`, `Dada`, `Donnée`, `Gegeben`, `Data`)];
    }), [0.28, 0.28, 0.44], ['', '', '']);
  }

  if (pumped.length) {
    report.heading(`${T(`Pumping`, `Extrações de leite`, `Extracciones de leche`, `Tirages de lait`, `Abpumpen`, `Estrazioni di latte`)} (${pumped.length})`);
    report.table([
      T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`),
      T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`),
      T(`Place`, `Local`, `Lugar`, `Lieu`, `Ort`, `Luogo`),
      'ml',
      T(`Status`, `Estado`, `Estado`, `Statut`, `Status`, `Stato`),
    ], pumped.map(function (record) {
      return [
        dmyOf(record.start),
        timeOf(record.start),
        placeName(record.place),
        record.ml,
        record.used ? T(`Used`, `Usado`, `Usado`, `Utilisé`, `Verbraucht`, `Usato`) : T(`In stock`, `Em stock`, `En reserva`, `En réserve`, `Auf Vorrat`, `In scorta`),
      ];
    }), [0.16, 0.12, 0.26, 0.16, 0.30], ['', '', '', 'r', '']);
  }

  if (monthGrowth.length) {
    report.heading(T(`Growth measurements`, `Medições de crescimento`, `Mediciones de crecimiento`, `Mesures de croissance`, `Wachstumsmessungen`, `Misurazioni crescita`));
    report.table([
      T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`),
      `${growthName('weight')} (kg)`,
      `${growthName('length')} (cm)`,
      `${growthName('head')} (cm)`,
    ], monthGrowth.map(function (record) {
      return [
        dmyOf(record.start),
        record.weight ? `${(record.weight / 1000).toFixed(2)} ${growthPercentileText(record, 'weight')}` : '',
        record.length ? `${(record.length / 10).toFixed(1)} ${growthPercentileText(record, 'length')}` : '',
        record.head ? `${(record.head / 10).toFixed(1)} ${growthPercentileText(record, 'head')}` : '',
      ];
    }), [0.22, 0.26, 0.26, 0.26], ['', 'r', 'r', 'r']);
  }

  if (monthVaccines.length) {
    report.heading(T(`Vaccines done`, `Vacinas feitas`, `Vacunas puestas`, `Vaccins faits`, `Impfungen erledigt`, `Vaccini fatti`));
    report.table([
      T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`),
      T(`Age`, `Idade`, `Edad`, `Âge`, `Alter`, `Età`),
      T(`Vaccines`, `Vacinas`, `Vacunas`, `Vaccins`, `Impfungen`, `Vaccini`),
    ], monthVaccines.map(function (vaccine) {
      return [dmy(vaccineDone(vaccine)), ageWords(vaccine.months), vaccine.list];
    }), [0.18, 0.22, 0.60], ['', '', '']);
  }

  const moments = inDays(moreList('diary'), month.first, last).slice().reverse();

  if (moments.length) {
    report.heading(T(`Diary moments`, `Momentos do diário`, `Momentos del diario`, `Moments du journal`, `Tagebuchmomente`, `Momenti del diario`));
    for (const record of moments) {
      report.para(`${dmyOf(record.start)} ${timeOf(record.start)} · ${record.title}${record.note ? ` - ${record.note}` : ''}`, 10);
    }
  }
  return report.output(`${config.name} - ${ordinalMonth(k)}`);
}

let historyBusy = false;

function historyZipCb(event) {
  const buttonEl = event.currentTarget;
  const status = buttonEl.parentNode.querySelector('.history-status');

  if (historyBusy) {
    return;
  }
  if (!babyBorn()) {
    status.textContent = T(`The story starts on the day the baby is born.`, `A história começa no dia em que o bebé nasce.`, `La historia empieza el día en que nace el bebé.`, `L'histoire commence le jour de la naissance.`, `Die Geschichte beginnt am Tag der Geburt.`, `La storia inizia il giorno della nascita.`);
    return;
  }
  historyBusy = true;
  buttonEl.disabled = true;
  status.textContent = T(`Making the PDFs…`, `A criar os PDF…`, `Creando los PDF…`, `Création des PDF…`, `PDFs werden erstellt…`, `Creo i PDF…`);
  clickSound();
  // Let the label show before the work
  setTimeout(function () {
    let face = null;
    const photos = [];

    faceJpeg().then(function (found) {
      face = found;
      // The photos as taken when this phone or the server has them, else the small copies
      return moreList('diary').slice().reverse().reduce(function (chain, record, i) {
        return chain.then(function () {
          if (!record.photo) {
            return null;
          }
          const photosDir = T('photos', 'fotos', 'fotos', 'photos', 'fotos', 'foto');

          return photoOriginal(record).then(function (blob) {
            const base = `${photosDir}/${pad2(i + 1)}-${dmyFile(clockDayNumber(record.start))}-${fileSafe(record.title)}`;

            if (!blob) {
              photos.push({ name: base + '.jpg', bytes: dataUrlBytes(record.photo) });
              return null;
            }
            return blob.arrayBuffer().then(function (buffer) {
              photos.push({ name: `${base}.${PHOTO_TYPES[blob.type] || 'jpg'}`, bytes: new Uint8Array(buffer) });
            });
          });
        });
      }, Promise.resolve());
    }).then(function () {
      const name = fileSafe(config.name);
      const historySlug = T('full-history', 'historia-completa', 'historia-completa', 'histoire-complete', 'ganze-geschichte', 'storia-completa');
      const monthsDir = T('months', 'meses', 'meses', 'mois', 'monate', 'mesi');
      const monthWord = T('month', 'mes', 'mes', 'mois', 'monat', 'mese');
      const photosDir = T('photos', 'fotos', 'fotos', 'photos', 'fotos', 'foto');
      const files = [{ name: `01-${name}-${historySlug}.pdf`, bytes: historyMainPdf(face) }];

      for (let k = 1; lifeMonth(k).first <= todayNumber(); k++) {
        files.push({ name: `${monthsDir}/${pad2(k)}-${monthWord}-${dmyFile(lifeMonth(k).first)}.pdf`, bytes: historyMonthPdf(k) });
      }
      files.push.apply(files, photos);
      if (face) {
        files.push({ name: `${photosDir}/${name}.jpg`, bytes: face });
      }

      const blob = zipBlob(files);

      downloadBlob(blob, `${historySlug}-${name}-${dmyFile(todayNumber())}.zip`);
      status.textContent = T(`Done: ${files.length} files, ${Math.round(blob.size / 1024)} KB.`, `Pronto: ${files.length} ficheiros, ${Math.round(blob.size / 1024)} KB.`, `Listo: ${files.length} archivos, ${Math.round(blob.size / 1024)} KB.`, `Terminé : ${files.length} fichiers, ${Math.round(blob.size / 1024)} Ko.`, `Fertig: ${files.length} Dateien, ${Math.round(blob.size / 1024)} KB.`, `Fatto: ${files.length} file, ${Math.round(blob.size / 1024)} KB.`);
      happySound();
      confettiPop(buttonEl, 30);
    }).catch(function (error) {
      status.textContent = `${T(`Could not make it`, `Não foi possível criar`, `No se pudo crear`, `Création impossible`, `Erstellen nicht möglich`, `Impossibile crearlo`)} (${error && error.message})`;
    }).finally(function () {
      historyBusy = false;
      buttonEl.disabled = false;
    });
  }, 60);
}

function fullHistoryShow(root) {
  const box = card(root, 'page-card', 40);
  const range = historyRange();
  const monthsCount = (function () {
    let k = 1;

    while (lifeMonth(k + 1).first <= todayNumber()) {
      k++;
    }
    return k;
  })();

  label(box, 'body', T(`The whole story of ${config.name}, from birth to today, in a ZIP file:`, `Toda a história ${config.gender === GENDER_GIRL ? 'da' : 'do'} ${config.name}, do nascimento até hoje, num ficheiro ZIP:`, `Toda la historia de ${config.name}, del nacimiento a hoy, en un archivo ZIP:`, `Toute l'histoire de ${config.name}, de la naissance à aujourd'hui, dans un fichier ZIP :`, `Die ganze Geschichte von ${config.name}, von der Geburt bis heute, in einer ZIP-Datei:`, `Tutta la storia di ${config.name}, dalla nascita a oggi, in un file ZIP:`));

  const list = add(box, el('ul', 'small history-list'));

  for (const line of [
    T(`A complete PDF with summary (feeds, bottles, pumping, stock, sleep, diapers, colours, mood & symptoms, vitamin D), month by month, growth with the WHO curve, vaccines, stock, medals and diary with photos`, `Um PDF completo com resumo (mamadas, biberões, extrações, stock, sono, fraldas, cores, disposição e sintomas, vitamina D), mês a mês, crescimento com a curva da OMS, vacinas, stock, medalhas e diário com as fotos`, `Un PDF completo con resumen (tomas, biberones, extracciones, reserva, sueño, pañales, colores, ánimo y síntomas, vitamina D), mes a mes, crecimiento con curva OMS, vacunas, reserva, medallas y diario con fotos`, `Un PDF complet avec résumé (tétées, biberons, tirages, réserve, sommeil, couches, couleurs, humeur et symptômes, vitamine D), mois par mois, croissance OMS, vaccins, réserve, médailles et journal avec photos`, `Ein vollständiges PDF mit Übersicht (Stillen, Fläschchen, Abpumpen, Vorrat, Schlaf, Windeln, Farben, Befinden & Symptome, Vitamin D), Monat für Monat, WHO-Wachstum, Impfungen, Vorrat, Medaillen und Tagebuch mit Fotos`, `Un PDF completo con riepilogo (poppate, biberon, estrazioni, scorta, sonno, pannolini, colori, umore e sintomi, vitamina D), mese per mese, crescita OMS, vaccini, scorta, medaglie e diario con foto`),
    T(`One PDF per month of life (${monthsCount}): every day, feed, bottle, nap, detailed diaper, mood/symptom, pumping, growth, vaccine and diary moment`, `Um PDF por cada mês de vida (${monthsCount}): todos os dias, mamadas, biberões, sestas, fraldas detalhadas, disposição, extrações, crescimento, vacinas e momentos do diário`, `Un PDF por cada mes de vida (${monthsCount}): todos los días, tomas, biberones, siestas, pañales detallados, ánimo, extracciones, crecimiento, vacunas y momentos`, `Un PDF par mois de vie (${monthsCount}) : chaque jour, tétée, biberon, sieste, couche détaillée, humeur, tirage, croissance, vaccin et moment du journal`, `Ein PDF pro Lebensmonat (${monthsCount}): jeder Tag, Stillen, Fläschchen, Schläfchen, Windeln, Befinden, Abpumpen, Wachstum, Impfungen und Momente`, `Un PDF per ogni mese di vita (${monthsCount}): ogni giorno, poppata, biberon, nanna, pannolini dettagliati, umore, estrazioni, crescita, vaccini e momenti`),
    T(`The diary photos as JPEG pictures`, `As fotografias do diário em JPEG`, `Las fotos del diario en JPEG`, `Les photos du journal en JPEG`, `Die Tagebuchfotos als JPEG`, `Le foto del diario in JPEG`),
  ]) {
    add(list, el('li', '', line));
  }
  label(box, 'small muted', `${dmy(range.first)} - ${dmy(range.last)}`);
  button(box, 'primary', T(`Make the ZIP (PDF + photos)`, `Criar o ZIP (PDF + fotos)`, `Crear el ZIP (PDF + fotos)`, `Créer le ZIP (PDF + photos)`, `ZIP erstellen (PDF + Fotos)`, `Crea lo ZIP (PDF + foto)`), historyZipCb);
  label(box, 'small primary-text center history-status', '');
}

pageRegister('history', {
  icon: 'art_moon',
  title: function () {
    return T(`Full history report`, `Relatório História Completa`, `Informe de la historia completa`, `Rapport de l'histoire complète`, `Bericht der ganzen Geschichte`, `Resoconto della storia completa`);
  },
  note: function () {
    return T(`All the PDFs and photos in a ZIP`, `Todos os PDF e fotos num ZIP`, `Todos los PDF y fotos en un ZIP`, `Tous les PDF et photos dans un ZIP`, `Alle PDFs und Fotos in einem ZIP`, `Tutti i PDF e le foto in uno ZIP`);
  },
  show: fullHistoryShow,
});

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
const SYNC_PERIOD_MS = 20000;
const REMOVED_KEEP_MS = 90 * 86400000;
const API_TIMEOUT_MS = 10000;

let account = null;
let accountsAvailable = false;
// The server keeps diary photos as files (api/ping "files"), remembered for a start without the network
let serverFiles = phoneGet('server-files') === true;
// The largest file it takes (api/ping "files_max"; 0 = not said)
let serverFilesMax = Number(phoneGet('server-files-max')) || 0;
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

function apiCall(method, path, body, token) {
  const controller = window.AbortController ? new AbortController() : null;
  const timer = controller ? setTimeout(function () {
    controller.abort();
  }, API_TIMEOUT_MS) : null;
  const headers = { 'Content-Type': 'application/json' };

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
    return response.json().catch(function () {
      return {};
    }).then(function (json) {
      json.status = response.status;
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
    nap: { start: state.nap_start, last: state.last_nap_seconds, mt: state.nap_mt || 0 },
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

  const newest = history[0];
  const bottle = more.bottles && more.bottles[0] ? more.bottles[0].start : 0;

  state.last_feed_end = Math.max(newest ? newest.end || newest.start + newest.left + newest.right : 0, bottle);
}

function recomputeLastFeed() {
  if (feedActive()) {
    return;
  }

  const newest = history[0];
  const bottle = more.bottles && more.bottles[0] ? more.bottles[0].start : 0;
  const end = Math.max(newest ? newest.end || newest.start + newest.left + newest.right : 0, bottle);
  const side = newest ? (newest.endedRight ? SIDE_RIGHT : SIDE_LEFT) : SIDE_NONE;

  if (end !== state.last_feed_end || side !== state.last_side) {
    state.last_feed_end = end;
    state.last_side = side;
    alertedFor = 0;
    return true;
  }
  return false;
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
    state.last_nap_seconds = remote.nap.last || 0;
    state.nap_mt = remote.nap.mt;
  }
  recomputeLastFeed();
  return JSON.stringify(babyPayload()) !== before;
}

// ---- Offline: the app opens from the service worker's copy (secure pages) and keeps working on
// the phone's data; every change has its own time, so the next sync that reaches the server sends
// all of them (and takes the other phones' ones). A small pill says so meanwhile.

function offlineStart() {
  // The copy of the app for offline use lives in sw.js (served next to index.html)
  if (window.isSecureContext && 'serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(noop);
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

function syncSoon() {
  if (account === null) {
    return;
  }
  clearTimeout(syncTimer);
  syncTimer = setTimeout(syncNow, SYNC_DELAY_MS);
}

function syncPeriodicCb() {
  if (account !== null && document.visibilityState === 'visible') {
    syncNow();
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
    accountSave();
    offlinePaint();
  });
  return syncRunning;
}

function syncRound(attempt) {
  return apiCall('GET', 'api/data').then(function (reply) {
    if (reply.ok !== true) {
      throw reply;
    }
    if (reply.data) {
      syncApply(reply.data);
    }
    // The small copies first, so the phones that read the new data can already fetch them
    return photosUpload().then(function () {
      const local = syncPayload();

      if (reply.data && JSON.stringify(local) === JSON.stringify(reply.data)) {
        account.rev = reply.rev;
        return null;
      }
      return apiCall('PUT', 'api/data', { rev: reply.rev, data: local }).then(function (put) {
        if (put.status === 409 && attempt < 4) {
          // Another phone uploaded in between: read, merge and try again
          return syncRound(attempt + 1);
        }
        if (put.ok !== true) {
          throw put;
        }
        account.rev = put.rev;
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

function syncApply(remote) {
  const wasSetUp = config.setup_done !== 0;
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
    refreshSoon();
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

  if (!feedActive() && config.setup_done !== 0 && state.last_feed_end !== 0) {
    feedAt = Math.max(state.last_feed_end + config.feed_interval_min * 60, snoozeUntil);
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
  if (!pushOn() || pushSending || loginOpen || Date.now() < pushRetryAt || (account !== null && account.offline)) {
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

// ---------------------------------------------------------------- Settings

const STEPPER_FEED = 0;
const STEPPER_SWAP = 1;
const STEPPER_SLEEP = 2;
const STEPPER_VOLUME = 3;
const STEPPER_NIGHT_START = 4;
const STEPPER_NIGHT_END = 5;
const STEPPER_NIGHT_BRIGHTNESS = 6;
const STEPPER_SONG = 7;
const STEPPER_LANGUAGE = 8;
const STEPPER_THEME = 9;
const STEPPER_NIGHT_MODE = 10;
const STEPPER_COUNTRY = 11;
const NIGHT_OFF = 0;
const NIGHT_SCHEDULED = 1;
const NIGHT_ALWAYS = 2;
const NIGHT_MODE_NAMES = [
  ['Off', 'Scheduled', 'Always'],
  ['Desligado', 'Por horário', 'Sempre'],
  ['Desactivado', 'Por horario', 'Siempre'],
  ['Désactivé', 'Selon l\'horaire', 'Toujours'],
  ['Aus', 'Nach Zeitplan', 'Immer'],
  ['Spento', 'Ad orario', 'Sempre'],
];

const VOLUME_NAMES = [
  ['Low', 'Medium', 'High'],
  ['Baixo', 'Médio', 'Alto'],
  ['Bajo', 'Medio', 'Alto'],
  ['Faible', 'Moyen', 'Fort'],
  ['Leise', 'Mittel', 'Laut'],
  ['Basso', 'Medio', 'Alto'],
];


let stepperValues = [];

function clamp(value, low, high) {
  return Math.min(Math.max(value, low), high);
}

function showStepperValue(id) {
  const target = stepperValues[id];

  if (!target) {
    return;
  }
  switch (id) {
    case STEPPER_NIGHT_MODE: {
      target.textContent = TL(...NIGHT_MODE_NAMES)[Math.min(config.auto_night, NIGHT_ALWAYS)];
      break;
    }
    case STEPPER_FEED: {
      target.textContent = `${Math.floor(config.feed_interval_min / 60)}:${pad2(config.feed_interval_min % 60)} h`;
      break;
    }
    case STEPPER_SWAP: {
      target.textContent = `${config.swap_min} min`;
      break;
    }
    case STEPPER_SLEEP: {
      target.textContent = config.sleep_s === 0 || config.keep_on !== 0 ? T('never', 'nunca', 'nunca', 'jamais', 'nie', 'mai') : `${config.sleep_s} s`;
      break;
    }
    case STEPPER_VOLUME: {
      target.textContent = TL(...VOLUME_NAMES)[Math.min(config.volume, 2)];
      break;
    }
    case STEPPER_NIGHT_START: {
      target.textContent = formatHour(config.night_start, true);
      break;
    }
    case STEPPER_NIGHT_END: {
      target.textContent = formatHour(config.night_end, true);
      break;
    }
    case STEPPER_NIGHT_BRIGHTNESS: {
      target.textContent = `${config.night_brightness} %`;
      break;
    }
    case STEPPER_SONG: {
      target.textContent = songName(config.lullaby_song);
      break;
    }
    case STEPPER_LANGUAGE: {
      target.textContent = LANG_NAMES[config.language];
      break;
    }
    case STEPPER_COUNTRY: {
      target.innerHTML = flagSvg(config.country);
      add(target, el('span', '', countryName(config.country)));
      break;
    }
    case STEPPER_THEME: {
      target.textContent = THEME_NAMES[langCurrent()][Math.min(config.theme, THEME_COUNT - 1)];
      break;
    }
    default: {
      break;
    }
  }
}

// Rebuilds the settings list and keeps the scroll position
function settingsRefresh() {
  const scroll = screenEl.scrollTop;

  go(SCREEN_SETTINGS);
  screenEl.scrollTop = scroll;
}

function stepperCb(id, direction) {
  return function () {
    switch (id) {
      case STEPPER_NIGHT_MODE: {
        config.auto_night = (Math.min(config.auto_night, NIGHT_ALWAYS) + 3 + direction) % 3;
        storeSaveConfig();
        applyTheme();
        applyBrightness();
        // The start and end hours only matter for "Scheduled"
        settingsRefresh();
        return;
      }
      case STEPPER_FEED: {
        config.feed_interval_min = clamp(config.feed_interval_min + direction * 15, 60, 360);
        break;
      }
      case STEPPER_SWAP: {
        config.swap_min = clamp(config.swap_min + direction, 3, 40);
        break;
      }
      case STEPPER_SLEEP: {
        config.sleep_s = clamp(config.sleep_s + direction * 15, 0, 600);
        break;
      }
      case STEPPER_VOLUME: {
        config.volume = clamp(config.volume + direction, 0, 2);
        buzzerSetVolume(config.volume);
        buzzerPlay(MELODY_HAPPY);
        break;
      }
      case STEPPER_NIGHT_START: {
        config.night_start = (config.night_start + 24 + direction) % 24;
        break;
      }
      case STEPPER_NIGHT_END: {
        config.night_end = (config.night_end + 24 + direction) % 24;
        break;
      }
      case STEPPER_NIGHT_BRIGHTNESS: {
        config.night_brightness = clamp(config.night_brightness + direction * 5, 5, 100);
        break;
      }
      case STEPPER_SONG: {
        config.lullaby_song = (config.lullaby_song + LULLABIES.length + direction) % LULLABIES.length;
        break;
      }
      case STEPPER_LANGUAGE: {
        config.language = (config.language + LANG_COUNT + direction) % LANG_COUNT;
        storeSaveConfig();
        settingsRefresh();
        return;
      }
      case STEPPER_COUNTRY: {
        const count = COUNTRY_ORDER.length;
        const index = Math.max(0, COUNTRY_ORDER.indexOf(config.country));

        config.country = COUNTRY_ORDER[(index + count + direction) % count];
        storeSaveConfig();
        showStepperValue(id);
        return;
      }
      case STEPPER_THEME: {
        config.theme = (config.theme + THEME_COUNT + direction) % THEME_COUNT;
        storeSaveConfig();
        applyTheme();
        showStepperValue(id);
        return;
      }
      default: {
        break;
      }
    }
    showStepperValue(id);
    storeSaveConfig();
    if (id === STEPPER_NIGHT_START || id === STEPPER_NIGHT_END || id === STEPPER_NIGHT_BRIGHTNESS) {
      refreshNight(SCREEN_SETTINGS);
    }
  };
}

function addClockFormatRow(list) {
  const control = addRow(list, T(`Time format`, `Formato da hora`, `Formato de hora`, `Format de l'heure`, `Zeitformat`, `Formato ora`));
  const seg = add(control, el('div', 'segment clock-fmt-seg'));
  const is12 = Boolean(config.clock_12h);

  button(seg, is12 ? '' : 'on', '24H', function () {
    if (!config.clock_12h) {
      return;
    }
    config.clock_12h = 0;
    storeSaveConfig();
    clickSound();
    settingsRefresh();
  });
  button(seg, is12 ? 'on' : '', 'AM/PM', function () {
    if (config.clock_12h) {
      return;
    }
    config.clock_12h = 1;
    storeSaveConfig();
    clickSound();
    settingsRefresh();
  });
}

function addRow(list, title) {
  const row = add(list, el('div', 'row'));

  add(label(row, 'small row-title', ''), el('div', '', title));
  return add(row, el('div', 'row-control'));
}

function addStepper(list, title, id) {
  const control = addRow(list, title);

  button(control, 'soft round', '−', stepperCb(id, -1));
  stepperValues[id] = label(control, 'small primary-text stepper-value', '');
  button(control, 'soft round', '+', stepperCb(id, 1));
  showStepperValue(id);
}

function addSwitch(list, title, on, handler) {
  const control = addRow(list, title);
  const wrap = add(control, el('label', 'switch'));
  const input = add(wrap, el('input'));

  input.type = 'checkbox';
  input.checked = on;
  add(wrap, el('span', 'knob'));
  input.addEventListener('change', handler);
  return input;
}

function buzzerSwitchCb(event) {
  config.buzzer_on = event.target.checked ? 1 : 0;
  storeSaveConfig();
  if (config.buzzer_on !== 0) {
    buzzerPlay(MELODY_HAPPY);
  }
}

function clickSoundSwitchCb(event) {
  config.click_sound = event.target.checked ? 1 : 0;
  storeSaveConfig();
}

function quietNightSwitchCb(event) {
  config.quiet_night = event.target.checked ? 1 : 0;
  storeSaveConfig();
}

function bedsideSwitchCb(event) {
  config.bedside_clock = event.target.checked ? 1 : 0;
  storeSaveConfig();
}

function brightnessCb(event) {
  config.brightness = Number(event.target.value);
  applyBrightness();
}

function brightnessSaveCb() {
  storeSaveConfig();
}

function babySettingCb() {
  wizardStart(true, true);
}

// Settings: every baby, switch to one, add a twin, remove one that is not the first
function addBabiesRows(list) {
  for (const id of babies.order) {
    const info = babyInfo(id);
    const control = addRow(list, info.name || '…');

    if (id === babies.active) {
      button(control, 'soft small-btn', T('Change', 'Alterar', 'Cambiar', 'Modifier', 'Ändern', 'Modifica'), babySettingCb);
    } else {
      button(control, 'primary small-btn', T(`Show`, `Mostrar`, `Mostrar`, `Afficher`, `Anzeigen`, `Mostra`), function () {
        clickSound();
        babySwitch(id);
      });
    }
    if (id !== 'main') {
      button(control, 'accent small-btn', '✕', function () {
        alertShow(MOOD_HUNGRY, T(`Remove ${info.name}?`, `Remover ${info.name}?`, `¿Quitar a ${info.name}?`, `Retirer ${info.name} ?`, `${info.name} entfernen?`, `Rimuovere ${info.name}?`), T(`The log of this baby is deleted on every phone.`, `Os registos deste bebé são apagados em todos os telemóveis.`, `Los registros de este bebé se borran en todos los móviles.`, `Le journal de ce bébé est supprimé sur tous les téléphones.`, `Das Protokoll dieses Babys wird auf allen Handys gelöscht.`, `Il registro di questo bebè viene cancellato su tutti i telefoni.`), wordDelete(), function () {
          alertClose();
          babyRemove(id);
          refresh();
        }, wordCancel(), null);
      });
    }
  }

  const add_ = addRow(list, T(`Add another baby`, `Adicionar outro bebé`, `Añadir otro bebé`, `Ajouter un autre bébé`, `Weiteres Baby hinzufügen`, `Aggiungi un altro bebè`));

  button(add_, 'soft small-btn', '+', function () {
    clickSound();
    babyAdd();
  });
}

function resetConfirmCb() {
  alertClose();
  buzzerStop();
  if (account !== null) {
    accountEraseAll().finally(resetLocal);
    return;
  }
  resetLocal();
}

function resetLocal() {
  feedReset();
  storeFactoryReset();
  snoozeUntil = 0;
  alertedFor = 0;
  buzzerSetVolume(config.volume);
  applyTheme();
  applyBrightness();
  wizardStart(false);
}

function keepOnSwitchCb(event) {
  config.keep_on = event.target.checked ? 1 : 0;
  storeSaveConfig();
  triggerActivity();
  // The switch tap is the gesture a browser needs to start the video
  updateWakeLock();
  showStepperValue(STEPPER_SLEEP);
  paintWake();
}

// iPhone ignores every way a plain http page can keep the screen on: offer https, or the
// phone's own Auto-Lock setting
function iphoneAwakeGuide() {
  const panel = modal('guide');

  label(panel, 'title center', T('Keep the iPhone screen on', 'Ecrã ligado no iPhone', 'Pantalla encendida en iPhone', 'Écran allumé sur iPhone', 'iPhone-Bildschirm an lassen', 'Schermo acceso su iPhone'));
  label(panel, 'small muted center', T('On this page (http) iPhone does not let the app keep the screen on. Choose one:', 'Nesta página (http) o iPhone não deixa a app manter o ecrã ligado. Escolhe uma opção:', 'En esta página (http) el iPhone no deja que la app mantenga la pantalla encendida. Elige una opción:', 'Sur cette page (http), l\'iPhone ne laisse pas l\'app garder l\'écran allumé. Choisissez :', 'Auf dieser Seite (http) lässt das iPhone die App den Bildschirm nicht anlassen. Wähle:', 'Su questa pagina (http) l\'iPhone non lascia che l\'app tenga lo schermo acceso. Scegli:'));

  const steps = add(panel, el('div', 'guide-steps'));
  let number = 1;
  const step = (text) => {
    const row = add(steps, el('div', 'guide-step text-only'));

    add(row, el('span', 'guide-number', String(number++)));
    return label(row, 'body guide-text', text);
  };

  if (secureAvailable()) {
    const secure = step(T('The secure page (https) keeps it on by itself:', 'A página segura (https) mantém-no ligado sozinha:', 'La página segura (https) la mantiene encendida sola:', 'La page sécurisée (https) le garde allumé toute seule :', 'Die sichere Seite (https) lässt ihn von selbst an:', 'La pagina sicura (https) lo tiene acceso da sola:'));

    button(secure, 'primary small-text guide-action', T('Use the secure page (https)', 'Usar a página segura (https)', 'Usar la página segura (https)', 'Utiliser la page sécurisée (https)', 'Sichere Seite (https) nutzen', 'Usa la pagina sicura (https)'), secureGuide);
  }
  step(T('On the iPhone: Settings › Display & Brightness › Auto-Lock › Never.', 'No iPhone: Definições › Ecrã e brilho › Bloqueio automático › Nunca.', 'En el iPhone: Ajustes › Pantalla y brillo › Bloqueo automático › Nunca.', 'Sur l\'iPhone : Réglages › Luminosité et affichage › Verrouillage automatique › Jamais.', 'Am iPhone: Einstellungen › Anzeige & Helligkeit › Automatische Sperre › Nie.', 'Sull\'iPhone: Impostazioni › Schermo e luminosità › Blocco automatico › Mai.'));
  label(panel, 'small muted center', T('Low Power Mode locks the iPhone after 30 s anyway: turn it off or keep the phone charging.', 'Com o Modo de poupança de energia o iPhone bloqueia sempre ao fim de 30 s: desliga-o ou deixa o telemóvel a carregar.', 'Con el Modo de bajo consumo el iPhone se bloquea igualmente a los 30 s: desactívalo o deja el móvil cargando.', 'En mode Économie d\'énergie, l\'iPhone se verrouille quand même après 30 s : désactivez-le ou laissez le téléphone en charge.', 'Im Stromsparmodus sperrt das iPhone trotzdem nach 30 s: schalte ihn aus oder lade das Handy.', 'Con il Risparmio energetico l\'iPhone si blocca comunque dopo 30 s: disattivalo o tieni il telefono in carica.'));

  const row = add(panel, el('div', 'modal-buttons'));

  button(row, 'soft', T('Close', 'Fechar', 'Cerrar', 'Fermer', 'Schließen', 'Chiudi'), alertClose);
}

// A small grey line under a settings row's title
function addRowNote(insideRow, text) {
  const row = insideRow ? insideRow.closest('.row') : null;

  if (row !== null) {
    row.classList.add('with-note');
    label(row.querySelector('.row-title'), 'small muted row-note', text);
  }
}

function addKeepOnRow(list) {
  const input = addSwitch(list, T('Keep the screen on', 'Manter o ecrã sempre ligado', 'Pantalla siempre encendida', 'Garder l\'écran allumé', 'Bildschirm immer an', 'Schermo sempre acceso'), config.keep_on !== 0, keepOnSwitchCb);
  const row = input.closest('.row');
  const note = label(row.querySelector('.row-title'), 'small muted row-note', '');
  const state = add(note, el('span', '', ''));

  state.id = 'awake-state';
  row.classList.add('with-note');
  if (isAppleTouch() && !window.isSecureContext) {
    const how = add(note, el('button', 'link-btn', T(' Not working?', ' Não funciona?', ' ¿No funciona?', ' Ça ne marche pas ?', ' Geht nicht?', ' Non funziona?')));

    how.type = 'button';
    how.addEventListener('click', function () {
      clickSound();
      iphoneAwakeGuide();
    });
  }
  paintWake();
}

function fullscreenSwitchCb(event) {
  config.fullscreen = event.target.checked ? 1 : 0;
  storeSaveConfig();
  // The switch tap itself is the gesture the browser needs
  if (config.fullscreen !== 0) {
    enterFullscreen();
  } else {
    exitFullscreen();
  }
}

// "Always fullscreen": iPhone Safari has no fullscreen for pages, only the home screen icon
function addFullscreenRow(list) {
  if (isAppleTouch() && !fullscreenSupported()) {
    if (runningStandalone()) {
      return;
    }

    const control = addRow(list, T('Fullscreen', 'Ecrã inteiro', 'Pantalla completa', 'Plein écran', 'Vollbild', 'Schermo intero'));
    const row = control.parentNode;

    row.classList.add('with-note');
    label(row.querySelector('.row-title'), 'small muted row-note', T('Add to the Home Screen', 'Adicionar ao ecrã principal', 'Añadir a pantalla de inicio', 'Ajouter à l\'écran d\'accueil', 'Zum Home-Bildschirm', 'Aggiungi alla Home'));
    button(control, 'soft small-btn', T('How?', 'Como?', '¿Cómo?', 'Comment ?', 'Wie?', 'Come?'), function () {
      clickSound();
      homeScreenGuide();
    });
    return;
  }

  const input = addSwitch(list, T('Always fullscreen', 'Abrir sempre em ecrã inteiro', 'Siempre pantalla completa', 'Toujours en plein écran', 'Immer Vollbild', 'Sempre a schermo intero'), config.fullscreen !== 0, fullscreenSwitchCb);

  if (!fullscreenSupported() && !runningStandalone()) {
    const row = input.closest('.row');

    row.classList.add('with-note');
    label(row.querySelector('.row-title'), 'small muted row-note', T('On iPhone: Share, then Add to Home Screen.', 'No iPhone: Partilhar e depois Adicionar ao ecrã principal.', 'En iPhone: Compartir y Añadir a pantalla de inicio.', 'Sur iPhone : Partager, puis Sur l\'écran d\'accueil.', 'Auf dem iPhone: Teilen, dann Zum Home-Bildschirm.', 'Su iPhone: Condividi, poi Aggiungi a Home.'));
  }
}

function resetCb() {
  const text = account !== null
    ? T(`Everything in the account "${account.user}" is erased, on every phone: the babies' details, feeds, naps, diapers, bottles, growth, diary and photos, reminders and settings. The account itself stays.`, `É apagado tudo o que está na conta "${account.user}", em todos os telemóveis: dados dos bebés, mamadas, sestas, fraldas, biberões, crescimento, diário e fotografias, lembretes e ajustes. A conta continua a existir.`, `Se borra todo lo que hay en la cuenta "${account.user}", en todos los móviles: datos de los bebés, tomas, siestas, pañales, biberones, crecimiento, diario y fotos, recordatorios y ajustes. La cuenta sigue existiendo.`, `Tout ce qui est dans le compte « ${account.user} » est effacé, sur tous les téléphones : données des bébés, tétées, siestes, couches, biberons, croissance, journal et photos, rappels et réglages. Le compte reste.`, `Alles im Konto „${account.user}“ wird gelöscht, auf allen Handys: Babydaten, Stillen, Schläfchen, Windeln, Fläschchen, Wachstum, Tagebuch und Fotos, Erinnerungen und Einstellungen. Das Konto selbst bleibt.`, `Viene cancellato tutto ciò che c'è nell'account "${account.user}", su tutti i telefoni: dati dei bebè, poppate, sonnellini, pannolini, biberon, crescita, diario e foto, promemoria e impostazioni. L'account resta.`)
    : T('The baby\'s details, the log and the settings will be erased.', 'Os dados do bebé, os registos e os ajustes são apagados.', 'Se borrarán los datos del bebé, los registros y los ajustes.', 'Les données du bébé, le journal et les réglages seront effacés.', 'Babydaten, Protokoll und Einstellungen werden gelöscht.', 'I dati del bebè, il registro e le impostazioni verranno cancellati.');

  alertShow(MOOD_HUNGRY, T('Erase everything?', 'Apagar tudo?', '¿Borrar todo?', 'Tout effacer ?', 'Alles löschen?', 'Cancellare tutto?'), text, T('Erase', 'Apagar', 'Borrar', 'Effacer', 'Löschen', 'Cancella'), resetConfirmCb, T('Cancel', 'Cancelar', 'Cancelar', 'Annuler', 'Abbrechen', 'Annulla'), null);
}

const SETTINGS_TABS = ['all', 'babies', 'feeds', 'sound', 'screen', 'night', 'general'];
let settingsTab = 'all';

function settingsTabNames() {
  return [
    T(`All`, `Tudo`, `Todo`, `Tout`, `Alle`, `Tutto`),
    T(`Babies`, `Bebés`, `Bebés`, `Bébés`, `Babys`, `Bebè`),
    T(`Feeding`, `Alimentação`, `Alimentación`, `Alimentation`, `Ernährung`, `Alimentazione`),
    T(`Sound`, `Som`, `Sonido`, `Son`, `Ton`, `Suono`),
    T(`Screen`, `Ecrã`, `Pantalla`, `Écran`, `Bildschirm`, `Schermo`),
    T(`Night`, `Noite`, `Noche`, `Nuit`, `Nacht`, `Notte`),
    T(`General`, `Geral`, `General`, `Général`, `Allgemein`, `Generale`),
  ];
}

// The settings: "All" or six individual tabs (babies, feeds, sound, screen, night, general)
function settingsShow() {
  const root = screenRoot('settings');
  const tabs = add(root, el('div', 'segment settings-tabs'));
  const names = settingsTabNames();

  SETTINGS_TABS.forEach(function (id, i) {
    const cls = (id === 'all' ? 'settings-tab-all ' : '') + (id === settingsTab ? 'on' : '');

    button(tabs, cls.trim(), names[i], function () {
      settingsTab = id;
      clickSound();
      refresh();
    });
  });

  const list = add(root, el('div', 'settings-list'));
  const showAll = settingsTab === 'all';
  const heading = function (tabIndex) {
    if (showAll) {
      label(list, 'extras-sec-title settings-sec-title', names[tabIndex]);
    }
  };

  stepperValues = [];
  if (showAll || settingsTab === 'babies') {
    heading(1);
    addBabiesRows(list);
  }
  if (showAll || settingsTab === 'feeds') {
    heading(2);
    addStepper(list, T('Milk time reminder every', 'Hora do Leite a cada', 'Hora de la leche cada', 'Heure du lait tous les', 'Milchzeit alle', 'Ora del latte ogni'), STEPPER_FEED);
    addStepper(list, T('Switch breast after', 'Trocar de mama após', 'Cambiar de pecho tras', 'Changer de sein après', 'Seite wechseln nach', 'Cambia seno dopo'), STEPPER_SWAP);
    addPushRow(list);
  }
  if (showAll || settingsTab === 'sound') {
    heading(3);
    addSwitch(list, T('Sound alerts', 'Avisos com som', 'Avisos con sonido', 'Alertes sonores', 'Töne bei Hinweisen', 'Avvisi sonori'), config.buzzer_on !== 0, buzzerSwitchCb);
    addStepper(list, 'Volume', STEPPER_VOLUME);
    addSwitch(list, T('Sound on screen tap', 'Som ao tocar no ecrã', 'Sonido al tocar', 'Son au toucher', 'Ton bei Berührung', 'Suono al tocco'), config.click_sound !== 0, clickSoundSwitchCb);
    addStepper(list, T('Lullaby', 'Canção de embalar', 'Canción de cuna', 'Berceuse', 'Schlaflied', 'Ninna nanna'), STEPPER_SONG);
  }
  if (showAll || settingsTab === 'screen') {
    heading(4);
    // "Keep the screen on" and "Screen sleeps after" side by side: both decide when the screen goes dark
    addKeepOnRow(list);
    addStepper(list, T('Screen sleeps after', 'Ecrã dorme após', 'Pantalla se apaga tras', 'Veille de l\'écran après', 'Bildschirm aus nach', 'Schermo in pausa dopo'), STEPPER_SLEEP);
    addRowNote(stepperValues[STEPPER_SLEEP], T('The app goes dark, no lock. Never while feeding.', 'A app escurece sem bloquear. Nunca a mamar.', 'La app se oscurece sin bloquear. Nunca en la toma.', 'L\'app s\'assombrit sans verrouiller. Jamais en tétée.', 'Die App wird dunkel, ohne Sperre. Nie beim Stillen.', 'L\'app si oscura senza bloccare. Mai in poppata.'));
    addSwitch(list, T('Clock on the sleeping screen', 'Relógio no ecrã a dormir', 'Reloj con la pantalla en reposo', 'Horloge écran en veille', 'Uhr bei Bildschirmruhe', 'Orologio a schermo in pausa'), config.bedside_clock !== 0, bedsideSwitchCb);

    const brightnessControl = addRow(list, T('Brightness', 'Brilho', 'Brillo', 'Luminosité', 'Helligkeit', 'Luminosità'));
    const slider = add(brightnessControl, el('input', 'slider'));

    slider.type = 'range';
    slider.min = '5';
    slider.max = '100';
    slider.value = String(config.brightness);
    slider.addEventListener('input', brightnessCb);
    slider.addEventListener('change', brightnessSaveCb);
    addStepper(list, T('Colours', 'Cores', 'Colores', 'Couleurs', 'Farben', 'Colori'), STEPPER_THEME);
    addFullscreenRow(list);
  }
  if (showAll || settingsTab === 'night') {
    heading(5);
    addStepper(list, T('Night mode', 'Modo noite', 'Modo noche', 'Mode nuit', 'Nachtmodus', 'Modalità notte'), STEPPER_NIGHT_MODE);
    if (config.auto_night === NIGHT_SCHEDULED) {
      addStepper(list, T('Night starts at', 'Noite começa às', 'La noche empieza a las', 'La nuit commence à', 'Nacht beginnt um', 'Notte inizia alle'), STEPPER_NIGHT_START);
      addStepper(list, T('Night ends at', 'Noite acaba às', 'La noche acaba a las', 'La nuit finit à', 'Nacht endet um', 'Notte finisce alle'), STEPPER_NIGHT_END);
    }
    addStepper(list, T('Night brightness', 'Brilho à noite', 'Brillo de noche', 'Luminosité la nuit', 'Helligkeit nachts', 'Luminosità notte'), STEPPER_NIGHT_BRIGHTNESS);
    addSwitch(list, T('Silent alerts at night', 'Avisos sem som à noite', 'Avisos sin sonido de noche', 'Alertes muettes la nuit', 'Nachts lautlose Hinweise', 'Avvisi muti di notte'), config.quiet_night !== 0, quietNightSwitchCb);
  }
  if (showAll || settingsTab === 'general') {
    heading(6);
    addStepper(list, T('Language', 'Idioma', 'Idioma', 'Langue', 'Sprache', 'Lingua'), STEPPER_LANGUAGE);
    addStepper(list, T(`Country`, `País`, `País`, `Pays`, `Land`, `Paese`), STEPPER_COUNTRY);
    label(list, 'small muted settings-note', countryNote());
    addClockFormatRow(list);
    addVoicePackRow(list);
    addHotwordRow(list);
    addAccountRow(list);

    const resetControl = addRow(list, T('Start over', 'Recomeçar do início', 'Empezar de nuevo', 'Tout recommencer', 'Neu beginnen', 'Ricomincia'));

    button(resetControl, 'accent small-btn', T('Erase', 'Apagar', 'Borrar', 'Effacer', 'Löschen', 'Cancella'), resetCb);
  }
  loadScreen(root, 3);
}

// ---------------------------------------------------------------- Wizard

const YEAR_FIRST = 2020;
const YEAR_COUNT = 21;
const STEP_COUNT = 7;
const STEP_LANGUAGE = 0;
const STEP_WELCOME = 1;
// Country: vaccine schedule and Mother's Day (Portugal unless changed)
const STEP_COUNTRY = 2;
const STEP_GENDER = 3;
const STEP_NAME = 4;
const STEP_BIRTH = 5;
const STEP_BUZZER = 6;
const STEP_DONE = 7;
// After the birth date of a new baby: "Add another baby?" (asked again until "No")
const STEP_MORE = 8;
let wizardCreating = false;
let wizardEditing = false;
let wizardEditBackup = null;
const EDIT_STEPS = [STEP_GENDER, STEP_NAME, STEP_BIRTH];

let currentStep = STEP_LANGUAGE;
let nameInput = null;
let selDay = null;
let selMonth = null;
let selYear = null;
let errorLabel = null;

function backLabel() {
  return T('Back', 'Voltar', 'Atrás', 'Retour', 'Zurück', 'Indietro');
}

function backCb() {
  clickSound();
  if (wizardEditing) {
    if (currentStep === STEP_GENDER) {
      if (wizardEditBackup !== null) {
        Object.assign(config, wizardEditBackup);
        applyTheme();
      }
      wizardEditing = false;
      wizardEditBackup = null;
      keepAwake(false);
      go(SCREEN_SETTINGS);
      return;
    }
    showStep(currentStep - 1);
    return;
  }
  if (currentStep === STEP_MORE || currentStep === STEP_BUZZER && wizardCreating) {
    showStep(currentStep === STEP_MORE ? STEP_BIRTH : STEP_MORE);
    return;
  }
  if (currentStep > STEP_LANGUAGE) {
    showStep(currentStep - 1);
  }
}

const LANG_FLAGS = ['GB', 'PT', 'ES', 'FR', 'DE', 'IT'];

function wizardStepText() {
  if (wizardEditing) {
    const idx = Math.max(0, EDIT_STEPS.indexOf(currentStep)) + 1;
    const total = EDIT_STEPS.length;

    return T(`Step ${idx} of ${total}`, `Passo ${idx} de ${total}`, `Paso ${idx} de ${total}`, `Étape ${idx} sur ${total}`, `Schritt ${idx} von ${total}`, `Passo ${idx} di ${total}`);
  }
  if (currentStep === STEP_DONE) {
    return T('All set!', 'Tudo pronto!', '¡Todo listo!', 'Tout est prêt !', 'Alles bereit!', 'Tutto pronto!');
  }
  if (currentStep === STEP_MORE) {
    return T('Twins / siblings', 'Gémeos / irmãos', 'Gemelos / hermanos', 'Jumeaux / fratrie', 'Zwillinge', 'Gemelli');
  }
  const n = Math.min(currentStep + 1, STEP_COUNT);

  return T(`Step ${n} of ${STEP_COUNT}`, `Passo ${n} de ${STEP_COUNT}`, `Paso ${n} de ${STEP_COUNT}`, `Étape ${n} sur ${STEP_COUNT}`, `Schritt ${n} von ${STEP_COUNT}`, `Passo ${n} di ${STEP_COUNT}`);
}

function wizardHalo(parent, wide) {
  const halo = add(parent, el('div', 'wizard-halo' + (wide ? ' wide' : '')));

  maskIcon(halo, 'art_sparkle', 'halo-sparkle twinkle').style.cssText += 'left:-10px;top:6px';
  maskIcon(halo, 'art_sparkle', 'halo-sparkle twinkle').style.cssText += 'right:-10px;bottom:10px;animation-delay:0.8s';
  return halo;
}

function stepBase(title, withNext) {
  const root = screenRoot('wizard');

  // Soft pastel sky backdrop behind every setup step
  const sky = add(root, el('div', 'wizard-sky'));

  image(sky, 'art_cloud', 'art w-cloud-l bob-slow');
  image(sky, 'art_cloud', 'art w-cloud-r bob-slow');
  maskIcon(sky, 'art_sparkle', 'sparkle twinkle').style.cssText += 'left:22%;top:18px';
  maskIcon(sky, 'art_sparkle', 'sparkle twinkle').style.cssText += 'right:20%;top:12px;animation-delay:0.9s';

  const top = add(root, el('div', 'wizard-top'));

  add(top, el('span', 'wizard-step-pill', wizardStepText()));

  const body = add(root, el('div', 'wizard-body'));
  const panel = pop(add(body, el('div', 'wizard-card')), 20);

  if (title !== null) {
    label(panel, 'title center wizard-title', title);
  }

  const foot = add(root, el('div', 'wizard-foot'));
  const nextText = wizardEditing && currentStep === STEP_BIRTH
    ? T('Save', 'Guardar', 'Guardar', 'Valider', 'Speichern', 'Salva')
    : T('Next', 'Seguinte', 'Siguiente', 'Suivant', 'Weiter', 'Avanti');

  if (withNext) {
    if (wizardEditing || currentStep > STEP_LANGUAGE) {
      button(foot, 'soft foot-btn', backLabel(), backCb);
    } else {
      add(foot, el('div', 'foot-btn spacer'));
    }
    button(foot, 'primary foot-btn', nextText, nextCb);
  } else if ((wizardEditing || currentStep > STEP_LANGUAGE) && currentStep !== STEP_DONE) {
    button(foot, 'soft foot-btn', wizardEditing && currentStep === STEP_GENDER ? wordCancel() : backLabel(), backCb);
  }

  const dots = add(root, el('div', 'dots'));
  const totalDots = wizardEditing ? EDIT_STEPS.length : STEP_COUNT;
  const activeDot = wizardEditing
    ? Math.max(0, EDIT_STEPS.indexOf(currentStep))
    : (currentStep === STEP_MORE ? STEP_BIRTH : Math.min(currentStep, STEP_COUNT - 1));

  for (let i = 0; i < totalDots; i++) {
    const cls = i === activeDot ? 'dot now' : (i < activeDot ? 'dot on' : 'dot');

    add(dots, el('span', cls));
  }
  wizardMuteButton(root);
  return { root: root, body: panel };
}

// Corner switch on every setup page: silences the taps and tunes (and the sound alerts, the same
// setting the "Sound alerts?" page asks for)
function wizardMuteButton(root) {
  const muted = config.buzzer_on === 0;
  const node = button(root, 'soft round wizard-mute' + (muted ? ' muted' : ''), undefined, wizardMuteCb);

  node.appendChild(icon(muted ? 'mute' : 'bell'));
  node.setAttribute('aria-label', muted
    ? T(`Turn sounds on`, `Ligar os sons`, `Activar los sonidos`, `Activer les sons`, `Töne einschalten`, `Attiva i suoni`)
    : T(`Silence sounds`, `Silenciar os sons`, `Silenciar los sonidos`, `Couper les sons`, `Töne stumm schalten`, `Silenzia i suoni`));
  node.setAttribute('aria-pressed', muted ? 'true' : 'false');
}

function wizardMuteCb(event) {
  const muted = config.buzzer_on !== 0;

  config.buzzer_on = muted ? 0 : 1;
  buzzerStop();
  if (!muted) {
    clickSound();
  }

  const node = event.currentTarget;
  const root = node.parentNode;

  node.remove();
  wizardMuteButton(root);
  toast(muted
    ? T(`Sounds off`, `Sons desligados`, `Sonidos desactivados`, `Sons coupés`, `Töne aus`, `Suoni disattivati`)
    : T(`Sounds on`, `Sons ligados`, `Sonidos activados`, `Sons activés`, `Töne an`, `Suoni attivati`));
}

function languageCb(index) {
  return function () {
    config.language = index;
    config.lang_chosen = 1;
    clickSound();
    showStep(STEP_WELCOME);
  };
}

function buildLanguage() {
  const base = stepBase(null, false);

  add(base.body, el('span', 'wizard-brand', 'Baby Feed Care'));

  const halo = wizardHalo(base.body, true);

  image(halo, 'art_boy_happy', 'art face bob');
  image(halo, 'art_girl_happy', 'art face bob');
  label(base.body, 'title center wizard-title', 'Language · Idioma');
  label(base.body, 'small muted center wizard-sub', 'Choose your language · Escolhe o idioma');

  const grid = add(base.body, el('div', 'language-grid'));

  for (let i = 0; i < LANG_COUNT; i++) {
    const node = button(grid, (langCurrent() === i ? 'primary' : 'soft') + ' lang-btn', undefined, languageCb(i));

    node.insertAdjacentHTML('beforeend', flagSvg(LANG_FLAGS[i]));
    add(node, el('span', '', LANG_NAMES[i]));
  }
  loadScreen(base.root, -1);
}

function countryCb(code) {
  return function () {
    config.country = code;
    clickSound();
    showStep(STEP_GENDER);
  };
}

function countryTitle() {
  return T(`Where do you live?`, `Onde vivem?`, `¿Dónde vivís?`, `Où habitez-vous ?`, `Wo wohnt ihr?`, `Dove vivete?`);
}

function countryNote() {
  return T(`For the vaccine calendar and Mother's Day.`, `Para o calendário de vacinas e o Dia da Mãe.`, `Para el calendario de vacunas y el Día de la Madre.`, `Pour le calendrier des vaccins et la fête des mères.`, `Für den Impfkalender und den Muttertag.`, `Per il calendario vaccinale e la festa della mamma.`);
}

function buildCountry() {
  const base = stepBase(countryTitle(), false);

  label(base.body, 'small muted center wizard-sub', countryNote());

  const grid = add(base.body, el('div', 'country-grid'));

  for (const code of COUNTRY_ORDER) {
    const node = button(grid, (config.country === code ? 'primary' : 'soft') + ' country-btn', undefined, countryCb(code));

    node.insertAdjacentHTML('beforeend', flagSvg(code));
    add(node, el('span', '', countryName(code)));
  }
  loadScreen(base.root, -1);
}

function genderCb(gender) {
  return function () {
    config.gender = gender;
    applyTheme();
    clickSound();
    showStep(STEP_NAME);
  };
}

function genderCard(parent, gender, art_name, text, background, color) {
  const node = button(parent, 'gender-card', undefined, genderCb(gender));

  node.style.background = background;
  image(node, art_name, 'art face');

  const caption = label(node, 'title', text);

  caption.style.color = color;
}

function buildGender() {
  const base = stepBase(T('Boy or girl?', 'É menino ou menina?', '¿Niño o niña?', 'Garçon ou fille ?', 'Junge oder Mädchen?', 'Maschio o femmina?'), false);

  label(base.body, 'small muted center wizard-sub', T('The colours adapt automatically — you can change them anytime.', 'As cores adaptam-se automaticamente — podes mudar quando quiseres.', 'Los colores se adaptan solos — puedes cambiarlos cuando quieras.', 'Les couleurs s\'adaptent — vous pourrez les changer à tout moment.', 'Die Farben passen sich an — jederzeit änderbar.', 'I colori si adattano da soli — puoi cambiarli quando vuoi.'));

  const grid = add(base.body, el('div', 'gender-grid'));

  genderCard(grid, GENDER_BOY, 'art_boy_happy', T('Boy', 'Menino', 'Niño', 'Garçon', 'Junge', 'Maschio'), '#D3E6FD', '#2D4563');
  genderCard(grid, GENDER_GIRL, 'art_girl_happy', T('Girl', 'Menina', 'Niña', 'Fille', 'Mädchen', 'Femmina'), '#FFD9E6', '#5A3345');
  loadScreen(base.root, -1);
}

function nameSubmit() {
  const value = nameInput.value.trim();

  if (value.length === 0) {
    nameInput.focus();
    return;
  }
  config.name = value.slice(0, NAME_MAX_LEN);
  clickSound();
  showStep(STEP_BIRTH);
}

function nameKeyCb(event) {
  if (event.key === 'Enter') {
    event.preventDefault();
    nameSubmit();
  }
}

function buildName() {
  const base = stepBase(null, false);
  const halo = wizardHalo(base.body, false);

  image(halo, config.gender === GENDER_GIRL ? 'art_girl_happy' : 'art_boy_happy', 'art face bob');
  label(base.body, 'title center wizard-title', T('Baby\'s name?', 'Como se chama?', '¿Cómo se llama?', 'Son prénom ?', 'Wie heißt es?', 'Come si chiama?'));

  const preview = add(base.body, el('span', 'wizard-preview-pill', ''));

  function paintPreview() {
    const val = nameInput.value.trim();

    preview.textContent = val
      ? T(`Hello, ${val}!`, `Olá, ${val}!`, `¡Hola, ${val}!`, `Bonjour, ${val} !`, `Hallo, ${val}!`, `Ciao, ${val}!`)
      : T('Type the baby\'s name below', 'Escreve o nome aqui em baixo', 'Escribe el nombre abajo', 'Écrivez son prénom ci-dessous', 'Gib den Namen unten ein', 'Scrivi il nome qui sotto');
  }

  const field = add(base.body, el('div', 'name-field'));

  nameInput = add(field, el('input', 'text-input'));
  nameInput.type = 'text';
  nameInput.maxLength = NAME_MAX_LEN;
  nameInput.placeholder = T('Name', 'Nome', 'Nombre', 'Prénom', 'Name', 'Nome');
  nameInput.value = config.name;
  nameInput.autocomplete = 'off';
  nameInput.autocapitalize = 'words';
  nameInput.addEventListener('keydown', nameKeyCb);
  nameInput.addEventListener('input', paintPreview);
  button(field, 'primary round ok-btn', '✓', nameSubmit);
  paintPreview();
  loadScreen(base.root, -1);
  nameInput.focus();
}

function makeSelect(parent, options, selected, className) {
  const select = add(parent, el('select', 'roller ' + (className || '')));

  for (let i = 0; i < options.length; i++) {
    const option = add(select, el('option', '', options[i]));

    option.value = String(i);
  }
  select.selectedIndex = selected;
  return select;
}

function numberOptions(first, count, pad) {
  const list = [];

  for (let i = 0; i < count; i++) {
    list.push(pad ? pad2(first + i) : String(first + i));
  }
  return list;
}

function dateSelects(parent, year, month, day) {
  const colDay = add(parent, el('div', 'wizard-date-col'));
  const colMonth = add(parent, el('div', 'wizard-date-col'));
  const colYear = add(parent, el('div', 'wizard-date-col'));

  label(colDay, 'small muted', T('Day', 'Dia', 'Día', 'Jour', 'Tag', 'Giorno'));
  label(colMonth, 'small muted', T('Month', 'Mês', 'Mes', 'Mois', 'Monat', 'Mese'));
  label(colYear, 'small muted', T('Year', 'Ano', 'Año', 'Année', 'Jahr', 'Anno'));
  selDay = makeSelect(colDay, numberOptions(1, 31, true), day - 1, 'day');
  selMonth = makeSelect(colMonth, numberOptions(1, 12, true), month - 1, 'month');
  selYear = makeSelect(colYear, numberOptions(YEAR_FIRST, YEAR_COUNT, false), clamp(year - YEAR_FIRST, 0, YEAR_COUNT - 1), 'year');
}

function readDate() {
  const year = YEAR_FIRST + selYear.selectedIndex;
  const month = selMonth.selectedIndex + 1;
  const day = selDay.selectedIndex + 1;

  return { year: year, month: month, day: day, valid: day <= clockDaysInMonth(year, month) };
}

function buildBirth() {
  const article = langIsPt() ? (config.gender === GENDER_GIRL ? 'a ' : 'o ') : '';
  const who = config.name
    ? T(`When was ${config.name} born?`, `Quando nasceu ${article}${config.name}?`, `¿Cuándo nació ${config.name}?`, `Quand est né(e) ${config.name} ?`, `Wann wurde ${config.name} geboren?`, `Quando è nato/a ${config.name}?`)
    : T('Date of birth?', 'Quando nasceu?', '¿Cuándo nació?', 'Date de naissance ?', 'Geburtsdatum?', 'Data di nascita?');
  const base = stepBase(null, true);
  const halo = wizardHalo(base.body, false);

  image(halo, config.gender === GENDER_GIRL ? 'art_girl_happy' : 'art_boy_happy', 'art face');
  label(base.body, 'title center wizard-title', who);

  const row = add(base.body, el('div', 'wizard-date-labels'));

  dateSelects(row, config.birth_year, config.birth_month, config.birth_day);

  const agePill = add(base.body, el('span', 'wizard-preview-pill', ''));

  errorLabel = label(base.body, 'small primary-text center', '');

  function updateAgePreview() {
    const d = readDate();

    errorLabel.textContent = '';
    if (!d.valid) {
      agePill.textContent = dayError();
      return;
    }
    agePill.textContent = clockFormatAge(d.year, d.month, d.day);
  }

  for (const s of [selDay, selMonth, selYear]) {
    s.addEventListener('change', updateAgePreview);
  }
  updateAgePreview();
  loadScreen(base.root, -1);
}

function buzzerChoiceCb(on) {
  return function () {
    config.buzzer_on = on;
    if (on !== 0) {
      buzzerPlay(MELODY_HAPPY);
    }
    showStep(STEP_DONE);
  };
}

function buildBuzzer() {
  const base = stepBase(null, false);
  const halo = wizardHalo(base.body, false);

  image(halo, 'art_note', 'art face bob');
  label(base.body, 'title center wizard-title', T('Sound alerts?', 'Avisos com som?', '¿Avisos con sonido?', 'Alertes sonores ?', 'Töne bei Hinweisen?', 'Avvisi sonori?'));
  label(base.body, 'small muted center wizard-sub', T('To remind you of Milk time and switching breasts.', 'Para lembrar a Hora do Leite e a troca de mama.', 'Para recordar la hora de la leche y el cambio de pecho.', 'Pour rappeler l\'heure du lait et le changement de sein.', 'Erinnert an Milchzeit und Seitenwechsel.', 'Per ricordare l\'ora del latte e il cambio di seno.'));

  const grid = add(base.body, el('div', 'gender-grid buzzer-grid'));

  buttonIcon(grid, 'primary buzzer-card title', 'bell', T('On', 'Ativo', 'Activado', 'Activé', 'An', 'Attivo'), buzzerChoiceCb(1));
  buttonIcon(grid, 'soft buzzer-card title', 'mute', T('Off', 'Desativo', 'Desactivado', 'Désactivé', 'Aus', 'Disattivo'), buzzerChoiceCb(0));
  loadScreen(base.root, -1);
}

function finishCb() {
  // The mum's message follows every finished setup, also when only something was changed
  mumAfterWizard = true;
  config.setup_done = 1;
  storeSaveConfig();
  applyTheme();
  applyBrightness();
  keepAwake(false);
  go(SCREEN_HOME);
}

function buildDone() {
  const base = stepBase(null, false);
  const box = add(base.body, el('div', 'done-box'));
  const halo = wizardHalo(box, false);
  const faceBox = add(halo, el('div', 'done-face'));

  mascot(faceBox, MOOD_HAPPY);
  floatUp(faceBox, 'art_heart', 3, 'hearts');

  const girl = config.gender === GENDER_GIRL;
  const name = config.name;
  const names = babies.order.map(babyInfo).map(function (info, i) {
    return babies.order[i] === babies.active ? config.name : info.name;
  }).filter(Boolean);
  const welcome = names.length > 1
    ? T(`Welcome, ${names.join(' & ')}!`, `Bem-vindos, ${names.join(' e ')}!`, `¡Bienvenidos, ${names.join(' y ')}!`, `Bienvenue, ${names.join(' et ')} !`, `Willkommen, ${names.join(' und ')}!`, `Benvenuti, ${names.join(' e ')}!`)
    : girl ? T(`Welcome, ${name}!`, `Bem-vinda, ${name}!`, `¡Bienvenida, ${name}!`, `Bienvenue, ${name} !`, `Willkommen, ${name}!`, `Benvenuta, ${name}!`) : T(`Welcome, ${name}!`, `Bem-vindo, ${name}!`, `¡Bienvenido, ${name}!`, `Bienvenue, ${name} !`, `Willkommen, ${name}!`, `Benvenuto, ${name}!`);

  label(box, 'title center', welcome);
  label(box, 'body muted center wizard-sub', T('Everything is ready for your daily care.', 'Está tudo pronto para acompanhar o vosso dia a dia.', 'Todo listo para acompañar vuestro día a día.', 'Tout est prêt pour votre quotidien.', 'Alles ist bereit für euren Alltag.', 'Tutto è pronto per accompagnare le vostre giornate.'));

  const summary = add(box, el('div', 'done-summary'));

  add(summary, el('span', 'done-chip', `${pad2(config.birth_day)}/${pad2(config.birth_month)}/${config.birth_year}`));
  add(summary, el('span', 'done-chip', clockFormatAge(config.birth_year, config.birth_month, config.birth_day)));
  add(summary, el('span', 'done-chip', config.buzzer_on !== 0
    ? T('Sound on', 'Som ativo', 'Sonido activo', 'Son activé', 'Ton an', 'Suono attivo')
    : T('Silent', 'Silencioso', 'Silencio', 'Silencieux', 'Lautlos', 'Silenzioso')));

  button(box, 'primary title start-btn', T('Start', 'Começar', 'Empezar', 'Commencer', 'Starten', 'Inizia'), finishCb);
  loadScreen(base.root, -1);
  setTimeout(function () {
    if (box.isConnected) {
      confettiPop(box, 28);
    }
  }, 180);
}

function buildWelcome() {
  const base = stepBase(null, true);
  const box = add(base.body, el('div', 'welcome-box'));

  add(box, el('span', 'wizard-brand', 'Baby Feed Care'));

  const halo = wizardHalo(box, true);

  add(halo, el('div', 'mascot bob')).appendChild(image(halo, 'art_boy_happy', 'art face'));
  add(halo, el('div', 'mascot bob')).appendChild(image(halo, 'art_girl_happy', 'art face'));
  floatUp(halo, 'art_heart', 2, 'hearts');

  label(box, 'title center wizard-title', T('Hi! Shall we meet the baby?', 'Olá! Vamos conhecer o bebé?', '¡Hola! ¿Conocemos al bebé?', 'Bonjour ! On présente bébé ?', 'Hallo! Lernen wir das Baby kennen?', 'Ciao! Presentiamo il bebè?'));
  label(box, 'small muted center wizard-sub', T('It only takes 1 minute to personalise everything for you.', 'Só precisamos de 1 minuto para preparar tudo à vossa medida.', 'Solo tarda 1 minuto en prepararlo todo a vuestra medida.', 'Une petite minute suffit pour tout préparer pour vous.', 'In nur einer Minute ist alles für euch eingerichtet.', 'Basta 1 minuto per preparare tutto su misura per voi.'));

  const highlights = add(box, el('div', 'welcome-highlights'));
  const feats = [
    ['art_heart', T('Feeds & bottles', 'Mamadas e biberões', 'Tomas y biberones', 'Tétées et biberons', 'Stillen & Fläschchen', 'Poppate e biberon')],
    ['art_diaper', T('Diapers & sleep', 'Fraldas e sono', 'Pañales y sueño', 'Couches et sommeil', 'Windeln & Schlaf', 'Pannolini e sonno')],
    ['art_star', T('Reminders & PDFs', 'Lembretes e PDFs', 'Avisos e informes', 'Rappels et PDF', 'Hinweise & Berichte', 'Avvisi e resoconti')],
  ];

  for (const [art, text] of feats) {
    const feat = add(highlights, el('div', 'welcome-feat'));

    image(feat, art);
    add(feat, el('span', '', text));
  }
  loadScreen(base.root, -1);
}

function showStep(step) {
  currentStep = step;
  switch (step) {
    case STEP_LANGUAGE: {
      buildLanguage();
      break;
    }
    case STEP_WELCOME: {
      buildWelcome();
      break;
    }
    case STEP_COUNTRY: {
      buildCountry();
      break;
    }
    case STEP_GENDER: {
      buildGender();
      break;
    }
    case STEP_NAME: {
      buildName();
      break;
    }
    case STEP_BIRTH: {
      buildBirth();
      break;
    }
    case STEP_BUZZER: {
      buildBuzzer();
      break;
    }
    case STEP_DONE: {
      buildDone();
      break;
    }
    case STEP_MORE: {
      buildMore();
      break;
    }
    default: {
      break;
    }
  }
}

function dayError() {
  return T('That day does not exist in that month.', 'Esse dia não existe nesse mês.', 'Ese día no existe en ese mes.', 'Ce jour n\'existe pas ce mois-ci.', 'Diesen Tag gibt es in dem Monat nicht.', 'Quel giorno non esiste in quel mese.');
}

function nextCb() {
  clickSound();

  if (currentStep === STEP_BIRTH) {
    const date = readDate();

    if (!date.valid) {
      errorLabel.textContent = dayError();
      return;
    }
    config.birth_year = date.year;
    config.birth_month = date.month;
    config.birth_day = date.day;
    if (wizardEditing) {
      wizardEditing = false;
      wizardEditBackup = null;
      storeSaveConfig();
      applyTheme();
      keepAwake(false);
      happySound();
      go(SCREEN_SETTINGS);
      toast(T(`Baby details saved ✓`, `Dados do bebé guardados ✓`, `Datos del bebé guardados ✓`, `Infos de bébé enregistrées ✓`, `Babydaten gespeichert ✓`, `Dati del bebè salvati ✓`));
      return;
    }
    if (wizardCreating) {
      showStep(STEP_MORE);
      return;
    }
  }
  showStep(currentStep + 1);
}

function moreBabyCb(yes) {
  return function () {
    clickSound();
    if (!yes) {
      showStep(STEP_BUZZER);
      return;
    }
    // This baby is complete: keep it, then the wizard asks about the next one
    config.setup_done = 1;
    persist();
    babyAdd();
    wizardCreating = true;
  };
}

function buildMore() {
  const base = stepBase(T(`Add another baby?`, `Adicionar outro bebé?`, `¿Añadir otro bebé?`, `Ajouter un autre bébé ?`, `Weiteres Baby hinzufügen?`, `Aggiungere un altro bebè?`), false);

  label(base.body, 'small muted center wizard-sub', T(`Twins or triplets? Each baby gets its own log and timer.`, `Gémeos ou trigémeos? Cada bebé tem os seus registos e o seu cronómetro.`, `¿Gemelos o trillizos? Cada bebé tiene su registro y su cronómetro.`, `Jumeaux ou triplés ? Chaque bébé a son journal et son minuteur.`, `Zwillinge oder Drillinge? Jedes Baby hat sein eigenes Protokoll.`, `Gemelli o trigemini? Ogni bebè ha il suo registro.`));

  const grid = add(base.body, el('div', 'gender-grid'));
  const yes = button(grid, 'gender-card', undefined, moreBabyCb(true));

  yes.style.background = '#E8DEFF';

  const faces = add(yes, el('div', 'more-faces'));

  image(faces, 'art_boy_happy', 'art face');
  image(faces, 'art_girl_happy', 'art face');
  label(yes, 'title', T(`Yes`, `Sim`, `Sí`, `Oui`, `Ja`, `Sì`)).style.color = '#4A3570';

  const no = button(grid, 'gender-card', undefined, moreBabyCb(false));

  no.style.background = config.gender === GENDER_GIRL ? '#FFD9E6' : '#D3E6FD';
  image(no, config.gender === GENDER_GIRL ? 'art_girl_happy' : 'art_boy_happy', 'art face');
  label(no, 'title', T(`No`, `Não`, `No`, `Non`, `Nein`, `No`)).style.color = config.gender === GENDER_GIRL ? '#5A3345' : '#2D4563';
  loadScreen(base.root, -1);
}

function wizardStart(keepValues, editOnly) {
  wizardEditing = Boolean(editOnly);
  wizardCreating = !wizardEditing && config.setup_done === 0;
  wizardEditBackup = wizardEditing ? {
    gender: config.gender,
    name: config.name,
    birth_year: config.birth_year,
    birth_month: config.birth_month,
    birth_day: config.birth_day,
  } : null;
  setTick(null);
  if (!keepValues) {
    config.name = '';
  }
  keepAwake(true);
  showStep(wizardEditing ? STEP_GENDER : STEP_LANGUAGE);
}

// ---------------------------------------------------------------- Start

function pointerDownCb() {
  triggerActivity();
  audioReady();
}

function keyDownCb() {
  triggerActivity();
  if (wantAwake() && !wakeHeld()) {
    requestWakeLock();
  }
  if (asleep) {
    wake(true);
  }
}

function sleepPointerDownCb(event) {
  event.preventDefault();
  event.stopPropagation();
  wake(true);
}

function sleepPointerUpCb() {
  sleepRelease();
}

function visibilityCb() {
  if (document.visibilityState === 'visible') {
    refreshAfterResume();
  } else {
    persist();
    // No listening for the name while the app is not on screen
    hotwordStop();
  }
}

function pageHideCb() {
  persist();
}

// Back from another app, the lock screen or the back/forward cache
function refreshAfterResume() {
  pushCloseShown();
  triggerActivity();
  if (wantAwake()) {
    requestWakeLock();
  }
  syncNow();
  if (isNight() !== nightNow) {
    applyTheme();
    refresh();
  }
  applyBrightness();
  tickCb();
}

function pageShowCb(event) {
  if (event.persisted) {
    refreshAfterResume();
  }
}

function touchEndCb(event) {
  audioUnlock();
  hotwordTouch();
  fullscreenTapCb(event);
  if (wantAwake() && !wakeHeld()) {
    requestWakeLock();
  }
}

function stopPropagationCb(event) {
  event.stopPropagation();
}

function fullscreenChangeCb() {
  if (extrasRefs !== null) {
    extrasTick();
  }
}

// Forgets a running feed (sign out, start over)
function feedReset() {
  session = makeSession();
  snoozeUntil = 0;
  alertedFor = 0;
}

function onlineCb() {
  syncNow();
}

function appStart() {
  babiesLoad();
  storeInit();
  sharedSnapshot = sharedValues();
  accountLoad();
  buzzerSetVolume(config.volume);
  feedRestore();
  applyTheme();
  applyBrightness();

  document.addEventListener('pointerdown', pointerDownCb, true);
  document.addEventListener('pointerdown', fullscreenTextFieldCb, true);
  document.addEventListener('focusin', fullscreenTextFieldCb, true);
  document.addEventListener('keydown', keyDownCb, true);
  document.addEventListener('visibilitychange', visibilityCb);
  window.addEventListener('pagehide', pageHideCb);
  window.addEventListener('pageshow', pageShowCb);
  // An empty touchstart listener lets iOS Safari show :active on buttons
  document.addEventListener('touchstart', noop, { passive: true });
  document.addEventListener('touchend', touchEndCb, { passive: true, capture: true });
  document.addEventListener('click', touchEndCb, true);
  document.addEventListener('fullscreenchange', fullscreenChangeCb);
  document.addEventListener('webkitfullscreenchange', fullscreenChangeCb);
  sleepEl.addEventListener('pointerdown', sleepPointerDownCb);
  sleepEl.addEventListener('pointerup', sleepPointerUpCb);
  sleepEl.addEventListener('pointercancel', sleepPointerUpCb);
  sleepEl.addEventListener('click', stopPropagationCb);

  // The sign-in page starts in English until a language is picked; without sign-in, the phone's
  if (config.setup_done === 0 && !config.lang_chosen) {
    config.language = loginRequired() ? 0 : detectLanguage();
  }
  if (loginRequired()) {
    loginShow();
  } else if (config.setup_done === 0) {
    wizardStart(false);
  } else {
    go(feedActive() ? SCREEN_SESSION : SCREEN_HOME);
  }

  setInterval(tickCb, 1000);
  setInterval(sleepTimerCb, 500);
  setInterval(syncPeriodicCb, SYNC_PERIOD_MS);
  window.addEventListener('online', onlineCb);
  updateWakeLock();
  accountsCheck().then(function (answer) {
    if (account !== null) {
      syncNow();
      pushRestore();
    }
    // A server without accounts: nobody can sign in, so the app opens as before
    if (answer === 'no' && loginOpen) {
      loginOpen = false;
      if (config.setup_done === 0) {
        wizardStart(false);
      } else {
        go(feedActive() ? SCREEN_SESSION : SCREEN_HOME);
      }
    }
  });

  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist();
  }
  offlineStart();
}

appStart();

