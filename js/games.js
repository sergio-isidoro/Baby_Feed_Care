'use strict';

// ---------------------------------------------------------------- Cute Baby Games (5 games x 12 levels)

const GAME_LEVELS = 12;

const GAMES_LIST = [
  {
    id: 'milk_catch',
    emoji: '🍼',
    color: '#ff9ec2',
    title: function () {
      return T('Catch the Milk', 'Apanha o Biberão', 'Atrapa el Biberón', 'Attrape le Biberon', 'Fang das Fläschchen', 'Acchiappa il Biberon');
    },
    desc: function () {
      return T(
        'Catch warm bottles, Vitamin D & star magnets!',
        'Apanha biberões, Vitamina D e estrelas íman!',
        '¡Atrapa biberones, Vitamina D y estrellas imán!',
        'Attrape biberons, Vitamine D et étoiles aimant !',
        'Fang Fläschchen, Vitamin D & Stern-Magnete!',
        'Acchiappa biberon, Vitamina D e stelle calamita!'
      );
    },
  },
  {
    id: 'baby_memory',
    emoji: '🧸',
    color: '#b59cff',
    title: function () {
      return T('Baby Memory', 'Memória do Bebé', 'Memoria del Bebé', 'Mémoire de Bébé', 'Baby-Memory', 'Memory del Bebè');
    },
    desc: function () {
      return T(
        'Peek, match cute pairs & beat the clock on higher levels!',
        'Memoriza, junta pares fofos e vence o relógio!',
        '¡Memoriza, junta parejas y vence al reloj!',
        'Mémorise, assemble les paires et bats le chrono !',
        'Merk dir Paare & schlage die Uhr!',
        'Memorizza, abbina le coppie e batti il tempo!'
      );
    },
  },
  {
    id: 'bubble_pop',
    emoji: '🫧',
    color: '#7cd1ff',
    title: function () {
      return T('Bubble Giggles', 'Bolinhas de Sorrisos', 'Burbujas de Risas', 'Bulles de Rires', 'Kicher-Blasen', 'Bolle di Risate');
    },
    desc: function () {
      return T(
        'Pop target bubbles & rainbow 🌈 bonus bubbles!',
        'Rebenta as bolinhas certas e as 🌈 arco-íris!',
        '¡Explota las burbujas objetivo y las 🌈!',
        'Éclate les bonnes bulles et les bulles 🌈 !',
        'Ziel-Blasen & Regenbogen-Blasen 🌈 antippen!',
        'Scoppia le bolle giuste e le 🌈 arcobaleno!'
      );
    },
  },
  {
    id: 'teddy_sling',
    emoji: '🎯',
    color: '#ffaa72',
    title: function () {
      return T('Teddy Slingshot', 'Fisga do Ursinho', 'Tirachinas del Osito', 'Fronde de Nounours', 'Teddy-Schleuder', 'Fionda di Orsetto');
    },
    desc: function () {
      return T(
        'Pull, aim & smash grumpy cloud towers!',
        'Puxa, aponta e derruba torres das nuvens zangadas!',
        '¡Tira, apunta y derriba torres de nubes!',
        'Tire, vise et renverse les nuages grognons !',
        'Ziehen, zielen & Grummelwolken-Türme umwerfen!',
        'Tira, mira e abbatti le torri di nuvole!'
      );
    },
  },
  {
    id: 'super_baby',
    emoji: '⭐',
    color: '#6ed4a4',
    title: function () {
      return T('Super Baby Hop', 'Super Bebé', 'Súper Bebé', 'Super Bébé', 'Super-Baby-Hop', 'Super Bebè');
    },
    desc: function () {
      return T(
        'Run, jump, bonk ? blocks & reach the flag!',
        'Corre, salta, bate nos blocos ? e chega à bandeira!',
        '¡Corre, salta, golpea bloques ? y llega a la meta!',
        'Cours, saute, frappe les blocs ? jusqu\'au drapeau !',
        'Renn, hüpf, klopf ?-Blöcke & erreiche die Fahne!',
        'Corri, salta, colpisci i blocchi ? fino alla bandiera!'
      );
    },
  },
];

let activeGameId = 'milk_catch';
let activeGameLevel = 0; // 0..11
let gameRafId = 0;
let gameTimers = [];
let gameState = null;
let gameKeyHandler = null;
let gameKeyUpHandler = null;
let gameBlurHandler = null;

function gameAddTimeout(fn, ms) {
  const id = setTimeout(fn, ms);

  gameTimers.push(id);
  return id;
}

function gameCleanup() {
  if (gameRafId) {
    cancelAnimationFrame(gameRafId);
    gameRafId = 0;
  }
  while (gameTimers.length > 0) {
    clearTimeout(gameTimers.pop());
  }
  if (gameKeyHandler) {
    document.removeEventListener('keydown', gameKeyHandler);
    gameKeyHandler = null;
  }
  if (gameKeyUpHandler) {
    document.removeEventListener('keyup', gameKeyUpHandler);
    gameKeyUpHandler = null;
  }
  if (gameBlurHandler) {
    window.removeEventListener('blur', gameBlurHandler);
    gameBlurHandler = null;
  }
  gameState = null;
}

// Soft playful Web Audio chimes for game feedback (respects sound & quiet night settings)
function gameSfx(kind) {
  if (config.buzzer_on === 0 || (config.quiet_night !== 0 && isNight()) || (typeof lullabyPlaying === 'function' && lullabyPlaying())) {
    return;
  }
  if (!audioReady() || !audioContext) {
    return;
  }
  try {
    const now = audioContext.currentTime;
    const vol = Math.max(0.015, (VOLUME_GAIN[volumeLevel] || 0.1) * 0.65);
    const seqs = {
      catch: [[587, 0.06], [784, 0.08]],
      bonus: [[659, 0.06], [880, 0.07], [1175, 0.12]],
      match: [[523, 0.07], [659, 0.07], [784, 0.12]],
      pop: [[680, 0.055]],
      combo: [[784, 0.06], [1047, 0.09]],
      power: [[523, 0.06], [659, 0.06], [784, 0.06], [1047, 0.14]],
      launch: [[300, 0.07], [460, 0.08], [620, 0.09]],
      jump: [[360, 0.06], [560, 0.09]],
      stomp: [[260, 0.05], [420, 0.06], [640, 0.08]],
      wood: [[190, 0.07], [140, 0.08]],
      break: [[240, 0.05], [160, 0.06]],
      boom: [[180, 0.07], [130, 0.09], [95, 0.11]],
      spring: [[330, 0.05], [520, 0.06], [780, 0.09]],
      miss: [[280, 0.12], [210, 0.15]],
      win: [[523, 0.09], [659, 0.09], [784, 0.09], [1047, 0.22]],
    };
    const notesSeq = seqs[kind] || seqs.pop;
    let t = now;

    for (const [freq, dur] of notesSeq) {
      const osc = audioContext.createOscillator();
      const g = audioContext.createGain();

      osc.type = kind === 'miss' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol * (kind === 'miss' ? 0.45 : 1), t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.02);
      osc.connect(g);
      g.connect(audioContext.destination);
      osc.start(t);
      osc.stop(t + dur + 0.03);
      t += dur * 0.85;
    }
  } catch (error) {
    // Ignore Web Audio blocks in restricted environments
  }
}

function gameDef(id) {
  return GAMES_LIST.find(function (g) {
    return g.id === id;
  }) || GAMES_LIST[0];
}

function gameProgress(id) {
  const raw = markGet('game:' + id, null);
  const base = { unlocked: 1, stars: new Array(GAME_LEVELS).fill(0), best: 0 };

  if (!raw || typeof raw !== 'object') {
    return base;
  }
  base.unlocked = clamp(Number(raw.unlocked) || 1, 1, GAME_LEVELS);
  base.best = Number(raw.best) || 0;
  if (Array.isArray(raw.stars)) {
    for (let i = 0; i < Math.min(raw.stars.length, GAME_LEVELS); i++) {
      base.stars[i] = clamp(Number(raw.stars[i]) || 0, 0, 3);
    }
  }
  return base;
}

function gameRecordWin(id, levelIndex, stars, score) {
  const prog = gameProgress(id);

  prog.stars[levelIndex] = Math.max(prog.stars[levelIndex], clamp(stars, 1, 3));
  prog.unlocked = Math.min(GAME_LEVELS, Math.max(prog.unlocked, levelIndex + 2));
  prog.best = Math.max(prog.best, Math.round(score || 0));
  markSet('game:' + id, prog);
  return prog;
}

function gamesCompletedCount() {
  let total = 0;

  for (const g of GAMES_LIST) {
    const prog = gameProgress(g.id);

    for (let i = 0; i < GAME_LEVELS; i++) {
      if (prog.stars[i] > 0) {
        total++;
      }
    }
  }
  return total;
}

function gamesTotalStars() {
  let total = 0;

  for (const g of GAMES_LIST) {
    const prog = gameProgress(g.id);

    for (let i = 0; i < GAME_LEVELS; i++) {
      total += prog.stars[i];
    }
  }
  return total;
}

