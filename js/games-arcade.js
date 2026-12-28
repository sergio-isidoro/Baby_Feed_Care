'use strict';

// ================================================================
// Shared Vector Art Helpers for Arcade Canvas Games
// ================================================================

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);

  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function syncHiDpiCanvas(canvas, ctx, logicalW, logicalH) {
  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.clientWidth || logicalW;
  const scale = Math.min(4.5, Math.max(2.75, (cssW / logicalW) * Math.max(2, dpr)));
  const targetW = Math.round(logicalW * scale);
  const targetH = Math.round(logicalH * scale);

  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  const activeCtx = ctx || canvas.getContext('2d');

  activeCtx.setTransform(canvas.width / logicalW, 0, 0, canvas.height / logicalH, 0, 0);
  activeCtx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in activeCtx) {
    activeCtx.imageSmoothingQuality = 'high';
  }
  return activeCtx;
}

function drawVectorStar(ctx, x, y, r, t) {
  ctx.save();
  ctx.translate(x, y);

  // Crisp soft halo glow
  const glow = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r * 1.6);

  glow.addColorStop(0, 'rgba(255, 240, 120, 0.58)');
  glow.addColorStop(1, 'rgba(255, 215, 64, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.6, 0, Math.PI * 2);
  ctx.fill();

  const sg = ctx.createRadialGradient(-r * 0.2, -r * 0.25, r * 0.1, 0, 0, r * 1.1);

  sg.addColorStop(0, '#fff7a8');
  sg.addColorStop(0.55, '#ffc422');
  sg.addColorStop(1, '#e88b00');
  ctx.fillStyle = sg;
  ctx.strokeStyle = '#a85d00';
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.48;

    if (i === 0) {
      ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    } else {
      ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Crisp white specular crescent highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.18, -r * 0.28, r * 0.22, r * 0.12, -0.5, 0, Math.PI * 2);
  ctx.fill();

  // Rotating 4-point sparkle glint
  const ga = (t || 0) * 2.8;
  const gx = r * 0.76;
  const gy = -r * 0.62;
  const gr = 2.6 + Math.sin((t || 0) * 6 + x) * 0.8;

  ctx.save();
  ctx.translate(gx, gy);
  ctx.rotate(ga);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(0, -gr);
  ctx.lineTo(gr * 0.28, -gr * 0.28);
  ctx.lineTo(gr, 0);
  ctx.lineTo(gr * 0.28, gr * 0.28);
  ctx.lineTo(0, gr);
  ctx.lineTo(-gr * 0.28, gr * 0.28);
  ctx.lineTo(-gr, 0);
  ctx.lineTo(-gr * 0.28, -gr * 0.28);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

function drawVectorBottle(ctx, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.22);
  const bw = r * 0.92;
  const bh = r * 1.2;

  // Nipple
  ctx.fillStyle = '#ffcf99';
  ctx.strokeStyle = '#9c5a28';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, -bh * 0.62, r * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cap collar
  ctx.fillStyle = '#ff6b9d';
  ctx.strokeStyle = '#9e2e58';
  ctx.lineWidth = 1.3;
  roundRectPath(ctx, -bw * 0.56, -bh * 0.52, bw * 1.12, r * 0.34, 3);
  ctx.fill();
  ctx.stroke();

  // Bottle body
  ctx.fillStyle = '#fffdf8';
  ctx.strokeStyle = '#5c728a';
  ctx.lineWidth = 1.4;
  roundRectPath(ctx, -bw * 0.5, -bh * 0.22, bw, bh * 0.85, 4);
  ctx.fill();
  ctx.stroke();

  // Milk level
  ctx.fillStyle = '#ffeef4';
  roundRectPath(ctx, -bw * 0.42, bh * 0.04, bw * 0.84, bh * 0.52, 2.5);
  ctx.fill();

  // Measurement ticks
  ctx.strokeStyle = '#8aa0b8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(bw * 0.14, 0);
  ctx.lineTo(bw * 0.42, 0);
  ctx.moveTo(bw * 0.18, bh * 0.22);
  ctx.lineTo(bw * 0.42, bh * 0.22);
  ctx.moveTo(bw * 0.14, bh * 0.42);
  ctx.lineTo(bw * 0.42, bh * 0.42);
  ctx.stroke();
  ctx.restore();
}

