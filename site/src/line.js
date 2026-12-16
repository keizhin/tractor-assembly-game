import { assets, rules } from './config.js?v=93264e29dfb1';
import { image, rect, circle, polygon, tractor, person } from './art.js?v=93264e29dfb1';

import { conveyor as line, bodyEdges } from './conveyor.js?v=93264e29dfb1';

const { width, height, left, right, beltY, spriteScale } = line;
const walkingFrames = ['walk0','walkPassing0','walk1','walkPassing1'];
const stride = 26;
const playerToolPoses = ['rearHammer', 'rearPliers', 'rear1', 'rearSocket', 'rearPhillips'];
const mix = (from, to, p) => from + (to - from) * p;
const clamp = value => Math.max(0, Math.min(1, value));
const smooth = value => { const t = clamp(value); return t * t * (3 - 2 * t); };
const modulo = (value, cycle) => ((value % cycle) + cycle) % cycle;

const stations = {
  upstream:{ from:786, to:980, contact:187, pose:'crouch' },
  downstream:{ from:64, to:220, contact:194, pose:'inspect' }
};

export function stationWorker(vehicles, key) {
  const { from, to, contact, pose } = stations[key];
  const contacts = vehicles.map(({car,x}) => x + bodyEdges(car.model.id).front + contact);
  const work = contacts.find(x => x >= from && x <= to);
  if (work !== undefined) return { x:work, pose, working:true };
  const last = contacts.findLast(x => x < from);
  const walked = last === undefined ? to - from : Math.min(to - from, (from - last) * 1.8);
  const moving = walked > 0 && walked < to - from;
  const frame = Math.floor(walked * walkingFrames.length / stride) % walkingFrames.length;
  return { x:from + walked, pose:moving ? walkingFrames[frame] : 'ready', working:false };
}

export function upstreamWorker(vehicles, game) {
  const normal = stationWorker(vehicles, 'upstream');
  if (!game.car.delayed || game.position >= rules.delayEnd) return normal;
  const contact = game.car.anchor - game.lineDistance +
    bodyEdges(game.car.model.id).front + stations.upstream.contact;
  const p = game.position;
  if (contact >= stations.upstream.from) return normal;
  if (p < .10) return { x:contact, pose:'crouch', working:true };
  return { x:mix(contact, normal.x, smooth((p - .10) / (rules.delayEnd - .10))),
    pose:'retreat', working:false };
}

function layer(canvas) {
  const ctx = canvas.getContext('2d');
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  ctx.filter = 'none';
  ctx.clearRect(0, 0, width, height);
  return ctx;
}

function backdrop(ctx) {
  if (!image(ctx, assets.lineBackground, 0, 0, width, height)) {
    image(ctx, assets.background, 0, 0, width, height);
  }
  // Keep the existing floor from the bottom 30% of the background.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height * .7);
  ctx.clip();
  image(ctx, assets.lineWalls, 0, 0, width, height);
  ctx.restore();
  // Continue the sector lines on the floor in front of the conveyor only.
  for (const [x, outward] of [[left, -1], [right, 1]]) {
    for (const [offset, color] of [[0, '#cf4a38'], [8 * outward, '#2387bb']]) {
      const edge = x + offset;
      polygon(ctx, color, [[edge,350], [edge+4,350], [edge+4+outward*42,400], [edge+outward*42,400]]);
    }
  }
}

function belt(ctx, distance) {
  const customBelt = assets.belt;
  if (customBelt) {
    const offset = modulo(distance, width);
    if (image(ctx, customBelt, offset - width, beltY, width, 38)) {
      image(ctx, customBelt, offset, beltY, width, 38);
      return;
    }
  }
  rect(ctx,'#283035',0,beltY,width,34);
  const offset = modulo(distance, 28);
  for (let i = -1; i <= 36; i++) {
    const x = offset + i*28;
    polygon(ctx,'#5d686e',[[x,beltY+2],[x+25,beltY+2],[x+20,beltY+28],[x-5,beltY+28]]);
    polygon(ctx,'#889397',[[x,beltY+2],[x+25,beltY+2],[x+25,beltY+4],[x,beltY+4]]);
  }
  rect(ctx,'#151f25',0,beltY+29,width,8);
  for (let x = 0; x < width; x += 25) {
    polygon(ctx,'#dfb63d',[[x,beltY+30],[x+10,beltY+30],[x+5,beltY+36],[x-5,beltY+36]]);
  }
}

function bonnetAmount(car, time) {
  return car?.done ? clamp((time - car.closedAt) / rules.bonnet) : 0;
}

function lineCar(ctx, id, x, closed, ghost = false) {
  if (x < -185 || x > width + 185) return;
  ctx.save();
  if (ghost) ctx.globalAlpha *= .26;
  tractor(ctx, id, x, beltY + 11, spriteScale, closed);
  ctx.restore();
}

const workerGroundY = 345;
const workerHeightCm = { player:170, upstream:165, downstream:180 };
const playerScale = 1.50;

function workerScale(key) {
  return playerScale * workerHeightCm[key] / workerHeightCm.player;
}

function worker(ctx, key, x, pose) {
  return person(ctx, key, x, workerGroundY, workerScale(key), pose, true);
}

export function playerAtWork(game, ownX) {
  const offset = 30;
  const readyX = right - offset;
  if (game.bonus) return { x:485, pose:'' };
  const finished = game.car.done ? game.car : game.previousCar;
  if (finished?.closedDistance === undefined) return { x:ownX - offset, pose:'' };

  const startX = finished.anchor - finished.closedDistance - offset;
  const distance = Math.max(0, readyX - startX);
  const age = game.clock - finished.closedAt;
  const walked = Math.min(distance, age * rules.returnWalkSpeed);
  if (walked < distance) {
    const frame = Math.floor(walked * walkingFrames.length / stride) % walkingFrames.length;
    return { x:startX + walked, pose:walkingFrames[frame] };
  }
  if (finished === game.car) return { x:readyX, pose:'' };

  const joinAge = Math.min(game.elapsed, age - distance / rules.returnWalkSpeed);
  return { x:mix(readyX, ownX - offset, smooth(joinAge / rules.returnJoin)), pose:'' };
}

