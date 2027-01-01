// ====== КОНСТАНТЫ ======
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let W, H;

function resize() {
  W = canvas.width = window.innerWidth * devicePixelRatio;
  H = canvas.height = window.innerHeight * devicePixelRatio;
  canvas.style.width = window.innerWidth + 'px';
  canvas.style.height = window.innerHeight + 'px';
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  W = window.innerWidth;
  H = window.innerHeight;
}
resize();
window.addEventListener('resize', resize);

// ====== УРОВНИ ======
const LEVELS = [
  {
    name: '67', sub: 'легко',
    gap: 240, speed: 5, spawn: 1.0,
    faceType: '67', faceColor: '#00e5ff',
    obstacleTypes: ['rect']
  },
  {
    name: 'ДОГГИ', sub: 'средне',
    gap: 200, speed: 6.5, spawn: 0.8,
    faceType: 'doge', faceColor: '#ffd700',
    obstacleTypes: ['rect', 'circle']
  },
  {
    name: 'ТРОЛЛФЕЙС', sub: 'сложно',
    gap: 170, speed: 8, spawn: 0.65,
    faceType: 'troll', faceColor: '#ff3b6b',
    obstacleTypes: ['rect', 'circle', 'spike']
  }
];

// ====== СОСТОЯНИЕ ======
const STATE = { MENU: 0, PLAY: 1, OVER: 2 };
let state = STATE.MENU;
let currentLevel = 0;

let player, obstacles, trail, score, speed, spawnTimer, time;
let trailAcc = 0;
let chaser;

// ====== ИГРОК ======
function createPlayer() {
  return { x: 80, y: H / 2, r: 16, vy: 0, angle: 0, alive: true };
}

// ====== ПРЕСЛЕДОВАТЕЛЬ ======
function createChaser() {
  const cfg = LEVELS[currentLevel];
  return {
    x: 80 + 400,
    y: H / 2,
    size: 110,
    faceType: cfg.faceType,
    color: cfg.faceColor
  };
}

// ====== УПРАВЛЕНИЕ ======
let pressing = false;
function onDown(e) { e.preventDefault(); pressing = true; }
function onUp(e) { e.preventDefault(); pressing = false; }
canvas.addEventListener('mousedown', onDown);
canvas.addEventListener('mouseup', onUp);
canvas.addEventListener('touchstart', onDown, { passive: false });
canvas.addEventListener('touchend', onUp, { passive: false });

document.querySelectorAll('.lvl').forEach(btn => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    currentLevel = parseInt(btn.dataset.lvl, 10);
    startGame();
  });
});
document.getElementById('restartBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  startGame();
});
document.getElementById('menuBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  showMenu();
});

// ====== СТАРТ / МЕНЮ / КОНЕЦ ======
function showMenu() {
  state = STATE.MENU;
  document.getElementById('menu').classList.remove('hidden');
  document.getElementById('gameover').classList.add('hidden');
  document.getElementById('score').textContent = '0';
}

function startGame() {
  const cfg = LEVELS[currentLevel];
  state = STATE.PLAY;
  player = createPlayer();
  chaser = createChaser();
  obstacles = [];
  trail = [];
  trailAcc = 0;
  score = 0;
  speed = cfg.speed;
  spawnTimer = 0;
  time = 0;
  pressing = false;
  document.getElementById('menu').classList.add('hidden');
  document.getElementById('gameover').classList.add('hidden');
  document.getElementById('score').textContent = '0';
}

function gameOver() {
  const cfg = LEVELS[currentLevel];
  state = STATE.OVER;
  player.alive = false;
  const finalScore = Math.floor(score);
  const key = 'g_arrow_best_lvl' + currentLevel;
  const best = Math.max(parseInt(localStorage.getItem(key) || '0', 10), finalScore);
  try { localStorage.setItem(key, best); } catch (e) {}
  document.getElementById('finalLevel').textContent = cfg.name;
  document.getElementById('finalScore').textContent = finalScore;
  document.getElementById('bestScore').textContent = best;
  document.getElementById('gameover').classList.remove('hidden');
}

