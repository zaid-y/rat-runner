// Leak: the school, the main map. Front yard and ground floor so far. The older six-room game opens with ?map=building.
// Pure data in the same shape as LEVEL in level.js, so the same game code, guards and cameras run on it.
// Layout from the design notes of 17 December 2026, moved so the middle is 0: x = notes x - 25, z = notes z - 26.
//   z -26 to -18   rooms: Classroom | Staff room | middle stairs (locked) | Computer room | School office | side stairs
//   z -18 to -14.5 corridor, with a low wall toward the yard
//   z -14.5 to 22  yard: flagpole, covered walkway, football field, bushes along the west wall; school gate at z 22
// Way through: gate -> behind the bushes -> Classroom -> Staff room (teacher card) -> corridor -> side stairs.

import { hWall, vWall } from './level.js';

const H = 2, R90 = Math.PI / 2;
const row = (xs, zs, make) => zs.flatMap((z) => xs.map((x) => make(x, z)));
const bush = (z, d) => ({ kind: 'bush', x: -25, z, w: 1.2, d, h: 1.2 });
const tree = (x, z) => ({ kind: 'tree', x, z, w: 0.8, d: 0.8, h: H });
const desk = (x, z) => ({ kind: 'desk', x, z, w: 1.2, d: 0.6, h: 0.75 });
const computer = (x, z) => ({ kind: 'computer', x, z, w: 1.2, d: 0.6, h: 0.75 });
const cabinet = (x, z, w, d) => ({ kind: 'cabinet', x, z, w, d, h: H });

export const SCHOOL = {
  wallHeight: H,
  navBounds: { x1: -30, z1: -27, x2: 30, z2: 28 },
  stageStarts: [
    { x: -19.4, z: 25, face: Math.PI },                // outside the school gate
    { x: -12.5, z: -24.5, face: R90 },                 // with the card: the quiet corner of the staff room
  ],

  walls: [
    ...hWall(22, -29.2, 29.2, [[-21.4, -15.4]]),       // street wall with the gate
    ...vWall(-29, -14.3, 22), ...vWall(29, -14.3, 22),
    ...hWall(-14.3, -29, -27), ...hWall(-14.3, 27, 29), // close the gap between the yard wall and the building
    ...hWall(-26, -25.2, 26.2),                        // back of the building
    ...hWall(-18, -27, 27, [[-21, -19], [-9, -7], [-3, -1], [4, 6], [17, 19], [22.5, 24.5]]),   // room doors
    ...vWall(-25, -26, -18), ...vWall(-15, -26, -18, [[-23, -21]]), ...vWall(-5, -26, -18), ...vWall(1, -26, -18),
    ...vWall(11, -26, -18, [[-23, -21]]), ...vWall(21, -26, -18), ...vWall(26, -26, -18),
    ...vWall(-27, -18, -14.1), ...vWall(27, -18, -14.1), // ends of the corridor
  ],

  // Cover blocks movement and sight. Things without a `kind` are plain stone blocks.
  cover: [
    ...hWall(-14.3, -27, 27, [[-26.5, -23.5], [-20, -17], [-2, 2], [12, 15]]).map((w) => ({ ...w, h: 1.2 })),  // corridor wall
    bush(13.5, 7), bush(5.2, 6.5), bush(-2.3, 5.5), bush(-9.3, 5.5),
    { kind: 'booth', x: -9, z: 18.5, w: 3, d: 3, h: H },
    { x: -6.5, z: -7, w: 2.5, d: 1, h: 1.2 }, { x: 6.5, z: -7, w: 2.5, d: 1, h: 1.2 },   // planters on the flag square
    tree(-10, 7), tree(-4, 9), tree(1, 5),
    cabinet(-24.3, -22, 0.8, 3),                       // Classroom
    cabinet(-10, -22, 4, 0.8),                         // Staff room
    cabinet(20.3, -23.5, 0.8, 3), { x: 15, z: -21, w: 5, d: 0.8, h: 1.2 },   // School office: shelf and counter
  ],

  // Props block movement but not sight.
  props: [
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
  ],

  // Flat areas drawn on the ground. No collisions.
  ground: [
    { kind: 'path', x: -18.4, z: 4, w: 4.8, d: 36 },
    { kind: 'path', x: 0, z: -8, w: 24, d: 11 },
    { kind: 'field', x: 16, z: 9.5, w: 20, d: 18 },
  ],

  doors: [
    { x: 23.5, z: -18, w: 2, d: 0.4, h: H, after: 0, prompt: 'Locked. It needs a teacher card. Look in the staff room.' },
    { x: -2, z: -18, w: 2, d: 0.4, h: H, after: Infinity, prompt: 'Locked from the inside. Use the side stairs on the right.' },
  ],

  terminals: [{ card: true, x: -6, z: -24, face: -R90, prompt: 'E to take the teacher card' }],
  uplink: { stairs: true, x: 23.5, z: -24.2, w: 3, d: 3, face: 0, stand: 2.3 },

  guards: [
    { path: [[-14, -12.3], [10, -12.3], [10, -4], [-14, -4]] },        // round the flag square
    { path: [[-12, 14], [-4, 14]] },                                   // by the gate booth
    { path: [[-24, -16.2], [24, -16.2]] },                             // corridor
  ],
  cameras: [
    { x: -14, z: 11, face: -R90 },                                     // watches the walkway inside the gate
    { x: 26.2, z: -15.2, face: -R90 },                                 // watches the side stairs door
  ],

  // Place names for the top of the screen: the first one you stand in.
  areas: [
    ['Classroom', -25, -15, -26, -18], ['Staff room', -15, -5, -26, -18], ['Computer room', 1, 11, -26, -18],
    ['School office', 11, 21, -26, -18], ['Side stairs', 21, 26, -26, -18], ['Corridor', -27, 27, -18, -14.3],
    ['School yard', -29, 29, -14.3, 22], ['School gate', -50, 50, -50, 50],
  ],

  text: {
    start: 'Goal: get into the school at night. Get past the gate, take the teacher card from the staff room, then reach the side stairs at the right end of the corridor. If the detection bar fills, you are caught.',
    intro: [
      'You heard it too, right? The university and the government want everyone hooked on AI. The proof is on a server on the second floor of this school.',
      'The side stairs need a teacher card, and the staff room has one. The camera watches the walkway, so try the bushes by the left wall.',
    ],
    item: { who: 'CARD', text: 'Teacher card: opens the side stairs.', ghost: 'Good. The side stairs are at the right end of the corridor. The rooms next to it are joined, so you can stay off the corridor.' },
    keyE: 'take the card / go up the stairs',
    goal: ['find the teacher card in the staff room', 'reach the side stairs'],
    retry: ['Again, from the gate. Stay out of their sight.', 'You still have the card. The side stairs are at the right end of the corridor.'],
    caught: ['Security has you. Try again from the school gate.', 'Security has you. You keep the teacher card and start again in the staff room.'],
    exit: 'E to go up the stairs',
    end: { title: 'You made it upstairs', text: 'The second floor and the server room are not built yet. To play the hacking floors and the endings, choose Six rooms.', question: 'Was it too easy, too hard, or unclear anywhere?' },
  },
};
