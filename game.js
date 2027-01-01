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
// gap      — высота проёма (меньше = сложнее)
// speed    — базовая скорость
// spawn    — интервал спавна в секундах (меньше = чаще)
// memes    — emoji-заглушки для препятствий
// labels   — подписи на нижних препятствиях
const LEVELS = [
  {
    name: '67',
    gap: 220,
    speed: 4,
    spawn: 0.9,
    memes: ['6️⃣', '7️⃣', '🤙', '👌'],
    labels: ['шесть-семь', 'база']
  },
  {
    name: 'ДОГГИ',
    gap: 175,
    speed: 5.5,
    spawn: 0.72,
    memes: ['🐶', '🐕', '🦴', '🐾'],
    labels: ['wow', 'such game', 'much dodge', 'very meme']
  },
  {
    name: 'ТРОЛЛФЕЙС',
    gap: 140,
    speed: 7.5,
    spawn: 0.55,
    memes: ['👹', '😈', '🤡', '💀'],
    labels: ['troll', 'u mad?', 'kek', 'rage']
  }
];

// ====== СОСТОЯНИЕ ======
const STATE = { MENU: 0, PLAY: 1, OVER: 2 };
let state = STATE.MENU;
let currentLevel = 0;

let player, obstacles, particles, score, speed, spawnTimer, time;

// ====== ИГРОК ======
function createPlayer() {
  return { x: 80, y: H / 2, r: 18, vy: 0, angle: 0, alive: true };
}

// ====== УПРАВЛЕНИЕ ======
let pressing = false;
function onDown(e) {
  e.preventDefault();
  pressing = true;
  if (state === STATE.OVER) { /* ждём кнопку */ }
}
function onUp(e) { e.preventDefault(); pressing = false; }
canvas.addEventListener('mousedown', onDown);
canvas.addEventListener('mouseup', onUp);
canvas.addEventListener('touchstart', onDown, { passive: false });
canvas.addEventListener('touchend', onUp, { passive: false });

// Кнопки уровней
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
  obstacles = [];
  particles = [];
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

  const accel = pressing ? -1400 : 1200;
  player.vy += accel * dt;
  player.vy = Math.max(-500, Math.min(600, player.vy));
  player.y += player.vy * dt;
  player.angle = Math.atan2(player.vy, 300);

  if (player.y < player.r) { player.y = player.r; player.vy = 0; }
  if (player.y > H - player.r) { player.y = H - player.r; player.vy = 0; }

  // Небольшой рост скорости со временем, но не больше +30%
  speed = cfg.speed * (1 + Math.min(0.3, time * 0.005));

  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawnObstacle(cfg);
    spawnTimer = Math.max(0.35, cfg.spawn - time * 0.002);
  }

  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    o.x -= speed * 60 * dt;
    if (o.x + o.w < -50) { obstacles.splice(i, 1); continue; }
    if (circleRect(player.x, player.y, player.r, o.x, o.y, o.w, o.h)) {
      gameOver();
      return;
    }
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }

  document.getElementById('score').textContent = Math.floor(score);
}

function spawnObstacle(cfg) {
  const gap = cfg.gap;
  const margin = 60;
  const gapY = margin + Math.random() * (H - gap - margin * 2);
  const w = 50;
  const x = W + 50;
  const topMeme = cfg.memes[Math.floor(Math.random() * cfg.memes.length)];
  const bottomLabel = cfg.labels[Math.floor(Math.random() * cfg.labels.length)];

  obstacles.push({ x, y: 0, w, h: gapY, meme: topMeme, label: '' });
  obstacles.push({ x, y: gapY + gap, w, h: H - (gapY + gap), meme: '', label: bottomLabel });
}

// ====== КОЛЛИЗИЯ ======
function circleRect(cx, cy, r, rx, ry, rw, rh) {
  const nx = Math.max(rx, Math.min(cx, rx + rw));
  const ny = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - nx, dy = cy - ny;
  return dx * dx + dy * dy < r * r;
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

  for (const o of obstacles) {
    ctx.fillStyle = 'rgba(255, 59, 107, 0.25)';
    ctx.strokeStyle = '#ff3b6b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(o.x, o.y, o.w, o.h, 8);
    ctx.fill();
    ctx.stroke();

    ctx.font = '32px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (o.meme) ctx.fillText(o.meme, o.x + o.w / 2, Math.min(o.y + o.h / 2, 60));
    if (o.label) {
      ctx.fillStyle = '#ff3b6b';
      ctx.font = 'bold 14px Arial';
      ctx.fillText(o.label, o.x + o.w / 2, o.y + o.h / 2);
    }
  }

  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (player && player.alive) {
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle);
    ctx.fillStyle = '#00e5ff';
    ctx.shadowColor = '#00e5ff';
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(-16, -16);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-16, 16);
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