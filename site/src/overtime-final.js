import { conveyor } from './conveyor.js?v=2ba44304a7cf';
import { misterGroundY, misterFrameSize, misterFrameFoot } from './line.js?v=2ba44304a7cf';
import { assets, tools } from './config.js?v=2ba44304a7cf';
import { toolStep } from './art.js?v=2ba44304a7cf';

export const finalSetTime = 5000;
export const finalSetCount = 6;
export const finalCommandCount = 6;
const finalTime = finalSetTime * finalSetCount;
const speakAt = 1350;
const arrivalAt = 3800;
const acceptAt = 4650;
const revealTime = 1400;
const assemblyOrder = [
  { name:'中央ボディ', sections:['center-body','unlit-side'] },
  { name:'前フェンダー', sections:['front-fender','far-front-fender'] },
  { name:'後フェンダー', sections:['rear-fender'] },
  { name:'上部シェル', sections:['upper-shell'] },
  { name:'フロントパネル', sections:['front-panel','unlit-x'] },
  { name:'X字ライトユニット', sections:['lit-x','side-light'] }
];
const progress = (time, duration) => Math.max(0, Math.min(1, time / duration));

export class FinalAssembly {
  constructor(random = Math.random) {
    this.random = random;
    this.set = -1;
    this.step = 0;
    this.parts = 0;
    this.finished = false;
  }

  advance(elapsed) {
    if (this.finished) return;
    if (elapsed >= finalTime) {
      this.finished = true;
      return;
    }
    const set = Math.floor(elapsed / finalSetTime);
    if (set === this.set) return;
    this.set = set;
    this.step = 0;
    this.commands = Array.from({ length:finalCommandCount }, () => tools[Math.floor(this.random() * tools.length)].id);
  }

  input(elapsed, set, id, gesture) {
    this.advance(elapsed);
    if (this.finished || this.set < 0 || this.set !== set || this.step === finalCommandCount) return;
    if (id !== this.commands[this.step] || gesture !== tools[id].gesture) {
      this.step = 0;
      return 'miss';
    }
    this.step++;
    if (this.step < finalCommandCount) return 'correct';
    this.parts++;
    return 'assembled';
  }
}

