import { assets, rules, tools } from './config.js?v=2ba44304a7cf';

const images = new Map();
function bitmapFor(url) {
  if (!url) return null;
  if (!images.has(url)) {
    const bitmap = new Image();
    bitmap.src = url;
    images.set(url, bitmap);
  }
  return images.get(url);
}

export function preloadArt(urls) {
  for (const url of urls) bitmapFor(url);
}

export function decodeArt(url) {
  return bitmapFor(url).decode();
}

export function image(ctx, url, x, y, w, h) {
  const bitmap = bitmapFor(url);
  if (!bitmap?.complete || !bitmap.naturalWidth) return false;
  ctx.drawImage(bitmap, x, y, w, h);
  return true;
}
export function rect(ctx, color, x, y, w, h) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}
export function circle(ctx, color, x, y, r) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color; ctx.fill();
}
export function polygon(ctx, color, points) {
  ctx.beginPath(); ctx.moveTo(...points[0]);
  points.slice(1).forEach(point => ctx.lineTo(...point));
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
}
export const tractorSprite = { left:-126, top:-175, width:252, height:178.5 };

export function tractor(ctx, id, x, y, size = 1, bonnet = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size, size);
  const skin = assets.tractors[id];
  const { left, top, width, height } = tractorSprite;
  const body = [left, top, width, height];
  if (bonnet >= 1 && image(ctx, skin.closed, ...body)) {
    ctx.restore();
    return;
  }
  if (image(ctx, skin.open, ...body)) {
    if (bonnet > 0) {
      ctx.globalAlpha *= bonnet;
      image(ctx, skin.closed, ...body);
    }
    ctx.restore();
    return;
  }
  const cab = [4, 7, 8, 9, 10].includes(id);
  const paint = { 1:'#ef702d', 2:'#dd5d23', 4:'#f4732f', 5:'#da5525', 7:'#f77d2f', 8:'#f06b26', 9:'#e95e22', 10:'#f5712b', 11:'#f67f33', 12:'#e65c21' }[id];
  rect(ctx, '#323741', -104, -49, 207, 32);
  rect(ctx, '#ac411b', -106, -59, 203, 22);
  rect(ctx, '#273238', -104, -90, 95, 45);
  for (let i = 0; i < 5; i++) rect(ctx, i % 2 ? '#626d70' : '#9da5a1', -96 + i * 16, -84, 11, 25);
  rect(ctx, '#313a3d', -20, -112, 7, 54);
  rect(ctx, '#252e34', 52, -89, 25, 24);
  if (cab) polygon(ctx, '#83a5ad', [[6,-128],[87,-128],[92,-64],[-4,-64]]);
  rect(ctx, '#29363b', 6, -136, 7, 71);
  rect(ctx, '#29363b', 81, -136, 8, 75);
  polygon(ctx, paint, [[0,-130],[6,-140],[90,-140],[101,-130]]);
  rect(ctx, '#b13b26', 14, -35, 37, 9);
  rect(ctx, '#db5d32', 18, -26, 29, 7);
  ctx.save(); ctx.globalAlpha *= bonnet;
  polygon(ctx, paint, [[-112,-83],[-99,-97],[-16,-97],[-3,-84],[-5,-54],[-112,-54]]);
  rect(ctx, '#ffd6a7', -108, -82, 15, 9);
  rect(ctx, '#9b351a', -108, -65, 95, 6);
  ctx.restore();
  for (const [wx, wy, r] of [[-77, -24, 26], [73, -36, 39]]) {
    circle(ctx, '#171e23', wx, wy, r);
    for (let i = 0; i < 12; i++) {
      ctx.save(); ctx.translate(wx, wy); ctx.rotate(i * Math.PI / 6);
      rect(ctx, '#41494b', -4, -r + 2, 8, 5); ctx.restore();
    }
    circle(ctx, '#697471', wx, wy, r * .56);
    circle(ctx, '#bbc0b1', wx, wy, r * .32);
    circle(ctx, '#535d59', wx, wy, r * .12);
  }
  ctx.restore();
}

const uniforms = { player: '#899392', upstream: '#477875', downstream: '#607277',
  rookie: '#ac7042', support: '#436c79', veteran: '#657768', mister: '#303e4e' };

