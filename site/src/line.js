import { assets, rules, inspectorScene } from './config.js?v=2ba44304a7cf';
import { image, rect, circle, polygon, tractor, person } from './art.js?v=2ba44304a7cf';

import { conveyor as line, bodyEdges, crossing, tractorGroundY } from './conveyor.js?v=2ba44304a7cf';

const { width, height, left, right, beltY, spriteScale } = line;
const walkingFrames = ['walk0','walkPassing0','walk1','walkPassing1'];
const stride = 26;
export const playerWorkOffset = 30;
export const playerToolPoses = ['rearSpanner', 'rearPliers', 'rear1', 'rearSocket', 'rearPhillips'];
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

export function lineLayer(canvas) {
  const ctx = canvas.getContext('2d');
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  ctx.filter = 'none';
  ctx.clearRect(0, 0, width, height);
  return ctx;
}

export function paintFactory(ctx, background) {
  if (!image(ctx, background, 0, 0, width, height)) paintNormalFactory(ctx);
  // Continue the sector lines on the floor in front of the conveyor only.
  for (const [x, outward] of [[left, -1], [right, 1]]) {
    for (const [offset, color] of [[0, '#cf4a38'], [8 * outward, '#2387bb']]) {
      const edge = x + offset;
      polygon(ctx, color, [[edge,350], [edge+4,350], [edge+4+outward*42,400], [edge+outward*42,400]]);
    }
  }
}

function paintNormalFactory(ctx) {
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
}

export function paintConveyor(ctx, distance) {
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
  tractor(ctx, id, x, tractorGroundY, spriteScale, closed);
  ctx.restore();
}

export const workerGroundY = 345;
const workerHeightCm = { player:171, upstream:165, downstream:180, inspector:165, adjuster:168, veteran:188, rookie:168, support:174, mister:178 };
const playerScale = 1.50;

export function workerScale(key) {
  return playerScale * workerHeightCm[key] / workerHeightCm.player;
}

function worker(ctx, key, x, pose) {
  return person(ctx, key, x, workerGroundY, workerScale(key), pose, true);
}

export function returnToWork(startX, age, nextX, nextAge) {
  const readyX = right - playerWorkOffset;
  const distance = Math.max(0, readyX - startX);
  const walked = Math.min(distance, Math.max(0, age) * rules.returnWalkSpeed);
  if (walked < distance) {
    const frame = Math.floor(walked * walkingFrames.length / stride) % walkingFrames.length;
    return { x:startX + walked, pose:walkingFrames[frame] };
  }
  if (nextX === undefined) return { x:readyX, pose:'' };
  const joinAge = Math.min(nextAge, age - distance / rules.returnWalkSpeed);
  return { x:mix(readyX, nextX, smooth(joinAge / rules.returnJoin)), pose:'' };
}

export function playerAtWork(game, ownX) {
  if (game.bonus) return { x:485, pose:'' };
  const current = game.car;
  const finished = current.done || current.missed ? current : game.previousCar;
  const nextX = ownX - playerWorkOffset;
  const returnedAt = finished?.closedDistance !== undefined ? finished.closedAt : finished?.missedAt;
  if (returnedAt === undefined) return { x:nextX, pose:'' };

  const startX = (finished.closedDistance === undefined ? left : finished.anchor - finished.closedDistance) - playerWorkOffset;
  return returnToWork(startX, game.clock - returnedAt, finished === current ? undefined : nextX, game.elapsed);
}

