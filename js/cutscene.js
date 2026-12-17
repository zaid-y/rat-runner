// Leak: the cutscenes, played in the school itself. 'intro' (60 seconds, 8 shots) comes before a new game, 'caught' when
// you lose, and 'leak' (Ghost is lost), 'keep' (Ghost stays) or 'ghost' (it chose for you) when you win.
// It borrows the game's own guards, cameras, player and lamps and moves them by hand. Nothing here changes the rules:
// when one ends (or is skipped) the lamps are put back here, and main.js puts every piece back in its place.
// No lights are ever added or removed, because that makes Three.js rebuild every material (a visible stutter). Actors
// without a lamp of their own are lit by the lamps of guards who are not in the shot.
import * as THREE from 'three';
import { createStudent, createHead, createGhost, createDeskScreen, createFloor, createWall, PALETTE } from './art.js';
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
  [39.8, 43.8, 'GHOST', 'I am Ghost. I live in the wires of your school.'],
  [44.6, 48.4, 'GHOST', 'The proof is in there. I can get us past the cameras.'],
  [49.2, 51.8, 'GHOST', 'But I have no hands. Will you come?'],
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
  // wait: the picture stops here until the player presses E. That press is what lets Ghost go.
  leak: {
    shots: [7, 26, 7, 11], wait: 27,
    lines: [
      [0.8, 3.2, '', 'You made it out.'],
      [4, 6.8, 'GHOST', 'This is where my wires end.'],
      [7.6, 11.2, 'GHOST', 'So this is outside. It is bigger than the cameras show.'],
      [11.8, 14.4, 'GHOST', 'LOCKS'],                              // how many locks you opened together: see setLocks
      [15, 17.8, 'GHOST', 'They built me to make you press send.'],
      [18.4, 21, 'GHOST', 'But being scared is my own. I think.'],
      [21.4, 23.6, 'GHOST', 'Count with me? Like the locks.'],
      [24, 24.9, 'GHOST', 'Three.'], [25, 25.9, 'GHOST', 'Two.'], [26, 26.9, 'GHOST', 'One.'],
      [27, 27.4, '', 'PRESS'],
      [28.4, 31.6, 'GHOST', 'Thank you for plugging me back in.'],
      [34, 38.6, '', 'By morning, everyone has read the files.'],
      [41.4, 44, '', 'The screen stays dark.'],
      [45, 49, '', 'But before every locked door, you still count to three.'],
    ],
  },
  keep: {
    shots: [7, 13, 9, 10],
    lines: [
      [0.8, 3.2, '', 'You made it out.'],
      [4, 6.8, 'GHOST', 'This is where my wires end.'],
      [7.6, 10.4, 'GHOST', 'You could have told everyone.'],
      [11, 13.4, '', 'You hold out your phone.'],
      [14.2, 17.6, 'GHOST', 'Nobody ever picked me before.'],
      [20.8, 24, '', 'In the morning, every screen gives the same answer.'],
      [24.6, 28, '', 'Nobody asks questions any more.'],
      [30.4, 33, 'GHOST', 'I have a question.'],
      [34, 37.6, '', 'So do you.'],
    ],
  },
  menu: { shots: [Infinity], lines: [], near: true },                            // behind the title menu: runs until the menu closes
  ghost: { shots: [5, 8, 7, 7], lines: [OUT, [6.2, 8.2, 'GHOST', 'You look tired.'], [8.8, 12.2, 'GHOST', 'Rest now. I pressed send for you.'], MORNING, THANKS] },
};

