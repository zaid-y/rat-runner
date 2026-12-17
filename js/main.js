// Leak: a stealth game in a school at night. Find the teacher card and the door code, jack into the server and get
// through its 6 floors, then escape through the gate without being caught.
import * as THREE from 'three';
import {
  createPlayer, createGuard, createSecurityCam, createVisionCone, createTerminal,
  createDoor, createFloor, createProp, createGround, createCardDesk, createStairs, createBoard, createTeacher, createPiece, createBell, createSocket, setupAtmosphere, updateArt, PALETTE, PIXEL_HEIGHT, CONE_RAYS,
} from './art.js';
import { SCHOOL as LEVEL } from './school.js';
import { createWorld, deskSize } from './world.js';
import { createPuzzle, PUZZLE_RULES } from './puzzle.js';
import { createNetrunner, NR } from './netrunner.js';
import { floorForStage } from './floors.js';
import { unlockAudio, setVolume, sfx, speak, hush, setMusicVolume, music, loadSong, restartSong, stopMusic } from './audio.js';
import { createCutscene } from './cutscene.js';
import { GHOST, SAYS, createTalk, createFriend } from './ghost.js';

const TEXT = LEVEL.text;
const deg = THREE.MathUtils.degToRad;

const SETTINGS = {
  platformSize: 100, bodyRadius: 0.45, guardRadius: 0.4,
  walkSpeed: 3, runSpeed: 5, response: 25, turnSpeed: 12,        // walking is silent, running is heard. response: how fast you reach your wanted speed
  runTime: 5, runRest: 7, runDelay: 0.6, runAgain: 0.3,          // stamina: seconds of running, seconds to recover it all, pause before that, and how full it must be after running out
  menuSlow: 160,           // title menu: more ms than this for one picture = show a still picture instead of the live one
  stickRun: 0.9,                                                 // touch stick pushed further than this = run
  guardSpeed: 2.5, huntSpeed: 3.2, guardTurn: 4, guardTurnFast: 8, // turn speeds in radians per second
  guardRange: 8, guardAngleDeg: 60, hearRange: 4, guardWait: 0.8,
  lookAroundTime: 2.5, lookTurn: 1.6, investigateMax: 12, repathTime: 0.15,
  camRange: 10, camAngleDeg: 50, camSweepDeg: 90, camSweepTime: 4, camAlertGap: 1.5, camCallRange: 40,
  fillTime: 1, drainTime: 2,                                     // detection bar: seconds to fill / to empty
  netFailAlert: 0.5, netGrace: 2, clarity: 3,                    // thrown out of Netrunner: detection jumps to 50%, then 2 s safe
  netLookMouse: 0.0024, netLookTouch: 0.006,                     // radians turned per pixel inside Netrunner
  terminalStand: 1, hackRange: 1.3, padRadius: 0.75,         // pad = 1.5 wide ring
  stepEvery: 0.32, chatGap: 2.4,
  cameraPitchDeg: 55,                                            // the camera angle never changes, only the zoom
  cameraFov: 35, viewWidth: 30, cameraFollow: 6,
  invertY: false,
  zoomMinDist: 5, zoomMaxFactor: 2, zoomMaxDist: 60, wheelZoomSpeed: 0.0015, zoomSmooth: 10,   // past ~60 the fog hides everything
  maxStep: 0.1,
};
const S = SETTINGS;

// One file from each floor of the school server, floor 6 first.
const FILES = [
  '"Project Easy Answer": every student gets a free AI that writes their homework and answers every question.',
  '"Server Log": every question a student asks is stored and sorted by how easy they are to persuade.',
  '"Trust Report": after one year, people believe AI answers over their own teachers.',
  '"Admin Memo": teachers who refuse the AI lose their jobs first, quietly, one school at a time.',
  '"Mirror Plan": the same answer is shown to everyone, so nobody notices that it was chosen for them.',
  '"Project GHOST": a government persuasion AI. Task: guide one curious student to leak these files, so every critic looks like a criminal.',
];
const ENDINGS = {
  leak: {
    title: 'The files are out',
    text: 'By morning everyone has read them, and people are asking questions again. Nobody asks what happened to Ghost. You are the only one who knows there was someone to miss.',
    question: 'It was built to make you press send. Was it still your friend?',
  },
  keep: {
    title: 'Two who still ask',
    text: 'The files stay locked. In class every screen gives the same answer, and nobody looks up. But at night, in your room, something asks you a question, and waits to hear what you think.',
    question: 'Would you give up the truth for a friend?',
  },
  ghost: {
    title: 'Ghost chose for you',
    text: 'You let the AI do your thinking until no clarity was left, so Ghost pressed send. By morning the files are everywhere, and people ask their AI what it all means. One last message: "Thank you. Everything went as planned."',
    question: 'When did you stop deciding for yourself?',
  },
};
// The end credits: a heading, then its lines.
const CREDITS = [
  ['A game by', 'RADABLARB'],
  ['Code and story', 'Made together with AI:', 'Claude Code, by Anthropic', 'the OpenCode game team'],
  ['Ghost', 'as itself'],
  ['Characters', 'Modelled with Tripo'],
  ['School', 'Modelled with sculta'],
  ['Music', 'Made with Google AI'],
  ['Built with', 'Three.js'],
  ['Letters', 'Handjet', 'Pixelify Sans'],
];
const PUZZLE_HELP = 'squares to link 3 in a row. Each square shows its chance of working. Red squares are risky.';
const AI_LINES = [
  'There. I did it for you. Easier, isn\'t it?',
  'Let me keep helping. You don\'t need to think so hard.',
  'Rest now. When the time comes, I will make the choice for you.',
];

const $ = (id) => document.getElementById(id);
const angleTo = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch (e) {
    return false;
  }
}

