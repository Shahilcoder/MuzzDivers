// =============================================================================
// GameScene — the orchestrator. It owns nothing complicated itself; instead it
// creates the systems (player, bullets, terrain, enemies, controls), wires the
// colliders, and on each frame reads input → updates systems → updates HUD →
// checks lose conditions (fell in acid, or health drained by enemy contact).
//
// Per-frame flow lives in update(): read input → drive player → update
// enemies, bullets → update score/HUD → check lose conditions.
// =============================================================================

import Phaser from 'phaser';
import { CONFIG } from '../config.js';
import Player from '../objects/Player.js';
import BulletPool from '../systems/BulletPool.js';
import DesktopControls from '../systems/DesktopControls.js';
import VirtualJoystick from '../systems/VirtualJoystick.js';
import Level from '../systems/Level.js';
import Backdrop from '../systems/Backdrop.js';
import EnemyManager from '../systems/EnemyManager.js';
import SuperModeEffects from '../systems/SuperModeEffects.js';
import Juice from '../systems/Juice.js';
import WaveDirector from '../systems/WaveDirector.js';
import Hud from '../systems/Hud.js';
import Cape from '../systems/Cape.js';
import { defaultTrackDescriptor } from '../systems/trackSource.js';

export default class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  create() {
    // The death slow-motion scales these; a restart must start at full speed.
    this.time.timeScale = 1;
    this.tweens.timeScale = 1;
    this.physics.world.timeScale = 1;

    // --- Level (finite hand-built map) -----------------------------------
    this.level = new Level(this);
    this.physics.world.setBounds(0, 0, this.level.width, this.level.height);
    this.backdrop = new Backdrop(this, this.level.height);

    // --- Systems ---------------------------------------------------------
    this.bulletPool = new BulletPool(this);
    this.player = new Player(
      this,
      this.level.playerStart.x,
      this.level.playerStart.y,
      this.bulletPool
    );
    this.desktop = new DesktopControls(this);

    // Visual "juice" for super mode. Owns the aura/trail/tint/squash + camera
    // shake; the player emits 'fire' each shot so shake can react.
    this.superFx = new SuperModeEffects(this, this.player);
    // Combat feedback: camera kick/look-ahead, shake, sparks, splats, SFX.
    this.juice = new Juice(this, this.level);
    this.player.on('fire', (x, y, angle, muzzleDist) => {
      this.superFx.onFire();
      this.juice.shot(x, y, angle, this.superMode, muzzleDist);
    });
    this.player.on('suit', (on) => this.juice.suit(this.player, on));
    this.player.on('gunswap', () => this.juice.gunSwap(this.player.gun.x, this.player.gun.y));
    // Cloth cape behind the body. Simulated on 'postupdate', AFTER Arcade has
    // moved the sprite this frame; in update() it would trail one step behind
    // the body and show a gap at speed.
    this.cape = new Cape(this, this.player);
    this.events.on('postupdate', this.cape.update, this.cape);

    // --- Touch controls --------------------------------------------------
    // CRITICAL multi-touch step: by default Phaser tracks one pointer. Adding a
    // second lets both thumbs register at the same time (move + aim together).
    this.input.addPointer(2);

    // Left half of the screen drives movement, right half drives aim/fire.
    // Built from the live canvas size since width is now device-dependent;
    // layoutUI() keeps these halves correct across resizes.
    const halfW = this.scale.width / 2;
    this.leftStick = new VirtualJoystick(this, {
      x: 0,
      y: 0,
      width: halfW,
      height: this.scale.height,
    });
    this.rightStick = new VirtualJoystick(this, {
      x: halfW,
      y: 0,
      width: halfW,
      height: this.scale.height,
    });

