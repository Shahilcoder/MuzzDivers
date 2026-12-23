// =============================================================================
// WaveDirector.js — numbered waves with breathers in between. Endless: each
// wave sends more bugs, faster, from a richer mix, and past CONFIG.waves.scaleFrom
// they also get tougher and quicker.
//
//   break  -> banner + countdown, no spawns, pickups come back
//   active -> spawn this wave's budget from the egg nests (alternating L / R);
//             when it is spent and every bug is dead, bank the clear bonus
//             and go back to break
//
// A music drop (super mode) halves the spawn gap and those extra bugs don't
// use up the budget: the drop is a horde for super mode to mow down.
//
// Talks to the scene through events: 'wave-break' (next wave, ms),
// 'wave-start' (wave), 'wave-clear' (wave, bonus).
// =============================================================================

import { CONFIG } from '../config.js';

export default class WaveDirector {
  constructor(scene, enemies, spawns) {
    this.scene = scene;
    this.enemies = enemies;
    this.spawns = spawns;
    this.wave = 0;
    this.nextSpawnPoint = 0;
    this.toBreak(CONFIG.waves.firstBreakMs);
  }

  toBreak(ms) {
    this.state = 'break';
    this.stateUntil = this.scene.time.now + ms;
    this.scene.events.emit('wave-break', this.wave + 1, ms);
  }

  start() {
    const W = CONFIG.waves;
    this.wave += 1;
    this.state = 'active';
    this.budget = W.base + W.perWave * (this.wave - 1);
    this.spawned = 0;
    this.lastSpawn = 0;
    this.gapMs = Math.max(W.spawnMinMs, W.spawnStartMs - W.spawnStepMs * (this.wave - 1));
    const past = Math.max(0, this.wave - W.scaleFrom + 1);
    this.hpScale = 1 + past * W.hpPerWave;
    this.speedScale = 1 + past * W.speedPerWave;
    this.mix = W.mix.filter(([from]) => from <= this.wave).at(-1)[1];
    this.scene.events.emit('wave-start', this.wave);
  }

  // Bugs this wave still has to send or kill (for the HUD).
  remaining() {
    return this.state === 'active' ? this.budget - this.spawned + this.enemies.countActive() : 0;
  }

  update(time, superMode) {
    if (this.state === 'break') {
      if (time >= this.stateUntil) this.start();
      return;
    }

    const horde = superMode;
    const gap = this.gapMs * (horde ? CONFIG.waves.superSpawnFactor : 1);
    if ((horde || this.spawned < this.budget) && time - this.lastSpawn >= gap) {
      const i = this.nextSpawnPoint;
      if (this.enemies.spawn(pickWeighted(this.mix), this.spawns[i], this.hpScale, this.speedScale)) {
        this.scene.events.emit('enemy-spawn', i); // the nest wobbles
        if (!horde) this.spawned += 1;
        this.nextSpawnPoint = (i + 1) % this.spawns.length;
      }
      this.lastSpawn = time;
    }

    if (this.spawned >= this.budget && this.enemies.countActive() === 0) {
      const bonus = CONFIG.waves.clearBonus * this.wave;
      this.scene.events.emit('wave-clear', this.wave, bonus);
      this.toBreak(CONFIG.waves.breakMs);
    }
  }
}

// Pick a key from { key: weight }.
export function pickWeighted(weights, r = Math.random()) {
  const entries = Object.entries(weights);
  let t = r * entries.reduce((s, [, w]) => s + w, 0);
  for (const [key, w] of entries) if ((t -= w) < 0) return key;
  return entries.at(-1)[0];
}
