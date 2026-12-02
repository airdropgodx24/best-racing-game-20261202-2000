// Dune Circuit GP — keyboard and mouse input. Keys are tracked as a set of
// named actions; pressed() is edge-detected (true only on the frame the key
// goes down), and the last click position is kept for title-screen buttons.

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'handbrake',
  KeyR: 'restart',
  Enter: 'confirm',
};

export function createInput(canvas) {
  const keys = new Set();
  const fresh = new Set(); // pressed since last poll()
  let click = null;

  window.addEventListener('keydown', (e) => {
    const name = KEYMAP[e.code];
    if (!name) return;
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (!keys.has(name)) fresh.add(name);
    keys.add(name);
  });
  window.addEventListener('keyup', (e) => {
    const name = KEYMAP[e.code];
    if (name) keys.delete(name);
  });
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    click = {
      x: (e.clientX - r.left) * (canvas.width / r.width),
      y: (e.clientY - r.top) * (canvas.height / r.height),
    };
  });

  return {
    keys,
    pressed(name) { return fresh.has(name); },
    // Call once per frame after reading pressed()/click.
    poll() { fresh.clear(); click = null; },
    get click() { return click; },
    drive() {
      return {
        throttle: keys.has('up'),
        brake: keys.has('down'),
        steer: (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0),
        handbrake: keys.has('handbrake'),
      };
    },
  };
}
