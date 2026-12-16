// js/art.js: every model and look for "Leak".
//
// STYLE (from STYLE.md): an old pixel-art stone dungeon. Almost everything is black, and only the stones near a
// light can be seen. The light comes in clear steps, never smooth gradients. Textures are tiny pixel pictures with
// hard edges. Bright colours are rare: lantern gold for light and screens, dark red for danger, and steel blue
// for safe things and the uplink.
//
// RULES FOR EVERY create* FUNCTION
//   - Returns a THREE.Group. Its origin is ON THE FLOOR (y = 0) at the centre of its footprint (position.y = 0).
//   - The front faces +z, the same as the turning code in main.js (rotation.y = atan2(dx, dz)).
//   - 1 unit = 1 metre. Shapes and materials are shared, so never dispose them per object.
//   - Call updateArt(timeInSeconds) once per frame for the small movement: the lantern flickers, screens scroll,
//     LEDs blink, the player and guards bob while they move, and the uplink spins. Removed objects are dropped.
//
// SIZES (width x height x depth)
//   createPlayer()             1 x 1 x 1 box in dark clothes with a blue hood on top and a gold lantern at the front.
//                              It carries the main light (a PointLight with a shadow), so the world is lit around you.
//   createGuard()              1 x 1.8 x 0.6 in dark clothes, dark red visor at the front, small lantern light.
//   createSecurityCam()        a pole, base radius 0.3, camera head 2.55 high. The lens looks +z and tilts down.
//                              The pole is round, so rotate the WHOLE group to sweep. (userData.head = the head only.)
//   createVisionCone(r, deg)   a flat, see-through slice on the floor (y 0.03) in one flat colour. Its tip is at the
//                              origin and it opens toward +z. Add it as a child of a guard or camera.
//                              userData.setAlert(0..1): gold -> dark red. userData.setRange(r).
//                              userData.setReach(distances): cuts each ray short where it meets a wall. Ray i of n
//                              is at local angle userData.rayAngle(i, n); see CONE_RAYS below createVisionCone.
//   createTerminal()           desk 1.4 x 0.78 x 0.7, monitor top at 1.6. The screen faces +z: stand about 1 unit in
//                              front of it. userData.setState('locked' | 'hacking' | 'done'): a red lock, gold
//                              scrolling code, or a blue tick. Each has a small light of the same colour.
//   createWall(w, h, d)        exactly w x h x d, stone blocks with black gaps on the sides and a flat stone top.
//   createDoor(w, h, d)        exactly w x h x d, a dark iron door with a red lock light on both faces. Use it for doors.
//   createUplink()             solid round stone base, radius 1.2 and 0.15 high, with a server rack (0.9 x 0.7) and a
//                              mast about 3.5 high. Its front panel faces +z: stand about 1.8 in front.
//                              userData.setProgress(0..1) fills the ring on the floor, brightens its light and beam.
//
// OPTIONAL EXTRAS
//   createFloor(w, d)          faint stone floor, top at y = 0, 0.6 thick.
//   setupAtmosphere(scene, renderer)
//                              black background and fog, shadows on, and a very dim light from above so wall tops
//                              stay faintly visible in the dark. Returns that light. Keep moving it with the camera:
//                              sun.position.copy(target).add(sun.userData.offset); sun.target.position.copy(target);
//   PALETTE                    the STYLE.md colours, for the HUD and menus.
//   PIXEL_HEIGHT               how many pixels high to draw the 3D view before it is scaled up (270).
//   LIGHT                      the light steps and lamp strengths, in case the dark needs tuning.

import * as THREE from 'three';

export const PALETTE = {
  bg: 0x090a0d, bg2: 0x0e0f13, bg3: 0x121317,          // background, fog, unlit areas
  stoneFar: 0x323134, stoneMid: 0x4c4a4c, stoneNear: 0x615d5a,
  gap: 0x0e0f13,
  lantern: 0xd1b488,                                    // light, screens, important things
  danger: 0x823b32,
  info: 0x697fa4,                                       // energy, safe, information
  cloth: 0x252f39,                                      // dark clothes
};
export const PIXEL_HEIGHT = 270;

