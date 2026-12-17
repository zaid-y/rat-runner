// js/art.js: every model and look for "Leak".
//
// STYLE (from STYLE.md): an old pixel-art stone dungeon. Almost everything is black, and only the stones near a
// light can be seen. The light comes in clear steps, never smooth gradients. Textures are tiny pixel pictures with
// hard edges. Bright colours are rare: lantern gold for light and screens, dark red for danger, and steel blue
// for safe things and the way out.
//
// RULES FOR EVERY create* FUNCTION
//   - Returns a THREE.Group. Its origin is ON THE FLOOR (y = 0) at the centre of its footprint (position.y = 0).
//   - The front faces +z, the same as the turning code in main.js (rotation.y = atan2(dx, dz)).
//   - 1 unit = 1 metre. Shapes and materials are shared, so never dispose them per object.
//   - Call updateArt(timeInSeconds) once per frame for the small movement: the lantern flickers, screens scroll,
//     LEDs blink, the player and guards bob while they move. Removed objects are dropped.
//
// SIZES (width x height x depth)
//   createPlayer()             hamster in a shirt and tie, 1.1 x 1.3 x 0.8, with a gold lantern in one hand.
//                              It carries the main light (a PointLight with a shadow), so the world is lit around you.
//   createGuard()              cat in a police uniform, 0.84 x 1.8 x 0.38, walks on two legs, small lantern light.
//   createSecurityCam()        a pole, base radius 0.3, camera head 2.55 high. The lens looks +z and tilts down.
//                              The pole is round, so rotate the WHOLE group to sweep. (userData.head = the head only.)
//   createVisionCone(r, deg, cover) a flat, see-through slice on the floor (y 0.03) in one flat colour. Its tip is at the
//                              origin and it opens toward +z. Add it as a child of a guard or camera.
//                              cover: how solid it is while calm (more on a bright floor).
//                              userData.setAlert(0..1): gold -> dark red. userData.setRange(r).
//                              userData.setReach(distances): cuts each ray short where it meets a wall. Ray i of n
//                              is at local angle userData.rayAngle(i, n); see CONE_RAYS below createVisionCone.
//   createTerminal()           desk 1.4 x 0.78 x 0.7, monitor top at 1.6. The screen faces +z: stand about 1 unit in
//                              front of it. userData.setState('locked' | 'hacking' | 'done'): a red lock, gold
//                              scrolling code, or a blue tick. Each has a small light of the same colour.
//   createWall(w, h, d)        exactly w x h x d, stone blocks with black gaps on the sides and a flat stone top.
//   createDoor(w, h, d)        exactly w x h x d, a dark iron door with a red lock light on both faces. Use it for doors.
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
//
// THE 6 MAZE FLOORS (the Netrunner part). Same rules: origin on the floor, front +z, sizes in metres.
//   createRoundFloor(r)        cheese disc, top at y 0, with a low 0.6-high edge. userData.walkRadius = r - 0.5.
//   createStageBlock(kind, w, h, d, i) pillar with cables and switch boxes, container, plaster, brick or wood.
//   Scenery: createStageWall(len, picture) wooden panel 2.6 high with its frame on the back,
//                              createPublishButton() round podium radius 2.3, createPit() radius 1.3 (rim to 1.5),
//                              createCheese() 0.7 wide, createStageCeiling(r, signs, turn) pipes, cables, 4 lamps and exit signs, at 4.4.
//   createGear(n)              floating numbered gear, 0.9 across, centre 1 m up, spins. userData.n, setFake(bool):
//                              a fake gear's gold flickers, the only tell on floor 2.
//   createHole()               pit radius 1.2 (rim to 1.55) with an iron lid. setOpen(bool): lid slides away, blue
//                              ring, light and beam turn on. userData.radius = 1.2.
//   createCaptchaBot()         robot monitor lizard, 1.1 x 1.04 x 2.2, red eyes. setDown(bool): rolls onto its back.
//   createIdsEye()             man in a suit, 1.8 tall, looks +z. Rotate the whole group to sweep.
//                              setAlert(0..1): his glowing eyes go gold -> red.
//   createBelt(len, w = 2)     flat belt len long on z, arrows point and move toward +z. setSpeed(v) in m/s.
//   createFirewall(len)        vents len long on x, flames 2 high. setOn(bool). setWarn(bool): a small sputter.
//   createFly()                robot fly, 1.2 x 0.76 x 1.2, one of the swarm (S.bugs). Six legs and beating wings.
//                              setStunned(bool): flips onto its back with blue sparks.
//   createPowerBox()           0.8 x 1.6 x 0.5 cabinet, bolt panel at the front. setCharge(0..1): 1 = ready, the bars
//                              show the recharge. zap(radius): a blue ring sweeps out over 0.4 s.
//   createTurret()             cowboy dog with two guns, 1.8 tall. The laser comes from his red eye. setLaser(metres, 0 = off),
//                              setCharge(0..1): laser blinks faster while he watches you, fire(metres): both guns flash
//                              and two bullet streaks fly that far.
//   createSparks()             flying pixels for every burst. Put one in the scene at 0,0,0. burst(x, y, z, options).
//   createArcs()               lightning. Put one in the scene at 0,0,0. strike([[from, to], ...]) with Vector3 pairs.
//   createStreaks()            blue lines rushing up past you. Add it to the camera. rush(seconds).
//   createShockRing(colour)    a ring that sweeps out over the floor. sweep(radius, seconds).
//   createFlare(x, y, z, size) a red star for glowing eyes. flash(). createAlertMark(): a "!" to hang over a head.
//   createCage()               bars radius 0.8, 2.3 high, around a gear placed at the same spot. setOpen(bool): the
//                              bars lift away. userData.innerRadius = 0.75.
//   createScreen(w = 2)        folding screen w wide, 2 high. userData.size = { w, h, d } for cover and collisions.
//   createMouseTrap(n)         1 x 0.1 x 0.6 trap with a fake gear n above it (userData.gear). snap(), reset().
//   createWatchdog()           boss: a police gorilla, 2.1 x 2.4 x 0.8. setTime(seconds): the chest timer, red below 10.
//                              setDistracted(bool): head down at the bowl, eyes dim. Has its own red light.
//   createBowl()               0.64 across. setUsed(bool): empty, and the gold hint ring goes away.
//
// THE SCHOOL (js/school.js). Same rules.
//   createProp(o)              one thing from SCHOOL.cover or SCHOOL.props, by o.kind, o.w x o.h x o.d. No kind: a stone block.
//   createGround(o)            a flat area, no height, by o.kind: grass, road, path, tile, wood or field (football pitch).
//   createPiece(name)          a piece made with sculta, faces +z: front (upper storeys with the clock, 52 wide, behind the
//                              rooms), arch (gate sign), bus (7 x 2.2 x 2.3), chair, lockers, blackboard.
//   createCardDesk()           desk like createTerminal with a glowing card. setState('done') takes the card away.
//   createBoard()              whiteboard on legs with a code on it, faces +z. setState('done') dims it.
//   createStairs(w, d, down)   steps going up (or, with down, dark steps going down) toward -z, with a blue light.
//   createTeacher()            sits on a chair, 1.4 tall, faces +z, with a small light like a guard.
//
// THE CUTSCENE (js/cutscene.js). No lights of their own.
//   createStudent()            the hamster without his lantern. setHead(down, side): turns the head, in radians.
//   createHead()               the head of the school, standing, 1.75 tall, faces +z.
//   createDeskScreen(p, desk)  a monitor, 0.5 tall, faces +z. p: 'yes' or 'ghost'. desk: puts it on a 0.75 high desk.
//                              setOn(bool): the picture on or off.
//
// GHOST (js/ghost.js). No lights of their own.
//   createGhost()              the partner: 0.6 wide, made of little squares, faces +z, middle at 0. setApart(k): 0 = whole,
//                              1 = the squares have drifted up and away.
//   createBell(), createSocket()   a red bell on a wall, and the network socket that brings Ghost upstairs (setOn(bool)).
//
// GUNFIRE (server part): createGun() goes on the camera; see the notes above createGun at the end of this file.
//   Enemies (captcha bot, IDS man, fly, turret, and their block fallbacks) and the Watchdog have userData.hit(point?)
//   and setStunned(bool). Nobody dies.
// MODELS: the hamster, the cat guards, the 4 maze enemies and the gun load from models/*.glb. If one fails to load (or takes over 10 s), a
// warning goes to the browser console and that piece uses its old block shape, with the same userData hooks.

import * as THREE from 'three';
// The GLTF loader is imported inside loadModel, so a failed download only costs the models, not the game.

export const PALETTE = {
  bg: 0x090a0d, bg2: 0x0e0f13, bg3: 0x121317,          // background, fog, unlit areas
  stoneFar: 0x323134, stoneMid: 0x4c4a4c, stoneNear: 0x615d5a,
  gap: 0x0e0f13,
  lantern: 0xd1b488,                                    // light, screens, important things
  danger: 0x823b32,
  info: 0x697fa4,                                       // energy, safe, information
  cloth: 0x252f39,                                      // dark clothes
  cheese: 0xb08a3a, rind: 0xa8752a,                     // only the maze floors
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

  moon: 0.3,                                                      // the dim light from above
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
  locked: pixelTexture(iconCanvas(16, 10, '#120c0d', hex(PALETTE.danger), LOCK)),
  done: pixelTexture(iconCanvas(16, 10, '#0c0f15', hex(PALETTE.info), TICK)),
  beam: pixelTexture(beamCanvas()),
};
TEX.hack.repeat.set(1, 0.625);
const WALL_TILE = 2;                                   // one stone texture covers 2 x 2 m: rows are 0.5 m high
let floorImage = null;                                 // drawn the first time createFloor() is called

// ---------------------------------------------------------------- shared shapes and materials

const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  screen: new THREE.PlaneGeometry(0.92, 0.52),                               // faces +z
  camBase: new THREE.CylinderGeometry(0.3, 0.34, 0.08, 8),
  camPole: new THREE.CylinderGeometry(0.055, 0.07, 2.5, 6),
  camJoint: new THREE.SphereGeometry(0.09, 6, 4),
  camLens: new THREE.CylinderGeometry(0.1, 0.1, 0.05, 8).rotateX(Math.PI / 2),
  camGlass: new THREE.CircleGeometry(0.07, 8),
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
  screenLocked: glow(0xffffff, { map: TEX.locked }),
  screenHack: glow(PALETTE.lantern, { map: TEX.hack }),
  screenDone: glow(0xffffff, { map: TEX.done }),
};

// The school's own paint. Colours stay a little dusty, so gold, red and the light cones still stand out.
const paintedWall = (wide, window) => drawCanvas(wide, 32, (g) => {        // 16 pixels to a metre, 2 m high
  g.fillStyle = '#c4b38c'; g.fillRect(0, 0, wide, 19);
  for (let i = 0; i < wide; i++) { g.fillStyle = i % 2 ? '#bcab85' : '#cab993'; g.fillRect(Math.floor(rand() * wide), Math.floor(rand() * 18), 2, 1); }
  g.fillStyle = '#e0d6bd'; g.fillRect(0, 18, wide, 1);
  g.fillStyle = '#3f5f86'; g.fillRect(0, 19, wide, 10);
  for (let i = 0; i < wide / 2; i++) { g.fillStyle = i % 2 ? '#3a587d' : '#456890'; g.fillRect(Math.floor(rand() * wide), 20 + Math.floor(rand() * 8), 2, 1); }
  g.fillStyle = '#26364a'; g.fillRect(0, 29, wide, 3);
  if (!window) return;
  const x = Math.floor(wide / 2) - 11;
  g.fillStyle = '#e0d6bd'; g.fillRect(x, 2, 22, 14); g.fillRect(x - 1, 15, 24, 1);
  g.fillStyle = '#1d2c40'; g.fillRect(x + 1, 3, 9, 11); g.fillRect(x + 12, 3, 9, 11);
  g.fillStyle = '#3d5675';
  for (const ox of [x + 2, x + 13]) for (let i = 0; i < 5; i++) g.fillRect(ox + 5 - i, 4 + i, 2, 1);
});
const STEX = {
  wall: pixelTexture(paintedWall(32, false), true),
  windowWall: pixelTexture(paintedWall(48, true), true),
  brick: pixelTexture(stoneCanvas(32, 4, 7, 9, ['#97694a', '#8c6044', '#a17252'], '#54402f'), true),
  door: pixelTexture(drawCanvas(32, 32, (g) => {                           // double door with two small windows
    g.fillStyle = '#8a5a2e'; g.fillRect(0, 0, 32, 32);
    g.fillStyle = '#6d4521'; g.fillRect(15, 0, 2, 32); g.fillRect(0, 0, 32, 1); g.fillRect(0, 0, 1, 32); g.fillRect(31, 0, 1, 32);
    for (const x of [4, 20]) { g.fillStyle = '#6d4521'; g.fillRect(x, 4, 8, 9); g.fillRect(x, 18, 8, 10); g.fillStyle = '#1d2c40'; g.fillRect(x + 1, 5, 6, 7); g.fillStyle = '#7a4e27'; g.fillRect(x + 1, 19, 6, 8); }
    g.fillStyle = '#d9ceb4'; g.fillRect(13, 15, 1, 3); g.fillRect(18, 15, 1, 3);
  })),
};
const SMAT = {
  wall: flat(0xffffff, STEX.wall), windowWall: flat(0xffffff, STEX.windowWall), wallTop: flat(0xd8ccb0),
  brick: flat(0xffffff, STEX.brick), cream: flat(0xc4b38c), door: flat(0xffffff, STEX.door),
  wood: flat(0x7d5229), woodLight: flat(0xa8743f), steel: flat(0x5d6b7a), blue: flat(0x3f5f86), white: flat(0xd9d2c0),
  leaf: flat(0x3f6336), leafLight: flat(0x527a43), trunk: flat(0x5f4127), dark: flat(0x22262e),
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
// pose(step, amount): optional, moves the bones. step goes -1..1 and back every two steps, amount 0 = standing still.
function walker(root, rig, bob, sway, pose = null) {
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
    if (pose) pose(Math.cos(phase * Math.PI), amount);
  };
}

const C_DANGER = new THREE.Color(PALETTE.danger);
const C_INFO = new THREE.Color(PALETTE.info);
const C_WHITE = new THREE.Color(0xffffff);
let lastTime = null;

