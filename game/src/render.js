// Rendering for Lantern League: a floodlit night pitch, animated crowd, readable kits,
// a ball that reads at speed, and a scoreboard with the clock always in frame.

import { PITCH, TEAMS, VIEW } from './config.js';
import { clamp, makeRandom } from './random.js';
import { clockText, teamPlayers } from './world.js';
import { bestPassOption } from './ai.js';

// Pitch rectangle on the 1280x720 canvas; stands sit above it, touchline apron below.
export const FIELD = { x: 96, y: 158, w: 1088, h: 492 };

// Angled broadcast view: the far touchline is narrower and higher, so the pitch
// reads with depth instead of as a flat top-down rectangle.
export function toScreen(x, y) {
  const t = y / PITCH.height;
  const inset = (1 - t) * 78;
  return {
    x: FIELD.x + inset + x / PITCH.width * (FIELD.w - inset * 2),
    y: FIELD.y + Math.pow(Math.max(0, t), 0.94) * FIELD.h,
  };
}
export function toWorld(sx, sy) {
  const t = Math.pow(Math.max(0, (sy - FIELD.y) / FIELD.h), 1 / 0.94);
  const inset = (1 - t) * 78;
  return {
    x: (sx - FIELD.x - inset) / (FIELD.w - inset * 2) * PITCH.width,
    y: t * PITCH.height,
  };
}
function depthScale(y) { return 0.94 + (y / PITCH.height) * 0.5; }

const crowdRandom = makeRandom(20261207);
const CROWD = [];
for (let i = 0; i < 1500; i++) {
  CROWD.push({
    x: crowdRandom(), row: crowdRandom(),
    hue: [205, 18, 42, 168, 350, 220][Math.floor(crowdRandom() * 6)],
    light: 42 + crowdRandom() * 34, phase: crowdRandom() * 6.28,
  });
}

function drawStands(ctx, match, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, FIELD.y);
  grad.addColorStop(0, '#0d1b2e'); grad.addColorStop(1, '#1d3552');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW.width, FIELD.y);
  // Floodlight glow from both corners.
  for (const fx of [70, VIEW.width - 70]) {
    const glow = ctx.createRadialGradient(fx, 26, 4, fx, 26, 340);
    glow.addColorStop(0, 'rgba(255,244,200,0.55)');
    glow.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, VIEW.width, FIELD.y + 90);
    ctx.fillStyle = '#fff6d8';
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
      ctx.beginPath(); ctx.arc(fx - 24 + c * 16, 18 + r * 15, 5, 0, 6.29); ctx.fill();
    }
  }
  const jump = match.crowdExcitement;
  for (const fan of CROWD) {
    const x = 24 + fan.x * (VIEW.width - 48);
    const y = 44 + fan.row * 92 + Math.sin(time * (3 + jump * 7) + fan.phase) * (1 + jump * 4.5);
    ctx.fillStyle = `hsl(${fan.hue} 55% ${fan.light}%)`;
    ctx.beginPath(); ctx.arc(x, y, 3.1, 0, 6.29); ctx.fill();
  }
  // Hoardings with the two club names.
  ctx.fillStyle = '#10263f'; ctx.fillRect(0, FIELD.y - 24, VIEW.width, 24);
  ctx.font = '700 15px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166'; ctx.fillText('LANTERN LEAGUE', 320, FIELD.y - 7);
  ctx.fillStyle = '#ffb59d'; ctx.fillText('EMBER FC · EST. TONIGHT', 960, FIELD.y - 7);
  ctx.fillStyle = '#9fd8e0'; ctx.fillText('SIX-A-SIDE UNDER LIGHTS', 640, FIELD.y - 7);
}

