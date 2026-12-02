// main.js — DRIFTLIGHT's conductor: boot, the fixed-timestep loop, the
// screen state machine (title / racing / paused / results / standings /
// champion), the Grand Prix bookkeeping, and the render passes.
//
// The world renders in passes: pre-rendered track layer, ghost, trails,
// cars, particles, popups — then the camera comes off and the HUD and
// screens draw in screen space.

import { Input } from './input.js';
import { SoundEngine } from './audio.js';
import { TRACKS, GP_POINTS } from './tracks.js';
import { CAR_DEFS, drawCarBody } from './car.js';
import { Race } from './race.js';
import { GhostBook } from './ghost.js';
import { TrailSystem } from './trails.js';
import { ParticlePool } from './particles.js';
import { Camera } from './camera.js';
import { sampleAt } from './spline.js';
import { computeAIControls } from './ai.js';
import { drawHUD, drawCountdown, drawBanner, drawDriftPopups, drawSpeedStreaks } from './hud.js';
import { drawTitleScreen, drawPauseScreen, drawResultsScreen, drawStandingsScreen, drawChampionScreen } from './screens.js';

const STEP = 1 / 120;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const input = new Input(canvas);
const audio = new SoundEngine();
const ghostBook = new GhostBook();
const trails = new TrailSystem();
const particles = new ParticlePool();
const camera = new Camera();

const PLAYER_DEF_INDICES = [0, 1, 2]; // Kestrel, Boulder, Vanta
const sel = { car: 0, track: 0 };
let screen = 'title';
let paused = false;
let race = null;
let gp = null;
let finishDelay = 0;
let pointsAwarded = false;
let regions = [];
let elapsed = 0;

// the title screen's living backdrop: a full AI race on Volt Coil
let attract = new Race(TRACKS[0], 0, ghostBook, 'attract');
const attractCamera = new Camera();

/** Wire a race's events to sound, confetti and camera shake. */
function wireHooks(r) {
  r.hooks.onLight = () => audio.beep(196, 0.14, 'square', 0.14);
  r.hooks.onGo = () => audio.beep(880, 0.3, 'square', 0.16);
  r.hooks.onPlayerLap = () => { audio.beep(660, 0.12, 'triangle', 0.14); audio.beep(990, 0.16, 'triangle', 0.12, 0.09); };
  r.hooks.onPlayerFinish = () => {
    audio.fanfare();
    const p = sampleAt(r.spline, 0);
    particles.confetti(p.x, p.y);
  };
  r.hooks.onScrape = (car) => {
    if (car.isPlayer) {
      camera.addTrauma(0.35);
      audio.scrape();
    }
  };
}

function startRace(trackIndex, mode) {
  race = new Race(TRACKS[trackIndex], PLAYER_DEF_INDICES[sel.car], ghostBook, mode);
  wireHooks(race);
  trails.reset();
  camera.snapped = false;
  paused = false;
  finishDelay = 0;
  pointsAwarded = false;
  screen = 'race';
}

function startGP() {
  gp = {
    points: new Map(),
    playerDefId: CAR_DEFS[PLAYER_DEF_INDICES[sel.car]].id,
    raceIndex: 0,
  };
  startRace(0, 'gp');
}

function awardPoints() {
  if (!gp || pointsAwarded) return;
  pointsAwarded = true;
  for (const row of race.results()) {
    const id = row.car.def.id;
    gp.points.set(id, (gp.points.get(id) || 0) + GP_POINTS[row.position - 1]);
  }
}

/** Spawn the per-car effects a step produced: smoke, sparks, dust. */
function spawnEffects() {
  for (const car of race.cars) {
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    const rx = car.x - fx * 16;
    const ry = car.y - fy * 16;
    if (car.drifting) particles.smoke(rx, ry, Math.min(1, car.slip * 1.6));
    if (car.scraping) particles.sparks(car.x + fx * 10, car.y + fy * 10, car.angle + Math.PI);
    if (car.offroad && car.speed > 190) particles.dust(rx, ry);
  }
}

