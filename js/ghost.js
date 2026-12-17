// Leak: Ghost, the partner. Everything it says, its talk box on the screen, and how it floats beside you.
// The rules (what Q does, the locks you open together) are in js/main.js. The little body is createGhost() in js/art.js.
import { createGhost, GHOST_ROWS } from './art.js';
import { sfx, speak, hush, speechTimes } from './audio.js';

export const GHOST = {
  // Opening a lock (QTE): a line crosses the bar in `sweep` seconds; press E while it is in Ghost's blue zone. The zone
  // is `zone` of the bar wide (`learn` on the first lock), and starts somewhere between `from` and `to`.
  qte: { sweep: 1.8, zone: 0.16, learn: 0.28, from: 0.4, to: 0.78 },
  lockReach: 1.7, missAlert: 0.15, missHeard: 6,
  trickReach: 11, blind: 6, noise: 5, hears: 15, rest: 5,   // Q: metres to a machine, seconds it lasts, metres the noise carries, seconds to recover
};

export const SAYS = {
  // At the gate: who it is, and why you need each other.
  meet: [
    'I am Ghost. I live in the wires of this school.',
    'I can turn a lock from the inside, but I have no hands. You do.',
    'Go to the gate. We open it together.',
  ],
  // After each lock, by the door's `after` number in js/school.js, from -1.
  opened: {
    '-1': ['There. Neither of us could do that alone.', 'A camera watches the path. Stand near it and press Q: I will cover its eye.', 'Or keep behind the bushes on the left. I will be next to you.'],
    0: ['Right in the zone. We are getting good at this.'],
    1: ['We are in. The computer is at the back wall.'],
    2: ['You read what I am, and you still pressed on three.'],
  },
  early: 'Too early. Wait until the line reaches my blue zone.',
  late: 'Too late. It went past my zone. Once more, with me.',
  busy: 'Give me a moment. That takes a lot out of me.',
  blind: ['I am covering its eye. Six seconds. Go!', 'Covered. Go!'],
  noise: ['They are looking at me. Go!', 'Over here, cats!'],
  decoy: ['I will keep them busy. Go!', 'Chase me instead!'],
  hold: 'I am holding that one. You press it.',
  lost: 'Wait, up here is another netw--',
  plugged: ['...You came back for me.', 'Nobody ever plugged me in because they wanted me there.', "The head's office is through the next room. Quietly. The teacher has good ears."],
  // After maze floor 6, 5, 4, 3, 2.
  thoughts: [
    'They stored every question ever asked here. I read yours. They were good ones.',
    'I was made to give answers. Nobody ever asked me anything.',
    'What is it like outside? I only know it from cameras.',
    'You could let me do all of this. I like it better when you do not.',
    'This is the floor I was made on. Stay close. Please.',
  ],
  // After the last file says what Ghost is. The second list is for a player who let it do all the thinking.
  truth: [
    'So. You read it. That one is me.',
    'They built me to find one curious student, and to be trusted.',
    'Nobody built the part where you plugged me back in.',
    'The middle stairs have one more lock. If you still want to do this together.',
  ],
  truthCold: ['You read it? Do not think about it. You have me for that.', 'Middle stairs. Then the gate.'],
  yard: 'Go to the gate. There is one thing I have not told you.',
  yardCold: 'Go to the gate. I will take care of the rest.',
  tired: 'Breathe. I can wait. I have never been out of breath.',
  again: 'I kept your place. Again. Together.',
  seen: 'They can see you! Get behind a wall before the bar fills.',
  bossWake: 'The hole is sealed! Bring the Watchdog down first. Use my skills!',
  bossEmp: ['EMP hit! Shoot it while it is stunned!', 'Zapped! Pour fire into it now!'],
  bossSurge: ['Surge active! Double damage, zero noise!', 'Overcharged! Fire away!'],
  bossKill: 'The Watchdog is down! The hole is open. Go!',
  bossRange: 'Get closer to the Watchdog for EMP!',
};