function inspectionActor(scene, normalX) {
  const { age, downX } = scene;
  const settledX = Math.max(100, downX);
  const target = settledX - 53;
  const leaving = age >= inspectorScene.retreat;
  const approaching = age < inspectorScene.slap;
  const walkAge = leaving ? age - inspectorScene.retreat : age;
  const walkFraction = leaving ? clamp(walkAge / (inspectorScene.end - inspectorScene.retreat)) :
    clamp(age / inspectorScene.slap);
  const offscreen = -62;
  const x = leaving ? mix(target, offscreen, walkFraction) : mix(offscreen, target, walkFraction);
  const downAt = approaching ? mix(downX, settledX, smooth(walkFraction)) :
    mix(settledX, normalX, smooth((age - inspectorScene.end + 230) / 230));
  const pose = approaching || leaving ? 'walk' + Math.floor(walkAge / 132) % 2 :
    scene.phase === 'dialogue' ? 'talk' : scene.phase;
  return { x, downAt, pose, leaving };
}

function paintInspection(ctx, effects, actor, scene, flash) {
  const frameSize = 129 * workerScale('inspector');
  ctx.save();
  ctx.translate(actor.x, workerGroundY);
  if (actor.leaving) ctx.scale(-1,1);
  image(ctx, assets.inspectorPoses[actor.pose], -frameSize / 2, -frameSize * (755 / 768), frameSize, frameSize);
  ctx.restore();

  const { age, phase } = scene;
  if (phase === 'slap' && flash) {
    const progress = (age - inspectorScene.slap) / (inspectorScene.dialogue - inspectorScene.slap);
    const radius = 9 + progress * 10;
    effects.save();
    effects.globalAlpha = 1 - progress;
    polygon(effects, '#ffe48b', Array.from({length:16}, (_,i) => {
      const angle = i * Math.PI / 8;
      const length = radius * (i % 2 ? .38 : 1);
      return [actor.downAt - 7 + Math.cos(angle) * length, 201 + Math.sin(angle) * length];
    }));
    effects.restore();
  }
  if (phase === 'kiss') {
    const progress = (age - inspectorScene.kiss) / (inspectorScene.retreat - inspectorScene.kiss);
    effects.save();
    effects.globalAlpha = 1 - progress * .75;
    effects.font = 'bold 22px sans-serif';
    effects.fillStyle = '#ff87bc';
    effects.fillText('♥', actor.x + 20 + progress * 95, 205 - progress * 28);
    effects.restore();
  }
}

const adjusterStation = { x:945, ground:287, operateX:893, entranceX:1038 };
const adjusterTiming = { arrive:530, point:800, operate:1080, reset:280, nod:540, leave:1430 };

