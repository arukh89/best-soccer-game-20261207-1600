// Lantern League constants: the pitch, the two original clubs, formations and match timing.
// World units are pitch units; render.js maps them onto the canvas.

export const PITCH = { width: 1050, height: 680, goalHalf: 62, boxDepth: 150, boxHalf: 190, sixDepth: 58, sixHalf: 105 };
export const MATCH_SECONDS = 120; // two real minutes stand in for ninety match minutes
export const VIEW = { width: 1280, height: 720 };

export const TEAMS = [
  {
    id: 'lanterns', name: 'LANTERNS', short: 'LAN',
    shirt: '#0e7c86', shirtDark: '#0a5a62', trim: '#ffd166', shorts: '#f4f1de', socks: '#0e7c86',
    keeper: '#ffd166', skinTones: ['#f2c79b', '#c98a5e', '#8a5a3b', '#f7d7b5', '#a9714b', '#e8b088'],
    attackDir: 1, // Lanterns attack the right-hand goal
  },
  {
    id: 'ember', name: 'EMBER', short: 'EMB',
    shirt: '#e4572e', shirtDark: '#b83f1d', trim: '#293241', shorts: '#293241', socks: '#e4572e',
    keeper: '#98c1d9', skinTones: ['#c98a5e', '#f2c79b', '#7a4b2a', '#e8b088', '#f7d7b5', '#a9714b'],
    attackDir: -1, // Ember attack the left-hand goal
  },
];

// Six a side: keeper, two defenders, two midfielders, one striker.
// Anchors are fractions of the pitch from the team's own goal line.
export const FORMATION = [
  { role: 'GK', x: 0.035, y: 0.50, pace: 0.92 },
  { role: 'DF', x: 0.20, y: 0.28, pace: 0.98 },
  { role: 'DF', x: 0.20, y: 0.72, pace: 0.98 },
  { role: 'MF', x: 0.42, y: 0.34, pace: 1.04 },
  { role: 'MF', x: 0.42, y: 0.66, pace: 1.04 },
  { role: 'ST', x: 0.63, y: 0.50, pace: 1.10 },
];

export const TACTICS = ['Balanced', 'High Press', 'Counter'];
export const PLAYER_NAMES = [
  ['Milo', 'Tomas', 'Rafi', 'Juno', 'Santi', 'Koda'],
  ['Vera', 'Otto', 'Lina', 'Bram', 'Noor', 'Felix'],
];
