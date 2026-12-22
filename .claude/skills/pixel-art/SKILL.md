---
name: pixel-art
description: House rules for MuzzDivers pixel art. Use whenever adding or editing a sprite, animation frame or palette colour in src/assets/sprites.js, or judging how the art reads in game. Covers the string-sprite format, palette ramps, outlines, animation frame counts, readability, and the check/preview loop (npm run sprites:preview).
---

# MuzzDivers pixel art

Sprites live in `src/assets/sprites.js` as arrays of strings: one char = one art pixel, `.` = clear,
every other char looked up in `PALETTE`. `BootScene.createPixelSprites` bakes them at `PIXEL` (3) or
`TROOPER_PIXEL` (2) screen px per art pixel. Sources: `docs/Game design and pixel art tools.md`.

## Loop: draw, check, look, refine

1. Edit the strings.
2. `npm run sprites:preview` fails on ragged rows, chars missing from `PALETTE`, or animation
   frames of different sizes. It prints size, colours and orphan pixels per sprite.
3. Read `sprite-preview/sheet.png` (colour, in-game scale) and `sprite-preview/sheet-gray.png`.
   Judge from the picture, not the strings. A sprite that disappears in gray will disappear in game.
4. Refine and repeat. A one-shot draft is never final.

## Palette

- Add colours as ramps, not one-offs: 3–5 steps from dark to light, hue shifting about 20° per
  step (darks toward blue/purple, lights toward yellow). Never build a ramp by mixing in black or
  white only.
- Saturation peaks mid-ramp. Avoid max saturation together with max brightness.
- Reuse existing ramps before adding colours. Keep a sprite to roughly 8–14 colours (the trooper is 14).
- Name new keys next to their ramp in `PALETTE`, with a comment saying what they are for.

## Shapes and outlines

- Outline with `k`, but lighten it on lit edges (selective outline) and drop it where the sprite
  meets the ground. No black lines inside the silhouette: separate parts with a darker shade of
  the part's own ramp.
- Lines step evenly (1,1,2,2 or 2,1,2,1), never jagged (1,3,1).
- Light comes from the upper left for every sprite. Shade by form, not as a dark rim around the
  edge (pillow shading).
- Orphan pixels are fine for glints and eyes. A high orphan count elsewhere means noise: merge it
  into clusters.
- Dither only for texture or a deliberate gradient. No hand anti-aliasing on small sprites; if
  used, keep it inside the outline.

## Animation

- Every frame of one animation must be the same width and height (the checker enforces it).
- Run cycles: 6–8 frames. Idle: 2–4. Hold key poses longer and pass through in-betweens quickly.
- When cutting frames, keep the loop time (8 × 80 ms = 4 × 160 ms).
- Wind-ups (anticipation) before attacks; enemies telegraph before they hit.

## Readability

- Gameplay layer (player, bugs, bullets, pickups) gets the strongest contrast and saturation, plus
  the darkest darks. The backdrop stays lower contrast and less saturated.
- Super mode adds glow and speed: check the bugs still read against it.

## Rendering (Phaser 4)

- One art-pixel scale for the whole game is the norm. Right now the trooper is at 2 and everything else at 3; that
  is a known inconsistency, so don't spread it to new sprites without deciding.
- Keep positions and camera scroll at whole pixels. Odd-sized sprites with origin 0.5 land on
  half pixels.
- Free rotation (the gun) and fractional `setScale` (super-mode squash) soften pixels.
- The game config does not set `pixelArt`. See the `game-setup-and-config` skill before changing it.
