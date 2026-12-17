// Run: node test/hitside.test.mjs
// The red flash must show on the side of the screen the hit came from.
import assert from 'node:assert/strict';
import { hitSide } from '../js/world.js';

const R90 = Math.PI / 2;
for (const [yaw, dx, dz, side] of [
  [0, 0, -3, 'top'], [0, 3, 0, 'right'], [0, 0, 3, 'bottom'], [0, -3, 0, 'left'],     // you look toward -z
  [R90, -3, 0, 'top'], [R90, 0, -3, 'right'], [R90, 3, 0, 'bottom'], [R90, 0, 3, 'left'],     // turned left, toward -x
]) assert.equal(hitSide(yaw, dx, dz), side, `yaw ${yaw}, ${dx},${dz}`);
console.log('ALL OK');