function gamesMenuSummary() {
  const stars = gamesTotalStars();
  const maxStars = GAMES_LIST.length * GAME_LEVELS * 3;
  const count = GAMES_LIST.length;

  return T(
    `${count} cute baby games · ★ ${stars}/${maxStars}`,
    `${count} jogos fofos sobre bebés · ★ ${stars}/${maxStars}`,
    `${count} juegos tiernos de bebés · ★ ${stars}/${maxStars}`,
    `${count} jeux mignons sur bébé · ★ ${stars}/${maxStars}`,
    `${count} süße Baby-Spiele · ★ ${stars}/${maxStars}`,
    `${count} giochini dolci per bebè · ★ ${stars}/${maxStars}`
  );
}

function gameBabyName() {
  return config && config.name ? config.name : T('baby', 'bebé', 'bebé', 'bébé', 'Baby', 'bebè');
}

function gameStarsText(count) {
  return '★'.repeat(count) + '☆'.repeat(Math.max(0, 3 - count));
}

function gamePickEncourage() {
  const name = gameBabyName();
  const list = TL(
    [`You're doing wonderfully!`, `Tiny steps, big smiles for ${name}!`, `So cozy and sweet!`, `Keep glowing, superstar!`, `Giggles incoming!`],
    [`Estás a ir lindamente!`, `Passinhos doces, grandes sorrisos para ${name}!`, `Que momento fofo e divertido!`, `Brilhas tanto, super-estrela!`, `Vêm aí gargalhadas!`],
    [`¡Lo estás haciendo de maravilla!`, `¡Grandes sonrisas para ${name}!`, `¡Qué momento tan tierno!`, `¡Sigue brillando, estrella!`, `¡Risas en camino!`],
    [`Tu te débrouilles à merveille !`, `De grands sourires pour ${name} !`, `Tellement doux et mignon !`, `Continue de briller !`, `Les éclats de rire arrivent !`],
    [`Du machst das wunderbar!`, `Große Lächeln für ${name}!`, `So kuschelig und süß!`, `Weiter so, kleiner Star!`, `Gleich wird gekichert!`],
    [`Stai andando benissimo!`, `Grandi sorrisi per ${name}!`, `Che momento dolce e carino!`, `Continua a brillare!`, `Risatine in arrivo!`]
  );

  return list[Math.floor(Math.random() * list.length)];
}

// ---- Subwindow opened from Extras -> "Jogos"

function gamesMenuShow() {
  const panel = modal('edit games-menu-modal');

  label(panel, 'title center', T('Games', 'Jogos', 'Juegos', 'Jeux', 'Spiele', 'Giochi'));
  label(panel, 'small muted center', T(
    'Pick a cozy baby game to play and unlock levels!',
    'Escolhe um jogo fofo sobre bebés e desbloqueia níveis!',
    '¡Elige un juego tierno y desbloquea niveles!',
    'Choisis un jeu tout doux et débloque des niveaux !',
    'Wähle ein süßes Baby-Spiel und schalte Level frei!',
    'Scegli un giochino dolce e sblocca i livelli!'
  ));

  const list = add(panel, el('div', 'games-menu-list'));

  for (const g of GAMES_LIST) {
    const prog = gameProgress(g.id);
    const stars = prog.stars.reduce(function (a, b) {
      return a + b;
    }, 0);
    const btn = add(list, el('button', 'game-pick-card'));

    btn.type = 'button';
    btn.style.setProperty('--game-accent', g.color);
    btn.addEventListener('click', function () {
      clickSound();
      alertClose();
      gameOpen(g.id, Math.min(prog.unlocked - 1, GAME_LEVELS - 1));
    });

    add(btn, el('span', 'game-pick-emoji', g.emoji));

    const body = add(btn, el('div', 'game-pick-body'));

    add(body, el('span', 'body', g.title()));
    add(body, el('span', 'small muted', g.desc()));

    const meta = add(body, el('div', 'game-pick-meta'));

    const maxStars = GAME_LEVELS * 3;

    add(meta, el('span', 'game-pill', T(`Lvl ${prog.unlocked}/${GAME_LEVELS}`, `Nív. ${prog.unlocked}/${GAME_LEVELS}`, `Niv. ${prog.unlocked}/${GAME_LEVELS}`, `Niv. ${prog.unlocked}/${GAME_LEVELS}`, `Lvl ${prog.unlocked}/${GAME_LEVELS}`, `Liv. ${prog.unlocked}/${GAME_LEVELS}`)));
    add(meta, el('span', 'game-pill stars', `★ ${stars}/${maxStars}`));
    add(btn, el('span', 'extras-item-arrow', '›'));
  }

  const foot = add(panel, el('div', 'modal-buttons'));

  button(foot, 'soft', wordCancel(), alertClose);
}

function gameOpen(id, levelIndex) {
  alertClose();
  fxClear();
  gameCleanup();
  activeGameId = gameDef(id).id;
  const prog = gameProgress(activeGameId);

  activeGameLevel = clamp(levelIndex === undefined ? prog.unlocked - 1 : levelIndex, 0, prog.unlocked - 1);
  pageId = 'game';
  go(SCREEN_PAGE);
}

function gameShowOverlay(stage, won, stars, title, message, levelIndex, onReplay) {
  const ov = add(stage, el('div', 'game-overlay'));
  const box = add(ov, el('div', 'game-overlay-card' + (won ? ' won' : '')));

  if (won) {
    add(box, el('div', 'game-stars', gameStarsText(stars)));
  } else {
    add(box, el('div', 'game-stars sad', '🤗'));
  }
  label(box, 'title center', title);
  label(box, 'small muted center', message);

  const btns = add(box, el('div', 'game-overlay-btns'));

  if (won && levelIndex + 1 < GAME_LEVELS) {
    button(btns, 'primary', T('Next level', 'Próximo nível', 'Siguiente nivel', 'Niveau suivant', 'Nächstes Level', 'Prossimo livello'), function () {
      clickSound();
      gameOpen(activeGameId, levelIndex + 1);
    });
  }
  button(btns, won && levelIndex + 1 < GAME_LEVELS ? 'soft' : 'primary', T('Play again', 'Jogar outra vez', 'Jugar otra vez', 'Rejouer', 'Nochmal', 'Rigioca'), function () {
    clickSound();
    onReplay();
  });
  button(btns, 'soft', T('Games', 'Jogos', 'Juegos', 'Jeux', 'Spiele', 'Giochi'), function () {
    clickSound();
    gamesMenuShow();
  });

  if (won) {
    gameSfx('win');
    confettiPop(box, 36);
  }
}

// ================================================================
// GAME 1: Catch the Milk (Apanha o Biberão)
// ================================================================

const CATCH_LEVELS = [
  { goalBottles: 8,  goalVitd: 0, speed: 120, spawnMs: 900, badChance: 0.13, magnetChance: 0,    sway: 0,  theme: 'morning', label: ['Morning Bottle', 'Manhã quentinha', 'Mañana calentita', 'Matin doux', 'Guten-Morgen-Fläschchen', 'Mattina dolce'] },
  { goalBottles: 11, goalVitd: 2, speed: 145, spawnMs: 790, badChance: 0.17, magnetChance: 0.08, sway: 0,  theme: 'day',     label: ['Sunny Vitamin D', 'Sol e Vitamina D', 'Sol y Vitamina D', 'Soleil et Vitamine D', 'Sonniges Vitamin D', 'Sole e Vitamina D'] },
  { goalBottles: 13, goalVitd: 3, speed: 165, spawnMs: 700, badChance: 0.20, magnetChance: 0.09, sway: 0,  theme: 'pastel',  label: ['Snack Rush', 'Hora do lanche', 'Hora de merendar', 'Goûter joyeux', 'Snack-Zeit', 'Merenda felice'] },
  { goalBottles: 15, goalVitd: 3, speed: 185, spawnMs: 630, badChance: 0.23, magnetChance: 0.10, sway: 18, theme: 'day',     label: ['Breezy Feed', 'Brisa do leite', 'Brisa de leche', 'Brise lactée', 'Windiges Fläschchen', 'Brezza di latte'] },
  { goalBottles: 17, goalVitd: 4, speed: 205, spawnMs: 570, badChance: 0.26, magnetChance: 0.10, sway: 24, theme: 'night',   label: ['Starry Night Feed', 'Noite estrelada', 'Noche estrellada', 'Nuit étoilée', 'Sternennacht', 'Notte stellata'] },
  { goalBottles: 19, goalVitd: 5, speed: 222, spawnMs: 520, badChance: 0.28, magnetChance: 0.11, sway: 30, theme: 'rainbow', label: ['Rainbow Feast', 'Festa arco-íris', 'Fiesta arcoíris', 'Fête arc-en-ciel', 'Regenbogen-Fest', 'Festa arcobaleno'] },
  { goalBottles: 21, goalVitd: 5, speed: 240, spawnMs: 480, badChance: 0.30, magnetChance: 0.11, sway: 36, theme: 'morning', label: ['Busy Morning', 'Manhã apressada', 'Mañana rápida', 'Matin animé', 'Flotter Morgen', 'Mattina vivace'] },
  { goalBottles: 23, goalVitd: 6, speed: 256, spawnMs: 445, badChance: 0.32, magnetChance: 0.11, sway: 42, theme: 'pastel',  label: ['Cloud Drift', 'Dança das nuvens', 'Danza de nubes', 'Danse des nuages', 'Wolkentanz', 'Danza tra le nuvole'] },
  { goalBottles: 25, goalVitd: 6, speed: 272, spawnMs: 415, badChance: 0.34, magnetChance: 0.12, sway: 48, theme: 'night',   label: ['Midnight Dash', 'Corrida da noite', 'Carrera nocturna', 'Course de nuit', 'Mitternachts-Lauf', 'Corsa di mezzanotte'] },
  { goalBottles: 27, goalVitd: 7, speed: 288, spawnMs: 385, badChance: 0.36, magnetChance: 0.12, sway: 52, theme: 'day',     label: ['Super Giggles', 'Super gargalhadas', 'Súper risas', 'Super fous rires', 'Super-Kichern', 'Super risate'] },
  { goalBottles: 28, goalVitd: 7, speed: 302, spawnMs: 360, badChance: 0.38, magnetChance: 0.12, sway: 57, theme: 'night',   label: ['Stormy Milk Sky', 'Céu de leite', 'Cielo de leche', 'Ciel de lait', 'Milch-Sturm', 'Cielo di latte'] },
  { goalBottles: 30, goalVitd: 8, speed: 315, spawnMs: 340, badChance: 0.40, magnetChance: 0.13, sway: 62, theme: 'rainbow', label: ['Champion Baby', 'Bebé campeão', 'Bebé campeón', 'Bébé champion', 'Baby-Champion', 'Bebè campione'] },
];

