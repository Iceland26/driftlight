// ai.js — the seven rival drivers.
//
// Each rival steers for a point on the racing line ahead, brakes for the
// curvature it can see coming, avoids the cars around it, and drifts the
// hairpins. Pacing is rubber-banded inside a tight, honest band (±4%)
// against the player's progress, so the pack stays close for a whole
// race without ever handing anyone a win they did not drive for.

import { sampleAt, wrapDelta } from './spline.js';

/** Cornering speed the curvature at a point allows, in px/s. */
function cornerSpeed(curv) {
  return Math.min(720, Math.max(140, 3.4 / (Math.abs(curv) + 0.0016)));
}

/**
 * Fill and return the car's own controls object for this step — kept on
 * the car, never shared, so a snapshot taken by the caller survives the
 * other cars' calls. race gives the player's progress for the band.
 */
export function computeAIControls(car, spline, halfWidth, cars, playerProgress, time) {
  const scratch = car.aiControls ??= { throttle: false, brake: false, steer: 0, handbrake: false };
  const def = car.def;
  const band = rubberBand(car, playerProgress);
  car.bandFactor = band;
  const speedCap = def.topSpeed * car.skill * band;

  // aim at the racing line a look-ahead ahead: apex offset leans into
  // the corner by the curvature there
  const look = car.sRaw + 64 + car.speed * 0.52;
  const target = sampleAt(spline, look);
  const apex = Math.max(-1, Math.min(1, -target.curv * 2600)) * (halfWidth - 19);
  let tx = target.x - target.ty * apex;
  let ty = target.y + target.tx * apex;

  // pack avoidance: a slower car close ahead pushes the aim sideways
  let lift = false;
  for (const other of cars) {
    if (other === car) continue;
    const ahead = wrapDelta(spline.totalLength, car.sRaw, other.sRaw);
    if (ahead < 4 || ahead > 95) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 62) continue;
    const side = (dx * -Math.sin(car.angle) + dy * Math.cos(car.angle)) >= 0 ? -1 : 1;
    tx += -Math.sin(car.angle) * side * 26;
    ty += Math.cos(car.angle) * side * 26;
    if (ahead < 40 && other.speed < car.speed) lift = true;
  }

  const desired = Math.atan2(ty - car.y, tx - car.x);
  let diff = desired - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const wobble = Math.sin(time * 1.7 + car.wobblePhase) * 0.045;
  scratch.steer = Math.max(-1, Math.min(1, diff * 2.3 + wobble));

  // braking honesty: the slowest corner visible within braking reach
  // sets this step's target speed
  let targetSpeed = speedCap;
  for (const probe of [30, 80, 140, 210]) {
    const aheadPoint = sampleAt(spline, car.sRaw + probe + car.speed * 0.3);
    const allowed = Math.sqrt(cornerSpeed(aheadPoint.curv) ** 2 + 2 * 400 * probe);
    targetSpeed = Math.min(targetSpeed, allowed);
  }
  if (car.offroad) targetSpeed = Math.min(targetSpeed, 260);

  scratch.throttle = car.speed < targetSpeed * 0.99 && !lift;
  scratch.brake = car.speed > targetSpeed * 1.05;
  if (lift && car.speed > 120) scratch.brake = true;

  // rivals drift the hard hairpins: handbrake when the corner ahead is
  // tight and they arrive carrying real speed
  const aheadCurv = sampleAt(spline, car.sRaw + 90).curv;
  scratch.handbrake = Math.abs(aheadCurv) > 0.0092 && car.speed > 235 && car.skill > 0.9;

  return scratch;
}

/** The bounded rubber band: ±4% of pace, fading in past ~5 s of gap. */
function rubberBand(car, playerProgress) {
  const gap = playerProgress - car.progress; // + means the player leads
  if (gap > 320) return 1 + Math.min(0.04, (gap - 320) / 9000);
  if (gap < -320) return 1 - Math.min(0.04, (-gap - 320) / 9000);
  return 1;
}
