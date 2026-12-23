// =============================================================================
// terrainArt.js — painted (canvas-drawn) art for the level: a deserted
// wasteland. Sandstone strata under a pale sand crust, rusted scrap-metal
// ledges, toxic sludge pits, and a dusty sky with a hazy sun and mesas.
//
// BootScene calls these once. Everything is seeded so it looks the same every
// run. Characters and props stay pixel art (sprites.js); only the world is
// painted.
// =============================================================================

import Phaser from 'phaser';
import { CONFIG } from '../config.js';
import { TILE, TILE_COUNT, SLOPES } from '../systems/Level.js';
import { PIXEL } from './sprites.js';

const CRUST = '#e0b27a';
const CRUST_DARK = '#c08850';

// Sandstone bands [top, height, color], the same in every tile so neighbours
// line up into continuous strata.
const STRATA = [
  [0, 10, '#a8683a'],
  [10, 14, '#8f5530'],
  [24, 6, '#b97a45'],
  [30, 16, '#9a5c33'],
  [46, 8, '#7d4628'],
  [54, 10, '#a8683a'],
];

// Make a canvas texture, hand its 2D context to `draw`, then upload it.
// grid > 1 puts the result on the game's pixel grid: `draw` still works in
// full-size coordinates, but onto a canvas `grid` times smaller whose
// half-transparent edge pixels are snapped to clear/solid, then scaled up
// nearest-neighbour. So painted terrain matches the PIXEL-sized sprites.
export function paint(scene, key, w, h, draw, nearest = false, grid = 1) {
  const tex = scene.textures.createCanvas(key, w, h);
  if (grid > 1) {
    const small = document.createElement('canvas');
    small.width = w / grid;
    small.height = h / grid;
    const sctx = small.getContext('2d');
    sctx.scale(1 / grid, 1 / grid);
    draw(sctx);
    const img = sctx.getImageData(0, 0, small.width, small.height);
    for (let i = 3; i < img.data.length; i += 4) img.data[i] = img.data[i] < 128 ? 0 : 255;
    sctx.putImageData(img, 0, 0);
    const ctx = tex.getContext();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(small, 0, 0, w, h);
  } else {
    draw(tex.getContext());
  }
  tex.refresh();
  // Nearest-neighbour where frames sit side by side: linear filtering bleeds
  // neighbouring frames' edges in.
  if (nearest) tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

// The level's tileset: one strip of 64px frames, in the order of TILE.
export function createTileset(scene) {
  const ts = CONFIG.level.tileSize;
  const rnd = new Phaser.Math.RandomDataGenerator(['wasteland']);

  paint(scene, 'tiles', ts * TILE_COUNT, ts, (ctx) => {
    // Sandstone: strata bands, thin dark seams, a few pebbles.
    const rock = (ox) => {
      for (const [y, h, color] of STRATA) {
        ctx.fillStyle = color;
        ctx.fillRect(ox, y, ts, h);
        ctx.fillStyle = 'rgba(40,20,10,0.18)';
        ctx.fillRect(ox, y + h - 1, ts, 1);
      }
      // A few soft pebbles. No cracks: every rock tile is the same frame, so
      // anything sharp lines up into an obvious repeating pattern.
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = rnd.pick(['rgba(196,138,85,0.6)', 'rgba(110,63,36,0.45)']);
        ctx.fillRect(ox + rnd.between(4, ts - 8), rnd.between(4, ts - 6), 4, 2);
      }
    };
    // Sand crust along the walkable line (x0,y0)-(x1,y1), sitting just inside
    // the rock.
    const crustLine = (x0, y0, x1, y1) => {
      ctx.lineCap = 'butt';
      for (const [color, width, dy] of [[CRUST_DARK, 10, 4], [CRUST, 6, 2]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(x0, y0 + dy);
        ctx.lineTo(x1, y1 + dy);
        ctx.stroke();
      }
    };
    // Loose pebbles scattered along a crust line.
    const pebbles = (x0, y0, x1, y1, n) => {
      for (let i = 0; i < n; i++) {
        const t = (i + rnd.frac()) / n;
        ctx.fillStyle = rnd.pick(['#f2cf9a', '#a8683a']);
        ctx.fillRect(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t + rnd.between(1, 4)), 2, 2);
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

    // Rock fill, and rock top with its sand crust.
    rock(TILE.ROCK * ts);
    const top = TILE.ROCK_TOP * ts;
    rock(top);
    clipped(top, FRAME, () => crustLine(top, 0, top + ts, 0));
    pebbles(top, 0, top + ts, 0, 4);

    // Every slope: rock under its surface line, crust along it.
    for (const [index, [l, r]] of Object.entries(SLOPES)) {
      const ox = index * ts;
      const y0 = l * ts;
      const y1 = r * ts;
      clipped(ox, [[0, y0], [ts, y1], [ts, ts], [0, ts]], () => {
        rock(ox);
        crustLine(ox, y0, ox + ts, y1);
        pebbles(ox, y0, ox + ts, y1, 3);
      });
    }

    // Ledge: a rusted scrap-metal slab with rivets and rust streaks below.
    const ledge = TILE.LEDGE * ts;
    ctx.fillStyle = '#7a4a2e';
    ctx.fillRect(ledge, 0, ts, 20);
    ctx.fillStyle = '#c07a48'; // worn top edge
    ctx.fillRect(ledge, 0, ts, 3);
    ctx.fillStyle = '#4a2a18'; // shadowed bottom edge
    ctx.fillRect(ledge, 17, ts, 3);
    ctx.fillStyle = 'rgba(160,96,58,0.6)'; // blotchy rust
    for (let i = 0; i < 5; i++) ctx.fillRect(ledge + rnd.between(2, ts - 12), rnd.between(4, 12), rnd.between(4, 10), rnd.between(2, 4));
    for (let x = 8; x < ts; x += 16) {
      ctx.fillStyle = '#3a2012';
      ctx.fillRect(ledge + x, 9, 4, 4);
      ctx.fillStyle = '#d0905a';
      ctx.fillRect(ledge + x, 9, 2, 2);
    }
    ctx.fillStyle = 'rgba(122,74,46,0.7)';
    for (let i = 0; i < 2; i++) ctx.fillRect(ledge + rnd.between(6, ts - 8), 20, 2, rnd.between(5, 12));

    // Toxic sludge: surface + fill.
    for (const [ox, y] of [[TILE.ACID_TOP * ts, 10], [TILE.ACID * ts, 0]]) {
      // Only the surface frame fades; the fill is flat at the fade's end color
      // so stacked sludge tiles don't stripe.
      const grad = ctx.createLinearGradient(0, y, 0, ts);
      grad.addColorStop(0, y ? '#9aa32b' : '#4f5814');
      grad.addColorStop(1, '#4f5814');
      ctx.fillStyle = grad;
      ctx.fillRect(ox, y, ts, ts - y);
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(50,58,8,0.55)' : 'rgba(205,212,100,0.45)'; // murky blobs + bubbles
        ctx.beginPath();
        ctx.arc(ox + rnd.between(6, ts - 6), rnd.between(y + 8, ts - 6), rnd.between(2, 5), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#c2c85a'; // dull scummy surface
    for (let x = 0; x < ts; x += 2) {
      ctx.fillRect(TILE.ACID_TOP * ts + x, 10 + Math.round(Math.sin((x / ts) * Math.PI * 4) * 2), 2, 3);
    }
  }, true, PIXEL);
}

// Backdrop: dusty sky gradient, a hazy sun, two tileable mesa ranges.
export function createBackdrop(scene) {
  const H = CONFIG.height;
  paint(scene, 'sky', 4, H, (ctx) => {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#7a3f28');
    grad.addColorStop(0.55, '#d98a4a');
    grad.addColorStop(1, '#f2c98e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 4, H);
  });

  paint(scene, 'sun', 360, 360, (ctx) => {
    const grad = ctx.createRadialGradient(180, 180, 0, 180, 180, 180);
    grad.addColorStop(0, 'rgba(255,246,220,1)');
    grad.addColorStop(0.3, 'rgba(255,240,200,0.95)');
    grad.addColorStop(0.36, 'rgba(255,214,150,0.35)');
    grad.addColorStop(1, 'rgba(255,200,130,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 360, 360);
  });
  scene.textures.get('sun').setFilter(Phaser.Textures.FilterMode.LINEAR); // a soft glow, not pixel art

  // Flat-topped mesas and buttes with faint strata. The outline starts and
  // ends at the base height and is solid below, so the strip tiles with no seam.
  const mesas = (key, seed, topMin, topMax, base, fill, edge, band) => {
    const rnd = new Phaser.Math.RandomDataGenerator([seed]);
    const W = 1024;
    const MH = 420;
    paint(scene, key, W, MH, (ctx) => {
      const pts = [[0, base]];
      for (let x = rnd.between(20, 80); x < W - 340; ) { // leave room: one mesa spans up to ~320px
        const top = rnd.between(topMin, topMax);
        pts.push([x, base], [(x += rnd.between(8, 22)), top]); // steep rise
        x += rnd.between(50, 190); // flat top
        if (rnd.frac() < 0.5) {
          pts.push([x, top], [(x += rnd.between(4, 10)), top + rnd.between(20, 50)]); // weathered step
          x += rnd.between(20, 60);
          pts.push([x, pts[pts.length - 1][1]]);
        } else {
          pts.push([x, top]);
        }
        pts.push([(x += rnd.between(8, 22)), base]); // steep fall
        x += rnd.between(40, 140); // desert floor gap
      }
      pts.push([W, base]);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(0, MH);
      pts.forEach(([x, y]) => ctx.lineTo(x, y));
      ctx.lineTo(W, MH);
      ctx.closePath();
      ctx.fill();
      // Faint horizontal strata, only on the mesas themselves.
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = band;
      for (let y = topMin + 18; y < base; y += 26) ctx.fillRect(0, y, W, 6);
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = edge; // sunlit rim
      ctx.lineWidth = 2;
      ctx.beginPath();
      pts.forEach(([x, y]) => ctx.lineTo(x, y));
      ctx.stroke();
    }, false, PIXEL);
  };
  mesas('mountainsFar', 'far', 60, 170, 260, '#c07a4c', '#d8956a', 'rgba(255,220,170,0.12)');
  mesas('mountainsNear', 'near', 150, 240, 320, '#8e4f30', '#a8643c', 'rgba(255,200,150,0.10)');
}