// Transparent pixels below the soles, visible sprite height, and display height
// in units of the 768px player work frame. Display heights account for posture.
const workerFrames = {
  'player': [2, 264, 660],
  'upstream': [2, 264, 660],
  'downstream': [2, 264, 660],
  'downstream-angry': [13, 660, 660],
  'downstream-inspect': [13, 660, 660],
  'downstream-inspection-cheek': [13, 660, 660],
  'downstream-inspection-watch': [13, 660, 660],
  'downstream-surprised': [13, 660, 625],
  'downstream-walk0': [13, 660, 635],
  'downstream-walk1': [13, 660, 635],
  'downstream-walkPassing0': [13, 660, 650],
  'downstream-walkPassing1': [13, 660, 650],
  'downstream-work': [13, 660, 565],
  'player-spanner': [13, 660, 660],
  'player-phillips': [0, 525, 560],
  'player-pliers': [0, 517, 560],
  'player-rearSpannerReady': [13, 660, 660],
  'player-rear1': [13, 660, 660],
  'player-rearSpanner': [13, 660, 660],
  'player-rearPliers': [13, 660, 660],
  'player-rearSocket': [13, 660, 660],
  'player-rearPhillips': [13, 660, 660],
  'player-sad': [13, 660, 585],
  'player-socket': [0, 536, 635],
  'player-torque': [0, 537, 560],
  'player-walk0': [13, 660, 635],
  'player-walk1': [13, 660, 635],
  'player-walkPassing0': [13, 660, 650],
  'player-walkPassing1': [13, 660, 650],
  'upstream-crouch': [13, 660, 450],
  'upstream-rear0': [13, 660, 565],
  'upstream-rear1': [13, 660, 565],
  'upstream-retreat': [13, 660, 605],
  'upstream-surprised': [13, 660, 625],
  'upstream-walk0': [13, 660, 635],
  'upstream-walk1': [13, 660, 635],
  'upstream-walkPassing0': [13, 660, 650],
  'upstream-walkPassing1': [13, 660, 650],
  'upstream-work': [13, 660, 450],
};

export function workerSprite(key, pose) {
  const posePath = assets.poses[key]?.[pose];
  const path = posePath ?? assets.people[key];
  const frame = workerFrames[posePath ? key + '-' + pose : key];
  if (!frame) return;
  const [padding, visibleHeight, displayHeight] = frame;
  const sourceHeight = posePath ? 768 : 270;
  const scale = (129 / 768) * displayHeight / visibleHeight;
  const width = sourceHeight * (2 / 3) * scale;
  return { path, width, height:sourceHeight * scale, belowFeet:padding * scale };
}

function alignedWorker(ctx, key, pose) {
  const sprite = workerSprite(key, pose);
  if (!sprite) return false;
  const { path, width, height, belowFeet } = sprite;
  return image(ctx, path, -width / 2, belowFeet - height, width, height);
}

export function person(ctx, key, x, y, size = 1, pose = '', alignFeet = false) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size, size);
  if (alignFeet && alignedWorker(ctx, key, pose)) { ctx.restore(); return true; }
  if (image(ctx, assets.poses[key]?.[pose], -43, -129, 86, 129)) {
    ctx.restore();
    return true;
  }
  if (pose === 'sad') ctx.rotate(.18);
  if (pose === 'angry') ctx.rotate(-.13);
  if (pose === 'surprised') ctx.rotate(.12);
  if (!alignFeet && pose !== 'surprised' && key === 'upstream') ctx.scale(1, .72);
  if (image(ctx, assets.people[key], -30, -90, 60, 90)) { ctx.restore(); return; }
  const arm = ['angry', 'surprised'].includes(pose) ? -63 : -35;
  polygon(ctx, '#313b40', [[-14,-31],[13,-31],[15,-1],[5,0],[0,-23],[-5,0],[-15,0]]);
  polygon(ctx, uniforms[key], [[-13,-58],[10,-58],[19,-31],[-16,-30]]);
  polygon(ctx, uniforms[key], [[6,-56],[15,-55],[27,arm],[20,arm+6],[10,-43]]);
  circle(ctx, '#d7a780', 25, arm + 2, 4);
  circle(ctx, '#dfb08b', 0, -67, 11);
  circle(ctx, '#edf1ea', -1, -75, 13);
  rect(ctx, '#fffdf3', -16, -74, 31, 5);
  rect(ctx, '#303b40', 3, -67, key === 'support' ? 9 : 3, 2);
  ctx.restore();
}