export function openFinalAssembly({ floor, controls, hud, order, meter, readout, caption, previousCar, sound, isStopped, previewFinal = false, onIntro, onWorkStart, onProgress, onSpeech, onWorkFrame, onOutcome, onFinish }) {
  const tractor = assets.finalTractor;
  const assembly = new FinalAssembly();
  const actor = document.createElement('img');
  actor.className = 'overtime-mister';
  actor.alt = 'ミスターM';
  actor.style.width = misterFrameSize / conveyor.width * 100 + '%';
  actor.style.height = misterFrameSize / conveyor.height * 100 + '%';
  actor.style.top = (misterGroundY - misterFrameSize * misterFrameFoot) / conveyor.height * 100 + '%';
  const work = document.createElement('div');
  work.className = 'overtime-final-tractor';
  work.setAttribute('aria-label', '最終組立車両');
  function sectionImage(section) {
    return Object.assign(document.createElement('img'), { src:tractor, alt:'', className:'x-' + section });
  }
  work.append(Object.assign(document.createElement('img'), {
    src:assets.finalChassis, alt:'前後のクローラと電動ユニットを搭載したシャーシ', className:'x-chassis-base'
  }));
  const parts = assemblyOrder.map(({ name, sections }, index) => {
    const layer = document.createElement('div');
    layer.dataset.part = index;
    layer.dataset.partName = name;
    layer.hidden = true;
    layer.append(...sections.map(sectionImage));
    work.append(layer);
    return layer;
  });
  const status = document.createElement('div');
  status.className = 'overtime-final-parts';
  status.setAttribute('aria-live', 'polite');
  hud.prepend(status);
  floor.append(actor, work);
  work.hidden = true;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let frame, last, elapsed = 0, stage = 'intro', walkingPose, displayedSet = -1;
  let spoke = false;
  floor.dataset.phase = 'final-intro';
  actor.src = assets.misterPoses.walk0;
  actor.style.left = '107%';
  readout.textContent = '最終組立';
  onProgress(0, 0);
  caption.textContent = '最終組立ラインへ切り替え';

  function displayPose(pose) {
    if (pose === walkingPose) return;
    walkingPose = pose;
    actor.src = assets.misterPoses[pose];
  }

  function showOrder() {
    if (displayedSet !== assembly.set) {
      displayedSet = assembly.set;
      floor.dataset.finalSet = String(assembly.set + 1);
      order.replaceChildren(...assembly.commands.map(id => {
        const box = toolStep(id);
        box.dataset.overtimeOrderTool = id;
        return box;
      }));
    }
    for (const [index, icon] of Array.from(order.children).entries()) {
      icon.classList.toggle('done', index < assembly.step);
      icon.classList.toggle('current', index === assembly.step);
    }
    const done = assembly.step === finalCommandCount;
    for (const button of controls.children) {
      button.disabled = done;
      button.setAttribute('aria-current', String(Number(button.dataset.overtimeTool) === assembly.commands[assembly.step]));
    }
    status.textContent = 'セット ' + (assembly.set + 1) + ' / 6　組付け済み ' + assembly.parts + ' / 6' +
      (done ? '　' + assemblyOrder[assembly.parts - 1].name + 'を組み付けました' : '');
    caption.textContent = '';
  }

  function startWork(now) {
    stage = 'work';
    onWorkStart();
    onSpeech('');
    elapsed = previewFinal ? finalTime - finalSetTime : 0;
    onWorkFrame(elapsed);
    last = now;
    floor.dataset.phase = 'final-work';
    work.style.left = '50%';
    displayPose('ready');
    controls.hidden = hud.hidden = false;
    meter.max = finalSetTime;
    meter.value = finalSetTime;
    meter.setAttribute('aria-label','セット残り時間');
    assembly.advance(elapsed);
    showOrder();
  }

  const previousX = Number.parseFloat(previousCar?.style.left) || 50;

  function drawIntro(now) {
    if (previousCar && !previousCar.hidden) {
      previousCar.style.left = (previousX - (previousX + 16) * progress(elapsed, 400)) + '%';
      previousCar.hidden = reducedMotion.matches || elapsed >= 400;
    }
    const walking = progress(elapsed - 400, 950);
    actor.style.left = (reducedMotion.matches ? 84 : 107 - 23 * walking) + '%';
    displayPose(walking < 1 ? 'walk' + Math.floor(elapsed / 115) % 2 : elapsed < arrivalAt ? 'ready' : 'point');
    actor.classList.toggle('overtime-mister-facing-line', walking < 1);
    if (!spoke && elapsed >= speakAt) {
      spoke = true;
      caption.textContent = '';
      onSpeech('ミスターM「君なら、これも組み立てられるはずだ。」', actor);
      sound.effect('mister-challenge');
    }
    if (elapsed >= arrivalAt) {
      onSpeech('');
      work.hidden = false;
      work.style.left = (reducedMotion.matches ? 50 : -16 + 66 * progress(elapsed - arrivalAt, acceptAt - arrivalAt)) + '%';
      caption.textContent = '特別車両を搬入';
    }
    if (elapsed >= acceptAt) startWork(now);
  }

  function advanceClock(now) {
    if (last !== undefined && !isStopped()) {
      const dt = Math.max(0, now - last);
      elapsed += stage === 'intro' ? Math.min(50, dt) : dt;
    }
    last = Math.max(last ?? now, now);
  }

  function showOutcome() {
    stage = 'outcome';
    const complete = assembly.parts === finalSetCount;
    onOutcome(complete);
    elapsed = 0;
    floor.dataset.phase = 'final-outcome';
    onProgress(finalTime, assembly.parts);
    controls.hidden = true;
    meter.hidden = true;
    status.textContent = '組付け済み ' + assembly.parts + ' / 6';
    caption.textContent = complete ? '最終組立 完成！' : '最終組立終了　組付け済み ' + assembly.parts + ' / 6';
    if (complete) {
      displayPose('step');
      actor.classList.add('overtime-mister-approval');
      sound.effect('success');
    }
  }

  function syncWork() {
    const set = assembly.set;
    assembly.advance(elapsed);
    if (assembly.finished) {
      showOutcome();
      return false;
    }
    onProgress(elapsed, assembly.parts);
    meter.value = finalSetTime - elapsed % finalSetTime;
    if (set !== assembly.set) showOrder();
    onWorkFrame(elapsed);
    return true;
  }

  function tick(now) {
    advanceClock(now);
    if (stage === 'intro') drawIntro(now);
    else if (stage === 'work') syncWork();
    else if (elapsed >= revealTime) {
      onFinish(assembly.parts);
      return;
    }
    frame = requestAnimationFrame(tick);
  }

  function resetFrame() { last = undefined; }
  document.addEventListener('visibilitychange', resetFrame);
  if (!previewFinal) onIntro(acceptAt / 1000);
  if (previewFinal) {
    assembly.parts = finalSetCount - 1;
    for (const layer of parts.slice(0, assembly.parts)) {
      layer.hidden = false;
      layer.classList.add('installed');
    }
    work.hidden = false;
    startWork(performance.now());
    onProgress(elapsed, assembly.parts);
  }
  frame = requestAnimationFrame(tick);
  return {
    resetFrame,
    get parts() { return assembly.parts; },
    get token() { return stage === 'work' ? 'final:' + assembly.set : null; },
    input(id, gesture) {
      if (stage !== 'work' || isStopped()) return;
      const set = assembly.set;
      advanceClock(performance.now());
      if (!syncWork()) return;
      const result = assembly.input(elapsed, set, id, gesture);
      if (!result) return;
      if (result !== 'miss') onWorkFrame(elapsed, id);
      sound.effect(result === 'miss' ? 'miss' : 'tool' + id);
      if (result === 'assembled') {
        const part = parts[assembly.parts - 1];
        part.hidden = false;
        part.classList.add('installed');
        sound.effect('success');
        onProgress(elapsed, assembly.parts);
      }
      showOrder();
    },
    close(keepScene = false) {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', resetFrame);
      if (keepScene) return;
      actor.remove();
      work.remove();
      status.remove();
      meter.hidden = false;
    }
  };
}