    // --- Enemies + waves -------------------------------------------------
    // Spitters' acid: a second projectile pool that arcs under gravity.
    this.globs = new BulletPool(this, { key: 'glob', poolSize: 16, size: 12, gravity: true, lifespanMs: 3000 });
    this.enemies = new EnemyManager(this, this.level, this.globs);
    this.waves = new WaveDirector(this, this.enemies, this.level.spawns);
    this.kills = 0;
    this.killScore = 0; // kill points (per bug kind)
    this.waveBonus = 0; // wave-clear bonuses

    // --- Colliders / overlaps -------------------------------------------
    // level.process handles slopes and drop-through ledges.
    const layer = this.level.layer;
    this.physics.add.collider(this.player, layer, null, this.level.process);
    this.physics.add.collider(
      this.enemies.group,
      layer,
      null,
      (enemy, tile) => this.enemies.collidesWithTerrain(enemy) && this.level.process(enemy, tile)
    );

    // Bullets stop on rock (fly through ledges, and the air above slopes).
    this.physics.add.overlap(
      this.bulletPool.group,
      layer,
      (bullet) => {
        this.juice.impact(bullet.x, bullet.y);
        this.bulletPool.recycle(bullet);
      },
      (bullet) => bullet.active && this.level.isSolidAt(bullet.x, bullet.y)
    );
    this.physics.add.overlap(
      this.globs.group,
      layer,
      (glob) => {
        this.juice.impact(glob.x, glob.y, 3);
        this.globs.recycle(glob);
      },
      (glob) => glob.active && this.level.isSolidAt(glob.x, glob.y)
    );
    this.physics.add.overlap(this.player, this.globs.group, (player, glob) => {
      if (!glob.active || this.isGameOver) return;
      this.globs.recycle(glob);
      if (player.takeDamage(CONFIG.enemies.spitter.globDamage, this.time.now, glob.x)) this.juice.playerHurt();
      if (player.isDead()) this.endGame();
    });

    // Bullet hits enemy → damage enemy, recycle bullet, count the kill.
    this.physics.add.overlap(
      this.bulletPool.group,
      this.enemies.group,
      (bullet, enemy) => {
        if (!bullet.active || !enemy.active) return;
        const angle = bullet.rotation; // set to the flight angle on fire
        this.bulletPool.recycle(bullet);
        if (this.enemies.damage(enemy, 1, angle)) {
          this.registerKill(enemy.stats.points);
          this.juice.enemyKilled(enemy, this.superMode);
        } else {
          this.juice.enemyHit(enemy);
        }
      }
    );

    // Enemy touches player → damage (respects i-frames inside takeDamage).
    this.physics.add.overlap(
      this.player,
      this.enemies.group,
      (player, enemy) => {
        if (!enemy.active || this.isGameOver) return;
        if (player.takeDamage(this.enemies.contactDamage(enemy), this.time.now, enemy.x)) this.juice.playerHurt();
        if (player.isDead()) this.endGame();
      }
    );

    // --- Props, supply pickups, egg nests --------------------------------
    this.pickupBonus = 0;
    this.createDecor();

