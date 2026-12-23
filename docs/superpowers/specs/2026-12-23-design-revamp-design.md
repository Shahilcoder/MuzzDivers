# MuzzDivers design revamp

## Context
The user asked for a deep design audit and revamp, using the research in
`docs/Game design and pixel art tools.md` and the newly installed skills
(pixel-art, game-feel, level-design, game-ui-ux, pixelfx).

Their answers:
- **Pain points:** the game gets repetitive, feels weak, and looks unpolished. Controls are fine.
- **Run length:** endless.
- **Scope:** feel, pacing and content (new bug types). No upgrade system.
- **Art:** one pixel scale, everything at 2.
- **Escalation:** numbered waves with breaks.
- **Sound effects:** a CC0 sound pack (Kenney).
- **Font:** a bundled pixel web font (Press Start 2P).

Goal: by wave 4 a run feels different from wave 1; every shot, hit, kill and pickup has sound
and visual punch; and the screen reads as one coherent pixel-art game.

## Audit summary (why each change exists)
- **Repetitive:**
  - Spawn rate is fixed (`CONFIG.enemy.spawnIntervalMs` 1200), with one bug type at 1 HP.
  - Super mode is a buff with no matching threat.
  - Pickups only give +25 points.
  - Score is linear, with no breakdown at game over.
- **Weak:**
  - There are no sound effects at all.
  - A kill is an instant `recycle()` in `EnemyManager.damage`: no flash, knockback, particles or freeze-frame.
  - Getting hit only flickers the player.
  - The base fire rate of 540 ms is slow.
  - Death jumps straight to `GameOverScene`.
- **Unpolished:**
  - Pixel scales are mixed (`TROOPER_PIXEL = 2` vs `PIXEL = 3`).
  - Terrain is painted with anti-aliased canvas shapes rather than on a pixel grid.
  - `pixelArt` is not set in `src/main.js`.
  - The HUD uses system monospace and a "SUPER: OFF" label that looks like debug output.
  - There is no control hint.
- **Left out (not flagged by the user):** coyote time, jump buffer, firing after the thumb lifts, aim assist.

## Approach
These are separate phases on branch `feat/design-revamp` (from `dev`), one commit each.
- **Step 0:** save this design as `docs/superpowers/specs/2026-12-23-design-revamp-design.md`.
- **Tunables:** every new number goes in `src/config.js` (house rule: all knobs live there).
- **Art:** all new art uses the `pixel-art` skill loop: edit strings, `npm run sprites:preview`, view the
  PNG sheets, refine.

### Phase 1: One pixel scale + crisp rendering
**`src/assets/sprites.js`:**
- Use a single `PIXEL = 2`. Delete `TROOPER_PIXEL`, and update its users: `Player.js` imports and
  `BootScene.createPixelSprites`.
- Redraw `BUG_WALK`, `EGG_NEST`, `BUSH`, `BONES_*`, `PICKUP` and `BULLET` at 1.5× their art resolution,
  so on-screen size stays the same with finer detail. Reuse the existing palette ramps.

**Other changes:**
- **`scripts/sprites.js`:** drop the `TROOPER` set, since all sprites now use `PIXEL`.
- **`src/main.js`:** set `pixelArt: true`. Give the `superGlow` texture in `BootScene` LINEAR filtering
  explicitly, so the glow stays soft.
- **`src/assets/terrainArt.js`:** draw tiles and mesas on a 2 px grid. In `paint()`, draw at half
  resolution and upscale with nearest-neighbour. Replace the anti-aliased `ellipse` pebbles with
  pixel rects. The sky gradient may stay smooth.

### Phase 2: Feel and feedback
- **Sound effects:**
  - Download Kenney CC0 packs (Sci-Fi Sounds, Impact Sounds, Interface Sounds) and keep only the ~12
    files used, in `src/assets/audio/sfx/`. Convert them to `.mp3` if they ship only as `.ogg`
    (iOS Safari); use ffmpeg if available.
  - Preload them in `BootScene.preload`.
  - Add `CONFIG.sfx` with a `{ key: volume }` map.
  - Add one `playSfx(key)` helper on `GameScene` with a random detune. Throttle the shot sound during
    super mode (90 ms fire rate).
  - Events with sounds: shot, enemy hit, enemy death, brute charge, spit, player hurt, pickup,
    wave start, wave cleared, drop start, player death.
