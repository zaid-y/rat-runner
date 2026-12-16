// Leak: the 6 round floors inside the terminals (part 2). Pure data, no Three.js, so node can check it.
// From the "Swiss cheese, 6 layers" plan board. You go down from floor 6 to floor 1: building stage 1 leads to
// floor 6, stage 2 to floor 5, and so on. Each floor is round. x runs left to right, -z is "north" (ahead of you
// when you arrive). face = rotation.y; something with face a looks toward (sin a, cos a).
//
// On every floor: walk over the gears to pick them up. With all of them, the hole opens. Crack its lock with the node
// puzzle (puzzle = which grid: 0 = 3x3, 1 = 4x4, 2 = harder 4x4), then drop through. Floor 1 has no puzzle.

const R90 = Math.PI / 2;
const quarterWalls = () => {
  // Floor 2: a cross of walls makes 4 rooms that look the same, with a doorway in each arm and an open middle.
  const T = 0.4, H = 2.4, list = [];
  for (const s of [-1, 1]) {
    list.push([0, s * 10.8, T, 5.6, H], [0, s * 4, T, 4, H]);        // north and south arms
    list.push([s * 10.8, 0, 5.6, T, H], [s * 4, 0, 4, T, H]);        // west and east arms
  }
  return list;
};

export const FLOORS = {
  6: {
    name: 'Application', place: 'the front stage', puzzle: 0, radius: 14, start: [0, 12],
    hint: 'Grab the gear, then crack the lock on the hole and drop through. CAPTCHA bots patrol: stay out of their light, or knock one out from behind with E.',
    blocks: [[-4, -4, 1.2, 1.2, 2.5], [4, -4, 1.2, 1.2, 2.5], [-4, 4, 1.2, 1.2, 2.5], [4, 4, 1.2, 1.2, 2.5]],
    gears: [{ n: 1, x: 0, z: -11 }],
    hole: [0, 0],
    bots: [
      { path: [[-8, -8], [8, -8], [8, 8], [-8, 8]] },
      { path: [[-11, 2], [11, 2]] },
    ],
  },
  5: {
    name: 'Services', place: 'the pipe expressway', puzzle: 0, radius: 14, start: [0, 12],
    hint: 'Two gears. The belts push you sideways, the firewall burns every other 2 seconds, and the IDS eyes sweep the floor.',
    blocks: [[-5, 8, 1.2, 1.2, 2.5], [-2, -9, 1.2, 1.2, 2.5]],
    gears: [{ n: 1, x: -8, z: -9 }, { n: 2, x: 9, z: 6 }],
    hole: [7, -9],
    belts: [{ x: 0, z: -3.5, len: 20, w: 2, dir: -1 }, { x: 0, z: 0.5, len: 20, w: 2, dir: 1 }],
    firewalls: [{ x: 3, z: -4.5, len: 15, alongZ: true }],
    eyes: [{ x: -11, z: 4, face: R90 }, { x: 11, z: -7, face: -R90 }],
  },
  4: {
    name: 'Runtime', place: 'the container yard', puzzle: 1, radius: 14, start: [0, 12],
    hint: 'Two gears behind the containers. Red antivirus men swarm you up close. The power box (E) stuns every one of them near it.',
    blocks: [[-6, -6, 6, 2.4, 2.4], [6, -2, 2.4, 6, 2.4], [-3, 5, 6, 2.4, 2.4], [7, 8, 4, 2.4, 2.4]],
    gears: [{ n: 1, x: -9, z: -9 }, { n: 2, x: 11, z: 1 }],
    hole: [0, -8],
    power: { x: 1, z: -4, face: 0 },
    // The antivirus men ("bugs" in the code) start and wander far from the hole (Designer): each wanders within bugHome of its start, and every start
    // is at least bugHoleClear + bugHome from the hole, so the hole is safe unless a bug follows you there.
    bugHome: 2.5, bugHoleClear: 7,
    bugs: [[-10, -1], [-11, 3], [-11, -4], [10, 3], [11, 6], [11, -3], [2, 4], [-9, 8]],
  },
  3: {
    name: 'OS', place: 'the permissions tower', puzzle: 1, radius: 14, start: [0, 12],
    hint: 'Three gears. Gear 3 is caged until you hold gears 1 and 2. EDR turrets fire if they watch you for a second: use the screens as cover.',
    screens: [[-4, -5, 2.4], [4, -5, 2.4], [-5, 3, 2.4], [5, 3, 2.4], [-9, 6, 2.4], [9, 6, 2.4]],
    gears: [{ n: 1, x: -10, z: -4 }, { n: 2, x: 10, z: -4 }, { n: 3, x: 0, z: -2, cage: true }],
    hole: [0, -11],
    turrets: [{ x: -7, z: -10, face: 0.5 }, { x: 7, z: -10, face: -0.5 }],
  },
  2: {
    name: 'Virtualization', place: 'four rooms that look the same', puzzle: 2, radius: 14, start: [4, 11],
    hint: 'Only one gear is real, and it glows steadily. The flickering ones are honeypot traps.',
    blocks: [...quarterWalls(), [-4.5, -4.5, 1.2, 1.2, 1.2], [4.5, -4.5, 1.2, 1.2, 1.2], [-4.5, 4.5, 1.2, 1.2, 1.2], [4.5, 4.5, 1.2, 1.2, 1.2]],
    gears: [{ n: 1, x: -8, z: -8 }],
    traps: [[8, -8], [8, 8], [-8, 8]],
    hole: [0, 0],
  },
  1: {
    name: 'Firmware', place: 'room 306', puzzle: null, radius: 14, start: [0, 12],
    hint: 'Take the file behind the 306 wall. That wakes the Watchdog and starts a 30-second clock. The bowl (E) distracts it once. Then run for the hole.',
    blocks: [[4, -4.5, 7, 0.6, 2.4], [1, -8.5, 0.6, 8, 2.4]],
    file: [7, -8],
    watchdog: [-3, -8],
    bowl: [-9, -3],
    hole: [-7, 8],
  },
};

// Building stage (0..5) to floor number (6..1).
export const floorForStage = (stage) => 6 - stage;
