import vehicles from './vehicles-data.js?v=4c7ec6829a89';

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
export const relief = [
  { name: 'リリーフマン（ルーキー）', art: 'rookie', weight: 30, rarity: 1, line: 'まだまだ新米ですが……！全力でサポートします！' },
  { name: 'リリーフマン（サポート特化）', art: 'support', weight: 24, rarity: 2, line: 'ミスは気にしないで！ここからは僕がサポートします！' },
  { name: 'リリーフマン（ベテラン）', art: 'veteran', weight: 14, rarity: 3, line: 'ここは任せろ！2台まとめて仕上げてやる！' },
  { name: 'ミスターM', art: 'mister_m', weight: 8, rarity: 5, line: 'おれが時を止めた……15秒を大事に使えよ……' },
  { name: 'ライン調整係', art: 'line_adjuster', weight: 14, rarity: 3, line: 'ライン、少し落とすよ。次の二台まで、落ち着いて仕上げよう' },
  { name: '検査員', art: 'inspector', weight: 10, rarity: 4, line: 'ここは私が確認します。落ち着いて、次の一台もいきましょう' }
];
export const defaults = { minimum: 4, bgm: 45, se: 65, flash: true, vibration: true, voice: false };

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

const art = name => './src/assets/art/' + name + '.png?v=4c7ec6829a89';
const audio = name => './src/assets/audio/' + name + '.wav?v=4c7ec6829a89';
const characters = { player:'player', upstream:'maeda', downstream:'goto' };
const tracks = ['home', 'play', 'bonus', 'results'];
const cues = ['tool0', 'tool1', 'tool2', 'tool3', 'tool4', 'success', 'miss',
  'warning', 'heal', 'stopTime', 'resumeTime', 'over', ...relief.map(role => 'relief-' + role.art)];
export const assets = {
  tractors: Array.from({ length: 7 }, (_, i) => ({
    open: art('tractors/tractor-' + (i + 1) + '-open'),
    closed: art('tractors/tractor-' + (i + 1) + '-closed')
  })),
  poses: {
    player: Object.fromEntries(['rear0','rear1','rearHammer','rearPliers','rearSocket','rearPhillips','hammer','pliers','torque','socket','phillips','sad','walk0','walkPassing0','walk1','walkPassing1']
      .map(pose => [pose, art('characters/player/' + (pose === 'rearPhillips' ? 'rearPhillips-pen-impact' : pose))])),
    upstream: Object.fromEntries(['rear0','rear1','crouch','retreat','surprised','walk0','walkPassing0','walk1','walkPassing1','work']
      .map(pose => [pose, art('characters/maeda/' + pose)])),
    downstream: Object.fromEntries(['angry','surprised','walk0','walkPassing0','walk1','walkPassing1','work','inspect']
      .map(pose => [pose, art('characters/goto/' + (pose === 'inspect' ? 'inspect-tablet' : pose))]))
  },
  inspectorPoses: Object.fromEntries(['walk0','walk1','slap','talk','kiss']
    .map(pose => [pose, art('characters/inspector/' + pose)])),
  people: Object.fromEntries(Object.entries(characters).map(([role, name]) => [role, art('characters/' + name + '/standing')])),
  tools: ['hammer','pliers','torque-wrench','impact-socket','pen-impact-phillips'].map(name => art('tools/' + name)),
  cutIns: relief.map(role => art('relief-cutins/' + role.art)),
  guide: Object.fromEntries(['ready','complete','occupied','ending'].map(name => [name, art('guide/current/' + name)])),
  profiles: Object.fromEntries([
    ...Object.entries(characters).map(([role, name]) => [role, art('portraits/' + name)]),
    ...relief.map(role => [role.art, art('portraits/relief/' + role.art)])
  ]),
  gameOver: art('scenes/game-over-goto'),
  home: art('home/factory-background'), homeTitle: art('home/title-logo'), homeNickname: art('home/kyotora-logo'),
  background: art('factory/overview'), lineBackground: art('factory/assembly-line'), lineWalls: art('factory/walls-and-ceiling'),
  belt: '', speed: '', warning: '', recovery: '',
  music: Object.fromEntries(tracks.map(name => [name, audio('bgm/' + name)])),
  sounds: Object.fromEntries(cues.map(name => [name, audio('effects/' + name)]))
};
