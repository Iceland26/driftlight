// screens.js — the cabinet front-end and the paper after a race:
// title/car/track select over the attract race, the pause overlay, the
// results table, GP standings and the champion screen. Mouse clicks are
// reported back to main.js through the regions list each draw fills.

import { CAR_DEFS, drawCarBody } from './car.js';
import { TRACKS, GP_POINTS } from './tracks.js';
import { formatTime, chip } from './hud.js';

const CREAM = '#fff6e5';
const EMBER = '#ff7a29';
const GOLD = '#ffb03a';

function text(ctx, str, x, y, size, colour = CREAM, align = 'left', weight = 'bold') {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(13,10,19,0.78)';
  ctx.strokeStyle = 'rgba(245,233,208,0.4)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
}

/** One labelled stat bar, value 0..1. */
function statBar(ctx, labelText, value, x, y, w) {
  text(ctx, labelText, x, y + 4, 11, '#f5e9d0', 'left', 'bold');
  ctx.fillStyle = 'rgba(245,233,208,0.18)';
  ctx.fillRect(x + 36, y - 5, w, 9);
  ctx.fillStyle = EMBER;
  ctx.fillRect(x + 36, y - 5, w * Math.max(0.05, Math.min(1, value)), 9);
}

/** The DRIFTLIGHT logotype: layered stroke, ember-to-gold fill. */
function drawLogotype(ctx, cx, y) {
  ctx.font = '900 96px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(10,7,14,0.9)';
  ctx.strokeText('DRIFTLIGHT', cx, y);
  const grad = ctx.createLinearGradient(cx - 300, 0, cx + 300, 0);
  grad.addColorStop(0, EMBER);
  grad.addColorStop(0.55, GOLD);
  grad.addColorStop(1, '#ffe9b0');
  ctx.fillStyle = grad;
  ctx.fillText('DRIFTLIGHT', cx, y);
}

/** A circuit's silhouette as a line drawing inside a card. */
function drawTrackSilhouette(ctx, track, x, y, w, h) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [px, py] of track.points) {
    minX = Math.min(minX, px); maxX = Math.max(maxX, px);
    minY = Math.min(minY, py); maxY = Math.max(maxY, py);
  }
  const scale = Math.min((w - 16) / (maxX - minX), (h - 16) / (maxY - minY));
  const ox = x + w / 2 - ((minX + maxX) / 2) * scale;
  const oy = y + h / 2 - ((minY + maxY) / 2) * scale;
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  track.points.forEach(([px, py], i) => {
    if (i === 0) ctx.moveTo(px * scale + ox, py * scale + oy);
    else ctx.lineTo(px * scale + ox, py * scale + oy);
  });
  ctx.closePath();
  ctx.stroke();
}

const CONTROLS = [
  ['UP · W', 'Accelerate'], ['DOWN · S', 'Brake · reverse'],
  ['LEFT RIGHT', 'Steer · or A D'], ['SPACE', 'Handbrake — drift'],
  ['P · ESC', 'Pause'], ['ENTER', 'Confirm · restart'],
  ['R', 'Restart race'], ['M', 'Mute'],
];

/**
 * Title / select screen. sel = { car, track } indices; regions collects
 * the clickable cards and buttons for main.js.
 */
