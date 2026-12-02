// Dune Circuit GP — arcade car physics and the two selectable car models.
// A car keeps a world-space velocity; each step splits it into forward and
// lateral parts so grip can bleed off the sideways slide (drift when the
// handbrake cuts that grip).

import { nearestOnTrack } from './track.js';

export const MODELS = [
  {
    name: 'Scarab',
    blurb: 'Dune buggy — nimble, grippy, forgiving off-road',
    accel: 300, topSpeed: 500, brake: 420, reverse: 120,
    grip: 9.5, turn: 2.6, offroadDrag: 0.55,
    length: 30, width: 17, body: '#e8a33d', accent: '#7a4a12',
    spoiler: false, buggy: true,
  },
  {
    name: 'Falcon',
    blurb: 'Coupe — faster on the straights, looser in corners',
    accel: 340, topSpeed: 560, brake: 460, reverse: 120,
    grip: 7.2, turn: 2.25, offroadDrag: 0.8,
    length: 34, width: 16, body: '#3d7de8', accent: '#16355f',
    spoiler: true, buggy: false,
  },
];

const BARRIER = 26; // px beyond the road edge where the invisible wall sits

export class Car {
  constructor(opts) {
    this.model = opts.model || MODELS[0];
    this.color = opts.color || this.model.body;
    this.isPlayer = !!opts.isPlayer;
    this.name = opts.name || 'Rival';
    this.reset(opts.x || 0, opts.y || 0, opts.angle || 0);
  }

  reset(x, y, angle) {
    this.x = x; this.y = y; this.angle = angle;
    this.vx = 0; this.vy = 0; this.speed = 0;
    this.s = 0; this.lateral = 0; this.offroad = false;
    this.drifting = false; this.scraping = false;
    this.lap = 0; this.progress = 0; this.prevS = 0;
    this.checkpoint = false; this.finished = false;
    this.lapStart = 0; this.bestLap = null; this.finishTime = null;
  }

  // input: {throttle, brake, steer (-1..1), handbrake}
  update(dt, input, track) {
    const m = this.model;
    const fx = Math.cos(this.angle), fy = Math.sin(this.angle);
    const rx = -fy, ry = fx; // right vector
    let fwd = this.vx * fx + this.vy * fy;
    let lat = this.vx * rx + this.vy * ry;

    const near = nearestOnTrack(track, this.x, this.y);
    this.s = near.s; this.lateral = near.lateral;
    this.offroad = Math.abs(near.lateral) > track.width;

    // Steering: rate grows with speed, fades near top speed.
    const speedFrac = Math.min(1, Math.abs(fwd) / 220);
    const turnRate = m.turn * speedFrac * (1 - 0.25 * Math.min(1, Math.abs(fwd) / m.topSpeed));
    // A touch of low-speed steering so a car nosed into the barrier can
    // still wiggle free instead of being stuck forever.
    if (Math.abs(fwd) > 4 || input.throttle || input.brake) {
      this.angle += input.steer * turnRate * dt * (fwd < 0 ? -1 : 1);
    }

    // Longitudinal forces.
    const maxFwd = this.offroad ? m.topSpeed * (1 - m.offroadDrag * 0.55) : m.topSpeed;
    if (input.throttle) fwd += m.accel * dt * (fwd < maxFwd ? 1 : 0);
    if (input.brake) {
      if (fwd > 8) fwd -= m.brake * dt;
      else fwd = Math.max(-m.reverse, fwd - m.accel * 0.6 * dt);
    }
    // Rolling drag + sand drag.
    fwd -= fwd * (this.offroad ? 0.9 : 0.25) * dt;
    if (!input.throttle && !input.brake) fwd -= fwd * 0.4 * dt;
    if (fwd > maxFwd) fwd = Math.max(maxFwd, fwd - 260 * dt);

    // Lateral grip: handbrake lets the tail slide.
    const grip = input.handbrake ? m.grip * 0.18 : m.grip;
    lat -= lat * Math.min(1, grip * dt);
    if (input.handbrake) fwd -= fwd * 0.8 * dt;
    this.drifting = Math.abs(lat) > 55 && Math.abs(fwd) > 90;

    // Recompose velocity in the (possibly new) heading frame.
    const nfx = Math.cos(this.angle), nfy = Math.sin(this.angle);
    this.vx = nfx * fwd + (-nfy) * lat;
    this.vy = nfy * fwd + nfx * lat;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.speed = fwd;

    // Barrier: clamp at road edge + BARRIER, scrape costs speed.
    this.scraping = false;
    const near2 = nearestOnTrack(track, this.x, this.y);
    const limit = track.width + BARRIER;
    if (Math.abs(near2.lateral) > limit) {
      const p = track.samples[near2.index];
      const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
      const side = Math.sign(near2.lateral);
      this.x = p.x + nx * side * limit;
      this.y = p.y + ny * side * limit;
      this.vx *= 0.55; this.vy *= 0.55;
      this.speed *= 0.55;
      this.scraping = true;
    }
    this.s = near2.s; this.lateral = near2.lateral;
    this.offroad = Math.abs(near2.lateral) > track.width;
  }
}
