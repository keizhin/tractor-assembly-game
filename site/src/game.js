import { conveyor, crossing, bodyEdges, spacing } from './conveyor.js?v=2ba44304a7cf';
import { rules, minimumTaktOptions, normalizeMinimumTakt, tractors, tools, relief, normalWeights, bonusWeights } from './config.js?v=2ba44304a7cf';

export function weighted(weights, random) {
  let pick = random() * weights.reduce((sum, weight) => sum + weight, 0);
  return weights.findIndex(weight => (pick -= weight) < 0);
}

function normalTakt(completed, minimum) {
  return Math.max(normalizeMinimumTakt(minimum) * 1000,
    rules.startTakt - Math.floor(completed / rules.taktInterval) * 1000);
}

const weightsForSerial = serial => normalWeights.findLast(row => row.from <= serial).weights;
const taktWaveCars = 3;

const modelSwitches = tractors.map(({commands}) => {
  let betweenGestures = 0;
  let betweenFlickTools = 0;
  for (let i = 1; i < commands.length; i++) {
    const previous = tools[commands[i - 1]];
    const current = tools[commands[i]];
    if (previous.gesture !== current.gesture) betweenGestures++;
    else if (current.gesture === 'flickUp' && previous.id !== current.id) betweenFlickTools++;
  }
  return { betweenGestures, betweenFlickTools };
});

function expectedSwitches(firstSerial, key) {
  let count = 0;
  for (let i = 0; i < taktWaveCars; i++) {
    const weights = weightsForSerial(firstSerial + i);
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    count += weights.reduce((sum, weight, model) => sum + weight * modelSwitches[model][key], 0) / total;
  }
  return count;
}

// Allow a full work zone for the first vehicle and the widest supported
// vehicle-to-vehicle spacing for the rest of the planned shift.
const longestPitch = Math.max(...tractors.flatMap(lead =>
  tractors.map(follow => spacing(lead.id, follow.id))));
const productionPlans = new Map([5, 8].map(minutes => [
  minutes,
  new Map(minimumTaktOptions.map(minimum => {
    let count = 0;
    let remaining = minutes * 60_000;
    while (true) {
      const duration = normalTakt(count, minimum) * (count === 0 ? 1 : longestPitch / crossing);
      if (duration > remaining) return [minimum, count];
      remaining -= duration;
      count++;
    }
  }))
]));

export class Game {
  constructor(settings, random = Math.random, emit = () => {}) {
    this.settings = settings;
    this.shiftMinutes = settings.shiftMinutes === 5 ? 5 : 8;
    this.shiftTime = this.shiftMinutes * 60_000;
    this.random = random;
    this.emit = emit;
    this.life = rules.lives;
    this.shields = 0;
    this.misses = this.streak = this.normalCount = this.bonusCount = this.missedCars = 0;
    this.normalPoints = this.bonusPoints = this.calls = this.callStreak = 0;
    this.support = this.veteran = this.adjustedCars = this.clock = this.reactionUntil = this.downstreamAngryUntil = 0;
    this.adjustmentTime = 0;
    this.reserved = [];
    this.lineDistance = 0;
    this.previousCar = { model:tractors[0], done:true, closedAt:-rules.bonnet };
    this.nextNormal();
  }

