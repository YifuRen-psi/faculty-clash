'use strict';

const canvas = document.querySelector('#stage');
// At this canvas size, Chrome's software-backed 2D path avoids stalls on the first use of layered effects.
const softwareCanvas = { willReadFrequently: true };
const ctx = canvas.getContext('2d', { ...softwareCanvas, alpha: false });
const { width, floor, moves } = Combat;
const height = canvas.height;
const ui = Object.fromEntries(['arcade', 'solo', 'versus', 'time', 'opponent-type', 'notice', 'debug', 'overlay', 'result', 'replay', 'restart', 'p1-life', 'p2-life',
  'game', 'arcade-title', 'arcade-select', 'choose-fighter', 'select-hersam', 'back-menu', 'start-arcade', 'exit-arcade',
  'arcade-health', 'arcade-health-value', 'arcade-charge', 'arcade-charge-value', 'arcade-wave', 'arcade-zone',
  'arcade-portrait', 'arcade-combo', 'arcade-combo-text']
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
function loadSprite(name, extension = 'png') {
  const image = new Image();
  image.src = 'assets/' + name + '.' + extension;
  return image;
}
const sprites = ['hersam', 'mirkin'].map(name => loadSprite(name));
const hersam = {
  base: sprites[0],
  normals: loadSprite('hersam-normals'),
  defense: loadSprite('hersam-defense'),
  specials: loadSprite('hersam-specials'),
};
const arcadeHersam = {
  ...hersam,
  walk: loadSprite('hersam-walk'),
  contact: loadSprite('hersam-contact'),
  awakening: loadSprite('hersam-awakening'),
};
const materialArt = loadSprite('hersam-materials', 'webp');
const impactArt = loadSprite('hersam-impact', 'webp');
const allSprites = [...Object.values(hersam), sprites[1]];
const arcadeSprites = [...Object.values(arcadeHersam), materialArt, impactArt, ui['arcade-portrait']];
const arcadeView = createArcadeView(ctx, arcadeHersam, frames, materialArt, impactArt, ui['arcade-portrait'], softwareCanvas);
const arcadeActions = [];
const arcadeAttackKeys = Object.fromEntries([
  ['KeyJ', 'combo'],
  ...Object.entries(Arcade.skills).map(([id, skill]) => ['Key' + skill.key, id]),
]);
const arcadeMoveKeys = new Set(['KeyA', 'KeyD', 'KeyW', 'KeyS', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);
const skillSlots = Object.entries(Arcade.skills).map(([id, skill]) => {
  const slot = document.getElementById('slot-' + id);
  return { id, skill, slot, output: slot.querySelector('output') };
});
const hersamAttacks = {
  light:   [['normals', 0], ['base', frames.jab],   ['normals', 1]],
  heavy:   [['normals', 2], ['base', frames.heavy], ['normals', 3]],
  follow:  [['normals', 2], ['base', frames.heavy], ['normals', 3]],
  sweep:   [['base', frames.duck], ['normals', 4],  ['normals', 5]],
  airKick: [['defense', 4], ['defense', 5],         ['defense', 4]],
  special: [['specials', 0], ['specials', 1],       ['specials', 0]],
  brace:   [['specials', 2], ['specials', 3],       ['defense', 0]],
  rush:    [['specials', 4], ['specials', 5],       ['specials', 4]],
};
const stage = document.createElement('canvas');
stage.width = width;
stage.height = height;
const bg = stage.getContext('2d', softwareCanvas);
const held = new Set();
const queued = bindings.map(() => []);
let match = Combat.newMatch();
let run = Arcade.newRun();
let mode = 'arcade';
let screen = 'title';
let lastNotice = '';
let paintedRun;
let paintedArcadeFrame = -1;
let paintedSpriteMessage = '';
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

function syncScreen(nextMode, nextScreen) {
  mode = nextMode;
  screen = nextScreen;
  ui.game.dataset.mode = mode === 'arcade' ? 'arcade' : 'duel';
  ui.game.dataset.screen = screen;
  ui['arcade-title'].hidden = mode !== 'arcade' || screen !== 'title';
  ui['arcade-select'].hidden = mode !== 'arcade' || screen !== 'select';
  ui['arcade-combo'].hidden = true;
  for (const type of ['arcade', 'solo', 'versus']) ui[type].setAttribute('aria-pressed', String(type === mode));
  clearInput();
  ui.overlay.hidden = true;
  updateDisplay();
}

function openArcade(nextScreen) {
  if (nextScreen !== 'select') run = Arcade.newRun();
  syncScreen('arcade', nextScreen);
  const focus = nextScreen === 'title' ? ui['choose-fighter'] : nextScreen === 'select' ? ui['select-hersam'] : canvas;
  focus.focus({ preventScroll: true });
}

function newRound(nextMode = mode) {
  if (nextMode === 'arcade') {
    openArcade('play');
    return;
  }
  match = Combat.newMatch(nextMode);
  ui['opponent-type'].textContent = nextMode === 'solo' ? 'CPU' : 'P2';
  syncScreen(nextMode, 'play');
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

function readArcadeInput() {
  const pressing = (letter, arrow) => Number(held.has(letter) || held.has(arrow));
  return {
    x: pressing('KeyD', 'ArrowRight') - pressing('KeyA', 'ArrowLeft'),
    y: pressing('KeyS', 'ArrowDown') - pressing('KeyW', 'ArrowUp'),
    actions: arcadeActions.splice(0),
  };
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

function hersamFrame(fighter, restingPose) {
  const { attack, guard, duck, intent, facing } = fighter;
  if (fighter.health === 0 || fighter.hurt) return ['base', frames.hurt];
  if (attack) {
    const move = moves[attack.id];
    const poses = hersamAttacks[attack.id];
    const end = move.startup + move.active;
    if (attack.age < move.startup) return poses[0];
    if (attack.age < end + (attack.id === 'special' ? 5 : 0)) return poses[1];
    if (attack.age < end + Math.ceil(move.recovery * .7) || fighter.y > 0) return poses[2];
    return ['base', attack.id === 'sweep' ? frames.duck : frames.idle];
  }
  if (guard || (fighter.y === 0 && intent.x === -facing)) {
    const brace = guard && fighter.guardTotal - guard < 7 ? 1 : 0;
    return ['defense', (duck ? 2 : 0) + brace];
  }
  if (fighter.y > 0) return ['defense', 4];
  if (fighter.landing && !fighter.walk) return ['base', frames.duck];
  return ['base', frames[restingPose]];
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

  if (attack && fighter.index) {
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

  const [sheet, index] = fighter.index ? ['base', frames[pose]] : hersamFrame(fighter, pose);
  const image = fighter.index ? sprites[1] : hersam[sheet];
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
  } else if (fighter.index && fighter.guard && !fighter.duck) {
    scaleY = 1.3;
    lean = -6;
  }
  ctx.scale(1, scaleY);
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
  if (fighter.attack?.id !== 'low' && fighter.attack?.id !== 'sweep') return;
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

function drawSpecialMarker(fighter) {
  const id = fighter.attack?.id;
  if (id !== 'brace' && id !== 'rush') return;
  const box = Combat.hitbox(fighter, true);
  if (!box) return;
  const { facing } = fighter.attack;
  const x = fighter.x + 30 * facing;
  const y = floor - (id === 'brace' ? box.bottom : (box.bottom + box.top) / 2);
  const endX = id === 'brace' ? x + 19 * facing : x + 46 * facing;
  const endY = id === 'brace' ? floor - box.top : y;
  const angle = Math.atan2(endY - y, endX - x);
  ctx.strokeStyle = palettes[fighter.index].main;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(endX, endY);
  for (const offset of [-.5, .5]) {
    ctx.moveTo(endX - Math.cos(angle + offset) * 13, endY - Math.sin(angle + offset) * 13);
    ctx.lineTo(endX, endY);
  }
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

function spriteMessage() {
  const images = mode === 'arcade' ? arcadeSprites : allSprites;
  if (images.some(sprite => sprite.complete && !sprite.naturalWidth)) return '角色素材加载失败。请保留 assets 文件夹。';
  return images.every(sprite => sprite.complete && sprite.naturalWidth) ? '' : '正在载入角色素材…';
}

function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}

function showNotice(text) {
  if (lastNotice === text) return;
  ui.notice.textContent = text;
  lastNotice = text;
}

function showOutcome(text) {
  if (!ui.overlay.hidden) return;
  ui.result.textContent = text;
  ui.replay.textContent = mode === 'arcade' ? '再闯一次' : '再打一局';
  ui.overlay.hidden = false;
  ui.replay.focus({ preventScroll: true });
}

function updateArcadeSkill({ id, skill, slot, output }) {
  const { frame, player } = run;
  const remaining = (run.cooldowns[id] ?? frame) - frame;
  const recast = id === 'blade' && run.bladeAgainUntil > frame;
  const armorLock = id === 'armor' && player.rebuildUntil > frame;
  const armorBusy = id === 'armor' && player.action?.id === 'ult';
  let ready = remaining <= 0;
  let progress = ready ? 1 : 1 - remaining / (run.cooldowns[id] - run.cooldownStart[id]);
  const seconds = frames => (Math.ceil(frames / 6) / 10).toFixed(1) + ' 秒';
  let text = ready ? '可用' : seconds(remaining);
  if (id === 'ult') {
    ready = player.charge >= 100;
    progress = player.charge / 100;
    text = ready ? '可释放' : Math.floor(player.charge) + '%';
  } else if (recast) {
    ready = true;
    progress = 1;
    text = '再按一次';
  } else if (armorBusy || armorLock) {
    ready = false;
    if (armorBusy) {
      progress = 0;
      text = '禁用';
    } else if (player.rebuildUntil - frame >= remaining) {
      progress = 1 - (player.rebuildUntil - frame) / 180;
      text = seconds(player.rebuildUntil - frame);
    }
  }
  const percentage = (Math.max(0, Math.min(1, progress)) * 100).toFixed(2) + '%';
  if (slot.style.getPropertyValue('--progress') !== percentage) slot.style.setProperty('--progress', percentage);
  if (slot.dataset.ready !== String(ready)) slot.dataset.ready = String(ready);
  if (slot.dataset.recast !== String(recast)) slot.dataset.recast = String(recast);
  const label = skill.name + ' · ' + skill.key + ' · ' + text;
  if (slot.title !== label) slot.title = label;
  setText(output, text);
}

function updateArcadeCombo() {
  const prompt = ui['arcade-combo'];
  const next = run.comboNext;
  const remaining = run.comboUntil - run.frame;
  prompt.hidden = !next || remaining < 0 || !!run.cutIn || !!run.outcome;
  if (!prompt.hidden) {
    const buffered = run.player.action?.follow;
    setText(ui['arcade-combo-text'], buffered ? '已接至第 ' + (next + buffered) + ' 段' : '再按 J · 第 ' + (next + 1) + ' 段');
    prompt.style.setProperty('--combo-progress', remaining / Arcade.comboWindow);
  }
}

function updateArcadeDisplay() {
  if (screen !== 'play') return;
  const loading = spriteMessage();
  if (paintedRun === run && paintedArcadeFrame === run.frame && paintedSpriteMessage === loading) return;
  paintedRun = run;
  paintedArcadeFrame = run.frame;
  paintedSpriteMessage = loading;
  const { health, charge, boostUntil } = run.player;
  for (const [key, value, label] of [['health', health, health + ' HP'], ['charge', charge, Math.floor(charge) + '%']]) {
    const meter = ui['arcade-' + key];
    meter.firstElementChild.style.transform = 'scaleX(' + value / 100 + ')';
    if (meter.getAttribute('aria-valuenow') !== String(Math.floor(value))) meter.setAttribute('aria-valuenow', Math.floor(value));
    setText(ui['arcade-' + key + '-value'], label);
  }
  setText(ui['arcade-wave'], '第 ' + (run.stage + 1) + ' / ' + Arcade.waves.length + ' 波');
  setText(ui['arcade-zone'], Arcade.waves[run.stage].name);
  for (const entry of skillSlots) updateArcadeSkill(entry);
  updateArcadeCombo();
  const goal = run.finishAt ? '巡逻机全部清除'
    : run.phase === 'advance' ? '向右前进，进入下一处实验区'
    : '剩余巡逻机 ' + run.enemies.filter(enemy => enemy.health).length + ' 台';
  const status = loading || (run.noticeUntil > run.frame ? run.notice : goal);
  showNotice(status + (boostUntil > run.frame && !status.includes('神经形态超频') ? ' · 超频中' : ''));
  if (run.outcome) showOutcome(run.outcome);
}

function updateDisplay() {
  if (mode === 'arcade') {
    updateArcadeDisplay();
    return;
  }
  ui.time.value = String(Math.ceil(match.remaining / 60)).padStart(2, '0');
  match.fighters.forEach((fighter, index) => {
    const meter = ui[index ? 'p2-life' : 'p1-life'];
    meter.style.transform = 'scaleX(' + fighter.health / 100 + ')';
    meter.parentElement.setAttribute('aria-valuenow', fighter.health);
  });
  showNotice(spriteMessage() || (!match.started ? '按方向键或攻击键开始'
    : match.eventUntil > match.frame && !match.outcome ? match.event : ''));
  if (match.outcome) {
    const { reason, winner } = match.outcome;
    showOutcome(reason + ' · ' + (winner ? winner.name + ' 获胜' : '平局'));
  }
}

function drawDuel(now) {
  ctx.drawImage(stage, 0, 0);
  for (const fighter of match.fighters) drawShadow(fighter);
  for (const fighter of [...match.fighters].sort((a, b) => b.y - a.y)) drawFighter(fighter, now);
  for (const fighter of match.fighters) {
    drawLowTrail(fighter);
    drawSpecialMarker(fighter);
  }
  drawProjectiles();
  drawEffects();
  if (ui.debug.checked) {
    for (const fighter of match.fighters) {
      drawBox(Combat.hurtbox(fighter), '#70e6af');
      drawBox(Combat.hitbox(fighter, true), '#ff765b');
    }
    for (const shot of match.projectiles) drawBox(Combat.projectileBox(shot), '#ffbc69');
  }
}

function loop(now) {
  accumulated += Math.min((now - (previousTime ?? now)) / 1000, .075);
  previousTime = now;
  const dt = 1 / 60;
  while (accumulated >= dt) {
    if (screen === 'play' && !document.hidden && !spriteMessage()) {
      if (mode === 'arcade') Arcade.step(run, readArcadeInput());
      else Combat.step(match, bindings.map(readInput));
    }
    accumulated -= dt;
  }
  ctx.imageSmoothingEnabled = false;
  const fraction = accumulated / dt;
  if (mode === 'arcade') arcadeView.draw(run, fraction);
  else drawDuel(now);
  updateDisplay();
  requestAnimationFrame(loop);
}

const gameKeys = new Set(bindings.flatMap(Object.values));
window.addEventListener('keydown', event => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (screen !== 'play') return;
  if (mode === 'arcade' && (arcadeMoveKeys.has(event.code) || arcadeAttackKeys[event.code])) {
    event.preventDefault();
    if (held.has(event.code) || event.repeat) return;
    held.add(event.code);
    if (arcadeAttackKeys[event.code]) arcadeActions.push(arcadeAttackKeys[event.code]);
    return;
  }
  if (mode !== 'arcade' && gameKeys.has(event.code)) {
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
  if (held.delete(event.code) && mode !== 'arcade') queueKey(event.code, false);
});
function clearInput() {
  held.clear();
  arcadeActions.length = 0;
  for (const inputs of queued) inputs.length = 0;
  accumulated = 0;
  previousTime = undefined;
}
window.addEventListener('blur', clearInput);
document.addEventListener('visibilitychange', clearInput);
ui.arcade.addEventListener('click', () => openArcade('title'));
ui['choose-fighter'].addEventListener('click', () => openArcade('select'));
ui['select-hersam'].addEventListener('click', () => ui['start-arcade'].focus());
ui['start-arcade'].addEventListener('click', () => openArcade('play'));
ui['back-menu'].addEventListener('click', () => openArcade('title'));
ui['exit-arcade'].addEventListener('click', () => openArcade('title'));
ui.solo.addEventListener('click', () => newRound('solo'));
ui.versus.addEventListener('click', () => newRound('versus'));
ui.restart.addEventListener('click', () => newRound());
ui.replay.addEventListener('click', () => newRound());
drawStage();
requestAnimationFrame(loop);
