// =============================================================================
// BootScene — the FIRST scene. Its only job is to make every texture the game
// needs, then hand off to TrackSelectScene (which picks the music, then starts
// GameScene).
//
// Characters are pixel art (data in src/assets/sprites.js); terrain, glow and
// joystick are simple shapes drawn with the Graphics API. Nothing else in the
// codebase references raw art, so this is the ONE place art gets swapped.
// =============================================================================

import Phaser from 'phaser';
import { CONFIG } from '../config.js';
// Imported as a URL so Vite bundles + fingerprints the file for production
// builds. A bare path would only resolve for files placed in public/.
import musicUrl from '../assets/audio/PROVANT_Fatestrange_Fake.mp3';
import * as SPR from '../assets/sprites.js';

export default class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  preload() {
    // Character art is pixel data in src/assets/sprites.js, baked into
    // textures in create(). Other systems refer to textures only by key
    // ('player', 'enemy', 'bullet', ...), so swapping in PNGs later means
    // this.load.image(key, url) here with the same keys.

    // Soundtrack — GameScene plays this on a loop and uses its playback
    // position to drive super mode (see CONFIG.music).
    this.load.audio(CONFIG.music.key, musicUrl);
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
    const gen = (key, data, pixelWidth = SPR.PIXEL) => {
      this.textures.generate(key, { data, pixelWidth, palette: SPR.PALETTE });
      // Nearest-neighbour so super mode's squash/stretch keeps pixels crisp.
      this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    };

    // Trooper body frames + gun frames: keys come straight from sprites.js.
    for (const [key, art] of Object.entries({ ...SPR.PLAYER_FRAMES, ...SPR.GUN_FRAMES })) {
      gen(key, art, SPR.TROOPER_PIXEL);
    }
    gen('casing', SPR.CASING, SPR.TROOPER_PIXEL);
    SPR.BUG_WALK.forEach((f, i) => gen(i === 0 ? 'enemy' : `enemy_walk${i}`, f));
    gen('bullet', SPR.BULLET);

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

    this.createTileset();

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

  // The level's tileset: one strip of 64px frames, in the order of TILE in
  // Level.js. Purple cobblestone with neon slime edges and acid, after the
  // reference art. Seeded RNG so the rock looks the same every run.
  createTileset() {
    const ts = CONFIG.level.tileSize;
    const tex = this.textures.createCanvas('tiles', ts * 7, ts);
    const ctx = tex.getContext();
    const rnd = new Phaser.Math.RandomDataGenerator(['muzzdivers']);
    const SLIME = '#a3e635';
    const SLIME_DARK = '#4d7c0f';

    // Cobbles on a 4x4 grid, each kept inside its cell so tiles meet seamlessly.
    const rock = (ox, rows = 4) => {
      ctx.fillStyle = '#1e1830';
      ctx.fillRect(ox, 0, ts, (ts / 4) * rows);
      const cell = ts / 4;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < 4; c++) {
          const x = ox + c * cell + 1;
          const y = r * cell + 1;
          ctx.fillStyle = rnd.pick(['#3b3158', '#433865', '#352c50']);
          ctx.beginPath();
          ctx.roundRect(x, y, cell - 2, cell - 2, 4);
          ctx.fill();
          ctx.fillStyle = 'rgba(160,140,220,0.25)'; // lit top-left facet
          ctx.fillRect(x + 2, y + 1, cell - 7, 2);
          ctx.fillStyle = 'rgba(0,0,0,0.25)'; // shaded bottom
          ctx.fillRect(x + 2, y + cell - 5, cell - 6, 2);
        }
      }
    };
    // Slime hanging down from the line (x0,y0)-(x1,y1).
    const drips = (x0, y0, x1, y1, n) => {
      for (let i = 0; i < n; i++) {
        const t = (i + rnd.frac()) / n;
        const len = rnd.between(4, 14);
        const w = rnd.between(3, 5);
        ctx.fillStyle = SLIME;
        ctx.beginPath();
        ctx.roundRect(x0 + (x1 - x0) * t - w / 2, y0 + (y1 - y0) * t, w, len, w / 2);
        ctx.fill();
      }
    };
    const slimeLine = (x0, y0, x1, y1) => {
      ctx.lineCap = 'round';
      ctx.strokeStyle = SLIME_DARK;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(x0, y0 + 2);
      ctx.lineTo(x1, y1 + 2);
      ctx.stroke();
      ctx.strokeStyle = SLIME;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    };
    const clipped = (ox, pts, draw) => {
      ctx.save();
      ctx.beginPath();
      pts.forEach(([x, y]) => ctx.lineTo(ox + x, y));
      ctx.closePath();
      ctx.clip();
      draw();
      ctx.restore();
    };

    // 0 rock fill
    rock(0);
    // 1 rock top: lighter lip + slime band
    rock(ts);
    ctx.fillStyle = '#4f4475';
    ctx.fillRect(ts, 0, ts, 6);
    ctx.fillStyle = SLIME_DARK;
    ctx.fillRect(ts, 0, ts, 5);
    ctx.fillStyle = SLIME;
    ctx.fillRect(ts, 0, ts, 3);
    drips(ts, 3, ts * 2, 3, 3);
    // 2 slope '/' and 3 slope '\'
    clipped(ts * 2, [[0, ts], [ts, 0], [ts, ts]], () => {
      rock(ts * 2);
      drips(ts * 2, ts, ts * 3, 0, 3);
    });
    clipped(ts * 2, [[0, 0], [ts, 0], [ts, ts], [0, ts]], () => slimeLine(ts * 2, ts, ts * 3, 0));
    clipped(ts * 3, [[0, 0], [ts, ts], [0, ts]], () => {
      rock(ts * 3);
      drips(ts * 3, 0, ts * 4, ts, 3);
    });
    clipped(ts * 3, [[0, 0], [ts, 0], [ts, ts], [0, ts]], () => slimeLine(ts * 3, 0, ts * 4, ts));
    // 4 ledge: a thin slab, slime on top, drips underneath
    clipped(ts * 4, [[0, 0], [ts, 0], [ts, 18], [ts - 6, 24], [6, 24], [0, 18]], () => rock(ts * 4, 2));
    ctx.fillStyle = SLIME_DARK;
    ctx.fillRect(ts * 4, 0, ts, 5);
    ctx.fillStyle = SLIME;
    ctx.fillRect(ts * 4, 0, ts, 3);
    drips(ts * 4 + 8, 20, ts * 5 - 8, 20, 2);
    // 5 acid surface, 6 acid fill
    for (const [ox, top] of [[ts * 5, 10], [ts * 6, 0]]) {
      const grad = ctx.createLinearGradient(0, top, 0, ts);
      grad.addColorStop(0, '#9be22d');
      grad.addColorStop(1, '#4d8a12');
      ctx.fillStyle = grad;
      ctx.fillRect(ox, top, ts, ts - top);
      ctx.fillStyle = 'rgba(217,249,157,0.6)'; // bubbles
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(ox + rnd.between(6, ts - 6), rnd.between(top + 8, ts - 6), rnd.between(2, 4), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#d9f99d'; // wavy surface highlight
    for (let x = 0; x < ts; x += 2) {
      ctx.fillRect(ts * 5 + x, 10 + Math.round(Math.sin((x / ts) * Math.PI * 4) * 2), 2, 3);
    }
    tex.refresh();
    // Nearest-neighbour: linear filtering bleeds neighbouring frames' edges in.
    tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
}
