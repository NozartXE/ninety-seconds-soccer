// main.js — boot + game loop. Live play runs a fixed-step sim (60 Hz) under
// requestAnimationFrame; ?shot=<name> stages one locked shot and renders a
// single frozen frame (the same code path the screenshots are taken from).
import { W, H } from './config.js';
import { createInput } from './input.js';
import { createWorld, stepWorld, displayClock, DT } from './world.js';
import { stageShot } from './shots.js';
import { drawGame } from './render.js';
import { ensureAudio, playKick, playWhistle, playCheer } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W;
canvas.height = H;

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = parseInt(params.get('seed') || '7', 10) || 7;

if (shotName) {
  // Staged shot: one deterministic frame, no loop, no audio.
  const state = stageShot(shotName, seed);
  drawGame(ctx, state, createInput());
  document.title = 'NINETY SECONDS — shot ' + shotName;
  window.__state = state;
} else {
  live();
}

function live() {
  let state = createWorld(seed);
  const input = createInput();
  let paused = false;
  let last = performance.now();
  let acc = 0;
  let lastPhase = state.phase;
  let lastScore = state.score.amber + state.score.teal;
  let holdTime = 0;

  const keymap = {
    KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
    ShiftLeft: 'sprint', ShiftRight: 'sprint',
  };
  window.addEventListener('keydown', (e) => {
    ensureAudio();
    if (keymap[e.code] != null) { input[keymap[e.code]] = true; e.preventDefault(); }
    if (e.code === 'Space' && !e.repeat) { input.pass = true; input.passPressed = true; e.preventDefault(); }
    if (e.code === 'KeyE' && !e.repeat) { input.tackle = true; input.tacklePressed = true; }
    if (e.code === 'KeyP' && !e.repeat) paused = !paused;
    if (e.code === 'KeyR' && !e.repeat) { state = createWorld(seed); lastPhase = state.phase; lastScore = 0; }
  });
  window.addEventListener('keyup', (e) => {
    if (keymap[e.code] != null) input[keymap[e.code]] = false;
    if (e.code === 'Space') input.pass = false;
    if (e.code === 'KeyE') input.tackle = false;
  });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - r.left) * (W / r.width);
    input.mouseY = (e.clientY - r.top) * (H / r.height);
  });
  canvas.addEventListener('mousedown', (e) => {
    ensureAudio();
    if (e.button !== 0) return;
    input.shootHeld = true;
    holdTime = 0;
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button !== 0 || !input.shootHeld) return;
    input.shootHeld = false;
    if (state.ball.owner === state.players[state.controlled]) {
      input.shootPower = Math.max(0.25, Math.min(1, holdTime / 0.6));
      input.shootReleased = true;
      playKick(input.shootPower);
    }
  });

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!paused) {
      if (input.shootHeld) {
        holdTime += elapsed;
        input.shootPower = Math.max(0.25, Math.min(1, holdTime / 0.6));
      }
      acc += elapsed;
      while (acc >= DT) { stepWorld(state, input, DT); acc -= DT; }
      // Sound on phase/score changes only.
      const total = state.score.amber + state.score.teal;
      if (total > lastScore) { playCheer(); playWhistle(true); lastScore = total; }
      if (state.phase !== lastPhase) {
        if (state.phase === 'fulltime') playWhistle(true);
        lastPhase = state.phase;
      }
    }
    drawGame(ctx, state, input);
    void displayClock;
  }
  requestAnimationFrame(frame);
  document.title = 'NINETY SECONDS — 5v5 Arcade Soccer';
}
