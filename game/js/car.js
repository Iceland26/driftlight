// car.js — the eight DRIFTLIGHT cars: definitions, silhouettes, factory.
//
// The player picks one of the first three; rivals drive all eight. Each
// car is a distinct top-down silhouette drawn in code (no sprites) with
// its own pace: top speed, acceleration, grip, steering and engine pitch.

export const CAR_DEFS = [
  { id: 'kestrel', name: 'KESTREL', shape: 'wedge', color: '#ff7a29', dark: '#a34a12', accent: '#fff3d6', topSpeed: 600, accel: 340, grip: 11, turn: 3.1, pitch: 1.0, player: true },
  { id: 'boulder', name: 'BOULDER', shape: 'hatch', color: '#f5e9d0', dark: '#9a8a68', accent: '#ff7a29', topSpeed: 548, accel: 320, grip: 14, turn: 2.9, pitch: 0.82, player: true },
  { id: 'vanta', name: 'VANTA', shape: 'gt', color: '#2e2a4a', dark: '#17142a', accent: '#ffb03a', topSpeed: 648, accel: 330, grip: 8.5, turn: 3.3, pitch: 1.12, player: true },
  { id: 'comet', name: 'COMET', shape: 'oval', color: '#57b7e8', dark: '#2a6d94', accent: '#ffffff', topSpeed: 585, accel: 325, grip: 11.5, turn: 3.0, pitch: 0.95 },
  { id: 'dartline', name: 'DARTLINE', shape: 'arrow', color: '#a8e063', dark: '#5d8a35', accent: '#20301a', topSpeed: 592, accel: 375, grip: 10, turn: 3.2, pitch: 1.05 },
  { id: 'pico', name: 'PICO', shape: 'bubble', color: '#b388ff', dark: '#6d4fa3', accent: '#ffffff', topSpeed: 540, accel: 350, grip: 13, turn: 3.5, pitch: 1.2 },
  { id: 'mammoth', name: 'MAMMOTH', shape: 'slab', color: '#ef6f8f', dark: '#94405a', accent: '#fff3d6', topSpeed: 562, accel: 300, grip: 12, turn: 2.6, pitch: 0.78 },
  { id: 'zephyr', name: 'ZEPHYR', shape: 'barchetta', color: '#f2c230', dark: '#9a7a14', accent: '#7a4a12', topSpeed: 626, accel: 345, grip: 9.5, turn: 3.25, pitch: 1.08 },
];

/** Fresh mutable state for one car on the grid. */
export function createCar(def, x, y, angle, isPlayer) {
  return {
    def, x, y, angle,
    vx: 0, vy: 0,
    speed: 0, slip: 0, drifting: false,
    offroad: false, scraping: false, steerVis: 0,
    isPlayer: !!isPlayer,
    // race bookkeeping (owned by race.js)
    sIndex: 0, sRaw: 0, progress: 0, lap: 1,
    lapStart: 0, lastLap: 0, bestLap: 0,
    finished: false, finishTime: 0, position: 8,
    // ai bookkeeping (owned by ai.js)
    skill: 1, wobblePhase: Math.random() * 6.28, bandFactor: 1,
  };
}