// Light in steps. "level" is how much light reaches a surface (1 = full). Below each threshold the surface drops to the
// next, darker step. The brightness values are linear, picked so stone of colour stoneNear shows exactly stoneNear,
// stoneMid and stoneFar in the three lit steps.
export const LIGHT = {
  steps: [[0.6, 1.0], [0.3, 0.6], [0.12, 0.265], [0.04, 0.12]],   // [level at least, brightness]
  darkest: 0.02,                                                   // below the last step
  warmth: 0.4,                                                     // how much a lamp tints the stone near it
  lantern: { strength: 11.5, height: 2.6, range: 14 },             // the player's light: bright steps out to ~3, ~5, ~7 m
  guard: { strength: 4, range: 4 },
  terminal: { strength: 3, range: 4.5 },
  uplink: { strength: 2, extra: 6, range: 6 },                     // extra is added as the upload fills
  moon: 0.23,                                                      // the dim light from above
};

// ---------------------------------------------------------------- helpers

let seed = 20261216;                       // fixed seed, so the drawn textures look the same every load
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const hex = (c) => '#' + c.toString(16).padStart(6, '0');

function drawCanvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  draw(g, w, h);
  return c;
}
function pixelTexture(canvas, repeat = false) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Stepped light: replaces the smooth light of a Lambert material with LIGHT.steps.
const f = (v) => v.toFixed(4);
const STEP_GLSL = `
{
  vec3 stepAlbedo = max( diffuseColor.rgb, vec3( 1e-4 ) );
  vec3 stepLit = ( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse ) / stepAlbedo;
  float stepLevel = max( stepLit.r, max( stepLit.g, stepLit.b ) );
  float stepQ = ${f(LIGHT.darkest)};
  ${[...LIGHT.steps].reverse().map(([t, q]) => `if ( stepLevel >= ${f(t)} ) stepQ = ${f(q)};`).join('\n  ')}
  vec3 stepTint = stepLevel >= ${f(LIGHT.steps[1][0])} ? mix( vec3( 1.0 ), stepLit / stepLevel, ${f(LIGHT.warmth)} ) : vec3( 1.0 );
  outgoingLight = diffuseColor.rgb * stepTint * stepQ + totalEmissiveRadiance;
}
#include <opaque_fragment>`;
function stepShader(shader) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', STEP_GLSL);
}
// A flat, matte material with stepped light.
function flat(color, map = null, extra = {}) {
  const m = new THREE.MeshLambertMaterial({ color, map, ...extra });
  m.onBeforeCompile = stepShader;
  m.customProgramCacheKey = () => 'leak-steps';
  return m;
}
// An unlit, glowing material (lamps, screens, LEDs). Always shows its own colour.
const glow = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, ...extra });

// A PointLight whose strength does not depend on how dark its colour is.
function lamp(color, strength, range) {
  const c = new THREE.Color(color);
  const light = new THREE.PointLight(color, strength / Math.max(c.r, c.g, c.b), range, 1);
  light.userData.strength = strength;
  return light;
}
function setLamp(light, color, strength = light.userData.strength) {
  light.color.set(color);
  light.userData.strength = strength;
  light.intensity = strength / Math.max(light.color.r, light.color.g, light.color.b);
}

function mesh(geo, mat, x = 0, y = 0, z = 0, cast = true, receive = cast) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}
// A box made from the shared 1 x 1 x 1 box, scaled to size.
function block(mat, w, h, d, x, y, z, cast = true, receive = cast) {
  const m = mesh(GEO.box, mat, x, y, z, cast, receive);
  m.scale.set(w, h, d);
  return m;
}

// ---------------------------------------------------------------- pixel textures (drawn in code)

// Stone blocks in shifted rows, each block one flat colour, with 1-pixel black gaps and cut corners.
// It repeats without a seam in both directions.
function stoneCanvas(size, rowH, minW, maxW, colours, gap) {
  return drawCanvas(size, size, (g) => {
    g.fillStyle = gap;
    g.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += rowH) {
      let x = Math.floor(rand() * size), left = size;
      while (left > 0) {
        let w = minW + Math.floor(rand() * (maxW - minW + 1));
        if (left - w < minW) w = left;
        left -= w;
        const col = colours[Math.floor(rand() * colours.length)];
        for (const ox of [x, x - size]) {                     // draw twice so blocks wrap round the edge
          g.fillStyle = col;
          g.fillRect(ox, y, w - 1, rowH - 1);
          g.fillStyle = gap;                                  // cut corners
          g.fillRect(ox, y, 1, 1); g.fillRect(ox + w - 2, y, 1, 1);
          g.fillRect(ox, y + rowH - 2, 1, 1); g.fillRect(ox + w - 2, y + rowH - 2, 1, 1);
        }
        x += w;
      }
    }
  });
}

