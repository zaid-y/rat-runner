// Run: node test/school.test.mjs
// Checks the school: guard routes are clear, every door needs the right thing, restart spots are safe, and each part of
// the way (in, up, server, down, out) can be done without ever being seen or heard.
import { SCHOOL as L } from '../js/school.js';
import { createWorld, deskSize } from '../js/world.js';

const w = createWorld(L);
let bad = 0;
const fail = (m) => { bad++; console.log('PROBLEM', m); };
const beside = (t) => [t.x + Math.sin(t.face), t.z + Math.cos(t.face)], ring = (s) => [s.x, s.z + s.d / 2 + 0.8];
const [card, board, server] = L.terminals.map(beside), [up1, up2, mid2, mid1] = L.stairs.map(ring), gate = L.stageStarts[0], socket = [L.socket.sx, L.socket.sz], out = [L.exit.x, L.exit.z];

L.guards.forEach((g, gi) => g.path.forEach(([x, z], i) => {
  const [x2, z2] = g.path[(i + 1) % g.path.length];
  if (w.pathBlocked(x, z, x2, z2, 0.45)) fail(`guard ${gi} segment ${i} blocked`);
}));
const things = [...L.walls, ...L.cover, ...L.props, ...L.doors, ...L.stairs, ...L.terminals.map((t) => ({ ...t, w: deskSize(t.face)[0], d: deskSize(t.face)[1] }))];
const walls = new Set(L.walls);
things.forEach((a, i) => things.slice(i + 1).forEach((b) => {
  if (walls.has(a) && walls.has(b)) return;
  if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 0.25 && Math.abs(a.z - b.z) < (a.d + b.d) / 2 - 0.25) fail(`${a.kind || 'thing'} at ${a.x},${a.z} overlaps ${b.kind || 'thing'} at ${b.x},${b.z}`);
}));

const open = (found) => w.setDoors(L.doors.map((d) => d.after < found));
L.stairs.forEach((s, i) => { if (L.stairs[s.to].to !== i) fail(`stairs ${i} do not lead back`); });
// The whole way, leg by leg. found = how many things you have by then. The end of a leg must be shut off one thing earlier.
const LEGS = [
  ['gate to card', 0, [gate.x, gate.z], card], ['card to side stairs', 1, card, up1, true],
  ['upstairs to the socket', 1, up2, socket], ["socket to the head's office", 1, socket, board], ['code to server', 2, board, server, true],
  ['server to middle stairs', 3, server, mid2, true], ['middle stairs to the gate', 3, mid1, out, true],
];
for (const [name, found, from, to, shut] of LEGS) {
  open(found);
  for (const [x, z] of [from, to]) if (!w.isFree(x, z)) fail(`${name}: ${x},${z} is not free`);
  if (w.pathLength(...from, ...to) === Infinity) fail(`${name}: no way`);
  if (shut) { open(found - 1); if (w.pathLength(...from, ...to) < Infinity) fail(`${name}: open too early`); }
}
open(0);
if (w.pathLength(gate.x, gate.z, ...up2) < Infinity) fail('the second floor can be walked to without stairs');
// Locks that you and Ghost open: you can stand there, and walk there while the lock is still shut. Guards can walk to every noise.
for (const d of L.doors) if (d.stand) {
  open(d.after);
  const from = d.after < 0 ? [gate.x, gate.z] : d.z < -55 ? up2 : card;
  if (!w.isFree(...d.stand) || w.pathLength(...from, ...d.stand) === Infinity) fail(`lock at ${d.x},${d.z} cannot be reached`);
}
open(3);
for (const m of L.machines) if (w.pathLength(m.x, m.z, ...(m.z < -55 ? up2 : card)) === Infinity) fail(`machine at ${m.x},${m.z} cannot be reached`);
// Where you start again: free, and no camera sweeps over it.
[...L.stageStarts.map((s) => [s.x, s.z]), up1, up2, mid2, mid1].forEach(([x, z], i) => {
  open(Math.min(i, 3));
  if (!w.isFree(x, z)) fail(`restart spot ${i} not free`);
  for (const g of L.guards) if (g.path.length === 1 && Math.hypot(g.path[0][0] - x, g.path[0][1] - z) < g.hear + 1) fail(`the teacher hears you at restart spot ${i}`);
  for (const c of L.cameras) for (let a = -20; a <= 20; a++) {
    if (w.canSee(c.x, c.z, c.face + (a / 20) * (Math.PI / 4), 10, (25 * Math.PI) / 180, x, z)) { fail(`a camera sweeps over restart spot ${i}`); break; }
  }
});

