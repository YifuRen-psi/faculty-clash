'use strict';

const Combat = (() => {
  const width = 960;
  const floor = 436;
  const roundLength = 60 * 60;
  const edge = 45;
  const moves = {
    light:   { startup: 5,  active: 4, recovery: 12, range: 79,  top: 139, bottom: 106, damage: 7,  stun: 14, block: 9,  push: 12, pose: 'jab', level: 'mid' },
    heavy:   { startup: 13, active: 5, recovery: 24, range: 105, top: 145, bottom: 92,  damage: 15, stun: 23, block: 14, push: 27, pose: 'heavy', level: 'mid' },
    low:     { startup: 10, active: 5, recovery: 23, range: 94,  top: 60,  bottom: 34,  damage: 12, stun: 19, block: 12, push: 20, pose: 'low', level: 'low' },
    air:     { startup: 7,  active: 8, recovery: 15, range: 88,  top: 126, bottom: 63,  damage: 10, stun: 17, block: 10, push: 17, pose: 'heavy', level: 'high' },
    special: { startup: 16, active: 1, recovery: 25, damage: 13, stun: 20, block: 13, push: 23, pose: 'heavy', level: 'mid' },
    sweep:   { startup: 10, active: 5, recovery: 23, range: 103, top: 45,  bottom: 16,  damage: 12, stun: 19, block: 12, push: 20, level: 'low',  label: '低段扫击' },
    airKick: { startup: 7,  active: 8, recovery: 15, range: 89,  top: 69,  bottom: 10,  damage: 10, stun: 17, block: 10, push: 17, level: 'high' },
    brace:   { startup: 8,  active: 5, recovery: 26, range: 59,  top: 202, bottom: 127, damage: 14, stun: 22, block: 11, push: 18, level: 'mid',  label: '升架' },
    rush:    { startup: 15, active: 6, recovery: 25, range: 83,  top: 126, bottom: 64,  damage: 16, stun: 23, block: 13, push: 29, level: 'mid',  label: '肩甲突进', advance: 6.5 },
    follow:  { startup: 8,  active: 4, recovery: 21, range: 100, top: 140, bottom: 92,  damage: 11, stun: 21, block: 12, push: 23, level: 'mid' },
  };
  const names = ['Mark Hersam', 'Chad Mirkin'];
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

  function newFighter(index) {
    return {
      index, name: names[index], x: index ? 645 : 315, y: 0, vx: 0, vy: 0,
      facing: index ? -1 : 1, health: 100, attack: null, hurt: 0, guard: 0, duck: false,
      walk: 0, stride: 0, motion: [], lastDirection: 0, buffer: null, intent: {}, combo: 0, guardTotal: 0, landing: 0,
    };
  }

  function newMatch(mode = 'solo') {
    return {
      mode, fighters: [newFighter(0), newFighter(1)], projectiles: [], frame: 0, remaining: roundLength,
      freeze: 0, effects: [], event: '', eventUntil: 0, started: false, outcome: null,
      cpu: { direction: 0, down: false, next: 0, seed: 73 },
    };
  }

  function announce(match, message) {
    match.event = message;
    match.eventUntil = match.frame + 80;
  }

  function recordInput(match, fighter, intent) {
    const horizontal = (intent.x || 0) * fighter.facing;
    const direction = intent.down ? 2 + horizontal : horizontal > 0 ? 6 : horizontal < 0 ? 4 : 5;
    if (direction !== fighter.lastDirection) {
      fighter.lastDirection = direction;
      fighter.motion.push({ direction, frame: match.frame });
    }
    fighter.motion = fighter.motion.filter(entry => match.frame - entry.frame <= (fighter.index === 0 ? 28 : 20));
    if (intent.light || intent.heavy || intent.special) {
      const motion = fighter.index === 0 ? fighter.motion.filter(entry => entry.direction !== 5) : fighter.motion;
      const sequence = motion.slice(-3).map(entry => entry.direction).join('');
      let key = intent.heavy ? 'heavy' : 'light';
      let command = false;
      if (intent.special || (intent.light && direction === 6 && sequence === '236' && fighter.y === 0)) {
        key = 'special';
        command = true;
      } else if (fighter.index === 0 && fighter.y === 0) {
        if (intent.heavy && direction === 4 && sequence === '214') {
          key = 'rush';
          command = true;
        } else if (intent.light && ((direction === 3 && sequence === '623') || direction === 2)) {
          key = 'brace';
          command = sequence === '623';
        }
      }
      fighter.buffer = { key, down: !!intent.down, until: match.frame + (fighter.index === 0 ? 10 : 7) };
      if (command) fighter.motion.length = 0;
    }
  }

  function sample(match, fighter, intent) {
    fighter.intent = intent;
    if (intent.changes) {
      for (const change of intent.changes) recordInput(match, fighter, change);
      recordInput(match, fighter, { x: intent.x, down: intent.down });
    } else recordInput(match, fighter, intent);
    if (fighter.buffer && match.frame > fighter.buffer.until) fighter.buffer = null;
  }

  function cpuInput(match, fighter, opponent) {
    const brain = match.cpu;
    const intent = { x: brain.direction, down: brain.down };
    if (match.frame < brain.next) return intent;
    brain.seed = (brain.seed * 48271) % 2147483647;
    const choice = brain.seed / 2147483647;
    const gap = Math.abs(fighter.x - opponent.x);
    brain.next = match.frame + 13 + Math.floor(choice * 13);
    intent.x = 0;
    intent.down = false;
    if (opponent.attack && gap < 145 && choice < .55 && fighter.y === 0) {
      intent.x = -fighter.facing;
      intent.down = moves[opponent.attack.id].level === 'low';
    } else if (gap > 150) {
      if (choice < .26 && !match.projectiles.some(shot => shot.owner === fighter)) intent.special = true;
      else {
        intent.x = fighter.facing;
        intent.jump = choice > .88;
      }
    } else if (gap > 90 && choice < .7) {
      intent.x = fighter.facing;
    } else if (choice < .45) {
      intent.light = true;
    } else if (choice < .9) {
      intent.heavy = true;
      intent.down = choice > .73;
    } else intent.x = -fighter.facing;
    brain.direction = intent.x;
    brain.down = intent.down;
    return intent;
  }

  function startAttack(fighter, projectiles, follow = false) {
    const { key, down } = fighter.buffer;
    const air = fighter.y > 0;
    if (key === 'special' && air) return;
    if (air && fighter.airAttacked) return;
    fighter.buffer = null;
    if (key === 'special' && projectiles.some(shot => shot.owner === fighter)) return;
    let id = key;
    if (air) id = fighter.index === 0 ? 'airKick' : 'air';
    else if (follow && key === 'heavy') id = 'follow';
    else if (key === 'heavy' && down) id = fighter.index === 0 ? 'sweep' : 'low';
    fighter.attack = { id, age: follow && id === 'special' ? 4 : 0, facing: fighter.facing, spent: false };
    if (air) fighter.airAttacked = true;
    fighter.duck = moves[id].level === 'low';
  }

  function mayFollow(fighter) {
    const attack = fighter.attack;
    const buffered = fighter.buffer;
    if (fighter.index !== 0 || !attack || attack.contact !== 'hit' || !buffered) return false;
    const move = moves[attack.id];
    if (attack.age > move.startup + move.active + 3) return false;
    if (attack.id === 'light') return buffered.key === 'heavy' && !buffered.down;
    return (attack.id === 'heavy' || attack.id === 'follow') && buffered.key === 'special';
  }

  function advanceFighter(fighter, match) {
    if (fighter.hurt) fighter.hurt--;
    if (fighter.guard) fighter.guard--;
    if (fighter.landing) fighter.landing--;
    const { intent } = fighter;
    const grounded = fighter.y === 0;
    if (mayFollow(fighter)) startAttack(fighter, match.projectiles, true);
    if (!fighter.attack && !fighter.hurt && !fighter.guard) {
      fighter.duck = grounded && !!intent.down;
      if (fighter.buffer) startAttack(fighter, match.projectiles);
      if (!fighter.attack && grounded && intent.jump && !fighter.duck) {
        fighter.vy = 11.9;
        fighter.vx = (intent.x || 0) * 4;
        fighter.airAttacked = false;
      } else if (grounded) {
        const x = intent.x || 0;
        fighter.vx = fighter.attack || fighter.duck ? 0 : x * (x === fighter.facing ? 3.45 : 2.65);
      }
    }
    fighter.walk = grounded && !fighter.attack && !fighter.hurt && !fighter.guard ? Math.abs(fighter.vx) : 0;
    if (fighter.walk) fighter.stride += fighter.walk;
    fighter.x = clamp(fighter.x + fighter.vx, edge, width - edge);
    if (fighter.hurt || fighter.guard) fighter.vx *= .78;
    if (!grounded || fighter.vy > 0) {
      fighter.y = Math.max(0, fighter.y + fighter.vy);
      fighter.vy -= .53;
      if (fighter.y === 0) {
        fighter.vx = fighter.vy = 0;
        fighter.landing = 4;
        if (fighter.attack && moves[fighter.attack.id].level === 'high') fighter.attack = null;
      }
    }
    if (!fighter.attack) return;
    const attack = fighter.attack;
    const move = moves[attack.id];
    attack.age++;
    if (move.advance && attack.age >= move.startup - 3 && attack.age < move.startup + move.active) {
      fighter.x = clamp(fighter.x + move.advance * attack.facing, edge, width - edge);
    }
    if (attack.age === move.startup && (move.label || attack.id === 'low')) {
      announce(match, move.label || '低段重击');
    }
    if (attack.id === 'special' && attack.age === move.startup) {
      match.projectiles.push({
        owner: fighter, facing: attack.facing,
        x: fighter.x + (fighter.index ? 45 : 67) * attack.facing, y: fighter.index ? 106 : 117,
        speed: fighter.index ? 6.4 : 8.1, life: fighter.index ? 110 : 94,
      });
      announce(match, fighter.index ? '纳米脉冲' : '晶格冲击');
    }
    if (attack.age >= move.startup + move.active + move.recovery) fighter.attack = null;
  }

  function separate(a, b) {
    if (Math.abs(a.y - b.y) >= 96) return;
    const [left, right] = a.x <= b.x ? [a, b] : [b, a];
    const overlap = 58 - (right.x - left.x);
    if (overlap <= 0) return;
    const leftRoom = left.x - edge;
    const rightRoom = width - edge - right.x;
    const leftShift = clamp(overlap / 2, Math.max(0, overlap - rightRoom), leftRoom);
    left.x -= leftShift;
    right.x += overlap - leftShift;
  }

  function hurtbox(fighter) {
    return { left: fighter.x - 25, right: fighter.x + 25, bottom: fighter.y + 7, top: fighter.y + (fighter.duck ? 107 : 164) };
  }

  function hitbox(fighter, showSpent = false) {
    const attack = fighter.attack;
    if (!attack || (!showSpent && attack.spent) || attack.id === 'special') return null;
    const move = moves[attack.id];
    if (attack.age < move.startup || attack.age >= move.startup + move.active) return null;
    const near = fighter.x + 22 * attack.facing;
    const far = fighter.x + move.range * attack.facing;
    return {
      left: Math.min(near, far), right: Math.max(near, far),
      bottom: fighter.y + move.bottom, top: fighter.y + move.top,
    };
  }

  function projectileBox(shot) {
    return { left: shot.x - 22, right: shot.x + 22, bottom: shot.y - 16, top: shot.y + 16 };
  }

  function overlaps(a, b) {
    return a.left < b.right && a.right > b.left && a.bottom < b.top && a.top > b.bottom;
  }

  function impact(match, target, move, direction, at) {
    const holdingBack = target.intent.x === direction;
    const correctHeight = move.level === 'low' ? target.intent.down : move.level !== 'high' || !target.intent.down;
    const blocked = !target.attack && !target.hurt && target.y === 0 && holdingBack && correctHeight;
    target.combo = blocked ? 0 : target.hurt ? target.combo + 1 : 1;
    target.attack = null;
    const chip = move === moves.special ? Math.min(2, Math.max(0, target.health - 1)) : 0;
    target.health = Math.max(0, target.health - (blocked ? chip : move.damage));
    target.hurt = blocked ? 0 : move.stun;
    target.guard = blocked ? move.block : 0;
    target.guardTotal = target.guard;
    target.duck = target.y === 0 && !!target.intent.down;
    target.vx = direction * move.push * (blocked ? .16 : .24);
    match.freeze = Math.max(match.freeze, blocked ? 3 : 5);
    match.effects.push({ ...at, blocked, duration: blocked ? 13 : 18 });
    announce(match, blocked ? '防御' : target.combo > 1 ? target.combo + ' 连击' : '命中');
    return blocked;
  }

  function resolveHits(match) {
    const [first, second] = match.fighters;
    const hits = [];
    for (const [attacker, target] of [[first, second], [second, first]]) {
      const box = hitbox(attacker);
      if (box && overlaps(box, hurtbox(target))) {
        const attack = attacker.attack;
        attack.spent = true;
        hits.push({ target, attack, move: moves[attack.id], facing: attack.facing, at: { x: target.x - 18 * attack.facing, y: Math.min(box.top, hurtbox(target).top) - 9 } });
      }
    }
    const [leftShot, rightShot] = match.projectiles;
    if (leftShot && rightShot && overlaps(projectileBox(leftShot), projectileBox(rightShot))) {
      leftShot.life = rightShot.life = 0;
      match.effects.push({ x: (leftShot.x + rightShot.x) / 2, y: leftShot.y, blocked: true, duration: 16 });
      announce(match, '飞行道具相消');
    }
    for (const shot of match.projectiles) {
      const target = shot.owner === first ? second : first;
      if (shot.life > 0 && overlaps(projectileBox(shot), hurtbox(target))) {
        shot.life = 0;
        hits.push({ target, move: moves.special, facing: shot.facing, at: { x: shot.x, y: shot.y } });
      }
    }
    for (const hit of hits) {
      const blocked = impact(match, hit.target, hit.move, hit.facing, hit.at);
      if (hit.attack) hit.attack.contact = blocked ? 'block' : 'hit';
    }
  }

  function step(match, inputs) {
    if (match.outcome) return;
    if (!match.started) {
      const pressed = input => input.x || input.jump || input.down || input.light || input.heavy;
      const hasInput = input => pressed(input) || input.changes?.some(pressed);
      if (!hasInput(inputs[0]) && !(match.mode === 'versus' && hasInput(inputs[1]))) return;
      match.started = true;
    }
    match.frame++;
    const [first, second] = match.fighters;
    if (Math.abs(first.x - second.x) > 1) {
      for (const [a, b] of [[first, second], [second, first]]) {
        if (!a.attack && !a.hurt && !a.guard) {
          const direction = Math.sign(b.x - a.x);
          if (a.facing !== direction) {
            a.motion.length = 0;
            a.lastDirection = 0;
          }
          a.facing = direction;
        }
      }
    }
    sample(match, first, inputs[0]);
    sample(match, second, match.mode === 'solo' ? cpuInput(match, second, first) : inputs[1]);
    if (match.freeze > 0) {
      match.freeze--;
      return;
    }
    for (const effect of match.effects) effect.duration--;
    match.effects = match.effects.filter(effect => effect.duration > 0);
    for (const fighter of match.fighters) advanceFighter(fighter, match);
    separate(first, second);
    for (const shot of match.projectiles) {
      shot.x += shot.speed * shot.facing;
      shot.life--;
    }
    resolveHits(match);
    match.projectiles = match.projectiles.filter(shot => shot.life > 0 && shot.x > -30 && shot.x < width + 30);
    match.remaining--;
    if (first.health === 0 || second.health === 0 || match.remaining === 0) {
      match.outcome = {
        reason: first.health === 0 || second.health === 0 ? 'K.O.' : '时间到',
        winner: first.health === second.health ? null : first.health > second.health ? first : second,
        frame: match.frame,
      };
    }
  }

  return { width, floor, moves, newMatch, step, hurtbox, hitbox, projectileBox };
})();

if (typeof module !== 'undefined') module.exports = Combat;
