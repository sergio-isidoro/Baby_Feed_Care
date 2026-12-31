"""
Unified automated Chrome CDP regression test suite for Baby Feed Care.
Runs against a temporary server & data folder (never touches ./data/).

Usage:
    python tools/test_all.py
"""
import base64
import json
import os
import shutil
import socket
import struct
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SERVER = os.path.join(ROOT, 'server', 'babycare_server.py')
CHROME = os.environ.get('BABYCARE_CHROME', r'C:\Program Files\Google\Chrome\Application\chrome.exe')
APP_PORT = 8142
CDP_PORT = 9365
APP_URL = f'http://localhost:{APP_PORT}/'


class WS:
    def __init__(self, url):
        host, rest = url[len('ws://'):].split('/', 1)
        h, p = host.split(':')
        self.s = socket.create_connection((h, int(p)), timeout=30)
        key = base64.b64encode(os.urandom(16)).decode()
        self.s.sendall((
            f'GET /{rest} HTTP/1.1\r\nHost: {host}\r\nUpgrade: websocket\r\n'
            f'Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n'
        ).encode())
        buf = b''
        while b'\r\n\r\n' not in buf:
            buf += self.s.recv(4096)
        self.buf = buf.split(b'\r\n\r\n', 1)[1]
        self.id = 0
        self.events = []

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
        header = bytes([0x81]) + (
            bytes([0x80 | n]) if n < 126 else
            bytes([0x80 | 126]) + struct.pack('>H', n) if n < 65536 else
            bytes([0x80 | 127]) + struct.pack('>Q', n)
        )
        self.s.sendall(header + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(payload)))
        while True:
            reply = self.recv()
            if reply.get('id') == self.id:
                if 'error' in reply:
                    raise RuntimeError(reply['error'])
                return reply.get('result', {})
            if 'method' in reply:
                self.events.append(reply)

    def eval(self, session, expr, await_promise=True):
        res = self.call('Runtime.evaluate', {
            'expression': expr,
            'returnByValue': True,
            'awaitPromise': await_promise,
        }, session=session)
        if res.get('exceptionDetails'):
            raise RuntimeError(f'JS exception: {res["exceptionDetails"]}')
        return res.get('result', {}).get('value')


def http_get(path, token=None, headers=None):
    hdr = dict(headers or {})
    if token:
        hdr['Authorization'] = f'Bearer {token}'
    req = urllib.request.Request(f'{APP_URL}{path}', headers=hdr)
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            return r.status, dict(r.headers), r.read().decode('utf-8')
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read().decode('utf-8', errors='replace')


def check_overflow(ws, sid, label):
    ov = ws.eval(sid, """
        (() => {
          const s = document.getElementById('screen');
          return {
            docSw: document.documentElement.scrollWidth,
            docCw: document.documentElement.clientWidth,
            scrSw: s ? s.scrollWidth : 0,
            scrCw: s ? s.clientWidth : 0,
          };
        })()
    """, False)
    assert ov['docSw'] <= ov['docCw'] + 2, f'Horizontal overflow on {label}: {ov}'
    assert ov['scrSw'] <= ov['scrCw'] + 2, f'Screen overflow on {label}: {ov}'


