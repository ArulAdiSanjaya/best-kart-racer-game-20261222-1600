// Boot and game loop: menu, countdown, race, pause/help and results screens, fixed-step
// simulation, keyboard + mouse driving, synthesised audio and screenshot staging.
// ?seed=N fixes item rolls. ?shot=grid|race|drift|finish stages that scene for a screenshot.
import { ITEM_LABEL, STEP, angleWrap, clamp } from './config.js';
import { createRandom } from './random.js';
import { TRACK_DEFS, buildTrack } from './track.js';
import { createRace, playerKart, stepRace } from './race.js';
import { ACTION, createInput } from './input.js';
import { createAudio } from './audio.js';
import { SCREEN, createRenderer } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const audio = createAudio();
const tracksBuilt = TRACK_DEFS.map(buildTrack);
const ui = {
  buttons: [], mouse: { x: -100, y: -100 }, muted: false,
  tracks: TRACK_DEFS, tracksBuilt, trackIndex: 0, laps: 3, bestLap: Infinity,
};
try {
  const saved = Number.parseFloat(window.localStorage.getItem('slipstream-best-lap') ?? '');
  if (Number.isFinite(saved) && saved > 0) ui.bestLap = saved;
} catch { /* storage may be off; the best lap then lasts this visit */ }

function toDesign(clientX, clientY) {
  const s = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  return {
    x: (clientX - (window.innerWidth - 1280 * s) / 2) / s,
    y: (clientY - (window.innerHeight - 720 * s) / 2) / s,
  };
}
const input = createInput(canvas, toDesign);
ui.mouse = input.mouse;

let screen = SCREEN.MENU;
let state = createRace(tracksBuilt[0], ui.laps, createRandom(seed));
let finishTimer = 0;
let helpReturn = SCREEN.MENU;

function announce(message) { status.textContent = message; }
function menuPreview() {
  state = createRace(tracksBuilt[ui.trackIndex], ui.laps, createRandom(seed));
  screen = SCREEN.MENU;
  audio.engine(0, false);
  announce('Sunset Slipstream GP menu. Choose a track and press Start Race.');
}
function startRace() {
  state = createRace(tracksBuilt[ui.trackIndex], ui.laps, createRandom(Math.floor(Math.random() * 4294967296)));
  screen = SCREEN.RACE;
  finishTimer = 0;
  audio.unlock();
  announce(`Race started on ${state.track.name}. ${ui.laps} laps.`);
}

function handleButton(id) {
  audio.unlock();
  if (id === 'start' || id === 'again') startRace();
  else if (id === 'menu') menuPreview();
  else if (id === 'help') { helpReturn = screen; screen = SCREEN.HELP; }
  else if (id === 'resume') screen = helpReturn === SCREEN.HELP ? SCREEN.MENU : SCREEN.RACE;
  else if (id === 'pause' && screen === SCREEN.RACE) screen = SCREEN.PAUSED;
  else if (id === 'mute') ui.muted = audio.toggleMute();
  else if (id.startsWith('track')) {
    ui.trackIndex = Number(id.slice(5));
    menuPreview();
  } else if (id.startsWith('laps')) {
    ui.laps = Number(id.slice(4));
  }
}

function handleEvents() {
  const player = playerKart(state);
  for (const event of state.events) {
    const mine = event.kart && event.kart.isPlayer;
    if (event.type === 'count') audio.count();
    else if (event.type === 'go') { audio.go(); announce('Go!'); }
    else if (event.type === 'pickup' && mine) audio.pickup();
    else if (event.type === 'itemReady' && mine) {
      audio.itemReady();
      announce(`Item: ${ITEM_LABEL[player.item]}. Press E to use.`);
    } else if ((event.type === 'boost' || event.type === 'driftBoost') && mine) audio.boost();
    else if (event.type === 'pad' && mine) audio.pad();
    else if (event.type === 'drop' && mine) audio.drop();
    else if (event.type === 'shield' && mine) audio.shield();
    else if (event.type === 'shieldBlock' && mine) audio.shieldBlock();
    else if (event.type === 'comet' && mine) audio.comet();
    else if (event.type === 'spin' && mine) { audio.spin(); announce('You spun out!'); }
    else if (event.type === 'bump' && mine) audio.bump();
    else if (event.type === 'lap' && mine) {
      audio.lap(player.lap === state.lapsTotal);
      announce(player.lap === state.lapsTotal ? 'Final lap!' : `Lap ${player.lap} of ${state.lapsTotal}.`);
    } else if (event.type === 'finish' && mine) {
      audio.finish();
      state.playerAI = true;
      finishTimer = 1.6;
      if (player.bestLap < ui.bestLap) {
        ui.bestLap = player.bestLap;
        try { window.localStorage.setItem('slipstream-best-lap', String(ui.bestLap)); } catch { /* ignore */ }
      }
      announce(`Finished in place ${player.place}.`);
    }
  }
}