export function updateArt(time) {
  const dt = lastTime === null ? 0 : Math.min(0.1, Math.max(0, time - lastTime));
  lastTime = time;

  TEX.hack.offset.y = Math.floor(time * 10) / 16;              // code moves one whole pixel at a time
  MAT.ledDanger.color.copy(C_DANGER).multiplyScalar((time * 1.5) % 1 < 0.5 ? 1 : 0.35);
  MAT.ledInfo.color.copy(C_INFO).multiplyScalar(Math.floor(time * 3) % 3 === 0 ? 0.6 : 1);
  updateMazeShared(time);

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
  let pose = null;
  // The player's own parts cast no shadow, because the lantern sits right above them.
  if (HAMSTER) {
    const size = 1.3, body = modelRig(HAMSTER, size);
    body.traverse((o) => { o.castShadow = o.receiveShadow = false; });
    hold(body, 'handR', block(MAT.stoneFar, 0.05, 0.16, 0.05, -0.41, 0.22, 0.04, false, false),   // the lantern in his hand
      block(MAT.lantern, 0.12, 0.11, 0.12, -0.41, 0.2, 0.04, false, false));
    rig.add(body);
    pose = twoLegs(body, 0.9, 0.5);
  } else {                                                                    // fallback: the old 1 x 1 x 1 box
    rig.add(block(MAT.cloth, 1, 0.82, 1, 0, 0.41, 0, false, false));
    rig.add(block(MAT.hood, 1, 0.18, 1, 0, 0.91, 0, false, false));
    rig.add(block(MAT.stoneFar, 0.4, 0.3, 0.2, 0, 0.55, 0.55, false, false));
    rig.add(block(MAT.lantern, 0.24, 0.18, 0.06, 0, 0.55, 0.66, false, false));
  }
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
  const walk = walker(root, rig, 0.06, 0, pose);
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
  let pose = null;
  if (CAT) {
    const body = modelRig(CAT, 1.8);
    rig.add(body);
    pose = twoLegs(body, 0.55, 0.45);
  } else {                                                            // fallback: the old block guard
    rig.add(block(MAT.cloth, 0.32, 0.75, 0.42, -0.18, 0.375, 0));       // legs
    rig.add(block(MAT.cloth, 0.32, 0.75, 0.42, 0.18, 0.375, 0));
    rig.add(block(MAT.cloth, 1, 0.7, 0.6, 0, 1.1, 0));                   // torso 0.75 to 1.45
    rig.add(block(MAT.stoneFar, 1.02, 0.08, 0.62, 0, 0.8, 0));           // belt
    rig.add(block(MAT.stoneFar, 0.5, 0.35, 0.5, 0, 1.625, 0));           // head and cap, top at 1.8
    rig.add(block(MAT.stoneMid, 0.56, 0.05, 0.62, 0, 1.78, 0.04));       // cap brim, longer at the front
    rig.add(block(MAT.danger, 0.42, 0.09, 0.04, 0, 1.65, 0.255, false)); // the visor: the guard's one bright detail
    rig.add(block(MAT.ledDanger, 0.08, 0.08, 0.03, -0.28, 1.27, 0.31, false));   // radio light on the chest
  }
  root.add(rig);
  const light = lamp(PALETTE.lantern, LIGHT.guard.strength, LIGHT.guard.range);
  light.position.set(0, 1.3, 0.45);
  root.add(light);
  root.userData.light = light;
  animate(root, walker(root, rig, 0.05, 0.04, pose));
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

export function createVisionCone(range = 8, angleDeg = 60, cover = 0.18) {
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
    fillMat.opacity = cover + (0.5 - cover) * t;               // dark red needs more cover to read on black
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

// The school's walls. look: 'brick' (street wall, planters), 'wood' (counters), or none: painted plaster, cream above
// and blue below. A long painted wall that runs along x has windows, always a whole number of them.
function createSchoolWall({ w, h, d, look }) {
  const root = new THREE.Group();
  root.name = 'wall';
  if (look === 'wood') { root.add(block(SMAT.wood, w, h - 0.08, d, 0, (h - 0.08) / 2, 0), block(SMAT.woodLight, w + 0.08, 0.08, d + 0.08, 0, h - 0.04, 0)); return root; }
  const side = look === 'brick' ? SMAT.brick : SMAT.wall, top = look === 'brick' ? SMAT.cream : SMAT.wallTop;
  const windows = !look && h > 1.8 && w > d ? Math.round(w / 3) : 0;
  if (!windows) { root.add(mesh(wallGeometry(w, h, d), [side, side, top, side, side, side])); return root; }
  const geo = wallGeometry(w, h, d).clone(), uv = geo.attributes.uv;      // +z and -z faces: one picture per window
  for (let i = 16; i < 24; i++) uv.setX(i, (uv.getX(i) / (w / WALL_TILE)) * windows);
  root.add(mesh(geo, [side, side, top, side, SMAT.windowWall, SMAT.windowWall]));
  return root;
}

export function createDoor(w = 3, h = 2, d = 0.4) {
  const root = new THREE.Group();
  root.name = 'door';
  const m = SMAT.door;
  root.add(mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), [SMAT.wood, SMAT.wood, SMAT.woodLight, SMAT.wood, m, m]));
  // A red lock light on both big faces, in the middle, at hand height.
  const alongX = w >= d;
  for (const side of [1, -1]) {
    const lx = alongX ? 0 : side * (d / 2 + 0.02), lz = alongX ? side * (d / 2 + 0.02) : 0;
    root.add(block(MAT.ledDanger, alongX ? 0.14 : 0.03, 0.14, alongX ? 0.03 : 0.14, lx, 1.1, lz, false));
  }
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
  // A dim moon: walls, floor and grass stay just visible in the dark.
  const sun = new THREE.DirectionalLight(0xffffff, LIGHT.moon);
  sun.userData.offset = new THREE.Vector3(-6, 17, 14);        // a little from the front, so walls show their colour too
  sun.position.copy(sun.userData.offset);
  scene.add(sun, sun.target);
  return sun;
}

// ================================================================ the 6 maze floors (the Netrunner part)
// Same rules as above: origin on the floor, front toward +z, call updateArt every frame.
// Glowing parts (gold, red, blue) never need light, so pickups and enemies can always be seen in the dark.

// A 3 x 5 pixel font for numbers and the timer.
const FONT = {
  0: ['XXX', 'X.X', 'X.X', 'X.X', 'XXX'], 1: ['.X.', 'XX.', '.X.', '.X.', 'XXX'], 2: ['XXX', '..X', 'XXX', 'X..', 'XXX'],
  3: ['XXX', '..X', 'XXX', '..X', 'XXX'], 4: ['X.X', 'X.X', 'XXX', '..X', '..X'], 5: ['XXX', 'X..', 'XXX', '..X', 'XXX'],
  6: ['XXX', 'X..', 'XXX', 'X.X', 'XXX'], 7: ['XXX', '..X', '..X', '..X', '..X'], 8: ['XXX', 'X.X', 'XXX', 'X.X', 'XXX'],
  9: ['XXX', 'X.X', 'XXX', '..X', 'XXX'], ':': ['.', 'X', '.', 'X', '.'],
};
const textWidth = (s) => [...s].reduce((w, ch) => w + (FONT[ch] ? FONT[ch][0].length + 1 : 4), -1);
function drawText(g, s, x, y, colour) {
  g.fillStyle = colour;
  for (const ch of s) {
    const glyph = FONT[ch];
    if (!glyph) { x += 4; continue; }
    glyph.forEach((row, gy) => { for (let gx = 0; gx < row.length; gx++) if (row[gx] === 'X') g.fillRect(x + gx, y + gy, 1, 1); });
    x += glyph[0].length + 1;
  }
}
function pixelRows(g, rows, x, y, colourOf) {
  rows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) {
      const c = colourOf(row[rx]);
      if (c) { g.fillStyle = c; g.fillRect(x + rx, y + ry, 1, 1); }
    }
  });
}

const H_LANTERN = hex(PALETTE.lantern), H_DANGER = hex(PALETTE.danger), H_INFO = hex(PALETTE.info), H_BG = hex(PALETTE.bg2);
const CHEVRON = ['................', '................', '...XX......XX...', '....XX....XX....', '.....XX..XX.....',
  '......XXXX......', '.......XX.......', '................'];
const MUZZLE = ['.....o.....', '.o...o...o.', '..oo.w.oo..', '..owwwwwo..', '...wwwww...', 'ooowwwwwooo', '...wwwww...', '..owwwwwo..',
  '..oo.w.oo..', '.o...o...o.', '.....o.....'];
const MARK = ['.kkk.', 'kRRRk', 'kRRRk', 'kRRRk', 'kRRRk', 'kRRRk', '.kRk.', '.kkk.', 'kRRRk', 'kRRRk', '.kkk.'];
const BOLT = ['....XXX.', '...XXX..', '..XXX...', '.XXXXXX.', '...XXX..', '..XXX...', '.XXX....', '.XX.....'];

const MAZE_TEX = {
  // Belt arrows point to the bottom of the picture, which is +z once the belt lies flat.
  chevron: drawCanvas(16, 16, (g) => {
    g.fillStyle = H_BG; g.fillRect(0, 0, 16, 16);
    g.fillStyle = hex(PALETTE.gap); g.fillRect(0, 15, 16, 1);
    pixelRows(g, CHEVRON, 0, 4, (c) => (c === 'X' ? H_INFO : null));
  }),
  bolt: pixelTexture(drawCanvas(10, 10, (g) => {
    g.fillStyle = H_BG; g.fillRect(0, 0, 10, 10);
    pixelRows(g, BOLT, 1, 1, (c) => (c === 'X' ? '#ffffff' : null));
  })),
  muzzle: pixelTexture(drawCanvas(11, 11, (g) => {
    pixelRows(g, MUZZLE, 0, 0, (c) => (c === 'w' ? '#ffffff' : c === 'o' ? H_LANTERN : null));
  })),
  flare: pixelTexture(drawCanvas(11, 11, (g) => {
    pixelRows(g, MUZZLE, 0, 0, (c) => (c === 'w' ? '#ffffff' : c === 'o' ? '#c0584a' : null));
  })),
  mark: pixelTexture(drawCanvas(5, 11, (g) => {                      // the same red as the "!" over the school guards
    pixelRows(g, MARK, 0, 0, (c) => (c === 'R' ? '#c0584a' : c === 'k' ? H_BG : null));
  })),
  flame: [0, 1].map(() => pixelTexture(drawCanvas(16, 32, (g) => {   // two pictures, swapped to make it flicker
    for (let x = 0; x < 16; x++) {
      const h = 12 + Math.floor(rand() * 18), core = Math.floor(h * (0.35 + rand() * 0.2));
      g.fillStyle = H_DANGER; g.fillRect(x, 32 - h, 1, h - core);
      g.fillStyle = H_LANTERN; g.fillRect(x, 32 - core, 1, core);
      if (rand() < 0.3) { g.fillStyle = H_DANGER; g.fillRect(x, 32 - h - 3, 1, 1); }      // loose sparks
    }
  }), true)),
};

const MAZE_GEO = {
  gearBody: new THREE.CylinderGeometry(0.34, 0.34, 0.12, 8).rotateX(Math.PI / 2),
  gearFace: new THREE.PlaneGeometry(0.34, 0.34),
  disc: new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2),                // lies on the floor, scale it
  ring: new THREE.RingGeometry(0.92, 1, 20).rotateX(-Math.PI / 2),
  holeRim: new THREE.RingGeometry(1.2, 1.55, 16).rotateX(-Math.PI / 2),
  lidA: new THREE.CircleGeometry(1.25, 8, 0, Math.PI).rotateX(-Math.PI / 2),    // the -z half
  lidB: new THREE.CircleGeometry(1.25, 8, Math.PI, Math.PI).rotateX(-Math.PI / 2),
  ball: new THREE.SphereGeometry(1, 8, 6),
  ear: new THREE.ConeGeometry(0.13, 0.38, 4),
  bowl: new THREE.CylinderGeometry(0.32, 0.24, 0.16, 10),
  cageBase: new THREE.CylinderGeometry(0.85, 0.9, 0.12, 12),
  cageTop: new THREE.CylinderGeometry(0.15, 0.85, 0.3, 12, 1, true),
};

const MAZE_MAT = {
  gearBody: flat(PALETTE.lantern),
  gearTeeth: glow(PALETTE.lantern),
  gearFake: glow(PALETTE.lantern),                      // flickers in updateArt: the only tell on floor 2
  pit: glow(0x000000),
  lid: flat(0xffffff, TEX.door, { side: THREE.DoubleSide }),
  redMetal: flat(PALETTE.danger),
  flame: glow(0xffffff, { map: MAZE_TEX.flame[0], transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }),
  paper: flat(PALETTE.stoneNear),
  food: glow(PALETTE.lantern),
  hint: glow(PALETTE.lantern, { transparent: true, opacity: 0.6, depthWrite: false }),
  pupil: glow(PALETTE.bg),
  white: glow(0xffffff),
  muzzle: new THREE.SpriteMaterial({ map: MAZE_TEX.muzzle, alphaTest: 0.5 }),
  flare: new THREE.SpriteMaterial({ map: MAZE_TEX.flare, alphaTest: 0.5 }),
  mark: new THREE.SpriteMaterial({ map: MAZE_TEX.mark, alphaTest: 0.5 }),
};

function updateMazeShared(time) {
  MAZE_MAT.flame.map = MAZE_TEX.flame[Math.floor(time * 8) % 2];
  // Fake gears stutter: mostly normal, with short dark blinks at uneven times.
  const k = Math.floor(time * 10);
  MAZE_MAT.gearFake.color.set(PALETTE.lantern).multiplyScalar((k * 7919) % 13 < 3 ? 0.25 : 1);
  MAZE_MAT.hint.opacity = Math.floor(time * 2) % 2 ? 0.35 : 0.7;
}

// Smoothly move a number toward a goal, the same speed at any frame rate.
const ease = (v, goal, dt, speed = 10) => v + (goal - v) * Math.min(1, dt * speed);

const digitMats = new Map();
function digitMaterial(n) {
  const s = String(n);
  if (!digitMats.has(s)) {
    const tex = pixelTexture(drawCanvas(8, 8, (g) => {
      g.fillStyle = H_BG; g.fillRect(0, 0, 8, 8);
      drawText(g, s, Math.floor((8 - textWidth(s)) / 2), 1, H_LANTERN);
    }));
    digitMats.set(s, glow(0xffffff, { map: tex }));
  }
  return digitMats.get(s);
}

// ---------------------------------------------------------------- floor and level pieces

export function createRoundFloor(radius = 14) {
  const root = new THREE.Group();
  root.name = 'roundFloor';
  if (!cheeseImage) cheeseImage = cheeseCanvas();
  const topTex = pixelTexture(cheeseImage, true);
  topTex.repeat.set(radius / 2, radius / 2);                       // 4 x 4 m per picture
  const slab = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.97, 0.6, 48),
    [STAGE_MAT.rind, flat(0xffffff, topTex), MAT.floorSide]);
  slab.position.y = -0.3;
  slab.receiveShadow = true;
  root.add(slab);

  // A low cheese edge, 0.6 high, just inside the radius, so the drop is clear.
  const count = Math.max(12, Math.floor((Math.PI * 2 * radius) / 1.1));
  const rim = new THREE.InstancedMesh(GEO.box, STAGE_MAT.rind, count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2, r = radius - 0.25, len = (Math.PI * 2 * r) / count + 0.04;
    p.set(Math.sin(a) * r, 0.3, Math.cos(a) * r);
    q.setFromAxisAngle(up, a);
    s.set(len, 0.55, 0.4);
    rim.setMatrixAt(i, m.compose(p, q, s));
  }
  rim.castShadow = rim.receiveShadow = true;
  root.add(rim);

  // A few shallow dents, a nod to the Swiss cheese on the plan board. Not holes: they stay walkable.
  const dents = new THREE.InstancedMesh(MAZE_GEO.disc, STAGE_MAT.dent, 10);
  for (let i = 0; i < 10; i++) {
    const a = rand() * Math.PI * 2, r = radius * (0.25 + rand() * 0.6), size = 0.45 + rand() * 0.75;
    dents.setMatrixAt(i, m.compose(p.set(Math.sin(a) * r, 0.012, Math.cos(a) * r), q.identity(), s.set(size, 1, size)));
  }
  dents.receiveShadow = true;
  root.add(dents);
  root.userData.radius = radius;
  root.userData.walkRadius = radius - 0.5;                         // inside the stone edge
  return root;
}

// ---------------------------------------------------------------- what the maze floors are made of (dusty cheese, pillars, cables)

