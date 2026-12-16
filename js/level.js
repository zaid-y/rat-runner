// Leak: the building map. Pure data, no Three.js and no page, so node can check it.
// x runs left to right. z runs toward the starting camera, so -z is "north" (up the screen at the start).
// The building is 60 x 40, centred on 0, and split into 6 rooms of 20 x 20, one stage each. Each room has one
// terminal, and its terminal leads to one floor of the maze (stage 1 -> floor 6 ... stage 6 -> floor 1):
//   south row:  1 Lobby (west)  -> 2 Server hall (middle) -> 3 Storage (east)
//   north row:  6 Room 306 (west) <- 5 Mirror wing (middle) <- 4 Admin office (east)
// Room 306 also holds the uplink for the final upload.
// face = rotation.y; an object with face a looks toward (sin a, cos a).

const T = 0.4;        // wall thickness
const H = 2;          // wall height
const R90 = Math.PI / 2;

// Splits the line a..b into pieces, leaving the gaps [g1, g2] open.
function pieces(a, b, gaps) {
  const out = [];
  let s = a;
  for (const [g1, g2] of gaps) { if (g1 > s) out.push([s, g1]); s = g2; }
  if (b > s) out.push([s, b]);
  return out;
}
export const hWall = (z, x1, x2, gaps = []) => pieces(x1, x2, gaps).map(([a, b]) => ({ x: (a + b) / 2, z, w: b - a, d: T, h: H }));
export const vWall = (x, z1, z2, gaps = []) => pieces(z1, z2, gaps).map(([a, b]) => ({ x, z: (a + b) / 2, w: T, d: b - a, h: H }));
const crate = (x, z, s = 1.6) => ({ x, z, w: s, d: s, h: 1.2 });
const pillar = (x, z) => ({ x, z, w: 1, d: 1, h: H });

