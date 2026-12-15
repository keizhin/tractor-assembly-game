import { tools, rules, defaults, relief, dialogue, assets } from './config.js';
import { Game } from './game.js';
import { render, toolArt, preloadArt } from './art.js';
import { paintLine } from './line.js';
import { Sound } from './audio.js';

const $ = id => document.getElementById(id);
const read = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem('tractor.v01.' + key)) ?? fallback; }
  catch { return fallback; }
};
const save = (key, value) => {
  try { localStorage.setItem('tractor.v01.' + key, JSON.stringify(value)); }
  catch { /* Storage can be unavailable in private contexts. */ }
};
const settings = { ...defaults, ...read('settings', {}) };
const sound = new Sound(settings);
let game, panel, endedAt = null, previous, lastSequence, lastCutIn, feedback;
const pointers = new Map();
let multi = false;
let announcedCar, announcedBonus, workEffect, lastBand;
const lineCanvases = Object.fromEntries(['background','belt','vehicles','people','effects']
  .map(name => [name, $('line-' + name)]));
const bandNodes = rules.positionFactor.map((factor, index) => {
  const band = document.createElement('span');
  band.innerHTML = '<b>' + index * 10 + '%</b><small>×' + factor.toFixed(1) + '</small>';
  $('position-bands').append(band);
  return band;
});
const nf = new Intl.NumberFormat('ja-JP');
const multiplierFormat = new Intl.NumberFormat('ja-JP', { minimumFractionDigits:2, maximumFractionDigits:2 });
const names = ['ハンマー', 'ラジペン', 'トルクレンチ', 'ソケット', 'プラスビット'];
const stage = $('stage');

function icon(id) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 48;
  canvas.dataset.toolIcon = id;
  toolArt(canvas, id);
  return canvas;
}

for (const tool of tools) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'tool';
  button.dataset.tool = tool.id;
  button.setAttribute('aria-label', tool.name + ' ' + (tool.gesture === 'tap' ? 'タッチ' : '上フリック'));
  const label = document.createElement('span');
  label.innerHTML = names[tool.id] + '<small>' + (tool.gesture === 'tap' ? 'タッチ' : '上フリック ↑') +
    ' <kbd>' + (tool.id + 1) + '</kbd></small>';
  button.append(icon(tool.id), label);
  $('toolbox').append(button);
}
preloadArt([
  ...Object.values(assets.poses).flatMap(Object.values),
  ...assets.tractors.flatMap(Object.values),
  ...assets.cutIns
]);
render($('hero'), null, settings);