function mountCatchGame(ui, levelIndex) {
  const { stage, hudGoal, hudStat, hudScore, goalFill, msgEl, pauseBtn } = ui;
  const cfg = CATCH_LEVELS[levelIndex];
  const st = {
    running: true,
    paused: false,
    x: 0.5,
    targetX: 0.5,
    tilt: 0,
    bottles: 0,
    vitd: 0,
    combo: 0,
    magnetLeft: 0,
    lives: 3,
    score: 0,
    items: [],
    spawnAcc: 0,
    lastTs: 0,
    w: 320,
    h: 390,
  };

  gameState = st;
  stage.className = 'game-stage catch-stage theme-' + cfg.theme;

  // Cozy animated sky scenery
  const decor = add(stage, el('div', 'catch-decor'));

  if (cfg.theme === 'night') {
    for (let s = 0; s < 14; s++) {
      const star = add(decor, el('span', 'catch-star', s % 3 === 0 ? '✦' : '·'));

      star.style.left = (8 + (s * 19) % 84) + '%';
      star.style.top = (6 + (s * 23) % 52) + '%';
      star.style.animationDelay = (s * 0.27).toFixed(2) + 's';
    }
  } else {
    for (let c = 0; c < 3; c++) {
      const cloud = add(decor, el('span', 'catch-cloud c' + c, '☁️'));

      cloud.style.top = (14 + c * 42) + 'px';
      cloud.style.animationDelay = (c * 3.1) + 's';
    }
  }

  // Player mascot in a cozy woven basket
  const player = add(stage, el('div', 'catch-player'));
  const faceKey = config && config.gender === GENDER_BOY ? 'art_boy_happy' : 'art_girl_happy';

  image(player, faceKey, 'catch-baby');
  add(player, el('div', 'catch-basket', '🧺'));

  const floatLayer = add(stage, el('div', 'game-float-layer'));
  const pausedBadge = add(stage, el('div', 'game-paused-badge', T('Paused', 'Em pausa', 'En pausa', 'En pause', 'Pausiert', 'In pausa')));

  pausedBadge.hidden = true;

  function spawnFloat(px, py, text, cls) {
    const node = add(floatLayer, el('span', 'catch-float ' + (cls || ''), text));

    node.style.left = px + 'px';
    node.style.top = py + 'px';
    gameAddTimeout(function () {
      node.remove();
    }, 850);
  }

  function updateHud() {
    const goalBits = [`🍼 ${st.bottles}/${cfg.goalBottles}`];

    if (cfg.goalVitd > 0) {
      goalBits.push(`☀️ ${st.vitd}/${cfg.goalVitd}`);
    }
    hudGoal.textContent = goalBits.join(' · ');
    hudStat.textContent = '💗'.repeat(st.lives) + '🤍'.repeat(Math.max(0, 3 - st.lives));
    hudScore.textContent = (st.combo >= 2 ? `🔥x${st.combo} ` : '') + `★ ${st.score}`;
    const totalGoal = cfg.goalBottles + cfg.goalVitd;
    const doneGoal = Math.min(st.bottles, cfg.goalBottles) + Math.min(st.vitd, cfg.goalVitd);

    goalFill.style.width = `${Math.round((doneGoal * 100) / Math.max(1, totalGoal))}%`;
  }

  function measure() {
    const rect = stage.getBoundingClientRect();

    if (rect.width > 0 && rect.height > 0) {
      st.w = rect.width;
      st.h = rect.height;
    }
  }

  function placePlayer() {
    const half = 30;
    const px = clamp(st.x * st.w, half, Math.max(half, st.w - half));

    player.style.left = px + 'px';
    player.style.transform = `translateX(-50%) rotate(${st.tilt.toFixed(1)}deg)`;
    player.classList.toggle('magnet-on', st.magnetLeft > 0);
  }

  function bouncePlayer() {
    player.classList.remove('catch-pop');
    void player.offsetWidth;
    player.classList.add('catch-pop');
  }

  function setFromClientX(clientX) {
    const rect = stage.getBoundingClientRect();

    if (rect.width > 0) {
      st.targetX = clamp((clientX - rect.left) / rect.width, 0.08, 0.92);
    }
  }

  pauseBtn.hidden = false;
  pauseBtn.addEventListener('click', function () {
    if (!st.running) {
      return;
    }
    clickSound();
    st.paused = !st.paused;
    st.lastTs = 0;
    pausedBadge.hidden = !st.paused;
    pauseBtn.textContent = st.paused ? '▶' : '⏸';
    if (!st.paused) {
      gameRafId = requestAnimationFrame(step);
    }
  });

  stage.addEventListener('pointerdown', function (e) {
    if (!st.running || st.paused) {
      return;
    }
    setFromClientX(e.clientX);
  });
  stage.addEventListener('pointermove', function (e) {
    if (!st.running || st.paused || (e.buttons === 0 && e.pointerType === 'mouse')) {
      return;
    }
    setFromClientX(e.clientX);
  });

  gameKeyHandler = function (e) {
    if (!st.running || st.paused) {
      return;
    }
    if (e.key === 'ArrowLeft') {
      st.targetX = clamp(st.targetX - 0.1, 0.08, 0.92);
    } else if (e.key === 'ArrowRight') {
      st.targetX = clamp(st.targetX + 0.1, 0.08, 0.92);
    }
  };
  document.addEventListener('keydown', gameKeyHandler);

  function spawnItem() {
    const roll = Math.random();
    let kind = 'bottle';

    if (roll < cfg.badChance) {
      kind = 'cloud';
    } else if (cfg.magnetChance > 0 && roll < cfg.badChance + cfg.magnetChance) {
      kind = 'magnet';
    } else if (cfg.goalVitd > 0 && roll < cfg.badChance + cfg.magnetChance + 0.24) {
      kind = 'vitd';
    } else if (roll > 0.93) {
      kind = 'heart';
    }
    const emoji = kind === 'bottle' ? '🍼'
      : (kind === 'vitd' ? '☀️'
        : (kind === 'magnet' ? '⭐'
          : (kind === 'heart' ? '💖' : '⏰')));
    const node = add(stage, el('div', 'catch-item ' + kind, emoji));
    const x = 0.09 + Math.random() * 0.82;
    const item = { kind: kind, x: x, baseX: x, phase: Math.random() * 6.28, y: -24, speed: cfg.speed * (0.86 + Math.random() * 0.34), node: node };

    node.style.left = (x * st.w) + 'px';
    node.style.top = item.y + 'px';
    st.items.push(item);
  }

  function finish(won) {
    st.running = false;
    gameRafId = 0;
    pauseBtn.hidden = true;
    const name = gameBabyName();

    if (won) {
      const stars = st.lives >= 3 ? 3 : (st.lives === 2 ? 2 : 1);

      gameRecordWin('milk_catch', levelIndex, stars, st.score);
      msgEl.textContent = T(`${name} is full & giggling!`, `${name} está de barriguinha cheia e a rir!`, `¡${name} está feliz y lleno!`, `${name} est repu et tout sourire !`, `${name} ist satt und lacht!`, `${name} è sazio e sorridente!`);
      gameShowOverlay(
        stage,
        true,
        stars,
        T(`Yummy level cleared!`, `Nível delicioso concluído!`, `¡Nivel delicioso superado!`, `Niveau réussi avec bonheur !`, `Leckeres Level geschafft!`, `Livello dolcissimo superato!`),
        T(`${name} loved every drop! Score: ${st.score}`, `${name} adorou cada gotinha! Pontos: ${st.score}`, `¡A ${name} le encantó! Puntos: ${st.score}`, `${name} a adoré ! Score : ${st.score}`, `${name} hat jeden Tropfen geliebt! Punkte: ${st.score}`, `${name} ha adorato ogni goccia! Punti: ${st.score}`),
        levelIndex,
        function () { gameOpen('milk_catch', levelIndex); }
      );
    } else {
      gameSfx('miss');
      gameShowOverlay(
        stage,
        false,
        0,
        T(`Sleepy break!`, `Pausa sonolenta!`, `¡Pausa de sueño!`, `Petite pause dodo !`, `Kleine Schlafpause!`, `Piccola pausa nanna!`),
        T(`So close! Give it another gentle try.`, `Quase lá! Tenta outra vez com calma.`, `¡Casi! Inténtalo de nuevo.`, `Presque ! Réessaie tout doucement.`, `Fast geschafft! Versuch es noch einmal.`, `Quasi! Riprova con calma.`),
        levelIndex,
        function () { gameOpen('milk_catch', levelIndex); }
      );
    }
  }

  function step(ts) {
    if (!st.running || st.paused || gameState !== st) {
      return;
    }
    if (!st.lastTs) {
      st.lastTs = ts;
    }
    const dt = Math.min(0.05, Math.max(0.001, (ts - st.lastTs) / 1000));

    st.lastTs = ts;
    measure();

    // Smooth basket interpolation with gentle directional tilt
    const prevX = st.x;

    st.x += (st.targetX - st.x) * Math.min(1, dt * 14);
    st.tilt = clamp((st.x - prevX) / dt * 10, -14, 14);
    if (st.magnetLeft > 0) {
      st.magnetLeft = Math.max(0, st.magnetLeft - dt);
    }
    placePlayer();

    st.spawnAcc += dt * 1000;
    if (st.spawnAcc >= cfg.spawnMs) {
      st.spawnAcc = 0;
      spawnItem();
    }

    const px = st.x * st.w;
    const catchTop = st.h - 84;
    const catchBot = st.h - 14;

    for (let i = st.items.length - 1; i >= 0; i--) {
      const item = st.items[i];

      item.y += item.speed * dt;
      if (cfg.sway > 0) {
        item.baseX += (item.x - item.baseX) * (st.magnetLeft > 0 ? 0.05 : 0);
        item.x = clamp(item.baseX + Math.sin(item.y * 0.025 + item.phase) * (cfg.sway / Math.max(200, st.w)), 0.07, 0.93);
      }
      // Golden star magnet pulls bottles & Vitamin D toward basket
      if (st.magnetLeft > 0 && (item.kind === 'bottle' || item.kind === 'vitd') && item.y > 20) {
        item.x += (st.x - item.x) * Math.min(1, dt * 3.8);
        item.baseX = item.x;
      }
      item.node.style.left = (item.x * st.w) + 'px';
      item.node.style.top = item.y + 'px';

      const ix = item.x * st.w;

      if (item.y >= catchTop && item.y <= catchBot && Math.abs(ix - px) < 44) {
        item.node.remove();
        st.items.splice(i, 1);
        if (item.kind === 'bottle') {
          st.bottles++;
          st.combo++;
          const bonus = Math.min(20, (st.combo - 1) * 3);

          st.score += 10 + bonus;
          gameSfx(st.combo >= 3 ? 'combo' : 'catch');
          bouncePlayer();
          spawnFloat(ix, catchTop - 8, bonus > 0 ? `+${10 + bonus} 🔥` : '+10', 'good');
          if (st.bottles % 4 === 0) {
            msgEl.textContent = gamePickEncourage();
          }
        } else if (item.kind === 'vitd') {
          st.vitd++;
          st.combo++;
          st.score += 25;
          gameSfx('bonus');
          bouncePlayer();
          spawnFloat(ix, catchTop - 8, '☀️ +25', 'sun');
          msgEl.textContent = T('Sunny Vitamin D! Shine bright!', 'Vitamina D do sol! A brilhar!', '¡Vitamina D del sol!', 'Vitamine D ensoleillée !', 'Sonniges Vitamin D!', 'Vitamina D del sole!');
        } else if (item.kind === 'magnet') {
          st.magnetLeft = 4.2;
          st.score += 20;
          gameSfx('power');
          bouncePlayer();
          spawnFloat(ix, catchTop - 8, '⭐ Magnet!', 'sun');
          msgEl.textContent = T('Golden star magnet active!', 'Estrela íman ativada!', '¡Estrella imán activada!', 'Étoile aimant activée !', 'Stern-Magnet aktiv!', 'Stella calamita attiva!');
        } else if (item.kind === 'heart') {
          st.lives = Math.min(3, st.lives + 1);
          st.score += 15;
          gameSfx('bonus');
          bouncePlayer();
          spawnFloat(ix, catchTop - 8, '💖 +1', 'good');
          msgEl.textContent = T('Extra cuddle heart!', 'Coração extra de miminho!', '¡Corazón extra de cariño!', 'Un cœur de câlin bonus !', 'Extra Kuschelherz!', 'Cuoricino extra di coccole!');
        } else {
          st.lives--;
          st.combo = 0;
          gameSfx('miss');
          stage.classList.remove('hurt-flash');
          void stage.offsetWidth;
          stage.classList.add('hurt-flash');
          spawnFloat(ix, catchTop - 8, 'Oops!', 'bad');
          msgEl.textContent = T('Oh no, noisy alarm! Stay calm.', 'Ups, alarme! Continua com calma.', '¡Ups, alarma! Sigue con calma.', 'Oups, réveil ! Reste zen.', 'Ups, Wecker! Ganz ruhig weiter.', 'Ops, sveglia! Continua con calma.');
        }
        updateHud();
        if (st.lives <= 0) {
          finish(false);
          return;
        }
        if (st.bottles >= cfg.goalBottles && st.vitd >= cfg.goalVitd) {
          finish(true);
          return;
        }
        continue;
      }

      if (item.y > st.h + 24) {
        item.node.remove();
        st.items.splice(i, 1);
      }
    }

    gameRafId = requestAnimationFrame(step);
  }

  msgEl.textContent = cfg.magnetChance > 0
    ? T('Catch bottles & Vit. D! ⭐ activates magnet.', 'Apanha biberões e Vit. D! ⭐ ativa o íman.', '¡Atrapa leche y Vit. D! ⭐ activa el imán.', 'Attrape lait et Vit. D ! ⭐ active l\'aimant.', 'Fang Milch & Vit. D! ⭐ aktiviert Magnet.', 'Prendi latte e Vit. D! ⭐ attiva calamita.')
    : T('Slide the basket to catch warm milk!', 'Desliza o cesto para apanhar biberões!', '¡Desliza la cesta para atrapar leche!', 'Glisse le panier pour attraper le lait !', 'Schiebe den Korb für warme Milch!', 'Sposta il cestino per prendere il latte!');
  updateHud();
  measure();
  placePlayer();
  spawnItem();
  gameRafId = requestAnimationFrame(step);
}

