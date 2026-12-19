(() => {
  'use strict';

  const VIEW_W = 420;
  const VIEW_H = 600;
  const LEFT = 20;
  const RIGHT = 400;
  const FLOOR = 578;
  const TOP_EDGE = 6;
  const DROP_Y = 84;
  const DANGER_Y = 136;
  const MAX_LEVEL = 10;

  const FRUITS = ['葡萄', '樱桃', '橘子', '柠檬', '猕猴桃', '番茄', '桃子', '菠萝', '椰子', '半西瓜', '大西瓜'];
  const RADII = [15, 19, 24, 30, 37, 45, 53, 62, 72, 82, 92];
  const FRUIT_COLORS = ['#9a63ef', '#f2475e', '#ff9b22', '#f2c517', '#8ccb3c', '#ef443f', '#f58a9b', '#efae22', '#a8754a', '#f24a5d', '#4eaa4b'];
  const BURST_COLORS = [
    ['#b184f5', '#7c48dc', '#e3c4ff'],
    ['#ff6b78', '#e92c49', '#ffc0b5'],
    ['#ffb24a', '#f58a1c', '#ffe2a6'],
    ['#ffe15c', '#efbf14', '#fff6bf'],
    ['#a8dd52', '#6fae2d', '#e9f7b8'],
    ['#ff756a', '#e23131', '#ffc2b4'],
    ['#ffb4c0', '#f37a92', '#ffe2d8'],
    ['#ffd05a', '#e99a17', '#d7e36c'],
    ['#d3a274', '#9a6a3f', '#fff5e2'],
    ['#ff7d88', '#e7334c', '#ffe1d6'],
    ['#ff8474', '#e83a4c', '#c7ef8f'],
  ];

  const TAU = Math.PI * 2;
  const FIXED_DT = 1 / 180;
  const SOLVER_ITERS = 4;
  const GRAVITY = 1900;
  const REST = 0.05;
  const WALL_REST = 0.1;
  const FLOOR_REST = 0.04;
  const FRICTION = 0.16;
  const DROP_COOLDOWN = 0.46;
  const COMBO_WINDOW = 1.25;
  const GAME_OVER_TIME = 1.8;
  const POP_DUR = 0.22;
  const NEXT_WEIGHTS = [27, 27, 21, 17, 8];

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rand = (a, b) => a + Math.random() * (b - a);

  const easeOutBack = (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    const p = t - 1;
    return 1 + c3 * p * p * p + c1 * p * p;
  };

  const storage = {
    get(key, fallback) {
      try {
        const value = localStorage.getItem(key);
        return value === null ? fallback : value;
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, value);
      } catch {
        /* ignore */
      }
    },
  };

  const prefersReducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------- DOM ---------- */

  const $ = (id) => document.getElementById(id);
  const canvas = $('game');
  const ctx = canvas.getContext('2d');
  const nextCanvas = $('next-canvas');
  const nextCtx = nextCanvas.getContext('2d');
  const scoreEl = $('score');
  const bestEl = $('best');
  const bestRow = bestEl.closest('.best-row');
  const scoreCard = $('score-card');
  const nextNameEl = $('next-name');
  const evoList = $('evo-list');
  const overlay = $('overlay');
  const overlayCard = overlay.querySelector('.overlay-card');
  const overlayKicker = $('overlay-kicker');
  const overlayTitle = $('overlay-title');
  const overlaySub = $('overlay-sub');
  const overlayStats = $('overlay-stats');
  const overlayPrimary = $('overlay-primary');
  const overlaySecondary = $('overlay-secondary');
  const overlayFruit = $('overlay-fruit');
  const pauseBtn = $('pause-btn');
  const pauseLabel = $('pause-label');
  const soundBtn = $('sound-btn');
  const restartBtn = $('restart-btn');

  /* ---------- Fruit artwork ---------- */

  function leafShape(g, x, y, rot, len, wid, c1 = '#a5e06a', c2 = '#3f9648') {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    const grad = g.createLinearGradient(0, -wid, len, wid);
    grad.addColorStop(0, c1);
    grad.addColorStop(1, c2);
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(len * 0.45, -wid, len, 0);
    g.quadraticCurveTo(len * 0.45, wid, 0, 0);
    g.closePath();
    g.fillStyle = grad;
    g.fill();
    g.beginPath();
    g.moveTo(len * 0.08, 0);
    g.quadraticCurveTo(len * 0.45, -wid * 0.12, len * 0.86, 0);
    g.strokeStyle = 'rgba(35, 92, 38, 0.34)';
    g.lineWidth = 0.022;
    g.stroke();
    g.restore();
  }

  function stemShape(g, x1, y1, cx, cy, x2, y2, width = 0.07, color = '#7a5030') {
    g.beginPath();
    g.moveTo(x1, y1);
    g.quadraticCurveTo(cx, cy, x2, y2);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineCap = 'round';
    g.stroke();
  }

  function radial(g, stops, fx = -0.32, fy = -0.4, r = 1.25) {
    const grad = g.createRadialGradient(fx, fy, 0.04, 0, 0, r);
    for (const [offset, color] of stops) grad.addColorStop(offset, color);
    return grad;
  }

  function disc(g, r, fill) {
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.fillStyle = fill;
    g.fill();
  }

  function clipDisc(g, r = 1) {
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.clip();
  }

  function gloss(g, alpha = 0.32, top = -0.5) {
    g.save();
    clipDisc(g, 0.98);
    g.fillStyle = `rgba(255,255,255,${alpha})`;
    g.beginPath();
    g.ellipse(-0.4, top, 0.27, 0.115, -0.65, 0, TAU);
    g.fill();
    g.beginPath();
    g.arc(-0.63, top + 0.27, 0.055, 0, TAU);
    g.fill();
    g.restore();
  }

  function outline(g, color = 'rgba(78, 42, 22, 0.26)', width = 0.036) {
    g.beginPath();
    g.arc(0, 0, 0.985, 0, TAU);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
  }

  function cuteFace(g, opts = {}) {
    const {
      y = 0.13,
      gap = 0.265,
      eye = 0.074,
      mouth = 0.325,
      smileW = 0.105,
      color = '#3d2a20',
      blush = 'rgba(255, 130, 110, 0.42)',
      blushX = 0.47,
      blushY = null,
      blushW = 0.13,
      blushH = 0.074,
      eyeSquash = 0.84,
      lineWidth = 0.036,
    } = opts;
    const by = blushY === null ? y + 0.13 : blushY;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(s * blushX, by, blushW, blushH, 0, 0, TAU);
      g.fillStyle = blush;
      g.fill();
    }
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(s * gap, y, eye * eyeSquash, eye, 0, 0, TAU);
      g.fillStyle = color;
      g.fill();
      g.beginPath();
      g.arc(s * gap - eye * 0.27, y - eye * 0.3, eye * 0.33, 0, TAU);
      g.fillStyle = 'rgba(255,255,255,0.95)';
      g.fill();
    }
    g.beginPath();
    g.moveTo(-smileW, mouth);
    g.quadraticCurveTo(0, mouth + 0.108, smileW, mouth);
    g.strokeStyle = color;
    g.lineWidth = lineWidth;
    g.lineCap = 'round';
    g.stroke();
  }

  function drawGrape(g) {
    stemShape(g, 0.02, -0.9, -0.08, -1.05, 0.02, -1.12, 0.075, '#7b5a35');
    leafShape(g, 0.08, -1.02, -0.38, 0.42, 0.2);
    disc(g, 1, radial(g, [[0, '#e7ccff'], [0.3, '#b88df7'], [0.68, '#8954e2'], [1, '#592eaa']]));
    g.save();
    clipDisc(g, 0.97);
    g.strokeStyle = 'rgba(64, 30, 130, 0.16)';
    g.lineWidth = 0.045;
    for (const [bx, by] of [[-0.5, 0.56], [0.5, 0.56], [0, 0.76]]) {
      g.beginPath();
      g.arc(bx, by, 0.36, Math.PI * 1.12, Math.PI * 1.88);
      g.stroke();
    }
    g.restore();
    gloss(g, 0.36);
    cuteFace(g, { y: 0.13, gap: 0.255, eye: 0.075, mouth: 0.315, blush: 'rgba(255, 170, 225, 0.45)' });
    outline(g, 'rgba(55, 25, 105, 0.34)');
  }

  function drawCherry(g) {
    stemShape(g, 0, -0.88, 0.08, -1.08, 0.27, -1.13, 0.08, '#5f8a3a');
    leafShape(g, 0.26, -1.06, -0.5, 0.42, 0.2);
    disc(g, 1, radial(g, [[0, '#ffbab2'], [0.28, '#ff747b'], [0.68, '#ee304c'], [1, '#b51534']]));
    g.save();
    clipDisc(g, 0.97);
    g.fillStyle = 'rgba(255,255,255,0.14)';
    g.beginPath();
    g.arc(0.3, 0.52, 0.52, 0, TAU);
    g.fill();
    g.restore();
    gloss(g, 0.42);
    cuteFace(g, { y: 0.12, gap: 0.26, eye: 0.075, mouth: 0.32, blush: 'rgba(255, 205, 190, 0.36)' });
    outline(g, 'rgba(105, 22, 35, 0.34)');
  }

  function drawOrange(g) {
    stemShape(g, 0, -0.86, 0, -0.98, 0.03, -1.02, 0.11, '#815029');
    leafShape(g, 0.05, -0.94, -0.62, 0.42, 0.2);
    disc(g, 1, radial(g, [[0, '#ffe6a2'], [0.3, '#ffc15c'], [0.7, '#ff9b24'], [1, '#da6e0d']]));
    g.save();
    clipDisc(g, 0.97);
    const pores = [
      [-0.52, -0.44], [-0.24, -0.6], [0.12, -0.62], [0.44, -0.48], [0.66, -0.2], [-0.68, -0.16],
      [0.74, 0.12], [-0.74, 0.12], [0.64, 0.46], [-0.62, 0.5], [0.3, 0.76], [-0.12, 0.78],
      [-0.38, 0.72], [0.45, 0.68],
    ];
    for (const [px, py] of pores) {
      g.beginPath();
      g.arc(px, py, 0.036, 0, TAU);
      g.fillStyle = 'rgba(180, 85, 10, 0.2)';
      g.fill();
      g.beginPath();
      g.arc(px - 0.02, py - 0.02, 0.014, 0, TAU);
      g.fillStyle = 'rgba(255, 235, 180, 0.35)';
      g.fill();
    }
    g.restore();
    gloss(g, 0.34);
    cuteFace(g, { y: 0.13, gap: 0.265, eye: 0.075, mouth: 0.33, blush: 'rgba(255, 110, 80, 0.34)' });
    outline(g, 'rgba(135, 65, 12, 0.3)');
  }

  function drawLemon(g) {
    stemShape(g, 0, -0.87, 0, -0.97, 0.02, -1.01, 0.1, '#7d6a2e');
    leafShape(g, 0.04, -0.93, -0.58, 0.42, 0.2, '#c9e56b', '#5c9c3d');
    disc(g, 1, radial(g, [[0, '#fffccb'], [0.28, '#ffec78'], [0.68, '#ffd42f'], [1, '#dfa00c']]));
    g.save();
    clipDisc(g, 0.97);
    g.fillStyle = 'rgba(255,255,255,0.16)';
    g.beginPath();
    g.ellipse(0.28, 0.5, 0.5, 0.32, 0.2, 0, TAU);
    g.fill();
    g.restore();
    gloss(g, 0.45);
    cuteFace(g, { y: 0.13, gap: 0.26, eye: 0.075, mouth: 0.33, blush: 'rgba(255, 150, 90, 0.34)' });
    outline(g, 'rgba(150, 108, 18, 0.3)');
  }

  function drawKiwi(g) {
    disc(g, 1, radial(g, [[0, '#cfa373'], [0.5, '#aa7a4c'], [1, '#7c5230']]));
    g.save();
    clipDisc(g, 1);
    g.strokeStyle = 'rgba(75, 45, 22, 0.2)';
    g.lineWidth = 0.03;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU + 0.1;
      g.beginPath();
      g.moveTo(Math.cos(a) * 0.94, Math.sin(a) * 0.94);
      g.lineTo(Math.cos(a + 0.04) * 1.02, Math.sin(a + 0.04) * 1.02);
      g.stroke();
    }
    g.restore();
    disc(g, 0.84, radial(g, [[0, '#e9f8a8'], [0.55, '#bce45f'], [1, '#7cc33e']], -0.25, -0.3, 1.0));
    g.save();
    clipDisc(g, 0.84);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      g.beginPath();
      g.moveTo(Math.cos(a) * 0.24, Math.sin(a) * 0.24);
      g.lineTo(Math.cos(a) * 0.78, Math.sin(a) * 0.78);
      g.strokeStyle = 'rgba(255, 255, 235, 0.36)';
      g.lineWidth = 0.035;
      g.stroke();
    }
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) / 16) * TAU;
      g.save();
      g.translate(Math.cos(a) * 0.565, Math.sin(a) * 0.565);
      g.rotate(a - Math.PI / 2);
      g.beginPath();
      g.ellipse(0, 0, 0.028, 0.056, 0, 0, TAU);
      g.fillStyle = '#3a2a1e';
      g.fill();
      g.restore();
    }
    g.restore();
    disc(g, 0.225, radial(g, [[0, '#fffdf0'], [1, '#f5e9b6']], -0.07, -0.08, 0.3));
    g.beginPath();
    g.arc(0, 0, 0.84, 0, TAU);
    g.strokeStyle = 'rgba(255,255,255,0.52)';
    g.lineWidth = 0.035;
    g.stroke();
    cuteFace(g, {
      y: -0.005, gap: 0.12, eye: 0.052, mouth: 0.105, smileW: 0.062, lineWidth: 0.03,
      blushX: 0.35, blushY: 0.105, blushW: 0.085, blushH: 0.052, blush: 'rgba(255, 120, 110, 0.4)',
    });
    gloss(g, 0.2, -0.56);
    outline(g, 'rgba(75, 45, 22, 0.34)');
  }

  function drawTomato(g) {
    disc(g, 1, radial(g, [[0, '#ffb8ab'], [0.28, '#ff7a6c'], [0.68, '#f14640'], [1, '#ba232b']]));
    gloss(g, 0.4);
    g.save();
    g.translate(0, -0.82);
    leafShape(g, 0, 0, -2.86, 0.36, 0.12, '#7ec85a', '#3a8b40');
    leafShape(g, 0, 0, -2.28, 0.34, 0.12, '#7ec85a', '#3a8b40');
    leafShape(g, 0, 0, -0.86, 0.34, 0.12, '#7ec85a', '#3a8b40');
    leafShape(g, 0, 0, -0.28, 0.36, 0.12, '#7ec85a', '#3a8b40');
    leafShape(g, 0, 0, -1.57, 0.25, 0.1, '#8ed468', '#469848');
    g.beginPath();
    g.arc(0, 0, 0.095, 0, TAU);
    g.fillStyle = '#5b9a44';
    g.fill();
    stemShape(g, 0, -0.02, 0.03, -0.14, -0.02, -0.22, 0.095, '#4f8e3e');
    g.restore();
    cuteFace(g, { y: 0.16, gap: 0.265, eye: 0.076, mouth: 0.36, smileW: 0.11, blush: 'rgba(255, 205, 190, 0.4)' });
    outline(g, 'rgba(105, 25, 28, 0.32)');
  }

  function drawPeach(g) {
    stemShape(g, 0.02, -0.88, 0.02, -1.0, 0.05, -1.05, 0.085, '#7b5836');
    leafShape(g, 0.06, -0.93, -0.5, 0.42, 0.2);
    leafShape(g, 0.02, -0.88, -2.6, 0.3, 0.14, '#8fd065', '#3f9147');
    disc(g, 1, radial(g, [[0, '#fff1e6'], [0.3, '#ffcdc8'], [0.68, '#ff9eaa'], [1, '#f1708a']]));
    g.save();
    clipDisc(g, 0.97);
    const wash = g.createLinearGradient(0, 0.05, 0, 1);
    wash.addColorStop(0, 'rgba(255, 205, 120, 0)');
    wash.addColorStop(1, 'rgba(255, 196, 104, 0.5)');
    g.fillStyle = wash;
    g.fillRect(-1, 0, 2, 1.05);
    g.beginPath();
    g.moveTo(0.03, -0.98);
    g.bezierCurveTo(-0.13, -0.42, 0.19, 0.42, 0.04, 0.98);
    g.strokeStyle = 'rgba(205, 75, 100, 0.24)';
    g.lineWidth = 0.05;
    g.lineCap = 'round';
    g.stroke();
    g.restore();
    gloss(g, 0.4);
    cuteFace(g, { y: 0.14, gap: 0.265, eye: 0.075, mouth: 0.335, blush: 'rgba(255, 125, 130, 0.34)' });
    outline(g, 'rgba(150, 55, 75, 0.28)');
  }

  function drawPineapple(g) {
    leafShape(g, 0, -0.78, -2.08, 0.35, 0.13, '#c9e66b', '#398a43');
    leafShape(g, 0, -0.78, -1.06, 0.35, 0.13, '#c9e66b', '#398a43');
    leafShape(g, 0, -0.78, -1.57, 0.34, 0.14, '#b6dd5a', '#2f7d3c');
    leafShape(g, 0, -0.78, -1.83, 0.31, 0.115, '#d6ee7f', '#449347');
    leafShape(g, 0, -0.78, -1.31, 0.31, 0.115, '#d6ee7f', '#449347');
    disc(g, 1, radial(g, [[0, '#fff4a8'], [0.3, '#ffdd5c'], [0.7, '#ffb628'], [1, '#d7860e']]));
    g.save();
    clipDisc(g, 0.975);
    g.strokeStyle = 'rgba(176, 98, 12, 0.32)';
    g.lineWidth = 0.042;
    for (let d = -2.1; d <= 2.1; d += 0.42) {
      g.beginPath();
      g.moveTo(d - 1.25, -1.25);
      g.lineTo(d + 1.25, 1.25);
      g.stroke();
      g.beginPath();
      g.moveTo(d + 1.25, -1.25);
      g.lineTo(d - 1.25, 1.25);
      g.stroke();
    }
    g.fillStyle = 'rgba(170, 95, 10, 0.3)';
    for (let i = -2; i <= 2; i++) {
      for (let j = -2; j <= 2; j++) {
        if ((i + j) % 2 === 0) {
          g.beginPath();
          g.arc(i * 0.42, j * 0.42, 0.035, 0, TAU);
          g.fill();
        }
      }
    }
    g.restore();
    gloss(g, 0.26);
    cuteFace(g, { y: 0.16, gap: 0.265, eye: 0.075, mouth: 0.355, blush: 'rgba(255, 110, 70, 0.34)' });
    outline(g, 'rgba(130, 80, 16, 0.3)');
  }

  function drawCoconut(g) {
    disc(g, 1, radial(g, [[0, '#d9ad7e'], [0.45, '#aa7749'], [1, '#6d4424']]));
    g.save();
    clipDisc(g, 0.99);
    g.strokeStyle = 'rgba(70, 40, 20, 0.18)';
    g.lineWidth = 0.032;
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.arc(0, 0, 0.93 - i * 0.018, i * 0.7, i * 0.7 + 2.4);
      g.stroke();
    }
    g.restore();
    disc(g, 0.83, radial(g, [[0, '#ffffff'], [0.6, '#fffaf0'], [1, '#ecdfc9']], -0.28, -0.34, 1.0));
    g.beginPath();
    g.arc(0, 0, 0.83, 0, TAU);
    g.strokeStyle = 'rgba(118, 74, 40, 0.28)';
    g.lineWidth = 0.045;
    g.stroke();
    g.beginPath();
    g.arc(0, 0, 0.755, 0, TAU);
    g.strokeStyle = 'rgba(200, 172, 134, 0.22)';
    g.lineWidth = 0.055;
    g.stroke();
    gloss(g, 0.22, -0.56);
    cuteFace(g, { y: 0.12, gap: 0.26, eye: 0.075, mouth: 0.32, blush: 'rgba(255, 140, 120, 0.34)' });
    outline(g, 'rgba(70, 40, 20, 0.36)');
  }

  function drawMelonHalf(g) {
    disc(g, 1, radial(g, [[0, '#b4e77f'], [0.5, '#59b54d'], [1, '#2b7b39']]));
    g.save();
    clipDisc(g, 1);
    g.strokeStyle = 'rgba(24, 88, 42, 0.55)';
    g.lineWidth = 0.085;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 0.13;
      g.beginPath();
      g.moveTo(Math.cos(a) * 0.885, Math.sin(a) * 0.885);
      g.lineTo(Math.cos(a) * 1.02, Math.sin(a) * 1.02);
      g.stroke();
    }
    g.restore();
    disc(g, 0.88, radial(g, [[0, '#ffffff'], [1, '#f1e8d4']], -0.2, -0.25, 1.1));
    disc(g, 0.82, radial(g, [[0, '#ff9c9c'], [0.35, '#ff5f6e'], [0.8, '#f23a52'], [1, '#d92743']], -0.3, -0.36, 1.1));
    g.save();
    clipDisc(g, 0.82);
    const seeds = [
      [-2.55, 0.64], [-2.13, 0.66], [-1.75, 0.67], [-1.39, 0.67], [-1.01, 0.66], [-0.59, 0.64],
      [0.27, 0.66], [2.87, 0.66], [1.24, 0.62], [1.57, 0.64], [1.9, 0.62],
    ];
    for (const [a, rr] of seeds) {
      g.save();
      g.translate(Math.cos(a) * rr, Math.sin(a) * rr);
      g.rotate(a - Math.PI / 2);
      g.beginPath();
      g.ellipse(0, 0, 0.028, 0.058, 0, 0, TAU);
      g.fillStyle = '#3a231a';
      g.fill();
      g.restore();
    }
    g.restore();
    gloss(g, 0.3, -0.52);
    cuteFace(g, { y: 0.14, gap: 0.255, eye: 0.075, mouth: 0.335, blush: 'rgba(255, 205, 195, 0.4)' });
    outline(g, 'rgba(85, 32, 28, 0.34)');
  }

  function drawWatermelon(g) {
    stemShape(g, 0.05, -0.93, 0.22, -1.09, 0.36, -0.95, 0.08, '#6f9a3a');
    leafShape(g, 0.1, -0.97, -0.45, 0.46, 0.21);
    disc(g, 1, radial(g, [[0, '#d0f285'], [0.34, '#8bd45d'], [0.7, '#4ba74a'], [1, '#2a783a']]));
    g.save();
    clipDisc(g, 0.98);
    g.strokeStyle = 'rgba(20, 86, 40, 0.62)';
    g.lineWidth = 0.095;
    g.lineCap = 'round';
    const stripe = (x0, xm, x1, y0, y1) => {
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo(xm, y0 * 0.48, xm, 0);
      g.quadraticCurveTo(xm, y1 * 0.48, x1, y1);
      g.stroke();
    };
    stripe(-0.74, -0.46, -0.74, -0.95, 0.95);
    stripe(-0.38, -0.25, -0.38, -1.02, 1.02);
    stripe(0, 0.1, 0.01, -1.04, 1.04);
    stripe(0.38, 0.25, 0.38, -1.02, 1.02);
    stripe(0.74, 0.46, 0.74, -0.95, 0.95);
    g.restore();
    gloss(g, 0.36);
    cuteFace(g, {
      y: 0.14, gap: 0.265, eye: 0.078, mouth: 0.35, smileW: 0.12,
      blush: 'rgba(255, 140, 120, 0.46)',
    });
    outline(g, 'rgba(22, 78, 38, 0.36)');
  }

  const INGREDIENTS = [drawGrape, drawCherry, drawOrange, drawLemon, drawKiwi, drawTomato, drawPeach, drawPineapple, drawCoconut, drawMelonHalf, drawWatermelon];

  const sprites = INGREDIENTS.map((draw) => {
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 320;
    const g = c.getContext('2d');
    g.translate(160, 160);
    g.scale(140, 140);
    g.lineJoin = 'round';
    draw(g);
    return c;
  });

  function spriteUrl(sprite, size) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(sprite, 0, 0, size, size);
    return c.toDataURL('image/png');
  }

  const iconUrls = sprites.map((s) => spriteUrl(s, 96));
  const artUrls = sprites.map((s) => spriteUrl(s, 192));
  const decoUrls = sprites.map((s) => spriteUrl(s, 384));

  document.querySelectorAll('.bg-fruit').forEach((img) => {
    img.src = decoUrls[Number(img.dataset.level) || 0];
  });
  $('brand-fruit').src = artUrls[MAX_LEVEL];

  evoList.innerHTML = FRUITS.map((name, i) => {
    const scoreText = i === 0 ? '起点' : `+${(i * (i + 1)) / 2} 分`;
    return `<li class="evo-item"><span class="evo-icon"><img src="${iconUrls[i]}" alt=""></span><span class="evo-name">${name}</span><span class="evo-score">${scoreText}</span></li>`;
  }).join('<li class="evo-arrow" aria-hidden="true">›</li>');

  /* ---------- Audio ---------- */

  let audioCtx = null;
  let muted = storage.get('suika-muted', '0') === '1';

  function ensureAudio() {
    if (!audioCtx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
      } catch {
        audioCtx = null;
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  }

  function tone({ freq, endFreq = freq, type = 'sine', dur = 0.12, vol = 0.05, delay = 0, attack = 0.008 }) {
    if (muted || !audioCtx) return;
    try {
      const t0 = audioCtx.currentTime + delay;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), t0);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
      }
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + Math.min(attack, dur * 0.4));
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    } catch {
      /* ignore */
    }
  }

  const sfx = {
    drop(level) {
      tone({ freq: 480 + level * 26, endFreq: 250 + level * 10, type: 'sine', dur: 0.08, vol: 0.045 });
    },
    thud(level, power) {
      tone({ freq: 150 + level * 4, endFreq: 62, type: 'sine', dur: 0.1, vol: Math.min(0.085, 0.03 + 0.05 * power) });
    },
    merge(level, comboCount) {
      const scale = [0, 523.25, 587.33, 659.25, 783.99, 880, 987.77, 1046.5, 1174.66, 1318.51, 1567.98];
      const base = (scale[Math.min(level, MAX_LEVEL)] || 523.25) * (comboCount > 1 ? Math.pow(2, Math.min(comboCount - 1, 3) * 0.1) : 1);
      tone({ freq: base * 0.72, endFreq: base, type: 'sine', dur: 0.12, vol: 0.07, attack: 0.005 });
      tone({ freq: base * 1.5, type: 'triangle', dur: 0.14, vol: 0.032, delay: 0.045, attack: 0.005 });
      if (comboCount > 1) tone({ freq: base * 2, type: 'sine', dur: 0.12, vol: 0.028, delay: 0.085 });
      if (level >= 8) tone({ freq: 160, endFreq: 80, type: 'sine', dur: 0.18, vol: 0.05 });
    },
    bigWin() {
      [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
        tone({ freq: f, type: 'triangle', dur: 0.24, vol: 0.055, delay: i * 0.075 });
      });
      tone({ freq: 130, endFreq: 65, type: 'sine', dur: 0.3, vol: 0.07 });
    },
    gameOver() {
      [392, 329.63, 277.18, 220].forEach((f, i) => {
        tone({ freq: f, endFreq: f * 0.92, type: 'triangle', dur: 0.26, vol: 0.055, delay: i * 0.16 });
      });
    },
    click() {
      tone({ freq: 620, endFreq: 760, type: 'sine', dur: 0.06, vol: 0.03 });
    },
    warn() {
      tone({ freq: 880, type: 'square', dur: 0.05, vol: 0.012 });
    },
  };

  /* ---------- Game state ---------- */

  let bodies = [];
  let particles = [];
  let floaters = [];
  let phase = 'playing';
  let overlayKind = 'over';
  let overlayRaf = 0;
  let nextId = 1;
  let score = 0;
  let displayScore = 0;
  let best = parseInt(storage.get('suika-best', '0'), 10) || 0;
  let bestAtStart = best;
  let currentLevel = 0;
  let nextLevel = 0;
  let aimX = (LEFT + RIGHT) / 2;
  let dropCooldown = 0;
  let simTime = 0;
  let accumulator = 0;
  let combo = 0;
  let prevMergeAt = -10;
  let highestLevel = 0;
  let dangerTimer = 0;
  let nextWarnBeep = 0;
  let shakeTime = 0;
  let shakeDur = 1;
  let shakeAmp = 0;
  let lastDropped = null;
  let pointerTouch = false;
  let activePointerId = null;
  let scaleX = 1;
  let scaleY = 1;

  function randomLevel() {
    let roll = Math.random() * 100;
    for (let i = 0; i < NEXT_WEIGHTS.length; i++) {
      roll -= NEXT_WEIGHTS[i];
      if (roll < 0) return i;
    }
    return 0;
  }

  function scoreForLevel(level) {
    return (level * (level + 1)) / 2;
  }

  function makeBody(level, x, y, opts = {}) {
    const r = RADII[level];
    return {
      id: nextId++,
      level,
      r,
      x,
      y,
      vx: opts.vx || 0,
      vy: opts.vy || 0,
      invMass: 1 / (r * r),
      age: 0,
      alive: true,
      tilt: 0,
      tiltVel: 0,
      squash: 0,
      squashVel: 0,
      popTime: opts.popTime === undefined ? POP_DUR : opts.popTime,
      landed: false,
    };
  }

  /* ---------- HUD helpers ---------- */

  function renderNext() {
    const size = 144;
    nextCtx.clearRect(0, 0, size, size);
    const lvl = nextLevel;
    const rPx = 46 + (lvl / 4) * 12;
    const s = rPx / 140;
    nextCtx.save();
    nextCtx.translate(size / 2, size / 2 + 2);
    nextCtx.drawImage(sprites[lvl], -160 * s, -160 * s, 320 * s, 320 * s);
    nextCtx.restore();
  }

  function updateNextUI(pop) {
    nextNameEl.textContent = FRUITS[nextLevel];
    renderNext();
    if (pop) {
      nextCanvas.classList.remove('pop');
      nextNameEl.classList.remove('pop');
      void nextCanvas.offsetWidth;
      nextCanvas.classList.add('pop');
      nextNameEl.classList.add('pop');
    }
  }

  function updateBestUI(highlight) {
    bestEl.textContent = best.toLocaleString('zh-CN');
    bestRow.classList.toggle('new-best', !!highlight);
  }

  function bumpScore() {
    scoreEl.classList.remove('bump');
    void scoreEl.offsetWidth;
    scoreEl.classList.add('bump');
  }

  function addPoints(points) {
    score += points;
    if (score > best) {
      best = score;
      storage.set('suika-best', String(best));
      updateBestUI(true);
    }
    bumpScore();
    if (combo > 1) scoreCard.classList.add('combo');
  }

  function updateScoreDisplay(dt) {
    if (displayScore === score) return;
    const diff = score - displayScore;
    if (Math.abs(diff) < 0.6) displayScore = score;
    else displayScore += diff * Math.min(1, dt * 11);
    scoreEl.textContent = Math.round(displayScore).toLocaleString('zh-CN');
  }

  /* ---------- Effects ---------- */

  function addShake(amp, dur) {
    if (prefersReducedMotion) return;
    shakeAmp = Math.max(shakeAmp, amp);
    shakeDur = Math.max(shakeDur, dur);
    shakeTime = Math.max(shakeTime, dur);
  }

  function spawnRing(x, y, r0, r1, color, ttl = 0.4, width = 4) {
    particles.push({ type: 'ring', x, y, r0, r1, color, life: ttl, ttl, width });
  }

  function spawnBurst(x, y, level, count, power = 1) {
    const palette = BURST_COLORS[level] || ['#ff9a6b', '#ffd76b', '#fff3c4'];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const sp = rand(70, 260) * power * (0.82 + level * 0.03);
      const ttl = rand(0.42, 0.78);
      particles.push({
        type: 'dot',
        x: x + rand(-7, 7),
        y: y + rand(-7, 7),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 70 * power,
        g: 720,
        drag: 1.15,
        r: rand(2.2, 4.6 + level * 0.16),
        color: palette[(Math.random() * palette.length) | 0],
        life: ttl,
        ttl,
      });
    }
    const stars = Math.min(7, 3 + Math.floor(level / 2));
    for (let i = 0; i < stars; i++) {
      const a = Math.random() * TAU;
      const sp = rand(60, 190) * power;
      const ttl = rand(0.45, 0.75);
      particles.push({
        type: 'star',
        x: x + rand(-8, 8),
        y: y + rand(-8, 8),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 55,
        g: 280,
        drag: 1.8,
        size: rand(4, 8.5),
        rot: Math.random() * TAU,
        vr: rand(-7, 7),
        color: Math.random() < 0.5 ? '#ffffff' : '#ffe27a',
        life: ttl,
        ttl,
      });
    }
  }

  function floatText(x, y, text, opts = {}) {
    const ttl = opts.ttl || 0.95;
    floaters.push({
      x: clamp(x, LEFT + 44, RIGHT - 44),
      y: clamp(y, 28, FLOOR - 24),
      text,
      size: opts.size || 19,
      color: opts.color || '#ef6a3d',
      life: ttl,
      ttl,
      vy: opts.vy || -46,
    });
  }

  function updateEffects(dt) {
    for (const p of particles) {
      p.life -= dt;
      if (p.life <= 0) continue;
      if (p.type === 'ring') continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.g * dt;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d;
      p.vy *= d;
      if (p.type === 'star') p.rot += p.vr * dt;
    }
    if (particles.length) particles = particles.filter((p) => p.life > 0);
    for (const f of floaters) {
      f.life -= dt;
      f.y += f.vy * dt;
      f.vy *= Math.exp(-2.1 * dt);
    }
    if (floaters.length) floaters = floaters.filter((f) => f.life > 0);
    for (const b of bodies) {
      if (b.popTime < POP_DUR) b.popTime = Math.min(POP_DUR, b.popTime + dt);
    }
  }

  /* ---------- Physics ---------- */

  function mergeFruits(a, b) {
    a.alive = false;
    b.alive = false;
    const lvl = a.level + 1;
    const ma = a.r * a.r;
    const mb = b.r * b.r;
    const total = ma + mb;
    const x = (a.x * ma + b.x * mb) / total;
    const y = (a.y * ma + b.y * mb) / total;
    const vx = (a.vx + b.vx) * 0.5;
    const vy = (a.vy + b.vy) * 0.3;

    if (simTime - prevMergeAt < COMBO_WINDOW) combo += 1;
    else combo = 1;
    prevMergeAt = simTime;

    if (lvl > MAX_LEVEL) {
      const bonus = Math.min(60, (combo - 1) * 10);
      addPoints(200 + bonus);
      floatText(x, y - 36, `西瓜自由 +${200 + bonus}`, { size: 22, color: '#e8434c', ttl: 1.35 });
      if (combo > 1) floatText(x, y - 68, `连击 ×${combo}`, { size: 16, color: '#f0921f', ttl: 1.15 });
      spawnRing(x, y, a.r * 1.1, a.r * 2.9, '#ff6b75', 0.6, 7);
      spawnRing(x, y, a.r * 0.6, a.r * 2.1, '#ffe27a', 0.45, 4);
      spawnBurst(x, y, 10, 24, 1.7);
      spawnBurst(x, y, 9, 16, 1.35);
      addShake(8, 0.4);
      sfx.bigWin();
      return;
    }

    const nb = makeBody(lvl, x, y, { vx, vy: vy - (lvl >= 8 ? 70 : 150), popTime: 0 });
    nb.landed = true;
    bodies.push(nb);
    highestLevel = Math.max(highestLevel, lvl);

    const base = scoreForLevel(lvl);
    const bonus = combo > 1 ? Math.min(60, (combo - 1) * 10) : 0;
    addPoints(base + bonus);
    floatText(x, y - nb.r * 0.35, `+${base + bonus}`, {
      size: 19 + Math.min(6, lvl * 0.55),
      color: lvl >= 8 ? '#e8434c' : '#ef6a3d',
    });
    if (combo > 1) {
      floatText(x, y - nb.r * 0.35 - 24, `连击 ×${combo}`, { size: 15, color: '#f0921f', ttl: 1.15 });
    }
    spawnRing(x, y, Math.max(a.r, b.r) * 0.65, nb.r * 1.95, FRUIT_COLORS[lvl], 0.4, 4);
    spawnBurst(x, y, lvl, 8 + Math.round(lvl * 1.6) + (combo > 1 ? 2 : 0), 0.95 + lvl * 0.035);
    addShake(1.4 + lvl * 0.55, 0.15 + lvl * 0.012);
    sfx.merge(lvl, combo);
  }

  function onImpact(a, b, jx, jy, vn) {
    const dvAx = -jx * a.invMass;
    const dvAy = -jy * a.invMass;
    const dvBx = jx * b.invMass;
    const dvBy = jy * b.invMass;

    a.tiltVel = clamp(a.tiltVel + dvAx * 0.0055, -7, 7);
    b.tiltVel = clamp(b.tiltVel + dvBx * 0.0055, -7, 7);
    a.squashVel = clamp(a.squashVel + Math.abs(dvAy) * 0.0016, -2.4, 2.4);
    b.squashVel = clamp(b.squashVel + Math.abs(dvBy) * 0.0016, -2.4, 2.4);

    if (lastDropped && !lastDropped.landed && (a === lastDropped || b === lastDropped) && vn < -170) {
      lastDropped.landed = true;
      sfx.thud(a.level, Math.min(1, -vn / 800));
    }
  }

  function solveWalls(b) {
    if (b.x - b.r < LEFT) {
      b.x = LEFT + b.r;
      if (b.vx < 0) b.vx = -b.vx * WALL_REST;
    }
    if (b.x + b.r > RIGHT) {
      b.x = RIGHT - b.r;
      if (b.vx > 0) b.vx = -b.vx * WALL_REST;
    }
    if (b.y + b.r > FLOOR) {
      b.y = FLOOR - b.r;
      if (b.vy > 0) b.vy = b.vy < 90 ? 0 : -b.vy * FLOOR_REST;
    }
  }

  function solvePair(a, b) {
    if (!a.alive || !b.alive) return;
    const rawDx = b.x - a.x;
    const rawDy = b.y - a.y;
    const minD = a.r + b.r;
    const d2 = rawDx * rawDx + rawDy * rawDy;
    if (d2 >= minD * minD) return;

    let dist = Math.sqrt(d2);
    let nx;
    let ny;
    if (dist < 0.0001) {
      nx = 0;
      ny = -1;
      dist = 0.0001;
    } else {
      nx = rawDx / dist;
      ny = rawDy / dist;
    }

    const invSum = a.invMass + b.invMass;
    const pen = minD - dist;
    const corr = (Math.max(pen - 0.015, 0) / invSum) * 0.82;
    a.x -= nx * corr * a.invMass;
    a.y -= ny * corr * a.invMass;
    b.x += nx * corr * b.invMass;
    b.y += ny * corr * b.invMass;

    const rvx = b.vx - a.vx;
    const rvy = b.vy - a.vy;
    const vn = rvx * nx + rvy * ny;
    if (vn >= 0) return;

    const j = (-(1 + REST) * vn) / invSum;
    const jx = j * nx;
    const jy = j * ny;
    a.vx -= jx * a.invMass;
    a.vy -= jy * a.invMass;
    b.vx += jx * b.invMass;
    b.vy += jy * b.invMass;

    const tx = -ny;
    const ty = nx;
    const vt = rvx * tx + rvy * ty;
    let jt = -vt / invSum;
    const maxF = j * FRICTION;
    jt = clamp(jt, -maxF, maxF);
    a.vx -= jt * tx * a.invMass;
    a.vy -= jt * ty * a.invMass;
    b.vx += jt * tx * b.invMass;
    b.vy += jt * ty * b.invMass;

    if (vn < -90) onImpact(a, b, jx, jy, vn);
  }

  function physicsStep(dt) {
    for (const b of bodies) {
      if (!b.alive) continue;
      b.age += dt;
      b.vy += GRAVITY * dt;
      b.vx *= Math.exp(-0.18 * dt);
      b.vy *= Math.exp(-0.04 * dt);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      const sp2 = b.vx * b.vx + b.vy * b.vy;
      if (sp2 > 2500 * 2500) {
        const k = 2500 / Math.sqrt(sp2);
        b.vx *= k;
        b.vy *= k;
      }
    }

    // Touching same-level fruits merge; the small tolerance keeps resting contacts merging reliably.
    let didMerge = false;
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        if (!b.alive || a.level !== b.level) continue;
        if (a.age < 0.035 || b.age < 0.035) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const reach = a.r + b.r + 0.75;
        if (dx * dx + dy * dy <= reach * reach) {
          mergeFruits(a, b);
          didMerge = true;
          break;
        }
      }
    }
    if (didMerge) bodies = bodies.filter((b) => b.alive);

    for (let iter = 0; iter < SOLVER_ITERS; iter++) {
      for (const b of bodies) {
        if (b.alive) solveWalls(b);
      }
      for (let i = 0; i < bodies.length; i++) {
        const a = bodies[i];
        for (let j = i + 1; j < bodies.length; j++) {
          solvePair(a, bodies[j]);
        }
      }
    }

    for (const b of bodies) {
      if (!b.alive) continue;
      if (b.y + b.r >= FLOOR - 0.5) b.vx *= Math.exp(-5 * dt);
      if (b.x - b.r <= LEFT + 0.5 || b.x + b.r >= RIGHT - 0.5) b.vy *= Math.exp(-4 * dt);
      if (Math.abs(b.vx) < 1.2) b.vx = 0;
    }
  }

  /* ---------- Flow ---------- */

  function dropCurrent() {
    if (phase !== 'playing' || currentLevel === null) return;
    ensureAudio();
    const lvl = currentLevel;
    const r = RADII[lvl];
    const x = clamp(aimX, LEFT + r + 1, RIGHT - r - 1);
    const b = makeBody(lvl, x, DROP_Y, { vy: 40 });
    bodies.push(b);
    lastDropped = b;
    currentLevel = null;
    dropCooldown = DROP_COOLDOWN;
    sfx.drop(lvl);
  }

  function updateDanger(dt) {
    let danger = false;
    for (const b of bodies) {
      if (b.age > 0.65 && b.y - b.r < DANGER_Y - 2) {
        danger = true;
        break;
      }
    }
    if (danger) {
      dangerTimer += dt;
      if (simTime >= nextWarnBeep) {
        sfx.warn();
        nextWarnBeep = simTime + 0.55;
      }
      if (dangerTimer >= GAME_OVER_TIME) triggerGameOver();
    } else {
      dangerTimer = Math.max(0, dangerTimer - dt * 2.2);
      nextWarnBeep = 0;
    }
  }

  function update(dt) {
    simTime += dt;

    for (const b of bodies) {
      b.tiltVel += (-b.tilt * 120 - b.tiltVel * 9) * dt;
      b.tilt += b.tiltVel * dt;
      if (b.tilt > 0.26) {
        b.tilt = 0.26;
        b.tiltVel = 0;
      } else if (b.tilt < -0.26) {
        b.tilt = -0.26;
        b.tiltVel = 0;
      }
      b.squashVel += (-b.squash * 200 - b.squashVel * 13) * dt;
      b.squash += b.squashVel * dt;
      if (b.squash > 0.13) {
        b.squash = 0.13;
        b.squashVel = 0;
      } else if (b.squash < -0.13) {
        b.squash = -0.13;
        b.squashVel = 0;
      }
    }

    accumulator += dt;
    let steps = 0;
    while (accumulator >= FIXED_DT && steps < 10) {
      physicsStep(FIXED_DT);
      accumulator -= FIXED_DT;
      steps += 1;
    }
    if (steps === 10) accumulator = 0;

    if (currentLevel === null) {
      dropCooldown -= dt;
      if (dropCooldown <= 0) {
        currentLevel = nextLevel;
        nextLevel = randomLevel();
        updateNextUI(true);
      }
    }

    if (combo > 0 && simTime - prevMergeAt > COMBO_WINDOW) {
      combo = 0;
      scoreCard.classList.remove('combo');
    }

    if (shakeTime > 0) {
      shakeTime = Math.max(0, shakeTime - dt);
      if (shakeTime === 0) shakeAmp = 0;
    }

    updateEffects(dt);
    if (phase === 'playing') updateDanger(dt);
  }

  function showOverlay() {
    cancelAnimationFrame(overlayRaf);
    overlay.hidden = false;
    overlay.classList.remove('show');
    overlayRaf = requestAnimationFrame(() => {
      overlay.classList.add('show');
    });
    overlayPrimary.focus({ preventScroll: true });
  }

  function hideOverlay() {
    cancelAnimationFrame(overlayRaf);
    overlay.classList.remove('show');
    overlay.hidden = true;
  }

  function syncPauseBtn() {
    const paused = phase === 'paused';
    pauseBtn.classList.toggle('is-paused', paused);
    pauseLabel.textContent = paused ? '继续' : '暂停';
    pauseBtn.setAttribute('aria-label', paused ? '继续游戏' : '暂停游戏');
  }

  function pauseGame() {
    if (phase !== 'playing') return;
    phase = 'paused';
    pointerTouch = false;
    activePointerId = null;
    overlayKicker.textContent = 'PAUSED';
    overlayCard.classList.remove('is-record');
    overlayTitle.textContent = '休息一下';
    overlaySub.textContent = '喝口水，活动一下手腕，再回来合西瓜。';
    overlayFruit.src = artUrls[6];
    overlayStats.hidden = true;
    overlayPrimary.textContent = '继续游戏';
    overlaySecondary.textContent = '重新开始';
    overlaySecondary.hidden = false;
    overlayKind = 'pause';
    syncPauseBtn();
    showOverlay();
    sfx.click();
  }

  function resumeGame() {
    if (phase !== 'paused') return;
    phase = 'playing';
    hideOverlay();
    syncPauseBtn();
    accumulator = 0;
    sfx.click();
    canvas.focus({ preventScroll: true });
  }

  function togglePause() {
    if (phase === 'playing') pauseGame();
    else if (phase === 'paused') resumeGame();
  }

  function triggerGameOver() {
    if (phase !== 'playing') return;
    phase = 'over';
    pointerTouch = false;
    activePointerId = null;
    currentLevel = null;
    dangerTimer = Math.min(dangerTimer, GAME_OVER_TIME);
    addShake(6, 0.35);
    sfx.gameOver();

    const newRecord = score > bestAtStart && score > 0;
    overlayKicker.textContent = newRecord ? 'NEW RECORD · 新纪录' : 'GAME OVER';
    overlayCard.classList.toggle('is-record', newRecord);
    overlayTitle.textContent = newRecord ? '新纪录诞生！' : '哎呀，满出来啦';
    let sub;
    if (highestLevel >= MAX_LEVEL) sub = '太厉害了，你合出了完整的大西瓜！';
    else if (highestLevel >= 8) sub = `本局最高合成了「${FRUITS[highestLevel]}」，离大西瓜只差一点点！`;
    else if (highestLevel <= 0) sub = '水果堆满啦，再来一局试试手气吧！';
    else sub = `本局最高合成了「${FRUITS[highestLevel]}」，再来一局挑战大西瓜！`;
    overlaySub.textContent = sub;
    overlayFruit.src = artUrls[Math.max(0, highestLevel)];
    $('final-score').textContent = score.toLocaleString('zh-CN');
    $('final-best').textContent = best.toLocaleString('zh-CN');
    overlayStats.hidden = false;
    overlayPrimary.textContent = '再来一局';
    overlaySecondary.hidden = true;
    pauseBtn.disabled = true;
    overlayKind = 'over';
    showOverlay();
  }

  function startGame() {
    hideOverlay();
    bodies = [];
    particles = [];
    floaters = [];
    score = 0;
    displayScore = 0;
    combo = 0;
    prevMergeAt = -10;
    highestLevel = 0;
    dangerTimer = 0;
    nextWarnBeep = 0;
    shakeTime = 0;
    shakeAmp = 0;
    dropCooldown = 0;
    accumulator = 0;
    simTime = 0;
    nextId = 1;
    lastDropped = null;
    pointerTouch = false;
    activePointerId = null;
    currentLevel = randomLevel();
    nextLevel = randomLevel();
    aimX = (LEFT + RIGHT) / 2;
    bestAtStart = best;
    phase = 'playing';
    scoreEl.textContent = '0';
    scoreEl.classList.remove('bump');
    scoreCard.classList.remove('combo');
    pauseBtn.disabled = false;
    updateBestUI(false);
    syncPauseBtn();
    updateNextUI(false);
  }

  function syncSoundBtn() {
    soundBtn.classList.toggle('is-muted', muted);
    soundBtn.setAttribute('aria-pressed', String(!muted));
    soundBtn.setAttribute('aria-label', muted ? '开启音效' : '关闭音效');
  }

  function toggleSound() {
    muted = !muted;
    storage.set('suika-muted', muted ? '1' : '0');
    syncSoundBtn();
    if (!muted) sfx.click();
  }

  /* ---------- Rendering ---------- */

  function roundRectPath(g, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + rr, y);
    g.arcTo(x + w, y, x + w, y + h, rr);
    g.arcTo(x + w, y + h, x, y + h, rr);
    g.arcTo(x, y + h, x, y, rr);
    g.arcTo(x, y, x + w, y, rr);
    g.closePath();
  }

  function drawStar(g, size) {
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU - Math.PI / 2;
      const rr = i % 2 === 0 ? size : size * 0.36;
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
  }

  function drawFruitShape(g, level, x, y, r, opts = {}) {
    const { tilt = 0, sx = 1, sy = 1, alpha = 1 } = opts;
    const s = r / 140;
    if (alpha !== 1) g.globalAlpha = alpha;
    g.save();
    g.translate(x, y);
    if (tilt) g.rotate(tilt);
    if (sx !== 1 || sy !== 1) g.scale(sx, sy);
    g.drawImage(sprites[level], -160 * s, -160 * s, 320 * s, 320 * s);
    g.restore();
    if (alpha !== 1) g.globalAlpha = 1;
  }

  function framePath(g) {
    const x0 = 4;
    const x1 = VIEW_W - 4;
    const y0 = 6;
    const y1 = VIEW_H - 4;
    const ro = 30;
    const ri = 24;
    g.beginPath();
    g.moveTo(x0, y0 + ro);
    g.arc(x0 + ro, y0 + ro, ro, Math.PI, Math.PI * 1.5);
    g.lineTo(LEFT, y0);
    g.lineTo(LEFT, FLOOR - ri);
    g.quadraticCurveTo(LEFT, FLOOR, LEFT + ri, FLOOR);
    g.lineTo(RIGHT - ri, FLOOR);
    g.quadraticCurveTo(RIGHT, FLOOR, RIGHT, FLOOR - ri);
    g.lineTo(RIGHT, y0);
    g.lineTo(x1 - ro, y0);
    g.arc(x1 - ro, y0 + ro, ro, Math.PI * 1.5, Math.PI * 2);
    g.lineTo(x1, y1 - ro);
    g.arc(x1 - ro, y1 - ro, ro, 0, Math.PI * 0.5);
    g.lineTo(x0 + ro, y1);
    g.arc(x0 + ro, y1 - ro, ro, Math.PI * 0.5, Math.PI);
    g.closePath();
  }

  function interiorPath(g) {
    const ri = 24;
    g.beginPath();
    g.moveTo(LEFT, TOP_EDGE);
    g.lineTo(LEFT, FLOOR - ri);
    g.quadraticCurveTo(LEFT, FLOOR, LEFT + ri, FLOOR);
    g.lineTo(RIGHT - ri, FLOOR);
    g.quadraticCurveTo(RIGHT, FLOOR, RIGHT, FLOOR - ri);
    g.lineTo(RIGHT, TOP_EDGE);
    g.closePath();
  }

  function drawBoardBase(g) {
    g.save();
    framePath(g);
    const fg = g.createLinearGradient(0, 0, VIEW_W, VIEW_H);
    fg.addColorStop(0, '#ffdb9b');
    fg.addColorStop(0.45, '#f5b96b');
    fg.addColorStop(1, '#e49a4a');
    g.fillStyle = fg;
    g.fill();
    framePath(g);
    g.clip();
    g.strokeStyle = 'rgba(150, 85, 35, 0.13)';
    g.lineWidth = 2;
    for (let y = 22; y < VIEW_H; y += 34) {
      g.beginPath();
      g.moveTo(-10, y);
      g.bezierCurveTo(110, y + 9, 300, y - 8, VIEW_W + 10, y + 3);
      g.stroke();
    }
    g.restore();

    g.save();
    interiorPath(g);
    g.clip();
    const bg = g.createLinearGradient(0, TOP_EDGE, 0, FLOOR);
    bg.addColorStop(0, '#fffaf0');
    bg.addColorStop(0.55, '#fff3df');
    bg.addColorStop(1, '#ffe5c3');
    g.fillStyle = bg;
    g.fillRect(0, 0, VIEW_W, VIEW_H);

    const glow = g.createRadialGradient(VIEW_W / 2, 190, 10, VIEW_W / 2, 230, 330);
    glow.addColorStop(0, 'rgba(255,255,255,0.7)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, VIEW_W, VIEW_H);

    g.fillStyle = 'rgba(205, 140, 80, 0.11)';
    for (let row = 0, y = 30; y < FLOOR; y += 32, row++) {
      for (let x = 34 + (row % 2) * 16; x < RIGHT; x += 32) {
        g.beginPath();
        g.arc(x, y, 1.6, 0, TAU);
        g.fill();
      }
    }

    const ls = g.createLinearGradient(LEFT, 0, LEFT + 26, 0);
    ls.addColorStop(0, 'rgba(150, 90, 45, 0.15)');
    ls.addColorStop(1, 'rgba(150, 90, 45, 0)');
    g.fillStyle = ls;
    g.fillRect(LEFT, TOP_EDGE, 26, FLOOR - TOP_EDGE);

    const rs = g.createLinearGradient(RIGHT, 0, RIGHT - 26, 0);
    rs.addColorStop(0, 'rgba(150, 90, 45, 0.15)');
    rs.addColorStop(1, 'rgba(150, 90, 45, 0)');
    g.fillStyle = rs;
    g.fillRect(RIGHT - 26, TOP_EDGE, 26, FLOOR - TOP_EDGE);

    const bs = g.createLinearGradient(0, FLOOR - 26, 0, FLOOR);
    bs.addColorStop(0, 'rgba(150, 90, 45, 0)');
    bs.addColorStop(1, 'rgba(150, 90, 45, 0.14)');
    g.fillStyle = bs;
    g.fillRect(LEFT, FLOOR - 26, RIGHT - LEFT, 26);
    g.restore();
  }

  function drawFrameOverlay(g) {
    framePath(g);
    g.strokeStyle = '#9a5f36';
    g.lineWidth = 4;
    g.lineJoin = 'round';
    g.stroke();
    g.lineJoin = 'miter';
    g.fillStyle = 'rgba(255, 250, 232, 0.72)';
    for (const x of [12.5, 407.5]) {
      g.beginPath();
      g.ellipse(x, 12, 4.5, 2.1, 0, 0, TAU);
      g.fill();
    }
    for (const cx of [12, 408]) {
      g.beginPath();
      g.arc(cx, 27, 3.4, 0, TAU);
      g.fillStyle = '#ffe9bd';
      g.fill();
      g.strokeStyle = 'rgba(130, 75, 35, 0.55)';
      g.lineWidth = 1.2;
      g.stroke();
      g.beginPath();
      g.arc(cx - 0.9, 26, 1.1, 0, TAU);
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.fill();
    }
  }

  function drawDangerLine(g, time, foreground) {
    const active = dangerTimer > 0.02 && phase === 'playing';
    if (!foreground) {
      g.save();
      g.setLineDash([6, 7]);
      g.lineWidth = active ? 2 : 1.5;
      g.strokeStyle = active ? 'rgba(235, 72, 72, 0.85)' : 'rgba(224, 150, 100, 0.52)';
      g.beginPath();
      g.moveTo(LEFT + 10, DANGER_Y);
      g.lineTo(RIGHT - 10, DANGER_Y);
      g.stroke();
      g.setLineDash([]);
      if (!active) {
        const label = '危险线';
        g.font = '700 10px "PingFang SC", "Microsoft YaHei", sans-serif';
        const tw = g.measureText(label).width;
        const px = RIGHT - 12 - tw - 14;
        const py = DANGER_Y - 9;
        roundRectPath(g, px, py, tw + 14, 18, 9);
        g.fillStyle = 'rgba(255, 248, 236, 0.92)';
        g.fill();
        g.fillStyle = '#c98a5e';
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        g.fillText(label, px + 7, py + 9.5);
      }
      g.restore();
      return;
    }

    if (!active) return;
    const pulse = 0.55 + 0.45 * Math.sin(time * 11);
    const ratio = clamp(dangerTimer / GAME_OVER_TIME, 0, 1);
    g.save();
    g.setLineDash([7, 6]);
    g.lineWidth = 2.6;
    g.strokeStyle = `rgba(235, 62, 62, ${0.65 + 0.35 * pulse})`;
    g.beginPath();
    g.moveTo(LEFT + 10, DANGER_Y);
    g.lineTo(RIGHT - 10, DANGER_Y);
    g.stroke();
    g.setLineDash([]);

    const label = '危险！';
    g.font = '800 10px "PingFang SC", "Microsoft YaHei", sans-serif';
    const tw = g.measureText(label).width;
    const px = RIGHT - 12 - tw - 14;
    const py = DANGER_Y - 9;
    roundRectPath(g, px, py, tw + 14, 18, 9);
    g.fillStyle = `rgba(232, 62, 62, ${0.8 + 0.2 * pulse})`;
    g.fill();
    g.fillStyle = '#fff';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(label, px + 7, py + 9.5);

    const bw = 120;
    const bx = VIEW_W / 2 - bw / 2;
    const by = DANGER_Y - 25;
    roundRectPath(g, bx, by, bw, 8, 4);
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.fill();
    roundRectPath(g, bx, by, Math.max(8, bw * ratio), 8, 4);
    g.fillStyle = '#ec4646';
    g.fill();
    g.restore();
  }

  function computeLandingY(x, r) {
    let bestY = FLOOR - r;
    for (const b of bodies) {
      const dx = x - b.x;
      const sum = r + b.r + 1.2;
      if (Math.abs(dx) < sum) {
        const top = b.y - Math.sqrt(sum * sum - dx * dx);
        if (top < bestY) bestY = top;
      }
    }
    return bestY;
  }

  function drawAimBack(g, time) {
    if (currentLevel === null) return;
    const r = RADII[currentLevel];
    const x = clamp(aimX, LEFT + r + 2, RIGHT - r - 2);
    const yP = DROP_Y + Math.sin(time * 3.2) * 2.2;
    const landY = Math.max(DROP_Y + r * 0.9, computeLandingY(x, r));

    if (landY > yP + r + 10) {
      g.save();
      g.setLineDash([3, 7]);
      g.lineDashOffset = -(time * 24) % 10;
      g.strokeStyle = 'rgba(160, 100, 60, 0.32)';
      g.lineWidth = 2;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x, yP + r + 10);
      g.lineTo(x, landY - r - 4);
      g.stroke();
      g.restore();
    }

    g.save();
    g.setLineDash([5, 5]);
    g.strokeStyle = 'rgba(140, 88, 52, 0.34)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(x, landY, r, 0, TAU);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = 'rgba(255, 255, 255, 0.2)';
    g.fill();
    g.restore();
  }

  function drawPreview(g, time) {
    if (currentLevel === null) return;
    const r = RADII[currentLevel];
    const x = clamp(aimX, LEFT + r + 2, RIGHT - r - 2);
    const y = DROP_Y + Math.sin(time * 3.2) * 2.2;
    const tilt = Math.sin(time * 2.1) * 0.035;
    drawFruitShape(g, currentLevel, x, y, r, { tilt, alpha: 0.98 });
  }

  function drawBodyShadow(g, b) {
    g.save();
    g.globalAlpha = 0.11;
    g.fillStyle = '#5a3214';
    g.beginPath();
    g.ellipse(b.x, b.y + b.r * 0.84, b.r * 0.68, b.r * 0.16, 0, 0, TAU);
    g.fill();
    g.restore();
  }

  function drawBodies(g) {
    for (const b of bodies) {
      let popScale = 1;
      if (b.popTime < POP_DUR) {
        const t = clamp(b.popTime / POP_DUR, 0, 1);
        popScale = 0.42 + 0.58 * easeOutBack(t);
      }
      const sx = popScale * (1 + b.squash);
      const sy = popScale * (1 - b.squash);
      drawFruitShape(g, b.level, b.x, b.y, b.r, { tilt: b.tilt, sx, sy });
    }
  }

  function drawParticles(g) {
    for (const p of particles) {
      const t = clamp(p.life / p.ttl, 0, 1);
      if (p.type === 'dot') {
        g.globalAlpha = Math.min(1, t * 1.6);
        g.beginPath();
        g.arc(p.x, p.y, p.r * (0.55 + 0.45 * t), 0, TAU);
        g.fillStyle = p.color;
        g.fill();
      } else if (p.type === 'star') {
        g.save();
        g.globalAlpha = Math.min(1, t * 1.8);
        g.translate(p.x, p.y);
        g.rotate(p.rot);
        drawStar(g, p.size * (0.6 + 0.4 * t));
        g.fillStyle = p.color;
        g.fill();
        g.restore();
      } else if (p.type === 'ring') {
        const prog = 1 - t;
        const r = p.r0 + (p.r1 - p.r0) * (1 - Math.pow(1 - prog, 2.2));
        g.save();
        g.globalAlpha = t * 0.9;
        g.strokeStyle = p.color;
        g.lineWidth = Math.max(0.6, p.width * t);
        g.beginPath();
        g.arc(p.x, p.y, r, 0, TAU);
        g.stroke();
        g.restore();
      }
    }
    g.globalAlpha = 1;
  }

  function drawFloaters(g) {
    for (const f of floaters) {
      const age = f.ttl - f.life;
      const alpha = clamp(f.life / 0.28, 0, 1);
      const popT = clamp(age / 0.16, 0, 1);
      const s = 0.55 + 0.45 * easeOutBack(popT);
      g.save();
      g.globalAlpha = alpha;
      g.font = `800 ${f.size}px "Arial Rounded MT Bold", "Trebuchet MS", "PingFang SC", "Microsoft YaHei", sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      const half = g.measureText(f.text).width / 2;
      const fx = clamp(f.x, LEFT + 12 + half, RIGHT - 12 - half);
      const fy = Math.max(26, f.y);
      g.translate(fx, fy);
      g.scale(s, s);
      g.strokeStyle = 'rgba(255, 252, 244, 0.96)';
      g.lineWidth = 5;
      g.strokeText(f.text, 0, 0);
      g.fillStyle = f.color;
      g.fillText(f.text, 0, 0);
      g.restore();
    }
  }

  function render(timeSec) {
    const g = ctx;
    g.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    g.clearRect(0, 0, VIEW_W, VIEW_H);

    let ox = 0;
    let oy = 0;
    if (shakeTime > 0 && shakeDur > 0 && shakeAmp > 0) {
      const f = shakeTime / shakeDur;
      const amp = Math.min(shakeAmp, 5) * f;
      ox = rand(-amp, amp);
      oy = rand(-amp, amp);
    }

    g.save();
    g.translate(ox, oy);
    drawBoardBase(g);

    g.save();
    interiorPath(g);
    g.clip();
    drawDangerLine(g, timeSec, false);
    if (phase === 'playing') drawAimBack(g, timeSec);
    for (const b of bodies) drawBodyShadow(g, b);
    drawBodies(g);
    drawParticles(g);
    if (phase === 'playing') drawPreview(g, timeSec);
    drawDangerLine(g, timeSec, true);
    g.restore();

    drawFrameOverlay(g);
    drawFloaters(g);
    g.restore();
  }

  /* ---------- Sizing & loop ---------- */

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    scaleX = w / VIEW_W;
    scaleY = h / VIEW_H;
  }

  let lastTs = 0;
  function frame(ts) {
    if (!lastTs) lastTs = ts;
    const rawDt = (ts - lastTs) / 1000;
    lastTs = ts;
    const dt = clamp(rawDt, 0, 1 / 30);
    const uiDt = clamp(rawDt, 0, 0.05);
    if (phase === 'playing') update(dt);
    updateScoreDisplay(uiDt);
    render(ts / 1000);
    requestAnimationFrame(frame);
  }

  /* ---------- Input ---------- */

  function eventToX(e) {
    const rect = canvas.getBoundingClientRect();
    return ((e.clientX - rect.left) / rect.width) * VIEW_W;
  }

  function setAimFromX(x) {
    const r = currentLevel === null ? 20 : RADII[currentLevel];
    aimX = clamp(x, LEFT + r + 2, RIGHT - r - 2);
  }

  canvas.addEventListener('pointerdown', (e) => {
    ensureAudio();
    if (phase !== 'playing') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    canvas.focus({ preventScroll: true });
    setAimFromX(eventToX(e));
    if (e.pointerType === 'mouse') {
      dropCurrent();
    } else {
      pointerTouch = true;
      activePointerId = e.pointerId;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (phase !== 'playing') return;
    if (e.pointerType === 'mouse') {
      setAimFromX(eventToX(e));
    } else if (pointerTouch && e.pointerId === activePointerId) {
      setAimFromX(eventToX(e));
    }
  });

  function finishTouch(e) {
    if (!pointerTouch || e.pointerId !== activePointerId) return;
    pointerTouch = false;
    activePointerId = null;
    if (phase === 'playing') {
      setAimFromX(eventToX(e));
      dropCurrent();
    }
  }

  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'mouse') finishTouch(e);
  });

  canvas.addEventListener('pointercancel', (e) => {
    if (pointerTouch && e.pointerId === activePointerId) {
      pointerTouch = false;
      activePointerId = null;
    }
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  window.addEventListener('pointerdown', ensureAudio, { passive: true });

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    ensureAudio();
    const key = e.key;
    const onButton = !!(e.target && e.target.tagName === 'BUTTON');

    if (key === 'r' || key === 'R') {
      e.preventDefault();
      sfx.click();
      startGame();
      return;
    }
    if (key === 'p' || key === 'P' || key === 'Escape') {
      if (phase === 'playing' || phase === 'paused') {
        e.preventDefault();
        togglePause();
      }
      return;
    }
    if (key === 'm' || key === 'M') {
      toggleSound();
      return;
    }
    if (phase !== 'playing') {
      if ((key === ' ' || key === 'Enter') && overlayKind === 'over' && !onButton) {
        e.preventDefault();
        startGame();
      }
      return;
    }
    if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
      e.preventDefault();
      if (currentLevel !== null) setAimFromX(aimX - (e.shiftKey ? 40 : 16));
    } else if (key === 'ArrowRight' || key === 'd' || key === 'D') {
      e.preventDefault();
      if (currentLevel !== null) setAimFromX(aimX + (e.shiftKey ? 40 : 16));
    } else if (key === ' ' || key === 'ArrowDown' || key === 'Enter') {
      if (onButton) return;
      e.preventDefault();
      if (!e.repeat) dropCurrent();
    }
  });

  pauseBtn.addEventListener('click', () => {
    ensureAudio();
    togglePause();
  });

  restartBtn.addEventListener('click', () => {
    ensureAudio();
    sfx.click();
    startGame();
    canvas.focus({ preventScroll: true });
  });

  soundBtn.addEventListener('click', () => {
    ensureAudio();
    toggleSound();
  });

  overlayPrimary.addEventListener('click', () => {
    ensureAudio();
    if (overlayKind === 'pause') {
      resumeGame();
    } else {
      sfx.click();
      startGame();
    }
  });

  overlaySecondary.addEventListener('click', () => {
    ensureAudio();
    sfx.click();
    startGame();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && phase === 'playing') pauseGame();
  });

  window.addEventListener('resize', resizeCanvas);
  if ('ResizeObserver' in window) {
    new ResizeObserver(resizeCanvas).observe(canvas);
  }

  /* ---------- Public API (handy for embedding / automated checks) ---------- */

  window.SuikaGame = {
    restart: startGame,
    pause: pauseGame,
    resume: resumeGame,
    dropAt(x) {
      if (phase !== 'playing') return false;
      let nx = Number(x);
      if (!Number.isFinite(nx)) nx = (LEFT + RIGHT) / 2;
      const r = currentLevel === null ? 20 : RADII[currentLevel];
      aimX = clamp(nx, LEFT + r + 2, RIGHT - r - 2);
      const hadFruit = currentLevel !== null;
      dropCurrent();
      return hadFruit;
    },
    setMuted(value) {
      muted = !!value;
      storage.set('suika-muted', muted ? '1' : '0');
      syncSoundBtn();
    },
    getState() {
      return {
        phase,
        score,
        best,
        combo,
        currentLevel,
        nextLevel,
        highestLevel,
        danger: dangerTimer,
        dropCooldown,
        aimX,
        bodies: bodies.map((b) => ({
          level: b.level,
          x: Number(b.x.toFixed(2)),
          y: Number(b.y.toFixed(2)),
          vx: Number(b.vx.toFixed(2)),
          vy: Number(b.vy.toFixed(2)),
          r: b.r,
        })),
      };
    },
  };

  syncSoundBtn();
  resizeCanvas();
  startGame();
  requestAnimationFrame(frame);
})();
