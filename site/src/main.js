import { tools, rules, defaults, minimumTaktOptions, normalizeMinimumTakt, relief, dialogue, assets } from './config.js?v=93264e29dfb1';
import { Game } from './game.js?v=93264e29dfb1';
import { toolArt, preloadArt } from './art.js?v=93264e29dfb1';
import { paintLine } from './line.js?v=93264e29dfb1';
import { Sound } from './audio.js?v=93264e29dfb1';

const previewLineAdjuster = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) &&
  new URLSearchParams(location.search).get('test-relief') === 'line-adjuster';
const previewRelief = previewLineAdjuster ? relief.findIndex(person => person.art === 'line_adjuster') : undefined;

const $ = id => document.getElementById(id);
const read = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem('tractor.v01.' + key)) ?? fallback; }
  catch { return fallback; }
};
const save = (key, value) => {
  try { localStorage.setItem('tractor.v01.' + key, JSON.stringify(value)); }
  catch { /* Storage can be unavailable in private contexts. */ }
};
const savedSettings = read('settings', {});
const settings = { ...defaults, ...savedSettings };
settings.minimum = normalizeMinimumTakt(settings.minimum);
if (savedSettings?.minimum !== undefined && savedSettings.minimum !== settings.minimum) save('settings', settings);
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
  button.dataset.gesture = tool.gesture;
  button.setAttribute('aria-label', tool.name + ' ' + (tool.gesture === 'tap' ? 'タッチ' : '上フリック'));
  const label = document.createElement('span');
  label.innerHTML = names[tool.id] + '<small>' + (tool.gesture === 'tap'
    ? '<b class="gesture-symbol" aria-hidden="true">●</b> タッチ'
    : '<b class="gesture-symbol" aria-hidden="true">↑</b> フリック') +
    ' <kbd>' + (tool.id + 1) + '</kbd></small>';
  button.append(icon(tool.id), label);
  $('toolbox').append(button);
}
preloadArt([
  ...Object.values(assets.poses).flatMap(Object.values),
  ...assets.tractors.flatMap(Object.values),
  ...assets.cutIns
]);
$('hero').src = assets.home;
$('over-portrait').src = assets.gameOver;