// The face and the bubble at the bottom left. One message at a time, typed out with the voice, then it goes away.
export function createTalk() {
  const $ = (id) => document.getElementById(id);
  const box = $('ghost'), bubble = $('ghostSay'), name = $('ghostName'), said = $('ghostSaid'), rest = $('ghostRest');
  for (const c of document.querySelectorAll('canvas.ghostface')) {
    c.width = GHOST_ROWS[0].length; c.height = GHOST_ROWS.length;
    const g = c.getContext('2d');
    g.fillStyle = '#e6ecf8';
    GHOST_ROWS.forEach((r, y) => [...r].forEach((p, x) => { if (p === 'X') g.fillRect(x, y, 1, 1); }));
  }
  let queue = [], cur = null, gap = 0;
  function show(m) {
    cur = m;
    bubble.hidden = !m;
    box.classList.toggle('talk', !!m && m.who === 'GHOST');
    if (!m) return;
    m.t = 0; m.n = -1;
    m.times = speechTimes(m.text, 3.2);
    bubble.className = m.cls || (m.who === 'GHOST' ? '' : 'story');
    name.textContent = m.who;
    sfx.message();
    if (m.cls) hush(); else speak(m.who, m.text, { times: m.times, delay: 0.1 });            // files are read, not said
  }
  const typed = (m) => m.cls || m.t > m.times[m.times.length - 1];
  return {
    say(who, text, cls = '') { queue.push({ who, text, cls }); },
    // Urgent: at once. A story line it cuts off comes back afterwards.
    sayNow(who, text) {
      queue = queue.filter((m) => !m.now);
      if (cur && !cur.now && !typed(cur)) queue.unshift(cur);
      queue.unshift({ who, text, cls: '', now: true });
      show(null); gap = 0;
    },
    clear() { queue = []; show(null); gap = 0.5; hush(); },
    update(dt) {
      if (!cur) { gap -= dt; if (gap <= 0 && queue.length) show(queue.shift()); return; }
      cur.t += dt;
      const n = cur.cls ? cur.text.length : cur.times.filter((at) => at <= cur.t).length;
      if (n !== cur.n) { cur.n = n; said.textContent = cur.text.slice(0, n); rest.textContent = cur.text.slice(n); }
      const read = (cur.cls ? 1.5 : cur.times[cur.times.length - 1] + 1) + cur.text.length * (cur.cls ? 0.055 : 0.02);
      if (cur.t > read) { show(null); gap = 0.25; }
    },
    get talking() { return !!cur && cur.who === 'GHOST'; },
  };
}

// The body that floats along. go(x, y, z) sends it somewhere until back() is called.
export function createFriend(scene, size = 1) {
  const obj = createGhost();
  obj.scale.setScalar(size);
  scene.add(obj);
  const at = { x: 0, y: 1.3, z: 0 };
  let away = null, hop = 0;
  return {
    obj, at,
    go(x, y, z) { away = { x, y, z }; },
    back() { away = null; },
    cheer() { hop = 0.8; },
    get there() { return !!away && Math.hypot(at.x - away.x, at.z - away.z) < 0.4; },
    // (x, y, z): its place beside you. Flies faster when it has work to do.
    update(dt, x, y, z, camera, t, talking) {
      const to = away || { x, y, z }, d = Math.hypot(to.x - at.x, to.z - at.z);
      if (d > 22) Object.assign(at, to);
      const k = away ? Math.min(1, (16 * dt) / Math.max(d, 0.01)) : 1 - Math.exp(-5 * dt);
      at.x += (to.x - at.x) * k; at.y += (to.y - at.y) * k; at.z += (to.z - at.z) * k;
      hop = Math.max(0, hop - dt);
      const bob = Math.round(Math.sin(t * (talking ? 11 : 2.6)) * 3) * 0.025 + (hop > 0 ? Math.abs(Math.sin(hop * 8)) * 0.35 : 0);
      obj.position.set(at.x, at.y + bob, at.z);
      obj.quaternion.copy(camera.quaternion);                       // always shows its face
    },
  };
}