// A way through: spread over every spot you can stand on unseen, a quarter second at a time. You can wait, sneak
// half a metre, or run one metre (only when no guard is within 4 m to hear it). Guard and camera numbers: see SETTINGS.
const DT = 0.25, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function sneakThrough(from, to, start, limit) {
  const guards = L.guards.map((g) => ({ post: g.path.length === 1 ? g : null, hear: g.hear || 4, path: g.path, x: g.path[0][0], z: g.path[0][1], wp: 0, wait: 0, face: g.path[1] ? Math.atan2(g.path[1][0] - g.path[0][0], g.path[1][1] - g.path[0][1]) : g.face }));
  const key = (x, z) => `${x},${z}`, snap = (v) => Math.round(v * 2) / 2;
  let spots = new Map([[key(snap(from[0]), snap(from[1])), [snap(from[0]), snap(from[1])]]]);
  const clear = new Map();
  const canStep = (x, z, nx, nz) => {
    const k = `${x},${z},${nx},${nz}`;
    if (!clear.has(k)) clear.set(k, !w.pathBlocked(x, z, nx, nz, w.R));
    return clear.get(k);
  };
  for (let time = DT; time < start + limit; time += DT) {
    for (const g of guards) {
      if (g.post) { g.face = g.post.face + g.post.swing * Math.sin(time * 0.8); continue; }
      const [x, z] = g.path[g.wp], d = Math.hypot(x - g.x, z - g.z);
      let want;
      if (d < 0.2) {
        const [nx, nz] = g.path[(g.wp + 1) % g.path.length];
        want = Math.atan2(nx - g.x, nz - g.z); g.wait += DT;
        if (g.wait >= 0.8) { g.wp = (g.wp + 1) % g.path.length; g.wait = 0; }
      } else { const s = Math.min(d, 2.5 * DT); want = Math.atan2(x - g.x, z - g.z); g.x += ((x - g.x) / d) * s; g.z += ((z - g.z) / d) * s; }
      g.face += Math.max(-4 * DT, Math.min(4 * DT, wrap(want - g.face)));
    }
    if (time <= start) continue;                                   // you arrive this many seconds into the patrols
    const seen = (x, z) => guards.some((g) => w.canSee(g.x, g.z, g.face, 8, Math.PI / 6, x, z))
      || L.cameras.some((c, i) => w.canSee(c.x, c.z, c.face + (Math.PI / 4) * Math.sin((time * Math.PI) / 4 + i * 1.7), 10, (25 * Math.PI) / 180, x, z));
    const next = new Map(), tried = new Set();
    for (const [x, z] of spots.values()) for (const step of [0, 0.5, 1]) for (const [dx, dz] of step ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : [[0, 0]]) {
      const nx = x + dx * step, nz = z + dz * step, k = key(nx, nz);
      if (next.has(k) || (step < 1 && tried.has(k)) || Math.abs(nx) > 29 || nz > 27) continue;
      if (step === 1 && guards.some((g) => Math.hypot(g.x - nx, g.z - nz) < g.hear)) continue;
      if (step && !canStep(x, z, nx, nz)) continue;
      if (seen(nx, nz)) { tried.add(k); continue; }
      next.set(k, [nx, nz]);
      if (Math.hypot(nx - to[0], nz - to[1]) < 0.7) return time - start;
    }
    spots = next;
    if (!spots.size) return null;
  }
  return null;
}
for (const [name, found, from, to] of LEGS) {
  open(found);
  const times = [0, 9, 21].map((start) => sneakThrough(from, to, start, 90));
  if (times.includes(null)) fail(`${name}: no unseen way (${times})`); else console.log(`${name}, unseen: ${times.join(' / ')} s at best`);
}
console.log(bad ? `PROBLEMS: ${bad}` : 'ALL OK');
