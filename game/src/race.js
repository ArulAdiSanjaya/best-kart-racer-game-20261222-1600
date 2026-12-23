// Race simulation: kart physics with drift-boost, seven AI rivals on the racing line,
// item boxes and hazards, lap counting, live places and the finish.
import { ITEM, KART, RACERS, WORLD, angleWrap, clamp } from './config.js';
import { gridSlot, nearestSample, pointAt, surfaceAt } from './track.js';

export function createRace(track, lapsTotal, rng, options = {}) {
  const playerSlot = options.playerSlot ?? 7;
  const slots = RACERS.map((_, i) => i);
  // Player starts at the back of the grid; rivals fill the rest in roster order.
  const order = slots.filter((i) => i !== 0);
  order.splice(playerSlot, 0, 0);
  const karts = order.map((rosterIndex, slot) => {
    const spec = RACERS[rosterIndex];
    const pos = gridSlot(track, slot);
    return {
      i: rosterIndex, slot, name: spec.name, color: spec.color, trim: spec.trim, helmet: spec.helmet,
      isPlayer: rosterIndex === 0,
      x: pos.x, y: pos.y, vx: 0, vy: 0, heading: pos.heading, speed: 0,
      idx: ((Math.round(-10 - Math.floor(slot / 2) * 7.5) % track.count) + track.count) % track.count,
      progress: -10 - Math.floor(slot / 2) * 7.5,
      lap: 1, lapStart: 0, lastLap: 0, bestLap: Infinity, finished: false, finishTime: 0, place: slot + 1,
      item: null, roulette: 0, rouletteItem: null, boostT: 0, spinT: 0, shieldT: 0, padCool: 0,
      driftDir: 0, driftCharge: 0, drifting: false, surface: 'road', wrongWay: false, steerVis: 0,
      ai: { offset: rng.range(-42, 42), skill: spec.skill * rng.range(0.942, 0.97), itemTimer: 0, driftCool: rng.range(1, 4), phase: rng.range(0, 9) },
    };
  });
  const boxes = [];
  for (const row of track.itemRows) {
    for (const lat of [-57, -19, 19, 57]) {
      const p = pointAt(track, row, lat);
      boxes.push({ x: p.x, y: p.y, active: true, respawn: 0, phase: rng.range(0, 6) });
    }
  }
  return {
    track, lapsTotal, rng, karts, boxes, hazards: [], particles: [], events: [],
    phase: 'countdown', countT: 3.4, lastCount: 4, time: 0, message: '', messageT: 0,
    playerAI: false, finishedCount: 0,
  };
}

export const playerKart = (state) => state.karts.find((k) => k.isPlayer);

function say(state, text, seconds = 2.2) { state.message = text; state.messageT = seconds; }

function grantItem(state, kart) {
  const r = state.rng.next();
  if (kart.place <= 2) return r < 0.42 ? ITEM.BANANA : r < 0.72 ? ITEM.OIL : ITEM.SHIELD;
  if (kart.place <= 5) return r < 0.34 ? ITEM.TURBO : r < 0.55 ? ITEM.COMET : r < 0.75 ? ITEM.SHIELD : ITEM.BANANA;
  return r < 0.4 ? ITEM.TRIPLE : r < 0.72 ? ITEM.TURBO : ITEM.COMET;
}

function useItem(state, kart) {
  if (!kart.item || kart.spinT > 0 || kart.finished) return;
  const item = kart.item;
  kart.item = null;
  const back = { x: kart.x - Math.cos(kart.heading) * 34, y: kart.y - Math.sin(kart.heading) * 34 };
  if (item === ITEM.TURBO) { kart.boostT = Math.max(kart.boostT, 1.15); state.events.push({ type: 'boost', kart }); }
  else if (item === ITEM.TRIPLE) { kart.boostT = Math.max(kart.boostT, 2.6); state.events.push({ type: 'boost', kart }); burst(state, kart.x, kart.y, '#ffcf3f', 16, 190); }
  else if (item === ITEM.SHIELD) { kart.shieldT = 9; state.events.push({ type: 'shield', kart }); }
  else if (item === ITEM.BANANA || item === ITEM.OIL) {
    state.hazards.push({ kind: item, x: back.x, y: back.y, owner: kart.i, arm: 0.7, life: 45, vx: 0, vy: 0 });
    state.events.push({ type: 'drop', kart });
  } else if (item === ITEM.COMET) {
    const ahead = state.karts.filter((k) => k !== kart && !k.finished && k.progress > kart.progress)
      .sort((a, b) => a.progress - b.progress)[0];
    state.hazards.push({
      kind: 'comet', x: kart.x + Math.cos(kart.heading) * 36, y: kart.y + Math.sin(kart.heading) * 36,
      vx: Math.cos(kart.heading) * 640, vy: Math.sin(kart.heading) * 640,
      owner: kart.i, arm: 0.25, life: 6, target: ahead ? ahead.i : -1,
    });
    state.events.push({ type: 'comet', kart });
  }
}

