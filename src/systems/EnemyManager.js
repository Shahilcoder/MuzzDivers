// =============================================================================
// EnemyManager.js — a recycled pool of enemies that spawn at the map's two
// far-end spawn points (L / R in the level map), alternating, and walk toward
// the player.
//
// Each enemy is an arcade sprite with gravity, so it drops onto the ground.
// Steering is deliberately simple: walk toward the player, and hop when a wall
// blocks the way or the ground runs out (that's how they climb steps and leap
// sludge pits). Enemies that land in the sludge are recycled back into the pool.
// =============================================================================

import { CONFIG } from '../config.js';
import { TILE } from './Level.js';

export default class EnemyManager {
  constructor(scene, level) {
    this.scene = scene;
    this.level = level;

    // Physics group with gravity ON (enemies fall onto terrain).
    this.group = scene.physics.add.group({
      defaultKey: 'enemy',
      maxSize: CONFIG.enemy.poolSize,
    });

    // Pre-create the pool, parked and disabled.
    for (let i = 0; i < CONFIG.enemy.poolSize; i++) {
      const enemy = this.group.create(0, 0, 'enemy');
      enemy.setActive(false).setVisible(false);
      enemy.body.enable = false;
      enemy.setCollideWorldBounds(true);
    }

    this.lastSpawnTime = 0; // timestamp of the most recent spawn
    this.nextSpawn = 0; // index into level.spawns, alternates L / R
  }

  // How many enemies are currently alive on-screen.
  countActive() {
    return this.group.countActive(true);
  }

  // Activate a pooled enemy at a spawn point; it drops in and lands. Returns
  // the enemy, or null if the pool is full.
  spawnAt({ x, y }) {
    const enemy = this.group.getFirstDead(false);
    if (!enemy) return null;

    // FEET at the marker (the cell center, half a tile above the ground). The
    // art is taller than the hitbox, so centering the sprite there would sink
    // the feet into the rock, past where Arcade can push them back out.
    enemy.setActive(true).setVisible(true).setPosition(x, y - enemy.height / 2);
    enemy.body.enable = true;
    // The art is wider/taller than the hitbox (legs); keep the box centered
    // horizontally but flush with the feet so the bug stands ON the ground.
    const s = CONFIG.enemy.size;
    enemy.body.setSize(s, s, false);
    enemy.body.setOffset((enemy.width - s) / 2, enemy.height - s);
    enemy.play('enemy-walk');
    enemy.setVelocity(0, 0);
    enemy.health = CONFIG.enemy.health;
    enemy.leaping = false;
    return enemy;
  }

  // Recycle an enemy back into the dormant pool.
  recycle(enemy) {
    enemy.setActive(false).setVisible(false);
    enemy.body.enable = false;
    enemy.setVelocity(0, 0);
  }

  // Damage an enemy; recycle (and report a kill) when its health hits 0.
  // Returns true if the enemy died from this hit.
  damage(enemy, amount = 1) {
    enemy.health -= amount;
    if (enemy.health <= 0) {
      this.recycle(enemy);
      return true;
    }
    return false;
  }

  // Decide whether to spawn a new enemy this frame. Throttled by
  // spawnIntervalMs and capped by the pool size; alternates spawn points.
  maybeSpawn(time) {
    if (time - this.lastSpawnTime < CONFIG.enemy.spawnIntervalMs) {
      return;
    }

    if (this.countActive() >= CONFIG.enemy.poolSize) {
      return;
    }

    const spawns = this.level.spawns;
    // Announce which spawn point fired, so its egg nest can react.
    if (this.spawnAt(spawns[this.nextSpawn])) this.scene.events.emit('enemy-spawn', this.nextSpawn);
    this.nextSpawn = (this.nextSpawn + 1) % spawns.length;
    this.lastSpawnTime = time;
  }

  // Called every frame: spawn, steer enemies toward the player, and recycle
  // any that fell into acid.
  update(time, player) {
    this.maybeSpawn(time);

    const E = CONFIG.enemy;
    this.group.getChildren().forEach((enemy) => {
      if (!enemy || !enemy.active) return true;
      const body = enemy.body;

      // Walk toward the player; gravity handles the vertical.
      const dir = player.x < enemy.x ? -1 : 1;
      enemy.setFlipX(dir > 0); // art faces left

      if (body.onFloor()) {
        // Chase vertically through ledges, the way the player can: drop
        // through the ledge we stand on when the player is below, jump up
        // onto a ledge just ahead when the player is above.
        // ponytail: greedy one-ledge-at-a-time, not pathfinding — a perch
        // that needs a chain of jumps the bugs only reach by luck. Add a
        // ledge graph + BFS if that matters.
        const ts = this.level.tileSize;
        const dy = player.body.bottom - body.bottom;
        const onLedge = this.level.tileAt(enemy.x, body.bottom + 1) === TILE.LEDGE;
        if (dy > ts / 2 && onLedge) {
          enemy.dropUntil = this.scene.time.now + CONFIG.player.dropMs;
          enemy.leaping = false;
        } else {
          // Hop when a wall blocks the way or the ground ahead runs out.
          const walled = dir < 0 ? body.blocked.left : body.blocked.right;
          const cliff = !this.level.isGroundAt(enemy.x + dir * 40, body.bottom + 48); // deep enough to see down a 45° slope
          const climb = dy < -ts && this.level.isLedgeAbove(enemy.x + (dir * ts) / 2, body.bottom);
          enemy.leaping = walled || cliff;
          if (enemy.leaping || climb) enemy.setVelocityY(E.jumpVelocity);
        }
      }
      enemy.setVelocityX(dir * (enemy.leaping ? E.leapSpeed : E.speed));

      if (this.level.isInAcid(enemy)) this.recycle(enemy);
      return true;
    });
  }
}
