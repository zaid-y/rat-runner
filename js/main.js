// Box Platform: a box player on a large empty platform, with a third-person camera you turn by dragging.
import * as THREE from 'three';
import { createComputer } from './computer.js';

const SETTINGS = {
  platformSize: 100, platformThick: 0.6,
  playerStartZ: 5,                                   // start in front of the computer, which stands at the centre
  playerSize: 1, playerSpeed: 4, response: 25,       // response: how fast the box reaches its wanted speed (per second)
  turnSpeed: 12,                                     // how fast the box turns to face where it moves
  cameraPitchDeg: 55, cameraPitchMinDeg: 20, cameraPitchMaxDeg: 80,
  cameraFov: 35, viewWidth: 30,                      // viewWidth: units shown across the screen at the box
  cameraFollow: 6,                                   // higher = camera catches up faster
  mouseSensitivity: 0.005, touchSensitivity: 0.008,  // radians turned per pixel dragged
  invertY: false,
  zoomMinDist: 5, zoomMaxFactor: 2,                  // closest distance in units; farthest = start distance x this
  wheelZoomSpeed: 0.0015, zoomSmooth: 10,            // zoom per wheel pixel; higher = zoom settles faster
  maxPixelRatio: 2, maxStep: 0.1,
};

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
    window.showError('Your browser or graphics card does not support WebGL, so the 3D view cannot run.');
    return;
  }
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, SETTINGS.maxPixelRatio));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  const canvas = renderer.domElement;
  document.body.prepend(canvas);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1c1f24);

  // Lights. The sun moves with the camera target so the box always has a sharp shadow.
  scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  const sunOffset = new THREE.Vector3(-8, 20, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 60 });
  scene.add(sun, sun.target);

  // Platform: top surface at y = 0.
  const P = SETTINGS.platformSize;
  const platform = new THREE.Mesh(
    new THREE.BoxGeometry(P, SETTINGS.platformThick, P),
    new THREE.MeshStandardMaterial({ color: 0x8a8f96, roughness: 0.9 }),
  );
  platform.position.y = -SETTINGS.platformThick / 2;
  platform.receiveShadow = true;
  scene.add(platform);

  // Faint grid: thin lines every unit, slightly darker lines every 10 units.
  const fine = new THREE.GridHelper(P, P, 0x82878e, 0x82878e);
  fine.position.y = 0.005;
  const coarse = new THREE.GridHelper(P, P / 10, 0x6f747b, 0x6f747b);
  coarse.position.y = 0.01;
  scene.add(fine, coarse);

  // Player box, with a small dark nose on its front so you can see which way it faces.
  const size = SETTINGS.playerSize;
  const player = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(size, size, size),
    new THREE.MeshStandardMaterial({ color: 0xe8d36a, roughness: 0.6 }),
  );
  body.castShadow = true;
  const nose = new THREE.Mesh(
    new THREE.BoxGeometry(size * 0.4, size * 0.25, size * 0.2),
    new THREE.MeshStandardMaterial({ color: 0x3a3320, roughness: 0.6 }),
  );
  nose.position.set(0, size * 0.15, size * 0.55);   // the box faces +z in its own space
  nose.castShadow = true;
  player.add(body, nose);
  player.position.set(0, size / 2, SETTINGS.playerStartZ);
  player.rotation.y = Math.PI;                        // start facing away from the camera
  scene.add(player);
  const vel = new THREE.Vector2();
  const computer = createComputer(scene);

  // Camera orbit: yaw spins round the box, pitch is the angle looking down.
  const camera = new THREE.PerspectiveCamera(SETTINGS.cameraFov, 1, 0.1, 300);
  const deg = THREE.MathUtils.degToRad;
  const view = { yaw: 0, pitch: deg(SETTINGS.cameraPitchDeg), dist: 30, baseDist: 30, zoom: 1, zoomGoal: 1 };
  const camTarget = new THREE.Vector3(0, 0, SETTINGS.playerStartZ);

  // Zoom is a factor of the start distance, kept between zoomMinDist units and zoomMaxFactor x the start.
  const clampZoom = (z) => THREE.MathUtils.clamp(z, SETTINGS.zoomMinDist / view.baseDist, SETTINGS.zoomMaxFactor);

  function placeCamera() {
    view.dist = view.baseDist * view.zoom;
    const c = Math.cos(view.pitch);
    camera.position.set(
      camTarget.x + Math.sin(view.yaw) * c * view.dist,
      camTarget.y + Math.sin(view.pitch) * view.dist,
      camTarget.z + Math.cos(view.yaw) * c * view.dist,
    );
    camera.lookAt(camTarget);
    sun.position.copy(camTarget).add(sunOffset);
    sun.target.position.copy(camTarget);
  }
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, SETTINGS.maxPixelRatio));
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // Start distance so that viewWidth units fit across the screen at the box.
    const halfV = deg(SETTINGS.cameraFov) / 2;
    view.baseDist = SETTINGS.viewWidth / (2 * Math.tan(halfV) * camera.aspect);
    view.zoom = clampZoom(view.zoom);
    view.zoomGoal = clampZoom(view.zoomGoal);
    placeCamera();
  }
  window.addEventListener('resize', resize);
  resize();

  // Mouse and touch. Hold the left or right button (or one finger) and drag to turn.
  // The wheel or a two-finger pinch zooms.
  const pointers = new Map();          // pointer id -> last screen position
  let drag = null, pinch = null;
  const SENS = { mouse: SETTINGS.mouseSensitivity, pen: SETTINGS.mouseSensitivity, touch: SETTINGS.touchSensitivity };
  const gap = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();                                            // the wheel must not scroll or zoom the page
    const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
    view.zoomGoal = clampZoom(view.zoomGoal * Math.exp(px * SETTINGS.wheelZoomSpeed));
  }, { passive: false });

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && (drag || (e.button !== 0 && e.button !== 2))) return;
    e.preventDefault();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('dragging');
    if (pointers.size === 2) { drag = null; pinch = { gap: gap(), zoom: view.zoomGoal }; }
    else if (pointers.size === 1) drag = { id: e.pointerId, sens: SENS[e.pointerType] || SETTINGS.mouseSensitivity };
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (pinch && pointers.size >= 2) {
      view.zoomGoal = clampZoom(pinch.zoom * (pinch.gap / gap()));     // fingers apart = zoom in
    } else if (drag && drag.id === e.pointerId) {
      view.yaw -= dx * drag.sens;
      view.pitch += (SETTINGS.invertY ? -dy : dy) * drag.sens;
      view.pitch = THREE.MathUtils.clamp(view.pitch, deg(SETTINGS.cameraPitchMinDeg), deg(SETTINGS.cameraPitchMaxDeg));
    }
  });
  function endPointer(e) {
    if (!pointers.delete(e.pointerId)) return;
    if (drag && drag.id === e.pointerId) drag = null;
    if (pinch && pointers.size < 2) {
      pinch = null;
      const [id, p] = [...pointers.entries()][0] || [];           // the finger left on the screen turns again
      if (p) drag = { id, sens: SENS[p.type] || SETTINGS.mouseSensitivity };
    }
    if (!pointers.size) canvas.classList.remove('dragging');
  }
  function endAllPointers() {
    pointers.clear(); drag = null; pinch = null;
    canvas.classList.remove('dragging');
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('lostpointercapture', endPointer);

  // Keyboard input. Keys release when the window loses focus so the box never runs away.
  const keys = new Set();
  const GAME_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight'];
  window.addEventListener('keydown', (e) => {
    if (GAME_KEYS.includes(e.code)) e.preventDefault();
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  const releaseAll = () => { keys.clear(); endAllPointers(); };
  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });

  function update(dt) {
    let side = 0, fwd = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) side -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) side += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) fwd += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) fwd -= 1;
    if (computer.entering) side = fwd = 0;
    const len = Math.hypot(side, fwd) || 1;
    side /= len; fwd /= len;

    // Turn the keys into a ground direction based on the camera: W always moves away from it.
    const s = Math.sin(view.yaw), c = Math.cos(view.yaw);
    const mx = -s * fwd + c * side, mz = -c * fwd - s * side;

    const k = Math.min(1, SETTINGS.response * dt);
    vel.x += (mx * SETTINGS.playerSpeed - vel.x) * k;
    vel.y += (mz * SETTINGS.playerSpeed - vel.y) * k;
    const edge = P / 2 - size / 2;
    player.position.x = THREE.MathUtils.clamp(player.position.x + vel.x * dt, -edge, edge);
    player.position.z = THREE.MathUtils.clamp(player.position.z + vel.y * dt, -edge, edge);
    computer.collide(player.position, size * 0.6);
    if (Math.abs(player.position.x) === edge) vel.x = 0;
    if (Math.abs(player.position.z) === edge) vel.y = 0;

    // Face the way the keys point, turning smoothly the short way round.
    if (mx || mz) {
      const want = Math.atan2(mx, mz);
      let diff = want - player.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      player.rotation.y += diff * Math.min(1, SETTINGS.turnSpeed * dt);
    }

    // Smooth follow and smooth zoom that do not depend on frame rate.
    const f = 1 - Math.exp(-SETTINGS.cameraFollow * dt);
    camTarget.x += (player.position.x - camTarget.x) * f;
    camTarget.z += (player.position.z - camTarget.z) * f;
    view.zoom += (view.zoomGoal - view.zoom) * (1 - Math.exp(-SETTINGS.zoomSmooth * dt));
    placeCamera();
  }

  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(Math.max(0, (now - last) / 1000), SETTINGS.maxStep);
    last = now;
    update(dt);
    computer.update(player.position, now);
    renderer.render(scene, camera);
  });

  window.gameStarted = true;
  window.game = { scene, camera, player, view, SETTINGS };
}

try {
  start();
} catch (e) {
  window.showError('The 3D view could not start: ' + e.message);
}
