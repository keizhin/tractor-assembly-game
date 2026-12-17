import { assets } from './config.js?v=75682b6b18eb';

const tracks = {
  home: [55, 55, 82, 55, 65, 55, 98, 82],
  play: [82, 82, 98, 82, 110, 82, 123, 98],
  bonus: [42, 0, 46, 0, 42, 0, 39, 0],
  results: [131, 165, 196, 262]
};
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
  }
  stopVoice() { window.speechSynthesis?.cancel(); }
  silence(active) {
    if (this.silent === active) return;
    this.silent = active;
    if (this.output) this.output.gain.value = active ? 0 : 1;
    if (active) this.stopVoice();
  }
  speak(line, rate = 1) {
    if (this.silent) return;
    if (!this.settings.voice || !this.settings.se || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
    const voice = speechSynthesis.getVoices().find(candidate => candidate.localService && candidate.lang.startsWith('ja'));
    if (!voice) return;
    this.stopVoice();
    const utterance = new SpeechSynthesisUtterance(line);
    utterance.voice = voice;
    utterance.lang = 'ja-JP';
    utterance.rate = rate;
    utterance.volume = this.settings.se / 100;
    speechSynthesis.speak(utterance);
  }
  unlock() {
    const Audio = window.AudioContext ?? window.webkitAudioContext;
    if (!Audio) return;
    if (!this.ctx) {
      this.ctx = new Audio();
      this.output = this.ctx.createGain();
      this.output.gain.value = this.silent ? 0 : 1;
      this.output.connect(this.ctx.destination);
    }
    this.ctx.resume().catch(() => {});
    window.speechSynthesis?.getVoices();
    for (const url of Object.values(assets.sounds)) if (url) this.sample(url);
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
  tone(hz, time, length, volume, type, output = this.output) {
    if (!hz || !volume) return;
    const osc = this.ctx.createOscillator(), env = this.ctx.createGain();
    osc.type = type; osc.frequency.value = hz;
    env.gain.setValueAtTime(volume, time);
    env.gain.exponentialRampToValueAtTime(.001, time + length);
    osc.connect(env).connect(output); osc.start(time); osc.stop(time + length);
  }
  effect(key) {
    if (!this.ctx || !this.settings.se || this.silent) return;
    const url = assets.sounds[key];
    if (url) {
      this.sample(url).then(buffer => {
        if (!buffer || !this.settings.se || this.silent) return;
        const source = this.ctx.createBufferSource();
        const volume = this.ctx.createGain();
        volume.gain.value = this.settings.se / 100 * .60;
        source.buffer = buffer;
        source.connect(volume).connect(this.output);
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
  music(mode) {
    if (!this.ctx) return;
    if (mode !== this.mode) {
      if (this.track) {
        const { source, startAt, offset, duration } = this.track;
        if (source.loop) this.offsets.set(this.mode, (offset + this.ctx.currentTime - startAt) % duration);
        source.stop();
        this.track = null;
      }
      this.bus?.disconnect();
      const bus = this.ctx.createGain();
      this.bus = bus;
      bus.connect(this.output);
      this.beat = 0;
      this.at = this.ctx.currentTime;
      this.mode = mode;
      this.musicLoading = Boolean(assets.music[mode]);
      if (this.musicLoading) {
        this.sample(assets.music[mode]).then(buffer => {
          if (this.bus !== bus) return;
          this.musicLoading = false;
          if (!buffer) return;
          const source = this.ctx.createBufferSource();
          source.buffer = buffer;
          source.loop = mode !== 'results';
          const offset = source.loop ? (this.offsets.get(mode) ?? 0) % buffer.duration : 0;
          const startAt = this.ctx.currentTime;
          source.connect(bus);
          source.start(startAt, offset);
          this.track = { source, startAt, offset, duration:buffer.duration };
        });
      }
    }
    const volume = this.settings.bgm / 100;
    if (this.track || this.musicLoading) { this.bus.gain.value = volume * .56; return; }
    this.bus.gain.value = volume;
    if (!tracks[mode] || this.ctx.currentTime < this.at) return;
    if (mode === 'results' && this.beat >= tracks.results.length) return;
    const hz = tracks[mode][this.beat % tracks[mode].length];
    const now = this.ctx.currentTime;
    this.tone(hz, now, .22, .13, mode === 'play' ? 'sawtooth' : 'triangle', this.bus);
    if (mode === 'bonus') this.tone(1500, now, .03, .04, 'square', this.bus);
    if (mode === 'play' && this.beat % 2 === 0) this.tone(46, now, .14, .1, 'sine', this.bus);
    if (mode === 'home' && this.beat % 4 === 0) this.tone(440, now, .07, .035, 'square', this.bus);
    this.beat++;
    this.at = now + (mode === 'play' ? .17 : mode === 'bonus' ? .25 : .3);
  }
}