function emit(key) {
  sound.effect(key === 'relief' ? 'relief-' + relief[game.cutIn.kind].art : key);
  if (/^tool[0-4]$/.test(key)) workEffect = { tool: Number(key.at(-1)), startedAt: game.clock, car: game.activeCar };
  if (key === 'relief') sound.speak(relief[game.cutIn.kind].line, [1.12, 1, .95, .83][game.cutIn.kind]);
  if (key === 'resumeTime') sound.speak(dialogue.surprised, 1.11);
  if (key === 'over') sound.speak(dialogue.ending, 1.07);
  if (key === 'warning' && settings.vibration && !document.hidden) navigator.vibrate?.(95);
  if (key === 'success') feedback = { line: '組立完了', until: game.clock + 390 };
  if (key === 'miss') feedback = { line: '工具か操作が違います', until: game.clock + 520, danger: true };
}
function start() {
  sound.unlock();
  game = new Game(settings, Math.random, emit);
  endedAt = null;
  announcedCar = announcedBonus = null;
  sound.stopVoice();
  lastSequence = lastCutIn = feedback = workEffect = null;
  pointers.clear();
  $('home').hidden = true;
  $('play').hidden = false;
  $('game-over').hidden = true;
  closePanel();
  draw();
}
function home() {
  game = null;
  sound.stopVoice();
  $('home').hidden = false;
  $('play').hidden = true;
  closePanel();
  $('home').querySelector('.primary').focus();
}
function closePanel() {
  panel = null;
  $('panel').hidden = true;
  if (game && !game.over) {
    game.paused = false;
    previous = performance.now();
    $('play').querySelector('[data-action="pause"]').focus();
  }
}
function showPanel(kind, title, content, actions) {
  panel = kind;
  $('panel-title').textContent = title;
  $('panel-content').innerHTML = content;
  $('panel-actions').replaceChildren(...actions.map(([action, label], i) => {
    const btn = document.createElement('button');
    btn.dataset.action = action;
    btn.textContent = label;
    if (i === 0) btn.className = 'primary';
    return btn;
  }));
  $('panel').hidden = false;
  $('panel-actions').firstElementChild.focus();
}
function pause() {
  if (!game || game.over || game.paused) return;
  game.paused = true;
  sound.stopVoice();
  pointers.clear();
  navigator.vibrate?.(0);
  showPanel('pause', '一時停止', '<p>組立ラインを停止しています。</p>',
    [['resume','再開'], ['settings','設定'], ['start','リトライ'], ['home','ホーム']]);
}
function showSettings() {
  showPanel('settings', '設定', `<div class="settings">
    <label>最低タクト <select id="minimum"><option value="1">1秒</option><option value="2">2秒</option><option value="3">3秒</option></select></label>
    <label>BGM音量 <input id="bgm" type="range" min="0" max="100"></label>
    <label>効果音音量 <input id="se" type="range" min="0" max="100"></label>
    <label>警告点滅 <input id="flash" type="checkbox"></label>
    <label>警告振動 <input id="vibration" type="checkbox"></label>
    <label>セリフ音声 <input id="voice" type="checkbox"></label>
  </div>`, [['back','戻る']]);
  for (const [key, value] of Object.entries(settings)) {
    const field = $(key);
    if (!field) continue;
    if (field.type === 'checkbox') field.checked = value;
    else field.value = value;
    field.addEventListener('input', () => {
      settings[key] = field.type === 'checkbox' ? field.checked : Number(field.value);
      save('settings', settings);
      if (key === 'voice') {
        if (settings.voice) sound.speak('セリフ音声をオンにしました。');
        else sound.stopVoice();
      }
    });
  }
}
function guide() {
  showPanel('guide', '遊び方', `<p>車両は右から左へ流れます。車両の上で光る工具を、左から順に使って組み立てます。</p>
    <p>ハンマー・ラジペン・トルクレンチはタッチ。ソケットとプラスビットは上へフリック。PCではクリック・上ドラッグ、または対応順に <kbd>1</kbd>〜<kbd>5</kbd> を使えます。</p>
    <p>車両が左端に着くまでに全工具を使いましょう。赤い区画でも作業できます。前工程の作業員が自工程にいる間は工具を使えません。</p>
    <p>ミスは車両をまたいで数え、3回でライフが1減ります。早めにミスなく3台連続で完成させると1回復します。</p>
    <p>リリーフ（<kbd>R</kbd>）はライフを1消費します。ライフが2以上あるときに使えます。ミスターMのボーナス中はミスしてもライフが減りません。</p>`, [['home','ホーム'], ['start','スタート']]);
}
function scores() {
  const entries = read('scores-final', []);
  const previous = read('scores', []);
  const ranking = rows => '<ol class="scores">' + rows.map(entry =>
    `<li><strong>${nf.format(entry.score)}</strong> 点　通常 ${nf.format(entry.normal)} 台／ボーナス ${nf.format(entry.bonus)} 台</li>`).join('') +
    '</ol>';
  const current = entries.length ? ranking(entries) : '<p>最終配点での記録はまだありません。</p>';
  const archive = previous.length ? '<details><summary>試作配点の記録</summary>' + ranking(previous) + '</details>' : '';
  showPanel('scores', 'ハイスコア', current + archive, [['home','ホーム']]);
}
function results() {
  const record = { score:game.score, normal:game.normalCount, bonus:game.bonusCount };
  save('scores-final', [record, ...read('scores-final', [])].sort((a,b) => b.score - a.score).slice(0,10));
  const stats = [['総スコア',game.score,'点'],['通常製造',game.normalCount,'台'],
    ['ボーナス製造',game.bonusCount,'台'],['通常スコア',game.normalPoints,'点'],
    ['ボーナススコア',game.bonusPoints,'点'],['到達タクト',game.takt/1000,'秒'],['リリーフ',game.calls,'回']];
  showPanel('results','作業結果', '<p>' + game.over + '</p><dl class="stats">' +
    stats.map(([label,value,unit],i) => `<div class="${i ? '' : 'total'}"><dt>${label}</dt><dd>${nf.format(value)} ${unit}</dd></div>`).join('') +
    '</dl>', [['start','リトライ'],['home','ホーム']]);
}
const actions = { start, home, pause, settings:showSettings,
  playSettings() {
    if (!game || game.over) return;
    pause();
    showSettings();
  }, resume:closePanel, scores, guide,
  relief: () => game?.call(),
  back() {
    closePanel();
    if (game) pause();
    else $('home').querySelector('[data-action="settings"]').focus();
  }
};

