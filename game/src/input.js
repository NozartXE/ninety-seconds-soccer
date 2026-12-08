// Input state: a plain object the game loop reads. Key/mouse listeners live
// in main.js; this file only holds state + the derived move vector, so the
// sim can be driven by scripted (autopilot) input with the same shape.
export function createInput() {
  return {
    up: false, down: false, left: false, right: false,
    sprint: false, pass: false, tackle: false,
    shootHeld: false, shootPower: 0, shootX: 0, shootY: 0,
    mouseX: 0, mouseY: 0,
    // edge-triggered queues, consumed once per step by world.js
    passPressed: false, tacklePressed: false, shootReleased: false,
  };
}

// Scripted input for the shot autopilot: same shape, filled by shots.js.
export function scriptedInput(over = {}) {
  const base = createInput();
  Object.assign(base, over);
  return base;
}

export function moveVector(input) {
  const x = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const y = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const len = Math.hypot(x, y);
  if (len === 0) return { x: 0, y: 0 };
  return { x: x / len, y: y / len };
}