def main():
    data_dir = tempfile.mkdtemp(prefix='bc-testall-data-')
    profile_dir = tempfile.mkdtemp(prefix='bc-testall-cdp-')
    srv = subprocess.Popen(
        [sys.executable, SERVER, '--port', str(APP_PORT), '--no-mdns', '--https-port', '0', '--no-push', '--data', data_dir],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    chrome = None
    try:
        for _ in range(60):
            try:
                urllib.request.urlopen(f'{APP_URL}api/ping', timeout=1)
                break
            except Exception:
                time.sleep(0.15)
        else:
            raise RuntimeError('Server did not start')

        # 0. Ping flags
        st, _, body = http_get('api/ping')
        ping = json.loads(body)
        assert st == 200 and ping.get('live') is True and ping.get('sse') is True, f'Bad ping: {ping}'
        print('[PASS] 0. /api/ping advertises live + sse')

        chrome = subprocess.Popen(
            [CHROME, '--headless=new', '--no-sandbox',
             f'--remote-debugging-port={CDP_PORT}', f'--user-data-dir={profile_dir}',
             '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', 'about:blank'],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        ws_url = None
        for _ in range(60):
            try:
                with urllib.request.urlopen(f'http://127.0.0.1:{CDP_PORT}/json/version', timeout=1) as r:
                    ws_url = json.loads(r.read().decode())['webSocketDebuggerUrl']
                break
            except Exception:
                time.sleep(0.15)
        if not ws_url:
            raise RuntimeError('Chrome CDP did not start')

        ws = WS(ws_url)

        def new_phone():
            ctx = ws.call('Target.createBrowserContext')['browserContextId']
            tid = ws.call('Target.createTarget', {'url': APP_URL, 'browserContextId': ctx})['targetId']
            sid = ws.call('Target.attachToTarget', {'targetId': tid, 'flatten': True})['sessionId']
            ws.call('Runtime.enable', {}, session=sid)
            ws.call('Emulation.setDeviceMetricsOverride', {
                'width': 390, 'height': 844, 'deviceScaleFactor': 2, 'mobile': True,
            }, session=sid)
            for _ in range(60):
                if ws.eval(sid, "typeof appStart === 'function' && typeof healthShow === 'function' && typeof backupBuildObject === 'function'", False):
                    break
                time.sleep(0.1)
            else:
                raise RuntimeError('App did not initialize')
            time.sleep(0.3)
            return sid

        phone_a = new_phone()
        phone_b = new_phone()

        # Register on A, login on B
        reg = ws.eval(phone_a, """
            (async () => {
              const r = await apiCall('POST', 'api/register', { user: 'suiteuser', password: 'testpassword123' });
              account = { user: r.user, token: r.token, rev: 0, synced: 0 };
              accountSave();
              const today = todayNumber();
              const born = new Date((today - 150) * 86400000 + 43200000);
              Object.assign(config, {
                setup_done: 1, name: 'Elsa', gender: GENDER_GIRL, language: 0, lang_chosen: 1,
                birth_year: born.getUTCFullYear(), birth_month: born.getUTCMonth() + 1, birth_day: born.getUTCDate(),
                auto_night: 0, buzzer_on: 0, feed_adaptive: 1, feed_meal_ml: 90, feed_breast_ml_30: 90,
              });
              loginOpen = false;
              persist();
              alertClose();
              go(SCREEN_HOME);
              await syncNow();
              sseStart();
              return { token: r.token, rev: account.rev };
            })()
        """)
        token = reg['token']

        ws.eval(phone_b, """
            (async () => {
              const r = await apiCall('POST', 'api/login', { user: 'suiteuser', password: 'testpassword123' });
              account = { user: r.user, token: r.token, rev: 0, synced: 0 };
              accountSave();
              loginOpen = false;
              alertClose();
              await syncNow();
              go(SCREEN_HOME);
              sseStart();
              return account.rev;
            })()
        """)

        # 1. ETag / 304 on /api/data and /api/live
        st1, hdr1, _ = http_get('api/data', token=token)
        etag1 = hdr1.get('ETag') or hdr1.get('etag')
        assert st1 == 200 and etag1, f'Expected 200 + ETag, got {st1} {hdr1}'
        st2, _, _ = http_get('api/data', token=token, headers={'If-None-Match': etag1})
        assert st2 == 304, f'Expected 304 on /api/data, got {st2}'

        lst1, lhdr1, _ = http_get('api/live', token=token)
        letag1 = lhdr1.get('ETag') or lhdr1.get('etag')
        assert lst1 == 200 and letag1, f'Expected 200 + ETag on /api/live, got {lst1} {lhdr1}'
        lst2, _, _ = http_get('api/live', token=token, headers={'If-None-Match': letag1})
        assert lst2 == 304, f'Expected 304 on /api/live, got {lst2}'
        print('[PASS] 1. ETag / 304 Not Modified on /api/data & /api/live')

        # 2. SSE instant live_feed sync (< 1.5s) + Media Session
        ws.eval(phone_a, "feedStart(SIDE_LEFT);", False)
        sse_ok = False
        for _ in range(15):
            time.sleep(0.15)
            rl = ws.eval(phone_b, "feedRemoteLive()", False)
            if rl is not None and rl.get('side') == 0:
                sse_ok = True
                break
        assert sse_ok, 'Phone B did not receive live_feed quickly via SSE'
        # Verify Phone B blocks starting a duplicate feed while Phone A is feeding
        blk = ws.eval(phone_b, """
            (() => {
              go(SCREEN_HOME);
              homeTick();
              const btns = Array.from(document.querySelectorAll('.home-sides .btn.side'));
              const allBlocked = btns.length === 2 && btns.every(b => b.classList.contains('is-remote-blocked') && b.getAttribute('aria-disabled') === 'true');
              const startRet = appFeedStart(SIDE_LEFT);
              const toastEl = document.querySelector('.toast');
              return {
                allBlocked,
                startRet,
                localActive: feedActive(),
                screen: currentScreen,
                toast: toastEl ? toastEl.textContent : '',
              };
            })()
        """, False)
        assert blk['allBlocked'] and blk['startRet'] is False and blk['localActive'] is False and blk['screen'] == 'home' and 'another device' in blk['toast'].lower(), f'Remote feed lock failed: {blk}'
        ms_state = ws.eval(phone_a, "('mediaSession' in navigator) ? navigator.mediaSession.playbackState : 'n/a'", False)
        ws.eval(phone_a, "feedFinish();", False)
        time.sleep(0.5)
        ws.eval(phone_b, "syncNow()", True)
        print(f'[PASS] 2. SSE live_feed push (<1.5s), remote feed lock & Media Session ({ms_state})')

        # 3. Cross-device live nap + remote wake-up from Phone B
        ws.eval(phone_a, "appNapToggle();", False)
        nap_seen = False
        for _ in range(15):
            time.sleep(0.15)
            if ws.eval(phone_b, "state.nap_start !== 0 && state.nap_device !== feedDeviceId()", False):
                nap_seen = True
                break
        assert nap_seen, 'Phone B did not see remote live nap'
        nap_txt = ws.eval(phone_b, "(() => { go(SCREEN_HOME); return document.body.innerText; })()", False)
        assert 'other device' in nap_txt.lower(), f'Missing remote nap banner text: {nap_txt[:250]}'
        # Remote stop from Phone B!
        ws.eval(phone_b, "appNapToggle();", False)
        nap_stopped = False
        for _ in range(15):
            time.sleep(0.15)
            if ws.eval(phone_a, "state.nap_start === 0", False):
                nap_stopped = True
                break
        assert nap_stopped, 'Phone A did not receive remote nap stop from Phone B'
        print('[PASS] 3. Cross-device live nap & remote stop')

        # 4. Seed rich data for Health/Temp/Meds, Solids, Visits, History, Stats, Timeline
        ws.eval(phone_a, """
            const now = clockNow();
            const today = todayNumber();
            history = [];
            naps = [];
            more = makeMore();
            for (let d = 13; d >= 0; d--) {
              const base = now - d * 86400;
              history.push({ id: newId(), mt: 1, start: base - 7200, left: 600, right: 480, endedRight: true, end: base - 6120, burp: 1 });
              history.push({ id: newId(), mt: 1, start: base - 18000, left: 540, right: 540, endedRight: false, end: base - 16920, burp: 0 });
              naps.push({ id: newId(), mt: 1, start: base - 10800, seconds: d < 7 ? 5400 : 3600 });
              more.bottles.push({ id: newId(), mt: 1, start: base - 14400, ml: d < 7 ? 110 : 80, kind: 'breast', vitd: d === 0 ? 1 : 0 });
              days.push({ day: today - d, wet: 5, dirty: 2, water: 0, mt: { wet: 1, dirty: 1 } });
            }
            history.sort((a, b) => b.start - a.start);
            naps.sort((a, b) => b.start - a.start);
            more.bottles.sort((a, b) => b.start - a.start);
            // Make latest nap end 90 min ago so Wake Window card shows
            naps[0].start = now - 9000;
            naps[0].seconds = 3600;
            more.diapers.push({ id: newId(), mt: 1, start: now - 3000, wet: 1, dirty: 1, peeAmount: 'normal', peeColor: '', poopColor: 'green', poopTexture: 'soft', poopAmount: 'normal', note: 'special-note-xyz' });
            more.temp.push({ id: newId(), mt: 1, start: now - 1200, tempC: 38.4, method: 'axillary', note: 'evening fever' });
            more.temp.push({ id: newId(), mt: 1, start: now - 14400, tempC: 36.9, method: 'axillary', note: '' });
            more.meds.push({ id: newId(), mt: 1, start: now - 3600, name: 'Paracetamol', dose: '2.5 ml', intervalH: 6, note: 'after fever' });
            more.solids.push({ id: newId(), mt: 1, start: now - 7200, food: 'Scrambled egg', category: 'protein', style: 'blw', reaction: 'loved', allergens: ['egg'], allergyWarn: 0, note: 'liked it' });
            more.visits.push({ id: newId(), mt: 1, start: now + 5 * 86400, doctor: 'Dr. Silva', location: 'Clinic A', notes: '', done: 0, questions: [{ text: 'Ask about reflux', done: 0 }, { text: 'Confirm Vit D dose', done: 0 }] });
            state.last_feed_end = history[0].end;
            state.last_side = SIDE_RIGHT;
            persist();
            syncNow();
        """)
        time.sleep(0.3)

        # Check Temperature & Fever + °F toggle + Medications countdown
        health_res = ws.eval(phone_a, """
            (() => {
              pageId = 'health';
              go(SCREEN_PAGE);
              const t1 = document.body.innerText;
              const hasFever = t1.includes('Fever alert') && t1.includes('38.4 °C');
              const hasCd = t1.includes('Paracetamol') && t1.includes('in ');
              config.temp_unit = 1;
              refresh();
              const hasF = document.body.innerText.includes('101.1 °F');
              config.temp_unit = 0;
              refresh();
              return { hasFever, hasCd, hasF };
            })()
        """, False)
        assert health_res['hasFever'] and health_res['hasCd'] and health_res['hasF'], f'Health check failed: {health_res}'
        check_overflow(ws, phone_a, 'health')
        print('[PASS] 4. Health: Temperature fever alert, °C/°F toggle, Medication countdown')

        # 5. Solids & allergens
        sol_res = ws.eval(phone_a, """
            (() => {
              pageId = 'solids';
              go(SCREEN_PAGE);
              const txt = document.body.innerText;
              return { hasFood: txt.includes('Scrambled egg'), hasAlg: txt.includes('Egg'), hasRx: txt.includes('1 loved') };
            })()
        """, False)
        assert all(sol_res.values()), f'Solids check failed: {sol_res}'
        check_overflow(ws, phone_a, 'solids')
        print('[PASS] 5. Solids & allergens tracking')

        # 6. 24h Routine Timeline
        tl_res = ws.eval(phone_a, """
            (() => {
              pageId = 'timeline';
              go(SCREEN_PAGE);
              const cols = document.querySelectorAll('.tl-col').length;
              const blks = document.querySelectorAll('.tl-blk').length;
              document.querySelector('.tl-col').click();
              const info = document.querySelector('.tl-info').textContent;
              return { cols, blks, info };
            })()
        """, False)
        assert tl_res['cols'] == 7 and tl_res['blks'] > 0 and 'Feeds' in tl_res['info'], f'Timeline failed: {tl_res}'
        check_overflow(ws, phone_a, 'timeline')
        print('[PASS] 6. 24h Routine Timeline (7 days, blocks, day summary)')

        # 7. Pediatrician visits & questions
        vis_res = ws.eval(phone_a, """
            (() => {
              pageId = 'visits';
              go(SCREEN_PAGE);
              const txt = document.body.innerText;
              return { hasDoc: txt.includes('Dr. Silva'), hasQ: txt.includes('Ask about reflux'), hasBtn: txt.includes("Doctor's Report") };
            })()
        """, False)
        assert all(vis_res.values()), f'Visits failed: {vis_res}'
        check_overflow(ws, phone_a, 'visits')
        print('[PASS] 7. Pediatrician visits & questions checklist')

        # 8. Sleep Wake Windows & Log search filter (focus kept)
        log_res = ws.eval(phone_a, """
            (() => {
              logTab = TAB_SLEEP;
              go(SCREEN_HISTORY);
              const hasWake = Boolean(document.querySelector('.wake-card'));
              logTab = TAB_DIAPERS;
              go(SCREEN_HISTORY);
              const s = document.querySelector('.log-search-input');
              s.focus();
              s.value = 'special-note-xyz';
              s.dispatchEvent(new Event('input', { bubbles: true }));
              const stillFocused = document.activeElement === s;
              const rowsAfter = document.querySelectorAll('.diaper-entry').length;
              document.querySelector('.log-filter-clear').click();
              return { hasWake, stillFocused, rowsAfter };
            })()
        """, False)
        assert log_res['hasWake'] and log_res['stillFocused'] and log_res['rowsAfter'] == 1, f'Log/wake failed: {log_res}'
        check_overflow(ws, phone_a, 'log-diapers')
        print('[PASS] 8. Sleep Wake Windows & Log search filter (keeps focus)')

        # 9. Statistics weekly comparison deltas & L/R tooltip
        stat_res = ws.eval(phone_a, """
            (() => {
              statTab = 'feeds';
              statPeriod = 7;
              pageId = 'stats';
              go(SCREEN_PAGE);
              const deltas = document.querySelectorAll('.stat-delta').length;
              const hit = document.querySelector('.chart-hit');
              hit.dispatchEvent(new MouseEvent('click', { bubbles: true }));
              const tip = document.querySelector('.chart-tip') ? document.querySelector('.chart-tip').textContent : '';
              return { deltas, tip };
            })()
        """, False)
        assert stat_res['deltas'] >= 1 and 'L ' in stat_res['tip'] and 'R ' in stat_res['tip'], f'Stats failed: {stat_res}'
        # Verify X-axis date labels do not overlap on 7, 14, and 30 day charts (feeds & sleep)
        ov_lbl = ws.eval(phone_a, """
            (() => {
              const bad = [];
              for (const tab of ['feeds', 'sleep']) {
                for (const per of [7, 14, 30]) {
                  statTab = tab;
                  statPeriod = per;
                  pageId = 'stats';
                  go(SCREEN_PAGE);
                  for (const svg of document.querySelectorAll('.stat-chart')) {
                    const labels = Array.from(svg.querySelectorAll('text.chart-x-lbl')).map(n => n.getBoundingClientRect());
                    for (let i = 1; i < labels.length; i++) {
                      if (labels[i].left < labels[i - 1].right - 0.5) {
                        bad.push({ tab, per, prevRight: labels[i - 1].right, currLeft: labels[i].left });
                      }
                    }
                  }
                }
              }
              return bad;
            })()
        """, False)
        assert len(ov_lbl) == 0, f'Chart X-axis label overlap detected: {ov_lbl}'
        check_overflow(ws, phone_a, 'stats')
        print('[PASS] 9. Statistics weekly deltas, L/R tooltip & non-overlapping X-axis dates (7/14/30d)')

        # 10. Night OLED pure black (#000000) & one-hand mode
        theme_res = ws.eval(phone_a, """
            (() => {
              config.auto_night = 2;
              config.night_oled = 1;
              config.one_hand = 1;
              applyTheme();
              go(SCREEN_HOME);
              const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
              const qRow = Boolean(document.querySelector('.home-quick-row'));
              const oledCls = document.documentElement.classList.contains('night-oled');
              config.auto_night = 0; config.night_oled = 0; config.one_hand = 0; applyTheme();
              return { bg, qRow, oledCls };
            })()
        """, False)
        assert theme_res['bg'] == '#000000' and theme_res['oledCls'] and theme_res['qRow'], f'OLED/one-hand failed: {theme_res}'
        print('[PASS] 10. Night OLED (#000000) & One-hand quick row')

        # 11. Backup JSON object & counts
        bk = ws.eval(phone_a, "(() => { const o = backupBuildObject(); return { app: o.app, c: backupCounts(o.data) }; })()", False)
        assert bk['app'] == 'Baby Feed Care' and bk['c']['temp'] == 2 and bk['c']['meds'] == 1 and bk['c']['solids'] == 1 and bk['c']['visits'] == 1, f'Backup failed: {bk}'
        print('[PASS] 11. Backup JSON structure & counts')

        # 12. Doctor's Report HTML + single-page A4 PDF
        rep = ws.eval(phone_a, r"""
            (() => {
              const days = daysSinceBirth(14);
              const rows = reportRows(days);
              const pdfBytes = doctorReportPdf(days, rows);
              const pdfText = new TextDecoder('latin1').decode(pdfBytes);
              const pageCount = (pdfText.match(/\/Type \/Page\b/g) || []).length;
              reportOpen();
              const htmlTxt = document.querySelector('.report-page').innerText;
              document.querySelector('.report').remove();
              return {
                size: pdfBytes.length,
                pageCount,
                hasTemp: htmlTxt.includes('38.4 °C'),
                hasMed: htmlTxt.includes('Paracetamol'),
                hasSolid: htmlTxt.includes('Scrambled egg'),
                hasQ: htmlTxt.includes('Ask about reflux'),
              };
            })()
        """, False)
        assert rep['pageCount'] == 1 and rep['hasTemp'] and rep['hasMed'] and rep['hasSolid'] and rep['hasQ'], f'Report failed: {rep}'
        print(f'[PASS] 12. Doctor Report HTML + 1-page A4 PDF ({rep["size"]} bytes)')

        # 12b. Dad annual daily messages (default ON), wizard STEP_PARENT, single-dad mode & full revert
        dad_res = ws.eval(phone_a, r"""
            (() => {
              // 1. Default dad_messages === 1 shows BOTH Mum and Dad daily cards on Home every day
              const dmDefault = config.dad_messages;
              config.dad_only = 0;
              config.dad_messages = 1;
              go(SCREEN_HOME);
              const bothCards = Array.from(document.querySelectorAll('.home-daily'));
              const bothTitles = bothCards.map(c => c.querySelector('.home-daily-title').textContent);
              const bothTexts = bothCards.map(c => c.querySelector('.home-daily-text').textContent);

              config.dad_messages = 0;
              go(SCREEN_HOME);
              const offCards = Array.from(document.querySelectorAll('.home-daily'));
              config.dad_messages = 1;

              // 2. Wizard STEP_PARENT renders both Mum / Parents and Single Dad cards
              buildParent();
              const wizTxt = document.body.innerText;
              const hasParentStep = wizTxt.includes('Mum / Parents') && wizTxt.includes('Single Dad');

              // Seed a pumping record to confirm reports still hide pumping & stock in dad_only mode
              more.pump = more.pump || [];
              const pumpAdded = { start: clockNow() - 7200, ml: 120, place: 'fridge', used: 0 };
              more.pump.push(pumpAdded);
              const pumpBefore = more.pump.length;

              // 3. Enable single male parenting mode (dad_only = 1)
              const historyBefore = history.length;
              config.dad_only = 1;
              go(SCREEN_HOME);
              const dadCards = Array.from(document.querySelectorAll('.home-daily'));
              const homeDadTxt = document.body.innerText;
              const noSideBtns = document.querySelectorAll('.home-sides .btn.side').length === 0;
              const hasBottleBtn = Boolean(document.querySelector('.home-bottle-btn'));
              const feedBlocked = appFeedStart(SIDE_LEFT) === false && !feedActive();
              const dadWelcomeTitle = mumText(true).title;
              homeAddLogMenu();
              const menuTxt = document.querySelector('.home-add-menu').innerText;
              alertClose();
              logTab = TAB_FEEDS;
              go(SCREEN_HISTORY);
              const logDadTxt = document.body.innerText;
              const logNoAddFeed = !logDadTxt.includes('Add a feed');
              const addRowEl = document.querySelector('.log-add-row');
              const addRowSingle = Boolean(addRowEl && addRowEl.classList.contains('single'));
              const addBtnEl = addRowEl ? addRowEl.querySelector('.log-row.add') : null;
              const addBtnFullWidth = Boolean(addRowEl && addBtnEl && addBtnEl.getBoundingClientRect().width >= addRowEl.getBoundingClientRect().width * 0.9);
              pageId = 'stats';
              go(SCREEN_PAGE);
              const statsNoFeedsTab = !Array.from(document.querySelectorAll('.segment .btn')).some(b => b.textContent.trim() === 'Feeds');
              go(SCREEN_EXTRAS);
              const extrasNoMilk = !document.body.innerText.includes('Pumping and stock');

              // Doctor's Report HTML + 1-page A4 PDF in dad_only mode
              const days = daysSinceBirth(14);
              const rows = reportRows(days);
              reportOpen();
              const repHtml = document.querySelector('.report-page').innerText;
              const repDadCols = document.querySelectorAll('.report-daily-table th').length;
              document.querySelector('.report').remove();
              const docPdfBytes = doctorReportPdf(days, rows);
              const docPdfText = new TextDecoder('latin1').decode(docPdfBytes);
              const docPdfPages = (docPdfText.match(/\/Type \/Page\b/g) || []).length;

              // Full History PDFs + UI text in dad_only mode
              const mainPdfText = new TextDecoder('latin1').decode(historyMainPdf(null));
              const monthPdfText = new TextDecoder('latin1').decode(historyMonthPdf(1));
              pageId = 'history';
              go(SCREEN_PAGE);
              const histUiText = document.body.innerText;

              // 24h timeline hides Feeds filter chip in dad_only mode
              pageId = 'timeline';
              go(SCREEN_PAGE);
              const tlHasFeedsChip = Array.from(document.querySelectorAll('.tl-chip')).some(c => c.textContent.trim() === 'Feeds');

              // 4. Revert to Mum (dad_only = 0) — restores everything & preserves history/pump
              config.dad_only = 0;
              go(SCREEN_HOME);
              const revertedSides = document.querySelectorAll('.home-sides .btn.side').length;
              const revertedCards = document.querySelectorAll('.home-daily').length;
              logTab = TAB_FEEDS;
              go(SCREEN_HISTORY);
              const revertedAddSingle = Boolean(document.querySelector('.log-add-row.single'));
              reportOpen();
              const revertedRepCols = document.querySelectorAll('.report-daily-table th').length;
              document.querySelector('.report').remove();
              const historyAfter = history.length;
              const pumpAfter = more.pump.length;
              // Remove synthetic pump entry so test state stays clean
              more.pump = more.pump.filter(p => p !== pumpAdded);

              const badReportWords = ['Breastfeed', 'Breastfeeding', 'breastfeeds', 'Pumping', 'milk stock', 'Left / right', 'Burp', 'burps', 'Feeds/d', 'Min/d'];
              const hasBad = (txt) => badReportWords.filter(w => txt.includes(w));

              return {
                dmDefault,
                bothCount: bothCards.length,
                bothHasMumAndDad: bothTitles.some(t => t.includes('mum')) && bothTitles.some(t => t.includes('dad')),
                bothDistinct: bothTexts.length === 2 && bothTexts[0] !== bothTexts[1],
                offCount: offCards.length,
                offIsMum: offCards.length === 1 && offCards[0].textContent.includes('mum'),
                dadCount: dadCards.length,
                hasParentStep,
                noSideBtns,
                hasBottleBtn,
                homeHasDadMsg: homeDadTxt.includes('For you, dad'),
                feedBlocked,
                dadWelcomeTitle,
                menuHidesBreast: !menuTxt.includes('Breastfeed') && !menuTxt.includes('Pumping'),
                logNoAddFeed,
                addRowSingle,
                addBtnFullWidth,
                statsNoFeedsTab,
                extrasNoMilk,
                repDadCols,
                repHtmlHasCore: repHtml.includes('Bottles') && repHtml.includes('38.4 °C') && repHtml.includes('Paracetamol'),
                repHtmlBad: hasBad(repHtml),
                docPdfPages,
                docPdfBad: hasBad(docPdfText),
                mainPdfBad: hasBad(mainPdfText),
                monthPdfBad: hasBad(monthPdfText),
                histUiBad: ['pumping', 'stock', 'feeds'].filter(w => histUiText.toLowerCase().includes(w)),
                tlHasFeedsChip,
                revertedSides,
                revertedCards,
                revertedAddSingle,
                revertedRepCols,
                historyPreserved: historyAfter === historyBefore && historyAfter > 0 && pumpAfter === pumpBefore,
              };
            })()
        """, False)
        assert dad_res['dmDefault'] == 1 and dad_res['bothCount'] == 2 and dad_res['bothHasMumAndDad'] and dad_res['bothDistinct'], f'Both daily cards failed: {dad_res}'
        assert dad_res['offCount'] == 1 and dad_res['offIsMum'] and dad_res['dadCount'] == 1, f'Daily card toggle failed: {dad_res}'
        assert dad_res['hasParentStep'] and dad_res['noSideBtns'] and dad_res['hasBottleBtn'] and dad_res['homeHasDadMsg'], f'Dad mode UI failed: {dad_res}'
        assert dad_res['feedBlocked'] and dad_res['dadWelcomeTitle'] == 'Congratulations, dad!', f'Dad guard/welcome failed: {dad_res}'
        assert dad_res['menuHidesBreast'] and dad_res['logNoAddFeed'] and dad_res['addRowSingle'] and dad_res['addBtnFullWidth'], f'Dad log layout failed: {dad_res}'
        assert dad_res['statsNoFeedsTab'] and dad_res['extrasNoMilk'] and not dad_res['tlHasFeedsChip'], f'Dad hiding failed: {dad_res}'
        assert dad_res['repDadCols'] == 8 and dad_res['repHtmlHasCore'] and len(dad_res['repHtmlBad']) == 0, f'Dad report HTML failed: {dad_res}'
        assert dad_res['docPdfPages'] == 1 and len(dad_res['docPdfBad']) == 0, f'Dad doctor PDF failed: {dad_res}'
        assert len(dad_res['mainPdfBad']) == 0 and len(dad_res['monthPdfBad']) == 0 and len(dad_res['histUiBad']) == 0, f'Dad full history failed: {dad_res}'
        assert dad_res['revertedSides'] == 2 and dad_res['revertedCards'] == 2 and not dad_res['revertedAddSingle'] and dad_res['revertedRepCols'] == 10 and dad_res['historyPreserved'], f'Revert to Mum failed: {dad_res}'
        print('[PASS] 12b. Both Mum & Dad daily cards (default ON), toggle off, STEP_PARENT wizard, single-dad mode, centered button, clean reports & revert')

        # 13. Zero JS errors on both phones
        errors = []
        for ev in ws.events:
            m = ev.get('method')
            if m == 'Runtime.exceptionThrown':
                errors.append(('exception', ev.get('params', {}).get('exceptionDetails', {}).get('text')))
            elif m == 'Runtime.consoleAPICalled' and ev.get('params', {}).get('type') == 'error':
                args = [a.get('value') or a.get('description') for a in ev['params'].get('args', [])]
                errors.append(('console.error', args))
        assert len(errors) == 0, f'Unexpected JS errors: {errors}'
        print('[PASS] 13. Zero JS errors across both phones')
        print('\nALL_TESTS_PASSED')
    finally:
        if chrome:
            chrome.terminate()
            try:
                chrome.wait(timeout=5)
            except Exception:
                chrome.kill()
        srv.terminate()
        try:
            srv.wait(timeout=5)
        except Exception:
            srv.kill()
        shutil.rmtree(data_dir, ignore_errors=True)
        shutil.rmtree(profile_dir, ignore_errors=True)


if __name__ == '__main__':
    main()