function playerInput(actions) {
  const drive = input.driving();
  const player = playerKart(state);
  if (input.mouse.down && screen === SCREEN.RACE) {
    // Hold the pointer on the track: steer toward it, throttle while it is away from centre.
    const dx = input.mouse.x - 640, dy = input.mouse.y - 360;
    if (Math.hypot(dx, dy) > 70) {
      const desired = Math.atan2(dy, dx);
      drive.steer = clamp(angleWrap(desired - player.heading) * 1.7, -1, 1);
      drive.throttle = true;
    }
  }
  drive.useItem = Boolean(actions & ACTION.USE_ITEM);
  return drive;
}

function runGame() {
  let accumulator = 0;
  let last = performance.now();
  let clock = 0;
  announce('Sunset Slipstream GP. Press Enter or click Start Race.');
  function frame(now) {
    requestAnimationFrame(frame);
    const frameDt = Math.min((now - last) / 1000, 0.25);
    last = now;
    clock += frameDt;
    const actions = input.takeActions();
    const clicks = input.takeClicks();
    if (actions & ACTION.MUTE) ui.muted = audio.toggleMute();
    if (actions & ACTION.HELP && screen !== SCREEN.HELP) { helpReturn = screen; screen = SCREEN.HELP; }
    else if (actions & ACTION.PAUSE) {
      if (screen === SCREEN.RACE) screen = SCREEN.PAUSED;
      else if (screen === SCREEN.PAUSED) screen = SCREEN.RACE;
      else if (screen === SCREEN.HELP) screen = helpReturn;
    }
    if (actions & ACTION.RESTART && (screen === SCREEN.RACE || screen === SCREEN.PAUSED || screen === SCREEN.RESULTS)) startRace();
    if (actions & ACTION.CONFIRM) {
      if (screen === SCREEN.MENU) startRace();
      else if (screen === SCREEN.RESULTS) startRace();
      else if (screen === SCREEN.PAUSED) screen = SCREEN.RACE;
      else if (screen === SCREEN.HELP) screen = helpReturn;
    }
    for (const click of clicks) {
      const hit = [...ui.buttons].reverse().find((b) => click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h);
      if (hit) handleButton(hit.id);
      else if (screen === SCREEN.RACE && state.phase === 'race') {
        // Clicking the track fires the held item; holding steers.
        stepRace(state, 0.0001, { steer: 0, throttle: false, brake: false, drift: false, useItem: true });
        handleEvents();
      }
    }
    if (screen === SCREEN.RACE || screen === SCREEN.RESULTS) {
      accumulator += frameDt;
      const drive = playerInput(actions);
      while (accumulator >= STEP) {
        stepRace(state, STEP, drive);
        handleEvents();
        drive.useItem = false;
        accumulator -= STEP;
      }
      const player = playerKart(state);
      audio.engine(player.speed / 650, state.phase === 'race');
      if (state.phase === 'finished' && screen === SCREEN.RACE) {
        finishTimer -= frameDt;
        if (finishTimer <= 0) screen = SCREEN.RESULTS;
      }
    } else {
      accumulator = 0;
      audio.engine(0, false);
    }
    renderer.draw(state, screen, ui, clock);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN.RACE && state.phase === 'race') screen = SCREEN.PAUSED;
  });
  requestAnimationFrame(frame);
}

function runShot(name) {
  const scene = stageShot(name, tracksBuilt[0], seed);
  state = scene.state;
  screen = scene.screen;
  let painted = 0;
  function paint() {
    renderer.draw(state, screen, ui, scene.time);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

// Small handle for automated play-testing; harmless in normal play.
window.__kart = {
  get state() { return state; },
  get screen() { return screen; },
  start: startRace,
  player: () => playerKart(state),
};

if (shot) runShot(shot);
else runGame();