function paintAdjustmentStation(ctx, game, time) {
  const { x, ground, operateX, entranceX } = adjusterStation;
  const { arrive, point, operate, reset, nod, leave } = adjusterTiming;
  const scene = game.adjustmentScene;
  const adjusted = game.conveyorSpeedFactor !== 1;
  let actorX = operateX;
  let pose;
  if (scene && !game.over) {
    const age = time - scene.startedAt;
    if (scene.restoredAt === undefined) {
      if (age < arrive) {
        actorX = mix(entranceX, operateX, smooth(age / arrive));
        pose = 'walk' + Math.floor(age / 100) % 2;
      } else {
        pose = age < point ? 'point' : age < operate ? 'lever' : 'watch';
      }
    } else {
      const recoveryAge = time - scene.restoredAt;
      if (recoveryAge < reset) pose = 'lever';
      else if (recoveryAge < nod) pose = 'nod';
      else if (recoveryAge < leave) {
        actorX = mix(operateX, entranceX, smooth((recoveryAge - nod) / (leave - nod)));
        pose = 'walk' + Math.floor((recoveryAge - nod) / 105) % 2;
      }
    }
  }
  if (pose) {
    const frameSize = 129 * workerScale('adjuster') * .84;
    ctx.save();
    const poseOffset = pose === 'point' ? -18 : pose === 'lever' ? 19 : 0;
    ctx.fillStyle = '#29394438';
    ctx.beginPath();
    ctx.ellipse(actorX, ground, pose.startsWith('walk') ? 25 : 14, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(actorX + poseOffset, ground);
    if (pose.startsWith('walk') && scene.restoredAt === undefined) ctx.scale(-1, 1);
    image(ctx, assets.adjusterPoses[pose], -frameSize / 2, -frameSize * (755 / 768), frameSize, frameSize);
    ctx.restore();
  }

  polygon(ctx, '#293944', [[x-3,ground-51],[x+30,ground-51],[x+37,ground-41],[x+37,ground],[x-8,ground],[x-8,ground-39]]);
  rect(ctx, '#506570', x-5, ground-39, 33, 36);
  rect(ctx, '#344853', x-1, ground-32, 25, 18);
  rect(ctx, '#708590', x+17, ground-28, 4, 8);
  polygon(ctx, '#879aa4', [[x-3,ground-51],[x+30,ground-51],[x+36,ground-40],[x-8,ground-40]]);
  rect(ctx, '#1c2a31', x-1, ground-47, 15, 5);

  const leverX = adjusted ? x-10 : x+5;
  polygon(ctx, '#23323a', [[x+4,ground-45],[x+8,ground-45],[leverX+2,ground-67],[leverX-2,ground-67]]);
  circle(ctx, '#17252b', leverX, ground-68, 5);
  rect(ctx, '#263740', x+21, ground-56, 13, 6);
  const lamp = adjusted ? '#ffc452' : '#60d6a0';
  rect(ctx, lamp, x+23, ground-68, 9, 12);
  circle(ctx, lamp, x+27.5, ground-68, 4.5);
  rect(ctx, adjusted ? '#ffeeab' : '#b3f8d3', x+24, ground-68, 2, 9);
  return pose ? actorX : operateX;
}

function paintVeteran(people, background, game, time) {
  const scene = game.veteranScene;
  if (!scene || game.over) return;
  const car = scene.second ?? scene.first;
  const age = time - car.closedAt;
  const workX = car.anchor - game.lineDistance - 66;
  const waitingX = right - 66;
  const approach = 130;
  const tightened = rules.bonnet + 110;
  const shoulder = 460;
  const walkPose = elapsed => 'walk' + Math.floor(elapsed / 92) % 2;
  let x = workX;
  let pose = 'work';
  let mirrored = false;
  let rearProgress = 0;

  if (!scene.second && age < approach) {
    x += 68 * (1 - smooth(age / approach));
    pose = walkPose(age);
  } else if (!scene.second && age >= tightened) {
    const elapsed = age - tightened;
    const travelTime = 580;
    x = mix(workX, waitingX, smooth(elapsed / travelTime));
    pose = elapsed < travelTime ? walkPose(elapsed) : 'ready';
    mirrored = pose !== 'ready';
  } else if (scene.second && age >= tightened) {
    const elapsed = age - tightened;
    const departure = Math.max(0, elapsed - shoulder);
    const aroundNose = 550;
    const crossToRear = 420;
    const noseClearance = 76;
    const noseX = car.anchor - game.lineDistance + bodyEdges(car.model.id).front;
    const turnX = noseX - noseClearance;
    const alongRear = Math.max(0, departure - aroundNose - crossToRear);
    x = departure < aroundNose
      ? mix(workX, turnX, smooth(departure / aroundNose))
      : turnX + alongRear * .45;
    if (x > width + 76) return;
    pose = departure > 0 ? 'exit' + Math.floor(departure / 115) % 2 : 'shoulder';
    rearProgress = smooth((departure - aroundNose) / crossToRear);
    mirrored = departure > 0 && rearProgress < 1;
  }

  const frameSize = 129 * workerScale('veteran') * mix(1, .84, rearProgress);
  const ctx = rearProgress === 1 ? background : people;
  ctx.save();
  ctx.translate(x, mix(workerGroundY, 278, rearProgress));
  if (mirrored) ctx.scale(-1, 1);
  image(ctx, assets.veteranPoses[pose], -frameSize / 2, -frameSize * (755 / 768), frameSize, frameSize);
  ctx.restore();
  return x;
}

function paintRookie(people, game, time) {
  const scene = game.rookieScene;
  if (!scene || game.over) return;
  const { car, startedAt, missedAt } = scene;
  const age = time - startedAt;
  const carX = car.anchor - game.lineDistance;
  const arrive = 230;
  const assisted = 700;
  const steppedBack = 1100;
  const endAt = car.done ? car.closedAt : missedAt;
  const departing = endAt !== undefined && age >= steppedBack;
  let x = carX + 13;
  let pose = 'work';

  if (age < arrive) {
    x += 100 * (1 - smooth(age / arrive));
    pose = 'run' + Math.floor(age / 85) % 2;
  } else if (age >= assisted) {
    const step = smooth((age - assisted) / (steppedBack - assisted));
    const watchX = Math.min(width - 36, carX + bodyEdges(car.model.id).rear + 43);
    x = mix(x, watchX, step);
    pose = step < 1 ? 'bow' : 'watch';
  }
  if (departing) {
    const elapsed = time - Math.max(endAt, startedAt + steppedBack);
    x += elapsed * .39;
    if (x > width + 64) return;
    pose = 'exit';
  }

  const frameSize = 129 * workerScale('rookie');
  const footfall = departing ? 2 * Math.abs(Math.sin((time - endAt) / 120)) : 0;
  image(people, assets.rookiePoses[pose], x - frameSize / 2,
    workerGroundY - frameSize * (755 / 768) - footfall, frameSize, frameSize);
  return x;
}

// The rear aisle lets the support worker stay at one station across vehicle changes.
const supportStation = { x:stations.upstream.from + 28, ground:288, pace:.32 };

export function supportActor(game, time) {
  const scene = game.supportScene;
  if (!scene || game.over || game.bonus) return;
  const { car, startedAt, blockedAt, finishedAt } = scene;
  const { x:stationX, pace } = supportStation;
  const entranceX = width + 64;
  const age = time - startedAt;
  const x = Math.max(stationX, entranceX - age * pace);
  const walk = elapsed => 'walk' + Math.floor(elapsed / 105) % 2;

  if (finishedAt !== undefined) {
    const departure = time - finishedAt - 250;
    if (departure <= 0) return { x:stationX, pose:'nod' };
    const exitX = stationX + departure * pace;
    if (exitX >= entranceX) return;
    return { x:exitX, pose:walk(departure), mirrored:true };
  }

  const reassure = blockedAt !== undefined && time - blockedAt < 900;
  if (x > stationX) return { x, pose:walk(age), reassure };
  if (reassure) return { x, pose:'reassure', reassure };
  return { x, pose:car.done || game.occupied ? 'watch' : 'point' };
}

function paintSupport(ctx, actor) {
  if (!actor) return;
  const frameSize = 129 * workerScale('support') * .84;
  ctx.save();
  ctx.translate(actor.x, supportStation.ground);
  ctx.fillStyle = '#29394438';
  ctx.beginPath();
  ctx.ellipse(0, 0, actor.pose.startsWith('walk') ? 24 : 14, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  if (actor.mirrored) ctx.scale(-1, 1);
  image(ctx, assets.supportPoses[actor.pose], -frameSize / 2, -frameSize * (755 / 768), frameSize, frameSize);
  ctx.restore();
}

export const misterGroundY = 286;
export const misterFrameSize = 129 * workerScale('mister') * .84;
export const misterFrameFoot = 755 / 768;
const misterStation = { x:stations.upstream.from + 88, ground:misterGroundY, step:28 };

export function misterActor(game, time) {
  const scene = game.misterScene;
  if (!scene || game.over) return;
  const { startedAt, resumedAt } = scene;
  const { x, step } = misterStation;
  const age = time - startedAt;
  const stepTime = 220;
  const wristTime = 450;
  const pointTime = 780;
  const wristAt = rules.clockStop + stepTime;
  const pointAt = wristAt + wristTime;
  if (resumedAt !== undefined) {
    const departure = time - resumedAt - 160;
    if (departure <= 0) return { x:x - step, pose:'ready' };
    const exitX = x - step + departure * .31;
    if (exitX > width + 64) return;
    return { x:exitX, pose:'walk' + Math.floor(departure / 105) % 2 };
  }
  if (age < rules.clockStop) return { x, pose:'ready' };
  if (age < wristAt) {
    return { x:x - step * smooth((age - rules.clockStop) / stepTime), pose:'step' };
  }
  if (age < pointAt) return { x:x - step, pose:'watch', glow:1 - (age - wristAt) / wristTime };
  if (age < pointAt + pointTime) return { x:x - step, pose:'point' };
  if (age >= rules.bonusTime - rules.bonusWarning) return { x:x - step, pose:'watch' };
  return { x:x - step, pose:'ready' };
}

function paintMister(ctx, actor, flash) {
  if (!actor) return;
  const frameSize = misterFrameSize;
  ctx.save();
  ctx.filter = 'none';
  ctx.translate(actor.x, misterStation.ground);
  ctx.fillStyle = '#29394438';
  ctx.beginPath();
  ctx.ellipse(0, 0, actor.pose.startsWith('walk') ? 24 : 14, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  const poseOffset = actor.pose === 'point' ? -.063 * frameSize : 0;
  image(ctx, assets.misterPoses[actor.pose], -frameSize / 2 + poseOffset, -frameSize * misterFrameFoot, frameSize, frameSize);
  if (actor.glow && flash) {
    ctx.globalAlpha = actor.glow * .75;
    ctx.strokeStyle = '#b8f5ff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(frameSize * .032, -frameSize * .61, 4 + (1 - actor.glow) * 12, 0, 2 * Math.PI);
    ctx.stroke();
  }
  ctx.restore();
}

const inspectorChargeStation = { x:83, ground:280, offstage:-64, pace:.29 };
const approvalTiming = { arrive:520, stamp:850, nod:1070, wave:1350, leave:1940 };

export function inspectorApprovalPosition(game) {
  const [downstream, current] = game.normalVehicles();
  const pace = crossing / game.takt * game.conveyorSpeedFactor;
  const clearance = 52;
  const from = downstream.x + bodyEdges(downstream.car.model.id).rear + clearance - pace * approvalTiming.stamp;
  const to = current.x + bodyEdges(current.car.model.id).front - clearance - pace * approvalTiming.leave;
  // Pick a fixed spot in the projected gap so the stamp and wave do not slide with the belt.
  const open = from <= to ? Math.max(from, Math.min(inspectorChargeStation.x, to))
    : (from + to) / 2;
  return Math.max(inspectorChargeStation.x, open);
}

export function inspectorChargeActor(age, x = inspectorChargeStation.x) {
  const { offstage, pace } = inspectorChargeStation;
  const { arrive, stamp, nod, wave, leave } = approvalTiming;
  const walk = elapsed => 'walk' + Math.floor(elapsed / 110) % 2;
  if (!Number.isFinite(age) || age < 0) return;
  if (age < arrive) return { x:Math.max(offstage, x - (arrive - age) * pace), pose:walk(age) };
  if (age < stamp) return { x, pose:'review' };
  if (age < nod) return { x, pose:'stamp', glow:1 - (age - stamp) / (wave - stamp) };
  if (age < wave) return { x, pose:'nod', glow:1 - (age - stamp) / (wave - stamp) };
  if (age < leave) return { x, pose:'wave' + Math.floor((age - wave) / 145) % 2 };
  const exitX = x - (age - leave) * pace;
  if (exitX <= offstage) return;
  return { x:exitX, pose:walk(age - leave), leaving:true };
}

function paintInspectorCharge(ctx, actor, flash) {
  if (!actor) return;
  const size = 129 * workerScale('inspector') * .84;
  ctx.save();
  ctx.translate(actor.x, inspectorChargeStation.ground);
  ctx.fillStyle = '#29394438';
  ctx.beginPath();
  ctx.ellipse(0, 0, actor.pose.startsWith('walk') ? 23 : 13, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  if (actor.leaving) ctx.scale(-1, 1);
  image(ctx, assets.inspectorChargePoses[actor.pose], -size / 2, -size * (755 / 768), size, size);
  if (actor.glow) {
    const x = size * .27;
    const y = -size * .69;
    const radius = flash ? 13 + (1 - actor.glow) * 5 : 13;
    ctx.globalAlpha = flash ? actor.glow : 1;
    polygon(ctx, '#ffe394', Array.from({length:6}, (_, i) => {
      const angle = i * Math.PI / 3 - Math.PI / 2;
      return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius];
    }));
    polygon(ctx, '#b47827', [[x-6,y],[x-3,y-2],[x-1,y+1],[x+5,y-5],[x+7,y-3],[x-1,y+5]]);
  }
  ctx.restore();
}

export function paintLine(canvases, game, feedback, inspection, inspectorCharge) {
  const bonus = game.bonus;
  const time = game.clock;
  const sceneTime = bonus ? time - (rules.bonusTime - bonus.left) : time;
  const entries = game.normalVehicles();
  const ownX = game.car.anchor - game.lineDistance;
  const arrival = bonus ? smooth((time - bonus.arrivedAt) / (rules.turn * .5)) : 0;
  const departure = bonus?.car.done ? 1 - bonus.switchIn / rules.turn : 0;
  const bonusX = bonus?.car.done ? 505 + 690 * departure : mix(-170, 505, arrival);
  const bg = lineLayer(canvases.background);
  const conveyor = lineLayer(canvases.belt);
  const vehicles = lineLayer(canvases.vehicles);
  const people = lineLayer(canvases.people);
  const effects = lineLayer(canvases.effects);

  if (bonus) for (const ctx of [bg, conveyor, vehicles, people]) ctx.filter = 'grayscale(1)';
  paintFactory(bg);
  const inspector = inspectorCharge && !inspection && !game.over && !bonus
    ? inspectorChargeActor(time - inspectorCharge.startedAt, inspectorCharge.x) : undefined;
  if (inspector) paintInspectorCharge(bg, inspector, game.settings.flash);
  const mister = misterActor(game, time);
  paintMister(bg, mister, game.settings.flash);
  const adjusterX = paintAdjustmentStation(bg, game, sceneTime);

  paintConveyor(conveyor, -game.lineDistance + (bonus ? (rules.bonusTime - bonus.left) * .65 : 0));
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
    if (state.working && pose === 'crouch') return 'rear' + (Math.floor(game.lineDistance / 9) % 2);
    return pose;
  };
  const downPose = stance(down, (game.over && !game.timeUp) || sceneTime < game.downstreamAngryUntil ? 'angry' : undefined);
  const upPose = stance(up);
  const sceneActor = inspection ? inspectionActor(inspection, down.x) : null;
  let inspectionResponse = downPose;
  if (inspection && inspection.age >= inspectorScene.slap) {
    inspectionResponse = sceneActor.leaving ? 'inspection-watch' : 'inspection-cheek';
  }
  worker(people, 'downstream', sceneActor?.downAt ?? down.x, inspectionResponse);
  if (sceneActor) paintInspection(people, effects, sceneActor, inspection, game.settings.flash);
  worker(people, 'upstream', up.x, upPose);
  const veteranX = paintVeteran(people, bg, game, sceneTime);
  const rookieX = paintRookie(people, game, sceneTime);
  const support = supportActor(game, sceneTime);
  paintSupport(bg, support);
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
  const workPose = game.over && !game.timeUp ? 'sad' : player.pose || (atVehicle ? (activeWork ? playerToolPoses[feedback.tool] : 'rearSpannerReady') : '');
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
  return {
    support, upstream:up.x, downstream:sceneActor?.downAt ?? down.x, inspection:sceneActor?.x,
    relief:[rookieX, support?.x, veteranX, mister?.x, adjusterX, inspector?.x]
  };
}
