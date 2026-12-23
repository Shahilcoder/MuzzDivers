// =============================================================================
// EnemyManager.js — one recycled pool of bugs of four kinds. WaveDirector
// decides when and which kind spawns; this class spawns them at the map's
// L / R egg nests and steers them every frame.
//
//   walker   hops and chases along the ground (steps, ledges, sludge pits)
//   flyer    ignores terrain, weaves in toward the player
//   brute    tanky; stops and flashes (telegraph), then charges
//   spitter  keeps its distance; its sac glows (telegraph), then it lobs acid
//
// A bug's kind is `enemy.kind` (Phaser already uses `type`). Stats are in
// CONFIG.enemies; the wave's difficulty scaling arrives as hp/speed multipliers.
// =============================================================================

import Phaser from 'phaser';
import { CONFIG } from '../config.js';
import { TILE } from './Level.js';

// Texture keys per kind (BootScene bakes them): walk/fly frames + a pose.
export const ENEMY_ART = {
  walker: { anim: 'walker-walk', first: 'enemy' },
  flyer: { anim: 'flyer-fly', first: 'flyer0' },
  brute: { anim: 'brute-walk', first: 'brute0', pose: 'brute_windup' },
  spitter: { anim: 'spitter-walk', first: 'spitter0', pose: 'spitter_spit' },
};

export default class EnemyManager {
  // globs: a BulletPool for the spitters' acid.
  constructor(scene, level, globs) {
    this.scene = scene;
    this.level = level;
    this.globs = globs;
    const pool = CONFIG.enemies.poolSize;

    this.group = scene.physics.add.group({ defaultKey: 'enemy', maxSize: pool });
    for (let i = 0; i < pool; i++) {
      const enemy = this.group.create(0, 0, 'enemy');
      enemy.setActive(false).setVisible(false);
      enemy.body.enable = false;
      enemy.setCollideWorldBounds(true);
    }
  }

  countActive() {
    return this.group.countActive(true);
  }

  // Activate a pooled bug of `kind` at a nest; hp/speed scaled by the wave.
  // Returns the bug, or null if the pool is full.
  spawn(kind, { x, y }, hpScale = 1, speedScale = 1) {
    const enemy = this.group.getFirstDead(false);
    if (!enemy) return null;
    const stats = CONFIG.enemies[kind];
    const art = ENEMY_ART[kind];
    const flying = kind === 'flyer';

    enemy.kind = kind;
    enemy.stats = stats;
    enemy.setTexture(art.first);
    enemy.clearTint();
    // Ground bugs: FEET at the marker (the cell center, half a tile above the
    // ground); the art is taller than the box, so centering it there would sink
    // the feet into rock. Flyers launch from two tiles above the nest.
    const ts = this.level.tileSize;
    enemy.setActive(true).setVisible(true);
    enemy.setPosition(x, flying ? y - 2 * ts : y - enemy.height / 2);
    enemy.body.enable = true;
    enemy.body.setAllowGravity(!flying);
    const [w, h] = stats.size;
    enemy.body.setSize(w, h, false);
    // Box centered horizontally; flush with the feet (ground) or centered (flyer).
    enemy.body.setOffset((enemy.width - w) / 2, flying ? (enemy.height - h) / 2 : enemy.height - h);
    enemy.anims.timeScale = 1; // a brute killed mid-charge left this at 2.5
    enemy.play(art.anim);
    enemy.setVelocity(0, 0);

    enemy.health = Math.max(1, Math.round(stats.hp * hpScale));
    enemy.speedScale = speedScale;
    enemy.leaping = false;
    enemy.knockUntil = 0;
    enemy.flashUntil = 0;
    enemy.state = 'move'; // brute/spitter: move -> windup -> act
    enemy.stateUntil = 0;
    enemy.readyAt = this.scene.time.now + (stats.cooldownMs ?? 0) * 0.5; // no instant act on spawn
    enemy.phase = Math.random() * Math.PI * 2; // flyer weave offset
    return enemy;
  }

