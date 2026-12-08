// world.js — match state + fixed-step simulation. No DOM, no Math.random:
// every step is a pure function of (state, input, dt) plus the seeded RNG.
import { PITCH, GOAL, MATCH_SECONDS, GOLDEN_GOAL, TEAMS, FORMATION,
  PLAYER_R, BALL_R, SPEED, STAMINA, BALL, TACKLE, BANNER } from './config.js';
import { mulberry32 } from './random.js';
import { moveVector } from './input.js';
import { aiMove } from './ai.js';

export const DT = 1 / 60;

function formationPos(team, i) {
  const f = FORMATION[i];
  const fx = team === 'amber' ? f.x : 1 - f.x;
  return { x: PITCH.x + fx * PITCH.w, y: PITCH.y + f.y * PITCH.h };
}

export function createWorld(seed = 7) {
  const rng = mulberry32(seed);
  const players = [];
  for (const team of ['amber', 'teal']) {
    for (let i = 0; i < 5; i++) {
      const p = formationPos(team, i);
      players.push({
        id: team + '-' + i, team, role: FORMATION[i].role, num: i + 1,
        x: p.x, y: p.y, homeX: p.x, homeY: p.y,
        vx: 0, vy: 0, face: team === 'amber' ? 0 : Math.PI,
        stamina: STAMINA.max, stumble: 0, recover: 0, lungeX: 0, lungeY: 0,
        celebrate: 0, sprinting: false,
      });
    }
  }
  const state = {
    seed, rng,
    players,
    ball: { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2, z: 0,
      vx: 0, vy: 0, vz: 0, owner: null, trail: [] },
    score: { amber: 0, teal: 0 },
    clock: 0, // match seconds elapsed; display counts up 00:00 -> 90:00
    phase: 'play', // play | goal | fulltime
    banner: '', bannerT: 0, bannerSub: '',
    scorer: null, lastTouch: 'amber',
    stats: { shots: { amber: 0, teal: 0 }, poss: { amber: 0, teal: 0 },
      tackles: { amber: 0, teal: 0 }, passes: { amber: 0, teal: 0 } },
    controlled: 3, // amber MID at kick-off
    switchCooldown: 0,
    crowdExcite: 0,
    kickoffTeam: 'amber',
    kickoffGrace: 0, // no tackling for a beat after kick-off (no cheap goals)
    events: [],
  };
  resetKickoff(state, 'amber');
  return state;
}

export function resetKickoff(state, teamWithBall) {
  for (const p of state.players) {
    p.x = p.homeX; p.y = p.homeY; p.vx = 0; p.vy = 0;
    p.stumble = 0; p.recover = 0; p.celebrate = 0;
    p.face = p.team === 'amber' ? 0 : Math.PI;
  }
  const mid = state.players.find(p => p.team === teamWithBall && p.role === 'MID');
  const fwd = state.players.find(p => p.team === teamWithBall && p.role === 'FWD');
  state.ball.x = PITCH.x + PITCH.w / 2;
  state.ball.y = PITCH.y + PITCH.h / 2;
  state.ball.z = 0; state.ball.vx = 0; state.ball.vy = 0; state.ball.vz = 0;
  state.ball.owner = mid; state.ball.trail = [];
  // Kick-off shape: MID on the ball, FWD already making the forward run.
  if (fwd) { fwd.y = state.ball.y - 46; fwd.face = teamWithBall === 'amber' ? 0 : Math.PI; }
  state.kickoffTeam = teamWithBall;
  state.lastTouch = teamWithBall;
  state.kickoffGrace = 1.2;
}

export function displayClock(state) {
  const mins = state.clock; // state.clock stores match-minutes-as-seconds
  const m = String(Math.floor(mins / 60)).padStart(2, '0');
  const s = String(Math.floor(mins % 60)).padStart(2, '0');
  return m + ':' + s;
}

function goalLineY() { return { top: PITCH.y + PITCH.h / 2 - GOAL.mouth / 2, bot: PITCH.y + PITCH.h / 2 + GOAL.mouth / 2 }; }

