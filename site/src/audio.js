import { assets } from './config.js?v=2ba44304a7cf';

const musicLevel = .42;
const difficultyFade = .18;
const overtimeJingles = { overtimeStart:1, mascotArrival:.72, mechaArrival:.72, finalArrival:.72, specialComplete:.82 };
const jingleLevels = { gameOver:1.23, highScore:1.35, ...overtimeJingles };
const playModes = ['play', 'hard'];
const overtimeLoops = ['overtimeGroove','overtimeMascot','overtimeMecha','overtimeFinal'];
const overtimeLevel = .86;
const characterCue = key => /^(mascot-|mecha-|mister-challenge$)/.test(key);

const cues = {
  tool0: [170, 340], tool1: [860, 1270], tool2: [460, 630],
  tool3: [115, 150, 190], tool4: [220, 290, 370], success: [523, 659, 784],
  miss: [147, 104], warning: [910, 755], heal: [392, 523, 659, 1047],
  relief: [220, 330, 440], stopTime: [175, 98, 42], resumeTime: [62, 124, 250],
  over: [312, 250, 187, 110], supportBlock: [392, 587], veteranComplete: [440, 660, 880],
  shieldCharge: [523, 784, 1047], inspectorSlap: [205, 98], inspectorKiss: [698, 932, 1175]
};
export class Sound {
  constructor(settings) {
    this.settings = settings;
    this.offsets = new Map();
    this.samples = new Map();
    this.jingleChain = Promise.resolve();
    this.jingleEpoch = 0;
    this.dialogueQueue = [];
  }
  stopVoice() {
    window.speechSynthesis?.cancel();
    this.stopDialogue();
  }
  silence(active) {
    if (this.silent === active) return;
    this.silent = active;
    if (this.output) this.output.gain.value = active ? 0 : 1;
  }
  speak(line, rate = 1) {
    if (this.silent) return;
    if (!this.settings.voice || !this.settings.characterVolume || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
    const voice = speechSynthesis.getVoices().find(candidate => candidate.localService && candidate.lang.startsWith('ja'));
    if (!voice) return;
    const utterance = new SpeechSynthesisUtterance(line);
    utterance.voice = voice;
    utterance.lang = 'ja-JP';
    utterance.rate = rate;
    utterance.volume = this.settings.characterVolume / 100;
    speechSynthesis.speak(utterance);
  }
  unlock(fromGesture = true) {
    const Audio = window.AudioContext ?? window.webkitAudioContext;
    if (!Audio) return;
    if (!this.ctx) {
      this.ctx = new Audio();
      this.output = this.ctx.createGain();
      this.output.gain.value = this.silent ? 0 : 1;
      this.output.connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = this.settings.bgm / 100 * musicLevel;
      this.musicDuck = this.ctx.createGain();
      this.musicBus.connect(this.musicDuck).connect(this.output);
      this.effectBus = this.ctx.createGain();
      this.effectBus.connect(this.output);
      this.characterBus = this.ctx.createGain();
      this.characterBus.connect(this.ctx.destination);
      this.overtimeBus = this.ctx.createGain();
      this.overtimeBus.gain.value = overtimeLevel;
      this.overtimeBus.connect(this.musicBus);
    }
    if (fromGesture && !this.overtimePaused && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    if (fromGesture) window.speechSynthesis?.getVoices();
    if (!this.preloading) {
      this.preloading = true;
      for (const url of [...Object.values(assets.music), ...Object.values(assets.sounds)]) this.sample(url);
    }
  }
  sample(url) {
    if (!this.samples.has(url)) {
      this.samples.set(url, fetch(url)
        .then(response => {
          if (!response.ok) throw new Error('Audio unavailable');
          return response.arrayBuffer();
        })
        .then(bytes => this.ctx.decodeAudioData(bytes)).catch(() => null));
    }
    return this.samples.get(url);
  }
  tone(hz, time, length, volume, type, output = this.effectBus) {
    if (!hz || !volume) return;
    const osc = this.ctx.createOscillator(), env = this.ctx.createGain();
    osc.type = type; osc.frequency.value = hz;
    env.gain.setValueAtTime(volume, time);
    env.gain.exponentialRampToValueAtTime(.001, time + length);
    osc.connect(env).connect(output); osc.start(time); osc.stop(time + length);
  }
  effect(key) {
    if (characterCue(key)) {
      this.playDialogue(key);
      return;
    }
    if (!this.ctx || !this.settings.se || this.silent) return;
    const url = assets.sounds[key];
    if (url) {
      this.sample(url).then(buffer => {
        if (!buffer || !this.settings.se || this.silent) return;
        const source = this.ctx.createBufferSource();
        const volume = this.ctx.createGain();
        volume.gain.value = this.settings.se / 100 * .60;
        source.buffer = buffer;
        source.connect(volume).connect(this.effectBus);
        source.start();
      });
    } else if (key === 'inspectorSlap') {
      const now = this.ctx.currentTime;
      cues[key].forEach((hz, i) => this.tone(hz, now + i * .012, .065, this.settings.se * .0019, 'square'));
    } else cues[key]?.forEach((hz, i) => {
      this.tone(hz, this.ctx.currentTime + i * .055, .11, this.settings.se * .0013,
        key.startsWith('tool') ? 'square' : 'triangle');
    });
  }
  playDialogue(...keys) {
    if (!this.ctx || !this.settings.characterVolume) return;
    for (const key of keys) {
      if (this.settings.voice || characterCue(key)) this.dialogueQueue.push(key);
    }
    if (!this.dialogueRequest && this.dialogueQueue.length) {
      const request = {};
      this.dialogueRequest = request;
      this.advanceDialogue(request);
    }
  }
  async advanceDialogue(request) {
    this.dialogueKey = undefined;
    while (this.dialogueRequest === request && this.dialogueQueue.length) {
      const key = this.dialogueQueue.shift();
      if (!this.settings.voice && !characterCue(key)) continue;
      const buffer = await this.sample(assets.sounds[key]);
      if (this.dialogueRequest !== request) return;
      if (!buffer || !this.settings.characterVolume) continue;
      const source = this.ctx.createBufferSource();
      const volume = this.ctx.createGain();
      volume.gain.value = this.settings.characterVolume / 100 * .60;
      source.buffer = buffer;
      source.connect(volume).connect(this.characterBus);
      this.dialogueSource = source;
      this.dialogueKey = key;
      source.onended = () => {
        source.disconnect();
        volume.disconnect();
        if (this.dialogueSource !== source) return;
        this.dialogueSource = undefined;
        this.advanceDialogue(request);
      };
      this.duckForDialogue(true);
      source.start();
      return;
    }
    if (this.dialogueRequest === request) {
      this.dialogueRequest = undefined;
      this.duckForDialogue(false);
    }
  }
  stopDialogue() {
    this.dialogueQueue.length = 0;
    this.dialogueRequest = undefined;
    this.dialogueKey = undefined;
    const source = this.dialogueSource;
    this.dialogueSource = undefined;
    source?.stop();
    this.duckForDialogue(false);
  }
  duckForDialogue(active) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const time = active ? .015 : .10;
    for (const [gain, level] of [[this.musicDuck.gain, .32], [this.effectBus.gain, .55]]) {
      gain.cancelScheduledValues(now);
      gain.setTargetAtTime(active ? level : 1, now, time);
    }
  }
  pauseOvertime(paused) {
    this.overtimePaused = paused;
    if (!this.ctx) return;
    const operation = paused ? this.ctx.suspend() : this.ctx.resume();
    operation.catch(() => {});
  }
  resetRun() {
    this.stopJingles();
    this.music('quiet');
    for (const mode of [...playModes, ...overtimeLoops, 'bonus']) this.offsets.delete(mode);
  }
  stopJingles() {
    this.jingleEpoch++;
    this.jingleChain = Promise.resolve();
    this.jingleSource?.stop();
    this.jingleSource = null;
  }
  jingle(mode, maxSeconds = Infinity, fadeOut = .18) {
    if (!this.ctx) return;
    const epoch = this.jingleEpoch;
    this.jingleChain = this.jingleChain.then(async () => {
      if (epoch !== this.jingleEpoch) return;
      const buffer = await this.sample(assets.music[mode]);
      if (!buffer || epoch !== this.jingleEpoch) return;
      await new Promise(resolve => {
        const source = this.ctx.createBufferSource();
        source.buffer = buffer;
        const gain = this.ctx.createGain();
        gain.gain.value = jingleLevels[mode];
        source.connect(gain).connect(Object.hasOwn(overtimeJingles, mode) ? this.overtimeBus : this.musicBus);
        this.jingleSource = source;
        source.onended = () => {
          source.disconnect();
          gain.disconnect();
          if (this.jingleSource === source) this.jingleSource = null;
          resolve();
        };
        if (buffer.duration > maxSeconds) {
          const end = this.ctx.currentTime + maxSeconds;
          gain.gain.setValueAtTime(gain.gain.value, end - Math.min(fadeOut, maxSeconds));
          gain.gain.linearRampToValueAtTime(0, end);
        }
        source.start(0, 0, Math.min(buffer.duration, maxSeconds));
      });
    });
    return this.jingleChain;
  }
  stopTrack(fade = 0) {
    const now = this.ctx.currentTime;
    if (this.fadingTrack) {
      this.fadingTrack.source.stop(now);
      this.fadingTrack = null;
    }
    if (!this.track) return;
    const track = this.track;
    this.track = null;
    const { source, gain, mode, offset, startAt, duration } = track;
    this.offsets.set(mode, (offset + Math.max(0, now - startAt)) % duration);
    if (fade) {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + fade);
      this.fadingTrack = track;
    }
    source.stop(now + fade);
  }
  music(mode, restart = false, fadeIn = 0) {
    if (!this.ctx) return;
    const volume = this.settings.bgm / 100 * musicLevel;
    if (volume !== this.musicVolume) {
      this.musicVolume = volume;
      this.musicBus.gain.setTargetAtTime(volume, this.ctx.currentTime, .015);
    }
    if (!restart && mode === this.musicRequest?.mode) return;
    if (restart) {
      if (this.track?.mode === mode) this.stopTrack();
      this.offsets.delete(mode);
    }
    const request = { mode };
    this.musicRequest = request;
    const url = assets.music[mode];
    if (!url) {
      this.stopTrack();
      return;
    }
    // Keep the outgoing loop while decoding to avoid an artificial loading gap.
    this.sample(url).then(buffer => {
      if (this.musicRequest !== request) return;
      if (!buffer) {
        this.stopTrack();
        return;
      }
      // Leaving for a pending mode and coming back before decoding preserves the loop.
      if (this.track?.mode === mode) return;
      const overlap = playModes.includes(mode) && playModes.includes(this.track?.mode);
      const overtime = overtimeLoops.includes(mode);
      const fade = overlap ? difficultyFade : overtime && overtimeLoops.includes(this.track?.mode) ? .12 : 0;
      this.stopTrack(fade);
      const startAt = this.ctx.currentTime;
      const gain = this.ctx.createGain();
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const duration = buffer.duration;
      const offset = (this.offsets.get(mode) ?? 0) % duration;
      gain.gain.setValueAtTime(0, startAt);
      gain.gain.linearRampToValueAtTime(1, startAt + (fadeIn || fade || .014));
      source.connect(gain).connect(overtime ? this.overtimeBus : this.musicBus);
      const track = { source, gain, mode, startAt, offset, duration };
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        if (this.fadingTrack === track) this.fadingTrack = null;
      };
      this.track = track;
      source.start(startAt, offset);
    });
  }
}
