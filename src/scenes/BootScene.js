// =============================================================================
// BootScene — the FIRST scene. Its only job is to make every texture the game
// needs, then hand off to TrackSelectScene (which picks the music, then starts
// GameScene).
//
// Characters are pixel art (data in src/assets/sprites.js); the world (tiles,
// backdrop) is painted in src/assets/terrainArt.js; glow and
// joystick are simple shapes drawn with the Graphics API. Nothing else in the
// codebase references raw art, so this is the ONE place art gets swapped.
// =============================================================================

import Phaser from 'phaser';
import { CONFIG } from '../config.js';
import { BUILT_IN_AUDIO, defaultTrackDescriptor } from '../systems/trackSource.js';
import * as SPR from '../assets/sprites.js';
import { createTileset, createBackdrop, paint } from '../assets/terrainArt.js';

// One-shot effect sheets made with pixelfx (sources in scripts/fx). Each is an
// atlas whose frames are named '<name> 0', '<name> 1', ...
const FX = ['bug_death', 'explosion', 'pickup_sparkle', 'suit_burst'];
const FX_URLS = import.meta.glob('../assets/fx/*.{png,json}', { eager: true, query: '?url', import: 'default' });
// Sound effects (Kenney, CC0), one mp3 per CONFIG.sfx key.
const SFX_URLS = import.meta.glob('../assets/audio/sfx/*.mp3', { eager: true, query: '?url', import: 'default' });

export default class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  preload() {
    // Character art is pixel data in src/assets/sprites.js, baked into
    // textures in create(). Other systems refer to textures only by key
    // ('player', 'enemy', 'bullet', ...), so swapping in PNGs later means
    // this.load.image(key, url) here with the same keys.

    // Only the default soundtrack is preloaded, so "just play" is instant. The
    // other built-ins load on demand in ensureTrackAudio() — preloading all of
    // them delays the first screen and pins ~190 MB of decoded PCM on mobile.
    for (const name of FX) {
      this.load.atlas(name, FX_URLS[`../assets/fx/${name}.png`], FX_URLS[`../assets/fx/${name}.json`]);
    }

    for (const key of Object.keys(CONFIG.sfx)) {
      this.load.audio(key, SFX_URLS[`../assets/audio/sfx/${key}.mp3`]);
    }

