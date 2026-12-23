// Screenshot scenes behind ?shot=grid|race|drift|finish. Each stages the real simulation
// (autopilot laps, a held drift, a finish crossing) so the frame is the game's own render.
import { ITEM, STEP } from './config.js';
import { createRandom } from './random.js';
import { createRace, playerKart, stepRace, updatePlaces, confetti } from './race.js';
import { nearestSample, pointAt } from './track.js';
import { SCREEN } from './render.js';

const IDLE = { steer: 0, throttle: false, brake: false, drift: false, useItem: false };

function simulate(state, seconds, playerInput = IDLE) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) stepRace(state, STEP, playerInput);
}

function placeKart(state, kart, idxFloat, lat, progress, speed) {
  const p = pointAt(state.track, idxFloat, lat);
  kart.x = p.x; kart.y = p.y; kart.heading = p.heading;
  kart.vx = Math.cos(p.heading) * speed; kart.vy = Math.sin(p.heading) * speed;
  kart.speed = speed;
  kart.idx = ((Math.round(idxFloat) % state.track.count) + state.track.count) % state.track.count;
  kart.progress = progress;
  kart.lap = Math.floor(progress / state.track.count) + 1;
}

export function stageShot(name, track, seed) {
  const rng = createRandom(seed);
  const state = createRace(track, 3, rng);
  const player = playerKart(state);
  if (name === 'grid') {
    state.countT = 1.65; // two start lights lit, karts on the grid behind the line
    return { state, screen: SCREEN.RACE, time: 4.2 };
  }
  if (name === 'drift') {
    state.phase = 'race';
    state.time = 83.42;
    const bend = nearestSample(track, 745, 760, -1).idx;
    const base = track.count + bend; // lap 2
    const order = [...state.karts].sort((a, b) => a.slot - b.slot);
    const offsets = [46, 30, 17, 6, -14, -30, -48];
    let oi = 0;
    for (const kart of order) {
      if (kart.isPlayer) continue;
      const off = offsets[oi++];
      placeKart(state, kart, bend + off, (oi % 2 ? -34 : 34), base + off, 330);
    }
    placeKart(state, player, bend, 18, base, 392);
    player.heading += 0.34;
    player.item = ITEM.BANANA;
    player.bestLap = 41.208; player.lastLap = 41.208;
    const leader = order[0];
    leader.shieldT = 6;
    const bananaAt = pointAt(track, bend + 58, -12);
    state.hazards.push({ kind: 'banana', x: bananaAt.x, y: bananaAt.y, owner: 3, arm: 0, life: 40, vx: 0, vy: 0 });
    const oilAt = pointAt(track, bend - 26, 30);
    state.hazards.push({ kind: 'oil', x: oilAt.x, y: oilAt.y, owner: 4, arm: 0, life: 40, vx: 0, vy: 0 });
    for (const lat of [-57, -19, 19, 57]) {
      const p = pointAt(track, bend + 38, lat);
      state.boxes.push({ x: p.x, y: p.y, active: true, respawn: 0, phase: lat });
    }
    updatePlaces(state);
    // Hold the drift for half a second so smoke and orange sparks fill the frame.
    player.drifting = true; player.driftDir = 1; player.driftCharge = 0.72;
    simulate(state, 0.55, { steer: 1, throttle: true, brake: false, drift: true, useItem: false });
    return { state, screen: SCREEN.RACE, time: 83.97 };
  }
  if (name === 'finish') {
    state.phase = 'finished';
    state.time = 124.318;
    const total = 3 * track.count;
    const order = [...state.karts].sort((a, b) => a.slot - b.slot);
    const gaps = [-3, -8, -14, -21, -29, -38, -48];
    let oi = 0;
    for (const kart of order) {
      if (kart.isPlayer) continue;
      const gap = gaps[oi++];
      placeKart(state, kart, gap, (oi % 2 ? -36 : 36), total + gap, 380);
      kart.lap = 3;
    }
    placeKart(state, player, 9, -6, total + 9, 520);
    player.lap = 3; player.finished = true; player.finishTime = state.time;
    player.bestLap = 39.864; player.lastLap = 39.864; player.boostT = 0.8;
    state.message = 'FINISH!'; state.messageT = 4;
    confetti(state, player.x, player.y);
    simulate(state, 0.22, { steer: 0, throttle: true, brake: false, drift: false, useItem: false });
    state.message = 'FINISH!'; state.messageT = 4;
    updatePlaces(state);
    return { state, screen: SCREEN.RACE, time: 124.67 };
  }
  // race (the cover): the pack at full speed on the start straight, lap 2, item row ahead,
  // player boosting in third with a comet ready and a shielded rival to catch.
  state.phase = 'race';
  state.time = 41.208;
  state.playerAI = true;
  const order = [...state.karts].sort((a, b) => a.slot - b.slot);
  const spots = [
    { off: 24, lat: 34 }, { off: 13, lat: -38 }, { off: -9, lat: 42 }, { off: -18, lat: -20 },
    { off: -28, lat: 26 }, { off: -39, lat: -40 }, { off: -51, lat: 6 },
  ];
  let oi = 0;
  for (const kart of order) {
    if (kart.isPlayer) continue;
    const spot = spots[oi++];
    placeKart(state, kart, spot.off, spot.lat, track.count + spot.off, 430);
  }
  placeKart(state, player, 4, -8, track.count + 4, 470);
  player.item = ITEM.COMET;
  player.boostT = 0.9;
  player.bestLap = 40.512;
  order[0].shieldT = 7;
  const bananaAt = pointAt(track, -20, 12);
  state.hazards.push({ kind: 'banana', x: bananaAt.x, y: bananaAt.y, owner: 3, arm: 0, life: 40, vx: 0, vy: 0 });
  updatePlaces(state);
  simulate(state, 0.4);
  if (!player.item) player.item = ITEM.COMET;
  player.boostT = Math.max(player.boostT, 0.7);
  updatePlaces(state);
  return { state, screen: SCREEN.RACE, time: state.time };
}
