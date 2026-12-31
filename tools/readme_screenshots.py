"""
Screenshots of every screen for the README: headless Chrome at phone size (390x844, 2x), a demo
account with demo data in English, one JPEG per screen.

    python server/babycare_server.py --port 8080 --no-mdns --https-port 0 --data "$TEMP/bc-shots"
    python tools/readme_screenshots.py docs/screenshots             # every screen
    python tools/readme_screenshots.py docs/screenshots 03-home     # only some (comma separated)

Never point it at the real data folder: it registers a demo account and fills it with demo data.
Needs Google Chrome (BABYCARE_CHROME = its path) and only the Python standard library.
"""
import base64
import json
import os
import socket
import struct
import subprocess
import sys
import tempfile
import time
import urllib.request

CHROME = os.environ.get('BABYCARE_CHROME', r'C:\Program Files\Google\Chrome\Application\chrome.exe')
PORT = 9334
APP = os.environ.get('BABYCARE_URL', 'http://localhost:8080/')
OUT = sys.argv[1]
ONLY = sys.argv[2].split(',') if len(sys.argv) > 2 else None
os.makedirs(OUT, exist_ok=True)


class WS:
    def __init__(self, url):
        host, rest = url[len('ws://'):].split('/', 1)
        h, p = host.split(':')
        self.s = socket.create_connection((h, int(p)))
        key = base64.b64encode(os.urandom(16)).decode()
        self.s.sendall(('GET /%s HTTP/1.1\r\nHost: %s\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'
                        'Sec-WebSocket-Key: %s\r\nSec-WebSocket-Version: 13\r\n\r\n' % (rest, host, key)).encode())
        buf = b''
        while b'\r\n\r\n' not in buf:
            buf += self.s.recv(4096)
        self.buf = buf.split(b'\r\n\r\n', 1)[1]
        self.id = 0

    def _read(self, n):
        while len(self.buf) < n:
            chunk = self.s.recv(1 << 20)
            if not chunk:
                raise EOFError
            self.buf += chunk
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def recv(self):
        data = b''
        while True:
            b0, b1 = self._read(2)
            n = b1 & 0x7f
            if n == 126:
                n = struct.unpack('>H', self._read(2))[0]
            elif n == 127:
                n = struct.unpack('>Q', self._read(8))[0]
            data += self._read(n)
            if b0 & 0x80:
                return json.loads(data.decode('utf-8'))

    def call(self, method, params=None, session=None):
        self.id += 1
        msg = {'id': self.id, 'method': method, 'params': params or {}}
        if session:
            msg['sessionId'] = session
        payload = json.dumps(msg).encode()
        mask = os.urandom(4)
        n = len(payload)
        header = bytes([0x81]) + (bytes([0x80 | n]) if n < 126 else bytes([0x80 | 126]) + struct.pack('>H', n) if n < 65536
                                  else bytes([0x80 | 127]) + struct.pack('>Q', n))
        self.s.sendall(header + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(payload)))
        while True:
            reply = self.recv()
            if reply.get('id') == self.id:
                if 'error' in reply:
                    raise RuntimeError(reply['error'])
                return reply.get('result', {})


def ev(code):
    result = ws.call('Runtime.evaluate', {'expression': '(async () => {' + code + '})()', 'awaitPromise': True,
                                          'returnByValue': True, 'userGesture': True}, session)
    if 'exceptionDetails' in result:
        raise RuntimeError(json.dumps(result['exceptionDetails'])[:800])
    return result['result'].get('value')


def metrics(width, height):
    ws.call('Emulation.setDeviceMetricsOverride', {'width': width, 'height': height, 'deviceScaleFactor': 2, 'mobile': True}, session)
    ws.call('Emulation.setTouchEmulationEnabled', {'enabled': width < 900, 'maxTouchPoints': 5}, session)


def shot(name, code, wait=1.6):
    if ONLY and name not in ONLY:
        return
    ev("""alertClose(); voicePanelClose(); document.querySelectorAll('.mum, .report, .toast, .cal-backdrop').forEach(function (n) { n.remove(); });
    fxEl.textContent = '';""" + code)
    time.sleep(wait)
    data = ws.call('Page.captureScreenshot', {'format': 'jpeg', 'quality': 86}, session)['data']
    with open(os.path.join(OUT, name + '.jpg'), 'wb') as out:
        out.write(base64.b64decode(data))
    print('shot', name, flush=True)