export function toolArt(canvas, id) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (image(ctx, assets.tools[id], 0, 0, canvas.width, canvas.height)) return;
  ctx.save(); ctx.scale(canvas.width / 48, canvas.height / 48);
  ctx.translate(24, 24); ctx.rotate(-.55);
  const steel = '#cad6d3', teal = '#48b9ac';
  if (id === 0) {
    rect(ctx, steel, -2.5, -12, 5, 24);
    const jaw = [[-7,-21],[-3.5,-20],[-3.5,-15],[3.5,-15],[3.5,-20],[7,-21],[8,-15],[4,-10],[-4,-10],[-8,-15]];
    polygon(ctx, steel, jaw);
    polygon(ctx, steel, jaw.map(([x,y]) => [-x,-y]));
  } else if (id === 1) {
    polygon(ctx, steel, [[-7,-18],[-2,-7],[2,-7],[7,-18],[8,-5],[0,4],[-8,-5]]);
    polygon(ctx, '#de7950', [[0,-2],[4,0],[10,16],[5,18],[0,5],[-5,18],[-10,16],[-4,0]]);
  } else if (id === 2) {
    circle(ctx, steel, 0, -12, 7); circle(ctx, '#324a52', 0, -12, 3);
    rect(ctx, steel, -2, -7, 4, 22);
    rect(ctx, '#d6a864', -4, 7, 8, 12);
  } else if (id === 4) {
    rect(ctx, teal, -12, -7, 24, 8);
    circle(ctx, '#202e34', -10, -3, 4);
    polygon(ctx, '#202e34', [[-13,0],[-7,0],[-10,13],[-17,13]]);
    rect(ctx, steel, 12, -4, 9, 3);
  } else {
    rect(ctx, teal, -13, -10, 22, 11);
    rect(ctx, '#202e34', -9, 0, 10, 16);
    rect(ctx, teal, -13, 13, 18, 5);
    rect(ctx, steel, 9, -8, 9, 7);
  }
  ctx.restore();
}

export function render(canvas, game, settings) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const sx = width / 1000, sy = height / 400;
  ctx.setTransform(sx, 0, 0, sy, 0, 0);
  const bonus = game?.bonus;
  const time = game?.clock ?? 0;
  const p = game?.position ?? .38;
  const x = bonus
    ? bonus.car.done ? 500 + (1 - bonus.switchIn / rules.turn) * 550
      : 500 - 550 * Math.max(0, 1 - (time - bonus.arrivedAt) / (rules.turn / 2))
    : 735 - p * 470;
  ctx.save();
  if (bonus) ctx.filter = 'grayscale(1)';
  if (!image(ctx, assets.background, 0, 0, 1000, 400)) {
    rect(ctx, '#d5ded9', 0, 0, 1000, 188);
    rect(ctx, '#283c43', 0, 0, 1000, 22);
    rect(ctx, '#bdcac4', 0, 24, 1000, 19);
    for (let i = 0; i < 5; i++) {
      rect(ctx, '#f7fff1', i * 208 + 20, 31, 125, 5);
      rect(ctx, '#b0bfba', i * 208 + 30, 75, 103, 61);
      rect(ctx, '#9baaab', i * 208 + 40, 85, 83, 40);
    }
    const floor = ctx.createLinearGradient(0, 162, 0, 400);
    floor.addColorStop(0, '#d4d0bb'); floor.addColorStop(1, '#fff3d6');
    rect(ctx, floor, 0, 161, 1000, 239);
  }
  if (!image(ctx, assets.belt, 0, 254, 1000, 56)) {
    rect(ctx, '#3a4749', 0, 254, 1000, 56);
    const offset = (time / (bonus ? 4 : -19)) % 37;
    for (let i = -2; i < 30; i++) {
      polygon(ctx, '#616e6e', [[i*37+offset,255],[i*37+offset+15,255],
        [i*37+offset+37,302],[i*37+offset+22,302]]);
    }
    rect(ctx, '#243236', 0, 302, 1000, 9);
  }
  rect(ctx, '#ae5143', 258, 322, 7, 78);
  rect(ctx, '#49788e', 736, 322, 7, 78);
  rect(ctx, '#d455472a', 265, 312, 94, 88);
  if (game?.warning && (!settings.flash || Math.floor(time / 170) % 2 === 0)) {
    if (!image(ctx, assets.warning, 265, 309, 94, 91)) rect(ctx, '#e6374275', 265, 309, 94, 91);
  }
  if (bonus && !image(ctx, assets.speed, 0, 0, 1000, 400)) {
    for (let i = 0; i < 16; i++) {
      const lineX = (time * (.4 + i % 3 * .4) + i * 137) % 1130 - 130;
      rect(ctx, '#ffffff57', lineX, 123 + i * 15, 80 + 10 * (i % 5), 2);
    }
  }
  tractor(ctx, 3, 110, 276, .70, 1);
  tractor(ctx, 2, 903, 276, .74, 0);
  person(ctx, 'downstream', 126, 258, .9, game?.over ? 'angry' : '');
  const normalOccupied = game?.car.delayed && p < rules.delayEnd;
  person(ctx, 'upstream', normalOccupied ? 739 - p * 470 + 26 : 922, 248, .96,
    game && time < game.reactionUntil ? 'surprised' : 'crouch');
  ctx.restore();

  const car = game?.activeCar;
  const model = car?.model.id ?? 4;
  const closed = car?.done ? Math.min(1, (time - car.closedAt) / rules.bonnet) : 0;
  if (bonus && car.done) {
    ctx.save(); ctx.globalAlpha = .23; tractor(ctx, model, x - 55, 280, 1.05, 1); ctx.restore();
  }
  tractor(ctx, model, x, 280, 1.05, car ? closed : 1);
  person(ctx, 'player', (bonus ? 500 : x) - 19, 296, 1, game?.over ? 'sad' : '');
  if (game?.healedAt !== undefined && time - game.healedAt < 600) image(ctx, assets.recovery, 390, 135, 220, 155);
}

