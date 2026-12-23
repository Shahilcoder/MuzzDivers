// =============================================================================
// Player.js — the controllable character.
//
// Extends an Arcade physics sprite so it has a velocity/gravity body. The scene
// calls player.update(leftStick, rightStick) every frame; this class turns those
// two input vectors into movement, jumping, aiming, and firing. It also owns
// health and the post-hit invincibility window.
// =============================================================================

import Phaser from 'phaser';
import { CONFIG } from '../config.js';
import {
  GUN_ORIGIN,
  GUN_ORIGIN_SUPER,
  GUN_MUZZLE,
  GUN_MUZZLE_SUPER,
  SHOULDER,
  PLAYER_BOB,
  PLAYER_LEAN,
  PIXEL,
} from '../assets/sprites.js';

// Shot animation, by ms since the shot: [big flash + hard kick, small flash +
// settling kick], then back to the plain gun.
const FIRE_STAGE_MS = [45, 90];
const FIRE_KICK_PX = [4, 2, 0];
// The two guns: the rifle, and the rotary machine gun of the super suit.
// tex = textures per fire stage; muzzle = art px from the pivot to the barrel tip.
const GUNS = {
  '': { tex: ['player_gunFire0', 'player_gunFire1', 'player_gun'], origin: GUN_ORIGIN, muzzle: GUN_MUZZLE },
  _super: { tex: ['player_mgFire0', 'player_mgFire1', 'player_mg'], origin: GUN_ORIGIN_SUPER, muzzle: GUN_MUZZLE_SUPER },
};
const LOW_READY = 0.35; // rad the rifle dips when not aiming

export default class Player extends Phaser.Physics.Arcade.Sprite {
  constructor(scene, x, y, bulletPool) {
    super(scene, x, y, 'player');
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.bulletPool = bulletPool;

    // Body setup: the map edges are walls (world bounds = level size), gravity
    // comes from the global arcade config.
    this.setCollideWorldBounds(true);
    this.fitBody();

    // State
    this.maxHealth = CONFIG.player.maxHealth;
    this.health = this.maxHealth;
    this.aimAngle = 0; // radians; where the gun points (0 = right)
    this.lastFireTime = 0; // timestamp of last shot (for cooldown)
    this.invincibleUntil = 0; // timestamp; while now < this, immune to damage
    this.superMode = false; // when true, move + fire much faster (see CONFIG.superMode)
    this.pushVx = 0; // recoil / knockback, added on top of stick movement, decays
    // Look: '' = gunslinger, '_super' = the bulky super suit. Suffixes the body
    // textures/animations (armor) and picks the gun (gunSet). suit() swaps them.
    this.armor = '';
    this.gunSet = '';
    this.suitUntil = 0; // while now < this, the suit-up/down animation owns the body
    this.suitTimers = [];

    // The gun arm is its own image so it can rotate to any aim angle while
    // the body plays its run cycle. Drawn just above the body (depth 10).
    this.gun = scene.add
      .image(x, y, 'player_gun')
      .setOrigin(GUN_ORIGIN.x, GUN_ORIGIN.y)
      .setDepth(11);

    // Spent brass, ejected up and back on every shot. The angle is read per
    // particle so it follows which way the trooper faces.
    this.casingAngle = -110;
    this.casings = scene.add
      .particles(0, 0, 'casing', {
        emitting: false,
        lifespan: 650,
        speed: { min: 110, max: 190 },
        angle: { onEmit: () => this.casingAngle + Phaser.Math.Between(-15, 15) },
        gravityY: 1300,
        rotate: { start: 0, end: 720 },
        alpha: { start: 1, end: 0 },
      })
      .setDepth(12);
  }

  // Cosmetic squash/stretch (SuperModeEffects) that pivots at the FEET, so a
  // squashed trooper stays planted instead of hovering. The display origin is
  // moved instead of the position, so x/y keep meaning "center of the
  // unscaled sprite" for the camera, aiming and everything else.
  setDeform(sx = 1, sy = 1) {
    this.setScale(sx, sy);
    // Feet are drawn at y + sy * (H - originY); keep that at y + H/2.
    this.setDisplayOrigin(this.width / 2, this.height - this.height / (2 * sy));
    this.fitBody(sx, sy);
  }

  // Collision box: size x size, centered, bottom on the feet (the art is
  // taller than the box). Arcade places the body at
  // y + scaleY * (offset - displayOrigin) and scales its size, so these
  // offsets cancel the deform and the box keeps a constant world size/spot.
  fitBody(sx = 1, sy = 1) {
    const S = CONFIG.player.size;
    this.body.setSize(S / sx, S / sy, false);
    this.body.setOffset(this.width / 2 - S / (2 * sx), this.height - S / sy);
  }