function hitKart(state, kart, kind) {
  if (kart.spinT > 0 || kart.finished) return false;
  if (kart.shieldT > 0) {
    kart.shieldT = 0;
    burst(state, kart.x, kart.y, '#7ce7ff', 18, 220);
    state.events.push({ type: 'shieldBlock', kart });
    if (kart.isPlayer) say(state, 'Shield blocked it!');
    return true;
  }
  kart.spinT = 1.15;
  kart.boostT = 0; kart.drifting = false; kart.driftCharge = 0;
  burst(state, kart.x, kart.y, kind === 'oil' ? '#3a3f4d' : '#ffcf3f', 14, 170);
  state.events.push({ type: 'spin', kart });
  if (kart.isPlayer) say(state, kind === 'oil' ? 'Oil slick! You spun!' : 'You spun out!');
  return true;
}

export function burst(state, x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = state.rng.range(0, Math.PI * 2), v = state.rng.range(speed * 0.3, speed);
    state.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: state.rng.range(0.35, 0.8), maxLife: 0.8, size: state.rng.range(3, 7), color, kind: 'spark' });
  }
}
function puff(state, x, y, color, size, life) {
  if (state.particles.length > 620) return;
  state.particles.push({ x, y, vx: state.rng.range(-24, 24), vy: state.rng.range(-24, 24), life, maxLife: life, size, color, kind: 'smoke' });
}
export function confetti(state, x, y) {
  const cols = ['#ffcf3f', '#e63b2e', '#2e9be6', '#ff7ac2', '#37c978', '#ffffff'];
  for (let i = 0; i < 130; i++) {
    state.particles.push({
      x: x + state.rng.range(-160, 160), y: y + state.rng.range(-120, 40),
      vx: state.rng.range(-70, 70), vy: state.rng.range(-40, 130),
      life: state.rng.range(1.2, 2.6), maxLife: 2.6, size: state.rng.range(4, 8),
      color: cols[i % cols.length], kind: 'confetti', rot: state.rng.range(0, 6),
    });
  }
}

function aiInput(state, kart, dt) {
  const track = state.track;
  const look = 16 + Math.abs(kart.speed) * 0.055;
  let offset = kart.ai.offset + Math.sin(state.time * 0.35 + kart.ai.phase) * 16;
  // Swerve around a hazard sitting on the racing line.
  for (const h of state.hazards) {
    if (h.kind === 'comet' || h.arm > 0) continue;
    const dx = h.x - kart.x, dy = h.y - kart.y;
    const fwd = dx * Math.cos(kart.heading) + dy * Math.sin(kart.heading);
    const side = -dx * Math.sin(kart.heading) + dy * Math.cos(kart.heading);
    if (fwd > 30 && fwd < 150 && Math.abs(side) < 46) offset += side > 0 ? -62 : 62;
  }
  offset = clamp(offset, -58, 58);
  const target = pointAt(track, kart.idx + look, offset);
  const desired = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = angleWrap(desired - kart.heading);
  const curveAhead = track.samples[(kart.idx + 26) % track.count].curve;
  const player = playerKart(state);
  const gap = (player.progress - kart.progress) / track.count; // laps behind the player
  const rubber = kart.isPlayer ? 1 : clamp(1 + gap * 0.8, 0.9, 1.08);
  let targetSpeed = KART.maxSpeed * kart.ai.skill * rubber;
  if (curveAhead > 1.15) targetSpeed = Math.min(targetSpeed, 268);
  else if (curveAhead > 0.8) targetSpeed = Math.min(targetSpeed, 330);
  else if (curveAhead > 0.5) targetSpeed = Math.min(targetSpeed, 392);
  kart.ai.driftCool -= dt;
  const wantDrift = Math.abs(diff) > 0.52 && kart.speed > 300 && kart.ai.driftCool <= 0;
  if (wantDrift && !kart.drifting) kart.ai.driftCool = state.rng.range(2.5, 6);
  // Items: turbos on straights, traps when someone is close behind, comet at once.
  kart.ai.itemTimer -= dt;
  let use = false;
  if (kart.item && kart.ai.itemTimer <= 0) {
    if (kart.item === ITEM.SHIELD || kart.item === ITEM.COMET) use = true;
    else if (kart.item === ITEM.TURBO || kart.item === ITEM.TRIPLE) use = curveAhead < 0.45;
    else use = state.karts.some((k) => k !== kart && kart.progress - k.progress > 0 && kart.progress - k.progress < 26) || state.rng.next() < 0.3;
    if (!use) kart.ai.itemTimer = 0.6;
  }
  return {
    steer: clamp(diff * 2.4, -1, 1),
    throttle: kart.speed < targetSpeed + 26,
    brake: kart.speed > targetSpeed + 58 && curveAhead > 0.55,
    drift: wantDrift || (kart.drifting && kart.driftCharge < 0.62 && Math.abs(diff) > 0.3),
    useItem: use,
  };
}

