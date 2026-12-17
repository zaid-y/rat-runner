// Leak: pure geometry. Collisions, line of sight and guard paths. No Three.js and no page.
// Boxes are axis-aligned: { x1, x2, z1, z2 }.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const box = (x, z, w, d) => ({ x1: x - w / 2, x2: x + w / 2, z1: z - d / 2, z2: z + d / 2 });

// Footprint of a terminal desk (1.4 x 0.7) after turning it by `face`.
export const deskSize = (face) => (Math.abs(Math.sin(face)) > 0.5 ? [0.7, 1.4] : [1.4, 0.7]);

// How far a ray from (ax, az) going along the unit direction (dx, dz) travels before it enters one of the boxes,
// up to max. Used to cut vision cones short at walls. A ray that starts inside a box has length 0.
export function rayLength(ax, az, dx, dz, max, boxes) {
  let best = max;
  for (const b of boxes) {
    let t0 = 0, t1 = best;
    if (Math.abs(dx) < 1e-9) { if (ax < b.x1 || ax > b.x2) continue; } else {
      let ta = (b.x1 - ax) / dx, tb = (b.x2 - ax) / dx;
      if (ta > tb) { const s = ta; ta = tb; tb = s; }
      if (ta > t0) t0 = ta; if (tb < t1) t1 = tb;
      if (t0 > t1) continue;
    }
    if (Math.abs(dz) < 1e-9) { if (az < b.z1 || az > b.z2) continue; } else {
      let ta = (b.z1 - az) / dz, tb = (b.z2 - az) / dz;
      if (ta > tb) { const s = ta; ta = tb; tb = s; }
      if (ta > t0) t0 = ta; if (tb < t1) t1 = tb;
      if (t0 > t1) continue;
    }
    best = t0;
  }
  return best;
}

// Which side of the screen a thing dx, dz away from you is on, when you look along yaw (0 = toward -z).
export function hitSide(yaw, dx, dz) {
  const s = Math.sin(yaw), c = Math.cos(yaw), ahead = -s * dx - c * dz, right = c * dx - s * dz;
  return Math.abs(right) > Math.abs(ahead) ? (right > 0 ? 'right' : 'left') : ahead >= 0 ? 'top' : 'bottom';
}

// Does the segment a -> b touch the box grown by pad?
function segHits(ax, az, bx, bz, b, pad) {
  const x1 = b.x1 - pad, x2 = b.x2 + pad, z1 = b.z1 - pad, z2 = b.z2 + pad;
  const dx = bx - ax, dz = bz - az;
  let t0 = 0, t1 = 1;
  if (Math.abs(dx) < 1e-9) { if (ax < x1 || ax > x2) return false; } else {
    let ta = (x1 - ax) / dx, tb = (x2 - ax) / dx;
    if (ta > tb) { const s = ta; ta = tb; tb = s; }
    if (ta > t0) t0 = ta; if (tb < t1) t1 = tb;
    if (t0 > t1) return false;
  }
  if (Math.abs(dz) < 1e-9) { if (az < z1 || az > z2) return false; } else {
    let ta = (z1 - az) / dz, tb = (z2 - az) / dz;
    if (ta > tb) { const s = ta; ta = tb; tb = s; }
    if (ta > t0) t0 = ta; if (tb < t1) t1 = tb;
    if (t0 > t1) return false;
  }
  return true;
}

