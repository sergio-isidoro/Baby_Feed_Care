'use strict';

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

const appEl = document.getElementById('app');
const feedBarEl = document.getElementById('feed-bar');
const screenEl = document.getElementById('screen');
const navEl = document.getElementById('nav');
const topEl = document.getElementById('top');
const sleepEl = document.getElementById('sleep');
const dimEl = document.getElementById('dim');
const fxEl = document.getElementById('fx');

if (feedBarEl) {
  feedBarEl.addEventListener('click', function () {
    clickSound();
    if (feedActive()) {
      go(SCREEN_SESSION);
    } else if (feedRemoteLive() !== null) {
      go(SCREEN_HOME);
    } else if (state.nap_start !== 0) {
      logTab = TAB_SLEEP;
      go(SCREEN_HISTORY);
    } else {
      go(SCREEN_HOME);
    }
  });
}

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
  art_games: [32, 32, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
    + '<rect x="3" y="9" width="26" height="16" rx="8" fill="#c7b0ff" stroke="#5b4366" stroke-width="1.6"/>'
    + '<rect x="6" y="12" width="20" height="10" rx="5" fill="#e6dcff"/>'
    + '<path d="M10.5 14.3v5.4M7.8 17h5.4" stroke="#ff7fa5" stroke-width="2.3" stroke-linecap="round"/>'
    + '<circle cx="20.6" cy="15.8" r="1.6" fill="#ffd54f" stroke="#5b4366" stroke-width="0.9"/>'
    + '<circle cx="23.4" cy="18.3" r="1.6" fill="#ff7fa5" stroke="#5b4366" stroke-width="0.9"/>'
    + '<path d="M16 4.5l1 2.1 2.3.3-1.7 1.6.4 2.2-2-1.1-2 1.1.4-2.2-1.7-1.6 2.3-.3z" fill="#ffd54f" stroke="#5b4366" stroke-width="1" stroke-linejoin="round"/>'
    + '</svg>'],
  art_medal: [32, 32, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
    + '<path d="M10 3h5l2.5 10h-5L10 3z" fill="#ff8fab" stroke="#5b4366" stroke-width="1.4" stroke-linejoin="round"/>'
    + '<path d="M22 3h-5l-2.5 10h5L22 3z" fill="#9adbb3" stroke="#5b4366" stroke-width="1.4" stroke-linejoin="round"/>'
    + '<circle cx="16" cy="20" r="9.2" fill="#ffd54f" stroke="#5b4366" stroke-width="1.6"/>'
    + '<circle cx="16" cy="20" r="6.5" fill="#ffe899" stroke="#e0a92b" stroke-width="1.1"/>'
    + '<path d="M16 14.8l1.45 3.1 3.35.42-2.48 2.32.64 3.34L16 22.3l-2.96 1.68.64-3.34-2.48-2.32 3.35-.42z" fill="#ff9f43" stroke="#5b4366" stroke-width="0.9" stroke-linejoin="round"/>'
    + '</svg>'],
  art_health: [32, 32, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
    + '<rect x="5" y="9" width="22" height="17" rx="4" fill="#ffe0e8" stroke="#5b4366" stroke-width="1.6"/>'
    + '<path d="M11 9V7a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v2" fill="none" stroke="#5b4366" stroke-width="1.6"/>'
    + '<path d="M16 13v9M11.5 17.5h9" stroke="#ff5c8a" stroke-width="3.2" stroke-linecap="round"/>'
    + '</svg>'],
  art_solids: [32, 32, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
    + '<path d="M4 16h24a12 11 0 0 1-24 0z" fill="#ffd9a0" stroke="#5b4366" stroke-width="1.6" stroke-linejoin="round"/>'
    + '<path d="M6 16c0-4 4-6 10-6s10 2 10 6z" fill="#7fd99a" stroke="#5b4366" stroke-width="1.4"/>'
    + '<circle cx="13" cy="12" r="3" fill="#ff8f6b" stroke="#5b4366" stroke-width="1.1"/>'
    + '<circle cx="19" cy="11.5" r="2.6" fill="#ffe066" stroke="#5b4366" stroke-width="1.1"/>'
    + '<path d="M10 27h12" stroke="#5b4366" stroke-width="1.8" stroke-linecap="round"/>'
    + '</svg>'],
  art_timeline: [32, 32, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
    + '<rect x="4" y="5" width="24" height="22" rx="4" fill="#eaf2ff" stroke="#5b4366" stroke-width="1.6"/>'
    + '<rect x="8" y="9" width="4" height="10" rx="2" fill="#b07cf0"/>'
    + '<rect x="14" y="12" width="4" height="11" rx="2" fill="#ff7fa5"/>'
    + '<rect x="20" y="8" width="4" height="7" rx="2" fill="#ffb84d"/>'
    + '<circle cx="22" cy="20" r="2.3" fill="#7cc8ff"/>'
    + '</svg>'],
  art_visits: [32, 32, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
    + '<rect x="4" y="6" width="24" height="21" rx="4" fill="#e6f7f1" stroke="#5b4366" stroke-width="1.6"/>'
    + '<path d="M4 11h24" stroke="#5b4366" stroke-width="1.5"/>'
    + '<path d="M10 4v4M22 4v4" stroke="#5b4366" stroke-width="2" stroke-linecap="round"/>'
    + '<path d="M16 15v8M12 19h8" stroke="#46c39a" stroke-width="2.6" stroke-linecap="round"/>'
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
    thermometer: '<path d="M14 14.76V5a2 2 0 1 0-4 0v9.76a4 4 0 1 0 4 0z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="17.5" r="1.8"/><path d="M12 10v6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    pill: '<rect x="3" y="8" width="18" height="8" rx="4" transform="rotate(-45 12 12)" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9.2 9.2l5.6 5.6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    spoon: '<ellipse cx="12" cy="6.8" rx="3.8" ry="4.4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 11.4V21" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
    timeline: '<rect x="3" y="4" width="18" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7.5 8v8M12 10v7M16.5 7v5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
    visit: '<rect x="3" y="5" width="18" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    search: '<circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
    backup: '<path d="M12 3v11m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    onehand: '<rect x="7" y="2.5" width="10" height="19" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10.5 18h3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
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

  if (isDadOnly()) {
    const first = history.length === 0 && moreList('bottles').length === 1;

    if (birthDay) {
      return {
        title: T(`Congratulations, dad!`, `Parabéns, papá!`, `¡Enhorabuena, papá!`, `Félicitations, papa !`, `Herzlichen Glückwunsch, Papa!`, `Congratulazioni, papà!`),
        lines: [
          [T(`Today a father was born, too.`, `Hoje nasceu também um pai.`, `Hoy también ha nacido un padre.`, `Aujourd'hui, un papa est né aussi.`, `Heute wurde auch ein Vater geboren.`, `Oggi è nato anche un papà.`), true],
          [T(`${name} has arrived, and your arms are a safe home: your voice, your warmth, your heartbeat.`, `${article} ${name} chegou e os teus braços são um lar seguro: a tua voz, o teu calor, o bater do teu coração.`, `${name} ha llegado y tus brazos son un hogar seguro: tu voz, tu calor, el latido de tu corazón.`, `${name} est ${arrivedFr}, et tes bras sont un refuge sûr : ta voix, ta chaleur, les battements de ton cœur.`, `${name} ist da, und deine Arme sind ein sicheres Zuhause: deine Stimme, deine Wärme, dein Herzschlag.`, `${name} è ${arrivedIt} e le tue braccia sono una casa sicura: la tua voce, il tuo calore, il battito del tuo cuore.`), false],
          [T(`You don't need to know everything. Nobody does. You will learn together, one bottle and one cuddle at a time.`, `Não precisas de saber tudo. Ninguém sabe. Vão aprender juntos, um biberão e um colinho de cada vez.`, `No necesitas saberlo todo. Nadie lo sabe. Aprenderéis juntos, un biberón y un abrazo cada vez.`, `Tu n'as pas besoin de tout savoir. Personne ne sait tout. Vous apprendrez ensemble, un biberon et un câlin à la fois.`, `Du musst nicht alles wissen. Niemand weiß alles. Ihr lernt zusammen, ein Fläschchen und eine Umarmung nach der anderen.`, `Non devi sapere tutto. Nessuno lo sa. Imparerete insieme, un biberon e una coccola alla volta.`), false],
          [T(`On the hard days, remember: you are doing something huge and beautiful. Every cuddle counts.`, `Nos dias difíceis, lembra-te: estás a fazer algo enorme e bonito. Cada abraço conta.`, `En los días difíciles, recuerda: estás haciendo algo enorme y precioso. Cada abrazo cuenta.`, `Les jours difficiles, souviens-toi : tu fais quelque chose d'immense et de beau. Chaque câlin compte.`, `An schweren Tagen denk daran: Du leistest etwas Großes und Wunderschönes. Jede Umarmung zählt.`, `Nei giorni difficili ricorda: stai facendo qualcosa di immenso e bellissimo. Ogni abbraccio conta.`), false],
          [T(`Rest when you can, ask for help without fear, and be gentle with yourself.`, `Descansa quando puderes, pede ajuda sem medo e sê gentil contigo.`, `Descansa cuando puedas, pide ayuda sin miedo y sé amable contigo.`, `Repose-toi quand tu peux, demande de l'aide sans crainte et sois doux avec toi-même.`, `Ruh dich aus, wann immer du kannst, bitte ohne Scheu um Hilfe und sei sanft zu dir.`, `Riposa quando puoi, chiedi aiuto senza paura e sii gentile con te stesso.`), false],
          [T(`You are exactly the dad your baby needs.`, `És exatamente o pai de que o teu bebé precisa.`, `Eres exactamente el papá que tu bebé necesita.`, `Tu es exactement le papa dont ton bébé a besoin.`, `Du bist genau der Papa, den dein Baby braucht.`, `Sei esattamente il papà di cui il tuo bambino ha bisogno.`), true],
        ],
      };
    }
    return {
      title: T(`What a lovely start, dad!`, `Que lindo começo, papá!`, `¡Qué bonito comienzo, papá!`, `Quel joli début, papa !`, `Was für ein schöner Anfang, Papa!`, `Che bell'inizio, papà!`),
      lines: [
        [first
          ? T(`Your first bottle is logged: the beginning of a beautiful story between you and ${name}.`, `O primeiro biberão está registado: o início de uma história linda entre ti e ${between} ${name}.`, `Ya está registrado el primer biberón: el comienzo de una historia preciosa entre tú y ${name}.`, `Le premier biberon est noté : le début d'une belle histoire entre toi et ${name}.`, `Das erste Fläschchen ist eingetragen: der Anfang einer wunderschönen Geschichte zwischen dir und ${name}.`, `Il primo biberon è registrato: l'inizio di una storia bellissima tra te e ${name}.`)
          : T(`Here begins a beautiful story between you and ${name}. Every bottle, every nap, every cuddle will have its place here.`, `Começa aqui uma história linda entre ti e ${between} ${name}. Cada biberão, cada soninho e cada abraço vão ter aqui o seu lugar.`, `Aquí empieza una historia preciosa entre tú y ${name}. Cada biberón, cada siesta y cada abrazo tendrán aquí su lugar.`, `Ici commence une belle histoire entre toi et ${name}. Chaque biberon, chaque sieste et chaque câlin auront leur place ici.`, `Hier beginnt eine wunderschöne Geschichte zwischen dir und ${name}. Jedes Fläschchen, jedes Schläfchen und jede Umarmung hat hier ihren Platz.`, `Qui comincia una storia bellissima tra te e ${name}. Ogni biberon, ogni nanna e ogni coccola avranno qui il loro posto.`), true],
        [T(`Parenting is something you both learn. Some days are easy, some are hard, and both are part of it.`, `Cuidar é uma aprendizagem a dois: há dias fáceis e dias difíceis, e ambos fazem parte.`, `Cuidar es algo que aprendéis los dos: hay días fáciles y días difíciles, y ambos forman parte.`, `Être parent s'apprend à deux : il y a des jours faciles et des jours difficiles, et les deux en font partie.`, `Elternsein lernt ihr zu zweit: Es gibt leichte und schwere Tage, und beide gehören dazu.`, `Essere genitori si impara in due: ci sono giorni facili e giorni difficili, e fanno tutti parte del percorso.`), false],
        [T(`Trust yourself and your baby. You are giving warmth, safety, comfort and love.`, `Confia em ti e no teu bebé. Estás a dar-lhe calor, segurança, colo e amor.`, `Confía en ti y en tu bebé. Le das calor, seguridad, consuelo y amor.`, `Fais confiance à ton instinct et à ton bébé. Tu lui donnes chaleur, sécurité et amour.`, `Vertraue dir und deinem Baby. Du gibst Wärme, Geborgenheit, Trost und Liebe.`, `Fidati di te e del tuo bambino. Gli stai dando calore, sicurezza, conforto e amore.`), false],
        [T(`Drink water, eat well, and rest when your baby rests.`, `Bebe água, come bem e descansa quando o bebé descansar.`, `Bebe agua, come bien y descansa cuando tu bebé descanse.`, `Bois de l'eau, mange bien et repose-toi quand ton bébé se repose.`, `Trink Wasser, iss gut und ruh dich aus, wenn dein Baby schläft.`, `Bevi acqua, mangia bene e riposa quando riposa il tuo bambino.`), false],
        [T(`We are here with you, one moment at a time. You can do this!`, `Estamos aqui contigo, momento a momento. Tu consegues!`, `Estamos contigo, momento a momento. ¡Tú puedes!`, `Nous sommes là avec toi, instant après instant. Tu vas y arriver !`, `Wir sind bei dir, Moment für Moment. Du schaffst das!`, `Siamo qui con te, un momento alla volta. Ce la puoi fare!`), true],
      ],
    };
  }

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

function dadHoldingSvg() {
  return `<svg class="scene-svg" viewBox="0 0 160 160" aria-hidden="true">
  <defs><clipPath id="dad-clip"><circle cx="80" cy="86" r="70"/></clipPath></defs>
  <circle cx="80" cy="86" r="70" fill="var(--soft)"/>
  <g clip-path="url(#dad-clip)">
  <path d="M32 160c4-42 20-62 48-64c28 2 44 22 48 64z" fill="var(--primary)"/>
  <path d="M68 80h24v16a12 12 0 0 1-24 0z" fill="${SKIN_SHADE}"/>
  <circle cx="80" cy="54" r="25" fill="${SKIN}"/>
  <path d="M55 50a25 25 0 0 1 50 0c-4-12-13-18-25-18s-21 6-25 18z" fill="${HAIR}"/>
  <path d="M67 57q4.5 3.5 9 0M85 57q4.5 3.5 9 0" fill="none" stroke="${EYE}" stroke-width="2.4" stroke-linecap="round"/>
  <ellipse cx="64" cy="65" rx="5" ry="3" fill="${CHEEK}"/>
  <ellipse cx="96" cy="65" rx="5" ry="3" fill="${CHEEK}"/>
  <path d="M74 68q6 4.8 12 0" fill="none" stroke="${MOUTH}" stroke-width="2.4" stroke-linecap="round"/>
  <circle cx="94" cy="112" r="18" fill="${SKIN}"/>
  <path d="M78 106a16 16 0 0 1 32 0c-3-8-9-11-16-11s-13 3-16 11z" fill="#ffdfba" opacity="0.5"/>
  <path d="M87 113q3 2.5 6 0M98 113q3 2.5 6 0" fill="none" stroke="${EYE}" stroke-width="2" stroke-linecap="round"/>
  <path d="M91 120q4 3 8 0" fill="none" stroke="${MOUTH}" stroke-width="2" stroke-linecap="round"/>
  <path d="M48 114q16 22 50 20" fill="none" stroke="${SKIN}" stroke-width="11" stroke-linecap="round"/>
  <g class="belly-heart"><path d="M56 106c-8-5-4-12 0-7c4-5 8 2 0 7z" fill="#ffffff"/></g>
  </g>
  </svg>`;
}

function mumWelcomeShow(birthDay) {
  mumLayerShow(mumText(birthDay), isDadOnly() ? dadHoldingSvg() : nursingSvg());
}

function mumFutureText(daysLeft) {
  const name = config.name;
  const girl = config.gender === GENDER_GIRL;
  const who = name
    ? T(name, `${girl ? 'a' : 'o'} ${name}`, name, name, name, name)
    : T(`your baby`, `o teu bebé`, `tu bebé`, `ton bébé`, `dein Baby`, `il tuo bambino`);

  if (isDadOnly()) {
    const dLines = [
      [T(`Soon you will hold ${who} in your arms.`, `Em breve terás ${who} nos teus braços.`, `Pronto tendrás a ${who} en tus brazos.`, `Bientôt tu tiendras ${who} dans tes bras.`, `Bald hältst du ${who} in deinen Armen.`, `Presto terrai ${who} tra le tue braccia.`), true],
      [T(`Every day ${who} gets closer to hearing your voice and feeling your warmth.`, `Todos os dias ${who} fica mais perto de ouvir a tua voz e sentir o teu calor.`, `Cada día ${who} está más cerca de oír tu voz y sentir tu calor.`, `Chaque jour, ${who} se rapproche de ta voix et de ta chaleur.`, `Jeden Tag ist ${who} deiner Stimme und Wärme ein Stück näher.`, `Ogni giorno ${who} è più vicino a sentire la tua voce e il tuo calore.`), false],
    ];

    if (daysLeft > 0 && daysLeft <= 300) {
      dLines.push([daysLeft === 1
        ? T(`Just 1 day to go until the big hello!`, `Falta só 1 dia para o grande encontro!`, `¡Solo falta 1 día para el gran encuentro!`, `Plus qu'un jour avant la grande rencontre !`, `Nur noch 1 Tag bis zum großen Kennenlernen!`, `Manca solo 1 giorno al grande incontro!`)
        : T(`${daysLeft} days to go until the big hello.`, `Faltam ${daysLeft} dias para o grande encontro.`, `Faltan ${daysLeft} días para el gran encuentro.`, `Plus que ${daysLeft} jours avant la grande rencontre.`, `Noch ${daysLeft} Tage bis zum großen Kennenlernen.`, `Mancano ${daysLeft} giorni al grande incontro.`), true]);
    }
    dLines.push(
      [T(`Take it easy: nothing needs to be perfect. What your baby will want most is you.`, `Prepara-te com calma: nada precisa de ser perfeito. O que o teu bebé mais vai querer és tu.`, `Prepárate con calma: nada tiene que ser perfecto. Lo que tu bebé más querrá eres tú.`, `Prépare-toi en douceur : rien n'a besoin d'être parfait. Ce que ton bébé voudra le plus, c'est toi.`, `Lass dir Zeit: Nichts muss perfekt sein. Am meisten wird dein Baby dich wollen.`, `Preparati con calma: niente deve essere perfetto. Ciò che il tuo bambino vorrà di più sei tu.`), false],
      [T(`Rest, take care of yourself, and get ready for the best adventure.`, `Descansa, cuida de ti e prepara-te para a melhor aventura.`, `Descansa, cuídate y prepárate para la mejor aventura.`, `Repose-toi, prends soin de toi et prépare-toi à la plus belle aventure.`, `Ruh dich aus, pass auf dich auf und freu dich auf das schönste Abenteuer.`, `Riposa, prenditi cura di te e preparati alla più bella avventura.`), false],
      [T(`You are going to be a wonderful dad. You already are.`, `Vais ser um pai maravilhoso. Já és.`, `Vas a ser un papá maravilloso. Ya lo eres.`, `Tu vas être un papa merveilleux. Tu l'es déjà.`, `Du wirst ein wunderbarer Papa. Du bist es schon.`, `Sarai un papà meraviglioso. Lo sei già.`), true],
    );
    return {
      title: T(`Hello, dad-to-be!`, `Olá, futuro papá!`, `¡Hola, futuro papá!`, `Bonjour, futur papa !`, `Hallo, werdender Papa!`, `Ciao, futuro papà!`),
      lines: dLines,
    };
  }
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
  mumLayerShow(mumFutureText(daysLeft), isDadOnly() ? dadHoldingSvg() : pregnantSvg());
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

// Father's Day by country: PT/ES/IT = 19 March, BR = 2nd Sunday of August, DE = Ascension Day (Easter + 39),
// otherwise 3rd Sunday of June (GB/FR/US/WHO)
function fathersDay(year) {
  const c = (config && config.country) || 'PT';

  if (c === 'PT' || c === 'ES' || c === 'IT') {
    return dayNumberOf(year, 3, 19);
  }
  if (c === 'BR') {
    const first = new Date(Date.UTC(year, 7, 1)).getUTCDay();
    const firstSunday = 1 + ((7 - first) % 7);

    return dayNumberOf(year, 8, firstSunday + 7);
  }
  if (c === 'DE') {
    const easter = easterDate(year);

    return dayNumberOf(year, easter.month, easter.day) + 39;
  }
  const first = new Date(Date.UTC(year, 5, 1)).getUTCDay();
  const firstSunday = 1 + ((7 - first) % 7);

  return dayNumberOf(year, 6, firstSunday + 14);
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
  if (!isDadOnly() && dayNumber === mothersDay(year)) {
    return { id: 'mothers', big: true, hat: 'crown', decor: 'flower', colors: ['#ffb3cf', '#ffd36b', '#c59bff', '#8ed8f8'], mum: true,
      greet: T(`Happy Mother's Day!`, `Feliz Dia da Mãe!`, `¡Feliz Día de la Madre!`, `Bonne fête des mères !`, `Alles Liebe zum Muttertag!`, `Buona festa della mamma!`) };
  }
  if ((isDadOnly() || (config && config.dad_messages !== 0)) && dayNumber === fathersDay(year)) {
    return { id: 'fathers', big: true, hat: 'crown', decor: 'star', colors: ['#7cc8ff', '#ffd36b', '#9bd1ff', '#b9e3ff'], dad: true,
      greet: T(`Happy Father's Day!`, `Feliz Dia do Pai!`, `¡Feliz Día del Padre!`, `Bonne fête des pères !`, `Alles Liebe zum Vatertag!`, `Buona festa del papà!`) };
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

  if (fest.dad) {
    return {
      title: fest.greet,
      body: T(`Today is all about you. Thank you for every bottle, every night and every cuddle. ${name} is so lucky to have you.`, `Hoje o dia é teu. Obrigado por cada biberão, cada noite e cada abraço. Que sorte tem ${config.gender === GENDER_GIRL ? 'a' : 'o'} ${name} em ter-te.`, `Hoy el día es tuyo. Gracias por cada biberón, cada noche y cada abrazo. ${name} tiene mucha suerte de tenerte.`, `Aujourd'hui, c'est ta fête. Merci pour chaque biberon, chaque nuit et chaque câlin. ${name} a tellement de chance de t'avoir.`, `Heute ist dein Tag. Danke für jedes Fläschchen, jede Nacht und jede Umarmung. ${name} hat so ein Glück, dich zu haben.`, `Oggi è la tua festa. Grazie per ogni biberon, ogni notte e ogni abbraccio. ${name} è così fortunat${config.gender === GENDER_GIRL ? 'a' : 'o'} ad averti.`),
    };
  }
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

// ---- Medals: days of life and milestones across every log

const MEDAL_DAYS = [7, 30, 100, 180, 200, 365, 500, 1000];
const MEDAL_FEEDS = [10, 50, 100, 250, 500, 1000];
const MEDAL_GROUPS = [
  { kind: 'days', prefix: 'd', list: MEDAL_DAYS, ribbonA: '#ff7fa5', ribbonB: '#4fb3f0' },
  { kind: 'feeds', prefix: 'f', list: MEDAL_FEEDS, ribbonA: '#ff7fa5', ribbonB: '#ffb8d0' },
  { kind: 'vitd', prefix: 'v', list: [7, 30, 60, 100, 200, 365], ribbonA: '#ffa93a', ribbonB: '#ffe066' },
  { kind: 'diapers', prefix: 'p', list: [10, 50, 100, 250, 500, 1000], ribbonA: '#4fb3f0', ribbonB: '#9ad8ff' },
  { kind: 'sleep', prefix: 's', list: [10, 50, 100, 250, 500], ribbonA: '#9c7cf0', ribbonB: '#cdbaff' },
  { kind: 'bottles', prefix: 'b', list: [10, 50, 100, 250, 500], ribbonA: '#ff8fb8', ribbonB: '#ffd1e1' },
  { kind: 'pump', prefix: 'u', list: [5, 25, 50, 100, 250], ribbonA: '#46c39a', ribbonB: '#9ee8ce' },
  { kind: 'diary', prefix: 'm', list: [1, 5, 10, 25, 50], ribbonA: '#f06292', ribbonB: '#ffd54f' },
  { kind: 'growth', prefix: 'g', list: [1, 5, 10, 20], ribbonA: '#5cc689', ribbonB: '#b4eccb' },
  { kind: 'mood', prefix: 'e', list: [5, 25, 50, 100], ribbonA: '#ff9a6b', ribbonB: '#ffd3b8' },
  { kind: 'games', prefix: 'j', list: [1, 3, 6, 10, 15, 25, 40, 60], ribbonA: '#b07cf0', ribbonB: '#ff7fa5' },
];

function medalSvg(text, ribbonA, ribbonB) {
  const a = ribbonA || '#ff7fa5';
  const b = ribbonB || '#4fb3f0';

  return '<svg class="medal" viewBox="0 0 92 112" aria-hidden="true">'
    + `<path d="M28 0 L46 34 L64 0 L78 0 L52 44 L40 44 L14 0 Z" fill="${a}"/><path d="M36 0 L46 20 L56 0 Z" fill="${b}"/>`
    + '<circle cx="46" cy="72" r="34" fill="#ffc94d" stroke="#e0a520" stroke-width="3"/>'
    + '<circle cx="46" cy="72" r="26" fill="#ffd975" stroke="#f0b93a" stroke-width="2"/>'
    + `<text x="46" y="80" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="600" font-size="${text.length > 3 ? 17 : 22}" fill="#a86a00">${text}</text>`
    + '<path class="shine" d="M26 58 Q34 46 46 44" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg>';
}

function medalGroupByKind(kind) {
  return MEDAL_GROUPS.find(function (group) {
    return group.kind === kind;
  }) || MEDAL_GROUPS[0];
}

function medalsDiaperTotal() {
  const seen = new Set();

  for (const record of days) {
    if (record && typeof record.day === 'number') {
      seen.add(record.day);
    }
  }
  for (const record of moreList('diapers')) {
    if (record && typeof record.start === 'number') {
      seen.add(clockDayNumber(record.start));
    }
  }

  let total = 0;

  for (const dayNum of seen) {
    const counts = diaperCountsForDay(dayNum);

    total += counts.wet + counts.dirty;
  }
  return total;
}

function medalCurrentValue(kind) {
  switch (kind) {
    case 'days': return Math.max(0, todayNumber() - babyBornDay());
    case 'feeds': return history.length;
    case 'vitd': return typeof vitdAllEntries === 'function' ? vitdAllEntries().length : 0;
    case 'diapers': return medalsDiaperTotal();
    case 'sleep': return naps.length;
    case 'bottles': return moreList('bottles').length;
    case 'pump': return moreList('pump').length;
    case 'diary': return moreList('diary').length;
    case 'growth': return moreList('growth').length;
    case 'mood': return moreList('mood').length;
    case 'games': return typeof gamesCompletedCount === 'function' ? gamesCompletedCount() : 0;
    default: return 0;
  }
}

function medalCategoryTitle(kind) {
  switch (kind) {
    case 'days': return T('Days together', 'Dias juntos', 'Días juntos', 'Jours ensemble', 'Tage zusammen', 'Giorni insieme');
    case 'feeds': return T('Breastfeeds', 'Mamadas', 'Tomas', 'Tétées', 'Stillen', 'Poppate');
    case 'vitd': return T('Vitamin D', 'Vitamina D', 'Vitamina D', 'Vitamine D', 'Vitamin D', 'Vitamina D');
    case 'diapers': return T('Diapers', 'Fraldas', 'Pañales', 'Couches', 'Windeln', 'Pannolini');
    case 'sleep': return T('Naps & sleep', 'Sestas e sono', 'Siestas y sueño', 'Siestes et sommeil', 'Schläfchen', 'Nanne e sonno');
    case 'bottles': return T('Bottles', 'Biberões', 'Biberones', 'Biberons', 'Fläschchen', 'Biberon');
    case 'pump': return T('Pumping', 'Extrações', 'Extracciones', 'Tirages', 'Abpumpen', 'Estrazioni');
    case 'diary': return T('Diary moments', 'Momentos do diário', 'Momentos del diario', 'Moments du journal', 'Tagebuch-Momente', 'Momenti del diario');
    case 'growth': return T('Growth checks', 'Medições', 'Mediciones', 'Mesures', 'Messungen', 'Misurazioni');
    case 'mood': return T('Mood entries', 'Disposição', 'Ánimo', 'Humeur', 'Befinden', 'Umore');
    case 'games': return T('Games played', 'Jogos concluídos', 'Juegos completados', 'Jeux réussis', 'Spiele geschafft', 'Giochi completati');
    default: return '';
  }
}

function medalUnit(kind) {
  switch (kind) {
    case 'days': return T('days', 'dias', 'días', 'jours', 'Tage', 'giorni');
    case 'feeds': return T('feeds', 'mamadas', 'tomas', 'tétées', 'Mahlzeiten', 'poppate');
    case 'vitd': return T('doses', 'doses', 'dosis', 'doses', 'Gaben', 'dosi');
    case 'diapers': return T('diapers', 'fraldas', 'pañales', 'couches', 'Windeln', 'pannolini');
    case 'sleep': return T('naps', 'sestas', 'siestas', 'siestes', 'Schläfchen', 'nanne');
    case 'bottles': return T('bottles', 'biberões', 'biberones', 'biberons', 'Fläschchen', 'biberon');
    case 'pump': return T('sessions', 'extrações', 'sesiones', 'séances', 'Sitzungen', 'sessioni');
    case 'diary': return T('moments', 'momentos', 'momentos', 'moments', 'Momente', 'momenti');
    case 'growth': return T('checks', 'medições', 'mediciones', 'mesures', 'Messungen', 'misure');
    case 'mood': return T('logs', 'registos', 'registros', 'entrées', 'Einträge', 'voci');
    case 'games': return T('levels', 'níveis', 'niveles', 'niveaux', 'Level', 'livelli');
    default: return '';
  }
}

function medalShortLabel(medal) {
  return `${medal.count} ${medalUnit(medal.kind)}${medal.kind === 'vitd' ? ' Vit. D' : (medal.kind === 'games' ? ` (${T('games', 'jogos', 'juegos', 'jeux', 'Spiele', 'giochi')})` : '')}`;
}

function visibleMedalGroups() {
  return isDadOnly()
    ? MEDAL_GROUPS.filter(function (group) {
      return group.kind !== 'feeds' && group.kind !== 'pump';
    })
    : MEDAL_GROUPS;
}

// Every medal reached so far: [{ key, kind, count, ribbonA, ribbonB }]
function medalsReached() {
  const list = [];

  for (const group of visibleMedalGroups()) {
    const current = medalCurrentValue(group.kind);

    for (const count of group.list) {
      if (current >= count) {
        list.push({
          key: group.prefix + count,
          kind: group.kind,
          count: count,
          ribbonA: group.ribbonA,
          ribbonB: group.ribbonB,
        });
      }
    }
  }
  return list;
}

function medalText(medal) {
  const name = config.name;

  switch (medal.kind) {
    case 'days':
      return {
        title: T(`${medal.count} days together!`, `${medal.count} dias juntos!`, `¡${medal.count} días juntos!`, `${medal.count} jours ensemble !`, `${medal.count} Tage zusammen!`, `${medal.count} giorni insieme!`),
        body: T(`${name} has been in your arms for ${medal.count} days. What a journey!`, `Há ${medal.count} dias que ${config.gender === GENDER_GIRL ? 'a' : 'o'} ${name} está nos teus braços. Que caminho lindo!`, `${name} lleva ${medal.count} días en tus brazos. ¡Qué camino tan bonito!`, `${name} est dans tes bras depuis ${medal.count} jours. Quel beau chemin !`, `Seit ${medal.count} Tagen liegt ${name} in deinen Armen. Was für ein Weg!`, `Da ${medal.count} giorni ${name} è tra le tue braccia. Che bel cammino!`),
      };
    case 'feeds':
      return {
        title: T(`${medal.count} feeds logged!`, `${medal.count} mamadas registadas!`, `¡${medal.count} tomas registradas!`, `${medal.count} tétées notées !`, `${medal.count} Mahlzeiten eingetragen!`, `${medal.count} poppate registrate!`),
        body: T(`Each one is love, patience and time. You deserve this medal!`, `Cada uma é amor, paciência e tempo. Mereces esta medalha!`, `Cada una es amor, paciencia y tiempo. ¡Te mereces esta medalla!`, `Chacune est amour, patience et temps. Tu mérites cette médaille !`, `Jede ist Liebe, Geduld und Zeit. Diese Medaille hast du verdient!`, `Ognuna è amore, pazienza e tempo. Ti meriti questa medaglia!`),
      };
    case 'vitd':
      return {
        title: T(`${medal.count} Vitamin D days!`, `${medal.count} dias de Vitamina D!`, `¡${medal.count} días de Vitamina D!`, `${medal.count} jours de Vitamine D !`, `${medal.count} Tage Vitamin D!`, `${medal.count} giorni di Vitamina D!`),
        body: T(`Sunny drops of care every day for ${name}!`, `Gotinhas de sol e cuidado para ${name}!`, `¡Gotitas de sol y cariño cada día para ${name}!`, `Des petites gouttes de soleil chaque jour pour ${name} !`, `Sonnige Tropfen Fürsorge jeden Tag für ${name}!`, `Gocce di sole e cura ogni giorno per ${name}!`),
      };
    case 'diapers':
      return {
        title: T(`${medal.count} diapers changed!`, `${medal.count} fraldas registadas!`, `¡${medal.count} pañales registrados!`, `${medal.count} couches notées !`, `${medal.count} Windeln gewechselt!`, `${medal.count} pannolini registrati!`),
        body: T(`So much love in every tiny change. Fresh, comfy and happy!`, `Tanto amor em cada troca. Bebé sequinho, confortável e feliz!`, `Tanto amor en cada cambio. ¡Limpiecito, cómodo y feliz!`, `Tellement d'amour à chaque change. Tout propre et heureux !`, `So viel Liebe bei jedem Wickeln. Frisch und zufrieden!`, `Tanto amore ad ogni cambio. Pulito, comodo e felice!`),
      };
    case 'sleep':
      return {
        title: T(`${medal.count} sweet naps!`, `${medal.count} sestas doces!`, `¡${medal.count} dulces siestas!`, `${medal.count} douces siestes !`, `${medal.count} süße Schläfchen!`, `${medal.count} dolci nanne!`),
        body: T(`Dreamy moments helping ${name} grow strong and rested.`, `Soninhos cheios de paz que ajudam ${name} a crescer feliz.`, `Momentos de calma que ayudan a ${name} a crecer fuerte.`, `Des moments tout doux pour faire grandir ${name} en paix.`, `Ruhige Träume helfen ${name}, groß und stark zu werden.`, `Dolci momenti che aiutano ${name} a crescere sereno.`),
      };
    case 'bottles':
      return {
        title: T(`${medal.count} bottles logged!`, `${medal.count} biberões registados!`, `¡${medal.count} biberones registrados!`, `${medal.count} biberons notés !`, `${medal.count} Fläschchen eingetragen!`, `${medal.count} biberon registrati!`),
        body: T(`Warm feeds and full tummies — every drop counts for ${name}!`, `Barriguinha cheia e coração quentinho — cada gota conta!`, `¡Barriguita llena y corazón feliz — cada gota cuenta!`, `Bien au chaud et le ventre plein — chaque goutte compte !`, `Volles Bäuchlein, glückliches Baby — jeder Tropfen zählt!`, `Pancino pieno e tanto amore — ogni goccia conta!`),
      };
    case 'pump':
      return {
        title: T(`${medal.count} pumping sessions!`, `${medal.count} extrações registadas!`, `¡${medal.count} extracciones registradas!`, `${medal.count} tirages notés !`, `${medal.count} Abpumpsitzungen!`, `${medal.count} estrazioni registrate!`),
        body: T(`Such dedication and love stored drop by drop for ${name}.`, `Quanta dedicação! Ouro líquido guardado com amor para ${name}.`, `¡Cuánta dedicación! Oro líquido guardado con amor para ${name}.`, `Quelle belle dévotion ! De l'or blanc préparé avec amour.`, `So viel Hingabe und Liebe, Tropfen für Tropfen gesammelt.`, `Quanta dedizione e amore raccolto goccia dopo goccia.`),
      };
    case 'diary':
      return {
        title: T(`${medal.count} diary moments!`, `${medal.count} memórias no diário!`, `¡${medal.count} recuerdos en el diario!`, `${medal.count} souvenirs dans le journal !`, `${medal.count} Tagebuch-Momente!`, `${medal.count} ricordi nel diario!`),
        body: T(`Tiny milestones saved forever to treasure with ${name}.`, `Pequenas conquistas guardadas para sempre no coração.`, `Pequeños logros guardados para siempre con ${name}.`, `De précieux souvenirs gardés pour toujours avec ${name}.`, `Kleine Meilensteine für immer mit ${name} bewahrt.`, `Piccoli traguardi custoditi per sempre con ${name}.`),
      };
    case 'growth':
      return {
        title: T(`${medal.count} growth checks!`, `${medal.count} medições de crescimento!`, `¡${medal.count} mediciones registradas!`, `${medal.count} mesures enregistrées !`, `${medal.count} Wachstumsmessungen!`, `${medal.count} misurazioni di crescita!`),
        body: T(`Look how wonderfully ${name} is growing every single week!`, `Que alegria acompanhar o crescimento lindo de ${name}!`, `¡Qué alegría ver cómo crece ${name} cada semana!`, `Quel bonheur de voir ${name} grandir semaine après semaine !`, `Wie wunderbar ${name} Woche für Woche wächst!`, `Che gioia veder crescere ${name} settimana dopo settimana!`),
      };
    case 'mood':
      return {
        title: T(`${medal.count} mood check-ins!`, `${medal.count} registos de disposição!`, `¡${medal.count} registros de ánimo!`, `${medal.count} suivis d'humeur !`, `${medal.count} Befindenseinträge!`, `${medal.count} note di umore!`),
        body: T(`Listening closely to every cue shows how deeply you care.`, `Ouvir cada sinal mostra todo o teu carinho por ${name}.`, `Escuchar cada señal demuestra cuánto quieres a ${name}.`, `Être attentif à chaque signe montre tout ton amour.`, `Auf jedes Zeichen zu achten zeigt deine große Fürsorge.`, `Ascoltare ogni segnale dimostra quanto ami ${name}.`),
      };
    case 'games':
      return {
        title: T(`${medal.count} game levels cleared!`, `${medal.count} níveis de jogos concluídos!`, `¡${medal.count} niveles superados!`, `${medal.count} niveaux réussis !`, `${medal.count} Spiel-Level geschafft!`, `${medal.count} livelli di gioco superati!`),
        body: T(`Fun breaks and giggles matter too! Great job playing!`, `As pausas divertidas e sorrisos também contam! Parabéns!`, `¡Las pausas divertidas y risas también importan! ¡Genial!`, `Les pauses rigolotes comptent aussi ! Bravo pour la partie !`, `Lustige Pausen und Lächeln zählen auch! Super gespielt!`, `Anche le pause divertenti contano! Ottima partita!`),
      };
    default:
      return { title: '', body: '' };
  }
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
  card.insertAdjacentHTML('afterbegin', medalSvg(String(medal.count), medal.ribbonA, medal.ribbonB));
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
  const oled = Boolean(nightNow && config.night_oled !== 0);

  if (oled) {
    const bg = '#000000';
    const cardColor = '#0C0C10';

    pal = {
      bg: bg, card: cardColor, lip: '#16161E', primary: colorMix(theme.primary, bg, 175), soft: '#181622',
      accent: '#D9B266', text: '#DED7E8', muted: '#867D96', onPrimary: bg,
    };
  } else if (nightNow) {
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

  document.documentElement.classList.toggle('night-oled', oled);
  document.documentElement.classList.toggle('one-hand', Boolean(config.one_hand !== 0));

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

  const remoteFeed = !feedActive() ? feedRemoteLive() : null;

  bedsideTime.textContent = formatClock(now.hour, now.minute);
  bedsideTime.classList.toggle('h12', Boolean(config && config.clock_12h));
  if (feedActive()) {
    bedsideNext.textContent = T('Feeding', 'A mamar', 'Tomando el pecho', 'Tétée en cours', 'Wird gestillt', 'In allattamento');
  } else if (remoteFeed !== null) {
    bedsideNext.textContent = `${T('Feeding', 'A mamar', 'Tomando el pecho', 'Tétée', 'Stillt', 'Poppata')} · ${sideName(remoteFeed.side)} (${feedRemoteElapsedText(remoteFeed)})`;
  } else if (state.last_feed_end === 0) {
    bedsideNext.textContent = '';
  } else if (remaining > 0) {
    const text = clockFormatDuration(remaining);

    bedsideNext.textContent = T(`Next feed or bottle in ${text}`, `Próxima mamada ou biberão em ${text}`, `Próxima toma o biberón en ${text}`, `Prochaine tétée ou biberon dans ${text}`, `Nächstes Stillen oder Fläschchen in ${text}`, `Prossima poppata o biberon tra ${text}`);
  } else {
    const overdue = Math.max(0, -remaining);

    if (overdue >= 60) {
      const text = clockFormatDuration(overdue);

      bedsideNext.textContent = T(`Milk time passed ${text} ago`, `Passou da hora do leite há ${text}`, `Pasó la hora de la leche hace ${text}`, `Heure du lait dépassée depuis ${text}`, `Milchzeit seit ${text} vorbei`, `Ora del latte passata da ${text}`);
    } else {
      bedsideNext.textContent = T('Ready to feed', 'Pode mamar', 'Puede mamar', 'Peut téter', 'Kann gestillt werden', 'Può poppare');
    }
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
  feedBarUpdate();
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
  const dCounts = diaperCountsForDay(day);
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
  today.wet = dCounts.wet;
  today.dirty = dCounts.dirty;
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
    const dCounts = diaperCountsForDay(day);

    value = dCounts.wet + dCounts.dirty;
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
  if (isDadOnly()) {
    clickSound();
    return false;
  }
  if (!feedActive() && feedRemoteLive() !== null) {
    clickSound();
    toast(T(
      'A feed is already running on another device.',
      'Já está uma mamada a decorrer noutro telemóvel.',
      'Ya hay una toma en curso en otro móvil.',
      'Une tétée est déjà en cours sur un autre appareil.',
      'Auf einem anderen Gerät läuft bereits ein Stillen.',
      'Una poppata è già in corso su un altro dispositivo.'
    ));
    return false;
  }
  if (!feedActive()) {
    happySound();
    feedStart(side);
  } else if (feedCurrentSide() !== side) {
    feedSwap();
  }
  go(SCREEN_SESSION);
  return true;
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
  feedBarUpdate();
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
    state.nap_device = feedDeviceId();
  } else {
    const seconds = now > state.nap_start ? now - state.nap_start : 0;

    if (seconds >= APP_MIN_NAP_S) {
      storeAddNap({ start: state.nap_start, seconds: seconds });
      state.last_nap_seconds = seconds;
    }
    state.nap_start = 0;
    state.nap_device = '';
  }
  state.nap_mt = Math.max(Date.now(), (state.nap_mt || 0) + 1);
  storeSaveState();
  feedSyncImmediate();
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
  feedBarUpdate();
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

let feedBarNodes = null;

function feedBarUpdate() {
  if (!feedBarEl || !appEl) {
    return;
  }
  const localFeed = feedActive();
  const remoteFeed = !localFeed ? feedRemoteLive() : null;
  const activeNap = !localFeed && remoteFeed === null && state.nap_start !== 0;
  const showFeed = (localFeed && currentScreen !== SCREEN_SESSION && currentScreen !== SCREEN_LIGHT)
    || (remoteFeed !== null && currentScreen !== SCREEN_HOME && currentScreen !== SCREEN_SESSION && currentScreen !== SCREEN_LIGHT);
  const showNap = activeNap && currentScreen !== SCREEN_HOME && currentScreen !== SCREEN_LIGHT;

  feedBarEl.hidden = !(showFeed || showNap) || loginOpen || config.setup_done === 0;
  appEl.classList.toggle('has-feed-bar', !feedBarEl.hidden);
  if (feedBarEl.hidden) {
    return;
  }
  if (feedBarNodes === null) {
    feedBarEl.textContent = '';
    const dot = add(feedBarEl, el('span', 'feeding-dot feed-bar-dot'));
    const text = add(feedBarEl, el('span', 'feed-bar-text', ''));
    const timer = add(feedBarEl, el('span', 'feed-bar-timer', ''));
    const resume = add(feedBarEl, el('span', 'feed-bar-resume', ''));

    feedBarNodes = { dot: dot, text: text, timer: timer, resume: resume };
  }
  if (showNap) {
    const napSec = Math.max(0, clockNow() - state.nap_start);
    const napRemote = Boolean(state.nap_device && state.nap_device !== feedDeviceId());

    feedBarEl.classList.add('is-nap');
    feedBarEl.classList.remove('paused');
    feedBarNodes.dot.classList.remove('paused');
    feedBarNodes.text.textContent = napRemote
      ? T('Sleeping (other device)', 'A dormir (outro telemóvel)', 'Durmiendo (otro móvil)', 'Dort (autre appareil)', 'Schläft (anderes Gerät)', 'Dorme (altro dispositivo)')
      : T('Sleeping', 'A dormir', 'Durmiendo', 'Dort', 'Schläft', 'Dorme');
    feedBarNodes.timer.textContent = clockFormatDuration(napSec);
    feedBarNodes.resume.textContent = T('Open ›', 'Abrir ›', 'Abrir ›', 'Ouvrir ›', 'Öffnen ›', 'Apri ›');
    return;
  }
  feedBarEl.classList.remove('is-nap');
  const paused = localFeed ? feedPaused() : remoteFeed.paused;
  const side = localFeed ? feedCurrentSide() : remoteFeed.side;

  feedBarEl.classList.toggle('paused', paused);
  feedBarNodes.dot.classList.toggle('paused', paused);
  feedBarNodes.text.textContent = paused
    ? T('Feeding paused', 'Mamada em pausa', 'Toma en pausa', 'Tétée en pause', 'Stillen pausiert', 'Poppata in pausa')
    : `${T('Feeding', 'A mamar', 'Mamando', 'Tétée', 'Stillen', 'Poppata')} · ${sideName(side)}`;
  feedBarNodes.timer.textContent = localFeed ? formatMmSs(feedTotalSeconds()) : feedRemoteElapsedText(remoteFeed);
  feedBarNodes.resume.textContent = localFeed
    ? T('Resume ›', 'Retomar ›', 'Reanudar ›', 'Reprendre ›', 'Weiter ›', 'Riprendi ›')
    : T('Live', 'Ao vivo', 'En vivo', 'En direct', 'Live', 'In corso');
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
    if (i === 0 && (feedActive() || feedRemoteLive() !== null)) {
      add(tab, el('span', 'nav-feed-dot'));
    }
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
  if (typeof gameCleanup === 'function') {
    gameCleanup();
  }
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
  feedBarUpdate();
  micFloatSync();
}

// Rebuilds the screen on show, for theme, night or data changes (ui_refresh)
function refresh() {
  if (config.setup_done === 0 || loginOpen) {
    return;
  }
  if (currentScreen === SCREEN_SESSION) {
    go(feedActive() ? SCREEN_SESSION : SCREEN_HOME);
  } else if (currentScreen === SCREEN_HOME) {
    go(SCREEN_HOME);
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

const DAD_DAILY_A = [
  [`You are exactly the dad your baby needs.`, `És exatamente o pai de que o teu bebé precisa.`, `Eres exactamente el papá que tu bebé necesita.`, `Tu es exactement le papa dont ton bébé a besoin.`, `Du bist genau der Papa, den dein Baby braucht.`, `Sei esattamente il papà di cui il tuo bambino ha bisogno.`],
  [`Your arms are your baby's safest fortress.`, `Os teus braços são o porto mais seguro do teu bebé.`, `Tus brazos son el refugio más seguro de tu bebé.`, `Tes bras sont le refuge le plus sûr de ton bébé.`, `Deine Arme sind der sicherste Hafen deines Babys.`, `Le tue braccia sono il rifugio più sicuro del tuo bambino.`],
  [`Your deep calm voice already comforts a tiny world.`, `A tua voz serena já acalma um mundo inteirinho.`, `Tu voz serena ya calma un mundo entero.`, `Ta voix posée apaise déjà tout un petit monde.`, `Deine ruhige Stimme tröstet schon eine ganze kleine Welt.`, `La tua voce calma consola già un intero piccolo mondo.`],
  [`Every bottle and every cuddle builds an unbreakable bond.`, `Cada biberão e cada colinho constroem um laço eterno.`, `Cada biberón y cada abrazo construyen un vínculo eterno.`, `Chaque biberon et chaque câlin tissent un lien indéfectible.`, `Jedes Fläschchen und jede Umarmung schafft ein festes Band.`, `Ogni biberon e ogni coccola creano un legame indissolubile.`],
  [`Your tiredness is the size of your love.`, `O teu cansaço tem o tamanho do teu amor.`, `Tu cansancio tiene el tamaño de tu amor.`, `Ta fatigue a la taille de ton amour.`, `Deine Müdigkeit ist so groß wie deine Liebe.`, `La tua stanchezza è grande quanto il tuo amore.`],
  [`You don't have to be perfect to be an amazing dad.`, `Não precisas de ser perfeito para seres um pai incrível.`, `No necesitas ser perfecto para ser un papá increíble.`, `Pas besoin d'être parfait pour être un papa formidable.`, `Du musst nicht perfekt sein, um ein großartiger Papa zu sein.`, `Non devi essere perfetto per essere un papà straordinario.`],
  [`Every day you know your baby a little better.`, `Cada dia conheces o teu bebé um bocadinho melhor.`, `Cada día conoces a tu bebé un poquito mejor.`, `Chaque jour, tu connais ton bébé un peu mieux.`, `Jeden Tag kennst du dein Baby ein bisschen besser.`, `Ogni giorno conosci il tuo bambino un po' meglio.`],
  [`Your warmth turns hard nights into gentle memories.`, `O teu calor transforma noites difíceis em memórias doces.`, `Tu calor convierte las noches difíciles en dulces recuerdos.`, `Ta chaleur transforme les nuits dures en doux souvenirs.`, `Deine Wärme macht schwere Nächte zu lieben Erinnerungen.`, `Il tuo calore trasforma le notti dure in dolci ricordi.`],
  [`You are growing as a father, one moment at a time.`, `Também tu estás a crescer como pai, momento a momento.`, `Tú también estás creciendo como papá, momento a momento.`, `Toi aussi tu grandis comme papa, un instant à la fois.`, `Auch du wächst als Papa, Moment für Moment.`, `Anche tu stai crescendo come papà, un momento alla volta.`],
  [`The nights are long, but your love is bigger.`, `As noites são longas, mas o teu amor é maior.`, `Las noches son largas, pero tu amor es más grande.`, `Les nuits sont longues, mais ton amour est plus grand.`, `Die Nächte sind lang, doch deine Liebe ist größer.`, `Le notti sono lunghe, ma il tuo amore è più grande.`],
  [`Your laugh will be one of your baby's favourite songs.`, `O teu riso vai ser uma das canções favoritas do teu bebé.`, `Tu risa será una de las canciones favoritas de tu bebé.`, `Ton rire sera l'une des chansons préférées de ton bébé.`, `Dein Lachen wird eines der Lieblingslieder deines Babys sein.`, `La tua risata sarà una delle canzoni preferite del tuo bambino.`],
  [`What you give today stays in your baby forever.`, `O que dás hoje fica no teu bebé para sempre.`, `Lo que das hoy se queda en tu bebé para siempre.`, `Ce que tu donnes aujourd'hui reste en ton bébé pour toujours.`, `Was du heute gibst, bleibt für immer in deinem Baby.`, `Ciò che dai oggi resta nel tuo bambino per sempre.`],
  [`Your presence is the greatest gift your baby can have.`, `A tua presença é o maior presente que o teu bebé pode ter.`, `Tu presencia es el mayor regalo que tu bebé puede tener.`, `Ta présence est le plus beau cadeau pour ton bébé.`, `Deine Nähe ist das größte Geschenk für dein Baby.`, `La tua presenza è il regalo più grande per il tuo bambino.`],
  [`You are stronger than you think, and gentler than you know.`, `És mais forte do que pensas e mais doce do que imaginas.`, `Eres más fuerte de lo que crees y más tierno de lo que imaginas.`, `Tu es plus fort que tu ne le crois, et plus doux que tu ne l'imagines.`, `Du bist stärker, als du denkst, und sanfter, als du ahnst.`, `Sei più forte di quanto pensi e più dolce di quanto immagini.`],
  [`Every hard day is also a day of love.`, `Cada dia difícil é também um dia de amor.`, `Cada día difícil es también un día de amor.`, `Chaque jour difficile est aussi un jour d'amour.`, `Jeder schwere Tag ist auch ein Tag voller Liebe.`, `Ogni giorno difficile è anche un giorno d'amore.`],
  [`Small moments with you become your baby's big memories.`, `Os pequenos momentos contigo são as grandes memórias do teu bebé.`, `Los pequeños momentos contigo son los grandes recuerdos de tu bebé.`, `Les petits moments avec toi sont les grands souvenirs de ton bébé.`, `Kleine Momente mit dir sind die großen Erinnerungen deines Babys.`, `I piccoli momenti con te sono i grandi ricordi del tuo bambino.`],
  [`You are learning together, and that is beautiful.`, `Estão a aprender juntos, e isso é lindo.`, `Estáis aprendiendo juntos, y eso es precioso.`, `Vous apprenez ensemble, et c'est magnifique.`, `Ihr lernt zusammen, und das ist wunderschön.`, `State imparando insieme, ed è bellissimo.`],
  [`Your patience is writing a love story.`, `A tua paciência está a escrever uma história de amor.`, `Tu paciencia está escribiendo una historia de amor.`, `Ta patience écrit une histoire d'amour.`, `Deine Geduld schreibt eine Liebesgeschichte.`, `La tua pazienza sta scrivendo una storia d'amore.`],
  [`Every smile your baby gives mirrors your love.`, `Cada sorriso do teu bebé espelha o teu amor.`, `Cada sonrisa de tu bebé refleja tu amor.`, `Chaque sourire de ton bébé reflète ton amour.`, `Jedes Lächeln deines Babys spiegelt deine Liebe.`, `Ogni sorriso del tuo bambino riflette il tuo amore.`],
  [`Doing your best is already a lot.`, `Fazer o teu melhor já é muito.`, `Hacer lo mejor que puedes ya es mucho.`, `Faire de ton mieux, c'est déjà beaucoup.`, `Dein Bestes zu geben ist schon sehr viel.`, `Fare del tuo meglio è già tanto.`],
  [`There is no one like you in your baby's eyes.`, `Não há ninguém como tu nos olhos do teu bebé.`, `No hay nadie como tú en los ojos de tu bebé.`, `Personne ne te ressemble dans les yeux de ton bébé.`, `In den Augen deines Babys gibt es niemanden wie dich.`, `Non c'è nessuno come te negli occhi del tuo bambino.`],
  [`Your shoulder is the coziest pillow in the universe.`, `O teu ombro é a almofada mais confortável do universo.`, `Tu hombro es la almohada más cómoda del universo.`, `Ton épaule est l'oreiller le plus doux de l'univers.`, `Deine Schulter ist das gemütlichste Kissen der Welt.`, `La tua spalla è il cuscino più comodo dell'universo.`],
  [`Love grows a little more with every cuddle.`, `O amor cresce mais um bocadinho a cada colinho.`, `El amor crece un poquito más con cada abrazo.`, `L'amour grandit un peu plus à chaque câlin.`, `Die Liebe wächst mit jedem Kuscheln ein bisschen mehr.`, `L'amore cresce un po' di più a ogni coccola.`],
];
const DAD_DAILY_B = [
  [`Today, take a quiet minute just for yourself.`, `Hoje, tira um minuto calmo só para ti.`, `Hoy, tómate un minuto tranquilo solo para ti.`, `Aujourd'hui, prends une minute calme rien que pour toi.`, `Nimm dir heute eine ruhige Minute nur für dich.`, `Oggi prenditi un minuto tranquillo solo per te.`],
  [`Today, rest without guilt when the baby sleeps.`, `Hoje, descansa sem culpa quando o bebé dormir.`, `Hoy, descansa sin culpa cuando el bebé duerma.`, `Aujourd'hui, repose-toi sans culpabiliser quand bébé dort.`, `Ruh dich heute ohne schlechtes Gewissen aus, wenn das Baby schläft.`, `Oggi riposa senza sensi di colpa quando il bambino dorme.`],
  [`Today, accept the help you are offered.`, `Hoje, aceita a ajuda que te oferecerem.`, `Hoy, acepta la ayuda que te ofrezcan.`, `Aujourd'hui, accepte l'aide qu'on te propose.`, `Nimm heute die Hilfe an, die man dir anbietet.`, `Oggi accetta l'aiuto che ti offrono.`],
  [`Today, take three deep breaths before the next diaper or bottle.`, `Hoje, respira fundo três vezes antes do próximo biberão ou fralda.`, `Hoy, respira hondo tres veces antes del próximo biberón o pañal.`, `Aujourd'hui, respire trois fois avant le prochain biberon ou change.`, `Atme heute dreimal tief durch vor dem nächsten Fläschchen.`, `Oggi fai tre respiri profondi prima del prossimo biberon.`],
  [`Today, look into your baby's eyes a moment longer.`, `Hoje, fica mais um momento a olhar nos olhos do teu bebé.`, `Hoy, quédate un momento más mirando a los ojos de tu bebé.`, `Aujourd'hui, regarde ton bébé dans les yeux un instant de plus.`, `Schau deinem Baby heute einen Moment länger in die Augen.`, `Oggi guarda il tuo bambino negli occhi un attimo in più.`],
  [`Today, enjoy a warm coffee or meal you really like.`, `Hoje, aproveita um café quente ou algo de que gostes mesmo.`, `Hoy, disfruta de un café caliente o algo que te guste de verdad.`, `Aujourd'hui, profite d'un café chaud ou d'un plat que tu aimes.`, `Gönn dir heute einen warmen Kaffee oder dein Lieblingsessen.`, `Oggi goditi un caffè caldo o qualcosa che ti piace davvero.`],
  [`Today, hum a soft tune while holding your baby.`, `Hoje, trauteia uma canção calma com o bebé ao colo.`, `Hoy, tararea una canción suave con tu bebé en brazos.`, `Aujourd'hui, fredonne un air doux avec bébé dans les bras.`, `Summe heute ein ruhiges Lied mit deinem Baby im Arm.`, `Oggi canticchia piano tenendo in braccio il tuo bambino.`],
  [`Today, say out loud one thing you did well as a dad.`, `Hoje, diz em voz alta uma coisa que fizeste bem como pai.`, `Hoy, di en voz alta algo que hiciste bien como papá.`, `Aujourd'hui, dis à voix haute une chose que tu as bien faite.`, `Sag heute laut eine Sache, die du als Papa gut gemacht hast.`, `Oggi di' ad alta voce una cosa che hai fatto bene come papà.`],
  [`Today, let the house wait: bonding comes first.`, `Hoje, a casa pode esperar: o colo está primeiro.`, `Hoy, la casa puede esperar: lo primero sois vosotros.`, `Aujourd'hui, la maison peut attendre : vous d'abord.`, `Heute kann der Haushalt warten: Ihr kommt zuerst.`, `Oggi la casa può aspettare: prima venite voi.`],
  [`Today, get a few minutes of fresh air together.`, `Hoje, apanha ar fresco uns minutos com o bebé.`, `Hoy, toma aire fresco unos minutos juntos.`, `Aujourd'hui, prenez l'air frais quelques minutes ensemble.`, `Geht heute ein paar Minuten zusammen an die frische Luft.`, `Oggi prendete un po' d'aria fresca insieme.`],
  [`Today, ask for a hug: dads need care too.`, `Hoje, pede um abraço: os pais também precisam de mimo.`, `Hoy, pide un abrazo: los papás también necesitan mimos.`, `Aujourd'hui, demande un câlin : les papas aussi en ont besoin.`, `Bitte heute um eine Umarmung: Das tut auch Papas gut.`, `Oggi chiedi un abbraccio: anche i papà ne hanno bisogno.`],
  [`Today, keep in the diary a moment you never want to forget.`, `Hoje, guarda no diário um momento que não queres esquecer.`, `Hoy, guarda en el diario un momento que no quieras olvidar.`, `Aujourd'hui, garde dans le journal un moment à ne jamais oublier.`, `Halte heute im Tagebuch einen Moment fest, den du nie vergessen willst.`, `Oggi annota nel diario un momento da non dimenticare.`],
  [`Today, put the phone down and just enjoy your baby's smile.`, `Hoje, pousa o telemóvel e aprecia só o sorriso do teu bebé.`, `Hoy, deja el móvil y disfruta de la sonrisa de tu bebé.`, `Aujourd'hui, pose ton téléphone et savoure le sourire de ton bébé.`, `Leg heute das Handy weg und genieße das Lächeln deines Babys.`, `Oggi metti giù il telefono e goditi il sorriso del tuo bambino.`],
  [`Today, be as proud of yourself as your baby is of you.`, `Hoje, sê tão orgulhoso de ti como o teu bebé é de ti.`, `Hoy, siéntete tan orgulloso de ti como tu bebé lo está.`, `Aujourd'hui, sois aussi fier de toi que ton bébé l'est de toi.`, `Sei heute so stolz auf dich, wie dein Baby auf dich ist.`, `Oggi sii fiero di te quanto lo è il tuo bambino.`],
  [`Today, take a moment to stretch your shoulders and back.`, `Hoje, estica um pouco os ombros e as costas.`, `Hoy, estira un poco los hombros y la espalda.`, `Aujourd'hui, étire un peu tes épaules et ton dos.`, `Dehne heute kurz deine Schultern und deinen Rücken.`, `Oggi allunga un po' le spalle e la schiena.`],
  [`Today, celebrate something small: it counts too.`, `Hoje, celebra uma coisa pequenina: também conta.`, `Hoy, celebra algo pequeñito: también cuenta.`, `Aujourd'hui, fête une petite chose : ça compte aussi.`, `Feiere heute etwas Kleines: Auch das zählt.`, `Oggi festeggia una piccola cosa: conta anche quella.`],
];

// Day of the year on the phone's calendar: 1 January = 0 ... 31 December = 364 or 365
function dayOfYear(date) {
  const when = date || new Date();

  return Math.round((Date.UTC(when.getFullYear(), when.getMonth(), when.getDate()) - Date.UTC(when.getFullYear(), 0, 1)) / 86400000);
}

function mumDailyEntry(date) {
  const day = dayOfYear(date);
  const language = langCurrent();

  return {
    forDad: false,
    title: T(`For you, mum 💗`, `Para ti, mamã 💗`, `Para ti, mamá 💗`, `Pour toi, maman 💗`, `Für dich, Mama 💗`, `Per te, mamma 💗`),
    text: `${MUM_DAILY_A[day % MUM_DAILY_A.length][language]} ${MUM_DAILY_B[day % MUM_DAILY_B.length][language]}`,
  };
}

function dadDailyEntry(date, offset) {
  const day = dayOfYear(date);
  const shift = Number(offset) || 0;
  const language = langCurrent();

  return {
    forDad: true,
    title: T(`For you, dad 💙`, `Para ti, papá 💙`, `Para ti, papá 💙`, `Pour toi, papa 💙`, `Für dich, Papa 💙`, `Per te, papà 💙`),
    text: `${DAD_DAILY_A[(day + shift) % DAD_DAILY_A.length][language]} ${DAD_DAILY_B[(day + shift) % DAD_DAILY_B.length][language]}`,
  };
}

function dailyMessagesList(date) {
  if (isDadOnly()) {
    return [dadDailyEntry(date, 0)];
  }
  if (config && config.dad_messages !== 0) {
    return [mumDailyEntry(date), dadDailyEntry(date, 7)];
  }
  return [mumDailyEntry(date)];
}

function dailyMessageFor(date) {
  return dailyMessagesList(date)[0];
}

function mumDailyText(date) {
  return dailyMessagesList(date).map(function (item) {
    return item.text;
  }).join(' ');
}

// The card(s) under the tips on Home (from the birth day on): Mum, Dad, or both
function mumDailyCard(root) {
  const wrap = add(root, el('div', 'home-daily-stack'));
  let lastSig = '';

  function update() {
    const list = dailyMessagesList();
    const sig = list.map(function (m) {
      return `${m.forDad ? 1 : 0}|${m.title}|${m.text}`;
    }).join('||');

    if (sig === lastSig) {
      return;
    }
    lastSig = sig;
    wrap.textContent = '';
    for (const msg of list) {
      const box = add(wrap, el('div', 'home-daily' + (msg.forDad ? ' for-dad' : '')));

      add(box, el('div', 'home-daily-title', msg.title));
      add(box, el('div', 'home-daily-text', msg.text));
    }
  }

  update();
  return { wrap: wrap, update: update };
}
