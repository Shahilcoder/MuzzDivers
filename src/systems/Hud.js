// =============================================================================
// Hud.js — everything drawn over the game, pinned to the camera:
//
//   top-left   segmented health bar (one segment per bug bite), wave + bugs left
//   top-right  score, combo multiplier
//   top-center "DROP IN 3" before a music drop, "SUPER!" during one
//   center     wave banners ("WAVE 3", "WAVE 2 CLEAR +100")
//   bottom     first-run control hint
//
// GameScene owns the numbers; this only shows them. Pixel font, whole-pixel
// rects, a dark outline on all text so it reads over the bright desert.
// =============================================================================

import { CONFIG } from '../config.js';

const DEPTH = 900;
const INK = '#111318'; // outline, matches the sprite outline color
const HINT_KEY = 'muzzdivers.hintSeen';

const text = (scene, x, y, size, color) =>
  scene.add
    .text(x, y, '', { fontFamily: CONFIG.font, fontSize: `${size}px`, color, stroke: INK, strokeThickness: size >= 24 ? 6 : 4 })
    .setScrollFactor(0)
    .setDepth(DEPTH + 1);

export default class Hud {
  constructor(scene) {
    this.scene = scene;
    this.bar = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH);
    this.waveText = text(scene, 24, 58, 16, '#f1f5f9');
    this.score = text(scene, 0, 20, 24, '#fde047').setOrigin(1, 0);
    this.combo = text(scene, 0, 56, 16, '#fb923c').setOrigin(1, 0);
    this.drop = text(scene, 0, 20, 24, '#fb923c').setOrigin(0.5, 0);
    this.banner = text(scene, 0, 0, 32, '#f1f5f9').setOrigin(0.5).setAlpha(0);
    this.hint = text(scene, 0, 0, 16, '#f1f5f9').setOrigin(0.5).setAlign('center').setLineSpacing(12);
    this.shownCombo = 1;

    const seen = localStorage.getItem(HINT_KEY);
    this.hint.setVisible(!seen);
    if (!seen) this.hint.setText('LEFT THUMB: MOVE + JUMP\nRIGHT THUMB: AIM + FIRE\n(DESKTOP: WASD + MOUSE)');
  }

  // Re-anchor to the canvas size (it follows the device aspect).
  layout(width, height) {
    this.score.x = width - 24;
    this.combo.x = width - 24;
    this.drop.x = width / 2;
    this.banner.setPosition(width / 2, height * 0.32);
    this.hint.setPosition(width / 2, height * 0.72);
  }

  // Health as whole segments, one per contact bite; the last one partly filled.
  drawHealth(health, max) {
    const seg = CONFIG.player.contactDamage;
    const count = Math.ceil(max / seg);
    const w = 40;
    const h = 18;
    const gap = 4;
    const x0 = 24;
    const y0 = 24;
    const low = health <= seg;
    const g = this.bar.clear();
    g.fillStyle(0x111318, 1).fillRect(x0 - 4, y0 - 4, count * (w + gap) - gap + 8, h + 8);
    for (let i = 0; i < count; i++) {
      const x = x0 + i * (w + gap);
      const fill = Math.min(1, Math.max(0, (health - i * seg) / seg));
      g.fillStyle(0x3a3f4b, 1).fillRect(x, y0, w, h);
      if (fill > 0) {
        g.fillStyle(low ? 0xef4444 : 0x4ade80, 1).fillRect(x, y0, Math.round(w * fill), h);
        g.fillStyle(low ? 0xfca5a5 : 0xbbf7d0, 1).fillRect(x, y0, Math.round(w * fill), 4); // top shine
      }
    }
  }

  // Called every frame. s: { health, maxHealth, score, wave, remaining,
  // breakLeftMs, combo, dropIn, superMode }.
  update(s) {
    this.drawHealth(s.health, s.maxHealth);
    this.score.setText(`SCORE ${s.score}`);
    this.waveText.setText(
      s.breakLeftMs > 0 ? `WAVE ${s.wave} IN ${Math.ceil(s.breakLeftMs / 1000)}` : `WAVE ${s.wave}  ${s.remaining} LEFT`
    );

    // Combo: shown from x2; pops when it grows.
    if (s.combo !== this.shownCombo) {
      if (s.combo > this.shownCombo) this.pop(this.combo, 1.3);
      this.shownCombo = s.combo;
    }
    this.combo.setText(s.combo > 1 ? `x${s.combo} COMBO` : '');

    // Drop warning, then the super banner while the drop lasts.
    if (s.superMode) {
      this.drop.setText('SUPER!').setColor('#67e8f9');
      this.drop.setScale(1 + 0.08 * Math.sin(this.scene.time.now / 90));
    } else if (s.dropIn > 0) {
      this.drop.setText(`DROP IN ${Math.ceil(s.dropIn)}`).setColor('#fb923c').setScale(1);
    } else {
      this.drop.setText('');
    }
  }

  // Big center text that fades out.
  showBanner(msg, color = '#f1f5f9') {
    const b = this.banner;
    this.scene.tweens.killTweensOf(b);
    b.setText(msg).setColor(color).setAlpha(1).setScale(0.6);
    this.scene.tweens.add({ targets: b, scale: 1, duration: 180, ease: 'Back.easeOut' });
    this.scene.tweens.add({ targets: b, alpha: 0, delay: 1400, duration: 400 });
  }

  pop(target, scale) {
    this.scene.tweens.killTweensOf(target);
    target.setScale(scale);
    this.scene.tweens.add({ targets: target, scale: 1, duration: 160, ease: 'Quad.easeOut' });
  }

  // First input (or the first wave starting) retires the hint for good.
  dismissHint() {
    if (this.hintDone || !this.hint.visible) return;
    this.hintDone = true;
    localStorage.setItem(HINT_KEY, '1');
    this.scene.tweens.add({ targets: this.hint, alpha: 0, duration: 400, onComplete: () => this.hint.setVisible(false) });
  }
}
