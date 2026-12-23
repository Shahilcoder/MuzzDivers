// =============================================================================
// BulletPool.js — a fixed pool of reusable bullet sprites.
//
// Why a pool? Creating and destroying sprites every shot causes garbage-
// collection hitches on mobile. Instead we make CONFIG.bullet.poolSize bullets
// once, keep them all alive but inactive/invisible, and "fire" simply recycles
// an idle one. Nothing is ever destroyed mid-game.
//
// The player's bullets use the defaults (CONFIG.bullet); the spitters' acid
// globs are a second pool with their own texture, size and gravity.
// =============================================================================

import Phaser from 'phaser';
import { CONFIG } from '../config.js';

export default class BulletPool {
  // opts: { key, poolSize, size, speed, lifespanMs, gravity } — any omitted
  // field comes from CONFIG.bullet (gravity defaults to off: straight flight).
  constructor(scene, opts = {}) {
    this.scene = scene;
    const B = CONFIG.bullet;
    this.key = opts.key ?? 'bullet';
    this.speed = opts.speed ?? B.speed;
    this.lifespanMs = opts.lifespanMs ?? B.lifespanMs;
    this.gravity = opts.gravity ?? false;
    const poolSize = opts.poolSize ?? B.poolSize;
    const size = opts.size ?? B.size;

    this.group = scene.physics.add.group({
      defaultKey: this.key,
      maxSize: poolSize,
      allowGravity: this.gravity,
    });

    // Pre-create the whole pool up front, all parked and disabled.
    for (let i = 0; i < poolSize; i++) {
      const bullet = this.group.create(0, 0, this.key);
      bullet.setActive(false).setVisible(false);
      bullet.body.setAllowGravity(this.gravity);
      // Tracer art is long and thin; keep the hitbox a square.
      bullet.body.setSize(size, size);
    }
  }

  // Fire a bullet from (x, y) traveling along `angle` (radians).
  fire(x, y, angle, speed = this.speed) {
    // get() hands back the first inactive bullet, or null if all are in flight.
    const bullet = this.group.get(x, y, this.key);
    if (!bullet) return; // pool exhausted this instant — skip the shot

    bullet.setActive(true).setVisible(true);
    bullet.setPosition(x, y);
    bullet.setRotation(angle); // tracer points along its flight
    bullet.body.setAllowGravity(this.gravity);
    bullet.body.enable = true;

    // Velocity components from the angle.
    bullet.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);

    // Remember when it was fired so update() can expire it.
    bullet.firedAt = this.scene.time.now;
  }

  // Recycle a bullet back into the idle pool.
  recycle(bullet) {
    bullet.setActive(false).setVisible(false);
    bullet.body.enable = false;
    bullet.setVelocity(0, 0);
  }

  // Called each frame: expire bullets that have lived too long or flown far
  // off-screen behind the camera.
  update(scrollX) {
    const now = this.scene.time.now;
    const leftEdge = scrollX - 200;
    const rightEdge = scrollX + this.scene.scale.width + 200;

    this.group.children.forEach((bullet) => {
      if (!bullet || !bullet.active) return true;
      const expired = now - bullet.firedAt > this.lifespanMs;
      const offScreen = bullet.x < leftEdge || bullet.x > rightEdge;
      if (expired || offScreen) this.recycle(bullet);
      return true;
    });
  }
}
