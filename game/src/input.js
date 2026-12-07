// Keyboard and mouse state for Lantern League. main.js reads intentions, never raw events.

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const input = {
    held, pressed,
    mouseX: 900, mouseY: 360, mouseDown: false, mouseClicked: false,
    axis() {
      let x = 0, y = 0;
      if (held.has('a') || held.has('arrowleft')) x -= 1;
      if (held.has('d') || held.has('arrowright')) x += 1;
      if (held.has('w') || held.has('arrowup')) y -= 1;
      if (held.has('s') || held.has('arrowdown')) y += 1;
      const len = Math.hypot(x, y);
      return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
    },
    sprinting() { return held.has('shift'); },
    chargingShot() { return held.has('k') || held.has('x'); },
    consume(key) {
      if (!pressed.has(key)) return false;
      pressed.delete(key);
      return true;
    },
    endFrame() { pressed.clear(); input.mouseClicked = false; },
  };

  addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) event.preventDefault();
    if (!held.has(key)) pressed.add(key === ' ' ? 'space' : key);
    held.add(key === ' ' ? 'space' : key);
  });
  addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    held.delete(key === ' ' ? 'space' : key);
  });
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = (event.clientX - rect.left) / rect.width * canvas.width;
    input.mouseY = (event.clientY - rect.top) / rect.height * canvas.height;
  });
  canvas.addEventListener('pointerdown', () => { input.mouseDown = true; input.mouseClicked = true; });
  addEventListener('pointerup', () => { input.mouseDown = false; });
  return input;
}