SEED = r"""
let seed = 7;
const rnd = function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const now = clockNow();
const today = todayNumber();
const born = new Date((today - 128) * 86400000 + 43200000);
Object.assign(config, { setup_done: 1, name: 'Lia', gender: GENDER_GIRL, language: 0, lang_chosen: 1, country: 'GB',
  birth_year: born.getUTCFullYear(), birth_month: born.getUTCMonth() + 1, birth_day: born.getUTCDate(),
  buzzer_on: 0, auto_night: 0, night_start: 22, night_end: 7, vitd_hour: 10, diaper_hours: 3,
  bath_days: 2, bath_hour: 19, stock_fridge_warn: 1, stock_freezer_warn: 7,
  feed_adaptive: 1, feed_meal_ml: 90, feed_breast_ml_30: 90, sleep_s: 0 });
history = []; naps = []; days = [];
for (let d = 34; d >= 0; d--) {
  const dayStart = Math.floor(new Date((today - d) * 86400000).getTime() / 1000) + new Date().getTimezoneOffset() * 60;
  let t = dayStart + 3600 * (1 + rnd());
  while (t < dayStart + 86400 - 3600) {
    if (t < now - 1800) {
      const left = Math.round(300 + rnd() * 420);
      const right = Math.round(240 + rnd() * 400);
      history.push({ id: newId(), mt: 1, start: Math.round(t), left: left, right: right, endedRight: rnd() > 0.5, end: Math.round(t) + left + right, burp: rnd() > 0.4 ? 1 : 0 });
    }
    t += 3600 * (2.4 + rnd() * 1.1);
  }
  for (let n = 0; n < 4; n++) {
    const start = dayStart + 3600 * (9 + n * 3.2 + rnd());
    if (start < now - 3600) {
      naps.push({ id: newId(), mt: 1, start: Math.round(start), seconds: Math.round(1800 + rnd() * 4200) });
    }
  }
  days.push({ day: today - d, wet: 4 + Math.round(rnd() * 3), dirty: 1 + Math.round(rnd() * 2), water: d === 0 ? 5 : 5 + Math.round(rnd() * 3), mt: { wet: 1, dirty: 1, water: 1 } });
}
history.sort(function (a, b) { return b.start - a.start; });
naps.sort(function (a, b) { return b.start - a.start; });
days.sort(function (a, b) { return b.day - a.day; });
state.last_feed_end = history[0].end;
state.last_side = history[0].endedRight ? SIDE_RIGHT : SIDE_LEFT;
const b0 = babyBornDay();
more = makeMore();
[[0, 3250, 495, 343], [30, 4300, 545, 368], [61, 5250, 578, 386], [92, 6000, 603, 399], [122, 6600, 624, 410]].forEach(function (g) {
  more.growth.push({ id: newId(), mt: 1, start: (b0 + g[0]) * 86400 + 43200, weight: g[1], length: g[2], head: g[3] });
});
more.growth.sort(function (a, b) { return b.start - a.start; });
for (let d = 12; d >= 0; d--) {
  more.bottles.push({ id: newId(), mt: 1, start: now - d * 86400 - 7200, ml: 60 + Math.round(rnd() * 3) * 10, kind: d % 5 === 0 ? 'formula' : 'breast' });
  more.pump.push({ id: newId(), mt: 1, start: now - d * 86400 - 30000, ml: 70 + Math.round(rnd() * 5) * 10, place: d < 3 ? 'fridge' : 'freezer', used: d % 3 === 0 ? 1 : 0 });
}
more.bottles.sort(function (a, b) { return b.start - a.start; });
more.pump.sort(function (a, b) { return b.start - a.start; });
// Ensure today has recent breastfeeds and a bottle so summaries look lively and no feed-due alert interrupts
if (history.filter(function (r) { return clockDayNumber(r.start) === today; }).length < 2) {
  history.unshift({ id: newId(), mt: 1, start: now - 5400, left: 480, right: 360, endedRight: false, end: now - 4560, burp: 1 });
  history.unshift({ id: newId(), mt: 1, start: now - 1800, left: 420, right: 300, endedRight: true, end: now - 1080, burp: 1 });
}
more.bottles.push({ id: newId(), mt: 1, start: now - 3600, ml: 90, kind: 'breast', vitd: 1 });
more.bottles.push({ id: newId(), mt: 1, start: now - 86400 - 14400, ml: 110, kind: 'formula' });
more.bottles.sort(function (a, b) { return b.start - a.start; });
// Active stock showcasing thawed (24h), expiring fridge (1d), and expiring freezer (4d)
more.pump.push({ id: newId(), mt: 1, start: now - 45 * 86400, ml: 110, place: 'thawed', thawed_at: now - 4 * 3600, used: 0 });
more.pump.push({ id: newId(), mt: 1, start: now - 3 * 86400, ml: 100, place: 'fridge', used: 0 });
more.pump.push({ id: newId(), mt: 1, start: now - 176 * 86400, ml: 120, place: 'freezer', used: 0 });
more.pump.sort(function (a, b) { return b.start - a.start; });
state.last_feed_end = Math.max(history[0].end, more.bottles[0].start);
state.last_side = history[0].endedRight ? SIDE_RIGHT : SIDE_LEFT;
// Detailed diapers (wet+dirty, wet-only, dirty-only, note)
more.diapers = [
  { id: newId(), mt: 1, start: now - 2400, wet: 1, dirty: 1, peeAmount: 'normal', peeColor: '', poopColor: 'green', poopTexture: 'soft', poopAmount: 'normal' },
  { id: newId(), mt: 1, start: now - 11000, wet: 1, dirty: 0, peeAmount: 'heavy', peeColor: 'dark' },
  { id: newId(), mt: 1, start: now - 20000, wet: 0, dirty: 1, poopColor: '', poopTexture: 'liquid', poopAmount: 'large', note: 'Side leak on the diaper' },
  { id: newId(), mt: 1, start: now - 86400 - 7200, wet: 1, dirty: 1, peeAmount: 'light', peeColor: '', poopColor: 'brown', poopTexture: 'firm', poopAmount: 'small' },
  { id: newId(), mt: 1, start: now - 86400 - 18000, wet: 1, dirty: 0, peeAmount: 'normal', peeColor: '' },
];
// Mood / symptoms entries
more.mood = [
  { id: newId(), mt: 1, start: now - 2700, tags: ['colic', 'crying'], intensity: 'intense', note: 'After feeding, tummy massage helped' },
  { id: newId(), mt: 1, start: now - 12600, tags: ['reflux', 'gas'], intensity: 'mild', note: 'Spit up a little' },
  { id: newId(), mt: 1, start: now - 86400 - 10800, tags: ['irritable'], intensity: 'moderate', note: 'Fussy in the late afternoon' },
  { id: newId(), mt: 1, start: now - 86400 - 25200, tags: ['calm'] },
];
// Temperature & Fever, Medications, Solids & Allergens, Pediatrician Visits
more.temp = [
  { id: newId(), mt: 1, start: now - 1800, tempC: 37.1, method: 'axillary', note: 'After nap' },
  { id: newId(), mt: 1, start: now - 18000, tempC: 38.2, method: 'ear', note: 'Before paracetamol' },
  { id: newId(), mt: 1, start: now - 86400, tempC: 36.8, method: 'axillary', note: '' },
  { id: newId(), mt: 1, start: now - 2 * 86400, tempC: 36.9, method: 'forehead', note: '' },
];
more.meds = [
  { id: newId(), mt: 1, start: now - 7200, name: 'Paracetamol', dose: '2.5 ml', intervalH: 6, note: 'For mild fever' },
  { id: newId(), mt: 1, start: now - 28800, name: 'Probiotics', dose: '5 drops', intervalH: 24, note: 'Morning drops' },
];
more.solids = [
  { id: newId(), mt: 1, start: now - 3600, food: 'Scrambled egg', category: 'protein', style: 'blw', reaction: 'loved', allergens: ['egg'], allergyWarn: 0, note: 'Ate happily' },
  { id: newId(), mt: 1, start: now - 86400 - 5400, food: 'Carrot & pumpkin soup', category: 'veg', style: 'soup', reaction: 'ok', allergens: [], allergyWarn: 0, note: 'Smooth puree' },
  { id: newId(), mt: 1, start: now - 2 * 86400 - 3600, food: 'Banana porridge', category: 'fruit', style: 'porridge', reaction: 'loved', allergens: ['milk', 'gluten'], allergyWarn: 0, note: '' },
];
more.visits = [
  { id: newId(), mt: 1, start: now + 5 * 86400, doctor: 'Dr. Emily Carter', location: 'Family Clinic', notes: '', done: 0, questions: [{ text: 'Ask about evening reflux', done: 0 }, { text: 'Confirm Vitamin D & iron dose', done: 0 }, { text: 'Peanut introduction plan', done: 1 }] },
];
// Ensure latest nap ended ~80 min ago so the Wake Window card displays clearly
if (naps.length > 0) {
  naps[0].start = now - 8400;
  naps[0].seconds = 3600;
  naps.sort(function (a, b) { return b.start - a.start; });
}
marks = {};
markSet('vac:gb2', b0 + 61); markSet('vac:gb3', b0 + 91); markSet('vac:gb4', b0 + 122);
for (let d = 11; d >= 0; d--) {
  const ds = Math.floor(new Date((today - d) * 86400000).getTime() / 1000) + new Date().getTimezoneOffset() * 60;
  const target = ds + Math.round(3600 * (9.25 + rnd() * 0.9));
  vitdSave(d === 0 ? Math.min(target, Math.max(ds + 60, now - 1800)) : target);
}
markSet('diaper_at', now - 5000);
diaperSyncAllFromDetails();
markSet('game:milk_catch', { unlocked: 6, stars: [3, 3, 2, 2, 1, 0, 0, 0, 0, 0, 0, 0], best: 310 });
markSet('game:baby_memory', { unlocked: 5, stars: [3, 3, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0], best: 240 });
markSet('game:bubble_pop', { unlocked: 5, stars: [3, 2, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0], best: 280 });
markSet('game:teddy_sling', { unlocked: 5, stars: [3, 3, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0], best: 540 });
markSet('game:super_baby', { unlocked: 4, stars: [3, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0], best: 620 });
// Diary "photos": drawn here (pastel background, the baby's face, hearts)
const photo = function (face, colors) {
  const canvas = document.createElement('canvas');
  canvas.width = 300; canvas.height = 220;
  const g = canvas.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 300, 220);
  grad.addColorStop(0, colors[0]); grad.addColorStop(1, colors[1]);
  g.fillStyle = grad; g.fillRect(0, 0, 300, 220);
  for (let i = 0; i < 18; i++) { g.fillStyle = 'rgba(255,255,255,' + (0.25 + rnd() * 0.4) + ')'; g.beginPath(); g.arc(rnd() * 300, rnd() * 220, 3 + rnd() * 9, 0, 6.3); g.fill(); }
  const img = new Image(); img.src = art(face);
  return new Promise(function (resolve) { img.onload = function () { g.drawImage(img, 90, 50, 120, 120); resolve(canvas.toDataURL('image/jpeg', 0.7)); }; });
};
const p1 = await photo('art_girl_happy', ['#ffd1e1', '#ffe9c7']);
const p2 = await photo('art_girl', ['#cfe8ff', '#e8dcff']);
const p3 = await photo('art_girl_sleep', ['#d9f2e3', '#fff1c9']);
more.diary.push({ id: newId(), mt: 1, start: (b0 + 41) * 86400 + 43200, title: 'First smile', note: 'Smiled at mum right in the morning, after feeding!', photo: p1 });
more.diary.push({ id: newId(), mt: 1, start: (b0 + 95) * 86400 + 43200, title: 'Holds her head up', note: 'Already holding her head up on dad\'s lap.', photo: p2 });
more.diary.push({ id: newId(), mt: 1, start: (b0 + 120) * 86400 + 43200, title: 'Rolled over', note: '', photo: p3 });
more.diary.sort(function (a, b) { return b.start - a.start; });
phoneSet('mum-welcome', [mumSeenKey()]); phoneSet('mum-future', [mumSeenKey()]);
phoneSet('medals', medalsReached().map(function (m) { return m.key; }));
phoneSet('fest', 'fest-' + today);
phoneSet('vitd-asked-at', now); phoneSet('vac-asked', today); phoneSet('diaper-asked', markGet('diaper_at', 0));
phoneSet('bath-asked', today); phoneSet('stock-asked', today);
storageSet(PARTY_KEY, String(today));
persist();
await syncNow();
return history.length;
"""

