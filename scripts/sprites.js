// =============================================================================
// sprites.js — lint + preview for the pixel art in src/assets/sprites.js.
//
//   npm run sprites           check; exits 1 on errors
//   npm run sprites:preview   check, then write sprite-preview/sheet.png and
//                             sheet-gray.png (one row per export, in-game scale)
//
// Errors: ragged rows, chars missing from PALETTE, animation frames of
// different sizes. Info: size, colours used, orphan pixels (no same-colour
// neighbour in 8 directions — fine for glints, noise if there are many).
// The gray sheet checks value contrast: if a sprite vanishes there, it will
// vanish against the backdrop too. No dependencies (needs Node 22+ for crc32).
// =============================================================================

import * as SPR from '../src/assets/sprites.js';
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const CLEAR = new Set(['.', ' ']);
// Mirrors BootScene.createPixelSprites: these exports bake at TROOPER_PIXEL.
const TROOPER = new Set(['PLAYER_FRAMES', 'GUN_FRAMES', 'CASING']);
const isArt = (v) => Array.isArray(v) && v.length > 0 && v.every((r) => typeof r === 'string');

// Every export that is art: a single sprite, an array of frames, or a map of frames.
export function collect(mod) {
  const rows = [];
  for (const [name, v] of Object.entries(mod)) {
    let frames = null;
    if (isArt(v)) frames = [[name, v]];
    else if (Array.isArray(v) && v.length && v.every(isArt))
      frames = v.map((f, i) => [`${name}[${i}]`, f]);
    else if (v && typeof v === 'object' && !Array.isArray(v)) {
      const e = Object.entries(v);
      if (e.length && e.every(([, f]) => isArt(f))) frames = e;
    }
    if (frames) rows.push({ name, frames, px: TROOPER.has(name) ? mod.TROOPER_PIXEL : mod.PIXEL });
  }
  return rows;
}

const orphans = (art) => {
  let n = 0;
  art.forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (CLEAR.has(c)) return;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && art[y + dy]?.[x + dx] === c) return;
      n++;
    }),
  );
  return n;
};

export function check(rows, palette) {
  const errors = [];
  const info = [];
  for (const { name, frames } of rows) {
    const sizes = new Set();
    for (const [key, art] of frames) {
      const w = art[0].length;
      art.forEach((r, y) => {
        if (r.length !== w) errors.push(`${key}: row ${y} is ${r.length} wide, expected ${w}`);
      });
      const bad = new Set([...art.join('')].filter((c) => !CLEAR.has(c) && !(c in palette)));
      if (bad.size) errors.push(`${key}: chars not in PALETTE: ${[...bad].join(' ')}`);
      const colours = new Set([...art.join('')].filter((c) => !CLEAR.has(c))).size;
      sizes.add(`${w}x${art.length}`);
      info.push(
        `${key.padEnd(24)} ${`${w}x${art.length}`.padEnd(7)} ${String(colours).padStart(2)} colours  ${orphans(art)} orphans`,
      );
    }
    if (sizes.size > 1) errors.push(`${name}: frames differ in size (${[...sizes].join(', ')})`);
  }
  return { errors, info };
}

function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h); // each row: filter byte 0 + pixels
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(8 + body.length);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), 4 + body.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// One row per export, frames side by side, at in-game scale on neutral grey.
function sheet(rows, palette, gray) {
  const GAP = 6;
  const layout = rows.map((r) => ({
    ...r,
    w: r.frames.reduce((s, [, a]) => s + a[0].length * r.px + GAP, GAP),
    h: Math.max(...r.frames.map(([, a]) => a.length * r.px)) + GAP,
  }));
  const W = Math.max(...layout.map((r) => r.w));
  const H = layout.reduce((s, r) => s + r.h, GAP);
  const buf = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) buf.set([128, 128, 128, 255], i * 4);
  let oy = GAP;
  for (const { frames, px, h } of layout) {
    let ox = GAP;
    for (const [, art] of frames) {
      art.forEach((row, y) =>
        [...row].forEach((c, x) => {
          if (CLEAR.has(c) || !(c in palette)) return;
          const n = parseInt(palette[c].slice(1), 16);
          let rgb = [n >> 16, (n >> 8) & 255, n & 255];
          if (gray)
            rgb = Array(3).fill(Math.round(0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]));
          for (let py = 0; py < px; py++)
            for (let pxx = 0; pxx < px; pxx++)
              buf.set([...rgb, 255], ((oy + y * px + py) * W + ox + x * px + pxx) * 4);
        }),
      );
      ox += art[0].length * px + GAP;
    }
    oy += h;
  }
  return png(W, H, buf);
}

if (import.meta.main) main();

function main() {
  const rows = collect(SPR);
  const { errors, info } = check(rows, SPR.PALETTE);
  console.log(info.join('\n'));
  console.log(`\n${rows.length} exports, palette has ${Object.keys(SPR.PALETTE).length} colours`);

  if (process.argv.includes('--preview')) {
    mkdirSync('sprite-preview', { recursive: true });
    writeFileSync('sprite-preview/sheet.png', sheet(rows, SPR.PALETTE, false));
    writeFileSync('sprite-preview/sheet-gray.png', sheet(rows, SPR.PALETTE, true));
    console.log(`rows top to bottom: ${rows.map((r) => r.name).join(', ')}`);
    console.log('wrote sprite-preview/sheet.png, sprite-preview/sheet-gray.png');
  }

  if (errors.length) {
    console.error(`\n${errors.length} error(s):\n${errors.join('\n')}`);
    process.exit(1);
  }
}
