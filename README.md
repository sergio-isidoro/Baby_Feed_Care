# Baby Feed Care — Web

Mobile web version of **Baby Feed Care** (iOS Safari and Android Chrome), styled after the original
firmware design (color themes, Fredoka font, tactile "lip" buttons): breastfeeding timer, feeds,
bottles, detailed diapers, mood & symptoms (colic, reflux, crying…), sleep log, statistics, growth
charts, milk pumping & stock, reminders, diary, sleep sounds, 24H / AM-PM time format, twins,
multi-phone sync, and Web Push notifications — in **six languages** (English, Portuguese, Spanish,
French, German, and Italian).

**Zero build step, zero dependencies:** clean modular static files — `index.html`, `sw.js`,
`manifest.json`, `icons/`, `css/` (`fonts.css`, `app.css`, `print.css`), and `js/` (`art.js`,
`core.js`, `ui.js`, `screens.js`, `voice.js`, `tracking.js`, `care-plus.js`, `reports.js`,
`night-sync.js`, `games.js`, `games-arcade.js`, `settings.js`) — with embedded Fredoka fonts, art,
and icons. Any static web server can serve this folder directly.

| Path | Contents |
|---|---|
| `index.html`, `sw.js`, `manifest.json`, `icons/` | App shell, static PWA manifest & PNG icons (192/512/maskable), and offline/push service worker (`babycare-app-v27`) |
| `css/fonts.css` | Embedded offline Fredoka `@font-face` rules |
| `css/app.css`, `css/print.css` | UI styles (incl. pure OLED black night & one-hand mode) and single-page A4 print stylesheet |
| `js/art.js` | Generated art and icons (`tools/gen_web_art.py`) |
| `js/core.js`, `js/ui.js`, `js/screens.js` | Storage/twins/clock/adaptive feeding & alert persistence, base UI/OLED/one-hand/live bars, Home/Session/Log (search & date filter)/Extras/Stats (weekly deltas & L/R tooltips)/Medals |
| `js/voice.js` | Voice commands, language packs, Vosk, call-by-name, and listening panel |
| `js/tracking.js` | Reminders (Vitamin D, bath, diapers, stock expiry, vaccines), arrow/wheel time picker, bottle Vitamin D sync, growth, pumping date/time, 24h frozen milk thawing, mood, diapers, sleep, diary |
| `js/care-plus.js` | Temperature & fever chart, medications & dose countdowns, solids & allergens, 24h visual routine timeline, sleep wake windows, pediatrician visits & questions, Media Session / live notification, and JSON backup/restore |
| `js/reports.js` | Doctor's Report (HTML, CSV, direct A4 PDF incl. temp/meds/solids/visit questions), PDF/ZIP writers, and Full History ZIP/PDFs |
| `js/night-sync.js`, `js/settings.js` | Night light, accounts/SSE + `/api/live` + `ETag` `304` sync/offline vault, Web Push, Settings, Wizard, and startup |
| `js/games.js`, `js/games-arcade.js` | Games menu and 5 baby games × 12 levels (Catch the Milk, Baby Memory, Bubble Giggles, Teddy Slingshot, Super Baby Hop) |
| `server/`, `node/`, `scripts/`, `tools/` | Python & Node servers (incl. `/api/live`, `ETag`, SSE `/api/events`), `scripts/deploy_adb.ps1`, `tools/test_all.py`, and screenshot/art generators |

