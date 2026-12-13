// =============================================================================
// terrainArt.js — painted (canvas-drawn) art for the level, after the
// reference: purple cobblestone, neon slime, acid, curly alien plants, eggs,
// gems, and a purple sky with a planet and crystal mountains.
//
// BootScene calls these once. Everything is seeded so it looks the same every
// run. Characters stay pixel art (sprites.js); only the world is painted.
// =============================================================================

import Phaser from 'phaser';
import { CONFIG } from '../config.js';
import { TILE, TILE_COUNT, SLOPES } from '../systems/Level.js';

const SLIME = '#a3e635';
const SLIME_DARK = '#4d7c0f';

// Make a canvas texture, hand its 2D context to `draw`, then upload it.
function paint(scene, key, w, h, draw, nearest = false) {
  const tex = scene.textures.createCanvas(key, w, h);
  draw(tex.getContext());
  tex.refresh();
  // Nearest-neighbour where frames sit side by side: linear filtering bleeds
  // neighbouring frames' edges in.
  if (nearest) tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

// The level's tileset: one strip of 64px frames, in the order of TILE.
export function createTileset(scene) {
  const ts = CONFIG.level.tileSize;
  const rnd = new Phaser.Math.RandomDataGenerator(['muzzdivers']);

  paint(scene, 'tiles', ts * TILE_COUNT, ts, (ctx) => {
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
      for (const [color, width, dy] of [[SLIME_DARK, 9, 2], [SLIME, 5, 0]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(x0, y0 + dy);
        ctx.lineTo(x1, y1 + dy);
        ctx.stroke();
      }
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
    const FRAME = [[0, 0], [ts, 0], [ts, ts], [0, ts]];

    // Rock fill, and rock top: lighter lip + slime band.
    rock(TILE.ROCK * ts);
    const top = TILE.ROCK_TOP * ts;
    rock(top);
    ctx.fillStyle = '#4f4475';
    ctx.fillRect(top, 0, ts, 6);
    ctx.fillStyle = SLIME_DARK;
    ctx.fillRect(top, 0, ts, 5);
    ctx.fillStyle = SLIME;
    ctx.fillRect(top, 0, ts, 3);
    drips(top, 3, top + ts, 3, 3);

    // Every slope: rock under its surface line, slime along it.
    for (const [index, [l, r]] of Object.entries(SLOPES)) {
      const ox = index * ts;
      const y0 = l * ts;
      const y1 = r * ts;
      clipped(ox, [[0, y0], [ts, y1], [ts, ts], [0, ts]], () => {
        rock(ox);
        drips(ox, y0, ox + ts, y1, 3);
      });
      clipped(ox, FRAME, () => slimeLine(ox, y0, ox + ts, y1));
    }

    // Ledge: a thin slab, slime on top, drips underneath.
    const ledge = TILE.LEDGE * ts;
    clipped(ledge, [[0, 0], [ts, 0], [ts, 18], [ts - 6, 24], [6, 24], [0, 18]], () => rock(ledge, 2));
    ctx.fillStyle = SLIME_DARK;
    ctx.fillRect(ledge, 0, ts, 5);
    ctx.fillStyle = SLIME;
    ctx.fillRect(ledge, 0, ts, 3);
    drips(ledge + 8, 20, ledge + ts - 8, 20, 2);

    // Acid surface + acid fill.
    for (const [ox, y] of [[TILE.ACID_TOP * ts, 10], [TILE.ACID * ts, 0]]) {
      const grad = ctx.createLinearGradient(0, y, 0, ts);
      grad.addColorStop(0, '#9be22d');
      grad.addColorStop(1, '#4d8a12');
      ctx.fillStyle = grad;
      ctx.fillRect(ox, y, ts, ts - y);
      ctx.fillStyle = 'rgba(217,249,157,0.6)'; // bubbles
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(ox + rnd.between(6, ts - 6), rnd.between(y + 8, ts - 6), rnd.between(2, 4), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#d9f99d'; // wavy surface highlight
    for (let x = 0; x < ts; x += 2) {
      ctx.fillRect(TILE.ACID_TOP * ts + x, 10 + Math.round(Math.sin((x / ts) * Math.PI * 4) * 2), 2, 3);
    }
  }, true);
}

// A leaf: a pointed ellipse at (x, y), rotated by `angle`.
function leaf(ctx, x, y, angle, len = 12) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = '#3f9142';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len / 2, -len / 3, len, 0);
  ctx.quadraticCurveTo(len / 2, len / 3, 0, 0);
  ctx.fill();
  ctx.strokeStyle = '#86d47a';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(1, 0);
  ctx.lineTo(len - 2, 0);
  ctx.stroke();
  ctx.restore();
}

// Decorations: a curly plant, a hanging vine, an egg nest, a gem (drawn pale
// so a tint can color it).
export function createDecor(scene) {
  const rnd = new Phaser.Math.RandomDataGenerator(['decor']);

  // Curly alien plant: a red-edged green stalk that curls over at the top.
  paint(scene, 'plant', 72, 112, (ctx) => {
    const stalk = (width, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(36, 110);
      ctx.bezierCurveTo(20, 80, 56, 50, 40, 26);
      ctx.bezierCurveTo(30, 10, 10, 18, 16, 32);
      ctx.bezierCurveTo(20, 42, 32, 36, 28, 28);
      ctx.stroke();
    };
    stalk(11, '#8f2639');
    stalk(7, '#3f8f3a');
    stalk(2, '#7fd36b');
    leaf(ctx, 30, 84, Math.PI * 1.1, 18);
    leaf(ctx, 44, 66, -0.4, 16);
    leaf(ctx, 47, 40, -0.9, 13);
    leaf(ctx, 18, 22, Math.PI * 1.3, 10);
    ctx.fillStyle = SLIME; // slime pooled around the root
    ctx.beginPath();
    ctx.ellipse(36, 108, 16, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // Hanging vine: a long wavy red-green strand with alternating leaves.
  paint(scene, 'vine', 40, 200, (ctx) => {
    const strand = (width, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let y = 0; y <= 196; y += 4) ctx.lineTo(20 + Math.sin(y / 22) * 6, y);
      ctx.stroke();
    };
    strand(5, '#8f2639');
    strand(2, '#3f8f3a');
    for (let y = 24, side = 1; y < 190; y += 26, side = -side) {
      leaf(ctx, 20 + Math.sin(y / 22) * 6, y, side > 0 ? -0.5 : Math.PI + 0.5, 13);
    }
  });

  // Egg nest: three pale mottled eggs on a slime base.
  paint(scene, 'eggs', 104, 72, (ctx) => {
    ctx.fillStyle = SLIME_DARK;
    ctx.beginPath();
    ctx.ellipse(52, 66, 48, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const [x, y, rx, ry] of [[28, 44, 18, 23], [76, 46, 17, 21], [52, 38, 21, 29]]) {
      const grad = ctx.createRadialGradient(x - rx / 3, y - ry / 3, 2, x, y, ry);
      grad.addColorStop(0, '#f4f1ff');
      grad.addColorStop(1, '#9a90bf');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(90,70,140,0.45)'; // mottling
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(x + rnd.between(-rx + 6, rx - 6), y + rnd.between(-ry + 8, ry - 6), rnd.between(2, 4), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = SLIME; // slime on the base
    ctx.fillRect(8, 62, 88, 3);
  });

  // Gem: a faceted hexagon in greys; GameScene tints it green / cyan / pink.
  paint(scene, 'gem', 30, 32, (ctx) => {
    const P = [[15, 1], [28, 9], [28, 23], [15, 31], [2, 23], [2, 9]];
    const poly = (pts, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      pts.forEach(([x, y]) => ctx.lineTo(x, y));
      ctx.closePath();
      ctx.fill();
    };
    poly(P, '#6b7280'); // outline
    poly([[15, 4], [25, 10], [25, 22], [15, 28], [5, 22], [5, 10]], '#d1d5db');
    poly([[15, 4], [25, 10], [15, 14], [5, 10]], '#ffffff'); // top facet
    poly([[5, 22], [15, 18], [25, 22], [15, 28]], '#9ca3af'); // bottom facet
    poly([[9, 9], [13, 7], [11, 13]], '#ffffff'); // glint
  });
}

// Backdrop: sky gradient, a big faint planet, two tileable mountain ranges.
export function createBackdrop(scene) {
  const H = CONFIG.height;
  paint(scene, 'sky', 4, H, (ctx) => {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#160c2c');
    grad.addColorStop(0.55, '#3a1c5c');
    grad.addColorStop(1, '#6a2a6c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 4, H);
  });

  paint(scene, 'planet', 420, 420, (ctx) => {
    const grad = ctx.createRadialGradient(170, 160, 20, 210, 210, 210);
    grad.addColorStop(0, 'rgba(232,140,190,0.42)');
    grad.addColorStop(0.85, 'rgba(190,90,160,0.28)');
    grad.addColorStop(1, 'rgba(190,90,160,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(210, 210, 210, 0, Math.PI * 2);
    ctx.fill();
  });

  // Jagged crystal peaks. The outline starts and ends at the same height and
  // is solid below, so the strip tiles horizontally with no seam.
  const mountains = (key, seed, peakMin, peakMax, fill, edge) => {
    const rnd = new Phaser.Math.RandomDataGenerator([seed]);
    const W = 1024;
    const MH = 420;
    paint(scene, key, W, MH, (ctx) => {
      const pts = [[0, peakMax]];
      for (let x = 0; x < W - 120; ) {
        x += rnd.between(50, 110);
        pts.push([x, rnd.between(peakMin, peakMax)]); // peak
        x += rnd.between(30, 70);
        pts.push([x, rnd.between(peakMax, peakMax + 60)]); // valley
      }
      pts.push([W, peakMax]);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(0, MH);
      pts.forEach(([x, y]) => ctx.lineTo(x, y));
      ctx.lineTo(W, MH);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = edge; // lit ridge line
      ctx.lineWidth = 2;
      ctx.beginPath();
      pts.forEach(([x, y]) => ctx.lineTo(x, y));
      ctx.stroke();
    });
  };
  mountains('mountainsFar', 'far', 20, 170, '#2c1a4d', '#4a3274');
  mountains('mountainsNear', 'near', 90, 230, '#20123a', '#3b2660');
}
