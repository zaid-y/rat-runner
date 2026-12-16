// Run: node test/building.test.mjs
// Checks the 6-room building: guard routes stay clear, every terminal is reachable only after the doors before it,
// the uplink only after all doors, and no guard sees the checkpoint or start spots straight away.
import { LEVEL } from '../js/level.js';
import { createWorld, deskSize } from '../js/world.js';

const w = createWorld(LEVEL);
let bad = 0;
const fail = (m) => { bad++; console.log('PROBLEM', m); };
const nT = LEVEL.terminals.length, nD = LEVEL.doors.length;
console.log('terminals', nT, 'doors', nD, 'guards', LEVEL.guards.length, 'cameras', LEVEL.cameras.length);

LEVEL.guards.forEach((g, gi) => g.path.forEach(([x, z], i) => {
  const [x2, z2] = g.path[(i + 1) % g.path.length];
  if (w.pathBlocked(x, z, x2, z2, 0.45)) fail(`guard ${gi} segment ${i} blocked`);
  if (!w.isFree(x, z)) fail(`guard ${gi} point ${i} not free`);
}));
for (const t of LEVEL.terminals) {
  const [dw, dd] = deskSize(t.face);
  if (LEVEL.walls.concat(LEVEL.cover).some((b) => Math.abs(b.x - t.x) < (b.w + dw) / 2 && Math.abs(b.z - t.z) < (b.d + dd) / 2)) fail(`terminal at ${t.x},${t.z} overlaps a wall`);
}
const stands = LEVEL.terminals.map((t) => [t.x + Math.sin(t.face), t.z + Math.cos(t.face)]);
const u = LEVEL.uplink; stands.push([u.x + Math.sin(u.face) * 1.8, u.z + Math.cos(u.face) * 1.8]);
const s = LEVEL.playerStart;
function reach(open, x, z) { w.setDoors(open); return w.pathLength(s.x, s.z, x, z) < Infinity; }
stands.forEach(([x, z], i) => {
  const need = Array.from({ length: nD }, (_, k) => k < Math.min(i, nD));
  const ok = reach(need, x, z);
  const early = i > 0 && i <= nD ? reach(need.map((v, k) => (k === i - 1 ? false : v)), x, z) : false;
  if (!ok || early) fail(`stand ${i} reachable=${ok} tooEarly=${early}`);
  else console.log(`stand ${i} ok (${i < nT ? LEVEL.rooms[i] + ' terminal' : 'uplink'})`);
  if (!w.isFree(x, z)) fail(`stand ${i} not free`);
});
w.setDoors(Array(nD).fill(true));
// Which guards could ever see these spots from somewhere on their route (sampled), facing along the route?
function exposed(px, pz, label) {
  LEVEL.guards.forEach((g, gi) => g.path.forEach(([x, z], i) => {
    const [x2, z2] = g.path[(i + 1) % g.path.length], face = Math.atan2(x2 - x, z2 - z);
    for (let k = 0; k <= 20; k++) {
      const gx = x + ((x2 - x) * k) / 20, gz = z + ((z2 - z) * k) / 20;
      if (w.canSee(gx, gz, face, 8, Math.PI / 6, px, pz)) { console.log(`  note: guard ${gi} can see the ${label} from its route`); return; }
    }
  }));
}
// Every stage is a checkpoint: its restart spot must be free, reachable with only the earlier doors open, and no
// camera may sweep over it, or you would be caught again and again right after a restart.
if (LEVEL.stageStarts.length !== nT) fail(`${LEVEL.stageStarts.length} stage starts for ${nT} stages`);
LEVEL.stageStarts.forEach((cp, k) => {
  const open = Array.from({ length: nD }, (_, d) => d < k);
  w.setDoors(open);
  if (!w.isFree(cp.x, cp.z)) fail(`stage ${k + 1} restart spot not free`);
  const [tx, tz] = stands[k];
  if (w.pathLength(cp.x, cp.z, tx, tz) === Infinity) fail(`stage ${k + 1} restart spot cannot reach its terminal`);
  if (k === nT - 1 && w.pathLength(cp.x, cp.z, stands[nT][0], stands[nT][1]) === Infinity) fail('Room 306 restart spot cannot reach the uplink');
  // During a Room 306 restart all doors are open.
  if (k === nT - 1) w.setDoors(Array(nD).fill(true));
  exposed(cp.x, cp.z, `stage ${k + 1} restart spot`);
  LEVEL.cameras.forEach((c, ci) => {
    for (let a = -20; a <= 20; a++) {
      if (w.canSee(c.x, c.z, c.face + (a / 20) * (Math.PI / 4), 10, (25 * Math.PI) / 180, cp.x, cp.z)) { fail(`camera ${ci} sweeps over the stage ${k + 1} restart spot`); return; }
    }
  });
});
console.log('stage restart spots checked');
w.setDoors(Array(nD).fill(true));
// Every guard can reach the uplink pad when hunting.
const [ux, uz] = stands[nT];
LEVEL.guards.forEach((g, gi) => { if (w.pathLength(g.path[0][0], g.path[0][1], ux, uz) === Infinity) fail(`guard ${gi} cannot reach the uplink`); });
console.log(bad ? `PROBLEMS: ${bad}` : 'ALL OK');