/** Body outline path per silhouette kind, centred on origin, facing +x. */
function bodyPath(ctx, shape) {
  ctx.beginPath();
  switch (shape) {
    case 'wedge':
      ctx.moveTo(25, 0); ctx.lineTo(8, -9); ctx.lineTo(-19, -11); ctx.lineTo(-24, -5);
      ctx.lineTo(-24, 5); ctx.lineTo(-19, 11); ctx.lineTo(8, 9); ctx.closePath();
      break;
    case 'hatch':
      ctx.moveTo(21, -8); ctx.lineTo(23, 0); ctx.lineTo(21, 8); ctx.lineTo(12, 12);
      ctx.lineTo(-20, 12); ctx.lineTo(-24, 7); ctx.lineTo(-24, -7); ctx.lineTo(-20, -12);
      ctx.lineTo(12, -12); ctx.closePath();
      break;
    case 'gt':
      ctx.moveTo(26, 0); ctx.lineTo(14, -7); ctx.lineTo(-6, -9); ctx.lineTo(-22, -7);
      ctx.lineTo(-25, 0); ctx.lineTo(-22, 7); ctx.lineTo(-6, 9); ctx.lineTo(14, 7);
      ctx.closePath();
      break;
    case 'arrow':
      ctx.moveTo(27, 0); ctx.lineTo(4, -7); ctx.lineTo(-16, -9); ctx.lineTo(-22, -4);
      ctx.lineTo(-22, 4); ctx.lineTo(-16, 9); ctx.lineTo(4, 7); ctx.closePath();
      break;
    case 'bubble':
      ctx.moveTo(19, 0); ctx.bezierCurveTo(19, -10, 8, -12, -4, -11);
      ctx.bezierCurveTo(-16, -10, -19, -6, -19, 0);
      ctx.bezierCurveTo(-19, 6, -16, 10, -4, 11);
      ctx.bezierCurveTo(8, 12, 19, 10, 19, 0);
      break;
    case 'slab':
      ctx.moveTo(23, -11); ctx.lineTo(25, 0); ctx.lineTo(23, 11); ctx.lineTo(-22, 12);
      ctx.lineTo(-25, 6); ctx.lineTo(-25, -6); ctx.lineTo(-22, -12); ctx.closePath();
      break;
    case 'barchetta':
      ctx.moveTo(25, 0); ctx.lineTo(12, -8); ctx.lineTo(-10, -10); ctx.lineTo(-23, -6);
      ctx.lineTo(-24, 0); ctx.lineTo(-23, 6); ctx.lineTo(-10, 10); ctx.lineTo(12, 8);
      ctx.closePath();
      break;
    default: // oval
      ctx.moveTo(24, 0); ctx.bezierCurveTo(22, -9, 8, -11, -6, -11);
      ctx.bezierCurveTo(-20, -11, -24, -6, -24, 0);
      ctx.bezierCurveTo(-24, 6, -20, 11, -6, 11);
      ctx.bezierCurveTo(8, 11, 22, 9, 24, 0);
  }
}

/**
 * Draw one car at the origin facing +x (caller translates/rotates).
 * steerVis (-1..1) turns the front wheels; alpha < 1 draws the ghost.
 */
export function drawCarBody(ctx, def, steerVis, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  // wheels
  ctx.fillStyle = '#14100d';
  const wy = def.shape === 'slab' ? 11.5 : 10.5;
  for (const [wx, wyy, front] of [[15, -wy, 1], [15, wy, 1], [-16, -wy, 0], [-16, wy, 0]]) {
    ctx.save();
    ctx.translate(wx, wyy);
    if (front) ctx.rotate(steerVis * 0.38);
    ctx.fillRect(-4.5, -2.4, 9, 4.8);
    ctx.restore();
  }
  // body with a darker under-skirt pass for depth
  bodyPath(ctx, def.shape);
  ctx.fillStyle = def.dark;
  ctx.fill();
  ctx.save();
  ctx.translate(-1.5, -1.5);
  bodyPath(ctx, def.shape);
  ctx.fillStyle = def.color;
  ctx.fill();
  ctx.restore();
  // centre stripe in the accent colour
  ctx.fillStyle = def.accent;
  if (def.shape === 'bubble') ctx.fillRect(-14, -2.4, 26, 4.8);
  else ctx.fillRect(-20, -2.4, 40, 4.8);
  // cockpit: an open barchetta shows a dark tub, the rest a glasshouse
  ctx.fillStyle = def.shape === 'barchetta' ? '#241a10' : 'rgba(16,20,32,0.88)';
  ctx.beginPath();
  ctx.ellipse(def.shape === 'gt' ? -4 : 0, 0, def.shape === 'bubble' ? 7 : 9, 6.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // headlights and taillights
  ctx.fillStyle = '#fff6cf';
  ctx.fillRect(21.5, -7.5, 3, 3.6);
  ctx.fillRect(21.5, 3.9, 3, 3.6);
  ctx.fillStyle = '#ff4d3d';
  ctx.fillRect(-24.5, -7.5, 2.6, 3.6);
  ctx.fillRect(-24.5, 3.9, 2.6, 3.6);
  ctx.restore();
}

/** Speed in km/h for the HUD readout, from px/s. */
export function kmh(speedPx) {
  return Math.round(speedPx * 0.32);
}