  get plannedCount() { return productionPlans.get(this.shiftMinutes).get(normalizeMinimumTakt(this.settings.minimum)); }
  get productionRate() { return this.productionCount / this.plannedCount * 100; }
  get productionCount() { return this.normalCount + this.bonusCount; }
  get remainingTime() { return Math.max(0, this.shiftTime - (this.clock - this.adjustmentTime)); }
  get planReached() { return this.productionCount >= this.plannedCount; }
  get score() { return this.normalPoints + this.bonusPoints; }
  get normalTravel() { return this.lineDistance - this.car.anchor + conveyor.right; }
  get position() { return Math.min(1, Math.max(0, Number((this.normalTravel / crossing).toFixed(12)))); }
  get elapsed() { return this.position * this.takt; }
  get entryDistance() { return this.pending.anchor - conveyor.right; }
  get activeCar() { return this.bonus ? this.bonus.car : this.car; }
  get occupied() { return !this.bonus && this.car.delayed && !this.car.missed && this.position < rules.delayEnd; }
  get warning() { return !this.bonus && this.position >= rules.warning && !this.car.done && !this.car.missed; }
  get taktWave() {
    const minimum = normalizeMinimumTakt(this.settings.minimum);
    if (this.bonus || this.over || this.takt <= minimum * 1000) return null;
    const shortenedAt = (Math.floor((rules.startTakt - this.takt) / 1000) + 1) * rules.taktInterval;
    const remaining = shortenedAt - this.normalCount;
    if (remaining > 1) return null;

    // Only read the configured mix. Sampling here would change future vehicles.
    const first = shortenedAt + this.missedCars + 1;
    const change = key => expectedSwitches(first, key) - expectedSwitches(first - taktWaveCars, key);
    const gestures = change('betweenGestures');
    const flickTools = change('betweenFlickTools');
    const pattern = flickTools > 1e-8 ? 'more-flick-tools' :
      gestures > 1e-8 ? 'more-gesture-changes' : 'gesture-mix';
    return { remaining, seconds:normalTakt(shortenedAt, minimum) / 1000, cars:taktWaveCars, pattern };
  }

  get conveyorSpeedFactor() {
    return (this.adjustedCars > 1 || (this.adjustedCars === 1 && this.lineDistance < this.car.anchor - conveyor.left))
      ? rules.adjustmentSpeed : 1;
  }
  get canCall() {
    return !this.over && !this.paused && !this.bonus && !this.support && !this.veteran &&
      !this.car.done && !this.car.missed && !this.adjustedCars && this.life > 1 && this.callStreak < rules.maxCalls;
  }

  makeCar(weights, delayed = false, roll) {
    const model = tractors[weighted(weights, roll === undefined ? this.random : () => roll)];
    return { model, step: 0, delayed, fault: false, done: false, closedAt: 0 };
  }

  prepareIncoming() {
    if (this.pending) return this.pending;
    const serial = this.normalCount + this.missedCars + (this.car.done || this.car.missed ? 1 : 2);
    const incoming = this.reserved[0] ?? this.makeCar(weightsForSerial(serial));
    incoming.anchor = this.car.anchor + spacing(this.car.model.id, incoming.model.id);
    this.pending = incoming;
    return incoming;
  }

  get spawnDistance() {
    return this.car.anchor + bodyEdges(this.car.model.id).rear + conveyor.gap -
      conveyor.width - conveyor.spawnMargin;
  }

  nextNormal() {
    const old = this.car;
    const weights = weightsForSerial(this.normalCount + this.missedCars + 1);
    this.takt = normalTakt(this.normalCount, this.settings.minimum);
    this.nextWarning = 0;
    const reserved = this.reserved.shift();
    this.car = this.pending ?? reserved ?? this.makeCar(weights);
    this.car.anchor ??= conveyor.right + this.lineDistance;
    this.pending = undefined;
    if (this.adjustedCars) this.adjustedCars--;
    if (this.support) {
      this.supportScene.car = this.car;
      this.supportScene.blockedAt = undefined;
    }
    if (old) this.previousCar = old;
    else this.previousCar.anchor = this.car.anchor - spacing(this.previousCar.model.id, this.car.model.id);
    this.car.delayed = this.random() < rules.delayChance;
    if (this.veteran) {
      this.veteran--;
      this.veteranScene.second = this.car;
      this.advance(this.car.model.commands.length, true);
      this.recover(true);
      this.emit('veteranComplete');
    }
  }

  normalVehicles() {
    return [this.previousCar, this.car, this.pending]
      .filter(Boolean).map(car => ({ car, x:car.anchor - this.lineDistance }));
  }

