// Dune Circuit GP — all canvas drawing: desert scenery, the track ribbon
// with kerbs and the start gantry, top-down car silhouettes, dust and tire
// marks, and the HUD (lap, position, speed, timer, minimap, countdown
// lights, title and results overlays). The camera follows the player with
// a little velocity lookahead.

import { WORLD_W, WORLD_H } from './track.js';

// Deterministic scenery placement (seeded, same desert every run).
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SCENERY = (() => {
  const rng = mulberry32(20261202);
  const items = [];
  for (let i = 0; i < 90; i++) {
    items.push({ kind: 'dune', x: rng() * WORLD_W, y: rng() * WORLD_H, r: 60 + rng() * 160, a: rng() * Math.PI });
  }
  for (let i = 0; i < 46; i++) items.push({ kind: 'cactus', x: rng() * WORLD_W, y: rng() * WORLD_H, s: 0.7 + rng() * 0.7 });
  for (let i = 0; i < 40; i++) items.push({ kind: 'rock', x: rng() * WORLD_W, y: rng() * WORLD_H, s: 0.6 + rng() * 1.1, a: rng() * Math.PI });
  return items;
})();

export function fmtTime(t) {
  if (t == null || !isFinite(t)) return '--:--.-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return m + ':' + s.toFixed(1).padStart(4, '0');
}

