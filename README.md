# MuzzDivers

A twin-aim platformer shooter for mobile browsers, built with
[Phaser 4](https://phaser.io/) + [Vite](https://vitejs.dev/).

Hold out on a hand-built wasteland map: climb slopes, jump up through ledges
(hold down to drop back through), avoid the toxic sludge pits, and gun down the bugs
pouring in from both ends with a 360° twin-stick aim.

**Endless waves.** Each wave sends more bugs, faster, with a short breather in
between. The whole cast shows up by wave 4: walkers, flyers that ignore terrain,
brutes that flash before they charge, and spitters that keep their distance and
lob acid. Supply cans on the hard-to-reach perches heal you and come back after
every wave. Score = seconds survived + kills (times your combo, up to x5) +
supplies + wave bonuses. Best score and best wave are saved in your browser.

**Super mode is driven by the music.** Mark the drops in a track and the player
gets double speed and a 6x fire rate for exactly those stretches, and a horde
pours in to meet it. The gunslinger suits up for it: heavy plates slam on, the
visor ignites and the rifle unfolds into a rotary machine gun, then it all comes
apart when the drop ends. (The cape is simulated cloth: `systems/Cape.js`.) The HUD counts down to each drop. Bring your own song, drag
out the windows on its waveform, and it's remembered next time.

## Run it

```bash
npm install
npm run dev
```

Open the printed **Local** URL on a computer, or the **Network** URL on a phone
connected to the same Wi-Fi.

```bash
npm run build     # production build into dist/
npm run preview   # serve the production build
```

## Controls

**Touch (primary):**
- **Left half of screen** — movement joystick. Push up to jump.
- **Right half of screen** — aim joystick. Wherever you aim, the gun fires.
- Both thumbs work at once (move + shoot simultaneously).

**Desktop (dev fallback):**
- **WASD / Arrow keys** — move; up = jump.
- **Mouse** — aim. **Hold left mouse button** — fire.

## Your own music

The game opens on a track list. Row one is the bundled track, ready to play. To
use your own:

1. **+ UPLOAD TRACK** — pick any audio file (20 MB limit).
2. **EDIT** on the new row — the waveform editor opens.
3. **Drag across the waveform** to paint a super-mode window. Drag its edges to
   resize; tap a window to select it, then use the `-0.5` / `+0.5` buttons to
   place each edge exactly. The strip *below* the waveform seeks the preview —
   the waveform body only ever paints, so the two gestures can't be confused.
4. **PLAY** the preview and watch the `SUPER` pill: it uses the same check the
   game does, so what lights up here is what happens in the run.
5. **SAVE WINDOWS**, then **BACK** → **PLAY**.

Tracks and their windows live in IndexedDB, so they survive a reload. In private
browsing the list says so and uploads last for the session only. The bundled
track is not editable — its windows are hardcoded in `CONFIG.music.superWindows`.

## How it's organized

Every file does one job and reads its numbers from `src/config.js` — change the
game's feel by editing that one file.

```
src/
  main.js                 Phaser.Game config (scaling, gravity, scene list)
  config.js               ALL tunable constants — start here to rebalance
  scenes/
    BootScene.js          bakes every texture, loads effect sheets + sound effects
    TrackSelectScene.js   track list: bundled default, upload, play, edit, delete
    TrackEditorScene.js   waveform editor: preview playback + window authoring
    GameScene.js          orchestrates systems, colliders, scoring, game-over
    GameOverScene.js      score, run breakdown, best score/wave, RETRY / CHANGE TRACK
  assets/
    sprites.js            pixel-art data: trooper, gun, 4 bug kinds, bullets, props
    fx/                   pixelfx effect sheets (bug death, explosion, pickup)
    audio/sfx/            sound effects (Kenney, CC0), one mp3 per CONFIG.sfx key
    terrainArt.js         painted world art: sandstone tiles, sludge, desert sky + mesas
  levels/
    level1.js             the map as ASCII (legend at the top of the file)
  objects/
    Player.js             move, jump, aim, fire, health, i-frames
  systems/
    VirtualJoystick.js    reusable dual-stick touch control
    DesktopControls.js    keyboard/mouse fallback (same shape as a joystick)
    Level.js              tilemap from levels/level1.js: slopes, ledges, acid
    Backdrop.js           parallax sky, planet, mountains
    EnemyManager.js       pooled bugs: walker / flyer / brute / spitter behaviours
    WaveDirector.js       numbered waves: budget, spawn pace, mix, drop hordes
    Juice.js              combat feedback: shake, hit-stop, sparks, splats, SFX
    Hud.js                health segments, wave, score, combo, drop countdown
    Cape.js               Verlet cloth cape, drawn on the art-pixel grid
    BulletPool.js         pooled projectiles (player bullets, spitter acid)
    SuperModeEffects.js   aura/trail/tint/squash juice while super is active
    trackSource.js        the ONE place "bundled track" vs "upload" differs
    TrackStore.js         IndexedDB CRUD for saved tracks + selected-track pointer
    AudioPeaks.js         decode an upload into a drawable loudness silhouette
    SuperWindows.js       pure region math (clamp / merge / hit-test) — no Phaser
    WaveformView.js       Phaser waveform widget: draws + owns the drag gestures
    UiButton.js           minimal tap-target button
```

Scene flow:

```
BootScene ──▶ TrackSelectScene ──▶ GameScene ──▶ GameOverScene
                   │  ▲                               │
                   ▼  └───────────── RETRY / CHANGE ───┘
            TrackEditorScene
```

The chosen track lives in Phaser's game-wide **registry**, not in scene init
data — that's what makes `RETRY` after death replay the same song, since
`GameOverScene` restarts `GameScene` with no arguments.

## Editing the art

Sprites are text in `src/assets/sprites.js` (one char per pixel, mapped through
`PALETTE`). After editing, `npm run sprites:preview` checks them and writes
`sprite-preview/sheet.png` (plus a grayscale copy for contrast). The house rules
are in `.claude/skills/pixel-art/SKILL.md`.

## Credits

- Sound effects: [Kenney](https://kenney.nl) (Sci-fi, Impact and Interface Sounds), CC0.
- Font: [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) by CodeMan38, SIL Open Font License.
- Effects made with [pixelfx](https://github.com/patch-gg/pixelfx) (MIT); sources in `scripts/fx`.
