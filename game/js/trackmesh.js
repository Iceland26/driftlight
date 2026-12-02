// trackmesh.js — builds a circuit's static layer once per track:
// ground, water, scenery, runoff, asphalt, kerbs, brake boards, the
// grandstand and the chequered start line, all pre-rendered to an
// offscreen canvas so the racing frame only blits one image.

import { nearestOnSpline, sampleAt } from './spline.js';
import { seededRandom } from './tracks.js';

/** Trace the closed centreline as a path on ctx. */
function traceCentreline(ctx, spline, ox, oy) {
  const pts = spline.points;
  ctx.beginPath();
  ctx.moveTo(pts[0].x - ox, pts[0].y - oy);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x - ox, pts[i].y - oy);
  ctx.closePath();
}

/** Stroke the centreline at a given width — the way road layers stack. */
function strokeRoad(ctx, spline, ox, oy, width, style) {
  traceCentreline(ctx, spline, ox, oy);
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

/** Scatter dusk trees off the road with long shadows, seeded per track. */
function drawTrees(ctx, track, spline, ox, oy, w, h) {
  const rand = seededRandom(track.seed);
  let placed = 0;
  for (let tries = 0; tries < 420 && placed < 130; tries++) {
    const x = rand() * w + ox;
    const y = rand() * h + oy;
    const near = nearestOnSpline(spline, x, y);
    if (near.dist < track.halfWidth + 46) continue;
    if (track.water) {
      const dx = (x - track.water.x) / track.water.rx;
      const dy = (y - track.water.y) / track.water.ry;
      if (dx * dx + dy * dy < 1.15) continue;
    }
    const r = 13 + rand() * 15;
    ctx.fillStyle = 'rgba(10,8,14,0.28)';
    ctx.beginPath();
    ctx.ellipse(x - ox + r * 0.9, y - oy + r * 1.1, r * 1.05, r * 0.5, 0.5, 0, Math.PI * 2);
    ctx.fill();
    const shades = ['#2c4023', '#38512c', '#476638'];
    for (let c = 0; c < 3; c++) {
      ctx.fillStyle = shades[c];
      ctx.beginPath();
      ctx.arc(x - ox + (rand() - 0.5) * r, y - oy + (rand() - 0.5) * r, r * (0.95 - c * 0.22), 0, Math.PI * 2);
      ctx.fill();
    }
    placed++;
  }
}

/** Tyre stacks on the outsides of the hard corners. */
function drawTyreStacks(ctx, spline, ox, oy, halfWidth) {
  const pts = spline.points;
  ctx.lineCap = 'round';
  for (let i = 0; i < pts.length; i += 7) {
    const p = pts[i];
    if (Math.abs(p.curv) < 0.0058) continue;
    const side = -Math.sign(p.curv);
    const nx = -p.ty * side;
    const ny = p.tx * side;
    const x = p.x + nx * (halfWidth + 17) - ox;
    const y = p.y + ny * (halfWidth + 17) - oy;
    ctx.fillStyle = '#d8d2c4';
    ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c33d2e';
    ctx.beginPath(); ctx.arc(x, y, 4.4, 0, Math.PI * 2); ctx.fill();
  }
}

/** Ember-and-cream kerbs painted along the apex edges of corners. */
function drawKerbs(ctx, spline, ox, oy, halfWidth) {
  const pts = spline.points;
  ctx.lineCap = 'butt';
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (Math.abs(p.curv) < 0.0042) continue;
    const q = pts[(i + 1) % pts.length];
    const band = Math.floor(p.len / 15) % 2 === 0;
    ctx.strokeStyle = band ? '#ff7a29' : '#f5e9d0';
    ctx.lineWidth = 8;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(p.x - p.ty * side * (halfWidth - 2) - ox, p.y + p.tx * side * (halfWidth - 2) - oy);
      ctx.lineTo(q.x - q.ty * side * (halfWidth - 2) - ox, q.y + q.tx * side * (halfWidth - 2) - oy);
      ctx.stroke();
    }
  }
}

/** Small trackside boards marking where the braking zones begin. */
function drawBrakeBoards(ctx, spline, ox, oy, halfWidth) {
  const pts = spline.points;
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[(i - 8 + pts.length) % pts.length];
    if (Math.abs(prev.curv) > 0.004 || Math.abs(pts[i].curv) <= 0.004) continue;
    const back = sampleAt(spline, pts[i].len - 62);
    const side = -Math.sign(pts[i].curv) || 1;
    const x = back.x - back.ty * side * (halfWidth + 20) - ox;
    const y = back.y + back.tx * side * (halfWidth + 20) - oy;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(back.ty, back.tx));
    ctx.fillStyle = '#f5e9d0';
    ctx.fillRect(-3, -11, 6, 22);
    ctx.fillStyle = '#ff4d3d';
    ctx.fillRect(-3, -11, 6, 5);
    ctx.fillRect(-3, -2, 6, 5);
    ctx.fillRect(-3, 7, 6, 4);
    ctx.restore();
  }
}