// ================================================================
// GAME 2: Baby Memory (Memória do Bebé)
// ================================================================

const MEM_LEVELS = [
  { pairs: 3,  cols: 3, maxMoves: 8,  peekMs: 1200, timeS: 0,   label: ['First Smiles', 'Primeiros Sorrisos', 'Primeras Sonrisas', 'Premiers Sourires', 'Erstes Lächeln', 'Primi Sorrisi'] },
  { pairs: 4,  cols: 4, maxMoves: 10, peekMs: 1200, timeS: 0,   label: ['Cozy Nursery', 'Quartinho Fofo', 'Habitación Dulce', 'Chambre Douce', 'Kuschelzimmer', 'Cameretta Dolce'] },
  { pairs: 6,  cols: 3, maxMoves: 15, peekMs: 1300, timeS: 0,   label: ['Naptime Magic', 'Magia da Sesta', 'Magia de Siesta', 'Magie de Sieste', 'Schläfchen-Zauber', 'Magia della Nanna'] },
  { pairs: 6,  cols: 4, maxMoves: 14, peekMs: 1100, timeS: 0,   label: ['Sweet Lullaby', 'Embalar Suave', 'Dulce Nana', 'Douce Berceuse', 'Sanftes Lied', 'Dolce Ninna'] },
  { pairs: 8,  cols: 4, maxMoves: 20, peekMs: 1200, timeS: 0,   label: ['Sunny Routine', 'Rotina do Sol', 'Rutina del Sol', 'Routine Solaire', 'Sonnige Routine', 'Routine del Sole'] },
  { pairs: 8,  cols: 4, maxMoves: 18, peekMs: 950,  timeS: 0,   label: ['Quick Peek', 'Olhar Rápido', 'Mirada Rápida', 'Coup d\'Œil', 'Schneller Blick', 'Sguardo Veloce'] },
  { pairs: 10, cols: 4, maxMoves: 25, peekMs: 1100, timeS: 75,  label: ['Playroom Sprint', 'Corrida de Brincar', 'Carrera de Juegos', 'Sprint d\'Éveil', 'Spiel-Sprint', 'Sprint di Gioco'] },
  { pairs: 10, cols: 5, maxMoves: 23, peekMs: 950,  timeS: 68,  label: ['Starlight Pairs', 'Pares de Estrelas', 'Parejas Estelares', 'Paires d\'Étoiles', 'Sternen-Paare', 'Coppie di Stelle'] },
  { pairs: 12, cols: 4, maxMoves: 29, peekMs: 1000, timeS: 78,  label: ['Cloud Parade', 'Desfile das Nuvens', 'Desfile de Nubes', 'Parade des Nuages', 'Wolken-Parade', 'Sfilata di Nuvole'] },
  { pairs: 12, cols: 4, maxMoves: 27, peekMs: 850,  timeS: 72,  label: ['Rainbow Rush', 'Corrida Arco-Íris', 'Carrera Arcoíris', 'Course Arc-en-ciel', 'Regenbogen-Rennen', 'Corsa Arcobaleno'] },
  { pairs: 15, cols: 5, maxMoves: 35, peekMs: 800,  timeS: 95,  label: ['Memory Master', 'Mestre da Memória', 'Maestro Memoria', 'Maître Mémoire', 'Memory-Meister', 'Maestro Memory'] },
  { pairs: 15, cols: 5, maxMoves: 31, peekMs: 650,  timeS: 85,  label: ['Super Parents', 'Super Papás', 'Súper Papás', 'Super Parents', 'Super-Eltern', 'Super Genitori'] },
];

