// Dune Circuit GP — rival drivers. Each rival steers toward a point on the
// racing line a little ahead of its own arc-length position, brakes when
// the road bends hard in front of it, and runs with mild rubber-banding so
// the field stays close without becoming unbeatable.

import { Car, MODELS } from './car.js';
import { pointAtS, startGridSlots } from './track.js';

const RIVAL_NAMES = ['Vex', 'Mira', 'Koda', 'Sable', 'Orin'];
const RIVAL_COLORS = ['#d94f4f', '#4fd98a', '#b44fd9', '#d9c84f', '#4fc4d9'];

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function makeRivals(track, count, rng) {
  const slots = startGridSlots(track, count + 1);
  const rivals = [];
  for (let i = 0; i < count; i++) {
    const model = MODELS[i % MODELS.length];
    const car = new Car({
      model,
      color: RIVAL_COLORS[i % RIVAL_COLORS.length],
      name: RIVAL_NAMES[i % RIVAL_NAMES.length],
      x: slots[i + 1].x, y: slots[i + 1].y, angle: slots[i + 1].angle,
    });
    rivals.push({
      car,
      skill: 0.86 + rng() * 0.13,        // base pace, fraction of top speed
      lineOffset: (rng() - 0.5) * 30,    // personal racing-line offset
      aggression: 0.7 + rng() * 0.5,     // how late they brake
    });
  }
  return rivals;
}

// Curvature ahead: total heading change over the next stretch of road.
function bendAhead(track, s, dist) {
  const a = pointAtS(track, s).angle;
  const b = pointAtS(track, s + dist * 0.5).angle;
  const c = pointAtS(track, s + dist).angle;
  return Math.abs(angleDiff(b, a)) + Math.abs(angleDiff(c, b));
}

export function updateRival(rival, dt, track, playerProgress) {
  const car = rival.car;
  const m = car.model;

  // Rubber-banding: trail the player -> slightly faster; lead -> slightly
  // slower. Clamped hard so a good player still wins.
  const gap = playerProgress - car.progress; // >0 means rival is behind
  const band = Math.max(0.92, Math.min(1.06, 1 + gap * 0.00004));
  const targetTop = m.topSpeed * rival.skill * band;

  // Target speed from curvature: sharp bends demand real braking.
  const bend = bendAhead(track, car.s, 240);
  const cornerSpeed = targetTop * Math.max(0.32, 1 - bend * 0.55 * rival.aggression);
  const target = Math.min(targetTop, cornerSpeed);

  // Steer toward the racing-line point ahead.
  const look = 90 + Math.abs(car.speed) * 0.35;
  const aim = pointAtS(track, car.s + look);
  const nx = -Math.sin(aim.angle), ny = Math.cos(aim.angle);
  const tx = aim.x + nx * rival.lineOffset;
  const ty = aim.y + ny * rival.lineOffset;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const err = angleDiff(want, car.angle);
  const steer = Math.max(-1, Math.min(1, err * 2.4));

  const input = {
    throttle: car.speed < target - 4,
    brake: car.speed > target + 26,
    steer,
    handbrake: Math.abs(err) > 0.85 && car.speed > 240,
  };
  car.update(dt, input, track);
}
