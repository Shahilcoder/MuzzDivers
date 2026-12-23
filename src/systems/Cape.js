// =============================================================================
// Cape.js — a cloth cape simulated as a Verlet chain and drawn as pixel art.
//
// Simulation: a chain of points hangs from a pin on the back of the player's
// shoulders. Each frame every free point keeps its momentum (damped), falls
// under gravity and is pushed back against the player's motion, then a few
// passes pull neighbours back to a fixed spacing. Running drags it out behind,
// a fall lifts it, landing and knockback make it swing — no animation frames.
//
// Drawing: the chain is widened into a strip, filled into a grid of ART pixels
// (PIXEL screen px each, the same grid as every sprite), shaded, outlined and
// drawn as rects into one Graphics object behind the body.
// =============================================================================

import Phaser from 'phaser';
import { CONFIG } from '../config.js';
import { PIXEL, CAPE_PIN, CAPE_PIN_SUPER, PLAYER_BOB, PLAYER_LEAN } from '../assets/sprites.js';

const hex = (c) => Phaser.Display.Color.HexStringToColor(c).color;
const EMPTY = 0;
const MID = 1;
const DARK = 2;
const LIGHT = 3;
const LINE = 4;

export default class Cape {
  constructor(scene, player) {
    const C = CONFIG.player.cape;
    this.scene = scene;
    this.player = player;
    this.g = scene.add.graphics().setDepth(9.5); // just under the body (10)
    this.colors = [0, hex(C.colors.mid), hex(C.colors.dark), hex(C.colors.light), hex(C.colors.outline)];

    const pin = this.pin();
    this.points = Array.from({ length: C.segments + 1 }, (_, i) => {
      const y = pin.y + i * C.segmentLen;
      return { x: pin.x, y, px: pin.x, py: y };
    });
  }

  setVisible(v) {
    this.g.setVisible(v);
  }

  // World position of the pin: the art's cape point, riding the frame's
  // lean/bob like the gun shoulder does (super armor sits a little wider).
  pin() {
    const p = this.player;
    const art = p.armor ? CAPE_PIN_SUPER : CAPE_PIN;
    const key = p.texture.key.replace('_super', '');
    const lean = (PLAYER_LEAN[key] ?? 0) * PIXEL;
    const bob = (PLAYER_BOB[key] ?? 0) * PIXEL;
    return p.localToWorld(art.x * PIXEL + lean, art.y * PIXEL + bob);
  }

  update(time, delta) {
    if (!this.g.visible) return;
    this.simulate(time, Math.min(delta, 50) / 1000);
    this.draw();
  }