  // World position of a point given in px from the unscaled sprite's center
  // (facing right), honoring flip, squash and the moved display origin.
  localToWorld(lx, ly) {
    return {
      x: this.x + lx * (this.flipX ? -1 : 1) * this.scaleX,
      y: this.y + this.scaleY * (this.height / 2 + ly - this.displayOriginY),
    };
  }

  // Called every frame from GameScene.update.
  // leftStick / rightStick are {x, y, angle, force, isActive} from a joystick
  // (or the keyboard/mouse fallback shaped the same way).
  update(time, leftStick, rightStick) {
    this.handleMovement(leftStick);
    this.handleAimAndFire(time, rightStick);
    this.updateInvincibilityVisual(time);
    this.updateVisuals(time, rightStick);
  }

  // Facing, body animation, and the gun arm. Purely cosmetic.
  updateVisuals(time, rightStick) {
    const vx = this.body.velocity.x;
    const moving = Math.abs(vx) > 10;

    // Face where we shoot; otherwise face where we walk; idle keeps last facing.
    if (rightStick.isActive) this.setFlipX(Math.cos(this.aimAngle) < 0);
    else if (moving) this.setFlipX(vx < 0);

    const suffix = this.armor;
    if (time < this.suitUntil) {
      // Suiting up / down: the transformation frames play out untouched.
    } else if (!this.body.onFloor()) {
      this.stop();
      this.setTexture((this.body.velocity.y < 0 ? 'player_jump' : 'player_fall') + suffix);
    } else if (moving) {
      // Backing up while aiming forward: play the stride in reverse so the
      // legs step backwards instead of moonwalking.
      const backward = vx < 0 !== this.flipX;
      const run = 'player-run' + suffix;
      const a = this.anims;
      if (!a.isPlaying || a.currentAnim?.key !== run || a.inReverse !== backward) {
        if (backward) this.playReverse(run);
        else this.play(run);
      }
      // Legs keep pace with ground speed (super mode sprints).
      a.timeScale = Math.max(0.6, Math.abs(vx) / CONFIG.player.moveSpeed);
    } else {
      this.play('player-idle' + suffix, true);
      this.anims.timeScale = 1;
    }

    // Not aiming: rifle at low ready in the facing direction.
    const angle = rightStick.isActive
      ? this.aimAngle
      : this.flipX
        ? Math.PI - LOW_READY
        : LOW_READY;

    // The shoulder rides the body frame's bob and lean, so the rifle moves
    // with the stride and the breathing.
    const key = this.texture.key.replace('_super', ''); // both suits share one rig
    const leanPx = (PLAYER_LEAN[key] ?? 0) * PIXEL;
    const bobPx = (PLAYER_BOB[key] ?? 0) * PIXEL;
    const shoulder = this.localToWorld(SHOULDER.x + leanPx, SHOULDER.y + bobPx);

    const since = time - this.lastFireTime;
    const stage = since < FIRE_STAGE_MS[0] ? 0 : since < FIRE_STAGE_MS[1] ? 1 : 2;
    const kick = FIRE_KICK_PX[stage];

    const gun = GUNS[this.gunSet];
    this.gun
      .setTexture(gun.tex[stage])
      .setOrigin(gun.origin.x, gun.origin.y)
      .setPosition(shoulder.x - Math.cos(angle) * kick, shoulder.y - Math.sin(angle) * kick)
      .setRotation(angle)
      .setAlpha(this.alpha)
      // Keep the gun upright when aiming left by mirroring it vertically.
      // Negative scale mirrors around the origin (the shoulder); setFlipY
      // would mirror around the texture's center and lift the gun into the face.
      .setScale(this.scaleX, Math.cos(angle) < 0 ? -this.scaleY : this.scaleY);
  }

  // World px from the gun's pivot to its barrel tip (muzzle glow placement).
  get muzzleDist() {
    return GUNS[this.gunSet].muzzle * PIXEL;
  }

  // Suit up (on) or down (off) over superMode.effects.suitMs: the body plays
  // the transformation, the gun swaps halfway, the armor set swaps at the end.
  // Called again mid-transition, it cancels the old timers and starts over.
  suit(on) {
    const ms = CONFIG.superMode.effects.suitMs;
    this.suitTimers.forEach((t) => t.remove());
    this.suitUntil = this.scene.time.now + ms;
    this.anims.timeScale = 1;
    this.play(on ? 'player-suitup' : 'player-suitdown');
    this.emit('suit', on);
    this.suitTimers = [
      this.scene.time.delayedCall(ms / 2, () => {
        this.gunSet = on ? '_super' : '';
        this.emit('gunswap', on);
      }),
      this.scene.time.delayedCall(ms, () => {
        this.armor = on ? '_super' : '';
      }),
    ];
  }