function drawVectorSun(ctx, x, y, r, t) {
  ctx.save();
  ctx.translate(x, y);

  // Soft outer glow
  const sg = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r * 1.55);

  sg.addColorStop(0, 'rgba(255, 224, 90, 0.7)');
  sg.addColorStop(1, 'rgba(255, 190, 40, 0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.55, 0, Math.PI * 2);
  ctx.fill();

  // Sharp rotating rays
  ctx.save();
  ctx.rotate((t || 0) * 1.2);
  ctx.fillStyle = '#ffc125';
  ctx.strokeStyle = '#b86b00';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(-r * 0.2, -r * 0.62);
    ctx.lineTo(0, -r * 1.08);
    ctx.lineTo(r * 0.2, -r * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Bright sun core
  const cg = ctx.createRadialGradient(-r * 0.16, -r * 0.16, 1, 0, 0, r * 0.65);

  cg.addColorStop(0, '#fffce0');
  cg.addColorStop(1, '#ffb71c');
  ctx.fillStyle = cg;
  ctx.strokeStyle = '#b86b00';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawArcadeSky(ctx, w, h, theme, t, camX) {
  const px = camX || 0;
  const grads = {
    morning: ['#ffa9cb', '#ffdcb2', '#fff1c9'],
    day:     ['#5ec0ff', '#a8e0ff', '#e5f6ff'],
    pastel:  ['#c3adff', '#ffbde0', '#ffe4d4'],
    night:   ['#171842', '#2b2466', '#503d8a'],
    rainbow: ['#ffb8dc', '#ffe49e', '#b0e0ff'],
  };
  const cols = grads[theme] || grads.day;
  const g = ctx.createLinearGradient(0, 0, 0, h);

  g.addColorStop(0, cols[0]);
  g.addColorStop(0.55, cols[1]);
  g.addColorStop(1, cols[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  if (theme === 'night') {
    // Crisp 4-point twinkling starfield
    for (let i = 0; i < 24; i++) {
      const sx = (((i * 67 + 19 - px * 0.06) % w) + w) % w;
      const sy = (i * 41 + 14) % (h * 0.56);
      const twinkle = 0.5 + 0.5 * Math.sin(t * (2.2 + (i % 3) * 0.7) + i);

      ctx.fillStyle = `rgba(255, 248, 195, ${(0.55 + twinkle * 0.45).toFixed(2)})`;
      if (i % 4 === 0) {
        const sr = 2.6 + twinkle * 1.4;

        ctx.beginPath();
        ctx.moveTo(sx, sy - sr);
        ctx.lineTo(sx + sr * 0.28, sy - sr * 0.28);
        ctx.lineTo(sx + sr, sy);
        ctx.lineTo(sx + sr * 0.28, sy + sr * 0.28);
        ctx.lineTo(sx, sy + sr);
        ctx.lineTo(sx - sr * 0.28, sy + sr * 0.28);
        ctx.lineTo(sx - sr, sy);
        ctx.lineTo(sx - sr * 0.28, sy - sr * 0.28);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(sx, sy, 1.0 + twinkle * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Crisp glowing crescent moon
    const mx = w - 62;
    const my = 48;
    const glow = ctx.createRadialGradient(mx, my, 8, mx, my, 46);

    glow.addColorStop(0, 'rgba(255, 246, 178, 0.52)');
    glow.addColorStop(1, 'rgba(255, 246, 178, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(mx, my, 46, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff5bd';
    ctx.beginPath();
    ctx.arc(mx, my, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = cols[0];
    ctx.beginPath();
    ctx.arc(mx + 8, my - 5, 16, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Crisp sun with defined rays & bright white-gold core
    const sx = theme === 'morning' ? 68 : w - 58;
    const sy = theme === 'morning' ? 64 : 48;
    const sGlow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 50);

    sGlow.addColorStop(0, 'rgba(255, 246, 170, 0.92)');
    sGlow.addColorStop(0.5, 'rgba(255, 218, 100, 0.36)');
    sGlow.addColorStop(1, 'rgba(255, 218, 100, 0)');
    ctx.fillStyle = sGlow;
    ctx.beginPath();
    ctx.arc(sx, sy, 50, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(t * 0.2);
    ctx.fillStyle = 'rgba(255, 224, 96, 0.72)';
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(-4.5, -21);
      ctx.lineTo(0, -35);
      ctx.lineTo(4.5, -21);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    const sunCore = ctx.createRadialGradient(sx - 5, sy - 5, 2, sx, sy, 18);

    sunCore.addColorStop(0, '#ffffea');
    sunCore.addColorStop(0.65, '#ffe05a');
    sunCore.addColorStop(1, '#ffb81c');
    ctx.fillStyle = sunCore;
    ctx.strokeStyle = 'rgba(214, 138, 0, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Vivid pastel rainbow arc on rainbow levels
    if (theme === 'rainbow') {
      const rColors = ['rgba(255,112,160,0.52)', 'rgba(255,186,82,0.52)', 'rgba(255,235,95,0.52)', 'rgba(110,224,168,0.52)', 'rgba(105,190,255,0.52)', 'rgba(178,142,255,0.52)'];

      ctx.save();
      ctx.lineWidth = 8;
      for (let i = 0; i < rColors.length; i++) {
        ctx.strokeStyle = rColors[i];
        ctx.beginPath();
        ctx.arc(w * 0.52, h * 0.92, 195 - i * 8, Math.PI * 1.05, Math.PI * 1.95);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Crisp fluffy drifting parallax clouds with subtle rim
  for (let i = 0; i < 4; i++) {
    const span = w + 140;
    const cx = (((i * 128 + t * (6 + (i % 3) * 2.5) - px * (0.1 + (i % 2) * 0.08)) % span) + span) % span - 70;
    const cy = 36 + (i % 3) * 28;
    const sc = 0.8 + (i % 3) * 0.16;

    ctx.fillStyle = theme === 'night' ? 'rgba(180,192,235,0.22)' : 'rgba(255,255,255,0.9)';
    ctx.strokeStyle = theme === 'night' ? 'rgba(210,220,255,0.18)' : 'rgba(155,195,228,0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, 15 * sc, 0, Math.PI * 2);
    ctx.arc(cx + 15 * sc, cy - 6 * sc, 18 * sc, 0, Math.PI * 2);
    ctx.arc(cx + 32 * sc, cy - 1 * sc, 14 * sc, 0, Math.PI * 2);
    ctx.arc(cx + 16 * sc, cy + 4 * sc, 13 * sc, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fill();
  }
}

function drawParallaxHills(ctx, w, groundY, theme, camX) {
  const px = camX || 0;
  const isNight = theme === 'night';
  const farColor = isNight ? '#2a3363' : (theme === 'pastel' ? '#aebff0' : '#85d6aa');
  const farRim = isNight ? '#3d4a85' : (theme === 'pastel' ? '#ccd8ff' : '#a8ebbf');
  const nearColor = isNight ? '#264f52' : (theme === 'pastel' ? '#81cfb0' : '#66cb80');
  const nearRim = isNight ? '#3d7477' : (theme === 'pastel' ? '#a7e8ce' : '#94e6a3');
  const bushColor = isNight ? '#1f4242' : '#45ae64';
  const bushRim = isNight ? '#356666' : '#69cf84';
  const castleColor = isNight ? 'rgba(110,98,165,0.62)' : 'rgba(255,255,255,0.78)';
  const castleStroke = isNight ? 'rgba(155,142,215,0.5)' : 'rgba(175,188,218,0.68)';

  // Crisp distant nursery castle silhouette
  const castleSpan = 640;
  const castleX = (((260 - px * 0.14) % castleSpan) + castleSpan) % castleSpan - 80;

  ctx.fillStyle = castleColor;
  ctx.strokeStyle = castleStroke;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.rect(castleX, groundY - 62, 54, 62);
  ctx.rect(castleX - 14, groundY - 76, 16, 76);
  ctx.rect(castleX + 52, groundY - 76, 16, 76);
  ctx.rect(castleX + 18, groundY - 88, 18, 88);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(castleX - 17, groundY - 76);
  ctx.lineTo(castleX - 6, groundY - 94);
  ctx.lineTo(castleX + 5, groundY - 76);
  ctx.closePath();
  ctx.moveTo(castleX + 15, groundY - 88);
  ctx.lineTo(castleX + 27, groundY - 108);
  ctx.lineTo(castleX + 39, groundY - 88);
  ctx.closePath();
  ctx.moveTo(castleX + 49, groundY - 76);
  ctx.lineTo(castleX + 60, groundY - 94);
  ctx.lineTo(castleX + 71, groundY - 76);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Far hills with crisp top-rim highlights
  ctx.fillStyle = farColor;
  ctx.strokeStyle = farRim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, groundY + 4);
  for (let i = -1; i <= 5; i++) {
    const hx = i * 160 - ((px * 0.2) % 160);

    ctx.ellipse(hx + 80, groundY + 6, 108, 48 + ((Math.abs(i) % 2) * 10), 0, Math.PI, Math.PI * 2);
  }
  ctx.lineTo(w, groundY + 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Near rolling hills with crisp rim
  ctx.fillStyle = nearColor;
  ctx.strokeStyle = nearRim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, groundY + 4);
  for (let i = -1; i <= 6; i++) {
    const hx = i * 126 - ((px * 0.36) % 126);

    ctx.ellipse(hx + 63, groundY + 4, 86, 30 + ((Math.abs(i) % 2) * 8), 0, Math.PI, Math.PI * 2);
  }
  ctx.lineTo(w, groundY + 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Vibrant distant shrubs with crisp top rim
  for (let i = -1; i <= 6; i++) {
    const bx = i * 96 - ((px * 0.5) % 96) + 28;

    ctx.fillStyle = bushColor;
    ctx.strokeStyle = bushRim;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(bx, groundY - 2, 10, Math.PI, Math.PI * 2);
    ctx.arc(bx + 11, groundY - 5, 12, Math.PI, Math.PI * 2);
    ctx.arc(bx + 22, groundY - 2, 9, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawGrumpyCloud(ctx, x, y, r, happy, t, scared) {
  const bob = Math.sin((t || 0) * 3.8 + x * 0.08) * 1.4;

  ctx.save();
  ctx.translate(x, y + bob);

  // Soft shadow underneath
  ctx.fillStyle = 'rgba(55, 42, 68, 0.2)';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.92, r * 0.84, r * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();

  // Crisp fluffy multi-lobe body
  const cg = ctx.createLinearGradient(0, -r, 0, r * 0.85);

  if (happy) {
    cg.addColorStop(0, '#fffef2');
    cg.addColorStop(1, '#ffde75');
  } else {
    cg.addColorStop(0, '#f7f9fc');
    cg.addColorStop(1, '#b6c4da');
  }
  ctx.fillStyle = cg;
  ctx.strokeStyle = happy ? '#c98600' : '#495875';
  ctx.lineWidth = 2.1;

  const drawLobes = function () {
    ctx.beginPath();
    ctx.arc(-r * 0.56, r * 0.12, r * 0.58, 0, Math.PI * 2);
    ctx.arc(-r * 0.18, -r * 0.34, r * 0.62, 0, Math.PI * 2);
    ctx.arc(r * 0.26, -r * 0.26, r * 0.58, 0, Math.PI * 2);
    ctx.arc(r * 0.58, r * 0.14, r * 0.54, 0, Math.PI * 2);
    ctx.arc(0, r * 0.22, r * 0.58, 0, Math.PI * 2);
  };

  drawLobes();
  ctx.stroke();
  ctx.fill();

  // Cheek highlights
  ctx.fillStyle = happy ? 'rgba(255,112,155,0.5)' : 'rgba(115,132,165,0.4)';
  ctx.beginPath();
  ctx.arc(-r * 0.48, r * 0.2, r * 0.17, 0, Math.PI * 2);
  ctx.arc(r * 0.48, r * 0.2, r * 0.17, 0, Math.PI * 2);
  ctx.fill();

  // Bright top specular highlight
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.16, -r * 0.52, r * 0.3, r * 0.14, -0.35, 0, Math.PI * 2);
  ctx.fill();

  // Sharp eyes
  ctx.fillStyle = '#2d2038';
  if (scared && !happy) {
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#2d2038';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(-r * 0.3, 0, r * 0.21, 0, Math.PI * 2);
    ctx.arc(r * 0.3, 0, r * 0.21, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2d2038';
    ctx.beginPath();
    ctx.arc(-r * 0.3, 0, r * 0.095, 0, Math.PI * 2);
    ctx.arc(r * 0.3, 0, r * 0.095, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(-r * 0.32, 0, r * 0.145, 0, Math.PI * 2);
    ctx.arc(r * 0.32, 0, r * 0.145, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(-r * 0.35, -r * 0.05, r * 0.055, 0, Math.PI * 2);
    ctx.arc(r * 0.29, -r * 0.05, r * 0.055, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp brows & mouth
  ctx.strokeStyle = '#2d2038';
  ctx.lineWidth = 2.1;
  ctx.lineCap = 'round';
  if (happy) {
    ctx.beginPath();
    ctx.arc(0, r * 0.18, r * 0.28, 0.2, Math.PI - 0.2);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-r * 0.56, -r * 0.34);
    ctx.lineTo(-r * 0.14, -r * 0.18);
    ctx.moveTo(r * 0.56, -r * 0.34);
    ctx.lineTo(r * 0.14, -r * 0.18);
    ctx.stroke();

    if (scared) {
      ctx.fillStyle = '#2d2038';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.34, r * 0.14, r * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4ec7ff';
      ctx.strokeStyle = '#1f7fb0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(r * 0.65, -r * 0.52);
      ctx.quadraticCurveTo(r * 0.87, -r * 0.18, r * 0.65, -r * 0.08);
      ctx.quadraticCurveTo(r * 0.43, -r * 0.18, r * 0.65, -r * 0.52);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, r * 0.5, r * 0.28, Math.PI * 1.18, Math.PI * 1.82);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawPlushie(ctx, kind, x, y, r, angle, squashX, squashY, powered, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle || 0);
  ctx.scale(squashX || 1, squashY || 1);

  if (kind === 'teddy') {
    // Ears
    ctx.fillStyle = '#ad6c3c';
    ctx.strokeStyle = '#5c3318';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.arc(-r * 0.68, -r * 0.66, r * 0.42, 0, Math.PI * 2);
    ctx.arc(r * 0.68, -r * 0.66, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f5cfb0';
    ctx.beginPath();
    ctx.arc(-r * 0.68, -r * 0.66, r * 0.22, 0, Math.PI * 2);
    ctx.arc(r * 0.68, -r * 0.66, r * 0.22, 0, Math.PI * 2);
    ctx.fill();

    // Head/body sphere
    const tg = ctx.createRadialGradient(-r * 0.25, -r * 0.3, 2, 0, 0, r * 1.05);

    tg.addColorStop(0, '#de9c66');
    tg.addColorStop(1, '#9c5c2e');
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cream muzzle
    ctx.fillStyle = '#fff0de';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.25, r * 0.48, r * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    // Nose
    ctx.fillStyle = '#3d2214';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.14, r * 0.18, r * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    // Smile
    ctx.strokeStyle = '#3d2214';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, r * 0.26);
    ctx.lineTo(0, r * 0.38);
    ctx.stroke();
    // Rosy cheeks
    ctx.fillStyle = 'rgba(255,105,145,0.52)';
    ctx.beginPath();
    ctx.arc(-r * 0.56, r * 0.14, r * 0.18, 0, Math.PI * 2);
    ctx.arc(r * 0.56, r * 0.14, r * 0.18, 0, Math.PI * 2);
    ctx.fill();
    // Glossy determined cute eyes
    ctx.fillStyle = '#241410';
    ctx.beginPath();
    ctx.arc(-r * 0.34, -r * 0.2, r * 0.15, 0, Math.PI * 2);
    ctx.arc(r * 0.34, -r * 0.2, r * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(-r * 0.38, -r * 0.25, r * 0.06, 0, Math.PI * 2);
    ctx.arc(r * 0.3, -r * 0.25, r * 0.06, 0, Math.PI * 2);
    ctx.fill();
    // Vibrant pink bowtie
    ctx.fillStyle = '#ff4f8b';
    ctx.strokeStyle = '#9e2650';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, r * 0.78);
    ctx.lineTo(-r * 0.32, r * 0.6);
    ctx.lineTo(-r * 0.32, r * 0.94);
    ctx.closePath();
    ctx.moveTo(0, r * 0.78);
    ctx.lineTo(r * 0.32, r * 0.6);
    ctx.lineTo(r * 0.32, r * 0.94);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, r * 0.78, r * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'duck') {
    // Speed aura when turbo dashed
    if (powered) {
      ctx.strokeStyle = 'rgba(255, 224, 65, 0.92)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-r * 1.1, -r * 0.55);
      ctx.lineTo(-r * 2.1, -r * 0.2);
      ctx.moveTo(-r * 1.1, 0);
      ctx.lineTo(-r * 2.4, 0);
      ctx.moveTo(-r * 1.1, r * 0.55);
      ctx.lineTo(-r * 2.1, r * 0.2);
      ctx.stroke();
    }
    // Head tuft
    ctx.fillStyle = '#ffd529';
    ctx.strokeStyle = '#a86f00';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.ellipse(-r * 0.12, -r * 0.96, r * 0.24, r * 0.3, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Bright sunshine duck body
    const dg = ctx.createRadialGradient(-r * 0.25, -r * 0.3, 2, 0, 0, r * 1.05);

    dg.addColorStop(0, '#fff794');
    dg.addColorStop(1, '#ffbe0f');
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Little wing
    ctx.fillStyle = '#ffab00';
    ctx.beginPath();
    ctx.ellipse(-r * 0.26, r * 0.22, r * 0.44, r * 0.28, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Vibrant orange beak
    ctx.fillStyle = '#ff6e14';
    ctx.strokeStyle = '#9e3800';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(r * 0.68, r * 0.08, r * 0.42, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Crisp eye & cheek
    ctx.fillStyle = '#241410';
    ctx.beginPath();
    ctx.arc(r * 0.26, -r * 0.22, r * 0.155, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(r * 0.22, -r * 0.27, r * 0.065, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,95,125,0.52)';
    ctx.beginPath();
    ctx.arc(r * 0.08, r * 0.1, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Crisp 5-point Star plushie with vivid gold-to-amber gradient
    const sg = ctx.createRadialGradient(-r * 0.2, -r * 0.2, 2, 0, 0, r * 1.15);

    sg.addColorStop(0, '#fff7a8');
    sg.addColorStop(0.55, '#ffc422');
    sg.addColorStop(1, '#e88b00');
    ctx.fillStyle = sg;
    ctx.strokeStyle = '#a85d00';
    ctx.lineWidth = 1.9;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? r * 1.14 : r * 0.56;

      if (i === 0) {
        ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      } else {
        ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cute star face
    ctx.fillStyle = '#3d2214';
    ctx.beginPath();
    ctx.arc(-r * 0.22, -r * 0.05, r * 0.12, 0, Math.PI * 2);
    ctx.arc(r * 0.22, -r * 0.05, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3d2214';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, r * 0.12, r * 0.18, 0.2, Math.PI - 0.2);
    ctx.stroke();

    // Crisp orbiting mini sparkles
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 2; i++) {
      const oa = (t || 0) * 5 + i * Math.PI;
      const ox = Math.cos(oa) * (r * 1.32);
      const oy = Math.sin(oa) * (r * 1.05);

      ctx.beginPath();
      ctx.arc(ox, oy, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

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
      // Stable twin pillars on the right side
      sbBlock(294, 230, 14, 64, 'stone'), sbBlock(338, 230, 14, 64, 'stone'), sbBlock(290, 216, 66, 14, 'foam'),
    ],
    clouds: [sbCloud(241, 278), sbCloud(241, 220), sbCloud(241, 164), sbCloud(323, 278)],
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
  foam:   { fill: '#ff9ec2', light: '#ffd4e4', stroke: '#b84a76', hp: 1 },
  wood:   { fill: '#e29e5e', light: '#f6cca0', stroke: '#7f4c20', hp: 2 },
  stone:  { fill: '#8ea7c2', light: '#cbd8e8', stroke: '#435972', hp: 3 },
  pillow: { fill: '#72dbb6', light: '#c0f5e2', stroke: '#26805f', hp: 99 },
};

const SLING_BIRD_EMOJI = { teddy: '🧸', duck: '🐥', star: '🌟' };

function drawSlingBlock(ctx, b) {
  const m = SLING_MAT_STYLE[b.mat];

  ctx.save();
  ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
  if (b.tilt) {
    ctx.rotate(b.tilt);
  }
  if (b.bounceAnim > 0) {
    const s = Math.sin(b.bounceAnim * Math.PI) * 0.18;

    ctx.scale(1 + s, 1 - s);
  }
  const hw = b.w / 2;
  const hh = b.h / 2;

  // Drop shadow
  ctx.fillStyle = 'rgba(71, 54, 79, 0.12)';
  roundRectPath(ctx, -hw + 1.5, -hh + 2, b.w, b.h, b.mat === 'pillow' ? 9 : 4);
  ctx.fill();

  // Body gradient
  const bg = ctx.createLinearGradient(0, -hh, 0, hh);

  bg.addColorStop(0, m.light);
  bg.addColorStop(1, m.fill);
  ctx.fillStyle = bg;
  ctx.strokeStyle = m.stroke;
  ctx.lineWidth = 2;
  roundRectPath(ctx, -hw, -hh, b.w, b.h, b.mat === 'pillow' ? 9 : 4);
  ctx.fill();
  ctx.stroke();

  if (b.mat === 'foam') {
    // Quilted stitched border
    ctx.save();
    ctx.strokeStyle = 'rgba(214, 111, 152, 0.45)';
    ctx.lineWidth = 1;
    ctx.setLineDash([2.5, 2.5]);
    roundRectPath(ctx, -hw + 3, -hh + 3, Math.max(2, b.w - 6), Math.max(2, b.h - 6), 2);
    ctx.stroke();
    ctx.restore();
  } else if (b.mat === 'wood') {
    // Subtle wood grain lines
    ctx.strokeStyle = 'rgba(159, 106, 57, 0.25)';
    ctx.lineWidth = 1;
    if (b.w > b.h) {
      ctx.beginPath();
      ctx.moveTo(-hw + 5, -2);
      ctx.lineTo(hw - 5, -2);
      ctx.moveTo(-hw + 9, 3);
      ctx.lineTo(hw - 9, 3);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-2, -hh + 6);
      ctx.lineTo(-2, hh - 6);
      ctx.moveTo(2.5, -hh + 10);
      ctx.lineTo(2.5, hh - 10);
      ctx.stroke();
    }
  } else if (b.mat === 'stone') {
    // Mortar line + bevel shine
    ctx.strokeStyle = 'rgba(85, 108, 133, 0.3)';
    ctx.lineWidth = 1.2;
    if (b.w > b.h) {
      ctx.beginPath();
      ctx.moveTo(0, -hh + 2);
      ctx.lineTo(0, hh - 2);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-hw + 2, 0);
      ctx.lineTo(hw - 2, 0);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(-hw + 3, -hh + 2, Math.max(2, b.w - 6), 2.5);
  } else if (b.mat === 'pillow') {
    // Tufted cushion dimples
    ctx.fillStyle = 'rgba(53, 156, 119, 0.55)';
    ctx.beginPath();
    ctx.arc(-hw * 0.42, 0, 2.3, 0, Math.PI * 2);
    ctx.arc(hw * 0.42, 0, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.ellipse(0, -hh * 0.45, hw * 0.65, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Progressive cracks when damaged
  if (b.hp < b.maxHp && b.mat !== 'pillow') {
    const dmgLvl = b.maxHp - b.hp;

    ctx.strokeStyle = 'rgba(60, 42, 65, 0.58)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.4, -hh * 0.5);
    ctx.lineTo(0, 0);
    ctx.lineTo(hw * 0.35, hh * 0.55);
    if (dmgLvl >= 2) {
      ctx.moveTo(hw * 0.42, -hh * 0.4);
      ctx.lineTo(-hw * 0.1, 0);
      ctx.lineTo(-hw * 0.38, hh * 0.45);
    }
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
    won: false,
    score: 0,
    time: 0,
    shake: 0,
    ammo: cfg.ammo.slice(),
    ammoIdx: 0,
    blocks: cfg.blocks.map(function (b) {
      const m = SLING_MAT_STYLE[b.mat];

      return Object.assign({}, b, { hp: m.hp, maxHp: m.hp, vy: 0, tilt: 0, tiltDir: 0, falling: false, bounceAnim: 0, alive: true });
    }),
    clouds: cfg.clouds.map(function (c) {
      return Object.assign({}, c, { alive: true });
    }),
    shield: cfg.shield ? Object.assign({}, cfg.shield, { curY: cfg.shield.y }) : null,
    proj: null,
    lastTrail: [],
    ghosts: [],
    rings: [],
    popups: [],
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
  if (document.activeElement && document.activeElement.blur) {
    document.activeElement.blur();
  }

  const wrap = add(stage, el('div', 'game-canvas-wrap'));
  const canvas = add(wrap, el('canvas', 'game-canvas'));
  const ctx = syncHiDpiCanvas(canvas, null, SLING_W, SLING_H);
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

  function addPopup(x, y, text, color) {
    st.popups.push({ x: x, y: y, text: text, color: color || '#47364f', life: 0.85, maxLife: 0.85 });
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
    const left = st.ammo.length - st.ammoIdx;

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
    st.won = won;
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
    if (st.proj && st.proj.trail.length > 0) {
      st.lastTrail = st.proj.trail.slice();
    }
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
      ? T('Duck: tap or Space mid-air for turbo dash! 🐥', 'Patinho: toca ou Espaço no ar para turbo! 🐥', 'Patito: ¡toca o Espacio para turbo! 🐥', 'Canard : touche ou Espace pour turbo ! 🐥', 'Ente: tipp oder Leertaste für Turbo! 🐥', 'Paperella: tocca o Spazio per turbo! 🐥')
      : (kind === 'star'
        ? T('Star: tap or Space mid-air for shockwave! 🌟', 'Estrela: toca ou Espaço no ar para onda! 🌟', 'Estrella: ¡toca o Espacio para onda! 🌟', 'Étoile : touche ou Espace pour l\'onde ! 🌟', 'Stern: tipp oder Leertaste für Welle! 🌟', 'Stella: tocca o Spazio per onda! 🌟')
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
      angle: 0,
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
      return false;
    }
    b.hp -= dmg;
    if (b.hp <= 0) {
      b.alive = false;
      st.score += 35;
      st.shake = Math.max(st.shake, 3.2);
      gameSfx('break');
      burst(b.x + b.w / 2, b.y + b.h / 2, SLING_MAT_STYLE[b.mat].fill, 11);
      addPopup(b.x + b.w / 2, b.y, '+35', '#7b5369');
      return true;
    }
    gameSfx('wood');
    burst(b.x + b.w / 2, b.y + b.h / 2, SLING_MAT_STYLE[b.mat].light, 4);
    return false;
  }

  function popCloud(c) {
    if (!c.alive) {
      return;
    }
    c.alive = false;
    st.score += 150;
    st.shake = Math.max(st.shake, 4.5);
    gameSfx('bonus');
    burst(c.x, c.y, '#ffe26a', 15);
    burst(c.x, c.y, '#ff9ec2', 9);
    addPopup(c.x, c.y - 12, '+150', '#d85b8a');
    updateHud();
  }

  function activatePower() {
    const p = st.proj;

    if (!p || p.powerUsed) {
      return false;
    }
    if (p.kind === 'duck') {
      p.powerUsed = true;
      p.vx = Math.max(p.vx, 210) * 1.85;
      p.vy *= 0.22;
      st.shake = Math.max(st.shake, 3.5);
      gameSfx('power');
      burst(p.x, p.y, '#ffe26a', 12);
      addPopup(p.x, p.y - 14, 'ZOOM!', '#d68a00');
      return true;
    }
    if (p.kind === 'star') {
      p.powerUsed = true;
      st.shake = Math.max(st.shake, 7.5);
      gameSfx('boom');
      burst(p.x, p.y, '#ffe26a', 22);
      burst(p.x, p.y, '#ff9ec2', 14);
      st.rings.push({ x: p.x, y: p.y, r: 10, maxR: 96, life: 0.42, maxLife: 0.42 });
      addPopup(p.x, p.y - 16, 'BOOM!', '#d85b8a');
      const R = 92;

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
      return true;
    }
    return false;
  }

  function toCanvasPos(event) {
    const rect = canvas.getBoundingClientRect();

    return {
      x: ((event.clientX - rect.left) / Math.max(1, rect.width)) * SLING_W,
      y: ((event.clientY - rect.top) / Math.max(1, rect.height)) * SLING_H,
    };
  }

  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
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

    if (Math.hypot(pos.x - SLING_ANCHOR_X, pos.y - SLING_ANCHOR_Y) <= 78) {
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

  // PC keyboard shortcuts
  gameKeyHandler = function (e) {
    if (gameState !== st) {
      return;
    }
    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      if (st.running && !st.paused && st.proj) {
        activatePower();
      }
    } else if (e.key === 'p' || e.key === 'P') {
      e.preventDefault();
      pauseBtn.click();
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      gameOpen('teddy_sling', levelIndex);
    } else if ((e.key === 'n' || e.key === 'N' || e.key === 'Enter') && st.running && !st.paused && st.proj) {
      e.preventDefault();
      advanceProjectile();
    }
  };
  document.addEventListener('keydown', gameKeyHandler);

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

  function blockIntersectsRect(b, x, y, w, h) {
    return b.x < x + w && b.x + b.w > x && b.y < y + h && b.y + b.h > y;
  }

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

  function stepBlocks(dt) {
    for (const b of st.blocks) {
      if (!b.alive) {
        continue;
      }
      if (b.bounceAnim > 0) {
        b.bounceAnim = Math.max(0, b.bounceAnim - dt * 3.2);
      }

      let floorY = SLING_GROUND;
      let supLeft = b.y + b.h >= SLING_GROUND - 1;
      let supRight = supLeft;
      let floorBlock = null;

      for (const other of st.blocks) {
        if (other === b || !other.alive) {
          continue;
        }
        const horizOverlap = other.x < b.x + b.w - 3 && other.x + other.w > b.x + 3;

        if (horizOverlap && other.y >= b.y + b.h - 4) {
          if (other.y < floorY) {
            floorY = other.y;
            floorBlock = other;
          }
          if (Math.abs(other.y - (b.y + b.h)) <= 6) {
            if (other.x < b.x + b.w * 0.45 && other.x + other.w > b.x + 2) {
              supLeft = true;
            }
            if (other.x + other.w > b.x + b.w * 0.55 && other.x < b.x + b.w - 2) {
              supRight = true;
            }
          }
        }
      }

      // Real beam tilt/collapse when one side loses its pillar
      if (b.w >= 48 && b.y + b.h < SLING_GROUND - 4 && (supLeft !== supRight)) {
        b.falling = true;
        b.tiltDir = supLeft ? 1 : -1;
      }
      if (b.falling) {
        b.tilt = clamp(b.tilt + b.tiltDir * dt * 1.1, -0.35, 0.35);
      }

      if (b.y + b.h < floorY - 0.5 || b.falling) {
        b.vy += 430 * dt;
        b.y += b.vy * dt;
        if (b.y + b.h >= floorY) {
          b.y = floorY - b.h;
          if (b.vy > 95) {
            if (floorBlock && floorBlock.mat !== 'pillow') {
              damageBlock(floorBlock, 1);
            }
            damageBlock(b, 1);
          }
          b.vy = 0;
          b.falling = false;
          b.tilt *= 0.4;
        }
      } else {
        b.vy = 0;
      }

      for (const c of st.clouds) {
        if (c.alive && b.vy > 40 && blockIntersectsRect(b, c.x - c.r, c.y - c.r, c.r * 2, c.r * 2)) {
          popCloud(c);
        }
      }
    }
  }

  function stepPhysics(dt) {
    st.time += dt;
    if (st.shake > 0) {
      st.shake = Math.max(0, st.shake - dt * 18);
    }
    if (st.shield) {
      st.shield.curY = st.shield.y + Math.sin(st.time * st.shield.speed) * st.shield.amp;
    }

    stepBlocks(dt);

    if (st.proj) {
      const p = st.proj;
      const subSteps = 2;
      const sdt = dt / subSteps;

      for (let s = 0; s < subSteps; s++) {
        p.age += sdt;
        p.vx += (cfg.wind || 0) * 18 * sdt;
        p.vy += SLING_G * sdt;
        p.x += p.vx * sdt;
        p.y += p.vy * sdt;
        p.angle += p.vx * 0.012 * sdt;

        if (p.kind === 'duck' && p.powerUsed && Math.random() < 0.45) {
          st.ghosts.push({ x: p.x, y: p.y, r: p.r * 0.9, life: 0.22 });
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
          const hitSh = resolveRectCollision(p, st.shield.x, st.shield.curY, st.shield.w, st.shield.h, 0.72);

          if (hitSh) {
            gameSfx('wood');
            burst(p.x, p.y, '#d6c6ff', 5);
          }
        }

        for (const b of st.blocks) {
          if (!b.alive) {
            continue;
          }
          // Check hit without bouncing first so we can plow cleanly through shattered blocks
          const cx = clamp(p.x, b.x, b.x + b.w);
          const cy = clamp(p.y, b.y, b.y + b.h);
          const d2 = (p.x - cx) * (p.x - cx) + (p.y - cy) * (p.y - cy);

          if (d2 >= p.r * p.r) {
            continue;
          }
          if (b.mat === 'pillow') {
            resolveRectCollision(p, b.x, b.y, b.w, b.h, 1.08);
            p.vy = Math.min(p.vy, -250);
            b.bounceAnim = 1;
            gameSfx('spring');
            burst(p.x, p.y, '#9ee8ce', 7);
            addPopup(b.x + b.w / 2, b.y - 8, 'BOING!', '#2f9b73');
          } else {
            const speed = Math.hypot(p.vx, p.vy);
            let dmg = 1;

            if (p.kind === 'duck' && p.powerUsed) {
              dmg = 2;
            } else if (p.kind === 'teddy' && speed > 260 && (b.mat === 'foam' || b.mat === 'wood')) {
              dmg = 2;
            }
            const shattered = damageBlock(b, dmg);

            if (shattered) {
              p.vx *= 0.74;
              p.vy *= 0.74;
            } else {
              resolveRectCollision(p, b.x, b.y, b.w, b.h, 0.44);
            }
          }
        }

        for (const c of st.clouds) {
          if (c.alive && Math.hypot(p.x - c.x, p.y - c.y) <= p.r + c.r + 3) {
            popCloud(c);
            p.vx *= 0.78;
            p.vy *= 0.78;
          }
        }
      }

      if (p.age > 0.03 && (p.trail.length === 0 || Math.hypot(p.x - p.trail[p.trail.length - 1].x, p.y - p.trail[p.trail.length - 1].y) > 9)) {
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 26) {
          p.trail.shift();
        }
      }

      if (cloudsAlive() === 0) {
        st.settleTimer += dt;
        if (st.settleTimer > 0.52) {
          finish(true);
          return;
        }
      } else {
        const out = p.x > SLING_W + 40 || p.x < -40 || p.y > SLING_H + 40;
        const slow = Math.hypot(p.vx, p.vy) < 26 && p.age > 0.55;

        if (out || slow || p.age > 5.0) {
          st.settleTimer += dt;
          if (out || st.settleTimer > 0.5) {
            advanceProjectile();
          }
        } else {
          st.settleTimer = 0;
        }
      }
    }

    for (let i = st.ghosts.length - 1; i >= 0; i--) {
      st.ghosts[i].life -= dt;
      if (st.ghosts[i].life <= 0) {
        st.ghosts.splice(i, 1);
      }
    }
    for (let i = st.rings.length - 1; i >= 0; i--) {
      const rg = st.rings[i];

      rg.life -= dt;
      rg.r = rg.maxR * (1 - rg.life / rg.maxLife);
      if (rg.life <= 0) {
        st.rings.splice(i, 1);
      }
    }
    for (let i = st.popups.length - 1; i >= 0; i--) {
      st.popups[i].life -= dt;
      st.popups[i].y -= 30 * dt;
      if (st.popups[i].life <= 0) {
        st.popups.splice(i, 1);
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
    syncHiDpiCanvas(canvas, ctx, SLING_W, SLING_H);
    ctx.save();
    if (st.shake > 0.1) {
      ctx.translate((Math.random() - 0.5) * st.shake * 2, (Math.random() - 0.5) * st.shake * 2);
    }

    drawArcadeSky(ctx, SLING_W, SLING_H, cfg.theme, st.time, 0);
    drawParallaxHills(ctx, SLING_W, SLING_GROUND, cfg.theme, 0);

    // Translucent breeze ribbons when wind is active
    if (cfg.wind) {
      const dir = cfg.wind > 0 ? 1 : -1;

      ctx.strokeStyle = cfg.theme === 'night' ? 'rgba(200,220,255,0.22)' : 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const wy = 66 + i * 44;
        const speed = 42 + Math.abs(cfg.wind) * 14;
        const wx = (((i * 110 + st.time * speed * dir) % (SLING_W + 90)) + (SLING_W + 90)) % (SLING_W + 90) - 45;

        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.quadraticCurveTo(wx + 16 * dir, wy - 5, wx + 32 * dir, wy);
        ctx.stroke();
      }
    }

    // Ground strip with crisp grass tufts
    ctx.fillStyle = cfg.theme === 'night' ? '#2c5041' : '#58c074';
    ctx.fillRect(0, SLING_GROUND, SLING_W, SLING_H - SLING_GROUND);
    ctx.fillStyle = cfg.theme === 'night' ? '#49735f' : '#3e9f59';
    ctx.fillRect(0, SLING_GROUND, SLING_W, 6);
    ctx.fillStyle = cfg.theme === 'night' ? '#58937c' : '#85e096';
    ctx.fillRect(0, SLING_GROUND, SLING_W, 3);
    ctx.fillStyle = cfg.theme === 'night' ? '#223e33' : '#b87f4f';
    ctx.fillRect(0, SLING_GROUND + 16, SLING_W, SLING_H - SLING_GROUND - 16);
    // Tiny grass blade accents
    ctx.fillStyle = cfg.theme === 'night' ? '#4c806a' : '#3b9655';
    for (let gb = 14; gb < SLING_W; gb += 24) {
      ctx.beginPath();
      ctx.moveTo(gb, SLING_GROUND);
      ctx.lineTo(gb + 3, SLING_GROUND - 4);
      ctx.lineTo(gb + 6, SLING_GROUND);
      ctx.closePath();
      ctx.fill();
    }

    // Clean pill wind badge
    if (cfg.wind) {
      const strength = Math.min(3, Math.ceil(Math.abs(cfg.wind) / 1.9));

      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.strokeStyle = 'rgba(130,115,155,0.3)';
      ctx.lineWidth = 1.5;
      roundRectPath(ctx, 10, 10, 92, 24, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#47364f';
      ctx.font = '600 11.5px Fredoka, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(cfg.wind > 0 ? 'Wind →' : '← Wind', 18, 22);
      for (let k = 0; k < 3; k++) {
        ctx.fillStyle = k < strength ? '#ff7fa5' : 'rgba(71,54,79,0.18)';
        ctx.fillRect(72 + k * 7, 17 + (2 - k) * 2, 5, 6 + k * 2);
      }
    }

    // Slingshot grass mound shadow
    ctx.fillStyle = 'rgba(40,80,50,0.18)';
    ctx.beginPath();
    ctx.ellipse(SLING_ANCHOR_X, SLING_GROUND + 2, 24, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Waiting plushies queued beside the slingshot
    for (let i = st.ammoIdx + 1; i < st.ammo.length; i++) {
      const qi = i - (st.ammoIdx + 1);
      const qx = 40 - qi * 22;

      if (qx < 10) {
        break;
      }
      const hop = Math.abs(Math.sin(st.time * 3.2 + qi * 1.1)) * 4;

      drawPlushie(ctx, st.ammo[i], qx, SLING_GROUND - 10 - hop, 9.5, 0, 1, 1, false, st.time);
    }

    // Previous-shot faint ghost trail
    if (st.lastTrail.length > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
      for (const gpt of st.lastTrail) {
        ctx.beginPath();
        ctx.arc(gpt.x, gpt.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Back fork of slingshot (3D shaded wood)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#6f3e19';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(SLING_ANCHOR_X, SLING_GROUND + 2);
    ctx.lineTo(SLING_ANCHOR_X, SLING_ANCHOR_Y + 28);
    ctx.lineTo(SLING_ANCHOR_X + 11, SLING_ANCHOR_Y);
    ctx.stroke();
    ctx.strokeStyle = '#9c5d2c';
    ctx.lineWidth = 6;
    ctx.stroke();

    // Aim trajectory preview dots (16 crisp outlined dots matching gravity + wind)
    if (st.pulling) {
      const vx = (SLING_ANCHOR_X - st.pullX) * SLING_LAUNCH_K;
      const vy = (SLING_ANCHOR_Y - st.pullY) * SLING_LAUNCH_K;

      for (let i = 1; i <= 16; i++) {
        const tt = i * 0.055;
        const px = SLING_ANCHOR_X + vx * tt + 0.5 * (cfg.wind || 0) * 18 * tt * tt;
        const py = SLING_ANCHOR_Y + vy * tt + 0.5 * SLING_G * tt * tt;

        if (py > SLING_GROUND) {
          break;
        }
        const a = Math.max(0.28, 0.96 - i * 0.042);

        ctx.fillStyle = `rgba(255, 79, 139, ${a.toFixed(2)})`;
        ctx.strokeStyle = `rgba(255, 255, 255, ${a.toFixed(2)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(1.8, 3.9 - i * 0.14), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    const bx = st.pulling ? st.pullX : SLING_ANCHOR_X;
    const by = st.pulling ? st.pullY : SLING_ANCHOR_Y;
    const pullRatio = clamp(Math.hypot(SLING_ANCHOR_X - bx, SLING_ANCHOR_Y - by) / SLING_MAX_PULL, 0, 1);
    const bandW = 5 - pullRatio * 2;

    // Back elastic band
    if (!st.proj && st.ammoIdx < st.ammo.length) {
      ctx.strokeStyle = '#4e2912';
      ctx.lineWidth = bandW;
      ctx.beginPath();
      ctx.moveTo(SLING_ANCHOR_X + 11, SLING_ANCHOR_Y + 1);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }

    // Moving crystal shield obstacle with vertical dotted track
    if (st.shield) {
      ctx.save();
      ctx.strokeStyle = 'rgba(130, 105, 200, 0.35)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(st.shield.x + st.shield.w / 2, st.shield.y - st.shield.amp);
      ctx.lineTo(st.shield.x + st.shield.w / 2, st.shield.y + st.shield.h + st.shield.amp);
      ctx.stroke();
      ctx.restore();

      const shg = ctx.createLinearGradient(st.shield.x, st.shield.curY, st.shield.x + st.shield.w, st.shield.curY);

      shg.addColorStop(0, '#ebe0ff');
      shg.addColorStop(0.5, '#b698ff');
      shg.addColorStop(1, '#8462d4');
      ctx.fillStyle = shg;
      ctx.strokeStyle = '#5c41a8';
      ctx.lineWidth = 2;
      roundRectPath(ctx, st.shield.x, st.shield.curY, st.shield.w, st.shield.h, 6);
      ctx.fill();
      ctx.stroke();
    }

    // Tower blocks
    for (const b of st.blocks) {
      if (b.alive) {
        drawSlingBlock(ctx, b);
      }
    }

    // Grumpy cloud targets (scared when projectile approaches)
    for (const c of st.clouds) {
      if (!c.alive) {
        continue;
      }
      const scared = !!(st.proj && Math.hypot(st.proj.x - c.x, st.proj.y - c.y) < 95);

      drawGrumpyCloud(ctx, c.x, c.y, c.r, false, st.time, scared);
    }

    // Duck turbo afterimages
    for (const g of st.ghosts) {
      ctx.globalAlpha = Math.max(0, g.life * 2.2);
      ctx.fillStyle = '#ffe56b';
      ctx.beginPath();
      ctx.arc(g.x, g.y, g.r * (g.life / 0.22), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Active projectile or perched plushie
    if (st.proj) {
      for (let i = 0; i < st.proj.trail.length; i++) {
        const tpt = st.proj.trail[i];

        ctx.fillStyle = 'rgba(255,255,255,0.78)';
        ctx.beginPath();
        ctx.arc(tpt.x, tpt.y, 1.8 + (i / st.proj.trail.length) * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      const spd = Math.hypot(st.proj.vx, st.proj.vy);
      const sx = 1 + clamp(spd / 1600, 0, 0.14);

      drawPlushie(ctx, st.proj.kind, st.proj.x, st.proj.y, st.proj.r, st.proj.angle, sx, 1 / sx, st.proj.powerUsed, st.time);
    } else if (st.ammoIdx < st.ammo.length) {
      drawPlushie(ctx, st.ammo[st.ammoIdx], bx, by, 13, 0, 1, 1, false, st.time);

      // Leather pouch + front elastic band
      ctx.fillStyle = '#6f3e19';
      ctx.beginPath();
      ctx.arc(bx - 2, by + 1, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5a3216';
      ctx.lineWidth = bandW;
      ctx.beginPath();
      ctx.moveTo(SLING_ANCHOR_X - 11, SLING_ANCHOR_Y + 1);
      ctx.lineTo(bx, by);
      ctx.stroke();

      if (st.hintShown && !st.pulling) {
        const pulse = Math.sin(st.time * 4) * 5;

        ctx.strokeStyle = 'rgba(255,111,156,0.85)';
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
    ctx.strokeStyle = '#8b4d22';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(SLING_ANCHOR_X, SLING_ANCHOR_Y + 28);
    ctx.lineTo(SLING_ANCHOR_X - 11, SLING_ANCHOR_Y);
    ctx.stroke();
    ctx.strokeStyle = '#be7842';
    ctx.lineWidth = 5;
    ctx.stroke();

    // Expanding star shockwave rings
    for (const rg of st.rings) {
      const a = Math.max(0, rg.life / rg.maxLife);

      ctx.strokeStyle = `rgba(255, 224, 96, ${a.toFixed(2)})`;
      ctx.lineWidth = 6 * a;
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 130, 180, ${(a * 0.85).toFixed(2)})`;
      ctx.lineWidth = 3 * a;
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rg.r * 0.72, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Particles
    for (const pt of st.particles) {
      ctx.globalAlpha = Math.max(0, pt.life);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating impact/score popups
    ctx.font = '700 13px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    for (const pop of st.popups) {
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3;
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // Export clean hooks for automated tests & screenshots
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
  st.activatePower = activatePower;
  st.stepDt = stepPhysics;
  st.renderNow = draw;
  st.winNow = function () {
    for (const c of st.clouds) {
      popCloud(c);
    }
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
const MARIO_JUMP_VY = -458;
const MARIO_MAX_SPEED = 200;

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
  const flagX = len - 110;
  const gaps = [];
  const gapCount = Math.min(7, Math.floor((idx + 1) / 1.5));

  // Invariant 1 & 2: gap width <= 90px and solid runway >= 130px between gaps
  const usableStart = 320;
  const usableEnd = flagX - 180;
  const slot = gapCount > 0 ? Math.floor((usableEnd - usableStart) / gapCount) : 0;

  for (let g = 0; g < gapCount; g++) {
    const gw = 56 + Math.min(34, idx * 3); // max 90px
    const maxOffset = Math.max(0, slot - gw - 132);
    const gx = usableStart + g * slot + (g % 2 === 1 ? Math.min(28, maxOffset) : 0);

    if (gaps.length === 0 || gx - gaps[gaps.length - 1][1] >= 130) {
      gaps.push([gx, gx + gw]);
    }
  }

  // Helper: find the solid ground segment [segStart, segEnd] containing x, or null if in a gap
  const segments = [];
  let cur = 0;

  for (const gp of gaps) {
    segments.push([cur, gp[0]]);
    cur = gp[1];
  }
  segments.push([cur, len]);

  function findSegment(x) {
    for (const seg of segments) {
      if (x >= seg[0] && x <= seg[1]) {
        return seg;
      }
    }
    return null;
  }

  function nearAnyGap(x, margin) {
    return gaps.some(function (gp) { return x > gp[0] - margin && x < gp[1] + margin; });
  }

  const platforms = [];
  const qblocks = [];
  const stars = [];
  const enemies = [];
  const springs = [];
  const movers = [];
  const spikes = [];

  // Place ? blocks, static platforms, stars, and springs cleanly
  let sx = 172;

  while (sx < flagX - 130) {
    // Keep ? blocks well clear of gaps so jumping over a pit never bonks your head into the pit
    if (!nearAnyGap(sx + 14, 72)) {
      const reward = qblocks.length % 3 === 1 ? 'shield' : (qblocks.length % 2 === 0 ? 'bottle' : 'star');

      qblocks.push({ x: sx, y: 174, hit: false, reward: reward });
      stars.push({ x: sx + 14, y: 140, got: false });
      stars.push({ x: sx + 54, y: 204, got: false });
    }
    if (sx + 150 < flagX - 150 && (sx % 210 < 105)) {
      const py = 168 + (idx % 2) * 10; // strictly 168..178, reachable from ground
      const px = sx + 78;

      if (!qblocks.some(function (qb) { return px < qb.x + 38 && px + 74 > qb.x - 10; })) {
        platforms.push({ x: px, y: py, w: 74, h: 14 });
        stars.push({ x: px + 37, y: py - 24, got: false });
      }
    }
    if (idx >= 2 && sx % 320 < 180 && !nearAnyGap(sx + 74, 64)) {
      const spx = sx + 58;

      if (spx > 160 && spx < flagX - 150) {
        springs.push({ x: spx, y: MARIO_GY - 14, w: 28, h: 14 });
      }
    }
    sx += 210 - Math.min(42, idx * 3);
  }

  // Invariant 5: moving cloud platforms placed in clear air space (no overlap with platforms or ? blocks)
  if (idx >= 3) {
    const mc = Math.min(4, Math.floor((idx - 1) / 2));

    for (let m = 0; m < mc; m++) {
      const mx = 420 + m * 360;

      if (mx < flagX - 200) {
        const ampX = m % 2 === 0 ? 40 : 0;
        const ampY = m % 2 === 1 ? 22 : 0;
        const baseY = 168;
        const boxL = mx - ampX - 10;
        const boxR = mx + 66 + ampX + 10;
        const boxT = baseY - ampY - 8;
        const boxB = baseY + 14 + ampY + 8;
        const overlapsStatic = platforms.some(function (pl) {
          return boxL < pl.x + pl.w && boxR > pl.x && boxT < pl.y + pl.h && boxB > pl.y;
        }) || qblocks.some(function (qb) {
          return boxL < qb.x + 28 && boxR > qb.x && boxT < qb.y + 28 && boxB > qb.y;
        });

        if (!overlapsStatic) {
          movers.push({ x: mx, baseX: mx, y: baseY, baseY: baseY, w: 66, h: 14, ampX: ampX, ampY: ampY, speed: 1.45 + idx * 0.12, dx: 0, dy: 0 });
        }
      }
    }
  }

  // Invariant 3: spikes strictly on solid ground, >= 58px from gap edges/springs/start/flag, never stacked
  if (idx >= 7) {
    const spCount = Math.min(6, idx - 5);
    const step = Math.round((flagX - 460) / spCount);

    for (let s = 0; s < spCount; s++) {
      let px = 360 + s * step;
      const seg = findSegment(px);

      if (!seg) {
        continue;
      }
      // Shift inside segment if close to a gap edge
      if (px - seg[0] < 60) {
        px = seg[0] + 62;
      }
      if (seg[1] - (px + 24) < 60) {
        px = seg[1] - 86;
      }
      if (px < 220 || px + 24 > flagX - 120) {
        continue;
      }
      if (px < seg[0] + 58 || px + 24 > seg[1] - 58) {
        continue;
      }
      if (springs.some(function (sp) { return Math.abs(sp.x - px) < 62; })) {
        continue;
      }
      // Keep spikes clear of ? blocks so jumping over a spike never bonks your head onto it
      if (qblocks.some(function (qb) { return px < qb.x + 62 && px + 24 > qb.x - 34; })) {
        continue;
      }
      if (spikes.some(function (sp) { return Math.abs(sp.x - px) < 88; })) {
        continue;
      }
      spikes.push({ x: px, y: MARIO_GY - 14, w: 24, h: 14 });
    }
  }

  // Invariant 4: enemy patrol [minX, maxX] strictly clamped inside its solid segment & clear of spikes
  const enemyCount = 2 + Math.min(9, idx);

  for (let e = 0; e < enemyCount; e++) {
    const ex = 270 + Math.round(((flagX - 410) / enemyCount) * e);
    const seg = findSegment(ex);

    if (!seg || seg[1] - seg[0] < 80) {
      continue;
    }
    let minX = Math.max(seg[0] + 24, ex - 58);
    let maxX = Math.min(seg[1] - 24, ex + 58);

    // Trim patrol range so enemy stays >= 22px clear of spikes
    for (const spk of spikes) {
      if (spk.x + spk.w + 22 > minX && spk.x - 22 < maxX) {
        if (spk.x >= ex) {
          maxX = Math.min(maxX, spk.x - 24);
        } else {
          minX = Math.max(minX, spk.x + spk.w + 24);
        }
      }
    }
    if (maxX - minX < 34) {
      continue;
    }
    const clampedX = Math.min(maxX - 4, Math.max(minX + 4, ex));

    enemies.push({ x: clampedX, y: MARIO_GY - 15, r: 14, vx: (e % 2 === 0 ? -1 : 1) * (44 + idx * 5), minX: minX, maxX: maxX, alive: true });
  }

  // Decorative flowers on solid ground
  const flowers = [];

  for (let fx = 42; fx < flagX - 50; fx += 76 + (fx % 37)) {
    if (!nearAnyGap(fx, 18)) {
      flowers.push({ x: fx, color: ['#ff85ad', '#ffd54f', '#ffffff', '#b59cff'][flowers.length % 4] });
    }
  }

  return {
    theme: themes[idx],
    label: labels[idx],
    len: len,
    flagX: flagX,
    gaps: gaps,
    platforms: platforms,
    qblocks: qblocks,
    stars: stars,
    enemies: enemies,
    springs: springs,
    movers: movers,
    spikes: spikes,
    flowers: flowers,
  };
}

const MARIO_LEVELS = Array.from({ length: 12 }, function (_, i) { return makeMarioLevel(i); });

function mountMarioGame(ui, levelIndex) {
  const { stage, hudGoal, hudStat, hudScore, goalFill, msgEl, pauseBtn } = ui;
  const cfg = MARIO_LEVELS[levelIndex];
  const st = {
    running: true,
    paused: false,
    won: false,
    cfg: cfg,
    time: 0,
    score: 0,
    hearts: 3,
    shield: false,
    starsGot: 0,
    starsTotal: cfg.stars.length,
    camX: 0,
    invuln: 0,
    safeX: 56,
    coyoteTimer: 0,
    jumpBuffer: 0,
    player: { x: 56, y: MARIO_GY - 30, w: 24, h: 30, vx: 0, vy: 0, onGround: false, facing: 1, walk: 0, sx: 1, sy: 1 },
    keys: { left: false, right: false, jump: false },
    touch: { left: false, right: false, jump: false },
    input: { left: false, right: false, jump: false },
    qblocks: cfg.qblocks.map(function (b) { return Object.assign({}, b, { bump: 0, popItem: null }); }),
    stars: cfg.stars.map(function (s) { return Object.assign({}, s); }),
    enemies: cfg.enemies.map(function (e) { return Object.assign({}, e); }),
    springs: cfg.springs.map(function (sp) { return Object.assign({}, sp, { anim: 0 }); }),
    movers: cfg.movers.map(function (m) { return Object.assign({}, m); }),
    dust: [],
    popups: [],
    lastTs: 0,
  };

  gameState = st;
  stage.className = 'game-stage mario-stage';
  // Blur any previously clicked button so Space immediately jumps instead of clicking Switch
  if (document.activeElement && document.activeElement.blur) {
    document.activeElement.blur();
  }

  const wrap = add(stage, el('div', 'game-canvas-wrap'));
  const canvas = add(wrap, el('canvas', 'game-canvas'));
  const ctx = syncHiDpiCanvas(canvas, null, MARIO_W, MARIO_H);
  const pausedBadge = add(wrap, el('div', 'game-paused-badge', T('Paused', 'Em pausa', 'En pausa', 'En pause', 'Pausiert', 'In pausa')));

  pausedBadge.hidden = true;

  // Compact PC keyboard hint (shown automatically on desktop fine-pointer devices)
  const kbdHint = add(stage, el('div', 'mario-kbd-hint'));
  const kArrows = add(kbdHint, el('span', ''));

  add(kArrows, el('kbd', '', '←'));
  add(kArrows, el('span', '', ' '));
  add(kArrows, el('kbd', '', '→'));
  add(kArrows, el('span', '', ' ' + T('Move', 'Mover', 'Mover', 'Bouger', 'Laufen', 'Muovi')));
  add(kbdHint, el('span', '', '·'));
  const kJump = add(kbdHint, el('span', ''));

  add(kJump, el('kbd', '', 'Space'));
  add(kJump, el('span', '', ' / '));
  add(kJump, el('kbd', '', '↑'));
  add(kJump, el('span', '', ' ' + T('Jump', 'Saltar', 'Saltar', 'Saut', 'Hüpf', 'Salta')));
  add(kbdHint, el('span', '', '·'));
  const kPause = add(kbdHint, el('span', ''));

  add(kPause, el('kbd', '', 'P'));
  add(kPause, el('span', '', ' ' + T('Pause', 'Pausa', 'Pausa', 'Pause', 'Pause', 'Pausa')));

  // True multi-touch controls strip (hidden on desktop PC unless touch is used)
  const ctrls = add(stage, el('div', 'mario-controls'));
  const dpad = add(ctrls, el('div', 'mario-dpad'));
  const leftBtn = button(dpad, 'soft mario-ctrl-btn', '◀', null);
  const rightBtn = button(dpad, 'soft mario-ctrl-btn', '▶', null);
  const jumpBtn = button(ctrls, 'primary mario-ctrl-btn jump', T('JUMP', 'SALTAR', 'SALTAR', 'SAUT', 'HÜPF', 'SALTA'), null);

  const dpadPointers = new Map();
  const jumpPointers = new Set();

  function markTouchActive(e) {
    if (!e || e.pointerType === 'touch' || e.type === 'touchstart') {
      stage.classList.add('touch-active');
    }
  }

  function syncInput() {
    st.input.left = st.keys.left || st.touch.left;
    st.input.right = st.keys.right || st.touch.right;
    st.input.jump = st.keys.jump || st.touch.jump;
  }

  function syncDpadState() {
    let wantLeft = false;
    let wantRight = false;

    for (const dir of dpadPointers.values()) {
      if (dir === 'left') {
        wantLeft = true;
      } else if (dir === 'right') {
        wantRight = true;
      }
    }
    st.touch.left = wantLeft;
    st.touch.right = wantRight;
    leftBtn.classList.toggle('pressed', wantLeft);
    rightBtn.classList.toggle('pressed', wantRight);
    syncInput();
  }

  function dpadDirAt(clientX) {
    const rect = dpad.getBoundingClientRect();

    return clientX < rect.left + rect.width / 2 ? 'left' : 'right';
  }

  function preventCtx(e) { e.preventDefault(); }
  stage.addEventListener('contextmenu', preventCtx);
  stage.addEventListener('selectstart', preventCtx);
  stage.addEventListener('touchstart', markTouchActive, { passive: true });

  // Unified thumb-slide D-pad (supports dragging thumb smoothly left <-> right)
  dpad.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    markTouchActive(e);
    if (dpad.setPointerCapture) {
      try { dpad.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    dpadPointers.set(e.pointerId, dpadDirAt(e.clientX));
    syncDpadState();
  });
  dpad.addEventListener('pointermove', function (e) {
    if (!dpadPointers.has(e.pointerId)) {
      return;
    }
    e.preventDefault();
    const dir = dpadDirAt(e.clientX);

    if (dpadPointers.get(e.pointerId) !== dir) {
      dpadPointers.set(e.pointerId, dir);
      syncDpadState();
    }
  });
  function releaseDpad(e) {
    if (dpadPointers.delete(e.pointerId)) {
      syncDpadState();
    }
  }
  dpad.addEventListener('pointerup', releaseDpad);
  dpad.addEventListener('pointercancel', releaseDpad);

  // Independent multi-touch JUMP button
  jumpBtn.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    markTouchActive(e);
    if (jumpBtn.setPointerCapture) {
      try { jumpBtn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    jumpPointers.add(e.pointerId);
    st.touch.jump = true;
    jumpBtn.classList.add('pressed');
    syncInput();
    queueJump();
  });
  function releaseJumpPtr(e) {
    if (jumpPointers.delete(e.pointerId)) {
      const held = jumpPointers.size > 0;

      st.touch.jump = held;
      jumpBtn.classList.toggle('pressed', held);
      syncInput();
      if (!st.input.jump) {
        releaseJump();
      }
    }
  }
  jumpBtn.addEventListener('pointerup', releaseJumpPtr);
  jumpBtn.addEventListener('pointercancel', releaseJumpPtr);

  function queueJump() {
    if (!st.running || st.paused) {
      return;
    }
    st.jumpBuffer = 0.13;
  }

  function releaseJump() {
    if (st.player.vy < -160) {
      st.player.vy *= 0.54;
    }
  }

  function performJump() {
    st.player.vy = MARIO_JUMP_VY;
    st.player.onGround = false;
    st.coyoteTimer = 0;
    st.jumpBuffer = 0;
    st.player.sx = 0.78;
    st.player.sy = 1.24;
    addDust(st.player.x + st.player.w / 2, st.player.y + st.player.h, 5);
    gameSfx('jump');
  }

  function clearAllInput() {
    st.keys.left = false;
    st.keys.right = false;
    st.keys.jump = false;
    dpadPointers.clear();
    jumpPointers.clear();
    st.touch.left = false;
    st.touch.right = false;
    st.touch.jump = false;
    leftBtn.classList.remove('pressed');
    rightBtn.classList.remove('pressed');
    jumpBtn.classList.remove('pressed');
    syncInput();
  }

  gameKeyHandler = function (e) {
    if (gameState !== st) {
      return;
    }
    if (e.key === 'ArrowLeft' || e.code === 'ArrowLeft' || e.code === 'KeyA' || e.key === 'a' || e.key === 'A') {
      e.preventDefault();
      st.keys.left = true;
      syncInput();
    } else if (e.key === 'ArrowRight' || e.code === 'ArrowRight' || e.code === 'KeyD' || e.key === 'd' || e.key === 'D') {
      e.preventDefault();
      st.keys.right = true;
      syncInput();
    } else if (e.code === 'Space' || e.key === ' ' || e.key === 'ArrowUp' || e.code === 'ArrowUp' || e.code === 'KeyW' || e.key === 'w' || e.key === 'W') {
      e.preventDefault();
      st.keys.jump = true;
      syncInput();
      if (!e.repeat) {
        queueJump();
      }
    } else if (e.key === 'p' || e.key === 'P') {
      e.preventDefault();
      pauseBtn.click();
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      gameOpen('super_baby', levelIndex);
    }
  };
  gameKeyUpHandler = function (e) {
    if (gameState !== st) {
      return;
    }
    if (e.key === 'ArrowLeft' || e.code === 'ArrowLeft' || e.code === 'KeyA' || e.key === 'a' || e.key === 'A') {
      st.keys.left = false;
      syncInput();
    } else if (e.key === 'ArrowRight' || e.code === 'ArrowRight' || e.code === 'KeyD' || e.key === 'd' || e.key === 'D') {
      st.keys.right = false;
      syncInput();
    } else if (e.code === 'Space' || e.key === ' ' || e.key === 'ArrowUp' || e.code === 'ArrowUp' || e.code === 'KeyW' || e.key === 'w' || e.key === 'W') {
      st.keys.jump = false;
      syncInput();
      if (!st.input.jump) {
        releaseJump();
      }
    }
  };
  gameBlurHandler = clearAllInput;
  document.addEventListener('keydown', gameKeyHandler);
  document.addEventListener('keyup', gameKeyUpHandler);
  window.addEventListener('blur', gameBlurHandler);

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
    st.popups.push({ x: x, y: y, text: text, life: 0.78 });
  }

  function addDust(x, y, count) {
    for (let i = 0; i < count; i++) {
      st.dust.push({
        x: x + (Math.random() - 0.5) * 10,
        y: y - Math.random() * 4,
        vx: (Math.random() - 0.5) * 58,
        vy: -14 - Math.random() * 34,
        r: 2.5 + Math.random() * 2.5,
        life: 0.28 + Math.random() * 0.16,
      });
    }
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
      st.invuln = 1.15;
      gameSfx('miss');
      addPop(st.player.x, st.player.y - 10, '☀️!');
      updateHud();
      return;
    }
    st.hearts--;
    st.invuln = 1.35;
    st.player.vy = -250;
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
    st.won = won;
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
    const wasOnGround = p.onGround;
    const accel = p.onGround ? 1350 : 950;
    const decel = p.onGround ? 1500 : 300;

    // Smooth Mario-grade horizontal acceleration & deceleration
    if (st.input.left && !st.input.right) {
      p.vx = Math.max(-MARIO_MAX_SPEED, p.vx - accel * dt);
      p.facing = -1;
      p.walk += dt * 12;
      if (p.onGround && Math.random() < dt * 9) {
        addDust(p.x + p.w * 0.7, p.y + p.h, 1);
      }
    } else if (st.input.right && !st.input.left) {
      p.vx = Math.min(MARIO_MAX_SPEED, p.vx + accel * dt);
      p.facing = 1;
      p.walk += dt * 12;
      if (p.onGround && Math.random() < dt * 9) {
        addDust(p.x + p.w * 0.3, p.y + p.h, 1);
      }
    } else if (Math.abs(p.vx) <= decel * dt) {
      p.vx = 0;
    } else {
      p.vx -= Math.sign(p.vx) * decel * dt;
    }

    // Smoothly relax squash & stretch back to 1
    p.sx += (1 - p.sx) * Math.min(1, dt * 12);
    p.sy += (1 - p.sy) * Math.min(1, dt * 12);

    // Moving platforms (track dx/dy so standing player rides smoothly)
    for (const m of st.movers) {
      const oldX = m.x;
      const oldY = m.y;

      m.x = m.baseX + Math.sin(st.time * m.speed) * m.ampX;
      m.y = m.baseY + Math.cos(st.time * m.speed) * m.ampY;
      m.dx = m.x - oldX;
      m.dy = m.y - oldY;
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

    // Static floating platforms
    for (const pl of cfg.platforms) {
      if (p.vy >= 0 && p.x + p.w > pl.x + 2 && p.x < pl.x + pl.w - 2 && prevBottom <= pl.y + 8 && p.y + p.h >= pl.y) {
        p.y = pl.y - p.h;
        p.vy = 0;
        p.onGround = true;
      }
    }

    // Moving cloud platforms (with smooth carry)
    for (const m of st.movers) {
      if (p.vy >= 0 && p.x + p.w > m.x + 2 && p.x < m.x + m.w - 2 && prevBottom <= m.y + 10 + Math.abs(m.dy) && p.y + p.h >= m.y - 2) {
        p.x = clamp(p.x + m.dx, 8, cfg.len - p.w - 8);
        p.y = m.y - p.h;
        p.vy = 0;
        p.onGround = true;
      }
    }

    // ? Surprise Milk Blocks
    for (const qb of st.qblocks) {
      if (qb.bump > 0) {
        qb.bump = Math.max(0, qb.bump - dt * 50);
      }
      if (qb.popItem) {
        qb.popItem.life -= dt;
        qb.popItem.y -= 36 * dt;
        if (qb.popItem.life <= 0) {
          qb.popItem = null;
        }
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
              qb.popItem = { kind: 'shield', y: qb.y - 8, life: 0.65 };
              gameSfx('power');
              addPop(qb.x + 14, qb.y - 12, '☀️ Shield!');
            } else if (qb.reward === 'bottle') {
              st.score += 50;
              qb.popItem = { kind: 'bottle', y: qb.y - 8, life: 0.65 };
              gameSfx('bonus');
              addPop(qb.x + 14, qb.y - 12, '🍼 +50');
            } else {
              st.starsGot = Math.min(st.starsTotal, st.starsGot + 1);
              st.score += 40;
              qb.popItem = { kind: 'star', y: qb.y - 8, life: 0.65 };
              gameSfx('catch');
              addPop(qb.x + 14, qb.y - 12, '⭐ +40');
            }
            updateHud();
          } else {
            gameSfx('wood');
          }
        }
      }
    }

    // Update coyote time & jump buffer
    if (p.onGround) {
      st.coyoteTimer = 0.115;
      if (!wasOnGround) {
        p.sx = 1.18;
        p.sy = 0.84;
        addDust(p.x + p.w / 2, p.y + p.h, 4);
      }
      // Track safe checkpoint on solid ground far from gaps & spikes
      const cx = p.x + p.w / 2;
      const safeFromGaps = !cfg.gaps.some(function (gp) { return cx > gp[0] - 28 && cx < gp[1] + 28; });
      const safeFromSpikes = !cfg.spikes.some(function (sp) { return cx > sp.x - 24 && cx < sp.x + sp.w + 24; });

      if (Math.abs(p.y + p.h - MARIO_GY) < 2 && safeFromGaps && safeFromSpikes) {
        st.safeX = p.x;
      }
    } else if (st.coyoteTimer > 0) {
      st.coyoteTimer = Math.max(0, st.coyoteTimer - dt);
    }

    if (st.jumpBuffer > 0) {
      st.jumpBuffer = Math.max(0, st.jumpBuffer - dt);
      if (st.coyoteTimer > 0) {
        performJump();
      }
    }

    // Bouncy crib springs
    for (const sp of st.springs) {
      if (sp.anim > 0) {
        sp.anim = Math.max(0, sp.anim - dt * 3.5);
      }
      if (p.vy >= 0 && p.x + p.w > sp.x && p.x < sp.x + sp.w && p.y + p.h >= sp.y && prevBottom <= sp.y + 12) {
        p.vy = -535;
        p.onGround = false;
        st.coyoteTimer = 0;
        p.sx = 0.74;
        p.sy = 1.3;
        sp.anim = 1;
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

    // Enemies (generous stomp + hold-jump bounce)
    for (const en of st.enemies) {
      if (!en.alive) {
        continue;
      }
      en.x += en.vx * dt;
      if (en.x < en.minX) {
        en.x = en.minX;
        en.vx = Math.abs(en.vx);
      } else if (en.x > en.maxX) {
        en.x = en.maxX;
        en.vx = -Math.abs(en.vx);
      }
      const dx = (p.x + p.w / 2) - en.x;
      const dy = (p.y + p.h / 2) - en.y;

      if (Math.hypot(dx, dy) < en.r + 12) {
        if (p.vy >= 0 && prevBottom <= en.y + 8) {
          en.alive = false;
          p.vy = st.input.jump ? -395 : -320;
          p.sx = 0.82;
          p.sy = 1.22;
          st.score += 80;
          addDust(en.x, en.y, 7);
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
      if (p.x + p.w > spk.x + 4 && p.x < spk.x + spk.w - 4 && p.y + p.h > spk.y + 4 && p.y < spk.y + spk.h) {
        hurtPlayer();
      }
    }

    // Pit fall -> safe checkpoint respawn
    if (p.y > MARIO_H + 30) {
      st.hearts--;
      gameSfx('miss');
      updateHud();
      if (st.hearts <= 0) {
        finish(false);
        return;
      }
      p.x = Math.max(40, st.safeX);
      while (isGap(p.x + p.w / 2) && p.x > 40) {
        p.x -= 20;
      }
      p.y = MARIO_GY - 70;
      p.vx = 0;
      p.vy = 0;
      st.invuln = 1.3;
    }

    // Goal flagpole reached
    if (p.x + p.w >= cfg.flagX) {
      finish(true);
      return;
    }

    // Smooth camera follow
    const targetCam = clamp(p.x - MARIO_W * 0.34, 0, cfg.len - MARIO_W);

    st.camX += (targetCam - st.camX) * Math.min(1, dt * 8);

    for (let i = st.dust.length - 1; i >= 0; i--) {
      const d = st.dust[i];

      d.life -= dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.life <= 0) {
        st.dust.splice(i, 1);
      }
    }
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
    ctx.translate(p.x + p.w / 2 - st.camX, p.y + p.h);
    if (st.invuln > 0 && Math.floor(st.time * 14) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }
    // Ground contact shadow
    if (p.onGround) {
      ctx.fillStyle = 'rgba(50,35,55,0.18)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.translate(0, -p.h / 2);
    ctx.scale(p.sx, p.sy);

    if (st.shield) {
      ctx.strokeStyle = 'rgba(255, 205, 70, 0.9)';
      ctx.fillStyle = 'rgba(255, 228, 125, 0.16)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, 21 + Math.sin(st.time * 8) * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.scale(p.facing, 1);

    // Fluttering cape with crisp cartoon outline
    ctx.fillStyle = '#ff3f80';
    ctx.strokeStyle = '#752548';
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, -2);
    ctx.quadraticCurveTo(-14, 2, -19, 8 + Math.sin(st.time * 15) * 3);
    ctx.lineTo(-6, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Animated legs / booties with crisp outline
    const swing = p.onGround && Math.abs(p.vx) > 8 ? Math.sin(p.walk) * 4.5 : (p.onGround ? 0 : 4);

    ctx.fillStyle = '#4f7be6';
    ctx.strokeStyle = '#2c3d75';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(-4 + swing, 12, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(4 - swing, 12, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Body onesie
    ctx.fillStyle = '#ff92bb';
    ctx.strokeStyle = '#7a2c4f';
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, -7.5, 0, 15, 11.5, 5);
    ctx.fill();
    ctx.stroke();

    // Airborne happy arm up!
    if (!p.onGround) {
      ctx.strokeStyle = '#47324e';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(5, 2);
      ctx.lineTo(11, -5);
      ctx.stroke();
      ctx.strokeStyle = '#ffe2c9';
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }

    // Head with crisp cartoon outline
    ctx.fillStyle = '#ffe2c9';
    ctx.strokeStyle = '#47324e';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -6.5, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Vivid Super Baby cap + visor + gleaming gold star badge
    ctx.fillStyle = '#ff4785';
    ctx.strokeStyle = '#6e1e3e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, -9.5, 10.3, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    roundRectPath(ctx, -10.5, -10.5, 23, 4.2, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd54f';
    ctx.strokeStyle = '#9e5d00';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(2.5, -13.5, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Eye + bright catchlight + rosy cheek + happy smile
    ctx.fillStyle = '#2d1c34';
    ctx.beginPath();
    ctx.arc(4, -5.2, 2.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(3.4, -5.9, 0.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,95,135,0.62)';
    ctx.beginPath();
    ctx.arc(6.5, -1.6, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3b2440';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(3.5, -1.2, 2.2, 0.1, Math.PI - 0.3);
    ctx.stroke();
    ctx.restore();
  }

  function draw() {
    syncHiDpiCanvas(canvas, ctx, MARIO_W, MARIO_H);
    drawArcadeSky(ctx, MARIO_W, MARIO_H, cfg.theme, st.time, st.camX);
    drawParallaxHills(ctx, MARIO_W, MARIO_GY, cfg.theme, st.camX);

    // Ground segments skipping pits (with layered grass lip + soil blocks)
    let gx = 0;
    const sortedGaps = cfg.gaps.slice().sort(function (a, b) { return a[0] - b[0]; });
    const isNight = cfg.theme === 'night';
    const soilColor = isNight ? '#3a344c' : '#c99465';
    const soilDark = isNight ? '#2a2538' : '#b27d4f';
    const grassColor = isNight ? '#3b6e5c' : '#58c074';
    const grassTop = isNight ? '#58937c' : '#85e096';

    for (const gp of sortedGaps.concat([[cfg.len + 200, cfg.len + 300]])) {
      const x1 = gx - st.camX;
      const x2 = gp[0] - st.camX;

      if (x2 > 0 && x1 < MARIO_W) {
        const sx = Math.max(0, x1);
        const ex = Math.min(MARIO_W, x2);

        ctx.save();
        ctx.beginPath();
        ctx.rect(sx, MARIO_GY, ex - sx, MARIO_H - MARIO_GY);
        ctx.clip();
        ctx.fillStyle = soilColor;
        ctx.fillRect(sx, MARIO_GY + 6, ex - sx, MARIO_H - MARIO_GY);
        ctx.fillStyle = soilDark;
        for (let tx = Math.floor(Math.max(gx, st.camX) / 28) * 28; tx < gp[0]; tx += 28) {
          const rx = tx - st.camX;

          ctx.fillRect(rx + 4, MARIO_GY + 14, 18, 8);
          ctx.fillRect(rx + 12, MARIO_GY + 28, 12, 8);
        }
        ctx.fillStyle = grassColor;
        ctx.fillRect(sx, MARIO_GY, ex - sx, 9);
        ctx.fillStyle = grassTop;
        ctx.fillRect(sx, MARIO_GY, ex - sx, 4);
        ctx.restore();
      }
      gx = gp[1];
    }

    // Tiny decorative flowers on ground
    for (const fl of cfg.flowers) {
      const fx = fl.x - st.camX;

      if (fx < -10 || fx > MARIO_W + 10) {
        continue;
      }
      ctx.strokeStyle = isNight ? '#58937c' : '#409958';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(fx, MARIO_GY);
      ctx.lineTo(fx, MARIO_GY - 7);
      ctx.stroke();
      ctx.fillStyle = fl.color;
      ctx.beginPath();
      ctx.arc(fx, MARIO_GY - 8, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe57f';
      ctx.beginPath();
      ctx.arc(fx, MARIO_GY - 8, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Floating wooden toy platforms
    for (const pl of cfg.platforms) {
      const px = pl.x - st.camX;

      if (px + pl.w < 0 || px > MARIO_W) {
        continue;
      }
      ctx.fillStyle = 'rgba(71,54,79,0.12)';
      roundRectPath(ctx, px + 2, pl.y + 3, pl.w, pl.h, 6);
      ctx.fill();
      const pg = ctx.createLinearGradient(0, pl.y, 0, pl.y + pl.h);

      pg.addColorStop(0, '#ffd4a3');
      pg.addColorStop(1, '#e6a56d');
      ctx.fillStyle = pg;
      ctx.strokeStyle = '#9f6a39';
      ctx.lineWidth = 2;
      roundRectPath(ctx, px, pl.y, pl.w, pl.h, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(px + 6, pl.y + 2, pl.w - 12, 2.5);
    }

    // Moving fluffy cloud platforms with dotted track
    for (const m of st.movers) {
      const px = m.x - st.camX;

      if (px + m.w < -60 || px > MARIO_W + 60) {
        continue;
      }
      ctx.save();
      ctx.strokeStyle = isNight ? 'rgba(220,230,255,0.28)' : 'rgba(120,165,205,0.38)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(m.baseX - m.ampX + m.w / 2 - st.camX, m.baseY - m.ampY + 7);
      ctx.lineTo(m.baseX + m.ampX + m.w / 2 - st.camX, m.baseY + m.ampY + 7);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#8cb6d9';
      ctx.lineWidth = 2;
      roundRectPath(ctx, px, m.y, m.w, m.h, 7);
      ctx.fill();
      ctx.stroke();
      // Cute tiny cloud smile
      ctx.fillStyle = '#6f8ea8';
      ctx.beginPath();
      ctx.arc(px + m.w / 2 - 6, m.y + 7, 1.4, 0, Math.PI * 2);
      ctx.arc(px + m.w / 2 + 6, m.y + 7, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // ? Surprise Milk Blocks with glowing shimmer + floating popped rewards
    for (const qb of st.qblocks) {
      const px = qb.x - st.camX;

      if (px + 28 < 0 || px > MARIO_W) {
        continue;
      }
      const py = qb.y - qb.bump;

      if (qb.popItem) {
        ctx.globalAlpha = Math.max(0, qb.popItem.life / 0.65);
        if (qb.popItem.kind === 'shield') {
          drawVectorSun(ctx, px + 14, qb.popItem.y, 10, st.time);
        } else if (qb.popItem.kind === 'bottle') {
          drawVectorBottle(ctx, px + 14, qb.popItem.y, 11);
        } else {
          drawVectorStar(ctx, px + 14, qb.popItem.y, 9.5, st.time);
        }
        ctx.globalAlpha = 1;
      }

      if (!qb.hit) {
        const pulse = 0.25 + 0.18 * Math.sin(st.time * 5 + qb.x * 0.05);

        ctx.fillStyle = `rgba(255, 224, 96, ${pulse.toFixed(2)})`;
        roundRectPath(ctx, px - 3, py - 3, 34, 34, 8);
        ctx.fill();
      }
      const qg = ctx.createLinearGradient(0, py, 0, py + 28);

      if (qb.hit) {
        qg.addColorStop(0, '#dfd4cd');
        qg.addColorStop(1, '#c4b5ab');
      } else {
        qg.addColorStop(0, '#fff085');
        qg.addColorStop(1, '#ffad14');
      }
      ctx.fillStyle = qg;
      ctx.strokeStyle = qb.hit ? '#736156' : '#a85d00';
      ctx.lineWidth = 2.1;
      roundRectPath(ctx, px, py, 28, 28, 6);
      ctx.fill();
      ctx.stroke();

      // Sharp top specular bevel
      if (!qb.hit) {
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.fillRect(px + 5, py + 2.5, 18, 2.5);
      }

      // Corner rivets
      ctx.fillStyle = qb.hit ? '#9c8b80' : '#d68a00';
      ctx.beginPath();
      ctx.arc(px + 4.5, py + 4.5, 1.4, 0, Math.PI * 2);
      ctx.arc(px + 23.5, py + 4.5, 1.4, 0, Math.PI * 2);
      ctx.arc(px + 4.5, py + 23.5, 1.4, 0, Math.PI * 2);
      ctx.arc(px + 23.5, py + 23.5, 1.4, 0, Math.PI * 2);
      ctx.fill();

      if (!qb.hit) {
        ctx.fillStyle = '#6c3c00';
        ctx.font = '700 17px Fredoka, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', px + 14, py + 15);
      }
    }

    // Animated coiled crib springs
    for (const sp of st.springs) {
      const px = sp.x - st.camX;

      if (px + sp.w < 0 || px > MARIO_W) {
        continue;
      }
      const stretch = Math.sin(sp.anim * Math.PI) * 9;
      const topY = sp.y - stretch + 4;
      const botY = sp.y + sp.h - 3;

      // Symmetrical zig-zag coil
      ctx.strokeStyle = '#ff6f9c';
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px + 6, botY);
      ctx.lineTo(px + sp.w - 6, botY - (botY - topY) * 0.34);
      ctx.lineTo(px + 6, botY - (botY - topY) * 0.68);
      ctx.lineTo(px + sp.w - 6, topY);
      ctx.stroke();
      // Sturdy base plate
      ctx.fillStyle = '#d8668f';
      roundRectPath(ctx, px + 2, botY, sp.w - 4, 3, 1.5);
      ctx.fill();
      // Rounded top bounce cap
      ctx.fillStyle = '#ff7fa5';
      roundRectPath(ctx, px - 2, sp.y - stretch, sp.w + 4, 6, 3);
      ctx.fill();
      ctx.fillStyle = '#ffe588';
      ctx.fillRect(px + 2, sp.y - stretch + 1, sp.w - 4, 2);
    }

    // Toy spikes
    for (const spk of cfg.spikes) {
      const px = spk.x - st.camX;

      if (px + spk.w < 0 || px > MARIO_W) {
        continue;
      }
      for (let k = 0; k < 3; k++) {
        ctx.fillStyle = '#9c7cc4';
        ctx.strokeStyle = '#5e4480';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(px + k * 8, spk.y + spk.h);
        ctx.lineTo(px + k * 8 + 4, spk.y);
        ctx.lineTo(px + k * 8 + 8, spk.y + spk.h);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Crisp vector collectible stars (zero blurry emoji!)
    for (const s of st.stars) {
      if (s.got) {
        continue;
      }
      const px = s.x - st.camX;

      if (px < -20 || px > MARIO_W + 20) {
        continue;
      }
      const sy = s.y + Math.sin(st.time * 4.5 + s.x * 0.1) * 3;

      drawVectorStar(ctx, px, sy, 10, st.time);
    }

    // Nursery Castle & waving rainbow goal flagpole
    const fx = cfg.flagX - st.camX;

    if (fx > -80 && fx < MARIO_W + 140) {
      // Cozy finish castle right behind the flag
      const cx = fx + 24;

      ctx.fillStyle = '#ffe6f0';
      ctx.strokeStyle = '#d88eab';
      ctx.lineWidth = 2;
      roundRectPath(ctx, cx, MARIO_GY - 64, 58, 64, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff9ec2';
      ctx.beginPath();
      ctx.moveTo(cx - 5, MARIO_GY - 64);
      ctx.lineTo(cx + 29, MARIO_GY - 92);
      ctx.lineTo(cx + 63, MARIO_GY - 64);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Door
      ctx.fillStyle = '#7c5368';
      ctx.beginPath();
      ctx.arc(cx + 29, MARIO_GY - 18, 12, Math.PI, Math.PI * 2);
      ctx.lineTo(cx + 41, MARIO_GY);
      ctx.lineTo(cx + 17, MARIO_GY);
      ctx.closePath();
      ctx.fill();

      // Pole
      ctx.strokeStyle = '#6c567b';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(fx, MARIO_GY);
      ctx.lineTo(fx, 108);
      ctx.stroke();

      // Waving rainbow flag
      const wave = Math.sin(st.time * 6) * 3;
      const fg = ctx.createLinearGradient(fx, 110, fx + 34, 144);

      fg.addColorStop(0, '#ff6f9c');
      fg.addColorStop(0.5, '#ffd54f');
      fg.addColorStop(1, '#6ed4a4');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(fx, 112);
      ctx.quadraticCurveTo(fx + 18, 118 + wave, fx + 35, 126 + wave);
      ctx.quadraticCurveTo(fx + 18, 134 + wave, fx, 142);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd54f';
      ctx.beginPath();
      ctx.arc(fx, 106, 6.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Grumpy cloud enemies
    for (const en of st.enemies) {
      if (en.alive) {
        const ex = en.x - st.camX;

        if (ex > -30 && ex < MARIO_W + 30) {
          drawGrumpyCloud(ctx, ex, en.y, en.r, false, st.time, false);
        }
      }
    }

    // Running / landing dust puffs
    for (const d of st.dust) {
      ctx.globalAlpha = Math.max(0, d.life * 2.2);
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(d.x - st.camX, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Hero
    drawHero(ctx, st.player);

    // Popups
    ctx.font = '700 13px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    for (const pop of st.popups) {
      ctx.globalAlpha = Math.max(0, pop.life);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3;
      ctx.strokeText(pop.text, pop.x - st.camX, pop.y);
      ctx.fillStyle = '#5a345a';
      ctx.fillText(pop.text, pop.x - st.camX, pop.y);
    }
    ctx.globalAlpha = 1;
  }

  st.renderNow = draw;
  st.stepDt = stepPhysics;
  st.queueJump = queueJump;
  st.releaseJump = releaseJump;
  st.syncInput = syncInput;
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
