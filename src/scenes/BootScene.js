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
    const def = defaultTrackDescriptor();
    this.load.audio(def.key, BUILT_IN_AUDIO[def.id]);
  }

  create() {
    this.createPixelSprites();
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
    for (const [key, art] of Object.entries({ ...SPR.PLAYER_FRAMES, ...SPR.GUN_FRAMES })) {
      gen(key, art, SPR.TROOPER_PIXEL);
    }
    gen('casing', SPR.CASING, SPR.TROOPER_PIXEL);
    SPR.BUG_WALK.forEach((f, i) => gen(i === 0 ? 'enemy' : `enemy_walk${i}`, f));
    gen('bullet', SPR.BULLET);
    gen('eggs', SPR.EGG_NEST);
    for (const key of ['BUSH', 'BONES_SKULL', 'BONES_RIBS', 'BONES_PILE', 'PICKUP']) {
      gen(key.toLowerCase(), SPR[key]);
    }

    const keys = (prefix) =>
      Object.keys(SPR.PLAYER_FRAMES)
        .filter((k) => k.startsWith(prefix))
        .map((key) => ({ key }));
    this.anims.create({ key: 'player-run', frames: keys('player_run'), frameRate: 14, repeat: -1 });
    // Slow breathing: base pose, chest settles, back.
    this.anims.create({
      key: 'player-idle',
      frames: [{ key: 'player' }, { key: 'player_idle1' }],
      frameRate: 1.6,
      repeat: -1,
    });
    this.anims.create({
      key: 'enemy-walk',
      frames: SPR.BUG_WALK.map((_, i) => ({ key: i === 0 ? 'enemy' : `enemy_walk${i}` })),
      frameRate: 8,
      repeat: -1,
    });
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
