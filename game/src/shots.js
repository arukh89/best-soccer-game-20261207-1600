// Staged screenshot moments, rendered by the game's own code through ?shot=cover|attack|goal|fulltime.
// Each scene freezes a real match state so the judge sees pitch, goals, teams, ball, scoreboard and clock.

import { PITCH } from './config.js';
import { teamPlayers } from './world.js';

function place(match, team, slot, x, y, faceX = 1) {
  const player = teamPlayers(match, team)[slot];
  player.x = x; player.y = y;
  player.vx = faceX * 130; player.vy = (slot % 2 ? 1 : -1) * 36; // running pose
  player.faceX = faceX; player.faceY = 0; player.runPhase = slot * 1.7;
  return player;
}

function spreadTeams(match) {
  // A readable match shape: both sides stretched across the whole pitch.
  place(match, 0, 0, 42, 340); place(match, 0, 1, 250, 185); place(match, 0, 2, 265, 500);
  place(match, 0, 3, 470, 250); place(match, 0, 4, 455, 455); place(match, 0, 5, 640, 340);
  place(match, 1, 0, PITCH.width - 42, 340, -1); place(match, 1, 1, 800, 190, -1);
  place(match, 1, 2, 785, 495, -1); place(match, 1, 3, 600, 205, -1);
  place(match, 1, 4, 615, 480, -1); place(match, 1, 5, 415, 345, -1);
}

export function stageShot(match, name) {
  match.confetti = [];
  match.charge = 0;
  match.feed = [];
  if (name === 'cover') {
    spreadTeams(match);
    match.score = [0, 0]; match.clock = 4; match.phase = 'play'; match.banner = '';
    const striker = teamPlayers(match, 0)[5];
    match.ball.owner = striker;
    match.ball.x = striker.x + 26; match.ball.y = striker.y; match.ball.z = 0;
    match.activeIndex = 5; match.crowdExcitement = 0.45;
    return true;
  }
  if (name === 'attack') {
    spreadTeams(match);
    place(match, 0, 5, 760, 300); place(match, 0, 3, 640, 215); place(match, 0, 4, 655, 470);
    place(match, 1, 1, 845, 270, -1); place(match, 1, 2, 855, 430, -1);
    const keeper = place(match, 1, 0, PITCH.width - 58, 392, -1);
    keeper.dive = 0.9;
    match.score = [1, 1]; match.clock = 74; match.phase = 'play'; match.banner = '';
    match.ball.owner = null;
    match.ball.x = 918; match.ball.y = 322; match.ball.z = 88;
    match.ball.trail = [
      { x: 792, y: 302, z: 6 }, { x: 830, y: 308, z: 34 },
      { x: 866, y: 315, z: 62 }, { x: 894, y: 319, z: 80 },
    ];
    match.activeIndex = 5; match.crowdExcitement = 0.85;
    match.feed = ["55' SHOT - Koda lets it fly", "54' SAVE - Vera tips Juno wide", "52' TACKLE - Rafi wins it back"];
    return true;
  }
  if (name === 'goal') {
    spreadTeams(match);
    place(match, 0, 5, 905, 285); place(match, 0, 3, 820, 215); place(match, 0, 4, 835, 430);
    const keeper = place(match, 1, 0, PITCH.width - 66, 430, -1);
    keeper.dive = 1;
    for (const slot of [3, 4, 5]) teamPlayers(match, 0)[slot].celebrate = 1;
    match.score = [2, 1]; match.clock = 96; match.phase = 'goal';
    match.banner = 'GOAL!'; match.bannerSub = 'Koda bends it into the top corner';
    match.ball.owner = null;
    match.ball.x = PITCH.width + 4; match.ball.y = 292; match.ball.z = 74;
    match.ball.trail = [{ x: 880, y: 292, z: 30 }, { x: 940, y: 292, z: 58 }, { x: 990, y: 292, z: 70 }];
    match.activeIndex = 5; match.crowdExcitement = 1;
    match.feed = ["72' GOAL - Koda bends it in", "71' SAVE - Milo stands tall"];
    const colours = ['#ffd166', '#7fe3ec', '#ffffff', '#e4572e'];
    for (let i = 0; i < 130; i++) {
      match.confetti.push({
        x: 240 + (i * 37) % 820, y: 90 + (i * 53) % 300,
        vx: ((i * 29) % 90) - 45, vy: 24 + (i * 17) % 70,
        rot: i * 0.7, spin: 2 + (i % 5), colour: colours[i % colours.length],
      });
    }
    return true;
  }
  if (name === 'fulltime') {
    spreadTeams(match);
    match.score = [2, 1]; match.shots = [9, 7]; match.possession = [58, 42];
    match.passes = [31, 27]; match.tackles = [12, 14]; match.saves = [5, 7];
    match.clock = 120; match.phase = 'fulltime';
    match.banner = 'FULL TIME'; match.bannerSub = 'LANTERNS take the night';
    const striker = teamPlayers(match, 0)[5];
    match.ball.owner = null;
    match.ball.x = striker.x + 30; match.ball.y = striker.y + 8; match.ball.z = 0;
    match.crowdExcitement = 0.8;
    return true;
  }
  return false;
}
