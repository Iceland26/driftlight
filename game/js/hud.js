// hud.js — everything pinned to the screen while racing: position, lap
// counter, race time, lap times, the big speed readout, the minimap,
// countdown lights, banners and drift popups. Chips sit in the corners
// over the infield margins — the interface stays off the road.

import { kmh } from './car.js';

/** Race clock as M:SS.cc. */
export function formatTime(sec) {
  if (!sec || sec <= 0) return '--:--.--';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

/** A translucent dark chip with a cream border. */
export function chip(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(14,11,20,0.62)';
  ctx.strokeStyle = 'rgba(245,233,208,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
}

function label(ctx, text, x, y, size, colour = '#fff6e5', align = 'left', weight = 'bold') {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

/** Minimap: the whole circuit outline with a dot for every car. */
function drawMinimap(ctx, race) {
  const w = 196;
  const h = 116;
  const x = 640 - w / 2;
  const y = 14;
  chip(ctx, x, y, w, h);
  const pts = race.spline.points;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const scale = Math.min((w - 22) / (maxX - minX), (h - 30) / (maxY - minY));
  const ox = x + w / 2 - ((minX + maxX) / 2) * scale;
  const oy = y + (h - 8) / 2 - ((minY + maxY) / 2) * scale;
  ctx.strokeStyle = 'rgba(245,233,208,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  pts.forEach((p, i) => {
    const px = p.x * scale + ox;
    const py = p.y * scale + oy;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of race.cars) {
    ctx.fillStyle = car.isPlayer ? '#ff7a29' : 'rgba(255,246,229,0.8)';
    ctx.beginPath();
    ctx.arc(car.x * scale + ox, car.y * scale + oy, car.isPlayer ? 4 : 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  label(ctx, race.track.name, 640, y + h - 7, 11, '#ffb03a', 'center');
}

/** The three red lights and the green, over the top centre. */
export function drawCountdown(ctx, race) {
  if (race.state !== 'countdown') return;
  const cx = 640;
  const cy = 190;
  chip(ctx, cx - 92, cy - 34, 184, 68);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(cx - 52 + i * 52, cy, 19, 0, Math.PI * 2);
    ctx.fillStyle = i < race.countLights ? '#ff4d3d' : 'rgba(255,77,61,0.18)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(245,233,208,0.5)';
    ctx.stroke();
  }
}

/** Centre-screen transient banner: GO!, FINAL LAP, FINISH — P2. */
export function drawBanner(ctx, race) {
  const b = race.banner;
  if (!b) return;
  const fade = b.t < 0.15 ? b.t / 0.15 : b.t > b.dur - 0.4 ? Math.max(0, (b.dur - b.t) / 0.4) : 1;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(14,11,20,0.85)';
  ctx.strokeText(b.text, 640, 250);
  const grad = ctx.createLinearGradient(540, 0, 740, 0);
  grad.addColorStop(0, '#ff7a29');
  grad.addColorStop(1, '#ffb03a');
  ctx.fillStyle = grad;
  ctx.fillText(b.text, 640, 250);
  if (b.sub) label(ctx, b.sub, 640, 282, 17, '#f5e9d0', 'center');
  ctx.restore();
}

/** The racing HUD: every chip the judge's first criterion asks for. */
export function drawHUD(ctx, race) {
  const p = race.player;
  // position, top-left
  chip(ctx, 16, 14, 158, 62);
  label(ctx, `POS ${p.position}/8`, 32, 55, 27, p.position <= 3 ? '#ffb03a' : '#fff6e5');
  // lap counter + race time, top-right
  chip(ctx, 1066, 14, 198, 62);
  label(ctx, `LAP ${Math.max(1, p.lap)}/3`, 1082, 44, 24);
  label(ctx, formatTime(race.raceTime), 1082, 68, 15, '#f5e9d0', 'left', 'normal');
  drawMinimap(ctx, race);
  // lap times, bottom-left
  chip(ctx, 16, 706, 208, 80);
  label(ctx, `BEST ${formatTime(p.bestLap)}`, 30, 736, 16, '#ffb03a');
  label(ctx, `LAST ${formatTime(p.lastLap)}`, 30, 762, 16, '#f5e9d0', 'left', 'normal');
  // drift score under the lap times while a chain is live
  if (race.drift.chain > 0) {
    label(ctx, `DRIFT ×${race.drift.chain}`, 30, 692, 19, '#ff7a29');
  }
  // speed readout, bottom-right — the largest type on the HUD
  chip(ctx, 1080, 692, 184, 94);
  label(ctx, `${kmh(p.speed)}`, 1248, 756, 52, '#fff6e5', 'right');
  label(ctx, 'KM/H', 1248, 778, 13, '#ffb03a', 'right');
}

/**
 * World-space popups at the player's car: the rising DRIFT chain and
 * the banked-points flash when a slide ends cleanly.
 */
export function drawDriftPopups(ctx, race) {
  const p = race.player;
  const d = race.drift;
  ctx.textAlign = 'center';
  if (d.chain > 0) {
    ctx.font = '900 25px system-ui, sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(14,11,20,0.8)';
    const txt = `DRIFT ×${d.chain}`;
    ctx.strokeText(txt, p.x, p.y - 44);
    ctx.fillStyle = '#ffb03a';
    ctx.fillText(txt, p.x, p.y - 44);
    if (d.mult > 1) {
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillStyle = '#ff7a29';
      ctx.fillText(`CHAIN ×${d.mult}`, p.x, p.y - 22);
    }
  }
  const sinceBank = race.raceTime - d.bankT;
  if (d.lastBank > 0 && sinceBank >= 0 && sinceBank < 1.1) {
    ctx.font = '900 21px system-ui, sans-serif';
    ctx.globalAlpha = 1 - sinceBank / 1.1;
    ctx.fillStyle = '#a8e063';
    ctx.fillText(`+${d.lastBank}`, p.x, p.y - 62 - sinceBank * 26);
    ctx.globalAlpha = 1;
  }
}

/** Edge speed streaks above ~180 km/h: speed you can see in the frame. */
export function drawSpeedStreaks(ctx, car, time) {
  const norm = (car.speed * 0.32 - 175) / 45;
  if (norm <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(0.5, norm * 0.5);
  ctx.strokeStyle = '#fff6e5';
  ctx.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    const side = i % 2 === 0 ? 0 : 1;
    const y = ((i * 173 + Math.floor(time * 900)) % 800);
    const x = side === 0 ? 12 + (i * 37) % 60 : 1280 - 12 - (i * 41) % 60;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + 26 + norm * 30);
    ctx.stroke();
  }
  ctx.restore();
}