const MEM_ICONS = [
  { id: 'bottle', emoji: '🍼', msg: ['Warm milk, happy tummy!', 'Leitinho quentinho!', '¡Leche calentita!', 'Lait chaud, ventre heureux !', 'Warme Milch, frohes Bäuchlein!', 'Latte caldo, pancino felice!'] },
  { id: 'vitd', emoji: '☀️', msg: ['Daily Vitamin D sunshine!', 'Vitamina D diária a brilhar!', '¡Vitamina D diaria!', 'Vitamine D chaque jour !', 'Tägliches Vitamin D!', 'Vitamina D ogni giorno!'] },
  { id: 'teddy', emoji: '🧸', msg: ['Soft cuddle buddy!', 'Amigo fofinho de abraços!', '¡Abrazos suaves!', 'Doux doudou câlin !', 'Weicher Kuschelfreund!', 'Morbido amico di coccole!'] },
  { id: 'duck', emoji: '🐥', msg: ['Bath time giggles!', 'Risinhos na hora do banho!', '¡Risas en el baño!', 'Rires à l\'heure du bain !', 'Lachen in der Badewanne!', 'Risatine al bagnetto!'] },
  { id: 'moon', emoji: '🌙', msg: ['Sweet dreams under the moon!', 'Sonhos doces sob a lua!', '¡Dulces sueños!', 'Doux rêves sous la lune !', 'Süße Träume unterm Mond!', 'Sogni d\'oro sotto la luna!'] },
  { id: 'heart', emoji: '💗', msg: ['Endless love every day!', 'Amor sem fim todos os dias!', '¡Amor infinito!', 'Amour infini chaque jour !', 'Unendliche Liebe jeden Tag!', 'Amore infinito ogni giorno!'] },
  { id: 'star', emoji: '⭐', msg: ['Shining brighter every week!', 'A brilhar mais a cada semana!', '¡Brillando cada semana!', 'Tu brilles toujours plus !', 'Immer strahlender!', 'Sempre più luminoso!'] },
  { id: 'note', emoji: '🎵', msg: ['Soft lullaby magic!', 'Magia da canção de embalar!', '¡Canción de cuna!', 'Douce berceuse magique !', 'Sanftes Schlaflied!', 'Dolce ninna nanna!'] },
  { id: 'cloud', emoji: '☁️', msg: ['Floating on gentle clouds!', 'Nas nuvens fofinhas!', '¡En nubes suaves!', 'Sur un doux nuage !', 'Auf weichen Wolken!', 'Sulle nuvole soffici!'] },
  { id: 'sock', emoji: '🧦', msg: ['Tiny warm little toes!', 'Pezinhos quentinhos!', '¡Piecitos calentitos!', 'Petits petons bien chauds !', 'Kleine warme Füßchen!', 'Piedini piccoli al caldo!'] },
  { id: 'bow', emoji: '🎀', msg: ['Sweetest little bow!', 'Laço mais fofinho!', '¡El lazo más tierno!', 'Le plus joli ruban !', 'Süßeste Schleife!', 'Il fiocchetto più dolce!'] },
  { id: 'rainbow', emoji: '🌈', msg: ['Bright rainbow smiles!', 'Sorrisos de arco-íris!', '¡Sonrisas de arcoíris!', 'Sourires arc-en-ciel !', 'Regenbogen-Lächeln!', 'Sorrisi d\'arcobaleno!'] },
  { id: 'cupcake', emoji: '🧁', msg: ['Tiny celebration treat!', 'Docinho de festa!', '¡Dulce celebración!', 'Petite douceur de fête !', 'Kleiner Festtagsgruß!', 'Dolce momento di festa!'] },
  { id: 'balloon', emoji: '🎈', msg: ['Floating high with joy!', 'A voar de alegria!', '¡Flotando de alegría!', 'Tout léger de bonheur !', 'Schwebend vor Freude!', 'Leggero di gioia!'] },
  { id: 'butterfly', emoji: '🦋', msg: ['Gentle little flutter!', 'Voo tão delicado!', '¡Suave aleteo!', 'Tout doux papillon !', 'Zarter Schmetterling!', 'Dolce farfallina!'] },
  { id: 'crown', emoji: '👑', msg: ['Our tiny superstar!', 'A nossa super-estrela!', '¡Nuestra estrellita!', 'Notre petite star !', 'Unser kleiner Star!', 'La nostra stellina!'] },
];

