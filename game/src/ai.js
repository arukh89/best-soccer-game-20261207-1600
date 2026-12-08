// Team intelligence for Lantern League: support runs, pressing, marking, keeper play,
// and an Ember side that passes, dribbles and shoots instead of chasing in a pack.

import { PITCH, TEAMS } from './config.js';
import { clamp, distance } from './random.js';
import { anchorFor, teamPlayers } from './world.js';
import { attemptTackle, goalMouth, passTo, shootAtGoal } from './physics.js';

const BASE_SPEED = 215;

export function movePlayer(player, targetX, targetY, dt, urgency = 1) {
  const dx = targetX - player.x, dy = targetY - player.y;
  const dist = Math.hypot(dx, dy);
  const staminaFactor = 0.72 + player.stamina * 0.38;
  const speed = BASE_SPEED * player.pace * staminaFactor * urgency;
  if (dist < 6) { player.vx *= 0.8; player.vy *= 0.8; return dist; }
  const step = Math.min(dist, speed * dt);
  player.vx = dx / dist * speed;
  player.vy = dy / dist * speed;
  player.x += dx / dist * step;
  player.y += dy / dist * step;
  player.faceX = dx / dist; player.faceY = dy / dist;
  player.runPhase += dt * (6 + urgency * 5);
  if (urgency > 1.12) player.stamina = Math.max(0, player.stamina - dt * 0.055);
  return dist;
}

function openness(match, player) {
  let nearest = Infinity;
  for (const opponent of teamPlayers(match, 1 - player.team)) {
    nearest = Math.min(nearest, distance(player.x, player.y, opponent.x, opponent.y));
  }
  return nearest;
}

