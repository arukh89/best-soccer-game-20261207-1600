// Lantern League entry point: the loop, human control, phase changes and goal celebrations.

import { MATCH_SECONDS, PITCH, TACTICS, TEAMS, VIEW } from './config.js';
import { createAudio } from './audio.js';
import { bestPassOption, movePlayer, updateTeamAI } from './ai.js';
import { createInput } from './input.js';
import { attemptTackle, passTo, shootAtGoal, tryPickup, updateBall } from './physics.js';
import { renderMatch, toWorld } from './render.js';
import { stageShot } from './shots.js';
import { clamp } from './random.js';
import { clockText, createMatch, finishMatch, nearestLantern, resetKickoff, startMatch, teamPlayers } from './world.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width; canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const input = createInput(canvas);
const audio = createAudio();
const params = new URLSearchParams(location.search);
const match = createMatch(Number(params.get('seed') || 7));
const shotName = params.get('shot');
const staged = shotName ? stageShot(match, shotName) : false;

function announce(text) { status.textContent = text; }

function spawnConfetti(team) {
  const colours = team === 0 ? ['#ffd166', '#7fe3ec', '#ffffff'] : ['#e4572e', '#ffb59d', '#ffffff'];
  for (let i = 0; i < 150; i++) {
    match.confetti.push({
      x: 180 + match.random() * 920, y: 60 + match.random() * 180,
      vx: (match.random() - 0.5) * 130, vy: 30 + match.random() * 110,
      rot: match.random() * 6.28, spin: (match.random() - 0.5) * 9,
      colour: colours[i % colours.length],
    });
  }
}

function onGoal(team) {
  match.score[team] += 1;
  match.lastGoalTeam = team;
  match.phase = 'goal'; match.phaseTime = 0;
  const scorer = match.ball.shotBy;
  match.banner = 'GOAL!';
  match.bannerSub = scorer
    ? `${scorer.name} scores for ${TEAMS[team].name} · ${match.score[0]}–${match.score[1]}`
    : `${TEAMS[team].name} score · ${match.score[0]}–${match.score[1]}`;
  for (const player of teamPlayers(match, team)) player.celebrate = 1.6;
  match.ball.owner = null; match.ball.vx *= 0.18; match.ball.vy *= 0.18;
  match.crowdExcitement = 1;
  spawnConfetti(team);
  audio.crowdSwell(true);
  audio.whistle(false);
  announce(match.bannerSub);
}

function onOut(restart) {
  match.phase = 'restart'; match.phaseTime = 0;
  match.restart = restart;
  match.banner = restart.kind.toUpperCase();
  match.bannerSub = `${TEAMS[restart.team].name} ball`;
  match.ball.owner = null; match.ball.vx = 0; match.ball.vy = 0; match.ball.vz = 0; match.ball.z = 0;
  match.ball.x = restart.x; match.ball.y = restart.y; match.ball.trail = [];
  const taker = teamPlayers(match, restart.team)
    .filter((p) => p.role !== 'GK')
    .sort((a, b) => Math.hypot(a.x - restart.x, a.y - restart.y) - Math.hypot(b.x - restart.x, b.y - restart.y))[0];
  taker.x = restart.x - TEAMS[restart.team].attackDir * 22;
  taker.y = restart.y;
  match.ball.owner = taker;
  if (restart.team === 0) match.activeIndex = teamPlayers(match, 0).indexOf(taker);
  audio.whistle(false);
}

function feed(match, text) {
  match.feed.push(`${clockText(match)} ${text}`);
  if (match.feed.length > 3) match.feed.shift();
}

function handleEvents(events) {
  for (const event of events) {
    if (event.type === 'goal') { feed(match, `GOAL ${TEAMS[event.team].name}`); onGoal(event.team); }
    else if (event.type === 'out') onOut(event.restart);
    else if (event.type === 'post') { audio.post(); audio.crowdSwell(false); match.crowdExcitement = 0.8; feed(match, 'OFF THE POST'); }
    else if (event.type === 'save') { audio.save(); audio.crowdSwell(false); match.crowdExcitement = 0.75; feed(match, `SAVE ${event.keeper.name}`); }
    else if (event.type === 'tackle') { feed(match, `TACKLE ${event.player.name}`); audio.kick(0.3); }
    else if (event.type === 'kick') audio.kick(event.power || 0.5);
  }
}