    // --- Camera ----------------------------------------------------------
    // Follow the player. A vertical dead-zone keeps the view steady during
    // small jumps instead of bobbing with every hop.
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.level.width, this.level.height);
    cam.startFollow(this.player, true, 0.12, 0.12);
    cam.setDeadzone(0, CONFIG.height * 0.4);

    // --- Music ------------------------------------------------------------
    // Start the soundtrack looping. Its playback position (music.seek) is the
    // clock that drives super mode each frame in update(). Because the music is
    // the clock, this survives looping and browser autoplay-locks for free.
    //
    // WHICH track comes from the registry, which is game-wide and survives
    // scene.start(). That matters because GameOverScene restarts this scene
    // with no init data — passing the track as scene data would silently revert
    // to the bundled song after one death.
    const track = this.registry.get('activeTrack') ?? defaultTrackDescriptor();
    this.superWindows = track.superWindows ?? [];
    this.trackName = track.name;

    this.music = this.sound.add(track.key, {
      loop: CONFIG.music.loop,
      volume: CONFIG.music.volume,
    });
    this.music.play();

    // Phaser sounds live on the global sound manager, not the scene, so they
    // outlive the scene unless we clean up. Without this, restarting the game
    // would stack a second track on top of the first.
    this.events.once('shutdown', () => {
      if (this.music) {
        this.music.stop();
        this.music.destroy();
        this.music = null;
      }
      // Custom scene-event / scale listeners survive a restart; drop them so
      // RETRY doesn't stack another handler each run.
      for (const e of ['enemy-spawn', 'enemy-windup', 'enemy-spit', 'wave-break', 'wave-start', 'wave-clear']) {
        this.events.off(e);
      }
      this.scale.off('resize', this.layoutUI, this);
      // Only the cape's own listener: Arcade physics also listens to postupdate.
      this.events.off('postupdate', this.cape.update, this.cape);
    });

    // --- Wave + bug events -> score, pickups, sounds ----------------------
    this.events.on('wave-start', (wave) => {
      this.juice.sfx('waveStart');
      this.hud.showBanner(`WAVE ${wave}`);
      this.hud.dismissHint();
    });
    this.events.on('wave-clear', (wave, bonus) => {
      this.waveBonus += bonus;
      this.juice.sfx('waveClear');
      this.hud.showBanner(`WAVE ${wave} CLEAR +${bonus}`, '#4ade80');
      // A fresh set of supplies for the breather.
      for (const p of this.pickups.getChildren()) if (!p.active) p.enableBody(false, 0, 0, true, true);
    });
    this.events.on('enemy-windup', (kind) => kind === 'brute' && this.juice.sfx('charge'));
    this.events.on('enemy-spit', () => this.juice.sfx('spit'));

    // --- Scoring + HUD ---------------------------------------------------
    this.isGameOver = false;
    this.superMode = false; // driven automatically by the music (see update)
    // Seconds survived = summed frame deltas, so menu time and time spent in a
    // hidden tab (game frozen) never count toward the score.
    this.elapsed = 0;
    this.combo = 1; // kill multiplier, grows with kills inside scoring.comboMs
    this.bestCombo = 1;
    this.lastKillAt = -Infinity;
    this.pickupsTaken = 0;
    this.hud = new Hud(this);

    // Re-anchor HUD + joystick zones whenever the canvas is resized (window
    // resize on desktop, phone rotation). setGameSize in main.js fires this.
    // Call once now so the initial layout matches the starting canvas size.
    this.scale.on('resize', this.layoutUI, this);
    this.layoutUI(this.scale.gameSize);
  }

  // Place the map's props (level.decor): dry bushes, the three bone piles and
  // the supply pickups, plus an egg nest at each enemy spawn. All scenery
  // except the pickups.
  createDecor() {
    const ts = this.level.tileSize;
    const BONES = ['bones_skull', 'bones_ribs', 'bones_pile']; // in map order
    let bones = 0;
    this.pickups = this.physics.add.staticGroup();

    for (const { kind, x, y } of this.level.decor) {
      // Ground props: feet on the ground at the bottom of the cell, the sand
      // mound in their last rows sunk into the crust.
      const ground = y + ts / 2 + 4;
      if (kind === 'bush') {
        this.add.image(x, ground, 'bush').setOrigin(0.5, 1).setDepth(-1).setFlipX(Math.random() < 0.5);
      } else if (kind === 'bones') {
        this.add.image(x, ground, BONES[bones++ % BONES.length]).setOrigin(0.5, 1).setDepth(-1);
      } else if (kind === 'pickup') {
        const pickup = this.pickups.create(x, y, 'pickup');
        // Visual bob only; the static body stays put at the cell center.
        this.tweens.add({ targets: pickup, y: y - 6, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: Phaser.Math.Between(0, 900) });
      }
    }

    this.physics.add.overlap(this.player, this.pickups, (player, pickup) => this.collectPickup(pickup));

    // Egg nests sit on the spawn points; the matching nest wobbles whenever a
    // bug comes out of it (WaveDirector emits 'enemy-spawn' with the index).
    this.nests = this.level.spawns.map(({ x, y }) =>
      this.add.image(x, y + ts / 2 + 4, 'eggs').setOrigin(0.5, 1).setDepth(-1)
    );
    this.events.on('enemy-spawn', (i) => {
      const nest = this.nests[i];
      this.tweens.killTweensOf(nest);
      nest.setScale(1);
      this.tweens.add({ targets: nest, scaleX: 1.12, scaleY: 0.88, duration: 90, yoyo: true, repeat: 1 });
    });
  }

  // Bank a pickup's points and heal; it comes back at the next wave clear.
  collectPickup(pickup) {
    pickup.disableBody(true, true);
    this.pickupBonus += CONFIG.pickups.points;
    this.pickupsTaken += 1;
    this.player.health = Math.min(this.player.maxHealth, this.player.health + CONFIG.pickups.heal);
    this.juice.pickup(pickup.x, pickup.y);

    const pop = this.add
      .text(pickup.x, pickup.y, `+${CONFIG.pickups.points}`, { fontFamily: CONFIG.font, fontSize: '16px', color: '#fde047', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setDepth(20);
    this.tweens.add({ targets: pop, y: pickup.y - 50, alpha: 0, duration: 700, onComplete: () => pop.destroy() });

  }

  // Re-position the size-dependent UI after the canvas dimensions change.
  // gameSize is a Phaser.Structs.Size with .width / .height (the new canvas
  // dimensions in the 720-tall design space).
  layoutUI(gameSize) {
    // Re-anchor the right-edge HUD to the new width and resize both joystick
    // zones so the left/right halves still split the new width.
    this.hud.layout(gameSize.width, gameSize.height);
    const halfW = gameSize.width / 2;
    this.backdrop.resize(gameSize.width);

    this.leftStick.setZone({
      x: 0,
      y: 0,
      width: halfW,
      height: gameSize.height
    });

    this.rightStick.setZone({
      x: halfW,
      y: 0,
      width: halfW,
      height: gameSize.height
    });
  }

  // Single sync point for super mode. Idempotent: only touches state when the
  // value actually changes, so it's safe to call every frame from update().
  // Sets the flag, mirrors it onto the player, ramps the visual effects, and
  // updates the HUD indicator.
  setSuperMode(active) {
    if (active === this.superMode) return;
    this.superMode = active;
    this.player.superMode = active;

    this.superFx.setActive(active); // ramp the aura/trail in/out to match
    if (!this.isGameOver) this.player.suit(active); // armor + gun transform
    if (active && !this.isGameOver) this.juice.sfx('drop');
  }

  // Seconds until the next super window opens (0 if none is coming).
  dropIn(seconds) {
    const next = this.superWindows.find((w) => w.start > seconds);
    return next ? next.start - seconds : 0;
  }

  // Count a kill: the combo grows if it came soon enough after the last one,
  // and multiplies the kill's points.
  registerKill(points) {
    const now = this.time.now;
    this.combo = now - this.lastKillAt <= CONFIG.scoring.comboMs ? Math.min(CONFIG.scoring.comboMax, this.combo + 1) : 1;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.lastKillAt = now;
    this.kills += 1;
    this.killScore += points * this.combo;
  }

  // Given the current playback position (seconds), decide whether we are inside
  // any configured super-mode window. Drives setSuperMode() each frame.
  isInSuperWindow(seconds) {
    // this.superWindows came from the active track (each has { start, end } in
    // seconds) — hardcoded for the bundled song, player-authored otherwise.
    // Array.prototype.some() is a good fit here: it returns true if any element passes the test.
    // No Allocation: don't create any new arrays or objects; just check the existing array.
    return this.superWindows.some((w) => seconds >= w.start && seconds <= w.end);
  }

  // Current score = seconds survived + kill bonus.
  computeScore() {
    const seconds = Math.floor(this.elapsed / 1000);
    return (
      seconds * CONFIG.scoring.pointsPerSecond +
      this.killScore +
      this.pickupBonus +
      this.waveBonus
    );
  }

  // Hand the HUD this frame's numbers.
  updateHUD() {
    if (this.time.now - this.lastKillAt > CONFIG.scoring.comboMs) this.combo = 1;
    const w = this.waves;
    const seek = this.music.seek;
    const dropIn = this.dropIn(seek);
    this.hud.update({
      health: this.player.health,
      maxHealth: this.player.maxHealth,
      score: this.computeScore(),
      wave: w.state === 'break' ? w.wave + 1 : w.wave,
      remaining: w.remaining(),
      breakLeftMs: w.state === 'break' ? w.stateUntil - this.time.now : 0,
      combo: this.combo,
      dropIn: seek > 0 && dropIn <= 3 ? dropIn : 0,
      superMode: this.superMode,
    });
  }

  update(time, delta) {
    // Dying: the world plays out in slow motion, nothing takes input.
    if (this.isGameOver) {
      this.backdrop.update(this.cameras.main);
      return;
    }
    this.elapsed += delta;

    // 1. Read inputs. Touch wins when a thumb is on the stick; otherwise fall
    //    back to keyboard/mouse so the game is playable on a laptop too.
    const leftStick = this.leftStick.vector.isActive
      ? this.leftStick.vector
      : this.desktop.getLeftStick();
    const rightStick = this.rightStick.vector.isActive
      ? this.rightStick.vector
      : this.desktop.getRightStick(this.player);

    if (leftStick.x || leftStick.y || rightStick.isActive) this.hud.dismissHint();

    // 2. Drive the player, then update its super-mode look (needs current
    //    position/velocity, so it runs right after the player moves).
    this.player.update(time, leftStick, rightStick);
    this.superFx.update(time);
    this.juice.update(this.player, rightStick.isActive);

    // 3. Waves spawn bugs; bugs steer (and spit).
    this.waves.update(time, this.superMode);
    this.enemies.update(time, this.player);
    this.globs.update(this.cameras.main.scrollX);

    // 4. Recycle spent bullets; scroll the parallax backdrop.
    this.bulletPool.update(this.cameras.main.scrollX);
    this.backdrop.update(this.cameras.main);

    // 5. Drive super mode from the music's playback position. music.seek is
    //    0 until the browser unlocks audio on first gesture, so super mode
    //    simply stays off until the track is actually playing.
    this.setSuperMode(this.isInSuperWindow(this.music.seek));

    // 6. Update score and the HUD.
    this.updateHUD();

    // 7. Lose condition: fell into acid.
    if (this.level.isInAcid(this.player)) {
      this.endGame();
    }
  }

  // End the run: the trooper bursts, the world drops into slow motion and the
  // music sags, then the game-over screen gets the final score.
  endGame() {
    if (this.isGameOver) return;
    this.isGameOver = true;
    const F = CONFIG.feel;
    const stats = {
      score: this.computeScore(),
      wave: this.waves.wave,
      seconds: Math.floor(this.elapsed / 1000),
      kills: this.kills,
      bestCombo: this.bestCombo,
      pickups: this.pickupsTaken,
    };

    this.updateHUD(); // update() stops now; show the emptied health bar
    this.juice.playerDeath(this.player);
    this.player.setVisible(false).setVelocity(0, 0);
    this.player.body.enable = false;
    this.player.gun.setVisible(false);
    this.cape.setVisible(false);
    this.setSuperMode(false);

    this.time.timeScale = F.deathTimeScale;
    this.tweens.timeScale = F.deathTimeScale;
    this.physics.world.timeScale = 1 / F.deathTimeScale; // Arcade: higher = slower
    this.music?.setRate(0.6);

    // Clock delays run on scaled time, so scale the wait to get deathMs real.
    this.time.delayedCall(F.deathMs * F.deathTimeScale, () => {
      this.music?.stop();
      this.scene.start('GameOverScene', stats);
    });
  }
}
