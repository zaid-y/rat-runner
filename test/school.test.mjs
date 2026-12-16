// Run: node test/school.test.mjs
// Checks the school map: guard routes are clear, the stairs need the card, restart spots are safe, and there is a way
// from the gate to the card and from the card to the stairs without ever being seen or heard.
import { SCHOOL as L } from '../js/school.js';
import { createWorld, deskSize } from '../js/world.js';

const w = createWorld(L);
let bad = 0;
const fail = (m) => { bad++; console.log('PROBLEM', m); };
const t = L.terminals[0], u = L.uplink, [gate, card] = L.stageStarts;
const cardSpot = [t.x + Math.sin(t.face), t.z + Math.cos(t.face)], stairs = [u.x + Math.sin(u.face) * u.stand, u.z + Math.cos(u.face) * u.stand];

L.guards.forEach((g, gi) => g.path.forEach(([x, z], i) => {
  const [x2, z2] = g.path[(i + 1) % g.path.length];
  if (w.pathBlocked(x, z, x2, z2, 0.45)) fail(`guard ${gi} segment ${i} blocked`);
}));
const things = [...L.walls, ...L.cover, ...L.props, ...L.doors, { ...t, w: deskSize(t.face)[0], d: deskSize(t.face)[1] }, u];
const walls = new Set(L.walls);
things.forEach((a, i) => things.slice(i + 1).forEach((b) => {
  if (walls.has(a) && walls.has(b)) return;
  if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 0.25 && Math.abs(a.z - b.z) < (a.d + b.d) / 2 - 0.25) fail(`${a.kind || 'thing'} at ${a.x},${a.z} overlaps ${b.kind || 'thing'} at ${b.x},${b.z}`);
}));

const open = (hasCard) => w.setDoors(L.doors.map((d) => hasCard && d.after === 0));
open(false);
if (w.pathLength(gate.x, gate.z, ...cardSpot) === Infinity) fail('card cannot be reached');
if (w.pathLength(gate.x, gate.z, ...stairs) < Infinity) fail('stairs can be reached without the card');
open(true);
if (w.pathLength(card.x, card.z, ...stairs) === Infinity) fail('stairs cannot be reached with the card');
for (const [name, s] of [['gate', gate], ['card', card]]) {
  if (!w.isFree(s.x, s.z)) fail(`${name} restart spot not free`);
  for (const c of L.cameras) for (let a = -20; a <= 20; a++) {
    if (w.canSee(c.x, c.z, c.face + (a / 20) * (Math.PI / 4), 10, (25 * Math.PI) / 180, s.x, s.z)) { fail(`a camera sweeps over the ${name} restart spot`); break; }
  }
}

// A way through: spread over every spot you can stand on unseen, a quarter second at a time. You can wait, sneak
// half a metre, or walk one metre (only when no guard is within 4 m to hear it). Guard and camera numbers: see SETTINGS.
const DT = 0.25, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function sneakThrough(from, to, limit) {
  const guards = L.guards.map((g) => ({ path: g.path, x: g.path[0][0], z: g.path[0][1], wp: 0, wait: 0, face: Math.atan2(g.path[1][0] - g.path[0][0], g.path[1][1] - g.path[0][1]) }));
  const key = (x, z) => `${x},${z}`, snap = (v) => Math.round(v * 2) / 2;
  let spots = new Map([[key(snap(from[0]), snap(from[1])), [snap(from[0]), snap(from[1])]]]);
  const clear = new Map();
  const canStep = (x, z, nx, nz) => {
    const k = `${x},${z},${nx},${nz}`;
    if (!clear.has(k)) clear.set(k, !w.pathBlocked(x, z, nx, nz, w.R));
    return clear.get(k);
  };
  for (let time = DT; time < limit; time += DT) {
    for (const g of guards) {
      const [x, z] = g.path[g.wp], d = Math.hypot(x - g.x, z - g.z);
      let want;
      if (d < 0.2) {
        const [nx, nz] = g.path[(g.wp + 1) % g.path.length];
        want = Math.atan2(nx - g.x, nz - g.z); g.wait += DT;
        if (g.wait >= 0.8) { g.wp = (g.wp + 1) % g.path.length; g.wait = 0; }
      } else { const s = Math.min(d, 2.5 * DT); want = Math.atan2(x - g.x, z - g.z); g.x += ((x - g.x) / d) * s; g.z += ((z - g.z) / d) * s; }
      g.face += Math.max(-4 * DT, Math.min(4 * DT, wrap(want - g.face)));
    }
    const seen = (x, z) => guards.some((g) => w.canSee(g.x, g.z, g.face, 8, Math.PI / 6, x, z))
      || L.cameras.some((c, i) => w.canSee(c.x, c.z, c.face + (Math.PI / 4) * Math.sin((time * Math.PI) / 4 + i * 1.7), 10, (25 * Math.PI) / 180, x, z));
    const next = new Map(), tried = new Set();
    for (const [x, z] of spots.values()) for (const step of [0, 0.5, 1]) for (const [dx, dz] of step ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : [[0, 0]]) {
      const nx = x + dx * step, nz = z + dz * step, k = key(nx, nz);
      if (next.has(k) || (step < 1 && tried.has(k)) || Math.abs(nx) > 29 || nz > 27) continue;
      if (step === 1 && guards.some((g) => Math.hypot(g.x - nx, g.z - nz) < 4)) continue;
      if (step && !canStep(x, z, nx, nz)) continue;
      if (seen(nx, nz)) { tried.add(k); continue; }
      next.set(k, [nx, nz]);
      if (Math.hypot(nx - to[0], nz - to[1]) < 0.7) return time;
    }
    spots = next;
    if (!spots.size) return null;
  }
  return null;
}
open(false);
const a = sneakThrough([gate.x, gate.z], cardSpot, 120);
open(true);
const b = sneakThrough([card.x, card.z], stairs, 120);
if (!a) fail('no unseen way from the gate to the card'); else console.log(`gate to card unseen: ${a} s at best`);
if (!b) fail('no unseen way from the card to the stairs'); else console.log(`card to stairs unseen: ${b} s at best`);
console.log(bad ? `PROBLEMS: ${bad}` : 'ALL OK');
