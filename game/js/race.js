// race.js — the race director: grid, countdown, laps, positions, drift
// scoring, the finish and the results. Owns the cars and the clock;
// main.js feeds it player controls and renders what it describes.

import { buildSpline, nearestOnSpline, sampleAt, wrapDelta } from './spline.js';
import { buildTrackLayer } from './trackmesh.js';
import { CAR_DEFS, createCar } from './car.js';
import { stepCarPhysics, applyBarrier } from './physics.js';
import { computeAIControls } from './ai.js';
import { LapRecorder } from './ghost.js';

export const TOTAL_LAPS = 3;
const GRID_ORDER = [7, 5, 3, 1, 0, 2, 4, 6]; // rival indices by grid slot

export class Race {
  /**
   * mode: 'gp' | 'quick' | 'attract'. In attract every car is AI-driven
   * (the title screen's living backdrop).
   */
  constructor(trackDef, playerDefIndex, ghostBook, mode = 'gp') {
    this.track = trackDef;
    this.mode = mode;
    this.spline = buildSpline(trackDef.points);
    this.layer = buildTrackLayer(trackDef, this.spline);
    this.ghostBook = ghostBook;
    this.ghostTimeAtStart = ghostBook.bestTime(trackDef.id);
    this.recorder = new LapRecorder();
    this.hooks = {};

    this.cars = [];
    const playerDef = CAR_DEFS[playerDefIndex];
    this.player = createCar(playerDef, 0, 0, 0, mode !== 'attract');
    const rivalDefs = CAR_DEFS.filter((d) => d !== playerDef);
    const rivals = rivalDefs.map((def, i) => {
      const car = createCar(def, 0, 0, 0, false);
      car.skill = 0.925 + ((i * 37) % 10) * 0.0085; // a spread-out field
      return car;
    });
    if (mode === 'attract') {
      this.player.skill = 0.97;
      this.cars = [this.player, ...rivals];
    } else {
      // grid: strongest rivals at the front, the player at the back —
      // POS 8/8 at the lights, the whole field to hunt down
      const ordered = GRID_ORDER.map((i) => rivals[i % rivals.length]);
      const unique = [...new Set(ordered)];
      this.cars = [...unique.slice(0, 7), this.player];
    }
    this.placeOnGrid();
    this.resetRaceState();
  }

  /** Stagger the field in two columns behind the start line. */
  placeOnGrid() {
    const L = this.spline.totalLength;
    this.cars.forEach((car, i) => {
      const row = Math.floor(i / 2);
      const col = i % 2;
      const s = -30 - row * 50;
      const lateral = col === 0 ? -27 : 27;
      const p = sampleAt(this.spline, s);
      car.x = p.x - p.ty * lateral;
      car.y = p.y + p.tx * lateral;
      car.angle = Math.atan2(p.ty, p.tx);
      car.vx = 0; car.vy = 0; car.speed = 0;
      car.progress = s;
      car.sRaw = ((s % L) + L) % L;
      car.sIndex = p.index;
      car.lap = 1;
      car.finished = false;
      car.finishTime = 0;
      car.bestLap = 0;
      car.lastLap = 0;
    });
  }

  resetRaceState() {
    this.state = 'countdown';
    this.countT = 0;
    this.countLights = 0;
    this.goAt = 2.3 + Math.random() * 0.55;
    this.raceTime = 0;
    this.banner = null;
    this.drift = { chainTime: 0, chain: 0, mult: 1, pending: 0, banked: 0, grace: 0, lastBank: 0, bankT: -9 };
    this.playerGhostBeaten = null;
    this.finishOrder = [];
    this.recorder.begin();
    for (const car of this.cars) car.lapStart = 0;
  }

  /** Instant re-grid of the same race (Enter on the results screen). */
  restart() {
    this.placeOnGrid();
    this.resetRaceState();
  }

  setBanner(text, sub = '', dur = 1.6) {
    this.banner = { text, sub, t: 0, dur };
  }

