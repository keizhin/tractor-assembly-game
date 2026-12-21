import { tools, rules, inspectorScene, defaults, minimumTaktOptions, normalizeMinimumTakt, relief, dialogue, assets } from './config.js?v=a0bf6ecabbb9';
import { Game } from './game.js?v=a0bf6ecabbb9';
import { conveyor, bodyEdges, tractorGroundY } from './conveyor.js?v=a0bf6ecabbb9';
import { toolArt, preloadArt, toolButton, toolIcon as icon, toolNames as names, toolStep, placeSpeechBubble, tractorSprite } from './art.js?v=a0bf6ecabbb9';
import { paintLine, stationWorker, inspectorApprovalPosition } from './line.js?v=a0bf6ecabbb9';
import { openOvertime } from './overtime.js?v=a0bf6ecabbb9';
import { Sound } from './audio.js?v=a0bf6ecabbb9';

const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const clearPreview = localHost ? new URLSearchParams(location.search).get('test-clear') : null;
const localPreview = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
  ? new URLSearchParams(location.search).get('test-relief')?.replaceAll('-', '_')
  : undefined;
const previewIndex = relief.findIndex(role => role.art === localPreview);
const previewRelief = previewIndex < 0 ? undefined : previewIndex;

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
settings.characterVolume = savedSettings?.characterVolume ?? settings.se;
settings.minimum = normalizeMinimumTakt(settings.minimum);
settings.shiftMinutes = settings.shiftMinutes === 5 ? 5 : 8;
if (savedSettings?.minimum !== undefined && savedSettings.minimum !== settings.minimum) save('settings', settings);
const sound = new Sound(settings);
sound.unlock(false);
sound.music('home');
let game, panel, endedAt = null, finalResult, previous, lastSequence, lastCutIn, feedback;
const pointers = new Map();
let firstPlay = !read('first-play-started', false);
let tutorialCar, visibleToolHint;
const toolHints = new Map();
let inspection, inspectorCharge, pendingInspections = 0;
let multi = false;
let overtimeSession, lastBuiltModel, continueClear;
let overtimeEnabled = false, overtimeStarted = false, overtimeResult;
let announcedCar, announcedBonus, workEffect, lastPreview, reliefImpact;
const impactDetails = {
  rookieAssist: ['rookie', '手順を短縮'],
  protectedMiss: ['rookie', '手順キープ'],
  supportBlock: ['support', '入力ミス無効'],
  veteranComplete: ['veteran', '自動完成　回復ゲージ ＋1'],
  shieldCharge: ['charge', 'バリア補充'],
  shieldedExit: ['shield', 'バリア防御　ライフ維持']
};
const reliefRecapTime = 2400;
const reliefAbility = {
  rookie: () => '残り手順を半分進行・ミスでも手順維持',
  support: () => '3台の入力ミスを無効',
  veteran: () => '2台を自動完成・1台ごとに回復＋1',
  line_adjuster: () => rules.adjustmentCars + '台の搬送速度を' + Math.round(rules.adjustmentSpeed * 100) + '％に',
  inspector: () => 'バリア残り' + nf.format(game.shields) + '回・未完了退出でライフ維持',
  mister_m: () => rules.bonusTime / 1000 + '秒のボーナス・工具数×' + rules.bonusPerCommand + '点'
};
const bonusIntroAge = () => game?.bonus ? rules.bonusTime - game.bonus.left : Infinity;
function syncTimeStopAudio() {
  const age = bonusIntroAge();
  sound.silence(!!game && !game.paused && !game.over && age >= rules.clockStop && age < rules.clockStop + rules.clockHold);
}
function showReliefImpact(kind, label) {
  reliefImpact = { kind, startedAt: game.clock };
  const effect = $('relief-impact');
  effect.dataset.kind = kind;
  $('relief-impact-label').textContent = label;
}
const lineCanvases = Object.fromEntries(['background','belt','vehicles','people','effects']
  .map(name => [name, $('line-' + name)]));
const nf = new Intl.NumberFormat('ja-JP');
const multiplierFormat = new Intl.NumberFormat('ja-JP', { minimumFractionDigits:2, maximumFractionDigits:2 });
const stage = $('stage');

for (const tool of tools) {
  const button = toolButton(tool, true);
  button.dataset.tool = tool.id;
  const hint = document.createElement('span');
  hint.className = 'tool-hint';
  hint.textContent = tool.gesture === 'tap' ? 'タップ' : '↑フリック';
  hint.hidden = true;
  hint.setAttribute('aria-hidden', 'true');
  toolHints.set(tool.id, hint);
  button.append(hint);
  $('toolbox').append(button);
}
preloadArt([
  ...Object.values(assets.poses).flatMap(Object.values),
  ...Object.values(assets.tractors).flatMap(Object.values),
  ...Object.values(assets.mascots).flatMap(Object.values), ...Object.values(assets.mecha).flatMap(Object.values), assets.finalTractor, assets.finalChassis,
  ...assets.cutIns,
  ...Object.values(assets.adjusterPoses),
  ...Object.values(assets.veteranPoses),
  ...Object.values(assets.rookiePoses),
  ...Object.values(assets.supportPoses),
  ...Object.values(assets.misterPoses),
  ...Object.values(assets.inspectorChargePoses),
  ...Object.values(assets.inspectorPoses)
]);
$('inspection-dialogue').textContent = '検査員「' + inspectorScene.line + '」';
$('hero').src = assets.home;
$('home-title-logo').src = assets.homeTitle;
$('home-nickname-logo').src = assets.homeNickname;
$('over-portrait').src = assets.gameOver;