function mountMemoryGame(ui, levelIndex) {
  const { stage, hudGoal, hudStat, hudScore, goalFill, msgEl, hintBtn } = ui;
  const cfg = MEM_LEVELS[levelIndex];
  const chosen = MEM_ICONS.slice(0, cfg.pairs);
  const deck = [];

  for (const item of chosen) {
    deck.push(item, item);
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = deck[i];

    deck[i] = deck[j];
    deck[j] = tmp;
  }

  const st = {
    matched: 0,
    moves: 0,
    combo: 0,
    hintUsed: false,
    peeking: true,
    locked: true,
    first: null,
    timeLeft: cfg.timeS || 0,
    done: false,
  };

  gameState = st;
  stage.className = 'game-stage mem-stage';

  const grid = add(stage, el('div', 'mem-grid' + (cfg.cols >= 5 ? ' dense' : '')));

  grid.style.gridTemplateColumns = `repeat(${cfg.cols}, minmax(0, 1fr))`;

  function updateHud() {
    hudGoal.textContent = `🧸 ${st.matched}/${cfg.pairs}`;
    hudStat.textContent = cfg.timeS > 0
      ? `⏱ ${Math.ceil(Math.max(0, st.timeLeft))}s · ${st.moves}/${cfg.maxMoves}`
      : T(`Moves ${st.moves}/${cfg.maxMoves}`, `Jogadas ${st.moves}/${cfg.maxMoves}`, `Movs ${st.moves}/${cfg.maxMoves}`, `Coups ${st.moves}/${cfg.maxMoves}`, `Züge ${st.moves}/${cfg.maxMoves}`, `Mosse ${st.moves}/${cfg.maxMoves}`);
    hudScore.textContent = (st.combo >= 2 ? `🔥x${st.combo} ` : '') + `★ ${Math.max(10, st.matched * 30 + st.combo * 5 - Math.max(0, st.moves - cfg.pairs) * 5)}`;
    goalFill.style.width = `${Math.round((st.matched * 100) / Math.max(1, cfg.pairs))}%`;
  }

  function tickClock() {
    if (gameState !== st || st.done || cfg.timeS <= 0) {
      return;
    }
    if (!st.peeking) {
      st.timeLeft -= 1;
      updateHud();
      if (st.timeLeft <= 0) {
        st.done = true;
        hintBtn.hidden = true;
        gameSfx('miss');
        gameShowOverlay(
          stage,
          false,
          0,
          T('Time flew by!', 'O tempo voou!', '¡El tiempo voló!', 'Le temps a filé !', 'Die Zeit verflog!', 'Il tempo è volato!'),
          T('So close! Try again to beat the clock.', 'Quase lá! Tenta de novo vencer o relógio.', '¡Casi! Intenta vencer al reloj.', 'Presque ! Réessaie contre le chrono.', 'Fast geschafft! Versuch es nochmal.', 'Quasi! Riprova contro il tempo.'),
          levelIndex,
          function () { gameOpen('baby_memory', levelIndex); }
        );
        return;
      }
    }
    gameAddTimeout(tickClock, 1000);
  }

  function finish() {
    st.done = true;
    hintBtn.hidden = true;
    const stars = st.moves <= cfg.maxMoves ? 3 : (st.moves <= cfg.maxMoves + 4 ? 2 : 1);
    const score = Math.max(20, cfg.pairs * 40 - Math.max(0, st.moves - cfg.pairs) * 6);

    gameRecordWin('baby_memory', levelIndex, stars, score);
    const name = gameBabyName();

    gameShowOverlay(
      stage,
      true,
      stars,
      T('All pairs matched!', 'Todos os pares encontrados!', '¡Todas las parejas encontradas!', 'Toutes les paires trouvées !', 'Alle Paare gefunden!', 'Tutte le coppie trovate!'),
      T(`${name} is clapping for you! ${st.moves} moves.`, `${name} está a bater palminhas! ${st.moves} jogadas.`, `¡${name} te aplaude! ${st.moves} movimientos.`, `${name} applaudit ! ${st.moves} coups.`, `${name} klatscht Beifall! ${st.moves} Züge.`, `${name} ti applaude! ${st.moves} mosse.`),
      levelIndex,
      function () { gameOpen('baby_memory', levelIndex); }
    );
  }

  const cardNodes = [];

  for (const item of deck) {
    const cardBtn = add(grid, el('button', 'mem-card flipped'));

    cardBtn.type = 'button';
    cardBtn.dataset.pairId = item.id;
    const inner = add(cardBtn, el('div', 'mem-inner'));

    add(inner, el('div', 'mem-front', '🤍'));
    add(inner, el('div', 'mem-back', item.emoji));
    cardNodes.push(cardBtn);

    cardBtn.addEventListener('click', function () {
      if (st.done || st.locked || st.peeking || cardBtn.classList.contains('flipped') || cardBtn.classList.contains('matched')) {
        return;
      }
      clickSound();
      cardBtn.classList.add('flipped');

      if (!st.first) {
        st.first = { node: cardBtn, item: item };
        return;
      }

      const prev = st.first;

      st.first = null;
      st.moves++;

      if (prev.item.id === item.id) {
        prev.node.classList.add('matched');
        cardBtn.classList.add('matched');
        st.matched++;
        st.combo++;
        gameSfx(st.combo >= 2 ? 'combo' : 'match');
        msgEl.textContent = (st.combo >= 2 ? `🔥 x${st.combo} · ` : '') + TL(...item.msg);
        updateHud();
        if (st.matched >= cfg.pairs) {
          gameAddTimeout(finish, 340);
        }
      } else {
        st.combo = 0;
        st.locked = true;
        prev.node.classList.add('shake');
        cardBtn.classList.add('shake');
        gameSfx('miss');
        updateHud();
        gameAddTimeout(function () {
          prev.node.classList.remove('flipped', 'shake');
          cardBtn.classList.remove('flipped', 'shake');
          st.locked = false;
        }, 620);
      }
    });
  }

  // Free Hint button (highlights 1 unmatched pair briefly)
  hintBtn.hidden = false;
  hintBtn.disabled = false;
  hintBtn.addEventListener('click', function () {
    if (st.hintUsed || st.done || st.peeking) {
      return;
    }
    const unmatched = cardNodes.filter(function (n) {
      return !n.classList.contains('matched');
    });

    if (unmatched.length < 2) {
      return;
    }
    const targetId = unmatched[0].dataset.pairId;
    const pair = unmatched.filter(function (n) {
      return n.dataset.pairId === targetId;
    }).slice(0, 2);

    st.hintUsed = true;
    hintBtn.disabled = true;
    gameSfx('power');
    for (const c of pair) {
      c.classList.add('hint-glow');
    }
    gameAddTimeout(function () {
      for (const c of pair) {
        c.classList.remove('hint-glow');
      }
    }, 950);
  });

  // Brief Peek preview at start of level
  msgEl.textContent = T('Peek! Memorise the pairs...', 'Espreita! Memoriza os pares...', '¡Memoriza las parejas!', 'Mémorise vite les paires !', 'Merke dir die Paare!', 'Memorizza le coppie!');
  updateHud();
  gameAddTimeout(function () {
    if (gameState !== st || st.done) {
      return;
    }
    for (const n of cardNodes) {
      n.classList.remove('flipped');
    }
    st.peeking = false;
    st.locked = false;
    msgEl.textContent = T(
      'Tap two cards to find cute matching pairs!',
      'Toca em duas cartas para encontrar pares iguais!',
      '¡Toca dos cartas para encontrar parejas!',
      'Touche deux cartes pour trouver les paires !',
      'Tippe zwei Karten an, um Paare zu finden!',
      'Tocca due carte per trovare le coppie!'
    );
    if (cfg.timeS > 0) {
      gameAddTimeout(tickClock, 1000);
    }
  }, cfg.peekMs);
}

// ================================================================
// GAME 3: Bubble Giggles (Bolinhas de Sorrisos)
// ================================================================

const BUBBLE_LEVELS = [
  { targets: { heart: 8 },                         timeS: 30, speed: 62,  spawnMs: 680, sleepChance: 0,    rainbowChance: 0,    scale: 1.00, label: ['Heart Bubbles', 'Bolinhas de Coração', 'Burbujas de Corazón', 'Bulles Cœur', 'Herz-Blasen', 'Bolle Cuore'] },
  { targets: { heart: 6, star: 5 },                timeS: 34, speed: 74,  spawnMs: 610, sleepChance: 0,    rainbowChance: 0.08, scale: 1.00, label: ['Sparkle Giggles', 'Estrelas e Risos', 'Estrellas y Risas', 'Étoiles et Rires', 'Glitzer-Kichern', 'Stelle e Risate'] },
  { targets: { star: 6, note: 6 },                 timeS: 35, speed: 86,  spawnMs: 550, sleepChance: 0.14, rainbowChance: 0.09, scale: 0.96, label: ['Lullaby Bubbles', 'Bolinhas Musicais', 'Burbujas Musicales', 'Bulles Berceuse', 'Schlaflied-Blasen', 'Bolle Musicali'] },
  { targets: { vitd: 5, heart: 7 },                timeS: 36, speed: 96,  spawnMs: 500, sleepChance: 0.18, rainbowChance: 0.10, scale: 0.94, label: ['Sunny Bubbles', 'Sol e Sorrisos', 'Sol y Sonrisas', 'Soleil et Sourires', 'Sonnen-Blasen', 'Bolle di Sole'] },
  { targets: { vitd: 6, star: 6, note: 5 },        timeS: 38, speed: 108, spawnMs: 455, sleepChance: 0.21, rainbowChance: 0.10, scale: 0.92, label: ['Rainbow Bath', 'Banho Arco-Íris', 'Baño Arcoíris', 'Bain Arc-en-ciel', 'Regenbogen-Bad', 'Bagnetto Arcobaleno'] },
  { targets: { heart: 8, note: 7, vitd: 5 },       timeS: 38, speed: 118, spawnMs: 420, sleepChance: 0.23, rainbowChance: 0.10, scale: 0.90, label: ['Foam Fiesta', 'Festa de Espuma', 'Fiesta de Espuma', 'Fête de Mousse', 'Schaum-Party', 'Festa di Schiuma'] },
  { targets: { star: 9, note: 8, vitd: 6 },        timeS: 40, speed: 128, spawnMs: 390, sleepChance: 0.26, rainbowChance: 0.09, scale: 0.88, label: ['Fizzy Breeze', 'Brisa de Bolinhas', 'Brisa Burbujeante', 'Brise Pétillante', 'Sprudel-Brise', 'Brezza Frizzante'] },
  { targets: { heart: 9, star: 8, vitd: 7 },       timeS: 40, speed: 138, spawnMs: 360, sleepChance: 0.28, rainbowChance: 0.09, scale: 0.86, label: ['Golden Splash', 'Salpico Dourado', 'Salpicadura Dorada', 'Éclat Doré', 'Gold-Spritzer', 'Schizzi d\'Oro'] },
  { targets: { heart: 7, star: 7, note: 7, vitd: 6 }, timeS: 42, speed: 148, spawnMs: 335, sleepChance: 0.30, rainbowChance: 0.09, scale: 0.84, label: ['Quadruple Pop', 'Quatro em Um', 'Cuatro Objetivos', 'Quatre Cibles', 'Vierer-Pop', 'Quattro Obiettivi'] },
  { targets: { heart: 8, star: 8, note: 8, vitd: 7 }, timeS: 42, speed: 158, spawnMs: 310, sleepChance: 0.32, rainbowChance: 0.08, scale: 0.82, label: ['Bubble Storm', 'Tempestade de Bolas', 'Tormenta de Burbujas', 'Tempête de Bulles', 'Blasen-Sturm', 'Tempesta di Bolle'] },
  { targets: { heart: 9, star: 9, note: 8, vitd: 8 }, timeS: 43, speed: 168, spawnMs: 290, sleepChance: 0.33, rainbowChance: 0.08, scale: 0.80, label: ['Turbo Giggles', 'Risos Turbo', 'Risas Turbo', 'Rires Turbo', 'Turbo-Kichern', 'Risate Turbo'] },
  { targets: { heart: 10, star: 10, note: 10, vitd: 9 }, timeS: 45, speed: 176, spawnMs: 270, sleepChance: 0.35, rainbowChance: 0.08, scale: 0.78, label: ['Bubble Champion', 'Campeão das Bolas', 'Campeón Burbujas', 'Champion des Bulles', 'Blasen-Champion', 'Campione di Bolle'] },
];