/** The chequered start/finish band across the road at s = 0. */
function drawStartLine(ctx, spline, ox, oy, halfWidth) {
  const p = sampleAt(spline, 0);
  const ang = Math.atan2(p.ty, p.tx);
  ctx.save();
  ctx.translate(p.x - ox, p.y - oy);
  ctx.rotate(ang);
  const cols = 8;
  const rows = 3;
  const cw = (halfWidth * 2) / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#17130f' : '#f5e9d0';
      ctx.fillRect(-6 + r * 4.4, -halfWidth + c * cw, 4.4, cw);
    }
  }
  ctx.restore();
}

/** A grandstand block beside the main straight, crowd dots and all.
    It sits on whichever side of the road faces away from the circuit's
    centroid — the outside of the loop. */
function drawGrandstand(ctx, spline, ox, oy, halfWidth) {
  const p = sampleAt(spline, 320);
  const ang = Math.atan2(p.ty, p.tx);
  let cx0 = 0;
  let cy0 = 0;
  for (const q of spline.points) { cx0 += q.x; cy0 += q.y; }
  cx0 /= spline.points.length;
  cy0 /= spline.points.length;
  const d = halfWidth + 64;
  const candA = { x: p.x - p.ty * d, y: p.y + p.tx * d };
  const candB = { x: p.x + p.ty * d, y: p.y - p.tx * d };
  const pick = Math.hypot(candA.x - cx0, candA.y - cy0) > Math.hypot(candB.x - cx0, candB.y - cy0) ? candA : candB;
  const cx = pick.x - ox;
  const cy = pick.y - oy;
  const rand = seededRandom(42);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ang);
  ctx.fillStyle = 'rgba(10,8,14,0.30)';
  ctx.fillRect(-104, -22, 220, 62);
  ctx.fillStyle = '#5d4a3a';
  ctx.fillRect(-110, -30, 220, 56);
  ctx.fillStyle = '#ff7a29';
  ctx.fillRect(-110, -38, 220, 9);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 34; c++) {
      ctx.fillStyle = ['#f5e9d0', '#ffb03a', '#57b7e8', '#ef6f8f'][(rand() * 4) | 0];
      ctx.fillRect(-104 + c * 6.2, -24 + r * 12, 3.4, 5);
    }
  }
  ctx.restore();
}

/**
 * Render the whole static layer for a track. Returns the canvas plus the
 * world offset of its top-left corner, so callers can blit it under the
 * camera transform.
 */
export function buildTrackLayer(track, spline) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of spline.points) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const pad = track.halfWidth + 330;
  minX -= pad; minY -= pad; maxX += pad; maxY += pad;
  if (track.water) {
    minX = Math.min(minX, track.water.x - track.water.rx - 60);
    maxX = Math.max(maxX, track.water.x + track.water.rx + 60);
    minY = Math.min(minY, track.water.y - track.water.ry - 60);
    maxY = Math.max(maxY, track.water.y + track.water.ry + 60);
  }
  const w = Math.ceil(maxX - minX);
  const h = Math.ceil(maxY - minY);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // dusk ground: dusky sage falling to plum at the edges
  const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.75);
  grad.addColorStop(0, '#4a5741');
  grad.addColorStop(1, '#39304a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // harbour water with a lit shoreline
  if (track.water) {
    ctx.fillStyle = '#2c4a68';
    ctx.beginPath();
    ctx.ellipse(track.water.x - minX, track.water.y - minY, track.water.rx, track.water.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245,233,208,0.35)';
    ctx.lineWidth = 5;
    ctx.stroke();
  }

  drawTrees(ctx, track, spline, minX, minY, w, h);

  // road stack: dusty runoff, cream edge, warm-slate asphalt, faint sheen
  strokeRoad(ctx, spline, minX, minY, track.halfWidth * 2 + 46, '#57604a');
  strokeRoad(ctx, spline, minX, minY, track.halfWidth * 2 + 8, '#d9cdb2');
  strokeRoad(ctx, spline, minX, minY, track.halfWidth * 2, '#3b3f4a');
  strokeRoad(ctx, spline, minX, minY, track.halfWidth * 1.05, 'rgba(255,240,210,0.055)');

  // dashed centre line
  ctx.save();
  ctx.setLineDash([26, 36]);
  strokeRoad(ctx, spline, minX, minY, 3, 'rgba(245,233,208,0.20)');
  ctx.restore();

  drawKerbs(ctx, spline, minX, minY, track.halfWidth);
  drawTyreStacks(ctx, spline, minX, minY, track.halfWidth);
  drawBrakeBoards(ctx, spline, minX, minY, track.halfWidth);
  drawStartLine(ctx, spline, minX, minY, track.halfWidth);
  drawGrandstand(ctx, spline, minX, minY, track.halfWidth);

  return { canvas, minX, minY, width: w, height: h };
}