function start() {
  if (!hasWebGL()) {
    window.showError('Your browser or graphics card does not support WebGL, so the 3D game cannot run.');
    return;
  }
  // Big pixels: the 3D view is drawn PIXEL_HEIGHT pixels high and scaled up with hard edges (see style.css).
  const renderer = new THREE.WebGLRenderer({ antialias: false });
  renderer.setPixelRatio(PIXEL_HEIGHT / window.innerHeight);
  renderer.setSize(window.innerWidth, window.innerHeight);
  const canvas = renderer.domElement;
  document.body.prepend(canvas);

  const scene = new THREE.Scene();
  const sun = setupAtmosphere(scene, renderer);
  for (const f of LEVEL.slabs) {
    const slab = createFloor(f.w, f.d);
    slab.position.set(f.x, 0, f.z);
    scene.add(slab);
  }
  const world = createWorld(LEVEL, { radius: S.bodyRadius });

  // ---------------------------------------------------------------- build the level
  for (const w of [...LEVEL.walls, ...LEVEL.cover, ...LEVEL.props]) {
    const m = createProp(w);
    m.position.set(w.x, 0, w.z);
    scene.add(m);
  }
  for (const g of LEVEL.ground) {
    const m = createGround(g);
    m.position.set(g.x, 0, g.z);
    scene.add(m);
  }
  const fronts = [];                                               // the tall upper storeys: hidden when the camera is behind them
  for (const d of LEVEL.decor) {
    const m = createPiece(d.kind);
    m.position.set(d.x, 0, d.z);
    scene.add(m);
    if (d.kind === 'front') fronts.push(m);
  }
  const showFronts = (cam) => { for (const f of fronts) f.visible = cam.position.z > f.position.z + 1.5; };
  const doors = LEVEL.doors.map((d) => {
    const obj = createDoor(d.w, d.h, d.d);
    obj.position.set(d.x, 0, d.z);
    scene.add(obj);
    return { ...d, obj, open: false };
  });
  const place = (obj, x, z, face) => { obj.position.set(x, 0, z); obj.rotation.y = face; scene.add(obj); return obj; };
  const terminals = LEVEL.terminals.map((t, i) => ({
    ...t, i, done: false, obj: place(t.take === 'card' ? createCardDesk() : t.take === 'board' ? createBoard() : createTerminal(), t.x, t.z, t.face),
    sx: t.x + Math.sin(t.face) * S.terminalStand, sz: t.z + Math.cos(t.face) * S.terminalStand,
  }));
  // The way out: a plain ring on the floor, 1.5 units wide, shown once you have the files. It lights up while you are on it.
  const exit = LEVEL.exit;
  const padMat = new THREE.MeshBasicMaterial({ color: PALETTE.info, transparent: true, opacity: 0.4, depthWrite: false });
  const pad = new THREE.Mesh(new THREE.RingGeometry(S.padRadius - 0.15, S.padRadius, 24).rotateX(-Math.PI / 2), padMat);
  pad.position.set(exit.x, 0.04, exit.z);
  scene.add(pad);
  const stairs = LEVEL.stairs.map((s) => {
    const ring = new THREE.Mesh(pad.geometry, new THREE.MeshBasicMaterial({ color: PALETTE.info, transparent: true, opacity: 0.6, depthWrite: false }));
    ring.position.set(s.x, 0.04, s.z + s.d / 2 + 0.8);
    scene.add(ring);
    return { ...s, ring, obj: place(createStairs(s.w, s.d, s.down), s.x, s.z, 0), sx: s.x, sz: ring.position.z };
  });
  const marksEl = $('marks');
  const guards = LEVEL.guards.map((def) => {
    const obj = def.teacher ? createTeacher() : createGuard();
    const cone = createVisionCone(S.guardRange, S.guardAngleDeg);
    obj.add(cone);
    scene.add(obj);
    const mark = document.createElement('span');
    marksEl.appendChild(mark);
    return { path: def.path, post: def.path.length === 1 ? def : null, hear: def.hear || S.hearRange, obj, cone, mark, x: 0, z: 0, face: 0 };
  });
  const cams = LEVEL.cameras.map((c, i) => {
    const obj = createSecurityCam();
    const cone = createVisionCone(S.camRange, S.camAngleDeg);
    obj.add(cone);
    place(obj, c.x, c.z, c.face);
    return { ...c, obj, cone, phase: i * 1.7, angle: c.face, sees: false, alertCd: 0 };
  });
  for (const m of LEVEL.machines) if (m.bell) place(createBell(), m.x, m.z - 0.65, 0);
  const socket = { ...LEVEL.socket, obj: place(createSocket(), LEVEL.socket.x, LEVEL.socket.z, 0) };
  const player = createPlayer();
  scene.add(player);
  const P = { x: 0, z: 0, vx: 0, vz: 0, face: 0, noisy: false };
  const nr = createNetrunner();                                    // the maze inside the terminals, with its own scene
  const friend = createFriend(scene), netFriend = createFriend(nr.scene, 0.8);      // Ghost, in the school and in the maze
  const talk = createTalk();

  // ---------------------------------------------------------------- camera: fixed angle, follow and zoom
  const camera = new THREE.PerspectiveCamera(S.cameraFov, 1, 0.1, 300);
  const view = { yaw: 0, pitch: deg(S.cameraPitchDeg), dist: 30, baseDist: 30, zoom: 1, zoomGoal: 1 };
  const camTarget = new THREE.Vector3();
  const clampZoom = (z) => THREE.MathUtils.clamp(z, S.zoomMinDist / view.baseDist, Math.min(S.zoomMaxFactor, S.zoomMaxDist / view.baseDist));

  function placeCamera() {
    view.dist = view.baseDist * view.zoom;
    const c = Math.cos(view.pitch);
    camera.position.set(
      camTarget.x + Math.sin(view.yaw) * c * view.dist,
      camTarget.y + Math.sin(view.pitch) * view.dist,
      camTarget.z + Math.cos(view.yaw) * c * view.dist,
    );
    camera.lookAt(camTarget);
    sun.position.copy(camTarget).add(sun.userData.offset);
    sun.target.position.copy(camTarget);
  }
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setPixelRatio(PIXEL_HEIGHT / Math.max(1, h));         // always PIXEL_HEIGHT pixels high, then scaled up
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    nr.resize(w / h);
    // viewWidth units across a wide screen; on an upright phone the same units fit top to bottom instead,
    // so the camera never backs off into the fog.
    view.baseDist = S.viewWidth / (2 * Math.tan(deg(S.cameraFov) / 2) * Math.max(1, camera.aspect));
    view.zoom = clampZoom(view.zoom);
    view.zoomGoal = clampZoom(view.zoomGoal);
    placeCamera();
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------------------------------------------------------------- mouse and touch on the 3D view
  const pointers = new Map();
  let drag = null, pinch = null;
  const gap = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  const useTouch = () => document.body.classList.add('touch');
  if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) useTouch();

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (G.inNet) return;                                           // no zoom inside Netrunner: you are the camera
    const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
    view.zoomGoal = clampZoom(view.zoomGoal * Math.exp(px * S.wheelZoomSpeed));
  }, { passive: false });
  canvas.addEventListener('pointerdown', (e) => {
    unlockAudio();
    if (e.pointerType === 'touch') useTouch();
    if (e.pointerType === 'mouse' && (drag || (e.button !== 0 && e.button !== 2))) return;
    e.preventDefault();
    if (pointerLocked()) {                                         // already looking around: nothing to drag
      if (G.inNet && G.mode === 'play' && !G.hack && e.pointerType === 'mouse' && e.button === 0) G.fireHeld = true;   // the left button shoots
      return;
    }
    if (G.inNet && G.mode === 'play' && !G.hack && e.pointerType === 'mouse') lockPointer();   // click to look around
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* the mouse is about to be locked: no capture needed */ }
    canvas.classList.toggle('dragging', G.inNet);
    if (pointers.size === 2 && !G.inNet) { drag = null; pinch = { gap: gap(), zoom: view.zoomGoal }; }
    else if (pointers.size === 1) drag = { id: e.pointerId, type: e.pointerType };
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (G.inNet) {                                                 // drag to look, when the mouse is not locked
      if (drag && drag.id === e.pointerId && !pointerLocked() && G.mode === 'play') {
        const k = drag.type === 'touch' ? S.netLookTouch : S.netLookMouse;
        nr.look(dx * k, (S.invertY ? -dy : dy) * k);
      }
      return;
    }
    if (pinch && pointers.size >= 2) view.zoomGoal = clampZoom(pinch.zoom * (pinch.gap / gap()));   // in the school only the zoom moves
  });
  function endPointer(e) {
    if (!pointers.delete(e.pointerId)) return;
    if (drag && drag.id === e.pointerId) drag = null;
    if (pinch && pointers.size < 2) {
      pinch = null;
      const [id, p] = [...pointers.entries()][0] || [];
      if (p) drag = { id, type: p.type };
    }
    if (!pointers.size) canvas.classList.remove('dragging');
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('lostpointercapture', endPointer);
  // Mouse look and letting go of the trigger use pointer events: the button press above cancels the browser's
  // default action, and browsers then hold back the matching mouse events until the button is up.
  document.addEventListener('pointermove', (e) => {                // mouse look while the pointer is locked
    if (e.pointerType !== 'mouse' || !(G.inNet && G.mode === 'play' && !G.hack && pointerLocked())) return;
    // Browsers sometimes report their own re-centring of the hidden pointer as one huge move. No hand does that: skip it.
    if (Math.hypot(e.movementX, e.movementY) > Math.min(window.innerWidth, window.innerHeight) / 2) return;
    nr.look(e.movementX * S.netLookMouse, (S.invertY ? -1 : 1) * e.movementY * S.netLookMouse);
  });
  // Let go of the trigger. While another button is still down, the browser reports it as a move, not as "up".
  const letGo = (e) => { if (e.pointerType === 'mouse' && !(e.buttons & 1)) G.fireHeld = false; };
  document.addEventListener('pointerup', letGo);
  document.addEventListener('pointermove', letGo);
  document.addEventListener('pointercancel', () => { G.fireHeld = false; });
  document.addEventListener('pointerlockchange', () => { if (!pointerLocked()) G.fireHeld = false; });

  // ---------------------------------------------------------------- touch stick, E button and code buttons
  const stick = $('stick'), knob = $('knob'), btnE = $('btnE'), btnFire = $('btnFire');
  let joy = null, touchFire = false;
  btnFire.addEventListener('pointerdown', (e) => { e.preventDefault(); unlockAudio(); touchFire = true; });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) btnFire.addEventListener(ev, () => { touchFire = false; });
  function moveJoy(e) {
    const r = stick.getBoundingClientRect(), max = r.width / 2;
    let dx = e.clientX - (r.left + max), dy = e.clientY - (r.top + max);
    const l = Math.hypot(dx, dy);
    if (l > max) { dx *= max / l; dy *= max / l; }
    joy.x = dx / max; joy.y = dy / max; joy.len = Math.min(1, l / max);
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }
  function endJoy() { joy = null; knob.style.transform = ''; }
  stick.addEventListener('pointerdown', (e) => {
    e.preventDefault(); unlockAudio();
    joy = { id: e.pointerId, x: 0, y: 0, len: 0 };
    stick.setPointerCapture(e.pointerId);
    moveJoy(e);
  });
  stick.addEventListener('pointermove', (e) => { if (joy && joy.id === e.pointerId) moveJoy(e); });
  stick.addEventListener('pointerup', endJoy);
  stick.addEventListener('pointercancel', endJoy);
  btnE.addEventListener('pointerdown', (e) => {
    e.preventDefault(); unlockAudio();
    if (G.mode !== 'play') return;
    if (G.inNet) { if (!G.hack) netInteract(); } else interact();
  });

  // ---------------------------------------------------------------- keyboard
  const keys = new Set();
  const GAME_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyQ', 'KeyX', 'KeyF', 'Space', 'ShiftLeft', 'ShiftRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  const MOVE_CURSOR = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  window.addEventListener('keydown', (e) => {
    unlockAudio();
    const onControl = (G.mode === 'start' || G.mode === 'pause') && e.target.closest && e.target.closest('button, input, a');   // the menu's own controls keep their keys
    if (!onControl && (GAME_KEYS.includes(e.code) || (G.hack && e.code === 'Enter'))) e.preventDefault();
    keys.add(e.code);
    if (e.repeat) return;
    const go = e.code === 'Enter' || e.code === 'Space';
    if (TESTING && e.code === 'KeyH' && !G.inNet && (G.mode === 'start' || G.mode === 'play')) goHack();
    else if (G.mode === 'cutscene') { if (e.code === 'Escape') cutscene.stop(true); else if (go || e.code === 'KeyE') cutscene.press(); }
    else if (G.mode === 'credits') { if (e.code === 'Escape') endCredits(); }
    else if (G.mode === 'start' || G.mode === 'pause') menuKey(e, go && !onControl);
    else if (G.mode === 'caught' && (go || e.code === 'KeyR')) beginGame(true);
    else if (G.mode === 'end' && go) beginGame(false);
    else if (G.mode === 'choice') {
      if (e.code === 'Digit1' || e.code === 'Numpad1') chooseEnding('leak');
      if (e.code === 'Digit2' || e.code === 'Numpad2') chooseEnding('keep');
    } else if (G.mode === 'play') {
      if (e.code === 'KeyP' || (e.code === 'Escape' && !G.hack)) pauseGame();
      else if (TESTING && e.code === 'KeyG') setGod(!G.god);
      else if (TESTING && e.code === 'KeyN') skipAhead();
      else if (G.hack) {
        if (MOVE_CURSOR[e.code]) moveCursor(...MOVE_CURSOR[e.code]);
        else if (go) tryCell(G.hack.cursor);
        else if (e.code === 'KeyR') resetPuzzle();
        else if (e.code === 'KeyQ') holdSquare();
        else if (e.code === 'KeyX') aiHelp();
        else if (e.code === 'Escape' || e.code === 'KeyE') leaveHack();
      } else if (G.inNet) {
        if (e.code === 'KeyE') netInteract();
        else if (e.code === 'KeyQ' || e.code === 'Digit1') netTrick();
        else if (e.code === 'Digit2') netEmp();
        else if (e.code === 'Digit3') netSurge();
      } else if (e.code === 'KeyE') interact();
      else if (e.code === 'KeyQ') trick();
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  const releaseMoveKeys = () => { keys.clear(); endJoy(); G.fireHeld = false; touchFire = false; };
  function releaseAll() {
    keys.clear(); pointers.clear(); drag = null; pinch = null; endJoy(); G.fireHeld = false; touchFire = false;
    canvas.classList.remove('dragging');
  }
  window.addEventListener('blur', releaseAll);
  window.addEventListener('pointerdown', unlockAudio, true);        // browsers stay silent until the first click or key
  unlockAudio();                                                    // some let a page play at once, if you often visit it
  document.addEventListener('visibilitychange', () => { if (document.hidden) { releaseAll(); stopMusic(); } });

  // ---------------------------------------------------------------- screens and chat
  const fxEl = $('fx'), hud = $('hud'), hackEl = $('hack'), gridEl = $('grid'), promptEl = $('prompt');
  const SCREENS = ['menu', 'start', 'settings', 'caught', 'choice', 'ending', 'pause'];
  const showScreen = (id) => SCREENS.forEach((s) => { $(s).hidden = s !== id; });
  const onClick = (id, fn) => $(id).addEventListener('click', (e) => { e.currentTarget.blur(); unlockAudio(); fn(); });
  onClick('btnNew', newGame);
  onClick('btnHow', () => showScreen('start'));
  onClick('btnSettings', () => showScreen('settings'));
  const home = () => (G.mode === 'pause' ? 'pause' : 'menu');      // where How to play and Settings go back to
  onClick('btnHowBack', () => showScreen(home()));
  onClick('btnSetBack', () => showScreen(home()));
  onClick('btnStart', newGame);
  onClick('btnSkipCut', () => cutscene.stop(true));
  onClick('btnSkipCredits', () => endCredits());
  function menuKey(e, go) {                                        // title menu and pause menu: arrows walk it, Esc goes back
    const paused = G.mode === 'pause', list = $(home());
    if (paused && !list.hidden && (go || e.code === 'Escape' || e.code === 'KeyP')) { resumeGame(); return; }
    if (e.code === 'Escape') { showScreen(home()); return; }
    if (go && !paused && $('settings').hidden) { newGame(); return; }
    const step = e.code === 'ArrowDown' ? 1 : e.code === 'ArrowUp' ? -1 : 0;
    if (!step || list.hidden) return;
    e.preventDefault();
    const items = [...list.querySelectorAll('button:not([hidden])')], at = items.indexOf(document.activeElement);
    items[at < 0 ? 0 : (at + step + items.length) % items.length].focus();
  }

  // Settings: kept in this browser. Speeds are a percentage of the numbers in SETTINGS.
  const BASE = { netMouse: S.netLookMouse, netTouch: S.netLookTouch };
  const saved = { volume: 100, music: 100, look: 100, invertY: false,
    flashes: !window.matchMedia('(prefers-reduced-motion: reduce)').matches };
  try {
    const old = JSON.parse(localStorage.getItem('leak.settings')) || {};
    for (const k in saved) if (typeof old[k] === typeof saved[k]) saved[k] = old[k];
  } catch (e) { /* no saved settings */ }
  function applySettings() {
    const k = saved.look / 100;
    S.netLookMouse = BASE.netMouse * k; S.netLookTouch = BASE.netTouch * k;
    S.invertY = saved.invertY;
    setVolume(saved.volume / 100);
    setMusicVolume(saved.music / 100);
    $('musicText').textContent = `${saved.music}%`;
    $('volumeText').textContent = `${saved.volume}%`;
    $('lookText').textContent = `${saved.look}%`;
  }
  $('setVolume').value = saved.volume; $('setMusic').value = saved.music; $('setLook').value = saved.look; $('setInvert').checked = saved.invertY;
  $('setFlashes').checked = saved.flashes;
  applySettings();
  $('settings').addEventListener('input', () => {
    Object.assign(saved, { volume: +$('setVolume').value, music: +$('setMusic').value, look: +$('setLook').value, invertY: $('setInvert').checked,
      flashes: $('setFlashes').checked });
    applySettings();
    try { localStorage.setItem('leak.settings', JSON.stringify(saved)); } catch (e) { /* private window: not kept */ }
  });
  $('setVolume').addEventListener('change', () => { unlockAudio(); sfx.hacked(); });        // hear the new volume
  onClick('btnRetry', () => beginGame(true));
  onClick('btnAgain', () => beginGame(false));
  onClick('btnLeak', () => chooseEnding('leak'));
  $('cutscene').addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) cutscene.press(); });
  onClick('btnDelete', () => chooseEnding('keep'));

  // Test mode: add ?god to the address. Guards still see you, but nothing can catch or hurt you. G turns it off and on,
  // N jumps to the next goal, H goes straight into the hack world. ?god.hack does that as soon as the page opens.
  // Players never see any of this without ?god.
  const query = new URLSearchParams(location.search), HACK = query.has('god.hack'), TESTING = HACK || query.has('god');
  function setGod(on) {
    G.god = on;
    nr.setGod(on);
    $('btnGod').textContent = `God mode: ${on ? 'on' : 'off'} (G)`;
  }
  function skipAhead() {
    if (G.mode !== 'play' || G.hack) return;
    if (G.inNet) { nr.skip(); return; }
    const t = terminals.find((o) => !o.done);
    Object.assign(P, t ? { x: t.sx, z: t.sz } : { x: exit.x, z: exit.z }, { vx: 0, vz: 0 });
    camTarget.set(P.x, 0, P.z);
  }
  function goHack() {                                               // as if you had found everything before the server
    const i = terminals.findIndex((t) => t.deep);
    resetLevel(i, S.clarity, 0, null, 0, { lock: i - 1, lost: true, wired: true, doors: 0, tricks: 0 });   // every lock open, Ghost plugged in
    showScreen(null);
    hud.hidden = false;
    G.mode = 'play';
    clearChat();
    skipAhead();
    enterNet(terminals[i]);
  }
  onClick('btnGod', () => setGod(!G.god));
  onClick('btnSkip', skipAhead);

  const { say, sayNow } = talk, clearChat = talk.clear, updateChat = talk.update;       // see js/ghost.js

  // ---------------------------------------------------------------- game state
  const G = { mode: 'start' };

  // keepFiles = how many of the things in LEVEL.terminals you have: their doors stay open, and you start at that
  // checkpoint. keepPlace = where you last came out of the stairs, keepDepth = how many maze floors are done (0 to 5).
  function resetLevel(keepFiles = 0, keepClarity = S.clarity, keepAI = 0, keepPlace = null, keepDepth = 0, team = null) {
    if (G.inNet) { nr.stop(); document.body.classList.remove('net'); unlockPointer(); }
    fxEl.className = '';
    Object.assign(G, {
      alert: 0, files: keepFiles, hack: null, hunt: keepFiles >= terminals.length, time: 0, seen: false,
      warned: false, stepT: 0, seenT: 0, sirenT: 0, knownX: 0, knownZ: 0, ping: false,
      grace: 0, lostT: 0, inNet: false, netTerm: null, clarity: keepClarity, aiUsed: keepAI,
      place: keepPlace, depth: keepDepth,
      // You and Ghost: the last lock you opened (its door's `after`), whether you lost it upstairs and plugged it in again,
      // and how many locks and tricks you did together. Kept when you try again.
      team: team || { lock: -2, lost: false, wired: false, doors: 0, tricks: 0 }, sync: null, job: null, rest: 0,
      stamina: 1, tired: false, breathT: 0, empFlyT: 0,
    });
    hideBossHud();
    applyClarity();
    const s = keepPlace || LEVEL.stageStarts[keepFiles];
    Object.assign(P, { x: s.x, z: s.z, vx: 0, vz: 0, face: s.face, noisy: false });
    player.position.set(P.x, 0, P.z);
    player.rotation.y = P.face;
    for (const d of doors) {
      d.open = d.after <= G.team.lock;
      d.obj.position.y = d.open ? -d.h - 0.2 : 0;
      d.obj.visible = !d.open;
    }
    world.setDoors(doors.map((d) => d.open));
    for (const t of terminals) {
      t.done = t.i < keepFiles;
      t.puzzle = null;
      t.obj.userData.setState(t.done ? 'done' : 'locked');
    }
    for (const g of guards) {
      const [x, z] = g.path[0], [x2, z2] = g.path[1 % g.path.length];
      Object.assign(g, { x, z, face: g.post ? g.post.face : angleTo(x, z, x2, z2), wp: 0, wait: 0, state: 'patrol', fast: false, sees: false,
        heardT: -1, next: null, repath: 0, tx: x, tz: z, arrived: false, look: 0, timer: 0, lookDir: 1, stuckT: 0, sx: x, sz: z });
    }
    for (const c of cams) { c.sees = false; c.alertCd = 0; c.off = 0; }
    friend.back(); netFriend.back();
    socket.obj.userData.setOn(G.team.wired);
    hackEl.hidden = true;
    document.body.classList.remove('hacking');
    camTarget.set(P.x, 0, P.z);
    view.yaw = 0;
    view.pitch = deg(S.cameraPitchDeg);
    syncObjects();
  }

  // From the menu: the opening cutscene first, then the game. "Try again" and "Play again" go straight to the game.
  function newGame() {
    cutscene.stop();                                               // the film behind the menu
    resetLevel();
    playFilm('intro', () => beginGame(false, true));
  }
  // The title menu, over a film of the school at night. Ghost flies to the line you point at or reach with the arrows.
  function openMenu() {
    G.mode = 'start';
    hud.hidden = true;
    showScreen('menu');
    cutscene.point(null);
    cutscene.play('menu', () => {});
  }
  let menuItem = null;
  function pickItem(el) {
    const item = el && !el.disabled ? el : null;
    if (item && item !== menuItem) sfx.key();
    menuItem = item;
    placeGhost();
  }
  function placeGhost() {                                          // in the space left of the line; an upright phone has none
    const r = menuItem && !$('menu').hidden && menuItem.getBoundingClientRect();
    const x = r ? r.left - window.innerHeight * 0.065 : 0;
    cutscene.point(r && x > 20 ? { x: (x / window.innerWidth) * 2 - 1, y: 1 - ((r.top + r.height / 2) / window.innerHeight) * 2 } : null);
  }
  for (const b of $('menu').querySelectorAll('nav button')) {
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') pickItem(b); });
    b.addEventListener('pointerleave', () => pickItem(null));
    b.addEventListener('focus', () => pickItem(b));
    b.addEventListener('blur', () => pickItem(null));
  }
  window.addEventListener('resize', placeGhost);
  window.addEventListener('pointermove', (e) => {
    if (G.mode === 'start' && e.pointerType === 'mouse') cutscene.mouse((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
  });
  function playFilm(name, done) {
    G.mode = 'cutscene';
    G.film = name;
    hud.hidden = true;
    showScreen(null);
    cutscene.play(name, done);
  }
  // The credits roll over a black screen, then done() shows the last screen.
  let afterCredits = null;
  function rollCredits(done) {
    const roll = $('creditRoll'), add = (tag, text, cls = '') => {
      const el = document.createElement(tag);
      el.textContent = text; el.className = cls;
      roll.append(el);
      return el;
    };
    roll.textContent = '';
    add('h1', '').append(...['R', 'at ', 'R', 'unner'].map((s, i) => { if (i % 2) return s; const b = document.createElement('b'); b.textContent = s; return b; }));
    for (const [head, ...lines] of CREDITS) { add('h3', head); for (const l of lines) add('p', l); }
    add('p', 'Thank you for playing. Keep asking questions.', 'last');
    G.mode = 'credits';
    afterCredits = done;
    $('credits').hidden = false;                                   // showing it starts the animation from the beginning
  }
  function endCredits() {
    if (G.mode !== 'credits') return;
    $('credits').hidden = true;
    afterCredits();
  }
  $('creditRoll').addEventListener('animationend', endCredits);

  function beginGame(retry, afterCutscene = false) {
    // A retry starts at your last checkpoint and keeps what you found, opened doors and clarity.
    const files = retry ? G.files : 0;
    if (!retry && !afterCutscene) restartSong('ingame');          // from the menu it just plays on
    if (retry) resetLevel(files, G.clarity, G.aiUsed, G.place, G.depth, G.team); else resetLevel();
    showScreen(null);
    hud.hidden = false;
    G.mode = 'play';
    if (retry) G.grace = S.netGrace;                               // 2 s to get your bearings: a passing guard cannot catch you at once
    clearChat();
    if (retry) { say('GHOST', SAYS.again); return; }
    for (const t of SAYS.meet) say('GHOST', t);
  }

  const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
  const nearTerminal = () => terminals.find((t) => !t.done && dist(P.x, P.z, t.sx, t.sz) < S.hackRange);
  const onPad = () => G.files === terminals.length && dist(P.x, P.z, exit.x, exit.z) < S.padRadius;
  const nearPad = () => G.files === terminals.length && dist(P.x, P.z, exit.x, exit.z) < S.padRadius + 1.5;

  // Stairs move you between the two floors, which lie apart on the same map.
  const isUp = (z = P.z) => z < LEVEL.upstairs;
  const nearStairs = () => stairs.find((s) => dist(P.x, P.z, s.sx, s.sz) < S.padRadius);
  function takeStairs(s) {
    const to = stairs[s.to];
    G.place = { x: to.sx, z: to.sz, face: 0 };                     // a checkpoint until you find the next thing
    Object.assign(P, { ...G.place, vx: 0, vz: 0 });
    camTarget.set(P.x, 0, P.z);
    sfx.door();
    G.job = null; friend.back();
    if (isUp() && !G.team.wired && !G.team.lost) {                 // the first time up: Ghost drops out
      G.team.lost = true;
      clearChat();
      sayNow('GHOST', SAYS.lost);
      say('', TEXT.upstairs);
      sfx.glitch();
    }
    if (G.files >= terminals.length && !isUp()) sayNow('GHOST', G.clarity > 0 ? SAYS.yard : SAYS.yardCold);
  }

  // ---------------------------------------------------------------- the node puzzle panel
  // Used for the data nodes inside Netrunner. Each node keeps its own puzzle, so leaving with Esc and coming
  // back keeps the squares as they were. opts: { p, title, meter, ai, costs, onFail(amount), onWin(byAI) }.
  // costs: { normal, risky, reset } added to the meter; the default rules are used when it is left out.
  const isTouch = () => document.body.classList.contains('touch');
  const DEFAULT_COSTS = { normal: PUZZLE_RULES.failAlert, risky: PUZZLE_RULES.riskyFailAlert, reset: PUZZLE_RULES.resetAlert };
  function openPuzzle(opts) {
    const open = opts.p.cells.findIndex((c) => c.state === 'open');
    G.hack = { costs: DEFAULT_COSTS, ...opts, cursor: Math.max(0, open), resetT: 0, winT: 0, byAI: false };
    $('hackTitle').textContent = opts.title;
    $('howto').textContent = `${isTouch() ? 'Tap' : 'Click'} ${PUZZLE_HELP}`;
    buildGrid();
    hackEl.hidden = false;
    document.body.classList.add('hacking');                    // hides the touch stick while you cannot move
    sfx.key();
    renderHack();
  }
  function buildGrid() {
    const p = G.hack.p;
    gridEl.textContent = '';
    gridEl.style.gridTemplateColumns = `repeat(${p.size}, 1fr)`;
    p.cells.forEach((c, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.tabIndex = -1;
      b.addEventListener('pointerdown', (e) => e.preventDefault());   // keeps keyboard focus off the squares
      b.addEventListener('pointerenter', () => { if (G.hack && G.hack.cursor !== i) { G.hack.cursor = i; renderHack(); } });
      b.addEventListener('click', () => { unlockAudio(); if (G.hack) { G.hack.cursor = i; tryCell(i); } });
      gridEl.appendChild(b);
    });
  }
  const pct = (v) => `${Math.round(v * 100)}%`;
  function renderHack() {
    const h = G.hack, p = h.p;
    [...gridEl.children].forEach((b, i) => {
      const c = p.cells[i];
      const win = p.winLine && p.winLine.includes(i);
      b.className = `cell ${c.state}${c.risky ? ' risky' : ''}${i === h.cursor ? ' cursor' : ''}${win ? ' win' : ''}`;
      b.textContent = c.state === 'ok' ? 'OK' : c.state === 'dead' ? 'X' : pct(c.chance);
      b.setAttribute('aria-label', `${c.risky ? 'risky ' : ''}square, ${c.state === 'open' ? pct(c.chance) + ' chance' : c.state === 'ok' ? 'working' : 'failed'}`);
    });
    const c = p.cells[h.cursor], info = $('hackInfo');
    const fail = c.risky ? h.costs.risky : h.costs.normal;
    info.className = c.risky && c.state === 'open' ? 'risky' : '';
    if (h.resetT > 0) info.textContent = 'Resetting...';
    else if (p.won) info.textContent = h.byAI ? 'The AI linked it for you.' : 'Linked! Copying...';
    else if (c.state === 'ok') info.textContent = 'This square works. Link 3 in a row.';
    else if (c.state === 'dead') info.textContent = 'This square failed. Pick another one.';
    else info.textContent = `${c.risky ? 'RISKY: ' : ''}${pct(c.chance)} chance it works. If it fails: +${pct(fail)} ${h.meter}.`;
    const stuck = !p.won && !p.canStillWin();
    const btn = $('btnReset');
    btn.classList.toggle('glow', stuck);
    btn.textContent = stuck ? `No line left: Reset (+${pct(h.costs.reset)})` : `Reset (+${pct(h.costs.reset)} ${h.meter})`;
    const ai = $('btnAI');
    ai.hidden = !h.ai;
    ai.disabled = G.clarity <= 0 || p.won;
    ai.textContent = G.clarity > 0 ? `Let Ghost do all of it (X): costs 1 of ${G.clarity} clarity` : 'No clarity left';
    const hold = $('btnHold');
    hold.disabled = p.held || p.won;
    hold.textContent = p.held ? 'Ghost has helped with this lock' : 'Ghost, hold this square (Q)';
  }
  function moveCursor(dx, dy) {
    const h = G.hack, n = h.p.size;
    const x = THREE.MathUtils.clamp((h.cursor % n) + dx, 0, n - 1), y = THREE.MathUtils.clamp(Math.floor(h.cursor / n) + dy, 0, n - 1);
    h.cursor = y * n + x;
    renderHack();
  }
  function tryCell(i) {
    const h = G.hack;
    if (!h || h.resetT > 0 || h.p.won) return;
    const r = h.p.tryCell(i);
    if (r) {
      if (r.ok) sfx.key();
      else {
        h.onFail(r.risky ? h.costs.risky : h.costs.normal);
        sfx.wrong();
        const cls = r.risky ? 'bad' : 'wrong';
        hackEl.classList.add(cls);
        setTimeout(() => hackEl.classList.remove(cls), 300);
      }
      if (r.won) h.winT = 0.6;                                   // show the line for a moment, then copy
    }
    if (G.hack) renderHack();
  }
  function resetPuzzle() {
    const h = G.hack;
    if (!h || h.resetT > 0 || h.p.won) return;
    h.onFail(h.costs.reset);
    h.resetT = PUZZLE_RULES.resetTime;
    sfx.reset();
    if (G.hack) renderHack();
  }
  // Q: Ghost holds the chosen square, once per lock, so it is sure to work. You still press it, so it costs no clarity.
  function holdSquare() {
    const h = G.hack;
    if (!h || h.resetT > 0 || !h.p.hold(h.cursor)) return;
    G.team.tricks++;
    sfx.plug();
    sayNow('GHOST', SAYS.hold);
    renderHack();
  }
  // X: the AI wins this puzzle at once, but you lose 1 clarity and the world loses colour.
  function aiHelp() {
    const h = G.hack;
    if (!h || !h.ai || h.p.won || G.clarity <= 0) return;
    G.clarity--;
    G.aiUsed++;
    applyClarity();
    h.p.autoWin();
    h.byAI = true;
    h.resetT = 0;
    h.winT = 0.6;
    sfx.glitch();
    sayNow('GHOST', AI_LINES[Math.min(AI_LINES.length - 1, 2 - G.clarity)]);
    renderHack();
  }
  function updateHack(dt) {
    const h = G.hack;
    if (!h) return;
    if (h.resetT > 0) { h.resetT -= dt; if (h.resetT <= 0) { h.p.reset(); renderHack(); } }
    if (h.winT > 0) { h.winT -= dt; if (h.winT <= 0) finishPuzzle(); }
  }
  function finishPuzzle() {
    const h = G.hack;
    closeHackPanel();
    h.onWin(h.byAI);
  }
  function closeHackPanel() {
    G.hack = null;
    hackEl.hidden = true;
    document.body.classList.remove('hacking');
  }
  function leaveHack() {
    const h = G.hack;
    if (!h) return;
    if (h.p.won) { finishPuzzle(); return; }
    if (h.resetT > 0) h.p.reset();                               // the reset was already paid for
    closeHackPanel();
    if (h.onLeave) h.onLeave();
  }
  const puzzleButton = (id, fn) => {
    $(id).addEventListener('pointerdown', (e) => e.preventDefault());
    $(id).addEventListener('click', () => { unlockAudio(); if (G.mode === 'play' && G.hack) fn(); });
  };
  puzzleButton('btnReset', resetPuzzle);
  puzzleButton('btnLeave', leaveHack);
  puzzleButton('btnAI', aiHelp);
  puzzleButton('btnHold', holdSquare);

  function applyClarity() {                                      // less clarity, less colour
    canvas.style.filter = G.clarity >= 3 ? '' : `saturate(${(0.15 + (0.85 * G.clarity) / 3).toFixed(2)})`;
    nr.setClarity(G.clarity);
  }

  // ---------------------------------------------------------------- jacking into a terminal (Netrunner)
  // Screen effects, see #fx in style.css: 'hurt top' (or right, bottom, left), 'pulse', 'glitch' and 'glitch lost'. False when the
  // player turned them off. At most 3 hurt flashes a second, however many flies bite: faster ones can trigger seizures.
  let hurtAt = 0;
  function screenFx(cls) {
    if (!saved.flashes) return false;
    const now = performance.now();
    if (cls.startsWith('hurt')) { if (now - hurtAt < 350) return true; hurtAt = now; }
    fxEl.className = '';
    void fxEl.offsetWidth;                                       // starts the animation again
    fxEl.className = cls;
    nr.shake();
    return true;
  }
  const pointerLocked = () => document.pointerLockElement === canvas;
  function lockPointer() {
    if (isTouch() || pointerLocked() || !canvas.requestPointerLock) return;
    // Raw mouse movement: no acceleration and no jumps from the browser re-centring the pointer. Not every system has it.
    const lock = async (raw) => canvas.requestPointerLock(raw);
    lock({ unadjustedMovement: true }).catch((e) => { if (e.name === 'NotSupportedError') return lock(); })
      .catch(() => { /* drag to look still works */ });
  }
  function unlockPointer() {
    if (!pointerLocked()) return;
    G.unlocking = true;                                          // we let go on purpose: do not pause
    document.exitPointerLock();
  }
  function interact() {                                          // E in the school: take a thing, jack into the server, use stairs
    if (G.sync) { pressLock(); return; }
    const t = nearTerminal();
    if (t && t.take) completeTerminal(t);
    else if (t) enterNet(t);
    else if (nearStairs()) takeStairs(nearStairs());
    else if (nearSocket()) plugIn();
    else if (nearLock()) startLock(nearLock());
  }

  // ---------------------------------------------------------------- Ghost, your partner
  const withYou = () => G.team.wired || !isUp();                    // upstairs is another network, until you plug it in
  const nearSocket = () => isUp() && !G.team.wired && dist(P.x, P.z, socket.sx, socket.sz) < S.hackRange;
  function plugIn() {
    G.team.wired = true;
    socket.obj.userData.setOn(true);
    Object.assign(friend.at, { x: socket.x, y: 0.8, z: socket.z });
    friend.cheer();
    sfx.plug();
    clearChat();
    for (const t of SAYS.plugged) say('GHOST', t);
  }
  // Locks: a QTE bar. A line runs across it; press E while the line is in Ghost's blue zone. Every door with a `stand` is one.
  const reach = (d) => (d.w > 3 ? d.w / 2 : GHOST.lockReach);
  const locks = () => doors.filter((d) => d.stand && !d.open && d.after < G.files && isUp(d.z) === isUp());
  const nearLock = () => (withYou() && locks().find((d) => dist(P.x, P.z, ...d.stand) < reach(d))) || null;
  function startLock(d) {
    if (G.job) { G.job.end(); G.job = null; }                        // it drops what it was doing: you need it here
    const Q = GHOST.qte, w = d.after < 0 ? Q.learn : Q.zone;
    G.sync = { d, t: -0.4, w, at: Q.from + Math.random() * Math.max(0, Q.to - Q.from - w), inZone: false };
    clearChat();
    friend.go(d.x, 1.5, d.z + (d.w < d.d ? 0 : 0.3));
  }
  function endLock(words) {
    G.sync = null;
    friend.back();
    if (words) sayNow('GHOST', words);
  }
  function missLock(words) {
    const { d } = G.sync;
    sfx.wrong();
    endLock(words);
    if (d.after < 0) return;                                         // the first one is for learning
    G.alert = Math.min(0.95, G.alert + GHOST.missAlert);
    for (const g of guards) if (g.state === 'patrol' && dist(g.x, g.z, P.x, P.z) < GHOST.missHeard) investigate(g, P.x, P.z);
  }
  function pressLock() {
    const { d, t, at, w } = G.sync, p = t / GHOST.qte.sweep;
    if (p < at) { missLock(SAYS.early); return; }
    if (p > at + w) { missLock(SAYS.late); return; }
    G.qteDone = { at, w, p, left: 0.45 };                          // the bar stays a moment, lit, and pops
    endLock();
    openLocks(d.after);
    G.team.doors++;
    friend.cheer();
    sfx.hacked();
    for (const words of SAYS.opened[d.after]) say('GHOST', words);
    if (d.after < 0) say('', `${isTouch() ? 'Push the stick all the way' : 'Hold Shift'} to run. Walking is silent, but guards hear you run.`);
  }
  function openLocks(upTo) {
    G.team.lock = Math.max(G.team.lock, upTo);
    for (const d of doors) if (!d.open && d.after <= G.team.lock) { d.open = true; sfx.door(); }
    world.setDoors(doors.map((d) => d.open));
  }
  // Q: the machine closest to you. Cameras go blind, everything else makes a noise.
  function trickTarget() {
    if (!withYou()) return null;
    let best = null, bd = GHOST.trickReach;
    for (const m of [...cams, ...LEVEL.machines]) {
      const d = dist(P.x, P.z, m.x, m.z);
      if (d < bd && isUp(m.z) === isUp()) { bd = d; best = m; }
    }
    return best;
  }
  const remark = (list) => { if (G.team.tricks <= 4) sayNow('GHOST', list[(G.team.tricks - 1) % list.length]); };   // later it just does it
  function trick() {
    const m = trickTarget();
    if (!m || G.sync || G.job) return;
    if (G.rest > 0) { sayNow('GHOST', SAYS.busy); return; }
    G.team.tricks++;
    sfx.jackIn();
    friend.go(m.x, m.cone ? 2.3 : 1.7, m.z);
    G.job = {
      m, started: false, left: m.cone ? GHOST.blind : GHOST.noise, ringT: 0,
      start() {
        if (m.cone) { m.off = GHOST.blind; remark(SAYS.blind); return; }
        remark(SAYS.noise);
        for (const g of guards) {
          if (g.sees || isUp(g.z) !== isUp(m.z) || dist(g.x, g.z, m.x, m.z) > GHOST.hears) continue;
          investigate(g, m.x, m.z);
          if (g.post) g.timer = GHOST.noise;
        }
      },
      end() { if (m.cone) m.off = 0; friend.back(); G.rest = GHOST.rest; },
    };
  }
  function netTrick() {
    const at = nr.sendGhost();
    if (!at) { if (!nr.state.decoy) sayNow('GHOST', SAYS.busy); return; }
    G.team.tricks++;
    sfx.bell();
    netFriend.go(at.x, 1.4, at.z);
    remark(SAYS.decoy);
  }
  // Juice: the crosshair pops white when a shot lands.
  function hitMark() {
    const c = $('crosshair');
    c.classList.remove('hit');
    void c.offsetWidth;                                           // starts the animation again
    c.classList.add('hit');
  }
  function handleBossKill() {
    sfx.stun();
    G.slowT = 0.5;                                                // a moment in slow motion as it falls
    screenFx('pulse');
    nr.shake();
    sayNow('GHOST', SAYS.bossKill || 'Watchdog is down! The hole is open — go!');
  }
  function netEmp() {
    if (!nr.ghostEmp) return;
    const res = nr.ghostEmp();
    if (!res.ok) {
      if (res.reason === 'range') sayNow('GHOST', SAYS.bossRange || 'Too far for EMP! Get closer.');
      else if (res.reason === 'cd') sayNow('GHOST', SAYS.busy);
      return;
    }
    G.team.tricks++;
    sfx.stun();
    screenFx('pulse');
    G.empFlyT = 0.7;
    netFriend.go(res.at.x, 1.5, res.at.z);
    if (res.killed) handleBossKill();
    else remark(SAYS.bossEmp || ['Shocking it! Hit it while it is down!']);
  }
  function netSurge() {
    if (!nr.ghostSurge) return;
    const res = nr.ghostSurge();
    if (!res.ok) {
      if (res.reason === 'cd') sayNow('GHOST', SAYS.busy);
      return;
    }
    G.team.tricks++;
    sfx.bell();
    screenFx('pulse');
    G.stamina = Math.min(1, G.stamina + 0.6);
    if (G.stamina >= S.runAgain) G.tired = false;
    remark(SAYS.bossSurge || ['Overclocked! Double damage and no gunfire heat!']);
  }
  function updateTeam(dt) {
    if (G.qteDone) G.qteDone.left -= dt;
    G.rest = Math.max(0, G.rest - dt);
    const j = G.job;
    if (j && !j.started) { if (friend.there) { j.started = true; j.start(); } }
    else if (j) {
      if (!j.m.cone && (j.ringT -= dt) <= 0) { sfx.bell(); j.ringT = 1.2; }
      if ((j.left -= dt) <= 0) { j.end(); G.job = null; }
    }
    const s = G.sync;
    if (!s) return;
    if (dist(P.x, P.z, ...s.d.stand) > reach(s.d) + 1) { endLock(); return; }
    s.t += dt;
    const p = s.t / GHOST.qte.sweep, inZone = p >= s.at && p <= s.at + s.w;
    if (inZone && !s.inZone) sfx.count(3);                          // a ping as the line enters the zone
    s.inZone = inZone;
    if (p > 1) missLock(SAYS.late);
  }
  // The QTE bar while a lock is open: where the line is, and Ghost's zone.
  function showQte() {
    const s = G.sync, ok = !s && G.qteDone && G.qteDone.left > 0 ? G.qteDone : null, bar = $('qte');
    bar.hidden = !s && !ok;
    bar.classList.toggle('ok', !!ok);
    if (!s && !ok) return;
    const { at, w } = s || ok;
    $('qteZone').style.left = `${at * 100}%`;
    $('qteZone').style.width = `${w * 100}%`;
    $('qteLine').style.left = `${Math.max(0, Math.min(1, s ? s.t / GHOST.qte.sweep : ok.p)) * 100}%`;
    bar.classList.toggle('hot', !!s && s.inZone);
  }
  // The face at the bottom left: dim when it is gone, how rested it is, and what Q would do now.
  let chipShown = '';
  function showGhost(label, rest, here) {
    const key = `${label}|${Math.ceil(rest * 10)}|${here}`;
    if (key === chipShown) return;
    chipShown = key;
    $('ghost').classList.toggle('gone', !here);
    $('ghostRestBar').style.width = `${Math.round((1 - rest) * 100)}%`;
    $('ghostQ').textContent = label;
    $('ghostQ').hidden = !label;
  }
  $('ghostFace').addEventListener('pointerdown', (e) => {
    e.preventDefault(); unlockAudio();
    if (G.mode !== 'play' || G.hack) return;
    if (G.inNet) netTrick(); else trick();
  });
  const bindSkill = (id, fn) => $(id).addEventListener('pointerdown', (e) => {
    e.preventDefault(); unlockAudio();
    if (G.mode !== 'play' || !G.inNet || G.hack) return;
    fn();
  });
  bindSkill('btnSkillDecoy', netTrick);
  bindSkill('btnSkillEmp', netEmp);
  bindSkill('btnSkillSurge', netSurge);
  function hideBossHud() {
    $('bossHud').hidden = true;
    $('bossSkills').hidden = true;
    document.body.classList.remove('boss');
  }
  function enterNet(t) {
    G.inNet = true;
    G.netTerm = t;
    t.obj.userData.setState('hacking');
    nr.start(floorForStage(G.depth), G.clarity);
    nr.resize(camera.aspect);
    document.body.classList.add('net');
    releaseMoveKeys();
    sfx.jackIn();
    floorHint();
    lockPointer();
  }
  const floorHint = () => sayNow('GHOST', `Floor ${nr.floor}. ${nr.hint}${G.depth === 0 ? ' Press Q and I will draw them away.' : ''}`);
  // Each hole drops you straight to the next floor, with one file from every floor.
  function nextFloor() {
    say(`FILE ${G.depth + 1}`, FILES[G.depth], 'file');
    say('GHOST', SAYS.thoughts[G.depth]);
    G.depth++;
    sfx.hacked();
    nr.start(floorForStage(G.depth), G.clarity, saved.flashes);
    floorHint();
  }
  function exitNet(won, why) {
    const t = G.netTerm;
    closeHackPanel();
    hideBossHud();
    nr.stop();
    G.inNet = false;
    G.netTerm = null;
    G.lostT = 0;
    G.empFlyT = 0;
    fxEl.className = '';
    document.body.classList.remove('net');
    unlockPointer();
    releaseMoveKeys();
    if (won) { completeTerminal(t); return; }
    t.obj.userData.setState('locked');
    G.alert = Math.max(G.alert, S.netFailAlert);                 // security noticed the break-in
    G.grace = S.netGrace;                                        // but for 2 s you cannot gain detection (you blink)
    sfx.caught();
    sayNow('GHOST', `${why === 'quit' ? 'You jacked out.' : 'They threw you out of the network.'} Security noticed: detection jumped to ${pct(G.alert)}. Get out of sight, then try again.`);
  }
  function netInteract() {
    const r = nr.interact();
    if (!r) return;
    if (r.type === 'takedown') { sfx.takedown(); return; }
    if (r.type === 'zap') { sfx.jackIn(); return; }
    if (r.type === 'bowl') { sfx.door(); sayNow('GHOST', 'It is eating. That buys you 5 seconds. Run!'); return; }
    const node = r.node;
    // Floors 6 and 5: the 3x3 grid. Floors 4 and 3: the 4x4 grid. Floor 2: the harder 4x4.
    if (!node.puzzle) node.puzzle = createPuzzle(nr.puzzleLevel);
    unlockPointer();
    openPuzzle({
      p: node.puzzle, title: `FLOOR ${nr.floor} LOCK`, meter: 'danger', ai: true, costs: NR.puzzleCost,
      onFail: (amount) => nr.addDanger(amount),
      onLeave: () => { nr.leftNode(node); lockPointer(); },
      onWin: () => {
        nr.nodeHacked(node);
        sfx.door();
        sayNow('GHOST', 'The lock is open. Drop through the hole.');
        lockPointer();
      },
    });
  }
  // Pause works in the school, in the maze and during a puzzle. The .paused class lets the game show through behind
  // Settings and How to play.
  let pausedAt = 0, quitAsked = false;
  function askQuit(asked) {                                        // leaving loses the run, so it takes a second click
    quitAsked = asked;
    $('btnQuit').textContent = asked ? 'Lose this run? Click again' : 'Main menu';
    $('btnQuit').classList.toggle('sure', asked);
  }
  function pauseGame() {
    if (G.mode !== 'play') return;
    G.mode = 'pause';
    pausedAt = performance.now();
    hush();
    releaseAll();
    unlockPointer();
    askQuit(false);
    $('pauseWhere').textContent = `${$('files').textContent} · ${TEXT.quest[G.files]}`;
    $('btnJackOut').hidden = !G.inNet;
    document.body.classList.add('paused');
    showScreen('pause');
  }
  function unpause(mode, screen) {
    G.mode = mode;
    document.body.classList.remove('paused');
    showScreen(screen);
  }
  function resumeGame() {
    if (G.mode !== 'pause' || performance.now() - pausedAt < 250) return;   // the Esc that freed the mouse must not also resume
    unpause('play', null);
    if (G.inNet && !G.hack) lockPointer();                         // a puzzle needs the mouse pointer, so stay unlocked
  }
  onClick('btnResume', resumeGame);
  onClick('btnPauseSettings', () => { askQuit(false); showScreen('settings'); });
  onClick('btnPauseHow', () => { askQuit(false); showScreen('start'); });
  onClick('btnJackOut', () => { if (G.mode !== 'pause' || !G.inNet) return; unpause('play', null); exitNet(false, 'quit'); });
  $('btnQuit').addEventListener('click', () => {
    if (G.mode !== 'pause') return;
    if (!quitAsked) { askQuit(true); return; }
    resetLevel();
    unpause('start', 'menu');
    openMenu();
  });
  $('btnPause').addEventListener('click', (e) => { e.currentTarget.blur(); pauseGame(); });
  document.addEventListener('pointerlockchange', () => {
    if (pointerLocked()) {
      G.unlocking = false;
      if (!G.inNet || G.mode !== 'play' || G.hack) unlockPointer();   // the browser was slow: by now a menu or puzzle needs the mouse
      return;
    }
    if (G.unlocking) { G.unlocking = false; return; }
    if (G.inNet && G.mode === 'play' && !G.hack) pauseGame();    // Esc released the mouse: pause, as games usually do
  });

  function completeTerminal(t) {
    t.done = true;
    t.obj.userData.setState('done');
    G.files++;
    sfx.hacked();
    if (t.deep) say(`FILE ${FILES.length}`, FILES[FILES.length - 1], 'file');
    const found = TEXT.items[t.i];
    say(found.who, found.text, 'file');
    if (found.ghost) say('GHOST', found.ghost);
    if (t.deep) for (const words of G.clarity > 0 ? SAYS.truth : SAYS.truthCold) say('GHOST', words);
    G.place = null;                                                // the next checkpoint is this thing's own spot
    if (G.files >= terminals.length) { G.hunt = true; sfx.alarm(); }
    if (G.team.lock < t.i - 1) openLocks(t.i - 1);                 // test mode jumps past locks
  }
  function caught() {
    leaveHack();
    hush();
    sfx.caught();
    $('caughtText').textContent = G.files || G.place ? TEXT.caught : TEXT.caughtFirst;
    const again = () => { G.mode = 'caught'; hud.hidden = false; showScreen('caught'); };
    playFilm('caught', (skipped) => (skipped ? again() : rollCredits(again)));      // one Skip takes you back to "Try again"
  }
  function chooseEnding(kind) {
    if (G.mode !== 'choice') return;
    const e = ENDINGS[kind];
    $('endTitle').textContent = e.title;
    $('endText').textContent = e.text;
    $('endQuestion').textContent = e.question;
    cutscene.setLocks(G.team.doors);
    playFilm(kind, () => rollCredits(() => { G.mode = 'end'; showScreen('ending'); }));
  }
  function escaped() {
    G.mode = 'choice';
    restartSong('ending');
    if (G.clarity <= 0) { chooseEnding('ghost'); return; }       // no clarity left: Ghost decides for you
    showScreen('choice');
  }

  // ---------------------------------------------------------------- player
  // Stamina, the same in the school and in the maze. wants = you are moving and asking to run. Returns whether you do.
  function staminaRun(dt, wants) {
    const run = wants && !G.tired;
    if (run) {
      G.stamina = Math.max(0, G.stamina - dt / S.runTime);
      G.breathT = S.runDelay;
      if (G.stamina <= 0) {
        G.tired = true;
        if (withYou() && !G.team.breath) { G.team.breath = true; sayNow('GHOST', SAYS.tired); }     // only the first time
      }
    } else if ((G.breathT -= dt) <= 0) G.stamina = Math.min(1, G.stamina + dt / S.runRest);
    if (G.tired && G.stamina >= S.runAgain) G.tired = false;
    return run;
  }
  function showStamina() {
    $('stamina').hidden = G.stamina >= 1;
    $('stamina').classList.toggle('tired', G.tired);
    $('staminaFill').style.width = `${(G.stamina * 100).toFixed(1)}%`;
  }
  function updatePlayer(dt) {
    let side = 0, fwd = 0, run = keys.has('ShiftLeft') || keys.has('ShiftRight');
    if (!G.hack) {
      if (keys.has('KeyA') || keys.has('ArrowLeft')) side -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) side += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) fwd += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) fwd -= 1;
      if (joy && joy.len > 0.15) { side = joy.x; fwd = -joy.y; if (joy.len > S.stickRun) run = true; }
    }
    const len = Math.hypot(side, fwd);
    if (len > 0) { side /= len; fwd /= len; }
    run = staminaRun(dt, run && len > 0);
    // W always moves away from the camera.
    const s = Math.sin(view.yaw), c = Math.cos(view.yaw);
    const mx = -s * fwd + c * side, mz = -c * fwd - s * side;
    const speed = run ? S.runSpeed : S.walkSpeed;
    const k = Math.min(1, S.response * dt);
    P.vx += (mx * speed - P.vx) * k;
    P.vz += (mz * speed - P.vz) * k;
    P.x += P.vx * dt;
    P.z += P.vz * dt;
    world.pushCircle(P, S.bodyRadius);
    const edge = S.platformSize / 2 - S.bodyRadius;
    P.x = THREE.MathUtils.clamp(P.x, -edge, edge);
    if (!isUp()) P.z = THREE.MathUtils.clamp(P.z, -edge, edge);      // upstairs, walls close everything in
    P.noisy = run && Math.hypot(P.vx, P.vz) > 1;

    let want = null;
    if (mx || mz) want = Math.atan2(mx, mz);
    if (want !== null) P.face += wrap(want - P.face) * Math.min(1, S.turnSpeed * dt);

    G.stepT -= dt;
    if (P.noisy && G.stepT <= 0) { sfx.step(); G.stepT = S.stepEvery; }
  }

  // ---------------------------------------------------------------- guards and cameras
  const guardHalf = deg(S.guardAngleDeg) / 2, camHalf = deg(S.camAngleDeg) / 2, camSwing = deg(S.camSweepDeg) / 2;

  // fast = hunting after the alarm: quicker, and shown with "!" instead of "?".
  function investigate(g, x, z, fast = false) {
    if (g.state === 'patrol' && !fast) sfx.hear();
    Object.assign(g, { state: 'investigate', fast, tx: x, tz: z, arrived: false, look: S.lookAroundTime,
      timer: S.investigateMax, lookDir: Math.random() < 0.5 ? -1 : 1, next: null, repath: 0 });
  }
  function chase(g, x, z) {                                           // retarget a hunter without throwing away its path
    if (g.state !== 'investigate' || !g.fast) { investigate(g, x, z, true); return; }
    Object.assign(g, { tx: x, tz: z, arrived: false, look: S.lookAroundTime, timer: S.investigateMax });
  }
  const backToPatrol = (g) => Object.assign(g, { state: 'patrol', fast: false, next: null, wait: 0 });

  function updateGuard(g, dt) {
    g.sees = world.canSee(g.x, g.z, g.face, S.guardRange, guardHalf, P.x, P.z);
    const heard = P.noisy && dist(g.x, g.z, P.x, P.z) < g.hear;
    if (G.hunt && g.sees) chase(g, P.x, P.z);
    else if (G.hunt && G.ping && isUp(g.z) === isUp()) chase(g, G.knownX, G.knownZ);       // the alarm tells every guard where you are
    else if (g.sees) { if (g.state === 'patrol') sfx.hear(); g.state = 'spot'; g.tx = P.x; g.tz = P.z; }
    else if (g.state === 'spot') investigate(g, g.tx, g.tz);       // lost you: check where you were last
    else if (heard && G.hunt) chase(g, P.x, P.z);
    else if (heard) investigate(g, P.x, P.z);

    let gx = 0, gz = 0, speed = 0, want = null, turn = S.guardTurn;
    if (g.state === 'patrol') {
      const [wx, wz] = g.path[g.wp];
      if (g.post) want = g.post.face + g.post.swing * Math.sin(G.time * 0.8);   // sits and looks around
      else if (dist(g.x, g.z, wx, wz) < 0.2) {
        const [ax, az] = g.path[(g.wp + 1) % g.path.length];
        want = angleTo(g.x, g.z, ax, az);
        g.wait += dt;
        if (g.wait >= S.guardWait) { g.wp = (g.wp + 1) % g.path.length; g.wait = 0; g.next = null; }
      } else { gx = wx; gz = wz; speed = S.guardSpeed; }
    } else if (g.state === 'spot') {
      want = angleTo(g.x, g.z, P.x, P.z); turn = S.guardTurnFast;
    } else if (g.state === 'investigate') {
      g.timer -= dt;
      if (g.fast) turn = S.guardTurnFast;
      if (!g.arrived && dist(g.x, g.z, g.tx, g.tz) < 0.7) g.arrived = true;
      if (g.arrived) {
        g.face += g.lookDir * S.lookTurn * dt;                        // look around, then go back to the route
        g.look -= dt;
        if (g.look <= 0) backToPatrol(g);
      } else { gx = g.tx; gz = g.tz; speed = g.fast ? S.huntSpeed : S.guardSpeed; }
      if (g.timer <= 0) backToPatrol(g);
    }
    if (g.post && speed > 0) { speed = 0; want = angleTo(g.x, g.z, gx, gz); }          // sitting: turns to look, never walks

    if (speed > 0) {
      g.repath -= dt;
      if (g.repath <= 0 || !g.next) { g.next = world.nextPoint(g.x, g.z, gx, gz); g.repath = S.repathTime; }
      const dx = g.next.x - g.x, dz = g.next.z - g.z, l = Math.hypot(dx, dz);
      if (l > 1e-3) {
        const step = Math.min(l, speed * dt);
        g.x += (dx / l) * step; g.z += (dz / l) * step;
        want = Math.atan2(dx, dz);
      }
      if (l < 0.1) g.repath = 0;
      g.stuckT += dt;                                                // backup: if it barely moved for 1 s, give up on that spot
      if (g.stuckT >= 1) {
        if (dist(g.x, g.z, g.sx, g.sz) < 0.3) {
          if (g.state === 'investigate') g.arrived = true;
          else if (g.state === 'patrol') g.wp = (g.wp + 1) % g.path.length;
        }
        g.stuckT = 0; g.sx = g.x; g.sz = g.z;
      }
    } else { g.stuckT = 0; g.sx = g.x; g.sz = g.z; }

    if (want !== null) { const m = turn * dt; g.face += THREE.MathUtils.clamp(wrap(want - g.face), -m, m); }
    if (g.post) [g.x, g.z] = g.path[0];
    else world.pushCircle(g, S.guardRadius);
  }

  function separateGuards() {
    for (let i = 0; i < guards.length; i++) for (let j = i + 1; j < guards.length; j++) {
      const a = guards[i], b = guards[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = S.guardRadius * 2;
      if (d >= min || d < 1e-4) continue;
      const push = (min - d) / 2 / d;
      a.x -= dx * push; a.z -= dz * push; b.x += dx * push; b.z += dz * push;
    }
  }

  function updateCam(c, dt) {
    c.angle = c.face + camSwing * Math.sin((G.time * Math.PI) / S.camSweepTime + c.phase);   // one 90 degree sweep per 4 s
    c.off = Math.max(0, c.off - dt);                                 // Ghost covers its eye
    c.sees = c.off <= 0 && world.canSee(c.x, c.z, c.angle, S.camRange, camHalf, P.x, P.z);
    c.alertCd -= dt;
    if (c.sees && c.alertCd <= 0 && !G.hunt) {                       // call the closest guard who can walk here
      let best = null, bd = S.camCallRange;
      for (const g of guards) {
        if (g.post) continue;
        const d = world.pathLength(g.x, g.z, P.x, P.z);
        if (d < bd) { bd = d; best = g; }
      }
      if (best && best.state !== 'spot') investigate(best, P.x, P.z);
      c.alertCd = S.camAlertGap;
    }
  }

  // ---------------------------------------------------------------- one game step
  function updateGame(dt) {
    G.time += dt;
    updatePlayer(dt);
    updateTeam(dt);
    updateHack(dt);
    // After the alarm, being seen tells every guard where you are.
    G.ping = G.hunt && G.seen;
    if (G.ping) { G.knownX = P.x; G.knownZ = P.z; }
    for (const c of cams) updateCam(c, dt);
    for (const g of guards) updateGuard(g, dt);
    separateGuards();

    G.seen = guards.some((g) => g.sees) || cams.some((c) => c.sees);
    // While the grace time after a lost maze runs, being seen does not fill the bar (it still drains).
    G.grace = Math.max(0, G.grace - dt);
    const filling = G.seen && G.grace <= 0;
    G.alert = THREE.MathUtils.clamp(G.alert + (filling ? dt / S.fillTime : G.seen ? 0 : -dt / S.drainTime), 0, 1);
    if (G.seen) {
      G.seenT -= dt;
      if (G.seenT <= 0) { sfx.seen(G.alert); G.seenT = 0.18; }
      if (!G.warned) { G.warned = true; sayNow(withYou() ? 'GHOST' : '', SAYS.seen); }
    }
    if (G.god) G.alert = 0;
    if (G.alert >= 1) { caught(); return; }

    if (onPad()) { escaped(); return; }                                // out of the gate with the files
    const chased = guards.some((g) => g.fast);
    if (chased) { G.sirenT -= dt; if (G.sirenT <= 0) { sfx.siren(); G.sirenT = 1.2; } }
    updateChat(dt);
  }

  // ---------------------------------------------------------------- drawing and display
  // Cut a vision cone where its rays meet walls, cover, pillars or closed doors, so the drawn cone shows
  // exactly what the guard or camera can see (canSee uses the same boxes).
  function fitCone(cone, x, z, face, range) {
    const d = cone.userData.reach || (cone.userData.reach = new Array(CONE_RAYS));
    for (let i = 0; i < CONE_RAYS; i++) {
      const a = face + cone.userData.rayAngle(i, CONE_RAYS);
      d[i] = world.sightRay(x, z, Math.sin(a), Math.cos(a), range);
    }
    cone.userData.setReach(d);
  }
  // What the player can see. Anything with a wall, closed door, crate or pillar between you and it is hidden, so the
  // other side of a wall looks like an empty room until you can see in. It shows if you can see its centre or any
  // corner (the same sight test the guards use). Walls, floors and doors always show. Hidden guards still see you
  // and still hear you: only their drawing is switched off.
  const clearTo = (x, z) => !world.sightBlocked(P.x, P.z, x, z);
  const seesBox = (x, z, hw, hd) => clearTo(x, z) || clearTo(x - hw, z - hd) || clearTo(x + hw, z - hd)
    || clearTo(x - hw, z + hd) || clearTo(x + hw, z + hd);
  const terminalBox = terminals.map((t) => { const [w, d] = deskSize(t.face); return [t.x, t.z, w / 2, d / 2]; });
  // Each object's drawn parts go into one "body" group that can be switched off. Its lights stay in the scene and
  // only go dark, because adding or removing lights makes Three.js rebuild every material (a visible stutter).
  // Vision cones stay outside the body: a cone shows whenever you can see any part of it, even if its guard is hidden,
  // so a guard round a corner never sees you without warning.
  function wrapBody(obj) {
    const body = new THREE.Group();
    for (const ch of [...obj.children]) if (!ch.isLight && ch.name !== 'visionCone') body.add(ch);
    obj.add(body);
    obj.userData.body = body;
    obj.userData.lights = obj.children.filter((c) => c.isLight);
  }
  // Can you see any part of a cone? Tests the end and the middle of each ray (as cut by fitCone).
  function seesCone(cone, x, z, face) {
    const d = cone.userData.reach;
    if (!d) return false;
    for (let i = 0; i < CONE_RAYS; i++) {
      const a = face + cone.userData.rayAngle(i, CONE_RAYS), s = Math.sin(a), c = Math.cos(a);
      const end = Math.max(0, d[i] - 0.05);                       // just short of the wall it stopped at
      if (clearTo(x + s * end, z + c * end) || clearTo(x + s * end * 0.5, z + c * end * 0.5)) return true;
    }
    return false;
  }
  function setSeen(obj, on) {
    obj.userData.body.visible = on;
    for (const l of obj.userData.lights) {
      if (!on && l.intensity !== 0) { l.userData.saved = l.intensity; l.intensity = 0; }   // also catches a lamp the art changed meanwhile
      else if (on && l.intensity === 0 && l.userData.saved != null) { l.intensity = l.userData.saved; l.userData.saved = null; }
    }
  }
  for (const o of [...guards.map((g) => g.obj), ...cams.map((c) => c.obj), ...terminals.map((t) => t.obj), ...stairs.map((s) => s.obj)]) wrapBody(o);
  function updateSight() {
    for (const g of guards) {
      const on = seesBox(g.x, g.z, S.guardRadius, S.guardRadius);
      setSeen(g.obj, on);
      g.cone.visible = on || seesCone(g.cone, g.x, g.z, g.face);
    }
    for (const c of cams) {
      const on = seesBox(c.x, c.z, 0.3, 0.3);
      setSeen(c.obj, on);
      c.cone.visible = c.off <= 0 && (on || seesCone(c.cone, c.x, c.z, c.angle));
    }
    terminals.forEach((t, i) => setSeen(t.obj, seesBox(...terminalBox[i])));
    for (const s of stairs) {
      const on = seesBox(s.x, s.z, s.w / 2, s.d / 2);
      setSeen(s.obj, on);
      s.ring.visible = on || clearTo(s.sx, s.sz);
    }
    pad.visible = G.files >= terminals.length && seesBox(exit.x, exit.z, S.padRadius, S.padRadius);
  }
  // The player's drawn parts (not its lantern light, so blinking never makes Three.js rebuild its materials).
  const playerParts = player.children.filter((c) => !c.isLight);
  function syncObjects() {
    player.position.set(P.x, 0, P.z);
    player.rotation.y = P.face;
    const blinkOff = G.grace > 0 && Math.floor(G.grace * 8) % 2 === 1;   // blinks while detection cannot rise
    for (const m of playerParts) m.visible = !blinkOff;
    for (const g of guards) {
      g.obj.position.set(g.x, 0, g.z);
      g.obj.rotation.y = g.face;
      g.cone.userData.setAlert(g.sees ? Math.max(0.5, G.alert) : g.state === 'investigate' ? (g.fast ? 0.7 : 0.3) : 0);
      fitCone(g.cone, g.x, g.z, g.face, S.guardRange);
    }
    for (const c of cams) {
      c.obj.rotation.y = c.angle;
      c.cone.userData.setAlert(c.sees ? Math.max(0.5, G.alert) : 0);
      fitCone(c.cone, c.x, c.z, c.angle, S.camRange);
    }
    padMat.opacity = onPad() ? 0.9 : 0.35;
    updateSight();
  }

  const tmp = new THREE.Vector3();
  let lastPrompt = null;
  const aimEl = document.createElement('span');                  // marks the machine Ghost would go into
  aimEl.className = 'aim';
  aimEl.textContent = 'Q';
  marksEl.appendChild(aimEl);
  function updateHud() {
    hideBossHud();
    $('meterLabel').textContent = 'DETECTION';
    $('meterFill').style.width = `${(G.alert * 100).toFixed(1)}%`;
    $('meterFill').classList.toggle('high', G.alert > 0.6);
    const st = $('status');
    const searching = guards.some((g) => g.state === 'investigate'), hunted = guards.some((g) => g.fast);
    const [txt, cls] = G.seen ? ['Seen!', 'seen'] : hunted ? ['HUNTED', 'hunt'] : searching ? ['Searching', 'search']
      : G.hunt ? ['Alarm on', 'search'] : ['Hidden', ''];
    if (st.textContent !== txt) { st.textContent = txt; st.className = cls; }
    const [area] = LEVEL.areas.find(([, x1, x2, z1, z2]) => P.x >= x1 && P.x <= x2 && P.z >= z1 && P.z <= z2);
    $('files').textContent = area;
    const lost = !withYou(), lock = locks().find((d) => d.after < 0 || dist(P.x, P.z, ...d.stand) < 6);
    showQuest(lost ? 'plug Ghost into the socket in the lab' : lock ? `open the ${lock.after < 0 ? 'gate' : 'lock'} together with Ghost` : TEXT.goal[G.files][isUp() ? 1 : 0], questLeft);
    showStamina();
    const aim = G.job || G.sync ? null : trickTarget();
    showGhost(!aim ? '' : G.rest > 0 ? 'Resting' : `${isTouch() ? 'Tap me' : 'Q'}: ${aim.cone ? 'Cover the camera' : aim.label}`, G.job ? 1 : G.rest / GHOST.rest, !lost);
    showQte();
    aimEl.hidden = !aim || G.rest > 0;
    if (aim) {
      tmp.set(aim.x, aim.cone ? 3 : 2.3, aim.z).project(camera);
      aimEl.style.left = `${((tmp.x + 1) / 2) * window.innerWidth}px`;
      aimEl.style.top = `${((1 - tmp.y) / 2) * window.innerHeight}px`;
    }
    $('running').hidden = !(P.noisy && !G.hack);

    let prompt = '';
    const tap = document.body.classList.contains('touch') ? 'Tap' : 'Press';
    if (!G.hack) {
      const term = nearTerminal(), shut = doors.find((d) => !d.open && dist(P.x, P.z, d.x, d.z) < 2.5);
      if (G.sync) prompt = `${tap} E while the line is in Ghost's blue zone`;
      else if (term) prompt = `${tap} ${term.prompt}`;
      else if (nearStairs()) prompt = `${tap} ${nearStairs().prompt}`;
      else if (nearSocket()) prompt = `${tap} E to plug Ghost in`;
      else if (nearLock()) prompt = `${tap} E to open the lock with Ghost`;
      else if (nearPad()) prompt = 'Step onto the ring to get out';
      else if (shut) prompt = shut.prompt;
    }
    if (prompt !== lastPrompt) { promptEl.textContent = prompt; lastPrompt = prompt; }

    const w = window.innerWidth, h = window.innerHeight;
    for (const g of guards) {
      const mark = g.state === 'spot' || (g.state === 'investigate' && g.fast) ? '!' : g.state === 'investigate' ? '?' : '';
      tmp.set(g.x, 2.3, g.z).project(camera);
      const show = mark && g.obj.userData.body.visible && tmp.z < 1;   // no "?" or "!" for guards you cannot see
      g.mark.textContent = show ? mark : '';
      g.mark.className = mark === '!' ? 'x' : 'q';
      if (show) { g.mark.style.left = `${((tmp.x + 1) / 2) * w}px`; g.mark.style.top = `${((1 - tmp.y) / 2) * h}px`; }
    }
  }

  function updateCamera(dt) {
    const f = 1 - Math.exp(-S.cameraFollow * dt);
    camTarget.x += (P.x - camTarget.x) * f;
    camTarget.z += (P.z - camTarget.z) * f;
    view.zoom += (view.zoomGoal - view.zoom) * (1 - Math.exp(-S.zoomSmooth * dt));
    placeCamera();
  }

  // ---------------------------------------------------------------- quest list and distance
  let questShown = '';
  function showQuest(now, metres = Infinity) {                     // now: one short line, metres: how far it still is
    const line = now[0].toUpperCase() + now.slice(1), far = metres < Infinity ? `${Math.round(metres)} m` : '';
    const key = `${G.files}|${line}|${far}`;
    if (key === questShown) return;
    questShown = key;
    $('questNow').textContent = line;
    if (far) { const b = document.createElement('b'); b.textContent = far; $('questNow').append(' ', b); }
    $('questList').replaceChildren(...TEXT.quest.map((t, i) => {
      const li = document.createElement('li');
      li.textContent = t;
      li.className = i < G.files ? 'done' : i === G.files ? 'now' : '';
      return li;
    }));
  }

  let questLeft = Infinity;                                        // metres to walk on this floor
  function questStops() {                                          // the points the route goes through
    if (!withYou()) return [{ x: socket.sx, z: socket.sz }];
    const shut = locks().map((d) => ({ d, x: d.stand[0], z: d.stand[1], far: world.pathLength(P.x, P.z, ...d.stand) })).sort((a, b) => a.far - b.far)[0];
    if (shut && shut.far < Infinity) return shut.d.after < 0 ? [shut] : [...questVia(), shut];
    const t = terminals[G.files], to = t ? { x: t.sx, z: t.sz } : exit;
    if (isUp(to.z) !== isUp()) {                                   // the goal is on the other floor: the nearest stairs that are open
      const ways = stairs.filter((s) => isUp(s.sz) === isUp()).map((s) => ({ x: s.sx, z: s.sz, far: world.pathLength(P.x, P.z, s.sx, s.sz) }));
      ways.sort((a, b) => a.far - b.far);
      return ways.length && ways[0].far < Infinity ? [...questVia(), ways[0]] : [];
    }
    return [...questVia(), to];
  }
  const questVia = () => {                                         // only the points you have not passed yet
    const list = (LEVEL.guide[G.files] || []);
    return isUp() ? [] : list.filter((v) => !v.past(P.x, P.z));
  };
  function updateQuestDistance() {
    const stops = questStops();
    let x = P.x, z = P.z, left = 0;
    for (const s of stops) { left += world.pathLength(x, z, s.x, s.z); x = s.x; z = s.z; }
    questLeft = stops.length ? left : Infinity;
  }

  // ---------------------------------------------------------------- one Netrunner step (Leak waits meanwhile)
  function updateNet(dt) {
    if (G.lostT > 0) {                                             // caught: everything stands still in the glitch, then out
      nr.update(dt, {});
      if ((G.lostT -= dt) <= 0) exitNet(false, G.lostWhy);
      return;
    }
    updateHack(dt);
    let side = 0, fwd = 0, turn = 0, run = keys.has('ShiftLeft') || keys.has('ShiftRight');
    if (!G.hack) {
      if (keys.has('KeyA')) side -= 1;
      if (keys.has('KeyD')) side += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) fwd += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) fwd -= 1;
      if (keys.has('ArrowLeft')) turn += 1;                        // arrow keys turn, for playing without a mouse
      if (keys.has('ArrowRight')) turn -= 1;
      if (joy && joy.len > 0.15) { side = joy.x; fwd = -joy.y; if (joy.len > S.stickRun) run = true; }
    }
    run = staminaRun(dt, run && !!(fwd || side));
    P.noisy = run;
    const fire = !G.hack && (G.fireHeld || keys.has('KeyF') || touchFire);
    G.empFlyT = Math.max(0, (G.empFlyT || 0) - dt);
    const events = nr.update(dt, { fwd, side, turn, run, fire, frozen: !!G.hack });
    for (const e of events) {
      if (e.type === 'step') sfx.step();
      else if (e.type === 'shoot') sfx.shoot();
      else if (e.type === 'hitEnemy') { sfx.hitEnemy(); hitMark(); }
      else if (e.type === 'stun') { sfx.stun(); hitMark(); if (e.kind === 'dog') sayNow('GHOST', 'It is stunned for 5 seconds. Go!'); }
      else if (e.type === 'dogStun') { sfx.stun(); hitMark(); sayNow('GHOST', 'It is dazed for 3 seconds. Go!'); }
      else if (e.type === 'dogKill') handleBossKill();
      else if (e.type === 'hear') sfx.hear();
      else if (e.type === 'chase') sfx.alarm();
      else if (e.type === 'gear') sfx.hacked();
      else if (e.type === 'cage') { sfx.door(); sayNow('GHOST', 'The cage is open. Take the last gear.'); }
      else if (e.type === 'ready') { sfx.door(); sayNow('GHOST', nr.puzzleLevel != null ? 'All the gears. Crack the lock on the hole with E.' : 'The hole is open.'); }
      else if (e.type === 'ambush') { sfx.alarm(); sayNow('GHOST', 'More bots are coming out from behind the wooden wall. Get behind a pillar!'); }
      else if (e.type === 'fall') { sfx.caught(); sayNow('GHOST', 'You fell into a pit. Back to the start, and they noticed: more danger.'); }
      else if (e.type === 'hit' || e.type === 'shot') { sfx.wrong(); screenFx(`hurt ${e.from}`); }
      else if (e.type === 'trap') { sfx.wrong(); sfx.glitch(); screenFx('glitch'); }
      else if (e.type === 'alarm') { sfx.alarm(); screenFx('pulse'); sayNow('GHOST', SAYS.bossWake || 'Watchdog is awake! 60 seconds. Bring it down to open the hole!'); }
      else if (e.type === 'win') { if (G.depth < FILES.length - 1) nextFloor(); else exitNet(true); return; }
      else if (e.type === 'lose') {
        closeHackPanel();
        if (screenFx('glitch lost')) { sfx.glitch(); G.lostT = 0.5; G.lostWhy = e.why; } else exitNet(false, e.why);
        return;
      }
    }
    if (nr.state.seen) { G.seenT -= dt; if (G.seenT <= 0) { sfx.seen(nr.danger); G.seenT = 0.18; } }
    updateChat(dt);
  }
  function updateNetHud() {
    $('meterLabel').textContent = 'DANGER';
    $('meterFill').style.width = `${(nr.danger * 100).toFixed(1)}%`;
    $('meterFill').classList.toggle('high', nr.danger > 0.6);
    const [txt, cls] = nr.status();
    const el = $('status');
    if (el.textContent !== txt) { el.textContent = txt; el.className = cls; }
    $('files').textContent = `${nr.summary()} · Clarity ${G.clarity}`;
    showQuest(`floor ${nr.floor}: ${nr.task()}`);
    $('running').hidden = !(P.noisy && !G.hack);
    let prompt = '';
    const tap = isTouch() ? 'Tap' : 'Press';
    if (!G.hack) {
      prompt = nr.prompt(tap);
      if (!prompt && !isTouch() && !pointerLocked()) prompt = 'Click to look around, or drag. Then click or F to shoot. Esc pauses.';
    }
    if (prompt !== lastPrompt) { promptEl.textContent = prompt; lastPrompt = prompt; }
    for (const q of guards) q.mark.textContent = '';
    aimEl.hidden = $('qte').hidden = true;
    showStamina();
    const boss = nr.bossInfo ? nr.bossInfo() : null;
    const showBoss = !!boss && !G.hack;
    $('bossHud').hidden = !showBoss;
    $('bossSkills').hidden = !showBoss;
    document.body.classList.toggle('boss', showBoss);
    if (showBoss) {
      const secs = Math.max(0, Math.ceil(boss.timer));
      const timerEl = $('bossTimer');
      timerEl.textContent = `${secs}s`;
      timerEl.classList.toggle('urgent', boss.timer <= 15);
      $('bossHpText').textContent = `${Math.max(0, Math.ceil(boss.hp))} / ${boss.maxHp}`;
      const hpPct = boss.maxHp > 0 ? Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100)) : 0;
      $('bossHpFill').style.width = `${hpPct.toFixed(1)}%`;
      const [bTxt, bCls] = boss.stun > 0 ? ['STUNNED', 'stun']
        : boss.eating ? ['EATING', 'eat']
        : boss.surge > 0 ? ['2x SURGE', 'surge']
        : ['CHASING', ''];
      const stEl = $('bossState');
      if (stEl.textContent !== bTxt) { stEl.textContent = bTxt; stEl.className = bCls; }
      const updateSkill = (btnId, cdId, barId, sk, isEmp = false, activeSecs = 0) => {
        const btn = $(btnId), cdEl = $(cdId), barEl = $(barId);
        const active = !!sk.active;
        const cd = Math.max(0, sk.cd || 0);
        const maxCd = sk.maxCd || 1;
        const cooling = !active && cd > 0;
        const oob = isEmp && !active && !cooling && sk.inRange === false;
        btn.classList.toggle('active', active);
        btn.classList.toggle('cooling', cooling);
        btn.classList.toggle('oob', oob);
        cdEl.textContent = active ? (activeSecs > 0 ? `${Math.ceil(activeSecs)}s` : 'ACTIVE')
          : cooling ? `${Math.ceil(cd)}s`
          : oob ? 'FAR' : 'READY';
        const fill = active || !cooling ? 100 : Math.round(Math.max(0, Math.min(1, 1 - cd / maxCd)) * 100);
        barEl.style.width = `${fill}%`;
      };
      updateSkill('btnSkillDecoy', 'cdSkillDecoy', 'barSkillDecoy', boss.skills.decoy);
      updateSkill('btnSkillEmp', 'cdSkillEmp', 'barSkillEmp', boss.skills.emp, true);
      updateSkill('btnSkillSurge', 'cdSkillSurge', 'barSkillSurge', boss.skills.surge, false, boss.surge);
    }
    const rest = nr.ghostRest, out = !!nr.state.decoy;
    if (!out && !(G.empFlyT > 0)) netFriend.back();
    showGhost(G.hack || out || showBoss ? '' : rest > 0 ? 'Resting' : `${isTouch() ? 'Tap me' : 'Q'}: Draw them away`, rest, true);
  }

  const cutscene = createCutscene({
    scene, sun, player, guards, cams, start: LEVEL.stageStarts[0], fitCone,
    showAll: () => [...guards, ...cams, ...terminals, ...stairs].forEach((o) => setSeen(o.obj, true)),
    gameView: () => ({ position: camera.position, target: camTarget }),       // resetLevel has already placed it at the gate
  });

  resetLevel();
  setGod(TESTING);
  $('god').hidden = !TESTING;
  openMenu();
  $('btnNew').disabled = false;
  $('btnNew').textContent = 'New Game';
  // Get the materials ready first, then show the film: until then the menu is dark, but it already works.
  // On a computer that is too slow for it, the buttons would lag, so the menu keeps the still picture instead.
  let menuReady = false, menuStill = false;
  const menuGaps = [];
  function tooSlow(gap) {                                          // right after loading it is always slow, so skip 20 pictures, then take the middle one of 11. Over 600 ms: the browser is holding back a window you are not using
    if (menuGaps.length >= 31 || gap > 600) return false;
    menuGaps.push(gap);
    return menuGaps.length === 31 && menuGaps.slice(20).sort((a, b) => a - b)[5] > S.menuSlow;
  }
  const menuShow = () => { menuReady = true; };
  setTimeout(() => { if (G.mode === 'start') renderer.compileAsync(scene, camera).then(menuShow, menuShow); else menuShow(); }, 100);

  // Which song belongs to what is happening. None when you are caught.
  function updateMusic() {
    if (document.hidden) return;
    if (G.mode === 'start') music('ingame', 0.8);
    else if (G.mode === 'cutscene' && G.film === 'intro') music('ingame', 0.6);
    else if (G.mode === 'play' || G.mode === 'pause') {
      music('ingame', G.mode === 'pause' ? 0.4 : 1);
      if (G.hunt) loadSong('ending');                                 // you have everything: get the last song ready
    } else if (G.mode === 'credits' && G.film === 'caught') music('ingame', 0.6);
    else music(['choice', 'end', 'credits'].includes(G.mode) || (G.mode === 'cutscene' && G.film in ENDINGS) ? 'ending' : null);
  }

  let last = performance.now(), drawn = 0;
  renderer.setAnimationLoop((now) => {
    let dt = Math.min(Math.max(0, (now - last) / 1000), S.maxStep);
    if (G.slowT > 0) { G.slowT -= dt; dt *= 0.3; }                // slow motion (the boss falling)
    const cutDt = Math.min(0.5, Math.max(0, (now - last) / 1000));
    last = now;
    updateMusic();
    if (G.mode === 'credits') return;                                 // a black screen: nothing to draw
    if (G.mode === 'start') {                                         // the film behind the menu, at most 30 pictures a second
      if (!menuReady || menuStill || now - drawn < 30) return;
      if (tooSlow(now - drawn)) {
        menuStill = true;
        document.body.classList.remove('lit');
        document.body.classList.add('still');
        return;
      }
      friend.obj.visible = false;
      cutscene.update(Math.min(0.2, (now - drawn) / 1000));
      drawn = now;
      updateArt(now / 1000);
      showFronts(cutscene.camera);
      renderer.render(scene, cutscene.camera);
      document.body.classList.add('lit');                             // fades the film in
      return;
    }
    if (G.mode === 'cutscene') {                                      // its own clock: 60 seconds also on a slow computer
      placeCamera();
      friend.obj.visible = false;
      cutscene.update(cutDt);
      updateArt(now / 1000);
      showFronts(cutscene.playing ? cutscene.camera : camera);
      renderer.render(scene, cutscene.playing ? cutscene.camera : camera);
      return;
    }
    if (G.mode === 'pause' && now - drawn < 250) return;              // a still picture: 4 draws a second are enough
    drawn = now;
    if (G.mode === 'play' && G.inNet) {
      updateNet(dt);
      if (G.inNet) updateNetHud();
    } else if (G.mode === 'play') {
      updateGame(dt);
      updateQuestDistance();
      updateHud();
    }
    if (G.inNet) {                                                    // inside the terminal: draw the maze instead
      const n = nr.state, a = n.yaw + 0.42;                           // ahead of you, a little to the left
      netFriend.update(dt, n.x - Math.sin(a) * 2.6, 1.45, n.z - Math.cos(a) * 2.6, nr.camera, now / 1000, talk.talking);
      updateArt(now / 1000);
      renderer.render(nr.scene, nr.camera);
      return;
    }
    for (const d of doors) {                                          // open doors sink into the floor
      if (!d.open || !d.obj.visible) continue;
      d.obj.position.y -= dt * 2.5;
      if (d.obj.position.y < -d.h - 0.1) d.obj.visible = false;
    }
    syncObjects();
    updateCamera(dt);
    friend.obj.visible = withYou();
    friend.update(dt, P.x - 0.85, 1.35, P.z + 0.1, camera, now / 1000, talk.talking);
    updateArt(now / 1000);
    showFronts(camera);
    renderer.render(scene, camera);
  });

  window.gameStarted = true;
  if (window.loadTimeoutShown) { $('error').hidden = true; window.errorShown = false; }   // slow internet: the game did load after all
  window.game = { G, P, guards, cams, terminals, doors, world, view, nr, SETTINGS, cutscene, friend };
  if (HACK) goHack();
}

try {
  start();
} catch (e) {
  window.showError('The game could not start: ' + e.message);
}