function drawPitch(ctx) {
  ctx.fillStyle = '#123524'; ctx.fillRect(0, FIELD.y, VIEW.width, VIEW.height - FIELD.y);
  // Mown stripes as perspective trapezoids following the angled pitch.
  const stripes = 14;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 ? '#1d6b3c' : '#237a44';
    const x0 = i * PITCH.width / stripes, x1 = (i + 1) * PITCH.width / stripes;
    const a = toScreen(x0, 0), b = toScreen(x1, 0), c = toScreen(x1, PITCH.height), d = toScreen(x0, PITCH.height);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
    ctx.closePath(); ctx.fill();
  }
  const line = (x1, y1, x2, y2) => {
    const a = toScreen(x1, y1), b = toScreen(x2, y2);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  };
  const rect = (x, y, w, h) => {
    const a = toScreen(x, y), b = toScreen(x + w, y), c = toScreen(x + w, y + h), d = toScreen(x, y + h);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
    ctx.closePath(); ctx.stroke();
  };
  ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 3;
  rect(0, 0, PITCH.width, PITCH.height);
  line(PITCH.width / 2, 0, PITCH.width / 2, PITCH.height);
  const centre = toScreen(PITCH.width / 2, PITCH.height / 2);
  ctx.beginPath(); ctx.ellipse(centre.x, centre.y, 92, 66, 0, 0, 6.29); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(centre.x, centre.y, 4, 0, 6.29); ctx.fill();
  for (const side of [0, 1]) {
    const gx = side === 0 ? 0 : PITCH.width;
    const dir = side === 0 ? 1 : -1;
    rect(Math.min(gx, gx + dir * PITCH.boxDepth), PITCH.height / 2 - PITCH.boxHalf, PITCH.boxDepth, PITCH.boxHalf * 2);
    rect(Math.min(gx, gx + dir * PITCH.sixDepth), PITCH.height / 2 - PITCH.sixHalf, PITCH.sixDepth, PITCH.sixHalf * 2);
    const spot = toScreen(gx + dir * 112, PITCH.height / 2);
    ctx.beginPath(); ctx.arc(spot.x, spot.y, 4, 0, 6.29); ctx.fill();
    const arcC = toScreen(gx + dir * 112, PITCH.height / 2);
    ctx.beginPath();
    ctx.ellipse(arcC.x, arcC.y, 74, 54, 0, side === 0 ? -0.95 : Math.PI - 0.95, side === 0 ? 0.95 : Math.PI + 0.95);
    ctx.stroke();
    drawGoal(ctx, gx, dir);
  }
  // Corner flags.
  for (const [cx, cy] of [[0, 0], [PITCH.width, 0], [0, PITCH.height], [PITCH.width, PITCH.height]]) {
    const p = toScreen(cx, cy);
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - 26); ctx.stroke();
    ctx.fillStyle = '#e4572e';
    ctx.beginPath(); ctx.moveTo(p.x, p.y - 26); ctx.lineTo(p.x + 15, p.y - 20); ctx.lineTo(p.x, p.y - 14); ctx.fill();
  }
}

function drawGoal(ctx, goalX, inwardDir) {
  const top = toScreen(goalX, PITCH.height / 2 - PITCH.goalHalf);
  const bottom = toScreen(goalX, PITCH.height / 2 + PITCH.goalHalf);
  const depth = -inwardDir * 34;
  // Net box behind the line.
  ctx.fillStyle = 'rgba(240,248,255,0.20)';
  ctx.beginPath();
  ctx.moveTo(top.x, top.y); ctx.lineTo(top.x + depth, top.y - 16);
  ctx.lineTo(bottom.x + depth, bottom.y - 16); ctx.lineTo(bottom.x, bottom.y);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1;
  for (let i = 1; i < 6; i++) {
    const y = top.y + (bottom.y - top.y) * i / 6;
    ctx.beginPath(); ctx.moveTo(top.x, y); ctx.lineTo(top.x + depth, y - 16); ctx.stroke();
  }
  for (let i = 1; i < 4; i++) {
    const x = top.x + depth * i / 4;
    ctx.beginPath(); ctx.moveTo(x, top.y - 16 * i / 4); ctx.lineTo(x, bottom.y - 16 * i / 4); ctx.stroke();
  }
  // Posts and bar, thick enough to read at thumbnail size.
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(top.x, top.y - 34); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(bottom.x, bottom.y); ctx.lineTo(bottom.x, bottom.y - 34); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(top.x, top.y - 34); ctx.lineTo(bottom.x, bottom.y - 34); ctx.stroke();
  ctx.lineCap = 'butt';
}

