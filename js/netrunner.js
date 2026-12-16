// Leak: "Netrunner", the world inside a terminal (part 2 of the game, based on the Netrunner prototype, save 926f31f).
// When you jack in, you dive into a first-person maze drawn with the same dark stone look as the building.
// Hack every data node with the node puzzle, then walk through the gate to copy the file. Guards patrol the
// corridors: stay out of their light, sneak, or knock them out from behind with E.
// This file builds and runs the maze. main.js shows the puzzle panel and the HUD, passes the input in,
// and reads the events that come back from update().
import * as THREE from 'three';
import { createWall, createDoor, createFloor, createGuard, createVisionCone, createTerminal, PALETTE, LIGHT, CONE_RAYS } from './art.js';
import { rayLength } from './world.js';

export const NR_LEVELS = [
  { size: 5, nodes: 1, guards: 1, dangerRate: 1 },     // computer 1
  { size: 6, nodes: 2, guards: 2, dangerRate: 1 },     // computer 2
  { size: 7, nodes: 3, guards: 3, dangerRate: 1.5 },   // computer 3: danger fills 1.5x faster
];
export const NR = {
  cell: 6, height: 3, wall: 0.5, radius: 0.4, eye: 1.6, sneakEye: 1.1,
  walkSpeed: 5, sneakSpeed: 2.5, keyTurn: 2.2,          // units per second, radians per second
  view: 9, halfAngle: 0.5, sneakView: 0.6, chaseView: 14,
  guardSpeed: { patrol: 2, search: 3.2, chase: 4.4 },
  seenDanger: 0.2, dangerDecay: 0.04,                  // danger per second while seen / drop per second while hidden
  // Puzzle costs inside Netrunner (normal fail, risky fail, Reset). Lower than the building's 15/45/10,
  // and the computer 3 speed-up does not apply to them, only to danger that builds while you are seen.
  puzzleCost: { normal: 0.07, risky: 0.25, reset: 0.04 },
  catchDist: 1.1, loseSight: 2.5, searchWait: 3.5, hearRange: 3.5,
  nodeReach: 2.6, takedownReach: 2.4, gateReach: 2.2,
  fov: 75, diveTime: 1, stepEvery: 0.45, maxStep: 0.15,   // maxStep: longest single move before walls are checked
  fogNear: 8, fogFar: 26,
};

const DIRS = [['N', -1, 0], ['S', 1, 0], ['W', 0, -1], ['E', 0, 1]];
const CONE_ALERT = { patrol: 0, search: 0.45, chase: 1 };

function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// A maze of n x n cells. v[r][c]: wall east of the cell. h[r][c]: wall south of the cell.
function makeMaze(n, rng, start) {
  const v = [...Array(n)].map(() => Array(n).fill(true)), h = [...Array(n)].map(() => Array(n).fill(true));
  const seen = [...Array(n)].map(() => Array(n).fill(false)), stack = [start];
  seen[start[0]][start[1]] = true;
  while (stack.length) {
    const [r, c] = stack[stack.length - 1];
    const nb = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < n && b < n && !seen[a][b]);
    if (!nb.length) { stack.pop(); continue; }
    const [a, b] = nb[Math.floor(rng() * nb.length)];
    if (a < r) h[a][c] = false; else if (a > r) h[r][c] = false; else if (b < c) v[r][b] = false; else v[r][c] = false;
    seen[a][b] = true;
    stack.push([a, b]);
  }
  for (let k = 0; k < n * 1.5; k++) {                  // a few extra openings make loops, so you can slip round a guard
    const r = Math.floor(rng() * (n - 1)), c = Math.floor(rng() * (n - 1));
    if (rng() < 0.5) v[r][c] = false; else h[r][c] = false;
  }
  const open = (r, c, d) => (d === 'N' ? r > 0 && !h[r - 1][c] : d === 'S' ? r < n - 1 && !h[r][c] : d === 'W' ? c > 0 && !v[r][c - 1] : c < n - 1 && !v[r][c]);
  return { n, v, h, open };
}