// Rows of "code" bars for screens, white on black (the material colour tints it). Repeats when scrolled.
function codeCanvas() {
  return drawCanvas(16, 16, (g, w, h) => {
    g.fillStyle = '#000000';
    g.fillRect(0, 0, w, h);
    for (let y = 1; y < h; y += 2) {
      let x = 1 + Math.floor(rand() * 3);
      while (x < w - 2) {
        const len = Math.min(1 + Math.floor(rand() * 5), w - 1 - x);
        g.fillStyle = rand() < 0.3 ? '#8a8a8a' : '#ffffff';
        g.fillRect(x, y, len, 1);
        x += len + 1 + Math.floor(rand() * 2);
        if (rand() < 0.25) break;
      }
    }
  });
}

// A tiny pixel icon on a dark screen. rows: strings where X is a lit pixel.
function iconCanvas(w, h, bg, fg, rows) {
  return drawCanvas(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = fg;
    const ox = Math.floor((w - rows[0].length) / 2), oy = Math.floor((h - rows.length) / 2);
    rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] === 'X') g.fillRect(ox + x, oy + y, 1, 1); });
    g.fillRect(0, h - 1, w, 1);                                   // a bright line along the bottom edge
  });
}
const LOCK = ['..XXXX..', '.X....X.', '.X....X.', 'XXXXXXXX', 'XXX..XXX', 'XXX..XXX', 'XXXXXXXX'];
const TICK = ['.......X', '......XX', '.....XX.', 'X...XX..', 'XX.XX...', '.XXX....', '..X.....'];

// Iron door: dark vertical planks with rivets.
function doorCanvas() {
  return drawCanvas(16, 16, (g) => {
    g.fillStyle = hex(PALETTE.stoneFar);
    g.fillRect(0, 0, 16, 16);
    g.fillStyle = hex(PALETTE.gap);
    for (let x = 3; x < 16; x += 4) g.fillRect(x, 0, 1, 16);
    g.fillRect(0, 7, 16, 1);
    g.fillStyle = hex(PALETTE.stoneMid);
    for (let x = 1; x < 16; x += 4) { g.fillRect(x, 2, 1, 1); g.fillRect(x, 12, 1, 1); }
  });
}

// Light beam: alpha in hard steps, solid at the bottom, gone at the top.
function beamCanvas() {
  return drawCanvas(1, 6, (g) => {
    [0, 0.15, 0.3, 0.5, 0.75, 1].forEach((a, i) => { g.fillStyle = `rgba(255,255,255,${a})`; g.fillRect(0, i, 1, 1); });
  });
}

const TEX = {
  stone: pixelTexture(stoneCanvas(32, 8, 10, 18, ['#615d5a', '#5b5754', '#66615d'], hex(PALETTE.gap)), true),
  door: pixelTexture(doorCanvas(), true),
  hack: pixelTexture(codeCanvas(), true),
  uplink: pixelTexture(codeCanvas(), true),
  locked: pixelTexture(iconCanvas(16, 10, '#120c0d', hex(PALETTE.danger), LOCK)),
  done: pixelTexture(iconCanvas(16, 10, '#0c0f15', hex(PALETTE.info), TICK)),
  beam: pixelTexture(beamCanvas()),
};
TEX.hack.repeat.set(1, 0.625);
TEX.uplink.repeat.set(1, 0.625);
const WALL_TILE = 2;                                   // one stone texture covers 2 x 2 m: rows are 0.5 m high
let floorImage = null;                                 // drawn the first time createFloor() is called

// ---------------------------------------------------------------- shared shapes and materials

