// =============================================================================
// Juice.js — every bit of combat feedback in one place: camera look-ahead and
// shot kick, screen shake, hit-stop, impact sparks, ground splats, death
// bursts, the muzzle glow, the hurt flash and sound effects.
//
// Gameplay code just reports what happened (shot, hit, kill, hurt, pickup);
// this decides how it looks and sounds. All strengths live in CONFIG.feel and
// CONFIG.sfx, so juice can be dialed down if it ever hurts readability.
// Super mode's own look (aura, trail, its stronger shake) stays in
// SuperModeEffects.
// =============================================================================

import Phaser from 'phaser';
import { CONFIG } from '../config.js';
import { PIXEL } from '../assets/sprites.js';
import { TILE } from './Level.js';

export default class Juice {
  constructor(scene, level) {
    this.scene = scene;
    this.level = level;
    const F = CONFIG.feel;

    this.kickX = 0; // camera kick, px, decays to 0
    this.kickY = 0;
    this.lookX = 0; // camera look-ahead, px, eased toward the aim
    this.lookY = 0;
    this.hitStopReadyAt = 0;
    this.lastSfx = {}; // key -> time last played (throttle)

    // Muzzle glow: the soft superGlow texture, tiny and brief, at the barrel.
    this.muzzle = scene.add
      .image(0, 0, 'superGlow')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(F.muzzleGlowColor)
      .setScale(F.muzzleGlowScale)
      .setDepth(12)
      .setVisible(false);
    this.muzzleUntil = 0;

    // Impact sparks where bullets land (rock or bug).
    this.sparks = scene.add
      .particles(0, 0, 'spark', {
        emitting: false,
        lifespan: { min: 120, max: 260 },
        speed: { min: 80, max: 260 },
        scale: { start: 1, end: 0 },
        gravityY: 600,
      })
      .setDepth(13);

    // Armor chips that fly off when the super suit comes apart.
    this.plates = scene.add
      .particles(0, 0, 'plate_bit', {
        emitting: false,
        lifespan: { min: 400, max: 700 },
        speed: { min: 120, max: 320 },
        angle: { min: 200, max: 340 }, // mostly upward
        gravityY: 1300,
        rotate: { start: 0, end: 540 },
        scale: { start: PIXEL / 2 + 0.5, end: PIXEL / 2 },
        alpha: { start: 1, end: 0 },
      })
      .setDepth(13);

    // Permanent ichor splats on the ground; the oldest is reused past splatMax.
    this.splats = [];
    this.nextSplat = 0;

    // One-shot animated effects (pixelfx sheets), pooled.
    this.fx = scene.add.group();
  }

  // Called every frame after the player moved. Eases the look-ahead toward the
  // aim and decays the shot kick; the camera's follow lerp smooths the rest.
  update(player, aiming) {
    const F = CONFIG.feel;
    const tx = aiming ? Math.cos(player.aimAngle) * F.lookAheadPx : 0;
    const ty = aiming ? Math.sin(player.aimAngle) * F.lookAheadPx * 0.5 : 0;
    this.lookX += (tx - this.lookX) * F.lookAheadLerp;
    this.lookY += (ty - this.lookY) * F.lookAheadLerp;
    this.kickX *= F.kickDecay;
    this.kickY *= F.kickDecay;
    // followOffset is subtracted from the target, so -look leads the view.
    this.scene.cameras.main.setFollowOffset(this.kickX - this.lookX, this.kickY - this.lookY);

    if (this.muzzle.visible && this.scene.time.now > this.muzzleUntil) this.muzzle.setVisible(false);
  }

  // Phaser ignores a shake while another runs, so the per-shot shake (and
  // super mode's) would swallow the stronger ones: those pass force = true.
  shake([ms, intensity], force = false) {
    this.scene.cameras.main.shake(ms, intensity, force);
  }

  // Throttled one-shot sound. Missing keys are skipped, so the game runs
  // before the sound files are in.
  sfx(key) {
    const s = CONFIG.sfx[key];
    const now = this.scene.time.now;
    if (!s || !this.scene.cache.audio.exists(key) || now - (this.lastSfx[key] ?? -1e9) < s.gapMs) return;
    this.lastSfx[key] = now;
    this.scene.sound.play(key, { volume: s.volume, detune: Phaser.Math.Between(-s.detune, s.detune) });
  }

