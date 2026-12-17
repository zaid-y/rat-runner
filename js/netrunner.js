// Leak: "Netrunner", the world inside a terminal (part 2). Six round floors from the "Swiss cheese, 6 layers" plan
// board, made of dusty cheese under a ceiling of pipes and cables. The school server leads from floor 6 down to floor 1.
// On each floor: walk over the gears, crack the hole's lock with the node puzzle, then drop through the hole.
// This file builds and runs one floor at a time. main.js shows the puzzle panel and the HUD, passes the input in,
// and reads the events that come back from update(). The floor layouts are in js/floors.js.
import * as THREE from 'three';
import {
  createRoundFloor, createStageBlock, createScreen, createGear, createHole, createCaptchaBot, createIdsEye, createBelt,
  createFirewall, createFly, createPowerBox, createTurret, createCage, createMouseTrap, createWatchdog,
  createBowl, createVisionCone, createStageWall, createPublishButton, createPit, createCheese,
  createStageCeiling, createSparks, createArcs, createStreaks, createShockRing, createFlare, createAlertMark, createGun, PALETTE, LIGHT, CONE_RAYS,
} from './art.js';
import { rayLength, hitSide } from './world.js';
import { FLOORS } from './floors.js';

// Every number from the Designer's floor rules, in one place.
export const NR = {
  radius: 0.4, eyeHeight: 1.6, walkSpeed: 3.5, runSpeed: 5.5, keyTurn: 2.2, maxStep: 0.15,
  seenDanger: 0.2, dangerDecay: 0.04, hearRange: 3.5, stepEvery: 0.36,   // danger per second while seen / drop when hidden
  puzzleCost: { normal: 0.07, risky: 0.25, reset: 0.04 },               // the hole lock's puzzle
  gearReach: 1, holeReach: 1, useReach: 1.9, takedownReach: 2.4,
  bot: { speed: 2, chase: 3.2, view: 8, chaseView: 14, half: 0.5, catch: 1.1, loseSight: 2.5, search: 2.5, wait: 0.8, walkView: 0.6 },
  ids: { view: 10, half: 0.44, swing: Math.PI / 4, period: 8 },
  belt: 3,
  fire: { on: 2, off: 2, warn: 0.4, hit: 0.3, reach: 0.6, immune: 1 },
  bug: { wander: 1, chase: 3, sense: 5, hit: 0.15, touch: 0.7, recoil: 1, home: 2.5 },
  power: { stun: 4, recharge: 10, radius: 8 },
  turret: { view: 12, half: 0.4, swing: 0.7, period: 7, watch: 1, hit: 0.4, cool: 1.5, turn: 2.5 },
  pit: { reach: 1.15, hit: 0.3, time: 0.6 },                            // fall in: more danger, and back to the start
  trap: { hit: 0.5, stun: 1, reach: 0.8 },
  dog: { speed: 3.5, catch: 1, time: 60, distract: 5, radius: 0.6, hp: 30 },
  cone: 0.42,                                                          // how solid a calm vision cone is, to read on cheese
  shake: { time: 0.25, tilt: 0.03 },                                   // seconds, and radians at the start
  ghost: { time: 4, rest: 10, bossRest: 8, throw: 9, draws: 14, empCd: 12, empDmg: 4, empStun: 3.5, empRange: 20, surgeCd: 15, surgeDur: 6, surgeCool: 0.25 },
  // The gun (Lead's numbers): 4 shots a second, instant hit, 25 m, walls block shots, each shot adds 3% danger.
  // It kills nobody but the last boss: after this many hits an enemy is stunned for 5 s, then it wakes up.
  // The Watchdog: 5 hits stun it for 3 s, 30 damage defeats it, and shots are quieter during the fight.
  gun: { cooldown: 0.25, range: 25, noise: 0.03, bossNoise: 0.008, stun: 5, dogHits: 5, dogStun: 3, hits: { bot: 2, eye: 3, fly: 1, turret: 3, dog: 5 } },
  fov: 75, diveTime: 1, fogNear: 9, fogFar: 30,
};
const R90 = Math.PI / 2, CELL = 0.5;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const toDeg = THREE.MathUtils.radToDeg;
// The floor is gold too, so every burst mixes in pale and dark pixels to stand out from it.
const WHITE = 0xffffff, DARK = PALETTE.bg;
const BURST = {
  gear: { colors: [WHITE, PALETTE.lantern, DARK], n: 36, speed: 2.4, life: 0.9, size: 0.035, fall: 2 },           // and flies to you
  hit: { colors: [WHITE, WHITE, PALETTE.lantern], n: 26, speed: 4.5, life: 0.35, size: 0.06 },
  zap: { colors: [PALETTE.info, PALETTE.info, WHITE], n: 12, speed: 2.5, life: 0.45, size: 0.06 },
  dust: { colors: [PALETTE.stoneNear, PALETTE.stoneMid, PALETTE.stoneFar], n: 36, speed: 3.2, life: 0.7, size: 0.1, fall: 2.5 },
  trap: { colors: [PALETTE.danger, PALETTE.danger, WHITE, DARK], n: 60, speed: 3.5, life: 0.8, size: 0.045 },
  shot: { colors: [WHITE, PALETTE.lantern, DARK], n: 18, speed: 2.5, life: 0.35, size: 0.035 },
};

