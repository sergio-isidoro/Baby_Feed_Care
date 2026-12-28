'use strict';

// ================================================================
// GAME 4: Teddy Slingshot (Angry-Birds-style physics, 12 levels)
// ================================================================

const SLING_W = 360;
const SLING_H = 330;
const SLING_GROUND = 294;
const SLING_ANCHOR_X = 68;
const SLING_ANCHOR_Y = 224;
const SLING_MAX_PULL = 66;
const SLING_LAUNCH_K = 8.1;
const SLING_G = 510;

// Helper constructors to keep 12 tower layouts crisp and readable
function sbBlock(x, y, w, h, mat) {
  return { x: x, y: y, w: w, h: h, mat: mat || 'wood' };
}
function sbCloud(x, y, r) {
  return { x: x, y: y, r: r || 13 };
}

const SLING_LEVELS = [
  {
    ammo: ['teddy', 'teddy', 'teddy'], wind: 0, theme: 'morning',
    label: ['Foam Arch', 'Arco de Espuma', 'Arco de Espuma', 'Arche Mousse', 'Schaum-Bogen', 'Arco Morbido'],
    blocks: [
      sbBlock(218, 250, 14, 44, 'foam'), sbBlock(274, 250, 14, 44, 'foam'),
      sbBlock(212, 236, 82, 14, 'foam'),
    ],
    clouds: [sbCloud(253, 278)],
  },
  {
    ammo: ['teddy', 'duck', 'teddy'], wind: 0, theme: 'day',
    label: ['Twin Pillows', 'Duas Almofadas', 'Dos Almohadas', 'Deux Coussins', 'Zwei Kissen', 'Due Cuscini'],
    blocks: [
      sbBlock(200, 250, 14, 44, 'wood'), sbBlock(244, 250, 14, 44, 'wood'), sbBlock(196, 236, 66, 14, 'foam'),
      sbBlock(276, 250, 14, 44, 'wood'), sbBlock(318, 250, 14, 44, 'wood'), sbBlock(272, 236, 64, 14, 'foam'),
    ],
    clouds: [sbCloud(229, 278), sbCloud(304, 278)],
  },
  {
    ammo: ['teddy', 'duck', 'star'], wind: 0, theme: 'pastel',
    label: ['Duck Dash', 'Patinho Veloz', 'Patito Veloz', 'Canard Rapide', 'Flitzer-Ente', 'Paperella Veloce'],
    blocks: [
      sbBlock(212, 248, 14, 46, 'wood'), sbBlock(270, 248, 14, 46, 'wood'), sbBlock(206, 234, 84, 14, 'wood'),
      sbBlock(222, 194, 14, 40, 'foam'), sbBlock(260, 194, 14, 40, 'foam'), sbBlock(218, 180, 60, 14, 'foam'),
    ],
    clouds: [sbCloud(248, 278), sbCloud(248, 220)],
  },
  {
    ammo: ['teddy', 'star', 'duck', 'teddy'], wind: 0, theme: 'day',
    label: ['Bouncy Crib', 'Berço Saltitão', 'Cuna Saltarina', 'Berceau Rebond', 'Hüpf-Bettchen', 'Culla Elastica'],
    blocks: [
      sbBlock(162, 274, 46, 20, 'pillow'),
      sbBlock(236, 246, 14, 48, 'wood'), sbBlock(292, 246, 14, 48, 'wood'), sbBlock(232, 232, 78, 14, 'wood'),
      sbBlock(244, 192, 14, 40, 'wood'), sbBlock(284, 192, 14, 40, 'wood'), sbBlock(240, 178, 62, 14, 'foam'),
    ],
    clouds: [sbCloud(271, 278), sbCloud(271, 218), sbCloud(271, 164)],
  },
  {
    ammo: ['star', 'duck', 'teddy', 'teddy'], wind: 0, theme: 'morning',
    label: ['Toy Pyramid', 'Pirâmide Fofa', 'Pirámide Tierna', 'Pyramide Douce', 'Spiel-Pyramide', 'Piramide Dolce'],
    blocks: [
      sbBlock(198, 250, 14, 44, 'wood'), sbBlock(252, 250, 14, 44, 'wood'), sbBlock(306, 250, 14, 44, 'wood'),
      sbBlock(194, 236, 76, 14, 'wood'), sbBlock(250, 236, 76, 14, 'wood'),
      sbBlock(224, 196, 14, 40, 'wood'), sbBlock(280, 196, 14, 40, 'wood'),
      sbBlock(220, 182, 78, 14, 'foam'),
    ],
    clouds: [sbCloud(232, 278), sbCloud(286, 278), sbCloud(259, 222)],
  },
  {
    ammo: ['teddy', 'duck', 'star', 'duck'], wind: 0, theme: 'pastel',
    label: ['Stone Guard', 'Guarda de Pedra', 'Guardia de Piedra', 'Garde Pierre', 'Stein-Wächter', 'Guardia Pietra'],
    blocks: [
      sbBlock(198, 236, 16, 58, 'stone'),
      sbBlock(236, 248, 14, 46, 'wood'), sbBlock(292, 248, 14, 46, 'wood'), sbBlock(232, 234, 78, 14, 'wood'),
      sbBlock(244, 194, 14, 40, 'foam'), sbBlock(284, 194, 14, 40, 'foam'), sbBlock(240, 180, 62, 14, 'foam'),
    ],
    clouds: [sbCloud(271, 278), sbCloud(271, 220), sbCloud(326, 278)],
  },
  {
    ammo: ['star', 'duck', 'star', 'teddy'], wind: 0, theme: 'night',
    label: ['Starlight Keep', 'Torre da Lua', 'Torre Lunar', 'Tour Lunaire', 'Mondschein-Turm', 'Torre Lunare'],
    blocks: [
      sbBlock(190, 250, 14, 44, 'stone'), sbBlock(240, 250, 14, 44, 'wood'), sbBlock(186, 236, 72, 14, 'wood'),
      sbBlock(272, 250, 14, 44, 'wood'), sbBlock(322, 250, 14, 44, 'stone'), sbBlock(268, 236, 72, 14, 'wood'),
      sbBlock(218, 196, 14, 40, 'wood'), sbBlock(292, 196, 14, 40, 'wood'),
      sbBlock(214, 182, 96, 14, 'foam'),
    ],
    clouds: [sbCloud(222, 278), sbCloud(304, 278), sbCloud(262, 222), sbCloud(262, 168)],
  },
  {
    ammo: ['duck', 'star', 'duck', 'teddy'], wind: -3.2, theme: 'day',
    label: ['Gentle Breeze', 'Vento Travesso', 'Brisa Traviesa', 'Brise Coquine', 'Freche Brise', 'Brezza Birichina'],
    blocks: [
      sbBlock(206, 248, 14, 46, 'wood'), sbBlock(258, 248, 14, 46, 'wood'), sbBlock(202, 234, 74, 14, 'stone'),
      sbBlock(214, 192, 14, 42, 'wood'), sbBlock(250, 192, 14, 42, 'wood'), sbBlock(210, 178, 58, 14, 'foam'),
      sbBlock(294, 248, 14, 46, 'wood'), sbBlock(332, 248, 14, 46, 'wood'), sbBlock(290, 234, 60, 14, 'foam'),
    ],
    clouds: [sbCloud(239, 278), sbCloud(239, 220), sbCloud(320, 278)],
    shield: { x: 162, y: 175, w: 12, h: 48, amp: 44, speed: 1.9 },
  },
  {
    ammo: ['star', 'duck', 'star', 'teddy'], wind: 3.6, theme: 'pastel',
    label: ['Pillow Bridge', 'Ponte Almofada', 'Puente Almohada', 'Pont Coussin', 'Kissen-Brücke', 'Ponte Cuscino'],
    blocks: [
      sbBlock(148, 274, 42, 20, 'pillow'),
      sbBlock(204, 248, 14, 46, 'stone'), sbBlock(264, 248, 14, 46, 'stone'), sbBlock(200, 234, 82, 14, 'wood'),
      sbBlock(216, 192, 14, 42, 'wood'), sbBlock(252, 192, 14, 42, 'wood'), sbBlock(212, 178, 58, 14, 'wood'),
      sbBlock(296, 230, 14, 64, 'stone'), sbBlock(292, 216, 56, 14, 'foam'),
    ],
    clouds: [sbCloud(241, 278), sbCloud(241, 220), sbCloud(241, 164), sbCloud(326, 278)],
    shield: { x: 178, y: 158, w: 12, h: 44, amp: 52, speed: 2.2 },
  },
  {
    ammo: ['star', 'duck', 'duck', 'star', 'teddy'], wind: -4.2, theme: 'night',
    label: ['Cloud Fortress', 'Fortaleza Nuvem', 'Fortaleza Nube', 'Forteresse Nuage', 'Wolken-Festung', 'Fortezza Nuvola'],
    blocks: [
      sbBlock(186, 248, 14, 46, 'stone'), sbBlock(236, 248, 14, 46, 'stone'), sbBlock(182, 234, 72, 14, 'stone'),
      sbBlock(274, 248, 14, 46, 'stone'), sbBlock(324, 248, 14, 46, 'stone'), sbBlock(270, 234, 72, 14, 'stone'),
      sbBlock(196, 192, 14, 42, 'wood'), sbBlock(228, 192, 14, 42, 'wood'), sbBlock(192, 178, 54, 14, 'wood'),
      sbBlock(284, 192, 14, 42, 'wood'), sbBlock(316, 192, 14, 42, 'wood'), sbBlock(280, 178, 54, 14, 'wood'),
    ],
    clouds: [sbCloud(218, 278), sbCloud(306, 278), sbCloud(219, 220), sbCloud(307, 220)],
    shield: { x: 156, y: 162, w: 12, h: 50, amp: 54, speed: 2.4 },
  },
  {
    ammo: ['star', 'duck', 'star', 'duck', 'teddy'], wind: 4.6, theme: 'morning',
    label: ['Windy Citadel', 'Cidadela do Vento', 'Ciudadela Viento', 'Citadelle Venteuse', 'Wind-Zitadelle', 'Cittadella Vento'],
    blocks: [
      sbBlock(188, 248, 14, 46, 'stone'), sbBlock(236, 248, 14, 46, 'wood'), sbBlock(284, 248, 14, 46, 'wood'), sbBlock(332, 248, 14, 46, 'stone'),
      sbBlock(184, 234, 70, 14, 'stone'), sbBlock(280, 234, 70, 14, 'stone'),
      sbBlock(228, 192, 14, 42, 'wood'), sbBlock(292, 192, 14, 42, 'wood'), sbBlock(224, 178, 86, 14, 'wood'),
      sbBlock(244, 138, 14, 40, 'foam'), sbBlock(278, 138, 14, 40, 'foam'), sbBlock(240, 124, 56, 14, 'foam'),
    ],
    clouds: [sbCloud(218, 278), sbCloud(266, 278), sbCloud(314, 278), sbCloud(267, 220), sbCloud(267, 164)],
    shield: { x: 156, y: 152, w: 12, h: 54, amp: 56, speed: 2.6 },
  },
  {
    ammo: ['star', 'duck', 'star', 'duck', 'star'], wind: -5.2, theme: 'rainbow',
    label: ['Royal Cloud Boss', 'Castelo Real', 'Castillo Real', 'Château Royal', 'Königs-Schloss', 'Castello Reale'],
    blocks: [
      sbBlock(180, 248, 14, 46, 'stone'), sbBlock(226, 248, 14, 46, 'stone'), sbBlock(276, 248, 14, 46, 'stone'), sbBlock(326, 248, 14, 46, 'stone'),
      sbBlock(176, 234, 68, 14, 'stone'), sbBlock(222, 234, 72, 14, 'wood'), sbBlock(272, 234, 72, 14, 'stone'),
      sbBlock(198, 192, 14, 42, 'wood'), sbBlock(248, 192, 14, 42, 'stone'), sbBlock(298, 192, 14, 42, 'wood'),
      sbBlock(194, 178, 122, 14, 'wood'),
      sbBlock(228, 138, 14, 40, 'wood'), sbBlock(274, 138, 14, 40, 'wood'), sbBlock(224, 124, 68, 14, 'foam'),
    ],
    clouds: [sbCloud(210, 278), sbCloud(258, 278), sbCloud(308, 278), sbCloud(232, 220), sbCloud(284, 220), sbCloud(258, 164)],
    shield: { x: 148, y: 150, w: 12, h: 56, amp: 58, speed: 2.9 },
  },
];

