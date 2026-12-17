// Leak: the 6 round floors inside the terminals (part 2). Pure data, no Three.js, so node can check it.
// From the "Swiss cheese, 6 layers" plan board. You go down from floor 6 to floor 1: the school server
// starts at floor 6, and each hole leads one floor down. Each floor is round. x runs left to right, -z is "north" (ahead of you
// when you arrive). face = rotation.y; something with face a looks toward (sin a, cos a).
//
// On every floor: walk over the gears to pick them up. With all of them, the hole opens. Crack its lock with the node
// puzzle (puzzle = which grid: 0 = 3x3, 1 = 4x4, 2 = harder 4x4), then drop through. Floor 1 has no puzzle.

const R90 = Math.PI / 2;
const quarterWalls = () => {
  // Floor 2: a cross of walls makes 4 rooms that look the same, with a doorway in each arm and an open middle.
  const T = 0.4, H = 2.4, list = [];
  for (const s of [-1, 1]) {
    list.push([0, s * 10.8, T, 5.6, H, 'plaster'], [0, s * 4, T, 4, H, 'plaster']);        // north and south arms
    list.push([s * 10.8, 0, 5.6, T, H, 'plaster'], [s * 4, 0, 4, T, H, 'plaster']);        // west and east arms
  }
  return list;
};

