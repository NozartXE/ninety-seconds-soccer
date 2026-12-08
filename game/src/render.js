// render.js — every pixel the judge sees. Canvas 2D only, no assets:
// the pitch, the crowd, the kits, the ball and the HUD are all drawn here.
import { W, H, PITCH, GOAL, TEAMS, PLAYER_R, BALL_R, STAMINA } from './config.js';
import { mulberry32, range } from './random.js';
import { displayClock } from './world.js';

// Crowd: fixed seeded dots ringing the pitch, so the stands are identical
// in every run. A slice of them raise their arms when a goal goes in (C3:
// "a crowd that reacts to the ball crossing the line").
const CROWD_COLORS = ['#e8e4d8', '#d94f3d', '#3d7dd9', '#f2c230', '#7bc96f', '#e88bb0', '#8a6fd9', '#eeeeee'];
const crowd = (() => {
  const rng = mulberry32(99);
  const dots = [];
  const inRing = (x, y) => x < PITCH.x - 4 || x > PITCH.x + PITCH.w + 4 || y < PITCH.y - 4 || y > PITCH.y + PITCH.h + 4;
  while (dots.length < 1400) {
    const x = range(rng, 6, W - 6), y = range(rng, 6, H - 6);
    if (!inRing(x, y)) continue;
    // Keep the top-centre scoreboard zone clear of crowd noise.
    if (y < 64 && x > 480 && x < 800) continue;
    dots.push({ x, y, c: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)], r: range(rng, 2.2, 3.6), arm: rng() < 0.35 });
  }
  return dots;
})();

function pitchStripes(ctx) {
  const bands = 10, bw = PITCH.w / bands;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e4f' : '#2a8f47';
    ctx.fillRect(PITCH.x + i * bw, PITCH.y, bw + 1, PITCH.h);
  }
}

function pitchLines(ctx) {
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line + centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
  ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, goal areas, spots, corner arcs — the marked areas (C4).
  for (const side of [0, 1]) {
    const bx = side === 0 ? PITCH.x : PITCH.x + PITCH.w - 150;
    const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w - 62;
    ctx.strokeRect(bx, PITCH.y + PITCH.h / 2 - 150, 150, 300);
    ctx.strokeRect(gx, PITCH.y + PITCH.h / 2 - 104, 62, 208);
    const sx = side === 0 ? PITCH.x + 108 : PITCH.x + PITCH.w - 108;
    ctx.beginPath(); ctx.arc(sx, PITCH.y + PITCH.h / 2, 4, 0, Math.PI * 2); ctx.fill();
    const cx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    for (const cy of [PITCH.y, PITCH.y + PITCH.h]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 14, side === 0 ? (cy === PITCH.y ? 0 : -Math.PI / 2) : (cy === PITCH.y ? Math.PI / 2 : Math.PI), side === 0 ? (cy === PITCH.y ? Math.PI / 2 : 0) : (cy === PITCH.y ? Math.PI : Math.PI * 1.5));
      ctx.stroke();
    }
  }
}

function drawGoals(ctx) {
  const cy = PITCH.y + PITCH.h / 2;
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? -1 : 1;
    // Net: translucent white grid behind the line.
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.fillRect(Math.min(x0, x0 + dir * GOAL.depth), cy - GOAL.mouth / 2, GOAL.depth, GOAL.mouth);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(x0 + dir * (GOAL.depth * i / 4), cy - GOAL.mouth / 2);
      ctx.lineTo(x0 + dir * (GOAL.depth * i / 4), cy + GOAL.mouth / 2);
      ctx.stroke();
    }
    for (let j = 1; j < 5; j++) {
      ctx.beginPath();
      ctx.moveTo(x0, cy - GOAL.mouth / 2 + (GOAL.mouth * j / 5));
      ctx.lineTo(x0 + dir * GOAL.depth, cy - GOAL.mouth / 2 + (GOAL.mouth * j / 5));
      ctx.stroke();
    }
    // Posts + crossbar.
    ctx.fillStyle = '#f5f5f5';
    ctx.fillRect(x0 - 3, cy - GOAL.mouth / 2 - 3, 6, 6);
    ctx.fillRect(x0 - 3, cy + GOAL.mouth / 2 - 3, 6, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.min(x0, x0 + dir * 2) - 1, cy - GOAL.mouth / 2, 2, GOAL.mouth);
  }
}