  recycle(enemy) {
    enemy.setActive(false).setVisible(false);
    enemy.body.enable = false;
    enemy.setVelocity(0, 0);
  }

  // Damage a bug hit by a shot travelling along `angle`: flash it white and
  // shove it along the shot. Recycle (and report a kill) when its health hits
  // 0. Returns true if the bug died from this hit.
  damage(enemy, amount = 1, angle = 0) {
    enemy.health -= amount;
    if (enemy.health <= 0) {
      this.recycle(enemy);
      return true;
    }
    const now = this.scene.time.now;
    const F = CONFIG.feel;
    this.flash(enemy, 0xffffff, F.hitFlashMs);
    const shove = F.enemyKnockback * (enemy.stats.knockbackScale ?? 1);
    if (enemy.state !== 'act') {
      // A charging brute or spitting bug isn't interrupted, only flashed.
      enemy.knockUntil = now + F.knockMs;
      enemy.setVelocityX(Math.cos(angle) * shove);
      if (enemy.kind === 'flyer') enemy.setVelocityY(Math.sin(angle) * shove);
    }
    return false;
  }

  flash(enemy, color, ms) {
    enemy.setTint(color).setTintMode(Phaser.TintModes.FILL);
    enemy.flashUntil = this.scene.time.now + ms;
  }

  // Contact damage this bug deals.
  contactDamage(enemy) {
    return enemy.stats.damage ?? CONFIG.player.contactDamage;
  }

  // Terrain collider processCallback filter: flyers pass through rock.
  collidesWithTerrain = (enemy) => enemy.kind !== 'flyer';

  update(time, player) {
    for (const enemy of this.group.children) {
      if (!enemy.active) continue;
      if (enemy.flashUntil && time > enemy.flashUntil) {
        enemy.flashUntil = 0;
        enemy.clearTint();
      }
      // Sludge kills ground bugs; flyers pass over (and through) it.
      if (enemy.kind !== 'flyer' && this.level.isInAcid(enemy)) {
        this.recycle(enemy);
        continue;
      }
      // Shoved by a bullet: let the knockback play out before steering again.
      if (time < enemy.knockUntil) continue;
      this[enemy.kind](enemy, player, time);
    }
  }

  // --- Behaviours ------------------------------------------------------------

  walker(enemy, player) {
    this.chase(enemy, player, player.x < enemy.x ? -1 : 1);
  }

  flyer(enemy, player, time) {
    const s = enemy.stats;
    const dx = player.x - enemy.x;
    const dy = player.y - s.hoverAbove - enemy.y;
    const d = Math.hypot(dx, dy) || 1;
    const speed = s.speed * enemy.speedScale;
    // Weave sideways to the approach so it is a moving target, not a beeline.
    const weave = Math.sin(time / s.wobbleMs * Math.PI * 2 + enemy.phase) * s.wobblePx * 2;
    enemy.setVelocity((dx / d) * speed - (dy / d) * weave, (dy / d) * speed + (dx / d) * weave);
    enemy.setFlipX(dx > 0); // art faces left
  }

