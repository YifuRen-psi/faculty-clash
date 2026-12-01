'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const Arcade = require('../arcade.js');

function tick(run, count, input = {}) {
  for (let frame = 0; frame < count; frame++) Arcade.step(run, frame === 0 ? input : { ...input, actions: [] });
}

function encounter(stage = 0, distance = 75) {
  const run = Arcade.newRun();
  run.stage = stage;
  run.player.x = Arcade.waves[stage].start;
  tick(run, 1);
  const enemy = stage === 2 ? run.enemies.find(entry => entry.heavy) : run.enemies[0];
  run.enemies = [enemy];
  enemy.x = run.player.x + distance;
  enemy.y = run.player.y;
  enemy.guard = 200;
  return { run, player: run.player, enemy };
}

test('one attack press lands only the first beat and a late press restarts it', () => {
  const { run, enemy, player } = encounter();
  tick(run, 5, { actions: ['combo'] });
  assert.equal(enemy.health, 46);
  assert.equal(run.effects.some(effect => effect.id === 'combo0'), true);
  tick(run, Arcade.comboWindow);
  assert.equal(enemy.health, 46);
  assert.equal(player.charge, 5.6);
  tick(run, 1, { actions: ['combo'] });
  assert.equal(player.action.index, 0);
});

test('two timely taps continue the combo and an early tap is buffered', () => {
  const { run, enemy, player } = encounter();
  tick(run, 5, { actions: ['combo'] });
  tick(run, 2, { actions: ['combo'] });
  assert.equal(player.action.age, 5);
  tick(run, 10);
  assert.equal(player.action.index, 1);
  tick(run, 6);
  assert.equal(enemy.health, 36);
  assert.equal(run.effects.some(effect => effect.id === 'combo1'), true);
  tick(run, 12);
  assert.equal(player.action, null);
  tick(run, 7, { actions: ['combo'] });
  assert.equal(enemy.health, 19);
  assert.equal(run.effects.some(effect => effect.id === 'combo2'), true);
  assert.equal(player.charge, 24.5);
  tick(run, 19);
  tick(run, 1, { actions: ['combo'] });
  assert.equal(player.action.index, 0);
  const missed = encounter(0, 270);
  tick(missed.run, 45, { actions: ['combo'] });
  assert.equal(missed.player.charge, 0);
});

test('three quick presses queue all three beats without adding a fourth', () => {
  const { run, enemy, player } = encounter();
  tick(run, 1, { actions: ['combo'] });
  tick(run, 1, { actions: ['combo'] });
  tick(run, 1, { actions: ['combo'] });
  assert.equal(player.action.follow, 2);
  tick(run, 1, { actions: ['combo'] });
  assert.equal(player.action.follow, 2);
  tick(run, 60);
  assert.equal(player.action, null);
  assert.equal(enemy.health, 19);
});

test('letting the second-to-third input window expire returns to the first attack', () => {
  const { run, player } = encounter();
  tick(run, 17, { actions: ['combo'] });
  tick(run, 1, { actions: ['combo'] });
  assert.equal(player.action.index, 1);
  tick(run, Arcade.comboWindow + 1);
  tick(run, 1, { actions: ['combo'] });
  assert.equal(player.action.index, 0);
});

test('arcade attacks need lane alignment', () => {
  const { run, enemy } = encounter(0, 75);
  enemy.y = Arcade.lanes.top;
  enemy.stun = 50;
  tick(run, 45, { actions: ['combo'] });
  assert.equal(enemy.health, 54);
});

test('movement keeps the previous simulation position for high refresh rendering', () => {
  const run = Arcade.newRun();
  run.player.x = 500;
  const { x, y } = run.player;
  const camera = run.camera;
  tick(run, 1, { x: 1, y: -1 });
  assert.equal(run.player.previousX, x);
  assert.equal(run.player.previousY, y);
  assert.ok(run.player.x > x && run.player.y < y);
  assert.equal(run.previousCamera, camera);
  assert.ok(run.camera > camera);
});