/** One fixed step of whichever world is live. */
function stepWorld(dt) {
  if (screen === 'title') {
    attract.update(dt, null, elapsed);
    if (attract.state === 'finished' || attract.raceTime > 260) {
      attract = new Race(TRACKS[0], 0, ghostBook, 'attract');
    }
    return;
  }
  if (!race || paused) return;
  if (screen !== 'race') return;
  const controls = photoDrive
    ? computeAIControls(race.player, race.spline, race.track.halfWidth, race.cars, race.player.progress, elapsed)
    : input.playerControls();
  race.update(dt, controls, elapsed);
  trails.update(dt, race.cars);
  particles.update(dt);
  spawnEffects();
  if (race.state === 'finished') {
    finishDelay += dt;
    if (finishDelay > 2.4) {
      awardPoints();
      screen = 'results';
    }
  }
}

/** Blit only the visible slice of the pre-rendered track layer. */
function blitLayer(cam, layer) {
  const view = cam.viewRect();
  const sx = Math.max(0, view.x - layer.minX);
  const sy = Math.max(0, view.y - layer.minY);
  const ex = Math.min(layer.width, view.x + view.w - layer.minX);
  const ey = Math.min(layer.height, view.y + view.h - layer.minY);
  if (ex <= sx || ey <= sy) return;
  ctx.drawImage(layer.canvas, sx, sy, ex - sx, ey - sy,
    layer.minX + sx, layer.minY + sy, ex - sx, ey - sy);
}

