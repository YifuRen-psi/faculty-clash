'use strict';

const Arcade = (() => {
  const width = 960;
  const worldWidth = 2670;
  const lanes = { top: 326, bottom: 480 };
  const waves = [
    { name: '材料走廊', start: 365, gate: 900, enemies: [[665, 370], [760, 435], [850, 406]] },
    { name: '沉积实验区', start: 1070, gate: 1620, enemies: [[1280, 364], [1380, 443], [1510, 402], [1110, 461]] },
    { name: '晶格反应区', start: 1810, gate: 2460, enemies: [[2040, 369], [2140, 439], [2270, 400, true], [2370, 449], [1870, 338]] },
  ];
  const skills = {
    armor: { key: 'K', name: '石墨烯装甲', cd: 480 },
    bind:  { key: 'L', name: '碳管绞杀',   cd: 420, duration: 34 },
    blade: { key: 'I', name: '硼烯裂刃',   cd: 360, duration: 25 },
    ult:   { key: 'U', name: '零厚度世界', cd: 0,   duration: 82 },
  };
  const strikes = [
    { name: '石墨烯点刺', frame: 5, duration: 15, damage: 8,  reach: 100, lane: 27, push: 3, stop: 2, height: 69 },
    { name: '碳管横扫',   frame: 6, duration: 16, damage: 10, reach: 110, lane: 32, push: 5, stop: 2, height: 32 },
    { name: '晶层震掌',   frame: 7, duration: 22, damage: 17, reach: 146, lane: 47, push: 22, stop: 4, height: 63 },
  ];
  const comboWindow = 34;
  const cutInDuration = 28;
  // The two final keys gather at the edge of the domain and recoil toward the origin.
  const ultimateRoute = [
    { frame: 0, x: 0, y: 0 }, { frame: 7, x: -18, y: 0 },
    { frame: 11, x: 114, y: -11, angle: -.32 }, { frame: 18, x: -128, y: -26, angle: .45 },
    { frame: 25, x: 137, y: 22, angle: -.12 }, { frame: 32, x: -147, y: 26, angle: .29 },
    { frame: 40, x: 116, y: -27, angle: -.58 }, { frame: 48, x: -139, y: -6, angle: .12 },
    { frame: 56, x: -103, y: -3 }, { frame: 61, x: 132, y: 3, angle: -.2, final: true },
    { frame: 70, x: 79, y: 0 },
  ];
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function newGait(x, y, facing = 1) {
    const feet = [-1, 1].map(side => {
      const px = x + side * facing * 15;
      const py = y + side * 2;
      return { x: px, y: py, lift: 0, roll: 0, px, py, plift: 0, proll: 0 };
    });
    return { feet, swing: 0, step: null, dx: 0, dy: 0, moving: false };
  }

  // A planted sole stays in stage coordinates. Only the travelling foot receives a target.
  function advanceGait(player) {
    const g = player.gait;
    const dx = player.x - player.previousX;
    const dy = player.y - player.previousY;
    // The depth axis is foreshortened on screen.
    const distance = Math.hypot(dx, dy / .60);
    const moving = distance > .001;
    const ux = moving ? dx / distance : 0;
    const uy = moving ? dy / distance : 0;
    const turned = moving && g.moving && ux * g.dx + uy * g.dy / .36 < .25;
    for (const foot of g.feet) {
      foot.px = foot.x;
      foot.py = foot.y;
      foot.plift = foot.lift;
      foot.proll = foot.roll;
    }
    if (moving && (!g.moving || turned)) {
      // Redirect the raised foot. If both are planted, release the trailing one first.
      if (!g.step) {
        const [a, b] = g.feet;
        g.swing = (a.x - b.x) * ux + (a.y - b.y) * uy / .36 < 0 ? 0 : 1;
      }
      g.step = null;
    }
    if (!moving && g.moving) g.step = null;
    const side = g.swing ? 1 : -1;
    const foot = g.feet[g.swing];
    const homeX = player.x + side * player.facing * 15;
    const homeY = player.y + side * 2;
    if (!g.step && (moving || foot.lift > .01 || Math.hypot(foot.x - homeX, foot.y - homeY) > .2)) {
      const span = moving && g.moving && !turned ? 74 : 34;
      g.step = { fromX: foot.x, fromY: foot.y, fromLift: foot.lift, fromRoll: foot.roll,
        progress: 0, span, toX: homeX, toY: homeY };
    }
    const step = g.step;
    if (step) {
      step.progress = Math.min(1, step.progress + (moving ? distance / step.span : .12));
      const t = step.progress;
      if (moving) {
        const lead = (1 - t) * step.span + 34;
        // Narrow the track in profile. When moving in depth the feet remain visibly separated.
        step.toX = player.x + ux * lead + side * player.facing * (3 + 10 * (1 - Math.abs(ux)));
        step.toY = player.y + uy * lead + side * 2;
      }
      const ease = t * t * (3 - 2 * t);
      const arc = Math.sin(Math.PI * t);
      foot.x = step.fromX + (step.toX - step.fromX) * ease;
      foot.y = step.fromY + (step.toY - step.fromY) * ease;
      foot.lift = step.fromLift * (1 - ease) + arc * arc * (moving ? 14 : 5);
      foot.roll = step.fromRoll * (1 - ease) + arc * (1 - 2 * t) * (moving ? .42 : .12);
      if (t === 1) {
        foot.lift = foot.roll = 0;
        g.swing = 1 - g.swing;
        g.step = null;
      }
    } else if (!moving) {
      // The trailing boot can still need a last step after the first one settles.
      const other = g.feet[1-g.swing];
      if (Math.abs(other.x - (player.x-side*player.facing*15)) > .2 ||
        Math.abs(other.y - (player.y-side*2)) > .2) g.swing = 1-g.swing;
    }
    g.dx = ux;
    g.dy = uy;
    g.moving = moving;
  }

  function newRun() {
    return {
      player: {
        x: 165, y: 415, previousX: 165, previousY: 415, facing: 1, health: 100, charge: 0, safe: 0, hurt: 0,
        gait: newGait(165, 415), action: null, stop: 0,
        armorUntil: 0, parryUntil: 0, counterReady: false, rebuildUntil: 0, boostUntil: 0,
      },
      stage: 0, phase: 'advance', frame: 0, camera: 0, previousCamera: 0, impact: null, enemies: [], effects: [],
      cooldowns: { armor: 0, bind: 0, blade: 0 },
      cooldownStart: { armor: 0, bind: 0, blade: 0 },
      comboNext: 0, comboUntil: 0, cutIn: null, bladeAgainUntil: 0, pending: null,
      finishAt: 0, outcome: null, notice: '', noticeUntil: 0,
    };
  }

  function announce(run, text, frames = 85) {
    run.notice = text;
    run.noticeUntil = run.frame + frames;
  }

  function enemyAt(x, y, heavy) {
    return {
      x, y, previousX: x, previousY: y, facing: -1, health: heavy ? 116 : 54, maxHealth: heavy ? 116 : 54, heavy: !!heavy,
      stun: 0, strike: 0, attackBeat: 0, guard: 22, recoil: 0, hurt: 0, fade: 0, stop: 0,
      stride: 0, previousStride: 0, reaction: 0, hitDirection: -1,
    };
  }

  function effect(run, id, x, y, facing, duration, details = {}) {
    run.effects.push({ id, x, y, facing, age: 0, duration, ...details });
  }

  function impact(run, stop, strength, facing) {
    run.player.stop = Math.max(run.player.stop, stop);
    if (!run.impact || run.impact.strength <= strength) run.impact = { age: 0, strength, facing };
  }

  function damage(run, enemy, value, stun, push, direction, options = {}) {
    const power = enemy.heavy && !options.piercing ? Math.ceil(value * .7) : value;
    const applied = Math.min(enemy.health, power);
    if (applied <= 0) return false;
    enemy.health -= applied;
    enemy.hurt = 11;
    enemy.reaction = Math.min(6, options.stop || 1) * (enemy.heavy ? .6 : 1);
    enemy.hitDirection = direction;
    enemy.stun = Math.max(enemy.stun, stun);
    enemy.strike = 0;
    enemy.attackBeat = 0;
    enemy.recoil = push * direction / 4;
    enemy.stop = Math.max(enemy.stop, options.stop || 0);
    if (options.charge !== false) run.player.charge = Math.min(100, run.player.charge + applied * .7);
    if (!enemy.health) enemy.fade = 25;
    effect(run, 'hit', enemy.x, enemy.y, direction, options.stop > 2 ? 24 : 16, {
      strength: options.stop || 1, height: options.height || 57,
    });
    return true;
  }

  function hitAhead(run, strike) {
    const { player } = run;
    let nearest = null;
    for (const enemy of run.enemies) {
      const dx = (enemy.x - player.x) * player.facing;
      if (dx >= -13 && dx <= strike.reach && Math.abs(enemy.y - player.y) <= strike.lane) {
        if (damage(run, enemy, strike.damage, 21, strike.push, player.facing, { stop: strike.stop, height: strike.height })
          && (!nearest || Math.abs(dx) < Math.abs(nearest.x-player.x))) nearest = enemy;
      }
    }
    if (nearest) impact(run, strike.stop, strike.stop + .65, player.facing);
    return nearest;
  }

  function available(run, id) {
    const { player, frame } = run;
    if (id === 'armor' && (player.rebuildUntil > frame || player.action?.id === 'ult')) {
      announce(run, player.action?.id === 'ult' ? '零厚度世界进行中' : '材料重构中 · 暂时无法开启装甲');
      return false;
    }
    if (id === 'ult') {
      if (run.player.charge < 100) {
        announce(run, '终极技充能 ' + Math.floor(run.player.charge) + '%');
        return false;
      }
    } else if (run.cooldowns[id] > frame && !(id === 'blade' && run.bladeAgainUntil > frame)) {
      const seconds = Math.ceil((run.cooldowns[id] - frame) / 6) / 10;
      announce(run, skills[id].name + '冷却中 · ' + seconds.toFixed(1) + ' 秒');
      return false;
    }
    return true;
  }

  function startAction(run, id) {
    const { player, frame } = run;
    if (id === 'combo') {
      const index = frame <= run.comboUntil ? run.comboNext : 0;
      player.action = { id, age: 0, index, follow: 0 };
      run.comboNext = (index + 1) % strikes.length;
      run.comboUntil = run.comboNext ? frame + comboWindow : 0;
      return;
    } else {
      if (!available(run, id)) return;
      announce(run, skills[id].name);
      if (id !== 'armor') {
        run.comboNext = 0;
        run.comboUntil = 0;
      }
      if (id === 'ult') {
        player.charge = 0;
        player.safe = skills[id].duration;
        player.armorUntil = 0;
        player.action = { id, age: 0, originX: player.x, originY: player.y, facing: player.facing };
        effect(run, 'riftCharge', player.x, player.y, player.facing, 16);
        return;
      }
      const recast = id === 'blade' && run.bladeAgainUntil > frame;
      if (!recast) {
        const multiplier = player.boostUntil > frame ? .65 : 1;
        run.cooldownStart[id] = frame;
        run.cooldowns[id] = frame + Math.round(skills[id].cd * multiplier);
      }
      if (id === 'armor') {
        player.armorUntil = frame + 140;
        player.parryUntil = frame + (player.boostUntil > frame ? 38 : 23);
        player.counterReady = true;
        effect(run, 'armor', player.x, player.y, player.facing, 23);
        return;
      }
      if (id === 'blade') {
        run.bladeAgainUntil = 0;
        player.action = { id, age: 0, recast, hits: new Set() };
        return;
      }
    }
    player.action = { id, age: 0 };
  }

  function useAction(run, id) {
    const { action } = run.player;
    if (!action || id === 'armor') {
      startAction(run, id);
    } else if (id === 'combo' && action.id === 'combo' && run.comboNext && run.frame <= run.comboUntil) {
      action.follow = Math.min(action.follow + 1, strikes.length - 1 - action.index);
    } else if (id !== 'combo' && available(run, id)) {
      run.pending = id;
    }
  }

  function advanceBind(run, action) {
    const { player } = run;
    if (action.age === 8) {
      const targets = run.enemies.filter(enemy => {
        const dx = (enemy.x - player.x) * player.facing;
        return enemy.health && dx >= -8 && dx <= 263 && Math.abs(enemy.y - player.y) <= 64;
      }).sort((a, b) => Math.abs(a.x - player.x) - Math.abs(b.x - player.x)).slice(0, 3);
      action.targets = targets;
      effect(run, 'tether', player.x, player.y, player.facing, 17, { targets });
      const gate = run.phase === 'fight' ? waves[run.stage].gate + 24 : worldWidth - 50;
      targets.forEach((enemy, i) => {
        enemy.pull = {
          x: clamp(player.x + (67 + i * 22) * player.facing, 45, gate),
          y: clamp(player.y + (i - (targets.length - 1) / 2) * 12, lanes.top, lanes.bottom), ticks: 7,
        };
        damage(run, enemy, 6, 22, 0, player.facing);
      });
    }
    if (action.age === 16 || action.age === 23) {
      effect(run, 'shred', player.x, player.y, player.facing, 15, { second: action.age === 23 });
      const last = action.age === 23;
      let landed = false;
      for (const enemy of action.targets) {
        if (damage(run, enemy, last ? 12 : 8, 19, last ? 11 : 0, player.facing, { stop: last ? 3 : 1 })) landed = true;
      }
      if (last && landed) impact(run, 2, 4, player.facing);
    }
  }

  function advanceBlade(run, action, maxX) {
    const { player, frame } = run;
    if (action.age < 5 || action.age > 15) return;
    const before = player.x;
    player.x = clamp(player.x + player.facing * 17, 62, maxX);
    if (action.age % 2 === 1) effect(run, 'blade', player.x, player.y, player.facing, 17, { recast: action.recast });
    for (const enemy of run.enemies) {
      const dx = (enemy.x - before) * player.facing;
      if (dx >= -18 && dx <= 74 && Math.abs(enemy.y - player.y) <= 32 && !action.hits.has(enemy) &&
          damage(run, enemy, action.recast ? 19 : 24, 24, 16, player.facing, { piercing: true, stop: 2 })) {
        action.hits.add(enemy);
        impact(run, 0, 3.5, player.facing);
        if (!action.recast) run.bladeAgainUntil = frame + 96;
      }
    }
  }

  function advanceUltimate(run, action, maxX) {
    const { player, frame } = run;
    if (action.age === 5) {
      run.cutIn = { age: 0 };
      return;
    }
    const end = ultimateRoute.findIndex(point => point.frame >= action.age);
    if (end > 0) {
      const from = ultimateRoute[end - 1];
      const to = ultimateRoute[end];
      const t = (action.age - from.frame) / (to.frame - from.frame);
      const ease = t * t * (3 - 2 * t);
      player.x = clamp(action.originX + (from.x + (to.x - from.x) * ease) * action.facing, 62, maxX);
      player.y = clamp(action.originY + from.y + (to.y - from.y) * ease, lanes.top, lanes.bottom);
      if (action.age >= 8 && action.age <= 61) player.facing = Math.sign(to.x - from.x) * action.facing;
      if (action.age > 8 && action.age < 62 && action.age % 3 === 0) {
        effect(run, 'echo', player.x, player.y, player.facing, 10, { pose: end % 2 ? 2 : 3 });
      }
    }
    const key = ultimateRoute[end];
    if (key?.frame === action.age && key.angle !== undefined) {
      const final = !!key.final;
      const direction = player.facing;
      effect(run, 'dimension', action.originX, action.originY, direction, final ? 39 : 18,
        { hit: final ? 6 : end - 2, final, angle: key.angle * action.facing, lane: key.y });
      let landed = false;
      for (const enemy of run.enemies) {
        const dx = enemy.x - action.originX;
        if ((dx / 247) ** 2 + ((enemy.y - action.originY) / 116) ** 2 <= 1) {
          if (damage(run, enemy, final ? 46 : 6, final ? 41 : 14, final ? 47 : 0, Math.sign(dx) || direction,
            { piercing: true, charge: false, stop: final ? 6 : 1 })) landed = true;
        }
      }
      if (final || landed) impact(run, final && landed ? 6 : 0, final ? 11 : 2, direction);
    }
    if (action.age === skills.ult.duration) {
      player.facing = action.facing;
      player.rebuildUntil = frame + 180;
      player.boostUntil = frame + 240;
      for (const id of Object.keys(run.cooldowns)) {
        const remaining = run.cooldowns[id] - frame;
        if (remaining > 0) run.cooldowns[id] = frame + Math.ceil(remaining * .65);
      }
      announce(run, '神经形态超频 · 装甲重构中');
    }
  }

  function advanceAction(run, maxX) {
    const { player } = run;
    const action = player.action;
    if (!action) return;
    action.age++;
    const { id, age } = action;
    if (id === 'combo') {
      const strike = strikes[action.index];
      if (age === strike.frame) {
        const target = hitAhead(run, strike);
        effect(run, 'combo' + action.index, player.x, player.y, player.facing, 19, {
          contactX: target?.x, contactY: target ? target.y - strike.height : undefined,
        });
      }
      if (age >= strike.duration) {
        player.action = null;
        if (action.follow && !run.pending) {
          startAction(run, 'combo');
          player.action.follow = action.follow - 1;
        }
      }
      return;
    }
    if (id === 'bind') advanceBind(run, action);
    else if (id === 'blade') advanceBlade(run, action, maxX);
    else advanceUltimate(run, action, maxX);
    if (age >= skills[id].duration) player.action = null;
  }

  function enemyHit(run, enemy) {
    const { player, frame } = run;
    if (player.safe || player.action?.id === 'ult' || player.health === 0) return;
    const armored = player.armorUntil > frame;
    const perfect = armored && player.parryUntil > frame;
    const amount = enemy.heavy ? 12 : 7;
    if (armored) {
      if (!perfect) player.health = Math.max(0, player.health - Math.round(amount * .4));
      player.safe = perfect ? 18 : 25;
      if (player.counterReady) {
        player.counterReady = false;
        effect(run, 'counter', player.x, player.y, player.facing, 27);
        impact(run, 3, 6.3, player.facing);
        announce(run, perfect ? '精准格挡 · 反击' : '装甲格挡 · 反击');
        for (const target of run.enemies) {
          const dx = target.x - player.x;
          if (Math.abs(dx) <= 126 && Math.abs(target.y - player.y) <= 57) {
            damage(run, target, 18, 30, 25, Math.sign(dx) || player.facing, { stop: 3 });
          }
        }
      }
      return;
    }
    player.health = Math.max(0, player.health - amount);
    player.safe = 46;
    player.hurt = 14;
    player.action = null;
    run.comboNext = 0;
    run.comboUntil = 0;
    run.pending = null;
    effect(run, 'enemyHit', player.x, player.y, enemy.facing, 14);
  }

  function advanceEnemy(run, enemy, maxX) {
    if (enemy.stop > 0) {
      enemy.stop--;
      return;
    }
    if (enemy.attackBeat) enemy.attackBeat--;
    if (!enemy.health) {
      enemy.fade--;
      enemy.x = clamp(enemy.x + enemy.recoil, 45, maxX + 24);
      enemy.recoil *= .74;
      return;
    }
    if (enemy.hurt) enemy.hurt--;
    if (enemy.pull) {
      const { x, y, ticks } = enemy.pull;
      enemy.x += (x - enemy.x) / ticks;
      enemy.y += (y - enemy.y) / ticks;
      enemy.pull.ticks--;
      if (enemy.pull.ticks === 0) enemy.pull = null;
    }
    if (enemy.stun) {
      enemy.stun--;
      enemy.x = clamp(enemy.x + enemy.recoil, 45, maxX + 24);
      enemy.recoil *= .74;
      return;
    }
    const { player } = run;
    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    if (enemy.strike > 0) {
      enemy.strike--;
      if (!enemy.strike) {
        enemy.attackBeat = 9;
        enemy.guard = enemy.heavy ? 54 : 43;
        const reach = dx * enemy.facing;
        if (reach >= -8 && reach <= 68 && Math.abs(dy) <= 26) enemyHit(run, enemy);
      }
      return;
    }
    if (enemy.guard) enemy.guard--;
    if (Math.abs(dx) > 3) enemy.facing = Math.sign(dx);
    if (Math.abs(dx) <= 54 && Math.abs(dy) <= 21) {
      if (!enemy.guard) enemy.strike = enemy.heavy ? 28 : 25;
      return;
    }
    const factor = enemy.heavy ? .82 : 1;
    enemy.x = clamp(enemy.x + clamp(dx * .14, -1.54, 1.54) * factor, 45, maxX + 24);
    enemy.y += clamp(dy * .14, -1.14, 1.14) * factor;
    enemy.stride += Math.hypot(enemy.x - enemy.previousX, enemy.y - enemy.previousY);
  }

  function separateEnemies(enemies, maxX) {
    for (let i = 0; i < enemies.length; i++) {
      const a = enemies[i];
      if (!a.health) continue;
      for (let k = i + 1; k < enemies.length; k++) {
        const b = enemies[k];
        const dx = b.x - a.x;
        if (!b.health || (a.stop && b.stop) || Math.abs(a.y - b.y) > 14 || Math.abs(dx) >= 39) continue;
        const push = (39 - Math.abs(dx)) * .16 * (Math.sign(dx) || 1);
        if (!a.stop) a.x = clamp(a.x - push * (b.stop ? 2 : 1), 45, maxX + 24);
        if (!b.stop) b.x = clamp(b.x + push * (a.stop ? 2 : 1), 45, maxX + 24);
      }
    }
  }

  function step(run, input) {
    if (run.outcome) return;
    if (run.cutIn) {
      run.cutIn.age++;
      if (run.cutIn.age >= cutInDuration) run.cutIn = null;
      return;
    }
    run.frame++;
    const { player } = run;
    const heldOnHit = player.stop > 0;
    if (heldOnHit) player.stop--;
    player.previousX = player.x;
    player.previousY = player.y;
    run.previousCamera = run.camera;
    for (const enemy of run.enemies) {
      enemy.previousX = enemy.x;
      enemy.previousY = enemy.y;
      enemy.previousStride = enemy.stride;
    }
    if (run.impact && ++run.impact.age >= 12) run.impact = null;
    const zone = waves[run.stage];
    const maxX = run.phase === 'fight' ? zone.gate : worldWidth - 50;
    if (player.hurt) player.hurt--;
    if (player.safe) player.safe--;
    if (!player.hurt) {
      const dx = input.x || 0;
      const dy = input.y || 0;
      if (dx && !player.action) player.facing = Math.sign(dx);
      if (!player.action && run.pending) {
        startAction(run, run.pending);
        run.pending = null;
        if (run.cutIn) return;
      }
      for (const id of input.actions || []) {
        useAction(run, id);
        if (run.cutIn) return;
      }
      const norm = dx && dy ? Math.SQRT1_2 : 1;
      const speed = heldOnHit || player.action?.id === 'ult' ? 0 : player.action ? .36 : player.boostUntil > run.frame ? 1.12 : 1;
      player.x = clamp(player.x + dx * 3.35 * norm * speed, 62, maxX);
      player.y = clamp(player.y + dy * 2.20 * norm * speed, lanes.top, lanes.bottom);
    }
    const posed = player.action || player.hurt || heldOnHit;
    if (!heldOnHit) advanceAction(run, maxX);
    if (posed) player.gait = null;
    else {
      if (!player.gait) player.gait = newGait(player.previousX, player.previousY, player.facing);
      advanceGait(player);
    }
    if (run.cutIn) return;
    for (const enemy of run.enemies) advanceEnemy(run, enemy, maxX);
    separateEnemies(run.enemies, maxX);
    run.enemies = run.enemies.filter(enemy => enemy.health || enemy.fade > 0);
    for (const e of run.effects) e.age++;
    run.effects = run.effects.filter(e => e.age < e.duration);
    if (player.health === 0) run.outcome = '闯关失败';
    if (!run.outcome && run.phase === 'advance' && player.x >= zone.start) {
      run.phase = 'fight';
      run.enemies.push(...zone.enemies.map(args => enemyAt(...args)));
      announce(run, zone.name + ' · 清理巡逻机', 112);
    } else if (!run.outcome && run.phase === 'fight' && !run.enemies.some(enemy => enemy.health)) {
      if (run.stage === waves.length - 1) {
        if (!run.finishAt) run.finishAt = run.frame + 38;
        if (run.frame >= run.finishAt) run.outcome = '闯关成功';
      } else {
        run.stage++;
        run.phase = 'advance';
        player.health = Math.min(100, player.health + 15);
        announce(run, '区域已清理 · 向右前进');
      }
    }
    const cameraTarget = clamp((player.action?.originX ?? player.x) - 370, 0, worldWidth - width);
    run.camera += (cameraTarget - run.camera) * .14;
  }

  return { width, worldWidth, lanes, waves, skills, strikes, comboWindow, cutInDuration, newRun, step };
})();

if (typeof module !== 'undefined') module.exports = Arcade;
