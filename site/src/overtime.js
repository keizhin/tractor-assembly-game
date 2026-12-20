import { assets, rules, tractors, tools } from './config.js?v=7548ac36792e';
import { conveyor, crossing, tractorGroundY } from './conveyor.js?v=7548ac36792e';
import { playerToolPoses, playerWorkOffset, workerGroundY, workerScale } from './line.js?v=7548ac36792e';
import { toolButton, toolStep, tractorSprite, workerSprite } from './art.js?v=7548ac36792e';
import { openFinalAssembly } from './overtime-final.js?v=7548ac36792e';

const scene = [
  { at:0, phase:'last-car', line:'残りライフ1　未完成車が作業区画を通過します' },
  { at:900, phase:'stop', line:'ライフ切れ　残業ライン停止', effect:'warning' },
  { at:1300, phase:'maeda', line:'前田「後藤さん、いったん止めます！」' },
  { at:2200, phase:'goto', line:'後藤「了解。次はちびっこ便、行こうか！」' },
  { at:3200, phase:'arrival', line:'前田「えっ、もう来た！」' },
  { at:4300, phase:'ready', line:'マスコット1台目' }
];

const chats = {
  ready: [
    { speaker:'maeda', text:'先輩、そろそろあの時間です。準備、できてますか？', duration:3300 },
    { speaker:'goto', text:'とうとう来るか。よし、迎える準備だ', duration:2800 }
  ],
  lamp: [
    { speaker:'maeda', text:'入口のランプ、つきました！', duration:1800 },
    { speaker:'goto', text:'よし。最後の一台、送り出そう', duration:2700 }
  ]
};

const workerWalk = ['walk0','walkPassing0','walk1','walkPassing1'];
const introDuration = 14800;
const normalDuration = 30000;
const mascotDuration = 30000;
const mechaDuration = 30000;
const mechaTakt = 2000;
const mechaModels = [
  { character:'slugger', name:'スラッガー', entry:'まっすぐ！', done:'ぴったり！', entryLength:740, light:'tie', commands:[0,1,2] },
  { character:'narrow', name:'ナロー', entry:'すいっと！', done:'決まりっ！', entryLength:800, light:'tie', commands:[1,3,2] },
  { character:'mr', name:'アグリロボ', entry:'準備よし', done:'確認よし', entryLength:1000, light:'visor', commands:[0,4,2] }
];
const exitDuration = 220;
const entryDuration = 180;
const mascotModels = [
  { art:'koron', name:'ころん' },
  { art:'narrow', name:'ナロー' },
  { art:'mr', name:'ロボ' }
];
const eligibleModels = tractors.filter(model => [4, 5].includes(model.commands.length));