function emit(key, amount) {
  syncTimeStopAudio();
  if (key === 'shieldCharge' && !inspection && !pendingInspections) {
    inspectorCharge = { startedAt:game.clock, x:inspectorApprovalPosition(game) };
  }
  if (impactDetails[key]) {
    const [kind, label] = impactDetails[key];
    showReliefImpact(kind, key === 'shieldCharge' ? label + ' ＋' + amount : label);
    if (['supportBlock','veteranComplete','shieldCharge'].includes(key)) sound.effect(key);
  }
  if (key === 'success' && game.bonus) {
    showReliefImpact('bonus', 'BONUS ＋' + nf.format(rules.bonusPerCommand * game.activeCar.model.commands.length));
  }
  if (key === 'shiftComplete') {
    sound.effect(game.planReached ? 'success' : 'heal');
    return;
  }
  if (key === 'relief') {
    if (game.cutIn.kind !== 3) playReliefCue(game.cutIn.kind);
    return;
  }
  if (key === 'shieldedExit') {
    inspectorCharge = undefined;
    pendingInspections++;
    sound.effect('heal');
    return;
  }
  if (key === 'stopTime') sound.music('bonus', true);
  if (key !== 'over') sound.effect(key === 'incomplete' ? 'miss' : key);
  if (/^tool[0-4]$/.test(key)) workEffect = { tool: Number(key.at(-1)), startedAt: game.clock, car: game.activeCar };
  if (key === 'resumeTime') sound.speak(dialogue.surprised, 1.11);
  if (key === 'over' && !prepareResult().highScore) sound.speak(dialogue.ending, 1.07);
  if (key === 'warning' && settings.vibration && !document.hidden) navigator.vibrate?.(95);
  if (key === 'success') lastBuiltModel = game.activeCar.model;
  if (key === 'success') feedback = game.productionCount === game.plannedCount
    ? { line:'計画台数に到達！', until:game.clock + 1500 }
    : { line:'組立完了', until:game.clock + 390 };
  if (key === 'miss' || key === 'protectedMiss') {
    workEffect = null;
    feedback = { line: key === 'protectedMiss' ? 'ルーキーのサポート中　手順を保持' : '入力ミス　手順を最初から',
      until: game.clock + 520, danger: key === 'miss' };
  }
  if (key === 'incomplete' && game.life > 0) sound.speak(dialogue.incomplete, 1.12);
}
function playReliefCue(kind) {
  sound.effect('relief-' + relief[kind].art);
  sound.speak(relief[kind].line, [1.12, 1, .95, .83, 1, 1.04][kind]);
}
const modeNames = { 4:'NORMAL MODE', 3:'HARD MODE', 2:'HELL MODE' };

function overtimeMinimum() {
  return normalizeMinimumTakt(read('overtime-minimum', settings.minimum));
}

function taktChoices(name, minimum) {
  return minimumTaktOptions.map(seconds => `<label class="mode-choice">
    <input type="radio" name="${name}" value="${seconds}" ${seconds === minimum ? 'checked' : ''}>
    <strong>${modeNames[seconds]}</strong><span>最低タクト ${seconds}秒</span>
  </label>`).join('');
}

function chooseMode(force = false) {
  if (!force && read('skip-mode-select', false)) {
    startSelectedMode(read('normal-ready', true), read('continue-overtime', false));
    return;
  }
  showPanel('mode', 'モード選択', `<fieldset class="mode-group">
      <legend>通常タクトタイム <label class="mode-ready"><input type="checkbox" id="normal-ready" aria-label="通常タクトタイム READY" ${read('normal-ready', true) ? 'checked' : ''}> READY</label>
        <select id="shiftMinutes" aria-label="通常プレイ時間">
          <option value="5" ${settings.shiftMinutes === 5 ? 'selected' : ''}>5分</option>
          <option value="8" ${settings.shiftMinutes === 8 ? 'selected' : ''}>8分</option>
        </select>
      </legend>
      <div class="mode-choices">${taktChoices('start-mode', settings.minimum)}</div>
    </fieldset>
    <fieldset class="mode-group">
      <legend>ドパトラ・オーバータイム <label class="mode-ready"><input type="checkbox" id="overtime-ready" aria-label="ドパトラ・オーバータイム READY" ${read('continue-overtime', false) ? 'checked' : ''}> READY</label> <small>（約2分）</small></legend>
      <div class="mode-choices">${taktChoices('overtime-mode', overtimeMinimum())}</div>
    </fieldset>
    <label class="mode-skip"><input type="checkbox" id="skip-mode-select">次回から選択をスキップ</label>`,
    [['confirmMode','ゲームスタート'], ['home','ホーム']]);
  const normal = $('normal-ready');
  const overtime = $('overtime-ready');
  const startButton = $('panel-actions').querySelector('[data-action="confirmMode"]');
  function updateReady() {
    startButton.disabled = !normal.checked && !overtime.checked;
  }
  normal.addEventListener('change', updateReady);
  overtime.addEventListener('change', updateReady);
  updateReady();
  normal.focus();
}

function startSelectedMode(normal, overtime) {
  if (!normal && overtime) startOvertime();
  else start();
}

function confirmMode() {
  const normal = $('normal-ready').checked;
  const overtime = $('overtime-ready').checked;
  if (!normal && !overtime) return;
  save('overtime-minimum', normalizeMinimumTakt(document.querySelector('input[name="overtime-mode"]:checked')?.value));
  settings.minimum = normalizeMinimumTakt(document.querySelector('input[name="start-mode"]:checked')?.value);
  settings.shiftMinutes = Number($('shiftMinutes').value);
  save('settings', settings);
  save('skip-mode-select', $('skip-mode-select').checked);
  save('normal-ready', normal);
  save('continue-overtime', overtime);
  startSelectedMode(normal, overtime);
}

function finalAssemblyStat(parts) {
  return '<div><dt>最終組立</dt><dd>' + parts + ' / 6　' + (parts === 6 ? '完成' : '未完成') + '</dd></div>';
}

