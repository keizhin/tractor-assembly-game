import vehicles from './vehicles-data.js?v=93264e29dfb1';

export const { tools, tractors, normalWeights, bonusWeights } = vehicles;
export const rules = {
  startTakt: 8000, shiftTime: 8 * 60 * 1000, lives: 3, recovery: 3, taktInterval: 10,
  warning: .8, delayChance: .05, delayEnd: .2, adjustmentSpeed: .75, maxCalls: 2,
  turn: 250, bonnet: 300, workPose: 470, returnWalkSpeed: .88, returnJoin: 160, workSpark: 180, cutIn: 1000, cutInEntry: 150, cutInExit: 200, clockStop: 420, clockHold: 140, timeStopEffect: 650, ending: 2500, bonusTime: 15000, bonusWarning: 2000,
  flick: 24, tapSlop: 16, hold: 420, repeatWarning: 650, reaction: 1700, downstreamAnger: 1500,
  baseByCommands: { 4:300, 5:375, 6:450, 7:525 },
  taktFactor: [0, 5, 4, 3, 2.5, 2, 1.5, 1.2, 1],
  positionFactor: [3, 2.8, 2.6, 2.4, 2.2, 2, 1.8, 1.5, 1.2, 1],
  delayFactor: 1.5, bonusPerCommand: 500
};
export const relief = [
  { name: '新米', art: 'rookie', weight: 37, line: 'まだまだ新米ですが……！全力でサポートします！' },
  { name: 'サポート', art: 'support', weight: 28, line: 'ミスは気にしないで！ここからは僕がサポートします！' },
  { name: 'ベテラン', art: 'veteran', weight: 11, line: 'ここは任せろ！2台まとめて仕上げてやる！' },
  { name: 'ミスターM', art: 'mister_m', weight: 8, line: 'おれが時を止めた……15秒を大事に使えよ……' },
  { name: 'ライン調整係', art: 'line_adjuster', weight: 16, line: 'ライン、少し落とすよ。この一台、落ち着いて仕上げよう' }
];
export const defaults = { minimum: 3, bgm: 45, se: 65, flash: true, vibration: true, voice: false };

export const minimumTaktOptions = [3, 2];

export function normalizeMinimumTakt(value) {
  const minimum = Number(value);
  if (minimum === 1) return 2;
  return minimumTaktOptions.includes(minimum) ? minimum : defaults.minimum;
}

export const dialogue = {
  upstream: 'すみません、あと少しです！', surprised: 'えっ、いまのは……？',
  time: '時は動き出す……',
  incomplete: 'おい！ まだ組み終わってないだろ！',
  ending: 'おい！ ライフを全部使い切っただろ！ 今日はここまでだ！'
};

const art = name => './src/assets/art/' + name + '.png?v=93264e29dfb1';
const audio = name => './src/assets/audio/' + name + '.wav?v=93264e29dfb1';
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
      .map(pose => [pose, art('uniform/poses/player-' + pose)])),
    upstream: Object.fromEntries(['rear0','rear1','crouch','retreat','surprised','walk0','walkPassing0','walk1','walkPassing1','work']
      .map(pose => [pose, art('uniform/poses/upstream-' + pose)])),
    downstream: Object.fromEntries(['rear0','rear1','inspect','angry','surprised','walk0','walkPassing0','walk1','walkPassing1','work']
      .map(pose => [pose, art('uniform/poses/downstream-' + pose)]))
  },
  people: Object.fromEntries(people.map(name => [name, art('uniform/' + (name === 'upstream' ? 'upstream-standing' : name))])),
  tools: Array.from({ length: 5 }, (_, i) => art('tool-' + i)),
  cutIns: relief.map(role => art('uniform/cutins/' + role.art + (role.art === 'support' ? '' : '-final'))),
  guide: Object.fromEntries(['ready','complete','occupied','ending'].map(name => [name, art('guide/' + name)])),
  profiles: Object.fromEntries([...people, ...relief.map(role => role.art)]
    .map(name => [name, art('profiles/' + name)])),
  gameOver: art('uniform/game-over-revised'),
  home: art('uniform/home-factory'), background: art('factory'), lineBackground: art('factory-line'), lineWalls: art('factory-walls'), belt: '', speed: '', warning: '', recovery: '',
  music: Object.fromEntries(tracks.map(name => [name, audio(name)])),
  sounds: Object.fromEntries(cues.map(name => [name, audio(name)]))
};
