// Self-check for the wave mix picker and the wave table in config.
import assert from 'node:assert/strict';
import { pickWeighted } from '../src/systems/WaveDirector.js';
import { CONFIG } from '../src/config.js';

const w = { a: 1, b: 3 };
assert.equal(pickWeighted(w, 0), 'a');
assert.equal(pickWeighted(w, 0.24), 'a');
assert.equal(pickWeighted(w, 0.26), 'b');
assert.equal(pickWeighted(w, 0.999), 'b');

// Every kind a wave can send has stats, and all four show up by wave 4.
const kinds = new Set(CONFIG.waves.mix.filter(([from]) => from <= 4).flatMap(([, m]) => Object.keys(m)));
assert.deepEqual([...kinds].sort(), ['brute', 'flyer', 'spitter', 'walker']);
for (const [, m] of CONFIG.waves.mix) for (const k of Object.keys(m)) assert.ok(CONFIG.enemies[k], k);
console.log('waves.test ok');
