// Shared tuning for Sunset Slipstream GP: world size, kart physics, items and the racer roster.
export const WORLD = { width: 2800, height: 2000 };
export const STEP = 1 / 60;
export const TRACK_HALF_WIDTH = 86;
export const KART = {
  radius: 21,
  maxSpeed: 452,
  boostSpeed: 648,
  offroadSpeed: 205,
  dirtSpeed: 330,
  accel: 340,
  brake: 560,
  reverseSpeed: 150,
  grip: 9.5,
  driftGrip: 2.1,
  steerRate: 2.55,
  driftSteerRate: 3.6,
};
export const ITEM = { TURBO: 'turbo', TRIPLE: 'triple', BANANA: 'banana', OIL: 'oil', SHIELD: 'shield', COMET: 'comet' };
export const ITEM_LABEL = { turbo: 'Turbo', triple: 'Triple Turbo', banana: 'Banana Peel', oil: 'Oil Slick', shield: 'Shield Bubble', comet: 'Comet' };
export const RACERS = [
  { name: 'YOU', color: '#ffcf3f', trim: '#e63b2e', helmet: '#ffffff', skill: 1 },
  { name: 'Zara', color: '#e63b2e', trim: '#7a130d', helmet: '#ffd9d4', skill: 1.015 },
  { name: 'Milo', color: '#2e9be6', trim: '#0d4a7a', helmet: '#dff3ff', skill: 0.995 },
  { name: 'Kiki', color: '#ff7ac2', trim: '#a11c6e', helmet: '#fff0f8', skill: 1.005 },
  { name: 'Bruno', color: '#37c978', trim: '#11663a', helmet: '#e2ffec', skill: 0.985 },
  { name: 'Luna', color: '#8b5cf6', trim: '#3d1a8f', helmet: '#efe8ff', skill: 1.01 },
  { name: 'Otis', color: '#ff8a2a', trim: '#8f4300', helmet: '#fff1df', skill: 0.975 },
  { name: 'Pip', color: '#22d3c5', trim: '#0b6e66', helmet: '#e0fffb', skill: 0.99 },
];
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export function angleWrap(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
export function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60), s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}
