// Match state for Lantern League: players, ball, clock, score, restarts and full time.

import { FORMATION, MATCH_SECONDS, PITCH, PLAYER_NAMES, TEAMS } from './config.js';
import { clamp, makeRandom } from './random.js';

export function createMatch(seed = 7) {
  const random = makeRandom(seed);
  const players = [];
  TEAMS.forEach((team, teamIndex) => {
    FORMATION.forEach((slot, slotIndex) => {
      players.push({
        team: teamIndex, slot: slotIndex, role: slot.role, name: PLAYER_NAMES[teamIndex][slotIndex],
        number: [1, 4, 5, 8, 10, 9][slotIndex],
        x: 0, y: 0, vx: 0, vy: 0, faceX: team.attackDir, faceY: 0,
        homeX: slot.x, homeY: slot.y, pace: slot.pace,
        stamina: 1, runPhase: random() * 6.28, kickCooldown: 0, dive: 0, celebrate: 0,
        skin: team.skinTones[slotIndex], hair: ['#241a12', '#4a2f1d', '#101010', '#6b4a2a', '#2e2e2e', '#3a2415'][slotIndex],
      });
    });
  });
  const match = {
    random, players,
    ball: { x: PITCH.width / 2, y: PITCH.height / 2, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: 0, spin: 0, trail: [] },
    phase: 'menu', // menu | kickoff | play | goal | restart | fulltime
    phaseTime: 0, clock: 0, score: [0, 0], shots: [0, 0], possession: [0, 0],
    passes: [0, 0], tackles: [0, 0], saves: [0, 0], feed: [],
    activeIndex: 5, tactic: 0, banner: '', bannerSub: '', scorerName: '',
    restart: null, charge: 0, crowdExcitement: 0.25, confetti: [], message: '',
    lastGoalTeam: -1, paused: false,
  };
  resetKickoff(match, 0);
  match.phase = 'menu';
  return match;
}

export function teamPlayers(match, team) {
  return match.players.filter((p) => p.team === team);
}

export function anchorFor(match, player) {
  // Formation anchors slide with the ball so the whole side shifts as one block.
  const team = TEAMS[player.team];
  const ballPull = (match.ball.x / PITCH.width - 0.5) * 0.34 * team.attackDir;
  const fx = clamp(player.homeX + ballPull, 0.03, 0.97);
  const fy = clamp(player.homeY + (match.ball.y / PITCH.height - 0.5) * 0.22, 0.06, 0.94);
  const x = team.attackDir > 0 ? fx * PITCH.width : (1 - fx) * PITCH.width;
  return { x, y: fy * PITCH.height };
}

export function resetKickoff(match, kickoffTeam) {
  for (const player of match.players) {
    const anchor = anchorFor({ ...match, ball: { x: PITCH.width / 2, y: PITCH.height / 2 } }, player);
    player.x = anchor.x; player.y = anchor.y;
    player.vx = 0; player.vy = 0; player.dive = 0; player.celebrate = 0;
    player.faceX = TEAMS[player.team].attackDir; player.faceY = 0;
  }
  const striker = teamPlayers(match, kickoffTeam)[5];
  striker.x = PITCH.width / 2 - TEAMS[kickoffTeam].attackDir * 26;
  striker.y = PITCH.height / 2;
  match.ball.x = PITCH.width / 2; match.ball.y = PITCH.height / 2;
  match.ball.z = 0; match.ball.vx = 0; match.ball.vy = 0; match.ball.vz = 0;
  match.ball.owner = striker; match.ball.lastTouch = kickoffTeam; match.ball.trail = [];
  match.activeIndex = kickoffTeam === 0 ? 5 : nearestLantern(match);
  match.phase = 'kickoff'; match.phaseTime = 0;
  match.banner = 'KICK OFF';
  match.bannerSub = `${TEAMS[kickoffTeam].name} to play`;
}

export function nearestLantern(match) {
  let best = 5, bestDist = Infinity;
  teamPlayers(match, 0).forEach((p, i) => {
    if (p.role === 'GK') return;
    const d = Math.hypot(p.x - match.ball.x, p.y - match.ball.y);
    if (d < bestDist) { bestDist = d; best = i; }
  });
  return best;
}

export function matchMinute(match) {
  return Math.min(90, Math.floor(match.clock / MATCH_SECONDS * 90));
}

export function clockText(match) {
  const minute = matchMinute(match);
  const second = Math.floor((match.clock / MATCH_SECONDS * 90 - minute) * 60);
  return `${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`;
}

export function startMatch(match) {
  match.score = [0, 0]; match.shots = [0, 0]; match.possession = [0, 0];
  match.passes = [0, 0]; match.tackles = [0, 0]; match.saves = [0, 0]; match.feed = [];
  match.clock = 0; match.confetti = [];
  for (const p of match.players) p.stamina = 1;
  resetKickoff(match, 0);
}

export function finishMatch(match) {
  match.phase = 'fulltime'; match.phaseTime = 0;
  match.ball.owner = null;
  match.banner = 'FULL TIME';
  const [a, b] = match.score;
  match.bannerSub = a === b ? 'Honours even under the lanterns'
    : `${TEAMS[a > b ? 0 : 1].name} take the night`;
}