// ====== ОБНОВЛЕНИЕ ======
function update(dt) {
  if (state !== STATE.PLAY) return;
  const cfg = LEVELS[currentLevel];

  time += dt;
  score += dt * 10;

  // ФИЗИКА WAVE
  const moveSpeed = 320;
  player.vy = pressing ? -moveSpeed : moveSpeed;
  player.y += player.vy * dt;
  player.angle = pressing ? -Math.PI / 4 : Math.PI / 4;

  if (player.y < player.r) { player.y = player.r; player.vy = 0; }
  if (player.y > H - player.r) { player.y = H - player.r; player.vy = 0; }

  // Преследователь
  const targetY = player.y;
  chaser.y += (targetY - chaser.y) * Math.min(1, dt * 3);
  chaser.x = player.x + 400;

  // След
  const moved = Math.abs(player.vy) * dt;
  trailAcc += moved;
  const STEP = 12;
  while (trailAcc >= STEP && trail.length < 80) {
    trailAcc -= STEP;
    trail.push({
      x: player.x - 10 + Math.random() * 6,
      y: player.y + (Math.random() - 0.5) * 8,
      life: 0.5, maxLife: 0.5,
      r: 3 + Math.random() * 3,
      color: cfg.faceColor
    });
  }

  // Скорость
  speed = cfg.speed * (1 + Math.min(0.25, time * 0.004));

  // Спавн
  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawnObstacle(cfg);
    spawnTimer = Math.max(0.45, cfg.spawn - time * 0.0015);
  }

  // Движение + коллизия
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    o.x -= speed * 60 * dt;
    if (o.x + o.w < -80) { obstacles.splice(i, 1); continue; }

    if (o.type === 'rect') {
      if (circleRect(player.x, player.y, player.r, o.x, o.y, o.w, o.h)) { gameOver(); return; }
    } else if (o.type === 'circle') {
      const cx = o.x + o.w/2, cy = o.y + o.h/2, cr = o.w/2;
      if (circleCircle(player.x, player.y, player.r, cx, cy, cr)) { gameOver(); return; }
    } else if (o.type === 'spike') {
      if (circleRect(player.x, player.y, player.r, o.x, o.y, o.w, o.h)) { gameOver(); return; }
    }
  }

  // Частицы
  for (let i = trail.length - 1; i >= 0; i--) {
    const p = trail[i];
    p.life -= dt;
    if (p.life <= 0) trail.splice(i, 1);
  }

  document.getElementById('score').textContent = Math.floor(score);
}

function spawnObstacle(cfg) {
  const gap = cfg.gap;
  const margin = 70;
  const gapY = margin + Math.random() * (H - gap - margin * 2);
  const x = W + 60;
  const types = cfg.obstacleTypes;
  const topType = types[Math.floor(Math.random() * types.length)];
  const bottomType = types[Math.floor(Math.random() * types.length)];

  obstacles.push(createObstacle(x, 0, 55, gapY, topType));
  obstacles.push(createObstacle(x, gapY + gap, 55, H - (gapY + gap), bottomType));
}

function createObstacle(x, y, w, h, type) {
  const o = { x, y, w, h, type };
  if (type === 'circle') {
    o.w = 55; o.h = 55;
    o.y = y === 0 ? 0 : H - 55;
  }
  if (type === 'spike') {
    o.w = 45; o.h = 45;
  }
  return o;
}

// ====== КОЛЛИЗИИ ======
function circleRect(cx, cy, r, rx, ry, rw, rh) {
  const nx = Math.max(rx, Math.min(cx, rx + rw));
  const ny = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - nx, dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}
function circleCircle(x1, y1, r1, x2, y2, r2) {
  const dx = x1 - x2, dy = y1 - y2;
  return dx * dx + dy * dy < (r1 + r2) * (r1 + r2);
}