profile = tempfile.mkdtemp(prefix='bc-shots-')
chrome = subprocess.Popen([CHROME, '--headless=new', '--no-sandbox', '--remote-debugging-port=%d' % PORT, '--user-data-dir=' + profile,
                           '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--force-color-profile=srgb',
                           'about:blank'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(50):
        try:
            info = json.load(urllib.request.urlopen('http://127.0.0.1:%d/json/version' % PORT))
            break
        except OSError:
            time.sleep(0.2)
    ws = WS(info['webSocketDebuggerUrl'])
    target = ws.call('Target.createTarget', {'url': 'about:blank'})['targetId']
    session = ws.call('Target.attachToTarget', {'targetId': target, 'flatten': True})['sessionId']
    ws.call('Emulation.setUserAgentOverride', {'userAgent': 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'}, session)
    ws.call('Emulation.setTimezoneOverride', {'timezoneId': 'Europe/London'}, session)
    metrics(390, 844)
    ws.call('Page.navigate', {'url': APP}, session)
    time.sleep(3.5)

    # ---- before signing in
    if not ONLY or '01-sign-in' in ONLY:
        ev("config.language = 0; loginShow(); return 1;")
        time.sleep(1.5)
        data = ws.call('Page.captureScreenshot', {'format': 'jpeg', 'quality': 86}, session)['data']
        open(os.path.join(OUT, '01-sign-in.jpg'), 'wb').write(base64.b64decode(data))
        print('shot 01-sign-in')

    ev("""config.language = 0;
    const r = await apiCall('POST', 'api/register', { user: 'demo' + Date.now() % 100000, password: 'demo1234' });
    window.__recovery = r.recovery;
    await accountSignedIn(r).catch(function () {});
    return 1;""")
    time.sleep(1.2)
    if not ONLY or '02-recovery-code' in ONLY:
        data = ws.call('Page.captureScreenshot', {'format': 'jpeg', 'quality': 86}, session)['data']
        open(os.path.join(OUT, '02-recovery-code.jpg'), 'wb').write(base64.b64decode(data))
        print('shot 02-recovery-code')
    print('seed:', ev(SEED))
    ev("loginOpen = false; applyTheme(); applyBrightness(); go(SCREEN_HOME); return 1;")
    time.sleep(1)

    shot('03-home', "go(SCREEN_HOME); return 1;", 2.2)
    shot('50-add-entry', "go(SCREEN_HOME); homeAddLogMenu(); return 1;", 1.0)
    shot('04-feeding', """go(SCREEN_HOME); appFeedStart(SIDE_LEFT); session.seconds = [512, 191]; session.side = SIDE_RIGHT;
      session.stint = 191; session.last_tick = clockNow(); sessionTick(); heartShower(sessionRefs.ringBox, 8); return 1;""", 1.0)
    shot('62-home-feeding-bg', "go(SCREEN_HOME); return 1;", 1.4)
    shot('05-feed-done', "appFeedFinish(); return 1;", 3.2)
    shot('06-log-feeds', "logTab = TAB_FEEDS; go(SCREEN_HISTORY); return 1;")
    shot('08-log-diapers', "logTab = TAB_DIAPERS; go(SCREEN_HISTORY); return 1;")
    shot('51-log-mood', "logTab = TAB_MOOD; go(SCREEN_HISTORY); return 1;")
    shot('07-log-sleep', "logTab = TAB_SLEEP; go(SCREEN_HISTORY); return 1;")
    shot('55-log-vitd', "logTab = TAB_VITD; go(SCREEN_HISTORY); return 1;")
    shot('56-vitd-editor', "logTab = TAB_VITD; go(SCREEN_HISTORY); vitdEditor(more.vitd[0]); return 1;", 1.2)
    shot('57-time-picker', "logTab = TAB_VITD; go(SCREEN_HISTORY); vitdEditor(more.vitd[0]); document.querySelector('.time-pick-btn').click(); return 1;", 1.2)
    shot('49-diaper-editor', "logTab = TAB_DIAPERS; go(SCREEN_HISTORY); diaperHomeEditor(more.diapers[0]); return 1;", 1.2)
    shot('52-mood-editor', "logTab = TAB_MOOD; go(SCREEN_HISTORY); moodEditor(more.mood[0]); return 1;", 1.2)
    shot('09-extras', "go(SCREEN_EXTRAS); return 1;")
    shot('10-extras-more', "go(SCREEN_EXTRAS); screenEl.scrollTop = 99999; return 1;")
    shot('58-games-menu', "go(SCREEN_EXTRAS); gamesMenuShow(); return 1;", 1.0)
    shot('59-game-catch', "gameOpen('milk_catch', 1); return 1;", 1.2)
    shot('60-game-memory', "gameOpen('baby_memory', 0); const cards = Array.from(document.querySelectorAll('.mem-card')); const id = cards[0].dataset.pairId; const match = cards.find(function (c, i) { return i > 0 && c.dataset.pairId === id; }); cards[0].click(); if (match) match.click(); return 1;", 0.6)
    shot('61-game-bubbles', "gameOpen('bubble_pop', 2); return 1;", 1.2)
    shot('65-game-sling', "gameOpen('teddy_sling', 3); gameState.setAimPreview(-50, 26); return 1;", 0.8)
    shot('66-game-mario', "gameOpen('super_baby', 2); gameState.paused = true; gameState.player.x = 205; gameState.player.y = 136; gameState.player.vy = -120; gameState.camX = 65; gameState.renderNow(); return 1;", 0.5)
    shot('11-night-light', "config.light_color = 4; config.light_stars = 1; config.light_level = 85; go(SCREEN_LIGHT); lightPanelShow(true); return 1;", 2.0)
    shot('12-stats', "go(SCREEN_EXTRAS); statTab = 'feeds'; statPeriod = 14; pageId = 'stats'; go(SCREEN_PAGE); return 1;", 2.0)
    shot('13-stats-milk', "statTab = 'milk'; statPeriod = 14; pageId = 'stats'; go(SCREEN_PAGE); return 1;", 2.0)
    shot('14-stats-diapers', "statTab = 'diapers'; statPeriod = 7; pageId = 'stats'; go(SCREEN_PAGE); return 1;", 2.0)
    shot('15-medals', "pageId = 'medals'; go(SCREEN_PAGE); return 1;", 1.6)
    shot('16-growth', "growthKind = 'weight'; pageId = 'growth'; go(SCREEN_PAGE); return 1;", 1.6)
    shot('17-growth-curve', "growthKind = 'weight'; pageId = 'growth'; go(SCREEN_PAGE); screenEl.scrollTop = 330; return 1;", 1.6)
    shot('18-bottle', "go(SCREEN_HOME); bottleHomeEditor(); const b = document.querySelector('.bottle-vitd-check input'); if (b) { b.checked = true; b.dispatchEvent(new Event('change')); } return 1;", 1.0)
    shot('54-pumping', "milkTab = 'pump'; pageId = 'milk'; go(SCREEN_PAGE); return 1;", 1.0)
    shot('19-milk-stock', "milkTab = 'stock'; pageId = 'milk'; go(SCREEN_PAGE); return 1;")
    shot('63-frozen-thaw', "milkTab = 'stock'; pageId = 'milk'; go(SCREEN_PAGE); const f = stockList().find(function (r) { return r.place === 'freezer'; }); if (f) stockFrozenAlert(f); return 1;", 1.0)
    shot('64-stock-use-vitd', "milkTab = 'stock'; pageId = 'milk'; go(SCREEN_PAGE); const f = stockList().find(function (r) { return r.place === 'fridge'; }); if (f) stockUseBottlePrompt(f); return 1;", 1.0)
    shot('20-reminders', "pageId = 'reminders'; go(SCREEN_PAGE); return 1;")
    shot('21-vaccines', "pageId = 'reminders'; go(SCREEN_PAGE); const vc = document.querySelector('.vac-row'); if (vc && vc.closest('.page-card')) vc.closest('.page-card').scrollIntoView(); return 1;")
    shot('22-diary', "pageId = 'diary'; go(SCREEN_PAGE); return 1;")
    shot('23-report', "pageId = 'report'; go(SCREEN_PAGE); reportDays = 14; reportOpen(); return 1;")
    shot('67-health-meds', "pageId = 'health'; go(SCREEN_PAGE); return 1;", 1.0)
    shot('68-solids', "pageId = 'solids'; go(SCREEN_PAGE); return 1;", 1.0)
    shot('69-timeline', "pageId = 'timeline'; go(SCREEN_PAGE); const tc = document.querySelectorAll('.tl-col'); if (tc.length) tc[tc.length - 1].click(); return 1;", 1.0)
    shot('70-visits', "pageId = 'visits'; go(SCREEN_PAGE); return 1;", 1.0)
    shot('71-night-oled', "config.auto_night = 2; config.night_oled = 1; config.one_hand = 1; applyTheme(); applyBrightness(); go(SCREEN_HOME); return 1;", 1.4)
    ev("config.auto_night = 0; config.night_oled = 0; config.one_hand = 0; applyTheme(); applyBrightness(); return 1;")
    shot('72-home-live-remote', "state.live_feed = { active: 1, paused: 0, side: SIDE_LEFT, start: clockNow() - 240, seconds: [240, 0], stint: 240, at: clockNow(), mt: Date.now(), device: 'other-phone' }; go(SCREEN_HOME); return 1;", 1.4)
    ev("state.live_feed = null; return 1;")
    shot('73-dad-mode', "config.dad_only = 1; config.dad_messages = 1; applyTheme(); go(SCREEN_HOME); return 1;", 1.4)
    ev("config.dad_only = 0; applyTheme(); return 1;")
    shot('24-settings-screen', "settingsTab = 'screen'; go(SCREEN_SETTINGS); return 1;")
    shot('25-settings-feeding', "settingsTab = 'feeds'; go(SCREEN_SETTINGS); return 1;")
    shot('53-settings-general', "settingsTab = 'general'; go(SCREEN_SETTINGS); return 1;")
    shot('26-night-mode', "config.auto_night = 2; applyTheme(); applyBrightness(); go(SCREEN_HOME); return 1;", 2.0)
    shot('27-bedside-clock', "config.auto_night = 2; applyTheme(); go(SCREEN_HOME); sleepNow(); return 1;", 2.0)
    # Day colours for the other shots, whatever the hour the script runs at
    ev("wake(); config.auto_night = 0; applyTheme(); applyBrightness(); go(SCREEN_HOME); return 1;")
    shot('28-message-for-mum', "go(SCREEN_HOME); mumWelcomeShow(true); return 1;", 7.5)
    shot('29-monthly-birthday', "window.__pm = window.__pm || partyMonths; window.partyMonths = function () { return 4; }; go(SCREEN_HOME); return 1;", 2.2)
    shot('30-monthly-birthday-alert', "storageSet(PARTY_KEY, ''); go(SCREEN_HOME); return 1;", 2.6)
    ev("if (window.__pm) { window.partyMonths = window.__pm; } storageSet(PARTY_KEY, String(todayNumber())); return 1;")
    shot('31-christmas', "window.__ft = window.__ft || festivalToday; window.festivalToday = function () { return festivalOn(dayNumberOf(2026, 12, 25)); }; go(SCREEN_HOME); setTimeout(function () { decorRain(homeRefs.ringBox, homeRefs.fest, 22); decorPop(homeRefs.center, homeRefs.fest, 14); }, 200); return 1;", 2.0)
    shot('32-easter', "window.festivalToday = function () { return festivalOn(dayNumberOf(2027, 3, 28)); }; go(SCREEN_HOME); setTimeout(function () { decorRain(homeRefs.ringBox, homeRefs.fest, 22); decorPop(homeRefs.center, homeRefs.fest, 14); }, 200); return 1;", 2.0)
    shot('33-halloween', "window.festivalToday = function () { return festivalOn(dayNumberOf(2026, 10, 31)); }; go(SCREEN_HOME); setTimeout(function () { decorRain(homeRefs.ringBox, homeRefs.fest, 22); decorPop(homeRefs.center, homeRefs.fest, 14); }, 200); return 1;", 2.0)
    shot('34-mothers-day', "window.festivalToday = function () { return festivalOn(mothersDay(2027)); }; phoneSet('fest', ''); go(SCREEN_HOME); return 1;", 3.0)
    ev("if (window.__ft) { window.festivalToday = window.__ft; } phoneSet('fest', 'fest-' + todayNumber()); return 1;")
    shot('42-mum-to-be', "go(SCREEN_HOME); mumFutureShow(63); return 1;", 7.5)
    shot('44-full-history', "pageId = 'history'; go(SCREEN_PAGE); return 1;")
    shot('35-medal', """const seen = medalsReached().map(function (m) { return m.key; }); phoneSet('medals', seen.slice(0, -1));
      go(SCREEN_HOME); return 1;""", 2.8)
    shot('36-voice', "go(SCREEN_HOME); voiceAction('wet diaper'); return 1;", 0.8)
    shot('48-voice-commands', "go(SCREEN_HOME); voicePanelShow(voiceListeningText()); voicePanelHeard('stop song'); return 1;", 1.0)
    # ---- twins
    ev("""babyAdd(); return 1;""")
    time.sleep(1)
    shot('37-twins-new-baby', "showStep(STEP_GENDER); return 1;", 1.2)
    shot('43-wizard-another-baby', "showStep(STEP_MORE); return 1;", 1.2)
    shot('47-wizard-country', "showStep(STEP_COUNTRY); return 1;", 1.2)
    ev("""Object.assign(config, { name: 'Leo', gender: GENDER_BOY, setup_done: 1 }); persist();
      appFeedStart(SIDE_RIGHT); session.seconds = [0, 254]; session.stint = 254; session.last_tick = clockNow(); persist();
      babySwitch('main'); return 1;""")
    shot('38-twins', "go(SCREEN_HOME); return 1;", 1.8)
    shot('39-twins-feeding', "babySwitch(babies.order[1]); return 1;", 1.8)
    ev("babySwitch('main'); return 1;")
    # ---- landscape (tablet or phone on its side)
    metrics(844, 390)
    shot('40-landscape', "go(SCREEN_HOME); return 1;", 2.0)
    metrics(1024, 768)
    shot('41-tablet', "go(SCREEN_HOME); return 1;", 2.0)
    metrics(390, 844)
    # ---- the full history PDFs, as Chrome's PDF viewer shows them
    if not ONLY or '45-pdf-history' in ONLY or '46-pdf-month' in ONLY:
        pdfs = ev("""const face = await faceJpeg();
          const toB64 = function (bytes) { let s = ''; for (let i = 0; i < bytes.length; i++) { s += String.fromCharCode(bytes[i]); } return btoa(s); };
          let k = 1; while (lifeMonth(k + 1).first <= todayNumber()) { k++; }
          return [toB64(historyMainPdf(face)), toB64(historyMonthPdf(k))];""")
        folder = tempfile.mkdtemp(prefix='bc-shots-pdf-')
        metrics(900, 1250)
        for name, data in zip(['45-pdf-history', '46-pdf-month'], pdfs):
            path = os.path.join(folder, name + '.pdf')
            open(path, 'wb').write(base64.b64decode(data))
            ws.call('Page.navigate', {'url': 'file:///' + path.replace(os.sep, '/')}, session)
            time.sleep(3)
            image = ws.call('Page.captureScreenshot', {'format': 'jpeg', 'quality': 86}, session)['data']
            open(os.path.join(OUT, name + '.jpg'), 'wb').write(base64.b64decode(image))
            print('shot', name, flush=True)
finally:
    chrome.terminate()