export const LEVEL = {
  wallHeight: H,
  navBounds: { x1: -34, z1: -24, x2: 34, z2: 28 },     // where guards can walk (the building plus the yard by the door)
  playerStart: { x: -20, z: 25, face: Math.PI },       // outside the front door, facing the building
  // Every stage is a checkpoint (Designer). Caught? You start again at the door of the stage you were on, with your
  // files and opened doors kept. Stage 1 starts outside the front door; the others just inside their room's door.
  stageStarts: [
    { x: -20, z: 25, face: Math.PI },                  // 1 Lobby (outside the front door)
    { x: -8.6, z: 10, face: R90 },                     // 2 Server hall, through door A
    { x: 11.4, z: 10, face: R90 },                     // 3 Storage, through door B
    { x: 20, z: -1.4, face: Math.PI },                 // 4 Admin office, through door C
    { x: 8.6, z: -10, face: -R90 },                    // 5 Mirror wing, through door D
    { x: -11.2, z: -10, face: -R90 },                  // 6 Room 306, through door E (also after the upload starts)
  ],

  rooms: ['Lobby', 'Server hall', 'Storage', 'Admin office', 'Mirror wing', 'Room 306'],

  walls: [
    ...hWall(-20, -30.2, 30.2),                          // outer walls
    ...hWall(20, -30.2, 30.2, [[-21.5, -18.5]]),         // front door gap (always open)
    ...vWall(-30, -20, 20),
    ...vWall(30, -20, 20),
    ...hWall(0, -30, 30, [[18.5, 21.5]]),                // between the rows: only door C (Storage -> Admin office)
    ...vWall(-10, -20, 20, [[-11.5, -8.5], [8.5, 11.5]]), // doors E (north) and A (south)
    ...vWall(10, -20, 20, [[-11.5, -8.5], [8.5, 11.5]]),  // doors D (north) and B (south)
    { x: -17, z: -10, w: T, d: 10, h: H },              // Room 306 inner wall, so guards take the long way round
  ],

  // Cover: partitions (2 high) and crates (1.2 high). All of them block movement and sight.
  cover: [
    // 1 Lobby: a reception desk, two pillars and a crate.
    { x: -20, z: 8, w: 6, d: 1, h: 1.2 }, pillar(-24, 14), pillar(-16, 14), crate(-14, 4),
    // 2 Server hall: rows of server racks.
    { x: -5, z: 8, w: 1.2, d: 6, h: H }, { x: 5, z: 8, w: 1.2, d: 6, h: H }, { x: 0, z: 15, w: 6, d: 1.2, h: H },
    // 3 Storage: shelves and crates.
    crate(15, 5), { x: 24, z: 6, w: 6, d: 1.2, h: H }, { x: 16, z: 15, w: 1.2, d: 6, h: H }, crate(22, 13),
    // 4 Admin office: desks and partitions.
    { x: 16, z: -15, w: 3, d: 1.2, h: 1.2 }, { x: 25, z: -12, w: 3, d: 1.2, h: 1.2 },
    { x: 20, z: -6, w: T, d: 5, h: H }, { x: 25, z: -4, w: 5, d: T, h: H },
    // 5 Mirror wing: four quarters that look the same.
    { x: -4.5, z: -10, w: 5, d: T, h: H }, { x: 4.5, z: -10, w: 5, d: T, h: H },
    { x: 0, z: -14.5, w: T, d: 5, h: H }, { x: 0, z: -5.5, w: T, d: 5, h: H },
    crate(-5, -5, 1.2), crate(5, -5, 1.2), crate(-5, -15, 1.2), crate(5, -15, 1.2),
    // 6 Room 306: a crate and the two pillars beside the uplink pad.
    crate(-12, -17), pillar(-21, -6.2), pillar(-21, -1.8),
  ],

  // Doors fill wall gaps. Each opens when terminal number `after` is hacked.
  doors: [
    { x: -10, z: 10, w: T, d: 3, h: H, after: 0 },     // A: Lobby -> Server hall
    { x: 10, z: 10, w: T, d: 3, h: H, after: 1 },      // B: Server hall -> Storage
    { x: 20, z: 0, w: 3, d: T, h: H, after: 2 },       // C: Storage -> Admin office
    { x: 10, z: -10, w: T, d: 3, h: H, after: 3 },     // D: Admin office -> Mirror wing
    { x: -10, z: -10, w: T, d: 3, h: H, after: 4 },    // E: Mirror wing -> Room 306
  ],

  // One terminal per room, in stage order.
  terminals: [
    { x: -28.6, z: 4, face: R90 },
    { x: 0, z: 1, face: 0 },
    { x: 28.6, z: 16, face: -R90 },
    { x: 28.6, z: -17, face: -R90 },
    { x: 0, z: -19, face: 0 },
    { x: -28.6, z: -17, face: R90 },
  ],
  uplink: { x: -24, z: -4, face: R90 },

  // Guards walk their path in a loop. Two points = back and forth. 1 + 2 + 2 + 3 + 3 + 3 guards.
  guards: [
    { path: [[-26, 11], [-14, 11]] },                                  // 1 Lobby
    { path: [[-8, 3], [8, 3], [8, 17], [-8, 17]] },                    // 2 Server hall
    { path: [[0, 5], [0, 12]] },
    { path: [[13, 9], [27, 9]] },                                      // 3 Storage
    { path: [[19, 11], [19, 18], [25, 18], [25, 11]] },
    { path: [[13, -3], [13, -18]] },                                   // 4 Admin office
    { path: [[22, -2], [28, -2]] },
    { path: [[22, -9], [28, -9], [28, -15], [22, -15]] },
    { path: [[-8, -5], [-8, -15]] },                                   // 5 Mirror wing
    { path: [[8, -5], [8, -15]] },
    { path: [[-3, -2], [3, -2]] },
    { path: [[-15.5, -2], [-15.5, -18]] },                             // 6 Room 306
    { path: [[-26, -8], [-19, -8], [-19, -14], [-26, -14]] },
    { path: [[-28, -10], [-28, -2]] },
  ],

  // Cameras swing 45 degrees either side of `face`. 0 + 1 + 1 + 2 + 2 + 2 cameras.
  cameras: [
    { x: 9, z: 1, face: -Math.PI / 4 },                                // 2 Server hall
    { x: 29, z: 1, face: -Math.PI / 4 },                               // 3 Storage, watches door C
    { x: 11, z: -19, face: Math.PI / 4 },                              // 4 Admin office, watches door D
    { x: 29, z: -1, face: -2.9 },                                      // looks up the east wall, not at the door C restart spot
    { x: -9, z: -19, face: Math.PI / 4 },                              // 5 Mirror wing, watches the terminal
    { x: 9, z: -1, face: -R90 },                                       // sweeps the middle, not the door D restart spot
    { x: -29, z: -1, face: 3 * Math.PI / 4 },                          // 6 Room 306, sweeps across the uplink pad
    { x: -27, z: -19, face: Math.PI / 4 },                             // watches the way to the Room 306 terminal
  ],
};
