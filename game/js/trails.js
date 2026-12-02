// trails.js — fading light-trail ribbons laid by every car.
//
// Each car paints two ribbons from its rear tyres that live about two
// and a half seconds: the whole field's racing lines, drift arcs and
// corner shapes are drawn on the track as you watch. Drawn additively
// in four age buckets so the fade costs almost nothing.

const TRAIL_LIFE = 2.5;
const BUCKETS = [
  { maxAge: 0.6, alpha: 0.50 },
  { maxAge: 1.2, alpha: 0.36 },
  { maxAge: 1.8, alpha: 0.22 },
  { maxAge: TRAIL_LIFE, alpha: 0.10 },
];

export class TrailSystem {
  constructor() {
    this.trails = new Map(); // car -> [{lx, ly, rx, ry, age}]
  }

  reset() {
    this.trails.clear();
  }

  /** Age every ribbon and lay new paint for fast cars. */
  update(dt, cars) {
    for (const car of cars) {
      let pts = this.trails.get(car);
      if (!pts) {
        pts = [];
        this.trails.set(car, pts);
      }
      for (let i = pts.length - 1; i >= 0; i--) {
        pts[i].age += dt;
        if (pts[i].age > TRAIL_LIFE) pts.splice(i, 1);
      }
      if (car.speed < 70) continue;
      const fx = Math.cos(car.angle);
      const fy = Math.sin(car.angle);
      const cx = car.x - fx * 16;
      const cy = car.y - fy * 16;
      const last = pts[pts.length - 1];
      if (last && Math.hypot(cx - (last.lx + last.rx) / 2, cy - (last.ly + last.ry) / 2) < 7) continue;
      pts.push({
        lx: cx - fy * 9, ly: cy + fx * 9,
        rx: cx + fy * 9, ry: cy - fx * 9,
        age: 0,
      });
      if (pts.length > 130) pts.splice(0, pts.length - 130);
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    for (const [car, pts] of this.trails) {
      if (pts.length < 2) continue;
      ctx.strokeStyle = car.def.color;
      for (const bucket of BUCKETS) {
        ctx.globalAlpha = bucket.alpha;
        for (const side of ['l', 'r']) {
          ctx.beginPath();
          let started = false;
          let prevAge = 0;
          for (const p of pts) {
            if (p.age > bucket.maxAge) { started = false; continue; }
            const x = side === 'l' ? p.lx : p.rx;
            const y = side === 'l' ? p.ly : p.ry;
            if (!started || prevAge > bucket.maxAge) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
            started = true;
            prevAge = p.age;
          }
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }
}