  // The player fired from (x, y) along `angle`; the barrel tip is `muzzleDist` out.
  shot(x, y, angle, superMode, muzzleDist = CONFIG.feel.muzzleDist) {
    const F = CONFIG.feel;
    this.kickX += Math.cos(angle) * F.kickPx; // view jolts against the shot
    this.kickY += Math.sin(angle) * F.kickPx;
    if (!superMode) this.shake(F.shake.shot); // super mode has its own, bigger shake
    this.muzzle
      .setPosition(x + Math.cos(angle) * muzzleDist, y + Math.sin(angle) * muzzleDist)
      .setVisible(true);
    this.muzzleUntil = this.scene.time.now + F.muzzleGlowMs;
    this.sfx('shot');
  }

  // A bullet stopped at (x, y).
  impact(x, y, count = 4) {
    this.sparks.explode(count, x, y);
  }

  enemyHit(enemy) {
    this.impact(enemy.x, enemy.y, 3);
    this.sfx('hit');
  }

  // A bug died: burst, splat, shake, hit-stop. `big` = brute or a lucky roll.
  enemyKilled(enemy, superMode) {
    const F = CONFIG.feel;
    const big = enemy.kind === 'brute' || Math.random() < F.bigExplosionChance;
    this.playFx(big ? 'explosion' : 'bug_death', enemy.x, enemy.y);
    this.splatBelow(enemy.x, enemy.body.bottom);
    this.shake(big ? F.shake.big : F.shake.kill, true);
    this.sfx(big ? 'explode' : 'kill');
    this.hitStop(superMode);
  }

  playerHurt() {
    const F = CONFIG.feel;
    this.shake(F.shake.hurt, true);
    this.scene.cameras.main.flash(F.hurtFlashMs, 255, 60, 60);
    this.sfx('hurt');
  }

  playerDeath(player) {
    this.playFx('explosion', player.x, player.y);
    this.shake(CONFIG.feel.shake.big, true);
    this.sfx('death');
  }

  // Super suit locks on (energy burst at the chest) or comes apart (chips fly).
  suit(player, on) {
    const fx = CONFIG.superMode.effects;
    this.shake(fx.suitShake, true);
    if (on) {
      this.playFx('suit_burst', player.x, player.y - 6);
      this.sfx('suitUp');
    } else {
      this.plates.explode(10, player.x, player.y - 8);
      this.sfx('suitDown');
    }
  }

  // The gun swapped mid-suit: a small puff of sparks where it sits.
  gunSwap(x, y) {
    this.impact(x, y, 6);
  }

  pickup(x, y) {
    this.playFx('pickup_sparkle', x, y);
    this.sfx('pickup');
  }

  // Freeze physics for a beat so a kill lands. Skipped in super mode, where
  // kills come every few frames and stutter would hide the speed.
  hitStop(superMode) {
    const F = CONFIG.feel;
    const now = this.scene.time.now;
    if (superMode || now < this.hitStopReadyAt) return;
    this.hitStopReadyAt = now + F.hitStopCooldownMs;
    const world = this.scene.physics.world;
    world.pause();
    this.scene.time.delayedCall(F.hitStopMs, () => world.resume());
  }

  // Play a pixelfx animation once at (x, y), from a recycled sprite.
  playFx(name, x, y) {
    const key = `fx-${name}`;
    if (!this.scene.anims.exists(key)) return;
    const s = this.fx.get(x, y, name);
    s.setActive(true).setVisible(true).setScale(PIXEL).setDepth(14).setPosition(x, y);
    s.play(key);
    s.once('animationcomplete', () => s.setActive(false).setVisible(false));
  }

  // Drop an ichor splat on the first ground under (x, feetY), if any (none
  // over a sludge pit).
  splatBelow(x, feetY) {
    const ts = this.level.tileSize;
    for (let y = feetY; y < feetY + 6 * ts; y += 2) {
      const tile = this.level.tileAt(x, y);
      if (tile === TILE.ACID || tile === TILE.ACID_TOP) return;
      if (!this.level.isSolidAt(x, y) && tile !== TILE.LEDGE) continue;
      let splat = this.splats[this.nextSplat];
      if (!splat) {
        splat = this.scene.add.image(0, 0, 'splat').setOrigin(0.5, 1).setDepth(-0.5);
        this.splats.push(splat);
      }
      this.nextSplat = (this.nextSplat + 1) % CONFIG.feel.splatMax;
      splat.setPosition(Math.round(x), Math.round(y) + PIXEL).setFlipX(Math.random() < 0.5);
      return;
    }
  }
}