/** Draw one car with its dusk shadow. */
function drawCar(car) {
  ctx.fillStyle = 'rgba(8,6,12,0.32)';
  ctx.beginPath();
  ctx.ellipse(car.x + 7, car.y + 11, 24, 10.5, car.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  drawCarBody(ctx, car.def, car.steerVis);
  ctx.restore();
}

/** Render the racing world from a given race + camera. */
function renderWorld(r, cam) {
  ctx.fillStyle = '#241d2e';
  ctx.fillRect(0, 0, 1280, 800);
  cam.apply(ctx);
  blitLayer(cam, r.layer);
  // the ghost of the player's best lap, translucent over the asphalt
  if (r.player.isPlayer && r.state === 'racing') {
    const pose = ghostBook.poseAt(r.track.id, r.raceTime - r.player.lapStart);
    if (pose) {
      ctx.save();
      ctx.translate(pose.x, pose.y);
      ctx.rotate(pose.angle);
      drawCarBody(ctx, r.player.def, 0, 0.34);
      ctx.restore();
    }
  }
  trails.draw(ctx);
  for (const car of r.cars) drawCar(car);
  particles.draw(ctx);
  drawDriftPopups(ctx, r);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function render() {
  regions = [];
  if (screen === 'title') {
    attractCamera.update(1 / 60, attract.player);
    renderWorld(attract, attractCamera);
    drawTitleScreen(ctx, sel, regions, elapsed);
    return;
  }
  camera.update(1 / 60, race.player);
  renderWorld(race, camera);
  if (screen === 'race') {
    drawSpeedStreaks(ctx, race.player, elapsed);
    drawHUD(ctx, race);
    drawCountdown(ctx, race);
    drawBanner(ctx, race);
    if (paused) drawPauseScreen(ctx, regions);
  } else if (screen === 'results') {
    drawResultsScreen(ctx, race, !!gp);
  } else if (screen === 'standings') {
    drawStandingsScreen(ctx, gp, gp.raceIndex);
  } else if (screen === 'champion') {
    drawChampionScreen(ctx, gp);
  }
}

/** Mouse: run the topmost region the last frame drew. */
function handleClick() {
  if (!input.mouse.clicked) return;
  const { x, y } = input.mouse;
  for (let i = regions.length - 1; i >= 0; i--) {
    const r = regions[i];
    if (x < r.x || x > r.x + r.w || y < r.y || y > r.y + r.h) continue;
    runAction(r.action);
    return;
  }
}

function runAction(action) {
  audio.ensure();
  audio.beep(740, 0.06, 'square', 0.08);
  if (action.type === 'car') sel.car = action.index;
  else if (action.type === 'track') sel.track = action.index;
  else if (action.type === 'start-gp') startGP();
  else if (action.type === 'quick') { gp = null; startRace(sel.track, 'quick'); }
  else if (action.type === 'resume') paused = false;
  else if (action.type === 'restart') { race.restart(); trails.reset(); paused = false; }
  else if (action.type === 'quit') { screen = 'title'; gp = null; paused = false; }
}

/** Keyboard flow between screens. */
function handleKeys() {
  if (input.tapped('mute')) audio.setMuted(!audio.muted);
  if (screen === 'title') {
    if (input.tapped('confirm')) startGP();
    if (input.tapped('left')) sel.car = (sel.car + 2) % 3;
    if (input.tapped('right')) sel.car = (sel.car + 1) % 3;
    return;
  }
  if (screen === 'race') {
    if (input.tapped('pause')) paused = !paused;
    if (paused && input.tapped('restart')) { race.restart(); trails.reset(); paused = false; }
    return;
  }
  if (input.tapped('restart') && screen === 'results') {
    race.restart();
    trails.reset();
    pointsAwarded = false;
    finishDelay = 0;
    screen = 'race';
    return;
  }
  if (!input.tapped('confirm')) return;
  if (screen === 'results') {
    if (!gp) { screen = 'title'; return; }
    gp.raceIndex++;
    screen = gp.raceIndex >= 3 ? 'champion' : 'standings';
  } else if (screen === 'standings') {
    startRace(gp.raceIndex, 'gp');
  } else if (screen === 'champion') {
    gp = null;
    screen = 'title';
  }
}

addEventListener('blur', () => {
  if (screen === 'race' && race && race.state === 'racing') paused = true;
});

// ---------------------------------------------------------------------
// Photo mode (?shot=start|drift|finish): stages a real race scene with
// the game's own systems so the store screenshots are honest renders.
// The sim runs live and AI-driven from the staged moment.
// ---------------------------------------------------------------------
const photoShot = new URLSearchParams(location.search).get('shot');
let photoDrive = false;

function stagePhotoScene(kind) {
  sel.car = 0;
  gp = null;
  startRace(0, 'quick');
  // ?drive=keys hands the staged car to the keyboard instead of the AI
  photoDrive = new URLSearchParams(location.search).get('drive') !== 'keys';
  const r = race;
  const L = r.spline.totalLength;
  if (kind === 'start') {
    r.state = 'racing';
    r.raceTime = 0.35;
    r.setBanner('GO!', '', 1.2);
    for (const car of r.cars) {
      const p = sampleAt(r.spline, car.sRaw);
      const sp = 120 + Math.random() * 130;
      car.vx = p.tx * sp;
      car.vy = p.ty * sp;
    }
    camera.snapTo(r.player);
  } else if (kind === 'drift') {
    stageDriftScene(r, L);
  } else if (kind === 'finish') {
    stageFinishScene(r, L);
  }
  window.__DL = { race: r, shot: kind };
}

function placeCarAt(r, car, s, lateral, speed, angleOffset = 0) {
  const p = sampleAt(r.spline, s);
  car.x = p.x - p.ty * lateral;
  car.y = p.y + p.tx * lateral;
  car.angle = Math.atan2(p.ty, p.tx) + angleOffset;
  car.vx = p.tx * speed;
  car.vy = p.ty * speed;
  car.sIndex = p.index;
  car.sRaw = ((s % r.spline.totalLength) + r.spline.totalLength) % r.spline.totalLength;
}

function stageDriftScene(r, L) {
  // the hairpin: the tightest sample on the western half of Volt Coil
  let hairpin = 0;
  let worst = 0;
  r.spline.points.forEach((p, i) => {
    if (p.x < 950 && Math.abs(p.curv) > worst) { worst = Math.abs(p.curv); hairpin = i; }
  });
  const hs = r.spline.points[hairpin].len;
  r.state = 'racing';
  r.raceTime = 83.45;
  const player = r.player;
  placeCarAt(r, player, hs - 26, 6, 0, 0.52);
  const tangent = sampleAt(r.spline, hs - 26);
  const driftDir = Math.atan2(tangent.ty, tangent.tx) - 0.34;
  player.vx = Math.cos(driftDir) * 335;
  player.vy = Math.sin(driftDir) * 335;
  player.progress = L + hs - 26;
  player.lap = 2;
  player.lapStart = r.raceTime - 41.2;
  player.bestLap = 64.2;
  player.lastLap = 65.87;
  r.drift.chainTime = 1.75;
  r.drift.chain = 12;
  r.drift.mult = 3;
  r.drift.pending = 320;
  // two rivals in the frame: Comet ahead on the inside, Zephyr alongside
  const comet = r.cars.find((c) => c.def.id === 'comet');
  const zephyr = r.cars.find((c) => c.def.id === 'zephyr');
  placeCarAt(r, comet, hs + 58, -19, 295);
  comet.progress = L + hs + 58;
  placeCarAt(r, zephyr, hs - 30, 37, 320);
  zephyr.progress = L + hs - 30;
  // the rest of the field: one more ahead, the others behind — player P3
  let aheadUsed = false;
  let behind = -180;
  for (const car of r.cars) {
    if (car === player || car === comet || car === zephyr) continue;
    if (!aheadUsed) {
      placeCarAt(r, car, hs + 420, 0, 300);
      car.progress = L + hs + 420;
      aheadUsed = true;
    } else {
      placeCarAt(r, car, hs + behind, 0, 280);
      car.progress = L + hs + behind;
      behind -= 220;
    }
  }
  // pre-lay the player's ember trail arcing into the corner
  const pts = [];
  for (let k = 16; k >= 1; k--) {
    const p = sampleAt(r.spline, hs - 26 - k * 8);
    const wide = k * 1.1;
    pts.push({
      lx: p.x - p.ty * (wide - 9), ly: p.y + p.tx * (wide - 9),
      rx: p.x - p.ty * (wide + 9), ry: p.y + p.tx * (wide + 9),
      age: k * 0.09,
    });
  }
  trails.trails.set(player, pts);
  camera.snapTo(player);
}

function stageFinishScene(r, L) {
  r.state = 'racing';
  r.raceTime = 187.3;
  r.ghostTimeAtStart = 61.83;
  const player = r.player;
  placeCarAt(r, player, L - 30, -14, 468);
  player.progress = 2 * L + (L - 30);
  player.lap = 3;
  player.lapStart = r.raceTime - 61.5;
  player.bestLap = 61.5;
  player.lastLap = 63.12;
  const zephyr = r.cars.find((c) => c.def.id === 'zephyr');
  placeCarAt(r, zephyr, L - 34, 22, 462);
  zephyr.progress = 2 * L + (L - 34);
  zephyr.lap = 3;
  const comet = r.cars.find((c) => c.def.id === 'comet');
  placeCarAt(r, comet, 130, 0, 430);
  comet.progress = 3 * L + 130;
  comet.finished = true;
  comet.finishTime = r.raceTime - 1.15;
  r.finishOrder.push(comet);
  let back = 300;
  for (const car of r.cars) {
    if (car === player || car === zephyr || car === comet) continue;
    placeCarAt(r, car, L - back, 0, 380);
    car.progress = 2 * L + (L - back);
    car.lap = 3;
    back += 260;
  }
  camera.snapTo(player);
}

if (photoShot === 'start' || photoShot === 'drift' || photoShot === 'finish') {
  stagePhotoScene(photoShot);
}

// the loop: fixed-step updates, one render per animation frame
let last = performance.now();
let accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let delta = (now - last) / 1000;
  last = now;
  if (delta > 0.25) delta = 0.25;
  elapsed += delta;
  accumulator += delta;
  while (accumulator >= STEP) {
    stepWorld(STEP);
    accumulator -= STEP;
  }
  if (input.anyGesture) audio.ensure();
  handleClick();
  handleKeys();
  render();
  const focusCar = screen === 'title' ? attract.player : race.player;
  audio.updateEngine(
    Math.min(1, focusCar.speed / focusCar.def.topSpeed),
    focusCar.def.pitch,
    focusCar.drifting ? focusCar.slip : 0,
    screen === 'race' && !paused,
  );
  audio.updateMusic(delta, true);
  input.endFrame();
}
requestAnimationFrame(frame);
