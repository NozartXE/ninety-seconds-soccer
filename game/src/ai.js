// ai.js — zone AI. The one rule that keeps a 5v5 still reading as a MATCH:
// the nearest player presses the ball; everyone else holds their zone and
// supports the play. No chasing pack, no scrum.
import { PITCH, GOAL, SPEED, AI } from './config.js';

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function anchorFor(state, p) {
  // Zone anchor: home position shifted toward the ball's channel so the
  // shape breathes with play instead of standing on painted spots.
  const b = state.ball;
  const shiftX = (b.x - (PITCH.x + PITCH.w / 2)) * 0.18;
  const shiftY = (b.y - (PITCH.y + PITCH.h / 2)) * 0.22;
  // The keeper holds near the centre of his goal and leans only a quarter
  // of the way toward the ball: a shot aimed at the corner beats him, a
  // shot aimed at him is saved. He never tracks the ball's exact line.
  if (p.role === 'GK') return { x: p.homeX, y: (PITCH.y + PITCH.h / 2) + (b.y - (PITCH.y + PITCH.h / 2)) * 0.25 };
  return { x: clamp(p.homeX + shiftX, PITCH.x + 20, PITCH.x + PITCH.w - 20),
    y: clamp(p.homeY + shiftY, PITCH.y + 20, PITCH.y + PITCH.h - 20) };
}

function nearestOppTo(state, x, y, team) {
  let best = null, bd = Infinity;
  for (const o of state.players) {
    if (o.team === team) continue;
    const d = Math.hypot(o.x - x, o.y - y);
    if (d < bd) { bd = d; best = o; }
  }
  return { p: best, d: bd };
}

function nearestMateToBall(state, team) {
  let best = null, bd = Infinity;
  for (const p of state.players) {
    if (p.team !== team) continue;
    const d = Math.hypot(p.x - state.ball.x, p.y - state.ball.y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

function steerTo(p, tx, ty, sprint = false) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) return { move: { x: 0, y: 0 }, sprint: false };
  return { move: { x: dx / d, y: dy / d }, sprint };
}

export function aiMove(state, p) {
  const ball = state.ball;
  const carrier = ball.owner;
  const myBall = carrier && carrier.team === p.team;
  const theirBall = carrier && carrier.team !== p.team;
  const attackDir = p.team === 'amber' ? 1 : -1;
  const goalX = p.team === 'amber' ? PITCH.x + PITCH.w : PITCH.x;
  const goalY = PITCH.y + PITCH.h / 2;

  // --- I have the ball: shape a move, don't just chase the goal.
  if (carrier === p) {
    // The keeper never dribbles: he distributes at once.
    if (p.role === 'GK') return { move: { x: 0, y: 0 }, sprint: false, pass: true };
    const press = nearestOppTo(state, p.x, p.y, p.team);
    const distGoal = Math.hypot(goalX - p.x, goalY - p.y);
    const angle = Math.abs(Math.atan2(goalY - p.y, goalX - p.x) - p.face);
    if (distGoal < AI.shootRange && angle < 1.2) {
      return { move: { x: 0, y: 0 }, sprint: false, shoot: 0.55 + Math.min(0.45, (AI.shootRange - distGoal) / AI.shootRange) };
    }
    if (press.d < AI.passUnderPressure) {
      // Take-on: one man pressing and space around him — beat him with a
      // sprinting dodge instead of giving the ball away. Two men close, pass.
      const crowded = state.players.filter(o => o.team !== p.team &&
        Math.hypot(o.x - p.x, o.y - p.y) < 85).length;
      if (crowded <= 1) {
        const dodgeY = clamp(p.y + (press.p.y > p.y ? -95 : 95), PITCH.y + 30, PITCH.y + PITCH.h - 30);
        return steerTo(p, goalX, dodgeY, true);
      }
      return { move: { x: 0, y: 0 }, sprint: false, pass: true };
    }
    // Dribble at the goal, bending toward the open channel.
    const openY = goalY + (p.y > goalY ? -70 : 70) * 0.4;
    return steerTo(p, goalX, openY, distGoal > 220);
  }

  // --- My team has the ball: support ahead of it, in lanes, not on top of it.
  if (myBall) {
    if (p.role === 'GK') {
      const a = anchorFor(state, p);
      return steerTo(p, a.x, a.y);
    }
    const ahead = carrier.x + attackDir * PITCH.w * AI.supportAhead;
    const laneY = p.role === 'FWD'
      ? clamp(carrier.y + (p.homeY - carrier.y) * 0.5, PITCH.y + 40, PITCH.y + PITCH.h - 40)
      : p.homeY + (ball.y - (PITCH.y + PITCH.h / 2)) * 0.25;
    const tx = p.role === 'FWD' ? clamp(ahead, PITCH.x + 60, PITCH.x + PITCH.w - 60) : carrier.x + attackDir * 90;
    const ty = clamp(laneY, PITCH.y + 30, PITCH.y + PITCH.h - 30);
    // Keep a passing lane open: never stand within 40px of the carrier.
    if (Math.hypot(p.x - carrier.x, p.y - carrier.y) < 42 && p.role !== 'FWD') {
      return steerTo(p, p.x + (p.x < carrier.x ? -50 : 50), p.y + 40);
    }
    return steerTo(p, tx, ty);
  }

  // --- They have the ball (or it is loose): nearest presses, rest hold shape.
  const presser = nearestMateToBall(state, p.team);
  if (p.role === 'GK') {
    const a = anchorFor(state, p);
    return steerTo(p, a.x, a.y);
  }
  if (presser === p) {
    // Press the carrier; tackle when close and the ball is there to win.
    const d = Math.hypot(carrier ? carrier.x - p.x : ball.x - p.x, carrier ? carrier.y - p.y : ball.y - p.y);
    const tx = carrier ? carrier.x : ball.x;
    const ty = carrier ? carrier.y : ball.y;
    const out = steerTo(p, tx, ty, d > 90);
    if (carrier && d < 44) out.tackle = true;
    return out;
  }
  // Cover: hold zone on the goal side of the ball.
  const a = anchorFor(state, p);
  return steerTo(p, a.x, a.y);
}