export function nearestToBall(state, team) {
  let best = null, bd = Infinity;
  for (const p of state.players) {
    if (team && p.team !== team) continue;
    const d = Math.hypot(p.x - state.ball.x, p.y - state.ball.y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

function autoSwitch(state) {
  if (state.switchCooldown > 0) return;
  const best = nearestToBall(state, 'amber');
  if (best && state.players[state.controlled] !== best) {
    state.controlled = state.players.indexOf(best);
    state.switchCooldown = 0.35;
  }
}

function doPass(state, passer) {
  const mates = state.players.filter(p => p.team === passer.team && p !== passer);
  const opp = state.players.filter(p => p.team !== passer.team);
  let best = null, bestScore = -Infinity;
  const gx = passer.team === 'amber' ? PITCH.x + PITCH.w : PITCH.x;
  for (const m of mates) {
    const fwd = (m.x - passer.x) * (passer.team === 'amber' ? 1 : -1);
    let open = 0;
    for (const o of opp) open += Math.hypot(o.x - m.x, o.y - m.y);
    const score = fwd * 1.4 + open * 0.35 - Math.hypot(m.x - passer.x, m.y - passer.y) * 0.2;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  if (!best) return;
  const lead = 0.22;
  const tx = best.x + best.vx * lead, ty = best.y + best.vy * lead;
  const dx = tx - state.ball.x, dy = ty - state.ball.y;
  const d = Math.hypot(dx, dy) || 1;
  state.ball.owner = null;
  state.ball.vx = dx / d * BALL.passSpeed;
  state.ball.vy = dy / d * BALL.passSpeed;
  state.ball.vz = 0;
  state.stats.passes[passer.team]++;
  state.events.push({ t: state.clock, type: 'pass', team: passer.team });
  passer.face = Math.atan2(dy, dx);
}

function doShoot(state, shooter, power, aimX, aimY) {
  const gx = shooter.team === 'amber' ? PITCH.x + PITCH.w + 6 : PITCH.x - 6;
  const cy = PITCH.y + PITCH.h / 2;
  // Aim at the goal mouth, biased toward where the shooter clicked (capped
  // to the mouth so a wild click still threatens the goal, not the crowd).
  // The click's offset counts almost fully: corners are earned by aiming wide.
  const ty = aimY != null ? Math.max(cy - GOAL.mouth / 2 + 10, Math.min(cy + GOAL.mouth / 2 - 10, cy + (aimY - cy) * 0.85)) : cy;
  const tx = gx;
  const dx = tx - state.ball.x, dy = ty - state.ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const p = Math.max(0.25, Math.min(1, power));
  state.ball.owner = null;
  state.ball.vx = dx / d * (BALL.shotBase + BALL.shotPower * p);
  state.ball.vy = dy / d * (BALL.shotBase + BALL.shotPower * p);
  state.ball.vz = BALL.riseBase + BALL.risePower * p; // the shot RISES (C3)
  state.stats.shots[shooter.team]++;
  state.events.push({ t: state.clock, type: 'shot', team: shooter.team, power: p });
  shooter.face = Math.atan2(dy, dx);
}

function doTackle(state, tackler) {
  if (tackler.recover > 0 || tackler.stamina < STAMINA.tackleCost) return;
  if (state.kickoffGrace > 0) return; // kick-off grace: no instant dispossession
  tackler.stamina -= STAMINA.tackleCost;
  tackler.recover = TACKLE.recover;
  state.stats.tackles[tackler.team]++;
  const carrier = state.ball.owner;
  const dx = state.ball.x - tackler.x, dy = state.ball.y - tackler.y;
  const d = Math.hypot(dx, dy) || 1;
  tackler.lungeX = dx / d; tackler.lungeY = dy / d;
  // The lunge is an impulse stepWorld adds to velocity while recover > 0.
  if (carrier && carrier.team !== tackler.team && d < TACKLE.range + 14) {
    // Clean win: the ball comes loose and the carrier is left off-balance.
    state.ball.owner = null;
    state.ball.vx = tackler.lungeX * 300 + (state.rng() - 0.5) * 60;
    state.ball.vy = tackler.lungeY * 300 + (state.rng() - 0.5) * 60;
    state.ball.vz = 60;
    carrier.stumble = TACKLE.stumble;
    state.events.push({ t: state.clock, type: 'tackle', team: tackler.team });
  }
}

function keeperSave(state, defendingTeam) {
  // The keeper saves a shot he can reach: if he is close to the ball's
  // crossing point, the ball is parried back out instead of scoring.
  // Corner shots beat him — he tracks the ball but only moves 150 px/s.
  const gk = state.players.find(p => p.team === defendingTeam && p.role === 'GK');
  if (!gk) return false;
  const b = state.ball;
  // Distance to the goal LINE (not to the ball, which is already past it):
  // a keeper set on his line reaches a central shot, a corner beats him.
  const lineX = defendingTeam === 'amber' ? PITCH.x : PITCH.x + PITCH.w;
  // He covers ~30 px either side of where he stands: centre shots are his,
  // corners beat him.
  if (Math.abs(gk.y - b.y) < 30 && Math.abs(gk.x - lineX) < 55) {
    const dir = defendingTeam === 'amber' ? 1 : -1; // parry back upfield
    b.vx = dir * Math.abs(b.vx) * 0.5;
    b.vy = (b.y - gk.y) * 3 + (state.rng() - 0.5) * 120;
    b.vz = 140;
    b.x = defendingTeam === 'amber' ? PITCH.x + BALL_R + 2 : PITCH.x + PITCH.w - BALL_R - 2;
    state.events.push({ t: state.clock, type: 'save', team: defendingTeam });
    return true;
  }
  return false;
}

function scoreGoal(state, team) {
  state.score[team]++;
  // The net catches the ball: it stops just inside the goal mouth.
  const b = state.ball;
  b.x = team === 'amber' ? PITCH.x + PITCH.w + GOAL.depth - 4 : PITCH.x - GOAL.depth + 4;
  b.vx = 0; b.vy = 0;
  state.phase = 'goal';
  state.banner = 'GOAL!';
  state.bannerSub = TEAMS[team].name + ' scores — ' + state.score.amber + '–' + state.score.teal;
  state.bannerT = BANNER.goal;
  state.crowdExcite = 1;
  const scorer = nearestToBall(state, team);
  state.scorer = scorer;
  if (scorer) scorer.celebrate = BANNER.goal;
  state.events.push({ t: state.clock, type: 'goal', team });
}

function endMatch(state) {
  if (state.score.amber === state.score.teal && GOLDEN_GOAL && state.phase !== 'fulltime') {
    // Draw at 90:00 -> golden goal: first goal wins, clock holds at 90:00.
    state.phase = 'golden';
    state.banner = 'GOLDEN GOAL';
    state.bannerSub = 'Next goal wins it';
    state.bannerT = 2.0;
    return;
  }
  state.phase = 'fulltime';
  state.banner = 'FULL TIME';
  state.bannerSub = TEAMS.amber.name + ' ' + state.score.amber + '–' + state.score.teal + ' ' + TEAMS.teal.name;
  state.bannerT = BANNER.fulltime;
  state.events.push({ t: state.clock, type: 'fulltime' });
}

export function stepWorld(state, input, dt = DT) {
  // Clock + phase timers.
  // Clock: one real second = one match minute, so 90 real seconds read 90:00.
  // The clock keeps running through a goal celebration — the match is 90 s.
  if (state.phase === 'play' || state.phase === 'golden' || state.phase === 'goal') {
    state.clock += dt * 60;
    if (state.clock >= MATCH_SECONDS * 60) {
      state.clock = MATCH_SECONDS * 60;
      endMatch(state);
    }
  }
  if (state.bannerT > 0 && state.phase !== 'fulltime') state.bannerT -= dt;
  if (state.phase === 'goal' && state.bannerT <= 0) {
    state.phase = 'play';
    state.banner = '';
    // The conceding team restarts: the team that just conceded kicks off.
    resetKickoff(state, state.lastTouch === 'amber' ? 'teal' : 'amber');
  }
  if (state.crowdExcite > 0) state.crowdExcite = Math.max(0, state.crowdExcite - dt * 0.35);
  if (state.switchCooldown > 0) state.switchCooldown -= dt;
  if (state.kickoffGrace > 0) state.kickoffGrace -= dt;

  const ball = state.ball;
  const carrier = ball.owner;

  // --- Controlled (human) player: amber, auto-switches to nearest to ball.
  if (state.phase === 'play' || state.phase === 'golden') autoSwitch(state);
  const ctrl = state.players[state.controlled];

  for (const p of state.players) {
    if (p.stumble > 0) p.stumble -= dt;
    if (p.recover > 0) p.recover -= dt;
    if (p.celebrate > 0) p.celebrate -= dt;
    const isCtrl = p === ctrl && (state.phase === 'play' || state.phase === 'golden');
    const isCarrier = carrier === p;
    let mv = { x: 0, y: 0 };
    let wantSprint = false;
    if (isCtrl) {
      mv = moveVector(input);
      wantSprint = input.sprint && (mv.x !== 0 || mv.y !== 0);
      if (input.passPressed && isCarrier) doPass(state, p);
      if (input.tacklePressed && !isCarrier) doTackle(state, p);
      if (input.shootReleased && isCarrier) {
        doShoot(state, p, input.shootPower || 0.6, input.mouseX, input.mouseY);
      }
    } else if (state.phase === 'play' || state.phase === 'golden') {
      const ai = aiMove(state, p);
      mv = ai.move; wantSprint = ai.sprint;
      if (ai.pass && isCarrier) doPass(state, p);
      if (ai.shoot != null && isCarrier) doShoot(state, p, ai.shoot, null, null);
      if (ai.tackle && !isCarrier) doTackle(state, p);
    }
    // Stamina: sprint drains, everything else regens.
    p.sprinting = wantSprint && p.stamina > 1 && p.stumble <= 0;
    if (p.sprinting) p.stamina = Math.max(0, p.stamina - STAMINA.sprintDrain * dt);
    else p.stamina = Math.min(STAMINA.max, p.stamina + STAMINA.regen * dt);
    const speed = p.role === 'GK' ? SPEED.gk : p.team === 'amber' && p === ctrl
      ? (p.sprinting ? SPEED.sprint : SPEED.base)
      : (p.sprinting ? SPEED.sprint * 0.92 : SPEED.ai);
    const slow = p.stumble > 0 ? 0.35 : p.recover > 0 ? 0.55 : 1;
    p.vx = mv.x * speed * slow;
    p.vy = mv.y * speed * slow;
    if (p.recover > 0) { p.vx += p.lungeX * TACKLE.lunge; p.vy += p.lungeY * TACKLE.lunge; }
    if (mv.x !== 0 || mv.y !== 0) p.face = Math.atan2(mv.y, mv.x);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.lungeX *= 0.86; p.lungeY *= 0.86;
    p.x = Math.max(PITCH.x + PLAYER_R, Math.min(PITCH.x + PITCH.w - PLAYER_R, p.x));
    p.y = Math.max(PITCH.y + PLAYER_R, Math.min(PITCH.y + PITCH.h - PLAYER_R, p.y));
    // Keep outfield players out of the goal mouths.
    void isCarrier;
  }

  // --- Ball.
  if (ball.owner) {
    const o = ball.owner;
    ball.x = o.x + Math.cos(o.face) * (PLAYER_R + 4);
    ball.y = o.y + Math.sin(o.face) * (PLAYER_R + 4);
    ball.z = 0;
    ball.vx = 0; ball.vy = 0; ball.vz = 0;
    if (state.stats) state.stats.poss[o.team]++;
  } else {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const damp = Math.exp(-BALL.friction * dt);
    ball.vx *= damp; ball.vy *= damp;
    if (ball.z > 0 || ball.vz > 0) {
      ball.z += ball.vz * dt;
      ball.vz -= 620 * dt; // gravity on the rising shot
      if (ball.z <= 0) { ball.z = 0; ball.vz = 0; }
    }
    // Trail for the pass/shot that travels (C3) — capped, newest last.
    ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
    if (ball.trail.length > 14) ball.trail.shift();
    const spd = Math.hypot(ball.vx, ball.vy);
    // Goal-line + touchline bounces (goal mouth is open).
    const { top, bot } = goalLineY();
    const cy = PITCH.y + PITCH.h / 2;
    if (ball.y < PITCH.y + BALL_R) { ball.y = PITCH.y + BALL_R; ball.vy = Math.abs(ball.vy) * 0.6; }
    if (ball.y > PITCH.y + PITCH.h - BALL_R) { ball.y = PITCH.y + PITCH.h - BALL_R; ball.vy = -Math.abs(ball.vy) * 0.6; }
    if (ball.x < PITCH.x + BALL_R) {
      if (ball.y > top && ball.y < bot) {
        // A goal only counts while play is live; in the 'goal' phase the net
        // already holds the ball (scoreGoal stopped it there).
        if ((state.phase === 'play' || state.phase === 'golden') && ball.x <= PITCH.x - GOAL.depth) { // left goal: teal attacks left
          if (!keeperSave(state, 'amber')) scoreGoal(state, 'teal');
          else { ball.x = PITCH.x + BALL_R + 2; }
        }
      } else { ball.x = PITCH.x + BALL_R; ball.vx = Math.abs(ball.vx) * 0.6; }
    }
    if (ball.x > PITCH.x + PITCH.w - BALL_R) {
      if (ball.y > top && ball.y < bot) {
        if ((state.phase === 'play' || state.phase === 'golden') && ball.x >= PITCH.x + PITCH.w + GOAL.depth) { // right goal: amber attacks right
          if (!keeperSave(state, 'teal')) scoreGoal(state, 'amber');
          else { ball.x = PITCH.x + PITCH.w - BALL_R - 2; }
        }
      } else { ball.x = PITCH.x + PITCH.w - BALL_R; ball.vx = -Math.abs(ball.vx) * 0.6; }
    }
    // Trap: nearest player takes a slow-enough free ball.
    if ((state.phase === 'play' || state.phase === 'golden') && spd < BALL.trapSpeed) {
      const p = nearestToBall(state, null);
      if (p && Math.hypot(p.x - ball.x, p.y - ball.y) < BALL.pickupR + PLAYER_R - 4) {
        ball.owner = p; ball.trail = [];
        state.lastTouch = p.team;
      }
    }
  }

  // Consume edge-triggered input.
  input.passPressed = false;
  input.tacklePressed = false;
  input.shootReleased = false;
  return state;
}