let cheeseImage = null;                                // drawn the first time a maze floor is built
function cheeseCanvas() {                              // 64 pixels = 4 m. Flat patches that wrap round the edges, no grid
  return drawCanvas(64, 64, (g) => {
    g.fillStyle = hex(PALETTE.cheese); g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 34; i++) {
      const w = 5 + Math.floor(rand() * 12), h = 3 + Math.floor(rand() * 6), x = Math.floor(rand() * 64), y = Math.floor(rand() * 64);
      g.fillStyle = ['#a88337', '#b8933f', '#ab8536'][i % 3];
      for (const ox of [0, -64]) for (const oy of [0, -64]) { g.fillRect(x + ox + 1, y + oy, w - 2, h); g.fillRect(x + ox, y + oy + 1, w, h - 2); }
    }
  });
}
// The painted front of a stage panel, 16 pixels to a metre. Three pictures: lines of writing, a gold disc, a blue disc.
const signTex = [0, 1, 2].map((kind) => pixelTexture(drawCanvas(64, 42, (g) => {
  g.fillStyle = '#c4b38c'; g.fillRect(0, 0, 64, 42);
  g.fillStyle = '#3f5f86'; g.fillRect(0, 0, 64, 4); g.fillRect(0, 36, 64, 6);
  if (kind === 0) { for (const [y, w] of [[10, 44], [16, 34], [22, 48], [28, 26]]) g.fillRect(8, y, w, 3); return; }
  for (let y = -11; y <= 11; y++) {
    const half = Math.floor(Math.sqrt(126 - y * y));
    g.fillStyle = kind === 1 ? '#a8752a' : '#3f5f86'; g.fillRect(32 - half, 20 + y, half * 2, 1);
  }
  g.fillStyle = '#c4b38c';
  for (let x = 0; x < 11; x++) g.fillRect(28 + x, 20 - Math.floor((10 - x) * 0.7), 1, 2 * Math.floor((10 - x) * 0.7) + 1);   // a play sign
})));
const plankTex = pixelTexture(drawCanvas(64, 42, (g) => {
  for (let x = 0; x < 64; x += 8) { g.fillStyle = (x / 8) % 3 ? '#8a5c31' : '#96673a'; g.fillRect(x, 0, 7, 42); g.fillStyle = '#4f3218'; g.fillRect(x + 7, 0, 1, 42); }
}));
const exitTex = pixelTexture(iconCanvas(24, 9, hex(PALETTE.info), '#0e0f13', ['...X...', '...X...', '.X.X.X.', '..XXX..', '...X...']));
const ribTex = pixelTexture(drawCanvas(32, 32, (g) => {              // ribbed ceiling, 2 m per picture
  g.fillStyle = '#3a302c'; g.fillRect(0, 0, 32, 32);
  g.fillStyle = '#2e2622'; g.fillRect(0, 0, 32, 2);
  for (let x = 0; x < 32; x += 4) g.fillRect(x, 0, 1, 32);
}), true);
ribTex.repeat.set(14, 14);
const ribbed = (light, dark) => flat(0xffffff, pixelTexture(drawCanvas(32, 32, (g) => {      // container sides, 2 m per picture
  g.fillStyle = light; g.fillRect(0, 0, 32, 32);
  g.fillStyle = dark;
  for (let x = 0; x < 32; x += 8) g.fillRect(x, 0, 3, 32);
}), true));
const STAGE_MAT = {
  containers: [[ribbed('#8f5f49', '#74493a'), flat(0x74493a)], [ribbed('#6f7f84', '#566468'), flat(0x566468)]],
  rind: flat(PALETTE.rind), dent: flat(0x8a6426),
  pillar: flat(0x6e5d54), pillarDark: flat(0x54463f),
  signs: signTex.map((t) => flat(0xffffff, t)), planks: flat(0xffffff, plankTex), frame: flat(0x6b4526),
  ceiling: flat(0xffffff, ribTex), pipe: flat(0x5e4a40), bar: flat(0x3b2f2a), yellow: flat(PALETTE.cheese),
  cable: flat(0x17171a), cableGrey: flat(0x9a9488), conduit: flat(0x6a574b),
  exit: glow(0xffffff, { map: exitTex, fog: false, side: THREE.DoubleSide }),
  publish: flat(0xffffff, pixelTexture(iconCanvas(16, 16, hex(PALETTE.cloth), H_LANTERN, LOCK))),
};
const STAGE_GEO = {
  pitRim: new THREE.TorusGeometry(1.32, 0.17, 5, 18).rotateX(Math.PI / 2),
  step: new THREE.CylinderGeometry(1, 1, 1, 24),
  buttonFace: new THREE.CircleGeometry(1.1, 20).rotateX(-Math.PI / 2),
  sign: new THREE.PlaneGeometry(1.2, 0.45),
  wedge: new THREE.CylinderGeometry(0.34, 0.34, 0.24, 3),
};

export function createPillar(w = 2.3, h = 4.4, d = 2.3) {
  const root = new THREE.Group();
  root.name = 'pillar';
  root.add(block(STAGE_MAT.pillar, w - 0.1, h, d - 0.1, 0, h / 2, 0));
  for (const y of [0.15, h - 0.15]) root.add(block(STAGE_MAT.pillarDark, w, 0.3, d, 0, y, 0));
  for (const side of [1, -1]) {                                      // cables down to a switch box, front and back
    const z = side * (d / 2 + 0.03);
    [STAGE_MAT.cableGrey, STAGE_MAT.cable, MAZE_MAT.redMetal].forEach((m, i) => root.add(block(m, 0.07, h - 1.9, 0.07, side * (i * 0.12 - w * 0.27), (h + 1.9) / 2, z, false)));
    root.add(block(MAT.stoneMid, 0.5, 0.6, 0.14, side * (0.12 - w * 0.27), 1.75, z, false), block(MAT.lantern, 0.08, 0.08, 0.03, side * (0.24 - w * 0.27), 1.9, z + side * 0.08, false));
  }
  return root;
}

// One of the blocks on a maze floor. kind: pillar, container (two colours, by i), plaster, brick or wood.
export function createStageBlock(kind, w, h, d, i = 0) {
  if (kind === 'pillar') return createPillar(w, h, d);
  if (kind !== 'container') return createSchoolWall({ w, h, d, look: kind });
  const root = new THREE.Group(), [side, top] = STAGE_MAT.containers[i % 2];
  root.name = 'container';
  root.add(mesh(wallGeometry(w, h, d), [side, side, top, side, side, side]));
  for (const y of [0.08, h - 0.08]) root.add(block(top, w + 0.06, 0.16, d + 0.06, 0, y, 0));
  return root;
}

export function createStageWall(len = 4, picture = 0) {
  const root = new THREE.Group(), p = STAGE_MAT.planks, h = 2.6;
  root.name = 'stageWall';
  root.add(mesh(new THREE.BoxGeometry(len, h, 0.1).translate(0, h / 2, 0), [p, p, p, p, STAGE_MAT.signs[picture % 3], p]));
  for (const x of [-1, 0, 1]) {                                      // the frame and its slanted props, only on the back
    const px = x * (len / 2 - 0.08);
    root.add(block(STAGE_MAT.frame, 0.14, h, 0.14, px, h / 2, -0.12));
    const prop = block(STAGE_MAT.frame, 0.09, 1.5, 0.09, px, 0.68, -0.42);
    prop.rotation.x = 0.4;
    root.add(prop);
  }
  for (const y of [0.1, 1.35, h - 0.07]) root.add(block(STAGE_MAT.frame, len, 0.14, 0.1, 0, y, -0.1));
  return root;
}

export function createPublishButton() {
  const root = new THREE.Group();
  root.name = 'publishButton';
  for (const [mat, r, h, y] of [[SMAT.cream, 2.3, 0.2, 0.1], [SMAT.white, 1.75, 0.2, 0.3], [MAT.cloth, 1.1, 0.16, 0.48]]) {
    const s = mesh(STAGE_GEO.step, mat, 0, y, 0);
    s.scale.set(r, h, r);
    root.add(s);
  }
  const ring = mesh(MAZE_GEO.ring, MAT.info, 0, 0.41, 0, false, false);
  ring.scale.set(1.3, 1, 1.3);
  root.add(ring, mesh(STAGE_GEO.buttonFace, STAGE_MAT.publish, 0, 0.57, 0, false, true));
  return root;
}

export function createPit() {
  const root = new THREE.Group();
  root.name = 'pit';
  const pit = mesh(MAZE_GEO.disc, MAZE_MAT.pit, 0, 0.015, 0, false, false);
  pit.scale.set(1.3, 1, 1.3);
  root.add(pit, mesh(STAGE_GEO.pitRim, STAGE_MAT.rind, 0, 0.02, 0, false, true));
  return root;
}

export function createCheese() {
  const root = new THREE.Group();
  root.name = 'cheese';
  root.add(block(SMAT.wood, 0.7, 0.4, 0.7, 0, 0.2, 0), mesh(STAGE_GEO.wedge, MAZE_MAT.gearBody, 0, 0.52, 0));
  return root;
}

// Joins many small shapes into one, so a material costs one draw instead of fifty. Flat colours only: no picture positions.
function joined(shapes) {
  const geo = new THREE.BufferGeometry(), flatShapes = shapes.map((g) => g.toNonIndexed());
  for (const name of ['position', 'normal']) {
    const all = new Float32Array(flatShapes.reduce((n, g) => n + g.attributes[name].array.length, 0));
    let at = 0;
    for (const g of flatShapes) { all.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
    geo.setAttribute(name, new THREE.BufferAttribute(all, 3));
  }
  return geo;
}

// Pipes, electric cables and lamps under the ceiling, after the user's photos. All of it stays above 2.9 m. Built once.
let ceilingParts = null;                               // [shape, material] pairs
const LAMPS = [[0, 6.5, 0.5], [-8.5, 0, 0.5], [6.8, 0, 0.5], [0, -7.5, -0.5]];      // x, z, where the unlit lamp beside it hangs
function buildCeilingParts(radius, y) {
  const M = STAGE_MAT, parts = new Map();
  const put = (mat, geo, x = 0, py = 0, z = 0) => { if (!parts.has(mat)) parts.set(mat, []); parts.get(mat).push(geo.translate(x, py, z)); };
  const box = (mat, w, h, d, x, py, z) => put(mat, new THREE.BoxGeometry(w, h, d), x, py, z);
  const half = (v) => Math.sqrt((radius - 0.4) ** 2 - v * v);        // how far a line at v reaches before the edge
  const pipe = (mat, r, x, z1, z2) => put(mat, new THREE.CylinderGeometry(r, r, z2 - z1, 7).rotateX(Math.PI / 2), x, y - 0.32, (z1 + z2) / 2);
  const bar = y - 0.58, hook = y - 0.55;

  for (const [x, r] of [[1.5, 0.21], [2.1, 0.21], [3, 0.09], [-2.5, 0.13]]) pipe(M.pipe, r, x, -half(x), half(x));
  for (const [mat, x, r, z] of [[SMAT.leaf, 1.5, 0.21, 6], [SMAT.leaf, 2.1, 0.21, 6], [SMAT.leaf, 1.5, 0.21, -5], [SMAT.leaf, 2.1, 0.21, -5],
    [MAZE_MAT.redMetal, -2.5, 0.13, 4.5], [M.yellow, 3, 0.09, 8], [M.yellow, 3, 0.09, -2]]) pipe(mat, r + 0.015, x, z - 0.3, z + 0.3);
  for (const z of [-11, -7.5, -4, 0, 3, 6.5, 10]) {                  // thin metal bars that carry it all
    box(M.bar, half(z) * 2, 0.07, 0.09, 0, bar, z);
    for (const x of [-6, -3, 3.6, 7]) if (Math.abs(x) < half(z)) box(M.bar, 0.04, 0.55, 0.04, x, y - 0.3, z);
  }

  // Electric cables: a tray with 4 thick ones toward the way out, then loose ones that sag from bar to bar.
  box(M.bar, 1, 0.06, 26.6, -1.4, y - 0.1, 0);
  [M.cable, M.conduit, M.cableGrey, M.conduit].forEach((mat, i) => box(mat, 0.12, 0.1, 26.4, -1.75 + i * 0.23, y - 0.17, 0));
  const sag = (mat, [x1, z1, y1 = hook], [x2, z2, y2 = hook], drop) => {
    const points = Array.from({ length: 9 }, (_, i) => {
      const t = i / 8;
      return new THREE.Vector3(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t - drop * 4 * t * (1 - t), z1 + (z2 - z1) * t);
    });
    put(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 8, 0.055, 4));
  };
  const { cable: black, cableGrey: grey } = M, red = MAZE_MAT.redMetal;
  for (const c of [
    [grey, [-1.1, 6.5], [-0.9, 3], 0.75], [black, [-1.3, 6.5], [-2.2, 3], 0.5], [grey, [-0.9, 3], [-1.2, 0], 0.6],
    [black, [-1.1, 0], [-0.7, -4], 0.7], [grey, [-0.7, -4], [0, -7.5], 0.6], [black, [3.6, 6.5], [3.6, 3], 0.55],
    [grey, [3.6, 3], [6.8, 0], 0.7], [grey, [-3, 3], [-8.5, 0], 0.8], [red, [-3, 3], [-8, 0], 0.45], [black, [0, 6.5], [3.6, 6.5], 0.4],
    [black, [7.3, 0], [11, 0], 0.5], [grey, [3.6, -4], [0, -7.5], 0.7],
  ]) sag(...c);
  for (let i = 0; i < 3; i++) put(grey, new THREE.TorusGeometry(0.34 + i * 0.02, 0.05, 4, 12).rotateX(Math.PI / 2), -3.3, hook + 0.1 + i * 0.07, 6.5);   // a coil

  for (const [x, z, side] of LAMPS) for (const [lx, face] of [[x, MAT.lantern], [x + side, MAT.stoneMid]]) {
    put(M.cable, new THREE.CylinderGeometry(0.14, 0.14, 0.42, 8), lx, y - 0.85, z);
    put(face, new THREE.CylinderGeometry(0.11, 0.11, 0.03, 8), lx, y - 1.07, z);
  }
  box(SMAT.white, 1.7, 0.35, 1, -4.1, y - 0.4, 8.4);                 // air conditioner
  for (let i = 0; i < 6; i++) box(MAT.stoneMid, 1.4, 0.02, 0.06, -4.1, y - 0.585, 8.1 + i * 0.1);
  for (const [x, z] of [[-0.6, 9], [5.2, -2]]) {                     // speakers
    box(M.bar, 0.5, 0.3, 0.5, x, y - 0.25, z);
    put(grey, new THREE.CylinderGeometry(0.2, 0.2, 0.02, 10), x, y - 0.41, z);
  }
  box(grey, 0.8, 0.04, 0.8, 0.4, y - 0.03, 1.2);                     // hatch
  return [...parts].map(([mat, shapes]) => [joined(shapes), mat]);
}

// signs: [x, z, rotation] of each exit sign. turn: rotates the pipes, cables and lamps, so floors differ.
export function createStageCeiling(radius = 14, signs = [], turn = 0) {
  const root = new THREE.Group(), pipes = new THREE.Group(), y = 4.4;
  pipes.rotation.y = turn;
  root.add(pipes);
  root.name = 'stageCeiling';
  root.add(mesh(new THREE.CircleGeometry(radius, 32).rotateX(Math.PI / 2), STAGE_MAT.ceiling, 0, y, 0, false, false));
  if (!ceilingParts) ceilingParts = buildCeilingParts(radius, y);
  for (const [geo, mat] of ceilingParts) pipes.add(mesh(geo, mat, 0, 0, 0, false, false));
  for (const [x, z] of LAMPS) {
    const light = lamp(PALETTE.lantern, 5, 9);
    light.position.set(x, y - 0.7, z);
    pipes.add(light);
  }
  for (const [x, z, face] of signs) {
    const sign = new THREE.Group();
    sign.position.set(x, y - 1.15, z);                               // just below the lamps, so none hides it
    sign.rotation.y = face;
    sign.add(mesh(STAGE_GEO.sign, STAGE_MAT.exit, 0, 0, 0, false, false));
    for (const side of [-0.45, 0.45]) sign.add(block(STAGE_MAT.bar, 0.04, 0.95, 0.04, side, 0.68, 0, false));
    root.add(sign);
  }
  return root;
}

export function createGear(n = 1) {
  const root = new THREE.Group();
  root.name = 'gear';
  const hover = new THREE.Group();
  hover.position.y = 1;
  const wheel = new THREE.Group();
  wheel.add(mesh(MAZE_GEO.gearBody, MAZE_MAT.gearBody, 0, 0, 0, false, false));
  const teeth = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const t = block(MAZE_MAT.gearTeeth, 0.15, 0.15, 0.12, Math.sin(a) * 0.38, Math.cos(a) * 0.38, 0, false, false);
    t.rotation.z = -a;
    teeth.push(t);
    wheel.add(t);
  }
  hover.add(wheel);
  const face = mesh(MAZE_GEO.gearFace, digitMaterial(n), 0, 0, 0.062, false, false);
  const back = mesh(MAZE_GEO.gearFace, digitMaterial(n), 0, 0, -0.062, false, false);
  back.rotation.y = Math.PI;
  hover.add(face, back);
  root.add(hover);
  root.userData.n = n;
  root.userData.setFake = (fake) => { for (const t of teeth) t.material = fake ? MAZE_MAT.gearFake : MAZE_MAT.gearTeeth; };
  const phase = rand() * 6;
  animate(root, (dt, t) => {
    wheel.rotation.z -= dt * 1.5;
    hover.rotation.y += dt * 0.8;
    hover.position.y = 1 + Math.round(Math.sin(t * 2 + phase) * 4) / 40;   // bobs in small steps
  });
  return root;
}

