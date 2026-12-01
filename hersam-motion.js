'use strict';

// Painted pieces come from the same stance, including the folds at the knee and the soles.
// Each pivot is in that original 224 × 216 cell. Masks are baked once, never per frame.
function createHersamMotion(ctx, sheet) {
  const masks = {
    thigh: [[99,103],[116,100],[127,104],[139,111],[150,119],[158,129],[160,135],[158,141],[150,145],[141,142],[131,137],[112,128],[103,121],[99,117]],
    shin: [[139,136],[149,131],[157,132],[160,138],[159,150],[159,163],[161,177],[163,183],[157,187],[142,188],[140,181],[139,168],[136,156],[136,147]],
    shoe: [[141,183],[150,182],[160,180],[164,186],[169,188],[177,190],[181,193],[181,200],[140,200]],
    tail: [[85,94],[107,92],[108,100],[96,115],[85,130],[75,147],[66,161],[62,167],[53,157],[50,149],[55,136],[69,116]],
    lining: [[106,120],[119,128],[130,134],[130,149],[127,165],[126,170],[119,166],[109,161],[103,160],[96,164],[85,162],[93,149]],
    hip: [[96,94],[126,95],[131,105],[139,113],[133,122],[117,121],[106,116],[96,123],[87,122],[88,110]],
    chest: [[80,53],[92,44],[105,43],[111,32],[112,24],[145,21],[147,49],[132,57],[139,58],[142,68],[134,87],[129,99],[132,105],[124,107],[99,105],[86,99],[85,89],[79,77]],
    farArm: [[132,54],[143,59],[152,71],[176,64],[177,87],[164,93],[153,102],[140,102],[128,97],[124,89],[128,70]],
    nearArm: [[68,64],[74,49],[89,42],[104,43],[102,62],[97,76],[105,77],[112,72],[124,72],[126,88],[119,91],[109,92],[106,96],[86,98],[75,96],[68,90],[67,84],[70,75]],
  };
  let pieces;
  function bake(name, shaded = false) {
    const points = masks[name];
    const left = Math.min(...points.map(p => p[0])) - 1;
    const top = Math.min(...points.map(p => p[1])) - 1;
    const tile = document.createElement('canvas');
    tile.width = Math.max(...points.map(p => p[0])) - left + 2;
    tile.height = Math.max(...points.map(p => p[1])) - top + 2;
    const c = tile.getContext('2d');
    c.translate(-left, -top);
    c.beginPath();
    points.forEach(([x,y], i) => i ? c.lineTo(x,y) : c.moveTo(x,y));
    c.closePath();
    c.clip();
    c.drawImage(sheet, 0, 0);
    if (shaded) {
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = '#17152a55';
      c.fillRect(left, top, tile.width, tile.height);
    }
    return { tile, left, top };
  }

  function piece(name, x, y, pivotX, pivotY, angle = 0, scaleX = 1, scaleY = 1) {
    const { tile, left, top } = pieces[name];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scaleX, scaleY);
    ctx.drawImage(tile, left - pivotX, top - pivotY);
    ctx.restore();
  }

  function bone(name, x, y, endX, endY, pivotX, pivotY, restX, restY) {
    const dx = endX - x, dy = endY - y;
    const stretch = Math.hypot(dx,dy) / Math.hypot(restX,restY);
    const angle = Math.atan2(dy,dx) - Math.atan2(restY,restX);
    piece(name, x, y, pivotX, pivotY, angle, stretch, stretch);
  }

  function leg(far, hipX, hipY, foot) {
    const prefix = far ? 'far' : '';
    const angle = foot.roll;
    const ankleX = foot.x + 11 * Math.sin(angle);
    const ankleY = foot.y - 11 * Math.cos(angle);
    const dx = ankleX - hipX, dy = ankleY - hipY;
    const length = Math.max(1, Math.hypot(dx,dy));
    // Analytic two-link chain with a forward knee. The heel is the constraint.
    const bend = Math.sqrt(Math.max(0, 46.5 * 46.5 - length * length / 4));
    const kneeX = (hipX + ankleX) / 2 + dy / length * bend;
    const kneeY = (hipY + ankleY) / 2 - dx / length * bend;
    bone(prefix+'shin', kneeX, kneeY, ankleX, ankleY, 150,138, 2,48);
    bone(prefix+'thigh', hipX, hipY, kneeX, kneeY, 111,109, 39,29);
    piece(prefix+'shoe', foot.x, foot.y, 152,197,angle);
  }

  return function draw(player, x, y, frame, fraction) {
    if (!sheet.naturalWidth) return;
    if (!pieces) {
      pieces = {};
      for (const name of Object.keys(masks)) pieces[name] = bake(name);
      for (const name of ['thigh','shin','shoe','tail']) pieces['far'+name] = bake(name,true);
    }
    const gait = player.gait;
    const facing = player.facing, scale = .8;
    const lerp = (from,to) => from + (to-from)*fraction;
    const feet = gait.feet.map(f => {
      const ground = (lerp(f.py,f.y) - y) / scale;
      return { x:(lerp(f.px,f.x)-x)*facing/scale, y:ground-lerp(f.plift,f.lift)/scale,
        ground, lift:lerp(f.plift,f.lift), roll:lerp(f.proll,f.roll) };
    });
    const swing = Math.max(-1, Math.min(1,(feet[1].x - feet[0].x - 20) / 86));
    const raised = Math.max(feet[0].lift, feet[1].lift) / 14;
    const breath = Math.sin(frame * .061) * .65;
    const hipY = -92 - raised * 2.6 + breath + (feet[0].ground + feet[1].ground) * .16;
    const lean = gait.moving ? .045 * Math.abs(gait.dx) : 0;
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(scale*facing, scale);
    ctx.imageSmoothingEnabled = true;
    piece('lining', -3,hipY+9, 109,121, .18+swing*.062,1.22,1.08);
    piece('fartail', 4,hipY-8, 97,98, -.39 + swing*.08, .92,1.07);
    leg(true, -4,hipY+2, feet[0]);
    leg(false, 4,hipY, feet[1]);
    piece('hip', 0,hipY, 111,109);
    piece('tail', -8,hipY-9, 96,98, -.07 + swing*.085 - raised*.05);
    ctx.translate(0,hipY + 1);
    ctx.rotate(lean + swing*.013);
    piece('farArm', 22,-49, 133,59, -.09-swing*.22);
    piece('chest', 0,0, 111,109);
    piece('nearArm', -19,-56, 92,53, .02+swing*.24);
    ctx.restore();
  };
}
