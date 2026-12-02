// spline.js — closed-loop Catmull-Rom centreline for a circuit.
//
// Every other system (rendering, physics, AI, timing) talks to the track
// through the sampled spline built here: an array of points with unit
// tangents, cumulative arc length and curvature, plus nearest-point and
// arc-length lookups.

/** One sampled centreline point. */
export function splinePoint(x, y) {
  return { x, y, tx: 0, ty: 0, len: 0, curv: 0 };
}

/** Catmull-Rom interpolation between p1 and p2 with neighbours p0 and p3. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

/**
 * Build a sampled closed spline through control points [[x, y], ...].
 * Returns { points, totalLength } with tangents and curvature filled in.
 */
export function buildSpline(controlPoints, samplesPerSegment = 16) {
  const pts = controlPoints.map(([x, y]) => ({ x, y }));
  const n = pts.length;
  const points = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let j = 0; j < samplesPerSegment; j++) {
      const s = catmullRom(p0, p1, p2, p3, j / samplesPerSegment);
      points.push(splinePoint(s.x, s.y));
    }
  }
  const m = points.length;
  let total = 0;
  for (let i = 0; i < m; i++) {
    const a = points[i];
    const b = points[(i + 1) % m];
    total += Math.hypot(b.x - a.x, b.y - a.y);
    a.len = total - Math.hypot(b.x - a.x, b.y - a.y);
    // tangent from neighbours
    const prev = points[(i - 1 + m) % m];
    const next = points[(i + 1) % m];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const d = Math.hypot(dx, dy) || 1;
    a.tx = dx / d;
    a.ty = dy / d;
  }
  points.totalLength = total;
  // curvature: heading change per metre, smoothed over a short window
  const raw = new Array(m);
  for (let i = 0; i < m; i++) {
    const a = points[(i - 2 + m) % m];
    const b = points[(i + 2) % m];
    const cross = a.tx * b.ty - a.ty * b.tx;
    const dot = a.tx * b.tx + a.ty * b.ty;
    const segLen = Math.max(1, (b.len - a.len + total) % total);
    raw[i] = Math.atan2(cross, dot) / segLen;
  }
  for (let i = 0; i < m; i++) {
    let sum = 0;
    for (let k = -3; k <= 3; k++) sum += raw[(i + k + m) % m];
    points[i].curv = sum / 7;
  }
  return { points, totalLength: total };
}

/** Position and tangent at arc length s (wraps around the loop). */
export function sampleAt(spline, s) {
  const { points, totalLength } = spline;
  const wrapped = ((s % totalLength) + totalLength) % totalLength;
  // binary search for the segment holding s
  let lo = 0;
  let hi = points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (points[mid].len <= wrapped) lo = mid;
    else hi = mid - 1;
  }
  const a = points[lo];
  const b = points[(lo + 1) % points.length];
  const segLen = ((b.len - a.len + totalLength) % totalLength) || 1;
  const t = Math.min(1, Math.max(0, (wrapped - a.len) / segLen));
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    tx: a.tx + (b.tx - a.tx) * t,
    ty: a.ty + (b.ty - a.ty) * t,
    curv: a.curv + (b.curv - a.curv) * t,
    index: lo,
  };
}

/**
 * Nearest centreline point to (x, y). Pass the last known index as a hint
 * to search a local window first (the hot path while racing); without a
 * hint the whole loop is scanned (build-time use).
 * Returns { index, s, dist, lateral } — lateral is signed: positive is to
 * the left of the direction of travel.
 */
export function nearestOnSpline(spline, x, y, hintIndex = -1) {
  const { points, totalLength } = spline;
  const m = points.length;
  let best = -1;
  let bestD2 = Infinity;
  const scan = (from, to) => {
    for (let k = from; k <= to; k++) {
      const i = ((k % m) + m) % m;
      const dx = points[i].x - x;
      const dy = points[i].y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
  };
  if (hintIndex >= 0) {
    scan(hintIndex - 30, hintIndex + 30);
    // if the best sits at the window edge the car teleported: rescan all
    if (best === ((hintIndex - 30) % m + m) % m || best === (hintIndex + 30) % m) scan(0, m - 1);
  } else {
    scan(0, m - 1);
  }
  const p = points[best];
  const dx = x - p.x;
  const dy = y - p.y;
  const lateral = -p.ty * dx + p.tx * dy;
  return { index: best, s: p.len, dist: Math.sqrt(bestD2), lateral, totalLength };
}

/** Signed smallest difference between two arc lengths on the loop. */
export function wrapDelta(totalLength, from, to) {
  let d = (to - from) % totalLength;
  if (d > totalLength / 2) d -= totalLength;
  if (d < -totalLength / 2) d += totalLength;
  return d;
}