const RING_SEGS = 32;
const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  screen: new THREE.PlaneGeometry(0.92, 0.52),                               // faces +z
  camBase: new THREE.CylinderGeometry(0.3, 0.34, 0.08, 8),
  camPole: new THREE.CylinderGeometry(0.055, 0.07, 2.5, 6),
  camJoint: new THREE.SphereGeometry(0.09, 6, 4),
  camLens: new THREE.CylinderGeometry(0.1, 0.1, 0.05, 8).rotateX(Math.PI / 2),
  camGlass: new THREE.CircleGeometry(0.07, 8),
  uplinkBase: new THREE.CylinderGeometry(1.2, 1.2, 0.15, 12),
  ringFull: new THREE.RingGeometry(1.35, 1.6, RING_SEGS, 1, -Math.PI / 2, Math.PI * 2).rotateX(-Math.PI / 2),
  uplinkScreen: new THREE.PlaneGeometry(0.6, 0.36),
  mast: new THREE.CylinderGeometry(0.05, 0.07, 1.75, 6),
  dish: new THREE.SphereGeometry(0.45, 10, 4, 0, Math.PI * 2, 0, 0.8).rotateX(Math.PI),   // a bowl opening upward
  tip: new THREE.SphereGeometry(0.07, 6, 4),
  arc: new THREE.TorusGeometry(0.42, 0.03, 4, 12, Math.PI * 1.3).rotateX(Math.PI / 2),
  beam: new THREE.CylinderGeometry(0.18, 0.5, 9, 8, 1, true).translate(0, 4.5, 0),
};

const MAT = {
  stoneSide: flat(0xffffff, TEX.stone),
  stoneTop: flat(PALETTE.stoneNear),
  stone: flat(PALETTE.stoneNear),
  stoneMid: flat(PALETTE.stoneMid),
  stoneFar: flat(PALETTE.stoneFar),
  door: flat(0xffffff, TEX.door),
  cloth: flat(PALETTE.cloth),
  hood: flat(PALETTE.info),
  floorSide: flat(PALETTE.bg2),
  lantern: glow(PALETTE.lantern),
  danger: glow(PALETTE.danger),
  info: glow(PALETTE.info),
  ledDanger: glow(PALETTE.danger),                    // blinks, see updateArt
  ledInfo: glow(PALETTE.info),                        // shimmers, see updateArt
  ringDim: glow(PALETTE.cloth),
  screenLocked: glow(0xffffff, { map: TEX.locked }),
  screenHack: glow(PALETTE.lantern, { map: TEX.hack }),
  screenDone: glow(0xffffff, { map: TEX.done }),
  screenUplink: glow(PALETTE.info, { map: TEX.uplink }),
  dish: flat(PALETTE.stoneMid, null, { side: THREE.DoubleSide }),
};

