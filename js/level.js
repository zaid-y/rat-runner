// Leak: the building map. Pure data, no Three.js and no page, so node can check it.
// x runs left to right. z runs toward the starting camera, so -z is "north" (up the screen at the start).
// The building is 40 x 40, centred on 0, and split into 4 rooms of 20 x 20:
//   Room 1 (south-west)  -> Room 2 (north-west) -> Room 3 (north-east) -> Room 4 (south-east, the uplink).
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
const hWall = (z, x1, x2, gaps = []) => pieces(x1, x2, gaps).map(([a, b]) => ({ x: (a + b) / 2, z, w: b - a, d: T, h: H }));
const vWall = (x, z1, z2, gaps = []) => pieces(z1, z2, gaps).map(([a, b]) => ({ x, z: (a + b) / 2, w: T, d: b - a, h: H }));

export const LEVEL = {
  wallHeight: H,
  navBounds: { x1: -24, z1: -24, x2: 24, z2: 28 },   // where guards can walk (the building plus the yard by the door)
  playerStart: { x: -10, z: 25, face: Math.PI },       // outside the front door, facing the building
  checkpoint: { x: 10, z: 2, face: 0 },                // caught during the upload: start again just inside room 4

  walls: [
    ...hWall(-20, -20.2, 20.2),                          // outer walls
    ...hWall(20, -20.2, 20.2, [[-11.5, -8.5]]),          // front door gap (always open)
    ...vWall(-20, -20, 20),
    ...vWall(20, -20, 20),
    ...hWall(0, -20, 0, [[-11.5, -8.5]]),                // room 1 / room 2, door A
    ...hWall(0, 0, 20, [[8.5, 11.5]]),                   // room 3 / room 4, door C
    ...vWall(0, -20, 0, [[-11.5, -8.5]]),                // room 2 / room 3, door B
    ...vWall(0, 0, 20),                                  // room 1 / room 4, solid
    { x: 7, z: 6, w: 14, d: T, h: H },                   // room 4 inner wall, so guards take the long way round
  ],

  // Cover: partitions (2 high) and crates (1.2 high). All of them block movement and sight.
  cover: [
    { x: -14, z: 11.5, w: 4, d: 0.4, h: 1.2 }, { x: -4, z: 12, w: 0.4, d: 5, h: H }, { x: -5, z: 5, w: 1.6, d: 1.6, h: 1.2 },
    { x: -10, z: -10, w: 6, d: 0.4, h: H }, { x: -15, z: -3, w: 0.4, d: 4, h: H }, { x: -5, z: -15, w: 2, d: 2, h: 1.2 },
    { x: 10, z: -11, w: 0.4, d: 6, h: H }, { x: 6, z: -15, w: 3, d: 0.4, h: 1.2 }, { x: 16, z: -7, w: 4, d: 0.4, h: H },
    { x: 12, z: 13, w: 2, d: 2, h: 1.2 },
    { x: 7.2, z: 12.3, w: 1, d: 1, h: H }, { x: 7.2, z: 15.7, w: 1, d: 1, h: H },   // pillars beside the uplink pad
  ],

  // Doors fill wall gaps. Each opens when terminal number `after` is hacked.
  doors: [
    { x: -10, z: 0, w: 3, d: T, h: H, after: 0 },
    { x: 0, z: -10, w: T, d: 3, h: H, after: 1 },
    { x: 10, z: 0, w: 3, d: T, h: H, after: 2 },
  ],

  terminals: [
    { x: -18.6, z: 3, face: R90, keys: 4 },
    { x: -18.6, z: -17, face: R90, keys: 6 },
    { x: 18.6, z: -17, face: -R90, keys: 8 },
  ],
  uplink: { x: 4, z: 14, face: R90 },

  // Guards walk their path in a loop. Two points = back and forth.
  guards: [
    { path: [[-17, 16], [-9, 16], [-9, 7], [-17, 7]] },                // room 1
    { path: [[-17, -6], [-17, -13], [-3, -13], [-3, -6]] },            // room 2
    { path: [[-14, -18], [-2, -18]] },
    { path: [[3, -3], [17, -3]] },                                     // room 3
    { path: [[12.5, -10], [12.5, -18.5], [16, -18.5], [16, -10]] },
    { path: [[3, -6], [3, -18]] },
    { path: [[17, 8], [17, 18]] },                                     // room 4, guards the gap past the inner wall
    { path: [[9, 9], [15, 9], [15, 17], [9, 17]] },                    // room 4, circles the crate
  ],

  // Cameras swing 45 degrees either side of `face`.
  cameras: [
    { x: -1, z: -19, face: -Math.PI / 4 },                             // room 2, watches door B
    { x: 19, z: -1, face: -3 * Math.PI / 4 },                          // room 3, watches door C
    { x: 1, z: -19, face: Math.PI / 4 },                               // room 3, watches door B from inside
    { x: 1, z: 7, face: Math.atan2(4.8, 7) },                          // room 4, sweeps across the uplink pad
  ],
};
