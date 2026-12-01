'use strict';

function createArcadeView(ctx, sprites, baseFrames, materials, impactArt, portrait, surfaceOptions) {
  const { width, lanes, waves, skills, strikes } = Arcade;
  const height = 540;
  const colors = {
    cyan: '#77f2e6', cyanPale: '#ddfff5', blue: '#66a8ff',
    violet: '#bd9cff', pink: '#f596db', orange: '#ffd183',
  };
  const moveArt = {
    bind: [['specials', 0], ['specials', 1], ['normals', 3], ['base', baseFrames.heavy], ['normals', 1]],
    blade: [['specials', 4], ['specials', 5], ['normals', 3]],
  };
  // Frame numbers here are simulation ticks. Camera, trails and positions render between those ticks.
  const normals = [
    [[0, 'normals', 0], [2, 'contact', 0], [strikes[0].frame, 'contact', 1], [9, 'normals', 1], [13, 'walk', 0]],
    [[0, 'normals', 2], [3, 'contact', 2], [strikes[1].frame, 'contact', 3], [10, 'normals', 4], [13, 'normals', 5]],
    [[0, 'specials', 0], [3, 'contact', 4], [strikes[2].frame, 'contact', 5], [11, 'specials', 1], [15, 'normals', 3], [20, 'walk', 0]],
  ];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const drawLocomotion = createHersamMotion(ctx, sprites.walk);
  const blend = (previous, current, fraction) => previous + (current - previous) * fraction;
  function surface(width, height) {
    const image = document.createElement('canvas');
    image.width = width;
    image.height = height;
    return image.getContext('2d', surfaceOptions);
  }

  const stagePlate = surface(width, height);
  const panels = surface(width + 210, 136);
  const smallMaterials = surface(288, 144);
  const cutInPlate = surface(670, height);
  const eyeStrip = surface(536, 106);
  const patrolShells = [bakeShell(false), bakeShell(true)];
  let materialCacheReady = false;
  let cutInReady = false;
  bakeScenery();

  function line(points, color, width = 2) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.stroke();
  }

  function polygon(x, y, radius, sides, phase, flat = 1) {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const angle = phase + i * Math.PI * 2 / sides;
      const px = x + Math.cos(angle) * radius;
      const py = y + Math.sin(angle) * radius * flat;
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.closePath();
  }

  function ellipse(x, y, rx, ry, color, fill = false) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = color;
      ctx.fill();
    } else {
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  }

  function bakeShell(heavy) {
    const c = surface(90, 90);
    const plate = (path, fill, edge) => {
      const shape = new Path2D(path);
      c.fillStyle = fill;
      c.fill(shape);
      if (edge) { c.strokeStyle = edge; c.lineWidth = 1.4; c.stroke(shape); }
    };
    const alloy = c.createLinearGradient(22,16,52,67);
    alloy.addColorStop(0, heavy ? '#e5bbae' : '#c4ded7');
    alloy.addColorStop(.21, heavy ? '#94798b' : '#86aaa8');
    alloy.addColorStop(.51, heavy ? '#674f69' : '#4b707a');
    alloy.addColorStop(.54, heavy ? '#423c57' : '#304f60');
    alloy.addColorStop(1,'#1a2b3a');
    plate('M13 39L17 26 27 17 48 13 67 21 79 34 76 52 58 68 31 68 15 57Z','#1b2834','#111923');
    plate('M12 39Q14 20 34 15L50 13Q63 15 71 24L75 31 60 38 23 48 11 46Z',alloy,'#293744');
    plate('M20 32L27 23 44 19 53 20 42 25 26 32Z',heavy?'#bfa1a5':'#a6c8c0');
    plate('M45 38L74 28 80 33 79 43 63 51 44 48Z','#15222d','#819596');
    plate('M51 40L75 33 76 38 65 43 51 45Z','#eea15a');
    plate('M61 39L74 35 74 37 61 41Z','#ffe0a5');
    plate('M26 52L43 46 62 51 72 46 68 58 54 68 33 65Z',alloy,'#293a47');
    plate('M13 39L27 43 30 53 20 60 9 54 8 46Z',alloy,'#263644');
    for (let i=0;i<3;i++) {
      plate('M'+(34+i*6)+' 56l4 -1 -1 6 -4 1Z','#223441');
      c.fillStyle='#bbc3b1'; c.fillRect(18+i*10,47-i*2,2,1);
    }
    if (heavy) {
      plate('M8 28L16 13 36 9 46 12 34 22 20 31Z',alloy,'#202736');
      plate('M10 34L18 29 16 37 9 42ZM21 28L28 25 24 33 18 37Z','#e7b576');
    } else {
      plate('M23 21L20 12 22 10 27 21Z','#384959');
      plate('M18 9L23 8 24 12 19 13Z','#efa678');
    }
    return c.canvas;
  }

  function bakeScenery() {
    const wall = stagePlate.createLinearGradient(0, 0, 0, 320);
    wall.addColorStop(0, '#101b2b');
    wall.addColorStop(.68, '#1e3141');
    wall.addColorStop(1, '#31484f');
    stagePlate.fillStyle = wall;
    stagePlate.fillRect(0, 0, width, 320);
    stagePlate.fillStyle = '#111d28';
    stagePlate.fillRect(0, 104, width, 17);
    for (let x = -8; x < panels.canvas.width; x += 210) {
      panels.fillStyle = '#2b4150';
      panels.fillRect(x, 0, 180, 136);
      panels.fillStyle = '#182c38';
      panels.fillRect(x + 7, 7, 166, 121);
      panels.fillStyle = '#478885';
      panels.fillRect(x + 7, 7, 166, 2);
      panels.fillStyle = '#294950';
      for (let y = 37; y < 106; y += 21) panels.fillRect(x + 29, y, 125, 1);
      panels.fillStyle = '#648c86';
      panels.fillRect(x + 31, 42, 38, 3);
      panels.fillRect(x + 31, 63, 63, 2);
      panels.fillRect(x + 31, 84, 22, 2);
    }
    stagePlate.fillStyle = '#263842';
    stagePlate.fillRect(0, 273, width, 47);
    stagePlate.fillStyle = '#4d7776';
    stagePlate.fillRect(0, 315, width, 4);

    const ground = stagePlate.createLinearGradient(0, 320, 0, height);
    ground.addColorStop(0, '#3b5052');
    ground.addColorStop(.56, '#3c4c50');
    ground.addColorStop(1, '#202f3a');
    stagePlate.fillStyle = ground;
    stagePlate.fillRect(0, 320, width, height - 320);
    stagePlate.fillStyle = '#91a39d38';
    for (const y of [348, 384, 428, 480, 521]) stagePlate.fillRect(0, y, width, 1);
  }

  function bakeCutIn() {
    const layer = cutInPlate;
    const band = layer.createLinearGradient(0, 0, 650, 0);
    band.addColorStop(0, '#192447ec');
    band.addColorStop(.54, '#47316db8');
    band.addColorStop(1, '#58bed600');
    layer.fillStyle = band;
    layer.beginPath();
    layer.moveTo(0, 323);
    layer.lineTo(653, 267);
    layer.lineTo(480, 495);
    layer.lineTo(0, 537);
    layer.closePath();
    layer.fill();
    const w = 525;
    const h = w * portrait.naturalHeight / portrait.naturalWidth;
    layer.imageSmoothingEnabled = true;
    layer.drawImage(portrait, -15, height - h + 3, w, h);
    layer.strokeStyle = '#9ee5ff9a';
    layer.lineWidth = 1.5;
    layer.beginPath();
    layer.moveTo(0, 505);
    layer.lineTo(540, 410);
    layer.stroke();
    layer.shadowColor = '#160d36';
    layer.shadowBlur = 7;
    layer.fillStyle = '#f6f2ff';
    layer.font = '900 46px "Microsoft YaHei","Segoe UI",sans-serif';
    layer.fillText('零厚度世界', 36, 483);
    layer.fillStyle = '#c8e0ff';
    layer.font = '700 13px "Segoe UI",sans-serif';
    layer.fillText('ZERO-THICKNESS DOMAIN', 39, 504);
    // The short eye insert and the palm portrait use the selection artwork at different scales.
    eyeStrip.save();
    eyeStrip.beginPath();
    eyeStrip.moveTo(48,34);
    eyeStrip.lineTo(536,0);
    eyeStrip.lineTo(536,80);
    eyeStrip.lineTo(0,106);
    eyeStrip.closePath();
    eyeStrip.clip();
    eyeStrip.fillStyle = '#19182e';
    eyeStrip.fillRect(0,0,536,106);
    eyeStrip.drawImage(portrait, 595,83,320,154, 98,-43,415,200);
    const edge = eyeStrip.createLinearGradient(0,0,536,0);
    edge.addColorStop(0,'#51388d');
    edge.addColorStop(.45,'#36265d07');
    edge.addColorStop(.82,'#0c183528');
    edge.addColorStop(1,'#1a2344');
    eyeStrip.fillStyle = edge;
    eyeStrip.fillRect(0,0,536,106);
    eyeStrip.restore();
    cutInReady = true;
  }

  function drawCutIn(cutIn, fraction) {
    if (!cutInReady) return;
    const age = cutIn.age + fraction;
    const enter = 1 - (1 - Math.min(1, age / 6)) ** 3;
    const exit = Math.min(1, (Arcade.cutInDuration - age) / 8);
    ctx.save();
    ctx.globalAlpha = Math.min(enter, exit);
    ctx.fillStyle = '#07102941';
    ctx.fillRect(0, 0, width, height);
    const slide = reducedMotion.matches ? 0 : (enter - 1) * 310 - (1 - exit) * 168;
    const insert = Math.min(1, age / 4, Math.max(0,(19-age)/6));
    ctx.save();
    ctx.globalAlpha *= insert;
    const insetX = width - 536 + (reducedMotion.matches ? 0 : (1-insert)*96);
    ctx.drawImage(eyeStrip.canvas, insetX, 72);
    line([[insetX+43,106],[width,72]], '#c0a4ed', 1);
    ctx.restore();
    ctx.drawImage(cutInPlate.canvas, slide, 0);
    ctx.restore();
  }

  function background(run, camera) {
    ctx.drawImage(stagePlate.canvas, 0, 0);
    const panelOffset = Math.floor(camera * .58) % 210;
    ctx.drawImage(panels.canvas, panelOffset, 0, width, 136, 0, 134, width, 136);
    const floorOffset = camera % 112;
    ctx.strokeStyle = '#7b969626';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = -floorOffset - 112; x < width + 112; x += 112) {
      ctx.moveTo(x, 320);
      ctx.lineTo(x - 70, height);
    }
    ctx.stroke();
    ctx.fillStyle = '#b6ba835e';
    for (let x = -(camera % 68); x < width; x += 68) {
      ctx.fillRect(x, 485, 26, 2);
    }

    const wave = waves[run.stage];
    const zoneColor = ['#77f2e6', '#bd9cff', '#ffd183'][run.stage];
    line([[0, 302], [width, 302]], zoneColor + '65', 2);
    if (run.phase === 'fight' && !run.finishAt) {
      const gate = wave.gate - camera;
      ctx.fillStyle = '#ec9f5742';
      ctx.fillRect(gate + 3, lanes.top - 17, 6, lanes.bottom - lanes.top + 41);
      for (let y = lanes.top - 17; y < lanes.bottom + 19; y += 19) {
        line([[gate - 4, y], [gate + 8, y + 8]], '#ffd183', 2);
      }
    } else if (run.phase === 'advance') {
      const x = Math.min(wave.start + 64, camera + width - 84) - camera;
      const y = lanes.bottom + 22;
      ctx.globalAlpha = .65 + Math.sin(run.frame * .09) * .26;
      line([[x - 31, y], [x, y], [x - 10, y - 8], [x, y], [x - 10, y + 8]], colors.cyan, 3);
      ctx.globalAlpha = 1;
    }
  }

  function playerPose(player) {
    if (player.hurt) return ['base', baseFrames.hurt];
    const { action } = player;
    if (!action) return ['walk', 0];
    if (action.id === 'combo') {
      const [, sheet, frame] = normals[action.index].findLast(key => action.age >= key[0]);
      return [sheet, frame];
    }
    const { age, id } = action;
    if (id === 'ult') {
      if (age < 8) return ['awakening', age < 3 ? 0 : 1];
      if (age < 49) return ['awakening', Math.floor((age - 8) / 4) % 2 ? 3 : 2];
      if (age < 58) return ['awakening', 4];
      if (age < 61) return ['awakening', 2];
      return age < 73 ? ['awakening', 5] : ['awakening', 4];
    }
    const art = moveArt[id];
    if (id === 'bind') return art[age < 8 ? 0 : age < 13 ? 1 : age < 19 ? 2 : age < 29 ? 3 : 4];
    return art[age < 5 ? 0 : age <= 15 ? 1 : 2];
  }

  function character(sheet, index, x, y, facing, opacity = 1, stretch = 1, squash = 1) {
    const image = sprites[sheet];
    if (!image.complete || !image.naturalWidth) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(facing * .8 * stretch, .8 * squash);
    ctx.globalAlpha *= opacity;
    ctx.drawImage(image, (index % 3) * 224, Math.floor(index / 3) * 216, 224, 216, -112, -198, 224, 216);
    ctx.restore();
  }

  function drawPlayer(player, frame, x, y, fraction) {
    ellipse(x, y + 3, 41, 8, '#101920a6', true);
    ctx.fillStyle = colors.cyan;
    ctx.fillRect(x - 10, y + 9, 20, 2);
    const [sheet, index] = playerPose(player);
    const { action } = player;
    const passing = action?.id === 'ult' && action.age >= 8 && action.age < 49;
    const braced = !!player.stop;
    const acceleration = passing ? Math.min(1, Math.abs(player.x - player.previousX) / 35) : 0;
    const opacity = passing ? .88 : player.hurt && Math.floor(frame / 4) % 2 ? .72 : 1;
    const lift = passing && index === 3 ? 12 + acceleration * 6 : 0;
    if (!action && !player.hurt && player.gait) drawLocomotion(player, x, y, frame, fraction);
    else if (action?.id === 'combo') {
      const strike = strikes[action.index];
      const age = Math.max(0,action.age + (braced ? 0 : fraction-1));
      const ready = Math.min(1,age/strike.frame);
      const release = Math.max(0,(age-strike.frame)/(strike.duration-strike.frame));
      const push = age < strike.frame ? -Math.sin(Math.PI*ready)*.58 : (1-release)**2;
      // The rear boot is the pivot as the shoulder reaches and recovers.
      const anchor = player.facing*(action.index===1 ? -30 : -24);
      ctx.save();
      ctx.translate(x+anchor,y);
      ctx.rotate(player.facing * push * [.065,.038,.10][action.index]);
      character(sheet,index,-anchor,0,player.facing,opacity,1,1-Math.abs(push)*.032);
      ctx.restore();
    } else character(sheet, index, x, y - lift, player.facing, opacity, 1 + acceleration * .1, braced ? .97 : 1);
    if (player.armorUntil > frame) {
      const perfect = player.parryUntil > frame;
      for (let i = 0; i < 6; i++) {
        const angle = frame * (perfect ? .078 : .048) + i * Math.PI / 3;
        const depth = Math.sin(angle);
        material(3, x + Math.cos(angle) * 47, y - 59 + depth * 17 + (i % 2 ? -26 : 18),
          35 + Math.max(0, depth) * 15, angle + Math.PI / 3, depth > 0 ? .95 : .45, .88);
      }
      ctx.lineWidth = 2;
      ellipse(x, y + 1, 35, 11, perfect ? '#a4fff8c0' : '#66a8ff66');
    }
    if (player.boostUntil > frame) {
      ctx.lineWidth = 2;
      ellipse(x, y + 4, 33 + Math.sin(frame * .17) * 5, 9, colors.violet);
    }
  }

  function drawEnemy(enemy, frame, x, y, fraction) {
    const { heavy, strike, attackBeat, facing } = enemy;
    const size = heavy ? 1.24 : 1;
    const light = strike || attackBeat > 4 ? colors.orange : heavy ? colors.pink : '#ef9986';
    ctx.save();
    const fall = enemy.health ? 0 : 1 - Math.max(0,enemy.fade/25);
    if (fall) ctx.globalAlpha = Math.min(1, (1-fall)*2.3);
    ellipse(x, y + 3, 32 * size, 8, '#141d25bb', true);
    if (strike) {
      ctx.lineWidth = 2;
      ellipse(x + facing * 21, y + 1, 33 + 22 * (1 - strike / 28), 14, '#ffc06f8a');
    }
    ctx.translate(x, y);
    ctx.scale(size * facing, size);
    const kick = enemy.reaction * Math.sin(Math.PI * enemy.hurt / 13) * (enemy.health ? 1 : 0);
    const away = enemy.hitDirection * facing;
    ctx.translate(0, -kick * 3.2 - Math.sin(fall*Math.PI)*15 + fall*14);
    ctx.rotate(away * (kick*.060 + fall*.98));
    const progress = strike ? 1 - strike / (heavy ? 28 : 25) : 0;
    const extension = attackBeat ? Math.sin(attackBeat / 9 * Math.PI / 2) : 0;
    const step = Math.sin(blend(enemy.previousStride,enemy.stride,fraction)*.071);
    for (const side of [-1,1]) {
      const bootX = side*(15+step*10);
      const bootY = -2-Math.max(0,step*side)*5;
      line([[side*14,-33],[bootX+6,-17],[bootX,bootY-2]], side<0?'#354857':'#889da2',6);
      line([[bootX-5,bootY-3],[bootX+1,bootY-5],[bootX+9,bootY-1],[bootX-5,bootY-1]],'#273947',4);
      line([[bootX,bootY-5],[bootX+6,bootY-3]],'#b9c5bc',1.5);
    }
    ctx.translate(0, Math.abs(step)*1.5 + progress*5);
    line([[-27, -42], [-38, -31], [-31, -23]], '#546977', 9);
    line([[20, -41], [29 - progress * 8 + extension * 12, -34 + progress * 4], [34 - progress * 13 + extension * 27, -28 - extension * 4]],
      strike || attackBeat > 4 ? light : '#819eab', 9);
    ctx.drawImage(patrolShells[heavy ? 1 : 0],-44,-91);
    if (strike || kick>1) {
      ctx.lineWidth=2;
      line([[9,-50],[28,-56]],strike?'#fff0ae':'#fff3e1',2);
    }
    ctx.restore();
    if (enemy.health && enemy.health < enemy.maxHealth) {
      const width = 52 * size;
      ctx.fillStyle = '#0c141b';
      ctx.fillRect(x - width / 2, y - 84 * size, width, 4);
      ctx.fillStyle = light;
      ctx.fillRect(x - width / 2, y - 84 * size, width * enemy.health / enemy.maxHealth, 4);
    }
  }

  function arcBlade(x, y, facing, reach, tilt, scale, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(facing * scale, scale);
    ctx.rotate(tilt);
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.quadraticCurveTo(reach * .69, -34, reach, -4);
    ctx.quadraticCurveTo(reach * .58, -14, 4, 11);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  function painted(index, x, y, w, h, angle = 0, opacity = 1, facing = 1) {
    if (!impactArt.naturalWidth || opacity <= 0 || w <= 0 || h <= 0) return;
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(angle);
    ctx.scale(facing,1);
    ctx.globalAlpha *= Math.min(1,opacity);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(impactArt,(index%2)*448,Math.floor(index/2)*224,448,224,-w/2,-h/2,w,h);
    ctx.restore();
  }

  function strikeTrail(e, t, handX, handY, reach, targetY, thickness) {
    const startX = e.x + handX*e.facing, startY = e.y + handY;
    const endX = e.contactX ?? e.x + reach*e.facing;
    const endY = e.contactY ?? e.y + targetY;
    const dx = endX-startX, dy = endY-startY;
    const length = Math.hypot(dx,dy) + 24;
    const spread = .65 + .35*Math.min(1,t*8);
    const angle = Math.atan2(dy*e.facing,dx*e.facing);
    painted(0,(startX+endX)/2,(startY+endY)/2,length*spread,
      thickness*(1-.58*t),angle,1-t,e.facing);
  }

  function drawWake(e, offset) {
    const t = Math.max(0,(e.age+offset)/e.duration);
    const isFinisher = e.id === 'dimension';
    const spread = Math.sin(Math.min(1,t*1.6)*Math.PI/2);
    const w = isFinisher ? 285+spread*325 : 85+spread*100;
    const h = isFinisher ? 20+spread*135 : 10+spread*39;
    painted(3,e.x,e.y+4-h*.44,w,h,0,Math.sin(Math.PI*t)**.7*(isFinisher ? .91 : .62));
    if (isFinisher) drawRupture(e.x,e.y,t,spread);
  }

  function material(index, x, y, width, rotation = 0, opacity = 1, flatten = 1) {
    if (!materials.complete || !materials.naturalWidth || width <= 0) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.globalAlpha *= opacity;
    ctx.imageSmoothingEnabled = true;
    const height = width * .75 * flatten;
    const small = materialCacheReady && width <= 78;
    const sw = small ? 96 : 256;
    const sh = small ? 72 : 192;
    ctx.drawImage(small ? smallMaterials.canvas : materials, (index % 3) * sw, Math.floor(index / 3) * sh, sw, sh,
      -width / 2, -height / 2, width, height);
    ctx.restore();
  }

  function tubeBetween(index, x, y, endX, endY, thickness, opacity) {
    const dx = endX - x;
    const dy = endY - y;
    const length = Math.hypot(dx, dy);
    material(index, x + dx / 2, y + dy / 2, length, Math.atan2(dy, dx), opacity, thickness / Math.max(1, length));
  }

  function sparks(x, y, count, time, seed, color, speed) {
    ctx.strokeStyle = color;
    for (let width = 1; width <= 2; width++) {
      ctx.beginPath();
      ctx.lineWidth = width;
      for (let i = width - 1; i < count; i += 2) {
        const angle = i * 2.39996 + seed;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle) * .55;
        const distance = (18 + (i * 19 % 53)) * time * speed;
        const px = x + cos * distance;
        const py = y + sin * distance;
        const length = (5 + i % 5) * (1.15 - time);
        ctx.moveTo(px, py);
        ctx.lineTo(px + cos * length, py + sin * length);
      }
      ctx.stroke();
    }
  }

  function drawDomain(run, offset) {
    const action = run.player.action;
    if (action?.id !== 'ult' || run.cutIn) return;
    const { originX: x, originY: y } = action;
    const age = Math.max(0, action.age + (run.player.stop ? 0 : offset));
    const alpha = Math.min(age / 12, (skills.ult.duration - age) / 17, 1);
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    const ground = ctx.createRadialGradient(x, y, 20, x, y, 291);
    ground.addColorStop(0, '#5842a35c');
    ground.addColorStop(.65, '#4a337442');
    ground.addColorStop(1, '#22153300');
    ctx.fillStyle = ground;
    ctx.fillRect(x - 293, y - 118, 586, 236);
    ctx.lineWidth = 1.5;
    ellipse(x, y, 246, 111, '#bea4fca0');
    ellipse(x, y, 233, 103, '#8bc7ff65');
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6 + age * .019;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      line([[x + cos * 227, y + sin * 101], [x + cos * 247, y + sin * 111]], '#d0beffc4', 2);
    }
    for (let i = 0; i < 7; i++) {
      const angle = i * Math.PI * 2 / 7 - age * .061;
      material(5, x + Math.cos(angle) * 213, y + Math.sin(angle) * 89 - 9, 19 + 7 * Math.sin(age * .12 + i), angle, .65, .69);
    }
    ctx.restore();
  }

  function drawRupture(x, y, t, reach) {
    const opening = Math.min(1, t * 3.6 + .12);
    const radius = 242 * reach + 15;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, .42);
    const flare = ctx.createRadialGradient(0, 0, 12, 0, 0, radius);
    flare.addColorStop(0, '#cae3ff68');
    flare.addColorStop(.46, '#9b6de259');
    flare.addColorStop(.84, '#7f51db33');
    flare.addColorStop(1, '#9575dd00');
    ctx.fillStyle = flare;
    ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    for (let i = 0; i < 9; i++) {
      const angle = i * Math.PI * 2 / 9 + .17;
      const spread = opening * (104 + (i * 37) % 121);
      const start = 18 + i % 3 * 12;
      ctx.save();
      ctx.rotate(angle);
      line([[start, 0], [spread * .42, 6], [spread * .65, -7], [spread * .81, 9], [spread, -2]], '#b997eb8a', 5 - t * 3);
      line([[start, 0], [spread * .42, 6], [spread * .65, -7], [spread * .81, 9], [spread, -2]], '#f7eaff', 1.65 - t);
      line([[spread * .65, -7], [spread * .75, -27], [spread * .87, -32]], '#bfafffb8', 1.35);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawEffect(e, offset) {
    const t = Math.max(0, (e.age + offset) / e.duration);
    const { x, y, facing } = e;
    const fx = (dx, dy) => [x + dx * facing, y + dy];
    const mirror = facing < 0 ? Math.PI : 0;
    ctx.save();
    ctx.globalAlpha = Math.min(1, (1 - t) * 1.45);
    if (e.id === 'combo0') {
      strikeTrail(e,t,34,-101,110,-80,27);
      const dx = 51 + Math.sin(Math.min(1, t * 3) * Math.PI / 2) * 48;
      for (let i = 0; i < 3; i++) {
        const [px, py] = fx(dx - i * 16, -99 + i * 3 + (e.contactY === undefined ? 0 : 16));
        material(3, px, py, 43 - i * 7, mirror + (i - 1) * .23 - t * .8, 1 - i * .19, .48 + i * .12);
      }
      sparks(x + dx * facing, y - 101, 9, t, 1, '#bcfffa', .68);
    } else if (e.id === 'combo1' || e.id === 'shred') {
      const shred = e.id === 'shred';
      const turn = e.second ? -1 : 1;
      const angle = (-.42 + t * 1.08) * turn * facing;
      const centerY = y - (shred ? 72 : 46);
      if (!shred) strikeTrail(e,t,20,-24,119,-37,38);
      arcBlade(x + facing * 17, centerY, facing, shred ? 121 : 95, angle * facing, 1, '#b3a1fb7a');
      material(4, x + facing * (62 + t * 25), centerY, shred ? 155 : 128, mirror + angle, .95, .63);
      sparks(x + facing * 104, centerY, 11, t, 2.8 * turn, '#a9f9f0', .82);
    } else if (e.id === 'combo2') {
      const drive = Math.sin(Math.min(1, t * 2.65) * Math.PI / 2);
      strikeTrail(e,t,28,-96,141,-69,58);
      for (let i = 0; i < 3; i++) {
        const [px, py] = fx(53 + drive * (32 + i * 23), -95 + i * 8);
        material(i === 0 ? 0 : 3, px, py, 68 + i * 13 + 32 * t, mirror + (.22 - i * .21) * facing, 1 - i * .17, .9);
      }
      sparks(x + (89 + 23 * drive) * facing, y - 88, 14, t, 4, '#a8ddff', 1.2);
    } else if (e.id === 'tether') {
      const targets = e.targets.length ? e.targets : [{ x: x + facing * 160, y }];
      const extend = Math.min(1, t * e.duration / 4 + .22);
      for (const enemy of targets) {
        const [sx, sy] = fx(34, -98);
        const tx = sx + (enemy.x - sx) * extend;
        const ty = sy + (enemy.y - 48 - sy) * extend;
        tubeBetween(1, sx, sy, tx, ty, 45, .95);
        tubeBetween(4, sx - facing * 6, sy + 13, tx + facing * 13, ty + 8, 29, .55);
        material(1, tx, ty, 30 + 8 * Math.sin(t * Math.PI), mirror - .36, .82);
      }
    } else if (e.id === 'blade') {
      const color = e.recast ? colors.pink : colors.blue;
      const [px, py] = fx(22 + t * 21, -81);
      painted(0,px-facing*35,py,148,32-t*14,-.14*facing,.68*(1-t),facing);
      arcBlade(x - facing * 40, py + 9, facing, 137, .26 - t * .39, 1, color + 'aa');
      material(2, px, py - 15, 139, mirror + (.26 - t * .36) * facing, 1, .85);
      material(2, px + 4 * facing, py + 20, 112, mirror + (-.4 + t * .42) * facing, .89, .91);
      sparks(px + 32 * facing, py, 8, t, 5, '#c7e5ff', .7);
    } else if (e.id === 'armor' || e.id === 'counter') {
      const counter = e.id === 'counter';
      const travel = Math.sin(t * Math.PI / 2);
      const radius = counter ? 35 + 110 * travel : 78 - 50 * travel;
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4 + t * .6;
        material(counter ? 3 : 0, x + Math.cos(angle) * radius, y - (counter ? 26 : 63) + Math.sin(angle) * radius * .46,
          (counter ? 42 : 48) - 13 * t, angle + t * 1.6, counter ? .95 : .65, .74);
      }
      if (counter) {
        painted(0,x,y-45,70+travel*157,22+travel*17,-.14*facing,1-t,facing);
        ctx.lineWidth = 2;
        ellipse(x, y + 1, 25 + 112 * travel, 9 + 42 * travel, colors.cyanPale);
        sparks(x, y - 24, 18, t, 6, '#bdf8ff', 1.4);
      }
    } else if (e.id === 'riftCharge') {
      ctx.lineWidth = 2;
      ellipse(x, y, 70 + t * 177, 30 + t * 86, colors.violet);
      ellipse(x, y, 54 + t * 107, 21 + t * 48, colors.cyanPale);
    } else if (e.id === 'echo') {
      character('awakening', e.pose, x, y - (e.pose === 3 ? 13 : 4), facing, .37 * (1 - t), 1 + .25 * t, .98);
    } else if (e.id === 'dimension') {
      const angle = e.angle;
      const beamY = y - 59 + e.lane * .68;
      const burst = Math.sin(Math.min(1, t * 2.9) * Math.PI / 2);
      if (e.final) {
        ctx.lineWidth = 3;
        ellipse(x, y - 5, 35 + burst * 214, 10 + burst * 101, colors.pink);
        ellipse(x, y - 12, 30 + burst * 187, 6 + burst * 72, colors.cyanPale);
        for (let i = 0; i < 8; i++) {
          const angle = i * Math.PI / 4;
          const dx = Math.cos(angle);
          const dy = Math.sin(angle) * .43;
          const near = 25 + burst * 107;
          const far = near + (1 - t) * (55 + i % 3 * 16);
          line([[x + dx * near, y + dy * near], [x + dx * far, y + dy * far]], '#e0c7faa0', 2.4 - t);
        }
      }
      ctx.save();
      ctx.translate(x, beamY);
      ctx.rotate(angle);
      const length = (e.final ? 303 : 237) * (.66 + .34 * burst);
      const aperture = Math.sin(Math.PI*Math.min(1,t*(e.final?1.26:1.45)))**.75;
      painted(2,0,0,length*2,(e.final?88:32)*aperture+3,0,1);
      if (t < .18) line([[-length*.95,0],[length*.95,0]], '#f7edff', (1-t/.18)*(e.final?6:3)+1);
      ctx.restore();
      for (let i = 0; i < (e.final ? 15 : 6); i++) {
        const spin = i * 2.39996 + e.hit * .81;
        const d = (41 + i * 12) * (.46 + burst);
        material(5, x + Math.cos(spin) * d, beamY + Math.sin(spin) * d * .55,
          (e.final ? 45 : 29) * (1 - t * .6) + i % 4, spin + t * (i % 2 ? 3 : -2), .7 + i % 3 * .12, .82);
      }
      sparks(x, beamY, e.final ? 29 : 14, t, angle + e.hit, '#e3cdff', e.final ? 2.9 : 1.7);
    } else if (e.id === 'hit') {
      const strength = e.strength || 1;
      ctx.lineWidth = strength > 2 ? 2.5 : 1.5;
      const [px, py] = [x - 3 * facing, y - e.height];
      const flare = Math.max(0, 1 - t * 5);
      if (flare) {
        ctx.save();
        ctx.globalAlpha *= flare;
        const radius = 16 + strength * 5;
        const core = ctx.createRadialGradient(px, py, 1, px, py, radius);
        core.addColorStop(0, '#fff8e9');
        core.addColorStop(.24, '#c9efffe7');
        core.addColorStop(.7, '#908df8a0');
        core.addColorStop(1, '#908df800');
        ctx.fillStyle = core;
        ctx.fillRect(px - radius, py - radius, radius * 2, radius * 2);
        ctx.restore();
      }
      const accent = Math.max(0,1-t*2.2);
      const size = (39+strength*11)*(.72+Math.min(1,t*13)*.38);
      painted(1,px,py,size,size*.68,-.23*facing,accent**.8,facing);
      sparks(px, py, 5 + strength * 2, t, .8 * facing, '#ffdf9d', .68 + .21 * strength);
      sparks(x, y + 2, 4 + strength, t, .6, '#a6d2ca78', .93);
    } else {
      ctx.strokeStyle = e.id === 'enemyHit' ? '#ff9d87' : colors.orange;
      ctx.lineWidth = 2;
      polygon(x, y - 56, 8 + t * 26, 5, t * .7);
      ctx.stroke();
    }
    ctx.restore();
  }

  function draw(run, fraction = 1) {
    if (!materialCacheReady && materials.complete && materials.naturalWidth) {
      smallMaterials.drawImage(materials, 0, 0, 288, 144);
      materialCacheReady = true;
    }
    if (!cutInReady && portrait.complete && portrait.naturalWidth) bakeCutIn();
    const displayFraction = fraction;
    if (run.cutIn || run.outcome) fraction = 1;
    const offset = fraction - 1;
    const frame = run.frame + offset;
    const camera = blend(run.previousCamera, run.camera, fraction);
    ctx.save();
    if (run.player.action?.id === 'ult' && !reducedMotion.matches) {
      const action = run.player.action;
      const clock = action.age + (run.cutIn || run.player.stop ? 0 : offset);
      const enter = Math.max(0, Math.min(1,clock/8,(skills.ult.duration-clock)/16));
      const strike = Math.max(0,1-Math.abs(clock-61)/9);
      const zoom = 1 + enter*.065 + strike*strike*.046;
      const focus = Math.max(100, Math.min(width-100, action.originX-camera));
      const pivotY = action.originY - 64;
      ctx.translate(focus,pivotY);
      ctx.scale(zoom,zoom);
      ctx.translate(-focus,-pivotY);
    }
    background(run, camera);
    if (run.player.action?.id === 'ult' && !run.cutIn) {
      const age = run.player.action.age;
      ctx.globalAlpha = Math.max(0, Math.min(age * .023, (skills.ult.duration - age) * .023, .38));
      ctx.fillStyle = '#0d0c2e';
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = 1;
    }
    ctx.save();
    const impulse = !reducedMotion.matches && run.impact;
    const age = impulse ? Math.max(0, impulse.age + offset) : 0;
    const decay = (1 - age / 12) ** 2;
    const drift = impulse ? Math.cos(age * 1.09) * impulse.strength * decay * impulse.facing : 0;
    ctx.translate(-camera + drift, impulse ? Math.sin(age * 1.15) * impulse.strength * .33 * decay : 0);
    drawDomain(run, offset);
    for (const e of run.effects) {
      if (e.x < camera-330 || e.x > camera+width+330) continue;
      if (e.id === 'echo') drawEffect(e,offset);
      if ((e.id === 'dimension' && e.final) || e.id === 'combo2' || e.id === 'counter') drawWake(e,offset);
    }
    const actors = [...run.enemies, run.player].sort((a, b) => a.y - b.y);
    for (const actor of actors) {
      const x = blend(actor.previousX, actor.x, fraction);
      const y = blend(actor.previousY, actor.y, fraction);
      if (x < camera - 105 || x > camera + width + 105) continue;
      if (actor === run.player) drawPlayer(actor, frame, x, y, fraction);
      else drawEnemy(actor, frame, x, y, fraction);
    }
    for (const e of run.effects) {
      if (e.id !== 'echo' && e.x > camera - 330 && e.x < camera + width + 330) drawEffect(e, offset);
    }
    ctx.restore();
    ctx.restore();
    if (run.cutIn) drawCutIn(run.cutIn, displayFraction);
  }

  return { draw };
}