export function createNetrunner() {
  const C = NR.cell, HGT = NR.height, T = NR.wall;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.bg);
  scene.fog = new THREE.Fog(PALETTE.bg, NR.fogNear, NR.fogFar);   // past your lantern, the maze sinks into the dark
  const camera = new THREE.PerspectiveCamera(NR.fov, 1, 0.1, 60);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  // You carry the lantern, as in the building. It turns red as the danger rises.
  const LANTERN = new THREE.Color(PALETTE.lantern), DANGER = new THREE.Color(PALETTE.danger), tint = new THREE.Color();
  const L = LIGHT.lantern;
  const lantern = new THREE.PointLight(PALETTE.lantern, L.strength / Math.max(LANTERN.r, LANTERN.g, LANTERN.b), L.range, 1);
  lantern.position.set(0.2, -0.2, 0);
  camera.add(lantern);
  const moon = new THREE.DirectionalLight(0xffffff, LIGHT.moon);          // the same dim light from above as the building
  moon.position.set(-4, 24, 6);
  scene.add(moon, moon.target);
  const trailGeo = new THREE.PlaneGeometry(0.18, 0.18).rotateX(-Math.PI / 2);
  const trailMat = new THREE.MeshBasicMaterial({ color: PALETTE.lantern, transparent: true, opacity: 0.7, fog: false });

  const S = { active: false, level: 0, def: null, maze: null, group: null, walls: [], solids: [], nodes: [], guards: [],
    yaw: 0, pitch: 0, x: 0, z: 0, danger: 0, t: 0, dive: 0, seen: false, stepT: 0, gateOpen: false, over: false,
    gate: null, trail: [], clarity: 3 };
  const cx = (c) => (c - (S.maze.n - 1) / 2) * C, cz = (r) => (r - (S.maze.n - 1) / 2) * C;
  const toCell = (v) => Math.max(0, Math.min(S.maze.n - 1, Math.round(v / C + (S.maze.n - 1) / 2)));
  const cellOf = (x, z) => [toCell(z), toCell(x)];

  // Cells to walk through after `from`, ending at `to`.
  function path(from, to) {
    const n = S.maze.n, key = (r, c) => r * n + c, next = new Map([[key(...to), null]]), q = [to];
    for (const [r, c] of q) for (const [d, dr, dc] of DIRS) {
      if (S.maze.open(r, c, d) && !next.has(key(r + dr, c + dc))) { next.set(key(r + dr, c + dc), [r, c]); q.push([r + dr, c + dc]); }
    }
    const out = [];
    let p = next.get(key(...from));
    while (p) { out.push(p); p = next.get(key(...p)); }
    return out;
  }
  // Exact wall test along a line, the same one that cuts the vision cones, so a cone never shows less than a guard sees.
  function blocked(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz);
    return d > 1e-6 && rayLength(ax, az, dx / d, dz / d, d, S.sightBoxes) < d - 1e-3;
  }
  function fitCone(g) {
    const d = g.reach || (g.reach = new Array(CONE_RAYS));
    for (let i = 0; i < CONE_RAYS; i++) {
      const a = g.a + g.cone.userData.rayAngle(i, CONE_RAYS);
      d[i] = rayLength(g.x, g.z, Math.sin(a), Math.cos(a), NR.view, S.sightBoxes);
    }
    g.cone.userData.setReach(d);
  }
  function collide(p, r) {
    for (const w of S.solids) {
      const qx = Math.max(w.x - w.hw, Math.min(w.x + w.hw, p.x)), qz = Math.max(w.z - w.hd, Math.min(w.z + w.hd, p.z));
      const dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d > 1e-4) { p.x = qx + (dx / d) * r; p.z = qz + (dz / d) * r; continue; }
      // Centre inside the wall: leave by the nearest side, never sideways through it.
      const l = p.x - (w.x - w.hw), rt = w.x + w.hw - p.x, t = p.z - (w.z - w.hd), b = w.z + w.hd - p.z, m = Math.min(l, rt, t, b);
      if (m === l) p.x = w.x - w.hw - r; else if (m === rt) p.x = w.x + w.hw + r; else if (m === t) p.z = w.z - w.hd - r; else p.z = w.z + w.hd + r;
    }
  }

  // ---------------------------------------------------------------- build one maze
  function build(level) {
    if (S.group) scene.remove(S.group);
    const def = NR_LEVELS[level], n = def.size, rng = seeded(1000 + level * 97);   // same maze every try, so you can learn it
    const mid = Math.floor(n / 2), start = [n - 1, mid], gateCell = [0, mid];
    S.maze = makeMaze(n, rng, start);
    const group = new THREE.Group();
    S.group = group;
    scene.add(group);

    // Stone walls from art.js. Each wall piece is one cell long.
    S.walls = [];
    const add = (x, z, alongX) => {
      const w = alongX ? createWall(C + T, HGT, T) : createWall(T, HGT, C + T);
      w.position.set(x, 0, z);
      group.add(w);
      S.walls.push(alongX ? { x, z, hw: (C + T) / 2, hd: T / 2 } : { x, z, hw: T / 2, hd: (C + T) / 2 });
    };
    const half = (n * C) / 2;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (c < n - 1 && S.maze.v[r][c]) add(cx(c) + C / 2, cz(r), false);
      if (r < n - 1 && S.maze.h[r][c]) add(cx(c), cz(r) + C / 2, true);
      if (c === 0) add(-half, cz(r), false);
      if (c === n - 1) add(half, cz(r), false);
      if (r === 0) add(cx(c), -half, true);
      if (r === n - 1) add(cx(c), half, true);
    }
    group.add(createFloor(n * C + 2, n * C + 2));
    S.solids = S.walls.slice();
    S.sightBoxes = S.walls.map((w) => ({ x1: w.x - w.hw, x2: w.x + w.hw, z1: w.z - w.hd, z2: w.z + w.hd }));

    // How far every cell is from the start, to place the nodes far away and the guards away from you.
    const far = new Map();
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) far.set(r * n + c, path([r, c], start).length);
    const cells = [...far.keys()].map((k) => [Math.floor(k / n), k % n]);
    const nodeCells = [];
    for (const cell of cells.slice().sort((a, b) => far.get(b[0] * n + b[1]) - far.get(a[0] * n + a[1]) || rng() - 0.5)) {
      if (nodeCells.length >= def.nodes) break;
      if (cell[0] === gateCell[0] && cell[1] === gateCell[1]) continue;
      if (nodeCells.every(([r, c]) => Math.abs(r - cell[0]) + Math.abs(c - cell[1]) >= 2)) nodeCells.push(cell);
    }
    // Data nodes are terminals from art.js, facing an open side of their cell.
    S.nodes = nodeCells.map(([r, c], i) => {
      const [, dr, dc] = DIRS.find(([d]) => S.maze.open(r, c, d)) || DIRS[0];
      const face = Math.atan2(dc, dr);
      const obj = createTerminal();
      obj.position.set(cx(c), 0, cz(r));
      obj.rotation.y = face;
      group.add(obj);
      const sideways = Math.abs(Math.sin(face)) > 0.5;
      S.solids.push({ x: cx(c), z: cz(r), hw: sideways ? 0.35 : 0.7, hd: sideways ? 0.7 : 0.35 });
      return { i, x: cx(c), z: cz(r), cell: [r, c], obj, done: false, puzzle: null };
    });

    // The gate: an iron door from art.js at the far end. It sinks into the floor when every node is hacked.
    const gx = cx(gateCell[1]), gz = cz(gateCell[0]) - C / 2 + 1.2;
    const door = createDoor(2.6, 2.4, 0.3);
    door.position.set(gx, 0, gz);
    group.add(door);
    const gateLight = new THREE.PointLight(PALETTE.info, 0, 6, 1);
    gateLight.position.set(gx, 1.6, gz + 0.8);
    group.add(gateLight);
    S.gate = { x: gx, z: gz, cell: gateCell, door, light: gateLight, solid: { x: gx, z: gz, hw: 1.3, hd: 0.15 } };
    S.solids.push(S.gate.solid);

    // Guards from art.js, each with a vision cone. Each walks the longest straight corridor through its cell.
    const run = (r, c, dr, dc, d) => { let k = 0; while (S.maze.open(r, c, d)) { r += dr; c += dc; k++; } return [r, c, k]; };
    const spots = cells.filter(([r, c]) => far.get(r * n + c) >= 3 && !nodeCells.some(([a, b]) => a === r && b === c));
    S.guards = [];
    for (let i = 0; i < def.guards; i++) {
      const [r, c] = spots.length ? spots.splice(Math.floor(rng() * spots.length), 1)[0] : [0, 0];
      const [nr, nc, nn] = run(r, c, -1, 0, 'N'), [sr, sc, sn] = run(r, c, 1, 0, 'S');
      const [wr, wc, wn] = run(r, c, 0, -1, 'W'), [er, ec, en] = run(r, c, 0, 1, 'E');
      const ends = nn + sn >= wn + en ? [[nr, nc], [sr, sc]] : [[wr, wc], [er, ec]];
      const obj = createGuard();
      const cone = createVisionCone(NR.view, THREE.MathUtils.radToDeg(NR.halfAngle * 2));
      obj.add(cone);
      obj.position.set(cx(c), 0, cz(r));
      group.add(obj);
      S.guards.push({ obj, cone, x: cx(c), z: cz(r), a: 0, ends, end: i % 2, route: path([r, c], ends[i % 2]),
        mood: 'patrol', sus: 0, lost: 0, wait: 1, last: [r, c], plan: 0, dead: false, fall: 0 });
    }

    // Floor marks that point the way while your head is clear (full clarity only).
    S.trail = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(trailGeo, trailMat); m.position.y = 0.04; m.visible = false; group.add(m); return m; });

    moon.target.position.set(0, 0, 0);
    S.x = cx(start[1]); S.z = cz(start[0]) + C / 2 - 1.2;
    S.yaw = 0; S.pitch = 0;
  }

  // ---------------------------------------------------------------- guards
  function turnTo(g, dx, dz, dt) {
    const want = Math.atan2(dx, dz);
    g.a += Math.atan2(Math.sin(want - g.a), Math.cos(want - g.a)) * Math.min(1, dt * 7);
  }
  function walk(g, x, z, dt) {                                       // true once there
    const dx = x - g.x, dz = z - g.z, len = Math.hypot(dx, dz), go = NR.guardSpeed[g.mood] * dt;
    if (len <= go) { g.x = x; g.z = z; return true; }
    g.x += (dx / len) * go; g.z += (dz / len) * go;
    turnTo(g, dx, dz, dt);
    return false;
  }
  function follow(g, dt) {
    if (g.route.length && walk(g, cx(g.route[0][1]), cz(g.route[0][0]), dt)) g.route.shift();
    return !g.route.length;
  }
  function search(g, cell, ev) {
    if (g.dead || (g.mood === 'chase' && g.lost < NR.loseSight)) return;
    if (g.mood === 'patrol') ev.push({ type: 'hear' });
    g.mood = 'search';
    g.route = path(cellOf(g.x, g.z), cell);
    g.wait = NR.searchWait;
  }
  function think(g, dt, sneak, ev) {
    const vx = S.x - g.x, vz = S.z - g.z, d = Math.hypot(vx, vz) || 1e-3;
    const chasing = g.mood === 'chase', ahead = (vx * Math.sin(g.a) + vz * Math.cos(g.a)) / d;
    const clear = d < NR.chaseView && !blocked(g.x, g.z, S.x, S.z);
    const sees = clear && (chasing ? ahead > 0 : ahead > Math.cos(NR.halfAngle) && d < (sneak ? NR.view * NR.sneakView : NR.view));
    if (sees) {
      S.seen = true;
      S.danger += NR.seenDanger * S.def.dangerRate * dt;
      g.lost = 0; g.last = cellOf(S.x, S.z);
      g.sus += dt * (d < 4 ? 4 : 1.6);
      if (!chasing && g.sus > 1) { g.mood = 'chase'; g.plan = 0; ev.push({ type: 'chase' }); }
    } else g.sus = Math.max(0, g.sus - dt * 0.5);
    if (g.mood === 'chase') {
      if (d < NR.catchDist && clear) { ev.push({ type: 'lose', why: 'caught' }); return; }
      if (!sees && (g.lost += dt) > NR.loseSight) search(g, g.last, ev);
      else if (clear) walk(g, S.x, S.z, dt);
      else { if ((g.plan -= dt) < 0) { g.plan = 0.4; g.route = path(cellOf(g.x, g.z), g.last); } follow(g, dt); }
    } else if (sees) turnTo(g, vx, vz, dt);                          // stops and stares: the moment to get out of sight
    else if (follow(g, dt)) {
      g.a += dt * (g.mood === 'search' ? 1.8 : 0.5);
      if ((g.wait -= dt) < 0) { g.mood = 'patrol'; g.wait = 1.2; g.end ^= 1; g.route = path(cellOf(g.x, g.z), g.ends[g.end]); }
    }
    g.obj.position.set(g.x, 0, g.z);
    g.obj.rotation.y = g.a;
    g.cone.userData.setAlert(sees ? Math.max(0.6, S.danger) : CONE_ALERT[g.mood]);
    fitCone(g);
  }

  // ---------------------------------------------------------------- what is near you
  const look = new THREE.Vector3();
  function victim() {                                                // a guard close in front of you, with its back turned
    look.set(0, 0, -1).applyEuler(camera.rotation);
    return S.guards.find((g) => {
      if (g.dead || g.mood === 'chase') return false;
      const dx = g.x - S.x, dz = g.z - S.z, l = Math.hypot(dx, dz) || 1e-3;
      return l < NR.takedownReach && (dx * look.x + dz * look.z) / l > 0.5
        && (dx * Math.sin(g.a) + dz * Math.cos(g.a)) / l > 0.3 && !blocked(S.x, S.z, g.x, g.z);
    }) || null;
  }
  const nearNode = () => S.nodes.find((n) => !n.done && Math.hypot(S.x - n.x, S.z - n.z) < NR.nodeReach) || null;

  function drawTrail() {
    if (S.clarity < 3) { S.trail.forEach((m) => { m.visible = false; }); return; }
    const here = cellOf(S.x, S.z);
    let way = null;
    const goals = S.gateOpen ? [S.gate.cell] : S.nodes.filter((n) => !n.done).map((n) => n.cell);
    for (const g of goals) { const w = path(here, g); if (!way || w.length < way.length) way = w; }
    const pts = [{ x: S.x, z: S.z }, ...(way || []).slice(0, 3).map(([r, c]) => ({ x: cx(c), z: cz(r) }))];
    let k = 0, left = 2;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], len = Math.hypot(b.x - a.x, b.z - a.z);
      for (; left < len && k < S.trail.length; left += 2, k++) S.trail[k].position.set(a.x + ((b.x - a.x) * left) / len, 0.04, a.z + ((b.z - a.z) * left) / len);
      left -= len;
    }
    S.trail.forEach((m, i) => { m.visible = i < k; });
    trailMat.opacity = Math.floor(S.t * 3) % 2 ? 0.8 : 0.4;          // blinks in steps, no smooth fades
  }

  // ---------------------------------------------------------------- public
  return {
    scene, camera, state: S,
    get active() { return S.active; },
    get danger() { return S.danger; },
    get nodesDone() { return S.nodes.filter((n) => n.done).length; },
    get nodesTotal() { return S.nodes.length; },
    get gateOpen() { return S.gateOpen; },
    resize(aspect) { camera.aspect = aspect; camera.updateProjectionMatrix(); },

    start(level, clarity) {
      S.level = level; S.def = NR_LEVELS[level]; S.clarity = clarity;
      build(level);
      Object.assign(S, { active: true, danger: 0, t: 0, dive: NR.diveTime, seen: false, stepT: 0, gateOpen: false, over: false });
      camera.position.set(S.x, NR.eye, S.z);
    },
    stop() { S.active = false; },
    setClarity(c) { S.clarity = c; },
    look(dx, dy) {
      S.yaw -= dx;
      S.pitch = Math.max(-1.3, Math.min(1.3, S.pitch - dy));
    },
    addDanger(amount) { S.danger = Math.min(1, S.danger + amount); },   // puzzle costs: no computer 3 speed-up

    // E: knock out a guard from behind, or start hacking a node. Returns what happened.
    interact() {
      const g = victim();
      if (g) { g.dead = true; g.fall = 0.01; return { type: 'takedown' }; }
      const n = nearNode();
      if (!n) return null;
      n.obj.userData.setState('hacking');
      return { type: 'node', node: n };
    },
    leftNode(node) { if (!node.done) node.obj.userData.setState('locked'); },
    nodeHacked(node) {
      node.done = true;
      node.obj.userData.setState('done');
      if (S.nodes.every((n) => n.done)) {
        S.gateOpen = true;
        S.solids.splice(S.solids.indexOf(S.gate.solid), 1);
        S.gate.light.intensity = 3;
      }
    },
    nearNode, victim,

    // One step. input: { fwd, side, turn, sneak, frozen }. Returns events such as hear, chase, step, win and lose.
    update(dt, input) {
      const ev = [];
      if (!S.active) return ev;
      S.t += dt;
      if (!S.over) {
        const sneak = !!input.sneak, moving = !input.frozen && (input.fwd || input.side);
        if (!input.frozen) {
          S.yaw += (input.turn || 0) * NR.keyTurn * dt;
          let f = input.fwd || 0, r = input.side || 0;
          const len = Math.hypot(f, r);
          if (len > 1) { f /= len; r /= len; }
          const sp = sneak ? NR.sneakSpeed : NR.walkSpeed, sy = Math.sin(S.yaw), cy = Math.cos(S.yaw);
          const mx = (-sy * f + cy * r) * sp * dt, mz = (-cy * f - sy * r) * sp * dt;
          // Small steps, so even a slow frame can never jump past half a wall.
          const steps = Math.max(1, Math.ceil(Math.hypot(mx, mz) / NR.maxStep));
          for (let s = 0; s < steps; s++) { S.x += mx / steps; S.z += mz / steps; collide(S, NR.radius); }
        }
        if (moving && !sneak) {                                       // footsteps: guards close by come to look
          S.stepT -= dt;
          if (S.stepT <= 0) {
            S.stepT = NR.stepEvery;
            ev.push({ type: 'step' });
            for (const g of S.guards) if (!g.dead && Math.hypot(g.x - S.x, g.z - S.z) < NR.hearRange) search(g, cellOf(S.x, S.z), ev);
          }
        }
        S.seen = false;
        for (const g of S.guards) if (!g.dead) think(g, dt, sneak, ev);
        if (S.danger >= 1) ev.push({ type: 'lose', why: 'danger' });          // check before it starts to drop again
        else if (!S.seen) S.danger = Math.max(0, S.danger - NR.dangerDecay * dt);
        if (S.gateOpen && Math.hypot(S.x - S.gate.x, S.z - S.gate.z) < NR.gateReach) ev.push({ type: 'win' });
        if (ev.some((e) => e.type === 'lose' || e.type === 'win')) S.over = true;
        const eye = sneak ? NR.sneakEye : NR.eye;
        camera.position.set(S.x, camera.position.y + (eye + (moving ? Math.sin(S.t * 9) * 0.05 : 0) - camera.position.y) * Math.min(1, dt * 12), S.z);
      }
      // Knocked-out guards fall over, then are gone. The gate sinks. The lantern reddens with danger.
      for (const g of S.guards) {
        if (!g.dead || !g.fall) continue;
        g.fall += dt;
        g.obj.rotation.x = -Math.min(1, g.fall / 0.4) * Math.PI / 2;
        g.cone.visible = false;
        if (g.fall > 1.2) { S.group.remove(g.obj); g.fall = 0; }
      }
      if (S.gateOpen && S.gate.door.visible) {
        S.gate.door.position.y -= dt * 2;
        if (S.gate.door.position.y < -2.5) S.gate.door.visible = false;
      }
      tint.copy(LANTERN).lerp(DANGER, Math.min(1, S.danger) * 0.8);
      lantern.color.copy(tint);
      drawTrail();
      // The dive into the screen when you jack in.
      if (S.dive > 0) S.dive = Math.max(0, S.dive - dt);
      const k = S.dive / NR.diveTime;
      camera.fov = NR.fov + 90 * k * k;
      camera.rotation.set(S.pitch, S.yaw, k * k * 0.8);
      camera.updateProjectionMatrix();
      return ev;
    },
  };
}