test('one sole remains planted throughout horizontal, diagonal, depth and reversed steps', () => {
  const run = Arcade.newRun();
  for (const input of [{x:1},{x:-1},{x:1,y:-1},{y:1}]) {
    let lifted = false;
    for (let i=0; i<28; i++) {
      tick(run,1,input);
      const feet = run.player.gait.feet;
      const support = feet.find(f => f.lift === 0 && f.plift === 0 && f.x === f.px && f.y === f.py);
      assert.ok(support, 'support must stay in world coordinates across redraws');
      lifted ||= feet.some(f => f.lift > 6);
    }
    assert.ok(lifted);
  }
});

test('step cadence follows actual travel and both boots settle at a blocked edge', () => {
  const run = Arcade.newRun();
  const p = run.player;
  const landings = [];
  for (let i=0; i<112; i++) {
    tick(run,1,{x:1});
    const foot = p.gait.feet.findIndex(f => f.lift === 0 && f.plift > 0);
    if (foot >= 0) landings.push({frame:i,foot});
  }
  assert.ok(landings.length >= 5);
  for(let i=1; i<landings.length; i++) {
    assert.notEqual(landings[i].foot,landings[i-1].foot);
    assert.ok(landings[i].frame-landings[i-1].frame >= 21 && landings[i].frame-landings[i-1].frame <= 24);
  }
  const wall = Arcade.newRun();
  tick(wall,90,{y:-1});
  assert.equal(wall.player.y,Arcade.lanes.top);
  const coords = wall.player.gait.feet.map(f => [f.x,f.y,f.lift]);
  tick(wall,20,{y:-1});
  assert.deepEqual(wall.player.gait.feet.map(f => [f.x,f.y,f.lift]),coords);
  assert.equal(wall.player.gait.moving,false);
  assert.deepEqual(coords.map(c=>c[2]),[0,0]);
});

test('graphene armor can cancel danger mid-combo with a perfect counter', () => {
  const { run, player, enemy } = encounter(0, 56);
  tick(run, 1, { actions: ['combo'] });
  enemy.strike = 1;
  tick(run, 1, { actions: ['armor'] });
  assert.equal(player.health, 100);
  assert.equal(player.action.id, 'combo');
  assert.equal(enemy.health, 36);
  assert.equal(player.counterReady, false);
  assert.equal(run.cooldowns.armor - run.frame, 480);
  assert.ok(player.charge > 0);
});

test('late armor reduces damage, its counter triggers once and the cooldown blocks recast', () => {
  const { run, player, enemy } = encounter(0, 56);
  tick(run, 24, { actions: ['armor'] });
  enemy.x = player.x + 50;
  enemy.strike = 1;
  tick(run, 1);
  assert.equal(player.health, 97);
  assert.equal(enemy.health, 36);
  const deadline = run.cooldowns.armor;
  tick(run, 35, { actions: ['armor'] });
  enemy.strike = 1;
  enemy.x = player.x + 50;
  tick(run, 1);
  assert.equal(run.cooldowns.armor, deadline);
  assert.equal(player.health, 94);
  assert.equal(enemy.health, 36);
});

test('carbon tether pulls, interrupts the enemy wind-up and deals three hits', () => {
  const { run, player, enemy } = encounter(0, 218);
  enemy.strike = 28;
  tick(run, 8, { actions: ['bind'] });
  assert.equal(enemy.strike, 0);
  assert.ok(enemy.pull);
  tick(run, 15);
  assert.ok(enemy.x - player.x < 95);
  assert.equal(enemy.health, 28);
  assert.equal(run.cooldowns.bind, 422);
});

test('moving behind a telegraphed strike avoids it', () => {
  const { run, player, enemy } = encounter(0, 54);
  enemy.facing = 1;
  enemy.strike = 1;
  tick(run, 1);
  assert.equal(player.health, 100);
  enemy.facing = -1;
  enemy.strike = 1;
  tick(run, 1);
  assert.equal(player.health, 93);
});

test('borophene dash pierces armor and a successful hit allows one free recast', () => {
  const { run, player, enemy } = encounter(2, 100);
  tick(run, 25, { actions: ['blade'] });
  assert.equal(enemy.health, 92);
  assert.ok(run.bladeAgainUntil > run.frame);
  const initialDeadline = run.cooldowns.blade;
  enemy.x = player.x - 88;
  enemy.y = player.y;
  tick(run, 25, { x: -1, actions: ['blade'] });
  assert.equal(enemy.health, 73);
  assert.equal(player.facing, -1);
  assert.equal(run.bladeAgainUntil, 0);
  assert.equal(run.cooldowns.blade, initialDeadline);
  tick(run, 1, { actions: ['blade'] });
  assert.equal(player.action, null);
});