  reserveBonusCar(car) {
    this.reserved.push(car);
    if (this.pending && this.reserved.length === 1) {
      // The established carry-over takes the next slot. Its front edge stays at that slot's
      // existing position; the neighboring cars and normal conveyor do not shift.
      car.anchor = this.pending.anchor + bodyEdges(this.pending.model.id).front - bodyEdges(car.model.id).front;
      this.pending = car;
    }
  }

  updateNormal(ms) {
    const exit = this.car.anchor - conveyor.left;
    const exited = this.lineDistance >= exit;
    if (!this.pending && this.lineDistance >= this.spawnDistance) this.prepareIncoming();
    const entry = exited ? this.entryDistance : exit;
    const spawn = this.pending ? Infinity : this.spawnDistance;
    const mark = Math.min(entry, spawn);
    const speedFactor = this.conveyorSpeedFactor;
    ms = Math.min(ms, this.remainingTime / speedFactor);
    const speed = crossing / this.takt * speedFactor;
    const until = Math.max(0, (mark - this.lineDistance) / speed);
    const reached = ms >= until - 1e-7;
    const span = reached ? Math.min(ms, until) : ms;
    this.clock += span;
    // Charge only the time this distance would take at normal conveyor speed.
    this.adjustmentTime += span * (1 - speedFactor);
    this.lineDistance = reached ? mark : this.lineDistance + span * speed;
    if (reached && mark === spawn) this.prepareIncoming();
    if (reached && mark === entry) {
      if (!exited && this.adjustedCars === 1) this.adjustmentScene.restoredAt = this.clock;
      if (!exited && this.support === 1) this.supportScene.finishedAt = this.clock;
      if (!exited && !this.car.done) {
        this.car.missed = true;
        this.car.missedAt = this.clock;
        if (this.rookieScene?.car === this.car) this.rookieScene.missedAt = this.clock;
        this.missedCars++;
        this.streak = 0;
        if (this.shields > 0) {
          this.shields--;
          this.emit('shieldedExit');
        } else {
          this.downstreamAngryUntil = this.clock + rules.downstreamAnger;
          this.life--;
          this.emit('incomplete');
          if (this.life === 0) this.end('未完了の車両が後工程へ流れ、ライフがなくなりました');
        }
      }
      if (!this.over && (exited || this.entryDistance <= this.lineDistance)) {
        if (this.support) this.support--;
        this.nextNormal();
      }
    } else if (this.warning && this.elapsed >= this.nextWarning) {
      this.nextWarning = this.elapsed + rules.repeatWarning;
      this.emit('warning');
    }
    return span;
  }

  update(ms) {
    if (this.paused || this.over) return;
    while (ms > 0 && this.remainingTime >= 1e-7 && !this.over) {
      if (this.bonus) {
        const phase = this.bonus;
        const span = Math.min(ms, this.remainingTime, phase.left, phase.car.done ? phase.switchIn : Infinity);
        this.clock += span;
        ms -= span;
        phase.left -= span;
        if (phase.car.done) phase.switchIn -= span;
        if (phase.left === 0) {
          if (!phase.car.done) this.reserveBonusCar(phase.car);
          this.bonus = null;
          this.misterScene.resumedAt = this.clock;
          this.reactionUntil = this.clock + rules.reaction;
          this.emit('resumeTime');
        } else if (phase.car.done && phase.switchIn === 0) {
          phase.car = this.makeCar(bonusWeights);
          phase.arrivedAt = this.clock;
        }
      } else {
        ms -= this.updateNormal(ms);
      }
    }
    if (!this.over && this.remainingTime < 1e-7) {
      this.clock = this.shiftTime + this.adjustmentTime;
      this.timeUp = true;
      this.over = this.planReached ? '計画台数到達！！ 君も晴れて立派なラインマン💪' : this.shiftMinutes + '分間の作業が終了しました';
      this.emit('shiftComplete');
    }
  }