function startOvertime(previewFinal = false) {
  closeOvertime();
  sound.unlock();
  sound.resetRun();
  sound.stopVoice();
  game = null;
  pointers.clear();
  $('play').hidden = true;
  closePanel();
  overtimeSession = openOvertime(sound, {
    takt:overtimeMinimum() * 1000,
    previewFinal,
    onFinish({ completed, mascotCompleted, mechaCompleted, finalParts }) {
      overtimeSession = undefined;
      const result = { completed, mascotCompleted, mechaCompleted, finalParts };
      showOvertimeClear(result, () => standaloneOvertimeResults(result));
    }
  });
}

function standaloneOvertimeResults({ completed, mascotCompleted, mechaCompleted, finalParts }) {
  showPanel('overtimeResults', 'オーバータイム成績', '<dl class="stats">' +
    '<div><dt>残業ライン完成</dt><dd>' + nf.format(completed) + ' 台</dd></div>' +
    '<div><dt>マスコット完成</dt><dd>' + nf.format(mascotCompleted) + ' 台</dd></div>' +
    '<div><dt>メカ娘完成</dt><dd>' + nf.format(mechaCompleted) + ' 台</dd></div>' + finalAssemblyStat(finalParts) + '</dl>',
    [['startOvertime','リトライ'],['selectMode','モード選択'],['home','ホーム']]);
}

function showClear(kind, title, content, buttonLabel, duration, next) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  showPanel('clear-' + kind, title, content, [['continueClear',buttonLabel]]);
  $('panel').classList.add('is-clear', 'clear-' + kind);
  const button = $('panel-actions').firstElementChild;
  continueClear = next;
  if (!reduced) {
    button.disabled = true;
    setTimeout(() => {
      if (button.isConnected) {
        button.disabled = false;
        button.focus({ preventScroll:true });
      }
    }, duration);
  }
}

function showNormalClear() {
  const overtime = overtimeEnabled;
  const count = game.productionCount;
  const plan = game.plannedCount;
  const model = lastBuiltModel ?? game.previousCar?.model ?? game.car.model;
  showClear('normal', '計画達成！', `
    <div class="clear-stage clear-factory" style="--clear-image:url('${assets.lineBackground}')">
      <i class="clear-andon" aria-hidden="true"></i>
      <img class="clear-vehicle" src="${assets.tractors[model.id].closed}" alt="完成したトラクター">
      <img class="clear-goto" src="${assets.people.downstream}" alt="後藤">
      <img class="clear-maeda" src="${assets.people.upstream}" alt="前田">
      <img class="clear-worker" src="${assets.people.player}" alt="プレイヤー">
      <p class="actor-speech clear-speech clear-speech-left">よし、今日のラインは上出来だ！</p>
      <p class="actor-speech clear-speech clear-speech-right">先輩、計画台数に届きました！</p>
    </div>
    <div class="clear-total">生産 <strong>${nf.format(count)}台</strong> ／ 計画 ${nf.format(plan)}台
      ${count > plan ? '<small>計画＋' + nf.format(count - plan) + '台</small>' : ''}</div>
`,
    overtime ? 'オーバータイムへ' : 'リザルトへ', 3500, overtime ? continueToOvertime : results);
  sound.speak('先輩、計画台数に届きました！ よし、今日のラインは上出来だ！');
}

function showOvertimeClear(result, next) {
  if (result.finalParts !== 6) {
    next();
    return;
  }
  showClear('overtime', 'X TRACTOR 完成！', `
    <div class="clear-stage clear-party" style="--clear-image:url('${assets.overtimeBackground}')">
      <div class="clear-reflection" aria-hidden="true"></div>
      <img class="clear-vehicle" src="${assets.finalTractor}" alt="完成したX tractor">
      <img class="clear-mister" src="${assets.misterPoses.ready}" alt="ミスターM">
      <p class="actor-speech clear-speech clear-speech-right">やはり、君なら組み立てられると思っていた。</p>
    </div>
    <div class="clear-total">最終組立 <strong>6 / 6</strong></div>
`,
    'リザルトへ', 4300, next);
  sound.speak('やはり、君なら組み立てられると思っていた。');
}

function continueToOvertime() {
  saveResult();
  overtimeStarted = true;
  $('shift-ending').hidden = true;
  $('play').hidden = true;
  sound.stopVoice();
  closePanel();
  overtimeSession = openOvertime(sound, {
    takt:overtimeMinimum() * 1000,
    onFinish(result) {
      overtimeSession = undefined;
      overtimeResult = result;
      showOvertimeClear(result, results);
    }
  });
}

function start() {
  closeOvertime();
  lastBuiltModel = undefined;
  sound.unlock();
  sound.resetRun();
  game = new Game(settings, Math.random, emit);
  overtimeEnabled = read('continue-overtime', false) === true;
  overtimeStarted = false;
  overtimeResult = undefined;
  tutorialCar = firstPlay ? game.car : undefined;
  if (firstPlay && clearPreview !== 'normal') {
    firstPlay = false;
    save('first-play-started', true);
  }
  endedAt = null;
  finalResult = undefined;
  announcedCar = announcedBonus = inspection = null;
  inspectorCharge = undefined;
  pendingInspections = 0;
  sound.stopVoice();
  lastSequence = lastCutIn = feedback = workEffect = lastPreview = reliefImpact = null;
  pointers.clear();
  $('home').hidden = true;
  $('play').hidden = false;
  $('game-over').hidden = true;
  $('shift-ending').hidden = true;
  closePanel();
  draw();
}
function closeOvertime() {
  overtimeSession?.close();
  overtimeSession = undefined;
}

