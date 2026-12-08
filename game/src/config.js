// NINETY SECONDS — config: every number the match is tuned from, in one place.
// Top-down 5v5 arcade soccer, 1280x720, a 90-second match (1 real second = 1 match minute).
export const W = 1280;
export const H = 720;

// Pitch rect inside the canvas; crowd strips ring the outside.
export const PITCH = { x: 56, y: 84, w: 1168, h: 552 };
export const GOAL = { mouth: 140, depth: 24, post: 5 };
export const MATCH_SECONDS = 90; // clock runs 00:00 -> 90:00
export const GOLDEN_GOAL = true;

export const TEAMS = {
  amber: {
    name: 'AMBER', short: 'AMB', kit: '#f2a007', trim: '#7a4d00', sock: '#ffd23e',
    attacks: 1, // attacks the right-hand goal
  },
  teal: {
    name: 'TEAL', short: 'TEA', kit: '#0e7d7b', trim: '#043f3e', sock: '#37c8c4',
    attacks: -1, // attacks the left-hand goal
  },
};

// Formation anchors as fractions of the pitch (home team attacks right;
// away is mirrored). GK / DEF / DEF / MID / FWD.
export const FORMATION = [
  { role: 'GK',  x: 0.02,  y: 0.50 },
  { role: 'DEF', x: 0.22,  y: 0.26 },
  { role: 'DEF', x: 0.22,  y: 0.74 },
  { role: 'MID', x: 0.46,  y: 0.50 },
  { role: 'FWD', x: 0.68,  y: 0.50 },
];

export const PLAYER_R = 13;
export const BALL_R = 9; // reads at 256 px wide: outline + shadow + trail carry it
export const SPEED = { base: 172, sprint: 242, ai: 158, gk: 150 };
export const STAMINA = { max: 100, sprintDrain: 30, regen: 15, tackleCost: 18 };
export const BALL = {
  passSpeed: 540, shotBase: 560, shotPower: 520, riseBase: 150, risePower: 240,
  friction: 0.55, // per-second velocity damping while free
  trapSpeed: 560, // a free ball faster than this cannot be trapped
  pickupR: 17,
};
export const TACKLE = { range: 30, lunge: 380, recover: 0.45, stumble: 0.55 };
export const AI = {
  pressRadius: 46, // defender presses when this close to the carrier
  shootRange: 340, shootAngle: 0.62,
  passUnderPressure: 34,
  supportAhead: 0.16, // how far ahead of the ball support runners hold
};
export const BANNER = { goal: 2.4, fulltime: 999 };
export const SHOT = { seed: 7, forwardTicks: 30 }; // staged shots: 0.5 s of live sim