const SLING_MAT_STYLE = {
  foam:   { fill: '#ffb8d2', stroke: '#d66f98', hp: 1 },
  wood:   { fill: '#e6b27e', stroke: '#9f6a39', hp: 2 },
  stone:  { fill: '#9eb3c8', stroke: '#556c85', hp: 3 },
  pillow: { fill: '#9ee8ce', stroke: '#3ca17d', hp: 99 },
};

const SLING_BIRD_EMOJI = { teddy: '🧸', duck: '🐥', star: '🌟' };

function setupHiDpiCanvas(canvas, logicalW, logicalH) {
  const dpr = Math.min(2.5, window.devicePixelRatio || 1);

  canvas.width = Math.round(logicalW * dpr);
  canvas.height = Math.round(logicalH * dpr);
  const ctx = canvas.getContext('2d');

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

function drawArcadeSky(ctx, w, h, theme, t) {
  const grads = {
    morning: ['#ffe4ee', '#fff5d9'],
    day:     ['#bfe8ff', '#eef9ff'],
    pastel:  ['#e4d8ff', '#ffe2f0'],
    night:   ['#24244f', '#52447e'],
    rainbow: ['#ffd6ea', '#cfe8ff'],
  };
  const pair = grads[theme] || grads.day;
  const g = ctx.createLinearGradient(0, 0, 0, h);

  g.addColorStop(0, pair[0]);
  g.addColorStop(1, pair[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  if (theme === 'night') {
    ctx.fillStyle = 'rgba(255,244,180,0.85)';
    for (let i = 0; i < 16; i++) {
      const sx = (i * 59 + 19) % w;
      const sy = (i * 37 + 14) % (h * 0.55);
      const r = 1 + (i % 2) * 0.9 + Math.sin(t * 2 + i) * 0.4;

      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(0.6, r), 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    for (let i = 0; i < 3; i++) {
      const cx = ((i * 145 + t * (8 + i * 3)) % (w + 90)) - 45;
      const cy = 40 + i * 28;

      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.arc(cx + 16, cy - 6, 20, 0, Math.PI * 2);
      ctx.arc(cx + 34, cy, 16, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawGrumpyCloud(ctx, x, y, r, happy) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = happy ? '#fff6c2' : '#d5dce8';
  ctx.strokeStyle = happy ? '#e6a500' : '#6f7e99';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(-r * 0.55, r * 0.1, r * 0.62, 0, Math.PI * 2);
  ctx.arc(0, -r * 0.28, r * 0.72, 0, Math.PI * 2);
  ctx.arc(r * 0.55, r * 0.1, r * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Soft interior fill to clean internal seams
  ctx.beginPath();
  ctx.arc(-r * 0.48, r * 0.08, r * 0.54, 0, Math.PI * 2);
  ctx.arc(0, -r * 0.2, r * 0.64, 0, Math.PI * 2);
  ctx.arc(r * 0.48, r * 0.08, r * 0.54, 0, Math.PI * 2);
  ctx.fill();

  // Face
  ctx.fillStyle = '#47364f';
  ctx.beginPath();
  ctx.arc(-4.5, 0, 2, 0, Math.PI * 2);
  ctx.arc(4.5, 0, 2, 0, Math.PI * 2);
  ctx.fill();

  if (!happy) {
    ctx.strokeStyle = '#47364f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-8, -5);
    ctx.lineTo(-2.5, -2.5);
    ctx.moveTo(8, -5);
    ctx.lineTo(2.5, -2.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 8, 4, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }
  ctx.restore();
}

function mountSlingGame(ui, levelIndex) {
  const { stage, hudGoal, hudStat, hudScore, goalFill, msgEl, pauseBtn } = ui;
  const cfg = SLING_LEVELS[levelIndex];
  const st = {
    running: true,
    paused: false,
    score: 0,
    time: 0,
    ammo: cfg.ammo.slice(),
    ammoIdx: 0,
    blocks: cfg.blocks.map(function (b) {
      const m = SLING_MAT_STYLE[b.mat];

      return Object.assign({}, b, { hp: m.hp, maxHp: m.hp, vy: 0, alive: true });
    }),
    clouds: cfg.clouds.map(function (c) {
      return Object.assign({}, c, { alive: true });
    }),
    shield: cfg.shield ? Object.assign({}, cfg.shield, { curY: cfg.shield.y }) : null,
    proj: null,
    pulling: false,
    pullX: SLING_ANCHOR_X,
    pullY: SLING_ANCHOR_Y,
    hintShown: true,
    particles: [],
    settleTimer: 0,
    lastTs: 0,
  };

  gameState = st;
  stage.className = 'game-stage sling-stage';

  const wrap = add(stage, el('div', 'game-canvas-wrap'));
  const canvas = add(wrap, el('canvas', 'game-canvas'));
  const ctx = setupHiDpiCanvas(canvas, SLING_W, SLING_H);
  const pausedBadge = add(wrap, el('div', 'game-paused-badge', T('Paused', 'Em pausa', 'En pausa', 'En pause', 'Pausiert', 'In pausa')));

  pausedBadge.hidden = true;

  const bar = add(stage, el('div', 'sling-bar'));
  const queueEl = add(bar, el('div', 'sling-queue'));
  const skipBtn = button(bar, 'soft small-btn', T('Next', 'Seguinte', 'Siguiente', 'Suivant', 'Weiter', 'Avanti'), function () {
    if (!st.running || st.paused || !st.proj) {
      return;
    }
    clickSound();
    advanceProjectile();
  });

  skipBtn.hidden = true;

  function renderQueue() {
    queueEl.textContent = '';
    for (let i = 0; i < st.ammo.length; i++) {
      const cls = 'sling-ammo' + (i < st.ammoIdx ? ' used' : (i === st.ammoIdx ? ' current' : ''));

      add(queueEl, el('span', cls, SLING_BIRD_EMOJI[st.ammo[i]]));
    }
  }

  function burst(x, y, color, count) {
    for (let i = 0; i < (count || 10); i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 140;

      st.particles.push({
        x: x, y: y,
        vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 30,
        r: 2.5 + Math.random() * 3.5,
        color: color,
        life: 0.45 + Math.random() * 0.35,
      });
    }
  }

  function cloudsAlive() {
    return st.clouds.filter(function (c) { return c.alive; }).length;
  }

  function updateHud() {
    const done = st.clouds.length - cloudsAlive();
    const left = st.ammo.length - st.ammoIdx - (st.proj ? 0 : 0);

    hudGoal.textContent = `😤 ${done}/${st.clouds.length}`;
    hudStat.textContent = (cfg.wind ? (cfg.wind > 0 ? '💨→ ' : '←💨 ') : '') + `🧸 ${Math.max(0, left)}`;
    hudScore.textContent = `★ ${st.score}`;
    goalFill.style.width = `${Math.round((done * 100) / Math.max(1, st.clouds.length))}%`;
    renderQueue();
  }

  function finish(won) {
    if (!st.running) {
      return;
    }
    st.running = false;
    gameRafId = 0;
    pauseBtn.hidden = true;
    skipBtn.hidden = true;
    const name = gameBabyName();

    if (won) {
      const unused = Math.max(0, st.ammo.length - st.ammoIdx);
      const stars = unused >= 2 ? 3 : (unused >= 1 ? 2 : 1);

      st.score += unused * 120;
      gameRecordWin('teddy_sling', levelIndex, stars, st.score);
      updateHud();
      gameShowOverlay(
        stage, true, stars,
        T('Tower cleared!', 'Torre derrubada!', '¡Torre derribada!', 'Tour renversée !', 'Turm gefallen!', 'Torre abbattuta!'),
        T(`${name} loved that shot! Score: ${st.score}`, `${name} adorou o lançamento! Pontos: ${st.score}`, `¡A ${name} le encantó! Puntos: ${st.score}`, `${name} a adoré ! Score : ${st.score}`, `${name} fand den Wurf super! Punkte: ${st.score}`, `${name} ha adorato il tiro! Punti: ${st.score}`),
        levelIndex,
        function () { gameOpen('teddy_sling', levelIndex); }
      );
    } else {
      gameSfx('miss');
      gameShowOverlay(
        stage, false, 0,
        T('Out of plushies!', 'Sem peluches!', '¡Sin peluches!', 'Plus de peluches !', 'Keine Kuscheltiere mehr!', 'Peluche finiti!'),
        T('Try pulling back further or use mid-air taps!', 'Tenta puxar mais ou tocar no ar para o poder!', '¡Tira más fuerte o toca en el aire!', 'Tire plus fort ou touche en vol !', 'Zieh weiter zurück oder tipp im Flug!', 'Tira più forte o tocca in volo!'),
        levelIndex,
        function () { gameOpen('teddy_sling', levelIndex); }
      );
    }
  }

  function advanceProjectile() {
    st.proj = null;
    st.settleTimer = 0;
    skipBtn.hidden = true;
    if (cloudsAlive() === 0) {
      finish(true);
      return;
    }
    if (st.ammoIdx >= st.ammo.length) {
      finish(false);
      return;
    }
    updateHud();
    const kind = st.ammo[st.ammoIdx];

    msgEl.textContent = kind === 'duck'
      ? T('Duck: tap mid-air for turbo dash! 🐥', 'Patinho: toca no ar para turbo! 🐥', 'Patito: ¡toca en el aire para turbo! 🐥', 'Canard : touche en vol pour le turbo ! 🐥', 'Ente: im Flug tippen für Turbo! 🐥', 'Paperella: tocca in volo per turbo! 🐥')
      : (kind === 'star'
        ? T('Star: tap mid-air for shockwave! 🌟', 'Estrela: toca no ar para explosão! 🌟', 'Estrella: ¡toca en el aire para onda! 🌟', 'Étoile : touche en vol pour l\'onde ! 🌟', 'Stern: im Flug tippen für Welle! 🌟', 'Stella: tocca in volo per onda! 🌟')
        : T('Pull the slingshot back & release!', 'Puxa a fisga para trás e larga!', '¡Tira del tirachinas y suelta!', 'Tire la fronde et relâche !', 'Schleuder ziehen & loslassen!', 'Tira la fionda e rilascia!'));
  }

  function launch(vx, vy) {
    if (st.proj || st.ammoIdx >= st.ammo.length) {
      return;
    }
    const kind = st.ammo[st.ammoIdx];

    st.ammoIdx++;
    st.hintShown = false;
    st.proj = {
      kind: kind,
      x: SLING_ANCHOR_X,
      y: SLING_ANCHOR_Y,
      vx: vx,
      vy: vy,
      r: 13,
      powerUsed: false,
      trail: [],
      age: 0,
    };
    st.settleTimer = 0;
    skipBtn.hidden = false;
    gameSfx('launch');
    updateHud();
  }

  function damageBlock(b, dmg) {
    if (!b.alive || b.mat === 'pillow') {
      return;
    }
    b.hp -= dmg;
    if (b.hp <= 0) {
      b.alive = false;
      st.score += 35;
      gameSfx('wood');
      burst(b.x + b.w / 2, b.y + b.h / 2, SLING_MAT_STYLE[b.mat].fill, 9);
    }
  }

  function popCloud(c) {
    if (!c.alive) {
      return;
    }
    c.alive = false;
    st.score += 150;
    gameSfx('bonus');
    burst(c.x, c.y, '#ffe26a', 14);
    burst(c.x, c.y, '#ff9ec2', 8);
    updateHud();
  }

  function activatePower() {
    const p = st.proj;

    if (!p || p.powerUsed) {
      return;
    }
    if (p.kind === 'duck') {
      p.powerUsed = true;
      p.vx = Math.max(p.vx, 180) * 1.8;
      p.vy *= 0.25;
      gameSfx('power');
      burst(p.x, p.y, '#ffe26a', 10);
    } else if (p.kind === 'star') {
      p.powerUsed = true;
      gameSfx('power');
      burst(p.x, p.y, '#ffe26a', 20);
      burst(p.x, p.y, '#ff9ec2', 12);
      const R = 88;

      for (const b of st.blocks) {
        if (!b.alive) {
          continue;
        }
        const cx = b.x + b.w / 2;
        const cy = b.y + b.h / 2;

        if (Math.hypot(cx - p.x, cy - p.y) <= R) {
          damageBlock(b, 2);
        }
      }
      for (const c of st.clouds) {
        if (c.alive && Math.hypot(c.x - p.x, c.y - p.y) <= R) {
          popCloud(c);
        }
      }
    }
  }

  // Export clean helper hook for headless tests/screenshots
  st.launchShot = function (pullDx, pullDy) {
    launch(-pullDx * SLING_LAUNCH_K, -pullDy * SLING_LAUNCH_K);
  };
  st.setAimPreview = function (pullDx, pullDy) {
    st.pulling = true;
    st.hintShown = false;
    st.pullX = SLING_ANCHOR_X + pullDx;
    st.pullY = SLING_ANCHOR_Y + pullDy;
    draw();
  };
  st.winNow = function () {
    for (const c of st.clouds) {
      popCloud(c);
    }
    finish(true);
  };

  function toCanvasPos(event) {
    const rect = canvas.getBoundingClientRect();

    return {
      x: ((event.clientX - rect.left) / Math.max(1, rect.width)) * SLING_W,
      y: ((event.clientY - rect.top) / Math.max(1, rect.height)) * SLING_H,
    };
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (!st.running || st.paused) {
      return;
    }
    e.preventDefault();
    if (st.proj) {
      activatePower();
      return;
    }
    const pos = toCanvasPos(e);

    if (Math.hypot(pos.x - SLING_ANCHOR_X, pos.y - SLING_ANCHOR_Y) <= 72) {
      st.pulling = true;
      st.hintShown = false;
      canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    }
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!st.pulling) {
      return;
    }
    const pos = toCanvasPos(e);
    let dx = pos.x - SLING_ANCHOR_X;
    let dy = pos.y - SLING_ANCHOR_Y;
    const dist = Math.hypot(dx, dy);

    if (dist > SLING_MAX_PULL) {
      dx = (dx / dist) * SLING_MAX_PULL;
      dy = (dy / dist) * SLING_MAX_PULL;
    }
    st.pullX = SLING_ANCHOR_X + dx;
    st.pullY = SLING_ANCHOR_Y + dy;
  });
  function releasePull() {
    if (!st.pulling) {
      return;
    }
    st.pulling = false;
    const dx = SLING_ANCHOR_X - st.pullX;
    const dy = SLING_ANCHOR_Y - st.pullY;

    st.pullX = SLING_ANCHOR_X;
    st.pullY = SLING_ANCHOR_Y;
    if (Math.hypot(dx, dy) >= 12) {
      launch(dx * SLING_LAUNCH_K, dy * SLING_LAUNCH_K);
    }
  }
  canvas.addEventListener('pointerup', releasePull);
  canvas.addEventListener('pointercancel', function () {
    st.pulling = false;
    st.pullX = SLING_ANCHOR_X;
    st.pullY = SLING_ANCHOR_Y;
  });

  pauseBtn.hidden = false;
  pauseBtn.textContent = '⏸';
  pauseBtn.onclick = function () {
    if (!st.running) {
      return;
    }
    clickSound();
    st.paused = !st.paused;
    pausedBadge.hidden = !st.paused;
    pauseBtn.textContent = st.paused ? '▶' : '⏸';
    if (!st.paused) {
      st.lastTs = 0;
      gameRafId = requestAnimationFrame(step);
    }
  };

  function resolveRectCollision(p, rx, ry, rw, rh, bounce) {
    const cx = clamp(p.x, rx, rx + rw);
    const cy = clamp(p.y, ry, ry + rh);
    const dx = p.x - cx;
    const dy = p.y - cy;
    const d2 = dx * dx + dy * dy;

    if (d2 >= p.r * p.r) {
      return false;
    }
    const dist = Math.sqrt(d2) || 0.001;
    const nx = dx / dist;
    const ny = dy / dist;
    const push = p.r - dist;

    p.x += nx * push;
    p.y += ny * push;
    const vn = p.vx * nx + p.vy * ny;

    if (vn < 0) {
      p.vx -= (1 + bounce) * vn * nx;
      p.vy -= (1 + bounce) * vn * ny;
    }
    return true;
  }

  function stepPhysics(dt) {
    st.time += dt;
    if (st.shield) {
      st.shield.curY = st.shield.y + Math.sin(st.time * st.shield.speed) * st.shield.amp;
    }

    // Gentle block settling + crushing clouds underneath
    for (const b of st.blocks) {
      if (!b.alive) {
        continue;
      }
      let floorY = SLING_GROUND;

      for (const other of st.blocks) {
        if (other === b || !other.alive) {
          continue;
        }
        if (other.x < b.x + b.w - 3 && other.x + other.w > b.x + 3 && other.y >= b.y + b.h - 4) {
          floorY = Math.min(floorY, other.y);
        }
      }
      if (b.y + b.h < floorY - 0.5) {
        b.vy += 420 * dt;
        b.y += b.vy * dt;
        if (b.y + b.h >= floorY) {
          b.y = floorY - b.h;
          if (b.vy > 110) {
            damageBlock(b, 1);
          }
          b.vy = 0;
        }
      } else {
        b.vy = 0;
      }
      for (const c of st.clouds) {
        if (c.alive && b.vy > 45 && c.x > b.x - 4 && c.x < b.x + b.w + 4 && c.y - c.r < b.y + b.h && c.y > b.y) {
          popCloud(c);
        }
      }
    }

    if (st.proj) {
      const p = st.proj;

      p.age += dt;
      p.vx += (cfg.wind || 0) * 18 * dt;
      p.vy += SLING_G * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.age > 0.04 && (p.trail.length === 0 || Math.hypot(p.x - p.trail[p.trail.length - 1].x, p.y - p.trail[p.trail.length - 1].y) > 9)) {
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 22) {
          p.trail.shift();
        }
      }

      if (p.y + p.r >= SLING_GROUND) {
        p.y = SLING_GROUND - p.r;
        p.vy = -p.vy * 0.44;
        p.vx *= 0.80;
        if (Math.abs(p.vy) < 28) {
          p.vy = 0;
        }
      }
      if (st.shield) {
        resolveRectCollision(p, st.shield.x, st.shield.curY, st.shield.w, st.shield.h, 0.72);
      }
      for (const b of st.blocks) {
        if (!b.alive) {
          continue;
        }
        const hit = resolveRectCollision(p, b.x, b.y, b.w, b.h, b.mat === 'pillow' ? 1.08 : 0.46);

        if (hit) {
          if (b.mat === 'pillow') {
            p.vy = Math.min(p.vy, -240);
            gameSfx('spring');
            burst(p.x, p.y, '#9ee8ce', 6);
          } else {
            const dmg = p.kind === 'duck' && p.powerUsed ? 2 : 1;

            damageBlock(b, dmg);
          }
        }
      }
      for (const c of st.clouds) {
        if (c.alive && Math.hypot(p.x - c.x, p.y - c.y) <= p.r + c.r + 3) {
          popCloud(c);
          p.vx *= 0.76;
          p.vy *= 0.76;
        }
      }

      if (cloudsAlive() === 0) {
        st.settleTimer += dt;
        if (st.settleTimer > 0.55) {
          finish(true);
          return;
        }
      } else {
        const out = p.x > SLING_W + 40 || p.x < -40 || p.y > SLING_H + 40;
        const slow = Math.hypot(p.vx, p.vy) < 24 && p.age > 0.6;

        if (out || slow || p.age > 5.5) {
          st.settleTimer += dt;
          if (out || st.settleTimer > 0.55) {
            advanceProjectile();
          }
        } else {
          st.settleTimer = 0;
        }
      }
    }

    for (let i = st.particles.length - 1; i >= 0; i--) {
      const pt = st.particles[i];

      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 260 * dt;
      if (pt.life <= 0) {
        st.particles.splice(i, 1);
      }
    }
  }

  function draw() {
    drawArcadeSky(ctx, SLING_W, SLING_H, cfg.theme, st.time);

    // Distant soft hill
    ctx.fillStyle = cfg.theme === 'night' ? '#3d4c68' : '#b7e7bd';
    ctx.beginPath();
    ctx.ellipse(240, SLING_GROUND + 6, 190, 56, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // Ground strip
    ctx.fillStyle = cfg.theme === 'night' ? '#2c5041' : '#7ad28e';
    ctx.fillRect(0, SLING_GROUND, SLING_W, SLING_H - SLING_GROUND);
    ctx.fillStyle = cfg.theme === 'night' ? '#49735f' : '#58b772';
    ctx.fillRect(0, SLING_GROUND, SLING_W, 5);

    // Wind badge on canvas
    if (cfg.wind) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillRect(10, 10, 74, 22);
      ctx.fillStyle = '#47364f';
      ctx.font = '600 12px Fredoka, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cfg.wind > 0 ? 'Wind →' : '← Wind', 47, 21);
    }

    // Back fork of slingshot
    ctx.strokeStyle = '#8d5524';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(SLING_ANCHOR_X, SLING_GROUND);
    ctx.lineTo(SLING_ANCHOR_X, SLING_ANCHOR_Y + 26);
    ctx.lineTo(SLING_ANCHOR_X + 10, SLING_ANCHOR_Y);
    ctx.stroke();

    // Aim trajectory preview dots
    if (st.pulling) {
      const vx = (SLING_ANCHOR_X - st.pullX) * SLING_LAUNCH_K;
      const vy = (SLING_ANCHOR_Y - st.pullY) * SLING_LAUNCH_K;

      ctx.fillStyle = 'rgba(255, 111, 156, 0.85)';
      for (let i = 1; i <= 12; i++) {
        const tt = i * 0.06;
        const px = SLING_ANCHOR_X + vx * tt + 0.5 * (cfg.wind || 0) * 18 * tt * tt;
        const py = SLING_ANCHOR_Y + vy * tt + 0.5 * SLING_G * tt * tt;

        if (py > SLING_GROUND) {
          break;
        }
        ctx.beginPath();
        ctx.arc(px, py, 3.2 - i * 0.14, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Elastic band behind bird
    const bx = st.pulling ? st.pullX : SLING_ANCHOR_X;
    const by = st.pulling ? st.pullY : SLING_ANCHOR_Y;

    if (!st.proj && st.ammoIdx < st.ammo.length) {
      ctx.strokeStyle = '#5a3216';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(SLING_ANCHOR_X + 10, SLING_ANCHOR_Y);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }

    // Moving shield obstacle
    if (st.shield) {
      ctx.fillStyle = '#c7b0ff';
      ctx.strokeStyle = '#6f55b8';
      ctx.lineWidth = 2;
      ctx.fillRect(st.shield.x, st.shield.curY, st.shield.w, st.shield.h);
      ctx.strokeRect(st.shield.x, st.shield.curY, st.shield.w, st.shield.h);
    }

    // Blocks
    for (const b of st.blocks) {
      if (!b.alive) {
        continue;
      }
      const m = SLING_MAT_STYLE[b.mat];

      ctx.fillStyle = m.fill;
      ctx.strokeStyle = m.stroke;
      ctx.lineWidth = 2;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      if (b.hp < b.maxHp && b.mat !== 'pillow') {
        ctx.strokeStyle = 'rgba(71,54,79,0.45)';
        ctx.beginPath();
        ctx.moveTo(b.x + 3, b.y + 3);
        ctx.lineTo(b.x + b.w - 3, b.y + b.h - 3);
        ctx.stroke();
      }
    }

    // Targets (grumpy clouds)
    for (const c of st.clouds) {
      if (c.alive) {
        drawGrumpyCloud(ctx, c.x, c.y, c.r, false);
      }
    }

    // Projectile trail & body
    if (st.proj) {
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      for (const tpt of st.proj.trail) {
        ctx.beginPath();
        ctx.arc(tpt.x, tpt.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.font = '26px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(SLING_BIRD_EMOJI[st.proj.kind], st.proj.x, st.proj.y + 1);
    } else if (st.ammoIdx < st.ammo.length) {
      ctx.font = '26px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(SLING_BIRD_EMOJI[st.ammo[st.ammoIdx]], bx, by + 1);
      // Front elastic band
      ctx.strokeStyle = '#5a3216';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(SLING_ANCHOR_X - 10, SLING_ANCHOR_Y);
      ctx.lineTo(bx, by);
      ctx.stroke();

      if (st.hintShown && !st.pulling) {
        const pulse = Math.sin(st.time * 4) * 5;

        ctx.strokeStyle = 'rgba(255,111,156,0.75)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(SLING_ANCHOR_X - 16, SLING_ANCHOR_Y + 6);
        ctx.lineTo(SLING_ANCHOR_X - 42 - pulse, SLING_ANCHOR_Y + 24 + pulse * 0.5);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Front fork of slingshot
    ctx.strokeStyle = '#a4642d';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(SLING_ANCHOR_X, SLING_ANCHOR_Y + 26);
    ctx.lineTo(SLING_ANCHOR_X - 10, SLING_ANCHOR_Y);
    ctx.stroke();

    // Particles
    for (const pt of st.particles) {
      ctx.globalAlpha = Math.max(0, pt.life);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function step(ts) {
    if (!st.running || st.paused || gameState !== st) {
      return;
    }
    if (!st.lastTs) {
      st.lastTs = ts;
    }
    const dt = Math.min(0.035, Math.max(0.001, (ts - st.lastTs) / 1000));

    st.lastTs = ts;
    stepPhysics(dt);
    draw();
    gameRafId = requestAnimationFrame(step);
  }

  msgEl.textContent = T('Pull the slingshot back & smash grumpy clouds!', 'Puxa a fisga e derruba as nuvens zangadas!', '¡Tira del tirachinas y derriba las nubes!', 'Tire la fronde et renverse les nuages !', 'Zieh die Schleuder & wirf Wolken um!', 'Tira la fionda e abbatti le nuvole!');
  updateHud();
  draw();
  gameRafId = requestAnimationFrame(step);
}

// ================================================================
// GAME 5: Super Baby Hop (Super-Mario-style platformer, 12 levels)
// ================================================================

const MARIO_W = 360;
const MARIO_H = 290;
const MARIO_GY = 246;
const MARIO_G = 1180;

function makeMarioLevel(idx) {
  const themes = ['morning', 'day', 'pastel', 'morning', 'day', 'night', 'pastel', 'night', 'day', 'morning', 'night', 'rainbow'];
  const labels = [
    ['Sunny Meadow', 'Prado do Sol', 'Prado Soleado', 'Prairie Douce', 'Sonnen-Wiese', 'Prato del Sole'],
    ['Milk Blocks', 'Blocos de Leite', 'Bloques de Leche', 'Blocs de Lait', 'Milch-Blöcke', 'Blocchi di Latte'],
    ['Cloud Jumps', 'Saltos nas Nuvens', 'Saltos de Nubes', 'Sauts Nuages', 'Wolken-Sprünge', 'Salti tra Nuvole'],
    ['Moving Skies', 'Céu em Movimento', 'Cielo Móvil', 'Ciel Mobile', 'Wander-Wolken', 'Cielo Mobile'],
    ['Spring Valley', 'Vale Saltitão', 'Valle Saltarín', 'Vallée Rebond', 'Hüpf-Tal', 'Valle Elastica'],
    ['Starry Path', 'Caminho Lunar', 'Camino Estelar', 'Chemin Étoilé', 'Sternen-Pfad', 'Sentiero Stellato'],
    ['Grumpy March', 'Desfile das Nuvens', 'Marcha de Nubes', 'Marche Grognon', 'Wolken-Marsch', 'Marcia delle Nuvole'],
    ['Toy Spikes', 'Brinquedos Espinho', 'Juguetes Espina', 'Jouets Piquants', 'Pieks-Spielzeug', 'Giochi Pungenti'],
    ['Sky Bridges', 'Pontes do Céu', 'Puentes del Cielo', 'Ponts du Ciel', 'Himmels-Brücken', 'Ponti del Cielo'],
    ['Bouncy Heights', 'Alturas Alegres', 'Alturas Alegres', 'Hauteurs Joyeuses', 'Frohe Höhen', 'Altezze Allegre'],
    ['Midnight Castle', 'Castelo da Noite', 'Castillo Nocturno', 'Château de Nuit', 'Nacht-Schloss', 'Castello Notturno'],
    ['Super Baby Finale', 'Final Super Bebé', 'Final Súper Bebé', 'Finale Super Bébé', 'Super-Baby-Finale', 'Finale Super Bebè'],
  ];

  const len = 1480 + idx * 170;
  const gaps = [];
  const gapCount = Math.min(7, Math.floor((idx + 1) / 1.5));

  for (let g = 0; g < gapCount; g++) {
    const gx = 320 + Math.round(((len - 560) / Math.max(1, gapCount)) * g + (g % 2) * 35);
    const gw = 56 + Math.min(34, idx * 3);

    gaps.push([gx, gx + gw]);
  }

  // Platforms, ? blocks, stars, enemies, springs, movers, spikes
  const platforms = [];
  const qblocks = [];
  const stars = [];
  const enemies = [];
  const springs = [];
  const movers = [];
  const spikes = [];

  let sx = 170;

  while (sx < len - 220) {
    const inGap = gaps.some(function (gp) { return sx > gp[0] - 24 && sx < gp[1] + 24; });

    if (!inGap) {
      qblocks.push({ x: sx, y: 174, hit: false, reward: (qblocks.length % 3 === 1 ? 'shield' : (qblocks.length % 2 === 0 ? 'bottle' : 'star')) });
      stars.push({ x: sx + 14, y: 138, got: false });
      stars.push({ x: sx + 54, y: 198, got: false });
    }
    if (sx + 100 < len - 240 && (sx % 210 < 100)) {
      const py = 160 + (idx % 2) * 10;

      platforms.push({ x: sx + 78, y: py, w: 74, h: 14 });
      stars.push({ x: sx + 115, y: py - 24, got: false });
    }
    if (idx >= 2 && sx % 320 < 180 && !inGap) {
      springs.push({ x: sx + 60, y: MARIO_GY - 14, w: 28, h: 14 });
    }
    sx += 210 - Math.min(45, idx * 3);
  }

  // Moving cloud platforms on levels 4+
  if (idx >= 3) {
    const mc = Math.min(4, Math.floor((idx - 1) / 2));

    for (let m = 0; m < mc; m++) {
      const mx = 420 + m * 360;

      if (mx < len - 320) {
        movers.push({ x: mx, baseX: mx, y: 158, baseY: 158, w: 66, h: 14, ampX: m % 2 === 0 ? 48 : 0, ampY: m % 2 === 1 ? 34 : 0, speed: 1.5 + idx * 0.14 });
      }
    }
  }

  // Patrolling grumpy cloud enemies
  const enemyCount = 2 + Math.min(9, idx);

  for (let e = 0; e < enemyCount; e++) {
    const ex = 270 + Math.round(((len - 460) / enemyCount) * e);
    const overGap = gaps.some(function (gp) { return ex > gp[0] - 20 && ex < gp[1] + 20; });

    if (!overGap) {
      enemies.push({ x: ex, y: MARIO_GY - 16, r: 14, vx: (e % 2 === 0 ? -1 : 1) * (46 + idx * 6), minX: ex - 58, maxX: ex + 58, alive: true });
    }
  }

  // Toy spikes on levels 8+
  if (idx >= 7) {
    const spCount = Math.min(6, idx - 5);

    for (let s = 0; s < spCount; s++) {
      const px = 380 + s * Math.round((len - 620) / spCount);
      const overGap = gaps.some(function (gp) { return px > gp[0] - 18 && px < gp[1] + 18; });

      if (!overGap) {
        spikes.push({ x: px, y: MARIO_GY - 14, w: 24, h: 14 });
      }
    }
  }

  return {
    theme: themes[idx],
    label: labels[idx],
    len: len,
    flagX: len - 110,
    gaps: gaps,
    platforms: platforms,
    qblocks: qblocks,
    stars: stars,
    enemies: enemies,
    springs: springs,
    movers: movers,
    spikes: spikes,
  };
}

const MARIO_LEVELS = Array.from({ length: 12 }, function (_, i) { return makeMarioLevel(i); });

function mountMarioGame(ui, levelIndex) {
  const { stage, hudGoal, hudStat, hudScore, goalFill, msgEl, pauseBtn } = ui;
  const cfg = MARIO_LEVELS[levelIndex];
  const st = {
    running: true,
    paused: false,
    time: 0,
    score: 0,
    hearts: 3,
    shield: false,
    starsGot: 0,
    starsTotal: cfg.stars.length,
    camX: 0,
    invuln: 0,
    player: { x: 56, y: MARIO_GY - 30, w: 24, h: 30, vx: 0, vy: 0, onGround: false, facing: 1, walk: 0 },
    input: { left: false, right: false, jump: false },
    qblocks: cfg.qblocks.map(function (b) { return Object.assign({}, b, { bump: 0 }); }),
    stars: cfg.stars.map(function (s) { return Object.assign({}, s); }),
    enemies: cfg.enemies.map(function (e) { return Object.assign({}, e); }),
    movers: cfg.movers.map(function (m) { return Object.assign({}, m); }),
    popups: [],
    lastTs: 0,
  };

  gameState = st;
  stage.className = 'game-stage mario-stage';

  const wrap = add(stage, el('div', 'game-canvas-wrap'));
  const canvas = add(wrap, el('canvas', 'game-canvas'));
  const ctx = setupHiDpiCanvas(canvas, MARIO_W, MARIO_H);
  const pausedBadge = add(wrap, el('div', 'game-paused-badge', T('Paused', 'Em pausa', 'En pausa', 'En pause', 'Pausiert', 'In pausa')));

  pausedBadge.hidden = true;

  // Touch controls strip (multi-touch safe via pointerId sets)
  const ctrls = add(stage, el('div', 'mario-controls'));
  const dpad = add(ctrls, el('div', 'mario-dpad'));
  const leftBtn = button(dpad, 'soft mario-ctrl-btn', '◀', null);
  const rightBtn = button(dpad, 'soft mario-ctrl-btn', '▶', null);
  const jumpBtn = button(ctrls, 'primary mario-ctrl-btn jump', T('JUMP', 'SALTAR', 'SALTAR', 'SAUT', 'HÜPF', 'SALTA'), null);

  function bindHold(btn, key) {
    const activeIds = new Set();
    const sync = function () {
      st.input[key] = activeIds.size > 0;
      btn.classList.toggle('pressed', activeIds.size > 0);
    };

    btn.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      activeIds.add(e.pointerId);
      sync();
      if (key === 'jump') {
        tryJump();
      }
    });
    const rel = function (e) {
      activeIds.delete(e.pointerId);
      sync();
    };

    btn.addEventListener('pointerup', rel);
    btn.addEventListener('pointercancel', rel);
    btn.addEventListener('pointerleave', rel);
  }
  bindHold(leftBtn, 'left');
  bindHold(rightBtn, 'right');
  bindHold(jumpBtn, 'jump');

  function tryJump() {
    if (!st.running || st.paused) {
      return;
    }
    if (st.player.onGround) {
      st.player.vy = -445;
      st.player.onGround = false;
      gameSfx('jump');
    }
  }

  gameKeyHandler = function (e) {
    if (gameState !== st) {
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      st.input.left = true;
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      st.input.right = true;
    } else if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      e.preventDefault();
      st.input.jump = true;
      tryJump();
    } else if (e.key === 'p' || e.key === 'P') {
      pauseBtn.click();
    }
  };
  gameKeyUpHandler = function (e) {
    if (gameState !== st) {
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      st.input.left = false;
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      st.input.right = false;
    } else if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      st.input.jump = false;
    }
  };
  document.addEventListener('keydown', gameKeyHandler);
  document.addEventListener('keyup', gameKeyUpHandler);

  pauseBtn.hidden = false;
  pauseBtn.textContent = '⏸';
  pauseBtn.onclick = function () {
    if (!st.running) {
      return;
    }
    clickSound();
    st.paused = !st.paused;
    pausedBadge.hidden = !st.paused;
    pauseBtn.textContent = st.paused ? '▶' : '⏸';
    if (!st.paused) {
      st.lastTs = 0;
      gameRafId = requestAnimationFrame(step);
    }
  };

  function addPop(x, y, text) {
    st.popups.push({ x: x, y: y, text: text, life: 0.75 });
  }

  function updateHud() {
    const pct = clamp(Math.round((st.player.x * 100) / Math.max(1, cfg.flagX)), 0, 100);

    hudGoal.textContent = `⭐ ${st.starsGot}/${st.starsTotal}`;
    hudStat.textContent = (st.shield ? '☀️ ' : '') + '❤️'.repeat(Math.max(0, st.hearts));
    hudScore.textContent = `★ ${st.score}`;
    goalFill.style.width = `${pct}%`;
  }

  function hurtPlayer() {
    if (st.invuln > 0) {
      return;
    }
    if (st.shield) {
      st.shield = false;
      st.invuln = 1.1;
      gameSfx('miss');
      addPop(st.player.x, st.player.y - 10, '☀️!');
      updateHud();
      return;
    }
    st.hearts--;
    st.invuln = 1.3;
    st.player.vy = -240;
    gameSfx('miss');
    updateHud();
    if (st.hearts <= 0) {
      finish(false);
    }
  }

  function finish(won) {
    if (!st.running) {
      return;
    }
    st.running = false;
    gameRafId = 0;
    pauseBtn.hidden = true;
    const name = gameBabyName();

    if (won) {
      const ratio = st.starsGot / Math.max(1, st.starsTotal);
      const stars = st.hearts >= 3 && ratio >= 0.65 ? 3 : (st.hearts >= 2 || ratio >= 0.4 ? 2 : 1);

      st.score += st.hearts * 100;
      gameRecordWin('super_baby', levelIndex, stars, st.score);
      updateHud();
      gameShowOverlay(
        stage, true, stars,
        T('Flag reached!', 'Bandeira alcançada!', '¡Meta alcanzada!', 'Drapeau atteint !', 'Fahne erreicht!', 'Bandiera raggiunta!'),
        T(`${name} is cheering! ⭐ ${st.starsGot}/${st.starsTotal} · ${st.score} pts`, `${name} está a festejar! ⭐ ${st.starsGot}/${st.starsTotal} · ${st.score} pts`, `¡${name} celebra! ⭐ ${st.starsGot}/${st.starsTotal} · ${st.score} pts`, `${name} applaudit ! ⭐ ${st.starsGot}/${st.starsTotal} · ${st.score} pts`, `${name} jubelt! ⭐ ${st.starsGot}/${st.starsTotal} · ${st.score} Pkt`, `${name} esulta! ⭐ ${st.starsGot}/${st.starsTotal} · ${st.score} pt`),
        levelIndex,
        function () { gameOpen('super_baby', levelIndex); }
      );
    } else {
      gameShowOverlay(
        stage, false, 0,
        T('Oops, nap tumble!', 'Ui, pequena queda!', '¡Uy, pequeño tropiezo!', 'Oups, petite chute !', 'Ups, kleiner Stolperer!', 'Ops, piccola caduta!'),
        T('Bonk ? blocks for Vitamin D shield & try again!', 'Bate nos blocos ? para escudo Vit. D!', '¡Golpea los bloques ? para escudo Vit. D!', 'Frappe les blocs ? pour le bouclier Vit. D !', 'Klopf ?-Blöcke für Vitamin-D-Schild!', 'Colpisci i blocchi ? per lo scudo Vit. D!'),
        levelIndex,
        function () { gameOpen('super_baby', levelIndex); }
      );
    }
  }

  function isGap(px) {
    return cfg.gaps.some(function (g) { return px > g[0] + 4 && px < g[1] - 4; });
  }

  function stepPhysics(dt) {
    st.time += dt;
    if (st.invuln > 0) {
      st.invuln = Math.max(0, st.invuln - dt);
    }

    const p = st.player;
    const speed = 192;

    if (st.input.left && !st.input.right) {
      p.vx = -speed;
      p.facing = -1;
      p.walk += dt * 11;
    } else if (st.input.right && !st.input.left) {
      p.vx = speed;
      p.facing = 1;
      p.walk += dt * 11;
    } else {
      p.vx *= 0.72;
    }

    // Moving platforms
    for (const m of st.movers) {
      m.x = m.baseX + Math.sin(st.time * m.speed) * m.ampX;
      m.y = m.baseY + Math.cos(st.time * m.speed) * m.ampY;
    }

    const prevBottom = p.y + p.h;
    const prevTop = p.y;

    p.x = clamp(p.x + p.vx * dt, 8, cfg.len - p.w - 8);
    p.vy += MARIO_G * dt;
    p.y += p.vy * dt;
    p.onGround = false;

    // Ground with pits
    if (p.vy >= 0 && p.y + p.h >= MARIO_GY && prevBottom <= MARIO_GY + 18 && !isGap(p.x + p.w / 2)) {
      p.y = MARIO_GY - p.h;
      p.vy = 0;
      p.onGround = true;
    }

    // Solid floating platforms & moving clouds
    const allPlats = cfg.platforms.concat(st.movers);

    for (const pl of allPlats) {
      if (p.vy >= 0 && p.x + p.w > pl.x + 2 && p.x < pl.x + pl.w - 2 && prevBottom <= pl.y + 8 && p.y + p.h >= pl.y) {
        p.y = pl.y - p.h;
        p.vy = 0;
        p.onGround = true;
      }
    }

    // ? Surprise Milk Blocks
    for (const qb of st.qblocks) {
      if (qb.bump > 0) {
        qb.bump = Math.max(0, qb.bump - dt * 50);
      }
      if (p.x + p.w > qb.x + 2 && p.x < qb.x + 26) {
        if (p.vy >= 0 && prevBottom <= qb.y + 8 && p.y + p.h >= qb.y) {
          p.y = qb.y - p.h;
          p.vy = 0;
          p.onGround = true;
        } else if (p.vy < 0 && prevTop >= qb.y + 20 && p.y <= qb.y + 28) {
          p.y = qb.y + 28;
          p.vy = 30;
          if (!qb.hit) {
            qb.hit = true;
            qb.bump = 9;
            if (qb.reward === 'shield') {
              st.shield = true;
              st.score += 75;
              gameSfx('power');
              addPop(qb.x + 14, qb.y - 10, '☀️ Shield!');
            } else if (qb.reward === 'bottle') {
              st.score += 50;
              gameSfx('bonus');
              addPop(qb.x + 14, qb.y - 10, '🍼 +50');
            } else {
              st.starsGot = Math.min(st.starsTotal, st.starsGot + 1);
              st.score += 40;
              gameSfx('catch');
              addPop(qb.x + 14, qb.y - 10, '⭐ +40');
            }
            updateHud();
          } else {
            gameSfx('wood');
          }
        }
      }
    }

    // Bouncy crib springs
    for (const sp of cfg.springs) {
      if (p.vy >= 0 && p.x + p.w > sp.x && p.x < sp.x + sp.w && p.y + p.h >= sp.y && prevBottom <= sp.y + 12) {
        p.vy = -530;
        p.onGround = false;
        gameSfx('spring');
        addPop(sp.x + 14, sp.y - 10, 'Boing!');
      }
    }

    // Collectible stars
    for (const s of st.stars) {
      if (!s.got && Math.hypot(p.x + p.w / 2 - s.x, p.y + p.h / 2 - s.y) < 22) {
        s.got = true;
        st.starsGot++;
        st.score += 25;
        gameSfx('catch');
        addPop(s.x, s.y - 8, '+25');
        updateHud();
      }
    }

    // Enemies
    for (const en of st.enemies) {
      if (!en.alive) {
        continue;
      }
      en.x += en.vx * dt;
      if (en.x < en.minX || en.x > en.maxX) {
        en.vx = -en.vx;
      }
      const dx = (p.x + p.w / 2) - en.x;
      const dy = (p.y + p.h / 2) - en.y;

      if (Math.hypot(dx, dy) < en.r + 12) {
        if (p.vy > 0 && prevBottom <= en.y + 2) {
          en.alive = false;
          p.vy = -310;
          st.score += 80;
          gameSfx('stomp');
          addPop(en.x, en.y - 12, 'Giggle! +80');
          updateHud();
        } else {
          hurtPlayer();
        }
      }
    }

    // Spiky toy hazards
    for (const spk of cfg.spikes) {
      if (p.x + p.w > spk.x + 3 && p.x < spk.x + spk.w - 3 && p.y + p.h > spk.y + 3 && p.y < spk.y + spk.h) {
        hurtPlayer();
      }
    }

    // Pit fall
    if (p.y > MARIO_H + 30) {
      st.hearts--;
      gameSfx('miss');
      updateHud();
      if (st.hearts <= 0) {
        finish(false);
        return;
      }
      p.x = Math.max(40, p.x - 140);
      while (isGap(p.x + p.w / 2) && p.x > 40) {
        p.x -= 20;
      }
      p.y = MARIO_GY - 70;
      p.vy = 0;
      st.invuln = 1.2;
    }

    // Goal flagpole reached
    if (p.x + p.w >= cfg.flagX) {
      finish(true);
      return;
    }

    // Smooth camera follow
    const targetCam = clamp(p.x - MARIO_W * 0.34, 0, cfg.len - MARIO_W);

    st.camX += (targetCam - st.camX) * Math.min(1, dt * 8);

    for (let i = st.popups.length - 1; i >= 0; i--) {
      st.popups[i].life -= dt;
      st.popups[i].y -= 34 * dt;
      if (st.popups[i].life <= 0) {
        st.popups.splice(i, 1);
      }
    }
    updateHud();
  }

  function drawHero(ctx, p) {
    ctx.save();
    ctx.translate(p.x + p.w / 2 - st.camX, p.y + p.h / 2);
    if (st.invuln > 0 && Math.floor(st.time * 14) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }
    if (st.shield) {
      ctx.strokeStyle = '#ffc94d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 21 + Math.sin(st.time * 8) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.scale(p.facing, 1);

    // Fluttering cape
    ctx.fillStyle = '#ff6f9c';
    ctx.beginPath();
    ctx.moveTo(-4, -2);
    ctx.lineTo(-17, 7 + Math.sin(st.time * 14) * 2.5);
    ctx.lineTo(-6, 12);
    ctx.closePath();
    ctx.fill();

    // Feet / animated legs
    const swing = p.onGround ? Math.sin(p.walk) * 4 : 4;

    ctx.fillStyle = '#6f94e8';
    ctx.beginPath();
    ctx.arc(-4 + swing, 12, 4.2, 0, Math.PI * 2);
    ctx.arc(4 - swing, 12, 4.2, 0, Math.PI * 2);
    ctx.fill();

    // Body onesie
    ctx.fillStyle = '#ff9ec2';
    ctx.fillRect(-7, 1, 14, 11);

    // Head
    ctx.fillStyle = '#ffe0c7';
    ctx.beginPath();
    ctx.arc(0, -6, 10, 0, Math.PI * 2);
    ctx.fill();

    // Super Baby cap + star
    ctx.fillStyle = '#ff5a8e';
    ctx.beginPath();
    ctx.arc(0, -9, 10.2, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-10, -10, 22, 4);
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath();
    ctx.arc(2, -13, 3, 0, Math.PI * 2);
    ctx.fill();

    // Eye & rosy cheek
    ctx.fillStyle = '#47364f';
    ctx.beginPath();
    ctx.arc(4, -5, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,110,145,0.55)';
    ctx.beginPath();
    ctx.arc(6.5, -1.5, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function draw() {
    drawArcadeSky(ctx, MARIO_W, MARIO_H, cfg.theme, st.time);

    // Ground segments skipping pits
    let gx = 0;
    const sortedGaps = cfg.gaps.slice().sort(function (a, b) { return a[0] - b[0]; });
    const gColor = cfg.theme === 'night' ? '#2c5041' : '#7ad28e';
    const gTop = cfg.theme === 'night' ? '#49735f' : '#58b772';

    for (const gp of sortedGaps.concat([[cfg.len + 200, cfg.len + 300]])) {
      const x1 = gx - st.camX;
      const x2 = gp[0] - st.camX;

      if (x2 > 0 && x1 < MARIO_W) {
        ctx.fillStyle = gColor;
        ctx.fillRect(x1, MARIO_GY, x2 - x1, MARIO_H - MARIO_GY);
        ctx.fillStyle = gTop;
        ctx.fillRect(x1, MARIO_GY, x2 - x1, 6);
      }
      gx = gp[1];
    }

    // Floating platforms
    for (const pl of cfg.platforms) {
      const px = pl.x - st.camX;

      if (px + pl.w < 0 || px > MARIO_W) {
        continue;
      }
      ctx.fillStyle = '#f2b880';
      ctx.strokeStyle = '#9f6a39';
      ctx.lineWidth = 2;
      ctx.fillRect(px, pl.y, pl.w, pl.h);
      ctx.strokeRect(px, pl.y, pl.w, pl.h);
    }

    // Moving cloud platforms
    for (const m of st.movers) {
      const px = m.x - st.camX;

      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#8cb6d9';
      ctx.lineWidth = 2;
      ctx.fillRect(px, m.y, m.w, m.h);
      ctx.strokeRect(px, m.y, m.w, m.h);
    }

    // ? Surprise Milk Blocks
    for (const qb of st.qblocks) {
      const px = qb.x - st.camX;

      if (px + 28 < 0 || px > MARIO_W) {
        continue;
      }
      const py = qb.y - qb.bump;

      ctx.fillStyle = qb.hit ? '#d5c7be' : '#ffd54f';
      ctx.strokeStyle = qb.hit ? '#8e7c71' : '#d68a00';
      ctx.lineWidth = 2;
      ctx.fillRect(px, py, 28, 28);
      ctx.strokeRect(px, py, 28, 28);
      if (!qb.hit) {
        ctx.fillStyle = '#6c3c00';
        ctx.font = '700 17px Fredoka, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', px + 14, py + 15);
      }
    }

    // Springs
    for (const sp of cfg.springs) {
      const px = sp.x - st.camX;

      ctx.fillStyle = '#ff7fa5';
      ctx.fillRect(px, sp.y + 5, sp.w, 9);
      ctx.fillStyle = '#ffe285';
      ctx.fillRect(px - 2, sp.y, sp.w + 4, 5);
    }

    // Spikes
    ctx.fillStyle = '#8c72a8';
    for (const spk of cfg.spikes) {
      const px = spk.x - st.camX;

      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.moveTo(px + k * 8, spk.y + spk.h);
        ctx.lineTo(px + k * 8 + 4, spk.y);
        ctx.lineTo(px + k * 8 + 8, spk.y + spk.h);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Collectible stars
    ctx.font = '18px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const s of st.stars) {
      if (s.got) {
        continue;
      }
      const px = s.x - st.camX;

      if (px < -20 || px > MARIO_W + 20) {
        continue;
      }
      ctx.fillText('⭐', px, s.y + Math.sin(st.time * 4 + s.x) * 3);
    }

    // Goal flagpole
    const fx = cfg.flagX - st.camX;

    if (fx > -40 && fx < MARIO_W + 40) {
      ctx.strokeStyle = '#6c567b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(fx, MARIO_GY);
      ctx.lineTo(fx, 112);
      ctx.stroke();
      ctx.fillStyle = '#ff6f9c';
      ctx.beginPath();
      ctx.moveTo(fx, 114);
      ctx.lineTo(fx + 32, 128);
      ctx.lineTo(fx, 142);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd54f';
      ctx.beginPath();
      ctx.arc(fx, 110, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Enemies
    for (const en of st.enemies) {
      if (en.alive) {
        const ex = en.x - st.camX;

        if (ex > -30 && ex < MARIO_W + 30) {
          drawGrumpyCloud(ctx, ex, en.y, en.r, false);
        }
      }
    }

    // Hero
    drawHero(ctx, st.player);

    // Popups
    ctx.font = '700 13px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    for (const pop of st.popups) {
      ctx.globalAlpha = Math.max(0, pop.life);
      ctx.fillStyle = '#5a345a';
      ctx.fillText(pop.text, pop.x - st.camX, pop.y);
    }
    ctx.globalAlpha = 1;
  }

  st.renderNow = draw;
  st.reachFlag = function () {
    st.player.x = cfg.flagX;
    finish(true);
  };

  function step(ts) {
    if (!st.running || st.paused || gameState !== st) {
      return;
    }
    if (!st.lastTs) {
      st.lastTs = ts;
    }
    const dt = Math.min(0.035, Math.max(0.001, (ts - st.lastTs) / 1000));

    st.lastTs = ts;
    stepPhysics(dt);
    draw();
    gameRafId = requestAnimationFrame(step);
  }

  msgEl.textContent = T('Bonk ? blocks, stomp grumpy clouds & reach the flag!', 'Bate nos blocos ?, salta nas nuvens e chega à bandeira!', '¡Golpea bloques ?, pisa nubes y llega a la meta!', 'Frappe les blocs ?, saute sur les nuages !', 'Klopf ?-Blöcke, hüpf auf Wolken zur Fahne!', 'Colpisci i blocchi ?, salta sulle nuvole fino alla meta!');
  updateHud();
  draw();
  gameRafId = requestAnimationFrame(step);
}
