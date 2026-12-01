'use strict';

const canvas = document.querySelector('#stage');
const ctx = canvas.getContext('2d');
const { width, floor, moves } = Combat;
const height = canvas.height;
const ui = Object.fromEntries(['solo', 'versus', 'time', 'opponent-type', 'notice', 'debug', 'overlay', 'result', 'replay', 'restart', 'p1-life', 'p2-life']
  .map(id => [id, document.getElementById(id)]));
const bindings = [
  { left: 'KeyA', right: 'KeyD', jump: 'KeyW', down: 'KeyS', light: 'KeyJ', heavy: 'KeyK' },
  { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', down: 'ArrowDown', light: 'KeyN', heavy: 'KeyM' },
];
const palettes = [
  { main: '#83e9dd', edge: '#248f9c' },
  { main: '#f5c882', edge: '#c77949' },
];
const cell = { width: 224, height: 216, x: 112, y: 198 };
const frames = { idle: 0, walk: 1, duck: 2, jab: 3, heavy: 4, hurt: 5 };
const sprites = ['hersam', 'mirkin'].map(name => {
  const image = new Image();
  image.src = 'assets/' + name + '.png';
  return image;
});
const stage = document.createElement('canvas');
stage.width = width;
stage.height = height;
const bg = stage.getContext('2d');
const held = new Set();
const queued = bindings.map(() => []);
let match = Combat.newMatch();
let lastNotice = '';
let previousTime;
let accumulated = 0;

function drawStage() {
  const wall = bg.createLinearGradient(0, 0, 0, floor);
  wall.addColorStop(0, '#17262d');
  wall.addColorStop(.52, '#263a40');
  wall.addColorStop(1, '#3e514f');
  bg.fillStyle = wall;
  bg.fillRect(0, 0, width, floor);

  bg.fillStyle = '#1e3036';
  bg.fillRect(0, 117, width, 13);
  bg.fillRect(0, 347, width, 26);
  for (let x = 88; x < width; x += 156) {
    bg.fillStyle = '#1c2d33';
    bg.fillRect(x, 130, 5, 230);
    bg.fillStyle = '#405751';
    bg.fillRect(x + 5, 130, 2, 230);
    bg.fillRect(x + 13, 142, 45, 3);
  }
  const light = bg.createRadialGradient(width / 2, 317, 48, width / 2, 317, 355);
  light.addColorStop(0, '#8f9d6f34');
  light.addColorStop(1, '#8f9d6f00');
  bg.fillStyle = light;
  bg.fillRect(0, 130, width, 275);
  bg.fillStyle = '#a8ac7844';
  bg.fillRect(0, 372, width, 2);

  const platform = bg.createLinearGradient(0, 374, 0, height);
  platform.addColorStop(0, '#3a4946');
  platform.addColorStop(.4, '#52605a');
  platform.addColorStop(1, '#242f32');
  bg.fillStyle = platform;
  bg.fillRect(0, 374, width, height - 374);
  bg.strokeStyle = '#83908042';
  bg.lineWidth = 1;
  bg.beginPath();
  for (let offset = -8; offset <= 8; offset++) {
    bg.moveTo(width / 2 + offset * 68, 374);
    bg.lineTo(width / 2 + offset * 144, height);
  }
  for (const y of [386, 402, 437, 483, 530]) {
    bg.moveTo(0, y + .5);
    bg.lineTo(width, y + .5);
  }
  bg.stroke();
  bg.fillStyle = '#d4ce8e62';
  bg.fillRect(0, floor + 2, width, 2);
  for (let x = 14; x < width; x += 48) bg.fillRect(x, floor + 10, 18, 2);
  bg.fillStyle = '#d4ce8e72';
  bg.fillRect(width / 2 - 1, floor + 8, 2, 16);
  bg.fillRect(width / 2 - 12, floor + 20, 24, 2);
}

function newRound(mode = match.mode) {
  match = Combat.newMatch(mode);
  clearInput();
  ui.solo.setAttribute('aria-pressed', String(mode === 'solo'));
  ui.versus.setAttribute('aria-pressed', String(mode === 'versus'));
  ui['opponent-type'].textContent = mode === 'solo' ? 'CPU' : 'P2';
  ui.overlay.hidden = true;
  updateDisplay();
  canvas.focus({ preventScroll: true });
}

function direction(keys) {
  return {
    x: Number(held.has(keys.right)) - Number(held.has(keys.left)),
    down: held.has(keys.down),
  };
}

function readInput(keys, index) {
  const changes = queued[index].splice(0);
  return { ...direction(keys), jump: changes.some(change => change.jump), changes };
}

function queueKey(code, pressed) {
  const index = bindings.findIndex(keys => Object.values(keys).includes(code));
  if (index < 0) return;
  const keys = bindings[index];
  queued[index].push({
    ...direction(keys),
    jump: pressed && code === keys.jump,
    light: pressed && code === keys.light,
    heavy: pressed && code === keys.heavy,
  });
}

function polygon(x, y, radius, sides, phase = 0) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const angle = phase + (i / sides) * Math.PI * 2;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawShadow(fighter) {
  ctx.fillStyle = '#101719';
  ctx.globalAlpha = Math.max(.15, .53 - fighter.y / 280);
  ctx.beginPath();
  ctx.ellipse(fighter.x, floor + 5, 55 - fighter.y / 10, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = palettes[fighter.index].main;
  ctx.globalAlpha = .7;
  ctx.fillRect(fighter.x - 11, floor + 12, 22, 2);
  ctx.globalAlpha = 1;
}

function drawFighter(fighter, now) {
  const time = match.frame;
  const attack = fighter.attack;
  const move = attack ? moves[attack.id] : null;
  const ko = fighter.health === 0;
  const visibleAnimation = match.started ? time : now / 16;
  let pose = 'idle';
  let lift = 0;
  let lean = 0;
  let scaleY = 1;
  if (ko || fighter.hurt) pose = 'hurt';
  else if (fighter.guard || fighter.duck) pose = 'duck';
  else if (fighter.y > 0) pose = 'walk';
  else if (fighter.walk) pose = Math.floor(fighter.stride / 22) % 2 ? 'walk' : 'idle';
  else lift = Math.round((1 + Math.sin(visibleAnimation / 9)) * 1.2);

  if (attack) {
    const { age } = attack;
    const startup = age < move.startup;
    const extension = age < move.startup + move.active + 3;
    pose = startup ? 'idle' : extension ? move.pose : 'idle';
    if (attack.id === 'low') {
      pose = startup ? 'duck' : extension ? 'heavy' : 'duck';
      if (!startup && extension) scaleY = .74;
    }
    if (attack.id === 'air' && startup) pose = 'walk';
    lean = startup ? -4 : extension ? 5 : 0;
    lift = 0;
  }

  const image = sprites[fighter.index];
  if (!image.complete || !image.naturalWidth) return;
  ctx.save();
  ctx.translate(Math.round(fighter.x), Math.round(floor - fighter.y - lift));
  ctx.scale(attack?.facing ?? fighter.facing, 1);
  if (ko) {
    ctx.translate(-21, -31);
    ctx.rotate(-1.19);
    scaleY = .78;
  } else if (fighter.y > 0 && !attack) {
    ctx.rotate(fighter.vy > 0 ? -.11 : .08);
    scaleY = .95;
  } else if (fighter.guard && !fighter.duck) {
    scaleY = 1.3;
    lean = -6;
  }
  ctx.scale(1, scaleY);
  const index = frames[pose];
  ctx.drawImage(image, (index % 3) * cell.width, Math.floor(index / 3) * cell.height,
    cell.width, cell.height, -cell.x + lean, -cell.y, cell.width, cell.height);
  ctx.restore();
}

function drawProjectiles() {
  for (const shot of match.projectiles) {
    const { main, edge } = palettes[shot.owner.index];
    const y = floor - shot.y;
    const phase = match.frame * .13;
    ctx.strokeStyle = edge;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(shot.x - 45 * shot.facing, y);
    ctx.lineTo(shot.x, y);
    ctx.stroke();
    ctx.fillStyle = edge;
    ctx.strokeStyle = main;
    ctx.lineWidth = 2;
    polygon(shot.x, y, 17, shot.owner.index ? 8 : 6, phase);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffed';
    polygon(shot.x, y, 7, 6, -phase);
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      const angle = phase + i * (Math.PI * 2 / 3);
      ctx.fillStyle = main;
      ctx.fillRect(shot.x + Math.cos(angle) * 22 - 2, y + Math.sin(angle) * 15 - 2, 4, 4);
    }
  }
}

function drawLowTrail(fighter) {
  if (fighter.attack?.id !== 'low') return;
  const box = Combat.hitbox(fighter, true);
  if (!box) return;
  const { facing } = fighter.attack;
  const near = facing === 1 ? box.left : box.right;
  const far = facing === 1 ? box.right : box.left;
  const y = floor - (box.bottom + box.top) / 2;
  const { main, edge } = palettes[fighter.index];
  ctx.fillStyle = edge;
  ctx.beginPath();
  ctx.moveTo(near, y - 8);
  ctx.lineTo(far - 15 * facing, y - 12);
  ctx.lineTo(far, y);
  ctx.lineTo(far - 30 * facing, y + 10);
  ctx.lineTo(near + 10 * facing, y + 5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = main;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(near + 16 * facing, y - 5);
  ctx.lineTo(far - 15 * facing, y - 8);
  ctx.lineTo(far, y);
  ctx.stroke();
}

function drawEffects() {
  for (const effect of match.effects) {
    const y = floor - effect.y;
    const t = 1 - effect.duration / (effect.blocked ? 16 : 18);
    const radius = 10 + t * 33;
    ctx.globalAlpha = Math.min(1, effect.duration / 8);
    ctx.strokeStyle = effect.blocked ? '#91e3e7' : '#ffb264';
    ctx.lineWidth = 3;
    polygon(effect.x, y, radius, effect.blocked ? 6 : 8, t * .5);
    ctx.stroke();
    ctx.fillStyle = '#fff1c2';
    for (let i = 0; i < 6; i++) {
      const angle = i * Math.PI / 3 + t;
      ctx.fillRect(effect.x + Math.cos(angle) * radius - 2, y + Math.sin(angle) * radius - 2, 4, 4);
    }
  }
  ctx.globalAlpha = 1;
}

function drawBox(box, color) {
  if (!box) return;
  ctx.strokeStyle = color;
  ctx.fillStyle = color + '23';
  ctx.lineWidth = 2;
  const y = floor - box.top;
  const w = box.right - box.left;
  const h = box.top - box.bottom;
  ctx.fillRect(box.left, y, w, h);
  ctx.strokeRect(box.left, y, w, h);
}

function updateDisplay() {
  ui.time.value = String(Math.ceil(match.remaining / 60)).padStart(2, '0');
  match.fighters.forEach((fighter, index) => {
    const meter = ui[index ? 'p2-life' : 'p1-life'];
    meter.style.transform = 'scaleX(' + fighter.health / 100 + ')';
    meter.parentElement.setAttribute('aria-valuenow', fighter.health);
  });
  const loaded = sprites.every(sprite => sprite.complete && sprite.naturalWidth);
  const missing = sprites.some(sprite => sprite.complete && !sprite.naturalWidth);
  const status = missing ? '角色素材加载失败。请保留 assets 文件夹。'
    : !loaded ? '正在载入角色素材…'
    : !match.started ? '按方向键或攻击键开始'
    : match.eventUntil > match.frame && !match.outcome ? match.event : '';
  if (lastNotice !== status) {
    ui.notice.textContent = status;
    lastNotice = status;
  }
  if (match.outcome && ui.overlay.hidden) {
    const { reason, winner } = match.outcome;
    ui.result.textContent = reason + ' · ' + (winner ? winner.name + ' 获胜' : '平局');
    ui.overlay.hidden = false;
    ui.replay.focus({ preventScroll: true });
  }
}

function loop(now) {
  accumulated += Math.min((now - (previousTime ?? now)) / 1000, .075);
  previousTime = now;
  const dt = 1 / 60;
  while (accumulated >= dt) {
    if (!document.hidden && sprites.every(sprite => sprite.complete && sprite.naturalWidth)) {
      Combat.step(match, bindings.map(readInput));
    }
    accumulated -= dt;
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(stage, 0, 0);
  for (const fighter of match.fighters) drawShadow(fighter);
  for (const fighter of [...match.fighters].sort((a, b) => b.y - a.y)) drawFighter(fighter, now);
  for (const fighter of match.fighters) drawLowTrail(fighter);
  drawProjectiles();
  drawEffects();
  if (ui.debug.checked) {
    for (const fighter of match.fighters) {
      drawBox(Combat.hurtbox(fighter), '#70e6af');
      drawBox(Combat.hitbox(fighter, true), '#ff765b');
    }
    for (const shot of match.projectiles) drawBox(Combat.projectileBox(shot), '#ffbc69');
  }
  updateDisplay();
  requestAnimationFrame(loop);
}

const gameKeys = new Set(bindings.flatMap(Object.values));
window.addEventListener('keydown', event => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (gameKeys.has(event.code)) {
    event.preventDefault();
    if (held.has(event.code) || event.repeat) return;
    held.add(event.code);
    queueKey(event.code, true);
  } else if (event.code === 'KeyR' && !event.repeat) {
    event.preventDefault();
    newRound();
  }
});
window.addEventListener('keyup', event => {
  if (held.delete(event.code)) queueKey(event.code, false);
});
function clearInput() {
  held.clear();
  for (const inputs of queued) inputs.length = 0;
  accumulated = 0;
  previousTime = undefined;
}
window.addEventListener('blur', clearInput);
document.addEventListener('visibilitychange', clearInput);
ui.solo.addEventListener('click', () => newRound('solo'));
ui.versus.addEventListener('click', () => newRound('versus'));
ui.restart.addEventListener('click', () => newRound());
ui.replay.addEventListener('click', () => newRound());
drawStage();
requestAnimationFrame(loop);