// burst(): colors are picked at random, wait delays it, and to (a moving Vector3) makes the pixels fly there.
export function createSparks(max = 320) {
  const root = new THREE.InstancedMesh(GEO.box, glow(0xffffff), max);
  root.name = 'sparks';
  root.frustumCulled = false;                                       // its own shape stays at 0,0,0, the pixels do not
  root.count = 0;
  const bits = [], spot = new THREE.Object3D(), pull = new THREE.Vector3();
  root.userData.burst = (x, y, z, { colors, n = 16, speed = 3, size = 0.06, life = 0.5, fall = 9, wait = 0, to = null }) => {
    const shades = colors.map((c) => new THREE.Color(c));
    for (let i = 0; i < n && bits.length < max; i++) {
      const a = Math.random() * Math.PI * 2, up = Math.random(), out = Math.sqrt(1 - up * up), v = speed * (0.4 + Math.random() * 0.6);
      bits.push({ at: new THREE.Vector3(x, y, z), v: new THREE.Vector3(Math.sin(a) * out * v, up * v, Math.cos(a) * out * v),
        color: shades[Math.floor(Math.random() * shades.length)], size, fall, wait, to, age: 0, life: life * (0.6 + Math.random() * 0.4) });
    }
  };
  animate(root, (dt) => {
    let kept = 0, shown = 0;
    for (const b of bits) {
      if (b.wait > 0) b.wait -= dt;
      else {
        b.age += dt;
        pull.copy(b.to || b.at).sub(b.at);
        if (b.age >= b.life || (b.to && pull.length() < 0.35)) continue;                // gone, or so close it would fill the view
        if (b.to && b.age > 0.2) b.v.lerp(pull.multiplyScalar(6), Math.min(1, dt * 12));
        else b.v.y -= b.fall * dt;
        b.at.addScaledVector(b.v, dt);
        if (b.at.y < 0.04) { b.at.y = 0.04; b.v.set(b.v.x * 0.6, Math.abs(b.v.y) * 0.35, b.v.z * 0.6); }     // a small bounce
        spot.position.copy(b.at);
        spot.scale.setScalar(b.age < b.life * 0.6 ? b.size : b.size * 0.5);             // shrinks in one step
        spot.updateMatrix();
        root.setMatrixAt(shown, spot.matrix);
        root.setColorAt(shown++, b.color);
      }
      bits[kept++] = b;
    }
    bits.length = kept;
    root.count = shown;
    if (shown) root.instanceMatrix.needsUpdate = root.instanceColor.needsUpdate = true;
  });
  return root;
}

export function createArcs(most = 8, parts = 7) {
  const root = new THREE.InstancedMesh(GEO.box, glow(0xffffff), most * parts);
  root.name = 'arcs';
  root.frustumCulled = false;
  root.count = 0;
  const spot = new THREE.Object3D(), a = new THREE.Vector3(), b = new THREE.Vector3();
  let pairs = [], left = 0, redraw = 0;
  root.userData.strike = (list, seconds = 0.45) => { pairs = list.slice(0, most); left = seconds; redraw = 0; };
  animate(root, (dt) => {
    if (left <= 0) return;
    if ((left -= dt) <= 0) { root.count = 0; return; }
    if ((redraw -= dt) > 0) return;
    redraw = 0.07;                                                  // each bolt jumps to a new zigzag
    let k = 0;
    for (const [from, to] of pairs) {
      a.copy(from);
      for (let i = 1; i <= parts; i++) {
        b.lerpVectors(from, to, i / parts);
        if (i < parts) { b.x += (Math.random() - 0.5) * 0.6; b.y += (Math.random() - 0.5) * 0.6; b.z += (Math.random() - 0.5) * 0.6; }
        spot.position.copy(a).add(b).multiplyScalar(0.5);
        spot.scale.set(0.05, 0.05, a.distanceTo(b));
        spot.lookAt(b);
        spot.updateMatrix();
        root.setMatrixAt(k, spot.matrix);
        root.setColorAt(k++, Math.random() < 0.35 ? C_WHITE : C_INFO);
        a.copy(b);
      }
    }
    root.count = k;
    if (k) root.instanceMatrix.needsUpdate = root.instanceColor.needsUpdate = true;
  });
  return root;
}

export function createStreaks(n = 80) {
  const root = new THREE.Group(), blue = glow(PALETTE.info, { fog: false }), pale = glow(0xffffff, { fog: false });
  root.name = 'streaks';
  root.visible = false;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, r = 1.2 + Math.random() * 1.6;
    const s = block(i % 5 ? blue : pale, 0.025, 0.8 + Math.random() * 1.4, 0.025, Math.sin(a) * r, 0, Math.cos(a) * r, false);
    s.userData.at = Math.random() * 8;
    root.add(s);
  }
  let left = 0;
  root.userData.rush = (seconds) => { left = seconds; };
  animate(root, (dt) => {
    root.visible = left > 0;
    if (left <= 0) return;
    left -= dt;
    for (const s of root.children) s.position.y = THREE.MathUtils.euclideanModulo(s.userData.at - left * 16, 8) - 4;
  });
  return root;
}

export function createShockRing(color) {
  const mat = glow(color, { transparent: true, opacity: 0, depthWrite: false, fog: false });
  const ring = mesh(MAZE_GEO.ring, mat, 0, 0.05, 0, false, false);
  ring.visible = false;
  let t = -1, reach = 5, time = 0.4;
  ring.userData.sweep = (radius, seconds = 0.4) => { reach = radius; time = seconds; t = 0; ring.visible = true; };
  animate(ring, (dt) => {
    if (t < 0) return;
    t += dt;
    const k = Math.min(1, t / time), r = 0.5 + (reach - 0.5) * k;
    ring.scale.set(r, 1, r);
    mat.opacity = k < 1 ? [1, 0.7, 0.4][Math.floor(k * 3)] : 0;       // fades in steps
    if (k >= 1) { t = -1; ring.visible = false; }
  });
  return ring;
}

export function createAlertMark() {
  const s = new THREE.Sprite(MAZE_MAT.mark);
  s.scale.set(0.35, 0.77, 1);
  s.visible = false;
  return s;
}
export function createFlare(x, y, z, size) {
  const s = star(MAZE_MAT.flare, x, y, z, size);
  let left = 0;
  s.userData.flash = () => { left = 0.4; };
  animate(s, (dt) => { s.visible = left > 0; left -= dt; });
  return s;
}
// A pixel star that always faces you, hidden until it flashes: the end of a gun, or glowing eyes.
function star(mat, x, y, z, size) {
  const s = new THREE.Sprite(mat);
  s.position.set(x, y, z);
  s.scale.setScalar(size);
  s.visible = false;
  return s;
}
const FLASH = 0.15;                                                 // seconds a shot shows

export function createHole() {
  const root = new THREE.Group();
  root.name = 'hole';
  root.add(mesh(MAZE_GEO.holeRim, MAT.stone, 0, 0.02, 0, false, true));
  const pit = mesh(MAZE_GEO.disc, MAZE_MAT.pit, 0, 0.015, 0, false, false);
  pit.scale.set(1.2, 1, 1.2);
  root.add(pit);
  const edge = mesh(MAZE_GEO.ring, MAT.info, 0, 0.03, 0, false, false);
  edge.scale.set(1.25, 1, 1.25);
  edge.visible = false;
  root.add(edge);
  const lidA = mesh(MAZE_GEO.lidA, MAZE_MAT.lid, 0, 0.06, 0, false, true);
  const lidB = mesh(MAZE_GEO.lidB, MAZE_MAT.lid, 0, 0.06, 0, false, true);
  const lock = block(MAT.ledDanger, 0.2, 0.05, 0.2, 0, 0.08, 0, false);
  root.add(lidA, lidB, lock);
  const beamMat = new THREE.MeshBasicMaterial({
    color: PALETTE.info, map: TEX.beam, transparent: true, opacity: 0.5,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const beam = mesh(GEO.beam, beamMat, 0, 0, 0, false, false);
  beam.scale.set(2.2, 0.6, 2.2);
  beam.visible = false;
  root.add(beam);
  const light = lamp(PALETTE.info, 0, 5);
  light.position.set(0, 1.2, 0);
  root.add(light);

  let open = false, slide = 0;
  root.userData.radius = 1.2;
  root.userData.setOpen = (v) => {
    open = !!v;
    lock.visible = !open;
    edge.visible = beam.visible = open;
    setLamp(light, PALETTE.info, open ? 3 : 0);
  };
  animate(root, (dt) => {
    slide = ease(slide, open ? 1.35 : 0, dt, 5);
    lidA.position.z = -slide;
    lidB.position.z = slide;
  });
  return root;
}

export function createBelt(len = 8, width = 2) {
  const root = new THREE.Group();
  root.name = 'belt';
  const tex = pixelTexture(MAZE_TEX.chevron, true);
  tex.repeat.set(width, len);                                       // one arrow per metre
  const surface = mesh(new THREE.PlaneGeometry(width, len).rotateX(-Math.PI / 2), glow(0xffffff, { map: tex }), 0, 0.04, 0, false, false);
  root.add(surface);
  for (const side of [-1, 1]) root.add(block(MAT.stoneFar, 0.12, 0.1, len, side * (width / 2 + 0.06), 0.05, 0));
  let speed = 3, offset = 0;
  root.userData.speed = speed;
  root.userData.setSpeed = (v) => { speed = v; root.userData.speed = v; };
  animate(root, (dt) => {
    offset = (offset + speed * dt) % 1;
    tex.offset.y = Math.floor(offset * 16) / 16;                    // whole pixels only
  });
  return root;
}

export function createFirewall(len = 6) {
  const root = new THREE.Group();
  root.name = 'firewall';
  root.add(mesh(wallGeometry(len, 0.12, 0.4), MAT.door));
  const vents = block(MAT.ledDanger, len - 0.1, 0.03, 0.12, 0, 0.13, 0, false);
  root.add(vents);
  const geo = new THREE.PlaneGeometry(len, 2).translate(0, 1.12, 0);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len);      // 1 m of flame per picture
  const flames = mesh(geo, MAZE_MAT.flame, 0, 0, 0, false, false);
  root.add(flames);
  const light = lamp(PALETTE.danger, 0, 5);
  light.position.set(0, 1, 0);
  root.add(light);
  let on = false, warn = false;
  const show = () => {
    flames.visible = on || warn;
    flames.scale.y = on ? 1 : 0.3;
    flames.position.y = on ? 0 : 0.8;                               // short sputter just above the vents
    setLamp(light, PALETTE.danger, on ? 4 : warn ? 1 : 0);
  };
  root.userData.setOn = (v) => { on = !!v; show(); };
  root.userData.setWarn = (v) => { warn = !!v; show(); };           // optional: a short sputter before it turns on
  show();
  return root;
}

export function createPowerBox() {
  const root = new THREE.Group();
  root.name = 'powerBox';
  root.add(mesh(wallGeometry(0.8, 1.6, 0.5), MAT.door));
  const boltMat = glow(PALETTE.lantern, { map: MAZE_TEX.bolt });
  const panel = mesh(new THREE.PlaneGeometry(0.5, 0.5), boltMat, 0, 1.15, 0.252, false);
  root.add(panel);
  const bars = [0, 1, 2, 3].map((i) => {
    const b = block(MAT.info, 0.12, 0.08, 0.02, -0.21 + i * 0.14, 0.72, 0.255, false);
    root.add(b);
    return b;
  });
  const ring = createShockRing(PALETTE.info);
  root.add(ring);
  root.userData.setCharge = (c) => {
    c = clamp01(c);
    bars.forEach((b, i) => { b.material = c >= (i + 1) / 4 ? MAT.info : MAT.stoneFar; });
    boltMat.color.set(PALETTE.lantern).multiplyScalar(c >= 1 ? 1 : 0.3);
  };
  root.userData.zap = (radius = 5) => ring.userData.sweep(radius);
  root.userData.setCharge(1);
  return root;
}

export function createCage() {
  const root = new THREE.Group();
  root.name = 'cage';
  root.add(mesh(MAZE_GEO.cageBase, MAT.stoneFar, 0, 0.06, 0));
  const lock = block(MAT.ledDanger, 0.16, 0.08, 0.03, 0, 0.07, 0.88, false);
  root.add(lock);
  const bars = new THREE.Group();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    bars.add(block(MAT.stoneMid, 0.05, 1.7, 0.05, Math.sin(a) * 0.8, 0.97, Math.cos(a) * 0.8));
  }
  bars.add(mesh(MAZE_GEO.cageTop, MAT.stoneMid, 0, 1.97, 0));
  bars.add(block(MAT.stoneMid, 0.06, 0.25, 0.06, 0, 2.2, 0));       // hook
  root.add(bars);
  let open = false;
  root.userData.innerRadius = 0.75;
  root.userData.setOpen = (v) => { open = !!v; lock.material = open ? MAT.info : MAT.ledDanger; };
  animate(root, (dt) => {
    bars.position.y = ease(bars.position.y, open ? 2.4 : 0, dt, 3);  // the bars lift up and away
  });
  return root;
}

export function createScreen(w = 2) {
  const root = new THREE.Group();
  root.name = 'screen';
  const n = Math.max(2, Math.round(w / 0.5)), angle = 0.35, p = w / n / Math.cos(angle);
  for (let i = 0; i < n; i++) {
    const panel = new THREE.Group();
    panel.position.x = -w / 2 + (i + 0.5) * (w / n);
    panel.rotation.y = i % 2 ? angle : -angle;
    panel.add(block(SMAT.white, p - 0.04, 1.8, 0.03, 0, 1.05, 0));
    panel.add(block(MAT.stoneFar, p, 0.08, 0.05, 0, 0.12, 0));
    panel.add(block(MAT.stoneFar, p, 0.08, 0.05, 0, 1.98, 0));
    panel.add(block(MAT.stoneFar, 0.05, 2, 0.05, p / 2 - 0.02, 1, 0));
    root.add(panel);
  }
  root.userData.size = { w, h: 2, d: p * Math.sin(angle) + 0.05 };   // footprint for collisions and sight
  return root;
}

// ---------------------------------------------------------------- enemies and traps

// The models in models/ were made with Tripo. All but the head of the school have bones (no ready-made animations), and the
// code turns those bones: see joint() and the pose functions below.
// They load before the game starts. Each keeps its own colours, but gets big pixels and the stepped light.
// Each model loads on its own. If one fails (missing file, no internet, broken file), it becomes null, a warning goes
// to the browser console, and that piece uses its old block shape instead, so the game still starts.
let GLTFLoaderClass, cloneModel;
const loadModel = async (file) => {
  try {
    cloneModel = (await import('three/addons/utils/SkeletonUtils.js')).clone;
    GLTFLoaderClass = (await import('three/addons/loaders/GLTFLoader.js')).GLTFLoader;
    const gltf = await Promise.race([
      new GLTFLoaderClass().loadAsync(new URL(`../models/${file}.glb`, import.meta.url).href),
      new Promise((_, fail) => setTimeout(() => fail(new Error('took longer than 10 s')), 10000)),
    ]);
    let src = null;
    gltf.scene.traverse((o) => { if (o.isMesh && !src) src = o; });
    if (!src) throw new Error('no mesh inside');
    const map = src.material && src.material.map;
    if (map) {
      map.magFilter = map.minFilter = THREE.NearestFilter;
      map.generateMipmaps = false;
    }
    src.material = flat(0xffffff, map || null, { side: THREE.DoubleSide });
    src.castShadow = src.receiveShadow = true;
    return gltf.scene;
  } catch (e) {
    console.warn(`Leak: model "${file}" did not load (${e && e.message ? e.message : e}). Using the block shape instead.`);
    return null;
  }
};
const [HAMSTER, CAT, LIZARD, GUNNER, FLY, IDS_MAN, HEAD, CHEESE_GUN, GORILLA] = await Promise.all(
  ['hamster', 'guard-cat', 'captcha-lizard', 'gunner', 'fly', 'ids-man', 'head', 'cheese-gun', 'gorilla'].map(loadModel));