function home() {
  closeOvertime();
  sound.stopJingles();
  game = null;
  syncTimeStopAudio();
  sound.stopVoice();
  $('home').hidden = false;
  $('play').hidden = true;
  closePanel();
  $('home').querySelector('.primary').focus();
}
function closePanel() {
  panel = null;
  $('panel').hidden = true;
  overtimeSession?.setPaused(false);
  if (game && !game.over) {
    game.paused = false;
    previous = performance.now();
    $('play').querySelector('[data-action="pause"]').focus();
  }
}
function showPanel(kind, title, content, actions) {
  panel = kind;
  const element = $('panel');
  element.classList.toggle('is-results', kind === 'results');
  element.classList.remove('is-record', 'record-flash', 'is-clear', 'clear-normal', 'clear-overtime');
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
  $('panel-actions').firstElementChild.focus({ preventScroll:kind === 'results' });
}
function pause() {
  if (!overtimeSession && (!game || game.over || game.paused)) return;
  if (overtimeSession) overtimeSession.setPaused(true);
  else game.paused = true;
  sound.stopVoice();
  pointers.clear();
  navigator.vibrate?.(0);
  showPanel('pause', '一時停止', '<p>組立ラインを停止しています。</p>',
    [['resume','再開'], ['settings','設定'], ['retry','リトライ'], ['home','ホーム']]);
}
function showSettings() {
  showPanel('settings', '設定', `<div class="settings">
    <label>最低タクト <select id="minimum">${minimumTaktOptions.map(seconds => `<option value="${seconds}">${seconds}秒${seconds === defaults.minimum ? '（初期設定）' : ''}</option>`).join('')}</select></label>
    <label>モード選択をスキップ <input id="skip-start-mode" type="checkbox"></label>
    <label>本編クリア後に残業へ進む <input id="overtime-setting" type="checkbox"></label>
    <label>BGM音量 <input id="bgm" type="range" min="0" max="100"></label>
    <label>効果音音量 <input id="se" type="range" min="0" max="100"></label>
    <label>キャラクター音量 <input id="characterVolume" type="range" min="0" max="100"></label>
    <label>警告点滅 <input id="flash" type="checkbox"></label>
    <label>警告振動 <input id="vibration" type="checkbox"></label>
    <label>セリフ音声 <input id="voice" type="checkbox"></label>
  </div>`, [['back','戻る']]);
  const overtimeSetting = $('overtime-setting');
  overtimeSetting.checked = read('continue-overtime', false) === true;
  overtimeSetting.addEventListener('change', () => save('continue-overtime', overtimeSetting.checked));
  const skipMode = $('skip-start-mode');
  skipMode.checked = read('skip-mode-select', false);
  skipMode.addEventListener('change', () => save('skip-mode-select', skipMode.checked));
  for (const [key, value] of Object.entries(settings)) {
    const field = $(key);
    if (!field) continue;
    if (field.type === 'checkbox') field.checked = value;
    else field.value = value;
    field.addEventListener('input', () => {
      settings[key] = field.type === 'checkbox' ? field.checked : Number(field.value);
      save('settings', settings);
      if (key === 'characterVolume' && !settings.characterVolume) sound.stopVoice();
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
    ${guideShot('ready','車両の上に工具の順番、画面下に工具ボタンがあります。',[[39,30,22,9],[.5,83,52,12],[53,83,35,12]])}
    <ul>
      <li><strong>タップ</strong>　スパナ・ラジペン・トルクレンチ</li>
      <li><strong>上フリック</strong>　ソケット・プラスビット</li>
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
    ${guideShot('ending','画面上部にライフと回復、中央にゲームオーバーの演出が表示されます。',[[57.6,.5,26.8,7.3]])}
    <ul>
      <li>ライフは3つ。入力ミスで手順が最初に戻ります。通常作業での累計ミスは作業結果に表示します。</li>
      <li>ライフを1つ使うのは、未完了で左端を通過したときと、リリーフを呼んだときです。ライフが0になると作業結果へ進みます。</li>
      <li>警告区画に入る前にノーミスで3台連続完成させると、ライフが1つ回復します。</li>
    </ul>
  </section><section>
    <h3>生産台数・得点・タクトタイム</h3>
    <p>画面上部に計画台数と生産台数が並びます。プレイ時間は5分または8分を選べます。計画台数はプレイ時間と最低タクトから決まり、通常作業とボーナスで完成させた車両を生産台数に加えます。</p>
    ${guideShot('ready','上段にタクト、速度レベル、現在の倍率と次の車両の工具順が表示されます。',[[.5,8,99,11.5]])}
    <p>通常作業の基礎点は、${Object.entries(rules.baseByCommands).map(([count, points]) => count + 'コマンドで' + points + '点').join('、')}です。タクトと完成位置に応じて倍率がかかります。</p>
    <h4>早期完了ボーナス</h4>
    <p>車両を早く仕上げるほど、完成位置の倍率が高くなります。以下の倍率を通常作業の得点に適用します。</p>
    <dl class="guide-position-bands">${rules.positionFactor.map((factor,index) =>
      `<div><dt>${index * 10}〜${(index + 1) * 10}％未満</dt><dd>×${factor.toFixed(1)}</dd></div>`).join('')}</dl>
    <p>タクトは8秒から始まり、通常車両を10台完成させるごとに次の車両から1秒短縮されます。最低タクトは設定で4秒（初期設定）・3秒・2秒から選べます。</p>
  </section>`);
}

const npcNames = { upstream:'前田（前工程）', downstream:'後藤（後工程）' };

const characterProfiles = [
  ['player', 'プレイヤー', '中央の区画を担当。指定された工具を順番に使い、組立が終わると作業開始位置に戻ります。'],
  ['upstream', npcNames.upstream, '気が弱く体力に自信がないものの、周りに優しく気を配ります。右側の区画でトラクターの乗降ステップ付近をインパクトで作業します。'],
  ['downstream', npcNames.downstream, '左側の区画を担当する後工程作業者。トラクターに並走し、タブレットで検査項目を確認します。未完了の車両が流れてくると、プレイヤーに注意します。']
];

function characters() {
  // The gallery reads in the same spatial order as the right-to-left line.
  const roles = ['downstream', 'player', 'upstream'];
  const cards = roles.map(role => {
    const [, name, description] = characterProfiles.find(profile => profile[0] === role);
    return `<section class="guide-character cast-card" data-cast="${role}">
      <div class="relief-portrait cast-portrait">
        <div class="cast-hex" aria-hidden="true"></div>
        <img class="cast-motif" src="${assets.castMotifs[role]}" alt="" aria-hidden="true">
        <img class="cast-person" src="${assets.castPortraits[role]}" alt="${name}のバストアップ">
      </div>
      <h3>${name}</h3>
      <p>${description}</p>
    </section>`;
  }).join('');
  showGuide('characters', 'キャラクター紹介', `<div class="guide-character-grid cast-grid">${cards}<div class="cast-belt" aria-hidden="true"></div></div>`);
}

const reliefHelp = {
  rookie:'現在の車両の残りコマンドを半分（端数切り上げ）進めます。その車両の入力ミスは手順を維持し、ミス回数にも加算されません。',
  support:'現在の車両を含む3台で入力ミスを無効にします。手順は保持されます。未完了で区画を出た場合はライフが減ります。',
  line_adjuster:'現在の車両を含む3台の間、車間を保って通常の60％で搬送します。4台目から通常速度に戻ります。抽選に加わるのは設定した最低タクトに達してからです。減速で延びた分は作業の残り時間に補われます。',
  veteran:'現在と次の2台を自動で完成させ、完成ごとに回復ゲージが1つ進みます。',
  mister_m:`時計が止まってから登場し、15秒間のボーナスが始まります。完成した車両は必要コマンド数×${rules.bonusPerCommand}点。ミスで手順は戻り、ボーナス中の回復用連続記録がリセットされます。終了時に組立途中の車両は、入力済みの手順とともに通常ラインに引き継ぎます。`,
  inspector:'未完了の車両が区画を出るとき、バリアを1つ使ってライフ消費を防ぎます。残り2回以下なら3回まで補充し、3回以上なら1回ずつ上限なく積み増します。'
};

function reliefGuide() {
  const cards = [...relief].sort((a,b) => b.weight - a.weight).map(role => `<section class="guide-character">
    <div class="relief-portrait" data-relief-art="${role.art}" data-rarity="${role.rarity}"${assets.profileBackdrops[role.art]
      ? ` style="background-image:url('${assets.profileBackdrops[role.art]}')"` : ''}>
      <img src="${assets.profiles[role.art]}" alt="${role.name}のバストアップ">
    </div>
    <h3>${role.name} <span>レア度　${'☆'.repeat(role.rarity)}</span></h3>
    <p>${reliefHelp[role.art]}</p>
  </section>`).join('');
  showGuide('reliefGuide', 'リリーフマン紹介', `<section>
    <p>ライフが2つ以上あるとき、「リリーフ」ボタンをタップして呼べます。ライフを1つ消費して抽選され、回復で呼び出し枠がリセットされるまで最大2回使えます。</p>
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
function prepareResult() {
  if (finalResult) return finalResult;
  const record = { score:game.score, normal:game.normalCount, bonus:game.bonusCount };
  const previous = read('scores-final', []);
  const best = previous.length ? Math.max(...previous.map(entry => entry.score)) : null;
  const highScore = best === null || record.score > best;
  finalResult = { record, previous, best, highScore };
  return finalResult;
}

const rateFormat = new Intl.NumberFormat('ja-JP', { minimumFractionDigits:1, maximumFractionDigits:1 });
const recordConfetti = Array.from({ length:24 }, (_,i) =>
  '<i style="--x:' + ((i * 43 + 9) % 100) + '%;--fall:' + (2.8 + (i % 7) * .15) +
  's;--delay:' + (i % 9) * .12 + 's"></i>').join('');

function animateRecordScore(score) {
  const number = $('result-score');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const started = performance.now();
  number.textContent = '0';
  const tick = now => {
    if (!number.isConnected || panel !== 'results') return;
    const progress = Math.min(1, Math.max(0, (now - started) / 1750));
    number.textContent = nf.format(Math.floor(score * (1 - (1 - progress) ** 3)));
    if (progress < 1) requestAnimationFrame(tick);
    else number.classList.add('score-landed');
  };
  requestAnimationFrame(tick);
}

function saveResult() {
  const result = prepareResult();
  if (!result.saved && clearPreview !== 'normal') {
    save('scores-final', [result.record, ...result.previous].sort((a,b) => b.score - a.score).slice(0,10));
    result.saved = true;
  }
  return result;
}

function results() {
  if (panel === 'results') return;
  const { record, best, highScore } = saveResult();
  $('game-over').hidden = true;
  $('shift-ending').hidden = true;
  const score = nf.format(record.score);
  const comparison = highScore
    ? '<div><dt>更新前の最高スコア</dt><dd>' + (best === null ? '—' : nf.format(best) + ' 点') + '</dd></div>' +
      '<div class="result-delta"><dt>前回との差</dt><dd>＋' + nf.format(record.score - (best ?? 0)) + ' 点</dd></div>'
    : '<div><dt>最高スコア</dt><dd>' + nf.format(best) + ' 点</dd></div>';
  const hero = '<div class="result-hero">' +
    (highScore ? '<div class="record-confetti" aria-hidden="true">' + recordConfetti + '</div>' +
      '<strong class="record-title">NEW RECORD!</strong>' : '') +
    '<div class="result-score-box"><span>総スコア</span>' +
      '<strong class="result-score" aria-label="' + score + ' 点"><span id="result-score" aria-hidden="true">' +
      score + '</span><small aria-hidden="true"> 点</small></strong></div>' +
    '<dl class="result-comparison">' + comparison + '</dl></div>';
  const productionRate = '<div class="result-rate"><div><span>稼働率（計画比）</span><strong>' +
    rateFormat.format(game.productionRate) + '%</strong></div><meter min="0" max="100" value="' +
    Math.min(100, game.productionRate) + '" aria-label="計画台数に対する生産率"></meter></div>';
  const stats = [['計画台数',game.plannedCount,'台'],['生産台数',game.productionCount,'台'],['通常製造',game.normalCount,'台'],
    ['ボーナス製造',game.bonusCount,'台'],['通常スコア',game.normalPoints,'点'],
    ['ボーナススコア',game.bonusPoints,'点'],['到達タクト',game.takt/1000,'秒'],['リリーフ',game.calls,'回'],['入力ミス',game.misses,'回']];
  showPanel('results','作業結果', '<p class="result-message">' + game.over + '</p>' + hero + productionRate + '<dl class="stats">' +
    stats.map(([label,value,unit]) => '<div><dt>' + label + '</dt><dd>' + nf.format(value) + ' ' + unit + '</dd></div>').join('') +
    '</dl>' + (overtimeResult ? '<h3>オーバータイム成績</h3><dl class="stats">' +
      '<div><dt>残業ライン完成</dt><dd>' + nf.format(overtimeResult.completed) + ' 台</dd></div>' +
      '<div><dt>マスコット完成</dt><dd>' + nf.format(overtimeResult.mascotCompleted) + ' 台</dd></div>' +
      '<div><dt>メカ娘完成</dt><dd>' + nf.format(overtimeResult.mechaCompleted) + ' 台</dd></div>' + finalAssemblyStat(overtimeResult.finalParts) + '</dl>' : ''),
    [['retry','リトライ'],['home','ホーム']]);
  if (highScore) {
    $('panel').classList.add('is-record');
    $('panel').classList.toggle('record-flash', !!settings.flash);
    animateRecordScore(record.score);
    sound.stopVoice();
    sound.music('quiet');
    sound.jingle('highScore');
  }
}
const actions = { start:chooseMode, confirmMode, startOvertime, selectMode:() => chooseMode(true), retry:() => overtimeSession && !game ? startOvertime() : start(), home, pause, settings:showSettings,
  playSettings() {
    if (!game || game.over) return;
    pause();
    showSettings();
  }, resume:closePanel, scores, guide, characters, reliefGuide,
  previewFinalClear:() => startOvertime(true),
  continueClear() {
    if (!panel?.startsWith('clear-')) return;
    const next = continueClear;
    continueClear = undefined;
    sound.stopVoice();
    next?.();
  },
  relief: () => game?.call(previewRelief),
  back() {
    if (overtimeSession) {
      pause();
      return;
    }
    closePanel();
    if (game) pause();
    else $('home').querySelector('[data-action="settings"]').focus();
  }
};

document.addEventListener('click', event => {
  sound.unlock();
  const button = event.target.closest('[data-action]');
  if (button) {
    actions[button.dataset.action]?.();
    sound.music(musicMode());
  }
  const tool = event.target.closest('[data-tool]');
  if (tool && event.detail === 0 && !panel) {
    const id = Number(tool.dataset.tool);
    game?.input(id, tools[id].gesture);
  }
});
document.addEventListener('keydown', event => {
  if (!event.repeat) sound.unlock();
  if ((!overtimeSession && (!game || game.over)) || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
  if (event.key === 'Escape') {
    if (panel === 'settings') actions.back();
    else if (panel === 'pause') closePanel();
    else if (!panel) pause();
    return;
  }
  if (panel || overtimeSession) return;
  const id = Number(event.key) - 1;
  if (/^[1-5]$/.test(event.key)) game.input(id, tools[id].gesture);
  if (event.key.toLowerCase() === 'r') actions.relief();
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

function drawInspection() {
  const caption = $('inspection-dialogue');
  if (game.over) {
    inspection = null;
    pendingInspections = 0;
  } else if (!game.bonus) {
    if (inspection) {
      inspection.age += game.clock - inspection.lastClock;
      if (inspection.age >= inspectorScene.end) inspection = null;
    }
    if (!inspection && pendingInspections) {
      pendingInspections--;
      const downX = stationWorker(game.normalVehicles(), 'downstream').x;
      inspection = { age:0, lastClock:game.clock, downX, phase:'' };
    }
  }
  if (inspection) inspection.lastClock = game.clock;
  const age = inspection?.age ?? -1;
  const phase = age < 0 ? '' : age < inspectorScene.slap ? 'approach' :
    age < inspectorScene.dialogue ? 'slap' : age < inspectorScene.kiss ? 'dialogue' :
    age < inspectorScene.retreat ? 'kiss' : 'retreat';
  if (inspection && phase !== inspection.phase) {
    if (phase === 'slap') sound.effect('inspectorSlap');
    if (phase === 'dialogue') sound.speak(inspectorScene.line);
    if (phase === 'kiss') sound.effect('inspectorKiss');
    inspection.phase = phase;
  }
  caption.hidden = phase !== 'dialogue' || !!game.bonus;
  stage.dataset.inspection = phase;
}

function displaySpeech(bubble, line, x, y, obstacles) {
  bubble.hidden = !line;
  if (!line) return;
  if (bubble.textContent !== line) bubble.textContent = line;
  placeSpeechBubble(stage, bubble, x / 10, y, obstacles);
}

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
  $('shield-count').textContent = nf.format(game.shields);
  $('shield-cell').classList.toggle('charged', game.shields > 0);
  $('recovery').textContent = (bonus?.streak ?? game.streak) + '/3';
  $('takt').textContent = bonus ? (bonus.left / 1000).toFixed(1) + '秒' : game.takt / 1000 + '秒';
  const band = Math.min(rules.positionFactor.length - 1, Math.floor(game.position * rules.positionFactor.length));
  const nextSerial = (Math.floor((game.normalCount - Number(game.car.done)) / rules.taktInterval) + 1) * rules.taktInterval;
  $('speed-level').textContent = 'Lv.' + (1 + (rules.startTakt - game.takt) / 1000);
  const speedReadout = $('next-takt');
  const adjusted = game.conveyorSpeedFactor !== 1 && !game.over;
  speedReadout.classList.toggle('adjusted', adjusted);
  stage.classList.toggle('line-adjusted', adjusted);
  stage.style.setProperty('--lamp-phase', String((game.clock % 1000) / 1000));
  const wave = game.taktWave;
  const waveReadout = $('takt-wave');
  const waveMessage = wave?.pattern === 'more-flick-tools' ? 'ソケット⇄プラスビット増' :
    wave?.pattern === 'more-gesture-changes' ? 'タップ⇄上フリック増' : 'タップ⇄上フリック中心';
  if (wave) {
    const heading = '短縮後' + wave.cars + '台の傾向 ';
    if ($('takt-wave-heading').textContent !== heading) $('takt-wave-heading').textContent = heading;
    if ($('takt-wave-pattern').textContent !== waveMessage) $('takt-wave-pattern').textContent = waveMessage;
  }
  waveReadout.hidden = !wave;
  speedReadout.textContent = adjusted ? '搬送速度 ' + Math.round(game.conveyorSpeedFactor * 100) + '％' :
    wave ? (wave.remaining > 0 ? 'あと1台で' : '次の車両から') + wave.seconds + '秒へ' :
    game.takt === game.settings.minimum * 1000 ? '最低タクト到達' :
    nextSerial <= game.normalCount ? '次の車両から短縮' : '次の短縮まで あと ' + (nextSerial - game.normalCount) + ' 台';
  $('factor').textContent = bonus ? 'BONUS' : '×' + multiplierFormat.format(rules.taktFactor[game.takt / 1000] * (car.delayed ? rules.delayFactor : 1) * rules.positionFactor[band]);
  const nextModel = bonus ? null : game.pending?.model;
  const preview = nextModel?.id ?? (bonus ? 'bonus' : 'waiting');
  if (lastPreview !== preview) {
    lastPreview = preview;
    const sequence = $('next-sequence');
    if (nextModel) sequence.replaceChildren(...nextModel.commands.map(id => {
      const tile = document.createElement('span');
      tile.title = names[id];
      tile.append(icon(id));
      return tile;
    }));
    else sequence.textContent = bonus ? 'ボーナス中' : '搬入待ち';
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
  const nextHint = car === tutorialCar && !bonus && !game.paused && !game.over && zoneState === 'ready'
    ? toolHints.get(car.model.commands[stepIndex]) : undefined;
  if (nextHint !== visibleToolHint) {
    if (visibleToolHint) visibleToolHint.hidden = true;
    if (nextHint) nextHint.hidden = false;
    visibleToolHint = nextHint;
  }
  const sequence = car.model.commands.join('') + ':' + stepIndex;
  if (sequence !== lastSequence) {
    lastSequence = sequence;
    for (const button of $('toolbox').children) {
      button.setAttribute('aria-current', String(Number(button.dataset.tool) === car.model.commands[stepIndex]));
    }
    $('sequence').replaceChildren(...car.model.commands.map((id, i) => {
      const step = toolStep(id);
      if (i < stepIndex) step.classList.add('done');
      else if (i === stepIndex) step.classList.add('current');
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
  const speaker = downstreamAngry ? 'downstream' :
    game.occupied || time < game.reactionUntil ? 'upstream' : '';
  const speech = downstreamAngry ? dialogue.incomplete :
    game.occupied ? dialogue.upstream : dialogue.surprised;
  const message = warning ? dialogue.time : game.warning ? '警告　搬送限界まであと少し' :
    downstreamAngry ? 'ライフ −1' :
    feedback && time < feedback.until ? feedback.line : game.support ? 'サポート中　残り ' + game.support + ' 台' : '';
  if ($('notice').textContent !== message) $('notice').textContent = message;
  $('notice').className = 'notice' + (game.warning || downstreamAngry || (message === feedback?.line && feedback.danger) ? ' danger' : '') +
    (warning && settings.flash && !game.paused ? ' blink' : '');
  const impact = $('relief-impact');
  const impactAge = reliefImpact ? time - reliefImpact.startedAt : Infinity;
  const impactDuration = reliefImpact?.kind === 'shield' ? inspectorScene.slap : 1250;
  impact.hidden = impactAge >= impactDuration || game.over;
  const pulse = impact.hidden ? 0 : Math.max(0, 1 - impactAge / 720);
  impact.style.setProperty('--impact-pulse', pulse);
  stage.classList.toggle('relief-motion', !!settings.flash);
  $('shield-cell').classList.toggle('relief-highlight', !impact.hidden && reliefImpact.kind === 'charge');
  $('recovery').classList.toggle('relief-highlight', !impact.hidden && reliefImpact.kind === 'veteran');

  const cutin = $('cutin');
  const recap = $('relief-recap');
  cutin.hidden = !game.cutIn || time < game.cutIn.startedAt || time >= game.cutIn.until;
  recap.hidden = !game.cutIn || game.over || time < game.cutIn.until ||
    time >= game.cutIn.until + reliefRecapTime;
  if (!cutin.hidden || !recap.hidden) {
    const role = relief[game.cutIn.kind];
    const ability = reliefAbility[role.art]();
    if ($('cutin-ability').textContent !== ability) {
      $('cutin-ability').textContent = ability;
      $('relief-recap-ability').textContent = ability;
      $('relief-recap-name').textContent = role.name;
      recap.dataset.rarity = role.rarity;
    }
  }
  if (!cutin.hidden) {
    const {kind, startedAt} = game.cutIn;
    const age = time - startedAt;
    const entry = Math.min(1, age / rules.cutInEntry);
    const exit = Math.max(0, (age - rules.cutIn + rules.cutInExit) / rules.cutInExit);
    const travel = Math.max((1 - entry) ** 2, exit ** 2);
    cutin.style.setProperty('--travel', String(travel));
    cutin.style.setProperty('--shine', settings.flash ? String(Math.max(0, 1 - Math.abs(age - rules.cutInEntry) / 380)) : '0');
    if (lastCutIn !== game.cutIn) {
      cutin.dataset.kind = relief[kind].art;
      cutin.classList.toggle('cutin-left', kind === 3 || ((kind === 0 || kind === 1) && game.position < .65));
      cutin.dataset.rarity = relief[kind].rarity;
      $('cutin-stars').textContent = '★'.repeat(relief[kind].rarity);
      $('portrait').src = assets.cutIns[kind];
      $('speaker').textContent = relief[kind].name;
      lastCutIn = game.cutIn;
      if (kind === 3) playReliefCue(kind);
    }
  }
  const introAge = bonusIntroAge();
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
  drawInspection();
  const cast = paintLine(lineCanvases, game, workEffect, inspection, inspectorCharge);
  const frame = stage.getBoundingClientRect();
  const carTop = frame.top + (tractorGroundY + tractorSprite.top * conveyor.spriteScale) / conveyor.height * frame.height;
  const carBottom = carTop + tractorSprite.height * conveyor.spriteScale / conveyor.height * frame.height;
  const obstacles = game.normalVehicles().map(({ car, x }) => {
    const edges = bodyEdges(car.model.id);
    return { left:frame.left + (x + edges.front) / conveyor.width * frame.width,
      right:frame.left + (x + edges.rear) / conveyor.width * frame.width, top:carTop, bottom:carBottom };
  });
  const workerSpeech = $('worker-speech');
  displaySpeech(workerSpeech, speaker ? speech : '', cast[speaker], 46, obstacles);
  if (!workerSpeech.hidden) obstacles.push(workerSpeech.getBoundingClientRect());
  const reliefKind = game.cutIn?.kind;
  const reliefSpeech = $('relief-speech');
  const fallbackX = reliefKind === 5 ? 125 : cutin.classList.contains('cutin-left') ? 230 : 800;
  displaySpeech(reliefSpeech, cutin.hidden ? '' : relief[reliefKind].line,
    cast.relief[reliefKind] ?? fallbackX, reliefKind <= 2 ? 43 : 34, obstacles);
  if (!reliefSpeech.hidden) obstacles.push(reliefSpeech.getBoundingClientRect());
  const inspectionCaption = $('inspection-dialogue');
  if (!inspectionCaption.hidden) placeSpeechBubble(stage, inspectionCaption, (cast.inspection ?? 125) / 10, 43, obstacles);
  const supportCaption = $('support-dialogue');
  supportCaption.hidden = !cast.support?.reassure;
  if (cast.support?.reassure) placeSpeechBubble(stage, supportCaption, cast.support.x / 10, 33, obstacles);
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
  if ($('overtime-preview')) return $('overtime-preview').dataset.music || 'quiet';
  if (panel === 'results' || panel === 'overtimeResults' || panel?.startsWith('clear-')) return 'quiet';
  if (!game) return 'home';
  if (game.paused || game.over) return 'quiet';
  if (game.bonus) return 'bonus';
  return game.takt <= 3000 ? 'hard' : 'play';
}

function frame(now) {
  const dt = Math.max(0, now - (previous ?? now));
  previous = now;
  if (game && panel !== 'results' && !panel?.startsWith('clear-') && !overtimeStarted) {
    game.update(dt);
    syncTimeStopAudio();
    draw();
    if (game.over) {
      if (endedAt === null) {
        endedAt = now;
        if (game.timeUp) {
          const reached = game.planReached;
          $('shift-ending').classList.toggle('plan-reached', reached);
          $('shift-title').textContent = reached ? '計画台数到達！！' : '作業時間終了！';
          $('shift-message').textContent = reached ? '君も晴れて立派なラインマン💪' : game.shiftMinutes + '分間の組立、お疲れさまでした！';
          $('shift-counts').textContent = '計画 ' + nf.format(game.plannedCount) + ' 台 ／ 生産 ' + nf.format(game.productionCount) + ' 台';
          if (reached) showNormalClear();
          else $('shift-ending').hidden = false;
        } else if (prepareResult().highScore) {
          results();
        } else {
          sound.music('quiet');
          sound.jingle('gameOver');
          $('game-over').hidden = false;
          $('over-line').textContent = npcNames.downstream + '「' + dialogue.ending + '」';
        }
      }
      if (now - endedAt >= rules.ending && !panel?.startsWith('clear-')) results();
    }
  }
  sound.music(musicMode());
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

const overtimePreview = new URLSearchParams(location.search).get('test-overtime');
if (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) &&
    ['handoff','mecha','final'].includes(overtimePreview)) {
  overtimeSession = openOvertime(sound, undefined, overtimePreview);
}

if (clearPreview === 'normal') {
  start();
  overtimeEnabled = false;
  tutorialCar = undefined;
  game.normalCount = game.plannedCount;
  game.clock = game.shiftTime - 750;
} else if (clearPreview === 'overtime') {
  showPanel('preview-final-clear', '最終組立のクリア画面を試す',
    '<p>5工程を組付け済みです。最後の6コマンドを入力してください。</p>',
    [['previewFinalClear','最後の工程を始める'], ['home','ホーム']]);
}