test('missing with the borophene dash keeps the follow-up on cooldown', () => {
  const { run } = encounter(0, 650);
  tick(run, 25, { actions: ['blade'] });
  assert.equal(run.bladeAgainUntil, 0);
  assert.ok(run.cooldowns.blade > run.frame);
});

test('zero-thickness domain requires full charge, hits seven times and enters recovery', () => {
  const { run, player, enemy } = encounter(2, 72);
  player.charge = 99;
  tick(run, 1, { actions: ['ult'] });
  assert.equal(player.action, null);
  player.charge = 100;
  enemy.strike = 2;
  const armorDeadline = run.frame + 450;
  run.cooldowns.armor = armorDeadline;
  tick(run, 1, { actions: ['ult'] });
  assert.equal(player.charge, 0);
  assert.equal(player.action.id, 'ult');
  assert.equal(run.cutIn, null);
  tick(run, 4);
  assert.ok(run.cutIn);
  const freezeFrame = run.frame;
  const enemyStrike = enemy.strike;
  const playerX = player.x;
  tick(run, Arcade.cutInDuration - 1, { x: 1, actions: ['armor'] });
  assert.ok(run.cutIn);
  assert.equal(run.frame, freezeFrame);
  assert.equal(player.x, playerX);
  assert.equal(enemy.strike, enemyStrike);
  assert.equal(player.action.age, 5);
  assert.equal(enemy.health, 116);
  tick(run, 1);
  assert.equal(run.cutIn, null);
  const impacts = new Set();
  let largestStep = 0;
  for (let frame = 0; frame < 100 && player.action; frame++) {
    const x = player.x;
    tick(run, 1);
    largestStep = Math.max(largestStep, Math.abs(player.x - x));
    for (const effect of run.effects) if (effect.id === 'dimension') impacts.add(effect.hit);
  }
  assert.equal(player.action, null);
  assert.deepEqual([...impacts], [0, 1, 2, 3, 4, 5, 6]);
  assert.ok(largestStep > 15 && largestStep < 70);
  assert.equal(player.health, 100);
  assert.equal(enemy.health, 34);
  assert.equal(player.charge, 0);
  assert.equal(player.rebuildUntil - run.frame, 180);
  assert.equal(player.boostUntil - run.frame, 240);
  assert.ok(run.cooldowns.armor < armorDeadline);
  tick(run, 1, { actions: ['armor'] });
  assert.match(run.notice, /材料重构/);
});

test('the arcade stage is completable from a fresh run with movement and skill inputs', () => {
  const run = Arcade.newRun();
  const visited = new Set();
  let ultimateCount = 0;
  for (let step = 0; step < 7000 && !run.outcome; step++) {
    const { player } = run;
    const live = run.enemies.filter(enemy => enemy.health);
    const input = {};
    if (!live.length) {
      if (!run.finishAt) input.x = 1;
    } else {
      visited.add(run.stage);
      const distance = enemy => Math.hypot(enemy.x - player.x, (enemy.y - player.y) * 1.3);
      const enemy = [...live].sort((a, b) => distance(a) - distance(b))[0];
      const dx = enemy.x - player.x;
      const dy = enemy.y - player.y;
      const gap = Math.abs(dx);
      const facingEnemy = Math.sign(dx) === player.facing;
      if (!player.action && player.charge >= 100 && run.stage > 0 && gap < 165 && Math.abs(dy) < 58) {
        input.actions = ['ult'];
        ultimateCount++;
      } else if (!player.action && facingEnemy && gap < 185 && Math.abs(dy) < 51 && run.cooldowns.bind <= run.frame) {
        input.actions = ['bind'];
      } else if (!player.action && facingEnemy && gap < 88 && Math.abs(dy) < 20) {
        input.actions = ['combo'];
      } else if (!player.action) {
        if (gap > 69 || !facingEnemy) input.x = Math.sign(dx);
        if (Math.abs(dy) > 8) input.y = Math.sign(dy);
      }
    }
    Arcade.step(run, input);
  }
  assert.deepEqual([...visited], [0, 1, 2]);
  assert.ok(ultimateCount >= 1);
  assert.equal(run.outcome, '闯关成功');
});
