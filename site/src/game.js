import { conveyor, crossing, bodyEdges, spacing } from './conveyor.js';
import { rules, tractors, tools, relief, normalWeights, bonusWeights } from './config.js';

export function weighted(weights, random) {
  let pick = random() * weights.reduce((sum, weight) => sum + weight, 0);
  return weights.findIndex(weight => (pick -= weight) < 0);
}

export class Game {
  constructor(settings, random = Math.random, emit = () => {}) {
    this.settings = settings;
    this.random = random;
    this.emit = emit;
    this.life = rules.lives;
    this.misses = this.streak = this.normalCount = this.bonusCount = 0;
    this.normalPoints = this.bonusPoints = this.calls = this.callStreak = 0;
    this.support = this.veteran = this.clock = this.reactionUntil = 0;
    this.reserved = [];
    this.lineDistance = 0;
    this.previousCar = { model:tractors[0], done:true, closedAt:-rules.bonnet };
    this.nextNormal();
  }

  get score() { return this.normalPoints + this.bonusPoints; }
  get normalTravel() { return this.lineDistance - this.car.anchor + conveyor.right; }
  get position() { return Math.min(1, Math.max(0, Number((this.normalTravel / crossing).toFixed(12)))); }
  get elapsed() { return this.position * this.takt; }
  get entryDistance() { return this.pending.anchor - conveyor.right; }
  get activeCar() { return this.bonus ? this.bonus.car : this.car; }
  get occupied() { return !this.bonus && this.car.delayed && this.position < rules.delayEnd; }
  get warning() { return !this.bonus && this.position >= rules.warning && !this.car.done; }
  get canCall() {
    return !this.over && !this.paused && !this.bonus && !this.support && !this.veteran &&
      !this.car.done && this.life > 1 && this.callStreak < rules.maxCalls;
  }

  makeCar(weights, delayed = false, roll) {
    const model = tractors[weighted(weights, roll === undefined ? this.random : () => roll)];
    return { model, step: 0, delayed, fault: false, done: false, closedAt: 0 };
  }

  prepareIncoming() {
    if (this.pending) return this.pending;
    const serial = this.normalCount + (this.car.done ? 1 : 2);
    const tier = normalWeights.findLast(row => row.from <= serial);
    const incoming = this.reserved[0] ?? this.makeCar(tier.weights);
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
    const tier = normalWeights.findLast(row => row.from <= this.normalCount + 1);
    this.takt = Math.max(this.settings.minimum * 1000,
      rules.startTakt - Math.floor(this.normalCount / rules.taktInterval) * 1000);
    this.nextWarning = 0;
    const reserved = this.reserved.shift();
    this.car = this.pending ?? reserved ?? this.makeCar(tier.weights);
    this.car.anchor ??= conveyor.right + this.lineDistance;
    this.pending = undefined;
    if (old) this.previousCar = old;
    else this.previousCar.anchor = this.car.anchor - spacing(this.previousCar.model.id, this.car.model.id);
    this.car.delayed = this.random() < rules.delayChance;
    if (this.veteran) {
      this.veteran--;
      this.advance(this.car.model.commands.length, true);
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
    const speed = crossing / this.takt;
    const until = Math.max(0, (mark - this.lineDistance) / speed);
    const reached = ms >= until - 1e-7;
    const span = reached ? Math.min(ms, until) : ms;
    this.clock += span;
    this.lineDistance = reached ? mark : this.lineDistance + span * speed;
    if (reached && mark === spawn) this.prepareIncoming();
    if (reached && mark === entry) {
      if (exited) {
        if (this.support) this.support--;
        this.nextNormal();
      } else if (!this.car.done) this.end('未完了の車両が後工程へ流れました');
      else if (this.entryDistance <= this.lineDistance) {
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
    while (ms > 0 && !this.over) {
      if (this.bonus) {
        const phase = this.bonus;
        const span = Math.min(ms, phase.left, phase.car.done ? phase.switchIn : Infinity);
        this.clock += span;
        ms -= span;
        phase.left -= span;
        if (phase.car.done) phase.switchIn -= span;
        if (phase.left === 0) {
          if (!phase.car.done) this.reserveBonusCar(phase.car);
          this.bonus = null;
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
  }

  input(id, gesture, inside = true) {
    const car = this.activeCar;
    if (!inside || !car || this.over || this.paused || car.done || this.occupied || !tools[id]) return;
    if (car.model.commands[car.step] === id && tools[id].gesture === gesture) {
      this.emit('tool' + id);
      this.advance(1);
      return;
    }
    if (!this.bonus && this.support) return;
    car.fault = true;
    this.emit('miss');
    if (this.bonus) this.bonus.streak = 0;
    else {
      this.streak = 0;
      if (++this.misses === rules.mistakes) {
        this.misses = 0;
        if (--this.life === 0) this.end('ライフがなくなりました');
      }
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
      this.normalCount++;
      const band = Math.min(9, Math.floor(this.position * 10));
      this.normalPoints += Math.round(rules.base * rules.taktFactor[this.takt / 1000] *
        rules.positionFactor[band] * (car.delayed ? rules.delayFactor : 1));
      if (!automatic) this.recover(this.position < rules.warning && !car.fault);
    }
    this.emit('success');
  }

  call() {
    if (!this.canCall) return;
    const kind = weighted(relief.map(person => person.weight), this.random);
    this.life--;
    this.calls++;
    this.callStreak++;
    this.cutIn = { kind, startedAt:this.clock, until:this.clock + rules.cutIn };
    this.emit('relief');
    if (kind === 0) this.advance(Math.ceil((this.car.model.commands.length - this.car.step) / 2), true);
    if (kind === 1) this.support = 3;
    if (kind === 2) {
      this.veteran = 1;
      this.advance(this.car.model.commands.length, true);
    }
    if (kind === 3) {
      this.bonus = { left: rules.bonusTime, streak: 0, car: this.makeCar(bonusWeights), arrivedAt: this.clock };
      this.emit('stopTime');
    }
  }

  end(reason) {
    this.over = reason;
    this.emit('over');
  }
}