function stepKart(state, kart, input, dt) {
  const track = state.track;
  if (input.useItem) useItem(state, kart);
  const fx = Math.cos(kart.heading), fy = Math.sin(kart.heading);
  let vf = kart.vx * fx + kart.vy * fy;
  let vl = -kart.vx * fy + kart.vy * fx;
  const wasDrifting = kart.drifting;
  kart.drifting = input.drift && Math.abs(input.steer) > 0.25 && vf > 185 && kart.spinT <= 0;
  if (kart.drifting && !wasDrifting) { kart.driftDir = Math.sign(input.steer); kart.driftCharge = 0; }
  if (kart.drifting) {
    kart.driftCharge += dt;
    const tier = kart.driftCharge > 1.1 ? '#ff8a2a' : kart.driftCharge > 0.5 ? '#37c8ff' : '#ffffff';
    puff(state, kart.x - fx * 20, kart.y - fy * 20, 'rgba(240,240,245,0.75)', 11, 0.55);
    if (kart.driftCharge > 0.5) burst(state, kart.x - fx * 22, kart.y - fy * 22, tier, 2, 130);
  } else if (wasDrifting && kart.spinT <= 0) {
    if (kart.driftCharge > 1.1) { kart.boostT = Math.max(kart.boostT, 1.05); state.events.push({ type: 'driftBoost', kart, tier: 2 }); }
    else if (kart.driftCharge > 0.5) { kart.boostT = Math.max(kart.boostT, 0.55); state.events.push({ type: 'driftBoost', kart, tier: 1 }); }
    kart.driftCharge = 0;
  }
  const steerRate = kart.drifting ? KART.driftSteerRate : KART.steerRate;
  const steerAmount = kart.drifting
    ? kart.driftDir * (0.72 + 0.45 * Math.abs(input.steer)) * Math.sign(input.steer || kart.driftDir) * Math.abs(kart.driftDir)
    : input.steer;
  kart.steerVis = input.steer;
  if (kart.spinT > 0) {
    kart.heading += 10.5 * dt;
    vf *= Math.exp(-2.6 * dt);
  } else {
    const eff = clamp(Math.abs(vf) / 170, 0, 1) * (vf < -4 ? -1 : 1);
    kart.heading += (kart.drifting ? kart.driftDir * (0.85 + 0.5 * input.steer * kart.driftDir) : steerAmount) * steerRate * eff * dt;
  }
  const cap = kart.surface === 'off' ? KART.offroadSpeed : kart.surface === 'dirt' ? KART.dirtSpeed : KART.maxSpeed;
  if (kart.boostT > 0) {
    kart.boostT -= dt;
    vf += 560 * dt;
    if (vf > KART.boostSpeed) vf = KART.boostSpeed;
    burst(state, kart.x - fx * 26, kart.y - fy * 26, state.rng.next() < 0.5 ? '#ff8a2a' : '#ffcf3f', 2, 90);
  } else if (input.throttle && kart.spinT <= 0) {
    vf += KART.accel * dt * (vf < 0 ? 2.2 : 1);
    if (vf > cap) vf = Math.max(cap, vf - 420 * dt);
  } else {
    vf -= vf * (input.brake ? 0.4 : 0.55) * dt;
  }
  if (input.brake && kart.spinT <= 0) vf = Math.max(-KART.reverseSpeed, vf - KART.brake * dt);
  if (kart.surface === 'off' && vf > KART.offroadSpeed && kart.boostT <= 0) vf = Math.max(KART.offroadSpeed, vf - 520 * dt);
  const grip = kart.drifting ? KART.driftGrip : KART.grip;
  vl *= Math.exp(-grip * dt);
  const nfx = Math.cos(kart.heading), nfy = Math.sin(kart.heading);
  kart.vx = nfx * vf - nfy * vl;
  kart.vy = nfy * vf + nfx * vl;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.x = clamp(kart.x, 56, WORLD.width - 56);
  kart.y = clamp(kart.y, 56, WORLD.height - 56);
  kart.speed = vf;
  if (kart.shieldT > 0) kart.shieldT -= dt;
  if (kart.spinT > 0) kart.spinT -= dt;
  if (kart.padCool > 0) kart.padCool -= dt;
  if (kart.surface === 'off' && Math.abs(vf) > 90) puff(state, kart.x, kart.y + 8, 'rgba(120,180,90,0.7)', 9, 0.5);
  if (kart.surface === 'dirt' && Math.abs(vf) > 90) puff(state, kart.x, kart.y + 8, 'rgba(201,141,84,0.8)', 9, 0.5);

  // Progress along the centreline: a windowed nearest sample, unwrapped across the line.
  const near = nearestSample(track, kart.x, kart.y, kart.idx);
  let delta = near.idx - kart.idx;
  if (delta > track.count / 2) delta -= track.count;
  if (delta < -track.count / 2) delta += track.count;
  const beforeLap = Math.floor(kart.progress / track.count);
  kart.progress += delta;
  kart.idx = near.idx;
  kart.surface = surfaceAt(track, kart.x, kart.y, near);
  const tangent = track.samples[near.idx];
  kart.wrongWay = vf > 80 && (fx * tangent.tx + fy * tangent.ty) < -0.45 && kart.surface === 'road';
  const afterLap = Math.floor(kart.progress / track.count);
  if (afterLap > beforeLap && kart.progress > 0 && !kart.finished) {
    const lapTime = state.time - kart.lapStart;
    if (afterLap >= 1 && lapTime > 4) { kart.lastLap = lapTime; kart.bestLap = Math.min(kart.bestLap, lapTime); }
    kart.lapStart = state.time;
    kart.lap = afterLap + 1;
    if (afterLap >= state.lapsTotal) {
      kart.finished = true;
      kart.finishTime = state.time;
      state.finishedCount += 1;
      confetti(state, kart.x, kart.y);
      state.events.push({ type: 'finish', kart });
      if (kart.isPlayer) {
        state.phase = 'finished';
        say(state, 'FINISH!', 4);
      } else if (kart.place === 1) say(state, `${kart.name} finished first - keep pushing!`, 3);
    } else if (kart.isPlayer) {
      state.events.push({ type: 'lap', kart });
      say(state, kart.lap === state.lapsTotal ? 'FINAL LAP!' : `LAP ${kart.lap} / ${state.lapsTotal}`, 2.4);
    }
  }
  // Boost pads.
  if (kart.padCool <= 0 && kart.spinT <= 0) {
    for (const pad of track.boostPads) {
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 40) {
        kart.boostT = Math.max(kart.boostT, 0.9);
        kart.padCool = 1.2;
        state.events.push({ type: 'pad', kart });
        break;
      }
    }
  }
  // Item boxes.
  if (!kart.item && kart.roulette <= 0 && !kart.finished) {
    for (const box of state.boxes) {
      if (box.active && Math.hypot(kart.x - box.x, kart.y - box.y) < 36) {
        box.active = false; box.respawn = 6;
        kart.roulette = 0.85;
        burst(state, box.x, box.y, '#7ce7ff', 12, 170);
        state.events.push({ type: 'pickup', kart });
        break;
      }
    }
  }
  if (kart.roulette > 0) {
    kart.roulette -= dt;
    const pool = [ITEM.TURBO, ITEM.BANANA, ITEM.SHIELD, ITEM.COMET, ITEM.OIL, ITEM.TRIPLE];
    kart.rouletteItem = pool[Math.floor(state.time * 11 + kart.i) % pool.length];
    if (kart.roulette <= 0) {
      kart.item = grantItem(state, kart);
      kart.rouletteItem = null;
      kart.ai.itemTimer = state.rng.range(0.8, 2.6);
      state.events.push({ type: 'itemReady', kart });
    }
  }
}