  simulate(time, dt) {
    const C = CONFIG.player.cape;
    const pts = this.points;
    const body = this.player.body;
    const back = this.player.flipX ? 1 : -1; // world direction behind the player
    const speed = Math.abs(body.velocity.x);

    const pin = this.pin();
    // How far the shoulders moved this frame. Damping acts on motion RELATIVE
    // to them: damping absolute motion would be thick air that leaves the cape
    // stuck out flat behind a running player.
    const carryX = pin.x - pts[0].x;
    const carryY = pin.y - pts[0].y;
    pts[0].x = pin.x;
    pts[0].y = pin.y;

    for (let i = 1; i < pts.length; i++) {
      const p = pts[i];
      const t = i / (pts.length - 1); // 0 at the shoulders, 1 at the hem
      const vx = (p.x - p.px - carryX) * C.damping + carryX;
      const vy = (p.y - p.py - carryY) * C.damping + carryY;
      p.px = p.x;
      p.py = p.y;
      // Forces are accelerations (x dt^2): anything added to a Verlet position
      // becomes velocity, so a raw offset would keep building every frame.
      // Air pushes against the player's motion, a little more toward the hem,
      // and ripples it with speed; at rest it hangs just behind the back.
      const run = Math.min(1, speed / CONFIG.player.moveSpeed);
      const flutter = Math.sin(time / C.flutterMs + i * 1.3) * C.flutter * t * run;
      const ax = -body.velocity.x * C.drag * t + back * C.backBias;
      const ay = C.gravity - body.velocity.y * C.drag * 0.5 * t + flutter;
      p.x += vx + ax * dt * dt;
      p.y += vy + ay * dt * dt;
    }

    // Keep each link at its rest length (point 0 is pinned).
    for (let k = 0; k < C.iterations; k++) {
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.0001;
        const diff = (d - C.segmentLen) / d;
        if (i === 1) {
          b.x -= dx * diff;
          b.y -= dy * diff;
        } else {
          a.x += dx * diff * 0.5;
          a.y += dy * diff * 0.5;
          b.x -= dx * diff * 0.5;
          b.y -= dy * diff * 0.5;
        }
      }
    }
  }

  // Widen the chain into a strip and fill it on the art-pixel grid.
  draw() {
    const C = CONFIG.player.cape;
    const pts = this.points;
    const n = pts.length - 1;

    // Strip outline in art-pixel units: left edge down, right edge back up.
    const left = [];
    const right = [];
    for (let i = 0; i <= n; i++) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(n, i + 1)];
      let nx = -(b.y - a.y);
      let ny = b.x - a.x;
      const len = Math.hypot(nx, ny) || 1;
      nx /= len;
      ny /= len;
      const half = Phaser.Math.Linear(C.widthTop, C.widthBottom, i / n) / 2; // art px
      const x = pts[i].x / PIXEL;
      const y = pts[i].y / PIXEL;
      left.push([x - nx * half, y - ny * half]);
      right.push([x + nx * half, y + ny * half]);
    }
    const poly = left.concat(right.reverse());

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of poly) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    const ox = Math.floor(minX) - 1;
    const oy = Math.floor(minY) - 1;
    const w = Math.ceil(maxX) - ox + 2;
    const h = Math.ceil(maxY) - oy + 2;
    const grid = new Uint8Array(w * h);

    // Scanline fill at each art row's center.
    const xs = [];
    for (let row = 0; row < h; row++) {
      const sy = oy + row + 0.5;
      xs.length = 0;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [x1, y1] = poly[i];
        const [x2, y2] = poly[j];
        if (y1 <= sy !== y2 <= sy) xs.push(x1 + ((sy - y1) / (y2 - y1)) * (x2 - x1));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let col = Math.round(xs[k] - ox); col < Math.round(xs[k + 1] - ox); col++) {
          if (col >= 0 && col < w) grid[row * w + col] = MID;
        }
      }
    }

    // Ragged hem: nibble the lowest filled cell of some columns, only across
    // the hem itself (not the whole underside when the cape flies level).
    const hemX = pts[n].x / PIXEL - ox;
    const hemHalf = C.widthBottom / 2 + 1;
    for (let col = 0; col < w; col++) {
      if ((col + ox) % 3 !== 0 || Math.abs(col - hemX) > hemHalf) continue;
      for (let row = h - 1; row >= 0; row--) {
        if (grid[row * w + col]) {
          grid[row * w + col] = EMPTY;
          break;
        }
      }
    }

    // Shade (light from the upper left) and outline.
    const at = (c, r) => (c < 0 || r < 0 || c >= w || r >= h ? EMPTY : grid[r * w + c]);
    const out = new Uint8Array(grid);
    for (let r = 0; r < h; r++) {
      for (let c = 0; c < w; c++) {
        if (!at(c, r)) continue;
        if (!at(c - 1, r) || !at(c + 1, r) || !at(c, r - 1) || !at(c, r + 1)) out[r * w + c] = LINE;
        else if (!at(c + 2, r) || !at(c, r + 2)) out[r * w + c] = DARK;
        else if (!at(c - 2, r) || !at(c, r - 2)) out[r * w + c] = LIGHT;
      }
    }
    // A fold: a dark crease down the chain's centerline over the lower cape.
    for (let i = Math.ceil(n / 3); i <= n; i++) {
      const c = Math.round(pts[i].x / PIXEL - ox);
      const r = Math.round(pts[i].y / PIXEL - oy);
      if (out[r * w + c] === MID || out[r * w + c] === LIGHT) out[r * w + c] = DARK;
    }

    // Emit horizontal runs of one color as single rects.
    const g = this.g.clear();
    for (let r = 0; r < h; r++) {
      let c = 0;
      while (c < w) {
        const v = out[r * w + c];
        if (!v) {
          c++;
          continue;
        }
        let e = c + 1;
        while (e < w && out[r * w + e] === v) e++;
        g.fillStyle(this.colors[v], 1).fillRect((ox + c) * PIXEL, (oy + r) * PIXEL, (e - c) * PIXEL, PIXEL);
        c = e;
      }
    }
  }
}
