// Dune Circuit GP — deterministic screenshot states. With ?shot=NAME&seed=N
// in the URL the game freezes into a fixed, reproducible scene (seeded RNG)
// so marketing shots always show the same moment: the start grid, mid-race
// action, a dusty drift, or the results screen.

import { pointAtS, startGridSlots } from './track.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function placeAt(car, track, s, lateral, speed) {
  const p = pointAtS(track, s);
  const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
  car.x = p.x + nx * lateral;
  car.y = p.y + ny * lateral;
  car.angle = p.angle;
  car.vx = Math.cos(p.angle) * speed;
  car.vy = Math.sin(p.angle) * speed;
  car.speed = speed;
  car.s = ((s % track.length) + track.length) % track.length;
}

export function applyShot(state, shotName, seed) {
  const rng = mulberry32(seed);
  const { track, player, cars } = state;
  const L = track.length;
  state.dust.length = 0;
  state.tireMarks.length = 0;

  if (shotName === 'start') {
    const slots = startGridSlots(track, cars.length);
    cars.forEach((car, i) => {
      car.reset(slots[i].x, slots[i].y, slots[i].angle);
    });
    state.mode = 'countdown';
    state.countdown = 3;
    state.raceTime = 0;
    state.playerPos = cars.length;
    return;
  }

  if (shotName === 'end') {
    const order = [cars[1], player, cars[2], cars[3], cars[4], cars[5]];
    order.forEach((car, i) => {
      placeAt(car, track, -40 - i * 60, (i % 2 ? 18 : -18), 200);
      car.lap = state.lapsTotal;
      car.finishTime = 168.4 + i * 3.7;
      car.finished = true;
    });
    player.bestLap = 54.2;
    player.finishTime = 172.1;
    state.standings = order;
    state.playerPos = 2;
    state.raceTime = 172.1;
    state.mode = 'results';
    return;
  }

  // 'play' (cover) and 'drift': mid-race, player on lap 2 in the pack.
  const drift = shotName === 'drift';
  const baseS = drift ? L * 0.62 : L * 0.30;
  placeAt(player, track, baseS, drift ? 22 : -8, drift ? 330 : 410);
  if (drift) player.angle += 0.38; // tail out mid-slide
  player.lap = 1;
  player.bestLap = 56.8;
  let k = 0;
  for (const car of cars) {
    if (car === player) continue;
    const ahead = [70, 130, -55, -120, -190][k] || -240;
    placeAt(car, track, baseS + ahead, (rng() - 0.5) * 44, 360 + rng() * 60);
    car.lap = 1;
    k++;
  }
  state.playerPos = 3;
  state.raceTime = 97.5;
  state.mode = 'race';
  // Dust plume behind the player (bigger for the drift shot).
  const n = drift ? 46 : 16;
  for (let i = 0; i < n; i++) {
    const back = 14 + rng() * (drift ? 90 : 40);
    state.dust.push({
      x: player.x - Math.cos(player.angle) * back + (rng() - 0.5) * 22,
      y: player.y - Math.sin(player.angle) * back + (rng() - 0.5) * 22,
      r: 5 + rng() * 11,
      life: 0.5 + rng() * 0.5,
    });
  }
  // A few tire marks through the corner.
  for (let i = 0; i < 26; i++) {
    const p = pointAtS(track, baseS - i * 7);
    state.tireMarks.push({ x: p.x + (drift ? 20 : -6), y: p.y + (drift ? 14 : -4) });
  }
}
