import vehicles from './vehicles-data.js?v=2ba44304a7cf';

export const { tools, tractors, normalWeights, bonusWeights } = vehicles;
export const rules = {
  startTakt: 8000, shiftTime: 8 * 60 * 1000, lives: 3, recovery: 3, taktInterval: 10,
  warning: .8, delayChance: .05, delayEnd: .2, adjustmentSpeed: .60, adjustmentCars: 3, maxCalls: 2,
  turn: 250, bonnet: 300, workPose: 470, returnWalkSpeed: .88, returnJoin: 160, workSpark: 180, cutIn: 1000, cutInEntry: 150, cutInExit: 200, clockStop: 420, clockHold: 140, timeStopEffect: 650, ending: 2500, bonusTime: 15000, bonusWarning: 2000,
  flick: 24, tapSlop: 16, hold: 420, repeatWarning: 650, reaction: 1700, downstreamAnger: 1500,
  baseByCommands: { 4:300, 5:375, 6:450, 7:525 },
  taktFactor: [0, 5, 4, 3, 2.5, 2, 1.5, 1.2, 1],
  positionFactor: [3, 2.8, 2.6, 2.4, 2.2, 2, 1.8, 1.5, 1.2, 1],
  delayFactor: 1.5, bonusPerCommand: 500
};
export const overtimePoints = { mascot:300, mecha:500, finalSet:3000, finalBonus:5500 };

export const relief = [
  { name: 'リリーフマン（ルーキー）', art: 'rookie', weight: 30, rarity: 1, line: 'まだまだ新米ですが……！全力でサポートします！' },
  { name: 'リリーフマン（サポート特化）', art: 'support', weight: 24, rarity: 2, line: 'ミスは気にしないで！ここからは僕がサポートします！' },
  { name: 'リリーフマン（ベテラン）', art: 'veteran', weight: 14, rarity: 3, line: 'ここは任せろ！2台まとめて仕上げてやる！' },
  { name: 'ミスターM', art: 'mister_m', weight: 8, rarity: 5, line: 'おれが時を止めた……15秒を大事に使えよ……' },
  { name: 'ライン調整係', art: 'line_adjuster', weight: 14, rarity: 3, line: 'ライン、少し落とすよ。次の二台まで、落ち着いて仕上げよう' },
  { name: '検査員', art: 'inspector', weight: 10, rarity: 4, line: 'ここは私が確認します。落ち着いて、次の一台もいきましょう' }
];
export const defaults = { minimum: 4, bgm: 45, se: 65, characterVolume: 65, flash: true, vibration: true, voice: false };

export const minimumTaktOptions = [4, 3, 2];

export function normalizeMinimumTakt(value) {
  const minimum = Number(value);
  if (minimum === 1) return 2;
  return minimumTaktOptions.includes(minimum) ? minimum : defaults.minimum;
}

export const inspectorScene = {
  slap: 750, dialogue: 1020, kiss: 2520, retreat: 3190, end: 4190,
  line: 'それくらい見過ごしてあげなさいよ'
};

export const dialogue = {
  upstream: 'すみません、あと少しです！', surprised: 'えっ、いまのは……？',
  time: '時は動き出す……',
  incomplete: 'おい！ まだ組み終わってないだろ！',
  ending: 'おい！ ライフを全部使い切っただろ！ 今日はここまでだ！'
};

export const voiceCaptions = {
  'maeda-delay':['前田', dialogue.upstream],
  'maeda-resume':['前田', dialogue.surprised],
  'maeda-clear':['前田', '先輩、今日一で一番いい顔してますね'],
  'maeda-ready':['前田', '先輩、そろそろあの時間です。準備、できてますか？'],
  'maeda-lamp':['前田', '入口のランプ、つきました！'],
  'maeda-arrival':['前田', 'えっ、もう来た！'],
  'goto-incomplete':['後藤', dialogue.incomplete],
  'goto-over':['後藤', dialogue.ending],
  'goto-clear':['後藤', 'よし、今日のラインは完璧だ！'],
  'goto-ready':['後藤', 'とうとう来るか。よし、迎える準備だ'],
  'goto-lamp':['後藤', 'よし。最後の一台、送り出そう'],
  'goto-handoff':['後藤', '次はちびっこ便、行こうか！'],
  ...Object.fromEntries(relief.map(role => [role.art + '-call', [role.name, role.line]])),
  'support-reassure':['サポート特化', '大丈夫、続けて！'],
  'inspector-shield':['検査員', inspectorScene.line],
  'mister-resume-warning':['ミスターM', dialogue.time],
  'mister-challenge':['ミスターM', '君なら、これも組み立てられるはずだ。'],
  'mister-clear':['ミスターM', 'やはり、君なら組み立てられると思っていた。'],
  'veteran-clear':['ベテラン', 'よし、これから飲み会に行くぞ'],
  'mascot-koron-entry':['ころん', 'いくよっ！'],
  'mascot-koron-done':['ころん', 'できたっ！'],
  'mascot-narrow-entry':['ナロー', 'すいすいっ！'],
  'mascot-narrow-done':['ナロー', 'ピカッ！'],
  'mascot-mr-entry':['ロボ', 'まかせて！'],
  'mascot-mr-done':['ロボ', 'ばっちり！'],
  'mecha-slugger-entry':['スラッガー', 'まっすぐ！'],
  'mecha-slugger-done':['スラッガー', 'ぴったり！'],
  'mecha-narrow-entry':['ナロー', 'すいっと！'],
  'mecha-narrow-done':['ナロー', '決まりっ！'],
  'mecha-mr-entry':['アグリロボ', '準備よし'],
  'mecha-mr-done':['アグリロボ', '確認よし']
};

