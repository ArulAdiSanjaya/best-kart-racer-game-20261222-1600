// Track definitions and geometry: a closed Catmull-Rom centreline sampled every few pixels,
// kerbs, a dirt shortcut, item-box rows, boost pads and the pre-rendered island scenery.
import { TRACK_HALF_WIDTH, WORLD, clamp } from './config.js';
import { createRandom } from './random.js';

export const TRACK_DEFS = [
  {
    id: 'bay', name: 'Sunset Bay', sub: 'Palm hairpins - easy', seed: 7101,
    points: [[950, 1570], [1400, 1500], [1820, 1590], [2200, 1480], [2430, 1180], [2260, 880], [2460, 580], [2140, 330], [1740, 440], [1420, 290], [1080, 420], [790, 300], [470, 440], [770, 770], [430, 1090], [520, 1480]],
    shortcut: { a: [520, 520], ctrl: [430, 800], b: [455, 1030] },
    palette: { water1: '#25b3c4', water2: '#0c6d94', sand: '#f6d98c', grass1: '#5fbc6b', grass2: '#43a357', road: '#4b5063', roadEdge: '#f4f6ff', kerbA: '#e63b2e', kerbB: '#ffffff', dirt: '#c98d54', tree: 'palm', accent: '#ffcf3f' },
  },
  {
    id: 'ember', name: 'Ember Ridge', sub: 'Dusk switchbacks - hard', seed: 9202,
    points: [[1050, 1430], [1450, 1600], [1900, 1460], [2280, 1580], [2480, 1220], [2150, 980], [2380, 640], [2050, 380], [1680, 560], [1330, 330], [980, 520], [640, 340], [420, 650], [720, 940], [400, 1180], [600, 1520]],
    shortcut: { a: [500, 720], ctrl: [420, 950], b: [440, 1120] },
    palette: { water1: '#7a2d5e', water2: '#3a1747', sand: '#d99a63', grass1: '#77506b', grass2: '#5d3d56', road: '#40384e', roadEdge: '#ffd9a0', kerbA: '#ff8a2a', kerbB: '#3d1a8f', dirt: '#a9704a', tree: 'pine', accent: '#ff8a2a' },
  },
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(def) {
  const pts = def.points, n = pts.length, raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let j = 0; j < 42; j++) raw.push(catmull(p0, p1, p2, p3, j / 42));
  }
  // Resample to roughly even spacing so an index step means the same distance everywhere.
  const samples = [];
  let acc = 0;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i], b = raw[(i + 1) % raw.length];
    acc += Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (acc >= 13 || i === 0) { samples.push({ x: a[0], y: a[1] }); acc = 0; }
  }
  const count = samples.length;
  let length = 0;
  for (let i = 0; i < count; i++) {
    const s = samples[i], prev = samples[(i - 1 + count) % count], next = samples[(i + 1) % count];
    const dx = next.x - prev.x, dy = next.y - prev.y, m = Math.hypot(dx, dy) || 1;
    s.tx = dx / m; s.ty = dy / m; s.nx = -s.ty; s.ny = s.tx;
    s.heading = Math.atan2(s.ty, s.tx);
    length += Math.hypot(next.x - s.x, next.y - s.y);
  }
  for (let i = 0; i < count; i++) {
    let curve = 0;
    for (let k = 4; k <= 30; k += 4) {
      let d = samples[(i + k) % count].heading - samples[i].heading;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      curve = Math.max(curve, Math.abs(d));
    }
    samples[i].curve = curve;
  }
  const track = { ...def, samples, count, length, staticCanvas: null };
  track.itemRows = [0.14, 0.36, 0.57, 0.79].map((f) => Math.floor(f * count));
  track.boostPads = [
    { at: 0.055, lat: -38 }, { at: 0.27, lat: 40 }, { at: 0.47, lat: -42 },
    { at: 0.68, lat: 38 }, { at: 0.9, lat: -30 },
  ].map((p) => { const s = samples[Math.floor(p.at * count)]; return { x: s.x + s.nx * p.lat, y: s.y + s.ny * p.lat, heading: s.heading }; });
  // Dirt shortcut: a quadratic cut across one bend, slower than asphalt but much shorter.
  const sc = def.shortcut, scPts = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24, u = 1 - t;
    scPts.push({ x: u * u * sc.a[0] + 2 * u * t * sc.ctrl[0] + t * t * sc.b[0], y: u * u * sc.a[1] + 2 * u * t * sc.ctrl[1] + t * t * sc.b[1] });
  }
  track.shortcutPts = scPts;
  track.shortcutBoost = { x: scPts[12].x, y: scPts[12].y, heading: Math.atan2(scPts[13].y - scPts[11].y, scPts[13].x - scPts[11].x) };
  track.boostPads.push(track.shortcutBoost);
  track.scenery = scatterScenery(track);
  return track;
}

