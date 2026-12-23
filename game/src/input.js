// Keyboard and mouse input: held keys for driving, queued actions for menus, pointer in
// 1280x720 design coordinates for buttons and hold-to-steer driving.
export const ACTION = { CONFIRM: 1, PAUSE: 2, MUTE: 4, RESTART: 8, HELP: 16, USE_ITEM: 32 };

export function createInput(canvas, toDesign) {
  const keys = new Set();
  const clicks = [];
  let actions = 0;
  const mouse = { x: -100, y: -100, down: false };
  const DRIVING = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
  window.addEventListener('keydown', (e) => {
    if (DRIVING.includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Enter' || e.code === 'Space') actions |= ACTION.CONFIRM;
    if (e.code === 'KeyP' || e.code === 'Escape') actions |= ACTION.PAUSE;
    if (e.code === 'KeyM') actions |= ACTION.MUTE;
    if (e.code === 'KeyR') actions |= ACTION.RESTART;
    if (e.code === 'KeyH') actions |= ACTION.HELP;
    if (e.code === 'KeyE' || e.code === 'ControlLeft' || e.code === 'ControlRight') actions |= ACTION.USE_ITEM;
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); mouse.down = false; });
  canvas.addEventListener('pointermove', (e) => {
    const p = toDesign(e.clientX, e.clientY);
    mouse.x = p.x; mouse.y = p.y;
  });
  canvas.addEventListener('pointerdown', (e) => {
    const p = toDesign(e.clientX, e.clientY);
    mouse.x = p.x; mouse.y = p.y; mouse.down = true;
    clicks.push({ x: p.x, y: p.y });
  });
  window.addEventListener('pointerup', () => { mouse.down = false; });
  return {
    mouse,
    takeActions() { const a = actions; actions = 0; return a; },
    takeClicks() { return clicks.splice(0, clicks.length); },
    driving() {
      const left = keys.has('ArrowLeft') || keys.has('KeyA');
      const right = keys.has('ArrowRight') || keys.has('KeyD');
      return {
        steer: (right ? 1 : 0) - (left ? 1 : 0),
        throttle: keys.has('ArrowUp') || keys.has('KeyW'),
        brake: keys.has('ArrowDown') || keys.has('KeyS'),
        drift: keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Space'),
        useItem: false,
      };
    },
  };
}