const BUBBLE_EMOJI = {
  heart: '💖',
  star: '⭐',
  note: '🎵',
  vitd: '☀️',
  smile: '😊',
  sleep: '😴',
  rainbow: '🌈',
};

function mountBubbleGame(ui, levelIndex) {
  const { stage, hudGoal, hudStat, hudScore, goalFill, msgEl, pauseBtn } = ui;
  const cfg = BUBBLE_LEVELS[levelIndex];
  const got = {};
  const targetKeys = Object.keys(cfg.targets);
  const totalGoal = targetKeys.reduce(function (s, k) { return s + cfg.targets[k]; }, 0);

  for (const k of targetKeys) {
    got[k] = 0;
  }

  const st = {
    running: true,
    paused: false,
    timeLeft: cfg.timeS,
    score: 0,
    combo: 0,
    bubbles: [],
    spawnAcc: 0,
    lastTs: 0,
    w: 320,
    h: 390,
  };

  gameState = st;
  stage.className = 'game-stage bubble-stage';

  // Live countdown bar at top of bubble stage
  const timeBar = add(stage, el('div', 'bubble-time-bar'));
  const timeFill = add(timeBar, el('div', 'bubble-time-fill'));
  const floatLayer = add(stage, el('div', 'game-float-layer'));
  const pausedBadge = add(stage, el('div', 'game-paused-badge', T('Paused', 'Em pausa', 'En pausa', 'En pause', 'Pausiert', 'In pausa')));

  pausedBadge.hidden = true;

  function spawnPopFx(x, y, text, cls) {
    const ring = add(floatLayer, el('span', 'bubble-ring ' + (cls || '')));

    ring.style.left = x + 'px';
    ring.style.top = y + 'px';
    const node = add(floatLayer, el('span', 'bubble-pop-fx ' + (cls || ''), text));

    node.style.left = x + 'px';
    node.style.top = y + 'px';
    gameAddTimeout(function () {
      ring.remove();
      node.remove();
    }, 680);
  }

  function updateHud() {
    let doneGoal = 0;

    hudGoal.textContent = targetKeys.map(function (k) {
      const val = Math.min(got[k], cfg.targets[k]);

      doneGoal += val;
      return `${BUBBLE_EMOJI[k]} ${val}/${cfg.targets[k]}`;
    }).join(' · ');
    hudStat.textContent = `⏱ ${Math.ceil(Math.max(0, st.timeLeft))}s`;
    hudScore.textContent = (st.combo >= 3 ? `🔥x${st.combo} ` : '') + `★ ${st.score}`;
    goalFill.style.width = `${Math.round((doneGoal * 100) / Math.max(1, totalGoal))}%`;

    const pct = clamp((st.timeLeft / cfg.timeS) * 100, 0, 100);

    timeFill.style.width = `${pct.toFixed(1)}%`;
    timeFill.classList.toggle('warn', pct < 45 && pct >= 20);
    timeFill.classList.toggle('low', pct < 20);
  }

  function isGoalDone() {
    return targetKeys.every(function (k) {
      return got[k] >= cfg.targets[k];
    });
  }

  function measure() {
    const rect = stage.getBoundingClientRect();

    if (rect.width > 0 && rect.height > 0) {
      st.w = rect.width;
      st.h = rect.height;
    }
  }

  pauseBtn.hidden = false;
  pauseBtn.addEventListener('click', function () {
    if (!st.running) {
      return;
    }
    clickSound();
    st.paused = !st.paused;
    st.lastTs = 0;
    pausedBadge.hidden = !st.paused;
    pauseBtn.textContent = st.paused ? '▶' : '⏸';
    if (!st.paused) {
      gameRafId = requestAnimationFrame(step);
    }
  });

  function finish(won) {
    st.running = false;
    gameRafId = 0;
    pauseBtn.hidden = true;
    const name = gameBabyName();

    if (won) {
      const ratio = st.timeLeft / cfg.timeS;
      const stars = ratio >= 0.35 ? 3 : (ratio >= 0.15 ? 2 : 1);

      gameRecordWin('bubble_pop', levelIndex, stars, st.score);
      gameShowOverlay(
        stage,
        true,
        stars,
        T('Giggles everywhere!', 'Só gargalhadas fofas!', '¡Risas por todas partes!', 'Des fous rires partout !', 'Überall fröhliches Kichern!', 'Risatine ovunque!'),
        T(`${name} loved those bubbles! Score: ${st.score}`, `${name} adorou as bolinhas! Pontos: ${st.score}`, `¡A ${name} le encantaron! Puntos: ${st.score}`, `${name} a adoré ces bulles ! Score : ${st.score}`, `${name} hat die Blasen geliebt! Punkte: ${st.score}`, `${name} ha adorato le bolle! Punti: ${st.score}`),
        levelIndex,
        function () { gameOpen('bubble_pop', levelIndex); }
      );
    } else {
      gameSfx('miss');
      gameShowOverlay(
        stage,
        false,
        0,
        T('Time flew by!', 'O tempo voou!', '¡El tiempo voló!', 'Le temps a filé !', 'Die Zeit verflog!', 'Il tempo è volato!'),
        T('Pop the target bubbles shown at the top and try again!', 'Rebenta as bolinhas indicadas no topo e tenta de novo!', '¡Explota las burbujas indicadas arriba!', 'Éclate les bulles affichées en haut et réessaie !', 'Lass die Ziel-Blasen oben platzen!', 'Scoppia le bolle indicate in alto e riprova!'),
        levelIndex,
        function () { gameOpen('bubble_pop', levelIndex); }
      );
    }
  }

  function pickKind() {
    const r = Math.random();

    if (cfg.rainbowChance > 0 && r < cfg.rainbowChance) {
      return 'rainbow';
    }
    if (cfg.sleepChance > 0 && r < cfg.rainbowChance + cfg.sleepChance) {
      return 'sleep';
    }
    const needing = targetKeys.filter(function (k) {
      return got[k] < cfg.targets[k];
    });

    if (needing.length > 0 && Math.random() < 0.72) {
      return needing[Math.floor(Math.random() * needing.length)];
    }
    return Math.random() < 0.5 ? targetKeys[Math.floor(Math.random() * targetKeys.length)] : 'smile';
  }

  function popBubble(bubble, fromRainbow) {
    if (!st.running || st.paused || bubble.popped) {
      return;
    }
    bubble.popped = true;
    const x = bubble.x * st.w;
    const y = bubble.y;

    bubble.node.remove();
    const idx = st.bubbles.indexOf(bubble);

    if (idx >= 0) {
      st.bubbles.splice(idx, 1);
    }

    if (bubble.kind === 'sleep') {
      st.combo = 0;
      st.timeLeft = Math.max(0, st.timeLeft - 3);
      gameSfx('miss');
      spawnPopFx(x, y, 'Shhh! -3s', 'bad');
      msgEl.textContent = T('Shhh! Let sleepy bubbles drift peacefully.', 'Shhh! Deixa as bolinhas a dormir em paz.', '¡Shhh! Deja dormir esas burbujas.', 'Chut ! Laisse les bulles endormies.', 'Pst! Schlafende Blasen in Ruhe lassen.', 'Shhh! Lascia dormire le bolle.');
    } else if (bubble.kind === 'rainbow') {
      st.timeLeft = Math.min(cfg.timeS, st.timeLeft + 5);
      st.score += 30;
      gameSfx('power');
      spawnPopFx(x, y, '🌈 +5s!', 'sun');
      msgEl.textContent = T('Rainbow bonus! +5s & extra pops!', 'Bónus arco-íris! +5s e rebenta mais!', '¡Bono arcoíris! +5s!', 'Bonus arc-en-ciel ! +5s !', 'Regenbogen-Bonus! +5s!', 'Bonus arcobaleno! +5s!');
      const extras = st.bubbles.filter(function (b) {
        return targetKeys.indexOf(b.kind) >= 0;
      }).slice(0, 2);

      for (const eb of extras) {
        popBubble(eb, true);
      }
    } else if (targetKeys.indexOf(bubble.kind) >= 0) {
      got[bubble.kind]++;
      st.combo++;
      const pts = 10 + Math.min(20, st.combo * 2);

      st.score += pts;
      if (!fromRainbow) {
        gameSfx(st.combo >= 3 ? 'combo' : 'pop');
      }
      spawnPopFx(x, y, `Pop! +${pts}`, 'good');
      if (st.combo >= 3 && st.combo % 3 === 0) {
        msgEl.textContent = gamePickEncourage();
      }
    } else {
      st.score += 5;
      if (!fromRainbow) {
        gameSfx('pop');
      }
      spawnPopFx(x, y, 'Hehe! +5', 'soft');
    }
    updateHud();
    if (isGoalDone()) {
      finish(true);
    }
  }

  function spawnBubble() {
    const kind = pickKind();
    const scale = cfg.scale || 1;
    const size = Math.round((kind === 'rainbow' ? 58 : (50 + Math.random() * 14)) * scale);
    const node = add(stage, el('button', 'bubble-orb ' + kind, BUBBLE_EMOJI[kind]));

    node.type = 'button';
    node.style.width = size + 'px';
    node.style.height = size + 'px';
    const b = {
      kind: kind,
      x: 0.12 + Math.random() * 0.76,
      y: st.h + size,
      speed: cfg.speed * (0.85 + Math.random() * 0.35),
      phase: Math.random() * 6.28,
      size: size,
      popped: false,
      node: node,
    };

    node.style.left = (b.x * st.w) + 'px';
    node.style.top = b.y + 'px';
    node.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      popBubble(b, false);
    });
    st.bubbles.push(b);
  }

  function step(ts) {
    if (!st.running || st.paused || gameState !== st) {
      return;
    }
    if (!st.lastTs) {
      st.lastTs = ts;
    }
    const dt = Math.min(0.05, Math.max(0.001, (ts - st.lastTs) / 1000));

    st.lastTs = ts;
    measure();
    st.timeLeft -= dt;
    if (st.timeLeft <= 0) {
      st.timeLeft = 0;
      updateHud();
      finish(false);
      return;
    }

    st.spawnAcc += dt * 1000;
    if (st.spawnAcc >= cfg.spawnMs && st.bubbles.length < 11) {
      st.spawnAcc = 0;
      spawnBubble();
    }

    for (let i = st.bubbles.length - 1; i >= 0; i--) {
      const b = st.bubbles[i];

      b.y -= b.speed * dt;
      b.phase += dt * 2.1;
      const sway = Math.sin(b.phase) * 0.025;
      const px = clamp((b.x + sway) * st.w, b.size / 2 + 4, Math.max(b.size / 2 + 4, st.w - b.size / 2 - 4));

      b.node.style.left = px + 'px';
      b.node.style.top = b.y + 'px';
      if (b.y < -b.size - 10) {
        b.node.remove();
        st.bubbles.splice(i, 1);
      }
    }

    updateHud();
    gameRafId = requestAnimationFrame(step);
  }

  msgEl.textContent = cfg.sleepChance > 0
    ? T('Pop targets & 🌈 bonus! Avoid sleepy 😴.', 'Rebenta as certas e as 🌈! Evita as 😴.', '¡Objetivo y 🌈! Evita las 😴.', 'Cibles et 🌈 ! Évite les 😴.', 'Ziel & 🌈 antippen! Meide die 😴.', 'Obiettivo e 🌈! Evita le 😴.')
    : T('Tap the floating target bubbles!', 'Toca nas bolinhas flutuantes do objetivo!', '¡Toca las burbujas flotantes!', 'Touche les bulles flottantes !', 'Tippe die Ziel-Blasen an!', 'Tocca le bolle galleggianti!');
  measure();
  for (let k = 0; k < 4; k++) {
    spawnBubble();
    st.bubbles[st.bubbles.length - 1].y = st.h * (0.4 + k * 0.14);
  }
  updateHud();
  gameRafId = requestAnimationFrame(step);
}