export function bestPassOption(match, carrier, through = false) {
  const dir = TEAMS[carrier.team].attackDir;
  let best = null, bestScore = -Infinity;
  for (const mate of teamPlayers(match, carrier.team)) {
    if (mate === carrier || mate.role === 'GK') continue;
    const forward = (mate.x - carrier.x) * dir;
    const dist = distance(carrier.x, carrier.y, mate.x, mate.y);
    const score = openness(match, mate) * 1.15 + forward * (through ? 1.5 : 0.75) - dist * 0.32
      + (mate.role === 'ST' ? 55 : 0);
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

function keeperPlay(match, keeper, dt, events) {
  const ball = match.ball;
  const ownGoalX = TEAMS[keeper.team].attackDir > 0 ? 0 : PITCH.width;
  const threat = Math.abs(ball.x - ownGoalX) < 330;
  const targetX = ownGoalX + (ownGoalX === 0 ? 1 : -1) * (threat ? 52 : 34);
  const targetY = clamp(PITCH.height / 2 + (ball.y - PITCH.height / 2) * 0.55,
    PITCH.height / 2 - PITCH.goalHalf - 18, PITCH.height / 2 + PITCH.goalHalf + 18);
  if (ball.owner === keeper) {
    keeper.holdTime = (keeper.holdTime || 0) + dt;
    if (keeper.holdTime > 0.9) {
      keeper.holdTime = 0;
      const mate = bestPassOption(match, keeper);
      if (mate) { passTo(match, keeper, mate); events.push({ type: 'kick', power: 0.7 }); }
    }
    return;
  }
  keeper.holdTime = 0;
  const urgency = threat && !ball.owner ? 1.35 : 1.0;
  movePlayer(keeper, targetX, targetY, dt, urgency);
  if (threat && !ball.owner && Math.hypot(ball.vx, ball.vy) > 380) keeper.dive = Math.max(keeper.dive, 0.8);
}

function carrierDecision(match, carrier, dt, events) {
  const goal = goalMouth(carrier.team);
  const distToGoal = distance(carrier.x, carrier.y, goal.x, goal.y);
  const pressure = openness(match, carrier);
  carrier.decideIn = (carrier.decideIn || 0) - dt;
  if (carrier.decideIn > 0) {
    // Dribble toward goal, veering away from the nearest presser.
    let tx = goal.x, ty = PITCH.height / 2 + (carrier.y - PITCH.height / 2) * 0.4;
    for (const opponent of teamPlayers(match, 1 - carrier.team)) {
      const d = distance(carrier.x, carrier.y, opponent.x, opponent.y);
      if (d < 120) { ty += (carrier.y < opponent.y ? -90 : 90); }
    }
    movePlayer(carrier, tx, clamp(ty, 40, PITCH.height - 40), dt, pressure < 110 ? 1.22 : 1.05);
    return;
  }
  carrier.decideIn = (0.55 + match.random() * 0.7) * (carrier.team === 1 ? 1.3 : 1);
  if (distToGoal < 320 || (distToGoal < 390 && (pressure > 55 || distToGoal < 240))) {
    const charge = clamp(0.5 + (390 - distToGoal) / 460, 0.45, 0.95);
    const aim = PITCH.height / 2 + (match.random() < 0.5 ? -1 : 1) * (26 + match.random() * 26);
    shootAtGoal(match, carrier, charge, aim);
    events.push({ type: 'kick', power: charge });
    return;
  }
  if (pressure < 130 || match.random() < 0.42) {
    const mate = bestPassOption(match, carrier, distToGoal > 380);
    if (mate) { passTo(match, carrier, mate, distToGoal > 430); events.push({ type: 'kick', power: 0.45 }); }
    return;
  }
  movePlayer(carrier, goal.x, PITCH.height / 2, dt, 1.08);
}

export function updateTeamAI(match, dt, events, humanIndex) {
  const ball = match.ball;
  for (const team of [0, 1]) {
    const squad = teamPlayers(match, team);
    const weHaveBall = ball.owner && ball.owner.team === team;
    const sortedByBall = [...squad].filter((p) => p.role !== 'GK')
      .sort((a, b) => distance(a.x, a.y, ball.x, ball.y) - distance(b.x, b.y, ball.x, ball.y));
    const pressers = new Set();
    if (!weHaveBall) {
      const pressCount = team === 0 ? (match.tactic === 1 ? 3 : 2) : 2;
      sortedByBall.slice(0, pressCount).forEach((p) => pressers.add(p));
    }
    for (const player of squad) {
      if (player.kickCooldown > 0) player.kickCooldown -= dt;
      player.stamina = Math.min(1, player.stamina + dt * 0.018);
      player.dive = Math.max(0, player.dive - dt * 2.2);
      const isHuman = team === 0 && squad.indexOf(player) === humanIndex;
      if (player.role === 'GK') { keeperPlay(match, player, dt, events); continue; }
      if (isHuman) continue;
      if (ball.owner === player) { carrierDecision(match, player, dt, events); continue; }
      if (pressers.has(player)) {
        const carrier = ball.owner;
        const tx = carrier ? carrier.x + carrier.vx * 0.18 : ball.x;
        const ty = carrier ? carrier.y + carrier.vy * 0.18 : ball.y;
        movePlayer(player, tx, ty, dt, 1.24);
        if (carrier && player.kickCooldown <= 0 && distance(player.x, player.y, carrier.x, carrier.y) < 40) {
          if (match.random() < dt * 1.1) attemptTackle(match, player, events);
        }
        continue;
      }
      const anchor = anchorFor(match, player);
      let tx = anchor.x, ty = anchor.y;
      if (weHaveBall) {
        // Support: stretch the pitch, striker runs beyond the ball.
        tx += TEAMS[team].attackDir * (player.role === 'ST' ? 130 : 55);
        ty += (player.y < PITCH.height / 2 ? -46 : 46);
      } else if (ball.owner) {
        // Goal-side marking shape when defending.
        const ownGoalX = TEAMS[team].attackDir > 0 ? 0 : PITCH.width;
        tx = anchor.x * 0.72 + ownGoalX * 0.28;
        ty = anchor.y * 0.8 + ball.y * 0.2;
        if (team === 0 && match.tactic === 2) tx -= TEAMS[team].attackDir * 70; // counter: sit deeper
      }
      movePlayer(player, clamp(tx, 24, PITCH.width - 24), clamp(ty, 24, PITCH.height - 24), dt, 0.94);
    }
  }
}