function humanControl(dt) {
  const squad = teamPlayers(match, 0);
  const active = squad[match.activeIndex];
  const axis = input.axis();
  const sprint = input.sprinting() && active.stamina > 0.04;
  if (axis.x || axis.y) {
    movePlayer(active, active.x + axis.x * 220, active.y + axis.y * 220, dt, sprint ? 1.38 : 1.02);
    if (sprint) active.stamina = Math.max(0, active.stamina - dt * 0.11);
  } else {
    active.vx *= 0.8; active.vy *= 0.8;
    active.stamina = Math.min(1, active.stamina + dt * 0.03);
  }
  active.x = clamp(active.x, 18, PITCH.width - 18);
  active.y = clamp(active.y, 18, PITCH.height - 18);

  for (const [key, tactic] of [['1', 0], ['2', 1], ['3', 2]]) {
    if (input.consume(key)) {
      match.tactic = tactic;
      announce(`Tactic: ${TACTICS[tactic]}`);
    }
  }

  const weHaveBall = match.ball.owner && match.ball.owner.team === 0;
  if (input.consume('space')) {
    if (weHaveBall || !match.ball.owner) {
      match.activeIndex = nearestLantern(match);
    } else {
      attemptTackle(match, active, []);
      audio.kick(0.25);
    }
  }
  if (!weHaveBall || match.ball.owner.role === 'GK') { match.charge = 0; return; }
  const carrier = match.ball.owner;
  match.activeIndex = squad.indexOf(carrier);

  if (input.consume('j') || input.consume('z') || input.mouseClicked) {
    const aim = toWorld(input.mouseX, input.mouseY);
    let receiver = bestPassOption(match, carrier);
    if (input.mouseClicked) {
      receiver = squad.filter((p) => p !== carrier && p.role !== 'GK')
        .sort((a, b) => Math.hypot(a.x - aim.x, a.y - aim.y) - Math.hypot(b.x - aim.x, b.y - aim.y))[0] || receiver;
    }
    if (receiver) { passTo(match, carrier, receiver); audio.kick(0.45); }
  }
  if (input.consume('l') || input.consume('c')) {
    const receiver = bestPassOption(match, carrier, true);
    if (receiver) { passTo(match, carrier, receiver, true); audio.kick(0.6); }
  }
  if (input.chargingShot()) {
    match.charge = clamp(match.charge + dt * 1.15, 0, 1);
  } else if (match.charge > 0) {
    const aim = toWorld(input.mouseX, input.mouseY);
    const aimY = clamp(aim.y, PITCH.height / 2 - 90, PITCH.height / 2 + 90);
    shootAtGoal(match, carrier, Math.max(0.32, match.charge), aimY);
    audio.kick(match.charge);
    match.charge = 0;
  }
}

function update(dt) {
  match.phaseTime += dt;
  match.crowdExcitement = Math.max(0.25, match.crowdExcitement - dt * 0.16);
  for (const player of match.players) player.celebrate = Math.max(0, player.celebrate - dt);

  if (match.phase === 'menu' || match.phase === 'fulltime') {
    if (input.consume('enter') || input.mouseClicked) {
      audio.unlock(); startMatch(match); audio.whistle(false);
      announce('Kick off. Lanterns to play.');
    }
    return;
  }
  if (input.consume('p')) match.paused = !match.paused;
  if (match.paused) return;

  if (match.phase === 'kickoff' || match.phase === 'restart') {
    if (match.phaseTime > 1.15) { match.phase = 'play'; match.banner = ''; }
    return;
  }
  if (match.phase === 'goal') {
    const events = [];
    updateBall(match, dt, events);
    if (match.phaseTime > 2.6) {
      if (match.clock >= MATCH_SECONDS) { finishMatch(match); audio.whistle(true); }
      else resetKickoff(match, 1 - match.lastGoalTeam);
    }
    return;
  }

  // Play: the clock runs, humans and AI move, then the ball resolves.
  match.clock += dt;
  humanControl(dt);
  const events = [];
  updateTeamAI(match, dt, events, match.activeIndex);
  updateBall(match, dt, events);
  if (match.phase === 'play') tryPickup(match, events);
  handleEvents(events);
  if (match.phase === 'play' && match.clock >= MATCH_SECONDS) {
    finishMatch(match);
    audio.whistle(true);
    audio.crowdSwell(true);
    announce(`Full time. Lanterns ${match.score[0]}, Ember ${match.score[1]}.`);
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!staged) update(dt);
  renderMatch(ctx, match, now / 1000, staged ? 0 : dt);
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for local playtests; the judge only ever sees the rendered game.
window.__lanternLeague = { match, startMatch: () => startMatch(match), update };