function stepHazards(state, dt) {
  for (const h of state.hazards) {
    h.life -= dt;
    if (h.arm > 0) h.arm -= dt;
    if (h.kind === 'comet') {
      const target = state.karts.find((k) => k.i === h.target);
      if (target && !target.finished) {
        const desired = Math.atan2(target.y - h.y, target.x - h.x);
        const current = Math.atan2(h.vy, h.vx);
        const turned = current + clamp(angleWrap(desired - current), -2.6 * dt, 2.6 * dt);
        h.vx = Math.cos(turned) * 660; h.vy = Math.sin(turned) * 660;
      }
      h.x += h.vx * dt; h.y += h.vy * dt;
      burst(state, h.x, h.y, '#ffb03a', 1, 60);
    }
    if (h.arm <= 0) {
      for (const kart of state.karts) {
        if (kart.i === h.owner && h.kind !== 'comet') continue;
        if (kart.i === h.owner) continue;
        const radius = h.kind === 'comet' ? 30 : 26;
        if (Math.hypot(kart.x - h.x, kart.y - h.y) < radius && hitKart(state, kart, h.kind)) {
          h.life = 0;
          break;
        }
      }
    }
  }
  state.hazards = state.hazards.filter((h) => h.life > 0);
}

function collideKarts(state) {
  const karts = state.karts;
  for (let a = 0; a < karts.length; a++) for (let b = a + 1; b < karts.length; b++) {
    const A = karts[a], B = karts[b];
    const dx = B.x - A.x, dy = B.y - A.y;
    const d = Math.hypot(dx, dy), min = KART.radius * 2 - 4;
    if (d > 0.01 && d < min) {
      const push = (min - d) / 2, ux = dx / d, uy = dy / d;
      A.x -= ux * push; A.y -= uy * push;
      B.x += ux * push; B.y += uy * push;
      const rel = (B.vx - A.vx) * ux + (B.vy - A.vy) * uy;
      if (rel < 0) {
        A.vx += ux * rel * 0.42; A.vy += uy * rel * 0.42;
        B.vx -= ux * rel * 0.42; B.vy -= uy * rel * 0.42;
        if (rel < -120) state.events.push({ type: 'bump', kart: A.isPlayer ? A : B });
      }
    }
  }
}

