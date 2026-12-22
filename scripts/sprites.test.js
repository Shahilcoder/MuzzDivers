// Self-check for scripts/sprites.js: each kind of bad art is caught, good art isn't.
import assert from 'node:assert/strict';
import { collect, check } from './sprites.js';

const mod = {
  PIXEL: 3,
  TROOPER_PIXEL: 2,
  PALETTE: { a: '#ff0000' },
  OK: ['a.', '.a'],
  RAGGED: ['aa', 'a'],
  BADCHAR: ['az'],
  ANIM: [['a'], ['aa']],
};
const { errors } = check(collect(mod), mod.PALETTE);
assert.deepEqual(errors, [
  'RAGGED: row 1 is 1 wide, expected 2',
  'BADCHAR: chars not in PALETTE: z',
  'ANIM: frames differ in size (1x1, 2x1)',
]);
console.log('sprites.test ok');
