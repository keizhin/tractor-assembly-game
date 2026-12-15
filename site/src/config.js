import vehicles from './vehicles-data.js';

export const { tools, tractors, normalWeights, bonusWeights } = vehicles;
export const rules = {
  startTakt: 8000, lives: 3, mistakes: 3, recovery: 3, taktInterval: 10,
  warning: .8, delayChance: .05, delayEnd: .2, maxCalls: 2,
  turn: 250, bonnet: 300, workPose: 470, workSpark: 180, cutIn: 1000, cutInEntry: 150, cutInExit: 200, timeStopEffect: 650, ending: 1600, bonusTime: 15000, bonusWarning: 2000,
  flick: 24, tapSlop: 16, hold: 420, repeatWarning: 650, reaction: 1700,
  base: 100, taktFactor: [0, 5, 4, 3, 2.5, 2, 1.5, 1.2, 1],
  positionFactor: [3, 2.8, 2.6, 2.4, 2.2, 2, 1.8, 1.5, 1.2, 1],
  delayFactor: 1.5, bonusPerCommand: 50
};
export const relief = [
  { name: '新米', art: 'rookie', weight: 45, line: 'まだまだ新米ですが……！全力でサポートします！' },
  { name: 'サポート', art: 'support', weight: 35, line: 'ミスは気にしないで！ここからは僕がサポートします！' },
  { name: 'ベテラン', art: 'veteran', weight: 12, line: 'ここは任せろ！2台まとめて仕上げてやる！' },
  { name: 'ミスターM', art: 'mister_m', weight: 8, line: 'おれが時を止めた……15秒を大事に使えよ……' }
];
export const defaults = { minimum: 3, bgm: 45, se: 65, flash: true, vibration: true, voice: false };

export const dialogue = {
  upstream: 'すみません、あと少しです！', surprised: 'えっ、いまのは……？',
  time: '時は動き出す……',
  ending: '力こそパワー！ ……でも組立は間に合わなかった！'
};

const art = name => './src/assets/art/' + name + '.png';
const audio = name => './src/assets/audio/' + name + '.wav';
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
    player: Object.fromEntries(['hammer','pliers','torque','socket','phillips','sad']
      .map(pose => [pose, art('poses/player-' + pose)])),
    upstream: Object.fromEntries(['crouch','retreat','surprised','walk0','walkPassing0','walk1','walkPassing1','work']
      .map(pose => [pose, art('poses/upstream-' + pose)])),
    downstream: Object.fromEntries(['inspect','angry','surprised','walk0','walkPassing0','walk1','walkPassing1','work']
      .map(pose => [pose, art('poses/downstream-' + pose)]))
  },
  people: Object.fromEntries(people.map(name => [name, art(name)])),
  tools: Array.from({ length: 5 }, (_, i) => art('tool-' + i)),
  cutIns: relief.map(role => art('cutins/' + role.art + (role.art === 'support' ? '' : '-final'))),
  background: art('factory'), lineBackground: art('factory-line'), belt: '', speed: '', warning: '', recovery: '',
  music: Object.fromEntries(tracks.map(name => [name, audio(name)])),
  sounds: Object.fromEntries(cues.map(name => [name, audio(name)]))
};
