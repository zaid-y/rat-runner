// The computer in the middle of the main world. Using it opens Netrunner, which is a separate page.
import * as THREE from 'three';

const COMPUTER = {
  url: 'netrunner/index.html',
  deskWidth: 3, deskDepth: 1.4, deskHeight: 1,
  useDistance: 2.6,                                  // how close the player must be, from the desk's centre
  fadeMs: 600,
};

function box(w, h, d, color, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.7 }));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}

// Red lines on black, so the screen hints at the Netrunner walls.
function screenTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 160;
  const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 60; i++) {
    x.globalAlpha = 0.25 + Math.random() * 0.6;
    x.fillStyle = i % 5 ? '#ff1a2e' : '#3d5cff';
    x.fillRect(Math.random() * c.width, 0, 1 + Math.random() * 2, c.height);
  }
  x.globalAlpha = 1;
  x.fillStyle = '#000'; x.fillRect(28, 54, 200, 52);
  x.fillStyle = '#f2f2f2'; x.font = 'bold 30px monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('NETRUNNER', 128, 81);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createComputer(scene) {
  const { deskWidth: W, deskDepth: D, deskHeight: H } = COMPUTER;
  const group = new THREE.Group();                   // the screen faces +z, towards the start camera
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.64, 1.02), new THREE.MeshBasicMaterial({ map: screenTexture() }));
  screen.position.set(0, H + 0.85, -0.19);
  group.add(
    box(W, 0.12, D, 0x5b4a3a, 0, H - 0.06, 0),
    box(0.12, H - 0.12, D - 0.1, 0x45382c, -W / 2 + 0.1, (H - 0.12) / 2, 0),
    box(0.12, H - 0.12, D - 0.1, 0x45382c, W / 2 - 0.1, (H - 0.12) / 2, 0),
    box(0.6, 0.06, 0.4, 0x22252a, 0, H + 0.03, -0.28),
    box(0.14, 0.35, 0.1, 0x22252a, 0, H + 0.2, -0.3),
    box(1.8, 1.18, 0.1, 0x22252a, 0, H + 0.85, -0.25),
    box(1.1, 0.06, 0.36, 0x30343a, 0, H + 0.03, 0.35),
    box(0.4, 0.9, 0.9, 0x22252a, 1.2, H + 0.45, -0.1),
    screen,
  );
  const glow = new THREE.PointLight(0xff1a2e, 6, 6);
  glow.position.set(0, H + 0.9, 0.8);
  group.add(glow);
  scene.add(group);

  // A button rather than plain text, so it also works by touch.
  const prompt = document.createElement('button');
  prompt.id = 'use-computer';
  prompt.type = 'button';
  prompt.textContent = 'Press E to enter the computer';
  prompt.hidden = true;
  const fade = document.createElement('div');
  fade.id = 'fade';
  document.body.append(prompt, fade);

  let near = false, entering = false;
  function enter() {
    if (!near || entering) return;
    entering = true;
    prompt.hidden = true;
    fade.classList.add('on');
    setTimeout(() => { window.location.href = COMPUTER.url; }, COMPUTER.fadeMs);
  }
  prompt.addEventListener('click', enter);
  window.addEventListener('keydown', (e) => { if (e.code === 'KeyE' && !e.repeat) enter(); });
  // The browser's Back button can restore this page exactly as it was left: faded to black.
  window.addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    entering = false;
    fade.classList.remove('on');
  });

  return {
    // Push a round player of radius r out of the desk.
    collide(p, r) {
      const qx = THREE.MathUtils.clamp(p.x, -W / 2, W / 2), qz = THREE.MathUtils.clamp(p.z, -D / 2, D / 2);
      const dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz);
      if (d >= r) return;
      if (d > 1e-4) { p.x = qx + (dx / d) * r; p.z = qz + (dz / d) * r; }
      else p.z = D / 2 + r;
    },
    update(p, now) {
      near = Math.hypot(p.x, p.z) < COMPUTER.useDistance;
      prompt.hidden = !near || entering;
      glow.intensity = 6 + Math.sin(now / 300) * 1.5;
    },
    get entering() { return entering; },
  };
}