export function updatePlaces(state) {
  const sorted = [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((kart, i) => { kart.place = i + 1; });
  return sorted;
}

export function stepRace(state, dt, playerInput) {
  state.events.length = 0;
  if (state.messageT > 0) state.messageT -= dt;
  for (const p of state.particles) {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.kind === 'confetti') { p.vy += 60 * dt; p.rot += dt * 6; }
    else { p.vx *= Math.exp(-2.2 * dt); p.vy *= Math.exp(-2.2 * dt); }
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  if (state.phase === 'countdown') {
    state.countT -= dt;
    const shown = Math.ceil(state.countT);
    if (shown !== state.lastCount && shown >= 1 && shown <= 3) {
      state.lastCount = shown;
      state.events.push({ type: 'count', n: shown });
    }
    if (state.countT <= 0) {
      state.phase = 'race';
      state.time = 0;
      for (const k of state.karts) k.lapStart = 0;
      say(state, 'GO!', 1.1);
      state.events.push({ type: 'go' });
    }
    return;
  }
  state.time += dt;
  for (const box of state.boxes) {
    if (!box.active) { box.respawn -= dt; if (box.respawn <= 0) box.active = true; }
  }
  for (const kart of state.karts) {
    const input = kart.isPlayer && !state.playerAI
      ? playerInput
      : kart.finished
        ? { steer: 0, throttle: kart.speed > 60, brake: false, drift: false, useItem: false }
        : aiInput(state, kart, dt);
    stepKart(state, kart, input, dt);
  }
  collideKarts(state);
  stepHazards(state, dt);
  updatePlaces(state);
}