  // Kick a spent casing out of the ejection port (a little ahead of the
  // shoulder along the barrel), flung up and back.
  ejectCasing(shoulder) {
    const port = 14;
    this.casingAngle = this.flipX ? -70 : -110;
    this.casings.emitParticleAt(
      shoulder.x + Math.cos(this.aimAngle) * port,
      shoulder.y + Math.sin(this.aimAngle) * port,
      1
    );
  }

  handleMovement(leftStick) {
    // Horizontal: stick X (-1..1) scaled to max speed (boosted in super mode).
    const speed =
      CONFIG.player.moveSpeed *
      (this.superMode ? CONFIG.superMode.speedMultiplier : 1);
    this.setVelocityX(leftStick.x * speed + this.pushVx);
    this.pushVx = Math.abs(this.pushVx) < 1 ? 0 : this.pushVx * CONFIG.player.pushDecay;

    // Jump: pushing the stick up enough (y is negative when up) while standing.
    const pushingUp = leftStick.y < -CONFIG.player.jumpThreshold;
    if (pushingUp && this.body.onFloor()) {
      this.setVelocityY(CONFIG.player.jumpVelocity);
    }

    // Drop: pushing down while standing lets ledges ignore us for a moment
    // (Level.process reads dropUntil). Does nothing on rock.
    const pushingDown = leftStick.y > CONFIG.player.jumpThreshold;
    if (pushingDown && this.body.onFloor()) {
      this.dropUntil = this.scene.time.now + CONFIG.player.dropMs;
    }
  }

  handleAimAndFire(time, rightStick) {
    if (!rightStick.isActive) return;

    // Aim follows the right stick's angle.
    this.aimAngle = rightStick.angle;

    // Fire if the cooldown has elapsed (shortened in super mode).
    const cooldown =
      CONFIG.bullet.fireRateMs /
      (this.superMode ? CONFIG.superMode.fireRateDivisor : 1);
    if (time - this.lastFireTime >= cooldown) {
      this.lastFireTime = time;
      // Fire from this frame's shoulder: this.gun is only placed later, in
      // updateVisuals, so its transform is a frame old. The shoulder (not the
      // muzzle) also lets shots hit enemies already overlapping the trooper;
      // bullets draw under the body and rifle, so the first frame is hidden.
      this.setFlipX(Math.cos(this.aimAngle) < 0);
      const shoulder = this.localToWorld(SHOULDER.x, SHOULDER.y);
      const spread = Phaser.Math.DegToRad(CONFIG.bullet.spreadDeg);
      this.bulletPool.fire(shoulder.x, shoulder.y, this.aimAngle + Phaser.Math.FloatBetween(-spread, spread));
      this.ejectCasing(shoulder);
      // Recoil: a small shove against the aim, only with feet planted.
      // (Not in super mode: at 6x fire rate it would add up to a slide.)
      if (this.body.onFloor() && !this.superMode) {
        this.pushVx -= Math.cos(this.aimAngle) * CONFIG.player.recoil;
      }
      // Announce the shot so effects (camera kick, muzzle glow, shake, SFX)
      // can react without Player knowing about them. Sprites are EventEmitters.
      this.emit('fire', shoulder.x, shoulder.y, this.aimAngle, this.muzzleDist);
    }
  }

  // Apply damage unless currently in i-frames, and shove the player away from
  // world x `fromX` (with a little hop). Returns true if the hit landed.
  takeDamage(amount, time, fromX = this.x) {
    if (time < this.invincibleUntil) return false;
    this.health = Math.max(0, this.health - amount);
    this.invincibleUntil = time + CONFIG.player.invincibleMs;
    this.pushVx = (this.x >= fromX ? 1 : -1) * CONFIG.player.knockback;
    this.setVelocityY(-260);
    return true;
  }

  isDead() {
    return this.health <= 0;
  }

  // Flicker the sprite while invincible so the player can see the i-frame window.
  updateInvincibilityVisual(time) {
    if (time < this.invincibleUntil) {
      // Blink ~every 100ms.
      this.setAlpha(Math.floor(time / 100) % 2 === 0 ? 0.4 : 1);
    } else {
      this.setAlpha(1);
    }
  }
}
