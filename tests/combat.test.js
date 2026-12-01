'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const Combat = require('../combat.js');

function duel(gap = 62, facing = 1) {
  const match = Combat.newMatch('versus');
  const [hersam, mirkin] = match.fighters;
  hersam.x = 450;
  mirkin.x = hersam.x + gap * facing;
  hersam.facing = facing;
  mirkin.facing = -facing;
  return { match, hersam, mirkin };
}

function tick(match, p1 = {}, p2 = {}, count = 1) {
  for (let i = 0; i < count; i++) Combat.step(match, [p1, p2]);
}

function quarterCircle(match, direction, button) {
  tick(match, { down: true });
  tick(match, { down: true, x: direction });
  tick(match, { x: direction, [button]: true });
}

test('Hersam jab has startup, a single contact and recovery', () => {
  const { match, hersam, mirkin } = duel();
  tick(match, { light: true });
  assert.equal(Combat.hitbox(hersam), null);
  tick(match, {}, {}, 4);
  assert.equal(mirkin.health, 93);
  assert.equal(hersam.attack.contact, 'hit');
  assert.equal(Combat.hitbox(hersam), null);
  assert.ok(Combat.hitbox(hersam, true));
  tick(match, {}, {}, 26);
  assert.equal(hersam.attack, null);
  assert.equal(mirkin.health, 93);
});

test('Hersam gives up the follow-up when the initial jab misses', () => {
  const { match, hersam, mirkin } = duel(190);
  tick(match, { light: true });
  tick(match, {}, {}, 5);
  tick(match, { heavy: true });
  assert.equal(hersam.attack.id, 'light');
  tick(match, {}, {}, 32);
  assert.equal(mirkin.health, 100);
});

test('Hersam gives up the follow-up when the initial jab is blocked', () => {
  const { match, hersam, mirkin } = duel();
  tick(match, { light: true }, { x: 1 });
  tick(match, {}, { x: 1 }, 4);
  assert.equal(hersam.attack.contact, 'block');
  tick(match, { heavy: true }, { x: 1 });
  tick(match, {}, { x: 1 }, 5);
  assert.equal(hersam.attack.id, 'light');
  assert.equal(mirkin.health, 100);
});

test('Hersam confirms jab into palm and palm into projectile', () => {
  const { match, hersam, mirkin } = duel();
  tick(match, { light: true });
  tick(match, {}, {}, 4);
  tick(match, { heavy: true });
  tick(match, {}, {}, 12);
  assert.equal(hersam.attack.id, 'follow');
  assert.equal(mirkin.health, 82);
  assert.equal(match.event, '2 连击');
  quarterCircle(match, 1, 'light');
  tick(match, {}, {}, 27);
  assert.equal(mirkin.health, 69);
  assert.equal(mirkin.combo, 3);
  assert.equal(match.event, '3 连击');
});

test('Hersam can confirm a standalone heavy strike into projectile', () => {
  const { match, mirkin } = duel();
  tick(match, { heavy: true });
  tick(match, {}, {}, 12);
  quarterCircle(match, 1, 'light');
  tick(match, {}, {}, 27);
  assert.equal(mirkin.health, 72);
  assert.equal(mirkin.combo, 2);
});

test('Hersam sweep beats standing guard and loses to crouching guard', () => {
  for (const down of [false, true]) {
    const { match, hersam, mirkin } = duel();
    tick(match, { down: true, heavy: true }, { x: 1, down });
    tick(match, {}, { x: 1, down }, 9);
    assert.equal(hersam.attack.id, 'sweep');
    assert.equal(hersam.attack.contact, down ? 'block' : 'hit');
    assert.equal(mirkin.health, down ? 100 : 88);
  }
});

test('Hersam air kick beats crouching guard and loses to standing guard', () => {
  for (const down of [false, true]) {
    const { match, hersam, mirkin } = duel();
    hersam.y = 68;
    tick(match, { heavy: true }, { x: 1, down });
    tick(match, {}, { x: 1, down }, 6);
    assert.equal(hersam.attack.id, 'airKick');
    assert.equal(hersam.attack.contact, down ? 'hit' : 'block');
    assert.equal(mirkin.health, down ? 90 : 100);
  }
});

test('Hersam can intercept a jump with a grounded rising brace', () => {
  const { match, hersam, mirkin } = duel();
  mirkin.y = 100;
  tick(match, { down: true, light: true });
  tick(match, {}, {}, 7);
  assert.equal(hersam.attack.id, 'brace');
  assert.equal(hersam.y, 0);
  assert.equal(mirkin.health, 86);
});

test('Hersam accepts the alternate brace input with a neutral key release', () => {
  const { match, hersam } = duel(180);
  tick(match, { x: 1 });
  tick(match);
  tick(match, { down: true });
  tick(match, { down: true, x: 1, light: true });
  assert.equal(hersam.attack.id, 'brace');
});

test('Hersam projectile and shoulder lunge mirror when facing left', () => {
  for (const facing of [1, -1]) {
    const projectile = duel(145, facing);
    quarterCircle(projectile.match, facing, 'light');
    tick(projectile.match, {}, {}, 37);
    assert.equal(projectile.mirkin.health, 87);
    const lunge = duel(132, facing);
    const initialX = lunge.hersam.x;
    quarterCircle(lunge.match, -facing, 'heavy');
    tick(lunge.match, {}, {}, 20);
    assert.equal(lunge.hersam.attack.id, 'rush');
    assert.ok((lunge.hersam.x - initialX) * facing > 15);
    assert.equal(lunge.mirkin.health, 84);
  }
});

test('Mirkin keeps the original crouching heavy and projectile commands', () => {
  const { match, hersam, mirkin } = duel();
  tick(match, {}, { down: true, heavy: true });
  tick(match, {}, {}, 9);
  assert.equal(mirkin.attack.id, 'low');
  assert.equal(hersam.health, 88);
  tick(match, {}, {}, 49);
  tick(match, {}, { down: true });
  tick(match, {}, { down: true, x: -1 });
  tick(match, {}, { x: -1, light: true });
  assert.equal(mirkin.attack.id, 'special');
});