export function createNetrunner() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.bg);
  scene.fog = new THREE.Fog(PALETTE.bg, NR.fogNear, NR.fogFar);
  const camera = new THREE.PerspectiveCamera(NR.fov, 1, 0.1, 80);
  camera.rotation.order = 'YXZ';
  scene.add(camera);
  // You carry the lantern, as in the school. It turns red as the danger rises.
  const LANTERN = new THREE.Color(PALETTE.lantern), DANGER = new THREE.Color(PALETTE.danger), tint = new THREE.Color();
  const lantern = new THREE.PointLight(PALETTE.lantern, LIGHT.lantern.strength / Math.max(LANTERN.r, LANTERN.g, LANTERN.b), LIGHT.lantern.range, 1);
  lantern.position.set(0.2, -0.2, 0);
  camera.add(lantern);
  const moon = new THREE.DirectionalLight(0xffffff, LIGHT.moon);
  moon.position.set(-4, 24, 6);
  scene.add(moon, moon.target);
  const sparks = createSparks();
  const arcs = createArcs(), streaks = createStreaks();
  scene.add(sparks, arcs);
  camera.add(streaks);
  const burst = (kind, x, y, z, extra) => sparks.userData.burst(x, y, z, { ...BURST[kind], ...extra });
  // Small plain shapes made here: the trail marks, and the file on floor 1.
  const trailGeo = new THREE.PlaneGeometry(0.18, 0.18).rotateX(-Math.PI / 2);
  const trailMat = new THREE.MeshBasicMaterial({ color: PALETTE.lantern, transparent: true, opacity: 0.7, fog: false });
  const paperMat = new THREE.MeshBasicMaterial({ color: PALETTE.lantern });
  const paperGeo = new THREE.BoxGeometry(0.4, 0.03, 0.5);
  // The gun rides on the camera, low on the right.
  const gun = createGun();
  camera.add(gun);

  const S = { active: false, num: 6, F: null, group: null, x: 0, z: 0, yaw: 0, pitch: 0, danger: 0, t: 0, dive: 0,
    seen: false, stepT: 0, stun: 0, immune: 0, shake: 0, over: false, clarity: 3, timer: 0, gunCd: 0,
    solids: [], sight: [], pad: [], walk: 13, nav: null,
    gears: [], hole: null, bots: [], eyes: [], belts: [], fires: [], bugs: [], power: null, turrets: [], traps: [],
    file: null, dog: null, bowl: null, trail: [], decoy: null, ghostCd: 0, empCd: 0, surgeCd: 0, surgeT: 0 };

  // ---------------------------------------------------------------- geometry helpers
  const box = (x, z, hw, hd) => ({ x1: x - hw, x2: x + hw, z1: z - hd, z2: z + hd });
  const blockedBy = (boxes, ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz);
    return d > 1e-6 && rayLength(ax, az, dx / d, dz / d, d, boxes) < d - 1e-3;
  };
  const sightBlocked = (ax, az, bx, bz) => blockedBy(S.sight, ax, az, bx, bz);
  function canSee(x, z, face, range, half, tx, tz) {
    const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz);
    if (d > range) return false;
    if (d > 0.3 && Math.abs(wrap(Math.atan2(dx, dz) - face)) > half) return false;
    return !sightBlocked(x, z, tx, tz);
  }
  // Push a circle out of every solid box and keep it on the floor.
  function collide(p, r) {
    for (const b of S.solids) {
      if (b.pit && p === S) continue;                                // only you can fall in: enemies walk round
      const qx = Math.max(b.x1, Math.min(b.x2, p.x)), qz = Math.max(b.z1, Math.min(b.z2, p.z));
      const dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d > 1e-4) { p.x = qx + (dx / d) * r; p.z = qz + (dz / d) * r; continue; }
      const l = p.x - b.x1, rt = b.x2 - p.x, t = p.z - b.z1, bt = b.z2 - p.z, m = Math.min(l, rt, t, bt);
      if (m === l) p.x = b.x1 - r; else if (m === rt) p.x = b.x2 + r; else if (m === t) p.z = b.z1 - r; else p.z = b.z2 + r;
    }
    const lim = S.walk + NR.radius - r, d = Math.hypot(p.x, p.z);
    if (d > lim) { p.x *= lim / d; p.z *= lim / d; }
  }
  function fitCone(cone, x, z, face, range) {
    const d = cone.userData.reach || (cone.userData.reach = new Array(CONE_RAYS));
    for (let i = 0; i < CONE_RAYS; i++) {
      const a = face + cone.userData.rayAngle(i, CONE_RAYS);
      d[i] = rayLength(x, z, Math.sin(a), Math.cos(a), range, S.sight);
    }
    cone.userData.setReach(d);
  }

  // ---------------------------------------------------------------- paths round the obstacles (bots, bugs, the Watchdog)
  function buildNav() {
    const R = S.F.radius, n = Math.ceil((2 * R) / CELL), free = new Uint8Array(n * n), pad = 0.5;
    S.pad = S.solids.map((b) => ({ x1: b.x1 - pad, x2: b.x2 + pad, z1: b.z1 - pad, z2: b.z2 + pad }));
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = -R + (i + 0.5) * CELL, z = -R + (j + 0.5) * CELL;
      free[j * n + i] = Math.hypot(x, z) < S.walk - 0.3 && !S.pad.some((b) => x > b.x1 && x < b.x2 && z > b.z1 && z < b.z2) ? 1 : 0;
    }
    S.nav = { n, R, free, fields: new Map() };
  }
  const cellOf = (x, z) => {
    const { n, R } = S.nav, i = Math.floor((x + R) / CELL), j = Math.floor((z + R) / CELL);
    return i < 0 || j < 0 || i >= n || j >= n ? -1 : j * n + i;
  };
  const cx = (c) => -S.nav.R + ((c % S.nav.n) + 0.5) * CELL, cz = (c) => -S.nav.R + (Math.floor(c / S.nav.n) + 0.5) * CELL;
  function nearFree(x, z) {
    const c0 = cellOf(x, z);
    if (c0 >= 0 && S.nav.free[c0]) return c0;
    let best = -1, bd = Infinity;
    for (let c = 0; c < S.nav.free.length; c++) {
      if (!S.nav.free[c]) continue;
      const d = (cx(c) - x) ** 2 + (cz(c) - z) ** 2;
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  function field(tx, tz) {
    const t = nearFree(tx, tz), { n, free, fields } = S.nav;
    if (t < 0) return null;
    if (fields.has(t)) return fields.get(t);
    const f = new Int32Array(n * n).fill(-1), q = [t];
    f[t] = 0;
    for (let h = 0; h < q.length; h++) {
      const c = q[h], i = c % n;
      for (const m of [i > 0 ? c - 1 : -1, i < n - 1 ? c + 1 : -1, c - n, c + n]) {
        if (m < 0 || m >= free.length || !free[m] || f[m] >= 0) continue;
        f[m] = f[c] + 1; q.push(m);
      }
    }
    if (fields.size > 30) fields.clear();
    fields.set(t, f);
    return f;
  }
  // The next point on the way to (tx, tz): straight there when nothing is in the way, else along the flood fill.
  function navNext(x, z, tx, tz) {
    if (!blockedBy(S.pad, x, z, tx, tz)) return { x: tx, z: tz };
    const f = field(tx, tz);
    let c = nearFree(x, z);
    if (!f || c < 0 || f[c] < 0) return { x: tx, z: tz };
    const n = S.nav.n;
    let best = -1, first = -1;
    for (let s = 0; s < 24 && f[c] > 0; s++) {
      const i = c % n;
      let nxt = -1, bd = f[c];
      for (const m of [i > 0 ? c - 1 : -1, i < n - 1 ? c + 1 : -1, c - n, c + n]) if (m >= 0 && m < f.length && f[m] >= 0 && f[m] < bd) { bd = f[m]; nxt = m; }
      if (nxt < 0) break;
      c = nxt;
      if (first < 0) first = c;
      if (!blockedBy(S.pad, x, z, cx(c), cz(c))) best = c;
    }
    const pick = best >= 0 ? best : first;
    return pick >= 0 ? { x: cx(pick), z: cz(pick) } : { x: tx, z: tz };
  }
  // Walk e toward (tx, tz). True once it is there.
  function goTo(e, tx, tz, speed, dt, r = NR.radius) {
    e.repath = (e.repath || 0) - dt;
    if (!e.next || e.repath <= 0 || Math.abs(e.goalX - tx) + Math.abs(e.goalZ - tz) > 0.5) {
      e.next = navNext(e.x, e.z, tx, tz); e.repath = 0.2; e.goalX = tx; e.goalZ = tz;
    }
    const dx = e.next.x - e.x, dz = e.next.z - e.z, l = Math.hypot(dx, dz), step = speed * dt;
    if (l > 1e-3) {
      const k = Math.min(1, step / l);
      e.x += dx * k; e.z += dz * k;
      e.a += wrap(Math.atan2(dx, dz) - e.a) * Math.min(1, dt * 8);
    }
    if (l <= step) e.repath = 0;
    collide(e, r);
    return dist(e.x, e.z, tx, tz) < 0.25;
  }

  // ---------------------------------------------------------------- build one floor
  function build(num) {
    if (S.group) scene.remove(S.group);
    const F = FLOORS[num];
    S.num = num; S.F = F;
    const group = new THREE.Group();
    S.group = group;
    scene.add(group);
    const place = (obj, x, z, face = 0) => { obj.position.set(x, 0, z); obj.rotation.y = face; group.add(obj); return obj; };
    const floor = createRoundFloor(F.radius);
    group.add(floor);
    // An exit sign just behind the hole, seen from the start. The pipes run the other way on every second floor.
    const [ex, ez] = [F.hole[0] - F.start[0], F.hole[1] - F.start[1]], away = 1.3 / Math.hypot(ex, ez);
    const signs = [[F.hole[0] + ex * away, F.hole[1] + ez * away, Math.atan2(-ex, -ez)]];
    if (F.flats) signs.push([8.9, 0, -R90]);
    group.add(createStageCeiling(F.radius, signs, num % 2 ? R90 : 0));
    S.walk = floor.userData.walkRadius - NR.radius;
    S.solids = []; S.sight = [];
    const solid = (x, z, hw, hd, blocksSight = true) => { const b = box(x, z, hw, hd); S.solids.push(b); if (blocksSight) S.sight.push(b); return b; };

    (F.blocks || []).forEach(([x, z, w, d, h, kind], i) => { place(createStageBlock(kind, w, h, d, i), x, z); solid(x, z, w / 2, d / 2); });
    (F.flats || []).forEach(([x, z, len], i) => { place(createStageWall(len, i), x, z, -R90); solid(x, z, 0.25, len / 2); });
    for (const [x, z] of F.pits || []) { place(createPit(), x, z); solid(x, z, 1, 1, false).pit = true; }
    if (F.button) { const [x, z] = F.button; place(createPublishButton(), x, z); solid(x, z, 2, 2, false); }
    if (F.cheese) { const [x, z] = F.cheese; place(createCheese(), x, z, 0.5); solid(x, z, 0.4, 0.4, false); }
    for (const [x, z, w] of F.screens || []) { const s = place(createScreen(w), x, z).userData.size; solid(x, z, s.w / 2, Math.max(0.15, s.d / 2)); }

    S.gears = F.gears ? F.gears.map((g) => {
      const obj = place(createGear(g.n), g.x, g.z);
      const cage = g.cage ? place(createCage(), g.x, g.z) : null;
      return { ...g, obj, cage, cageBox: cage ? solid(g.x, g.z, 0.85, 0.85, false) : null, got: false };
    }) : [];
    const [hx, hz] = F.hole;
    S.hole = { x: hx, z: hz, obj: place(createHole(), hx, hz), ready: false, open: false, puzzle: null, i: 0 };

    S.bots = (F.bots || []).map((b) => {
      const obj = createCaptchaBot(), cone = createVisionCone(NR.bot.view, toDeg(NR.bot.half * 2), NR.cone);
      const mark = createAlertMark(), flare = createFlare(0, 1, 1.15, 0.45);          // just in front of its eyes
      mark.position.y = 1.8;
      obj.add(cone, mark, flare);
      const [x, z] = b.post || b.path[0], [x2, z2] = b.path[1 % b.path.length];
      place(obj, x, z);
      return { obj, cone, mark, flare, path: b.path, wp: b.post ? 0 : 1 % b.path.length, x, z, a: b.post ? b.face : Math.atan2(x2 - x, z2 - z), mood: 'patrol',
        held: !!b.post, face: b.face,                                  // held: waits at its post until the gear is taken
        sus: 0, lost: 0, wait: 0, tx: x, tz: z, lx: x, lz: z, dead: false };
    });
    S.eyes = (F.eyes || []).map((e, i) => {
      const obj = createIdsEye(), cone = createVisionCone(NR.ids.view, toDeg(NR.ids.half * 2), NR.cone);
      obj.add(cone);
      solid(e.x, e.z, 0.3, 0.3, false);
      return { ...e, obj: place(obj, e.x, e.z, e.face), cone, angle: e.face, phase: i * 1.7, sees: false };
    });
    S.belts = (F.belts || []).map((b) => {
      const obj = place(createBelt(b.len, b.w), b.x, b.z, b.dir > 0 ? R90 : -R90);   // the arrows point the way it pushes
      obj.userData.setSpeed(NR.belt);
      return b;
    });
    S.fires = (F.firewalls || []).map((f) => ({ ...f, obj: place(createFirewall(f.len), f.x, f.z, f.alongZ ? R90 : 0), on: null, warn: null }));
    let seed = 99;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    S.rnd = rnd;
    S.bugs = (F.bugs || []).map(([x, z]) => ({ obj: place(createFly(), x, z), x, z, hx: x, hz: z, a: 0, stun: 0, recoil: 0, wx: x, wz: z, wt: rnd() * 2 }));
    S.power = null;
    if (F.power) {
      const p = F.power;
      S.power = { ...p, obj: place(createPowerBox(), p.x, p.z, p.face), cd: 0 };
      solid(p.x, p.z, 0.45, 0.3);
    }
    S.turrets = (F.turrets || []).map((t) => {
      const obj = createTurret(), cone = createVisionCone(NR.turret.view, toDeg(NR.turret.half * 2), NR.cone);
      obj.add(cone);
      solid(t.x, t.z, 0.3, 0.3, false);
      return { ...t, obj: place(obj, t.x, t.z, t.face), cone, angle: t.face, watch: 0, cool: 0, sees: false };
    });
    S.traps = (F.traps || []).map(([x, z]) => ({ obj: place(createMouseTrap(1), x, z), x, z, snapped: false }));

    S.file = S.dog = S.bowl = null;
    if (F.file) {
      const [x, z] = F.file, ped = place(createStageBlock('wood', 0.6, 0.9, 0.6), x, z);
      const paper = new THREE.Mesh(paperGeo, paperMat);
      paper.position.set(x, 0.93, z);
      paper.rotation.y = 0.3;
      group.add(paper);
      S.file = { x, z, ped, paper, taken: false };
      solid(x, z, 0.3, 0.3, false);
    }
    if (F.watchdog) {
      const [x, z] = F.watchdog, obj = place(createWatchdog(), x, z, R90);
      obj.userData.setTime(NR.dog.time);
      const [eyeY, eyeZ] = obj.userData.eyes || [1.45, 1.2], flare = createFlare(0, eyeY, eyeZ, 0.9), ring = place(createShockRing(PALETTE.danger), x, z);
      ring.position.y = 0.05;
      obj.add(flare);
      S.dog = { obj, flare, ring, x, z, a: R90, awake: false, dead: false, hp: NR.dog.hp, maxHp: NR.dog.hp, hits: 0, stun: 0, distract: 0, eating: false, dustT: 0 };
    }
    if (F.bowl) { const [x, z] = F.bowl; S.bowl = { x, z, obj: place(createBowl(), x, z), used: false }; }

    S.trail = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(trailGeo, trailMat); m.visible = false; group.add(m); return m; });
    buildNav();
    [S.x, S.z] = F.start;
    S.yaw = 0; S.pitch = 0;
  }

  // ---------------------------------------------------------------- bots
  function search(b, x, z, ev) {
    if (b.dead || b.stun > 0 || (b.mood === 'chase' && b.lost < NR.bot.loseSight)) return;
    if (b.mood === 'patrol') ev.push({ type: 'hear' });
    Object.assign(b, { mood: 'search', held: false, tx: x, tz: z, wait: NR.bot.search, next: null });
  }
  function updateBot(b, dt, run, ev) {
    const B = NR.bot, vx = S.x - b.x, vz = S.z - b.z, d = Math.hypot(vx, vz) || 1e-3;
    const chasing = b.mood === 'chase', ahead = (vx * Math.sin(b.a) + vz * Math.cos(b.a)) / d;
    const clear = !sightBlocked(b.x, b.z, S.x, S.z);
    const sees = clear && (chasing ? d < B.chaseView && ahead > 0 : ahead > Math.cos(B.half) && d < B.view * (run ? 1 : B.walkView));
    if (sees) {
      S.seen = true;
      S.danger += NR.seenDanger * dt;
      b.lost = 0; b.lx = S.x; b.lz = S.z;
      b.sus += dt * (d < 4 ? 4 : 1.6);
      if (!chasing && b.sus > 1) { b.mood = 'chase'; b.next = null; b.flare.userData.flash(); ev.push({ type: 'chase' }); }
    } else b.sus = Math.max(0, b.sus - dt * 0.5);
    if (b.mood === 'chase') {
      if (d < B.catch && clear) { ev.push({ type: 'lose', why: 'caught' }); return; }
      if (!sees && (b.lost += dt) > B.loseSight) search(b, b.lx, b.lz, ev);
      else goTo(b, sees ? S.x : b.lx, sees ? S.z : b.lz, B.chase, dt);
    } else if (sees) b.a += wrap(Math.atan2(vx, vz) - b.a) * Math.min(1, dt * 7);   // stops and stares: get out of sight
    else if (b.mood === 'search') {
      if (goTo(b, b.tx, b.tz, B.speed * 1.4, dt)) { b.a += dt * 1.8; if ((b.wait -= dt) < 0) { b.mood = 'patrol'; b.next = null; } }
    } else if (b.held) b.a += wrap(b.face - b.a) * Math.min(1, dt * 5);
    else {
      const [wx, wz] = b.path[b.wp], [nx, nz] = b.path[(b.wp + 1) % b.path.length];
      if (goTo(b, wx, wz, B.speed, dt)) {
        b.a += wrap(Math.atan2(nx - b.x, nz - b.z) - b.a) * Math.min(1, dt * 5);
        if ((b.wait += dt) >= B.wait) { b.wp = (b.wp + 1) % b.path.length; b.wait = 0; b.next = null; }
      }
    }
    b.obj.position.set(b.x, 0, b.z);
    b.obj.rotation.y = b.a;
    b.mark.visible = b.mood === 'chase';
    b.cone.userData.setAlert(sees ? Math.max(0.6, S.danger) : b.mood === 'chase' ? 1 : b.mood === 'search' ? 0.45 : 0);
    fitCone(b.cone, b.x, b.z, b.a, B.view);
  }
  const look = new THREE.Vector3();
  function victim() {                                                // a bot close in front of you, with its back turned
    look.set(0, 0, -1).applyEuler(camera.rotation);
    return S.bots.find((b) => {
      if (b.dead || b.mood === 'chase') return false;
      const dx = b.x - S.x, dz = b.z - S.z, l = Math.hypot(dx, dz) || 1e-3;
      return l < NR.takedownReach && (dx * look.x + dz * look.z) / l > 0.5
        && (dx * Math.sin(b.a) + dz * Math.cos(b.a)) / l > 0.3 && !sightBlocked(S.x, S.z, b.x, b.z);
    }) || null;
  }

  // Counts down a stun and wakes the enemy at the end. True while it is out.
  function stunned(e, dt) {
    if (!(e.stun > 0)) return false;
    e.stun -= dt;
    if (e.stun <= 0) e.obj.userData.setStunned(false);
    return true;
  }

  // ---------------------------------------------------------------- the other floor pieces
  function updateEyes(dt) {
    const I = NR.ids;
    for (const e of S.eyes) {
      if (stunned(e, dt)) continue;
      e.angle = e.face + I.swing * Math.sin((S.t * 2 * Math.PI) / I.period + e.phase);   // one 90 degree sweep every 4 s
      if (S.decoy) e.angle = Math.atan2(S.decoy.x - e.x, S.decoy.z - e.z);               // everything stares at Ghost
      e.sees = canSee(e.x, e.z, e.angle, I.view, I.half, S.x, S.z);
      if (e.sees) { S.seen = true; S.danger += NR.seenDanger * dt; }
      e.obj.rotation.y = e.angle;
      e.obj.userData.setAlert(e.sees ? 1 : 0);
      e.cone.userData.setAlert(e.sees ? Math.max(0.6, S.danger) : 0);
      fitCone(e.cone, e.x, e.z, e.angle, I.view);
    }
  }
  function updateFires(dt, ev) {
    const Fw = NR.fire, cycle = Fw.on + Fw.off;
    for (const f of S.fires) {
      const k = S.t % cycle, on = k >= Fw.off, warn = !on && k >= Fw.off - Fw.warn;
      if (on !== f.on) { f.on = on; f.obj.userData.setOn(on); }
      if (warn !== f.warn) { f.warn = warn; f.obj.userData.setWarn(warn); }
      if (!on || S.immune > 0) continue;
      // Distance from you to the line of vents.
      const along = f.alongZ ? S.z - f.z : S.x - f.x, across = f.alongZ ? S.x - f.x : S.z - f.z;
      const off = Math.max(0, Math.abs(along) - f.len / 2);
      if (Math.hypot(off, across) >= Fw.reach) continue;
      S.danger += Fw.hit; S.immune = Fw.immune;
      const back = -Math.sign(along) * off;                          // to the nearest vent
      ev.push({ type: 'hit', from: f.alongZ ? hitSide(S.yaw, -across, back) : hitSide(S.yaw, back, -across) });
    }
  }
  function updateBugs(dt, ev) {
    const Bg = NR.bug;
    for (const b of S.bugs) {
      if (stunned(b, dt)) continue;
      const d = dist(b.x, b.z, S.x, S.z);
      if (b.recoil > 0) {                                            // backs off after a bite
        b.recoil -= dt;
        const k = (Bg.wander * dt) / (d || 1);
        b.x -= (S.x - b.x) * k; b.z -= (S.z - b.z) * k;
        collide(b, 0.35);
      } else if (d < Bg.sense) goTo(b, S.x, S.z, Bg.chase, dt, 0.35);
      else {
        if ((b.wt -= dt) <= 0 || dist(b.x, b.z, b.wx, b.wz) < 0.3) {
          const home = S.F.bugHome ?? Bg.home, a = S.rnd() * Math.PI * 2, r = S.rnd() * home;
          b.wx = b.hx + Math.sin(a) * r; b.wz = b.hz + Math.cos(a) * r; b.wt = 2 + S.rnd() * 2;
          // Never wander into the clear zone round the hole.
          const clear = S.F.bugHoleClear || 0, hd = dist(b.wx, b.wz, S.hole.x, S.hole.z);
          if (hd < clear) { b.wx = b.hx; b.wz = b.hz; }
        }
        goTo(b, b.wx, b.wz, Bg.wander, dt, 0.35);
      }
      if (b.recoil <= 0 && d < Bg.touch) { S.danger += Bg.hit; b.recoil = Bg.recoil; ev.push({ type: 'hit', from: hitSide(S.yaw, b.x - S.x, b.z - S.z) }); }
      b.obj.position.set(b.x, 0, b.z);
      b.obj.rotation.y = b.a;
    }
    for (let i = 0; i < S.bugs.length; i++) for (let j = i + 1; j < S.bugs.length; j++) {   // keep the swarm from stacking
      const a = S.bugs[i], c = S.bugs[j], dx = c.x - a.x, dz = c.z - a.z, d = Math.hypot(dx, dz);
      if (d < 0.6 && d > 1e-4) { const k = (0.6 - d) / 2 / d; a.x -= dx * k; a.z -= dz * k; c.x += dx * k; c.z += dz * k; }
    }
    if (S.power) {
      S.power.cd = Math.max(0, S.power.cd - dt);
      S.power.obj.userData.setCharge(1 - S.power.cd / NR.power.recharge);
    }
  }
  function updateTurrets(dt, ev) {
    const Tr = NR.turret;
    for (const t of S.turrets) {
      if (stunned(t, dt)) continue;
      const sweep = t.face + Tr.swing * Math.sin((S.t * 2 * Math.PI) / Tr.period);
      const want = S.decoy ? Math.atan2(S.decoy.x - t.x, S.decoy.z - t.z) : t.sees ? Math.atan2(S.x - t.x, S.z - t.z) : sweep;   // locks on to you while it can see you
      t.angle += Math.max(-Tr.turn * dt, Math.min(Tr.turn * dt, wrap(want - t.angle)));
      t.sees = canSee(t.x, t.z, t.angle, Tr.view, Tr.half, S.x, S.z);
      t.cool -= dt;
      if (t.sees) {
        S.seen = true;
        t.watch += dt;
        if (t.watch >= Tr.watch && t.cool <= 0) {
          S.danger += Tr.hit; t.cool = Tr.cool; t.watch = 0;
          const dx = t.x - S.x, dz = t.z - S.z, d = Math.hypot(dx, dz) || 1;
          t.obj.userData.fire(d);
          burst('shot', S.x + dx / d, 1.1, S.z + dz / d, { wait: 0.1 });               // lands just in front of you
          ev.push({ type: 'shot', from: hitSide(S.yaw, dx, dz) });
        }
      } else t.watch = Math.max(0, t.watch - dt * 2);
      t.obj.rotation.y = t.angle;
      t.obj.userData.setCharge(t.watch / Tr.watch);
      t.obj.userData.setLaser(t.sees ? dist(t.x, t.z, S.x, S.z) : 0);
      t.cone.userData.setAlert(t.sees ? Math.max(0.6, t.watch / Tr.watch) : 0);
      fitCone(t.cone, t.x, t.z, t.angle, Tr.view);
    }
  }
  function updatePickups(ev) {
    for (const g of S.gears) {
      if (g.got || (g.cage && g.cageBox)) continue;
      if (dist(S.x, S.z, g.x, g.z) >= NR.gearReach) continue;
      g.got = true; g.obj.visible = false;
      burst('gear', g.x, 1, g.z, { to: camera.position });
      ev.push({ type: 'gear', n: g.n });
    }
    // Floor 3: the cage opens once every gear outside it is yours.
    for (const g of S.gears) {
      if (!g.cage || !g.cageBox || !S.gears.every((o) => o.cage || o.got)) continue;
      g.cage.userData.setOpen(true);
      S.solids.splice(S.solids.indexOf(g.cageBox), 1);
      g.cageBox = null;
      buildNav();
      ev.push({ type: 'cage' });
    }
    if (!S.hole.ready && S.gears.length && S.gears.every((g) => g.got)) {
      S.hole.ready = true;
      ev.push({ type: 'ready' });
      const waiting = S.bots.filter((b) => b.held && !b.dead);       // floor 6: they come to look where the gear was
      for (const b of waiting) search(b, S.x, S.z, ev);
      if (waiting.length) ev.push({ type: 'ambush' });
    }
    for (const t of S.traps) {
      if (t.snapped || dist(S.x, S.z, t.x, t.z) > NR.trap.reach) continue;
      t.snapped = true;
      t.obj.userData.snap();
      burst('trap', t.x, 1, t.z);
      S.danger += NR.trap.hit;
      S.stun = NR.trap.stun;
      ev.push({ type: 'trap' });
    }
    if (S.file && !S.file.taken && dist(S.x, S.z, S.file.x, S.file.z) < 1.1) {
      S.file.taken = true;
      S.file.paper.visible = false;
      S.dog.awake = true;
      burst('gear', S.file.x, 1, S.file.z, { to: camera.position });
      burst('dust', S.dog.x, 0.1, S.dog.z);
      S.dog.flare.userData.flash();
      S.dog.ring.userData.sweep(16, 0.9);                            // runs under the wall, so you see it come
      S.timer = NR.dog.time;
      ev.push({ type: 'alarm' });
    }
  }
  function openHole() {
    const { x, z } = S.hole;
    S.hole.ready = S.hole.open = true;
    S.hole.obj.userData.setOpen(true);
    burst('zap', x, 0.2, z, { n: 40, speed: 6, life: 0.8 });
    for (let i = 0; i < 8; i++) burst('dust', x + Math.sin(i * R90 / 2) * 1.5, 0.1, z + Math.cos(i * R90 / 2) * 1.5, { n: 6, speed: 1.8 });   // the lid scrapes
  }
  function damageDog(dmg, point, ev) {
    if (!S.dog || !S.dog.awake || S.dog.dead) return false;
    S.dog.hp = Math.max(0, S.dog.hp - dmg);
    if (point) S.dog.obj.userData.hit(point);
    else burst('hit', S.dog.x, 1.4, S.dog.z);
    if (S.dog.hp <= 0) {
      S.dog.dead = true;
      S.dog.stun = 0;
      S.dog.distract = 0;
      S.dog.eating = false;
      S.dog.obj.userData.setStunned(false);
      S.dog.obj.userData.setDistracted(false);
      S.dog.obj.userData.die();
      burst('dust', S.dog.x, 0.5, S.dog.z);
      burst('zap', S.dog.x, 1.2, S.dog.z, { n: 32, speed: 5, life: 0.7 });
      S.dog.ring.userData.sweep(18, 0.8);
      openHole();
      S.kills++;
      ev.push({ type: 'dogKill' });
      return true;
    }
    return false;
  }
  function updateDog(dt, ev) {
    const D = NR.dog, g = S.dog;
    if (!g || !g.awake || g.dead) return;
    S.timer -= dt;
    g.obj.userData.setTime(S.timer);
    if (S.timer <= 0) { ev.push({ type: 'lose', why: 'time' }); return; }
    if (stunned(g, dt)) { g.next = null; return; }
    if (g.distract > 0) {
      if (goTo(g, S.bowl.x, S.bowl.z + 0.9, D.speed, dt, D.radius)) {
        if (!g.eating) { g.eating = true; g.obj.userData.setDistracted(true); }
        g.a += wrap(Math.atan2(S.bowl.x - g.x, S.bowl.z - g.z) - g.a) * Math.min(1, dt * 6);
        if ((g.distract -= dt) <= 0) { g.eating = false; g.obj.userData.setDistracted(false); g.next = null; }
      }
    } else {
      if (S.decoy) goTo(g, S.decoy.x, S.decoy.z, D.speed, dt, D.radius); else goTo(g, S.x, S.z, D.speed, dt, D.radius);
      if (dist(g.x, g.z, S.x, S.z) < D.catch + NR.radius) { ev.push({ type: 'lose', why: 'caught' }); return; }
    }
    if (!g.eating && (g.dustT -= dt) <= 0) {                         // running kicks up dust on both sides
      g.dustT = 0.15;
      for (const s of [-0.8, 0.8]) burst('dust', g.x + Math.cos(g.a) * s, 0.1, g.z - Math.sin(g.a) * s, { n: 6, speed: 2.6, size: 0.14 });
    }
    g.obj.position.set(g.x, 0, g.z);
    g.obj.rotation.y = g.a;
  }

  // Floor marks toward the next goal, while your head is clear (full clarity only). Never on floor 2, where finding
  // the real gear among the traps is the whole point.
  function drawTrail() {
    const goal = nextGoal();
    const show = S.clarity >= 3 && goal && !(S.traps.length && goal !== S.hole);
    let k = 0;
    if (show) {
      const dx = goal.x - S.x, dz = goal.z - S.z, l = Math.hypot(dx, dz);
      for (let s = 2; s < Math.min(l, 11) && k < S.trail.length; s += 1.8, k++) S.trail[k].position.set(S.x + (dx / l) * s, 0.04, S.z + (dz / l) * s);
      trailMat.opacity = Math.floor(S.t * 3) % 2 ? 0.8 : 0.4;        // blinks in steps, no smooth fades
    }
    S.trail.forEach((m, i) => { m.visible = i < k; });
  }

  const nearPit = (r) => (S.F.pits || []).find(([x, z]) => dist(S.x, S.z, x, z) < r);
  function updatePit(dt, ev) {
    if (S.fall <= 0) {
      if (nearPit(NR.pit.reach)) { S.fall = NR.pit.time; ev.push({ type: 'fall' }); }
      return;
    }
    if ((S.fall -= dt) > 0) return;
    [S.x, S.z] = S.F.start;
    S.yaw = S.pitch = S.fall = 0;
    S.danger += NR.pit.hit;
    S.dive = NR.diveTime;
    camera.position.y = NR.eyeHeight;
  }
  const nearButton = () => S.F.button && dist(S.x, S.z, ...S.F.button) < 3.4;

  // ---------------------------------------------------------------- the gun
  // One instant shot straight down the middle of the view. It stops at the first wall, screen, block or the floor;
  // otherwise it hits the nearest enemy whose body box the line passes through. Boxes come from each enemy's model,
  // without its vision cone, so they fit the 3D models and the block fallbacks alike.
  const ray = new THREE.Ray(), hitBox = new THREE.Box3(), partBox = new THREE.Box3(), hitAt = new THREE.Vector3(), endAt = new THREE.Vector3();
  // Only the parts you can actually see count: hidden parts (a muzzle flash between shots) and see-through effects
  // that do not hide what is behind them (the turret's laser, vision cones) are left out.
  function addParts(node) {
    if (!node.visible || node.isLight || node.name === 'visionCone') return;
    const m = node.material;
    const effect = m && (Array.isArray(m) ? m.every((x) => x.transparent && !x.depthWrite) : m.transparent && !m.depthWrite);
    if (node.isMesh && !effect && node.geometry) {
      if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
      hitBox.union(partBox.copy(node.geometry.boundingBox).applyMatrix4(node.matrixWorld));
    }
    for (const c of node.children) addParts(c);
  }
  function bodyBox(obj) {
    hitBox.makeEmpty();
    obj.updateWorldMatrix(true, true);
    for (const c of obj.children) addParts(c);
    return hitBox;
  }
  function shoot(ev) {
    const G2 = NR.gun;
    // Aim from the current look angles, not the camera's last drawn frame, so a quick flick of the mouse never
    // sends the shot where you were looking a moment ago.
    ray.origin.copy(camera.position);
    const cp = Math.cos(S.pitch);
    ray.direction.set(-Math.sin(S.yaw) * cp, Math.sin(S.pitch), -Math.cos(S.yaw) * cp);
    const o = ray.origin, d = ray.direction;
    // How far until the shot meets a wall (walls count from floor to top, as for sight) or the floor.
    let stop = G2.range;
    const flat = Math.hypot(d.x, d.z);
    if (flat > 1e-6) stop = Math.min(stop, rayLength(o.x, o.z, d.x / flat, d.z / flat, G2.range * flat, S.sight) / flat);
    if (d.y < -1e-6) stop = Math.min(stop, -o.y / d.y);
    const enemies = [
      ...S.bots.filter((e) => !e.dead).map((e) => ['bot', e]), ...S.eyes.map((e) => ['eye', e]),
      ...S.bugs.map((e) => ['fly', e]), ...S.turrets.map((e) => ['turret', e]),
      ...(S.dog && !S.dog.dead ? [['dog', S.dog]] : []),
    ];
    let best = null, bestT = stop;
    for (const [kind, e] of enemies) {
      const box = bodyBox(e.obj);
      if (box.isEmpty() || !ray.intersectBox(box, hitAt)) continue;
      const t = hitAt.distanceTo(o);
      if (t < bestT) { bestT = t; best = [kind, e, hitAt.clone()]; }
    }
    endAt.copy(o).addScaledVector(d, best ? bestT : stop);
    gun.userData.fire(endAt);
    const shotNoise = S.surgeT > 0 ? 0 : (S.dog && S.dog.awake && !S.dog.dead) ? G2.bossNoise : G2.noise;
    S.danger = Math.min(1, S.danger + shotNoise);                     // gunfire is loud
    ev.push({ type: 'shoot' });
    if (!best) return;
    const [kind, e, point] = best;
    if (kind === 'dog') {
      if (!e.awake) { e.obj.userData.hit(point); ev.push({ type: 'hitEnemy' }); return; }
      const dmg = S.surgeT > 0 ? 2 : 1;
      if (damageDog(dmg, point, ev)) return;
      if (e.stun <= 0) {
        e.hits = (e.hits || 0) + 1;
        if (e.hits >= G2.dogHits) { e.hits = 0; e.stun = G2.dogStun; e.obj.userData.setStunned(true); ev.push({ type: 'dogStun' }); }
        else ev.push({ type: 'hitEnemy' });
      } else ev.push({ type: 'hitEnemy' });
      return;
    }
    const body = e.obj.userData;
    body.hit(point);
    if (e.stun > 0) return;                                          // already out: more shots do not make it longer
    e.hits = (e.hits || 0) + 1;
    if (e.hits < G2.hits[kind]) { ev.push({ type: 'hitEnemy' }); return; }
    Object.assign(e, { hits: 0, stun: G2.stun, sees: false });
    if (kind === 'bot') { Object.assign(e, { mood: 'patrol', next: null, sus: 0 }); e.mark.visible = false; }   // it forgets you
    if (kind === 'eye') body.setAlert(0);
    if (kind === 'turret') { e.watch = 0; body.setCharge(0); body.setLaser(0); }
    body.setStunned(true);
    ev.push({ type: 'stun', kind });
  }

  const near = (o, r = NR.useReach) => o && dist(S.x, S.z, o.x, o.z) < r;
  const nextGoal = () => S.gears.find((g) => !g.got && !(g.cage && g.cageBox)) || (S.file && !S.file.taken ? S.file : (S.dog && !S.dog.dead ? S.dog : S.hole));
  const gearsLeft = () => S.gears.filter((g) => !g.got).length;

  // ---------------------------------------------------------------- public
  return {
    scene, camera, state: S,
    get active() { return S.active; },
    get danger() { return S.danger; },
    get floor() { return S.num; },
    get puzzleLevel() { return S.F.puzzle; },
    get hint() { return S.F.hint; },
    resize(aspect) { camera.aspect = aspect; camera.updateProjectionMatrix(); },

    // drop: you fell through the hole above, with blue lines rushing past.
    start(num, clarity, drop = false) {
      S.clarity = clarity;
      build(num);
      Object.assign(S, { active: true, danger: 0, t: 0, dive: NR.diveTime, fall: 0, seen: false, stepT: 0, stun: 0, immune: 0, shake: 0, over: false, timer: 0, decoy: null, ghostCd: 0, empCd: 0, surgeCd: 0, surgeT: 0, gunCd: 0 });
      camera.position.set(S.x, drop ? 4 : NR.eyeHeight, S.z);
      if (drop) streaks.userData.rush(NR.diveTime);
    },
    stop() { S.active = false; },
    setClarity(c) { S.clarity = c; },
    look(dx, dy) { S.yaw -= dx; S.pitch = Math.max(-1.3, Math.min(1.3, S.pitch - dy)); },
    shake() { S.shake = NR.shake.time; },
    addDanger(amount) { S.danger = Math.min(1, S.danger + amount); },

    // E: knock out a bot from behind, crack the hole's lock, zap the bugs, or put out the bowl.
    interact() {
      if (S.over) return null;                                       // already caught
      const b = victim();
      if (b) {
        if (b.stun > 0) b.obj.userData.setStunned(false);
        b.dead = true; b.obj.userData.setDown(true); b.cone.visible = false;
        burst('hit', b.x, 1.1, b.z);
        burst('dust', b.x, 0.1, b.z, { wait: 0.25 });                // as it lands on its back
        for (const wait of [0.3, 0.7, 1.2, 1.9]) burst('zap', b.x, 1.1, b.z, { wait });
        return { type: 'takedown' };
      }
      const h = S.hole;
      if (near(h, NR.useReach) && h.ready && !h.open && S.F.puzzle != null) return { type: 'node', node: h };
      if (S.power && near(S.power) && S.power.cd <= 0) {
        S.power.cd = NR.power.recharge;
        S.power.obj.userData.zap(NR.power.radius);
        for (const bug of S.bugs) {
          if (dist(bug.x, bug.z, S.power.x, S.power.z) > NR.power.radius) continue;
          bug.stun = Math.max(bug.stun, NR.power.stun); bug.obj.userData.setStunned(true);
          burst('zap', bug.x, 0.7, bug.z);
        }
        const from = new THREE.Vector3(S.power.x, 1.4, S.power.z);
        arcs.userData.strike(S.bugs.filter((bug) => bug.stun > 0).map((bug) => [from, new THREE.Vector3(bug.x, 0.6, bug.z)]));
        return { type: 'zap' };
      }
      if (S.bowl && !S.bowl.used && S.dog && S.dog.awake && !S.dog.dead && near(S.bowl)) {
        S.bowl.used = true; S.bowl.obj.userData.setUsed(true);
        S.dog.distract = NR.dog.distract; S.dog.next = null;
        return { type: 'bowl' };
      }
      return null;
    },
    // Test mode (?god in the address): nothing hurts you, and skip() puts you on the next goal, with the hole unlocked.
    setGod(on) { S.god = on; },
    skip() {
      const goal = nextGoal();
      if (goal === S.dog && S.dog.awake && !S.dog.dead) {
        S.dog.hp = 0; S.dog.dead = true; S.dog.stun = 0; S.dog.distract = 0; S.dog.eating = false;
        S.dog.obj.userData.setStunned(false); S.dog.obj.userData.setDistracted(false);
        S.dog.obj.userData.die();
        openHole();
        return;
      }
      if (goal === S.dog && !S.dog.awake) { S.x = S.file.x; S.z = S.file.z; return; }
      if (goal === S.hole && S.hole.ready && !S.hole.open) openHole();
      S.x = goal.x; S.z = goal.z;
    },
    // Q: Ghost flies ahead, and every bot, eye and turret near it looks at it instead of you. Returns the spot.
    sendGhost() {
      if (S.over || S.decoy || S.ghostCd > 0) return null;
      const Gh = NR.ghost, dx = -Math.sin(S.yaw), dz = -Math.cos(S.yaw);
      const d = Math.max(1, rayLength(S.x, S.z, dx, dz, Gh.throw, S.sight) - 0.8);
      const r = Math.hypot(S.x + dx * d, S.z + dz * d), k = r > 13 ? 13 / r : 1;                // never past the round wall
      S.decoy = { x: (S.x + dx * d) * k, z: (S.z + dz * d) * k, t: Gh.time };
      for (const b of S.bots) {
        if (b.dead || dist(b.x, b.z, S.decoy.x, S.decoy.z) > Gh.draws) continue;
        Object.assign(b, { mood: 'search', held: false, tx: S.decoy.x, tz: S.decoy.z, wait: NR.bot.search, next: null, sus: 0, lost: NR.bot.loseSight });
      }
      return S.decoy;
    },
    ghostEmp() {
      if (S.over || !S.dog || !S.dog.awake || S.dog.dead) return { ok: false, reason: 'none' };
      if (S.empCd > 0) return { ok: false, reason: 'cd' };
      if (dist(S.x, S.z, S.dog.x, S.dog.z) > NR.ghost.empRange) return { ok: false, reason: 'range' };
      S.empCd = NR.ghost.empCd;
      arcs.userData.strike([[new THREE.Vector3(S.x, 1.4, S.z), new THREE.Vector3(S.dog.x, 1.5, S.dog.z)]]);
      burst('zap', S.dog.x, 1.5, S.dog.z, { n: 28, speed: 4.5, life: 0.6 });
      S.dog.ring.userData.sweep(10, 0.5);
      const ev = [];
      const killed = damageDog(NR.ghost.empDmg, null, ev);
      if (!killed) {
        S.dog.stun = Math.max(S.dog.stun || 0, NR.ghost.empStun);
        S.dog.obj.userData.setStunned(true);
        S.dog.next = null;
      }
      return { ok: true, killed, at: { x: S.dog.x, z: S.dog.z } };
    },
    ghostSurge() {
      if (S.over || !S.dog || !S.dog.awake || S.dog.dead) return { ok: false, reason: 'none' };
      if (S.surgeT > 0) return { ok: false, reason: 'active' };
      if (S.surgeCd > 0) return { ok: false, reason: 'cd' };
      S.surgeT = NR.ghost.surgeDur;
      S.surgeCd = NR.ghost.surgeCd;
      S.danger = Math.max(0, S.danger - NR.ghost.surgeCool);
      burst('gear', S.x, 1.2, S.z, { n: 20, speed: 2.5, life: 0.5 });
      return { ok: true, dur: NR.ghost.surgeDur };
    },
    bossInfo() {
      if (!S.dog || !S.dog.awake || S.dog.dead) return null;
      return {
        hp: S.dog.hp,
        maxHp: S.dog.maxHp,
        timer: Math.max(0, S.timer),
        maxTimer: NR.dog.time,
        stun: Math.max(0, S.dog.stun || 0),
        eating: !!S.dog.eating,
        surge: Math.max(0, S.surgeT),
        skills: {
          decoy: { cd: S.decoy ? NR.ghost.bossRest : S.ghostCd, maxCd: NR.ghost.bossRest, active: !!S.decoy },
          emp: { cd: S.empCd, maxCd: NR.ghost.empCd, active: false, inRange: dist(S.x, S.z, S.dog.x, S.dog.z) <= NR.ghost.empRange },
          surge: { cd: S.surgeCd, maxCd: NR.ghost.surgeCd, active: S.surgeT > 0 },
        },
      };
    },
    get ghostRest() {
      const rest = (S.dog && S.dog.awake && !S.dog.dead) ? NR.ghost.bossRest : NR.ghost.rest;
      return S.decoy ? 1 : S.ghostCd / rest;
    },
    leftNode() {},
    nodeHacked() { openHole(); },
    victim,

    // What the HUD shows.
    task() {                                                        // what to do now, for the quest list
      if (S.file && !S.file.taken) return 'take the file';
      if (S.dog && !S.dog.dead) return 'defeat the Watchdog';
      if (S.hole.open) return 'drop through the hole';
      const left = gearsLeft();
      if (left) return left === 1 ? 'find the gear' : `find ${left} gears`;
      return S.F.puzzle != null ? "crack the hole's lock" : 'go to the hole';
    },
    summary() {
      const F = S.F;
      if (S.file) {
        if (!S.file.taken) return `Floor 1: ${F.name} · take the file`;
        if (S.dog && !S.dog.dead) return `Floor 1: ${F.name} · Watchdog ${S.dog.hp}/${S.dog.maxHp} · ${Math.max(0, Math.ceil(S.timer))} s`;
        return `Floor 1: ${F.name} · hole open`;
      }
      return `Floor ${S.num}: ${F.name} · Gears ${S.gears.length - gearsLeft()} / ${S.gears.length}`;
    },
    status() {
      if (S.seen) return ['Seen!', 'seen'];
      if ((S.dog && S.dog.awake && !S.dog.dead && S.dog.distract <= 0 && !(S.dog.stun > 0)) || S.bots.some((b) => !b.dead && b.mood === 'chase')) return ['CHASED', 'hunt'];
      if (S.bots.some((b) => !b.dead && b.mood === 'search')) return ['Searching', 'search'];
      return ['Hidden', ''];
    },
    prompt(tap) {
      if (S.stun > 0) return 'Snap! A honeypot trap. You are stuck for a moment.';
      if (victim()) return `${tap} E to knock out the bot`;
      const h = S.hole;
      if (near(h, 2.4)) {
        if (h.open) return 'Step into the hole to drop through';
        if (S.dog && !S.dog.dead) return 'The hole is sealed until the Watchdog is down.';
        if (h.ready) return `${tap} E to crack the hole's lock`;
        const left = gearsLeft();
        return `The hole is locked. Find ${left} more gear${left === 1 ? '' : 's'}.`;
      }
      if (nearPit(2.6)) return 'A pit. Fall in and you are back at the start, with more danger.';
      if (nearButton()) return 'The Publish button. It is still locked.';
      if (S.power && near(S.power)) return S.power.cd > 0 ? `The power box is recharging: ${Math.ceil(S.power.cd)} s` : `${tap} E to zap the flies`;
      if (S.bowl && !S.bowl.used && S.dog && !S.dog.dead && near(S.bowl)) return S.dog.awake ? `${tap} E to put out the bowl` : 'A bowl of food. Save it for when the Watchdog wakes.';
      if (S.file && !S.file.taken && near(S.file, 2.4)) return 'Walk onto the file to take it';
      const caged = S.gears.find((g) => g.cage && g.cageBox);
      if (caged && near(caged, 2.4)) return `Gear ${caged.n} is caged. Get the other gears first.`;
      return '';
    },

    // One step. input: { fwd, side, turn, run, fire, frozen }. Returns events: step, hear, chase, gear, cage, ready, ambush, fall,
    // hit, shot, trap, alarm, shoot, hitEnemy, stun, win and lose. hit and shot say where they came from: top (ahead of
    // you), right, bottom or left.
    update(dt, input) {
      const ev = [];
      if (!S.active) return ev;
      S.t += dt;
      S.stun = Math.max(0, S.stun - dt);
      S.immune = Math.max(0, S.immune - dt);
      S.empCd = Math.max(0, S.empCd - dt);
      S.surgeCd = Math.max(0, S.surgeCd - dt);
      S.surgeT = Math.max(0, S.surgeT - dt);
      if (S.decoy && (S.decoy.t -= dt) <= 0) {
        S.decoy = null;
        S.ghostCd = (S.dog && S.dog.awake && !S.dog.dead) ? NR.ghost.bossRest : NR.ghost.rest;
      } else S.ghostCd = Math.max(0, S.ghostCd - dt);
      if (!S.over) {
        const frozen = input.frozen || S.stun > 0 || S.fall > 0, run = !!input.run, moving = !frozen && (input.fwd || input.side);
        if (!frozen) {
          S.yaw += (input.turn || 0) * NR.keyTurn * dt;
          let f = input.fwd || 0, r = input.side || 0;
          const len = Math.hypot(f, r);
          if (len > 1) { f /= len; r /= len; }
          const sp = run ? NR.runSpeed : NR.walkSpeed, sy = Math.sin(S.yaw), cy = Math.cos(S.yaw);
          let mx = (-sy * f + cy * r) * sp * dt, mz = (-cy * f - sy * r) * sp * dt;
          for (const b of S.belts) {                                   // belts push you sideways
            if (Math.abs(S.x - b.x) < b.len / 2 && Math.abs(S.z - b.z) < b.w / 2) mx += b.dir * NR.belt * dt;
          }
          // Small steps, so even a slow frame can never jump past half a wall.
          const steps = Math.max(1, Math.ceil(Math.hypot(mx, mz) / NR.maxStep));
          for (let s = 0; s < steps; s++) { S.x += mx / steps; S.z += mz / steps; collide(S, NR.radius); }
        }
        S.gunCd = Math.max(0, S.gunCd - dt);                          // hold the trigger: at most 4 shots a second
        if (input.fire && !frozen && S.dive <= 0.2 && S.gunCd <= 0) {
          S.gunCd = NR.gun.cooldown;
          camera.position.set(S.x, camera.position.y, S.z);          // bring the camera to this frame first, so the
          camera.rotation.set(S.pitch, S.yaw, camera.rotation.z);    // shot and its tracer start where you look now
          camera.updateMatrixWorld();
          shoot(ev);
        }
        if (moving && run) {                                          // loud footsteps: bots close by come to look
          S.stepT -= dt;
          if (S.stepT <= 0) {
            S.stepT = NR.stepEvery;
            ev.push({ type: 'step' });
            for (const b of S.bots) if (!b.dead && dist(b.x, b.z, S.x, S.z) < NR.hearRange) search(b, S.x, S.z, ev);
          }
        }
        S.seen = false;
        for (const b of S.bots) if (!b.dead && !stunned(b, dt)) updateBot(b, dt, run, ev);
        updateEyes(dt);
        updateFires(dt, ev);
        updateBugs(dt, ev);
        updateTurrets(dt, ev);
        updatePickups(ev);
        updatePit(dt, ev);
        updateDog(dt, ev);
        S.danger = Math.min(1, S.danger);
        if (S.god) {
          S.danger = S.stun = 0;
          for (let i = ev.length - 1; i >= 0; i--) if (ev[i].type === 'lose') ev.splice(i, 1);
        }
        if (S.danger >= 1) ev.push({ type: 'lose', why: 'danger' });            // check before it starts to drop again
        else if (!S.seen) S.danger = Math.max(0, S.danger - NR.dangerDecay * dt);
        if (S.hole.open && dist(S.x, S.z, S.hole.x, S.hole.z) < NR.holeReach) ev.push({ type: 'win' });
        if (ev.some((e) => e.type === 'lose' || e.type === 'win')) S.over = true;
        const eye = S.fall > 0 ? -4 : NR.eyeHeight;
        camera.position.set(S.x, camera.position.y + (eye + (moving ? Math.sin(S.t * 9) * 0.05 : 0) - camera.position.y) * Math.min(1, dt * 12), S.z);
      }
      tint.copy(LANTERN).lerp(DANGER, Math.min(1, S.danger) * 0.8);
      lantern.color.copy(tint);
      gun.visible = !input.frozen && S.dive < 0.3;                   // hidden during the dive and while a puzzle is open
      drawTrail();
      if (S.dive > 0) S.dive = Math.max(0, S.dive - dt);             // the dive into the screen when you jack in
      const k = S.dive / NR.diveTime;
      camera.fov = NR.fov + 90 * k * k;
      S.shake = Math.max(0, S.shake - dt);
      const q = (NR.shake.tilt * S.shake) / NR.shake.time;
      camera.rotation.set(S.pitch + q * Math.sin(S.t * 80), S.yaw + q * Math.cos(S.t * 67), k * k * 0.8);
      camera.updateProjectionMatrix();
      return ev;
    },
  };
}