export function createWorld(level, opts = {}) {
  const R = opts.radius ?? 0.45;          // body radius of the player and guards
  const CELL = opts.cell ?? 0.5;          // guard path grid
  const B = level.navBounds;
  const fixedSight = [...level.walls, ...level.cover].map((o) => box(o.x, o.z, o.w, o.d));
  const fixedSolid = [
    ...fixedSight,
    ...level.terminals.map((t) => { const [w, d] = deskSize(t.face); return box(t.x, t.z, w, d); }),
    ...level.props.map((o) => box(o.x, o.z, o.w, o.d)),       // low or thin things: they block the way, not the view
    ...level.stairs.map((o) => box(o.x, o.z, o.w, o.d)),
  ];
  let sight = fixedSight, solid = fixedSolid;

  const nx = Math.round((B.x2 - B.x1) / CELL), nz = Math.round((B.z2 - B.z1) / CELL);
  const free = new Uint8Array(nx * nz);
  const fields = new Map();
  const cx = (c) => B.x1 + ((c % nx) + 0.5) * CELL;
  const cz = (c) => B.z1 + (Math.floor(c / nx) + 0.5) * CELL;
  const cellOf = (x, z) => {
    const i = Math.floor((x - B.x1) / CELL), j = Math.floor((z - B.z1) / CELL);
    return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i;
  };

  // open[i] says whether door i is open. Closed doors block movement, sight and guard paths.
  function setDoors(open = []) {
    const closed = level.doors.filter((d, i) => !open[i]).map((d) => box(d.x, d.z, d.w, d.d));
    sight = fixedSight.concat(closed);
    solid = fixedSolid.concat(closed);
    for (let c = 0; c < free.length; c++) {
      const x = cx(c), z = cz(c);
      free[c] = solid.every((b) => x < b.x1 - R || x > b.x2 + R || z < b.z1 - R || z > b.z2 + R) ? 1 : 0;
    }
    fields.clear();
  }

  const sightBlocked = (ax, az, bx, bz) => sight.some((b) => segHits(ax, az, bx, bz, b, 0));
  // Vision cones: the same boxes that block sight (walls, cover, pillars and closed doors) cut the drawn cone.
  const sightRay = (ax, az, dx, dz, max) => rayLength(ax, az, dx, dz, max, sight);
  const pathBlocked = (ax, az, bx, bz, pad = R * 0.9) => solid.some((b) => segHits(ax, az, bx, bz, b, pad));

  // In range, inside the view angle and not behind a wall.
  function canSee(fx, fz, face, range, halfAngle, tx, tz) {
    const dx = tx - fx, dz = tz - fz, d = Math.hypot(dx, dz);
    if (d > range) return false;
    if (d > 0.3) {
      let diff = Math.atan2(dx, dz) - face;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      if (Math.abs(diff) > halfAngle) return false;
    }
    return !sightBlocked(fx, fz, tx, tz);
  }

  // Moves a circle { x, z } out of every solid box.
  function pushCircle(p, r = R) {
    for (let it = 0; it < 3; it++) {
      for (const b of solid) {
        const qx = clamp(p.x, b.x1, b.x2), qz = clamp(p.z, b.z1, b.z2);
        const dx = p.x - qx, dz = p.z - qz, d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-12) {
          const d = Math.sqrt(d2), k = (r - d) / d;
          p.x += dx * k; p.z += dz * k;
        } else {                                       // centre inside: leave by the nearest side
          const l = p.x - b.x1, rt = b.x2 - p.x, t = p.z - b.z1, bt = b.z2 - p.z, m = Math.min(l, rt, t, bt);
          if (m === l) p.x = b.x1 - r; else if (m === rt) p.x = b.x2 + r; else if (m === t) p.z = b.z1 - r; else p.z = b.z2 + r;
        }
      }
    }
    return p;
  }

  function nearestFree(x, z) {
    const i0 = clamp(Math.floor((x - B.x1) / CELL), 0, nx - 1), j0 = clamp(Math.floor((z - B.z1) / CELL), 0, nz - 1);
    for (let r = 0; r < 12; r++) {
      let best = -1, bd = Infinity;
      for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) {
        if (i < 0 || j < 0 || i >= nx || j >= nz || (Math.abs(i - i0) !== r && Math.abs(j - j0) !== r)) continue;
        const c = j * nx + i;
        if (!free[c]) continue;
        const d = (cx(c) - x) ** 2 + (cz(c) - z) ** 2;
        if (d < bd) { bd = d; best = c; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  // Steps from every free cell to the target cell (4-way flood fill). Cached per target cell.
  function field(tx, tz) {
    const t = nearestFree(tx, tz);
    if (t < 0) return null;
    if (fields.has(t)) return fields.get(t);
    const dist = new Int32Array(nx * nz).fill(-1), queue = new Int32Array(nx * nz);
    let head = 0, tail = 0;
    dist[t] = 0; queue[tail++] = t;
    while (head < tail) {
      const c = queue[head++], i = c % nx;
      const next = [i > 0 ? c - 1 : -1, i < nx - 1 ? c + 1 : -1, c - nx, c + nx];
      for (const n of next) {
        if (n < 0 || n >= free.length || !free[n] || dist[n] >= 0) continue;
        dist[n] = dist[c] + 1; queue[tail++] = n;
      }
    }
    if (fields.size > 40) fields.clear();
    fields.set(t, dist);
    return dist;
  }

  // The next point to walk to on the way from (x, z) to (tx, tz). Straight there when nothing is in the way,
  // otherwise the farthest cell along the flood-fill path that can be reached in a straight line.
  function nextPoint(x, z, tx, tz) {
    if (!pathBlocked(x, z, tx, tz)) return { x: tx, z: tz };
    const f = field(tx, tz);
    if (!f) return { x: tx, z: tz };
    let c = cellOf(x, z);
    if (c < 0 || f[c] < 0) c = nearestFree(x, z);
    if (c < 0 || f[c] < 0) return { x, z };                // cannot get there: stay put
    let cur = c, best = -1, first = -1;
    for (let s = 0; s < 30 && f[cur] > 0; s++) {
      const i = cur % nx;
      let nxt = -1, bd = f[cur];
      for (const n of [i > 0 ? cur - 1 : -1, i < nx - 1 ? cur + 1 : -1, cur - nx, cur + nx]) {
        if (n >= 0 && n < f.length && f[n] >= 0 && f[n] < bd) { bd = f[n]; nxt = n; }
      }
      if (nxt < 0) break;
      cur = nxt;
      if (first < 0) first = cur;
      if (!pathBlocked(x, z, cx(cur), cz(cur))) best = cur;
    }
    const pick = best >= 0 ? best : first >= 0 ? first : c;
    return f[pick] === 0 && !pathBlocked(x, z, tx, tz, R * 0.5) ? { x: tx, z: tz } : { x: cx(pick), z: cz(pick) };
  }

  // Walking distance from a to b through open doors, or Infinity when there is no way.
  function pathLength(ax, az, bx, bz) {
    const f = field(bx, bz), c = nearestFree(ax, az);
    return f && c >= 0 && f[c] >= 0 ? f[c] * CELL : Infinity;
  }

  setDoors([]);
  return { R, setDoors, canSee, sightBlocked, sightRay, pathBlocked, pushCircle, nextPoint, pathLength, field, nearestFree, isFree: (x, z) => free[cellOf(x, z)] === 1 };
}
