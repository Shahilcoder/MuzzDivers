// =============================================================================
// Backdrop.js — the sky behind the level: gradient, a faint planet, and two
// mountain ranges that scroll slower than the world (parallax).
//
// Everything is pinned to the camera (scrollFactor 0) and the mountains move by
// shifting their tile offset, so they repeat forever sideways and never run
// out however wide the map is. Textures come from src/assets/terrainArt.js.
// =============================================================================

import { CONFIG } from '../config.js';

// [texture, horizontal factor, vertical factor, depth]. Factor = how fast it
// moves relative to the world (0 = fixed to screen, 1 = moves with the world).
const LAYERS = [
  ['mountainsFar', 0.15, 0.1, -98],
  ['mountainsNear', 0.35, 0.2, -97],
];

export default class Backdrop {
  constructor(scene, levelHeight) {
    const H = CONFIG.height;
    // How far the camera can scroll down. Mountains sit flush with the bottom
    // of the screen there, and lower as the camera rises (no gap below them).
    this.maxScroll = Math.max(0, levelHeight - H);

    this.sky = scene.add.image(0, 0, 'sky').setOrigin(0).setScrollFactor(0).setDepth(-100);
    this.planet = scene.add.image(0, 40, 'planet').setOrigin(0.5, 0).setScrollFactor(0.05).setDepth(-99);
    this.layers = LAYERS.map(([key, fx, fy, depth]) => {
      const h = scene.textures.get(key).getSourceImage().height;
      const sprite = scene.add
        .tileSprite(0, 0, scene.scale.width, h, key)
        .setOrigin(0)
        .setScrollFactor(0)
        .setDepth(depth);
      return { sprite, fx, fy, h };
    });
    this.resize(scene.scale.width);
  }

  // The view width changes with the device aspect (see main.js).
  resize(width) {
    this.sky.setDisplaySize(width, CONFIG.height);
    this.planet.x = width * 0.62;
    for (const l of this.layers) l.sprite.setSize(width, l.h);
  }

  update(cam) {
    for (const l of this.layers) {
      l.sprite.tilePositionX = cam.scrollX * l.fx;
      l.sprite.y = CONFIG.height - l.h + (this.maxScroll - cam.scrollY) * l.fy;
    }
  }
}
