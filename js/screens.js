'use strict';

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

// The "last breast" card (or "last bottle" in single-dad mode)
function homeLastPaint(refs, epoch) {
  if (isDadOnly()) {
    const bottle = more.bottles && more.bottles[0] ? more.bottles[0] : null;

    refs.lastBreasts.box.hidden = true;
    if (!bottle) {
      refs.lastTitle.textContent = T('No bottles yet', 'Ainda sem biberões', 'Aún sin biberones', 'Pas encore de biberon', 'Noch kein Fläschchen', 'Ancora nessun biberon');
      refs.lastSide.textContent = '';
      refs.lastSide.hidden = true;
      refs.ago.textContent = T('Tap + Add bottle below to start', 'Toca em + Adicionar biberão para começar', 'Toca + Añadir biberón para empezar', 'Touchez + Ajouter un biberon', 'Tippe unten auf + Fläschchen', 'Tocca + Aggiungi biberon');
      return;
    }
    const ago = clockFormatDuration(Math.max(0, epoch - bottle.start));

    refs.lastTitle.textContent = T('Last bottle', 'Último biberão', 'Último biberón', 'Dernier biberon', 'Letztes Fläschchen', 'Ultimo biberon');
    refs.lastSide.hidden = false;
    refs.lastSide.textContent = `${bottle.ml} ml`;
    refs.ago.textContent = T(`${ago} ago`, `há ${ago}`, `hace ${ago}`, `il y a ${ago}`, `vor ${ago}`, `${ago} fa`);
    return;
  }
  refs.lastBreasts.box.hidden = false;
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

  const localFeed = feedActive();
  const remoteFeed = !localFeed ? feedRemoteLive() : null;

  if (!localFeed && recomputeLastFeed()) {
    storeSaveState();
  }
  if (localFeed) {
    const swapS = Math.max(1, config.swap_min * 60);

    refs.nextLabel.textContent = feedPaused()
      ? T('Feeding paused', 'Mamada em pausa', 'Toma en pausa', 'Tétée en pause', 'Stillen pausiert', 'Poppata in pausa')
      : `${T('Feeding now', 'A mamar agora', 'Mamando ahora', 'Tétée en cours', 'Stillt gerade', 'Poppata in corso')} · ${sideName(feedCurrentSide())}`;
    refs.nextValue.className = 'title next-value';
    refs.nextValue.textContent = formatMmSs(feedTotalSeconds());
    refs.ring.set(Math.floor((Math.min(feedSideStintSeconds(), swapS) * 1000) / swapS));
    mood = MOOD_HAPPY;
  } else if (remoteFeed !== null) {
    const swapS = Math.max(1, config.swap_min * 60);

    refs.nextLabel.textContent = remoteFeed.paused
      ? T('Feeding paused (other device)', 'Mamada em pausa (outro telemóvel)', 'Toma en pausa (otro móvil)', 'Tétée en pause (autre appareil)', 'Stillen pausiert (anderes Gerät)', 'Poppata in pausa (altro dispositivo)')
      : `${T('Feeding (other device)', 'A mamar (outro telemóvel)', 'Mamando (otro móvil)', 'Tétée (autre appareil)', 'Stillt (anderes Gerät)', 'Poppata (altro dispositivo)')} · ${sideName(remoteFeed.side)}`;
    refs.nextValue.className = 'title next-value center';
    refs.nextValue.textContent = feedRemoteElapsedText(remoteFeed);
    refs.ring.set(Math.floor((Math.min(remoteFeed.stint, swapS) * 1000) / swapS));
    mood = MOOD_HAPPY;
  } else if (state.last_feed_end === 0) {
    refs.nextLabel.textContent = isDadOnly()
      ? T('First bottle', 'Primeiro biberão', 'Primer biberón', 'Premier biberon', 'Erstes Fläschchen', 'Primo biberon')
      : T('First feed / bottle', 'Primeira mamada/biberão', 'Primera toma / biberón', 'Première tétée / biberon', 'Erstes Stillen / Fläschchen', 'Prima poppata / biberon');
    refs.nextValue.className = 'body next-value';
    refs.nextValue.textContent = T('whenever you like', 'quando quiser', 'cuando quieras', 'quand vous voulez', 'wann du willst', 'quando vuoi');
    refs.ring.set(0);
  } else {
    const remaining = feedSecondsToNext();
    const interval = feedIntervalSeconds();

    if (remaining > 0) {
      refs.nextLabel.textContent = isDadOnly()
        ? T('Next bottle in', 'Próximo biberão em', 'Próximo biberón en', 'Prochain biberon dans', 'Nächstes Fläschchen in', 'Prossimo biberon tra')
        : T('Next feed or bottle in', 'Próxima mamada ou biberão em', 'Próxima toma o biberón en', 'Prochaine tétée ou biberon dans', 'Nächstes Stillen oder Fläschchen in', 'Prossima poppata o biberon tra');
      refs.nextValue.className = 'title next-value';
      refs.nextValue.textContent = clockFormatDuration(remaining);
      refs.ring.set(Math.floor(((interval - Math.min(remaining, interval)) * 1000) / interval));
    } else {
      const overdue = Math.max(0, -remaining);

      if (overdue >= 60) {
        const passed = clockFormatDuration(overdue);

        refs.nextLabel.textContent = T('Milk time passed', 'Passou da hora do leite', 'Pasó la hora de la leche', 'Heure du lait dépassée', 'Milchzeit überschritten', 'Ora del latte superata');
        refs.nextValue.className = 'title next-value overdue center';
        refs.nextValue.textContent = T(`${passed} ago`, `há ${passed}`, `hace ${passed}`, `depuis ${passed}`, `seit ${passed}`, `da ${passed}`);
      } else {
        refs.nextLabel.textContent = T('Ready to feed', 'Pode mamar', 'Puede mamar', 'Peut téter', 'Kann gestillt werden', 'Può poppare');
        refs.nextValue.className = 'body next-value center';
        refs.nextValue.textContent = T('any time now', 'a qualquer momento', 'en cualquier momento', 'à tout moment', 'jederzeit', 'in qualsiasi momento');
      }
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
  if (refs.ringCard) {
    const activeFeed = localFeed || remoteFeed !== null;
    const pausedFeed = localFeed ? feedPaused() : (remoteFeed !== null && remoteFeed.paused);

    refs.ringCard.classList.toggle('feeding-bg', activeFeed);
    refs.ringCard.classList.toggle('feeding-paused', pausedFeed);
    if (refs.feedBadge) {
      refs.feedBadge.hidden = !activeFeed;
      refs.feedBadge.textContent = pausedFeed ? '⏸' : '💗';
    }
    if (activeFeed && !pausedFeed && homeTickCount % 4 === 1) {
      heartShower(refs.ringBox, 3);
    }
  }
  if (refs.sideBtns) {
    for (const btn of refs.sideBtns) {
      btn.classList.toggle('is-remote-blocked', remoteFeed !== null);
      btn.setAttribute('aria-disabled', remoteFeed !== null ? 'true' : 'false');
    }
  }
  if (refs.mood !== mood) {
    refs.mascot.setMood(mood);
    refs.mood = mood;
  }

  homeLastPaint(refs, epoch);

  const today = appToday();
  const napNow = state.nap_start !== 0 && epoch > state.nap_start ? epoch - state.nap_start : 0;

  if (refs.napBanner) {
    if (state.nap_start !== 0) {
      const napRemote = Boolean(state.nap_device && state.nap_device !== feedDeviceId());

      refs.napBanner.hidden = false;
      refs.napTitle.textContent = napRemote
        ? T('Sleeping now (other device)', 'A dormir (outro telemóvel)', 'Durmiendo (otro móvil)', 'Dort (autre appareil)', 'Schläft (anderes Gerät)', 'Dorme (altro dispositivo)')
        : T('Sleeping now', 'A dormir agora', 'Durmiendo ahora', 'Dort en ce moment', 'Schläft gerade', 'Dorme adesso');
      refs.napTime.textContent = clockFormatDuration(napNow);
    } else {
      refs.napBanner.hidden = true;
    }
  }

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
    // Past midnight or parenting mode changed: refresh daily card title & text
    if (refs.daily && homeTickCount % 30 === 0) {
      const dm = dailyMessageFor();
      const dailyTitle = refs.daily.parentNode ? refs.daily.parentNode.querySelector('.home-daily-title') : null;

      if (dailyTitle && dailyTitle.textContent !== dm.title) {
        dailyTitle.textContent = dm.title;
      }
      if (refs.daily.textContent !== dm.text) {
        refs.daily.textContent = dm.text;
      }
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

const BABY_GIGGLES = [
  ['hehe~', 'giggle!', 'hee-hee!', 'haha~', 'goo-goo!', 'teehee!'],
  ['hihi~', 'ahaha!', 'eh eh~', 'ihihi!', 'gugu~', 'haha!'],
  ['jiji~', '¡ahaha!', 'eh eh~', '¡je-je!', 'gugu~', '¡jaja!'],
  ['hihi~', 'ahaha !', 'hi hi~', 'ihihi !', 'areuh~', 'haha !'],
  ['hihi~', 'hahaha!', 'kicher~', 'ihihi!', 'gugu~', 'hihi!'],
  ['hihi~', 'ahaha!', 'eh eh~', 'ihihi!', 'gugu~', 'ahah!'],
];

function babyTapCb() {
  const refs = homeRefs;

  if (refs === null || !refs.center.isConnected) {
    return;
  }
  audioUnlock();
  babyGiggleSound(babyTaps % 5);
  babySmileUntil = Date.now() + BABY_SMILE_MS;
  refs.mascot.setMood(MOOD_HAPPY);
  refs.mood = MOOD_HAPPY;

  // Cycle through 3 playful animations and restart cleanly even on rapid taps
  const anims = ['squish', 'wiggle-joy', 'hop-joy'];
  const animClass = anims[babyTaps % anims.length];

  refs.center.classList.remove('squish', 'wiggle-joy', 'hop-joy');
  void refs.center.offsetWidth;
  refs.center.classList.add(animClass);

  // Cute floating giggle bubble above the baby
  const words = TL(...BABY_GIGGLES);
  const bubble = add(refs.mascot.box, el('span', 'baby-giggle', words[babyTaps % words.length]));
  const offset = ((babyTaps % 3) - 1) * 18;

  bubble.style.left = `calc(50% + ${offset}px)`;
  setTimeout(function () {
    bubble.remove();
  }, 1100);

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

function homeSideButton(parent, side, suggested, delayMs, hintOverride) {
  const node = pop(button(parent, (suggested ? 'primary' : 'soft') + ' side', undefined, homeStartCb(side)), delayMs);
  const labelText = side === SIDE_LEFT
    ? T('Left breast', 'Mama esquerda', 'Pecho izquierdo', 'Sein gauche', 'Linke Brust', 'Seno sinistro')
    : T('Right breast', 'Mama direita', 'Pecho derecho', 'Sein droit', 'Rechte Brust', 'Seno destro');

  add(node, el('span', 'body', labelText));
  if (hintOverride) {
    add(node, el('span', 'hint', hintOverride));
  } else if (suggested) {
    add(node, el('span', 'hint', T('suggested', 'sugerida', 'sugerido', 'suggéré', 'empfohlen', 'consigliato')));
  }
  return node;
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

  refs.ringCard = ringCard;
  refs.ring = makeRing(8);
  ringBox.insertBefore(refs.ring.wrap, center);
  refs.feedBadge = add(ringBox, el('span', 'home-feed-badge', '💗'));
  refs.feedBadge.hidden = true;
  refs.mascot = mascot(center, MOOD_NORMAL);
  refs.center = center;
  refs.ringBox = ringBox;
  center.classList.add('baby-tap');
  center.setAttribute('role', 'button');
  center.setAttribute('aria-label', T('Tickle the baby', 'Fazer cócegas ao bebé', 'Hacer cosquillas al bebé', 'Chatouiller bébé', 'Baby kitzeln', 'Fare il solletico al bebè'));
  center.addEventListener('click', babyTapCb);
  center.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  refs.nextLabel = label(ringCard, 'small muted center', '');
  refs.nextValue = label(ringCard, 'title next-value center', '');

  const last = add(ringCard, el('div', 'home-last'));

  refs.lastBreasts = breasts(last, 'mini', null);
  refs.lastTitle = label(last, 'small muted', '');
  refs.lastSide = label(last, 'body', '');
  refs.ago = label(last, 'small muted last-ago', '');

  const napBanner = add(root, el('div', 'home-nap-banner'));
  const napInfo = add(napBanner, el('div', 'home-nap-info'));

  refs.napBanner = napBanner;
  refs.napTitle = label(napInfo, 'small muted', '');
  refs.napTime = label(napInfo, 'body', '');
  button(napBanner, 'primary small-chip-btn', T('Wake up', 'Acordar', 'Despertar', 'Réveiller', 'Aufwachen', 'Svegliato'), function () {
    clickSound();
    appNapToggle();
    refresh();
  });
  napBanner.hidden = state.nap_start === 0;

  const sides = add(root, el('div', 'home-sides' + (isDadOnly() ? ' dad-only' : '')));
  const feedingNow = feedActive();
  const activeSide = feedCurrentSide();
  const suggested = feedingNow ? activeSide : feedSuggestedSide();
  const hintResume = T('resume', 'retomar', 'reanudar', 'reprendre', 'weiter', 'riprendi');
  const hintSwitch = T('switch', 'trocar', 'cambiar', 'changer', 'wechseln', 'cambia');

  if (isDadOnly()) {
    refs.sideBtns = [];
    const bottlePrimary = pop(buttonIcon(sides, 'primary home-action-btn home-bottle-btn', 'bottle', T('Add bottle', 'Adicionar biberão', 'Añadir biberón', 'Ajouter un biberon', 'Fläschchen eintragen', 'Aggiungi biberon'), homeBottleCb), 80);

    bottlePrimary.classList.add('body');
  } else {
    refs.sideBtns = [
      homeSideButton(sides, SIDE_LEFT, suggested === SIDE_LEFT, 80, feedingNow ? (activeSide === SIDE_LEFT ? hintResume : hintSwitch) : ''),
      homeSideButton(sides, SIDE_RIGHT, suggested === SIDE_RIGHT, 120, feedingNow ? (activeSide === SIDE_RIGHT ? hintResume : hintSwitch) : ''),
    ];
  }

  // Quick-add sub-window: bottle, pumping, diaper, mood and sleep
  const addLogButton = pop(buttonIcon(sides, 'soft home-action-btn', 'plus', T(`Add entry`, `Adicionar registo`, `Añadir registro`, `Ajouter un suivi`, `Eintrag hinzufügen`, `Aggiungi registro`), homeAddLogCb), 160);

  addLogButton.classList.add('body');

  if (config.one_hand !== 0) {
    const qRow = add(root, el('div', 'home-quick-row'));

    buttonIcon(qRow, 'soft home-quick-btn', 'diaper', T('Diaper', 'Fralda', 'Pañal', 'Couche', 'Windel', 'Pannolino'), homeDiaperCb);
    buttonIcon(qRow, 'soft home-quick-btn', 'bottle', T('Bottle', 'Biberão', 'Biberón', 'Biberon', 'Fläschchen', 'Biberon'), homeBottleCb);
    buttonIcon(qRow, 'soft home-quick-btn', 'moon', state.nap_start !== 0 ? T('Wake up', 'Acordar', 'Despertar', 'Réveiller', 'Wach', 'Sveglio') : T('Nap', 'Sesta', 'Siesta', 'Sieste', 'Schlaf', 'Nanna'), function () {
      clickSound();
      appNapToggle();
      refresh();
    });
  }

  const chips = add(root, el('div', 'chips'));
  const feeds = homeChip(chips);

  feeds.hidden = isDadOnly();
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
  loadScreen(root, 0);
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

// Discreet floating tooltip shown when tapping a bar or point in any chart
let chartTipActive = null;
let chartTipTimer = null;

function chartTipClear() {
  clearTimeout(chartTipTimer);
  chartTipTimer = null;
  if (chartTipActive) {
    chartTipActive.tip.classList.remove('on');
    if (chartTipActive.clear) {
      chartTipActive.clear();
    }
    chartTipActive = null;
  }
}

document.addEventListener('click', function (event) {
  if (chartTipActive && (!event.target || !chartTipActive.wrap.contains(event.target))) {
    chartTipClear();
  }
});

function chartTipShow(wrap, key, pctX, pctY, text, clearCb) {
  if (chartTipActive && chartTipActive.wrap === wrap && chartTipActive.key === key) {
    chartTipClear();
    return false;
  }
  chartTipClear();
  let tip = wrap.querySelector('.chart-tip');

  if (!tip) {
    tip = add(wrap, el('div', 'chart-tip'));
  }
  tip.textContent = text;
  tip.style.left = `${Math.max(15, Math.min(85, pctX)).toFixed(1)}%`;
  tip.style.top = `${Math.max(14, Math.min(82, pctY)).toFixed(1)}%`;
  tip.classList.add('on');
  chartTipActive = { wrap: wrap, tip: tip, key: key, clear: clearCb || null };
  chartTipTimer = setTimeout(chartTipClear, 3200);
  return true;
}

// Seven bars, today's on the right in the theme colour
function chart(parent, series) {
  const today = todayNumber();
  const values = [];
  const wrap = add(parent, el('div', 'chart-wrap-mini'));
  const box = add(wrap, el('div', 'chart'));

  for (let age = WEEK_DAYS - 1; age >= 0; age--) {
    values.push({ day: today - age, value: appSeriesValue(series, today - age) });
  }

  const peak = Math.max(1, ...values.map(function (entry) {
    return entry.value;
  }));

  values.forEach(function (entry, i) {
    const bar = add(box, el('i'));

    bar.style.height = Math.max(5, Math.floor((entry.value * CHART_HEIGHT) / peak)) + 'px';
    bar.addEventListener('click', function (event) {
      event.stopPropagation();
      const date = new Date(entry.day * 86400000 + 12 * 3600000);
      const dayLabel = clockWeekdayName((date.getUTCDay() + 6) % 7).slice(0, 3);
      const valText = series === SERIES_SLEEP
        ? (entry.value > 0 ? clockFormatDuration(entry.value * 60) : '0 min')
        : String(entry.value);
      const pctX = ((i + 0.5) / values.length) * 100;
      const shown = chartTipShow(wrap, i, pctX, 8, `${dayLabel} · ${valText}`, function () {
        bar.classList.remove('active');
      });

      if (shown) {
        bar.classList.add('active');
      }
    });
  });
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
    if (edit.dateInput && edit.timeInput) {
      const start = parseLocalDateTime(edit.dateInput.value, edit.timeInput.value);

      if (start === null) {
        if (edit.errorLabel) {
          edit.errorLabel.textContent = T(`Choose a date and a time.`, `Escolhe a data e a hora.`, `Elige la fecha y la hora.`, `Choisissez la date et l'heure.`, `Wähle Datum und Uhrzeit.`, `Scegli data e ora.`);
        }
        return;
      }
      if (start > clockNow()) {
        if (edit.errorLabel) {
          edit.errorLabel.textContent = T(`The time cannot be in the future.`, `A hora não pode ser no futuro.`, `La hora no puede estar en el futuro.`, `L'heure ne peut pas être dans le futur.`, `Die Uhrzeit darf nicht in der Zukunft liegen.`, `L'ora non può essere nel futuro.`);
        }
        return;
      }
      edit.start = start;
    }
    if (!appLogAdd(edit.start, edit.left, edit.right)) {
      return;
    }
    alertClose();
    happySound();
    refresh();
    if (homeRefs !== null && homeRefs.center.isConnected) {
      heartShower(homeRefs.ringBox, 10);
    }
    toast(T('Feed saved', 'Mamada guardada', 'Toma guardada', 'Tétée enregistrée', 'Stillen gespeichert', 'Poppata salvata'));
    return;
  }
  appLogUpdate(edit.index, edit.left, edit.right);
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
  edit.startLabel = null;
  edit.dateInput = null;
  edit.timeInput = null;
  edit.errorLabel = null;
  if (edit.adding) {
    const today = localDateInputValue(clockNow());
    const grid = add(panel, el('div', 'field-grid'));

    edit.dateInput = inputField(grid, T(`Date`, `Data`, `Fecha`, `Date`, `Datum`, `Data`), 'date', localDateInputValue(edit.start), { max: today, class: 'text-input date-input' });
    edit.timeInput = inputField(grid, T(`Time`, `Hora`, `Hora`, `Heure`, `Uhrzeit`, `Ora`), 'time', localTimeInputValue(edit.start), { class: 'text-input date-input' });
  }
  edit.leftLabel = editStepper(panel, sideName(SIDE_LEFT), 'left');
  edit.rightLabel = editStepper(panel, sideName(SIDE_RIGHT), 'right');
  showEditValues();
  edit.errorLabel = edit.adding ? label(panel, 'small primary-text center', '') : null;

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

  const dadMode = isDadOnly();

  if (!dadMode) {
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
  }

  // Bottles summary
  const bottleGroup = add(box, el('div', 'summary-feed-group' + (dadMode ? '' : ' summary-feed-sep')));
  const bottleLine = add(bottleGroup, el('div', 'summary-feed-line'));

  add(bottleLine, el('span', 'summary-count primary-text', String(today.bottles)));
  add(bottleLine, el('span', 'small muted', today.bottles === 1 ? T(`bottle`, `biberão`, `biberón`, `biberon`, `Fläschchen`, `biberon`) : T(`bottles`, `biberões`, `biberones`, `biberons`, `Fläschchen`, `biberon`)));
  add(bottleLine, el('span', 'small muted', '·'));
  add(bottleLine, el('span', 'small', `${today.bottleMl} ml`));

  chart(summary, SERIES_FEEDS);

  const addRow = add(list, el('div', 'log-add-row'));

  if (!dadMode) {
    add(logRow(addRow, 'add', addRowCb), el('span', 'small', T('+  Add a feed', '+  Adicionar mamada', '+  Añadir toma', '+  Ajouter une tétée', '+  Stillen eintragen', '+  Aggiungi poppata')));
  }
  add(logRow(addRow, 'add', homeBottleCb), el('span', 'small', T('+  Add a bottle', '+  Adicionar biberão', '+  Añadir biberón', '+  Ajouter un biberon', '+  Fläschchen eintragen', '+  Aggiungi biberon')));

  // Breastfeeds and bottles together, newest first (bottles only in single-dad mode)
  const entries = (dadMode ? [] : history.map(function (record, i) {
    return { start: record.start, index: i, bottle: null };
  })).concat(moreList('bottles').map(function (record) {
    return { start: record.start, index: -1, bottle: record };
  })).sort(function (a, b) {
    return b.start - a.start;
  }).slice(0, MAX_ROWS);

  let prevDay = null;

  for (const entry of entries) {
    const entryDay = clockDayNumber(entry.start);
    const searchBlob = entry.bottle !== null
      ? `bottle biberão biberón biberon fläschchen ${entry.bottle.kind === 'formula' ? 'formula fórmula pre artificiale' : 'breast milk leite materno maternel muttermilch'} ${entry.bottle.ml}ml ${entry.bottle.vitd ? 'vit d' : ''} ${entry.bottle.note || ''}`
      : `feed mamada toma tétée stillen poppata ${Math.floor((history[entry.index].left + history[entry.index].right) / 60)}min`;

    if (!logFilterMatch(entryDay, searchBlob)) {
      continue;
    }
    const rowClass = prevDay !== null && entryDay !== prevDay ? 'day-gap' : '';

    prevDay = entryDay;
    if (entry.bottle !== null) {
      const bottle = entry.bottle;
      const rowB = logRow(list, rowClass, function () {
        clickSound();
        bottleHomeEditor(bottle);
      });

      add(rowB, el('span', '', formatWhen(bottle.start)));
      const bottleInfo = add(rowB, el('span', 'muted', `${T('Bottle', 'Biberão', 'Biberón', 'Biberon', 'Fläschchen', 'Biberon')} · ${bottle.kind === 'formula' ? T('Formula', 'Fórmula', 'Fórmula', 'Lait inf.', 'Pre', 'Artificiale') : T('Breast milk', 'Materno', 'Materna', 'Maternel', 'Muttermilch', 'Materno')}`));

      if (bottle.vitd) {
        const badge = add(bottleInfo, el('span', 'bottle-vitd-badge'));

        badge.appendChild(icon('vitd'));
        add(badge, el('span', '', 'Vit. D'));
      }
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
    const napRemote = Boolean(state.nap_device && state.nap_device !== feedDeviceId());

    label(mid, 'small muted', napRemote
      ? T('Sleeping (other device)', 'A dormir (outro telemóvel)', 'Durmiendo (otro móvil)', 'Dort (autre appareil)', 'Schläft (anderes Gerät)', 'Dorme (altro dispositivo)')
      : T('Sleeping now', 'A dormir agora', 'Durmiendo ahora', 'Dort en ce moment', 'Schläft gerade', 'Dorme adesso'));
    napNowLabel = label(mid, 'body', '');
    button(mid, 'soft small-chip-btn', T('Wake up', 'Acordar', 'Despertar', 'Réveiller', 'Aufwachen', 'Svegliato'), function () {
      clickSound();
      appNapToggle();
      refresh();
    });
    floatUp(mid, 'art_zzz', 1, 'nap-zzz').style.cssText = 'position:absolute;left:84px;top:22px';
  } else if (state.last_nap_seconds !== 0) {
    label(mid, 'small muted', T('Last nap', 'Última sesta', 'Última siesta', 'Dernière sieste', 'Letztes Schläfchen', 'Ultima nanna'));
    label(mid, 'body', clockFormatDuration(state.last_nap_seconds));
  }
  chart(summary, SERIES_SLEEP);

  if (state.nap_start === 0 && typeof renderWakeWindowCard === 'function') {
    renderWakeWindowCard(list);
  }
  add(logRow(list, 'add', homeSleepLogCb), el('span', 'small', T('+  Add sleep', '+  Adicionar sono', '+  Añadir sueño', '+  Ajouter un sommeil', '+  Schlaf eintragen', '+  Aggiungi sonno')));

  let prevDay = null;

  for (let i = 0; i < naps.length; i++) {
    const record = naps[i];
    const entryDay = clockDayNumber(record.start);

    if (!logFilterMatch(entryDay, `sleep nap sono sesta siesta sieste schlaf nanna ${clockFormatDuration(record.seconds)}`)) {
      continue;
    }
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
      const searchBlob = `${record.wet ? 'wet xixi pis pipi' : ''} ${record.dirty ? 'dirty coco cocó caca selles stuhl cacca' : ''} ${record.wet ? peeColorName(record.peeColor) : ''} ${record.dirty ? poopColorName(record.poopColor) : ''} ${record.note || ''}`;

      if (!logFilterMatch(entryDay, searchBlob)) {
        continue;
      }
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
    const dayNum = number - age;
    const det = diaperDetailForDay(dayNum);
    const dCounts = diaperCountsForDay(dayNum);

    if (dCounts.wet + dCounts.dirty === 0) {
      continue;
    }
    if (entries.length > 0 && daysShown === 0) {
      label(list, 'small muted log-section-title', T('Daily totals', 'Totais por dia', 'Totales por día', 'Totaux par jour', 'Tagessummen', 'Totali giornalieri'));
    }

    const row = logRow(list, 'day', det.count === 0 ? dayEditCb(dayNum) : null);

    add(row, el('span', '', dayName(dayNum)));
    counter(row, 'art_drop', dCounts.wet);
    const dirty = counter(row, 'art_poop', dCounts.dirty);

    if (dCounts.dirty > 0 && dCounts.poop) {
      const dot = add(dirty, el('span', 'poop-dot' + (poopWarn(dCounts.poop, dayNum) ? ' warn' : '')));

      dot.style.background = poopColor(dCounts.poop).hex;
      dot.title = poopColorName(dCounts.poop);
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

let logSearch = '';
let logDateFilter = '';

function logFilterDayNumber() {
  if (!logDateFilter) {
    return null;
  }
  const m = String(logDateFilter).match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (!m) {
    return null;
  }
  return dayNumberOf(Number(m[1]), Number(m[2]), Number(m[3]));
}

function logFilterMatch(dayNum, text) {
  const fDay = logFilterDayNumber();

  if (fDay !== null && dayNum !== fDay) {
    return false;
  }
  const q = (logSearch || '').trim().toLowerCase();

  if (!q) {
    return true;
  }
  return String(text || '').toLowerCase().indexOf(q) >= 0;
}

function historyShow() {
  const root = screenRoot('log');
  const tabs = add(root, el('div', 'segment log-tabs'));
  const names = [
    isDadOnly()
      ? T(`Bottles`, `Biberões`, `Biberones`, `Biberons`, `Fläschchen`, `Biberon`)
      : T(`Feeds/Bottles`, `Mamadas/Biberões`, `Tomas/Biberones`, `Tétées/Biberons`, `Stillen/Flasche`, `Poppate/Biberon`),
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
  const filterBar = add(root, el('div', 'log-filter-bar'));
  const searchWrap = add(filterBar, el('div', 'log-search-wrap'));

  searchWrap.appendChild(icon('search'));
  const searchIn = add(searchWrap, el('input', 'log-search-input'));

  searchIn.type = 'search';
  searchIn.value = logSearch;
  searchIn.placeholder = T('Search notes, colour, food…', 'Pesquisar notas, cor, tipo…', 'Buscar notas, color…', 'Rechercher…', 'Suchen…', 'Cerca…');
  const dateIn = add(filterBar, el('input', 'log-date-filter'));

  dateIn.type = 'date';
  dateIn.value = logDateFilter;
  dateIn.setAttribute('aria-label', T('Filter by date', 'Filtrar por data', 'Filtrar por fecha', 'Filtrer par date', 'Nach Datum filtern', 'Filtra per data'));
  const clearBtn = button(filterBar, 'soft log-filter-clear', '×', null);

  clearBtn.hidden = !(logSearch || logDateFilter);
  clearBtn.setAttribute('aria-label', T('Clear filters', 'Limpar filtros', 'Limpiar filtros', 'Effacer filtres', 'Filter löschen', 'Cancella filtri'));

  const list = pop(add(root, el('div', 'log-list')), 60);
  const renderListOnly = function () {
    list.textContent = '';
    const tmpSummary = el('div', '');

    if (logTab === TAB_DIAPERS) {
      showDiapers(tmpSummary, list);
    } else if (logTab === TAB_MOOD) {
      showMood(tmpSummary, list);
    } else if (logTab === TAB_SLEEP) {
      showSleep(tmpSummary, list);
    } else if (logTab === TAB_VITD) {
      showVitd(tmpSummary, list);
    } else {
      showFeeds(tmpSummary, list);
    }
    clearBtn.hidden = !(logSearch || logDateFilter);
  };

  searchIn.addEventListener('input', function () {
    logSearch = searchIn.value;
    renderListOnly();
  });
  dateIn.addEventListener('change', function () {
    logDateFilter = dateIn.value;
    renderListOnly();
  });
  clearBtn.addEventListener('click', function () {
    clickSound();
    logSearch = '';
    logDateFilter = '';
    searchIn.value = '';
    dateIn.value = '';
    renderListOnly();
  });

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
      const grp = sec.dataset.group;

      sec.hidden = extrasTab !== 'all' && grp !== extrasTab && !(extrasTab === 'memory' && grp === 'fun');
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
  const trackIds = (isDadOnly() ? [] : ['milk']).concat(['health', 'solids', 'growth', 'timeline', 'visits', 'reminders', 'stats']);
  const memoryIds = ['diary', 'report', 'history'];
  const restIds = PAGE_ORDER.filter(function (id) {
    return trackIds.indexOf(id) < 0 && memoryIds.indexOf(id) < 0 && id !== 'game' && id !== 'medals' && !(isDadOnly() && id === 'milk');
  });

  const trackSec = extrasSection(root, 'track', T('Tracking & health', 'Acompanhamento', 'Seguimiento', 'Suivi et santé', 'Entwicklung & Gesundheit', 'Monitoraggio e salute'));

  sections.push(trackSec);
  extrasPageMenu(trackSec, trackIds, 120);

  // ---- Fun, games & medals section
  const funSec = extrasSection(root, 'fun', T('Fun & medals', 'Diversão e medalhas', 'Diversión y medallas', 'Jeux et médailles', 'Spaß & Medaillen', 'Giochi e medaglie'));

  sections.push(funSec);
  const funMenu = card(funSec, 'extras-menu', 140);
  const gamesBtn = add(funMenu, el('button', 'extras-item'));

  gamesBtn.type = 'button';
  gamesBtn.addEventListener('click', function () {
    clickSound();
    gamesMenuShow();
  });
  image(gamesBtn, 'art_games');

  const gamesText = add(gamesBtn, el('div', 'extras-item-text'));

  add(gamesText, el('span', 'body', T('Games', 'Jogos', 'Juegos', 'Jeux', 'Spiele', 'Giochi')));
  add(gamesText, el('span', 'small muted', typeof gamesMenuSummary === 'function'
    ? gamesMenuSummary()
    : T('5 cute baby games', '5 jogos fofos sobre bebés', '5 juegos tiernos de bebés', '5 jeux mignons sur bébé', '5 süße Baby-Spiele', '5 giochini dolci per bebè')));
  add(gamesBtn, el('span', 'extras-item-arrow', '›'));

  if (PAGES.medals) {
    const medalsBtn = add(funMenu, el('button', 'extras-item'));

    medalsBtn.type = 'button';
    medalsBtn.addEventListener('click', function () {
      openPage('medals');
    });
    image(medalsBtn, pageIcon(PAGES.medals));

    const medalsText = add(medalsBtn, el('div', 'extras-item-text'));

    add(medalsText, el('span', 'body', PAGES.medals.title()));
    add(medalsText, el('span', 'small muted', PAGES.medals.note()));
    add(medalsBtn, el('span', 'extras-item-arrow', '›'));
  }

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

const STAT_TABS = ['feeds', 'milk', 'diapers', 'sleep'];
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
function barChart(parent, days, series, format, tipFormat) {
  const width = 320;
  const height = 150;
  const left = 30;
  const right = 12;
  const bottom = 18;
  const totals = days.map(function (day, i) {
    return series.reduce(function (sum, item) {
      return sum + item.values[i];
    }, 0);
  });
  const top = Math.max(1, ...totals);
  const step = (width - left - right) / days.length;
  const minLabelGap = statPeriod <= 7 ? 24 : 38;
  const labelEvery = Math.max(1, Math.ceil(minLabelGap / step));
  const barWidth = Math.max(3, Math.min(22, step * 0.62));
  const y = function (value) {
    return height - bottom - (value / top) * (height - bottom - 12);
  };
  let svg = `<svg class="stat-chart" viewBox="0 0 ${width} ${height}" aria-hidden="true">`;

  for (const fraction of [0, 0.5, 1]) {
    const value = top * fraction;

    svg += `<line class="grid" x1="${left}" x2="${width - right}" y1="${y(value).toFixed(1)}" y2="${y(value).toFixed(1)}"/>`;
    svg += `<text x="${left - 4}" y="${(y(value) + 3).toFixed(1)}" text-anchor="end">${format(value)}</text>`;
  }
  days.forEach(function (day, i) {
    const colX = left + i * step;
    const x = colX + (step - barWidth) / 2;
    let base = 0;

    svg += `<rect class="chart-bar-hi" data-hi="${i}" x="${colX.toFixed(1)}" y="8" width="${step.toFixed(1)}" height="${(height - bottom - 8).toFixed(1)}" rx="3"/>`;
    for (const item of series) {
      const value = item.values[i];

      if (value > 0) {
        svg += `<rect x="${x.toFixed(1)}" y="${y(base + value).toFixed(1)}" width="${barWidth.toFixed(1)}" height="${(y(base) - y(base + value)).toFixed(1)}" rx="${Math.min(4, barWidth / 2).toFixed(1)}" fill="${item.color}"><animate attributeName="height" from="0" to="${(y(base) - y(base + value)).toFixed(1)}" dur="0.5s"/></rect>`;
      }
      base += value;
    }
    if ((days.length - 1 - i) % labelEvery === 0) {
      svg += `<text class="chart-x-lbl" x="${(x + barWidth / 2).toFixed(1)}" y="${height - 4}" text-anchor="middle">${statDayLabel(day)}</text>`;
    }
    svg += `<rect class="chart-hit" data-idx="${i}" x="${colX.toFixed(1)}" y="6" width="${step.toFixed(1)}" height="${(height - bottom - 6).toFixed(1)}" fill="transparent"/>`;
  });
  svg += '</svg>';

  const wrap = add(parent, el('div', 'chart-wrap'));

  wrap.insertAdjacentHTML('beforeend', svg);
  wrap.querySelectorAll('.chart-hit').forEach(function (hit) {
    hit.addEventListener('click', function (event) {
      event.stopPropagation();
      const i = Number(hit.getAttribute('data-idx'));
      const day = days[i];
      const hi = wrap.querySelector(`.chart-bar-hi[data-hi="${i}"]`);
      let text = '';

      if (tipFormat) {
        text = tipFormat(i, day);
      } else if (series.length === 1) {
        text = `${statDayLabel(day)} · ${format(totals[i])}`;
      } else {
        const parts = series.filter(function (item) {
          return item.values[i] > 0;
        }).map(function (item) {
          return `${item.name} ${format(item.values[i])}`;
        });

        text = `${statDayLabel(day)} · ${parts.length ? parts.join(' · ') : '0'}`;
      }
      const centerX = left + (i + 0.5) * step;
      const topY = Math.max(18, y(totals[i]) - 6);
      const shown = chartTipShow(wrap, i, (centerX / width) * 100, (topY / height) * 100, text, function () {
        if (hi) {
          hi.classList.remove('on');
        }
      });

      if (shown && hi) {
        hi.classList.add('on');
      }
    });
  });
  if (series.length > 1) {
    const legend = add(parent, el('div', 'legend small muted'));

    for (const item of series) {
      const entry = add(legend, el('span', ''));

      add(entry, el('i', '')).style.background = item.color;
      entry.appendChild(document.createTextNode(item.name));
    }
  }
}

function statBox(grid, title, value, delta) {
  const box = add(grid, el('div', 'stat'));

  label(box, 'small muted', title);
  label(box, 'large', value);
  if (delta && delta.text) {
    label(box, 'stat-delta ' + (delta.cls || 'flat'), delta.text);
  }
}

function statPrevDays(days) {
  if (!days || days.length === 0) {
    return [];
  }
  const born = babyBornDay();
  const len = days.length;
  const end = days[0] - 1;
  const start = Math.max(born, end - len + 1);

  if (end < born) {
    return [];
  }
  const out = [];

  for (let d = start; d <= end; d++) {
    out.push(d);
  }
  return out;
}

function statDeltaInfo(currAvg, prevAvg, suffix, unitIsDuration) {
  if (prevAvg === null || prevAvg === undefined || !Number.isFinite(prevAvg) || !Number.isFinite(currAvg)) {
    return null;
  }
  const diff = currAvg - prevAvg;

  if (Math.abs(diff) < (unitIsDuration ? 60 : 0.05)) {
    return { text: `= ${T('same', 'igual', 'igual', 'égal', 'gleich', 'uguale')}`, cls: 'flat' };
  }
  const arrow = diff > 0 ? '▲ +' : '▼ −';
  const abs = Math.abs(diff);
  const body = unitIsDuration ? clockFormatDuration(Math.round(abs)) : (suffix === 'ml' ? `${Math.round(abs)} ml` : abs.toFixed(1));

  return { text: `${arrow}${body}${suffix && suffix !== 'ml' ? suffix : ''}`, cls: diff > 0 ? 'up' : 'down' };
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
  const prevDays = statPrevDays(days);
  let prevFeedsPerDay = null;
  let prevTimePerDay = null;

  if (prevDays.length > 0) {
    const pStart = prevDays[0];
    const pEnd = prevDays[prevDays.length - 1];
    const pFeeds = history.filter(function (r) {
      const d = clockDayNumber(r.start);

      return d >= pStart && d <= pEnd;
    });
    const pTotal = pFeeds.reduce(function (s, r) { return s + r.left + r.right; }, 0);

    prevFeedsPerDay = pFeeds.length / prevDays.length;
    prevTimePerDay = pTotal / prevDays.length;
  }
  const leftMin = perDay(days, feeds, function (record) {
    return record.left / 60;
  });
  const rightMin = perDay(days, feeds, function (record) {
    return record.right / 60;
  });
  const lrLabel = function (i) {
    return `${T('L', 'E', 'I', 'G', 'L', 'S')} ${Math.round(leftMin[i])}m · ${T('R', 'D', 'D', 'D', 'R', 'D')} ${Math.round(rightMin[i])}m`;
  };

  statBox(grid, T(`Feeds a day`, `Mamadas por dia`, `Tomas al día`, `Tétées par jour`, `Mahlzeiten pro Tag`, `Poppate al giorno`), (feeds.length / activeDays).toFixed(1), statDeltaInfo(feeds.length / activeDays, prevFeedsPerDay, '', false));
  statBox(grid, T(`Average feed`, `Duração média`, `Duración media`, `Durée moyenne`, `Ø Dauer`, `Durata media`), feeds.length ? clockFormatDuration(Math.round(total / feeds.length)) : '--');
  statBox(grid, T(`Time between feeds`, `Intervalo médio`, `Intervalo medio`, `Intervalle moyen`, `Ø Abstand`, `Intervallo medio`), gaps.length ? clockFormatDuration(Math.round(gaps.reduce(function (a, b) {
    return a + b;
  }, 0) / gaps.length)) : '--');
  statBox(grid, T(`Feeding time a day`, `Tempo por dia`, `Tiempo al día`, `Temps par jour`, `Zeit pro Tag`, `Tempo al giorno`), clockFormatDuration(Math.round(total / activeDays)), statDeltaInfo(total / activeDays, prevTimePerDay, '', true));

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
  }, function (i, day) {
    return count[i] > 0 ? `${statDayLabel(day)} · ${count[i]} (${lrLabel(i)})` : `${statDayLabel(day)} · 0`;
  });

  const chart2 = card(root, 'page-card', 100);

  label(chart2, 'small muted', T(`Minutes per day`, `Minutos por dia`, `Minutos por día`, `Minutes par jour`, `Minuten pro Tag`, `Minuti al giorno`));
  barChart(chart2, days, [{ values: minutes, color: '#ffb84d' }], function (value) {
    return String(Math.round(value));
  }, function (i, day) {
    return minutes[i] > 0 ? `${statDayLabel(day)} · ${clockFormatDuration(Math.round(minutes[i] * 60))} (${lrLabel(i)})` : `${statDayLabel(day)} · 0 min`;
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
  const prevDays = statPrevDays(days);
  const prevSleepAvg = prevDays.length > 0
    ? naps.filter(function (r) { const d = clockDayNumber(r.start); return d >= prevDays[0] && d <= prevDays[prevDays.length - 1]; }).reduce(function (s, r) { return s + r.seconds; }, 0) / prevDays.length
    : null;

  statBox(grid, T(`Sleep a day`, `Sono por dia`, `Sueño al día`, `Sommeil par jour`, `Schlaf pro Tag`, `Sonno al giorno`), clockFormatDuration(Math.round(total / days.length)), statDeltaInfo(total / days.length, prevSleepAvg, '', true));
  statBox(grid, T(`Longest nap`, `Sesta mais longa`, `Siesta más larga`, `Plus longue sieste`, `Längster Schlaf`, `Nanna più lunga`), list.length ? clockFormatDuration(Math.max(...list.map(function (record) {
    return record.seconds;
  }))) : '--');

  const chart = card(root, 'page-card', 60);

  label(chart, 'small muted', T(`Minutes of sleep per day`, `Minutos de sono por dia`, `Minutos de sueño por día`, `Minutes de sommeil par jour`, `Schlafminuten pro Tag`, `Minuti di sonno al giorno`));
  barChart(chart, days, [{ values: minutes, color: '#b07cf0' }], function (value) {
    return String(Math.round(value));
  }, function (i, day) {
    return `${statDayLabel(day)} · ${minutes[i] > 0 ? clockFormatDuration(Math.round(minutes[i] * 60)) : '0 min'}`;
  });
}

function statsDiapers(root, days) {
  const wet = days.map(function (day) {
    return diaperCountsForDay(day).wet;
  });
  const dirty = days.map(function (day) {
    return diaperCountsForDay(day).dirty;
  });
  const sum = function (list) {
    return list.reduce(function (a, b) {
      return a + b;
    }, 0);
  };
  const grid = add(card(root, 'page-card', 40), el('div', 'stat-grid'));
  const prevDays = statPrevDays(days);
  const prevWetAvg = prevDays.length > 0 ? sum(prevDays.map(function (d) { return diaperCountsForDay(d).wet; })) / prevDays.length : null;
  const prevDirtyAvg = prevDays.length > 0 ? sum(prevDays.map(function (d) { return diaperCountsForDay(d).dirty; })) / prevDays.length : null;

  statBox(grid, T(`Wet a day`, `Xixi por dia`, `Pis al día`, `Pipi par jour`, `Nass pro Tag`, `Pipì al giorno`), (sum(wet) / days.length).toFixed(1), statDeltaInfo(sum(wet) / days.length, prevWetAvg, '', false));
  statBox(grid, T(`Dirty a day`, `Cocó por dia`, `Caca al día`, `Selles par jour`, `Stuhl pro Tag`, `Cacca al giorno`), (sum(dirty) / days.length).toFixed(1), statDeltaInfo(sum(dirty) / days.length, prevDirtyAvg, '', false));

  const chart = card(root, 'page-card', 60);

  label(chart, 'small muted', T(`Diapers per day`, `Fraldas por dia`, `Pañales por día`, `Couches par jour`, `Windeln pro Tag`, `Pannolini al giorno`));
  barChart(chart, days, [
    { values: wet, color: '#7cc8ff', name: T(`Wet`, `Xixi`, `Pis`, `Pipi`, `Nass`, `Pipì`) },
    { values: dirty, color: '#c9a36b', name: T(`Dirty`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`) },
  ], function (value) {
    return String(Math.round(value));
  }, function (i, day) {
    return `${statDayLabel(day)} · ${T(`Wet`, `Xixi`, `Pis`, `Pipi`, `Nass`, `Pipì`)} ${wet[i]} · ${T(`Dirty`, `Cocó`, `Caca`, `Selles`, `Stuhl`, `Cacca`)} ${dirty[i]}`;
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
  const prevDays = statPrevDays(days);
  const prevBottleAvg = prevDays.length > 0
    ? moreList('bottles').filter(function (r) { const d = clockDayNumber(r.start); return d >= prevDays[0] && d <= prevDays[prevDays.length - 1]; }).reduce(function (s, r) { return s + (Number(r.ml) || 0); }, 0) / prevDays.length
    : null;
  const prevPumpAvg = prevDays.length > 0
    ? moreList('pump').filter(function (r) { const d = clockDayNumber(r.start); return d >= prevDays[0] && d <= prevDays[prevDays.length - 1]; }).reduce(function (s, r) { return s + (Number(r.ml) || 0); }, 0) / prevDays.length
    : null;

  statBox(grid, T(`Bottles a day`, `Biberão por dia`, `Biberón al día`, `Biberon par jour`, `Fläschchen pro Tag`, `Biberon al giorno`), `${Math.round((sum(breastMl) + sum(formulaMl)) / days.length)} ml`, statDeltaInfo((sum(breastMl) + sum(formulaMl)) / days.length, prevBottleAvg, 'ml', false));
  if (!isDadOnly()) {
    statBox(grid, T(`Pumped a day`, `Extraído por dia`, `Extraído al día`, `Tiré par jour`, `Abgepumpt pro Tag`, `Tirato al giorno`), `${Math.round(sum(pumpMl) / days.length)} ml`, statDeltaInfo(sum(pumpMl) / days.length, prevPumpAvg, 'ml', false));
  }

  const chart = card(root, 'page-card', 60);

  label(chart, 'small muted', T(`Bottles (ml)`, `Biberão (ml)`, `Biberón (ml)`, `Biberon (ml)`, `Fläschchen (ml)`, `Biberon (ml)`));
  const breastName = T(`Breast milk`, `Leite materno`, `Leche materna`, `Lait maternel`, `Muttermilch`, `Latte materno`);
  const formulaName = T(`Formula`, `Fórmula`, `Fórmula`, `Lait infantile`, `Pre-Nahrung`, `Latte artificiale`);

  barChart(chart, days, [
    { values: breastMl, color: 'var(--primary)', name: breastName },
    { values: formulaMl, color: '#ffb84d', name: formulaName },
  ], function (value) {
    return String(Math.round(value));
  }, function (i, day) {
    const b = Math.round(breastMl[i]);
    const f = Math.round(formulaMl[i]);
    const tot = b + f;
    const parts = [];

    if (b > 0) {
      parts.push(`${breastName} ${b} ml`);
    }
    if (f > 0) {
      parts.push(`${formulaName} ${f} ml`);
    }
    return parts.length > 1
      ? `${statDayLabel(day)} · ${tot} ml (${parts.join(' · ')})`
      : `${statDayLabel(day)} · ${tot} ml`;
  });

  if (!isDadOnly()) {
    const chart2 = card(root, 'page-card', 80);

    label(chart2, 'small muted', T(`Pumped (ml)`, `Leite extraído (ml)`, `Leche extraída (ml)`, `Lait tiré (ml)`, `Abgepumpt (ml)`, `Latte tirato (ml)`));
    barChart(chart2, days, [{ values: pumpMl, color: '#7fd99a' }], function (value) {
      return String(Math.round(value));
    }, function (i, day) {
      return `${statDayLabel(day)} · ${Math.round(pumpMl[i])} ml`;
    });
  }
}

function statsMedals(root) {
  const reachedList = medalsReached();
  const reachedSet = new Set(reachedList.map(function (medal) {
    return medal.key;
  }));
  const totalCount = MEDAL_GROUPS.reduce(function (sum, group) {
    return sum + group.list.length;
  }, 0);
  const earnedCount = reachedList.length;
  const pct = totalCount > 0 ? Math.round((earnedCount * 100) / totalCount) : 0;

  const summary = card(root, 'page-card medal-summary', 30);
  const sumTop = add(summary, el('div', 'medal-cat-head'));

  add(sumTop, el('span', 'body', T('Your medals', 'As tuas medalhas', 'Tus medallas', 'Tes médailles', 'Deine Medaillen', 'Le tue medaglie')));
  add(sumTop, el('span', 'body primary-text', `${earnedCount} / ${totalCount}`));

  const bar = add(summary, el('div', 'medal-progress-bar'));
  const fill = add(bar, el('div', 'medal-progress-fill'));

  fill.style.width = `${pct}%`;
  label(summary, 'small muted', T(
    `${pct}% unlocked · tap any shining medal to read its message`,
    `${pct}% desbloqueadas · toca numa medalha para ler a mensagem`,
    `${pct}% desbloqueadas · toca una medalla para leer su mensaje`,
    `${pct}% débloquées · touche une médaille pour lire son message`,
    `${pct}% freigeschaltet · tippe eine Medaille an`,
    `${pct}% sbloccate · tocca una medaglia per leggere il messaggio`
  ));

  let delay = 50;

  for (const group of MEDAL_GROUPS) {
    const current = medalCurrentValue(group.kind);
    const groupEarned = group.list.filter(function (count) {
      return reachedSet.has(group.prefix + count);
    }).length;
    const box = card(root, 'page-card medal-cat-card', Math.min(delay, 220));
    const head = add(box, el('div', 'medal-cat-head'));

    add(head, el('span', 'body', medalCategoryTitle(group.kind)));
    add(head, el('span', 'small muted', `${groupEarned} / ${group.list.length}`));

    const grid = add(box, el('div', 'medal-grid'));
    const unit = medalUnit(group.kind);

    for (const count of group.list) {
      const key = group.prefix + count;
      const unlocked = reachedSet.has(key);
      const cell = add(grid, el(unlocked ? 'button' : 'div', 'medal-cell' + (unlocked ? ' unlocked' : ' locked')));

      if (unlocked) {
        cell.type = 'button';
        cell.addEventListener('click', function () {
          clickSound();
          const medalObj = { key: key, kind: group.kind, count: count, ribbonA: group.ribbonA, ribbonB: group.ribbonB };
          const text = medalText(medalObj);

          alertShow(MOOD_HAPPY, text.title, text.body, T('Yay!', 'Viva!', '¡Bien!', 'Youpi !', 'Juhu!', 'Evviva!'), alertDismiss);
          const modalCard = alertBox.querySelector('.modal');

          if (modalCard) {
            modalCard.classList.add('party');
            modalCard.insertAdjacentHTML('afterbegin', medalSvg(String(count), group.ribbonA, group.ribbonB));
          }
        });
      }
      cell.insertAdjacentHTML('beforeend', medalSvg(String(count), group.ribbonA, group.ribbonB));
      label(cell, 'small muted', unit);
      if (!unlocked) {
        label(cell, 'medal-hint', `${Math.min(current, count)} / ${count}`);
      }
    }
    delay += 25;
  }
}

function statsShow(root) {
  const visibleTabs = isDadOnly() ? ['milk', 'diapers', 'sleep'] : STAT_TABS;

  if (visibleTabs.indexOf(statTab) < 0) {
    statTab = visibleTabs[0];
  }
  const tabs = add(root, el('div', 'segment'));
  const namesMap = {
    feeds: T(`Feeds`, `Mamadas`, `Tomas`, `Tétées`, `Stillen`, `Poppate`),
    milk: T(`Bottles`, `Biberões`, `Biberones`, `Biberons`, `Fläschchen`, `Biberon`),
    diapers: T(`Diapers`, `Fraldas`, `Pañales`, `Couches`, `Windeln`, `Pannolini`),
    sleep: T(`Sleep`, `Sono`, `Sueño`, `Sommeil`, `Schlaf`, `Sonno`),
  };

  visibleTabs.forEach(function (id) {
    button(tabs, id === statTab ? 'on' : '', namesMap[id], function () {
      statTab = id;
      clickSound();
      refresh();
    });
  });

  const periods = add(root, el('div', 'segment'));

  for (const days of STAT_PERIODS) {
    button(periods, days === statPeriod ? 'on' : '', T(`${days} days`, `${days} dias`, `${days} días`, `${days} jours`, `${days} Tage`, `${days} giorni`), function () {
      statPeriod = days;
      clickSound();
      refresh();
    });
  }

  const days = statDays();

  if (statTab === 'sleep') {
    statsSleep(root, days);
  } else if (statTab === 'diapers') {
    statsDiapers(root, days);
  } else if (statTab === 'milk') {
    statsMilk(root, days);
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
    return T(`Charts and averages`, `Gráficos e médias`, `Gráficos y medias`, `Graphiques et moyennes`, `Diagramme und Werte`, `Grafici e medie`);
  },
  show: statsShow,
});

pageRegister('medals', {
  icon: 'art_medal',
  title: function () {
    return T(`Medals`, `Medalhas`, `Medallas`, `Médailles`, `Medaillen`, `Medaglie`);
  },
  note: function () {
    const total = MEDAL_GROUPS.reduce(function (sum, group) {
      return sum + group.list.length;
    }, 0);
    const earned = medalsReached().length;

    return T(`${earned} / ${total} unlocked`, `${earned} / ${total} desbloqueadas`, `${earned} / ${total} desbloqueadas`, `${earned} / ${total} débloquées`, `${earned} / ${total} freigeschaltet`, `${earned} / ${total} sbloccate`);
  },
  show: statsMedals,
});
