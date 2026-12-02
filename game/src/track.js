// Dune Circuit GP — the circuit: a closed desert loop defined by control
// points, smoothed with a Catmull-Rom spline into dense samples that carry
// cumulative arc length. Everything else (physics, AI, rendering) asks this
// module where the road is.

export const WORLD_W = 1600;
export const WORLD_H = 1100;

// Control points for a kidney-shaped loop: a fast sweeper across the north,
// a tight hairpin at the west end, and a long start/finish straight along
// the south. Roughly 1600x1100 world units.
const CONTROL = [
  [800, 920], [1120, 850], [1310, 640], [1230, 410], [990, 270],
  [720, 230], [500, 300], [380, 470], [430, 650], [600, 800],
];

const HALF_WIDTH = 46;      // road half-width in px
const SAMPLES_PER_SEG = 40; // spline density between control points

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const n = CONTROL.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < SAMPLES_PER_SEG; j++) {
      raw.push(catmullRom(p0, p1, p2, p3, j / SAMPLES_PER_SEG));
    }
  }
  // Cumulative arc length + heading per sample.
  const samples = [];
  let length = 0;
  for (let i = 0; i < raw.length; i++) {
    const [x, y] = raw[i];
    const [nx, ny] = raw[(i + 1) % raw.length];
    if (i > 0) length += Math.hypot(x - raw[i - 1][0], y - raw[i - 1][1]);
    samples.push({ x, y, angle: Math.atan2(ny - y, nx - x), s: length });
  }
  length += Math.hypot(raw[0][0] - raw[raw.length - 1][0], raw[0][1] - raw[raw.length - 1][1]);
  // Start/finish sits on the southern straight, near control point 0.
  let startIndex = 0, best = Infinity;
  samples.forEach((p, i) => {
    const d = Math.hypot(p.x - 800, p.y - 920);
    if (d < best) { best = d; startIndex = i; }
  });
  // Re-base arc length so s = 0 at the start line.
  const s0 = samples[startIndex].s;
  for (const p of samples) p.s = (p.s - s0 + length) % length;
  return { samples, length, width: HALF_WIDTH, startIndex };
}

export function pointAtS(track, s) {
  const L = track.length;
  const w = ((s % L) + L) % L;
  const sm = track.samples;
  // Binary search over samples sorted by s (they are, after re-basing the
  // array order still follows the spline, so scan from a cached hint is
  // simpler: use index proportional to s, then walk).
  let i = Math.floor((w / L) * sm.length) % sm.length;
  // Walk to the bracketing pair (handles the re-based wrap).
  let guard = sm.length + 2;
  while (guard-- > 0) {
    const a = sm[i], b = sm[(i + 1) % sm.length];
    const bs = b.s <= a.s ? b.s + L : b.s;
    const ws = w < a.s ? w + L : w;
    if (ws >= a.s && ws <= bs) {
      const span = bs - a.s || 1;
      const t = (ws - a.s) / span;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: a.angle };
    }
    i = (i + 1) % sm.length;
  }
  const p = sm[track.startIndex];
  return { x: p.x, y: p.y, angle: p.angle };
}

export function nearestOnTrack(track, x, y) {
  const sm = track.samples;
  let bi = 0, bd = Infinity;
  for (let i = 0; i < sm.length; i++) {
    const dx = x - sm[i].x, dy = y - sm[i].y;
    const d = dx * dx + dy * dy;
    if (d < bd) { bd = d; bi = i; }
  }
  const p = sm[bi];
  // Lateral offset: signed distance from the centerline along the normal.
  const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
  const lateral = (x - p.x) * nx + (y - p.y) * ny;
  return { dist: Math.sqrt(bd), s: p.s, lateral, index: bi };
}

// Grid slots behind the start line: two columns, staggered rows.
export function startGridSlots(track, n) {
  const slots = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / 2);
    const side = i % 2 === 0 ? -1 : 1;
    const s = -30 - row * 34;
    const c = pointAtS(track, s);
    const nx = -Math.sin(c.angle), ny = Math.cos(c.angle);
    slots.push({
      x: c.x + nx * side * 20,
      y: c.y + ny * side * 20,
      angle: c.angle,
    });
  }
  return slots;
}
