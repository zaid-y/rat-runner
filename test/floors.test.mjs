// Run: node test/floors.test.mjs
// Checks the 6 round floors without a browser: every spot you must reach is on the floor, outside every block,
// and reachable from the start; bot routes are clear; nothing important sits inside a wall.
import { FLOORS } from '../js/floors.js';

let bad = 0;
const fail = (m) => { bad++; console.log('PROBLEM', m); };
const CELL = 0.25, R0 = 0.4;
for (const num of [6, 5, 4, 3, 2, 1]) {
  const F = FLOORS[num], walk = F.radius - 0.5 - R0;
  const boxes = [];
  for (const [x, z, w, d] of F.blocks || []) boxes.push([x - w / 2, x + w / 2, z - d / 2, z + d / 2]);
  for (const [x, z, w] of F.screens || []) boxes.push([x - w / 2, x + w / 2, z - 0.35, z + 0.35]);
  for (const [x, z, len] of F.flats || []) boxes.push([x - 0.25, x + 0.25, z - len / 2, z + len / 2]);
  for (const [x, z] of F.pits || []) boxes.push([x - 1, x + 1, z - 1, z + 1]);
  if (F.button) boxes.push([F.button[0] - 2, F.button[0] + 2, F.button[1] - 2, F.button[1] + 2]);
  if (F.cheese) boxes.push([F.cheese[0] - 0.4, F.cheese[0] + 0.4, F.cheese[1] - 0.4, F.cheese[1] + 0.4]);
  if (F.power) boxes.push([F.power.x - 0.45, F.power.x + 0.45, F.power.z - 0.3, F.power.z + 0.3]);
  for (const t of F.turrets || []) boxes.push([t.x - 0.3, t.x + 0.3, t.z - 0.3, t.z + 0.3]);
  for (const e of F.eyes || []) boxes.push([e.x - 0.3, e.x + 0.3, e.z - 0.3, e.z + 0.3]);
  const free = (x, z, r = R0) => Math.hypot(x, z) <= walk + R0 - r && !boxes.some(([x1, x2, z1, z2]) => x > x1 - r && x < x2 + r && z > z1 - r && z < z2 + r);
  // Flood fill from the start on a fine grid.
  const n = Math.ceil((2 * F.radius) / CELL), seen = new Uint8Array(n * n), id = (x, z) => Math.floor((z + F.radius) / CELL) * n + Math.floor((x + F.radius) / CELL);
  const q = [id(...F.start)];
  if (!free(...F.start)) fail(`floor ${num}: start not free`);
  seen[q[0]] = 1;
  for (let h = 0; h < q.length; h++) {
    const c = q[h], i = c % n;
    for (const m of [i > 0 ? c - 1 : -1, i < n - 1 ? c + 1 : -1, c - n, c + n]) {
      if (m < 0 || m >= seen.length || seen[m]) continue;
      const x = -F.radius + ((m % n) + 0.5) * CELL, z = -F.radius + (Math.floor(m / n) + 0.5) * CELL;
      if (!free(x, z)) continue;
      seen[m] = 1; q.push(m);
    }
  }
  const reach = (x, z, r, label) => {
    // reachable if some free reachable cell lies within r of the spot
    for (let dz = -r; dz <= r; dz += CELL) for (let dx = -r; dx <= r; dx += CELL) {
      if (Math.hypot(dx, dz) > r) continue;
      const c = id(x + dx, z + dz);
      if (c >= 0 && c < seen.length && seen[c]) return true;
    }
    fail(`floor ${num}: ${label} at ${x},${z} cannot be reached`);
    return false;
  };
  for (const g of F.gears || []) reach(g.x, g.z, g.cage ? 0.9 : 0.9, `gear ${g.n}`);
  reach(...F.hole, 0.9, 'hole');
  if (F.file) reach(...F.file, 1.05, 'file');
  if (F.bowl) reach(...F.bowl, 1.8, 'bowl');
  if (F.power) reach(F.power.x, F.power.z, 1.8, 'power box');
  for (const [x, z] of F.traps || []) reach(x, z, 0.7, 'trap');
  for (const [x, z] of F.bugs || []) {
    if (!free(x, z, 0.35)) fail(`floor ${num}: bug at ${x},${z} inside a block`);
    const clear = (F.bugHoleClear || 0) + (F.bugHome || 0), d = Math.hypot(x - F.hole[0], z - F.hole[1]);
    if (F.bugHoleClear && d < clear) fail(`floor ${num}: bug at ${x},${z} can wander within ${F.bugHoleClear} of the hole (start ${d.toFixed(1)} away)`);
    if (Math.hypot(x - F.start[0], z - F.start[1]) < 5 + (F.bugHome || 0)) fail(`floor ${num}: bug at ${x},${z} could sense you at the start`);
  }
  // The floor marks lead straight from goal to goal, so they must never lead into a pit (you fall in within 1.15).
  const stops = [F.start, ...(F.gears || []).map((g) => [g.x, g.z]), ...(F.file ? [F.file] : []), F.hole];
  for (let i = 1; i < stops.length; i++) for (const [x, z] of F.pits || []) {
    const [ax, az] = stops[i - 1], dx = stops[i][0] - ax, dz = stops[i][1] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    if (Math.hypot(ax + dx * t - x, az + dz * t - z) < 1.5) fail(`floor ${num}: the marks to stop ${i} lead into the pit at ${x},${z}`);
  }
  // Pits have a rim of 1.5 and the hole one of 1.55: they must not overlap each other or hang over the edge.
  for (const [x, z] of F.pits || []) {
    if (Math.hypot(x, z) + 1.5 > F.radius - 0.4) fail(`floor ${num}: pit at ${x},${z} hangs over the edge`);
    if (Math.hypot(x - F.hole[0], z - F.hole[1]) < 3.05) fail(`floor ${num}: pit at ${x},${z} overlaps the hole`);
  }
  for (const b of F.bots || []) {
    if (!b.post) continue;
    reach(...b.post, 0.5, 'waiting bot');
    if (!free(...b.post)) fail(`floor ${num}: waiting bot at ${b.post} inside a block`);
    if (Math.hypot(b.post[0] - F.start[0], b.post[1] - F.start[1]) < 8) fail(`floor ${num}: waiting bot at ${b.post} could see you at the start`);
  }
  for (const b of F.bots || []) b.path.forEach(([x, z], i) => {
    const [x2, z2] = b.path[(i + 1) % b.path.length];
    for (let k = 0; k <= 40; k++) { const px = x + ((x2 - x) * k) / 40, pz = z + ((z2 - z) * k) / 40; if (!free(px, pz)) { fail(`floor ${num}: bot route ${i} blocked near ${px.toFixed(1)},${pz.toFixed(1)}`); break; } }
  });
  if (F.watchdog && !free(...F.watchdog, 0.6)) fail(`floor ${num}: watchdog inside a block`);
  console.log(`floor ${num} (${F.name}) checked, ${q.length} reachable cells`);
}
console.log(bad ? `PROBLEMS: ${bad}` : 'ALL OK');

