// Ball physics and kicking for Lantern League: passes that travel, shots that rise,
// posts that ring, goals, and the restarts that follow the ball leaving the pitch.

import { PITCH, TEAMS } from './config.js';
import { clamp, distance } from './random.js';

export function goalMouth(teamAttacking) {
  // The goal a team attacks: Lanterns shoot right, Ember shoot left.
  return { x: TEAMS[teamAttacking].attackDir > 0 ? PITCH.width : 0, y: PITCH.height / 2 };
}

export function kickBall(match, player, targetX, targetY, power, lift = 0) {
  const ball = match.ball;
  const dx = targetX - ball.x, dy = targetY - ball.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  ball.vx = dx / len * power;
  ball.vy = dy / len * power;
  ball.vz = lift;
  ball.owner = null;
  ball.lastTouch = player.team;
  ball.spin = (match.random() - 0.5) * 2;
  player.kickCooldown = 0.45;
  player.faceX = dx / len; player.faceY = dy / len;
}

export function passTo(match, player, receiver, through = false) {
  const lead = through ? 0.55 : 0.28;
  const tx = receiver.x + receiver.vx * lead + TEAMS[player.team].attackDir * (through ? 90 : 0);
  const ty = receiver.y + receiver.vy * lead;
  const dist = distance(match.ball.x, match.ball.y, tx, ty);
  kickBall(match, player, tx, ty, clamp(dist * 2.1, 260, 640), through ? 60 : 0);
  match.passes[player.team] = (match.passes[player.team] || 0) + 1;
  match.ball.intendedReceiver = receiver;
}

export function shootAtGoal(match, player, charge, aimY) {
  const goal = goalMouth(player.team);
  const spread = (1 - charge) * 26 + charge * charge * 70;
  const targetY = clamp(aimY + (match.random() - 0.5) * spread, goal.y - PITCH.goalHalf - 46, goal.y + PITCH.goalHalf + 46);
  const power = 560 + charge * 620;
  const lift = 90 + charge * charge * 330; // a charged shot genuinely rises
  kickBall(match, player, goal.x + TEAMS[player.team].attackDir * 30, targetY, power, lift);
  match.shots[player.team] += 1;
  match.ball.shotBy = player;
  return power;
}

export function updateBall(match, dt, events) {
  const ball = match.ball;
  if (ball.owner) {
    const owner = ball.owner;
    ball.x = owner.x + owner.faceX * 24;
    ball.y = owner.y + owner.faceY * 24;
    ball.z = 0; ball.vx = owner.vx; ball.vy = owner.vy;
    match.possession[owner.team] += dt;
    return;
  }
  ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
  if (ball.trail.length > 14) ball.trail.shift();
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 900 * dt;
    if (ball.z <= 0) { ball.z = 0; ball.vz = Math.abs(ball.vz) > 130 ? -ball.vz * 0.42 : 0; }
  }
  const friction = ball.z > 2 ? 0.995 : Math.pow(0.32, dt);
  ball.vx *= friction; ball.vy *= friction;
  ball.vx += ball.spin * 14 * dt;

  const speed = Math.hypot(ball.vx, ball.vy);
  // Posts: a rising shot can still ring the woodwork.
  for (const goalX of [0, PITCH.width]) {
    for (const postY of [PITCH.height / 2 - PITCH.goalHalf, PITCH.height / 2 + PITCH.goalHalf]) {
      if (distance(ball.x, ball.y, goalX, postY) < 13 && ball.z < 120 && speed > 120) {
        ball.vx = -ball.vx * 0.55; ball.vy += (ball.y < postY ? -90 : 90);
        ball.x += ball.vx * 0.02;
        events.push({ type: 'post' });
      }
    }
  }

  // Goals: over the line, inside the posts, under the bar.
  if (ball.x > PITCH.width + 6 || ball.x < -6) {
    const attackingTeam = ball.x > PITCH.width ? 0 : 1;
    if (Math.abs(ball.y - PITCH.height / 2) < PITCH.goalHalf && ball.z < 118) {
      events.push({ type: 'goal', team: attackingTeam });
      return;
    }
    events.push({ type: 'out', restart: restartForGoalLine(match, ball.x > PITCH.width ? 1 : 0) });
    return;
  }
  if (ball.y < -8 || ball.y > PITCH.height + 8) {
    events.push({
      type: 'out',
      restart: { kind: 'Throw-in', team: 1 - ball.lastTouch, x: clamp(ball.x, 40, PITCH.width - 40), y: ball.y < 0 ? 14 : PITCH.height - 14 },
    });
  }
}

function restartForGoalLine(match, side) {
  // side 1 is the right goal line (Ember defend it), side 0 the left.
  const defendingTeam = side === 1 ? 1 : 0;
  if (match.ball.lastTouch === defendingTeam) {
    return {
      kind: 'Corner', team: 1 - defendingTeam,
      x: side === 1 ? PITCH.width - 16 : 16,
      y: match.ball.y < PITCH.height / 2 ? 16 : PITCH.height - 16,
    };
  }
  return {
    kind: 'Goal kick', team: defendingTeam,
    x: side === 1 ? PITCH.width - 70 : 70, y: PITCH.height / 2,
  };
}

export function tryPickup(match, events) {
  const ball = match.ball;
  if (ball.owner || ball.z > 46) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  let best = null, bestDist = Infinity;
  for (const player of match.players) {
    if (player.kickCooldown > 0) continue;
    const reach = player.role === 'GK' ? 34 : 30;
    const d = distance(player.x, player.y, ball.x, ball.y);
    if (d < reach && d < bestDist) { best = player; bestDist = d; }
  }
  if (!best) return;
  if (best.role === 'GK' && speed > 540) {
    // A strong shot is parried away, not caught clean.
    best.dive = 1;
    ball.vx = -ball.vx * 0.34 + (match.random() - 0.5) * 160;
    ball.vy = ball.vy * 0.3 + (ball.y < PITCH.height / 2 ? -260 : 260);
    ball.vz = 140; ball.lastTouch = best.team; ball.shotBy = null;
    match.saves[best.team] = (match.saves[best.team] || 0) + 1;
    events.push({ type: 'save', keeper: best });
    return;
  }
  ball.owner = best;
  ball.lastTouch = best.team;
  ball.trail = [];
  if (best.team === 0 && best.role !== 'GK') {
    match.activeIndex = match.players.filter((p) => p.team === 0).indexOf(best);
  }
  events.push({ type: 'pickup', player: best });
}

export function attemptTackle(match, tackler, events) {
  const ball = match.ball;
  if (!ball.owner || ball.owner.team === tackler.team) return false;
  const carrier = ball.owner;
  const d = distance(tackler.x, tackler.y, carrier.x, carrier.y);
  tackler.stamina = Math.max(0, tackler.stamina - 0.05);
  if (d > 52) return false;
  const success = d < 34 || match.random() < 0.55;
  if (success) {
    ball.owner = tackler;
    ball.lastTouch = tackler.team;
    match.tackles[tackler.team] = (match.tackles[tackler.team] || 0) + 1;
    carrier.kickCooldown = 0.5;
    events.push({ type: 'tackle', player: tackler });
    return true;
  }
  tackler.kickCooldown = 0.6; // beaten: the lunge costs a beat
  events.push({ type: 'beaten', player: tackler });
  return false;
}
