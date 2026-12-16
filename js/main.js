// Leak: a small stealth game. Hack 3 terminals, then hold E at the uplink without being caught.
import * as THREE from 'three';
import {
  createPlayer, createGuard, createSecurityCam, createVisionCone, createTerminal,
  createWall, createDoor, createUplink, createFloor, setupAtmosphere, updateArt, PALETTE, PIXEL_HEIGHT,
} from './art.js';
import { LEVEL } from './level.js';
import { createWorld } from './world.js';
import { createPuzzle, PUZZLE_RULES } from './puzzle.js';
import { unlockAudio, sfx } from './audio.js';

const deg = THREE.MathUtils.degToRad;

const SETTINGS = {
  platformSize: 100, bodyRadius: 0.45, guardRadius: 0.4,
  walkSpeed: 4, sneakSpeed: 2, response: 25, turnSpeed: 12,      // response: how fast you reach your wanted speed
  stickSneak: 0.6,                                               // touch stick pushed less than this = sneak
  guardSpeed: 2.5, huntSpeed: 3.2, guardTurn: 4, guardTurnFast: 8, // turn speeds in radians per second
  guardRange: 8, guardAngleDeg: 60, hearRange: 4, guardWait: 0.8,
  lookAroundTime: 2.5, lookTurn: 1.6, investigateMax: 12, repathTime: 0.15,
  camRange: 10, camAngleDeg: 50, camSweepDeg: 90, camSweepTime: 4, camAlertGap: 1.5, camCallRange: 40,
  fillTime: 1, drainTime: 2,                                     // detection bar: seconds to fill / to empty
  terminalStand: 1, hackRange: 1.3, uplinkStand: 1.8, padRadius: 0.75, uploadTime: 12,   // pad = 1.5 wide ring
  stepEvery: 0.4, chatGap: 2.4,
  cameraPitchDeg: 55, cameraPitchMinDeg: 20, cameraPitchMaxDeg: 80,
  cameraFov: 35, viewWidth: 30, cameraFollow: 6,
  mouseSensitivity: 0.005, touchSensitivity: 0.008, invertY: false,
  zoomMinDist: 5, zoomMaxFactor: 2, zoomMaxDist: 60, wheelZoomSpeed: 0.0015, zoomSmooth: 10,   // past ~60 the fog hides everything
  maxStep: 0.1,
};
const S = SETTINGS;