const art = name => './src/assets/art/' + name + '.png?v=2ba44304a7cf';
const audio = name => './src/assets/audio/' + name + '.wav?v=2ba44304a7cf';
const voice = number => './src/assets/audio/voice/' + number + '.mp3?v=2ba44304a7cf';
const jingle = name => './src/assets/audio/bgm/' + name + '.mp3?v=2ba44304a7cf';
const characters = { player:'player', upstream:'maeda', downstream:'goto' };
const tracks = {
  home: 'home_good-morning-factory_loop',
  play: 'play_mix-production_loop',
  hard: 'hard_tact-time-crisis_loop',
  bonus: 'bonus_time-override_loop'
};
const cues = ['tool0', 'tool1', 'tool2', 'tool3', 'tool4', 'success', 'miss',
  'warning', 'heal', 'stopTime', 'resumeTime', 'over', ...relief.map(role => 'relief-' + role.art)];
const mascotNames = ['koron','narrow','mr'];

export const assets = {
  tractors: Object.fromEntries(tractors.map(({id}) => [id, {
    open: art('tractors/tractor-' + id + '-open'),
    closed: art('tractors/tractor-' + id + '-closed')
  }])),
  poses: {
    player: Object.fromEntries(['rearSpannerReady','rear1','rearSpanner','rearPliers','rearSocket','rearPhillips','spanner','pliers','torque','socket','phillips','sad','walk0','walkPassing0','walk1','walkPassing1']
      .map(pose => [pose, art('characters/player/' + (pose === 'rearPhillips' ? 'rearPhillips-pen-impact' : pose))])),
    upstream: Object.fromEntries(['rear0','rear1','crouch','retreat','surprised','walk0','walkPassing0','walk1','walkPassing1','work']
      .map(pose => [pose, art('characters/maeda/' + pose)])),
    downstream: Object.fromEntries(['angry','surprised','inspection-cheek','inspection-watch','walk0','walkPassing0','walk1','walkPassing1','work','inspect']
      .map(pose => [pose, art('characters/goto/' + (pose === 'inspect' ? 'inspect-tablet' : pose))]))
  },
  misterPoses: Object.fromEntries(['ready','step','watch','point','walk0','walk1']
    .map(pose => [pose, art('characters/mister_m/' + pose)])),
  supportPoses: Object.fromEntries(['walk0','walk1','point','reassure','watch','nod']
    .map(pose => [pose, art('characters/support/' + pose)])),
  rookiePoses: Object.fromEntries(['run0','run1','work','bow','watch','exit']
    .map(pose => [pose, art('characters/rookie/' + pose)])),
  mecha: Object.fromEntries(['slugger','narrow','mr'].map(name => [name, {
    ready:art('mecha/' + name + '-ready'), complete:art('mecha/' + name + '-complete')
  }])),
  finalTractor: art('overtime/x-tractor'),
  finalChassis: art('overtime/x-tractor-chassis'),
  mascots: Object.fromEntries(mascotNames.map(name => [name, {
    open:art('mascots/' + name + '-open'), closed:art('mascots/' + name + '-closed')
  }])),
  veteranPoses: Object.fromEntries(['walk0','walk1','work','ready','shoulder','exit0','exit1']
    .map(pose => [pose, art('characters/veteran/' + pose)])),
  adjusterPoses: Object.fromEntries(['walk0','walk1','point','lever','watch','nod']
    .map(pose => [pose, art('characters/line_adjuster/' + pose)])),
  inspectorChargePoses: Object.fromEntries(['walk0','walk1','review','stamp','nod','wave0','wave1']
    .map(pose => [pose, art('characters/inspector/charge-' + pose)])),
  inspectorPoses: Object.fromEntries(['walk0','walk1','slap','talk','kiss']
    .map(pose => [pose, art('characters/inspector/' + pose)])),
  people: Object.fromEntries(Object.entries(characters).map(([role, name]) => [role, art('characters/' + name + '/standing')])),
  tools: ['spanner','pliers','torque-wrench','impact-socket','pen-impact-phillips'].map(name => art('tools/' + name)),
  cutIns: relief.map(role => art('relief-cutins/' + role.art)),
  guide: Object.fromEntries(['ready','complete','occupied','ending'].map(name => [name, art('guide/current/' + name)])),
  profiles: Object.fromEntries([
    ...Object.entries(characters).map(([role, name]) => [role, art('portraits/' + name)]),
    ...relief.map(role => [role.art, art('portraits/relief/' + role.art)])
  ]),
  castPortraits: Object.fromEntries(Object.entries(characters).map(([role, name]) => [role, art('portraits/' + name + '-cutout')])),
  castMotifs: Object.fromEntries(Object.entries(characters).map(([role, name]) => [role, art('portraits/' + name + '-motif')])),
  clearArt: { normal:art('scenes/clear-normal'), overtime:art('scenes/clear-overtime') },
  profileBackdrops: Object.fromEntries(['rookie','support','line_adjuster','veteran','inspector','mister_m']
    .map(role => [role, art('portraits/relief/backgrounds/' + role)])),
  gameOver: art('scenes/game-over-goto'),
  home: art('home/factory-background'), homeTitle: art('home/title-logo'), homeNickname: art('home/kyotora-logo'),
  background: art('factory/overview'), lineBackground: art('factory/assembly-line'), lineWalls: art('factory/walls-and-ceiling'),
  overtimeBackground: art('factory/overtime-party'),
  belt: '', speed: '', warning: '', recovery: '',
  music: {
    ...Object.fromEntries(Object.entries(tracks).map(([mode, name]) => [mode, audio('bgm/' + name)])),
    gameOver: jingle('GameOver'), highScore: jingle('NewRecord'),
    overtimeStart:audio('bgm/overtime/01-overtime-start'),
    overtimeGroove:audio('bgm/overtime/02-overtime-groove_loop'),
    overtimeMascot:audio('bgm/overtime/03-mascot-parade_loop'),
    overtimeMecha:audio('bgm/overtime/04-mecha-girls_loop'),
    overtimeFinal:jingle('overtime/05-final-assembly'),
    mascotArrival:jingle('overtime/06-mascot-arrival'),
    mechaArrival:jingle('overtime/07-mecha-girls-arrival'),
    finalArrival:jingle('overtime/08-final-assembly-start'),
    specialComplete:jingle('overtime/09-special-tractor-complete')
  },
  sounds: Object.fromEntries([
    ...cues.map(name => [name, audio('effects/' + name)]),
    ['maeda-delay', voice('01')],
    ['maeda-resume', voice('02')],
    ['maeda-clear', voice('36')],
    ['maeda-ready', voice('04')],
    ['maeda-lamp', voice('05')],
    ['maeda-arrival', voice('06')],
    ['goto-incomplete', voice('07')],
    ['goto-over', voice('08')],
    ['goto-clear', voice('09')],
    ['goto-ready', voice('10')],
    ['goto-lamp', voice('11')],
    ['goto-handoff', voice('12')],
    ['rookie-call', voice('13')],
    ['support-call', voice('14')],
    ['support-reassure', voice('15')],
    ['veteran-call', voice('16')],
    ['line_adjuster-call', voice('17')],
    ['inspector-call', voice('18')],
    ['inspector-shield', voice('19')],
    ['mister_m-call', voice('20')],
    ['mister-resume-warning', voice('21')],
    ['mister-challenge', voice('22')],
    ['mister-clear', voice('23')],
    ['veteran-clear', voice('37')],
    ['mascot-koron-entry', voice('24')],
    ['mascot-koron-done', voice('25')],
    ['mascot-narrow-entry', voice('26')],
    ['mascot-narrow-done', voice('27')],
    ['mascot-mr-entry', voice('28')],
    ['mascot-mr-done', voice('29')],
    ['mecha-slugger-entry', voice('30')],
    ['mecha-slugger-done', voice('31')],
    ['mecha-narrow-entry', voice('32')],
    ['mecha-narrow-done', voice('33')],
    ['mecha-mr-entry', voice('34')],
    ['mecha-mr-done', voice('35')]
  ])
};
