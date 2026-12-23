// Canvas renderer: island track, detailed top-down karts, item icons, HUD with minimap and
// standings, title menu, countdown, pause/help and the results podium panel.
import { ITEM, ITEM_LABEL, WORLD, clamp, formatTime } from './config.js';
import { paintStaticLayer } from './track.js';
import { playerKart, updatePlaces } from './race.js';

export const SCREEN = { MENU: 'menu', RACE: 'race', PAUSED: 'paused', HELP: 'help', RESULTS: 'results' };
const FONT = '"Arial Black", Arial, sans-serif';
const ordinal = (n) => `${n}${['th', 'st', 'nd', 'rd'][n] || 'th'}`;

function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function panel(g, x, y, w, h, fill = 'rgba(16,20,32,0.78)') {
  g.fillStyle = fill; rr(g, x, y, w, h, 16); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 2; g.stroke();
}
function text(g, str, x, y, size, color = '#fff', align = 'left', font = FONT) {
  g.font = `900 ${size}px ${font}`;
  g.textAlign = align; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.fillText(str, x + 2, y + 3);
  g.fillStyle = color;
  g.fillText(str, x, y);
}

export function drawItemIcon(g, item, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s, s);
  if (item === ITEM.TURBO || item === ITEM.TRIPLE) {
    const flames = item === ITEM.TRIPLE ? [-16, 0, 16] : [0];
    for (const ox of flames) {
      g.fillStyle = '#ff8a2a';
      g.beginPath(); g.moveTo(ox, -24); g.quadraticCurveTo(ox + 15, -2, ox + 8, 20);
      g.quadraticCurveTo(ox, 12, ox - 8, 20); g.quadraticCurveTo(ox - 15, -2, ox, -24); g.fill();
      g.fillStyle = '#ffcf3f';
      g.beginPath(); g.moveTo(ox, -10); g.quadraticCurveTo(ox + 8, 4, ox + 4, 16);
      g.quadraticCurveTo(ox, 10, ox - 4, 16); g.quadraticCurveTo(ox - 8, 4, ox, -10); g.fill();
    }
  } else if (item === ITEM.BANANA) {
    g.strokeStyle = '#ffd83d'; g.lineWidth = 10; g.lineCap = 'round';
    for (const a of [-0.9, -0.3, 0.35, 0.95]) {
      g.beginPath(); g.moveTo(0, 2);
      g.quadraticCurveTo(Math.sin(a) * 16, 12, Math.sin(a) * 26, 22 - Math.abs(a) * 8); g.stroke();
    }
    g.strokeStyle = '#8a5a33'; g.lineWidth = 7;
    g.beginPath(); g.moveTo(0, 4); g.lineTo(2, -14); g.stroke();
    g.fillStyle = '#fff3b0'; g.beginPath(); g.arc(0, 0, 7, 0, Math.PI * 2); g.fill();
  } else if (item === ITEM.OIL) {
    g.fillStyle = '#22262f';
    g.beginPath(); g.ellipse(0, 12, 24, 12, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(0, -26); g.quadraticCurveTo(15, -2, 11, 10);
    g.quadraticCurveTo(6, 18, 0, 18); g.quadraticCurveTo(-6, 18, -11, 10);
    g.quadraticCurveTo(-15, -2, 0, -26); g.fill();
    g.fillStyle = 'rgba(124,231,255,0.8)';
    g.beginPath(); g.ellipse(-5, 2, 4, 8, -0.4, 0, Math.PI * 2); g.fill();
  } else if (item === ITEM.SHIELD) {
    g.fillStyle = 'rgba(124,231,255,0.35)';
    g.beginPath(); g.arc(0, 0, 25, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#7ce7ff'; g.lineWidth = 4; g.stroke();
    g.fillStyle = '#dff7ff';
    g.beginPath(); g.moveTo(0, -15); g.lineTo(12, -8); g.lineTo(12, 4);
    g.quadraticCurveTo(12, 14, 0, 19); g.quadraticCurveTo(-12, 14, -12, 4);
    g.lineTo(-12, -8); g.closePath(); g.fill();
    g.fillStyle = '#2e9be6'; g.beginPath(); g.arc(0, 1, 5, 0, Math.PI * 2); g.fill();
  } else if (item === ITEM.COMET) {
    g.strokeStyle = '#ff8a2a'; g.lineWidth = 7; g.lineCap = 'round';
    for (const oy of [-11, 0, 11]) { g.beginPath(); g.moveTo(-26, oy + 8); g.lineTo(-4, oy); g.stroke(); }
    g.fillStyle = '#ffb03a';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 11 : 23;
      const px = 8 + Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath(); g.fill();
    g.fillStyle = '#fff3b0'; g.beginPath(); g.arc(8, 0, 7, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

export function drawKart(g, kart, time) {
  g.save(); g.translate(kart.x, kart.y);
  g.fillStyle = 'rgba(0,0,0,0.30)';
  g.beginPath(); g.ellipse(4, 9, 34, 20, 0, 0, Math.PI * 2); g.fill();
  g.rotate(kart.heading);
  // Wheels (front pair follows the steering).
  g.fillStyle = '#171a21';
  for (const [wx, wy, front] of [[19, -21, 1], [19, 21, 1], [-19, -22, 0], [-19, 22, 0]]) {
    g.save(); g.translate(wx, wy); if (front) g.rotate(kart.steerVis * 0.42);
    rr(g, -10, -6, 20, 12, 5); g.fill();
    g.fillStyle = '#3a4050'; rr(g, -6, -3, 12, 6, 3); g.fill();
    g.fillStyle = '#171a21';
    g.restore();
  }
  // Body: nose, side pods, cockpit and rear spoiler.
  g.fillStyle = kart.color;
  g.beginPath();
  g.moveTo(34, 0); g.quadraticCurveTo(30, -15, 14, -17); g.lineTo(-16, -19);
  g.quadraticCurveTo(-28, -18, -28, -8); g.lineTo(-28, 8);
  g.quadraticCurveTo(-28, 18, -16, 19); g.lineTo(14, 17);
  g.quadraticCurveTo(30, 15, 34, 0); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2.5; g.stroke();
  g.fillStyle = kart.trim;
  rr(g, 8, -17, 20, 8, 4); g.fill();
  rr(g, 8, 9, 20, 8, 4); g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath(); g.moveTo(33, 0); g.lineTo(16, -6); g.lineTo(16, 6); g.closePath(); g.fill();
  g.fillStyle = kart.trim; rr(g, -34, -24, 9, 48, 4); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.85)'; rr(g, -34, -24, 9, 10, 4); g.fill(); rr(g, -34, 14, 9, 10, 4); g.fill();
  g.fillStyle = '#23262f'; rr(g, -16, -13, 24, 26, 8); g.fill();
  // Driver: suit, arms to the wheel, helmet with stripe and visor.
  g.fillStyle = kart.trim;
  g.beginPath(); g.ellipse(-3, 0, 13, 12, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = kart.trim; g.lineWidth = 6; g.lineCap = 'round';
  g.beginPath(); g.moveTo(2, -9); g.lineTo(13, -6); g.stroke();
  g.beginPath(); g.moveTo(2, 9); g.lineTo(13, 6); g.stroke();
  g.strokeStyle = '#171a21'; g.lineWidth = 4;
  g.beginPath(); g.arc(14, 0, 7, -1.2, 1.2); g.stroke();
  g.fillStyle = kart.helmet;
  g.beginPath(); g.arc(-4, 0, 10.5, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 2; g.stroke();
  g.fillStyle = kart.color; rr(g, -13, -3.5, 17, 7, 3); g.fill();
  g.fillStyle = '#1b2432'; rr(g, 1, -7, 6, 14, 3); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.beginPath(); g.arc(-8, -5, 3.2, 0, Math.PI * 2); g.fill();
  // Exhausts.
  g.fillStyle = '#9aa3b5';
  g.beginPath(); g.arc(-29, -8, 3.4, 0, Math.PI * 2); g.arc(-29, 8, 3.4, 0, Math.PI * 2); g.fill();
  g.restore();
  if (kart.shieldT > 0) {
    const pulse = 1 + Math.sin(time * 6 + kart.i) * 0.05;
    g.save(); g.translate(kart.x, kart.y); g.scale(pulse, pulse);
    g.fillStyle = 'rgba(124,231,255,0.20)';
    g.beginPath(); g.arc(0, 0, 44, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(124,231,255,0.9)'; g.lineWidth = 3.5; g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 4;
    g.beginPath(); g.arc(0, 0, 38, -2.4, -1.5); g.stroke();
    g.restore();
  }
  if (kart.spinT > 0) {
    for (let i = 0; i < 3; i++) {
      const a = time * 9 + (i / 3) * Math.PI * 2;
      drawItemIcon(g, ITEM.COMET, kart.x + Math.cos(a) * 30, kart.y - 34 + Math.sin(a) * 8, 0.42);
    }
  }
}

function drawBox(g, box, time) {
  const bob = Math.sin(time * 3 + box.phase) * 5;
  g.save(); g.translate(box.x, box.y);
  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.beginPath(); g.ellipse(0, 16, 24, 9, 0, 0, Math.PI * 2); g.fill();
  g.translate(0, bob);
  g.rotate(Math.sin(time * 2 + box.phase) * 0.16);
  const grad = g.createLinearGradient(-24, -24, 24, 24);
  grad.addColorStop(0, '#37e0c8'); grad.addColorStop(0.55, '#2e9be6'); grad.addColorStop(1, '#8b5cf6');
  g.shadowColor = '#37e0c8'; g.shadowBlur = 18;
  g.fillStyle = grad; rr(g, -24, -24, 48, 48, 11); g.fill();
  g.shadowBlur = 0;
  g.strokeStyle = '#ffffff'; g.lineWidth = 3.5; g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2.5;
  rr(g, -16, -16, 32, 32, 8); g.stroke();
  text(g, '?', 0, 2, 34, '#ffffff', 'center');
  g.restore();
}

function drawHazard(g, h, time) {
  g.save(); g.translate(h.x, h.y);
  if (h.kind === 'banana') {
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.beginPath(); g.ellipse(0, 8, 20, 8, 0, 0, Math.PI * 2); g.fill();
    drawItemIcon(g, ITEM.BANANA, 0, -4, 0.95);
  } else if (h.kind === 'oil') {
    g.fillStyle = 'rgba(24,27,36,0.92)';
    g.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2, r = 25 + Math.sin(a * 3 + h.x) * 7;
      const px = Math.cos(a) * r, py = Math.sin(a) * r * 0.72;
      if (i === 0) g.moveTo(px, py); else g.quadraticCurveTo(px, py, px, py);
    }
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(124,231,255,0.55)'; g.lineWidth = 3;
    g.beginPath(); g.ellipse(-7, -5, 11, 5, -0.5, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(255,122,194,0.5)';
    g.beginPath(); g.ellipse(9, 6, 9, 4, 0.4, 0, Math.PI * 2); g.stroke();
  } else if (h.kind === 'comet') {
    g.shadowColor = '#ff8a2a'; g.shadowBlur = 26;
    drawItemIcon(g, ITEM.COMET, 0, 0, 1.15 + Math.sin(time * 18) * 0.08);
    g.shadowBlur = 0;
  }
  g.restore();
}

function drawParticles(g, state) {
  for (const p of state.particles) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    g.globalAlpha = p.kind === 'smoke' ? a * 0.55 : a;
    g.fillStyle = p.color;
    if (p.kind === 'confetti') {
      g.save(); g.translate(p.x, p.y); g.rotate(p.rot || 0);
      g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      g.restore();
    } else {
      g.beginPath(); g.arc(p.x, p.y, p.size * (p.kind === 'smoke' ? 1.7 - a * 0.7 : 1), 0, Math.PI * 2); g.fill();
    }
  }
  g.globalAlpha = 1;
}

function button(g, ui, id, x, y, w, h, label, opts = {}) {
  const hover = ui.mouse.x >= x && ui.mouse.x <= x + w && ui.mouse.y >= y && ui.mouse.y <= y + h;
  g.fillStyle = opts.primary ? (hover ? '#ffd95e' : '#ffcf3f') : hover ? 'rgba(255,255,255,0.24)' : 'rgba(16,20,32,0.72)';
  rr(g, x, y, w, h, 14); g.fill();
  g.strokeStyle = opts.primary ? '#8f5b00' : 'rgba(255,255,255,0.4)';
  g.lineWidth = 2.5; g.stroke();
  text(g, label, x + w / 2, y + h / 2 + 1, opts.size || 21, opts.primary ? '#3a2600' : '#ffffff', 'center');
  ui.buttons.push({ id, x, y, w, h });
}

function drawMinimap(g, state, x, y, w, h) {
  panel(g, x, y, w, h, 'rgba(10,16,28,0.72)');
  const sx = (v) => x + 12 + (v / WORLD.width) * (w - 24);
  const sy = (v) => y + 12 + (v / WORLD.height) * (h - 24);
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 5; g.lineJoin = 'round';
  g.beginPath();
  state.track.samples.forEach((s, i) => { if (i === 0) g.moveTo(sx(s.x), sy(s.y)); else g.lineTo(sx(s.x), sy(s.y)); });
  g.closePath(); g.stroke();
  g.strokeStyle = state.track.palette.accent; g.lineWidth = 2; g.stroke();
  const start = state.track.samples[0];
  g.fillStyle = '#ffffff'; g.fillRect(sx(start.x) - 3, sy(start.y) - 3, 6, 6);
  for (const kart of state.karts) {
    g.fillStyle = kart.color;
    g.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.6)';
    g.lineWidth = kart.isPlayer ? 2.5 : 1.5;
    g.beginPath(); g.arc(sx(kart.x), sy(kart.y), kart.isPlayer ? 6 : 4.5, 0, Math.PI * 2); g.fill(); g.stroke();
  }
}

function drawHud(g, state, ui, w, h) {
  const player = playerKart(state);
  const sorted = updatePlaces(state);
  // Place + lap, top left.
  panel(g, 18, 16, 196, 104);
  text(g, ordinal(player.place), 36, 52, 52, player.place === 1 ? '#ffcf3f' : '#ffffff');
  text(g, '/ 8', 118, 60, 24, '#b9c4d8');
  text(g, `LAP ${Math.min(player.lap, state.lapsTotal)}/${state.lapsTotal}`, 36, 98, 24, '#7ce7ff');
  // Standings under it.
  panel(g, 18, 130, 196, 8 * 27 + 14, 'rgba(10,16,28,0.62)');
  sorted.forEach((kart, i) => {
    const y = 150 + i * 27;
    if (kart.isPlayer) { g.fillStyle = 'rgba(255,207,63,0.22)'; rr(g, 24, y - 12, 184, 24, 7); g.fill(); }
    text(g, `${i + 1}`, 38, y, 17, '#b9c4d8', 'center');
    g.fillStyle = kart.color; rr(g, 52, y - 8, 22, 16, 5); g.fill();
    text(g, kart.name, 82, y, 16, kart.isPlayer ? '#ffcf3f' : '#ffffff');
    if (kart.finished) text(g, 'FIN', 196, y, 13, '#37c978', 'right');
  });
  // Race clock, top centre.
  panel(g, w / 2 - 128, 16, 256, 76);
  text(g, formatTime(state.time), w / 2, 42, 32, '#ffffff', 'center');
  const lapInfo = player.bestLap === Infinity ? 'BEST --:--.---' : `BEST ${formatTime(player.bestLap)}`;
  text(g, lapInfo, w / 2, 72, 16, '#b9c4d8', 'center');
  drawMinimap(g, state, w - 238, 16, 220, 158);
  // Item slot, bottom left.
  panel(g, 18, h - 132, 150, 114);
  const held = player.roulette > 0 ? player.rouletteItem : player.item;
  if (held) {
    drawItemIcon(g, held, 66, h - 82, 1.25);
    text(g, ITEM_LABEL[held].toUpperCase(), 93, h - 34, 15, '#ffcf3f', 'center');
  } else {
    g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = 3; g.setLineDash([7, 7]);
    rr(g, 40, h - 112, 62, 62, 12); g.stroke(); g.setLineDash([]);
    text(g, 'ITEM', 93, h - 34, 15, '#8fa0ba', 'center');
  }
  text(g, 'E / CLICK', 138, h - 82, 13, '#8fa0ba', 'center');
  // Speed + drift charge, bottom right.
  panel(g, w - 214, h - 118, 196, 100);
  const kmh = Math.round(Math.abs(player.speed) * 0.36);
  text(g, `${kmh}`, w - 128, h - 82, 46, player.boostT > 0 ? '#ff8a2a' : '#ffffff', 'center');
  text(g, 'km/h', w - 52, h - 70, 16, '#b9c4d8', 'center');
  g.fillStyle = 'rgba(255,255,255,0.16)'; rr(g, w - 196, h - 44, 160, 13, 7); g.fill();
  const charge = clamp(player.driftCharge / 1.1, 0, 1);
  if (charge > 0) {
    g.fillStyle = player.driftCharge > 1.1 ? '#ff8a2a' : player.driftCharge > 0.5 ? '#37c8ff' : '#ffffff';
    rr(g, w - 196, h - 44, 160 * charge, 13, 7); g.fill();
  }
  text(g, 'DRIFT', w - 116, h - 52, 11, '#8fa0ba', 'center');
  if (player.wrongWay && state.phase === 'race') {
    text(g, 'WRONG WAY!', w / 2, 150, 40, '#ff5a4d', 'center');
  }
  if (state.messageT > 0 && state.message) {
    const scale = state.message === 'GO!' ? 92 : 46;
    text(g, state.message, w / 2, h * 0.3, scale, state.message === 'GO!' ? '#37c978' : '#ffcf3f', 'center');
  }
  if (state.phase === 'countdown') {
    const n = Math.ceil(state.countT);
    if (n >= 1 && n <= 3) {
      g.fillStyle = 'rgba(10,14,24,0.14)'; g.fillRect(0, 0, w, h);
      text(g, `${n}`, w / 2, h * 0.26, 118, '#ffffff', 'center');
      text(g, 'GET READY...', w / 2, h * 0.26 + 84, 30, '#ffcf3f', 'center');
      // Start lights.
      for (let i = 0; i < 3; i++) {
        g.fillStyle = i < 4 - n ? '#e63b2e' : 'rgba(255,255,255,0.25)';
        g.beginPath(); g.arc(w / 2 - 52 + i * 52, h * 0.26 - 96, 19, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#14161d'; g.lineWidth = 4; g.stroke();
      }
    }
  }
  button(g, ui, 'pause', w - 76, h - 176, 58, 44, 'II', { size: 18 });
  button(g, ui, 'mute', w - 142, h - 176, 58, 44, ui.muted ? 'MUTE' : 'SOUND', { size: 12 });
}

function drawWorld(g, state, w, h, time) {
  const player = playerKart(state);
  const zoom = clamp(1.06 - Math.abs(player.speed) / 2600, 0.86, 1.06);
  const scale = (h / 720) * zoom;
  const camX = clamp(player.x + player.vx * 0.34, w / scale / 2, WORLD.width - w / scale / 2);
  const camY = clamp(player.y + player.vy * 0.34, h / scale / 2, WORLD.height - h / scale / 2);
  g.save();
  g.translate(w / 2, h / 2); g.scale(scale, scale); g.translate(-camX, -camY);
  g.drawImage(paintStaticLayer(state.track), 0, 0);
  // Drifting cloud shadows.
  g.fillStyle = 'rgba(20,30,60,0.13)';
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 613 + time * 26) % (WORLD.width + 500)) - 250;
    const cy = (i * 397) % WORLD.height;
    g.beginPath(); g.ellipse(cx, cy, 210, 74, 0.4, 0, Math.PI * 2); g.fill();
  }
  for (const hzd of state.hazards) if (hzd.kind === 'oil') drawHazard(g, hzd, time);
  for (const box of state.boxes) if (box.active) drawBox(g, box, time);
  for (const hzd of state.hazards) if (hzd.kind !== 'oil') drawHazard(g, hzd, time);
  drawParticles(g, state);
  const byY = [...state.karts].sort((a, b) => a.y - b.y);
  for (const kart of byY) drawKart(g, kart, time);
  // Name plates and the player marker.
  for (const kart of state.karts) {
    if (kart.isPlayer) {
      const bob = Math.sin(time * 5) * 5;
      g.fillStyle = '#ffcf3f';
      g.beginPath();
      g.moveTo(kart.x, kart.y - 52 + bob); g.lineTo(kart.x - 13, kart.y - 74 + bob); g.lineTo(kart.x + 13, kart.y - 74 + bob);
      g.closePath(); g.fill();
      g.strokeStyle = '#8f5b00'; g.lineWidth = 2.5; g.stroke();
      text(g, 'YOU', kart.x, kart.y - 90 + bob, 17, '#ffcf3f', 'center');
    } else {
      text(g, `${kart.place} ${kart.name}`, kart.x, kart.y - 48, 15, 'rgba(255,255,255,0.92)', 'center');
    }
  }
  g.restore();
  if (player.boostT > 0) {
    const grad = g.createRadialGradient(w / 2, h / 2, h * 0.32, w / 2, h / 2, h * 0.78);
    grad.addColorStop(0, 'rgba(255,138,42,0)');
    grad.addColorStop(1, 'rgba(255,110,20,0.30)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  }
}

function drawMenu(g, state, ui, w, h, time) {
  const track = state.track;
  // Island backdrop, whole track in view on the right.
  const sea = g.createLinearGradient(0, 0, w, h);
  sea.addColorStop(0, track.palette.water1); sea.addColorStop(1, track.palette.water2);
  g.fillStyle = sea; g.fillRect(0, 0, w, h);
  const scale = (h / WORLD.height) * 1.05;
  g.save();
  g.translate(w * 0.67, h / 2); g.scale(scale, scale); g.translate(-WORLD.width / 2, -WORLD.height / 2);
  g.drawImage(paintStaticLayer(track), 0, 0);
  for (const box of state.boxes) if (box.active) drawBox(g, box, time);
  for (const kart of state.karts) drawKart(g, kart, time);
  g.restore();
  const shade = g.createLinearGradient(0, 0, w * 0.72, 0);
  shade.addColorStop(0, 'rgba(10,14,28,0.92)');
  shade.addColorStop(0.75, 'rgba(10,14,28,0.55)');
  shade.addColorStop(1, 'rgba(10,14,28,0)');
  g.fillStyle = shade; g.fillRect(0, 0, w, h);
  text(g, 'SUNSET', 56, 84, 74, '#ffcf3f');
  text(g, 'SLIPSTREAM GP', 56, 152, 62, '#ffffff');
  text(g, '8 karts - drift boosts - sneaky items - one trophy', 58, 204, 19, '#b9e6ff', 'left', 'Arial');
  // Track cards.
  ui.tracks.forEach((def, i) => {
    const x = 56 + i * 252, y = 238, cw = 236, ch = 150;
    const selected = ui.trackIndex === i;
    panel(g, x, y, cw, ch, selected ? 'rgba(255,207,63,0.20)' : 'rgba(16,20,32,0.78)');
    if (selected) { g.strokeStyle = '#ffcf3f'; g.lineWidth = 4; rr(g, x, y, cw, ch, 16); g.stroke(); }
    const mini = ui.tracksBuilt[i];
    g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.lineJoin = 'round';
    g.beginPath();
    mini.samples.forEach((s, j) => {
      const px = x + 18 + (s.x / WORLD.width) * (cw - 36);
      const py = y + 14 + (s.y / WORLD.height) * 84;
      if (j === 0) g.moveTo(px, py); else g.lineTo(px, py);
    });
    g.closePath(); g.stroke();
    text(g, def.name, x + 18, y + 116, 21, selected ? '#ffcf3f' : '#ffffff');
    text(g, def.sub, x + 18, y + 138, 14, '#b9c4d8', 'left', 'Arial');
    ui.buttons.push({ id: `track${i}`, x, y, w: cw, h: ch });
  });
  // Laps selector.
  text(g, 'LAPS', 56, 428, 19, '#b9c4d8');
  [1, 3, 5].forEach((laps, i) => {
    const x = 140 + i * 76;
    const selected = ui.laps === laps;
    g.fillStyle = selected ? '#ffcf3f' : 'rgba(16,20,32,0.72)';
    rr(g, x, 406, 64, 44, 12); g.fill();
    text(g, `${laps}`, x + 32, 429, 22, selected ? '#3a2600' : '#ffffff', 'center');
    ui.buttons.push({ id: `laps${laps}`, x, y: 406, w: 64, h: 44 });
  });
  button(g, ui, 'start', 56, 472, 300, 68, 'START RACE', { primary: true, size: 28 });
  button(g, ui, 'help', 372, 472, 150, 68, 'HOW TO PLAY', { size: 17 });
  panel(g, 56, 562, 466, 128, 'rgba(10,16,28,0.66)');
  const lines = [
    'Drive: WASD / arrows    Drift: SHIFT or SPACE (release = boost)',
    'Item: E or click    Pause: P    Mute: M    Restart: R',
    'Grab ? boxes, ride boost pads, try the dirt shortcut!',
  ];
  lines.forEach((line, i) => text(g, line, 76, 592 + i * 34, 16.5, '#e8f2ff', 'left', 'Arial'));
  text(g, `Best lap: ${ui.bestLap === Infinity ? '--:--.---' : formatTime(ui.bestLap)}`, w - 30, h - 28, 17, '#ffffff', 'right');
}

function drawResults(g, state, ui, w, h) {
  const sorted = updatePlaces(state);
  const player = playerKart(state);
  g.fillStyle = 'rgba(8,12,22,0.45)'; g.fillRect(0, 0, w, h);
  const pw = 520, ph = 560, x = w / 2 - pw / 2, y = h / 2 - ph / 2;
  panel(g, x, y, pw, ph, 'rgba(13,18,32,0.94)');
  const headline = player.place === 1 ? 'YOU WIN!' : `${ordinal(player.place).toUpperCase()} PLACE`;
  text(g, headline, w / 2, y + 52, 52, player.place === 1 ? '#ffcf3f' : '#ffffff', 'center');
  text(g, `${state.track.name} - ${state.lapsTotal} laps - ${formatTime(player.finishTime)}`, w / 2, y + 96, 18, '#b9c4d8', 'center', 'Arial');
  sorted.forEach((kart, i) => {
    const ry = y + 138 + i * 40;
    if (kart.isPlayer) { g.fillStyle = 'rgba(255,207,63,0.20)'; rr(g, x + 22, ry - 17, pw - 44, 36, 10); g.fill(); }
    text(g, ordinal(i + 1), x + 70, ry, 20, i === 0 ? '#ffcf3f' : '#b9c4d8', 'center');
    g.fillStyle = kart.color; rr(g, x + 104, ry - 11, 34, 22, 6); g.fill();
    text(g, kart.name, x + 152, ry, 20, kart.isPlayer ? '#ffcf3f' : '#ffffff');
    const detail = kart.finished ? formatTime(kart.finishTime) : `lap ${Math.min(kart.lap, state.lapsTotal)}/${state.lapsTotal}`;
    text(g, detail, x + pw - 40, ry, 18, '#b9c4d8', 'right', 'Arial');
  });
  text(g, `Your best lap ${player.bestLap === Infinity ? '--:--.---' : formatTime(player.bestLap)}`, w / 2, y + ph - 92, 18, '#7ce7ff', 'center');
  button(g, ui, 'again', x + 42, y + ph - 72, 200, 52, 'RACE AGAIN', { primary: true, size: 19 });
  button(g, ui, 'menu', x + pw - 242, y + ph - 72, 200, 52, 'MAIN MENU', { size: 19 });
}

function drawOverlay(g, ui, w, h, title, lines) {
  g.fillStyle = 'rgba(8,12,22,0.62)'; g.fillRect(0, 0, w, h);
  const pw = 600, ph = 120 + lines.length * 38 + 84;
  const x = w / 2 - pw / 2, y = h / 2 - ph / 2;
  panel(g, x, y, pw, ph, 'rgba(13,18,32,0.95)');
  text(g, title, w / 2, y + 54, 42, '#ffcf3f', 'center');
  lines.forEach((line, i) => text(g, line, x + 48, y + 116 + i * 38, 19, '#e8f2ff', 'left', 'Arial'));
  button(g, ui, 'resume', w / 2 - 190, y + ph - 72, 180, 52, 'RESUME', { primary: true, size: 19 });
  button(g, ui, 'menu', w / 2 + 10, y + ph - 72, 180, 52, 'MAIN MENU', { size: 19 });
}

export function createRenderer(canvas) {
  const g = canvas.getContext('2d');
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
  }
  window.addEventListener('resize', resize);
  resize();
  return {
    draw(state, screen, ui, time) {
      const w = canvas.width, h = canvas.height;
      ui.buttons.length = 0;
      // Design space is 1280x720, letterboxed; main maps mouse coordinates the same way.
      g.fillStyle = '#0c1424'; g.fillRect(0, 0, w, h);
      const s = Math.min(w / 1280, h / 720);
      g.save();
      g.translate((w - 1280 * s) / 2, (h - 720 * s) / 2);
      g.scale(s, s);
      const W = 1280, H = 720;
      if (screen === SCREEN.MENU) {
        drawMenu(g, state, ui, W, H, time);
      } else {
        drawWorld(g, state, W, H, time);
        drawHud(g, state, ui, W, H);
        if (screen === SCREEN.RESULTS) drawResults(g, state, ui, W, H);
        else if (screen === SCREEN.PAUSED) {
          drawOverlay(g, ui, W, H, 'PAUSED', ['Take a breath. The rivals are frozen too.', 'P or ESC to resume, R to restart the race.']);
        } else if (screen === SCREEN.HELP) {
          drawOverlay(g, ui, W, H, 'HOW TO PLAY', [
            'Drive with WASD or the arrow keys. Hold the mouse',
            'on the track to steer toward it instead.',
            'Hold SHIFT or SPACE while turning to drift; release',
            'when the sparks turn blue or orange for a boost.',
            'Drive through ? boxes, then press E or click to use',
            'turbos, banana peels, oil, shields and comets.',
            'Boost pads are fast. The dirt cut is shorter but slow.',
            'Finish all laps first. P pause, M mute, R restart.',
          ]);
        }
      }
      g.restore();
    },
  };
}