export const toolNames = ['スパナ', 'ラジペン', 'トルクレンチ', 'ソケット', 'プラスビット'];

export function toolIcon(id) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 48;
  canvas.dataset.toolIcon = id;
  toolArt(canvas, id);
  const bitmap = bitmapFor(assets.tools[id]);
  if (bitmap && !bitmap.complete) bitmap.addEventListener('load', () => toolArt(canvas, id), { once:true });
  return canvas;
}

export function toolStep(id) {
  const step = document.createElement('span');
  step.className = 'step';
  step.title = tools[id].name;
  step.setAttribute('aria-label', tools[id].name);
  step.append(toolIcon(id));
  return step;
}

export function toolButton(tool, keyboard = false) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'tool';
  button.dataset.gesture = tool.gesture;
  const tap = tool.gesture === 'tap';
  button.setAttribute('aria-label', tool.name + (tap ? ' タッチ' : ' 上フリック'));
  const label = document.createElement('span');
  label.innerHTML = toolNames[tool.id] + '<small>' + (tap
    ? '<b class="gesture-symbol" aria-hidden="true">●</b> タッチ'
    : '<b class="gesture-symbol" aria-hidden="true">↑</b> フリック') +
    (keyboard ? ' <kbd>' + (tool.id + 1) + '</kbd>' : '') + '</small>';
  button.append(toolIcon(tool.id), label);
  return button;
}

// Keep dialogue outside the controls and vehicle silhouettes, then aim the tail
// from the edge of the chosen bubble toward the speaker's head.
export function placeSpeechBubble(stage, bubble, xPercent, yPercent, obstacles = [], preferredGap = 14) {
  const frame = stage.getBoundingClientRect();
  if (!frame.width || !frame.height) return;
  const bounds = bubble.getBoundingClientRect();
  const speakerX = frame.width * xPercent / 100;
  const speakerY = frame.height * yPercent / 100;
  const inset = 3;
  const avoid = [...obstacles, ...Array.from(stage.querySelectorAll(
    '.sequence:not([hidden]), .overtime-mecha-hud:not([hidden]), .stations span'
  ), node => node.getBoundingClientRect())];
  const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
  const rows = [speakerY - bounds.height - preferredGap, frame.height * .25, frame.height * .15, frame.height * .36, inset];
  const centers = [speakerX, speakerX - bounds.width * .58, speakerX + bounds.width * .58,
    frame.width * .18, frame.width * .82];
  let best;
  for (const row of rows) for (const center of centers) {
    const x = clamp(center - bounds.width / 2, inset, frame.width - bounds.width - inset);
    const y = clamp(row, inset, frame.height - bounds.height - inset);
    const overlap = avoid.reduce((area, rect) => area +
      Math.max(0, Math.min(x + bounds.width + 4, rect.right - frame.left) - Math.max(x - 4, rect.left - frame.left)) *
      Math.max(0, Math.min(y + bounds.height + 7, rect.bottom - frame.top) - Math.max(y - 4, rect.top - frame.top)), 0);
    const score = overlap * 10000 + Math.hypot(x + bounds.width / 2 - speakerX, y + bounds.height - speakerY);
    if (!best || score < best.score) best = { x, y, score };
  }
  const tailX = clamp(speakerX - best.x, 7, bounds.width - 7);
  const tailY = speakerY < best.y + bounds.height / 2 ? 0 : bounds.height;
  const angle = Math.atan2(speakerY - best.y - tailY, speakerX - best.x - tailX) * 180 / Math.PI - 90;
  bubble.style.setProperty('--bubble-left', best.x + 'px');
  bubble.style.setProperty('--bubble-top', best.y + 'px');
  bubble.style.setProperty('--tail-x', tailX + 'px');
  bubble.style.setProperty('--tail-y', tailY + 'px');
  bubble.style.setProperty('--tail-angle', angle + 'deg');
}