| Served by | What works |
|---|---|
| Any static file server (e.g. a local web share) | Full app; data stays on each phone, no sign-in |
| Your Node server + `node/babycare-api.js` (2 lines, no Python) | Everything, plus accounts and sync — see [node/README.md](node/README.md) |
| `node/babycare-server.js` (Node, no Python) | Everything, plus accounts, sync, and HTTPS (certs via `scripts/make-certs.sh`) |
| `server/babycare_server.py` (Windows / Raspberry Pi scripts) | Everything, plus accounts, sync, HTTPS (local CA or Let's Encrypt), and Web Push notifications |

## Contents

- [Gallery](#gallery)
- [Features](#features)
- [Serve on your network at http://babycare.local](#serve-on-your-network-at-httpbabycarelocal)
- [Account: sync across every phone](#account-sync-across-every-phone)
- [Offline mode](#offline-mode)
- [Keeping the screen on (HTTPS)](#keeping-the-screen-on-https)
- [HTTPS without installing certificates (DuckDNS + Let's Encrypt)](#https-without-installing-certificates-duckdns--lets-encrypt)
- [Notifications (closed app or locked screen)](#notifications-closed-app-or-locked-screen)
- [Fullscreen and Home Screen app](#fullscreen-and-home-screen-app)
- [README screenshots](#readme-screenshots)

## Gallery

Phone screenshots (390 × 844, English) with demo data: 4-month-old Lia and her twin brother Leo.

### Sign in and onboarding

| | | |
|:-:|:-:|:-:|
| <img src="docs/screenshots/01-sign-in.jpg" width="230"><br>Sign in or create an account | <img src="docs/screenshots/02-recovery-code.jpg" width="230"><br>Password recovery code | <img src="docs/screenshots/43-wizard-another-baby.jpg" width="230"><br>After birth date: add another baby? |
| <img src="docs/screenshots/42-mum-to-be.jpg" width="230"><br>Message for mum-to-be (before birth) | <img src="docs/screenshots/28-message-for-mum.jpg" width="230"><br>Welcome message for mum | <img src="docs/screenshots/47-wizard-country.jpg" width="230"><br>Country: vaccine schedule and Mother's Day |

### Home and feeding

| | | |
|:-:|:-:|:-:|
| <img src="docs/screenshots/03-home.jpg" width="230"><br>Home: unified baby & last breast card, Vitamin D chip, compact side buttons, and "+ Add entry" | <img src="docs/screenshots/50-add-entry.jpg" width="230"><br>"+ Add entry" menu: breastfeed, bottle, pumping, diaper, mood, sleep, and Vitamin D | <img src="docs/screenshots/04-feeding.jpg" width="230"><br>Feeding: milk fills the ring, heart shower every minute |
| <img src="docs/screenshots/62-home-feeding-bg.jpg" width="230"><br>Active feed in background: full Home stays usable with live timer & resume bar | <img src="docs/screenshots/72-home-live-remote.jpg" width="230"><br>Remote live feed synced from another device (side & timer) | <img src="docs/screenshots/05-feed-done.jpg" width="230"><br>"Great feed!" summary and burp check |
| <img src="docs/screenshots/26-night-mode.jpg" width="230"><br>Night mode with sleep cap | <img src="docs/screenshots/71-night-oled.jpg" width="230"><br>Pure black OLED night (`#000000`) & one-hand quick row | <img src="docs/screenshots/27-bedside-clock.jpg" width="230"><br>Bedside clock (sleeping screen) |
| <img src="docs/screenshots/36-voice.jpg" width="230"><br>Voice commands: "wet diaper" logged | <img src="docs/screenshots/48-voice-commands.jpg" width="230"><br>Listening panel: tap any phrase to run it | <img src="docs/screenshots/73-dad-mode.jpg" width="230"><br>Single Dad mode: no breastfeeding, bottle focus & daily messages for Dad |

### Log

| | | |
|:-:|:-:|:-:|
| <img src="docs/screenshots/06-log-feeds.jpg" width="230"><br>Feeds/Bottles: separated summary, day spacing, Vitamin D bottle badge | <img src="docs/screenshots/08-log-diapers.jpg" width="230"><br>Diapers: aligned icons, labelled pee/poop details and daily totals | <img src="docs/screenshots/51-log-mood.jpg" width="230"><br>Mood: colic, reflux, crying, gas, fussy, fever, and calm with intensity |
| <img src="docs/screenshots/07-log-sleep.jpg" width="230"><br>Sleep: naps grouped by day | <img src="docs/screenshots/49-diaper-editor.jpg" width="230"><br>Add/edit diaper: pee & poop colour, consistency, amount, and notes | <img src="docs/screenshots/52-mood-editor.jpg" width="230"><br>Add/edit mood: multi-select symptoms, intensity, date/time, and notes |
| <img src="docs/screenshots/55-log-vitd.jpg" width="230"><br>Vitamin D: 7-day dot strip and timestamped daily log | <img src="docs/screenshots/56-vitd-editor.jpg" width="230"><br>Add/edit Vitamin D: date & time (suppresses daily alert early) | <img src="docs/screenshots/57-time-picker.jpg" width="230"><br>Up/down arrows and scroll-wheel time picker respecting 24H / AM-PM |

### Extras

| | | |
|:-:|:-:|:-:|
| <img src="docs/screenshots/09-extras.jpg" width="230"><br>Extras by tab: night & comfort (light, lullaby, sleep sounds) | <img src="docs/screenshots/10-extras-more.jpg" width="230"><br>Tracking, Games, Medals, memories, and reports | <img src="docs/screenshots/15-medals.jpg" width="230"><br>Medals in Extras: 62 medals across 11 categories with progress bar |
| <img src="docs/screenshots/11-night-light.jpg" width="230"><br>Night light with star projector | <img src="docs/screenshots/67-health-meds.jpg" width="230"><br>Health: fever chart (`°C`/`°F`), alerts & medication countdowns | <img src="docs/screenshots/68-solids.jpg" width="230"><br>Solids: purees/BLW, reactions & 9 allergens |
| <img src="docs/screenshots/69-timeline.jpg" width="230"><br>24h visual routine timeline (7 days aligned by hour) | <img src="docs/screenshots/70-visits.jpg" width="230"><br>Paediatrician visits, questions checklist & A4 report button | |

### Games (5 games × 12 levels)

| | | |
|:-:|:-:|:-:|
| <img src="docs/screenshots/58-games-menu.jpg" width="230"><br>Games menu: 5 baby-themed games, 60 levels & 180 stars | <img src="docs/screenshots/59-game-catch.jpg" width="230"><br>Catch the Milk: wind sway, bottles, Vitamin D & magnets | <img src="docs/screenshots/60-game-memory.jpg" width="230"><br>Baby Memory: 3D flip pairs up to 30 cards + timed levels |
| <img src="docs/screenshots/61-game-bubbles.jpg" width="230"><br>Bubble Giggles: multi-target bubbles & rainbow bonuses | <img src="docs/screenshots/65-game-sling.jpg" width="230"><br>Teddy Slingshot: crisp HiDPI plushies, toppling towers & wind | <img src="docs/screenshots/66-game-mario.jpg" width="230"><br>Super Baby Hop: crisp HiDPI vector world, multi-touch & PC keys |

### Statistics

| | | |
|:-:|:-:|:-:|
| <img src="docs/screenshots/12-stats.jpg" width="230"><br>Feeds: averages, left/right balance, charts | <img src="docs/screenshots/14-stats-diapers.jpg" width="230"><br>Diapers | <img src="docs/screenshots/13-stats-milk.jpg" width="230"><br>Bottles and pumped milk |

### Growth, milk, and reminders

| | | |
|:-:|:-:|:-:|
| <img src="docs/screenshots/16-growth.jpg" width="230"><br>Weight, length, and head with percentiles | <img src="docs/screenshots/17-growth-curve.jpg" width="230"><br>WHO curves and measurements | <img src="docs/screenshots/18-bottle.jpg" width="230"><br>Bottle: breast milk or formula, date, time & Contains Vitamin D |
| <img src="docs/screenshots/54-pumping.jpg" width="230"><br>Pumping: amount, fridge/freezer/use now, date & time | <img src="docs/screenshots/19-milk-stock.jpg" width="230"><br>Milk stock: expiry alerts & 24h thawed countdown | <img src="docs/screenshots/63-frozen-thaw.jpg" width="230"><br>Frozen milk alert: thaw max 24h |
| <img src="docs/screenshots/64-stock-use-vitd.jpg" width="230"><br>Use from stock: asks if bottle contains Vitamin D | <img src="docs/screenshots/20-reminders.jpg" width="230"><br>Reminders: Vitamin D, bath, diaper check, and stored milk expiry | <img src="docs/screenshots/21-vaccines.jpg" width="230"><br>Vaccination schedule by country (NHS shown) |

### Diary, report, and settings

| | | |
|:-:|:-:|:-:|
| <img src="docs/screenshots/22-diary.jpg" width="230"><br>Diary of first times with photos | <img src="docs/screenshots/23-report.jpg" width="230"><br>Report for the doctor: single-page A4 PDF, 10-column day by day, feeds, diapers, mood & Vitamin D (PDF, Print, CSV) | <img src="docs/screenshots/24-settings-screen.jpg" width="230"><br>Settings → Screen: keep on, sleep timer, colours |
| <img src="docs/screenshots/25-settings-feeding.jpg" width="230"><br>Settings → Feeding: interval, adaptive time by amount fed, meal target ml & breast ml/30m, swap timer, push | <img src="docs/screenshots/53-settings-general.jpg" width="230"><br>Settings → General: language, country, 24H/AM-PM, °C/°F, account & JSON backup/restore | |

### Full history report (ZIP with PDFs and photos)

| | | |
|:-:|:-:|:-:|
| <img src="docs/screenshots/44-full-history.jpg" width="230"><br>Card in Extras | <img src="docs/screenshots/45-pdf-history.jpg" width="260"><br>Main PDF (full summary, Vitamin D, stock, mood highlights, growth, vaccines, diary) | <img src="docs/screenshots/46-pdf-month.jpg" width="260"><br>Monthly PDF (10-column day by day, every detail, Vitamin D, localized filename) |

### Special moments

| | | |
|:-:|:-:|:-:|
| <img src="docs/screenshots/29-monthly-birthday.jpg" width="230"><br>Monthly birthday: party hat, bunting, confetti | <img src="docs/screenshots/30-monthly-birthday-alert.jpg" width="230"><br>Monthly birthday alert | <img src="docs/screenshots/35-medal.jpg" width="230"><br>New medal |
| <img src="docs/screenshots/31-christmas.jpg" width="230"><br>Christmas: Santa hat and snow | <img src="docs/screenshots/32-easter.jpg" width="230"><br>Easter: bunny ears and eggs | <img src="docs/screenshots/33-halloween.jpg" width="230"><br>Halloween: witch hat and bats |
| <img src="docs/screenshots/34-mothers-day.jpg" width="230"><br>Mother's Day message | | |

### Twins

| | | |
|:-:|:-:|:-:|
| <img src="docs/screenshots/37-twins-new-baby.jpg" width="230"><br>Add another baby | <img src="docs/screenshots/38-twins.jpg" width="230"><br>Switch baby (green dot: feeding now) | <img src="docs/screenshots/39-twins-feeding.jpg" width="230"><br>Leo feeding with his own theme |

### Landscape and tablet

| | |
|:-:|:-:|
| <img src="docs/screenshots/40-landscape.jpg" width="420"><br>Phone in landscape (two columns) | <img src="docs/screenshots/41-tablet.jpg" width="340"><br>Tablet / desktop (single centered column) |

## Features

**Feeds, diapers, mood, and sleep**
- **Feeding timer & background navigation:** the big timer and milk level count the whole feed
  (never reset when swapping sides); the outer ring counts up to the next swap. Navigate freely across
  every screen while feeding — a live background badge and resume bar stay accessible, and the full
  Home screen remains visible. Hearts rise every minute and on each swap. At the end, a "Great feed!"
  summary offers the burp button.
- **Reminders & reliable feed alerts:** swap and feed alerts with sound (optionally silent at night)
  and Web Push notifications while the app is closed. Alert and snooze state persist across reloads,
  wait for sync on resume before firing, account for bottles and breastfeeds alike, and auto-close
  when a feed starts, a bottle is logged, or a newer entry arrives via sync.
- **Log (5 tabs):** **Feeds/Bottles**, **Diapers**, **Mood**, **Sleep**, and **Vitamin D (`☀️ D`)**,
  with a small extra gap between different calendar days on every list.
  - **Feeds/Bottles:** separated summary for **breastfeeds** (count, total time, 7-day left/right
    balance bar) and **bottles** (count, total ml, and `Vit. D` badge when Vitamin D was included),
    plus quick buttons to add a feed or bottle.
  - **Diapers:** detailed entries with aligned drop/poop icon columns and clear labels
    (`Amount:`, `Colour:`, `Consistency:`), plus daily totals. Add/edit modals capture pee amount &
    colour and poop colour, consistency, amount, and notes. White/grey, red, and black (after the
    first 4 days) are highlighted to show the doctor.
  - **Mood:** date, time, optional notes, multi-select tags (colic, reflux / spit-up, crying, gas,
    fussy / restless, fever, and calm / happy), and intensity (`Mild`, `Moderate`, `Intense`). Included
    in the doctor's report, CSV export, and Full History PDFs.
  - **Sleep:** nap list with start, end, and duration (edit, delete, add).
  - **Vitamin D (`☀️ D`):** 7-day status dot strip and timestamped daily log (add, edit, delete),
    automatically synced when checking **Contains Vitamin D** on bottles or when logging from stock.
- **Home:** unified card showing the baby, next feed/bottle countdown, last breast (side and time
  since it ended), and clickable **Vitamin D** status chip (`☀️ D ✓` / `D –`); compact **Left breast**
  and **Right breast** buttons; and a single **+ Add entry** button that opens a sub-window with
  **Breastfeed** (first), **Bottle**, **Pumping**, **Diaper**, **Mood**, **Sleep**, and **Vitamin D**.
  Tap the baby for varied giggles (Web Audio), speech-bubble laughs, smile, hop, wiggle, hearts, stars,
  or bubbles; Home animations clear immediately when switching screens and show a pulsing live badge
  when a feed runs in the background. The sky changes through the day (sun and stretching in the
  morning, clouds in the afternoon, moon/stars and a sleep cap at night).
- **Night mode** (Settings): *Off*, *Scheduled* (custom start/end hours), or *Always*.
- **Sleeping screen:** with "Clock on the sleeping screen" enabled, displays the time when dimmed —
  white with a cloud by day, purple with a moon at night.

- **For mum, dad, and special moments**
  - **Dad annual daily messages (`dad_messages`, default ON):** shows **both** Mum and Dad daily
    cards on Home every day (with **Father's Day** included by country) and can be toggled in
    **Settings → General**.
  - **Single male parenting mode (`dad_only`, asked on first setup & reversible anytime):** hides
    breastfeeding and pumping across Home, Log, Extras, Statistics, and the Doctor's Report,
    switches welcome/daily/festive messages to Dad, and preserves all records so turning it off
    reverts cleanly back to Mum.
- **Daily message** on Home below the tips ("For you, mum"): a caring note and small tip, unique for
  every day of the year (365 or 366).
- Before birth (future birth date), shows a **mum-to-be** message with a countdown and pulsing heart;
  after birth, a welcome message greets mum once per account and birth date per phone (and again when
  completing the wizard).
- **Monthly birthdays & birthdays:** party hat, bunting, confetti, an alert, and a 9:00 notification.
- **Festive days:** Christmas, New Year, Carnival, Easter, Mother's Day (by country), Valentine's Day,
  and Halloween.
- **Medals (62 across 11 categories):** accessible directly from **Extras** — progress bar,
  category-tinted ribbons, numeric progress on locked medals, and tappable messages covering days
  together, breastfeeds, **Vitamin D**, diapers, naps/sleep, bottles, pumping, diary moments, growth
  checks, mood entries, and game levels cleared.

**Extras**
- **Games (5 games × 12 levels = 60 levels, 180 stars):** tap **Games** in Extras to play
  **Catch the Milk** (escalating speed + wind sway), **Baby Memory** (up to 15 pairs / 30 cards with
  countdown timers on levels 7–12), **Bubble Giggles** (up to 4 targets, shrinking fast bubbles,
  rainbow bonuses), **Teddy Slingshot** (Angry-Birds-style drag-to-aim physics with supersampled
  HiDPI custom vector plushies, crisp outlined quilted/beveled/tufted blocks, toppling towers, ghost
  trail, shockwave ring, duck afterimages, wind ribbons & moving shields, plus `Space`/`P`/`R`
  shortcuts), and **Super Baby Hop** (Super-Mario-style supersampled HiDPI parallax platformer with
  crisp vector stars/items, `?` surprise milk blocks, Vitamin D shield, coiled crib springs, moving
  cloud platforms, grumpy clouds, toy spikes, finish castle & rainbow flag, coyote time, jump buffer,
  variable jump height, unified thumb-slide **multi-touch** D-pad + jump on phones, and button-free
  **`Space` + Arrow** keyboard controls on PC). Every game includes 1–3★ ratings, pause, Web Audio
  SFX, encouraging messages, and synced progress — verified solvable across all 60 levels.
- **Medals (62 across 11 categories):** dedicated **Medals** button in Extras (moved out of Statistics)
  with progress bar, category-tinted ribbons, numeric progress on locked medals, and tappable messages.
- **Lullaby** (4 songs; floating notes, ‹ › arrows) and **Night light** (colour, brightness, rotating
  star projector).
- **Sleep sounds:** white noise, rain, ocean waves, heartbeat, and shush with timer (15, 30, 60 min,
  or continuous), synthesized on the phone via Web Audio.
- **Bottles, pumping, and milk stock:** breast milk or formula bottles with an optional **Contains
  Vitamin D** checkbox (counted for the next feed and synced with daily Vitamin D), pumping sessions
  with **date & time pickers** and tappable row editing, and fridge (4 days) / freezer (6 months)
  stock with **expiry warnings** (configurable from **1 week down to 1 day** before expiry). Tapping
  **Use** on frozen milk opens a **24h max thawing alert** (*Thaw now (24h)* moves it to the top of
  stock with a live countdown, alerting in the last 3h and prompting to discard past 24h), and logging
  any bottle from stock asks whether it **Contains Vitamin D**.
- **Growth:** weight, length, and head circumference with WHO percentile curves (0–12 months) for
  guidance.
- **Statistics (4 tabs):** feeds per day, averages, left/right balance, sleep, diapers, bottles, and
  pumping over 7, 14, or 30 days.
- **Reminders & vaccines:** daily **Vitamin D** log with date & time (logging it early suppresses
  that day's alert; otherwise reminders repeat every hour in-app and via Web Push until logged),
  **bath reminder** (frequency, preferred hour respecting 24H/AM-PM, *Bath given today* & *Undo*),
  diaper check timer, **stored milk expiry** settings (freezer up to 1 week, fridge up to 2 days), and
  vaccination schedule up to 5 years by country (Portugal, Brazil, Spain, France, Germany, Italy,
  UK/NHS, US/CDC, or WHO).
- **Diary:** milestones with photos stored at original quality on the server (up to 20 MB in
  `files/<account-id>/`) plus a small `.thumb.jpg` copy for fast scrolling and offline viewing.
- **Report for the doctor:** 7, 14, or 30 days (never before birth) with summary (including left/right
  breastfeeding balance), **10-column day-by-day table** (no separate Left/Right columns; includes
  poop colour, mood, and Vitamin D), and detailed tables for **feeds/bottles** (with left/right
  minutes), **diapers**, **mood & symptoms**, and **Vitamin D** — download directly as a
  **single-page A4 PDF** (`PDF` button), print on one A4 page, or export as CSV, with localized
  filenames matching the selected language.
- **Care Plus (health, solids, routine & visits):**
  - **Temperature & Fever / Medications (`js/care-plus.js`):** °C/°F readings with inline SVG chart,
    dashed `38.0 °C` (`100.4 °F`) fever line & alert banner, plus medication/drop logs with dose,
    minimum interval (`4h–24h`), and live next-dose countdowns — all included in the Doctor's Report
    (HTML, single-page A4 PDF, CSV).
  - **Solids & allergens:** quick complementary food logging (purée, soup, porridge, BLW, finger
    food), reaction tracking, 9 common allergen badges, and allergic reaction warnings.
  - **24h visual routine timeline:** 7 days side by side (00h–24h, respecting 24H/AM-PM) showing
    sleep blocks, breastfeeds, bottles, and diapers with interactive filters and day summaries.
  - **Sleep wake windows & remote live nap:** age-aware wake window card with progress bar in
    Log → Sleep, plus cross-device active nap banner with remote **Wake up** control.
  - **Paediatrician visits & questions:** upcoming appointment countdown, interactive questions
    checklist, and direct **Doctor's Report (A4 PDF)** shortcut.
- **Realtime sync, backups, night OLED & tooling:**
  - **Lightweight live sync:** `/api/live`, `ETag` / `If-None-Match` (`304 Not Modified`), and
    Server-Sent Events (`/api/events`) in both Python and Node servers for near-instant cross-device
    `live_feed` and `nap` updates with fallback to 5s polling.
  - **Media Session & silent persistent feed notification:** lock-screen/notification controls for
    active breastfeeds (`play`/`pause`/`swap`).
  - **One-tap JSON backup & restore:** full export and merge/replace import from Settings → General.
  - **Log search & date filter**, **weekly comparison deltas** + **L/R tooltips** in Statistics,
    **pure black OLED night (`#000000`)**, **one-hand quick row**, **`scripts/deploy_adb.ps1`**,
    and unified Chrome CDP regression suite **`python tools/test_all.py`**.
- **Full history report:** ZIP (named according to the selected language) containing a complete main
  PDF (since-birth summary covering feeds, burps, left/right % & minutes, breast vs. formula bottles,
  pumping & current stock, sleep stats, diapers, pee/poop colours, mood & symptoms, Vitamin D,
  vaccines, diary/photos, and medals; month-by-month table with `Vit. D`; WHO growth curve; vaccines;
  stock; mood highlights; and diary with photos), one detailed PDF per month of life (10-column
  day-by-day table, every feed, bottle, nap start–end, detailed diaper, mood entry, Vitamin D log,
  pumping session, growth measurement, vaccine done, and diary moment — wrapped tables with no
  truncation), and all diary photos as JPEGs.

**Settings (tabbed):** All, Babies, Feeding (interval, optional **calculate time by amount fed** with
configurable **amount per meal**, swap timer, & notifications), Sound, Screen (keep on, sleep
timer, bedside clock, brightness, colours, fullscreen), Night, and General (language, country,
**24H / AM-PM time format** enforced everywhere via the simplified up/down arrow & scroll-wheel time
picker, voice recognition, call by name, account, start over). **Dates are always DD/MM/YYYY.**

**Setup wizard:** language → welcome → country → boy or girl → name → birth date → add another baby? →
sound alerts. The sign-in screen starts in English until another language is chosen.

**Voice commands** (microphone button on Home, Feeding, and floating over other screens; HTTPS
required for browser mic): feeds ("left", "right", "swap", "pause", "resume", "finish"), baby ("wet",
"dirty", "water", "nap", "woke"), sounds ("lullaby", "next song", "white noise", "stop song", "night
light", "light off"), navigation ("home", "log", "extras", "settings", "stats", "growth", "milk",
"reminders", "diary", "report", "full history"), and window buttons ("burp", "close", "save", "ok").
Supports on-device Vosk packs, browser language packs, keyboard dictation, or online speech, plus
optional **call by name** (wake by saying the baby's name).

**Twins & multiple babies:** add as many babies as you need during onboarding or in Settings → Babies.
Each baby keeps its own logs, timer, and reminders; a green dot marks any baby currently feeding.

## Serve on your network at http://babycare.local

### Windows 10/11

1. Install Python 3 (from python.org, check "Add to PATH").
2. Double-click `scripts\windows\start-babycare.bat` (run with `-Firewall` once as admin if needed).
3. On your phone (same Wi-Fi): **http://babycare.local** (falls back to port `8080` if port `80` is busy).

### Raspberry Pi 400 (Raspberry Pi OS)

Copy this folder to the Pi and run:

```bash
sudo bash scripts/rpi/babycare-rpi.sh install
```

Starts automatically on boot. Other commands: `update`, `status`, `uninstall`, `duckdns`, and `run`.
Custom name/port: `sudo BABYCARE_NAME=baby BABYCARE_PORT=8080 bash scripts/rpi/babycare-rpi.sh install`.

### If `babycare.local` does not resolve

- The launcher also prints the LAN IP (e.g. `http://192.168.1.50`), which works on every phone.
- Android resolves `.local` names on Android 12+; iOS always resolves them.
- Guest Wi-Fi networks with client isolation block mDNS.

## Account: sync across every phone

On HTTP(S), the app opens with a sign-in screen: tap **Create account** once, then sign in with the
same account on every phone. (Servers started with `--no-accounts` open directly without sign-in.)

- Feeds, naps, diapers, mood, bottles, pumping, growth, diary, reminders, and baby details sync across
  every device (immediately on change, every 20 s, and when returning to the app).
- **All settings sync with the account** (language, time format, colours, sounds, intervals, screen,
  night mode…).
- **Forgotten password:** account creation displays a one-time recovery code (`XXXX-XXXX-XXXX`). Use
  it under **Forgot your password?** on the sign-in screen, or generate a new one under Settings →
  Recovery code → New.
- An active feed timer stays on the phone that started it and syncs once finished.
- Accounts live on the server in `data\` (Windows) or `/var/lib/babycare` (Pi), with diary photos in
  `files/`. Back up that folder.

## Offline mode

- On HTTPS (or Home Screen app), a service worker caches the app itself so it opens even when the
  server is unreachable.
- While offline, a slim top bar shows **"Offline · N to send"**; tap it to retry.
- When back online, changes merge per record and per setting (newest timestamp wins) and a toast
  confirms everything was sent.
- Accounts that previously signed in on a secure page can also sign in offline via an encrypted local
  vault (PBKDF2-SHA256 + AES-GCM; never stores the plain password).

## Keeping the screen on (HTTPS)

The screen stays on during active feeds, with **Settings → Keep the screen on**, or while **Screen
sleeps after** waits to show the app's own dimmed screen / bedside clock.

For reliable Wake Lock, service workers, offline mode, microphone access, and push notifications,
serve over **HTTPS**. Each phone trusts the local CA once (`http://babycare.local/ca.crt`), or you
can use DuckDNS + Let's Encrypt below with zero certificate steps on phones.

## HTTPS without installing certificates (DuckDNS + Let's Encrypt)

1. Create a free subdomain on [duckdns.org](https://www.duckdns.org) (e.g. `babycare-smith`) and copy
   your **token**.
2. Configure it once on the server (stored in `acme/config.json`):
   - **Windows:** `scripts\windows\start-babycare.bat -DuckDns babycare-smith -DuckDnsToken <token> -AcceptLetsEncryptTerms`
   - **Pi:** `sudo bash scripts/rpi/babycare-rpi.sh update` then `sudo bash scripts/rpi/babycare-rpi.sh duckdns babycare-smith <token>`
3. Open **`https://babycare-smith.duckdns.org`** (or `:8443` if port `443` is busy). Renews
   automatically 30 days before expiry; disable with `--duckdns-off`.

## Notifications (closed app or locked screen)

Turn on **Settings → Notifications** on an HTTPS page (on iPhone, iOS 16.4+, from the Home Screen app)
to receive Web Push alerts for breast swaps, next feeds, monthly birthdays, festive days, vitamin D,
bath time, diaper checks, stored milk expiry / 24h thawed milk warnings, and vaccines. Respects
**Silent alerts at night**. Requires the Python server with `cryptography` and internet access on the
server (disable with `--no-push`).

## Fullscreen and Home Screen app

- **Android (Chrome):** open the app over **HTTPS** (DuckDNS + Let's Encrypt, or a trusted local
  CA) and tap **⋮ → Install app** (or **Settings → Screen → Install app** when offered). Chrome
  requires a trusted HTTPS page plus the real `manifest.json` and PNG icons to install a true
  standalone app instead of a shortcut. You can also toggle **Settings → Always fullscreen**.
- **iPad:** toggle **Settings → Always fullscreen** to enter fullscreen on tap.
- **iPhone:** iOS does not allow page fullscreen in browsers; add the app to the **Home Screen**
  (Share → *Add to Home Screen*) to run it without browser bars.

## README screenshots

Screenshots live in `docs/screenshots/` and are generated with headless Chrome against a temporary
demo server (never point it at your real `data\` folder):

```bash
python server/babycare_server.py --port 8080 --no-mdns --https-port 0 --data "$TEMP/bc-shots"
python tools/readme_screenshots.py docs/screenshots
```
