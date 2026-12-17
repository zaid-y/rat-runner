// Leak: the school, the game's map: front yard, ground floor and second floor. Pure data, no Three.js and no page, so
// node can check it. face = rotation.y; an object with face a looks toward (sin a, cos a).
// Layout from the design notes of 17 December 2026, moved so the middle is 0: x = notes x - 25, z = notes z - 26.
//   z -26 to -18   rooms: Classroom | Staff room | middle stairs (locked) | Computer room | School office | side stairs
//   z -18 to -14.5 corridor, with a low wall toward the yard
//   z -14.5 to 22  yard: flagpole, covered walkway, football field, bushes along the west wall; school gate at z 22
// The second floor is the same shape, drawn 60 further north (z - 60) so it needs no new rules: the stairs just move you.
//   rooms: Server room | Document room | middle stairs (locked) | Head's office | Lab (a teacher sits there) | side stairs
// Doors with `stand` are locks that you and Ghost open together, standing there. `after` = how many things you need, less 1.
// Way through: gate (with Ghost) -> behind the bushes -> Classroom -> Staff room (teacher card) -> side stairs -> Head's office (door
// code) -> Server room (one computer, all 6 maze floors) -> middle stairs -> flag square -> out of the gate.

const H = 2, R90 = Math.PI / 2;      // wall height
const T = 0.4;                        // wall thickness

// Splits the line a..b into pieces, leaving the gaps [g1, g2] open.
function pieces(a, b, gaps) {
  const out = [];
  let s = a;
  for (const [g1, g2] of gaps) { if (g1 > s) out.push([s, g1]); s = g2; }
  if (b > s) out.push([s, b]);
  return out;
}
const hWall = (z, x1, x2, gaps = []) => pieces(x1, x2, gaps).map(([a, b]) => ({ x: (a + b) / 2, z, w: b - a, d: T, h: H }));
const vWall = (x, z1, z2, gaps = []) => pieces(z1, z2, gaps).map(([a, b]) => ({ x, z: (a + b) / 2, w: T, d: b - a, h: H }));
const row = (xs, zs, make) => zs.flatMap((z) => xs.map((x) => make(x, z)));
const bush = (z, d) => ({ kind: 'bush', x: -25, z, w: 1.2, d, h: 1.2 });
const tree = (x, z) => ({ kind: 'tree', x, z, w: 0.8, d: 0.8, h: H });
const desk = (x, z) => ({ kind: 'desk', x, z, w: 1.2, d: 0.6, h: 0.75 });
const computer = (x, z) => ({ kind: 'computer', x, z, w: 1.2, d: 0.6, h: 0.75 });
const cabinet = (x, z, w, d) => ({ kind: 'cabinet', x, z, w, d, h: H });
const rack = (x, z, w, d) => ({ kind: 'rack', x, z, w, d, h: H });

// The second floor, in ground floor numbers. up() moves things there.
const UP = -60, up = (list) => list.map((o) => ({ ...o, z: o.z + UP }));

// look: what a wall is made of, see createProp in art.js. None = painted plaster with windows.
const brick = (list) => list.map((o) => ({ ...o, look: 'brick' }));
// The same floors on both storeys.
const floors = [
  { kind: 'wood', x: 0.5, z: -22, w: 51, d: 8 },                       // the rooms
  { kind: 'tile', x: 0, z: -16.1, w: 54, d: 3.7 },                     // the corridor
];
// Only to look at: you can walk through these, so they stand flat against a wall. See createPiece in art.js.
const lockers = (x) => ({ kind: 'lockers', x, z: -17.79 });
const blackboard = (x) => ({ kind: 'blackboard', x, z: -25.79 });