document.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (button) {
    sound.unlock();
    actions[button.dataset.action]?.();
    sound.music(musicMode());
  }
  const tool = event.target.closest('[data-tool]');
  if (tool && event.detail === 0 && !panel) {
    sound.unlock();
    const id = Number(tool.dataset.tool);
    game?.input(id, tools[id].gesture);
  }
});
document.addEventListener('keydown', event => {
  if (!game || game.over || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
  if (event.key === 'Escape') {
    if (panel === 'settings') actions.back();
    else if (panel === 'pause') closePanel();
    else if (!panel) pause();
    return;
  }
  if (panel) return;
  const id = Number(event.key) - 1;
  if (/^[1-5]$/.test(event.key)) game.input(id, tools[id].gesture);
  if (event.key.toLowerCase() === 'r') game.call();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game && !game.paused && !game.over) pause();
  previous = performance.now();
});
$('toolbox').addEventListener('contextmenu', event => event.preventDefault());
document.addEventListener('pointerdown', event => {
  const target = event.target.closest('[data-tool]');
  if (!game || panel || game.over || event.button !== 0 || (!target && event.pointerType === 'mouse')) return;
  if (!pointers.size) multi = false;
  if (pointers.size) multi = true;
  pointers.set(event.pointerId, { id:target && Number(target.dataset.tool), x:event.clientX, y:event.clientY, at:performance.now() });
  target?.setPointerCapture(event.pointerId);
  if (target) sound.unlock();
});
document.addEventListener('pointercancel', event => pointers.delete(event.pointerId));
document.addEventListener('pointerup', event => {
  const press = pointers.get(event.pointerId);
  pointers.delete(event.pointerId);
  if (!press || press.id == null || multi || performance.now() - press.at >= rules.hold) return;
  const dx = event.clientX - press.x, dy = event.clientY - press.y;
  const gesture = dy <= -rules.flick && -dy > Math.abs(dx) ? 'flickUp'
    : Math.hypot(dx, dy) <= rules.tapSlop ? 'tap' : 'invalid';
  game?.input(press.id, gesture);
});