export function openOvertime(sound, run, rehearsal) {
  const home = document.getElementById('home');
  home.hidden = true;
  const factory = new URL(assets.overtimeBackground, document.baseURI);
  const preview = document.createElement('section');
  preview.id = 'overtime-preview';
  preview.className = 'screen overtime-preview';
  preview.innerHTML = `
    <header class="hud" aria-label="作業状況">
      <a class="hud-icon overtime-home" href="./" aria-label="ホーム" title="ホーム">⌂</a>
      <div class="hud-cell overtime-title">ドパトラオーバータイム MODE</div>
      <div class="hud-cell">生産台数<strong id="overtime-count">0</strong></div>
      <div class="hud-cell shift-clock"><strong id="overtime-clock">経過 0:12</strong></div>
      <div class="hud-cell">ライフ<strong id="overtime-life">♥</strong></div>
    </header>
    <div class="hud-secondary overtime-readouts">
      <div class="readout"><span>タクトタイム</span><strong id="overtime-takt">―</strong></div>
      <div class="readout speed"><span>区間</span><strong id="overtime-phase">残業ライン</strong></div>
    </div>
    <div class="stage overtime-floor" style="--factory:url('${factory.href}')" data-phase="idle">
      <div class="stations"><span>後工程</span><span id="overtime-status">準備中</span><span>前工程</span></div>
      <div class="sequence overtime-line-order" aria-label="必要工具" hidden></div>
      <div class="overtime-andon" aria-hidden="true"></div>
      <div class="overtime-belt" aria-hidden="true"></div>
      <div class="work-zone overtime-zone" aria-hidden="true">
        <div class="zone warning-zone" hidden><span>警告区画</span></div>
        <div class="zone-ticks" hidden><span>100%</span><span>80%</span><span>0%</span></div>
      </div>
      <div class="overtime-worker overtime-goto"><img src="${assets.people.downstream}" alt="後藤"></div>
      <div class="overtime-worker overtime-maeda"><img src="${assets.people.upstream}" alt="前田"></div>
      <div class="overtime-worker overtime-player" hidden><img alt="プレイヤー"></div>
      <img class="overtime-car" src="${assets.tractors[1].open}" alt="未完成車" hidden>
      ${mechaModels.map(({character,name,light}) => `<div class="overtime-mecha-actor" data-mecha-actor="${character}" role="img" aria-label="${name}" hidden>
        <img src="${assets.mecha[character].ready}" alt="">
        ${['left-shoulder','right-shoulder','left-fender','right-fender','legs',light].map(part =>
          `<img data-mecha-part="${part}" src="${assets.mecha[character].complete}" alt="">`).join('')}
      </div>`).join('')}
      <div class="overtime-mecha-hud" hidden>
        <div class="sequence overtime-mecha-order" aria-label="メカ娘の必要工具"></div>
        <progress max="${mechaTakt}" value="0" aria-label="タクト残り時間"></progress>
      </div>
      <img class="overtime-mascot" src="${assets.mascots.koron.open}" alt="マスコットトラクター" hidden>
      <span class="overtime-entrance-light" aria-hidden="true"></span>
      <p class="overtime-chat" hidden></p>
      <div class="progress overtime-line-progress" role="progressbar" aria-label="搬送位置" aria-valuenow="0" hidden><i></i></div>
      <p class="notice overtime-caption" role="status" aria-live="polite">${rehearsal === 'final' ? 'ミスターMの登場から最終組立を試遊できます。' : rehearsal === 'mecha' ? 'マスコット区間の終盤からメカ娘区間を試遊できます。' : '残りライフ1から専用演出を試遊できます。'}</p>
    </div>
    <footer class="controls">
      <div class="toolbox overtime-inputs" hidden></div>
      <button class="hud-cell overtime-action" id="overtime-start">${run ? '作業結果へ' : rehearsal === 'final' ? '最終組立を試遊' : rehearsal === 'mecha' ? '切り替えを試遊' : '演出を再生'}</button>
    </footer>`;
  home.after(preview);
  const byId = id => document.getElementById('overtime-' + id);
  const floor = preview.querySelector('.overtime-floor');
  floor.style.setProperty('--worker-ground-gap', (1 - workerGroundY / conveyor.height) * 100 + '%');
  floor.style.setProperty('--tractor-width', tractorSprite.width * conveyor.spriteScale / conveyor.width * 100 + '%');
  floor.style.setProperty('--tractor-height', tractorSprite.height * conveyor.spriteScale / conveyor.height * 100 + '%');
  floor.style.setProperty('--tractor-top', (tractorGroundY + tractorSprite.top * conveyor.spriteScale) / conveyor.height * 100 + '%');
  floor.style.setProperty('--belt-top', conveyor.beltY / conveyor.height * 100 + '%');
  floor.style.setProperty('--mister-height', 129 * workerScale('mister') * .84 / conveyor.height * 100 + '%');
  const chatCaption = preview.querySelector('.overtime-chat');
  const caption = preview.querySelector('.overtime-caption');
  const car = preview.querySelector('.overtime-car');
  const actors = [...preview.querySelectorAll('.overtime-mecha-actor')];
  let activeActor, outgoingActor;
  const mechaHud = preview.querySelector('.overtime-mecha-hud');
  const mechaOrder = mechaHud.querySelector('.overtime-mecha-order');
  const mechaClock = mechaHud.querySelector('progress');
  const mascot = preview.querySelector('.overtime-mascot');
  const maeda = preview.querySelector('.overtime-maeda img');
  const goto = preview.querySelector('.overtime-goto img');
  const player = preview.querySelector('.overtime-player img');
  const start = byId('start');
  const lineOrder = preview.querySelector('.overtime-line-order');
  const warningZone = floor.querySelector('.warning-zone');
  const lineProgress = floor.querySelector('.overtime-line-progress');
  const zoneTicks = floor.querySelector('.zone-ticks');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const controls = preview.querySelector('.overtime-inputs');
  const toolButtons = tools.map(item => {
    const button = toolButton(item);
    button.dataset.overtimeTool = item.id;
    return button;
  });
  controls.append(...toolButtons);
  let frameId, step, elapsed, last, phaseStart;
  let life = run?.life ?? 1;
  let lineTime = 0, carTime = 0, command = 0, completed = 0, mascotCompleted = 0;
  let model, playerWork;
  let chat, firstChatAt, timedHandoff;
  let lastInputAt = -Infinity;
  let heldTools = 0, warningAt = -Infinity, warned = false;
  const shownChats = new Set();
  let mascotRound = 0, mascotTool;
  const mascotDeck = [];
  let mascotTime = 0, phaseAt = 0, mascotIndex = 0, voiceUntil = 0;
  let mechaTime = 0, mechaSlot = -1, mechaStep = 0, mechaCompleted = 0, mascotExitX = 0;
  let pendingMechaVoice;
  let finalAssembly;
  const voiceQueue = [];
  const heard = new Set();
  const mascotModel = () => mascotModels[mascotIndex];
  const mechaModel = () => mechaModels[mechaSlot % mechaModels.length];
  const progress = (time, duration) => Math.max(0, Math.min(1, time / duration));
  const cleanUp = () => {
    cancelAnimationFrame(frameId);
    finalAssembly?.close();
    clearChat();
    sound.stopJingles();
    sound.music('quiet');
    document.removeEventListener('visibilitychange', onVisibility);
    preview.remove();
  };
  const resetFrame = () => { last = undefined; };
  const onVisibility = () => {
    resetFrame();
    if (document.hidden) sound.stopOvertimeDialogue();
    sound.pauseOvertime(document.hidden);
  };
  function music(mode) {
    preview.dataset.music = mode;
    sound.music(mode);
  }
  const drawLife = () => { byId('life').textContent = '♥'.repeat(life) || '0'; };
  const showNoLifeCost = () => {
    byId('life').classList.add('no-cost');
    byId('life').textContent = '消費なし';
  };
  const drawCount = () => { byId('count').textContent = completed + mascotCompleted + mechaCompleted; };
  const drawCommand = () => {
    for (const button of controls.children) {
      button.disabled = command >= model.commands.length;
      button.setAttribute('aria-current', String(Number(button.dataset.overtimeTool) === model.commands[command]));
    }
    for (const [index, icon] of Array.from(lineOrder.children).entries()) {
      icon.classList.toggle('done', index < command);
      icon.classList.toggle('current', index === command);
    }
    byId('status').textContent = command >= model.commands.length ? '組立完了' : '受付中';
    caption.textContent = '';
  };

  function showChatLine() {
    const cue = chats[chat.kind][chat.index];
    chat.until = lineTime + cue.duration;
    floor.dataset.chatSpeaker = cue.speaker;
    chatCaption.textContent = (cue.speaker === 'maeda' ? '前田' : '後藤') + '「' + cue.text + '」';
    chatCaption.hidden = false;
    if (!heldTools && lineTime - lastInputAt >= 190 && lineTime - warningAt >= 300) {
      sound.playOvertimeDialogue(cue.speaker + '-' + chat.kind);
    }
  }

  function startChat(kind) {
    if (shownChats.has(kind) || chat) return;
    shownChats.add(kind);
    chat = { kind, index:0 };
    if (kind === 'lamp') floor.classList.add('overtime-entrance-ready');
    showChatLine();
  }

  function clearChat() {
    sound.stopOvertimeDialogue();
    chat = undefined;
    chatCaption.hidden = true;
    delete floor.dataset.chatSpeaker;
  }

  function advanceChat() {
    if (!chat || lineTime < chat.until) return;
    sound.stopOvertimeDialogue();
    chat.index++;
    if (chat.index < chats[chat.kind].length) showChatLine();
    else clearChat();
  }

  function nextCar() {
    warned = false;
    playerWork = undefined;
    model = eligibleModels[Math.floor(Math.random() * eligibleModels.length)];
    car.src = assets.tractors[model.id].open;
    command = 0;
    warningZone.classList.remove('alarm', 'lit');
    lineOrder.replaceChildren(...model.commands.map(toolStep));
    drawCommand();
  }

  function input(id, gesture) {
    if (finalAssembly) {
      finalAssembly.input(id, gesture);
      return;
    }
    if (floor.dataset.phase === 'ready') {
      completeMascot(id, gesture);
      return;
    }
    if (floor.dataset.phase === 'mecha') {
      inputMecha(id, gesture);
      return;
    }
    if (floor.dataset.phase !== 'working' || command >= model.commands.length) return;
    lastInputAt = lineTime;
    sound.stopOvertimeDialogue();
    if (id !== model.commands[command] || gesture !== tools[id].gesture) {
      command = 0;
      sound.effect('miss');
    } else {
      playerWork = { pose:playerToolPoses[id], until:lineTime + rules.workPose };
      drawLineWorkers(progress(carTime, run.takt));
      sound.effect('tool' + id);
      command++;
      if (command === model.commands.length) {
        completed++;
        drawCount();
        if (lineTime >= 5000 && lineTime <= 11800 && !shownChats.has('ready')) firstChatAt ??= lineTime + 200;
        car.src = assets.tractors[model.id].closed;
        sound.effect('success');
      }
    }
    drawCommand();
  }

  function drawLineWorkers(position) {
    const x = conveyor.right - crossing * position;
    const working = playerWork && lineTime < playerWork.until;
    const playerX = x - playerWorkOffset + (working ? 5 : 0);
    car.style.left = x / conveyor.width * 100 + '%';
    player.parentElement.style.setProperty('--work-x', playerX / conveyor.width * 100 + '%');
    placeWorker(player, 'player', 0, working ? playerWork.pose : 'rearSpannerReady');
  }

  function advanceLine(now) {
    const dt = last === undefined || document.hidden ? 0 : Math.min(50, now - last);
    last = now;
    lineTime = Math.min(normalDuration, lineTime + dt);
    carTime += dt;
    byId('clock').textContent = '経過 0:' + String(Math.floor(lineTime / 1000)).padStart(2, '0');
    const position = progress(carTime, run.takt);
    drawLineWorkers(position);
    lineProgress.setAttribute('aria-valuenow', Math.floor(position * 100));
    lineProgress.firstElementChild.style.width = position * 100 + '%';
    if (!warned && command < model.commands.length && carTime >= run.takt * rules.warning) {
      warned = true;
      warningZone.classList.add('alarm', 'lit');
      warningAt = lineTime;
      sound.stopOvertimeDialogue();
      sound.effect('warning');
    }
    advanceChat();
    if (firstChatAt !== undefined && lineTime >= firstChatAt) {
      firstChatAt = undefined;
      startChat('ready');
    }
    if (carTime >= run.takt) {
      if (command < model.commands.length) {
        life--;
        drawLife();
        sound.stopOvertimeDialogue();
        warningAt = lineTime;
        sound.effect('miss');
        if (!life) {
          beginHandoff(true);
          return;
        }
      }
      carTime -= run.takt;
      if (lineTime < normalDuration) nextCar();
      if (lineTime >= 18000 && lineTime <= 25000) startChat('lamp');
    }
    if (lineTime >= normalDuration) {
      beginHandoff(false);
      return;
    }
    frameId = requestAnimationFrame(advanceLine);
  }

  function beginHandoff(depleted, rehearsal = false) {
    player.parentElement.hidden = true;
    timedHandoff = !depleted;
    clearChat();
    floor.classList.remove('overtime-entrance-ready');
    cancelAnimationFrame(frameId);
    music('quiet');
    lineOrder.hidden = warningZone.hidden = zoneTicks.hidden = lineProgress.hidden = true;
    byId('takt').textContent = '―';
    byId('status').textContent = '区間切替';
    mechaHud.hidden = true;
    for (const actor of actors) actor.hidden = true;
    controls.hidden = false;
    phaseStart = rehearsal ? 0 : depleted ? 900 : 2200;
    step = scene.findIndex(cue => cue.at === phaseStart) - 1;
    elapsed = phaseStart;
    resetFrame();
    placeWorker(maeda, 'upstream', 0, '');
    placeWorker(goto, 'downstream', 0, '');
    mascotIndex = mascotCompleted = 0;
    mascotTime = phaseAt = voiceUntil = 0;
    voiceQueue.length = 0;
    heard.clear();
    prepareMascot();
    frameId = requestAnimationFrame(paint);
  }


  function placeWorker(actor, role, retreat, pose) {
    const station = actor.parentElement;
    station.style.setProperty('--retreat', retreat);
    if (actor.dataset.pose === pose) return;
    actor.dataset.pose = pose;
    const { path, width, height, belowFeet } = workerSprite(role, pose);
    const scale = workerScale(role);
    station.style.setProperty('--sprite-width', width * scale / conveyor.width * 100 + '%');
    station.style.setProperty('--sprite-height', height * scale / conveyor.height * 100 + '%');
    station.style.setProperty('--sprite-padding', belowFeet / height * 100 + '%');
    if (actor.getAttribute('src') !== path) actor.src = path;
  }

  function retreatWorker(actor, role, startsAt, reaction) {
    const distance = progress(elapsed - startsAt, 4300 - startsAt);
    const pose = distance === 0 ? reaction : distance === 1 || reducedMotion.matches
      ? '' : workerWalk[Math.floor((elapsed - startsAt) / 105) % workerWalk.length];
    placeWorker(actor, role, reducedMotion.matches ? Number(distance === 1) : distance, pose);
  }

  function paint(now) {
    if (last !== undefined && !document.hidden) elapsed += Math.min(50, now - last);
    last = now;
    while (step + 1 < scene.length && elapsed >= scene[step + 1].at) {
      const cue = scene[++step];
      floor.dataset.phase = cue.phase;
      if (cue.phase === 'stop') byId('status').textContent = 'ライン停止';
      caption.textContent = timedHandoff && cue.phase === 'goto'
        ? '後藤「次はちびっこ便、行こうか！」' : cue.line;
      if (cue.effect) sound.effect(cue.effect);
      if (cue.phase === 'stop') byId('life').textContent = '0';
      if (cue.phase === 'arrival') {
        sound.effect('mascot-koron-entry');
        heard.add('mascot-koron-entry');
      }
      if (cue.phase === 'ready') {
        music('overtimeMascot');
        byId('clock').textContent = '経過 0:30';
        byId('phase').textContent = 'マスコット区間';
        showNoLifeCost();
        readyMascot();
      }
    }
    retreatWorker(goto, 'downstream', 2750, elapsed >= 2200 ? 'surprised' : '');
    retreatWorker(maeda, 'upstream', 3460, (phaseStart !== 2200 && elapsed >= 1300) || elapsed >= 3200 ? 'surprised' : '');
    car.hidden = elapsed >= 1300 || phaseStart === 2200;
    mascot.hidden = elapsed < 3200;
    const arrival = Math.max(0, Math.min(1, (elapsed - 3200) / 1100));
    const exit = Math.min(1, Math.max(0, (elapsed - 900) / 400));
    const carCenter = conveyor.right - crossing * progress(elapsed, 900) -
      (conveyor.left + tractorSprite.width * conveyor.spriteScale / 2) * exit;
    car.style.left = (reducedMotion.matches && elapsed < 900 ? conveyor.right : carCenter) / conveyor.width * 100 + '%';
    mascot.style.left = (reducedMotion.matches ? 50 : 106 - 56 * arrival) + '%';
    if (step < scene.length - 1) frameId = requestAnimationFrame(paint);
    else frameId = requestAnimationFrame(advanceMascots);
  }

  function shuffled(list) {
    const items = [...list];
    for (let index = items.length - 1; index > 0; index--) {
      const pick = Math.floor(Math.random() * (index + 1));
      [items[index], items[pick]] = [items[pick], items[index]];
    }
    return items;
  }

  function prepareMascot() {
    const current = mascotModel();
    mascot.src = assets.mascots[current.art].open;
    mascot.alt = current.name;
    floor.dataset.mascot = current.art;
    mascotRound++;
    if (!mascotDeck.length) {
      mascotDeck.push(...shuffled(tools));
      if (mascotDeck.at(-1) === mascotTool) mascotDeck.unshift(mascotDeck.pop());
    }
    mascotTool = mascotDeck.pop();
    for (const button of toolButtons) {
      button.disabled = true;
      button.setAttribute('aria-current', 'false');
    }
    lineOrder.replaceChildren(toolStep(mascotTool.id));
    lineOrder.firstElementChild.classList.add('current');
  }

  function readyMascot() {
    floor.dataset.phase = 'ready';
    for (const button of toolButtons) {
      button.disabled = false;
      button.setAttribute('aria-current', String(Number(button.dataset.overtimeTool) === mascotTool.id));
    }
    lineOrder.hidden = false;
    byId('status').textContent = '受付中';
    const action = mascotTool.gesture === 'tap' ? 'タップ' : '上フリック';
    caption.textContent = mascotModel().name + ' ／ ' + mascotTool.name + 'を' + action + '！';
  }

  function queueVoice(cue) {
    const key = 'mascot-' + mascotModel().art + '-' + cue;
    if (heard.has(key)) return;
    heard.add(key);
    voiceQueue.push(key);
  }

  function advanceMascots(now) {
    const dt = last === undefined || document.hidden ? 0 : Math.max(0, now - last);
    last = now;
    mascotTime = Math.min(mascotDuration, mascotTime + dt);
    const seconds = (30 + Math.floor(mascotTime / 1000)) % 60;
    byId('clock').textContent = '経過 ' + (mascotTime === mascotDuration ? '1:00' : '0:' + seconds);
    if (mascotTime >= mascotDuration - 500 && mascotTime < mascotDuration) {
      byId('phase').textContent = 'マスコット区間 ／ 次は3コマンド';
      floor.classList.add('mecha-next');
    }
    if (mascotTime >= mascotDuration) {
      beginMecha();
      return;
    }
    if (voiceQueue.length && mascotTime >= voiceUntil && mascotTime < mascotDuration - 1000) {
      sound.effect(voiceQueue.shift());
      voiceUntil = mascotTime + 1000;
    }
    const age = mascotTime - phaseAt;
    if (floor.dataset.phase === 'mascot-exit') {
      const fraction = progress(age, exitDuration);
      if (!reducedMotion.matches) mascot.style.left = (50 - 65 * fraction) + '%';
      if (fraction === 1) {
        mascotIndex = (mascotIndex + 1) % mascotModels.length;
        prepareMascot();
        floor.dataset.phase = 'mascot-entry';
        mascot.style.left = reducedMotion.matches ? '50%' : '108%';
        phaseAt += exitDuration;
        queueVoice('entry');
      }
    }
    if (floor.dataset.phase === 'mascot-entry') {
      const fraction = progress(mascotTime - phaseAt, entryDuration);
      mascot.style.left = (reducedMotion.matches ? 50 : 108 - 58 * fraction) + '%';
      if (fraction === 1) readyMascot();
    }
    frameId = requestAnimationFrame(advanceMascots);
  }

  function drawMechaOrder() {
    const sequence = mechaModel().commands;
    for (const [index, icon] of Array.from(mechaOrder.children).entries()) {
      icon.classList.toggle('done', index < mechaStep);
      icon.classList.toggle('current', index === mechaStep);
    }
    for (const button of controls.children) {
      button.disabled = mechaStep === sequence.length;
      button.setAttribute('aria-current', String(Number(button.dataset.overtimeTool) === sequence[mechaStep]));
    }
    const { name, entry, done } = mechaModel();
    byId('status').textContent = mechaStep === sequence.length ? '組立完了' : '受付中';
    caption.textContent = mechaStep === sequence.length
      ? name + '「' + done + '」　組立完了　' + mechaCompleted + ' 台'
      : (mechaStep === 0 ? name + '「' + entry + '」' : name) + '　／　' + mechaStep + ' / ' + sequence.length;
  }

  function nextMecha(slot) {
    outgoingActor = slot === mechaSlot + 1 && !reducedMotion.matches ? activeActor : undefined;
    mechaSlot = slot;
    mechaStep = 0;
    floor.dataset.mechaSlot = slot;
    const current = mechaModel();
    activeActor = actors[slot % actors.length];
    for (const actor of actors) actor.hidden = actor !== activeActor && actor !== outgoingActor;
    activeActor.classList.remove('assembled');
    sound.effect('mecha-' + current.character + '-entry');
    mechaOrder.replaceChildren(...current.commands.map(id => {
      const icon = toolStep(id);
      icon.dataset.overtimeOrderTool = id;
      return icon;
    }));
    drawMechaOrder();
  }

  function beginMecha() {
    music('overtimeMecha');
    mascotExitX = Number.parseFloat(mascot.style.left) || 50;
    mascot.hidden = reducedMotion.matches || floor.dataset.phase === 'mascot-entry';
    controls.hidden = false;
    mechaHud.hidden = false;
    floor.classList.remove('mecha-next');
    floor.dataset.phase = 'mecha';
    byId('phase').textContent = 'メカ娘区間';
    byId('takt').textContent = '2秒';
    byId('status').textContent = '受付中';
    lineOrder.hidden = true;
    showNoLifeCost();
    byId('clock').textContent = '経過 1:00';
    mechaTime = 0;
    mechaSlot = -1;
    mechaCompleted = 0;
    pendingMechaVoice = undefined;
    nextMecha(0);
    drawMechaTravel();
    sound.effect('heal');
    frameId = requestAnimationFrame(advanceMecha);
  }

  function drawMechaTravel() {
    const age = mechaTime % mechaTakt;
    const fraction = age / mechaTakt;
    activeActor.style.left = (reducedMotion.matches ? 50 : 84.5 - 69 * fraction) + '%';
    if (outgoingActor) {
      outgoingActor.style.left = (15.5 - 69 * fraction) + '%';
      if (fraction >= .45) outgoingActor.hidden = true;
    }
    if (mechaSlot === 0 && !mascot.hidden) {
      mascot.style.left = (mascotExitX - (mascotExitX + 12) * progress(age, 500)) + '%';
      mascot.hidden = age >= 500;
    } else mascot.hidden = true;
    mechaClock.value = mechaTakt - age;
  }

  function syncMecha(now) {
    const dt = last === undefined || document.hidden ? 0 : Math.max(0, now - last);
    last = Math.max(last ?? now, now);
    mechaTime = Math.min(mechaDuration, mechaTime + dt);
    byId('clock').textContent = '経過 1:' + String(Math.floor(mechaTime / 1000)).padStart(2, '0');
    if (pendingMechaVoice && mechaTime >= pendingMechaVoice.at) {
      sound.effect(pendingMechaVoice.key);
      pendingMechaVoice = undefined;
    }
    if (mechaTime >= mechaDuration) {
      beginFinal();
      return false;
    }
    const slot = Math.floor(mechaTime / mechaTakt);
    if (slot !== mechaSlot) nextMecha(slot);
    drawMechaTravel();
    return true;
  }

  function advanceMecha(now) {
    if (floor.dataset.phase === 'mecha' && syncMecha(now)) {
      frameId = requestAnimationFrame(advanceMecha);
    }
  }

  function inputMecha(id, gesture) {
    if (document.hidden) return;
    const receivingSlot = mechaSlot;
    if (!syncMecha(performance.now()) || mechaSlot !== receivingSlot) return;
    const sequence = mechaModel().commands;
    if (mechaStep >= sequence.length) return;
    if (id !== sequence[mechaStep] || gesture !== tools[id].gesture) {
      mechaStep = 0;
      sound.effect('miss');
    } else {
      mechaStep++;
      sound.effect('tool' + id);
      if (mechaStep === sequence.length) {
        mechaCompleted++;
        drawCount();
        const { character, entryLength } = mechaModel();
        activeActor.classList.add('assembled');
        pendingMechaVoice = { at:mechaSlot * mechaTakt + entryLength, key:'mecha-' + character + '-done' };
        sound.effect('success');
      }
    }
    drawMechaOrder();
  }

  function finishOvertime() {
    cleanUp();
    run.onFinish({ completed, mascotCompleted, mechaCompleted, finalParts:finalAssembly?.parts ?? 0 });
  }

  function beginFinal() {
    placeWorker(maeda, 'upstream', 1, '');
    placeWorker(goto, 'downstream', 1, '');
    music('quiet');
    cancelAnimationFrame(frameId);
    finalAssembly?.close();
    controls.hidden = mechaHud.hidden = true;
    const previousActor = floor.dataset.phase === 'mecha' ? activeActor : undefined;
    for (const actor of actors) actor.hidden = actor !== previousActor;
    mascot.hidden = true;
    showNoLifeCost();
    byId('takt').textContent = '5秒 / セット';
    byId('status').textContent = '最終組立';
    lineOrder.hidden = true;
    finalAssembly = openFinalAssembly({
      floor, controls, hud:mechaHud, order:mechaOrder, meter:mechaClock,
      readout:byId('phase'), clock:byId('clock'), caption, previousCar:previousActor, sound,
      onFinish() {
        if (run) finishOvertime();
      }
    });
  }

  function rehearseMecha() {
    placeWorker(maeda, 'upstream', 1, '');
    placeWorker(goto, 'downstream', 1, '');
    cancelAnimationFrame(frameId);
    resetFrame();
    mechaHud.hidden = true;
    controls.hidden = false;
    car.hidden = true;
    for (const actor of actors) actor.hidden = true;
    mascot.hidden = false;
    mascotTime = 27000;
    mascotIndex = mascotCompleted = 0;
    voiceQueue.length = 0;
    heard.clear();
    prepareMascot();
    mascot.style.left = '50%';
    byId('phase').textContent = 'マスコット区間';
    byId('clock').textContent = '経過 0:57';
    showNoLifeCost();
    readyMascot();
    music('overtimeMascot');
    frameId = requestAnimationFrame(advanceMascots);
  }

  document.addEventListener('visibilitychange', onVisibility);
  start.addEventListener('click', () => {
    if (run) {
      finishOvertime();
      return;
    }
    sound.unlock();
    sound.music('quiet');
    if (rehearsal === 'final') {
      beginFinal();
      return;
    }
    if (rehearsal === 'mecha') {
      rehearseMecha();
      return;
    }
    byId('phase').textContent = '残業ライン';
    byId('clock').textContent = '経過 0:12';
    drawLife();
    beginHandoff(true, true);
  });
  const inputToken = () => finalAssembly ? finalAssembly.token :
    floor.dataset.phase === 'mecha' ? 'mecha:' + mechaSlot :
      floor.dataset.phase === 'ready' ? 'mascot:' + mascotRound : 'line';
  for (const button of controls.children) {
    const id = Number(button.dataset.overtimeTool);
    let origin;
    let pressedSlot;
    button.addEventListener('pointerdown', event => {
      if (floor.dataset.phase === 'working') {
        if (origin === undefined) heldTools++;
        lastInputAt = lineTime;
        sound.stopOvertimeDialogue();
      }
      origin = event.clientY;
      pressedSlot = inputToken();
      button.setPointerCapture(event.pointerId);
    });
    button.addEventListener('pointerup', event => {
      if (origin === undefined) return;
      const gesture = origin - event.clientY >= 25 ? 'flickUp' : 'tap';
      origin = undefined;
      if (floor.dataset.phase === 'working') heldTools = Math.max(0, heldTools - 1);
      if (pressedSlot !== inputToken()) return;
      input(id, gesture);
    });
    button.addEventListener('lostpointercapture', () => {
      if (origin !== undefined && floor.dataset.phase === 'working') heldTools = Math.max(0, heldTools - 1);
      origin = undefined;
    });
    button.addEventListener('click', event => {
      if (event.detail === 0) input(id, tools[id].gesture);
    });
  }
  function startLine() {
    resetFrame();
    music('overtimeGroove');
    floor.dataset.phase = 'working';
    byId('phase').textContent = '残業ライン';
    byId('takt').textContent = run.takt / 1000 + '秒';
    lineOrder.hidden = warningZone.hidden = zoneTicks.hidden = lineProgress.hidden = false;
    byId('clock').textContent = '経過 0:00';
    drawLife();
    car.hidden = false;
    player.parentElement.hidden = false;
    controls.hidden = false;
    nextCar();
    drawLineWorkers(0);
    frameId = requestAnimationFrame(advanceLine);
  }

  placeWorker(maeda, 'upstream', 0, '');
  placeWorker(goto, 'downstream', 0, '');
  if (run) {
    music('quiet');
    floor.dataset.phase = 'overtime-intro';
    byId('clock').textContent = '経過 0:00';
    drawLife();
    caption.textContent = '残業ライン、始動！';
    sound.jingle('overtimeStart');
    let introElapsed = 0;
    function advanceIntro(now) {
      if (last !== undefined && !document.hidden) introElapsed += Math.max(0, now - last);
      last = now;
      if (introElapsed >= introDuration) startLine();
      else frameId = requestAnimationFrame(advanceIntro);
    }
    frameId = requestAnimationFrame(advanceIntro);
  }
  function completeMascot(id, gesture) {
    if (floor.dataset.phase !== 'ready' || document.hidden ||
        mascotTime + Math.max(0, performance.now() - (last ?? performance.now())) >= mascotDuration) return;
    if (id !== mascotTool.id || gesture !== mascotTool.gesture) {
      sound.effect('miss');
      return;
    }
    floor.dataset.phase = 'mascot-exit';
    phaseAt = mascotTime;
    for (const button of toolButtons) {
      button.disabled = true;
      button.setAttribute('aria-current', 'false');
    }
    mascotCompleted++;
    drawCount();
    lineOrder.firstElementChild.className = 'step done';
    byId('status').textContent = '組立完了';
    mascot.src = assets.mascots[mascotModel().art].closed;
    caption.textContent = '組立完了　' + mascotCompleted + ' 台';
    sound.effect('tool' + id);
    sound.effect('success');
    queueVoice('done');
  }
}