  /** One fixed step. playerControls is the human's snapshot (or null). */
  update(dt, playerControls, time) {
    if (this.banner) {
      this.banner.t += dt;
      if (this.banner.t > this.banner.dur) this.banner = null;
    }
    if (this.state === 'countdown') {
      this.countT += dt;
      const lights = Math.min(3, Math.floor(this.countT / 0.78));
      if (lights !== this.countLights) {
        this.countLights = lights;
        if (lights > 0 && this.hooks.onLight) this.hooks.onLight(lights);
      }
      if (this.countT >= this.goAt) {
        this.state = 'racing';
        this.setBanner('GO!', '', 1.1);
        if (this.hooks.onGo) this.hooks.onGo();
      }
      return;
    }
    if (this.state !== 'racing' && this.state !== 'finished') return;
    this.raceTime += dt;
    const L = this.spline.totalLength;

    for (const car of this.cars) {
      const before = nearestOnSpline(this.spline, car.x, car.y, car.sIndex);
      const controls = car.isPlayer && playerControls
        ? playerControls
        : computeAIControls(car, this.spline, this.track.halfWidth, this.cars, this.player.progress, time);
      stepCarPhysics(car, controls, dt, { offroad: Math.abs(before.lateral) > this.track.halfWidth });
      const after = nearestOnSpline(this.spline, car.x, car.y, before.index);
      car.sIndex = after.index;
      car.sRaw = after.s;
      applyBarrier(car, after, this.spline.points[after.index], this.track.halfWidth);
      if (car.scraping && this.hooks.onScrape) this.hooks.onScrape(car);

      const prevProgress = car.progress;
      car.progress += wrapDelta(L, before.s, after.s);
      this.trackLapCrossing(car, prevProgress);
    }
    this.updatePositions();
    this.updateDrift(dt);
    if (this.player.isPlayer) this.recorder.record(this.player, dt);
  }

  /** Lap bookkeeping when a car's progress crosses a lap boundary. */
  trackLapCrossing(car, prevProgress) {
    const L = this.spline.totalLength;
    const prevIdx = Math.floor(prevProgress / L);
    const newIdx = Math.floor(car.progress / L);
    car.lap = Math.min(TOTAL_LAPS, newIdx + 1);
    if (newIdx <= prevIdx || prevIdx < 0) return;
    const lapTime = this.raceTime - car.lapStart;
    car.lapStart = this.raceTime;
    car.lastLap = lapTime;
    if (lapTime > 5 && (car.bestLap === 0 || lapTime < car.bestLap)) car.bestLap = lapTime;
    if (car.isPlayer) this.onPlayerLap(lapTime, newIdx);
    if (newIdx >= TOTAL_LAPS && !car.finished) {
      car.finished = true;
      car.finishTime = this.raceTime;
      this.finishOrder.push(car);
      if (car.isPlayer) this.onPlayerFinish();
      else if (this.hooks.onRivalFinish) this.hooks.onRivalFinish(car);
    }
  }

  /** Ghost verdicts, lap banners and chimes for the player's laps. */
  onPlayerLap(lapTime, lapIndex) {
    const samples = this.recorder.finish(lapTime);
    const wasBest = this.ghostBook.offer(this.track.id, samples, lapTime);
    if (lapIndex === 1) {
      this.setBanner('LAP 2/3', wasBest ? 'ghost set — now chase it' : '', 1.4);
    } else if (lapIndex === 2) {
      this.setBanner('FINAL LAP', '', 1.6);
    }
    if (this.hooks.onPlayerLap) this.hooks.onPlayerLap(lapTime, wasBest);
    this.recorder.begin();
  }

  onPlayerFinish() {
    this.state = 'finished';
    this.setBanner(`FINISH — P${this.player.position}`, '', 2.6);
    if (this.hooks.onPlayerFinish) this.hooks.onPlayerFinish();
  }

  /**
   * The ghost verdict for the results screen: how the player's best lap
   * of this race compares with the ghost they were chasing at the start.
   */
  ghostVerdict() {
    const start = this.ghostTimeAtStart;
    const best = this.player.bestLap;
    if (best <= 0) return '';
    if (start <= 0) return 'GHOST SET — it races you next time';
    if (best < start) return `GHOST BEATEN −${(start - best).toFixed(2)} s`;
    return `GHOST WINS +${(best - start).toFixed(2)} s`;
  }

  /** Live running order: finishers by time, the rest by progress. */
  updatePositions() {
    const sorted = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    sorted.forEach((car, i) => { car.position = i + 1; });
    this.standings = sorted;
  }

  /** The player's drift chain: build it sliding, bank it straightening. */
  updateDrift(dt) {
    const p = this.player;
    const d = this.drift;
    if (!p.isPlayer) return;
    if (p.drifting && !p.scraping) {
      d.chainTime += dt;
      d.grace = 0.35;
      d.chain = Math.floor(d.chainTime * 7);
      d.mult = 1 + Math.floor(d.chain / 6);
      d.pending += dt * p.speed * 0.055 * d.mult;
    } else {
      d.grace -= dt;
      if (d.grace <= 0 && d.chainTime > 0) {
        if (p.scraping) d.pending *= 0.4; // a scrape spills most of the chain
        if (d.pending >= 20) {
          d.banked += Math.round(d.pending);
          d.lastBank = Math.round(d.pending);
          d.bankT = this.raceTime;
        }
        d.chainTime = 0;
        d.chain = 0;
        d.pending = 0;
        d.mult = 1;
      }
    }
  }

  /** Results table rows in finishing order (live until all finish). */
  results() {
    this.updatePositions();
    return this.standings.map((car) => ({
      car,
      position: car.position,
      name: car.def.name,
      bestLap: car.bestLap,
      isPlayer: car.isPlayer,
    }));
  }
}