// blocks = [x, z, width, depth, height, kind]. Kinds: pillar, container, plaster, brick, wood (createStageBlock in art.js).
export const FLOORS = {
  6: {
    // From the "front stage" page of the plan board, turned half round so you still arrive facing -z.
    name: 'Application', place: 'the front stage', puzzle: 0, radius: 14, start: [0, 12],
    hint: 'Grab the gear, then crack the lock on the hole at the far side. Two more CAPTCHA bots wait behind the wooden wall and come out when you take the gear. Hide behind the pillars, or knock a bot out from behind with E.',
    blocks: [[4.7, 5.3, 2.3, 2.3, 4.4, 'pillar'], [-5.6, 4.2, 2.3, 2.3, 4.4, 'pillar'], [4.7, -5.1, 2.3, 2.3, 4.4, 'pillar'], [-5.6, -5.1, 2.3, 2.3, 4.4, 'pillar']],
    flats: [[9.2, -6.2, 4], [9.2, 0, 4], [9.2, 6.2, 4]],             // wooden stage wall: x, z, length along z
    button: [0, 0],                                                  // the Publish button, only for show on this floor
    pits: [[-8.4, 7.6], [6.4, -10]],                                 // fall in and you are back at the start, with more danger
    cheese: [-4.2, 11.7],
    gears: [{ n: 1, x: -11.2, z: 0 }],
    hole: [0, -10.4],
    // A bot with a post waits there, looking along face, until you take the gear (or it notices you). Then it walks its path.
    bots: [
      { path: [[-3.2, 3.8], [2.8, 3.8]] },
      { path: [[7.6, 3], [7.6, -7.6]], post: [11.4, 3.1], face: -R90 },
      { path: [[7.6, -3], [-8, -3]], post: [11.4, -3.1], face: -R90 },
    ],
  },
  5: {
    name: 'Services', place: 'the pipe expressway', puzzle: 0, radius: 14, start: [0, 12],
    hint: 'Two gears. The belts push you sideways, the firewall burns every other 2 seconds, and the IDS eyes sweep the floor.',
    blocks: [[-5, 8, 1.2, 1.2, 4.4, 'pillar'], [-2, -9, 1.2, 1.2, 4.4, 'pillar']],
    pits: [[-11, -3.5], [11, 0.5]],                                  // the belts carry you into them
    cheese: [4, 10.8],
    gears: [{ n: 1, x: -8, z: -9 }, { n: 2, x: 9, z: 6 }],
    hole: [7, -9],
    belts: [{ x: 0, z: -3.5, len: 20, w: 2, dir: -1 }, { x: 0, z: 0.5, len: 20, w: 2, dir: 1 }],
    firewalls: [{ x: 3, z: -4.5, len: 15, alongZ: true }],
    eyes: [{ x: -11, z: 4, face: R90 }, { x: 11, z: -7, face: -R90 }],
  },
  4: {
    name: 'Runtime', place: 'the container yard', puzzle: 1, radius: 14, start: [0, 12],
    hint: 'Two gears behind the containers. Robot flies swarm you up close. The power box (E) stuns every one of them near it.',
    blocks: [[-6, -6, 6, 2.4, 2.4, 'container'], [6, -2, 2.4, 6, 2.4, 'container'], [-3, 5, 6, 2.4, 2.4, 'container'], [7, 8, 4, 2.4, 2.4, 'container']],
    pits: [[-7.5, 1.5], [-6.6, 9.8]],
    cheese: [4, 11.2],
    gears: [{ n: 1, x: -9, z: -9 }, { n: 2, x: 11, z: 1 }],
    hole: [0, -8],
    power: { x: 1, z: -4, face: 0 },
    // The flies ("bugs" in the code) start and wander far from the hole (Designer): each wanders within bugHome of its start, and every start
    // is at least bugHoleClear + bugHome from the hole, so the hole is safe unless a bug follows you there.
    bugHome: 2.5, bugHoleClear: 7,
    bugs: [[-10, -1], [-11, 3], [-11, -4], [10, 3], [11, 6], [11, -3], [2, 4], [-9, 8]],
  },
  3: {
    name: 'OS', place: 'the permissions tower', puzzle: 1, radius: 14, start: [0, 12],
    hint: 'Three gears. Gear 3 is caged until you hold gears 1 and 2. EDR turrets fire if they watch you for a second: use the screens as cover.',
    screens: [[-4, -5, 2.4], [4, -5, 2.4], [-5, 3, 2.4], [5, 3, 2.4], [-9, 6, 2.4], [9, 6, 2.4]],
    pits: [[-9.3, -7.7], [8, 9]],
    cheese: [-3.5, 11.5],
    gears: [{ n: 1, x: -10, z: -4 }, { n: 2, x: 10, z: -4 }, { n: 3, x: 0, z: -2, cage: true }],
    hole: [0, -11],
    turrets: [{ x: -7, z: -10, face: 0.5 }, { x: 7, z: -10, face: -0.5 }],
  },
  2: {
    name: 'Virtualization', place: 'four rooms that look the same', puzzle: 2, radius: 14, start: [4, 11],
    hint: 'Only one gear is real, and it glows steadily. The flickering ones are honeypot traps.',
    blocks: [...quarterWalls(), [-4.5, -4.5, 1.2, 1.2, 1.2, 'wood'], [4.5, -4.5, 1.2, 1.2, 1.2, 'wood'], [-4.5, 4.5, 1.2, 1.2, 1.2, 'wood'], [4.5, 4.5, 1.2, 1.2, 1.2, 'wood']],
    // No pits or cheese here: anything extra would tell the four rooms apart.
    gears: [{ n: 1, x: -8, z: -8 }],
    traps: [[8, -8], [8, 8], [-8, 8]],
    hole: [0, 0],
  },
  1: {
    name: 'Firmware', place: 'room 306', puzzle: null, radius: 14, start: [0, 12],
    hint: 'Take the file behind the 306 wall. That wakes the Watchdog and starts a 60-second clock. Fight it with your blaster and Ghost\'s combat skills (Q/1 Decoy, 2 EMP, 3 Surge), or distract it once with the bowl (E). The hole opens only after the Watchdog falls.',
    blocks: [[4, -4.5, 7, 0.6, 2.4, 'brick'], [1, -8.5, 0.6, 8, 2.4, 'brick']],
    pits: [[-8.5, -8], [8, 6]],
    cheese: [4, 11.2],
    file: [7, -8],
    watchdog: [-3, -8],
    bowl: [-9, -3],
    hole: [-7, 8],
  },
};

// Floors already done (0..5) to floor number (6..1).
export const floorForStage = (stage) => 6 - stage;