export function paintLine(canvases, game, feedback) {
  const bonus = game.bonus;
  const time = game.clock;
  const sceneTime = bonus ? time - (rules.bonusTime - bonus.left) : time;
  const entries = game.normalVehicles();
  const ownX = game.car.anchor - game.lineDistance;
  const arrival = bonus ? smooth((time - bonus.arrivedAt) / (rules.turn * .5)) : 0;
  const departure = bonus?.car.done ? 1 - bonus.switchIn / rules.turn : 0;
  const bonusX = bonus?.car.done ? 505 + 690 * departure : mix(-170, 505, arrival);
  const bg = layer(canvases.background);
  const conveyor = layer(canvases.belt);
  const vehicles = layer(canvases.vehicles);
  const people = layer(canvases.people);
  const effects = layer(canvases.effects);

  if (bonus) for (const ctx of [bg, conveyor, vehicles, people]) ctx.filter = 'grayscale(1)';
  backdrop(bg);
  belt(conveyor, -game.lineDistance + (bonus ? (rules.bonusTime - bonus.left) * .65 : 0));
  for (const {car, x} of entries) {
    const {front, rear} = bodyEdges(car.model.id);
    if (x + rear < 0 || x + front > width || (bonus && car === game.car)) continue;
    lineCar(vehicles, car.model.id, x, bonnetAmount(car, sceneTime));
  }
  if (bonus) {
    vehicles.filter = 'none';
    if (departure > 0) lineCar(vehicles, bonus.car.model.id, bonusX - 75, 1, true);
    lineCar(vehicles, bonus.car.model.id, bonusX, bonus.car.done ? 1 : 0);
  }

  const reaction = sceneTime < game.reactionUntil;
  const down = stationWorker(entries, 'downstream');
  const up = upstreamWorker(entries, game);
  const stance = (state, terminal) => {
    const pose = terminal ?? (reaction ? 'surprised' : state.pose);
    if (pose === 'ready') return '';
    if (state.working && !reaction && !terminal) return 'rear' + (Math.floor(game.lineDistance / 9) % 2);
    return pose;
  };
  const downPose = stance(down, (game.over && !game.timeUp) || sceneTime < game.downstreamAngryUntil ? 'angry' : undefined);
  const upPose = stance(up);
  worker(people, 'downstream', down.x, downPose);
  worker(people, 'upstream', up.x, upPose);
  if (reaction) {
    for (const [key, x] of [['downstream', down.x], ['upstream', up.x]]) {
      const y = workerGroundY - 103 * workerScale(key);
      rect(effects,'#ffe27c',x-1,y,3,10);
      rect(effects,'#ffe27c',x-1,y+13,3,3);
    }
  }
  people.filter = 'none';
  const workAge = feedback?.car === game.activeCar ? time - feedback.startedAt : Infinity;
  const player = playerAtWork(game, ownX);
  const activeWork = !game.over && workAge < rules.workPose && (bonus || !game.car.done);
  const workX = player.x + (activeWork ? 5 : 0);
  const atVehicle = bonus ? !bonus.car.done : !game.car.done && !game.car.missed && !game.occupied;
  const workPose = game.over && !game.timeUp ? 'sad' : player.pose || (atVehicle ? (activeWork ? playerToolPoses[feedback.tool] : 'rear0') : '');
  const illustratedTool = worker(people, 'player', workX, workPose);

  const freezeAge = bonus ? rules.bonusTime - bonus.left - rules.clockStop : Infinity;
  if (freezeAge >= 0 && freezeAge < rules.timeStopEffect) {
    const phase = freezeAge / rules.timeStopEffect;
    effects.save();
    effects.globalAlpha = (1 - phase) * (game.settings.flash ? .77 : .39);
    effects.strokeStyle = '#dbd0ff';
    effects.lineWidth = 1.6;
    for (let ring=0; ring<3; ring++) {
      effects.beginPath();
      effects.ellipse(505,236,45+phase*335+ring*19,23+phase*103+ring*12,0,0,Math.PI*2);
      effects.stroke();
    }
    effects.restore();
  }
  if (bonus && !image(effects, assets.speed, 0, 0, width, height)) {
    for (let i = 0; i < 13; i++) {
      const x = modulo(time * (.42 + i % 3 * .18) + i * 137, 1130) - 130;
      rect(effects, '#dcf8ff82', x, 116 + i * 16, 55 + 15 * (i % 5), 1.6);
    }
  }
  if (activeWork && workAge < rules.workSpark) {
    const elapsed = workAge / rules.workSpark;
    const x = workX - (illustratedTool ? 43 : 22), y = 242;
    effects.save();
    effects.globalAlpha = 1 - elapsed;
    if (!illustratedTool) {
      effects.save();
      effects.translate(workX - 10, y + 11);
      effects.rotate(-.42 + elapsed * .55);
      image(effects, assets.tools[feedback.tool], -14, -22, 29, 32);
      effects.restore();
    }
    for (let i = 0; i < 7; i++) {
      const angle = i * Math.PI * 2 / 7;
      const radius = 7 + 22 * elapsed;
      circle(effects, i % 2 ? '#fbc757' : '#fff7c9',
        x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, 2.2);
    }
    effects.restore();
  }
}