function drawDesert(ctx, view) {
  const g = ctx.createLinearGradient(view.x, view.y, view.x, view.y + view.h);
  g.addColorStop(0, '#e8c88a');
  g.addColorStop(1, '#d9a95e');
  ctx.fillStyle = g;
  ctx.fillRect(view.x, view.y, view.w, view.h);
  for (const it of SCENERY) {
    if (it.x < view.x - 200 || it.x > view.x + view.w + 200 || it.y < view.y - 200 || it.y > view.y + view.h + 200) continue;
    if (it.kind === 'dune') {
      ctx.save();
      ctx.translate(it.x, it.y); ctx.rotate(it.a);
      ctx.fillStyle = 'rgba(196,146,74,0.35)';
      ctx.beginPath(); ctx.ellipse(0, 0, it.r, it.r * 0.32, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(240,208,150,0.4)';
      ctx.beginPath(); ctx.ellipse(0, -it.r * 0.08, it.r * 0.8, it.r * 0.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (it.kind === 'cactus') {
      ctx.save(); ctx.translate(it.x, it.y); ctx.scale(it.s, it.s);
      ctx.fillStyle = '#3f7d3a';
      ctx.fillRect(-3, -14, 6, 28);
      ctx.fillRect(-11, -6, 5, 12); ctx.fillRect(-11, -6, 8, 4);
      ctx.fillRect(6, -10, 5, 12); ctx.fillRect(3, -10, 8, 4);
      ctx.restore();
    } else {
      ctx.save(); ctx.translate(it.x, it.y); ctx.rotate(it.a); ctx.scale(it.s, it.s);
      ctx.fillStyle = '#9a7b58';
      ctx.beginPath();
      ctx.moveTo(-10, 5); ctx.lineTo(-4, -7); ctx.lineTo(6, -5); ctx.lineTo(11, 4); ctx.lineTo(3, 8);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
}

function edgePoint(p, side, dist) {
  const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
  return [p.x + nx * side * dist, p.y + ny * side * dist];
}

function drawTrack(ctx, track, view) {
  const sm = track.samples;
  const w = track.width;
  // Asphalt ribbon.
  ctx.beginPath();
  sm.forEach((p, i) => { const [x, y] = edgePoint(p, 1, w); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
  for (let i = sm.length - 1; i >= 0; i--) { const [x, y] = edgePoint(sm[i], -1, w); ctx.lineTo(x, y); }
  ctx.closePath();
  ctx.fillStyle = '#3d3a38';
  ctx.fill();
  // Sand-coloured runoff ring just outside the asphalt.
  ctx.strokeStyle = 'rgba(170,120,60,0.55)';
  ctx.lineWidth = 7;
  ctx.stroke();
  // Centre dashes.
  ctx.strokeStyle = 'rgba(240,230,200,0.35)';
  ctx.lineWidth = 2;
  ctx.setLineDash([16, 22]);
  ctx.beginPath();
  sm.forEach((p, i) => { i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); });
  ctx.closePath(); ctx.stroke();
  ctx.setLineDash([]);
  // Kerbs on the outside of bends + white edge lines.
  for (let i = 0; i < sm.length; i += 2) {
    const p = sm[i];
    if (p.x < view.x - 120 || p.x > view.x + view.w + 120 || p.y < view.y - 120 || p.y > view.y + view.h + 120) continue;
    const q = sm[(i + 8) % sm.length];
    let bend = q.angle - p.angle;
    while (bend > Math.PI) bend -= Math.PI * 2;
    while (bend < -Math.PI) bend += Math.PI * 2;
    for (const side of [1, -1]) {
      const [x1, y1] = edgePoint(p, side, w - 3);
      const [x2, y2] = edgePoint(sm[(i + 2) % sm.length], side, w - 3);
      const outside = (side === 1 && bend < -0.06) || (side === -1 && bend > 0.06);
      ctx.strokeStyle = outside ? ((i / 2) % 2 ? '#c23b2e' : '#f2ede2') : 'rgba(242,237,226,0.8)';
      ctx.lineWidth = outside ? 6 : 2.5;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
  }
  drawStartLine(ctx, track);
}

function drawStartLine(ctx, track) {
  const p = track.samples[track.startIndex];
  const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
  const fx = Math.cos(p.angle), fy = Math.sin(p.angle);
  // Checker strip across the road.
  const cols = 8, rows = 2, cell = (track.width * 2) / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#16161a' : '#f5f2ea';
      const lat = -track.width + c * cell;
      const along = (r - rows / 2) * cell;
      ctx.save();
      ctx.translate(p.x + nx * lat + fx * along, p.y + ny * lat + fy * along);
      ctx.rotate(p.angle);
      ctx.fillRect(0, 0, cell, cell);
      ctx.restore();
    }
  }
  // Gantry: two posts and a banner over the line.
  const post = track.width + 14;
  ctx.fillStyle = '#5a4632';
  for (const side of [1, -1]) {
    ctx.save();
    ctx.translate(p.x + nx * side * post, p.y + ny * side * post);
    ctx.rotate(p.angle);
    ctx.fillRect(-4, -4, 8, 8);
    ctx.restore();
  }
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.fillStyle = '#8c2f22';
  ctx.fillRect(-10, -post, 20, post * 2);
  ctx.fillStyle = '#f7ead2';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.save(); ctx.rotate(Math.PI / 2);
  ctx.fillText('DUNE CIRCUIT GP', 0, 0);
  ctx.restore(); ctx.restore();
}

function drawCar(ctx, car) {
  const m = car.model;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  const L = m.length, W = m.width;
  // Shadow.
  ctx.fillStyle = 'rgba(60,40,15,0.3)';
  ctx.fillRect(-L / 2 + 2, -W / 2 + 3, L, W);
  if (car.isPlayer) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 0, L * 0.72, W * 0.95, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // Wheels.
  ctx.fillStyle = '#141416';
  const wo = m.buggy ? 2.5 : 1;
  for (const [wx, wy] of [[L * 0.32, -W / 2 - wo], [L * 0.32, W / 2 + wo - 4], [-L * 0.32, -W / 2 - wo], [-L * 0.32, W / 2 + wo - 4]]) {
    ctx.fillRect(wx - 4, wy, 8, 4);
  }
  // Body.
  ctx.fillStyle = car.color;
  ctx.beginPath();
  ctx.moveTo(L / 2, 0);
  ctx.lineTo(L * 0.28, -W / 2);
  ctx.lineTo(-L / 2, -W / 2);
  ctx.lineTo(-L / 2, W / 2);
  ctx.lineTo(L * 0.28, W / 2);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = m.accent;
  if (m.buggy) {
    // Open cockpit + roll bar.
    ctx.fillRect(-L * 0.16, -W * 0.3, L * 0.3, W * 0.6);
    ctx.strokeStyle = '#2b2b30'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-L * 0.18, -W * 0.34); ctx.lineTo(-L * 0.18, W * 0.34); ctx.stroke();
    ctx.fillStyle = '#f5e9c9';
    ctx.beginPath(); ctx.arc(-L * 0.02, 0, 3.4, 0, Math.PI * 2); ctx.fill(); // driver helmet
  } else {
    // Coupe glasshouse + spoiler.
    ctx.fillRect(-L * 0.2, -W * 0.32, L * 0.42, W * 0.64);
    ctx.fillStyle = '#cfe4ff';
    ctx.fillRect(L * 0.1, -W * 0.28, L * 0.12, W * 0.56);
    if (m.spoiler) {
      ctx.fillStyle = m.accent;
      ctx.fillRect(-L / 2 - 2, -W * 0.55, 5, W * 1.1);
    }
  }
  // Nose stripe.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(L * 0.22, -2, L * 0.26, 4);
  ctx.restore();
}

function drawMinimap(ctx, state, W) {
  const { track, cars } = state;
  const mw = 168, mh = 116, x0 = W - mw - 14, y0 = 14;
  ctx.fillStyle = 'rgba(20,14,6,0.62)';
  ctx.fillRect(x0, y0, mw, mh);
  const sx = mw / WORLD_W, sy = mh / WORLD_H;
  ctx.strokeStyle = '#e8d9b0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  track.samples.forEach((p, i) => {
    const x = x0 + p.x * sx, y = y0 + p.y * sy;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.closePath(); ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car.isPlayer ? '#ffffff' : car.color;
    ctx.beginPath();
    ctx.arc(x0 + car.x * sx, y0 + car.y * sy, car.isPlayer ? 3.4 : 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHUD(ctx, state, W, H) {
  const p = state.player;
  ctx.textBaseline = 'top';
  // Top-left: lap + position + timer.
  ctx.fillStyle = 'rgba(20,14,6,0.62)';
  ctx.fillRect(14, 14, 196, 96);
  ctx.fillStyle = '#f7ead2';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LAP ' + Math.min(state.lapsTotal, p.lap + 1) + '/' + state.lapsTotal, 26, 22);
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('POS ' + state.playerPos + '/' + state.cars.length, 26, 54);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('TIME ' + fmtTime(state.raceTime) + '   BEST ' + fmtTime(p.bestLap), 26, 82);
  // Bottom-right: speed.
  const kmh = Math.round(Math.abs(p.speed) * 0.36);
  ctx.fillStyle = 'rgba(20,14,6,0.62)';
  ctx.fillRect(W - 178, H - 92, 164, 78);
  ctx.fillStyle = '#f7ead2';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh), W - 70, H - 84);
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('km/h', W - 26, H - 52);
  drawMinimap(ctx, state, W);
}

function drawCountdown(ctx, state, W, H) {
  const n = state.countdown; // 3,2,1 lit; 0 = GO
  const cx = W / 2, cy = 90;
  ctx.fillStyle = 'rgba(20,14,6,0.7)';
  ctx.fillRect(cx - 96, cy - 26, 192, 52);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = n === 0 ? '#39d353' : (i < 3 - n + 1 ? '#e8452c' : '#4a4238');
    ctx.beginPath(); ctx.arc(cx - 52 + i * 52, cy, 16, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#f7ead2';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(n === 0 ? 'GO!' : String(n), W / 2, H * 0.32);
}

function drawTitle(ctx, state, W, H) {
  ctx.fillStyle = 'rgba(24,14,4,0.78)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2b24a';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('DUNE CIRCUIT GP', W / 2, H * 0.2);
  ctx.fillStyle = '#f7ead2';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('3 laps · 5 rivals · one desert circuit', W / 2, H * 0.2 + 52);
  // Car select cards.
  state.models.forEach((m, i) => {
    const cx = W / 2 + (i === 0 ? -190 : 190), cy = H * 0.5;
    const sel = state.selectedModel === i;
    ctx.fillStyle = sel ? 'rgba(242,178,74,0.25)' : 'rgba(255,255,255,0.07)';
    ctx.fillRect(cx - 150, cy - 90, 300, 180);
    ctx.strokeStyle = sel ? '#f2b24a' : '#8a7a5c';
    ctx.lineWidth = sel ? 3 : 1.5;
    ctx.strokeRect(cx - 150, cy - 90, 300, 180);
    ctx.save();
    ctx.translate(cx, cy - 30);
    ctx.scale(2.2, 2.2);
    drawCar(ctx, { x: 0, y: 0, angle: 0, model: m, color: m.body, isPlayer: false });
    ctx.restore();
    ctx.fillStyle = '#f7ead2';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(m.name, cx, cy + 34);
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillStyle = '#d9c9a4';
    ctx.fillText(m.blurb, cx, cy + 60);
  });
  ctx.fillStyle = '#f7ead2';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('Press ENTER to race', W / 2, H * 0.74);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#d9c9a4';
  ctx.fillText('Arrows / WASD drive · Space handbrake · R restart · ← → choose car', W / 2, H * 0.74 + 34);
}

function drawResults(ctx, state, W, H) {
  ctx.fillStyle = 'rgba(24,14,4,0.8)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f2b24a';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText('FINISH — P' + state.playerPos, W / 2, H * 0.24);
  ctx.fillStyle = '#f7ead2';
  ctx.font = '24px system-ui, sans-serif';
  ctx.fillText('Total time  ' + fmtTime(state.player.finishTime), W / 2, H * 0.24 + 64);
  ctx.fillText('Best lap  ' + fmtTime(state.player.bestLap), W / 2, H * 0.24 + 102);
  // Final order table.
  ctx.font = '20px system-ui, sans-serif';
  state.standings.forEach((car, i) => {
    ctx.fillStyle = car.isPlayer ? '#f2b24a' : '#e6d7b4';
    ctx.fillText((i + 1) + '.  ' + car.name + (car.finishTime != null ? '   ' + fmtTime(car.finishTime) : ''), W / 2, H * 0.44 + i * 32);
  });
  ctx.fillStyle = '#f7ead2';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('Press R to race again', W / 2, H * 0.82);
}

export function drawScene(ctx, state) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const player = state.player;
  const scale = state.cameraScale || 1.15;
  const camX = player.x + player.vx * 0.35;
  const camY = player.y + player.vy * 0.35;
  const view = { x: camX - W / (2 * scale), y: camY - H / (2 * scale), w: W / scale, h: H / scale };

  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(-view.x, -view.y);
  drawDesert(ctx, view);
  drawTrack(ctx, state.track, view);
  // Tire marks under the cars.
  ctx.fillStyle = 'rgba(25,20,16,0.5)';
  for (const t of state.tireMarks) ctx.fillRect(t.x - 2, t.y - 2, 4, 4);
  for (const car of state.cars) if (!car.isPlayer) drawCar(ctx, car);
  drawCar(ctx, player);
  // Dust.
  for (const d of state.dust) {
    ctx.fillStyle = 'rgba(222,190,130,' + (0.5 * d.life) + ')';
    ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  if (state.mode === 'title') { drawTitle(ctx, state, W, H); return; }
  drawHUD(ctx, state, W, H);
  if (state.mode === 'countdown') drawCountdown(ctx, state, W, H);
  if (state.mode === 'results') drawResults(ctx, state, W, H);
}
