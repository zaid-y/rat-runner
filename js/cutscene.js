// Leak: the cutscenes, played in the school itself. 'intro' (60 seconds, 8 shots) comes before a new game, 'caught' when
// you lose, and 'leak', 'delete' or 'ghost' when you win: one for each ending.
// It borrows the game's own guards, cameras, player and lamps and moves them by hand. Nothing here changes the rules:
// when one ends (or is skipped) the lamps are put back here, and main.js puts every piece back in its place.
// No lights are ever added or removed, because that makes Three.js rebuild every material (a visible stutter). Actors
// without a lamp of their own are lit by the lamps of guards who are not in the shot.
import * as THREE from 'three';
import { createStudent, createHead, createDeskScreen, createFloor, createWall, PALETTE } from './art.js';
import { sfx, speak, hush, speechTimes } from './audio.js';

const HEAD_AT = [6.9, -22.2], CAT_AT = [8.5, -22.4];                   // where they talk in the head's office
const UP = -60, PI = Math.PI, R90 = PI / 2;
const DUSK = 0x2b2a33, FOV = 35, AWAY = 500;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (k) => { k = clamp01(k); return k * k * (3 - 2 * k); };
const part = (t, a, b) => clamp01((t - a) / (b - a));

// Who says what, in seconds from the start, and how long each shot is.
const INTRO_LINES = [
  [1, 6.4, 'HEAD', 'From today, every student gets a free AI.'],
  [8.2, 13.2, '', 'Nobody asks questions any more.'],
  [14.6, 18, 'HEAD', 'If the AI thinks for them, they stop thinking.'],
  [18.3, 19.8, 'GUARD', 'And then?'],
  [20.2, 23.8, 'HEAD', 'Then they are easy to control.'],
  [26.6, 28.8, 'GUARD', "Who's there?"],
  [36.6, 39.2, 'GHOST', 'You heard it too, right?'],
  [39.8, 43.8, 'GHOST', 'The proof is on the school server. I can get you in.'],
  [44.8, 47.2, 'GHOST', 'Guards. Cameras.'],
  [49.2, 51.8, 'GHOST', "One server. Don't be seen."],
];
const OUT = [0.8, 3.6, '', 'You made it out.'];                        // every winning film starts with this shot
const MORNING = [14, 18.5, '', 'By morning, everyone has seen the files.'];
const THANKS = [21, 25.5, 'GHOST', 'Thank you. Everything went as planned.'];
const FILMS = {
  intro: { shots: [7, 7, 10, 5, 6, 9, 8, 8], lines: INTRO_LINES },
  caught: {
    shots: [5, 8, 7],
    lines: [
      [1.2, 4, 'GUARD', 'End of the line, kid.'],
      [5.8, 8.8, 'HEAD', 'Asking questions is a bad habit.'],
      [9.3, 12.6, 'HEAD', 'From tomorrow, the AI will think for you.'],
      [14.2, 18.6, '', 'Nobody asks questions any more.'],
    ],
  },
  leak: { shots: [5, 8, 7, 7], lines: [OUT, [6.2, 8, 'GHOST', 'Now. Press send.'], [9, 12.2, '', 'You press it.'], MORNING, THANKS] },
  delete: {
    shots: [5, 9, 8],
    lines: [
      OUT,
      [6.2, 8.6, 'GHOST', 'What are you doing? Stop.'],
      [10.2, 13.4, '', 'You delete every file. And Ghost.'],
      [15, 20.5, '', 'Nobody will ever know. But the thought is your own.'],
    ],
  },
  ghost: { shots: [5, 8, 7, 7], lines: [OUT, [6.2, 8.2, 'GHOST', 'You look tired.'], [8.8, 12.2, 'GHOST', 'Rest now. I pressed send for you.'], MORNING, THANKS] },
};

