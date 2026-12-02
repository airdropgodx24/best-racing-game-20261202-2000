// Dune Circuit GP — boot and race state machine: title (car select) ->
// countdown -> 3-lap race against 5 rivals -> results. Laps are counted by
// crossing the start line with a half-track checkpoint so cutting across
// the infield cannot fake a lap. Positions come from total race progress.

import { buildTrack, startGridSlots } from './track.js';
import { Car, MODELS } from './car.js';
import { makeRivals, updateRival } from './ai.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { drawScene } from './render.js';
import { applyShot, mulberry32 } from './shots.js';

const LAPS = 3;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const track = buildTrack();
const input = createInput(canvas);
const audio = createAudio();

const state = {
  track,
  models: MODELS,
  selectedModel: 0,
  mode: 'title',
  countdown: 3,
  countdownT: 0,
  raceTime: 0,
  lapsTotal: LAPS,
  playerPos: 6,
  standings: [],
  dust: [],
  tireMarks: [],
  cameraScale: 1.15,
  player: null,
  cars: [],
  rivals: [],
};

function buildField() {
  const rng = mulberry32(987654);
  const slots = startGridSlots(track, 6);
  const player = new Car({
    model: MODELS[state.selectedModel],
    color: MODELS[state.selectedModel].body,
    isPlayer: true,
    name: 'You',
    x: slots[0].x, y: slots[0].y, angle: slots[0].angle,
  });
  state.rivals = makeRivals(track, 5, rng);
  state.player = player;
  state.cars = [player, ...state.rivals.map((r) => r.car)];
  state.standings = [...state.cars];
}

function resetRace() {
  buildField();
  state.raceTime = 0;
  state.dust.length = 0;
  state.tireMarks.length = 0;
  state.playerPos = 6;
}

function startCountdown() {
  resetRace();
  state.mode = 'countdown';
  state.countdown = 3;
  state.countdownT = 0;
  audio.beep();
}

// Track progress + lap counting for one car.
function updateProgress(car, dt) {
  const L = track.length;
  let ds = car.s - car.prevS;
  if (ds < -L / 2) ds += L;
  if (ds > L / 2) ds -= L;
  car.progress += ds;
  if (car.s > L * 0.4 && car.s < L * 0.6) car.checkpoint = true;
  // Crossed the line forward (wrapped from high s to low s) with checkpoint.
  if (car.prevS > L * 0.85 && car.s < L * 0.15 && car.checkpoint && !car.finished) {
    car.checkpoint = false;
    car.lap += 1;
    const lapTime = state.raceTime - car.lapStart;
    car.lapStart = state.raceTime;
    if (car.lap > 0 && lapTime > 5 && (car.bestLap == null || lapTime < car.bestLap)) {
      car.bestLap = lapTime;
    }
    if (car.lap >= LAPS) {
      car.finished = true;
      car.finishTime = state.raceTime;
      if (car.isPlayer) {
        state.mode = 'results';
        audio.finish();
      }
    }
  }
  car.prevS = car.s;
}

function updateStandings() {
  state.standings = [...state.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  state.playerPos = state.standings.indexOf(state.player) + 1;
}

function spawnDust(car, dt) {
  if (!(car.drifting || (car.offroad && Math.abs(car.speed) > 120))) return;
  state.dust.push({
    x: car.x - Math.cos(car.angle) * 14 + (Math.random() - 0.5) * 10,
    y: car.y - Math.sin(car.angle) * 14 + (Math.random() - 0.5) * 10,
    r: 4 + Math.random() * 7,
    life: 1,
    vx: -car.vx * 0.15, vy: -car.vy * 0.15,
  });
  if (state.dust.length > 240) state.dust.splice(0, state.dust.length - 240);
}

function step(dt) {
  if (state.mode === 'title') {
    if (input.pressed('left')) state.selectedModel = (state.selectedModel + MODELS.length - 1) % MODELS.length;
    if (input.pressed('right')) state.selectedModel = (state.selectedModel + 1) % MODELS.length;
    if (input.click) {
      const cx = canvas.width / 2;
      state.selectedModel = input.click.x < cx ? 0 : 1;
      buildField();
    }
    if (input.pressed('confirm')) { audio.init(); startCountdown(); }
    return;
  }

  if (state.mode === 'countdown') {
    state.countdownT += dt;
    const stage = 3 - Math.floor(state.countdownT / 0.8);
    if (stage !== state.countdown && stage >= 0) {
      state.countdown = stage;
      if (stage > 0) audio.beep(); else audio.go();
    }
    if (state.countdownT >= 0.8 * 4) {
      state.mode = 'race';
      for (const car of state.cars) car.lapStart = 0;
    }
    return;
  }

  if (state.mode === 'results') {
    audio.engine(0, false);
    if (input.pressed('restart') || input.pressed('confirm')) {
      state.mode = 'title';
      buildField();
    }
    return;
  }

  // Race.
  state.raceTime += dt;
  const player = state.player;
  player.update(dt, input.drive(), track);
  if (player.scraping) audio.scrape();
  for (const rival of state.rivals) {
    if (!rival.car.finished) updateRival(rival, dt, track, player.progress);
  }
  for (const car of state.cars) {
    updateProgress(car, dt);
    spawnDust(car, dt);
    if (car.drifting && Math.random() < 0.5) {
      state.tireMarks.push({ x: car.x, y: car.y });
      if (state.tireMarks.length > 900) state.tireMarks.splice(0, 200);
    }
  }
  updateStandings();
  audio.engine(player.speed / player.model.topSpeed, true);
  if (input.pressed('restart')) startCountdown();
}

function ageDust(dt) {
  for (const d of state.dust) {
    d.life -= dt * 0.9;
    d.x += (d.vx || 0) * dt;
    d.y += (d.vy || 0) * dt;
    d.r += dt * 6;
  }
  state.dust = state.dust.filter((d) => d.life > 0);
}

// Screenshot mode: freeze a deterministic scene, render one frame.
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  buildField();
  applyShot(state, shot, Number(params.get('seed') || 7));
  drawScene(ctx, state);
  window.__shotReady = true;
} else {
  buildField();
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    step(dt);
    ageDust(dt);
    drawScene(ctx, state);
    input.poll();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