  brute(enemy, player, time) {
    const s = enemy.stats;
    const dir = player.x < enemy.x ? -1 : 1;
    if (enemy.state === 'windup') {
      enemy.setVelocityX(0);
      if (time >= enemy.stateUntil) {
        enemy.state = 'act';
        enemy.stateUntil = time + s.chargeMs;
        enemy.chargeDir = dir;
        enemy.setTexture(ENEMY_ART.brute.first);
        enemy.play(ENEMY_ART.brute.anim);
        enemy.anims.timeScale = 2.5;
      }
      return;
    }
    if (enemy.state === 'act') {
      enemy.setVelocityX(enemy.chargeDir * s.chargeSpeed * enemy.speedScale);
      const walled = enemy.chargeDir < 0 ? enemy.body.blocked.left : enemy.body.blocked.right;
      if (time >= enemy.stateUntil || walled) {
        enemy.state = 'move';
        enemy.readyAt = time + s.cooldownMs;
        enemy.anims.timeScale = 1;
      }
      return;
    }
    const sameLevel = Math.abs(player.body.bottom - enemy.body.bottom) < this.level.tileSize;
    if (time >= enemy.readyAt && enemy.body.onFloor() && sameLevel && Math.abs(player.x - enemy.x) < s.chargeRange) {
      this.windup(enemy, 'brute', 0xff7a3a, time);
      return;
    }
    this.chase(enemy, player, dir);
  }

  spitter(enemy, player, time) {
    const s = enemy.stats;
    const dx = player.x - enemy.x;
    const dir = dx < 0 ? -1 : 1;
    const dist = Math.abs(dx);
    if (enemy.state === 'windup') {
      enemy.setVelocityX(0);
      enemy.setFlipX(dir > 0);
      if (time >= enemy.stateUntil) {
        this.spit(enemy, player);
        enemy.state = 'move';
        enemy.readyAt = time + s.cooldownMs;
        enemy.play(ENEMY_ART.spitter.anim);
      }
      return;
    }
    if (time >= enemy.readyAt && enemy.body.onFloor() && dist < s.range) {
      this.windup(enemy, 'spitter', 0x9dff4a, time);
      return;
    }
    // Hold the range: approach when far, stand when close, back off when crowded.
    if (dist > s.keepDistance) this.chase(enemy, player, dir);
    else if (dist < s.keepDistance * 0.6) this.chase(enemy, player, -dir, dir);
    else {
      enemy.setVelocityX(0);
      enemy.setFlipX(dir > 0);
    }
  }

  // Telegraph: stop, strike the pose, flash, sound; the act follows windupMs later.
  windup(enemy, kind, color, time) {
    enemy.state = 'windup';
    enemy.stateUntil = time + enemy.stats.windupMs;
    enemy.stop();
    enemy.setTexture(ENEMY_ART[kind].pose);
    enemy.setVelocityX(0);
    this.flash(enemy, color, enemy.stats.windupMs * 0.5);
    this.scene.events.emit('enemy-windup', kind);
  }

  // Lob an acid glob on a ballistic arc that lands on the player (the low
  // solution; 45 degrees if the player is out of reach at this speed).
  spit(enemy, player) {
    const v = enemy.stats.globSpeed;
    const g = CONFIG.gravity;
    const x = Math.abs(player.x - enemy.x) || 1;
    const h = enemy.y - player.y; // target height above the mouth (up = +)
    const disc = v ** 4 - g * (g * x * x + 2 * h * v * v);
    const theta = disc >= 0 ? Math.atan2(v * v - Math.sqrt(disc), g * x) : Math.PI / 4;
    const sx = player.x < enemy.x ? -1 : 1;
    this.globs.fire(enemy.x + sx * 16, enemy.y - 8, Math.atan2(-Math.sin(theta), sx * Math.cos(theta)), v);
    this.scene.events.emit('enemy-spit');
  }

  // Ground steering shared by walkers, brutes and spitters: move along `dir`,
  // hop walls and pits, and chase vertically through ledges. `face` overrides
  // which way the art faces (a spitter backing off still looks at you).
  chase(enemy, player, dir, face = dir) {
    const s = enemy.stats;
    const body = enemy.body;
    enemy.setFlipX(face > 0); // art faces left

    if (body.onFloor()) {
      // Drop through the ledge we stand on when the player is below, jump up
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
        if (enemy.leaping || climb) enemy.setVelocityY(s.jumpVelocity);
      }
    }
    enemy.setVelocityX(dir * (enemy.leaping ? s.leapSpeed : s.speed) * enemy.speedScale);
  }
}