// A model in a group scaled to size. Add eyes and lights to it in the model's own units.
function modelRig(model, size) {
  const rig = new THREE.Group();
  rig.scale.setScalar(size);
  rig.add(cloneModel(model));                                        // shares the shape and picture, has its own bones
  return rig;
}

// Fix parts (a lantern, eyes) to a bone, so they move with it. Their positions are in the model's own units.
function hold(rig, bone, ...parts) {
  const b = rig.getObjectByName(bone);
  rig.add(...parts);
  rig.updateWorldMatrix(true, true);
  for (const part of parts) b.attach(part);
}

// Returns turn(angle): turns one bone from its resting pose, around the model's own side (x), up (y) or front (z) line.
// Around x, a plus angle swings a hanging arm or leg backward, a minus angle swings it forward.
const AXES = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
function joint(rig, bone, axis = 'x') {
  const b = rig.getObjectByName(bone), rest = b.quaternion.clone(), q = new THREE.Quaternion();
  rig.updateWorldMatrix(true, true);
  const toParent = b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(rig.getWorldQuaternion(q));
  const line = AXES[axis].clone().applyQuaternion(toParent);
  return (angle) => b.quaternion.setFromAxisAngle(line, angle).multiply(rest);
}

// Walking on two legs: the arms swing against the legs, and the knee bends while its leg comes forward.
function twoLegs(rig, stride, swing) {
  const [thighL, thighR, shinL, shinR, armL, armR] = ['thighL', 'thighR', 'shinL', 'shinR', 'armL', 'armR'].map((n) => joint(rig, n));
  return (step, amount) => {
    const a = step * amount;
    thighL(a * stride); thighR(-a * stride);
    shinL(Math.max(0, a) * stride * 0.8); shinR(Math.max(0, -a) * stride * 0.8);
    armL(-a * swing); armR(a * swing);
  };
}

// Walking on four legs: opposite corners move together, and the body and head sway a little.
function fourLegs(rig, stride) {
  const [thighL, thighR, armL, armR] = ['thighL', 'thighR', 'armL', 'armR'].map((n) => joint(rig, n));
  const spine = joint(rig, 'spine', 'y'), head = joint(rig, 'head', 'y');
  return (step, amount) => {
    const a = step * amount;
    thighL(a * stride); armR(a * stride);
    thighR(-a * stride); armL(-a * stride);
    spine(a * 0.08); head(-a * 0.16);
  };
}

export function createCaptchaBot() {
  if (!LIZARD) return blockCaptchaBot();
  const root = new THREE.Group();
  root.name = 'captchaBot';
  const fall = new THREE.Group(), rig = new THREE.Group(), size = 2.2;
  const body = modelRig(LIZARD, size);
  const eyes = [-1, 1].map((side) => block(MAT.danger, 0.02, 0.02, 0.05, side * 0.05, 0.436, 0.36, false));
  hold(body, 'head', ...eyes);
  rig.add(body);
  fall.add(rig);
  root.add(fall);
  const walk = walker(root, rig, 0.05, 0.03, fourLegs(body, 0.45));
  let down = false;
  root.userData.setDown = (v) => {
    down = !!v;
    for (const e of eyes) e.material = down ? MAT.stoneFar : MAT.danger;
  };
  animate(root, (dt) => {
    walk(dt);
    fall.rotation.z = ease(fall.rotation.z, down ? Math.PI : 0, dt, 8);
    fall.position.y = ease(fall.position.y, down ? 0.47 * size : 0, dt, 8);
  });
  return shootable(root, 1.0);
}

export function createIdsEye() {
  if (!IDS_MAN) return blockIdsEye();
  const root = new THREE.Group();
  root.name = 'idsEye';
  const rig = modelRig(IDS_MAN, 1.8);
  const eyeMat = glow(PALETTE.lantern);
  for (const side of [-1, 1]) rig.add(block(eyeMat, 0.024, 0.014, 0.012, side * 0.029, 0.913, 0.073, false));
  root.add(rig);
  const arm = joint(rig, 'armR'), armL = joint(rig, 'armL');
  let alert = 0, raised = 0;
  root.userData.setAlert = (t) => { alert = clamp01(t); eyeMat.color.set(PALETTE.lantern).lerp(C_DANGER, alert); };
  animate(root, (dt, t) => {
    raised = ease(raised, alert, dt, 8);
    const breath = Math.sin(t * 1.6) * 0.03;
    arm(breath - raised * 1.45);                                    // he points at you when he sees you
    armL(breath);
  });
  return shootable(root, 1.3);
}

export function createFly() {
  if (!FLY) return blockAntivirusBug();
  const root = new THREE.Group();
  root.name = 'fly';
  const rig = new THREE.Group(), size = 1.2;
  const body = modelRig(FLY, size);
  rig.add(body);
  const fall = new THREE.Group();
  fall.add(rig);
  root.add(fall);
  const sparks = [block(MAT.ledInfo, 0.08, 0.08, 0.08, 0.2, 0.9, 0, false), block(MAT.ledInfo, 0.08, 0.08, 0.08, -0.16, 1, 0.2, false)];
  sparks.forEach((s) => { s.visible = false; root.add(s); });
  // Six legs in two sets of three that take turns, and two wings on each side. side: 1 = +x, -1 = -x.
  const legs = [['tripo0_Left_Limb_0', 'tripo0_Left_Limb_1', 1, 0], ['tripo1_Right_Limb_0', 'tripo1_Right_Limb_1', 1, 1],
    ['tripo1_Left_Limb_0', 'tripo1_Left_Limb_1', 1, 0], ['tripo0_Right_Limb_0', 'tripo0_Right_Limb_1', -1, 1],
    ['tripo2_Right_Limb_0', 'tripo2_Right_Limb_1', -1, 0], ['bone_27', 'bone_28', -1, 1]]
    .map(([hip, knee, side, set]) => ({ side, set, swing: joint(body, hip, 'y'), lift: joint(body, knee, 'z') }));
  const wings = [['bone_1', 1], ['bone_4', 1], ['bone_32', -1], ['tripoSpine_0', -1]]
    .map(([bone, side]) => ({ side, flap: joint(body, bone, 'z') }));
  let stunned = false, time = Math.random() * 10;                   // a random start, so the swarm is not in step
  root.userData.setStunned = (v) => { stunned = !!v; };
  const walk = walker(root, rig, 0.04, 0.04, (step, amount) => {
    for (const l of legs) {
      const p = time * 16 + l.set * Math.PI;
      l.swing(-l.side * Math.cos(p) * 0.35 * amount);
      l.lift(l.side * Math.max(0, -Math.sin(p)) * 0.3 * amount);
    }
  });
  animate(root, (dt, t) => {
    time += dt;
    walk(dt);
    const flap = stunned ? 0 : Math.sin(time * 45) * 0.35;
    for (const w of wings) w.flap(w.side * flap);
    fall.rotation.z = ease(fall.rotation.z, stunned ? Math.PI : 0, dt, 12);         // stunned: flat on its back
    fall.position.y = ease(fall.position.y, stunned ? 0.6 * size : 0, dt, 12);
    const blink = Math.floor(t * 8) % 2 === 0;
    sparks[0].visible = stunned && blink;
    sparks[1].visible = stunned && !blink;
  });
  return shootable(root, 0.8);
}

export function createTurret() {
  if (!GUNNER) return blockTurret();
  const root = new THREE.Group();
  root.name = 'turret';
  const size = 1.8, eyeX = 0.05 * size, eyeY = 0.796 * size, eyeZ = 0.117 * size;
  const body = modelRig(GUNNER, size);
  root.add(body);
  const eyeMat = glow(PALETTE.danger);
  root.add(block(eyeMat, 0.05, 0.05, 0.03, eyeX, eyeY, eyeZ, false));
  const laserMat = glow(PALETTE.danger, { transparent: true, opacity: 0, depthWrite: false, fog: false });
  const laser = block(laserMat, 0.025, 0.025, 1, eyeX, eyeY, eyeZ, false);
  laser.visible = false;
  root.add(laser);
  const arms = [joint(body, 'armL'), joint(body, 'armR')];
  const flashes = [-1, 1].map((side) => star(MAZE_MAT.muzzle, side * 0.245, 0.17, 0.07, 0.36));
  hold(body, 'handR', flashes[0]);
  hold(body, 'handL', flashes[1]);
  // See-through in name only: your own shots ignore such parts, so the streaks are no target.
  const streakMat = glow(0xffffff, { transparent: true, depthWrite: false });
  const streaks = [-1, 1].map((side) => block(streakMat, 0.03, 0.03, 1, side * 0.2, 1.05, 0, false));
  streaks.forEach((s) => { s.visible = false; root.add(s); });
  let charge = 0, flashT = 0, aim = 0, reach = 0;
  // Laser from his eye, straight ahead (+z), this many metres long. 0 hides it.
  root.userData.setLaser = (length) => {
    laser.visible = length > 0;
    if (length > 0) { laser.scale.z = length; laser.position.z = eyeZ + length / 2; }
  };
  root.userData.setCharge = (t) => { charge = clamp01(t); };      // 0..1 while he watches you: the laser blinks faster
  root.userData.fire = (length = 0) => { flashT = FLASH; reach = length; };
  animate(root, (dt, t) => {
    const rate = 2 + charge * 12;
    laserMat.opacity = charge >= 1 ? 1 : (Math.floor(t * rate) % 2 ? 0.25 : 0.4 + charge * 0.6);
    eyeMat.color.set(PALETTE.danger).lerp(C_WHITE, charge * 0.6);
    flashT -= dt;
    for (const b of flashes) b.visible = flashT > 0;
    for (const s of streaks) {                                      // from the guns to you while the flash shows
      s.visible = flashT > 0 && reach > 1;
      s.scale.z = reach * 0.4;
      s.position.z = 0.6 + reach * 0.2 + Math.max(0, reach * 0.6 - 0.6) * (1 - flashT / FLASH);
    }
    aim = ease(aim, charge > 0 || flashT > 0 ? 1 : 0, dt, 8);
    for (const turn of arms) turn(-aim * 1.35 - Math.max(0, flashT) * 2);       // guns up while he watches you, with a kick
  });
  return shootable(root, 1.2);
}

export function createMouseTrap(n = 1) {
  const root = new THREE.Group();
  root.name = 'mouseTrap';
  root.add(block(MAT.stoneMid, 1, 0.08, 0.6, 0, 0.04, 0));
  root.add(block(MAT.stoneFar, 0.3, 0.03, 0.2, 0, 0.095, 0.05));     // trigger plate
  const bar = new THREE.Group();
  bar.position.set(0, 0.1, 0);
  bar.add(block(MAT.stoneFar, 0.03, 0.03, 0.26, -0.4, 0, -0.13), block(MAT.stoneFar, 0.03, 0.03, 0.26, 0.4, 0, -0.13),
    block(MAT.stoneFar, 0.83, 0.03, 0.03, 0, 0, -0.26));
  root.add(bar);
  const gear = createGear(n);
  gear.userData.setFake(true);
  root.add(gear);
  root.userData.gear = gear;
  let snapped = false;
  root.userData.snap = () => { snapped = true; gear.visible = false; };
  root.userData.reset = () => { snapped = false; gear.visible = true; };
  animate(root, (dt) => { bar.rotation.x = ease(bar.rotation.x, snapped ? Math.PI : 0, dt, 25); });
  return root;
}

// A small clock on a dark plate, w wide. It faces +z.
function createCountdown(w) {
  const canvas = drawCanvas(16, 8, () => {}), map = pixelTexture(canvas), plate = new THREE.Group();
  plate.add(block(MAT.stoneFar, w, w * 0.54, w * 0.07, 0, 0, 0));
  plate.add(mesh(new THREE.PlaneGeometry(w * 0.9, w * 0.45), glow(0xffffff, { map }), 0, 0, w * 0.04, false));
  let shown = null;
  const setTime = (seconds) => {
    const s = Math.max(0, Math.ceil(seconds));
    const text = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    if (text === shown) return;                                     // only redraw when the number changes
    shown = text;
    const g = canvas.getContext('2d');
    g.fillStyle = H_BG; g.fillRect(0, 0, 16, 8);
    drawText(g, text, Math.floor((16 - textWidth(text)) / 2), 1, s <= 10 ? H_DANGER : H_LANTERN);
    map.needsUpdate = true;
  };
  return { plate, setTime };
}

// The last boss: a gorilla in a police uniform, 2.4 tall. While it waits it beats its chest now and then.
export function createWatchdog() {
  if (!GORILLA) return blockWatchdog();
  const root = new THREE.Group();
  root.name = 'watchdog';
  const rig = new THREE.Group(), size = 2.4, body = modelRig(GORILLA, size);
  rig.add(body);
  root.add(rig);
  const { plate, setTime } = createCountdown(0.17);                  // the 60 seconds, on its chest
  plate.position.set(0, 0.64, 0.135);
  hold(body, 'Spine2', plate);
  root.userData.setTime = setTime;
  root.userData.eyes = [2.14, 0.5];                                  // height, and how far in front
  setTime(60);
  const light = lamp(PALETTE.danger, 3, 6);
  light.position.set(0, 1.6, 1.3);
  rig.add(light);
  const sparks = [block(MAT.ledInfo, 0.1, 0.1, 0.1, 0.3, 2.5, 0.1, false), block(MAT.ledInfo, 0.1, 0.1, 0.1, -0.25, 2.6, -0.1, false)];
  sparks.forEach((s) => { s.visible = false; rig.add(s); });
  let distracted = false, stunned = false, bent = 0, beat = 0, still = 0;
  const before = new THREE.Vector3();
  root.userData.setDistracted = (v) => { distracted = !!v; };       // bends down to the bowl
  root.userData.setStunned = (v) => { stunned = !!v; };             // shot 5 times: it hangs its head. It cannot die
  const legs = twoLegs(body, 0.6, 0.7), spine = joint(body, 'spine'), head = joint(body, 'head');
  const walk = walker(root, rig, 0.1, 0.05, legs);
  const fists = [['armL', 'foreL', 1], ['armR', 'foreR', -1]].map(([arm, fore, side]) => ({ up: joint(body, arm), bend: joint(body, fore, 'y'), side }));
  animate(root, (dt, t) => {
    walk(dt);
    still = before.distanceTo(root.position) > 0.001 || distracted || stunned ? 0 : still + dt;
    before.copy(root.position);
    beat = ease(beat, still > 1 && t % 6 < 1.6 ? 1 : 0, dt, 10);     // standing: 1.6 seconds of chest beating, every 6
    if (beat > 0.02) {
      fists.forEach(({ up, side, bend }) => {
        const hit = Math.max(0, Math.sin(t * 16 + (side > 0 ? 0 : Math.PI)));
        up(-beat * (1.2 + hit * 0.1));
        bend(-side * beat * (1.6 + hit * 0.5));
      });
    } else fists.forEach(({ bend }) => bend(0));
    bent = ease(bent, distracted ? 1 : stunned ? 0.45 : 0, dt, 6);
    spine(0.12 + bent * 0.7);
    head(bent * 0.5 + (distracted ? Math.sin(t * 10) * 0.12 : 0));
    const blink = Math.floor(t * 8) % 2 === 0;
    sparks[0].visible = stunned && blink;
    sparks[1].visible = stunned && !blink;
  });
  return shootable(root, 1.5, true);
}