- **Enemy hit:** a white flash (`setTintFill` for 60 ms) and knockback along the bullet's direction.
- **Enemy death:**
  - Make a pixel burst with the pixelfx skill: render a death splat and a pickup sparkle to sprite
    sheets (recoloured to the game palette), saved to `src/assets/fx/`.
  - Load them as atlases in `BootScene` and play them from a small pool.
  - A 40 ms hit-stop, throttled to at most one per 150 ms and skipped during super mode.
- **Shots:** a small camera shake on every shot (the existing super-mode shake becomes the larger
  setting). Base `fireRateMs` goes from 540 to about 320 (a config knob; tune in play).
- **Player hurt:** camera shake, a red flash, knockback away from the enemy, and a hurt sound.
- **Player death:** slow-motion (time scale 0.3 for about 1 s), a burst at the player, then `GameOverScene`.

**Screenshake checklist** (Nijman's "Art of Screenshake" list; "Juice it or lose it"). Every item has a
config knob, so the effects can be toned down if they hurt readability.

| Item | Status | Plan |
|---|---|---|
| Muzzle flash | Partial (`player_gunFire0/1` frames) | Add a brief additive glow at the barrel tip (reuse the `superGlow` texture, small and short) |
| Hit flash | Missing | Enemies flash white for 60 ms per hit (above) |
| Higher fire rate | 540 ms | About 320 ms (above) |
| Bigger bullets | 6×2 art | Redraw the tracer larger and brighter at PIXEL 2 |
| Spread | None | Small random spread, ±3° (`CONFIG.bullet.spreadDeg`) |
| Impact effects | None | Sparks where a bullet hits rock or an enemy (pooled particle emitter, as the `casings` emitter in `Player.js` does) |
| Enemy knockback | None | Push along the bullet's direction (above); the brute resists it |
| Player recoil | Gun kick only | Small push opposite the aim when firing on the ground (`CONFIG.player.recoil`, reduced in super) |
| Permanence | Bugs vanish | Splat decals stay. Pool of about 30; the oldest is reused |
| Hit-stop (sleep) | None | 40 ms on a kill, throttled (above) |
| Screenshake | Super mode only | Small on every shot, medium on a kill or hurt, large on a brute death or player death |
| Directional kick | None | Nudge the camera a few px opposite the aim per shot, easing back |
| Camera look-ahead | Lerp only | Follow offset leans toward the aim direction (`cam.setFollowOffset`, lerped) |
| Random explosions | None | About 1 in 3 kills use the bigger pixelfx explosion, with extra shake |
| Shell casings | Already in place | Keep |

### Phase 3: Waves + new bug types
**New `src/systems/WaveDirector.js`** (state machine):
- **BREAK** lasts `CONFIG.waves.breakMs` (about 5 s). It shows a "WAVE N" banner and countdown, and respawns pickups.
- **ACTIVE** spawns a budget of `base + perWave·N` bugs. The spawn interval shrinks per wave toward a
  floor, and the enemy mix comes from a per-wave unlock table.
- Once the budget is spent and no bugs are left, a wave bonus is banked and the next BREAK starts.
- While a super window is active, the spawn interval is halved (a "drop horde"), so the music drops
  stay the climax.
- From wave 5 on, wave N scales HP and speed by small per-wave multipliers, without limit.
- It replaces the timer logic in `EnemyManager.maybeSpawn`.

**`EnemyManager`:**
- One group with an `enemy.type` field, with type stats in `CONFIG.enemies`.
- Per-type behaviour goes in a small `behaviours[type](enemy, player, time)` map.

| Type | Unlocks | Behaviour |
|---|---|---|
| walker | wave 1 | Current hop-and-chase AI, unchanged. |
| flyer | wave 2 | No gravity, ignores terrain, sine-wobble homing, 1 HP. Tests the 360° aim. |
| brute | wave 3 | About 6 HP, slow. Telegraph: stops and flashes for 400 ms, then charges horizontally. |
| spitter | wave 4 | Keeps about 6 tiles away. Telegraph: glows for 600 ms, then lobs an acid glob that arcs under gravity. |

**Code changes:**
- The flyer is excluded in the terrain collider's processCallback (`GameScene`).
- Globs need their own pool: make `BulletPool` take an options object (texture, speed, gravity, pool size),
  so one class serves both player bullets and globs. Glob overlapping the player causes damage.

**New art (PIXEL 2):**
- `FLYER` (2-frame wing flap)
- `BRUTE` (walk ×3, plus a wind-up frame)
- `SPITTER` (walk ×2, plus a spit frame)
- `GLOB`

**Pickups:** each also heals `CONFIG.pickups.heal` (25), which turns the hard-to-reach perches into a
risk-versus-reward choice.

### Phase 4: HUD, score, onboarding
- **Font:**
  - Add the `@fontsource/press-start-2p` dependency.
  - In `main.js`, `await document.fonts.load('16px "Press Start 2P"')` before `new Phaser.Game`.
  - Replace `fontFamily: 'monospace'` in all scenes (grep) and use multiples of 8 px.
- **HUD (`GameScene.createHUD` / `updateHUD`):**
  - A segmented pixel health bar (one segment per contact hit).
  - "WAVE N" plus bugs left, the score, and a combo multiplier: kills within `CONFIG.scoring.comboMs`
    chain from x1 up to x5, multiplying kill points.
  - Replace the "SUPER: OFF" box with a "DROP IN 3·2·1" warning, computed from `music.seek` and the
    next window start, and a pulsing "SUPER!" banner while the window is active.
- **First-run hint:** "LEFT THUMB: MOVE / JUMP · RIGHT THUMB: AIM + FIRE" during the wave-1 break,
  dismissed on first input and remembered in localStorage.
- **`GameOverScene`:**
  - A breakdown: wave reached, time, kills, best combo and pickups. The total stays the same.
  - Also store the best wave.

## Critical files
- **Changed:** `src/config.js`, `src/main.js`, `src/assets/sprites.js`, `src/assets/terrainArt.js`,
  `src/scenes/BootScene.js`, `src/scenes/GameScene.js`, `src/scenes/GameOverScene.js`,
  `src/objects/Player.js`, `src/systems/EnemyManager.js`, `src/systems/BulletPool.js`,
  `scripts/sprites.js`.
- **New:** `src/systems/WaveDirector.js`, `src/assets/audio/sfx/*`, `src/assets/fx/*`.
- **Reuse:**
  - `paint()` in `terrainArt.js`
  - `createPixelSprites` `gen()`
  - `SuperModeEffects` (shake and ramp)
  - `Level.isGroundAt` / `isLedgeAbove` (walker and spitter AI)
  - `UiButton`
  - The existing `enemy-spawn` event (nest wobble)

## Verification
- **Checks:** `npm test`, `npm run sprites:preview` (view both sheets after every art change), and `npm run build`.
- **Desktop play** (`npm run dev`, in a browser via the run skill) after each phase:
  - Each new bug type appears by wave 4.
  - The wave break, banner and bonus work.
  - The drop warning and horde happen at a known super window (default track 0:38).
  - Every sound effect fires.
  - Every row of the screenshake checklist is visible in play, and bugs still read clearly in a
    super-mode horde.
  - Death goes into slow motion and then to the breakdown.
- **Phone, over the network URL:** sound plays on iOS Safari, frame rate holds during a super-mode horde
  with particles, and the pixel font is crisp.
- The user plays it and gives the balancing knobs (`CONFIG.waves`, `CONFIG.enemies`) one tuning pass.

## Notes
- More animation frames is the trigger for the deferred `aseprite-ai-artist` option. The string
  sprites plus the preview loop should be enough, so mention it only if sprite work becomes a bottleneck.
- Kenney packs are CC0, so no attribution is required. Credit them in the README anyway.
