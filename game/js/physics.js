// physics.js — DRIFTLIGHT's arcade driving model.
//
// Velocity is kept as a vector and split into forward and lateral parts
// in the car's own frame each step. Grip eats the lateral part; the
// handbrake stops it eating, so the rear steps out and the car drifts.
// Corners are priced honestly: arrive too hot and the car runs wide onto
// grass (heavy drag) or into the outside barrier (a spark-scraping scrub).

/**
 * Advance one car by dt seconds under controls
 * { throttle, brake, steer (-1..1), handbrake }.
 * surface = { offroad } as measured by race.js against the spline.
 */
export function stepCarPhysics(car, controls, dt, surface) {
  const def = car.def;
  const cos = Math.cos(car.angle);
  const sin = Math.sin(car.angle);
  let vf = car.vx * cos + car.vy * sin;   // forward speed
  let vl = -car.vx * sin + car.vy * cos;  // lateral speed (+ = left)

  // steering: authority grows with speed, flips in reverse; the
  // handbrake adds yaw so a slide can be held and steered
  const speedFactor = Math.min(1, Math.abs(vf) / 130) * Math.sign(vf || 1);
  let yaw = controls.steer * def.turn * speedFactor;
  if (controls.handbrake && Math.abs(vf) > 60) yaw *= 1.45;
  car.angle += yaw * dt;
  car.steerVis += (controls.steer - car.steerVis) * Math.min(1, dt * 10);

  // engine and brakes, with a soft approach to the car's top speed
  const band = car.bandFactor || 1;
  if (controls.throttle && !controls.handbrake) {
    const headroom = Math.max(0, 1 - Math.max(0, vf) / (def.topSpeed * band));
    vf += def.accel * (0.25 + 0.75 * headroom) * dt;
  }
  if (controls.brake) {
    if (vf > 12) vf -= 640 * dt;
    else vf = Math.max(-135, vf - 210 * dt);
  }
  if (controls.handbrake) vf -= vf * 0.5 * dt;

  // rolling + aero drag
  vf -= vf * 0.32 * dt + Math.sign(vf) * vf * vf * 0.00012 * dt * 60 * 0.016;

  // grass: brutal drag and a lower ceiling — the price of running wide
  if (surface.offroad) {
    vf -= vf * 1.5 * dt;
    if (vf > 235) vf = Math.max(235, vf - 900 * dt);
  }

  // grip: how much of the lateral velocity survives this step
  const gripRate = controls.handbrake ? 1.9 : surface.offroad ? 6.5 : def.grip;
  vl *= Math.exp(-gripRate * dt);
  if (!controls.handbrake && Math.abs(vf) < 4 && !controls.throttle) vl *= Math.exp(-14 * dt);

  const ncos = Math.cos(car.angle);
  const nsin = Math.sin(car.angle);
  car.vx = vf * ncos - vl * nsin;
  car.vy = vf * nsin + vl * ncos;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  car.speed = Math.hypot(car.vx, car.vy);
  car.slip = car.speed > 40 ? Math.atan2(Math.abs(vl), Math.abs(vf)) : 0;
  car.drifting = car.speed > 150 && car.slip > 0.21;
  car.offroad = surface.offroad;
}

/**
 * Clamp a car inside the barrier line for its nearest centreline point.
 * On corner outsides the barrier sits just past the kerb; elsewhere there
 * is a wide runoff. A touch sets car.scraping and scrubs speed.
 */
export function applyBarrier(car, nearest, splinePoint, halfWidth) {
  const curv = splinePoint.curv;
  const onOutside = Math.sign(nearest.lateral) === -Math.sign(curv) && Math.abs(curv) > 0.0035;
  const limit = halfWidth + (onOutside ? 15 : 74);
  if (Math.abs(nearest.lateral) <= limit) {
    car.scraping = false;
    return;
  }
  const nx = -splinePoint.ty;
  const ny = splinePoint.tx;
  const clamped = Math.sign(nearest.lateral) * limit;
  car.x = splinePoint.x + nx * clamped;
  car.y = splinePoint.y + ny * clamped;
  const vn = car.vx * nx + car.vy * ny;
  if (Math.sign(vn) === Math.sign(nearest.lateral)) {
    car.vx -= vn * nx;
    car.vy -= vn * ny;
    // a real impact scrubs pace; a gentle ride along the wall barely does
    if (Math.abs(vn) > 55) {
      car.vx *= 0.88;
      car.vy *= 0.88;
    }
  }
  car.scraping = true;
}
