// audio.js — procedural WebAudio only: kick thump, referee whistle, crowd
// cheer on a goal. No audio files, no network. Silent until the first user
// gesture (headless capture never touches it).
let ctx = null;
let cheerNodes = [];

export function ensureAudio() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  } catch { return null; }
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
  g.gain.setValueAtTime(gain, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  o.connect(g).connect(ctx.destination);
  o.start(); o.stop(ctx.currentTime + dur);
}

export function playKick(power = 0.5) {
  tone(160, 0.09, 'sine', 0.10 + power * 0.12, 55);
}

export function playWhistle(long = false) {
  tone(2350, long ? 0.7 : 0.18, 'square', 0.05);
  setTimeout(() => tone(2350, long ? 0.7 : 0.18, 'square', 0.05), long ? 0 : 220);
}

export function playCheer() {
  if (!ctx) return;
  try {
    const dur = 1.6;
    const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const env = Math.min(1, i / (ctx.sampleRate * 0.15)) * (1 - i / data.length);
      data[i] = (Math.random() * 2 - 1) * env * 0.25;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.6;
    const g = ctx.createGain();
    g.gain.value = 0.5;
    src.connect(bp).connect(g).connect(ctx.destination);
    src.start();
    cheerNodes.push(src);
  } catch { /* audio is decoration; never break the game */ }
}
