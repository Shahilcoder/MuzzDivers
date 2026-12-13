// =============================================================================
// Level.js — the finite, hand-built map (src/levels/level1.js) as a Tilemap.
//
// Rock and ledges collide through Arcade's normal tile separation; ledges only
// collide on their TOP face, which makes them jump-through from below. Slopes
// are handled by hand in process(): Arcade has no slopes, so for a body over a
// slope tile we put its feet on the diagonal ourselves and skip Arcade's box
// separation for that tile.
// =============================================================================

import { CONFIG } from '../config.js';
import { LEVEL_1 } from '../levels/level1.js';

// Frame indices in the 'tiles' strip drawn by src/assets/terrainArt.js.
export const TILE = {
  ROCK: 0,
  ROCK_TOP: 1, // rock with open air above: sand-crusted
  SLOPE_UP: 2, // '/'
  SLOPE_DOWN: 3, // '\'
  LEDGE: 4,
  ACID_TOP: 5, // ACID = the deadly pit liquid (drawn as toxic sludge)
  ACID: 6,
  GENTLE_UP_LO: 7, // 'u'  a gentle rise is two tiles: uU
  GENTLE_UP_HI: 8, // 'U'
  GENTLE_DOWN_HI: 9, // 'd'  a gentle fall is two tiles: dD
  GENTLE_DOWN_LO: 10, // 'D'
};
export const TILE_COUNT = 11;

// Every slope tile's surface height at its [left, right] edge, as a fraction
// of the tile (0 = top, 1 = bottom). Physics and art both read this.
export const SLOPES = {
  [TILE.SLOPE_UP]: [1, 0],
  [TILE.SLOPE_DOWN]: [0, 1],
  [TILE.GENTLE_UP_LO]: [1, 0.5],
  [TILE.GENTLE_UP_HI]: [0.5, 0],
  [TILE.GENTLE_DOWN_HI]: [0, 0.5],
  [TILE.GENTLE_DOWN_LO]: [0.5, 1],
};

const CHAR = {
  '#': TILE.ROCK,
  '/': TILE.SLOPE_UP,
  '\\': TILE.SLOPE_DOWN,
  u: TILE.GENTLE_UP_LO,
  U: TILE.GENTLE_UP_HI,
  d: TILE.GENTLE_DOWN_HI,
  D: TILE.GENTLE_DOWN_LO,
  '=': TILE.LEDGE,
  '~': TILE.ACID,
};
// Map characters that place an object in an otherwise empty cell.
const DECOR = { v: 'bush', b: 'bones', g: 'pickup' };
const isSlope = (i) => i in SLOPES;
const isRockish = (i) => i === TILE.ROCK || i === TILE.ROCK_TOP || isSlope(i);
const isAcid = (i) => i === TILE.ACID || i === TILE.ACID_TOP;

// How far above a slope a body can be and still get pulled onto it. Keeps
// runners glued going downhill (super mode moves ~11px/frame) instead of
// skipping into the air every tile.
const SLOPE_SNAP = 16;

export default class Level {
  constructor(scene, rows = LEVEL_1) {
    this.scene = scene;
    const ts = (this.tileSize = CONFIG.level.tileSize);
    this.spawns = [];
    this.decor = []; // { kind, x, y } at the cell center

    // ASCII -> tile indices; markers and decor become empty cells.
    const data = rows.map((row, r) =>
      [...row].map((ch, c) => {
        const at = { x: c * ts + ts / 2, y: r * ts + ts / 2 };
        if (ch === 'P') this.playerStart = at;
        if (ch === 'L' || ch === 'R') this.spawns.push(at);
        if (DECOR[ch]) this.decor.push({ kind: DECOR[ch], ...at });
        return CHAR[ch] ?? -1;
      })
    );
    // Auto-tile: rock / acid with nothing solid above gets its edge frame.
    data.forEach((row, r) =>
      row.forEach((i, c) => {
        const above = r > 0 ? data[r - 1][c] : -1;
        if (i === TILE.ROCK && !isRockish(above)) row[c] = TILE.ROCK_TOP;
        if (i === TILE.ACID && !isAcid(above)) row[c] = TILE.ACID_TOP;
      })
    );

    this.map = scene.make.tilemap({ data, tileWidth: ts, tileHeight: ts });
    const tileset = this.map.addTilesetImage('tiles');
    this.layer = this.map.createLayer(0, tileset, 0, 0);
    this.width = this.map.widthInPixels;
    this.height = this.map.heightInPixels;

    this.layer.setCollision([TILE.ROCK, TILE.ROCK_TOP, ...Object.keys(SLOPES).map(Number)]);
    this.layer.forEachTile((t) => {
      if (t.index === TILE.LEDGE) t.setCollision(false, false, true, false);
    });
    this.layer.calculateFacesWithin();
  }

  tileAt(x, y) {
    return this.layer.getTileAtWorldXY(x, y)?.index ?? -1;
  }

  // World y of a slope tile's surface at world x (clamped to the tile).
  slopeSurface(tile, x) {
    const ts = this.tileSize;
    const t = Math.min(Math.max((x - tile.pixelX) / ts, 0), 1);
    const [l, r] = SLOPES[tile.index];
    return tile.pixelY + ts * (l + (r - l) * t);
  }

  // Is world point (x, y) inside solid rock? (Slopes: only below the diagonal.)
  isSolidAt(x, y) {
    const tile = this.layer.getTileAtWorldXY(x, y);
    if (!tile || !isRockish(tile.index)) return false;
    return !isSlope(tile.index) || y >= this.slopeSurface(tile, x);
  }

  // Can something stand at (x, y)? Rock, slope or ledge (not acid / air).
  isGroundAt(x, y) {
    const i = this.tileAt(x, y);
    return isRockish(i) || i === TILE.LEDGE;
  }

  // Is there a ledge 1-2 tiles above feet at world y `feetY`, at world x?
  isLedgeAbove(x, feetY) {
    const ts = this.tileSize;
    return [1, 2].some((k) => this.tileAt(x, feetY - k * ts + 1) === TILE.LEDGE);
  }

  // Also true at the world floor: acid doesn't collide, so a fast fall can
  // land a body on the bounds below the pit, where there's no tile at all.
  isInAcid(sprite) {
    return sprite.body.bottom >= this.height || isAcid(this.tileAt(sprite.x, sprite.body.bottom));
  }

  // Collider processCallback shared by the player and enemies. Arrow fn so it
  // can be passed straight to physics.add.collider.
  process = (sprite, tile) => {
    if (tile.index === TILE.LEDGE) return !(sprite.dropUntil > this.scene.time.now);

    // While the body's CENTER is over a slope, the slope owns its feet: snap
    // onto the diagonal and skip box separation against every rock/slope tile
    // (otherwise the back half of the body stays propped up on the flat rock
    // at the top of a hill while the center is already out over the slope).
    // Map rule this relies on: slopes meet flat ground at both ends, no walls.
    const body = sprite.body;
    const cx = body.center.x;
    const slope = [body.bottom - this.tileSize / 2, body.bottom - 1, body.bottom + SLOPE_SNAP]
      .map((y) => this.layer.getTileAtWorldXY(cx, y))
      .find((t) => t && isSlope(t.index));
    if (!slope) return !isSlope(tile.index);

    const surface = this.slopeSurface(slope, cx);
    if (body.velocity.y >= 0 && body.bottom >= surface - SLOPE_SNAP) {
      body.y = surface - body.height;
      body.velocity.y = 0;
      body.blocked.down = true;
    }
    return false;
  };
}
