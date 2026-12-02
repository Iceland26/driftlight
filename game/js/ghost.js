// ghost.js — your best lap, racing beside you.
//
// While the player laps, the recorder keeps a pose every tenth of a
// second. The fastest completed lap on each circuit is kept for the
// session; on later laps and later races a translucent twin replays it,
// and the results screen delivers the verdict.

export class LapRecorder {
  constructor() {
    this.samples = [];
    this.timer = 0;
    this.active = false;
  }

  begin() {
    this.samples = [];
    this.timer = 0;
    this.active = true;
  }

  /** Call every physics step while the player is on a flying lap. */
  record(car, dt) {
    if (!this.active) return;
    this.timer += dt;
    if (this.timer >= 0.1) {
      this.timer = 0;
      this.samples.push({ t: 0, x: car.x, y: car.y, angle: car.angle });
    }
  }

  /** Stamp sample times from the lap clock and hand the lap over. */
  finish(lapTime) {
    this.active = false;
    const n = this.samples.length;
    for (let i = 0; i < n; i++) this.samples[i].t = (i / Math.max(1, n - 1)) * lapTime;
    return this.samples;
  }
}

/** The session's best lap per circuit, with replay. */
export class GhostBook {
  constructor() {
    this.best = new Map(); // trackId -> { samples, time }
  }

  /** Offer a completed lap; returns true when it is the new best. */
  offer(trackId, samples, time) {
    if (!samples || samples.length < 20 || time <= 0) return false;
    const current = this.best.get(trackId);
    if (current && current.time <= time) return false;
    this.best.set(trackId, { samples, time });
    return true;
  }

  has(trackId) {
    return this.best.has(trackId);
  }

  bestTime(trackId) {
    const g = this.best.get(trackId);
    return g ? g.time : 0;
  }

  /** Interpolated ghost pose at lap-clock t, or null when none exists. */
  poseAt(trackId, t) {
    const g = this.best.get(trackId);
    if (!g || t < 0 || t > g.time) return null;
    const s = g.samples;
    let lo = 0;
    let hi = s.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (s[mid].t <= t) lo = mid;
      else hi = mid - 1;
    }
    const a = s[lo];
    const b = s[Math.min(lo + 1, s.length - 1)];
    const span = Math.max(0.0001, b.t - a.t);
    const f = Math.min(1, Math.max(0, (t - a.t) / span));
    let da = b.angle - a.angle;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, angle: a.angle + da * f };
  }
}