function scatterScenery(track) {
  const rng = createRandom(track.seed);
  const items = [];
  let guard = 0;
  while (items.length < 240 && guard++ < 6000) {
    const x = rng.range(70, WORLD.width - 70), y = rng.range(70, WORLD.height - 70);
    const near = nearestSample(track, x, y, -1);
    if (near.dist < TRACK_HALF_WIDTH + 62) continue;
    if (distToShortcut(track, x, y) < 80) continue;
    const roll = rng.next();
    const kind = roll < 0.52 ? 'tree' : roll < 0.68 ? 'rock' : roll < 0.86 ? 'flowers' : 'umbrella';
    items.push({ kind, x, y, s: rng.range(0.75, 1.35), rot: rng.range(0, Math.PI * 2), tone: rng.next() });
  }
  return items;
}

export function nearestSample(track, x, y, hint) {
  const { samples, count } = track;
  let best = 0, bestD = Infinity;
  if (hint >= 0) {
    for (let k = -34; k <= 52; k++) {
      const i = ((hint + k) % count + count) % count;
      const dx = x - samples[i].x, dy = y - samples[i].y, d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    if (bestD < 340 * 340) return finish(track, x, y, best, bestD);
  }
  for (let i = 0; i < count; i += 2) {
    const dx = x - samples[i].x, dy = y - samples[i].y, d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  for (let k = -2; k <= 2; k++) {
    const i = ((best + k) % count + count) % count;
    const dx = x - samples[i].x, dy = y - samples[i].y, d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return finish(track, x, y, best, bestD);
}
function finish(track, x, y, idx, distSq) {
  const s = track.samples[idx];
  return { idx, dist: Math.sqrt(distSq), lat: (x - s.x) * s.nx + (y - s.y) * s.ny };
}

export function distToShortcut(track, x, y) {
  let best = Infinity;
  for (const p of track.shortcutPts) best = Math.min(best, Math.hypot(x - p.x, y - p.y));
  return best;
}

export function surfaceAt(track, x, y, near) {
  if (near.dist <= TRACK_HALF_WIDTH) return 'road';
  if (distToShortcut(track, x, y) <= 58) return 'dirt';
  return 'off';
}

export function pointAt(track, idxFloat, lat = 0) {
  const count = track.count;
  const i = ((Math.floor(idxFloat) % count) + count) % count;
  const j = (i + 1) % count, f = idxFloat - Math.floor(idxFloat);
  const a = track.samples[i], b = track.samples[j];
  return {
    x: a.x + (b.x - a.x) * f + a.nx * lat,
    y: a.y + (b.y - a.y) * f + a.ny * lat,
    heading: a.heading, curve: a.curve,
  };
}

// ---- static island painting (once per track, then blitted under the camera) ----
export function paintStaticLayer(track) {
  if (track.staticCanvas) return track.staticCanvas;
  const c = document.createElement('canvas');
  c.width = WORLD.width; c.height = WORLD.height;
  const g = c.getContext('2d');
  const pal = track.palette, rng = createRandom(track.seed + 5);
  const water = g.createLinearGradient(0, 0, WORLD.width, WORLD.height);
  water.addColorStop(0, pal.water1); water.addColorStop(1, pal.water2);
  g.fillStyle = water; g.fillRect(0, 0, WORLD.width, WORLD.height);
  g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = 3;
  for (let i = 0; i < 130; i++) {
    const x = rng.range(0, WORLD.width), y = rng.range(0, WORLD.height), w = rng.range(26, 90);
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 7, x + w, y); g.stroke();
  }
  islandBlob(g, 150, pal.sand);
  islandBlob(g, 96, pal.grass2);
  islandBlob(g, 58, pal.grass1);
  for (let i = 0; i < 2600; i++) {
    const x = rng.range(120, WORLD.width - 120), y = rng.range(120, WORLD.height - 120);
    g.fillStyle = rng.next() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
    g.fillRect(x, y, rng.range(3, 9), rng.range(2, 5));
  }
  // Shortcut dirt first so its ends tuck under the asphalt.
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = pal.dirt; g.lineWidth = 112;
  pathPoints(g, track.shortcutPts); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 112; g.setLineDash([4, 26]);
  pathPoints(g, track.shortcutPts); g.stroke(); g.setLineDash([]);
  paintRoad(g, track);
  paintStartLine(g, track);
  for (const pad of track.boostPads) paintBoostPad(g, pad, pal);
  for (const item of track.scenery) paintScenery(g, track, item);
  paintGrandstand(g, track);
  track.staticCanvas = c;
  return c;
}

function islandBlob(g, inset, color) {
  g.fillStyle = color;
  g.beginPath();
  const cx = WORLD.width / 2, cy = WORLD.height / 2;
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const wob = 1 + 0.045 * Math.sin(a * 3 + inset) + 0.03 * Math.sin(a * 7);
    const x = cx + Math.cos(a) * (WORLD.width / 2 - inset) * wob;
    const y = cy + Math.sin(a) * (WORLD.height / 2 - inset) * wob;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath(); g.fill();
}

function pathPoints(g, pts) {
  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
}
function pathSamples(g, track) {
  g.beginPath();
  const s = track.samples;
  g.moveTo(s[0].x, s[0].y);
  for (let i = 1; i < s.length; i++) g.lineTo(s[i].x, s[i].y);
  g.closePath();
}

function paintRoad(g, track) {
  const pal = track.palette, w = TRACK_HALF_WIDTH * 2;
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = w + 30; pathSamples(g, track); g.stroke();
  g.lineCap = 'butt'; g.strokeStyle = pal.kerbB; g.lineWidth = w + 20; g.setLineDash([58, 58]); g.lineDashOffset = 58; pathSamples(g, track); g.stroke();
  g.strokeStyle = pal.kerbA; g.lineWidth = w + 20; g.setLineDash([58, 58]); g.lineDashOffset = 0; pathSamples(g, track); g.stroke(); g.setLineDash([]); g.lineDashOffset = 0; g.lineCap = 'round';
  g.strokeStyle = pal.road; g.lineWidth = w; pathSamples(g, track); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.05)'; g.lineWidth = w * 0.62; pathSamples(g, track); g.stroke();
  g.strokeStyle = pal.roadEdge; g.lineWidth = 5; g.setLineDash([34, 40]); pathSamples(g, track); g.stroke(); g.setLineDash([]);
  // Direction chevrons so the racing direction reads at a glance.
  g.fillStyle = 'rgba(255,255,255,0.20)';
  for (let i = 24; i < track.count; i += 64) {
    const s = track.samples[i];
    g.save(); g.translate(s.x, s.y); g.rotate(s.heading);
    g.beginPath(); g.moveTo(20, 0); g.lineTo(-12, -22); g.lineTo(-4, 0); g.lineTo(-12, 22); g.closePath(); g.fill();
    g.restore();
  }
}

function paintStartLine(g, track) {
  const s = track.samples[0];
  g.save(); g.translate(s.x, s.y); g.rotate(s.heading);
  const rows = 3, cols = 10, cw = (TRACK_HALF_WIDTH * 2) / cols, ch = 15;
  for (let r = 0; r < rows; r++) for (let cix = 0; cix < cols; cix++) {
    g.fillStyle = (r + cix) % 2 ? '#14161d' : '#ffffff';
    g.fillRect(-ch * rows / 2 + r * ch, -TRACK_HALF_WIDTH + cix * cw, ch, cw);
  }
  g.restore();
  // Gantry posts either side of the line.
  for (const side of [-1, 1]) {
    const x = s.x + s.nx * side * (TRACK_HALF_WIDTH + 26), y = s.y + s.ny * side * (TRACK_HALF_WIDTH + 26);
    g.fillStyle = '#23262f'; g.fillRect(x - 9, y - 9, 18, 18);
    g.fillStyle = track.palette.accent; g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fill();
  }
}

function paintBoostPad(g, pad, pal) {
  g.save(); g.translate(pad.x, pad.y); g.rotate(pad.heading);
  g.fillStyle = 'rgba(20,22,29,0.55)';
  g.beginPath(); g.roundRect(-34, -30, 68, 60, 10); g.fill();
  for (let i = 0; i < 3; i++) {
    g.fillStyle = i === 1 ? '#ffffff' : pal.accent;
    const x = -22 + i * 20;
    g.beginPath(); g.moveTo(x + 14, 0); g.lineTo(x - 8, -20); g.lineTo(x - 2, 0); g.lineTo(x - 8, 20); g.closePath(); g.fill();
  }
  g.restore();
}

function paintScenery(g, track, item) {
  const pal = track.palette;
  g.save(); g.translate(item.x, item.y); g.rotate(item.rot); g.scale(item.s, item.s);
  g.fillStyle = 'rgba(0,0,0,0.18)';
  g.beginPath(); g.ellipse(6, 8, 26, 12, 0, 0, Math.PI * 2); g.fill();
  if (item.kind === 'tree' && pal.tree === 'palm') {
    g.strokeStyle = '#8a5a33'; g.lineWidth = 7; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, 6); g.quadraticCurveTo(6, -8, 12, -16); g.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + item.tone;
      g.save(); g.translate(12, -16); g.rotate(a);
      g.fillStyle = i % 2 ? '#1f9d55' : '#2fbf71';
      g.beginPath(); g.ellipse(19, 0, 20, 6.5, 0.12, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    g.fillStyle = '#6b4423'; g.beginPath(); g.arc(12, -16, 6, 0, Math.PI * 2); g.fill();
  } else if (item.kind === 'tree') {
    for (let i = 0; i < 3; i++) {
      g.fillStyle = ['#2c1e3a', '#3a2750', '#4a3266'][i];
      const r = 34 - i * 9;
      g.beginPath(); g.arc(0, -i * 7, r, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#ff8a2a'; g.beginPath(); g.arc(0, -16, 5, 0, Math.PI * 2); g.fill();
  } else if (item.kind === 'rock') {
    g.fillStyle = item.tone < 0.5 ? '#8d93a5' : '#6f768c';
    g.beginPath();
    g.moveTo(-24, 12); g.lineTo(-14, -14); g.lineTo(8, -20); g.lineTo(26, -4); g.lineTo(20, 14); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.25)';
    g.beginPath(); g.moveTo(-14, -14); g.lineTo(8, -20); g.lineTo(4, -2); g.lineTo(-10, 2); g.closePath(); g.fill();
  } else if (item.kind === 'flowers') {
    const cols = ['#ff7ac2', '#ffcf3f', '#ffffff', '#ff8a2a'];
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, r = 6 + (i % 3) * 9;
      g.fillStyle = cols[i % 4];
      g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 4.5, 0, Math.PI * 2); g.fill();
    }
  } else {
    const cols = ['#e63b2e', '#2e9be6', '#ffcf3f', '#ff7ac2'];
    g.fillStyle = cols[Math.floor(item.tone * 4) % 4];
    for (let i = 0; i < 6; i++) {
      g.beginPath(); g.moveTo(0, 0);
      g.arc(0, 0, 30, (i / 6) * Math.PI * 2, ((i + 0.5) / 6) * Math.PI * 2);
      g.closePath(); g.fillStyle = i % 2 ? '#ffffff' : cols[Math.floor(item.tone * 4) % 4]; g.fill();
    }
    g.fillStyle = '#23262f'; g.beginPath(); g.arc(0, 0, 4, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

function paintGrandstand(g, track) {
  const s = track.samples[6];
  const x = s.x + s.nx * (TRACK_HALF_WIDTH + 105), y = s.y + s.ny * (TRACK_HALF_WIDTH + 105);
  g.save(); g.translate(x, y); g.rotate(s.heading);
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.roundRect(-108, -34, 224, 84, 10); g.fill();
  g.fillStyle = '#2b2f3d'; g.beginPath(); g.roundRect(-112, -42, 224, 84, 10); g.fill();
  const cols = ['#ffcf3f', '#e63b2e', '#2e9be6', '#ff7ac2', '#37c978', '#ffffff'];
  const rng = createRandom(4242);
  for (let r = 0; r < 4; r++) for (let i = 0; i < 26; i++) {
    g.fillStyle = cols[Math.floor(rng.next() * cols.length)];
    g.beginPath(); g.arc(-98 + i * 7.8, -26 + r * 15, 3.4, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = track.palette.accent; g.fillRect(-112, -54, 224, 16);
  g.fillStyle = '#23262f'; g.font = '900 12px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('S U N S E T   G P', 0, -45);
  g.restore();
}

export const gridSlot = (track, slot) => {
  const row = Math.floor(slot / 2), col = slot % 2;
  return pointAt(track, -10 - row * 7.5, col === 0 ? -40 : 40);
};
export { clamp };