export const SCHOOL = {
  wallHeight: H,
  navBounds: { x1: -30, z1: -87, x2: 30, z2: 28 },
  upstairs: -55,                                       // z below this is the second floor
  slabs: [{ x: 0, z: 0, w: 100, d: 100 }, { x: 0, z: -80.2, w: 56, d: 14 }],
  stageStarts: [
    { x: -19.4, z: 25, face: Math.PI },                // outside the school gate
    { x: -12.5, z: -24.5, face: R90 },                 // with the card: the quiet corner of the staff room
    { x: 2.2, z: -84.5, face: R90 },                    // with the door code: the head's office
    { x: -20, z: -83.5, face: 0 },                     // with the files: the server room
  ],

  walls: [
    ...brick(hWall(22, -29.2, 29.2, [[-21.4, -15.4]])),       // street wall with the gate
    ...brick([...vWall(-29, -14.3, 22), ...vWall(29, -14.3, 22)]),
    ...brick([...hWall(-14.3, -29, -27), ...hWall(-14.3, 27, 29)]), // close the gap between the yard wall and the building
    ...hWall(-26, -25.2, 26.2),                        // back of the building
    ...hWall(-18, -27, 27, [[-21, -19], [-9, -7], [-3, -1], [4, 6], [17, 19], [22.5, 24.5]]),   // room doors
    ...vWall(-25, -26, -18), ...vWall(-15, -26, -18, [[-23, -21]]), ...vWall(-5, -26, -18), ...vWall(1, -26, -18),
    ...vWall(11, -26, -18, [[-23, -21]]), ...vWall(21, -26, -18), ...vWall(26, -26, -18),
    ...vWall(-27, -18, -14.1), ...vWall(27, -18, -14.1), // ends of the corridor
    ...up([                                            // second floor
      ...hWall(-26, -25.2, 26.2),
      ...hWall(-18, -27, 27, [[-21, -19], [-9, -7], [-3, -1], [4, 6], [17, 19], [22.5, 24.5]]),
      ...vWall(-25, -26, -18), ...vWall(-15, -26, -18, [[-23, -21]]), ...vWall(-5, -26, -18), ...vWall(1, -26, -18),
      ...vWall(11, -26, -18, [[-23, -21]]), ...vWall(21, -26, -18), ...vWall(26, -26, -18),
      ...vWall(-27, -18, -14.1), ...vWall(27, -18, -14.1),
    ]),
  ],

  // Cover blocks movement and sight. Things without a `kind` are plain stone blocks.
  cover: [
    ...hWall(-14.3, -27, 27, [[-26.5, -23.5], [-20, -17], [-4, 2], [12, 15]]).map((w) => ({ ...w, h: 1.2 })),  // corridor wall
    bush(13.5, 7), bush(5.2, 6.5), bush(-2.3, 5.5), bush(-9.3, 5.5),
    { kind: 'booth', x: -9, z: 18.5, w: 3, d: 3, h: H },
    { x: -6.5, z: -7, w: 2.5, d: 1, h: 1.2, look: 'brick' }, { x: 6.5, z: -7, w: 2.5, d: 1, h: 1.2, look: 'brick' },   // planters on the flag square
    tree(-10, 7), tree(-4, 9), tree(1, 5),
    cabinet(-24.3, -22, 0.8, 3),                       // Classroom
    cabinet(-10, -22, 4, 0.8),                         // Staff room
    cabinet(20.3, -23.5, 0.8, 3), { x: 15, z: -21, w: 5, d: 0.8, h: 1.2, look: 'wood' },   // School office: shelf and counter
    ...up([
      ...hWall(-14.3, -27, 27).map((w) => ({ ...w, h: 1.2 })),                   // balcony wall, no gaps
      rack(-23.6, -21.5, 0.8, 4), rack(-16.6, -24.5, 0.8, 2), rack(-18.5, -20.6, 2.6, 0.8),   // Server room
      cabinet(-12.6, -20.6, 3, 0.8), cabinet(-9.5, -23.2, 4, 0.8),               // Document room
      { x: 4.6, z: -21.6, w: 3, d: 0.9, h: 1.2, look: 'wood' },                                // Head's office: the big desk
      { x: 15.5, z: -21.6, w: 5, d: 0.8, h: 1.2, look: 'wood' },                               // Lab bench
    ]),
  ],

  // Props block movement but not sight.
  props: [
    { kind: 'bus', x: -9, z: 27.2, w: 7.2, d: 2.3, h: 2.3 },                      // parked in the street
    { kind: 'flagpole', x: 0, z: -8, w: 1.4, d: 1.4, h: 7 },
    { kind: 'podium', x: 0, z: -10.2, w: 1.4, d: 0.8, h: 0.9 },
    { kind: 'speaker', x: -3, z: -10.2, w: 0.6, d: 0.6, h: 1.7 }, { kind: 'speaker', x: 3, z: -10.2, w: 0.6, d: 0.6, h: 1.7 },
    ...row([-21, -15.8], [18, 12, 6, 0, -6, -12], (x, z) => ({ kind: 'post', x, z, w: 0.3, d: 0.3, h: 2.4 })),   // covered walkway
    { kind: 'table', x: -7, z: 7, w: 2, d: 1.6, h: 0.75 }, { kind: 'table', x: -1, z: 10, w: 2, d: 1.6, h: 0.75 },
    { kind: 'goal', x: 6.2, z: 9.5, w: 0.8, d: 4, h: 1.8, face: R90 }, { kind: 'goal', x: 25.8, z: 9.5, w: 0.8, d: 4, h: 1.8, face: -R90 },
    ...row([-22, -19.8, -17.6], [-24, -21.5], desk),                              // Classroom
    desk(-12.5, -20), desk(-6.5, -20),                                            // Staff room
    ...row([2.8, 5.2, 7.6], [-24.6, -21.6], computer),                            // Computer room
    desk(14, -24.6), desk(17, -24.6),                                             // School office
    ...up([desk(-13, -24.8), computer(13.2, -24.8), computer(18.8, -24.8)]),
  ],

  // Flat areas drawn on the ground. No collisions.
  ground: [
    { kind: 'grass', x: 0, z: 3.9, w: 58, d: 36 },
    { kind: 'road', x: 0, z: 29.5, w: 100, d: 9 },
    { kind: 'path', x: -18.4, z: 23.6, w: 6, d: 2.8 },
    ...floors, ...up(floors),
    { kind: 'path', x: -18.4, z: 4, w: 4.8, d: 36 },
    { kind: 'path', x: 0, z: -8, w: 24, d: 11 },
    { kind: 'field', x: 16, z: 9.5, w: 20, d: 18 },
  ],

  decor: [
    { kind: 'front', x: 0.5, z: -27.2 }, { kind: 'front', x: 0.5, z: -27.2 + UP },
    { kind: 'arch', x: -18.4, z: 22 },
    blackboard(-19.8), blackboard(5.2), ...[-15.2, -12.7, 10.2, 12.7].map(lockers),
    ...up([blackboard(15.5), ...[-12.7, 10.2, 14].map(lockers)]),
  ],

  doors: [
    { x: -18.4, z: 22, w: 6, d: 0.4, h: H, after: -1, stand: [-18.4, 23.2], prompt: '' },
    { x: 23.5, z: -18, w: 2, d: 0.4, h: H, after: 0, stand: [23.5, -17], prompt: 'Locked. It needs a teacher card. Look in the staff room.' },
    { x: -2, z: -18, w: 2, d: 0.4, h: H, after: 2, prompt: 'Locked from the inside. Use the side stairs on the right.' },
    ...up([
      { x: -20, z: -18, w: 2, d: 0.4, h: H, after: 1, stand: [-20, -17 + UP], prompt: 'Server room. It needs a door code. The head of the school must have it.' },
      { x: -15, z: -22, w: 0.4, d: 2, h: H, after: 1, stand: [-14, -22 + UP], prompt: 'Server room. It needs a door code. The head of the school must have it.' },
      { x: -2, z: -18, w: 2, d: 0.4, h: H, after: 2, stand: [-2, -17 + UP], prompt: 'The middle stairs. The lock is run by the server.' },
    ]),
  ],

  // Things to use with E, in this order. take: you get it at once. deep: the computer that leads down all 6 maze floors.
  terminals: [
    { take: 'card', x: -5.9, z: -24, face: -R90, prompt: 'E to take the teacher card' },
    { take: 'board', x: 6, z: -25.4 + UP, face: 0, prompt: 'E to copy the door code' },
    { deep: true, x: -20, z: -25.2 + UP, face: 0, prompt: 'E to jack into the school server' },
  ],
  exit: { x: -18.4, z: 24.6 },                                         // the way out, once you have the files

  // Stairs: stand on the ring and press E. `to` is the number of the stairs you come out of.
  stairs: [
    { x: 23.5, z: -24.2, w: 3, d: 3, to: 1, prompt: 'E to go up' },
    { x: 23.5, z: -24.2 + UP, w: 3, d: 3, to: 0, down: true, prompt: 'E to go down' },
    { x: -2, z: -24.2 + UP, w: 3, d: 3, to: 3, down: true, prompt: 'E to go down' },
    { x: -2, z: -24.2, w: 3, d: 3, to: 2, prompt: 'E to go up' },
  ],

  guards: [
    { path: [[-14, -12.3], [10, -12.3], [10, -4], [-14, -4]] },        // round the flag square
    { path: [[-12, 14], [-4, 14]] },                                   // by the gate booth
    { path: [[-24, -16.2], [24, -16.2]] },                             // corridor
    { path: [[15, -16.2 + UP], [-24, -16.2 + UP]] },                   // second floor corridor: turns back before the stairs
    { teacher: true, path: [[16, -24.8 + UP]], face: 0, swing: 0.9, hear: 6 },   // sits in the lab with good ears
  ],
  cameras: [
    { x: -14, z: 11, face: -R90 },                                     // watches the walkway inside the gate
    { x: 26.2, z: -15.2, face: -R90 },                                 // watches the side stairs door
    { x: 13, z: -15 + UP, face: -R90 },                                // second floor: watches the head's office door
    { x: -26.2, z: -15.2 + UP, face: R90 },                            // and the server room door
  ],

  // Safer ways for the guide line, by how many things you have: it goes through these points until you are past them.
  // Without them it takes the shortest way, which at the start is straight past a camera.
  guide: [
    [
      { x: -27, z: 16, past: (x, z) => z < 16.5 },                     // behind the bushes
      { x: -27, z: -12, past: (x, z) => z < -11.5 },
      { x: -20, z: -20, past: (x, z) => z < -18.5 },                   // Classroom, joined to the staff room
    ],
    [{ x: 11.2, z: -22, past: (x) => x > 10.8 }],          // Computer room and School office, off the corridor
  ],

  // Ghost cannot follow you to the second floor until you plug it in here (E).
  socket: { x: 11.6, z: -20.3 + UP, sx: 12.5, sz: -20 + UP },
  // Things Ghost can make a noise with (Q), besides covering the eyes of cameras. x, z: where guards go to look.
  machines: [
    { x: -3, z: -9.3, label: 'Make a noise' }, { x: 3, z: -9.3, label: 'Make a noise' },            // loudspeakers
    { x: 5.2, z: -23.4, label: 'Make a noise' },                                                     // Computer room
    { x: -12, z: -17.1, bell: true, label: 'Ring the bell' }, { x: 14.5, z: -17.1, bell: true, label: 'Ring the bell' },
    { x: 18.8, z: -23.6 + UP, label: 'Make a noise' },                                               // Lab
    { x: -5.5, z: -17.1 + UP, bell: true, label: 'Ring the bell' }, { x: 8, z: -17.1 + UP, bell: true, label: 'Ring the bell' },
  ],

  // Place names for the top of the screen: the first one you stand in.
  areas: [
    ['Server room', -25, -15, -86, -78], ['Document room', -15, -5, -86, -78], ['Middle stairs', -5, 1, -86, -78],
    ["Head's office", 1, 11, -86, -78], ['Lab', 11, 21, -86, -78], ['Side stairs', 21, 26, -86, -78], ['Upstairs corridor', -27, 27, -78, -74],
    ['Classroom', -25, -15, -26, -18], ['Staff room', -15, -5, -26, -18], ['Middle stairs', -5, 1, -26, -18], ['Computer room', 1, 11, -26, -18],
    ['School office', 11, 21, -26, -18], ['Side stairs', 21, 26, -26, -18], ['Corridor', -27, 27, -18, -14.3],
    ['School yard', -29, 29, -14.3, 22], ['School gate', -50, 50, -50, 50],
  ],

  text: {
    // One per thing in `terminals`.
    items: [
      { who: 'CARD', text: 'Teacher card: opens the side stairs.', ghost: 'Good hands. Now the side stairs, at the right end of the corridor. That lock needs both of us.' },
      { who: 'CODE', text: 'Written on the board for everyone to see: the server room code.', ghost: 'You have half of the code now. I am the other half. Server room, far left.' },
      { who: 'DOOR', text: 'The server woke the alarm. They know someone is here.', ghost: '' },
    ],
    upstairs: 'Ghost is gone. There is a network socket in the lab, one door to the left. The teacher in there hears very well, so do not run.',
    // The quest list on the right, one per thing in `terminals` and then the way out.
    quest: ['Find the teacher card', 'Copy the server room code', 'Hack the school server', 'Get out with the files'],
    // What to do now: [on the ground floor, upstairs], by how many of the things you have.
    goal: [
      ['follow the bushes on the left to the staff room', 'go back down'],
      ['take the side stairs on the right', "find the server room code in the head's office"],
      ['go back up the side stairs', 'reach the server room on the far left'],
      ['get out through the gate', 'go down the middle stairs'],
    ],
    caught: 'Security has you. You keep what you found and start again from the last safe place.',
    caughtFirst: 'Security has you. Try again from the school gate.',
  },
};
