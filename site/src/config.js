import vehicles from './vehicles-data.js?v=75682b6b18eb';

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

const art = name => './src/assets/art/' + name + '.png?v=75682b6b18eb';
const audio = name => './src/assets/audio/' + name + '.wav?v=75682b6b18eb';
const people = ['player', 'upstream', 'downstream'];
const tracks = ['home', 'play', 'bonus', 'results'];
const cues = ['tool0', 'tool1', 'tool2', 'tool3', 'tool4', 'success', 'miss',
  'warning', 'heal', 'stopTime', 'resumeTime', 'over', ...relief.map(role => 'relief-' + role.art)];
export const assets = {
  tractors: Array.from({ length: 7 }, (_, i) => ({
    open: art('registered/tractor-' + (i + 1) + '-open'),
    closed: art('registered/tractor-' + (i + 1) + '-closed')
  })),
  poses: {
    player: Object.fromEntries(['rear0','rear1','rearHammer','rearPliers','rearSocket','rearPhillips','hammer','pliers','torque','socket','phillips','sad','walk0','walkPassing0','walk1','walkPassing1']
      .map(pose => [pose, art('white-gloves/player-' + (pose === 'rearPhillips' ? 'rearPhillips-pen-aligned-bit' : pose))])),
    upstream: Object.fromEntries(['rear0','rear1','crouch','retreat','surprised','walk0','walkPassing0','walk1','walkPassing1','work']
      .map(pose => [pose, art('white-gloves/upstream-' + pose)])),
    downstream: Object.fromEntries(['angry','surprised','walk0','walkPassing0','walk1','walkPassing1','work','inspect']
      .map(pose => [pose, art('white-gloves/downstream-' + (pose === 'inspect' ? 'inspect-tablet' : pose))]))
  },
  inspectorPoses: Object.fromEntries(['walk0','walk1','slap','talk','kiss']
    .map(pose => [pose, art('inspector-scene/' + pose)])),
  people: Object.fromEntries(people.map(name => [name, art('white-gloves/' + name + '-standing')])),
  tools: Array.from({ length: 5 }, (_, i) => art(i === 4 ? 'tool-4-pen-impact-aligned-bit' : 'tool-' + i)),
  cutIns: relief.map(role => art('relief-rarity/cutins/' + role.art + (role.art === 'support' ? '' : '-final'))),
  guide: Object.fromEntries(['ready','complete','occupied','ending'].map(name => [name, art('guide/white-gloves-' + name)])),
  profiles: Object.fromEntries([...people, ...relief.map(role => role.art)]
    .map(name => [name, art(name === 'player' ? 'player-hair/profile' : name === 'upstream' ? 'shared-workwear/profile-upstream' : name === 'downstream' ? 'goto-cap/profile' : ['rookie','support','veteran','line_adjuster'].includes(name) ? 'relief-rarity/profiles/' + name + (['rookie','support'].includes(name) ? '-strapless' : '') : 'profiles/' + name)])),
  gameOver: art('white-gloves/game-over'),
  home: art('white-gloves/home-factory'), background: art('factory'), lineBackground: art('factory-line'), lineWalls: art('factory-walls'), belt: '', speed: '', warning: '', recovery: '',
  music: Object.fromEntries(tracks.map(name => [name, audio(name)])),
  sounds: Object.fromEntries(cues.map(name => [name, audio(name)]))
};