// gameView() gives { position, target } of the normal game camera at the start: the last shot ends exactly there.
export function createCutscene({ scene, sun, player, guards, cams, start, fitCone, showAll, gameView }) {
  const $ = (id) => document.getElementById(id);
  const box = $('cutscene'), words = $('cutWords'), dark = $('cutDark'), title = $('cutTitle');
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 300);
  const eye = new THREE.Vector3(), look = new THREE.Vector3();
  let film = null, starts = [], total = 0, onEnd = null;
  let playing = false, time = 0, shot = -1, line = null, typing = null, cast = null, before = null, cues = [];

  const cat = guards[0], cat2 = guards[1], spare = guards.slice(2, 5);  // spare: their bodies hide, their lamps light the set
  const put = (o, x, z, face) => { o.position.set(x, 0, z); if (face !== undefined) o.rotation.y = face; };
  function lampAt(i, x, y, z, strength, range, color = PALETTE.lantern) {
    const { obj } = spare[i], l = obj.userData.lights[0];
    put(obj, x, z, 0);
    l.position.set(0, y, 0);
    l.color.set(color);
    l.intensity = strength / Math.max(l.color.r, l.color.g, l.color.b);
    l.distance = range;
  }
  function cone(g, on, alert = 0) {
    g.cone.visible = on;
    if (!on) return;
    g.cone.userData.setAlert(alert);
    fitCone(g.cone, g.obj.position.x, g.obj.position.z, g.obj.rotation.y, g.cone.userData.range);
  }
  function cam(ax, ay, az, bx, by, bz) { eye.set(ax, ay, az); look.set(bx, by, bz); }
  // cue(t, fn): runs fn once, t seconds into the shot.
  const cue = (t, fn) => cues.push({ t, fn });
  const every = (from, to, gap, fn) => { for (let t = from; t < to; t += gap) cue(t, fn); };
  function daylight(strength, sky) {
    sun.intensity = strength;
    sun.color.set(strength > 0.5 ? 0xffe2b8 : 0xffffff);
    scene.background.set(sky); scene.fog.color.set(sky);
  }
  // Again at every shot: the game hides and shows guards by itself, also in the frame in which a film starts.
  function stageLights() {
    showAll();
    for (const g of spare) g.obj.userData.body.visible = false;
  }
  // Everyone leaves the stage, and it is night again.
  function clearStage() {
    for (const s of cast.students) { put(s, AWAY, AWAY); s.userData.setHead(0, 0); }
    put(cast.head, AWAY, AWAY);
    put(player, AWAY, AWAY);
    for (const g of guards) { put(g.obj, AWAY, AWAY); g.cone.visible = false; }
    for (const c of cams) c.cone.visible = false;
    for (const s of cast.screens) s.visible = false;
    daylight(before.sun, PALETTE.bg);
    dark.style.opacity = 0;
    title.hidden = true;
  }
  const hero = () => cast.students[0];

  // The dark room with Ghost's computer, from behind the hamster (close = 0) to over its shoulder (close = 1).
  const ROOM = AWAY - 300;
  function ghostRoom() { put(hero(), ROOM, 200.85, PI); cast.ghost.visible = true; }
  function ghostView(on, close, head = 0) {
    cast.ghost.userData.setOn(on);
    lampAt(0, ROOM - 0.1, 1.25, 200.45, on ? 2.6 : 1, 4, PALETTE.info);
    hero().userData.setHead(head, 0);
    const e = smooth(close);
    cam(ROOM + mix(1.7, 1, e), mix(1.75, 1.4, e), mix(202.3, 201.2, e), ROOM + 0.05, 1.02, 200);
  }

  const escape = { // Out through the gate and into the street
    enter() { every(0, 4.6, 0.26, () => sfx.step()); },
    frame(t, k) {
      put(hero(), mix(-18.4, -17.2, k), mix(17.5, 27.5, k), 0.12);
      hero().userData.setHead(0, 0);
      lampAt(0, hero().position.x + 0.6, 2, hero().position.z + 1.2, 6, 7);
      lampAt(1, -18.4, 2.6, 23.4, 4, 6);
      cam(mix(-14.6, -15.2, k), mix(0.9, 1.3, k), mix(29, 31.5, k), mix(-18.2, -17.4, k), mix(1.6, 1.1, k), mix(20, 27, k));
      dark.style.opacity = Math.max(1 - part(t, 0, 0.7), part(t, 4.5, 5));
    },
  };
  const morning = { // The students in the yard look up, all of them
    enter() {
      daylight(1.1, DUSK);
      cast.students.forEach((s, i) => put(s, -3 + (i % 3) * 3 + (i > 2 ? 0.7 : -0.7), i > 2 ? -3.2 : -5.2, 0.25 - (i % 3) * 0.25));
      put(cast.head, 0.4, -11, PI);                                  // the head of the school turns away
      lampAt(0, 0, 2.6, -7, 7, 9);
      cue(0.6, () => sfx.message()); cue(1, () => sfx.message()); cue(1.5, () => sfx.message());
    },
    frame(t, k) {
      cast.students.forEach((s, i) => s.userData.setHead(mix(0.35, -0.2, smooth(part(t, 1 + i * 0.35, 1.7 + i * 0.35))), 0));
      const e = smooth(k);
      cam(mix(-1.6, 1.2, e), mix(1.3, 2, e), mix(0.4, 2.6, e), 0, mix(1, 1.5, e), -6);
      dark.style.opacity = Math.max(1 - part(t, 0, 0.8), part(t, 6.4, 7));
    },
  };
  const thanks = { // Ghost has the last word
    enter() { ghostRoom(); put(hero(), AWAY, AWAY); cue(1, () => sfx.message()); cue(5.6, () => sfx.beat()); },
    frame(t) {
      ghostView(t > 0.9 && t < 5.6, 0);
      const e = smooth(t / 5.6);
      cam(ROOM, 1.12, mix(201.6, 200.75, e), ROOM, 1.06, 199.9);
      dark.style.opacity = t > 5.6 ? part(t, 5.8, 6.6) : 0;
    },
  };
  const FILM_PLAY = {
    caught: [
      { // Guards from both ends of the corridor
        enter() {
          every(0, 3, 0.45, () => sfx.step());
          cue(0.1, () => sfx.siren()); cue(1.1, () => sfx.siren());
        },
        frame(t) {
          const near = smooth(t / 3.4);
          put(hero(), 0.4, -16.6, 0.2 + Math.sin(t * 2.4) * 0.5 * (1 - near));
          hero().userData.setHead(0.3 * near, 0);
          put(cat.obj, mix(-6.5, -1.3, near), -16.1, R90); cone(cat, true, 1);
          put(cat2.obj, mix(7.5, 2.1, near), -16.1, -R90); cone(cat2, true, 1);
          lampAt(0, 0.4, 2, -15.4, 6, 6);
          lampAt(1, -2.4, 1.8, -15.6, 4, 5, PALETTE.danger);
          lampAt(2, 3.2, 1.8, -15.6, 4, 5, PALETTE.danger);
          cam(mix(2.6, 1.3, near), mix(3.4, 2.5, near), mix(-10.2, -11.6, near), 0.4, 0.75, -16.4);
          dark.style.opacity = Math.max(1 - part(t, 0, 0.4), part(t, 4.6, 5));
        },
      },
      { // The head's office
        enter() {
          put(cast.head, HEAD_AT[0], HEAD_AT[1] + UP, 0.7);
          put(hero(), 8.3, -20.4 + UP, angle(8.3, -20.4, ...HEAD_AT));
          put(cat.obj, 9.5, -21.2 + UP, angle(9.5, -21.2, 8.3, -20.4));
          lampAt(0, 7.5, 2, -20.2 + UP, 9, 7);
          every(0, 7, 2.4, () => sfx.hum());
        },
        frame(t, k) {
          cast.head.rotation.y = angle(...HEAD_AT, 8.3, -20.4) + Math.round(Math.sin(t * 1.1) * 2) / 12;
          hero().userData.setHead(mix(-0.2, 0.4, smooth(part(t, 4.6, 6))), 0);
          const e = smooth(k);
          cam(mix(9.6, 9, e), mix(1.9, 1.6, e), mix(-18.4, -18.9, e) + UP, 7.4, mix(1, 1.15, e), -21.8 + UP);
          dark.style.opacity = Math.max(1 - part(t, 0, 0.5), part(t, 7.5, 8));
        },
      },
      { // The classroom again. This time the hamster does not look up
        enter() {
          classroom();
          every(0.3, 6, 0.5, () => sfx.key());
        },
        frame(t, k) {
          const e = smooth(k);
          cam(mix(-18.6, -17.6, e), mix(1.5, 1.9, e), mix(-25.4, -25.6, e), -19.8, 0.95, -23);
          hero().userData.setHead(mix(-0.15, 0.4, smooth(part(t, 2.4, 3.6))), 0);
          dark.style.opacity = Math.max(1 - part(t, 0, 0.6), part(t, 5.9, 6.8));
        },
      },
    ],
    leak: [
      escape,
      {
        enter() { ghostRoom(); cue(1, () => sfx.message()); cue(5, () => sfx.key()); cue(5.2, () => sfx.hacked()); },
        frame(t) { ghostView(t > 0.9, t / 8, 0.25 * smooth(part(t, 4.2, 4.9))); dark.style.opacity = Math.max(1 - part(t, 0, 0.7), part(t, 7.5, 8)); },
      },
      morning, thanks,
    ],
    delete: [
      escape,
      {
        enter() { ghostRoom(); cue(1, () => sfx.message()); cue(4.2, () => sfx.key()); cue(4.5, () => sfx.reset()); },
        frame(t) {
          ghostView(t > 0.9 && t < 4.5 && !(t > 3.4 && Math.floor(t * 12) % 3 === 0), t / 9);      // it flickers, then goes out
          dark.style.opacity = Math.max(1 - part(t, 0, 0.7), part(t, 8.4, 9));
        },
      },
      { // Home, down the empty street
        enter() { every(0.2, 7.4, 0.5, () => sfx.step()); },
        frame(t, k) {
          const x = mix(-14, -5, k);
          put(hero(), x, 31, R90);
          hero().userData.setHead(mix(0.2, -0.2, smooth(part(t, 3, 4.4))), 0);
          lampAt(0, x + 1, 2.2, 31.6, 6, 7);
          lampAt(1, -18.4, 2.6, 23.4, 4, 6);
          cam(x + mix(2.6, 4.6, k), mix(1, 1.7, k), mix(34.5, 36.5, k), x + 0.3, mix(0.9, 1.5, k), 29.5);
          dark.style.opacity = Math.max(1 - part(t, 0, 0.8), part(t, 7, 8));
        },
      },
    ],
    ghost: [
      escape,
      {
        enter() { ghostRoom(); cue(1, () => sfx.message()); cue(3.7, () => sfx.message()); cue(5.4, () => sfx.hacked()); },
        frame(t) { ghostView(t > 0.9, t / 8, 0.5 * smooth(part(t, 1.4, 3.4))); dark.style.opacity = Math.max(1 - part(t, 0, 0.7), part(t, 7.5, 8)); },
      },
      morning, thanks,
    ],
  };
  function classroom() {                                             // everyone at a computer, and the same word on every screen
    daylight(0.45, DUSK);
    const xs = [-19.8, -22, -17.6];
    cast.students.forEach((s, i) => {
      const x = xs[i % 3], z = i > 2 ? -21.5 : -24;
      put(s, x, z + 0.95, PI);
      s.userData.setHead(0.35, 0);
      const d = cast.screens[i];
      d.visible = true;
      d.position.set(x, 0.75, z - 0.1);
    });
    lampAt(0, -21, 1.5, -23.5, 4, 5); lampAt(1, -18.6, 1.5, -23.5, 4, 5); lampAt(2, -19.8, 1.6, -20.9, 4, 6);
  }

  FILM_PLAY.intro = [
    { // 1. The gift: the head of the school speaks at the flagpole
      enter() {
        daylight(1, DUSK);
        put(cast.head, 0, -11.2, 0);
        cast.students.forEach((s, i) => put(s, -3 + (i % 3) * 3 + (i > 2 ? 0.7 : -0.7), i > 2 ? -3.2 : -5.2, PI));
        lampAt(0, 0, 2.6, -9.4, 9, 9);
        sfx.hum();
        cue(0.8, () => sfx.choice());
        cue(3.6, () => sfx.hum());
      },
      frame(t, k) {
        cast.head.rotation.y = Math.round(Math.sin(t * 1.3) * 3) / 10;
        const e = smooth(k);
        cam(mix(5, 2.6, e), mix(9.5, 2.3, e), mix(7, 0.6, e), 0, mix(2.4, 1.2, e), mix(-8, -11, e));
        camera.zoom = mix(1, 1.7, e);
        dark.style.opacity = 1 - part(t, 0, 0.8);
      },
    },
    { // 2. Same answer: the same word on every screen, and one hamster looks up
      enter() {
        classroom();
        every(0.2, 6.6, 0.5, () => sfx.key());
      },
      frame(t) {
        if (t < 3.4) {
          const e = t / 3.4;
          cam(mix(-22.6, -19.2, e), 2, -18.8, mix(-21.6, -19.4, e), 0.9, -23.2);
        } else {
          const e = smooth((t - 3.4) / 3.6);
          cam(mix(-17.6, -18.6, e), 1.5, -25.5, mix(-19.4, -19.75, e), mix(0.95, 1.05, e), -23.1);
          hero().userData.setHead(mix(0.35, -0.25, smooth(part(t, 4.4, 5.2))), -0.5 * smooth(part(t, 5, 6)));
        }
      },
    },
    { // 3. The secret: upstairs, outside the head's office
      enter() {
        put(hero(), 3.35, -17 + UP, PI - 0.35);
        put(cast.head, HEAD_AT[0], HEAD_AT[1] + UP, 0.8);
        put(cat.obj, CAT_AT[0], CAT_AT[1] + UP, angle(...CAT_AT, ...HEAD_AT));
        lampAt(0, 7.5, 2, -20.6 + UP, 9, 7);
        lampAt(1, 4.6, 1.5, -17.3 + UP, 2.2, 3.5);
        every(0, 9, 2.4, () => sfx.hum());
      },
      frame(t, k) {
        const e = smooth(k);
        cast.head.rotation.y = 0.8 + Math.round(Math.sin(t * 1.1) * 2) / 10;
        hero().userData.setHead(0, 0.25 * smooth(part(t, 6, 7)));
        cam(mix(2.9, 3.3, e), mix(1.75, 1.6, e), mix(-14.2, -15.1, e) + UP, 5.4, mix(0.95, 1.1, e), -22 + UP);
        camera.zoom = mix(1, 1.35, e);
      },
    },
    { // 4. One step: the guard hears it
      enter() {
        put(hero(), 3.35, -17 + UP, PI - 0.35);
        put(cast.head, HEAD_AT[0], HEAD_AT[1] + UP, 0.8);
        put(cat.obj, CAT_AT[0], CAT_AT[1] + UP, angle(...CAT_AT, ...HEAD_AT));
        lampAt(0, 7.5, 2, -20.6 + UP, 9, 7);
        lampAt(1, 4.6, 1.2, -16 + UP, 3.5, 4);
        cue(1.1, () => sfx.loudStep());
        cue(2.2, () => sfx.hear());
      },
      frame(t) {
        if (t < 1.9) {
          const back = smooth(part(t, 0.5, 1.1)) * 0.55;
          put(hero(), 3.35 + back * 0.35, -17 + UP + back);
          cam(5, 0.4, -15 + UP, 3.45, 0.32, -16.8 + UP);
        } else {
          const from = angle(...CAT_AT, ...HEAD_AT), to = angle(...CAT_AT, 4.9, -18);
          cat.obj.rotation.y = from + turn(from, to) * smooth(part(t, 2.3, 2.9));
          cone(cat, true, part(t, 2.6, 3.4));
          cam(5.4, 1.5, -18.5 + UP, 8, mix(1.15, 1.3, part(t, 1.9, 5)), -22.4 + UP);
          camera.zoom = mix(1, 1.35, smooth(part(t, 2.9, 4.6)));
        }
      },
    },
    { // 5. Run: down the corridor with the light just behind
      enter() {
        every(0, 5.1, 0.24, () => sfx.step());
        every(0.2, 5, 1.1, () => sfx.siren());
      },
      frame(t) {
        const x = 8 - t * 4.6, z = -16 + UP;
        put(hero(), x, z, -R90);
        hero().userData.setHead(0, 0);
        put(cat.obj, x + 4.6 - t * 0.15, z - 0.5, -R90 + Math.sin(t * 3) * 0.3);
        cone(cat, true, 1);
        lampAt(0, x - 1.6, 1.6, z + 0.5, 4, 5);
        lampAt(1, x + 3, 1.8, z, 4, 5, PALETTE.danger);
        cam(x - 3.4, 0.75, z + 1, x + 0.4, 0.85, z - 0.1);
        dark.style.opacity = t > 5.2 ? 1 : 0;
      },
    },
    { // 6. Ghost: a dark room, and a message nobody asked for
      enter() {
        put(hero(), AWAY - 300, 200.85, PI);
        const s = cast.ghost;
        s.visible = true;
        cue(1.6, () => sfx.message());
        cue(4.8, () => sfx.message());
      },
      frame(t) {
        const x = AWAY - 300, on = t > 1.5;
        cast.ghost.userData.setOn(on);
        lampAt(0, x - 0.1, 1.25, 200.45, on ? 2.6 : 1, 4, PALETTE.info);
        if (t < 4.7) {
          const e = smooth(t / 4.7);
          cam(x + mix(2.2, 1.5, e), mix(1.45, 1.3, e), 198.3, x - 0.05, 0.95, 200.7);
          hero().userData.setHead(on ? 0 : 0.3, 0);
        } else {
          const e = smooth((t - 4.7) / 4.3);
          cam(x + mix(1.7, 1.2, e), mix(1.75, 1.5, e), mix(202.3, 201.4, e), x + 0.05, 1.02, 200);
        }
        dark.style.opacity = Math.max(1 - part(t, 0.2, 1), part(t, 8.6, 9));
      },
    },
    { // 7. The target: guards, a camera, and the server
      enter() {
        cue(0.8, () => sfx.beat()); cue(2, () => sfx.beat()); cue(3.2, () => sfx.beat());
        cue(5.1, () => sfx.beat()); cue(6.4, () => sfx.beat()); cue(7.3, () => sfx.beat());
      },
      frame(t) {
        if (t < 5) {
          const e = smooth(t / 5);
          sun.intensity = 0.4;                                        // a little moonlight, to see the yard
          put(cat.obj, mix(-12, -5, t / 5), -4, R90); cone(cat, true);
          put(cat2.obj, mix(-5, -11, t / 5), 13.6, -R90); cone(cat2, true);
          for (const [g, r] of [[cat, 5], [cat2, 5]]) { const l = g.obj.userData.lights[0]; l.distance = r; l.intensity = before.lamp; }
          const c = cams[0];
          c.obj.rotation.y = -R90 + Math.sin(t * 1.1) * 0.7;
          c.cone.visible = true;
          c.cone.userData.setAlert(0);
          fitCone(c.cone, c.x, c.z, c.obj.rotation.y, c.cone.userData.range);
          lampAt(0, -14, 3.2, 12, 5, 8);
          cam(mix(-19, -11, e), mix(7.5, 9, e), mix(27, 18, e), mix(-11.5, -8, e), 0.5, mix(10, 0, e));
        } else {
          if (cat.obj.position.x < AWAY) for (const g of [cat, cat2]) { put(g.obj, AWAY, AWAY); cone(g, false); }
          cams[0].cone.visible = false;
          sun.intensity = before.sun;
          const e = smooth((t - 5) / 3);
          lampAt(0, -21, 2.2, -21 + UP, 3.5, 6, PALETTE.info);
          lampAt(1, -20, 1.6, -23.6 + UP, 4, 4.5, PALETTE.danger);
          cam(mix(-21.4, -20.4, e), mix(2.1, 1.5, e), mix(-18.7, -21.8, e) + UP, -20, 1.2, -25 + UP);
        }
        dark.style.opacity = Math.max(1 - part(t, 0, 0.4), part(t, 7.7, 8));
      },
    },
    { // 8. The gate: the title, and the camera becomes the game's own
      enter() {
        put(player, start.x, start.z, start.face);
        cue(0.4, () => sfx.door());
        cue(1, () => { title.hidden = false; sfx.beat(); });
        cue(5, () => { title.hidden = true; });
      },
      frame(t) {
        const e = smooth(part(t, 3.2, 7.8)), v = gameView();
        eye.set(start.x + 1.1, 1.3, start.z + 5.2).lerp(v.position, e);
        look.set(start.x + 0.4, 1.25, start.z - 5).lerp(v.target, e);
        dark.style.opacity = 1 - part(t, 0, 0.8);
        box.classList.toggle('open', t > 6.6);                      // the black bars slide away
      },
    },
  ];

  function update(dt) {
    if (!playing) return;
    time += dt;
    if (time >= total) { stop(); return; }
    let i = shot < 0 ? 0 : shot;
    while (i < film.shots.length - 1 && time >= starts[i + 1]) i++;
    if (i !== shot) {
      shot = i;
      cues = [];
      stageLights();
      clearStage();
      film.play[i].enter();
    }
    const t = time - starts[i];
    for (const c of cues) if (!c.done && t >= c.t) { c.done = true; c.fn(); }
    camera.zoom = 1;
    film.play[i].frame(t, t / film.shots[i]);
    // On an upright phone the picture widens, so the actors stay inside. The intro ends in the game's own view.
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const wide = aspect < 1.2 ? Math.min(70, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(FOV) / 2) * 1.2 / aspect))) : FOV;
    camera.fov = film.toGame && i === film.shots.length - 1 ? mix(wide, FOV, smooth(part(t, 3.2, 7.8))) : wide;
    camera.aspect = aspect;
    camera.position.copy(eye);
    camera.lookAt(look);
    camera.updateProjectionMatrix();
    const now = film.lines.find(([a, b]) => time >= a && time < b) || null;
    if (now !== line) {
      line = now;
      words.textContent = '';
      typing = null;
      if (now) {
        if (now[2]) { const b = document.createElement('b'); b.textContent = now[2]; words.append(b); }
        // The letters appear with the voice. The ones still to come are there but unseen, so the line does not move.
        const said = document.createElement('span'), rest = document.createElement('span');
        rest.style.visibility = 'hidden';
        words.append(said, rest);
        typing = { said, rest, text: now[3], from: now[0], times: speechTimes(now[3], (now[1] - now[0]) * 0.7), n: -1 };
        speak(now[2], now[3], { times: typing.times });
        words.className = now[2].toLowerCase();
      }
    }
    cast.head.scale.y = line && line[2] === 'HEAD' && typing.n < typing.text.length ? 1 + 0.02 * Math.round(Math.sin(time * 18)) : 1;   // it bobs while it talks
    if (typing) {
      const n = typing.times.filter((at) => at <= time - typing.from).length;
      if (n !== typing.n) {
        typing.n = n;
        typing.said.textContent = typing.text.slice(0, n);
        typing.rest.textContent = typing.text.slice(n);
      }
    }
  }

  function play(name, done) {
    if (playing) return;
    film = { ...FILMS[name], play: FILM_PLAY[name], toGame: name === 'intro' };
    starts = film.shots.map((_, i) => film.shots.slice(0, i).reduce((a, b) => a + b, 0));
    total = film.shots.reduce((a, b) => a + b, 0);
    onEnd = done;
    const lamps = guards.map(({ obj }) => obj.userData.lights[0]);
    showAll();
    before = {
      sun: sun.intensity, lamp: lamps[0].intensity,
      lamps: lamps.map((l) => ({ l, p: l.position.clone(), c: l.color.clone(), i: l.intensity, d: l.distance })),
    };
    const set = new THREE.Group();                                  // made new each time: art.js forgets pieces that leave the scene
    cast = { set, students: Array.from({ length: 6 }, createStudent), head: createHead(), screens: Array.from({ length: 6 }, () => createDeskScreen('yes')) };
    const room = new THREE.Group(), floor = createFloor(7, 7), wall = createWall(7, 2, 0.4), desk = createDeskScreen('ghost', true);
    wall.position.set(0, 0, -2.6);
    cast.ghost = desk;
    room.add(floor, wall, desk);
    room.position.set(AWAY - 300, 0, 200);
    set.add(...cast.students, cast.head, ...cast.screens, room);
    scene.add(set);
    playing = true; time = 0; shot = -1; line = null;
    words.textContent = '';
    box.classList.remove('open');
    box.hidden = false;
  }
  function stop(skipped = false) {                                  // the end, or Skip
    if (!playing) return;
    playing = false;
    hush();
    clearStage();
    for (const { l, p, c, i, d } of before.lamps) { l.position.copy(p); l.color.copy(c); l.intensity = i; l.distance = d; }
    sun.color.set(0xffffff);
    scene.remove(cast.set);
    cast = null;
    box.hidden = true;
    onEnd(skipped);
  }
  return { camera, play, stop, update, get playing() { return playing; }, get time() { return time; }, seek(t) { time = t; } };
}

const angle = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