function emit(key) {
  if (key === 'shiftComplete') {
    sound.effect(game.planReached ? 'success' : 'heal');
    if (game.planReached) sound.speak(game.over, 1);
    return;
  }
  if (key === 'relief') {
    if (game.cutIn.kind !== 3) playReliefCue(game.cutIn.kind);
    return;
  }
  sound.effect(key === 'incomplete' ? 'miss' : key);
  if (/^tool[0-4]$/.test(key)) workEffect = { tool: Number(key.at(-1)), startedAt: game.clock, car: game.activeCar };
  if (key === 'resumeTime') sound.speak(dialogue.surprised, 1.11);
  if (key === 'over') sound.speak(dialogue.ending, 1.07);
  if (key === 'warning' && settings.vibration && !document.hidden) navigator.vibrate?.(95);
  if (key === 'success') feedback = { line: '組立完了', until: game.clock + 390 };
  if (key === 'miss' || key === 'protectedMiss') {
    workEffect = null;
    feedback = { line: key === 'protectedMiss' ? '新米のサポート中　手順を最初から' : '入力ミス　手順を最初から',
      until: game.clock + 520, danger: key === 'miss' };
  }
  if (key === 'incomplete' && game.life > 0) sound.speak(dialogue.incomplete, 1.12);
}
function playReliefCue(kind) {
  sound.effect('relief-' + relief[kind].art);
  sound.speak(relief[kind].line, [1.12, 1, .95, .83, 1][kind]);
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
  $('shift-ending').hidden = true;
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
    <label>最低タクト <select id="minimum">${minimumTaktOptions.map(seconds => `<option value="${seconds}">${seconds}秒${seconds === defaults.minimum ? '（初期設定）' : ''}</option>`).join('')}</select></label>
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
function guideShot(name, caption, marks) {
  const annotations = marks.map(([x,y,w,h]) =>
    `<span class="guide-mark${y < 5 ? ' guide-mark-arrow-below' : ''}" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%"></span>`).join('');
  return `<figure><div class="guide-shot"><img loading="lazy" src="${assets.guide[name]}" alt="${caption}">
    <div aria-hidden="true">${annotations}</div></div><figcaption>${caption}</figcaption></figure>`;
}

function guideMenu(active) {
  return `<nav class="guide-tabs" aria-label="解説ページの切り替え">
    <button data-action="guide"${active === 'guide' ? ' aria-current="page"' : ''}>遊び方</button>
    <button data-action="characters"${active === 'characters' ? ' aria-current="page"' : ''}>キャラクター紹介</button>
    <button data-action="reliefGuide"${active === 'reliefGuide' ? ' aria-current="page"' : ''}>リリーフマン紹介</button>
  </nav>`;
}

function showGuide(kind, title, content) {
  showPanel(kind, title, guideMenu(kind) + content, [['home','ホーム'], ['start','ゲームスタート']]);
  const heading = $('panel-title');
  heading.closest('.sheet').scrollTop = 0;
  heading.focus({preventScroll:true});
}

function guide() {
  showGuide('guide', '遊び方', `<section>
    <h3>工具を順番に使う</h3>
    <p>トラクターは右から左へ流れます。車両の上で光っている工具を左から順に使い、作業区画の左端までに組み立てましょう。</p>
    ${guideShot('ready','車両の上に工具の順番、画面下に工具ボタンがあります。',[[39,31,22,9],[.5,87,52,12],[53,87,35,12]])}
    <ul>
      <li><strong>タップ</strong>　ハンマー・ラジペン・トルクレンチ。PCはクリックまたは <kbd>1</kbd>〜<kbd>3</kbd>。</li>
      <li><strong>上フリック</strong>　ソケット・プラスビット。PCは上ドラッグまたは <kbd>4</kbd>・<kbd>5</kbd>。</li>
    </ul>
  </section><section>
    <h3>作業区画の表示を見分ける</h3>
    <div class="guide-zone-grid">
      ${guideShot('ready','緑の「受付中」なら入力できます。',[[39.5,23,22,8]])}
      ${guideShot('complete','青緑の「✓ 作業完了」で、プレイヤーは右端の0％へ戻ります。',[[39.5,23,22,8]])}
      ${guideShot('occupied','赤点滅の「前工程 作業中」は、車両が20％に達するまで工具を使えません。',[[39.5,23,22,8]])}
    </div>
    <p>左側の「警告区画」は80％からです。表示が「受付中」なら、警告区画内でも工具を使えます。</p>
  </section><section>
    <h3>ライフとミス</h3>
    ${guideShot('ending','画面上部にライフと回復、中央にゲームオーバーの演出が表示されます。',[[53,0.5,40,7.3]])}
    <ul>
      <li>ライフは3つ。入力ミスで手順が最初に戻ります。通常作業での累計ミスは作業結果に表示します。</li>
      <li>ライフを1つ使うのは、未完了で左端を通過したときと、リリーフを呼んだときです。ライフが0になると作業結果へ進みます。</li>
      <li>警告区画に入る前にノーミスで3台連続完成させると、ライフが1つ回復します。</li>
    </ul>
  </section><section>
    <h3>生産台数・得点・タクトタイム</h3>
    <p>画面上部に計画台数と生産台数が並びます。プレイ時間は最大8分。計画台数は設定した最低タクトから決まり、通常作業とボーナスで完成させた車両を生産台数に加えます。</p>
    ${guideShot('ready','上段にタクト、速度レベル、配点倍率があります。',[[.5,8,99,11.5]])}
    <p>通常作業の基礎点は、${Object.entries(rules.baseByCommands).map(([count, points]) => count + 'コマンドで' + points + '点').join('、')}です。タクトと完成位置に応じて倍率がかかります。</p>
    <p>早く組み立てるほど得点倍率が上がります。タクトは8秒から始まり、通常車両を10台完成させるごとに次の車両から1秒短縮されます。最低タクトは設定で3秒（初期設定）または2秒を選べます。</p>
  </section>`);
}

const characterProfiles = [
  ['player', 'プレイヤー', '中央の区画を担当。指定された工具を順番に使い、組立が終わると作業開始位置に戻ります。'],
  ['upstream', '前工程', '右側の区画を担当。トラクターの乗降ステップ付近をインパクトで作業します。作業が遅れると、プレイヤーの区画に一時的に入ります。'],
  ['downstream', '後工程', '左側の区画を担当。トルクレンチで車体やタイヤ周りを作業します。未完了の車両が流れてくると、プレイヤーに注意します。']
];

function characters() {
  const cards = characterProfiles.map(([role, name, description]) => `<section class="guide-character">
    <img src="${assets.profiles[role]}" alt="${name}のバストアップ">
    <h3>${name}</h3>
    <p>${description}</p>
  </section>`).join('');
  showGuide('characters', 'キャラクター紹介', `<div class="guide-character-grid">${cards}</div>`);
}

const reliefHelp = {
  rookie:'現在の車両の残りコマンドを半分（端数切り上げ）進めます。その車両でミスすると手順は戻りますが、ミス回数には加算されません。',
  support:'現在の車両を含む3台で入力ミスを無効にします。手順は保持されます。未完了で区画を出た場合はライフが減ります。',
  line_adjuster:'現在の車両が区画を出るまで、車間を保ったままライン全体が75％の速度になります。次の車両は通常速度で搬送されます。',
  veteran:'現在の車両と次の車両を自動で完成させます。',
  mister_m:`時計が止まってから登場し、15秒間のボーナスが始まります。完成した車両は必要コマンド数×${rules.bonusPerCommand}点。ミスで手順は戻り、ボーナス中の回復用連続記録がリセットされます。`
};

function reliefGuide() {
  const cards = [...relief].sort((a,b) => b.weight - a.weight).map(role => `<section class="guide-character">
    <img src="${assets.profiles[role.art]}" alt="${role.name}のバストアップ">
    <h3>${role.name} <span>${role.weight}％</span></h3>
    <p>${reliefHelp[role.art]}</p>
  </section>`).join('');
  showGuide('reliefGuide', 'リリーフマン紹介', `<section>
    <p>ライフが2つ以上あるとき、「リリーフ」ボタンまたはPCの <kbd>R</kbd> で呼べます。ライフを1つ消費して5人から抽選され、回復で呼び出し枠がリセットされるまで最大2回使えます。</p>
    </section><div class="guide-character-grid guide-relief-grid">${cards}</div>`);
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
  const stats = [['総スコア',game.score,'点'],['計画台数',game.plannedCount,'台'],['生産台数',game.productionCount,'台'],['通常製造',game.normalCount,'台'],
    ['ボーナス製造',game.bonusCount,'台'],['通常スコア',game.normalPoints,'点'],
    ['ボーナススコア',game.bonusPoints,'点'],['到達タクト',game.takt/1000,'秒'],['リリーフ',game.calls,'回'],['入力ミス',game.misses,'回']];
  showPanel('results','作業結果', '<p>' + game.over + '</p><dl class="stats">' +
    stats.map(([label,value,unit],i) => `<div class="${i ? '' : 'total'}"><dt>${label}</dt><dd>${nf.format(value)} ${unit}</dd></div>`).join('') +
    '</dl>', [['start','リトライ'],['home','ホーム']]);
}
const actions = { start, home, pause, settings:showSettings,
  playSettings() {
    if (!game || game.over) return;
    pause();
    showSettings();
  }, resume:closePanel, scores, guide, characters, reliefGuide,
  relief: () => game?.call(previewRelief),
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
  $('planned-count').textContent = nf.format(game.plannedCount);
  $('count').textContent = nf.format(game.productionCount);
  const seconds = Math.ceil(game.remainingTime / 1000);
  $('shift-clock').textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2,'0');
  $('shift-clock').classList.toggle('low-time', seconds <= 30);
  $('life').textContent = '♥'.repeat(game.life) + '♡'.repeat(rules.lives-game.life);
  $('life').classList.toggle('heal', game.clock - game.healedAt < 600);
  $('recovery').textContent = (bonus?.streak ?? game.streak) + '/3';
  $('takt').textContent = bonus ? (bonus.left / 1000).toFixed(1) + '秒' : game.takt / 1000 + '秒';
  const band = Math.min(bandNodes.length - 1, Math.floor(game.position * bandNodes.length));
  const nextSerial = (Math.floor((game.normalCount - Number(game.car.done)) / rules.taktInterval) + 1) * rules.taktInterval;
  $('speed-level').textContent = 'Lv.' + (1 + (rules.startTakt - game.takt) / 1000);
  const speedReadout = $('next-takt');
  const adjusted = game.conveyorSpeedFactor !== 1 && !game.over;
  speedReadout.classList.toggle('adjusted', adjusted);
  speedReadout.textContent = adjusted ? '搬送速度 ' + Math.round(game.conveyorSpeedFactor * 100) + '％' :
    game.takt === game.settings.minimum * 1000 ? '最低タクト到達' :
    nextSerial <= game.normalCount ? '次の車両から短縮' : '次の短縮まで あと ' + (nextSerial - game.normalCount) + ' 台';
  $('factor').textContent = bonus ? 'BONUS' : '×' + multiplierFormat.format(rules.taktFactor[game.takt / 1000] * (car.delayed ? rules.delayFactor : 1) * rules.positionFactor[band]);
  if (lastBand !== (bonus ? -1 : band)) {
    lastBand = bonus ? -1 : band;
    bandNodes.forEach((node, index) => node.classList.toggle('selected', index === lastBand));
  }
  $('relief').disabled = !game.canCall;
  stage.classList.toggle('bonus-stage', !!bonus);
  $('occupied-zone').hidden = !game.occupied;
  const zoneState = car.done ? 'done' : car.missed || game.over ? 'missed' : game.occupied ? 'occupied' : 'ready';
  if (stage.dataset.workState !== zoneState) {
    stage.dataset.workState = zoneState;
    $('work-zone-status').textContent = {
      ready:'受付中', done:'✓ 作業完了', occupied:'前工程 作業中', missed:'受付終了'
    }[zoneState];
  }
  stage.classList.toggle('work-pulse', zoneState === 'occupied' && settings.flash &&
    Math.floor(game.clock / 300) % 2 === 0);
  $('warning-zone').classList.toggle('alarm', game.warning);
  $('warning-zone').classList.toggle('lit', game.warning && (!settings.flash || Math.floor(game.clock / 170) % 2 === 0));
  const stepIndex = car.missed ? -1 : car.step;
  const sequence = car.model.commands.join('') + ':' + stepIndex;
  if (sequence !== lastSequence) {
    lastSequence = sequence;
    for (const button of $('toolbox').children) {
      button.setAttribute('aria-current', String(Number(button.dataset.tool) === car.model.commands[stepIndex]));
    }
    $('sequence').replaceChildren(...car.model.commands.map((id, i) => {
      const step = document.createElement('span');
      step.className = 'step' + (i < stepIndex ? ' done' : i === stepIndex ? ' current' : '');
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
  const downstreamAngry = !bonus && time < game.downstreamAngryUntil;
  const message = warning ? dialogue.time : game.warning ? '警告　搬送限界まであと少し' :
    downstreamAngry ? '後工程「' + dialogue.incomplete + '」 ライフ −1' :
    game.occupied ? '前工程の作業中　「' + dialogue.upstream + '」' :
    time < game.reactionUntil ? '前工程　「' + dialogue.surprised + '」' :
    feedback && time < feedback.until ? feedback.line : game.support ? 'サポート中　残り ' + game.support + ' 台' : '';
  if ($('notice').textContent !== message) $('notice').textContent = message;
  $('notice').className = 'notice' + (game.warning || downstreamAngry || (message === feedback?.line && feedback.danger) ? ' danger' : '') +
    (warning && settings.flash && !game.paused ? ' blink' : '');
  const cutin = $('cutin');
  cutin.hidden = !game.cutIn || time < game.cutIn.startedAt || time >= game.cutIn.until;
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
      if (kind === 3) playReliefCue(kind);
    }
  }
  const introAge = bonus ? rules.bonusTime - bonus.left : Infinity;
  const clock = $('stop-clock');
  const locked = introAge >= rules.clockStop;
  clock.hidden = introAge >= rules.clockStop + rules.clockHold + rules.cutInEntry;
  if (!clock.hidden) {
    const turn = Math.min(1, introAge / rules.clockStop) ** 2;
    clock.classList.toggle('locked', locked);
    clock.style.setProperty('--short-hand', (1 - turn) * -52 + 'deg');
    clock.style.setProperty('--long-hand', (1 - turn) * -157 + 'deg');
    const fade = Math.max(0, introAge - rules.clockStop - rules.clockHold) / rules.cutInEntry;
    clock.style.setProperty('--clock-opacity', String(1 - fade));
  }
  const stopAge = introAge - rules.clockStop;
  $('time-stop').hidden = stopAge < 0 || stopAge >= rules.timeStopEffect;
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
  for (const canvas of Object.values(lineCanvases)) {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(box.width*dpr);
    canvas.height = Math.round(box.height*dpr);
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
  if (game && panel !== 'results') {
    game.update(dt);
    draw();
    if (game.over) {
      if (endedAt === null) {
        endedAt = now;
        if (game.timeUp) {
          const reached = game.planReached;
          $('shift-ending').classList.toggle('plan-reached', reached);
          $('shift-title').textContent = reached ? '計画台数到達！！' : '作業時間終了！';
          $('shift-message').textContent = reached ? '君も晴れて立派なラインマン💪' : '8分間の組立、お疲れさまでした！';
          $('shift-counts').textContent = '計画 ' + nf.format(game.plannedCount) + ' 台 ／ 生産 ' + nf.format(game.productionCount) + ' 台';
          $('shift-ending').hidden = false;
        } else {
          $('game-over').hidden = false;
          $('over-line').textContent = '後工程　「' + dialogue.ending + '」';
        }
      }
      if (now - endedAt >= rules.ending) results();
    }
  }
  sound.music(musicMode());
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