function drawPlayer(ctx, match, player, time) {
  const team = TEAMS[player.team];
  const p = toScreen(player.x, player.y);
  const s = depthScale(player.y);
  const speed = Math.hypot(player.vx, player.vy);
  const running = speed > 24;
  const swing = running ? Math.sin(player.runPhase) : 0;
  const bob = running ? Math.abs(Math.cos(player.runPhase)) * 3.2 : Math.sin(time * 2 + player.slot) * 0.7;
  const celebrate = player.celebrate > 0 ? Math.abs(Math.sin(time * 9 + player.slot)) * 13 : 0;
  const diveLean = player.dive * (player.y < PITCH.height / 2 ? -1 : 1) * 0.85;

  // Shadow and the ring under the player you control.
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 3, 17 * s, 6 * s, 0, 0, 6.29); ctx.fill();
  const isActive = player.team === 0 && teamPlayers(match, 0).indexOf(player) === match.activeIndex
    && match.phase === 'play';
  if (isActive) {
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 3, 24 * s, 9 * s, 0, 0, 6.29); ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(p.x - 8, p.y - 64 * s); ctx.lineTo(p.x + 8, p.y - 64 * s); ctx.lineTo(p.x, p.y - 52 * s);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(p.x, p.y - bob - celebrate);
  ctx.rotate(diveLean);
  ctx.scale(s, s);
  const shirt = player.role === 'GK' ? team.keeper : team.shirt;
  const shirtDark = player.role === 'GK' ? '#d9a93f' : team.shirtDark;
  // Legs with socks and boots, swinging as he runs.
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const footX = side * 6 + swing * side * 9;
    const footY = -2 - Math.max(0, swing * side) * 6;
    ctx.strokeStyle = player.skin; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(side * 5, -20); ctx.lineTo(footX, footY - 8); ctx.stroke();
    ctx.strokeStyle = team.socks; ctx.lineWidth = 6.5;
    ctx.beginPath(); ctx.moveTo(footX, footY - 11); ctx.lineTo(footX, footY - 2); ctx.stroke();
    ctx.fillStyle = '#17202b';
    ctx.fillRect(footX - 3, footY - 4, 11, 5);
  }
  // Shorts, then torso with a chest stripe and the shirt number.
  ctx.fillStyle = team.shorts;
  ctx.beginPath(); ctx.roundRect(-11, -30, 22, 13, 4); ctx.fill();
  const torso = ctx.createLinearGradient(0, -56, 0, -26);
  torso.addColorStop(0, shirt); torso.addColorStop(1, shirtDark);
  ctx.fillStyle = torso;
  ctx.beginPath(); ctx.roundRect(-13, -57, 26, 31, 8); ctx.fill();
  ctx.fillStyle = team.trim; ctx.fillRect(-13, -46, 26, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.font = '800 13px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(String(player.number), 0, -31);
  // Arms: pumping while running, thrown up in celebration, stretched in a dive.
  ctx.strokeStyle = shirt; ctx.lineWidth = 7;
  for (const side of [-1, 1]) {
    let handX, handY;
    if (player.celebrate > 0) { handX = side * 19; handY = -72; }
    else if (player.dive > 0.2) { handX = side * 26; handY = -58; }
    else { handX = side * 17; handY = -34 + swing * side * 8; }
    ctx.beginPath(); ctx.moveTo(side * 11, -52); ctx.lineTo(handX, handY); ctx.stroke();
    ctx.fillStyle = player.skin;
    ctx.beginPath(); ctx.arc(handX, handY, 4, 0, 6.29); ctx.fill();
  }
  // Head and hair.
  ctx.fillStyle = player.skin;
  ctx.beginPath(); ctx.arc(0, -66, 9.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = player.hair;
  ctx.beginPath(); ctx.arc(0, -69.5, 9.5, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
  ctx.restore();
  ctx.lineCap = 'butt';
  // Stamina bar under every outfield player: sprint cost is visible, not hidden.
  if (player.role !== 'GK') {
    ctx.fillStyle = 'rgba(8,18,30,0.75)'; ctx.fillRect(p.x - 13, p.y + 12, 26, 4);
    ctx.fillStyle = player.stamina > 0.35 ? '#7fe3ec' : '#e4572e';
    ctx.fillRect(p.x - 13, p.y + 12, 26 * clamp(player.stamina, 0, 1), 4);
  }
}

function drawBall(ctx, match) {
  const ball = match.ball;
  for (let i = 0; i < ball.trail.length; i++) {
    const t = ball.trail[i];
    const p = toScreen(t.x, t.y);
    ctx.fillStyle = `rgba(255,255,255,${i / ball.trail.length * 0.30})`;
    ctx.beginPath(); ctx.arc(p.x, p.y - t.z * 0.55, 3 + i * 0.45, 0, 6.29); ctx.fill();
  }
  const p = toScreen(ball.x, ball.y);
  const lift = ball.z * 0.55;
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 3, Math.max(5, 13 - ball.z * 0.03), 4.5, 0, 0, 6.29);
  ctx.fill();
  const r = 10.5 * depthScale(ball.y) + ball.z * 0.018;
  const grad = ctx.createRadialGradient(p.x - r * 0.35, p.y - lift - r * 0.4, r * 0.2, p.x, p.y - lift, r);
  grad.addColorStop(0, '#ffffff'); grad.addColorStop(1, '#c9d4dd');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(p.x, p.y - lift, r, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#22303e'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = '#22303e';
  for (const [ox, oy] of [[0, 0], [-0.62, -0.3], [0.62, -0.3], [-0.4, 0.55], [0.45, 0.5]]) {
    ctx.beginPath();
    ctx.arc(p.x + ox * r, p.y - lift + oy * r, r * 0.24, 0, 6.29);
    ctx.fill();
  }
}

function drawScoreboard(ctx, match) {
  const x = 26, y = 18, w = 408, h = 62;
  ctx.fillStyle = 'rgba(8,18,30,0.92)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = '800 25px system-ui, sans-serif';
  ctx.fillStyle = '#7fe3ec'; ctx.fillText('LAN', x + 58, y + 41);
  ctx.fillStyle = '#ffffff'; ctx.fillText(`${match.score[0]} – ${match.score[1]}`, x + 150, y + 41);
  ctx.fillStyle = '#ffb59d'; ctx.fillText('EMB', x + 240, y + 41);
  ctx.fillStyle = '#ffd166'; ctx.font = '800 27px ui-monospace, monospace';
  ctx.fillText(clockText(match), x + 345, y + 41);
  // No sub-label under the board: it sat unreadable over the crowd.
}

function drawHud(ctx, match) {
  drawScoreboard(ctx, match);
  // Bottom strip: controls, tactic and the active player's stamina.
  ctx.fillStyle = 'rgba(8,18,30,0.88)';
  ctx.fillRect(0, VIEW.height - 40, VIEW.width, 40);
  ctx.font = '600 16.5px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#e8f2fa';
  ctx.fillText('WASD move · Shift sprint · J / click pass · hold K shoot · L through ball · Space switch/tackle · 1-3 tactic', 24, VIEW.height - 14);
  const active = teamPlayers(match, 0)[match.activeIndex];
  if (active) {
    const bx = VIEW.width - 250;
    ctx.fillStyle = '#8fb6cc'; ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(`${active.name} stamina`, bx, VIEW.height - 25);
    ctx.fillStyle = '#22303e'; ctx.fillRect(bx, VIEW.height - 19, 150, 9);
    ctx.fillStyle = active.stamina > 0.35 ? '#7fe3ec' : '#e4572e';
    ctx.fillRect(bx, VIEW.height - 19, 150 * clamp(active.stamina, 0, 1), 9);
  }
  ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(8,18,30,0.85)';
  ctx.beginPath(); ctx.roundRect(VIEW.width - 196, 88, 172, 34, 9); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText(['BALANCED', 'HIGH PRESS', 'COUNTER'][match.tactic], VIEW.width - 38, 110);
  if (match.charge > 0) {
    const p = toScreen(match.ball.x, match.ball.y);
    ctx.fillStyle = '#22303e'; ctx.fillRect(p.x - 34, p.y - 86, 68, 10);
    ctx.fillStyle = match.charge > 0.85 ? '#e4572e' : '#ffd166';
    ctx.fillRect(p.x - 34, p.y - 86, 68 * match.charge, 10);
  }
  // Match feed: the last three events, so saves, tackles and goals stay visible.
  if (match.feed && match.feed.length) {
    ctx.textAlign = 'left'; ctx.font = '700 14px system-ui, sans-serif';
    match.feed.forEach((line, i) => {
      // Bottom-left, clear of the scoreboard, crowd and hoardings.
      ctx.fillStyle = 'rgba(8,18,30,0.82)';
      ctx.fillRect(26, VIEW.height - 118 + i * 24, 300, 21);
      ctx.fillStyle = '#ffd166';
      ctx.fillText(line, 34, VIEW.height - 103 + i * 24);
    });
  }
}

function drawBanner(ctx, match) {
  if (!match.banner || match.phase === 'play') return;
  const big = match.phase === 'goal' || match.phase === 'fulltime';
  ctx.fillStyle = big ? 'rgba(8,18,30,0.38)' : 'rgba(8,18,30,0.30)';
  ctx.fillRect(0, 282, VIEW.width, big ? 122 : 96);
  ctx.textAlign = 'center';
  ctx.font = `900 ${big ? 84 : 56}px system-ui, sans-serif`;
  ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(8,18,30,0.9)';
  ctx.strokeText(match.banner, VIEW.width / 2, big ? 352 : 332);
  ctx.fillStyle = match.phase === 'goal' ? '#ffd166' : '#ffffff';
  ctx.fillText(match.banner, VIEW.width / 2, big ? 352 : 332);
  if (match.bannerSub) {
    ctx.font = '700 26px system-ui, sans-serif'; ctx.fillStyle = '#e8f2fa';
    ctx.fillText(match.bannerSub, VIEW.width / 2, big ? 396 : 366);
  }
}

function drawMenu(ctx, match) {
  ctx.fillStyle = 'rgba(6,14,24,0.62)'; ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.font = '900 92px system-ui, sans-serif';
  ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(6,14,24,0.95)';
  ctx.strokeText('LANTERN LEAGUE', VIEW.width / 2, 252);
  ctx.fillStyle = '#ffd166'; ctx.fillText('LANTERN LEAGUE', VIEW.width / 2, 252);
  ctx.font = '700 30px system-ui, sans-serif'; ctx.fillStyle = '#ffffff';
  ctx.fillText('Lanterns vs Ember · six-a-side under the lights', VIEW.width / 2, 302);
  ctx.font = '600 22px system-ui, sans-serif'; ctx.fillStyle = '#cfe3f2';
  ctx.fillText('Shape a move: pass, press, sprint on stamina, and let the shot rise.', VIEW.width / 2, 346);
  ctx.fillStyle = '#0e7c86';
  ctx.beginPath(); ctx.roundRect(VIEW.width / 2 - 190, 392, 380, 66, 16); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3; ctx.stroke();
  ctx.font = '800 30px system-ui, sans-serif'; ctx.fillStyle = '#ffffff';
  ctx.fillText('CLICK OR PRESS ENTER', VIEW.width / 2, 435);
  ctx.font = '600 19px system-ui, sans-serif'; ctx.fillStyle = '#e8f2fa';
  ctx.fillText('WASD move · J pass · hold K shoot · L through ball · Space tackle · 1-3 tactic', VIEW.width / 2, 502);
}

function drawFullTimePanel(ctx, match) {
  const totalPossession = Math.max(1, match.possession[0] + match.possession[1]);
  const poss = Math.round(match.possession[0] / totalPossession * 100);
  const x = VIEW.width / 2 - 300, y = 452;
  ctx.fillStyle = 'rgba(8,18,30,0.94)';
  ctx.beginPath(); ctx.roundRect(x, y, 600, 172, 16); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff';
  ctx.font = '800 25px system-ui, sans-serif';
  ctx.fillText(`LANTERNS ${match.score[0]} – ${match.score[1]} EMBER`, VIEW.width / 2, y + 42);
  ctx.font = '600 21px system-ui, sans-serif'; ctx.fillStyle = '#cfe3f2';
  ctx.fillText(`Shots ${match.shots[0]} – ${match.shots[1]}   ·   Possession ${poss}% – ${100 - poss}%`, VIEW.width / 2, y + 82);
  ctx.fillStyle = '#ffd166'; ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText('Press Enter for the rematch', VIEW.width / 2, y + 122);
  ctx.font = '600 18px system-ui, sans-serif'; ctx.fillStyle = '#cfe3f2';
  ctx.fillText(`Passes ${match.passes[0]} – ${match.passes[1]}   ·   Tackles ${match.tackles[0]} – ${match.tackles[1]}   ·   Saves ${match.saves[0]} – ${match.saves[1]}`, VIEW.width / 2, y + 146);
}

function drawConfetti(ctx, match, dt) {
  for (const piece of match.confetti) {
    piece.x += piece.vx * dt; piece.y += piece.vy * dt; piece.vy += 190 * dt; piece.rot += piece.spin * dt;
    ctx.save(); ctx.translate(piece.x, piece.y); ctx.rotate(piece.rot);
    ctx.fillStyle = piece.colour; ctx.fillRect(-5, -3, 10, 6);
    ctx.restore();
  }
  match.confetti = match.confetti.filter((piece) => piece.y < VIEW.height + 20);
}

export function renderMatch(ctx, match, time, dt) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawStands(ctx, match, time);
  drawPitch(ctx);
  // Pass lane: the carrier's best option, so passing reads before the ball moves.
  if (match.phase === 'play' && match.ball.owner) {
    const receiver = bestPassOption(match, match.ball.owner);
    if (receiver) {
      const a = toScreen(match.ball.x, match.ball.y);
      const b = toScreen(receiver.x, receiver.y);
      ctx.strokeStyle = 'rgba(255,209,102,0.85)'; ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(b.x, b.y + 3, 22, 8, 0, 0, 6.29); ctx.stroke();
    }
  }
  const sorted = [...match.players].sort((a, b) => a.y - b.y);
  for (const player of sorted) drawPlayer(ctx, match, player, time);
  drawBall(ctx, match);
  drawConfetti(ctx, match, dt);
  drawHud(ctx, match);
  if (match.phase === 'menu') drawMenu(ctx, match);
  else drawBanner(ctx, match);
  if (match.phase === 'fulltime') drawFullTimePanel(ctx, match);
}