  input(id, gesture, inside = true) {
    const car = this.activeCar;
    if (!inside || !car || this.over || this.paused || car.done || car.missed || this.occupied || !tools[id]) return;
    if (car.model.commands[car.step] === id && tools[id].gesture === gesture) {
      this.emit('tool' + id);
      this.advance(1);
      return;
    }
    if (!this.bonus && this.support) {
      this.supportScene.blockedAt = this.clock;
      this.emit('supportBlock');
      return;
    }
    if (car.rookieProtected) {
      this.emit('protectedMiss');
      return;
    }
    car.step = 0;
    car.fault = true;
    this.emit('miss');
    if (this.bonus) this.bonus.streak = 0;
    else {
      this.streak = 0;
      this.misses++;
    }
  }

  recover(early) {
    const state = this.bonus ?? this;
    state.streak = early ? state.streak + 1 : 0;
    if (state.streak === rules.recovery) {
      state.streak = 0;
      if (this.life < rules.lives) {
        this.life++;
        this.callStreak = 0;
        this.healedAt = this.clock;
        this.emit('heal');
      }
    }
  }

  advance(count, automatic = false) {
    const car = this.activeCar;
    car.step = Math.min(car.model.commands.length, car.step + count);
    if (car.step < car.model.commands.length) return;
    car.done = true;
    car.closedAt = this.clock;
    if (this.bonus) {
      this.bonusCount++;
      this.bonusPoints += rules.bonusPerCommand * car.model.commands.length;
      this.bonus.switchIn = rules.turn;
      this.recover(!car.fault);
    } else {
      car.closedDistance = this.lineDistance;
      this.normalCount++;
      const band = Math.min(9, Math.floor(this.position * 10));
      const base = rules.baseByCommands[car.model.commands.length];
      this.normalPoints += Math.round(base * rules.taktFactor[this.takt / 1000] *
        rules.positionFactor[band] * (car.delayed ? rules.delayFactor : 1));
      if (!automatic) this.recover(this.position < rules.warning && !car.fault);
    }
    this.emit('success');
  }

  call(previewKind) {
    if (!this.canCall) return;
    const minimum = normalizeMinimumTakt(this.settings.minimum) * 1000;
    const kind = previewKind ?? weighted(relief.map(person =>
      person.art === 'line_adjuster' && this.takt !== minimum ? 0 : person.weight), this.random);
    this.life--;
    this.calls++;
    this.callStreak++;
    const leadIn = kind === 3 ? rules.clockStop + rules.clockHold : 0;
    const startedAt = this.clock + leadIn;
    this.cutIn = { kind, startedAt, until:startedAt + rules.cutIn };
    this.emit('relief');
    if (kind === 0) {
      this.rookieScene = { car:this.car, startedAt };
      this.car.rookieProtected = true;
      this.advance(Math.ceil((this.car.model.commands.length - this.car.step) / 2), true);
      this.emit('rookieAssist');
    }
    if (kind === 1) {
      this.support = 3;
      this.supportScene = { car:this.car, startedAt };
    }
    if (kind === 2) {
      this.veteran = 1;
      this.veteranScene = { first:this.car };
      this.advance(this.car.model.commands.length, true);
      this.recover(true);
      this.emit('veteranComplete');
    }
    if (kind === 4) {
      this.adjustedCars = rules.adjustmentCars;
      this.adjustmentScene = { startedAt };
    }
    if (kind === 5) {
      const previousShields = this.shields;
      this.shields = Math.max(3, this.shields + 1);
      this.emit('shieldCharge', this.shields - previousShields);
    }
    if (kind === 3) {
      this.misterScene = { startedAt:this.clock };
      this.bonus = { left: rules.bonusTime, streak: 0, car: this.makeCar(bonusWeights), arrivedAt: this.clock };
      this.emit('stopTime');
    }
  }

  end(reason) {
    this.over = reason;
    this.emit('over');
  }
}