// The old block shape, only used if the gorilla model does not load.
function blockWatchdog() {
  const root = new THREE.Group();
  root.name = 'watchdog';
  const rig = new THREE.Group();
  for (const [x, z] of [[-0.3, -0.45], [0.3, -0.45], [-0.3, 0.45], [0.3, 0.45]]) rig.add(block(MAT.stoneFar, 0.22, 0.55, 0.22, x, 0.275, z));
  rig.add(block(MAZE_MAT.redMetal, 0.9, 0.7, 1.3, 0, 0.9, 0));        // body
  const tail = block(MAZE_MAT.redMetal, 0.12, 0.12, 0.45, 0, 1.15, -0.8);
  tail.rotation.x = 0.6;
  rig.add(tail);
  const head = new THREE.Group();
  head.position.set(0, 1.35, 0.7);
  head.add(block(MAZE_MAT.redMetal, 0.7, 0.55, 0.55, 0, 0, 0));
  head.add(block(MAT.stoneFar, 0.5, 0.2, 0.3, 0, -0.18, 0.38));       // snout
  head.add(block(MAZE_MAT.pupil, 0.42, 0.06, 0.02, 0, -0.2, 0.535, false));   // mouth
  for (let i = 0; i < 4; i++) {                                     // teeth
    const tooth = block(MAZE_MAT.white, 0.05, 0.06, 0.02, -0.15 + i * 0.1, -0.15, 0.54, false);
    head.add(tooth);
  }
  const eyes = [-1, 1].map((side) => {
    const e = block(MAT.lantern, 0.16, 0.06, 0.02, side * 0.18, 0.1, 0.28, false);
    e.rotation.z = side * -0.35;                                    // angry slant
    head.add(e);
    return e;
  });
  for (const side of [-1, 1]) {
    const ear = mesh(MAZE_GEO.ear, MAT.stoneFar, side * 0.24, 0.44, -0.05);
    ear.rotation.z = side * -0.25;
    head.add(ear);
  }
  rig.add(head);
  const { plate, setTime } = createCountdown(0.56);
  plate.position.set(0, 0.82, 0.66);
  rig.add(plate);
  const light = lamp(PALETTE.danger, 3, 6);
  light.position.set(0, 1.6, 1.3);
  rig.add(light);
  root.add(rig);

  let distracted = false;
  root.userData.setTime = setTime;
  root.userData.setDistracted = (v) => {                            // head down at the bowl, eyes dim
    distracted = !!v;
    for (const e of eyes) e.material = distracted || stunned ? MAT.stoneMid : MAT.lantern;
  };
  // Stunned by gunfire: eyes dark, head down, blue sparks over the head. It cannot die.
  let stunned = false;
  const sparks = [block(MAT.ledInfo, 0.1, 0.1, 0.1, 0.25, 1.95, 0.7, false), block(MAT.ledInfo, 0.1, 0.1, 0.1, -0.2, 2.05, 0.5, false)];
  sparks.forEach((s) => { s.visible = false; rig.add(s); });
  root.userData.setStunned = (v) => {
    stunned = !!v;
    root.userData.setDistracted(distracted);
  };
  root.userData.setTime(60);
  const walk = walker(root, rig, 0.08, 0.03);
  animate(root, (dt, t) => {
    walk(dt);
    head.rotation.x = ease(head.rotation.x, distracted || stunned ? 0.55 : 0, dt, 6);
    tail.rotation.y = distracted ? Math.sin(t * 12) * 0.5 : 0;
    const blink = Math.floor(t * 8) % 2 === 0;
    sparks[0].visible = stunned && blink;
    sparks[1].visible = stunned && !blink;
  });
  return shootable(root, 1.5, true);
}

export function createBowl() {
  const root = new THREE.Group();
  root.name = 'bowl';
  root.add(mesh(MAZE_GEO.bowl, MAT.hood, 0, 0.08, 0));
  const food = mesh(MAZE_GEO.disc, MAZE_MAT.food, 0, 0.165, 0, false, false);
  food.scale.set(0.27, 1, 0.27);
  root.add(food);
  const hint = mesh(MAZE_GEO.ring, MAZE_MAT.hint, 0, 0.02, 0, false, false);
  hint.scale.set(0.6, 1, 0.6);
  root.add(hint);
  root.userData.setUsed = (v) => { food.visible = hint.visible = !v; };
  return root;
}

// ---------------------------------------------------------------- the school

// Each draws inside w x d (and about h high), because the game collides with exactly that box.
const PROPS = {
  bush: (g, { w, h, d }) => {
    const n = Math.max(1, Math.round(d));
    for (let i = 0; i < n; i++) {
      const tall = h * (0.8 + ((i * 7) % 3) * 0.1);
      g.add(block(i % 2 ? SMAT.leaf : SMAT.leafLight, w * (i % 2 ? 1 : 0.85), tall, d / n, 0, tall / 2, -d / 2 + (i + 0.5) * (d / n)));
    }
  },
  tree: (g, { w, d }) => {
    g.add(block(SMAT.trunk, w * 0.6, 2, d * 0.6, 0, 1, 0), block(SMAT.cream, w, 0.2, d, 0, 0.1, 0));
    g.add(block(SMAT.leaf, 2, 0.8, 2, 0, 2.4, 0), block(SMAT.leafLight, 1.2, 0.6, 1.2, 0, 3.1, 0));
  },
  booth: (g, { w, h, d }) => {
    g.add(block(SMAT.blue, w, 1, d, 0, 0.5, 0), block(SMAT.cream, w - 0.2, h - 1.2, d - 0.2, 0, 1.4, 0), block(SMAT.trunk, w + 0.2, 0.2, d + 0.2, 0, h - 0.1, 0));
    g.add(block(MAT.lantern, 0.8, 0.4, 0.03, 0, 1.4, -d / 2 + 0.08, false), block(MAT.lantern, 0.03, 0.4, 0.8, -w / 2 + 0.08, 1.4, 0, false));   // lit windows
  },
  cabinet: (g, { w, h, d }) => {
    g.add(block(SMAT.steel, w, h, d, 0, h / 2, 0));
    const wide = w > d, n = Math.max(1, Math.round(Math.max(w, d)));
    for (let i = 0; i < n; i++) {                                     // door handles on both long sides
      const s = -Math.max(w, d) / 2 + (i + 0.5) * (Math.max(w, d) / n);
      for (const side of [-1, 1]) g.add(block(MAT.stone, 0.06, 0.2, 0.06, wide ? s : side * w / 2, 1.1, wide ? side * d / 2 : s, false));
    }
  },
  flagpole: (g, { w, h, d }) => {
    g.add(block(MAT.stone, w, 0.3, d, 0, 0.15, 0), block(MAT.stoneMid, 0.8, 0.3, 0.8, 0, 0.45, 0), block(MAT.stone, 0.1, h, 0.1, 0, h / 2, 0));
    [MAZE_MAT.redMetal, MAZE_MAT.paper, MAT.hood, MAT.hood, MAZE_MAT.paper, MAZE_MAT.redMetal]          // red, white, blue, white, red
      .forEach((m, i) => g.add(block(m, 1.8, 0.2, 0.04, 0.95, h - 0.2 - i * 0.2, 0)));
  },
  rack: (g, { w, h, d }) => {
    g.add(block(MAT.cloth, w, h, d, 0, h / 2, 0));
    const wide = w > d, long = Math.max(w, d), n = Math.round(long / 0.5);
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) for (const side of [-1, 1]) {      // server lights on both long sides
      const s = -long / 2 + (i + 0.5) * (long / n);
      g.add(block((i + j) % 4 ? MAT.ledInfo : MAT.lantern, wide ? 0.2 : 0.03, 0.04, wide ? 0.03 : 0.2, wide ? s : side * w / 2, 0.5 + j * 0.35, wide ? side * d / 2 : s, false));
    }
  },
  podium: (g, { w, h, d }) => {
    g.add(block(MAT.stoneMid, w, 0.2, d, 0, 0.1, 0), block(MAT.stoneFar, 0.6, h, 0.4, 0, h / 2, 0), block(MAT.lantern, 0.06, 0.16, 0.06, 0, h + 0.08, 0, false));
  },
  speaker: (g, { w, h, d }) => {
    g.add(block(MAT.stoneFar, w, h, d, 0, h / 2, 0), block(MAT.cloth, w * 0.7, w * 0.7, 0.04, 0, h * 0.7, d / 2, false), block(MAT.cloth, w * 0.5, w * 0.5, 0.04, 0, h * 0.3, d / 2, false));
  },
  post: (g, { w, h, d }) => { g.add(block(SMAT.white, w, h, d, 0, h / 2, 0), block(SMAT.blue, w + 0.06, 0.6, d + 0.06, 0, 0.3, 0)); },
  desk: (g, { w, h, d }) => {
    g.add(block(SMAT.woodLight, w, 0.06, d, 0, h - 0.03, 0));
    for (const x of [-1, 1]) g.add(block(SMAT.steel, 0.06, h - 0.06, d - 0.1, x * (w / 2 - 0.06), (h - 0.06) / 2, 0));
    g.add(block(MAZE_MAT.paper, 0.2, 0.02, 0.28, 0.2, h + 0.01, 0, false, true));
  },
  computer: (g, o) => {
    PROPS.desk(g, o);
    g.add(block(MAT.cloth, 0.6, 0.4, 0.06, -0.15, o.h + 0.28, -0.12), block(MAT.hood, 0.5, 0.3, 0.02, -0.15, o.h + 0.28, -0.08, false));
  },
  table: (g, { w, h, d }) => {
    g.add(block(SMAT.woodLight, w, 0.08, d * 0.5, 0, h - 0.04, 0), block(SMAT.steel, 0.3, h - 0.08, 0.3, 0, (h - 0.08) / 2, 0));
    for (const z of [-1, 1]) g.add(block(SMAT.wood, w, 0.4, 0.3, 0, 0.2, z * (d / 2 - 0.15)));
  },
  goal: (g, { w, h, d }) => {
    for (const z of [-1, 1]) g.add(block(MAZE_MAT.paper, 0.1, h, 0.1, 0, h / 2, z * (d / 2 - 0.05)), block(MAT.stoneFar, w, 0.06, 0.06, 0, 0.03, z * (d / 2 - 0.05)));
    g.add(block(MAZE_MAT.paper, 0.1, 0.1, d, 0, h - 0.05, 0));
  },
};
export function createProp(o) {
  if (!o.kind) return createSchoolWall(o);
  if (o.kind === 'bus') return createPiece('bus');
  const root = new THREE.Group();
  root.name = o.kind;
  PROPS[o.kind](root, o);
  if (o.kind === 'desk' || o.kind === 'computer') {                   // a chair pushed under it
    const chair = createPiece('chair');
    chair.position.z = 0.36;
    root.add(chair);
  }
  return root;
}

const groundTex = {};                                  // one drawn picture per kind, repeated every 2 x 2 m
const GROUND = {
  grass: [0.006, () => speckle('#3d5733', ['#466339', '#37502e', '#4d6c3f'], 130)],
  road: [0.006, () => speckle('#33343a', ['#3a3b42', '#2d2e33'], 70)],
  path: [0.012, () => stoneCanvas(32, 16, 14, 18, ['#8d8676', '#857e6f', '#958e7d'], '#57524a')],
  tile: [0.012, () => drawCanvas(32, 32, (g) => {                      // school corridor: two colours of tile
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      g.fillStyle = (x + y) % 2 ? '#a39b88' : '#74808c'; g.fillRect(x * 8, y * 8, 8, 8);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x * 8 + 7, y * 8, 1, 8); g.fillRect(x * 8, y * 8 + 7, 8, 1);
    }
  })],
  wood: [0.012, () => drawCanvas(32, 32, (g) => {                      // classroom floor boards
    const tones = ['#80592f', '#8a6136', '#76522b', '#906840'];
    for (let y = 0; y < 8; y++) {
      g.fillStyle = tones[(y * 5) % 4]; g.fillRect(0, y * 4, 32, 4);
      g.fillStyle = '#4b331b'; g.fillRect(0, y * 4 + 3, 32, 1); g.fillRect((y * 13) % 32, y * 4, 1, 4);
    }
  })],
  field: [0.012, () => speckle('#446a3a', ['#4b7440', '#3e6135'], 90)],
};
function speckle(base, spots, n) {
  return drawCanvas(32, 32, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, 32, 32);
    for (let i = 0; i < n; i++) { g.fillStyle = spots[i % spots.length]; g.fillRect(Math.floor(rand() * 32), Math.floor(rand() * 32), 1 + (i % 2), 1); }
  });
}
export function createGround({ kind, w, d }) {
  const root = new THREE.Group();
  root.name = kind;
  const [y, draw] = GROUND[kind];
  const tex = pixelTexture(groundTex[kind] || (groundTex[kind] = draw()), true);
  tex.repeat.set(w / 2, d / 2);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), flat(0xffffff, tex));
  top.position.y = y;
  top.receiveShadow = true;
  root.add(top);
  const line = (sw, sd, x, z) => root.add(block(SMAT.white, sw, 0.01, sd, x, 0.02, z, false, true));
  if (kind === 'road') for (let x = -w / 2 + 2; x < w / 2; x += 4) line(1.8, 0.14, x, 0);
  if (kind === 'field') {                                              // football pitch lines
    for (const s of [-1, 1]) {
      line(w, 0.12, 0, s * d / 2); line(0.12, d, s * w / 2, 0);
      line(0.12, 8, s * (w / 2 - 3), 0); line(3, 0.12, s * (w / 2 - 1.5), 4); line(3, 0.12, s * (w / 2 - 1.5), -4);
    }
    line(0.12, d, 0, 0);
    const circle = mesh(MAZE_GEO.ring, SMAT.white, 0, 0.026, 0, false, true);
    circle.scale.set(2.5, 1, 2.5);
    root.add(circle);
  }
  return root;
}