function draw() {
  const car = game.activeCar;
  const { bonus } = game;
  $('score').textContent = nf.format(game.score);
  $('count').textContent = bonus ? game.normalCount + ' ＋' + game.bonusCount : game.normalCount;
  $('life').textContent = '♥'.repeat(game.life) + '♡'.repeat(rules.lives-game.life);
  $('life').classList.toggle('heal', game.clock - game.healedAt < 600);
  $('miss').textContent = game.misses + '/3';
  $('recovery').textContent = (bonus?.streak ?? game.streak) + '/3';
  $('takt').textContent = bonus ? (bonus.left / 1000).toFixed(1) + '秒' : game.takt / 1000 + '秒';
  const band = Math.min(bandNodes.length - 1, Math.floor(game.position * bandNodes.length));
  const nextSerial = (Math.floor((game.normalCount - Number(game.car.done)) / rules.taktInterval) + 1) * rules.taktInterval;
  $('speed-level').textContent = 'Lv.' + (1 + (rules.startTakt - game.takt) / 1000);
  $('next-takt').textContent = game.takt === game.settings.minimum * 1000 ? '最低タクト到達' :
    nextSerial <= game.normalCount ? '次の車両から短縮' : '次の短縮まで あと ' + (nextSerial - game.normalCount) + ' 台';
  $('factor').textContent = bonus ? 'BONUS' : '×' + multiplierFormat.format(rules.taktFactor[game.takt / 1000] * (car.delayed ? rules.delayFactor : 1) * rules.positionFactor[band]);
  if (lastBand !== (bonus ? -1 : band)) {
    lastBand = bonus ? -1 : band;
    bandNodes.forEach((node, index) => node.classList.toggle('selected', index === lastBand));
  }
  $('relief').disabled = !game.canCall;
  stage.classList.toggle('bonus-stage', !!bonus);
  $('occupied-zone').hidden = !game.occupied;
  $('warning-zone').classList.toggle('alarm', game.warning);
  $('warning-zone').classList.toggle('lit', game.warning && (!settings.flash || Math.floor(game.clock / 170) % 2 === 0));
  const sequence = car.model.commands.join('') + ':' + car.step;
  if (sequence !== lastSequence) {
    lastSequence = sequence;
    for (const button of $('toolbox').children) {
      button.setAttribute('aria-current', String(Number(button.dataset.tool) === car.model.commands[car.step]));
    }
    $('sequence').replaceChildren(...car.model.commands.map((id, i) => {
      const step = document.createElement('span');
      step.className = 'step' + (i < car.step ? ' done' : i === car.step ? ' current' : '');
      step.title = tools[id].name;
      step.append(icon(id));
      return step;
    }));
  }
  const time = game.clock;
  const warning = bonus && bonus.left <= rules.bonusWarning;
  if (warning && announcedBonus !== bonus) {
    announcedBonus = bonus;
    sound.speak(dialogue.time, .86);
  }
  if (game.occupied && announcedCar !== car) {
    announcedCar = car;
    sound.speak(dialogue.upstream, 1.12);
  }
  const message = warning ? dialogue.time : game.warning ? '警告　搬送限界まであと少し' :
    game.occupied ? '前工程の作業中　「' + dialogue.upstream + '」' :
    time < game.reactionUntil ? '前工程　「' + dialogue.surprised + '」' :
    feedback && time < feedback.until ? feedback.line : game.support ? 'サポート中　残り ' + game.support + ' 台' : '';
  if ($('notice').textContent !== message) $('notice').textContent = message;
  $('notice').className = 'notice' + (game.warning || (message === feedback?.line && feedback.danger) ? ' danger' : '') +
    (warning && settings.flash && !game.paused ? ' blink' : '');
  const cutin = $('cutin');
  cutin.hidden = !game.cutIn || time >= game.cutIn.until;
  if (!cutin.hidden) {
    const {kind, startedAt} = game.cutIn;
    const age = time - startedAt;
    const entry = Math.min(1, age / rules.cutInEntry);
    const exit = Math.max(0, (age - rules.cutIn + rules.cutInExit) / rules.cutInExit);
    const travel = Math.max((1 - entry) ** 2, exit ** 2);
    cutin.style.setProperty('--travel', String(travel));
    cutin.style.setProperty('--shine', String(1 - entry));
    if (lastCutIn !== game.cutIn) {
      cutin.dataset.kind = relief[kind].art;
      $('portrait').src = assets.cutIns[kind];
      $('speaker').textContent = relief[kind].name;
      $('quote').textContent = relief[kind].line;
      lastCutIn = game.cutIn;
    }
  }
  const stopAge = bonus ? rules.bonusTime - bonus.left : Infinity;
  $('time-stop').hidden = stopAge >= rules.timeStopEffect;
  if (!$('time-stop').hidden) {
    $('time-stop').style.setProperty('--freeze-progress', String(stopAge / rules.timeStopEffect));
  }
  const progress = (bonus ? bonus.left / rules.bonusTime : game.position) * 100;
  $('progress').setAttribute('aria-valuenow', Math.floor(progress));
  $('progress-fill').classList.toggle('bonus', !!bonus);
  $('progress-fill').style.width = progress + '%';
  paintLine(lineCanvases, game, workEffect);
  for (const canvas of document.querySelectorAll('[data-tool-icon]')) toolArt(canvas, Number(canvas.dataset.toolIcon));
}
function resize() {
  for (const canvas of [...Object.values(lineCanvases), $('hero')]) {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(box.width*dpr);
    canvas.height = Math.round(box.height*dpr);
    if (canvas.id === 'hero') render(canvas,null,settings);
  }
}
const observer = new ResizeObserver(resize);
observer.observe(stage);
observer.observe($('home'));
function musicMode() {
  if (panel === 'results') return 'results';
  if (!game) return 'home';
  if (game.paused || game.over) return 'quiet';
  return game.bonus ? 'bonus' : 'play';
}

function frame(now) {
  const dt = Math.max(0, now - (previous ?? now));
  previous = now;
  if (!game && !$('home').hidden) render($('hero'), null, settings);
  if (game && panel !== 'results') {
    game.update(dt);
    draw();
    if (game.over) {
      if (endedAt === null) {
        endedAt = now;
        $('game-over').hidden = false;
        $('over-line').textContent = '後工程　「' + dialogue.ending + '」';
      }
      if (now - endedAt >= rules.ending) results();
    }
  }
  sound.music(musicMode());
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
