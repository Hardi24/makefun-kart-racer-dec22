// Keyboard + mouse + touch input. Held keys become a steering/throttle snapshot each
// frame; one-shot actions (start, item, pause, mute) queue up for the main loop.
export function createInput(canvas) {
  const held = new Set();
  const actions = [];
  const touch = { steer: 0, throttle: 0, brake: false, drift: false, active: false };

  const ACTION_KEYS = {
    Enter: 'confirm', Space: 'confirm', KeyE: 'item', KeyX: 'item',
    KeyP: 'pause', Escape: 'pause', KeyM: 'mute', KeyR: 'restart',
  };

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') held.add('Drift');
    const action = ACTION_KEYS[e.code];
    // Space is drift while racing and confirm on menus; the main loop decides by screen.
    if (action) actions.push(action);
  });
  window.addEventListener('keyup', (e) => {
    held.delete(e.code);
    if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') held.delete('Drift');
  });
  window.addEventListener('blur', () => held.clear());

  // Mouse: click = confirm / use item; holding the left or right half steers.
  let mouseSteer = 0;
  canvas.addEventListener('pointerdown', (e) => {
    actions.push('confirm');
    const rect = canvas.getBoundingClientRect();
    mouseSteer = (e.clientX - rect.left) < rect.width / 2 ? -1 : 1;
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointerup', () => { mouseSteer = 0; });
  canvas.addEventListener('pointercancel', () => { mouseSteer = 0; });

  // Touch buttons are drawn by the renderer; here we just track zones on the canvas.
  canvas.addEventListener('touchstart', (e) => {
    touch.active = true;
    updateTouch(e);
    e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => { updateTouch(e); e.preventDefault(); }, { passive: false });
  canvas.addEventListener('touchend', (e) => {
    if (e.touches.length === 0) { touch.steer = 0; touch.throttle = 0; touch.brake = false; }
    e.preventDefault();
  }, { passive: false });

  function updateTouch(e) {
    const rect = canvas.getBoundingClientRect();
    touch.steer = 0; touch.throttle = 0; touch.brake = false; touch.drift = false;
    for (const t of e.touches) {
      const x = (t.clientX - rect.left) / rect.width;
      const y = (t.clientY - rect.top) / rect.height;
      if (y > 0.62 && x < 0.2) touch.steer = -1;
      else if (y > 0.62 && x < 0.4) touch.steer = 1;
      else if (y > 0.62 && x > 0.82) touch.throttle = 1;
      else if (y > 0.62 && x > 0.64) touch.brake = true;
      else if (y < 0.3 && x > 0.8) actions.push('item');
    }
  }

  return {
    snapshot() {
      const left = held.has('ArrowLeft') || held.has('KeyA');
      const right = held.has('ArrowRight') || held.has('KeyD');
      const up = held.has('ArrowUp') || held.has('KeyW');
      const down = held.has('ArrowDown') || held.has('KeyS');
      return {
        steer: (right ? 1 : 0) - (left ? 1 : 0) + (touch.steer || mouseSteer),
        throttle: up || touch.throttle ? 1 : 0,
        brake: down || touch.brake,
        drift: held.has('Drift'),
      };
    },
    takeActions() { return actions.splice(0, actions.length); },
    get touchActive() { return touch.active; },
  };
}