// Walls get their own box shape (shared between walls of the same size), so the stones keep their size on every face.
const wallShapes = new Map();
function wallGeometry(w, h, d) {
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}`;
  if (!wallShapes.has(key)) {
    const g = new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
    const uv = g.attributes.uv;
    const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];    // +x, -x, +y, -y, +z, -z: face width, height
    for (let fc = 0; fc < 6; fc++) {
      for (let i = 0; i < 4; i++) {
        const k = fc * 4 + i;
        uv.setXY(k, (uv.getX(k) * faces[fc][0]) / WALL_TILE, (uv.getY(k) * faces[fc][1]) / WALL_TILE);
      }
    }
    wallShapes.set(key, g);
  }
  return wallShapes.get(key);
}

// ---------------------------------------------------------------- small movement

const animated = new Set();
function animate(root, tick) {
  root.userData._tick = tick;
  animated.add(root);
}
function inScene(o) {
  while (o.parent) o = o.parent;
  return o.isScene === true;
}

// Returns a function that bobs (and for guards, sways) the inner rig while the root moves across the floor.
function walker(root, rig, bob, sway) {
  const last = new THREE.Vector3();
  let primed = false, phase = 0, amount = 0;
  return (dt) => {
    if (!primed || dt <= 0) { last.copy(root.position); primed = true; return; }
    const moved = Math.hypot(root.position.x - last.x, root.position.z - last.z);
    last.copy(root.position);
    const speed = Math.min(moved / dt, 6);                      // a teleport (restart) gives one small hop at most
    amount += ((speed > 0.3 ? 1 : 0) - amount) * Math.min(1, dt * 10);
    phase += speed * dt * 0.8;                                  // about 3 steps a second at walking speed
    const s = Math.sin(phase * Math.PI);
    rig.position.y = Math.abs(s) * bob * amount;
    rig.rotation.z = s * sway * amount;
  };
}

const C_DANGER = new THREE.Color(PALETTE.danger);
const C_INFO = new THREE.Color(PALETTE.info);
let lastTime = null;

export function updateArt(time) {
  const dt = lastTime === null ? 0 : Math.min(0.1, Math.max(0, time - lastTime));
  lastTime = time;

  TEX.hack.offset.y = Math.floor(time * 10) / 16;              // code moves one whole pixel at a time
  TEX.uplink.offset.y = Math.floor(time * 4) / 16;
  MAT.ledDanger.color.copy(C_DANGER).multiplyScalar((time * 1.5) % 1 < 0.5 ? 1 : 0.35);
  MAT.ledInfo.color.copy(C_INFO).multiplyScalar(Math.floor(time * 3) % 3 === 0 ? 0.6 : 1);

  for (const obj of animated) {
    if (!inScene(obj)) {
      if (obj.userData._wasLive) animated.delete(obj);           // it was removed, forget it
      continue;
    }
    obj.userData._wasLive = true;
    obj.userData._tick(dt, time);
  }
}

// ---------------------------------------------------------------- models

export function createPlayer() {
  const root = new THREE.Group();
  root.name = 'player';
  const rig = new THREE.Group();
  // The player's own parts cast no shadow, because the lantern sits right above them.
  rig.add(block(MAT.cloth, 1, 0.82, 1, 0, 0.41, 0, false, false));          // body
  rig.add(block(MAT.hood, 1, 0.18, 1, 0, 0.91, 0, false, false));           // blue hood: the top you see from above
  rig.add(block(MAT.stoneFar, 0.4, 0.3, 0.2, 0, 0.55, 0.55, false, false)); // lantern frame (the "nose")
  rig.add(block(MAT.lantern, 0.24, 0.18, 0.06, 0, 0.55, 0.66, false, false));
  root.add(rig);

  const L = LIGHT.lantern;
  const light = lamp(PALETTE.lantern, L.strength, L.range);
  light.position.set(0, L.height, 0.2);
  light.castShadow = true;
  light.shadow.mapSize.set(512, 512);
  light.shadow.camera.near = 0.3;
  light.shadow.camera.far = L.range;
  light.shadow.bias = -0.003;
  light.shadow.normalBias = 0.02;
  light.shadow.radius = 1;
  root.add(light);
  root.userData.light = light;

  const base = light.intensity;
  const walk = walker(root, rig, 0.06, 0);
  animate(root, (dt, t) => {
    walk(dt);
    // A small lantern flicker, so the light steps breathe a little.
    light.intensity = base * (1 + 0.03 * Math.sin(t * 7.3) + 0.02 * Math.sin(t * 13.1));
  });
  return root;
}

export function createGuard() {
  const root = new THREE.Group();
  root.name = 'guard';
  const rig = new THREE.Group();
  rig.add(block(MAT.cloth, 0.32, 0.75, 0.42, -0.18, 0.375, 0));       // legs
  rig.add(block(MAT.cloth, 0.32, 0.75, 0.42, 0.18, 0.375, 0));
  rig.add(block(MAT.cloth, 1, 0.7, 0.6, 0, 1.1, 0));                   // torso 0.75 to 1.45
  rig.add(block(MAT.stoneFar, 1.02, 0.08, 0.62, 0, 0.8, 0));           // belt
  rig.add(block(MAT.stoneFar, 0.5, 0.35, 0.5, 0, 1.625, 0));           // head and cap, top at 1.8
  rig.add(block(MAT.stoneMid, 0.56, 0.05, 0.62, 0, 1.78, 0.04));       // cap brim, longer at the front
  rig.add(block(MAT.danger, 0.42, 0.09, 0.04, 0, 1.65, 0.255, false)); // the visor: the guard's one bright detail
  rig.add(block(MAT.ledDanger, 0.08, 0.08, 0.03, -0.28, 1.27, 0.31, false));   // radio light on the chest
  root.add(rig);
  const light = lamp(PALETTE.lantern, LIGHT.guard.strength, LIGHT.guard.range);
  light.position.set(0, 1.3, 0.45);
  root.add(light);
  root.userData.light = light;
  animate(root, walker(root, rig, 0.05, 0.04));
  return root;
}

export function createSecurityCam() {
  const root = new THREE.Group();
  root.name = 'securityCam';
  root.add(mesh(GEO.camBase, MAT.stoneFar, 0, 0.04, 0));
  root.add(mesh(GEO.camPole, MAT.stoneFar, 0, 1.25, 0));
  const head = new THREE.Group();
  head.position.y = 2.55;
  head.add(mesh(GEO.camJoint, MAT.cloth));
  const tilt = new THREE.Group();
  tilt.rotation.x = 0.4;                                                // looks down toward +z
  tilt.add(block(MAT.stoneMid, 0.28, 0.26, 0.6, 0, 0, 0.22));          // body
  tilt.add(block(MAT.stoneFar, 0.34, 0.04, 0.68, 0, 0.15, 0.25));      // sun hood
  tilt.add(mesh(GEO.camLens, MAT.cloth, 0, 0, 0.535));
  tilt.add(mesh(GEO.camGlass, MAT.ledDanger, 0, 0, 0.562, false));     // blinking red "recording" lens
  head.add(tilt);
  root.add(head);
  root.userData.head = head;
  return root;
}

const C_CALM = new THREE.Color(PALETTE.lantern);

// A vision cone is a fan of rays. Each cone owns one fill shape and one outline, made once per ray count and then
// only moved, so cutting it short at walls every frame creates nothing new.
//   Ray i of n points at local angle  a = -half + i * (2 * half) / (n - 1)   (a = 0 is straight ahead, +z).
//   Local direction (sin a, 0, cos a). In the world: angle = the guard's or camera's rotation.y + a,
//   direction (sin angle, cos angle), the same convention as main.js.
export const CONE_RAYS = 32;

export function createVisionCone(range = 8, angleDeg = 60) {
  const root = new THREE.Group();
  root.name = 'visionCone';
  const holder = new THREE.Group();
  holder.position.y = 0.03;
  // Each cone has its own materials, because each one changes colour on its own. No fog: always fair to see.
  const fillMat = new THREE.MeshBasicMaterial({
    color: C_CALM.clone(), transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
  });
  const edgeMat = new THREE.LineBasicMaterial({ color: C_CALM.clone(), transparent: true, depthWrite: false, fog: false });
  const area = new THREE.Mesh(new THREE.BufferGeometry(), fillMat);
  const rim = new THREE.Line(new THREE.BufferGeometry(), edgeMat);
  rim.position.y = 0.005;
  area.renderOrder = rim.renderOrder = 1;
  holder.add(area, rim);
  root.add(holder);

  const half = THREE.MathUtils.degToRad(Math.min(359, Math.max(1, angleDeg))) / 2;
  const cone = { range, half, n: 0, dist: [], fillPos: null, edgePos: null };

  // Build the fan for n rays: point 0 is the tip, points 1..n are the ray ends.
  function build(n) {
    cone.n = n;
    cone.dist = new Array(n).fill(cone.range);
    cone.fillPos = new THREE.BufferAttribute(new Float32Array((n + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const index = [];
    for (let i = 1; i < n; i++) index.push(0, i, i + 1);
    area.geometry.dispose();
    area.geometry = new THREE.BufferGeometry();
    area.geometry.setAttribute('position', cone.fillPos);
    area.geometry.setIndex(index);
    cone.edgePos = new THREE.BufferAttribute(new Float32Array((n + 2) * 3), 3).setUsage(THREE.DynamicDrawUsage);
    rim.geometry.dispose();
    rim.geometry = new THREE.BufferGeometry();
    rim.geometry.setAttribute('position', cone.edgePos);       // tip, ray ends, back to the tip
    for (const g of [area.geometry, rim.geometry]) g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), cone.range);
  }
  function write() {
    const { n, half: h, dist, fillPos, edgePos } = cone;
    for (let i = 0; i < n; i++) {
      const a = -h + (2 * h * i) / (n - 1), d = dist[i];
      const x = Math.sin(a) * d, z = Math.cos(a) * d;
      fillPos.setXYZ(i + 1, x, 0, z);
      edgePos.setXYZ(i + 1, x, 0, z);
    }
    fillPos.setXYZ(0, 0, 0, 0);
    edgePos.setXYZ(0, 0, 0, 0);
    edgePos.setXYZ(n + 1, 0, 0, 0);
    fillPos.needsUpdate = edgePos.needsUpdate = true;
  }

  // The local angle of ray i out of n, for casting rays in the game code.
  root.userData.rayAngle = (i, n = CONE_RAYS) => -cone.half + (2 * cone.half * i) / (n - 1);
  root.userData.halfAngle = half;
  // Full length again, n rays. Also clears any cut made by setReach.
  root.userData.setRange = (r, n = cone.n || CONE_RAYS) => {
    cone.range = Math.max(0, r);
    root.userData.range = cone.range;
    build(Math.max(2, n));
    write();
  };
  // Cut each ray short where it hits a wall. distances[i] belongs to ray i (see rayAngle); any count of 2 or more
  // works, and the shape is only rebuilt if the count changes. Each distance is kept between 0 and the range.
  root.userData.setReach = (distances) => {
    const n = distances.length;
    if (n < 2) return;
    const rebuilt = n !== cone.n;
    if (rebuilt) build(n);
    let changed = false;
    for (let i = 0; i < n; i++) {
      const d = Math.min(cone.range, Math.max(0, +distances[i] || 0));
      if (Math.abs(d - cone.dist[i]) > 1e-3) { cone.dist[i] = d; changed = true; }
    }
    if (changed || rebuilt) write();
  };
  root.userData.setAlert = (t) => {
    t = clamp01(t);
    fillMat.color.copy(C_CALM).lerp(C_DANGER, t);
    edgeMat.color.copy(fillMat.color);
    fillMat.opacity = 0.18 + 0.32 * t;               // dark red needs more cover to read on black
    edgeMat.opacity = 0.7 + 0.3 * t;
  };
  root.userData.setRange(range);
  root.userData.setAlert(0);
  return root;
}

const TERMINAL_LOOK = {
  locked: { screen: MAT.screenLocked, led: MAT.danger, color: PALETTE.danger },
  hacking: { screen: MAT.screenHack, led: MAT.lantern, color: PALETTE.lantern },
  done: { screen: MAT.screenDone, led: MAT.info, color: PALETTE.info },
};

export function createTerminal() {
  const root = new THREE.Group();
  root.name = 'terminal';
  root.add(block(MAT.stoneMid, 1.4, 0.06, 0.7, 0, 0.75, 0));             // desk top, surface at 0.78
  root.add(block(MAT.stoneFar, 0.06, 0.72, 0.64, -0.64, 0.36, 0));       // side panels
  root.add(block(MAT.stoneFar, 0.06, 0.72, 0.64, 0.64, 0.36, 0));
  root.add(block(MAT.stoneFar, 1.22, 0.4, 0.04, 0, 0.5, -0.3));          // back panel
  root.add(block(MAT.cloth, 0.22, 0.5, 0.5, 0.4, 0.25, -0.02));          // computer under the desk
  const led = block(MAT.danger, 0.06, 0.06, 0.02, 0.4, 0.42, 0.235, false);
  root.add(led);
  root.add(block(MAT.stoneFar, 0.3, 0.02, 0.2, 0, 0.79, -0.18));         // monitor foot
  root.add(block(MAT.stoneFar, 0.08, 0.22, 0.08, 0, 0.89, -0.18));       // monitor neck
  root.add(block(MAT.cloth, 1.0, 0.6, 0.07, 0, 1.3, -0.2));              // monitor, top at 1.6
  const screen = mesh(GEO.screen, MAT.screenLocked, 0, 1.3, -0.163, false);
  root.add(screen);
  root.add(block(MAT.stoneFar, 0.66, 0.03, 0.2, 0, 0.795, 0.12));        // keyboard
  const light = lamp(PALETTE.danger, LIGHT.terminal.strength, LIGHT.terminal.range);
  light.position.set(0, 1.3, 0.5);
  root.add(light);

  root.userData.state = 'locked';
  root.userData.setState = (state) => {
    const look = TERMINAL_LOOK[state];
    if (!look) return;
    root.userData.state = state;
    screen.material = look.screen;
    led.material = look.led;
    setLamp(light, look.color);
  };
  return root;
}

export function createWall(w = 4, h = 2, d = 0.4) {
  const root = new THREE.Group();
  root.name = 'wall';
  const s = MAT.stoneSide;
  root.add(mesh(wallGeometry(w, h, d), [s, s, MAT.stoneTop, s, s, s]));
  return root;
}

export function createDoor(w = 3, h = 2, d = 0.4) {
  const root = new THREE.Group();
  root.name = 'door';
  const m = MAT.door;
  root.add(mesh(wallGeometry(w, h, d), [m, m, MAT.stoneFar, m, m, m]));
  // A red lock light on both big faces, in the middle, at hand height.
  const alongX = w >= d;
  for (const side of [1, -1]) {
    const lx = alongX ? 0 : side * (d / 2 + 0.02), lz = alongX ? side * (d / 2 + 0.02) : 0;
    root.add(block(MAT.ledDanger, alongX ? 0.14 : 0.03, 0.14, alongX ? 0.03 : 0.14, lx, 1.1, lz, false));
  }
  return root;
}

export function createUplink() {
  const root = new THREE.Group();
  root.name = 'uplink';
  root.add(mesh(GEO.uplinkBase, MAT.stone, 0, 0.075, 0));

  // Progress ring on the floor. It starts at the front (+z); only the done part is drawn.
  root.add(mesh(GEO.ringFull, MAT.ringDim, 0, 0.03, 0, false));
  const progressGeo = GEO.ringFull.clone();
  progressGeo.setDrawRange(0, 0);
  root.add(mesh(progressGeo, MAT.info, 0, 0.045, 0, false));

  root.add(block(MAT.cloth, 0.9, 1.5, 0.7, 0, 0.9, 0));                    // rack 0.15 to 1.65
  root.add(mesh(GEO.uplinkScreen, MAT.screenUplink, 0, 1.3, 0.352, false));
  for (let i = 0; i < 4; i++) root.add(block(MAT.ledInfo, 0.5, 0.04, 0.02, 0, 0.42 + i * 0.12, 0.355, false));
  root.add(mesh(GEO.mast, MAT.stoneFar, 0, 1.65 + 1.75 / 2, 0));           // mast up to 3.4
  root.add(mesh(GEO.dish, MAT.dish, 0, 3.8, 0));                           // bowl from 3.35 to 3.5
  root.add(mesh(GEO.tip, MAT.info, 0, 3.52, 0, false));
  const ringA = mesh(GEO.arc, MAT.info, 0, 2.2, 0, false);
  const ringB = mesh(GEO.arc, MAT.info, 0, 2.75, 0, false);
  root.add(ringA, ringB);

  const beamMat = new THREE.MeshBasicMaterial({
    color: PALETTE.info, map: TEX.beam, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const beam = mesh(GEO.beam, beamMat, 0, 3.5, 0, false);
  beam.visible = false;
  beam.renderOrder = 3;
  root.add(beam);

  const U = LIGHT.uplink;
  const light = lamp(PALETTE.info, U.strength, U.range);
  light.position.set(0, 2, 0.9);
  root.add(light);

  let progress = 0, spin = 0;
  root.userData.setProgress = (p) => {
    progress = clamp01(p);
    progressGeo.setDrawRange(0, Math.round(progress * RING_SEGS) * 6);
    beam.visible = progress > 0;
    setLamp(light, PALETTE.info, U.strength + U.extra * progress);
  };
  animate(root, (dt) => {
    spin += dt * (0.8 + 4 * progress);
    ringA.rotation.y = spin;
    ringB.rotation.y = -spin * 1.3;
    beamMat.opacity = 0.25 + 0.5 * progress;
  });
  return root;
}

export function createFloor(w = 100, d = 100) {
  if (!floorImage) floorImage = stoneCanvas(32, 16, 12, 20, ['#444246', '#403e42', '#47454a'], hex(PALETTE.gap));
  const tex = pixelTexture(floorImage, true);
  tex.repeat.set(w / 2, d / 2);                       // one texture per 2 x 2 m: flagstones 1 m deep
  const top = flat(0xffffff, tex);
  const s = MAT.floorSide;
  const slab = mesh(new THREE.BoxGeometry(w, 0.6, d), [s, s, top, s, s, s], 0, -0.3, 0, false, true);
  const root = new THREE.Group();
  root.name = 'floor';
  root.add(slab);
  return root;
}

export function setupAtmosphere(scene, renderer) {
  scene.background = new THREE.Color(PALETTE.bg);
  scene.fog = new THREE.Fog(PALETTE.bg, 40, 85);       // far things sink into the dark
  if (renderer) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.NoToneMapping;
  }
  // A very dim light from almost straight above: wall tops and floor stay just visible in the dark.
  const sun = new THREE.DirectionalLight(0xffffff, LIGHT.moon);
  sun.userData.offset = new THREE.Vector3(-4, 24, 6);
  sun.position.copy(sun.userData.offset);
  scene.add(sun, sun.target);
  return sun;
}