export function drawTitleScreen(ctx, sel, regions, pulse) {
  ctx.fillStyle = 'rgba(10,8,16,0.52)';
  ctx.fillRect(0, 0, 1280, 800);
  drawLogotype(ctx, 640, 118);
  text(ctx, 'D R I F T   G R A N D   P R I X', 640, 152, 19, GOLD, 'center');
  ctx.font = 'italic 19px system-ui, sans-serif';
  ctx.fillStyle = '#f5e9d0';
  ctx.textAlign = 'center';
  ctx.fillText('Brake early. Drift everything. Beat your own ghost.', 640, 184);

  text(ctx, 'CHOOSE YOUR CAR', 55, 228, 15, GOLD);
  CAR_DEFS.filter((d) => d.player).forEach((def, i) => {
    const x = 55 + i * 410;
    const y = 240;
    panel(ctx, x, y, 350, 148);
    if (sel.car === i) {
      ctx.strokeStyle = EMBER;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.roundRect(x, y, 350, 148, 14);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(x + 86, y + 62);
    ctx.rotate(-0.42);
    ctx.scale(2.3, 2.3);
    drawCarBody(ctx, def, 0.3);
    ctx.restore();
    text(ctx, def.name, x + 168, y + 44, 23, CREAM);
    statBar(ctx, 'SPD', (def.topSpeed - 500) / 160, x + 168, y + 72, 118);
    statBar(ctx, 'GRP', (def.grip - 7) / 8, x + 168, y + 96, 118);
    statBar(ctx, 'ACC', (def.accel - 280) / 110, x + 168, y + 120, 118);
    text(ctx, def.id === 'kestrel' ? 'balanced all-rounder' : def.id === 'boulder' ? 'huge grip, forgiving' : 'fastest, loose rear', x + 20, y + 132, 13, '#f5e9d0', 'left', 'normal');
    regions.push({ x, y, w: 350, h: 148, action: { type: 'car', index: i } });
  });

  text(ctx, 'CIRCUITS — THE GRAND PRIX RUNS ALL THREE', 55, 424, 15, GOLD);
  TRACKS.forEach((track, i) => {
    const x = 55 + i * 410;
    const y = 436;
    panel(ctx, x, y, 350, 118);
    if (sel.track === i) {
      ctx.strokeStyle = EMBER;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.roundRect(x, y, 350, 118, 14);
      ctx.stroke();
    }
    drawTrackSilhouette(ctx, track, x + 12, y + 10, 120, 98);
    text(ctx, track.name, x + 146, y + 40, 19, CREAM);
    ctx.font = 'normal 12.5px system-ui, sans-serif';
    ctx.fillStyle = '#f5e9d0';
    ctx.textAlign = 'left';
    const words = track.tagline.split(' ');
    let line = '';
    let ly = y + 62;
    for (const word of words) {
      if ((line + word).length > 24) { ctx.fillText(line, x + 146, ly); ly += 16; line = ''; }
      line += word + ' ';
    }
    ctx.fillText(line, x + 146, ly);
    regions.push({ x, y, w: 350, h: 118, action: { type: 'track', index: i } });
  });

  // controls table
  panel(ctx, 55, 584, 350, 168);
  text(ctx, 'CONTROLS', 75, 616, 14, GOLD);
  CONTROLS.forEach(([key, action], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 75 + col * 172;
    const y = 646 + row * 27;
    text(ctx, key, x, y, 12.5, EMBER);
    text(ctx, action, x, y + 13, 11, '#f5e9d0', 'left', 'normal');
  });

  // start buttons
  const glow = 0.75 + Math.sin(pulse * 4) * 0.25;
  ctx.fillStyle = `rgba(255,122,41,${glow})`;
  ctx.beginPath();
  ctx.roundRect(465, 584, 760, 74, 12);
  ctx.fill();
  text(ctx, 'ENTER — START GRAND PRIX', 845, 631, 27, '#1c1108', 'center', '900');
  regions.push({ x: 465, y: 584, w: 760, h: 74, action: { type: 'start-gp' } });
  ctx.strokeStyle = 'rgba(245,233,208,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(465, 674, 760, 62, 12);
  ctx.stroke();
  text(ctx, `QUICK RACE — ${TRACKS[sel.track].name} ONLY`, 845, 712, 19, CREAM, 'center');
  regions.push({ x: 465, y: 674, w: 760, h: 62, action: { type: 'quick' } });
  text(ctx, '3 races · 3 laps each · points 10-8-6-5-4-3-2-1 · your best lap races you as a ghost', 845, 768, 13.5, '#f5e9d0', 'center', 'normal');
}

/** Pause overlay with resume / restart / title buttons. */
export function drawPauseScreen(ctx, regions) {
  ctx.fillStyle = 'rgba(8,6,13,0.66)';
  ctx.fillRect(0, 0, 1280, 800);
  text(ctx, 'PAUSED', 640, 300, 58, CREAM, 'center', '900');
  const rows = [
    ['RESUME', { type: 'resume' }],
    ['RESTART RACE', { type: 'restart' }],
    ['QUIT TO TITLE', { type: 'quit' }],
  ];
  rows.forEach(([labelText, action], i) => {
    const y = 348 + i * 72;
    panel(ctx, 490, y, 300, 56);
    text(ctx, labelText, 640, y + 37, 19, CREAM, 'center');
    regions.push({ x: 490, y, w: 300, h: 56, action });
  });
  text(ctx, 'P / ESC resume · R restart', 640, 600, 14, '#f5e9d0', 'center', 'normal');
}

/** Results: big position, the full table, drift score, ghost verdict. */
export function drawResultsScreen(ctx, race, isGP) {
  panel(ctx, 250, 92, 780, 616);
  text(ctx, `RESULTS — ${race.track.name}`, 640, 148, 30, GOLD, 'center', '900');
  const p = race.player;
  text(ctx, `P${p.position}`, 310, 226, 64, EMBER, 'left', '900');
  text(ctx, `best lap ${formatTime(p.bestLap)}`, 312, 256, 16, '#f5e9d0', 'left', 'normal');
  const rows = race.results();
  rows.forEach((row, i) => {
    const y = 292 + i * 38;
    if (row.isPlayer) {
      ctx.fillStyle = 'rgba(255,122,41,0.20)';
      ctx.fillRect(278, y - 26, 724, 34);
    }
    text(ctx, `${row.position}`, 330, y, 18, row.isPlayer ? EMBER : CREAM, 'center');
    text(ctx, row.name, 380, y, 18, row.isPlayer ? EMBER : CREAM);
    text(ctx, formatTime(row.bestLap), 700, y, 16, '#f5e9d0', 'left', 'normal');
    if (isGP) text(ctx, `+${GP_POINTS[row.position - 1]} pts`, 880, y, 16, GOLD);
  });
  const dy = 292 + 8 * 38 + 14;
  text(ctx, `DRIFT SCORE  ${race.drift.banked.toLocaleString('en-US')}`, 640, dy, 19, EMBER, 'center');
  const verdict = race.ghostVerdict();
  if (verdict) text(ctx, verdict, 640, dy + 30, 16, GOLD, 'center');
  text(ctx, isGP ? 'ENTER — CONTINUE' : 'ENTER — BACK TO TITLE', 640, dy + 74, 17, CREAM, 'center');
}

/** Championship table between GP races. */
export function drawStandingsScreen(ctx, gp, raceIndex) {
  panel(ctx, 330, 110, 620, 580);
  text(ctx, 'GRAND PRIX STANDINGS', 640, 168, 29, GOLD, 'center', '900');
  text(ctx, `after race ${raceIndex} of 3`, 640, 198, 15, '#f5e9d0', 'center', 'normal');
  const rows = CAR_DEFS
    .map((def) => ({ def, pts: gp.points.get(def.id) || 0 }))
    .sort((a, b) => b.pts - a.pts);
  rows.forEach((row, i) => {
    const y = 248 + i * 44;
    const isPlayer = row.def.id === gp.playerDefId;
    if (isPlayer) {
      ctx.fillStyle = 'rgba(255,122,41,0.20)';
      ctx.fillRect(358, y - 28, 564, 38);
    }
    text(ctx, `${i + 1}`, 420, y, 19, isPlayer ? EMBER : CREAM, 'center');
    text(ctx, row.def.name, 470, y, 19, isPlayer ? EMBER : CREAM);
    text(ctx, `${row.pts}`, 850, y, 19, GOLD, 'right');
  });
  text(ctx, 'ENTER — NEXT RACE', 640, 640, 17, CREAM, 'center');
}

/** The champion screen after race 3 of the Grand Prix. */
export function drawChampionScreen(ctx, gp) {
  panel(ctx, 330, 92, 620, 616);
  // a trophy drawn in code: cup, handles, stem
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(590, 150); ctx.lineTo(690, 150); ctx.lineTo(690, 196);
  ctx.bezierCurveTo(690, 240, 664, 258, 652, 262); ctx.lineTo(628, 262);
  ctx.bezierCurveTo(616, 258, 590, 240, 590, 196); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.arc(584, 178, 17, 0, Math.PI * 2); ctx.strokeStyle = GOLD; ctx.lineWidth = 7; ctx.stroke();
  ctx.beginPath(); ctx.arc(696, 178, 17, 0, Math.PI * 2); ctx.stroke();
  ctx.fillRect(630, 262, 20, 22);
  ctx.fillRect(606, 284, 68, 10);
  const rows = CAR_DEFS
    .map((def) => ({ def, pts: gp.points.get(def.id) || 0 }))
    .sort((a, b) => b.pts - a.pts);
  const winner = rows[0];
  text(ctx, 'CHAMPION', 640, 348, 24, GOLD, 'center');
  text(ctx, winner.def.name, 640, 398, 44, winner.def.id === gp.playerDefId ? EMBER : CREAM, 'center', '900');
  rows.forEach((row, i) => {
    const y = 448 + i * 30;
    const isPlayer = row.def.id === gp.playerDefId;
    text(ctx, `${i + 1}  ${row.def.name}`, 470, y, 15.5, isPlayer ? EMBER : CREAM);
    text(ctx, `${row.pts} pts`, 810, y, 15.5, GOLD, 'right');
  });
  text(ctx, 'ENTER — NEW GRAND PRIX', 640, 680, 17, CREAM, 'center');
}
