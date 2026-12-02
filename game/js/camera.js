// camera.js — the follow camera: velocity look-ahead so the road ahead
// is always in frame, a gentle scale-out as speed builds, and a short
// trauma shake on barrier scrapes. The circuit stays north-up, always —
// the track shape must read the same way in every frame.

export class Camera {
  constructor() {
    this.x = 0;
    this.y = 0;
    this.zoom = 1;
    this.trauma = 0;
    this.time = 0;
    this.snapped = false;
  }

  snapTo(car) {
    this.x = car.x;
    this.y = car.y;
    this.snapped = true;
  }

  addTrauma(amount) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  update(dt, car) {
    this.time += dt;
    if (!this.snapped) this.snapTo(car);
    const lead = 0.34;
    const tx = car.x + car.vx * lead;
    const ty = car.y + car.vy * lead;
    const k = 1 - Math.exp(-5.2 * dt);
    this.x += (tx - this.x) * k;
    this.y += (ty - this.y) * k;
    const speedNorm = Math.min(1, car.speed / 620);
    const targetZoom = 1.04 - speedNorm * 0.15;
    this.zoom += (targetZoom - this.zoom) * (1 - Math.exp(-2.4 * dt));
    this.trauma = Math.max(0, this.trauma - dt * 3.2);
  }

  /** Set the canvas transform: logical 1280x800 centred on the camera. */
  apply(ctx) {
    const shake = this.trauma * this.trauma * 13;
    const sx = Math.sin(this.time * 91) * shake;
    const sy = Math.cos(this.time * 113) * shake;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.translate(640, 400);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.x + sx, -this.y + sy);
  }

  /** Visible world rectangle, for culling the static layer blit. */
  viewRect() {
    const hw = 640 / this.zoom + 40;
    const hh = 400 / this.zoom + 40;
    return { x: this.x - hw, y: this.y - hh, w: hw * 2, h: hh * 2 };
  }
}