// ================================================================
// Game Page Renderer
// ================================================================

function gameLevelLabel(gameId, idx) {
  if (gameId === 'milk_catch') {
    return TL(...CATCH_LEVELS[idx].label);
  }
  if (gameId === 'baby_memory') {
    return TL(...MEM_LEVELS[idx].label);
  }
  if (gameId === 'teddy_sling' && typeof SLING_LEVELS !== 'undefined') {
    return TL(...SLING_LEVELS[idx].label);
  }
  if (gameId === 'super_baby' && typeof MARIO_LEVELS !== 'undefined') {
    return TL(...MARIO_LEVELS[idx].label);
  }
  return TL(...BUBBLE_LEVELS[idx].label);
}

function gamePageShow(root) {
  gameCleanup();
  const def = gameDef(activeGameId);
  const prog = gameProgress(def.id);

  activeGameLevel = clamp(activeGameLevel, 0, prog.unlocked - 1);

  const shell = add(root, el('div', 'game-shell'));

  // Header row: game title + utility action (Hint / Pause) + Switch
  const topBar = add(shell, el('div', 'game-topbar'));
  const titleWrap = add(topBar, el('div', 'game-title-wrap'));

  add(titleWrap, el('span', 'game-top-emoji', def.emoji));
  const titleInfo = add(titleWrap, el('div', ''));

  add(titleInfo, el('div', 'body', def.title()));
  add(titleInfo, el('div', 'small muted', `${T('Level', 'Nível', 'Nivel', 'Niveau', 'Level', 'Livello')} ${activeGameLevel + 1}: ${gameLevelLabel(def.id, activeGameLevel)}`));

  const topActions = add(topBar, el('div', 'game-top-actions'));
  const pauseBtn = button(topActions, 'soft small-btn game-icon-btn', '⏸', null);
  const hintBtn = button(topActions, 'soft small-btn game-icon-btn', '💡', null);

  pauseBtn.hidden = true;
  pauseBtn.setAttribute('aria-label', T('Pause', 'Pausa', 'Pausa', 'Pause', 'Pause', 'Pausa'));
  hintBtn.hidden = true;
  hintBtn.setAttribute('aria-label', T('Hint', 'Dica', 'Pista', 'Indice', 'Tipp', 'Indizio'));
  button(topActions, 'soft small-btn', T('Switch', 'Trocar', 'Cambiar', 'Changer', 'Wechseln', 'Cambia'), function () {
    clickSound();
    gamesMenuShow();
  });

  // Scrollable level selector pills (1..12)
  const lvRow = add(shell, el('div', 'game-levels'));
  let activeLvBtn = null;

  for (let i = 0; i < GAME_LEVELS; i++) {
    const unlocked = i < prog.unlocked;
    const active = i === activeGameLevel;
    const btn = add(lvRow, el('button', 'game-lv-pill' + (active ? ' on' : '') + (!unlocked ? ' locked' : '')));

    btn.type = 'button';
    btn.disabled = !unlocked;
    add(btn, el('span', 'lv-num', String(i + 1)));
    add(btn, el('span', 'lv-stars', unlocked ? gameStarsText(prog.stars[i]) : '🔒'));
    if (unlocked) {
      btn.addEventListener('click', function () {
        clickSound();
        gameOpen(def.id, i);
      });
    }
    if (active) {
      activeLvBtn = btn;
    }
  }
  if (activeLvBtn && activeLvBtn.scrollIntoView) {
    requestAnimationFrame(function () {
      activeLvBtn.scrollIntoView({ inline: 'center', block: 'nearest' });
    });
  }

  // Objective HUD + live goal progress bar + cute message banner
  const hud = add(shell, el('div', 'card game-hud'));
  const hudGoal = add(hud, el('span', 'game-hud-goal', ''));
  const hudStat = add(hud, el('span', 'game-hud-stat', ''));
  const hudScore = add(hud, el('span', 'game-hud-score', ''));
  const goalBar = add(shell, el('div', 'game-goal-bar'));
  const goalFill = add(goalBar, el('div', 'game-goal-fill'));
  const msgEl = label(shell, 'small muted center game-msg', '');

  // Playfield
  const stage = add(shell, el('div', 'game-stage'));
  const ui = {
    stage: stage,
    hudGoal: hudGoal,
    hudStat: hudStat,
    hudScore: hudScore,
    goalFill: goalFill,
    msgEl: msgEl,
    pauseBtn: pauseBtn,
    hintBtn: hintBtn,
  };

  if (def.id === 'milk_catch') {
    mountCatchGame(ui, activeGameLevel);
  } else if (def.id === 'baby_memory') {
    mountMemoryGame(ui, activeGameLevel);
  } else if (def.id === 'teddy_sling' && typeof mountSlingGame === 'function') {
    mountSlingGame(ui, activeGameLevel);
  } else if (def.id === 'super_baby' && typeof mountMarioGame === 'function') {
    mountMarioGame(ui, activeGameLevel);
  } else {
    mountBubbleGame(ui, activeGameLevel);
  }
}

pageRegister('game', {
  icon: 'art_games',
  title: function () {
    return T('Games', 'Jogos', 'Juegos', 'Jeux', 'Spiele', 'Giochi');
  },
  note: function () {
    return gamesMenuSummary();
  },
  show: gamePageShow,
});