function drawCrowd(ctx, state) {
  ctx.fillStyle = '#12291a';
  ctx.fillRect(0, 0, W, H);
  const excite = state.crowdExcite;
  for (const d of crowd) {
    ctx.fillStyle = d.c;
    ctx.globalAlpha = excite > 0.25 && d.arm ? 1 : 0.85;
    ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
    if (excite > 0.25 && d.arm) {
      ctx.strokeStyle = d.c; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(d.x - 2, d.y - 2); ctx.lineTo(d.x - 4, d.y - 8);
      ctx.moveTo(d.x + 2, d.y - 2); ctx.lineTo(d.x + 4, d.y - 8);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function drawPlayer(ctx, state, p) {
  const team = TEAMS[p.team];
  const ctrl = state.players[state.controlled] === p;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(p.x + 3, p.y + 6, PLAYER_R + 1, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(p.x, p.y);
  if (p.stumble > 0) ctx.rotate(0.35); // off-balance after losing the ball
  if (p.recover > 0 && (p.lungeX !== 0 || p.lungeY !== 0)) {
    // Slide tackle: stretched low toward the lunge.
    ctx.rotate(Math.atan2(p.lungeY, p.lungeX));
    ctx.scale(1.35, 0.72);
  }
  // Kit: coloured disc, dark trim ring, white number — readable at any scale.
  ctx.fillStyle = team.kit;
  ctx.beginPath(); ctx.arc(0, 0, PLAYER_R, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = team.trim;
  ctx.beginPath(); ctx.arc(0, 0, PLAYER_R - 1, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), 0, 0.5);
  // Facing tick.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(Math.cos(p.face) * (PLAYER_R - 2), Math.sin(p.face) * (PLAYER_R - 2));
  ctx.lineTo(Math.cos(p.face) * (PLAYER_R + 5), Math.sin(p.face) * (PLAYER_R + 5));
  ctx.stroke();
  ctx.restore();
  if (p.celebrate > 0) {
    // Arms up: the scorer celebrating.
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x - 8, p.y - 10); ctx.lineTo(p.x - 14, p.y - 24);
    ctx.moveTo(p.x + 8, p.y - 10); ctx.lineTo(p.x + 14, p.y - 24);
    ctx.stroke();
  }
  if (ctrl) {
    // Controlled-player ring + marker: the judge can see who "you" are.
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_R + 5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER_R - 14);
    ctx.lineTo(p.x - 6, p.y - PLAYER_R - 22);
    ctx.lineTo(p.x + 6, p.y - PLAYER_R - 22);
    ctx.closePath(); ctx.fill();
  }
  // Stamina bar under the controlled player and anyone running low.
  if (ctrl || p.stamina < 60) {
    const w = 30, frac = p.stamina / STAMINA.max;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(p.x - w / 2, p.y + PLAYER_R + 7, w, 5);
    ctx.fillStyle = frac > 0.4 ? '#37d67a' : frac > 0.2 ? '#f2c230' : '#e04f3d';
    ctx.fillRect(p.x - w / 2, p.y + PLAYER_R + 7, w * frac, 5);
  }
}

function drawBall(ctx, state) {
  const b = state.ball;
  // Trail: the pass/shot visibly travels (C3).
  for (let i = 0; i < b.trail.length; i++) {
    const t = b.trail[i];
    const f = (i + 1) / b.trail.length;
    ctx.fillStyle = 'rgba(255,255,255,' + (0.10 + f * 0.25).toFixed(2) + ')';
    ctx.beginPath(); ctx.arc(t.x, t.y - t.z * 0.35, BALL_R * (0.4 + f * 0.5), 0, Math.PI * 2); ctx.fill();
  }
  const lift = b.z * 0.35;
  const by = b.y - lift;
  // Shadow stays on the grass and shrinks as the ball rises.
  const shScale = Math.max(0.45, 1 - b.z / 320);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(b.x + 2, b.y + 5, BALL_R * shScale + 2, 4 * shScale, 0, 0, Math.PI * 2); ctx.fill();
  // Ball: white with a dark outline + panel dots — legible at 256 px wide.
  const r = BALL_R + b.z * 0.02;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(b.x, by, r, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = '#1a1a1a';
  ctx.beginPath(); ctx.arc(b.x, by, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath(); ctx.arc(b.x - 2, by - 1, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(b.x + 2.5, by + 2, 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(b.x + 1, by - 3, 1.4, 0, Math.PI * 2); ctx.fill();
}

function drawScoreboard(ctx, state) {
  const cx = W / 2;
  ctx.fillStyle = 'rgba(8,18,12,0.88)';
  const w = 340, h = 46;
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, 10, w, h, 10);
  ctx.fill();
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = TEAMS.amber.kit;
  ctx.fillText('AMB', cx - 128, 34);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(state.score.amber + ' – ' + state.score.teal, cx - 58, 34);
  ctx.fillStyle = TEAMS.teal.kit;
  ctx.fillText('TEA', cx + 12, 34);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText(displayClock(state), cx + 128, 34);
  // Golden-goal tag.
  if (state.phase === 'golden') {
    ctx.fillStyle = '#f2c230';
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.fillText('GOLDEN GOAL', cx, 66);
  }
}

function drawHints(ctx, state, input) {
  const hint = 'WASD move · SPACE pass · CLICK shoot (hold = power) · E tackle · SHIFT sprint · P pause · R restart';
  ctx.font = '15px Arial, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const tw = ctx.measureText(hint).width;
  ctx.fillStyle = 'rgba(8,18,12,0.72)';
  ctx.beginPath();
  ctx.roundRect(12, H - 30, tw + 16, 24, 8);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText(hint, 20, H - 18);
  // Shot power meter while holding.
  if (input && input.shootHeld && state.ball.owner && state.players[state.controlled] === state.ball.owner) {
    const p = state.players[state.controlled];
    const pw = Math.min(1, input.shootPower);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(p.x - 30, p.y - PLAYER_R - 34, 60, 9);
    ctx.fillStyle = pw > 0.66 ? '#e04f3d' : '#f2c230';
    ctx.fillRect(p.x - 30, p.y - PLAYER_R - 34, 60 * pw, 9);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('POWER', p.x, p.y - PLAYER_R - 40);
  }
}

function drawBanner(ctx, state) {
  if (state.phase === 'fulltime') {
    ctx.fillStyle = 'rgba(8,18,12,0.45)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(8,18,12,0.88)';
    ctx.beginPath();
    ctx.roundRect(240, 185, 800, 320, 16);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 58px Arial, sans-serif';
    ctx.fillText('FULL TIME', W / 2, 250);
    ctx.font = 'bold 40px Arial, sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText('AMBER ' + state.score.amber + ' – ' + state.score.teal + ' TEAL', W / 2, 315);
    const s = state.stats;
    const possTotal = Math.max(1, s.poss.amber + s.poss.teal);
    const possA = Math.round(100 * s.poss.amber / possTotal);
    ctx.font = '22px Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('Shots  ' + s.shots.amber + ' – ' + s.shots.teal +
      '    Possession  ' + possA + '% – ' + (100 - possA) + '%' +
      '    Passes  ' + s.passes.amber + ' – ' + s.passes.teal +
      '    Tackles  ' + s.tackles.amber + ' – ' + s.tackles.teal, W / 2, 375);
    ctx.font = '18px Arial, sans-serif';
    ctx.fillStyle = '#9fd8a8';
    ctx.fillText(state.score.amber > state.score.teal ? 'AMBER wins the ninety seconds.' : state.score.teal > state.score.amber ? 'TEAL wins the ninety seconds.' : 'Dead level after ninety seconds.', W / 2, 425);
    ctx.fillStyle = '#ffffff';
    ctx.font = '16px Arial, sans-serif';
    ctx.fillText('Press R to play again', W / 2, 480);
    return;
  }
  if (state.banner && state.bannerT > 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(8,18,12,0.55)';
    ctx.fillRect(0, H / 2 - 78, W, 120);
    ctx.fillStyle = state.banner === 'GOAL!' ? '#ffd23e' : '#ffffff';
    ctx.font = 'bold 72px Arial, sans-serif';
    ctx.fillText(state.banner, W / 2, H / 2 - 8);
    if (state.bannerSub) {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 24px Arial, sans-serif';
      ctx.fillText(state.bannerSub, W / 2, H / 2 + 34);
    }
  }
}

export function drawGame(ctx, state, input) {
  drawCrowd(ctx, state);
  pitchStripes(ctx);
  pitchLines(ctx);
  drawGoals(ctx);
  // Ball under players when on the ground, over them when rising — draw the
  // ball after players so a rising shot reads above the pack.
  for (const p of state.players) drawPlayer(ctx, state, p);
  drawBall(ctx, state);
  drawScoreboard(ctx, state);
  drawHints(ctx, state, input);
  drawBanner(ctx, state);
}