// The big pieces made with sculta (models/src/school.sculta): front, arch, bus, chair, lockers, blackboard. Each one is
// joined into one shape with its colours on the corners, plus one that glows. If the file fails to load, the bus becomes
// a block (you can hide behind it) and the others, which are only decoration, stay away.
const SCHOOL_PIECES = await (async () => {
  try {
    const { mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js');
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const gltf = await Promise.race([
      new GLTFLoader().loadAsync(new URL('../models/school.glb', import.meta.url).href),
      new Promise((_, fail) => setTimeout(() => fail(new Error('took longer than 10 s')), 10000)),
    ]);
    const pieces = {};
    gltf.scene.updateMatrixWorld(true);
    for (const group of gltf.scene.children) {
      const parts = { lit: [], glow: [] };
      group.traverse((o) => {
        if (!o.isMesh) return;
        const g = o.geometry.clone().applyMatrix4(o.matrixWorld), n = g.attributes.position.count, colour = new Float32Array(n * 3);
        for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
        for (let i = 0; i < n; i++) o.material.color.toArray(colour, i * 3);
        g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
        parts[o.material.name.startsWith('glow') ? 'glow' : 'lit'].push(g);
      });
      pieces[group.name] = { lit: mergeGeometries(parts.lit), glow: parts.glow.length ? mergeGeometries(parts.glow) : null };
    }
    return pieces;
  } catch (e) {
    console.warn(`Leak: model "school" did not load (${e && e.message ? e.message : e}). The school has less decoration.`);
    return {};
  }
})();
const PIECE_MAT = { lit: flat(0xffffff, null, { vertexColors: true }), glow: glow(0xffffff, { vertexColors: true }) };
export function createPiece(name) {
  const root = new THREE.Group(), p = SCHOOL_PIECES[name];
  root.name = name;
  if (p) {
    root.add(mesh(p.lit, PIECE_MAT.lit, 0, 0, 0, name !== 'front'));
    if (p.glow) root.add(mesh(p.glow, PIECE_MAT.glow, 0, 0, 0, false));
  } else if (name === 'bus') root.add(block(MAT.lantern, 7, 2.2, 2.3, 0, 1.1, 0));
  return root;
}

export function createCardDesk() {
  const root = new THREE.Group();
  root.name = 'cardDesk';
  root.add(block(MAT.stoneMid, 1.4, 0.06, 0.7, 0, 0.75, 0), block(MAT.stoneFar, 1.22, 0.4, 0.04, 0, 0.5, -0.3));
  for (const x of [-0.64, 0.64]) root.add(block(MAT.stoneFar, 0.06, 0.72, 0.64, x, 0.36, 0));
  root.add(block(MAZE_MAT.paper, 0.3, 0.06, 0.4, -0.42, 0.81, 0));
  const card = new THREE.Group();
  card.position.y = 1.25;
  card.scale.setScalar(1.3);
  card.add(block(MAT.lantern, 0.5, 0.32, 0.03, 0, 0, 0, false), block(MAT.cloth, 0.14, 0.16, 0.04, -0.12, 0, 0, false));
  root.add(card);
  const light = lamp(PALETTE.lantern, LIGHT.terminal.strength, LIGHT.terminal.range);
  light.position.set(0, 1.4, 0.4);
  root.add(light);
  root.userData.setState = (state) => { card.visible = state !== 'done'; setLamp(light, PALETTE.lantern, card.visible ? LIGHT.terminal.strength : 0); };
  animate(root, (dt, t) => { card.rotation.y = -root.rotation.y + Math.round(Math.sin(t * 2) * 4) / 8; });   // faces the starting view, sways in small steps
  return root;
}

export function createBoard() {
  const root = new THREE.Group();
  root.name = 'board';
  const map = pixelTexture(drawCanvas(28, 14, (g) => {
    g.fillStyle = H_BG; g.fillRect(0, 0, 28, 14);
    drawText(g, '306:17', 3, 4, '#ffffff');
    g.fillRect(3, 11, 18, 1);
  }));
  const face = glow(PALETTE.lantern, { map });
  for (const x of [-0.62, 0.62]) root.add(block(MAT.stoneFar, 0.08, 1.9, 0.08, x, 0.95, 0));
  root.add(block(MAT.stoneMid, 1.4, 0.8, 0.08, 0, 1.4, 0));
  const front = block(face, 1.28, 0.68, 0.02, 0, 1.4, 0.05, false);
  root.add(front);
  const light = lamp(PALETTE.lantern, LIGHT.terminal.strength, LIGHT.terminal.range);
  light.position.set(0, 1.4, 0.6);
  root.add(light);
  root.userData.setState = (state) => face.color.set(PALETTE.lantern).multiplyScalar(state === 'done' ? 0.4 : 1);
  return root;
}

export function createTeacher() {
  const root = new THREE.Group();
  root.name = 'teacher';
  root.add(block(MAT.stoneFar, 0.5, 0.06, 0.5, 0, 0.45, -0.05), block(MAT.stoneFar, 0.5, 0.7, 0.06, 0, 0.8, -0.3), block(MAT.stoneFar, 0.08, 0.45, 0.08, 0, 0.22, -0.05));   // chair
  for (const x of [-0.13, 0.13]) root.add(block(MAT.cloth, 0.18, 0.18, 0.5, x, 0.56, 0.12), block(MAT.cloth, 0.16, 0.5, 0.16, x, 0.25, 0.34));   // legs
  root.add(block(MAZE_MAT.paper, 0.46, 0.5, 0.28, 0, 0.88, -0.08), block(MAZE_MAT.redMetal, 0.07, 0.32, 0.02, 0, 0.92, 0.07));                  // shirt and tie
  root.add(block(MAT.stone, 0.28, 0.28, 0.26, 0, 1.28, -0.06), block(MAT.cloth, 0.32, 0.12, 0.3, 0, 1.44, -0.08), block(MAT.lantern, 0.26, 0.07, 0.02, 0, 1.3, 0.08, false));   // head, hair, glasses
  const light = lamp(PALETTE.lantern, LIGHT.guard.strength, LIGHT.guard.range);
  light.position.set(0, 1.2, 0.5);
  root.add(light);
  return root;
}

export function createStairs(w = 3, d = 3, down = false) {
  const root = new THREE.Group();
  root.name = 'stairs';
  const n = 6;
  for (let i = 0; i < n; i++) {
    const h = down ? 0.02 : (i + 1) * 0.32, z = d / 2 - (i + 0.5) * (d / n);
    const mat = down ? [MAT.stoneMid, MAT.stoneFar, MAT.cloth, MAT.floorSide, MAZE_MAT.pit, MAZE_MAT.pit][i] : i % 2 ? MAT.stoneMid : MAT.stone;   // darker = deeper
    root.add(block(mat, w, h, d / n, 0, h / 2, z), block(MAT.info, w, 0.03, 0.04, 0, h, z + d / n / 2, false));
  }
  const light = lamp(PALETTE.info, LIGHT.terminal.strength, LIGHT.terminal.range);
  light.position.set(0, 2.2, d / 2);
  root.add(light);
  return root;
}

// ---------------------------------------------------------------- the cutscene

export function createStudent() {
  const root = new THREE.Group();
  root.name = 'student';
  const rig = new THREE.Group();
  root.add(rig);
  root.userData.setHead = () => {};
  root.userData.sit = () => {};
  if (!HAMSTER) {
    rig.add(block(MAT.cloth, 0.8, 0.82, 0.7, 0, 0.41, 0), block(MAT.lantern, 0.7, 0.4, 0.6, 0, 1.02, 0));
    animate(root, walker(root, rig, 0.06, 0));
    return root;
  }
  const body = modelRig(HAMSTER, 1.3), bone = body.getObjectByName('head'), seat = new THREE.Group();
  body.traverse((o) => { o.castShadow = o.receiveShadow = false; });  // like the player: no speckles in a close-up
  seat.add(body);
  rig.add(seat);
  const down = joint(body, 'head', 'x'), side = joint(body, 'head', 'y'), rest = bone.quaternion.clone(), back = rest.clone().invert();
  root.userData.setHead = (d, s) => {                                 // both turns start from the resting pose, so put them together
    side(s);
    const q = bone.quaternion.clone().multiply(back);
    down(d);
    bone.quaternion.premultiply(q);
  };
  // sit(true): on a school chair (seat 0.45 high), thighs flat forward and the feet hanging. Put the root on the chair.
  const legs = twoLegs(body, 0.9, 0.5), knees = ['thighL', 'thighR', 'shinL', 'shinR'].map((n) => joint(body, n));
  let seated = false;
  root.userData.sit = (on) => {
    seated = !!on;
    seat.position.set(0, seated ? SIT.lift : 0, seated ? SIT.back : 0);
  };
  animate(root, walker(root, rig, 0.06, 0, (step, amount) => {
    if (!seated) { legs(step, amount); return; }
    knees.forEach((bend, i) => bend(i < 2 ? -SIT.thigh : SIT.shin));
  }));
  return root;
}
const SIT = { lift: 0.24, back: 0.05, thigh: 1.45, shin: 1.45 };

export function createHead() {
  const root = new THREE.Group();
  root.name = 'head';
  if (HEAD) {                                                         // a rat in a suit, no bones: it only stands and turns
    const body = modelRig(HEAD, 1.7);
    body.traverse((o) => { o.castShadow = o.receiveShadow = false; });
    root.add(body);
    return root;
  }
  for (const x of [-0.13, 0.13]) root.add(block(MAT.cloth, 0.18, 0.75, 0.2, x, 0.375, 0));
  root.add(block(MAT.cloth, 0.6, 0.62, 0.32, 0, 1.04, 0), block(MAZE_MAT.paper, 0.2, 0.5, 0.02, 0, 1.08, 0.165), block(MAZE_MAT.redMetal, 0.07, 0.42, 0.02, 0, 1.08, 0.18));   // jacket, shirt, tie
  for (const x of [-0.37, 0.37]) root.add(block(MAT.cloth, 0.14, 0.58, 0.18, x, 1.03, 0.02), block(MAT.stone, 0.12, 0.1, 0.14, x, 0.7, 0.02));   // arms and hands
  root.add(block(MAT.stone, 0.28, 0.28, 0.26, 0, 1.52, 0), block(MAT.stoneFar, 0.32, 0.1, 0.3, 0, 1.7, -0.02), block(MAT.lantern, 0.26, 0.07, 0.02, 0, 1.55, 0.14, false));   // head, hair, glasses
  return root;
}

export const GHOST_ROWS = ['..XXXXX..', '.XXXXXXX.', '.X..X..X.', '.X..X..X.', '.XXXXXXX.', '.XXXXXXX.', '.X.X.X.X.'];
export function createGhost() {
  const spots = [], P = 0.068;
  GHOST_ROWS.forEach((r, y) => [...r].forEach((c, x) => { if (c === 'X') spots.push([(x - 4) * P, (3 - y) * P]); }));
  const root = new THREE.InstancedMesh(new THREE.BoxGeometry(P, P, 0.05), glow(0xe6ecf8, { fog: false }), spots.length);
  root.name = 'ghost';
  root.frustumCulled = false;
  const m = new THREE.Matrix4();
  root.userData.setApart = (k) => {
    spots.forEach(([x, y], i) => {                                    // one square after the other
      const go = Math.max(0, Math.min(1, k * 2.2 - (((i * 7) % spots.length) / spots.length) * 1.2)), s = 1 - go;
      m.makeScale(s, s, s).setPosition(x + Math.sin(i * 2.4) * go * 0.7, y + go * (1.2 + (i % 5) * 0.2), Math.cos(i * 2.4) * go * 0.4);
      root.setMatrixAt(i, m);
    });
    root.instanceMatrix.needsUpdate = true;
  };
  root.userData.setApart(0);
  return root;
}
export function createBell() {
  const root = new THREE.Group();
  root.add(block(MAZE_MAT.redMetal, 0.34, 0.34, 0.1, 0, 1.6, 0), block(MAT.lantern, 0.12, 0.12, 0.04, 0, 1.6, 0.06, false));
  return root;
}
export function createSocket() {
  const root = new THREE.Group(), on = glow(PALETTE.info);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.04), on);
  lamp.position.set(0, 0.72, 0.19);
  root.add(block(MAT.cloth, 0.46, 0.95, 0.34, 0, 0.475, 0), lamp);
  root.userData.setOn = (yes) => on.color.set(yes ? 0xe6ecf8 : PALETTE.info);
  return root;
}

const PICTURES = {
  yes: { colour: H_LANTERN, rows: ['X.X.XXX.XXX', 'X.X.X...X..', '.X..XX..XXX', '.X..X.....X', '.X..XXX.XXX'] },
  ghost: { colour: '#ffffff', rows: GHOST_ROWS },
};
const pictureMats = {};
export function createDeskScreen(picture = 'yes', desk = false) {
  const root = new THREE.Group();
  root.name = 'deskScreen';
  if (!pictureMats[picture]) {
    const { colour, rows } = PICTURES[picture];
    pictureMats[picture] = glow(0xffffff, { map: pixelTexture(drawCanvas(17, 11, (g) => {
      g.fillStyle = H_BG; g.fillRect(0, 0, 17, 11);
      pixelRows(g, rows, Math.floor((17 - rows[0].length) / 2), Math.floor((11 - rows.length) / 2), (c) => (c === 'X' ? colour : null));
    })) });
  }
  const top = new THREE.Group();
  top.add(block(MAT.stoneFar, 0.24, 0.1, 0.12, 0, 0.05, 0), block(MAT.cloth, 0.68, 0.46, 0.06, 0, 0.3, 0));
  const front = new THREE.Mesh(GEO.deskScreen || (GEO.deskScreen = new THREE.PlaneGeometry(0.6, 0.388)), pictureMats[picture]);
  front.position.set(0, 0.3, 0.034);
  top.add(front);
  if (desk) {
    top.position.set(0, 0.75, -0.1);
    PROPS.desk(root, { w: 1.4, h: 0.75, d: 0.7 });
    root.add(block(MAT.stoneFar, 0.5, 0.03, 0.18, 0, 0.765, 0.18));  // keyboard
  }
  root.add(top);
  root.userData.setOn = (on) => { front.visible = on; };
  return root;
}

// ---------------------------------------------------------------- block fallbacks
// Used only when a model in models/ fails to load. Same size class and the same userData hooks as the model version.

let FB = null;                                       // shapes and materials, made the first time a fallback is needed
function fallbackParts() {
  if (FB) return FB;
  const captcha = pixelTexture(drawCanvas(16, 16, (g) => {             // a 3 x 3 "pick the squares" grid, one square red
    g.fillStyle = H_BG; g.fillRect(0, 0, 16, 16);
    g.fillStyle = H_LANTERN;
    for (const p of [0, 5, 10, 15]) { g.fillRect(p, 0, 1, 16); g.fillRect(0, p, 16, 1); }
    g.fillStyle = H_DANGER; g.fillRect(6, 6, 4, 4);
    g.fillStyle = hex(PALETTE.stoneMid); g.fillRect(2, 2, 2, 2); g.fillRect(12, 12, 2, 2); g.fillRect(12, 2, 2, 2);
  }));
  const cross = pixelTexture(drawCanvas(8, 8, (g) => {                 // turret lens with crosshairs
    g.fillStyle = '#ffffff'; g.fillRect(1, 1, 6, 6);
    g.fillStyle = H_BG; g.fillRect(3, 0, 2, 8); g.fillRect(0, 3, 8, 2);
    g.fillStyle = H_DANGER; g.fillRect(3, 3, 2, 2);
  }));
  FB = {
    sign: new THREE.PlaneGeometry(0.76, 0.76),
    lens: new THREE.PlaneGeometry(0.26, 0.26),
    eyeLid: new THREE.SphereGeometry(0.5, 10, 4, 0, Math.PI * 2, 0, Math.PI * 0.32),
    iris: new THREE.CircleGeometry(0.2, 10),
    pupil: new THREE.CircleGeometry(0.08, 8),
    barrel: new THREE.CylinderGeometry(0.06, 0.07, 0.5, 6).rotateX(Math.PI / 2),
    captcha: glow(0xffffff, { map: captcha }),
    cross,
    bugBody: flat(PALETTE.danger),
    eyeWhite: flat(PALETTE.stoneNear),
  };
  return FB;
}

function blockCaptchaBot() {
  const P = fallbackParts();
  const root = new THREE.Group();
  root.name = 'captchaBot';
  const fall = new THREE.Group(), rig = new THREE.Group();
  rig.add(block(MAT.stoneFar, 0.2, 0.4, 0.25, -0.17, 0.2, 0));      // legs
  rig.add(block(MAT.stoneFar, 0.2, 0.4, 0.25, 0.17, 0.2, 0));
  rig.add(block(MAT.stoneMid, 0.7, 0.6, 0.5, 0, 0.7, 0));           // body
  rig.add(block(MAT.stoneMid, 0.5, 0.35, 0.45, 0, 1.18, 0));        // head
  const eye = block(MAT.danger, 0.22, 0.08, 0.03, 0, 1.2, 0.235, false);
  rig.add(eye);
  rig.add(block(MAT.stoneFar, 0.04, 0.22, 0.04, 0.12, 1.46, 0));    // antenna
  rig.add(block(MAT.ledDanger, 0.08, 0.08, 0.08, 0.12, 1.6, 0, false));
  rig.add(block(MAT.stoneFar, 0.86, 0.86, 0.05, 0, 0.82, 0.3));     // the sign it holds up
  rig.add(mesh(P.sign, P.captcha, 0, 0.82, 0.327, false));
  for (const side of [-1, 1]) rig.add(block(MAT.stoneMid, 0.12, 0.12, 0.3, side * 0.4, 0.82, 0.15));   // arms
  fall.add(rig);
  root.add(fall);
  const walk = walker(root, rig, 0.05, 0.05);
  let down = false;
  root.userData.setDown = (v) => {
    down = !!v;
    eye.material = down ? MAT.stoneFar : MAT.danger;
  };
  animate(root, (dt) => {
    walk(dt);
    fall.rotation.x = ease(fall.rotation.x, down ? -Math.PI / 2 : 0, dt, 8);      // tips onto its back
  });
  return shootable(root, 1.0);
}