// ====== ОТРИСОВКА БОЛЬШОГО ЛИЦА ======
function drawBigFace(x, y, size, faceType, color) {
  ctx.save();
  ctx.translate(x, y);
  const s = size;

  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 25;
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#0d0d1a';
  ctx.lineWidth = 4;
  ctx.stroke();

  const eyeY = -s * 0.1;
  const eyeR = s * 0.13;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(-s * 0.2, eyeY, eyeR, 0, Math.PI * 2);
  ctx.arc(s * 0.2, eyeY, eyeR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0d0d1a';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#0d0d1a';
  ctx.beginPath();
  ctx.arc(-s * 0.17, eyeY, eyeR * 0.5, 0, Math.PI * 2);
  ctx.arc(s * 0.23, eyeY, eyeR * 0.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#0d0d1a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  if (faceType === '67') {
    ctx.arc(0, s * 0.12, s * 0.22, 0.15, Math.PI - 0.15);
  } else if (faceType === 'doge') {
    ctx.arc(0, s * 0.22, s * 0.1, 0, Math.PI * 2);
  } else {
    ctx.arc(0, s * 0.1, s * 0.26, 0.1, Math.PI - 0.1);
  }
  ctx.stroke();

  ctx.lineWidth = 4;
  ctx.beginPath();
  if (faceType === 'troll') {
    ctx.moveTo(-s * 0.32, -s * 0.3);
    ctx.lineTo(-s * 0.08, -s * 0.22);
    ctx.moveTo(s * 0.32, -s * 0.3);
    ctx.lineTo(s * 0.08, -s * 0.22);
  } else {
    ctx.moveTo(-s * 0.3, -s * 0.26);
    ctx.lineTo(-s * 0.1, -s * 0.26);
    ctx.moveTo(s * 0.3, -s * 0.26);
    ctx.lineTo(s * 0.1, -s * 0.26);
  }
  ctx.stroke();

  if (faceType === 'troll') {
    ctx.fillStyle = '#fff';
    for (let i = -2; i <= 2; i++) {
      const tx = i * s * 0.08;
      const ty = s * 0.18;
      ctx.beginPath();
      ctx.moveTo(tx - s * 0.03, ty);
      ctx.lineTo(tx + s * 0.03, ty);
      ctx.lineTo(tx, ty + s * 0.07);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#0d0d1a';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  ctx.restore();
}

// ====== ОТРИСОВКА ======
function draw() {
  ctx.fillStyle = '#0d0d1a';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(0, 229, 255, 0.06)';
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 50) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y < H; y += 50) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

  if (state === STATE.MENU) return;

  for (const p of trail) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife) * 0.7;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (const o of obstacles) {
    ctx.fillStyle = 'rgba(255, 59, 107, 0.25)';
    ctx.strokeStyle = '#ff3b6b';
    ctx.lineWidth = 2;

    if (o.type === 'rect') {
      ctx.beginPath();
      ctx.roundRect(o.x, o.y, o.w, o.h, 8);
      ctx.fill();
      ctx.stroke();
    } else if (o.type === 'circle') {
      const cx = o.x + o.w/2, cy = o.y + o.h/2, r = o.w/2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (o.type === 'spike') {
      ctx.beginPath();
      ctx.moveTo(o.x, o.y + o.h);
      ctx.lineTo(o.x + o.w/2, o.y);
      ctx.lineTo(o.x + o.w, o.y + o.h);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  if (chaser) {
    drawBigFace(chaser.x, chaser.y, chaser.size, chaser.faceType, chaser.color);
  }

  if (player && player.alive) {
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle);
    ctx.fillStyle = LEVELS[currentLevel].faceColor;
    ctx.shadowColor = LEVELS[currentLevel].faceColor;
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-14, -14);
    ctx.lineTo(-7, 0);
    ctx.lineTo(-14, 14);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

// ====== ЦИКЛ ======
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);