const INTRO = [
  'You heard it too, right? The university and the government want everyone hooked on AI, so people stop thinking for themselves.',
  'The proof is on 3 terminals in this building. Copy all 3, then send everything out from the uplink.',
];
const FILES = [
  { text: '"Project Easy Answer": every student gets a free AI that writes their homework and answers every question.',
    ghost: 'See? They want you to stop thinking. The next door is open.' },
  { text: '"Trust Report": after one year, people believe AI answers over their own teachers.',
    ghost: 'Cameras sweep slowly. Wait until they look away.' },
  { text: '"Project GHOST": a government persuasion AI. Task: guide one curious student to leak these files, so every critic looks like a criminal.',
    ghost: '...You were not meant to open that one. Forget it. Get to the uplink.' },
];
const ENDINGS = {
  leak: {
    title: 'The files are out',
    text: 'By morning the files are everywhere. People argue, share them and ask their AI what it all means. One last message arrives: "Thank you. Everything went as planned. - Ghost"',
    question: 'Did you wake the country up, or do exactly what the machine wanted?',
  },
  delete: {
    title: 'The uplink goes dark',
    text: 'You wipe every file. Nobody learns about the plan, or about Ghost. You walk home through the cold night, thinking for yourself.',
    question: 'Was staying silent the right choice?',
  },
};
const PUZZLE_HELP = 'squares to link 3 in a row. Each square shows its chance of working. Red squares are risky.';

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
  scene.add(createFloor(S.platformSize, S.platformSize));
  const world = createWorld(LEVEL, { radius: S.bodyRadius });

  // ---------------------------------------------------------------- build the level
  for (const w of [...LEVEL.walls, ...LEVEL.cover]) {
    const m = createWall(w.w, w.h, w.d);
    m.position.set(w.x, 0, w.z);
    scene.add(m);
  }
  const doors = LEVEL.doors.map((d) => {
    const obj = createDoor(d.w, d.h, d.d);
    obj.position.set(d.x, 0, d.z);
    scene.add(obj);
    return { ...d, obj, open: false };
  });
  const place = (obj, x, z, face) => { obj.position.set(x, 0, z); obj.rotation.y = face; scene.add(obj); return obj; };
  const terminals = LEVEL.terminals.map((t, i) => ({
    ...t, i, done: false, obj: place(createTerminal(), t.x, t.z, t.face),
    sx: t.x + Math.sin(t.face) * S.terminalStand, sz: t.z + Math.cos(t.face) * S.terminalStand,
  }));
  const U = LEVEL.uplink;
  const uplink = {
    obj: place(createUplink(), U.x, U.z, U.face),
    sx: U.x + Math.sin(U.face) * S.uplinkStand, sz: U.z + Math.cos(U.face) * S.uplinkStand,
  };
  // The pad you stand on to upload: a plain ring on the floor, 1.5 units wide. It lights up while you are on it.
  const padMat = new THREE.MeshBasicMaterial({ color: PALETTE.info, transparent: true, opacity: 0.4, depthWrite: false });
  const pad = new THREE.Mesh(new THREE.RingGeometry(S.padRadius - 0.15, S.padRadius, 24).rotateX(-Math.PI / 2), padMat);
  pad.position.set(uplink.sx, 0.04, uplink.sz);
  scene.add(pad);
  const marksEl = $('marks');
  const guards = LEVEL.guards.map((def) => {
    const obj = createGuard();
    const cone = createVisionCone(S.guardRange, S.guardAngleDeg);
    obj.add(cone);
    scene.add(obj);
    const mark = document.createElement('span');
    marksEl.appendChild(mark);
    return { path: def.path, obj, cone, mark, x: 0, z: 0, face: 0 };
  });
  const cams = LEVEL.cameras.map((c, i) => {
    const obj = createSecurityCam();
    const cone = createVisionCone(S.camRange, S.camAngleDeg);
    obj.add(cone);
    place(obj, c.x, c.z, c.face);
    return { ...c, obj, cone, phase: i * 1.7, angle: c.face, sees: false, alertCd: 0 };
  });
  const player = createPlayer();
  scene.add(player);
  const P = { x: 0, z: 0, vx: 0, vz: 0, face: 0, sneak: false, noisy: false };

  // ---------------------------------------------------------------- camera: orbit, follow and zoom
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
  const SENS = { mouse: S.mouseSensitivity, pen: S.mouseSensitivity, touch: S.touchSensitivity };
  const gap = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  const useTouch = () => document.body.classList.add('touch');
  if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) useTouch();

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
    view.zoomGoal = clampZoom(view.zoomGoal * Math.exp(px * S.wheelZoomSpeed));
  }, { passive: false });
  canvas.addEventListener('pointerdown', (e) => {
    unlockAudio();
    if (e.pointerType === 'touch') useTouch();
    if (e.pointerType === 'mouse' && (drag || (e.button !== 0 && e.button !== 2))) return;
    e.preventDefault();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('dragging');
    if (pointers.size === 2) { drag = null; pinch = { gap: gap(), zoom: view.zoomGoal }; }
    else if (pointers.size === 1) drag = { id: e.pointerId, sens: SENS[e.pointerType] || S.mouseSensitivity };
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (pinch && pointers.size >= 2) {
      view.zoomGoal = clampZoom(pinch.zoom * (pinch.gap / gap()));
    } else if (drag && drag.id === e.pointerId) {
      view.yaw -= dx * drag.sens;
      view.pitch += (S.invertY ? -dy : dy) * drag.sens;
      view.pitch = THREE.MathUtils.clamp(view.pitch, deg(S.cameraPitchMinDeg), deg(S.cameraPitchMaxDeg));
    }
  });
  function endPointer(e) {
    if (!pointers.delete(e.pointerId)) return;
    if (drag && drag.id === e.pointerId) drag = null;
    if (pinch && pointers.size < 2) {
      pinch = null;
      const [id, p] = [...pointers.entries()][0] || [];
      if (p) drag = { id, sens: SENS[p.type] || S.mouseSensitivity };
    }
    if (!pointers.size) canvas.classList.remove('dragging');
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('lostpointercapture', endPointer);

  // ---------------------------------------------------------------- touch stick, E button and code buttons
  const stick = $('stick'), knob = $('knob'), btnE = $('btnE');
  let joy = null, touchE = false;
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
  btnE.addEventListener('pointerdown', (e) => { e.preventDefault(); unlockAudio(); touchE = true; if (G.mode === 'play') interact(); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) btnE.addEventListener(ev, () => { touchE = false; });

  // ---------------------------------------------------------------- keyboard
  const keys = new Set();
  const GAME_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'Space', 'ShiftLeft', 'ShiftRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  const MOVE_CURSOR = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  window.addEventListener('keydown', (e) => {
    unlockAudio();
    if (GAME_KEYS.includes(e.code) || (G.hack && e.code === 'Enter')) e.preventDefault();
    keys.add(e.code);
    if (e.repeat) return;
    const go = e.code === 'Enter' || e.code === 'Space';
    if (G.mode === 'start' && go) beginGame(false);
    else if (G.mode === 'caught' && (go || e.code === 'KeyR')) beginGame(true);
    else if (G.mode === 'end' && go) beginGame(false);
    else if (G.mode === 'choice') {
      if (e.code === 'Digit1' || e.code === 'Numpad1') chooseEnding('leak');
      if (e.code === 'Digit2' || e.code === 'Numpad2') chooseEnding('delete');
    } else if (G.mode === 'play') {
      if (G.hack) {
        if (MOVE_CURSOR[e.code]) moveCursor(...MOVE_CURSOR[e.code]);
        else if (go) tryCell(G.hack.cursor);
        else if (e.code === 'KeyR') resetPuzzle();
        else if (e.code === 'Escape' || e.code === 'KeyE') leaveHack();
      } else if (e.code === 'KeyE') interact();
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  function releaseAll() {
    keys.clear(); pointers.clear(); drag = null; pinch = null; touchE = false; endJoy();
    canvas.classList.remove('dragging');
  }
  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });

  // ---------------------------------------------------------------- screens and chat
  const hud = $('hud'), hackEl = $('hack'), gridEl = $('grid'), chatEl = $('chat'), promptEl = $('prompt');
  const SCREENS = ['start', 'caught', 'choice', 'ending'];
  const showScreen = (id) => SCREENS.forEach((s) => { $(s).hidden = s !== id; });
  const onClick = (id, fn) => $(id).addEventListener('click', (e) => { e.currentTarget.blur(); unlockAudio(); fn(); });
  onClick('btnStart', () => beginGame(false));
  onClick('btnRetry', () => beginGame(true));
  onClick('btnAgain', () => beginGame(false));
  onClick('btnLeak', () => chooseEnding('leak'));
  onClick('btnDelete', () => chooseEnding('delete'));

  let chatQueue = [], chatT = 0;
  const say = (who, text, cls = '') => chatQueue.push({ who, text, cls });
  const sayNow = (who, text) => { chatQueue.unshift({ who, text, cls: '' }); chatT = 0; };   // urgent: skips the queue
  function clearChat() { chatQueue = []; chatT = 0.6; chatEl.textContent = ''; }
  function updateChat(dt) {
    chatT -= dt;
    if (chatT > 0 || !chatQueue.length) return;
    const m = chatQueue.shift(), p = document.createElement('p'), b = document.createElement('b');
    if (m.cls) p.className = m.cls;
    b.textContent = m.who;
    p.append(b, document.createTextNode(m.text));
    chatEl.appendChild(p);
    while (chatEl.children.length > 4) chatEl.firstChild.remove();
    [...chatEl.children].forEach((c, i, all) => c.classList.toggle('old', i < all.length - 2));
    sfx.message();
    chatT = S.chatGap;
  }

  // ---------------------------------------------------------------- game state
  const G = { mode: 'start' };

  // fromCheckpoint: caught after reaching the upload, so keep the 3 hacked terminals and the upload done so far,
  // and start at the room 4 door. This stays true for every retry until a full new game.
  function resetLevel(fromCheckpoint = false, keepUpload = 0) {
    Object.assign(G, {
      alert: 0, files: 0, hack: null, upload: keepUpload, hunt: false, time: 0, seen: false, warned: false,
      stepT: 0, seenT: 0, sirenT: 0, upT: 0, knownX: 0, knownZ: 0, ping: false, uploading: false,
      checkpoint: false, fromCheckpoint,
    });
    const s = fromCheckpoint ? LEVEL.checkpoint : LEVEL.playerStart;
    Object.assign(P, { x: s.x, z: s.z, vx: 0, vz: 0, face: s.face, sneak: false, noisy: false });
    player.position.set(P.x, 0, P.z);
    player.rotation.y = P.face;
    for (const d of doors) {
      d.open = fromCheckpoint;
      d.obj.position.y = fromCheckpoint ? -d.h - 0.2 : 0;
      d.obj.visible = !fromCheckpoint;
    }
    world.setDoors(doors.map((d) => d.open));
    for (const t of terminals) {
      t.done = fromCheckpoint;
      t.puzzle = null;
      t.obj.userData.setState(fromCheckpoint ? 'done' : 'locked');
    }
    if (fromCheckpoint) G.files = terminals.length;
    uplink.obj.userData.setProgress(G.upload);
    for (const g of guards) {
      const [x, z] = g.path[0], [x2, z2] = g.path[1 % g.path.length];
      Object.assign(g, { x, z, face: angleTo(x, z, x2, z2), wp: 0, wait: 0, state: 'patrol', fast: false, sees: false,
        heardT: -1, next: null, repath: 0, tx: x, tz: z, arrived: false, look: 0, timer: 0, lookDir: 1, stuckT: 0, sx: x, sz: z });
    }
    for (const c of cams) { c.sees = false; c.alertCd = 0; }
    hackEl.hidden = true;
    document.body.classList.remove('hacking');
    camTarget.set(P.x, 0, P.z);
    view.yaw = 0;
    view.pitch = deg(S.cameraPitchDeg);
    syncObjects();
  }

  function beginGame(retry) {
    const fromCheckpoint = retry && G.checkpoint;
    resetLevel(fromCheckpoint, fromCheckpoint ? G.upload : 0);
    showScreen(null);
    hud.hidden = false;
    G.mode = 'play';
    clearChat();
    const sneakTip = document.body.classList.contains('touch')
      ? 'Push the stick only a little to sneak. Guards hear footsteps within 4 m.'
      : 'Hold Shift to sneak. Guards hear footsteps within 4 m.';
    if (fromCheckpoint) say('GHOST', 'You still have all 3 files. Upload a bit, then run and hide. The uplink keeps your progress.');
    else if (retry) say('GHOST', 'Again. Stay out of their sight. ' + sneakTip);
    else { INTRO.forEach((t) => say('GHOST', t)); say('GHOST', sneakTip + ' Walls block their view.'); }
  }

  const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
  const nearTerminal = () => terminals.find((t) => !t.done && dist(P.x, P.z, t.sx, t.sz) < S.hackRange);
  const onPad = () => G.files === terminals.length && dist(P.x, P.z, uplink.sx, uplink.sz) < S.padRadius;
  const nearPad = () => G.files === terminals.length && dist(P.x, P.z, uplink.sx, uplink.sz) < S.padRadius + 1.5;

  // ---------------------------------------------------------------- hacking: the node puzzle
  // Each terminal keeps its own puzzle, so leaving with Esc and coming back keeps the squares as they were.
  const isTouch = () => document.body.classList.contains('touch');
  function interact() {
    if (G.hack) { leaveHack(); return; }
    const t = nearTerminal();
    if (!t) return;
    if (!t.puzzle) t.puzzle = createPuzzle(t.i);
    const open = t.puzzle.cells.findIndex((c) => c.state === 'open');
    G.hack = { t, p: t.puzzle, cursor: Math.max(0, open), resetT: 0, winT: 0 };
    t.obj.userData.setState('hacking');
    $('hackNum').textContent = t.i + 1;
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
    const fail = c.risky ? PUZZLE_RULES.riskyFailAlert : PUZZLE_RULES.failAlert;
    info.className = c.risky && c.state === 'open' ? 'risky' : '';
    if (h.resetT > 0) info.textContent = 'Resetting...';
    else if (p.won) info.textContent = 'Linked! Copying the file...';
    else if (c.state === 'ok') info.textContent = 'This square works. Link 3 in a row.';
    else if (c.state === 'dead') info.textContent = 'This square failed. Pick another one.';
    else info.textContent = `${c.risky ? 'RISKY: ' : ''}${pct(c.chance)} chance it works. If it fails: +${pct(fail)} detection.`;
    const stuck = !p.won && !p.canStillWin();
    const btn = $('btnReset');
    btn.classList.toggle('glow', stuck);
    btn.textContent = stuck ? `No line left: Reset (+${pct(PUZZLE_RULES.resetAlert)})` : `Reset (+${pct(PUZZLE_RULES.resetAlert)} detection)`;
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
        G.alert = Math.min(1, G.alert + r.alert);
        sfx.wrong();
        const cls = r.risky ? 'bad' : 'wrong';
        hackEl.classList.add(cls);
        setTimeout(() => hackEl.classList.remove(cls), 300);
      }
      if (r.won) h.winT = 0.6;                                   // show the line for a moment, then copy the file
    }
    renderHack();
  }
  function resetPuzzle() {
    const h = G.hack;
    if (!h || h.resetT > 0 || h.p.won) return;
    G.alert = Math.min(1, G.alert + PUZZLE_RULES.resetAlert);
    h.resetT = PUZZLE_RULES.resetTime;
    sfx.reset();
    renderHack();
  }
  function updateHack(dt) {
    const h = G.hack;
    if (!h) return;
    if (h.resetT > 0) { h.resetT -= dt; if (h.resetT <= 0) { h.p.reset(); renderHack(); } }
    if (h.winT > 0) { h.winT -= dt; if (h.winT <= 0) completeHack(); }
  }
  function closeHackPanel() {
    G.hack = null;
    hackEl.hidden = true;
    document.body.classList.remove('hacking');
  }
  function leaveHack() {
    const h = G.hack;
    if (!h) return;
    if (h.p.won) { completeHack(); return; }
    if (h.resetT > 0) h.p.reset();                               // the reset was already paid for
    if (!h.t.done) h.t.obj.userData.setState('locked');
    closeHackPanel();
  }
  function completeHack() {
    const t = G.hack.t;
    t.done = true;
    t.obj.userData.setState('done');
    closeHackPanel();
    G.files++;
    sfx.hacked();
    say(`FILE ${t.i + 1}`, FILES[t.i].text, 'file');
    say('GHOST', FILES[t.i].ghost);
    doors.forEach((d) => { if (d.after === t.i && !d.open) { d.open = true; sfx.door(); } });
    world.setDoors(doors.map((d) => d.open));
  }
  const puzzleButton = (id, fn) => {
    $(id).addEventListener('pointerdown', (e) => e.preventDefault());
    $(id).addEventListener('click', () => { unlockAudio(); if (G.mode === 'play' && G.hack) fn(); });
  };
  puzzleButton('btnReset', resetPuzzle);
  puzzleButton('btnLeave', leaveHack);
  function startHunt() {
    G.hunt = true;
    sfx.alarm();
    sayNow('GHOST', 'Alarm! While you upload, every guard knows where you are. Run and hide when they come; the upload keeps its progress.');
  }
  function caught() {
    leaveHack();
    G.checkpoint = G.hunt || G.fromCheckpoint;                     // reached the upload: keep the files and progress
    G.mode = 'caught';
    sfx.caught();
    $('caughtText').textContent = G.checkpoint
      ? `Security has you. You keep your 3 files and the upload so far (${Math.round(G.upload * 100)}%), and start again at the uplink room door.`
      : 'Security has you. The files stay hidden.';
    showScreen('caught');
  }
  function chooseEnding(kind) {
    if (G.mode !== 'choice') return;
    G.mode = 'end';
    const e = ENDINGS[kind];
    $('endTitle').textContent = e.title;
    $('endText').textContent = e.text;
    $('endQuestion').textContent = e.question;
    hud.hidden = true;
    sfx.ending(kind === 'leak');
    showScreen('ending');
  }

  // ---------------------------------------------------------------- player
  function updatePlayer(dt) {
    let side = 0, fwd = 0, sneak = keys.has('ShiftLeft') || keys.has('ShiftRight');
    if (!G.hack) {
      if (keys.has('KeyA') || keys.has('ArrowLeft')) side -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) side += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) fwd += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) fwd -= 1;
      if (joy && joy.len > 0.15) { side = joy.x; fwd = -joy.y; if (joy.len < S.stickSneak) sneak = true; }
    }
    const len = Math.hypot(side, fwd);
    if (len > 0) { side /= len; fwd /= len; }
    // W always moves away from the camera.
    const s = Math.sin(view.yaw), c = Math.cos(view.yaw);
    const mx = -s * fwd + c * side, mz = -c * fwd - s * side;
    const speed = sneak ? S.sneakSpeed : S.walkSpeed;
    const k = Math.min(1, S.response * dt);
    P.vx += (mx * speed - P.vx) * k;
    P.vz += (mz * speed - P.vz) * k;
    P.x += P.vx * dt;
    P.z += P.vz * dt;
    world.pushCircle(P, S.bodyRadius);
    const edge = S.platformSize / 2 - S.bodyRadius;
    P.x = THREE.MathUtils.clamp(P.x, -edge, edge);
    P.z = THREE.MathUtils.clamp(P.z, -edge, edge);
    P.sneak = sneak;
    P.noisy = !sneak && Math.hypot(P.vx, P.vz) > 1;

    let want = null;
    if (G.hack) want = angleTo(P.x, P.z, G.hack.t.x, G.hack.t.z);
    else if (mx || mz) want = Math.atan2(mx, mz);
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
    const heard = P.noisy && dist(g.x, g.z, P.x, P.z) < S.hearRange;
    if (G.hunt && g.sees) chase(g, P.x, P.z);
    else if (G.hunt && G.ping) chase(g, G.knownX, G.knownZ);       // the alarm tells every guard where you are
    else if (g.sees) { if (g.state === 'patrol') sfx.hear(); g.state = 'spot'; g.tx = P.x; g.tz = P.z; }
    else if (g.state === 'spot') investigate(g, g.tx, g.tz);       // lost you: check where you were last
    else if (heard && G.hunt) chase(g, P.x, P.z);
    else if (heard) investigate(g, P.x, P.z);

    let gx = 0, gz = 0, speed = 0, want = null, turn = S.guardTurn;
    if (g.state === 'patrol') {
      const [wx, wz] = g.path[g.wp];
      if (dist(g.x, g.z, wx, wz) < 0.2) {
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
    world.pushCircle(g, S.guardRadius);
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
    c.sees = world.canSee(c.x, c.z, c.angle, S.camRange, camHalf, P.x, P.z);
    c.alertCd -= dt;
    if (c.sees && c.alertCd <= 0 && !G.hunt) {                       // call the closest guard who can walk here
      let best = null, bd = S.camCallRange;
      for (const g of guards) {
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
    updateHack(dt);
    // After the alarm, uploading or being seen tells every guard where you are.
    G.ping = G.hunt && (G.uploading || G.seen);
    if (G.ping) { G.knownX = P.x; G.knownZ = P.z; }
    for (const c of cams) updateCam(c, dt);
    for (const g of guards) updateGuard(g, dt);
    separateGuards();

    G.seen = guards.some((g) => g.sees) || cams.some((c) => c.sees);
    G.alert = THREE.MathUtils.clamp(G.alert + (G.seen ? dt / S.fillTime : -dt / S.drainTime), 0, 1);
    if (G.seen) {
      G.seenT -= dt;
      if (G.seenT <= 0) { sfx.seen(G.alert); G.seenT = 0.18; }
      if (!G.warned) { G.warned = true; sayNow('GHOST', 'They can see you! Get behind a wall before the bar fills.'); }
    }
    if (G.alert >= 1) { caught(); return; }

    // Upload: hold E on the pad. Stepping off pauses it and keeps the progress.
    G.uploading = (keys.has('KeyE') || touchE) && !G.hack && onPad();
    if (G.uploading) {
      if (!G.hunt) startHunt();
      G.upload = Math.min(1, G.upload + dt / S.uploadTime);
      uplink.obj.userData.setProgress(G.upload);
      G.upT -= dt;
      if (G.upT <= 0) { sfx.upload(G.upload); G.upT = 0.2; }
      if (G.upload >= 1) { G.mode = 'choice'; sfx.choice(); showScreen('choice'); }
    }
    const chased = guards.some((g) => g.fast);
    if (G.uploading || chased) { G.sirenT -= dt; if (G.sirenT <= 0) { sfx.siren(); G.sirenT = 1.2; } }
    updateChat(dt);
  }

  // ---------------------------------------------------------------- drawing and display
  function syncObjects() {
    player.position.set(P.x, 0, P.z);
    player.rotation.y = P.face;
    for (const g of guards) {
      g.obj.position.set(g.x, 0, g.z);
      g.obj.rotation.y = g.face;
      g.cone.userData.setAlert(g.sees ? Math.max(0.5, G.alert) : g.state === 'investigate' ? (g.fast ? 0.7 : 0.3) : 0);
    }
    for (const c of cams) {
      c.obj.rotation.y = c.angle;
      c.cone.userData.setAlert(c.sees ? Math.max(0.5, G.alert) : 0);
    }
    padMat.opacity = onPad() ? 0.9 : 0.35;
  }

  const tmp = new THREE.Vector3();
  let lastPrompt = null;
  function updateHud() {
    $('meterFill').style.width = `${(G.alert * 100).toFixed(1)}%`;
    $('meterFill').classList.toggle('high', G.alert > 0.6);
    const st = $('status');
    const searching = guards.some((g) => g.state === 'investigate'), hunted = guards.some((g) => g.fast);
    const [txt, cls] = G.seen ? ['Seen!', 'seen'] : hunted ? ['HUNTED', 'hunt'] : searching ? ['Searching', 'search']
      : G.hunt ? ['Alarm on', 'search'] : ['Hidden', ''];
    if (st.textContent !== txt) { st.textContent = txt; st.className = cls; }
    $('files').textContent = `Files ${G.files} / ${terminals.length}`;
    $('sneak').hidden = !(P.sneak && !G.hack);

    let prompt = '';
    const tap = document.body.classList.contains('touch') ? 'Tap' : 'Press';
    const pct = `${Math.round(G.upload * 100)}%`;
    if (!G.hack) {
      if (nearTerminal()) prompt = `${tap} E to hack this terminal`;
      else if (onPad()) prompt = G.upload > 0 ? `Hold E to upload: ${pct}` : `Hold E to upload the files (${S.uploadTime} s in total)`;
      else if (nearPad()) prompt = `Step onto the ring to upload${G.upload > 0 ? ` (${pct} done)` : ''}`;
      else if (doors.some((d) => !d.open && dist(P.x, P.z, d.x, d.z) < 2.5)) prompt = 'Locked. Hack the terminal in this room to open it.';
    }
    if (prompt !== lastPrompt) { promptEl.textContent = prompt; lastPrompt = prompt; }

    const w = window.innerWidth, h = window.innerHeight;
    for (const g of guards) {
      const mark = g.state === 'spot' || (g.state === 'investigate' && g.fast) ? '!' : g.state === 'investigate' ? '?' : '';
      tmp.set(g.x, 2.3, g.z).project(camera);
      const show = mark && tmp.z < 1;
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

  resetLevel();
  showScreen('start');

  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(Math.max(0, (now - last) / 1000), S.maxStep);
    last = now;
    if (G.mode === 'play') {
      updateGame(dt);
      updateHud();
    }
    for (const d of doors) {                                          // open doors sink into the floor
      if (!d.open || !d.obj.visible) continue;
      d.obj.position.y -= dt * 2.5;
      if (d.obj.position.y < -d.h - 0.1) d.obj.visible = false;
    }
    syncObjects();
    updateCamera(dt);
    updateArt(now / 1000);
    renderer.render(scene, camera);
  });

  window.gameStarted = true;
  if (window.loadTimeoutShown) { $('error').hidden = true; window.errorShown = false; }   // slow internet: the game did load after all
  window.game = { G, P, guards, cams, terminals, doors, world, view, SETTINGS };
}

try {
  start();
} catch (e) {
  window.showError('The game could not start: ' + e.message);
}