function blockIdsEye() {
  const P = fallbackParts();
  const root = new THREE.Group();
  root.name = 'idsEye';
  const float = new THREE.Group();
  float.position.y = 2.4;
  const head = new THREE.Group();
  head.rotation.x = 0.35;                                           // looks down toward +z
  const ball = mesh(MAZE_GEO.ball, P.eyeWhite);
  ball.scale.setScalar(0.45);
  head.add(ball);
  const irisMat = glow(PALETTE.lantern);
  head.add(mesh(P.iris, irisMat, 0, 0, 0.452, false));
  head.add(mesh(P.pupil, MAZE_MAT.pupil, 0, 0, 0.456, false));
  const top = mesh(P.eyeLid, MAZE_MAT.redMetal);
  const bottom = mesh(P.eyeLid, MAZE_MAT.redMetal);
  bottom.rotation.x = Math.PI;
  head.add(top, bottom);
  for (let i = -2; i <= 2; i++) {                                   // lashes
    const l = block(MAT.stoneFar, 0.04, 0.2, 0.04, i * 0.12, 0.52, 0.1);
    l.rotation.z = -i * 0.25;
    head.add(l);
  }
  float.add(head);
  root.add(float);
  root.userData.head = head;
  root.userData.setAlert = (t) => irisMat.color.set(PALETTE.lantern).lerp(C_DANGER, clamp01(t));
  const phase = rand() * 6;
  animate(root, (dt, t) => { float.position.y = 2.4 + Math.round(Math.sin(t * 1.5 + phase) * 3) / 30; });
  return shootable(root, 2.4);
}

function blockAntivirusBug() {
  const P = fallbackParts();
  const root = new THREE.Group();
  root.name = 'antivirusMan';
  const rig = new THREE.Group();
  const body = mesh(MAZE_GEO.ball, P.bugBody, 0, 0.18, 0);
  body.scale.set(0.22, 0.13, 0.29);
  rig.add(body);
  const headBall = mesh(MAZE_GEO.ball, MAT.stoneFar, 0, 0.17, 0.3);
  headBall.scale.setScalar(0.1);
  rig.add(headBall);
  for (const side of [-1, 1]) rig.add(block(MAT.lantern, 0.04, 0.04, 0.03, side * 0.05, 0.2, 0.39, false));   // eyes
  const legs = [];
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.15, 0.13, -0.12 + i * 0.12);
    pivot.add(block(MAT.stoneFar, 0.22, 0.03, 0.03, side * 0.11, -0.05, 0));
    pivot.rotation.z = side * 0.4;
    legs.push(pivot);
    rig.add(pivot);
  }
  const sparks = [block(MAT.ledInfo, 0.05, 0.05, 0.05, 0.12, 0.38, 0, false), block(MAT.ledInfo, 0.05, 0.05, 0.05, -0.1, 0.42, 0.1, false)];
  sparks.forEach((s) => { s.visible = false; rig.add(s); });
  root.add(rig);
  rig.scale.setScalar(1.4);                                         // about 0.85 long, so a swarm reads in the dark
  let stunned = false, phase = 0, primed = false;
  const last = new THREE.Vector3();
  root.userData.setStunned = (v) => { stunned = !!v; };
  animate(root, (dt, t) => {
    let speed = 0;
    if (primed && dt > 0) speed = Math.min(8, Math.hypot(root.position.x - last.x, root.position.z - last.z) / dt);
    last.copy(root.position); primed = true;
    phase += speed * dt * 4;
    legs.forEach((l, i) => { l.rotation.y = speed > 0.3 && !stunned ? Math.sin(phase * Math.PI + i * 2) * 0.5 : 0; });
    rig.rotation.z = ease(rig.rotation.z, stunned ? Math.PI : 0, dt, 12);           // stunned: flipped on its back
    rig.position.y = ease(rig.position.y, stunned ? 0.5 : 0, dt, 12);
    const blink = Math.floor(t * 8) % 2 === 0;
    sparks[0].visible = stunned && blink;
    sparks[1].visible = stunned && !blink;
  });
  return shootable(root, 0.3);
}

function blockTurret() {
  const P = fallbackParts();
  const root = new THREE.Group();
  root.name = 'turret';
  for (let i = 0; i < 3; i++) {                                     // tripod
    const a = (i / 3) * Math.PI * 2 + Math.PI;
    const leg = block(MAT.stoneFar, 0.06, 1.15, 0.06, Math.sin(a) * 0.3, 0.55, Math.cos(a) * 0.3);
    leg.rotation.set(Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3);
    root.add(leg);
  }
  const head = new THREE.Group();
  head.position.y = 1.2;
  head.add(block(MAZE_MAT.redMetal, 0.5, 0.45, 0.5, 0, 0, 0));
  head.add(block(MAT.stoneFar, 0.54, 0.06, 0.54, 0, 0.25, 0));
  const lensMat = glow(0xffffff, { map: P.cross });
  head.add(mesh(P.lens, lensMat, -0.08, 0.04, 0.252, false));
  head.add(mesh(P.barrel, MAT.stoneFar, 0.12, -0.08, 0.45));
  const laserMat = glow(PALETTE.danger, { transparent: true, opacity: 0, depthWrite: false, fog: false });
  const laser = block(laserMat, 0.025, 0.025, 1, 0.12, -0.08, 0.7, false);
  laser.visible = false;
  head.add(laser);
  const flash = star(MAZE_MAT.muzzle, 0.12, -0.08, 0.75, 0.5);
  head.add(flash);
  root.add(head);
  root.userData.head = head;
  let charge = 0, flashT = 0;
  root.userData.setLaser = (length) => {
    laser.visible = length > 0;
    if (length > 0) { laser.scale.z = length; laser.position.z = 0.7 + length / 2; }
  };
  root.userData.setCharge = (t) => { charge = clamp01(t); };
  root.userData.fire = () => { flashT = FLASH; };
  animate(root, (dt, t) => {
    const rate = 2 + charge * 12;
    laserMat.opacity = charge >= 1 ? 1 : (Math.floor(t * rate) % 2 ? 0.25 : 0.4 + charge * 0.6);
    lensMat.color.set(0xffffff).lerp(C_DANGER, charge * 0.6);
    flashT -= dt;
    flash.visible = flashT > 0;
  });
  return shootable(root, 1.2);
}

// ---------------------------------------------------------------- gunfire: hit sparks, deaths and the gun

// A burst of small glowing cubes that fly out, fall and vanish in steps. at is a point in the world.
const BURST_MATS = [MAT.lantern, MAT.danger, MAZE_MAT.white];
function burst(parent, at, count, speed, size, life = 0.7) {
  const g = new THREE.Group();
  parent.add(g);
  parent.updateWorldMatrix(true, false);
  g.position.copy(parent.worldToLocal(at.clone()));
  const bits = [];
  for (let i = 0; i < count; i++) {
    const m = block(BURST_MATS[i % BURST_MATS.length], size, size, size, 0, 0, 0, false, false);
    const a = Math.random() * Math.PI * 2, up = 0.3 + Math.random() * 0.7, s = speed * (0.5 + Math.random() * 0.7);
    bits.push({ m, v: new THREE.Vector3(Math.cos(a) * s * (1 - up * 0.5), up * s, Math.sin(a) * s * (1 - up * 0.5)), end: life * (0.6 + Math.random() * 0.4) });
    g.add(m);
  }
  let t = 0;
  animate(g, (dt) => {
    t += dt;
    for (const b of bits) {
      b.v.y -= 9.8 * dt;
      b.m.position.addScaledVector(b.v, dt);
      if (g.position.y + b.m.position.y < size / 2) {             // land on the floor (y 0) and stop
        b.m.position.y = size / 2 - g.position.y;
        b.v.set(0, 0, 0);
      }
      b.m.visible = t < b.end;
    }
    if (t >= life) g.removeFromParent();
  });
}

const DEATH_TIME = 0.45;                                          // seconds the last boss takes to squash down
// Adds hit() and, if it has none of its own, setStunned() to an enemy. height: where the sparks come from, in metres.
//   hit(point?)        sparks where the shot landed (a world point; default the middle of the body) and a small flinch.
//   setStunned(bool)   falls over if it can (setDown), else slumps; blue sparks over it, and its vision cone (a child
//                      named 'visionCone') is hidden.
//   die()              only with canDie (the last boss): squashes into the floor in 3 steps, then is gone.
function shootable(root, height, canDie = false) {
  const prev = root.userData._tick;
  const centre = new THREE.Vector3();
  const { setDown, setStunned } = root.userData;
  let flinch = 0, out = false, sparks = [];
  root.userData.hit = (point) => {
    if (!root.parent) return;
    burst(root.parent, point ? point.clone() : root.localToWorld(centre.set(0, height, 0)).clone(), 5, 2.5, 0.06, 0.35);
    flinch = 1;
  };
  if (!setStunned) {
    sparks = [block(MAT.ledInfo, 0.1, 0.1, 0.1, 0.25, height + 0.6, 0.1, false), block(MAT.ledInfo, 0.1, 0.1, 0.1, -0.2, height + 0.7, -0.1, false)];
    sparks.forEach((s) => { s.visible = false; root.add(s); });
    root.userData.setStunned = (v) => {
      out = !!v;
      if (setDown) setDown(out);
      root.traverse((o) => { if (o.name === 'visionCone') o.visible = !out; });
    };
  }
  let dying = -1;
  if (canDie) {
    root.userData.dead = false;
    root.userData.die = () => {
      if (root.userData.dead) return DEATH_TIME;
      root.userData.dead = true;
      dying = 0;
      if (root.parent) burst(root.parent, root.localToWorld(centre.set(0, height, 0)).clone(), 14, 4, 0.1, 0.9);
      return DEATH_TIME;
    };
  }
  animate(root, (dt, t) => {
    if (dying >= 0) {                                               // squash into the floor in 3 hard steps
      dying += dt;
      const k = Math.min(3, Math.floor((dying / DEATH_TIME) * 4));
      root.scale.set(1 + k * 0.12, [1, 0.6, 0.3, 0.08][k], 1 + k * 0.12);
      if (dying >= DEATH_TIME) { root.visible = false; dying = -2; }
      return;
    }
    if (dying === -2) return;
    if (prev) prev(dt, t);
    sparks.forEach((s, i) => { s.visible = out && Math.floor(t * 8) % 2 === i; });
    flinch = Math.max(0, flinch - dt * 8);
    const s = 1 + (flinch > 0.5 ? 0.07 : 0);                       // a one-step "pop" when hit
    root.scale.set(s, out && !setDown ? s * 0.85 : s, s);
  });
  return root;
}

// Muzzle flash: a pixel star.
const STAR = ['...X....', '...X..X.', 'X..XX.X.', '.XXXXX..', '..XXXXXX', '.XXXXX..', '.X.XX..X', '...X....'];
let GUN = null;
function gunParts() {
  if (GUN) return GUN;
  const star = pixelTexture(drawCanvas(8, 8, (g) => pixelRows(g, STAR, 0, 0, (c) => (c === 'X' ? H_LANTERN : null))));
  // The gun's own materials glow a little, so it can always be seen, even far from a lamp.
  const lit = (c, e) => flat(c, null, { emissive: new THREE.Color(c).multiplyScalar(e) });
  GUN = {
    body: lit(PALETTE.stoneMid, 0.35),
    dark: lit(PALETTE.stoneFar, 0.3),
    grip: lit(PALETTE.cloth, 0.4),
    cell: glow(PALETTE.info),
    sight: glow(PALETTE.lantern),
    flash: glow(0xffffff, { map: star, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, fog: false, depthWrite: false }),
    tracer: new THREE.LineBasicMaterial({ color: PALETTE.lantern, transparent: true, opacity: 0.8, fog: false }),
    plane: new THREE.PlaneGeometry(0.09, 0.09),
  };
  return GUN;
}

// createGun(): a small first-person cheese gun (blocks if its model is missing). Add it to the CAMERA (camera.add(gun)); it sits low on the right and
// points where the camera looks (-z, the camera's forward). Every part stays within 0.36 m of the camera, inside the
// player's 0.4 m body, so it never pokes through a wall.
//   fire(hitPoint?)   muzzle flash and its light for 0.06 s, a kick back, and a gold tracer line to hitPoint (a world
//                     point; without one the tracer runs 25 m straight ahead).
//   userData.muzzle   an Object3D at the barrel tip, if you need its world position.
// Hide it with gun.visible = false (for example while a puzzle is open).
export function createGun() {
  const P = gunParts();
  const root = new THREE.Group();
  root.name = 'gun';
  const kick = new THREE.Group();
  kick.position.set(0.11, -0.1, -0.2);                                // low on the right of the view
  kick.scale.setScalar(0.6);                                        // parts below are in full size, shown at 0.6
  root.add(kick);
  const parts = [
    block(P.body, 0.05, 0.06, 0.15, 0, 0, -0.05, false, false),        // slide
    block(P.dark, 0.03, 0.03, 0.05, 0, 0.005, -0.15, false, false),    // barrel, tip at -0.175
    block(P.grip, 0.04, 0.09, 0.045, 0, -0.065, 0.005, false, false),  // grip
    block(P.dark, 0.035, 0.012, 0.05, 0, -0.035, -0.045, false, false),// trigger guard
    block(P.cell, 0.052, 0.015, 0.08, 0, 0.012, -0.04, false, false),  // blue energy cell along the side
    block(P.sight, 0.01, 0.01, 0.01, 0, 0.035, -0.115, false, false),  // gold front sight
  ];
  parts[2].rotation.x = 0.25;
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.005, -0.18);
  if (CHEESE_GUN) {
    const rig = modelRig(CHEESE_GUN, 0.28);
    rig.position.set(0, -0.112, -0.06);                              // puts the barrel tip at (0, 0.005, -0.2)
    rig.rotation.y = Math.PI;                                        // the model's barrel points to +z
    rig.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = false;
      o.material.emissive.setScalar(0.12);                           // glows a little, so it shows in the dark
      o.material.emissiveMap = o.material.map;
    });
    muzzle.position.z = -0.205;
    kick.add(rig);
  } else kick.add(...parts);
  kick.add(muzzle);
  const flashA = mesh(P.plane, P.flash, 0, 0, 0, false, false);
  const flashB = mesh(P.plane, P.flash, 0, 0, 0, false, false);
  flashB.rotation.y = Math.PI / 2;
  flashA.renderOrder = flashB.renderOrder = 5;
  muzzle.add(flashA, flashB);
  const light = lamp(PALETTE.lantern, 0, 6);
  muzzle.add(light);
  const tracerGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -25)]);
  const tracer = new THREE.Line(tracerGeo, P.tracer);
  tracer.frustumCulled = false;
  tracer.visible = false;
  root.add(tracer);
  root.userData.muzzle = muzzle;

  let flashT = 0, recoil = 0;
  const from = new THREE.Vector3(), to = new THREE.Vector3();
  const show = (on) => {
    flashA.visible = flashB.visible = tracer.visible = on;
    setLamp(light, PALETTE.lantern, on ? 3 : 0);
  };
  show(false);
  root.userData.fire = (hitPoint) => {
    flashT = 0.06;
    recoil = 1;
    flashA.rotation.z = Math.random() * Math.PI;                    // a different star each shot
    root.updateWorldMatrix(true, true);
    muzzle.getWorldPosition(from);
    if (hitPoint) to.copy(hitPoint);
    else to.set(0, 0, -25).applyMatrix4(root.matrixWorld);
    root.worldToLocal(from); root.worldToLocal(to);
    tracerGeo.attributes.position.setXYZ(0, from.x, from.y, from.z);
    tracerGeo.attributes.position.setXYZ(1, to.x, to.y, to.z);
    tracerGeo.attributes.position.needsUpdate = true;
    show(true);
  };
  animate(root, (dt) => {
    if (flashT > 0) { flashT -= dt; if (flashT <= 0) show(false); }
    recoil = Math.max(0, recoil - dt * 10);
    kick.position.z = -0.2 + recoil * 0.02;                         // back toward you, then forward again
    kick.rotation.set(recoil * 0.25, -0.12, 0);                    // the barrel tips up; a slight turn shows its side
  });
  return root;
}