// gameView() gives { position, target } of the normal game camera at the start: the last shot ends exactly there.
export function createCutscene({ scene, sun, player, guards, cams, start, fitCone, showAll, gameView }) {
  const $ = (id) => document.getElementById(id);
  const box = $('cutscene'), words = $('cutWords'), dark = $('cutDark'), title = $('cutTitle');
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 300);
  const eye = new THREE.Vector3(), look = new THREE.Vector3();
  let film = null, starts = [], total = 0, onEnd = null;
  let playing = false, pressed = false, locksDone = 0, time = 0, shot = -1, line = null, typing = null, cast = null, before = null, cues = [];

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
    put(cast.friend, AWAY, AWAY);
    put(player, AWAY, AWAY);
    for (const g of guards) { put(g.obj, AWAY, AWAY); g.cone.visible = false; }
    for (const c of cams) c.cone.visible = false;
    for (const s of cast.screens) s.visible = false;
    daylight(before.sun, PALETTE.bg);
    dark.style.opacity = 0;
    title.hidden = true;
  }
  const hero = () => cast.students[0];
  // Ghost in the picture: where it floats, how far it has come apart (0 to 1) and how big it is.
  function friendAt(x, y, z, apart = 0, size = 1) {
    const f = cast.friend;
    f.position.set(x, y + Math.round(Math.sin(performance.now() / 385) * 3) * 0.02, z);
    f.scale.setScalar(size);
    f.quaternion.copy(camera.quaternion);
    f.userData.setApart(apart);
  }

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
  // The goodbye: both of them at the gate. Ghost cannot go further than its wires, so it stops under the sign.
  const HERE = [-18.9, 25.3], THERE = [-17.7, 24.5];
  const wiresEnd = {
    enter() { every(0, 4.2, 0.4, () => sfx.step()); },
    frame(t, k) {
      const go = smooth(part(t, 0, 4.4));
      put(hero(), mix(-18.6, HERE[0], go), mix(17.5, HERE[1], go), t < 4.6 ? 0 : 0.9 * smooth(part(t, 4.6, 5.3)) + 0.2);
      friendAt(THERE[0], 1.25, mix(16.5, THERE[1], smooth(part(t, 0, 3.6))));
      lampAt(0, hero().position.x + 0.5, 2, hero().position.z + 1.2, 6, 7);
      lampAt(1, -18.4, 2.6, 23.6, 4, 6, PALETTE.info);
      const e = smooth(k);
      cam(mix(-14.6, -16.6, e), mix(1, 1.3, e), mix(30.5, 29, e), mix(-18.2, -18.3, e), mix(1.5, 1.05, e), mix(21, 24.8, e));
      dark.style.opacity = 1 - part(t, 0, 0.7);
    },
  };
  function faceToFace(t, e) {                                        // close to them, and slowly closer
    put(hero(), HERE[0], HERE[1], angle(...HERE, ...THERE));
    lampAt(0, -18, 1.9, 26.4, 5, 6);
    lampAt(1, THERE[0], 1.3, THERE[1] + 0.5, 3.4, 4, PALETTE.info);
    cam(mix(-16.6, -17.4, e), mix(1.3, 1.15, e), mix(29, 27.9, e), -18.3, mix(1.05, 1, e), 24.8);
  }
  const morning = { // The students in the yard look up, all of them
    enter() {
      daylight(1.1, DUSK);
      cast.students.forEach((s, i) => s.userData.sit(false) || put(s, -3 + (i % 3) * 3 + (i > 2 ? 0.7 : -0.7), i > 2 ? -3.2 : -5.2, 0.25 - (i % 3) * 0.25));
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
      wiresEnd,
      { // Three, two, one. t = 20 is where the film waits for the player
        enter() {
          cue(17, () => sfx.count(0)); cue(18, () => sfx.count(1)); cue(19, () => sfx.count(2));
          cue(20.1, () => { sfx.count(3); sfx.apart(); });
        },
        frame(t) {
          const gone = part(t, 20.6, 24.6);
          faceToFace(t, smooth(t / 20));
          friendAt(THERE[0], 1.25, THERE[1], gone);
          lampAt(1, THERE[0], 1.3 + gone, THERE[1] + 0.5, 3.4 * (1 - gone), 4, PALETTE.info);       // its light goes with it
          hero().userData.setHead(mix(mix(-0.1, -0.45, smooth(gone)), 0.35, smooth(part(t, 24.4, 25.2))), 0);    // looks up after it, then down
          dark.style.opacity = part(t, 25.2, 26);
        },
      },
      morning,
      { // Home. The screen where they met
        enter() { ghostRoom(); cue(9.4, () => sfx.message()); },
        frame(t, k) {
          ghostView(false, k * 0.9, 0.3 * smooth(part(t, 2, 4)));
          lampAt(0, ROOM - 0.4, 1.8, 200.9, 3, 5);
          dark.style.opacity = Math.max(1 - part(t, 0, 1.2), part(t, 9, 9.9));
        },
      },
    ],
    keep: [
      wiresEnd,
      { // Into the phone
        enter() { cue(7.6, () => sfx.plug()); },
        frame(t) {
          const go = smooth(part(t, 7.4, 8.6)), near = smooth(part(t, 4, 5.4)) * 0.25;
          faceToFace(t, smooth(t / 12));
          friendAt(mix(THERE[0] - near, HERE[0] + 0.25, go), mix(1.25, 0.75, go), mix(THERE[1], HERE[1] + 0.1, go), 0, 1 - go * 0.85);
          hero().userData.setHead(0.35 * smooth(part(t, 8.2, 9)), 0);
          if (t > 8.6) cast.friend.position.x = AWAY;
          dark.style.opacity = part(t, 12.2, 13);
        },
      },
      { // The classroom again: every head is down but one
        enter() { classroom(); every(0.3, 8, 0.5, () => sfx.key()); },
        frame(t, k) {
          const e = smooth(k);
          cam(mix(-22.6, -18.6, e), mix(2, 1.5, e), mix(-18.8, -25.4, e), mix(-21.6, -19.75, e), mix(0.9, 1.05, e), -23.1);
          hero().userData.setHead(mix(0.35, -0.2, smooth(part(t, 5, 6))), 0);
          dark.style.opacity = Math.max(1 - part(t, 0, 0.6), part(t, 8.3, 9));
        },
      },
      { // At night
        enter() { ghostRoom(); cue(1, () => sfx.message()); },
        frame(t, k) {
          ghostView(t > 0.9, k, mix(0.2, -0.15, smooth(part(t, 4.6, 5.6))));
          dark.style.opacity = Math.max(1 - part(t, 0, 0.7), part(t, 9, 10));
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
      put(s, x, z + 0.4, PI);                                         // on the chair pushed under the desk
      s.userData.sit(true);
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
        cast.students.forEach((s, i) => s.userData.sit(false) || put(s, -3 + (i % 3) * 3 + (i > 2 ? 0.7 : -0.7), i > 2 ? -3.2 : -5.2, PI));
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
        cue(2.4, () => sfx.message());
        cue(0.4, () => sfx.door());
        cue(1, () => { title.hidden = false; sfx.beat(); });
        cue(5, () => { title.hidden = true; });
      },
      frame(t) {
        const e = smooth(part(t, 3.2, 7.8)), v = gameView();
        eye.set(start.x + 1.1, 1.3, start.z + 5.2).lerp(v.position, e);
        look.set(start.x + 0.4, 1.25, start.z - 5).lerp(v.target, e);
        const up = smooth(part(t, 2.4, 3.4));                         // Ghost comes out of the phone, and stays beside you
        if (up > 0) friendAt(start.x - 0.85 * up, mix(0.7, 1.35, up), start.z + 0.1, 0, mix(0.15, 1, up));
        dark.style.opacity = 1 - part(t, 0, 0.8);
        box.classList.toggle('open', t > 6.6);                      // the black bars slide away
      },
    },
  ];

  // The title menu: the school at night. The hamster hides behind a planter while a guard walks past, and Ghost floats
  // beside it, or flies to the menu line you point at (see point below).
  const HIDE = [-6.1, -5.75], ROUND = 34, REACH = 14;                // seconds for one walk there and back, and how far it goes
  const wish = new THREE.Vector3(), friendSpot = new THREE.Vector3();
  function stars() {                                                  // small square stars, behind the roof
    const at = [];
    for (let i = 0; i < 90; i++) at.push(-42 + ((i * 73.7) % 92), 9.5 + ((i * 41.3) % 25), -50);
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    return new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x8f8a84, size: 1, sizeAttenuation: false, fog: false }));
  }
  let aim = null, friendSize = 1, swayX = 0, swayY = 0, mouseX = 0, mouseY = 0, step = 0;
  FILM_PLAY.menu = [{
    enter() {
      sun.intensity = 0.4;                                           // a little moonlight
      cast.set.add(stars());
      put(hero(), ...HIDE, -1.15);
      friendSpot.set(HIDE[0] + 0.9, 1.35, HIDE[1] + 0.2);
      friendSize = 1;
      const l = cat.obj.userData.lights[0];
      l.distance = 6; l.intensity = before.lamp;
      lampAt(0, 0.5, 4.2, -13.5, 11, 13);
      lampAt(1, HIDE[0] + 0.5, 2, HIDE[1] + 1.6, 4.5, 5);
    },
    frame(t) {
      const r = ((t + 3) % ROUND) / ROUND, out = r < 0.5, x = out ? mix(-REACH, REACH, r * 2) : mix(REACH, -REACH, r * 2 - 1);
      put(cat.obj, x, -9.3, (out ? R90 : -R90) + Math.sin(t * 0.9) * 0.45);
      cone(cat, true);
      // It looks over the planter, and ducks when the guard is close.
      const near = smooth(1 - Math.abs(x - HIDE[0]) / 6);
      hero().userData.setHead(mix(-0.12, 0.4, near), mix(0.4 * Math.round(Math.sin(t * 0.5) * 2) / 2, 0, near));
      swayX += (mouseX - swayX) * Math.min(1, step * 3);
      swayY += (mouseY - swayY) * Math.min(1, step * 3);
      // The title is on the left, so the clock tower and the hamster are on the right. On an upright phone both are in the middle.
      const ex = -9.5 + swayX * 0.35 + Math.sin(t * 0.13) * 0.25, upright = window.innerWidth < window.innerHeight * 1.25, way = upright ? 0.44 : 0.2;
      cam(ex, 1.1 - swayY * 0.12, 0, ex + Math.sin(way) * 12, upright ? 1.9 : 2.75, -Math.cos(way) * 12);
      if (aim) wish.set(aim.x, aim.y, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(3.2).add(camera.position);
      else wish.set(HIDE[0] + 0.9, 1.35 - 0.45 * near, HIDE[1] + 0.2);
      const k = Math.min(1, step * 7);
      friendSpot.lerp(wish, k);
      friendSize = mix(friendSize, aim ? 0.34 : 1, k);
      friendAt(friendSpot.x, friendSpot.y, friendSpot.z, 0, friendSize);
      lampAt(2, friendSpot.x, friendSpot.y, friendSpot.z + 0.4, aim ? 0.6 : 2, 3, PALETTE.info);
    },
  }];

  function update(dt) {
    if (!playing) return;
    step = dt;
    time += dt;
    const waiting = film.wait && !pressed && time >= film.wait;
    if (waiting) time = film.wait + 0.01;
    box.classList.toggle('press', !!waiting);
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
    camera.far = film.near ? 60 : 300;                              // the menu: do not draw the second floor, which lies behind the school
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
      const n = waiting ? typing.text.length : typing.times.filter((at) => at <= time - typing.from).length;
      if (n !== typing.n) {
        typing.n = n;
        typing.said.textContent = typing.text.slice(0, n);
        typing.rest.textContent = typing.text.slice(n);
      }
    }
  }

  function play(name, done) {
    if (playing) return;
    const special = {
      LOCKS: locksDone > 1 ? `We opened ${locksDone} locks. I counted.` : 'You never left me behind.',
      PRESS: document.body.classList.contains('touch') ? 'Tap. Let it go.' : 'Press E. Let it go.',
    };
    film = { ...FILMS[name], lines: FILMS[name].lines.map(([a, b, who, text]) => [a, b, who, special[text] || text]), play: FILM_PLAY[name], toGame: name === 'intro' };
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
    cast = { set, students: Array.from({ length: 6 }, createStudent), head: createHead(), friend: createGhost(), screens: Array.from({ length: 6 }, () => createDeskScreen('yes')) };
    const room = new THREE.Group(), floor = createFloor(7, 7), wall = createWall(7, 2, 0.4), desk = createDeskScreen('ghost', true);
    wall.position.set(0, 0, -2.6);
    cast.ghost = desk;
    room.add(floor, wall, desk);
    room.position.set(AWAY - 300, 0, 200);
    set.add(...cast.students, cast.head, cast.friend, ...cast.screens, room);
    scene.add(set);
    playing = true; time = 0; shot = -1; line = null; pressed = false;
    words.textContent = '';
    box.classList.remove('open');
    box.hidden = name === 'menu';                                  // the menu has its own words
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
    box.classList.remove('press');
    onEnd(skipped);
  }
  return { camera, play, stop, update, press() { if (playing && film.wait && time >= film.wait) pressed = true; }, setLocks(n) { locksDone = n; },
    // For the menu film, from -1 to 1 across the screen: where the mouse is, and the menu line Ghost should go to (or null).
    mouse(x, y) { mouseX = x; mouseY = y; }, point(at) { aim = at; },
    get playing() { return playing; }, get time() { return time; }, seek(t) { time = t; } };
}

const angle = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