    const def = defaultTrackDescriptor();
    this.load.audio(def.key, BUILT_IN_AUDIO[def.id]);
  }

  create() {
    this.createPixelSprites();
    this.createFxAnims();
    this.createPlaceholderTextures();
    // Straight into the track picker rather than the game. The bundled track is
    // row 0 there, so "just play" is still one tap.
    this.scene.start('TrackSelectScene');
  }

  // Bake every pixel-art frame into a texture, then register the animations.
  // Animation frames may come from separate textures, so no sheet packing.
  createPixelSprites() {
    // One px-sized square per art char; '.' and ' ' stay transparent. Nearest-
    // neighbour (paint's last arg) so super mode's squash/stretch keeps pixels crisp.
    const gen = (key, data, px = SPR.PIXEL) =>
      paint(this, key, data[0].length * px, data.length * px, (ctx) => {
        data.forEach((row, y) =>
          [...row].forEach((c, x) => {
            if (c === '.' || c === ' ') return;
            ctx.fillStyle = SPR.PALETTE[c];
            ctx.fillRect(x * px, y * px, px, px);
          }),
        );
      }, true);

    // Trooper body frames + gun frames: keys come straight from sprites.js.
    // Both suits (keys of the super set end in '_super') and both guns.
    const trooper = { ...SPR.PLAYER_FRAMES, ...SPR.PLAYER_FRAMES_SUPER, ...SPR.GUN_FRAMES, ...SPR.GUN_FRAMES_SUPER };
    for (const [key, art] of Object.entries(trooper)) gen(key, art);
    SPR.SUIT_UP.forEach((f, i) => gen(`suit${i}`, f));
    gen('plate_bit', SPR.PLATE_BIT);
    gen('casing', SPR.CASING);
    SPR.BUG_WALK.forEach((f, i) => gen(i === 0 ? 'enemy' : `enemy_walk${i}`, f));
    gen('bullet', SPR.BULLET);
    // Other bug kinds: numbered frames + their telegraph poses (keys must
    // match ENEMY_ART in EnemyManager), and the small combat bits.
    const frames = (name, art) =>
      art.map((f, i) => {
        gen(`${name}${i}`, f);
        return { key: `${name}${i}` };
      });
    this.anims.create({ key: 'flyer-fly', frames: frames('flyer', SPR.FLYER), frameRate: 18, repeat: -1 });
    this.anims.create({ key: 'brute-walk', frames: frames('brute', SPR.BRUTE_WALK), frameRate: 6, repeat: -1 });
    this.anims.create({ key: 'spitter-walk', frames: frames('spitter', SPR.SPITTER_WALK), frameRate: 6, repeat: -1 });
    gen('brute_windup', SPR.BRUTE_WINDUP);
    gen('spitter_spit', SPR.SPITTER_SPIT);
    gen('glob', SPR.GLOB);
    gen('splat', SPR.SPLAT);
    gen('spark', SPR.SPARK);
    gen('eggs', SPR.EGG_NEST);
    for (const key of ['BUSH', 'BONES_SKULL', 'BONES_RIBS', 'BONES_PILE', 'PICKUP']) {
      gen(key.toLowerCase(), SPR[key]);
    }

    // Run + idle for each suit ('' and '_super' share frame names + suffix).
    const runFrames = (suffix) =>
      Object.keys(SPR.PLAYER_FRAMES)
        .filter((k) => k.startsWith('player_run'))
        .map((k) => ({ key: k + suffix }));
    for (const suffix of ['', '_super']) {
      this.anims.create({ key: `player-run${suffix}`, frames: runFrames(suffix), frameRate: 14, repeat: -1 });
      // Slow breathing: base pose, chest settles, back.
      this.anims.create({
        key: `player-idle${suffix}`,
        frames: [{ key: `player${suffix}` }, { key: `player_idle1${suffix}` }],
        frameRate: 1.6,
        repeat: -1,
      });
    }
    // Suit-up plays SUIT_UP forward over superMode.effects.suitMs; suit-down reverses it.
    const suit = SPR.SUIT_UP.map((_, i) => ({ key: `suit${i}` }));
    const suitFps = suit.length / (CONFIG.superMode.effects.suitMs / 1000);
    this.anims.create({ key: 'player-suitup', frames: suit, frameRate: suitFps });
    this.anims.create({ key: 'player-suitdown', frames: [...suit].reverse(), frameRate: suitFps });
    this.anims.create({
      key: 'walker-walk',
      frames: SPR.BUG_WALK.map((_, i) => ({ key: i === 0 ? 'enemy' : `enemy_walk${i}` })),
      frameRate: 8,
      repeat: -1,
    });
  }

  // One animation per pixelfx sheet: 'fx-<name>', every frame, 20 fps.
  createFxAnims() {
    for (const name of FX) {
      const count = this.textures.get(name).getFrameNames().length;
      this.anims.create({
        key: `fx-${name}`,
        frames: this.anims.generateFrameNames(name, { prefix: `${name} `, start: 0, end: count - 1 }),
        frameRate: 20,
      });
    }
  }

  // Build the remaining shape-drawn textures. Each call draws
  // into an off-screen Graphics object, bakes it into a reusable texture under
  // a string key, then clears the Graphics for the next one.
  createPlaceholderTextures() {
    const g = this.make.graphics({ x: 0, y: 0, add: false });

    createTileset(this);
    createBackdrop(this);

    // Super-mode aura — a soft radial glow that fades to transparent at the
    // edge. Graphics can't draw a true radial gradient, so this one texture is
    // painted on a Canvas via createRadialGradient. It's tinted at runtime by
    // SuperModeEffects, so the base color here is plain white.
    const glowD = 256; // texture is a square; larger = smoother when scaled up
    const glowTex = this.textures.createCanvas('superGlow', glowD, glowD);
    const gctx = glowTex.getContext();
    const r = glowD / 2;
    const grad = gctx.createRadialGradient(r, r, 0, r, r, r);
    grad.addColorStop(0, 'rgba(255,255,255,1)'); // solid core
    grad.addColorStop(0.5, 'rgba(255,255,255,0.5)');
    grad.addColorStop(1, 'rgba(255,255,255,0)'); // transparent rim
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, glowD, glowD);
    glowTex.refresh(); // push the canvas pixels into the GPU texture
    glowTex.setFilter(Phaser.Textures.FilterMode.LINEAR); // soft glow, exempt from pixelArt

    // Joystick base — a translucent ring.
    const baseR = CONFIG.joystick.baseRadius;
    g.fillStyle(0xffffff, CONFIG.joystick.baseAlpha);
    g.fillCircle(baseR, baseR, baseR);
    g.generateTexture('joyBase', baseR * 2, baseR * 2);
    g.clear();

    // Joystick thumb — a brighter solid knob.
    const thumbR = CONFIG.joystick.thumbRadius;
    g.fillStyle(0xffffff, 0.7);
    g.fillCircle(thumbR, thumbR, thumbR);
    g.generateTexture('joyThumb', thumbR * 2, thumbR * 2);
    g.clear();

    g.destroy();
  }
}
