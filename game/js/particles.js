// particles.js — one pre-allocated pool for every transient effect:
// tyre smoke, scrape sparks, grass dust and finish-line confetti.
// Nothing is allocated while a race runs.

const POOL_SIZE = 640;
const CONFETTI_COLOURS = ['#ff7a29', '#f5e9d0', '#ffb03a', '#57b7e8', '#ef6f8f', '#a8e063'];

export class ParticlePool {
  constructor() {
    this.items = [];
    for (let i = 0; i < POOL_SIZE; i++) {
      this.items.push({ active: false, type: 'smoke', x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 1, size: 4, spin: 0 });
    }
    this.cursor = 0;
  }

  spawn(type, x, y, vx, vy, life, size) {
    const p = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % POOL_SIZE;
    p.active = true;
    p.type = type;
    p.x = x; p.y = y; p.vx = vx; p.vy = vy;
    p.age = 0; p.life = life; p.size = size;
    p.spin = Math.random() * 6.28;
    return p;
  }

  /** Soft grey-cream puffs off the rear tyres, rate follows slip. */
  smoke(x, y, strength) {
    if (Math.random() > strength) return;
    this.spawn('smoke', x + (Math.random() - 0.5) * 8, y + (Math.random() - 0.5) * 8,
      (Math.random() - 0.5) * 26, (Math.random() - 0.5) * 26, 0.7 + Math.random() * 0.5, 7 + Math.random() * 9);
  }

  /** Ember streaks where a car scrapes a barrier. */
  sparks(x, y, angle) {
    for (let i = 0; i < 3; i++) {
      const a = angle + (Math.random() - 0.5) * 1.6;
      const sp = 130 + Math.random() * 190;
      this.spawn('spark', x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.22 + Math.random() * 0.2, 2.2);
    }
  }

  /** Dust kicked up on the grass. */
  dust(x, y) {
    if (Math.random() > 0.5) return;
    this.spawn('dust', x, y, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30,
      0.6 + Math.random() * 0.4, 6 + Math.random() * 7);
  }

  /** A burst of confetti over the finish line. */
  confetti(x, y) {
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * 240;
      const p = this.spawn('confetti', x, y, Math.cos(a) * sp, Math.sin(a) * sp - 90,
        1.1 + Math.random() * 0.9, 4.5 + Math.random() * 3.5);
      p.colour = CONFETTI_COLOURS[(Math.random() * CONFETTI_COLOURS.length) | 0];
    }
  }

  update(dt) {
    for (const p of this.items) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.type === 'smoke') { p.vx *= 0.94; p.vy *= 0.94; p.size += 15 * dt; }
      if (p.type === 'spark') { p.vx *= 0.9; p.vy = p.vy * 0.9 + 300 * dt; }
      if (p.type === 'confetti') { p.vx *= 0.985; p.vy += 130 * dt; p.spin += dt * 7; }
    }
  }

  draw(ctx) {
    for (const p of this.items) {
      if (!p.active) continue;
      const f = 1 - p.age / p.life;
      if (p.type === 'smoke') {
        ctx.fillStyle = `rgba(232,224,206,${0.30 * f})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'dust') {
        ctx.fillStyle = `rgba(168,152,110,${0.35 * f})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'spark') {
        ctx.strokeStyle = `rgba(255,176,58,${f})`;
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        ctx.stroke();
      } else {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.spin);
        ctx.fillStyle = p.colour;
        ctx.globalAlpha = Math.min(1, f * 1.6);
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
        ctx.globalAlpha = 1;
      }
    }
  }
}
