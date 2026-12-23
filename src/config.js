// =============================================================================
// config.js — ALL tunable game constants live here.
//
// Want the game to feel different? Change a number in this file. No game logic
// is hidden anywhere else — every system reads its knobs from here. This is the
// single place to balance difficulty, speed, and "game feel".
// =============================================================================

export const CONFIG = {
  // --- World / rendering -----------------------------------------------------
  // The internal resolution the game renders at. Phaser's Scale Manager fits
  // this to the device screen (letterboxing as needed), so logic never has to
  // care about the real pixel size. Landscape-shaped on purpose.
  width: 1280,
  height: 720,
  backgroundColor: '#d98a4a', // fallback; the sky is drawn by systems/Backdrop.js
  // Every text object. A pixel font: keep sizes at multiples of 8 px so its
  // 8 px grid lands on whole pixels. main.js waits for it before booting.
  font: '"Press Start 2P", monospace',

  // --- Physics ---------------------------------------------------------------
  gravity: 1400, // downward pull (px/s^2). Higher = heavier, snappier falls.

  // --- Player ----------------------------------------------------------------
  player: {
    size: 48, // width & height of the placeholder square
    moveSpeed: 320, // max horizontal speed (px/s) at full stick deflection
    jumpVelocity: -680, // upward impulse on jump (negative = up)
    jumpThreshold: 0.5, // left-stick Y must exceed this (pushed up) to jump
    maxHealth: 100,
    contactDamage: 25, // HP lost per enemy touch
    invincibleMs: 1000, // i-frames after a hit (stops instant death)
    dropMs: 250, // how long "down" lets you fall through a ledge
    recoil: 35, // px/s pushed back opposite the aim per shot, on the ground (none in super)
    knockback: 320, // px/s shoved away from the bug that hit you
    pushDecay: 0.85, // per-frame falloff of recoil/knockback pushes

    // Cloth cape (systems/Cape.js): a Verlet chain pinned at CAPE_PIN in
    // sprites.js. Lengths in world px, widths in art px.
    cape: {
      segments: 7,
      segmentLen: 6, // 7 x 6 px reaches about the knees
      iterations: 4, // constraint passes per frame (stiffer with more)
      gravity: 1100, // px/s^2
      damping: 0.92, // per-frame velocity kept (lower = heavier, calmer cloth)
      drag: 1.5, // air push = -player velocity x this (px/s^2), more toward the hem
      backBias: 160, // px/s^2 pulling the cape behind the back
      flutter: 1500, // px/s^2 of hem ripple at full run speed
      flutterMs: 70,
      widthTop: 6,
      widthBottom: 11,
      colors: { outline: '#111318', dark: '#5a1f18', mid: '#8e3b2a', light: '#b8573a' },
    },
    // Spawn position comes from the 'P' in the level map.
  },

  // --- Bullets ---------------------------------------------------------------
  bullet: {
    size: 12,
    speed: 1200, // travel speed (px/s)
    fireRateMs: 320, // minimum gap between shots (cooldown)
    spreadDeg: 3, // random +- spread per shot; a little inaccuracy reads as power
    poolSize: 40, // how many bullets exist in the recycle pool
    lifespanMs: 1500, // auto-recycle after this long in flight
  },

  // --- Super mode (how strong) ----------------------------------------------
  superMode: {
    speedMultiplier: 2.0, // moveSpeed 320 -> 640 px/s while active
    fireRateDivisor: 6.0, // fireRateMs 540 -> 90 ms while active (higher = faster)

    // Visual "juice" for the powered-up state. A single intensity (0->1) ramps
    // all of these in/out together so toggling off restores the plain player
    // cleanly. Owned entirely by src/systems/SuperModeEffects.js.
    effects: {
      rampMs: 200, // how long intensity takes to ramp 0<->1 on toggle
      pulseMs: 600, // period of the gentle "breathe" while active

      // Afterimage / motion trail (a recycled pool of tinted player ghosts).
      trailPoolSize: 12, // ghosts pre-created once, then recycled
      trailSpawnMs: 40, // min gap between spawning ghosts
      trailFadeMs: 300, // each ghost fades alpha->0 over this long
      trailMinSpeed: 40, // only trail when moving faster than this (px/s)
      trailAlpha: 0.5, // starting alpha of a fresh ghost (before intensity)

      // Aura — a soft additive glow that follows and pulses around the player.
      auraScale: 1.9, // aura diameter as a multiple of player size
      auraAlpha: 0.6, // peak aura alpha (before intensity)

      // Squash & stretch — how far velocity can deform the sprite (0..1).
      maxStretch: 0.08, // max ~8% shorter / wider: a hint of speed, not a squashed trooper

      // Camera shake fired on each shot while super is active.
      shakeMs: 60,
      shakeIntensity: 0.004,

      accent: 0x38bdf8, // aura + trail tint color

      // Suit-up / suit-down: the armor animation when a drop starts / ends.
      // Gameplay buffs switch instantly; only the look transitions.
      suitMs: 500,
      suitShake: [180, 0.008], // [ms, intensity]
    },
  },

  // --- Music (the track + when it drives super mode) ------------------------
  // superMode above is "how strong"; this block owns "which track + when".
  music: {
    loop: true,
    volume: 0.6,
    // Bundled tracks, in picker order. The first one's id must equal
    // tracks.defaultId — it's the fallback when nothing is selected.
    // superWindows: playback-time windows (seconds) where super mode is active.
    // Audio URLs live in trackSource.js (keyed by id), since config is plain data.
    // duration (seconds) is listed here because only the default is preloaded.
    builtIn: [
      {
        id: 'default',
        key: 'music',
        duration: 199.7,
        name: 'PROVANT — Fatestrange Fake',
        // 00:38–01:17, 02:08–02:46
        superWindows: [
          { start: 38, end: 77 },
          { start: 128, end: 166 },
        ],
      },
      {
        id: 'builtin-inertia',
        key: 'music-inertia',
        duration: 181,
        name: 'INERTIA — to be hero X',
        // 00:45–01:16, 01:56–02:27, 02:43–03:16
        superWindows: [
          { start: 45, end: 76 },
          { start: 116, end: 147 },
          { start: 163, end: 196 },
        ],
      },
      {
        id: 'builtin-level',
        key: 'music-level',
        duration: 171.5,
        name: 'LEveL — Solo Leveling',
        // File is pre-trimmed (original 0:11–3:12), so these are the original
        // 00:41–01:16, 01:42–02:17, 02:35–03:11 shifted back 11s.
        superWindows: [
          { start: 30, end: 65 },
          { start: 91, end: 126 },
          { start: 144, end: 180 },
        ],
      },
    ],
  },

  // --- Custom tracks (upload your own music, author its super windows) ------
  // The block above owns the ONE bundled track. This block owns everything
  // about player-supplied tracks: where they're stored, how they're decoded
  // into a drawable waveform, and how the editor looks/feels.
  tracks: {
    // IndexedDB — holds the uploaded audio Blob, its cached peaks, and its
    // authored super windows. One object store keyed by track id.
    dbName: 'muzzdivers',
    dbVersion: 1,
    storeName: 'tracks',

    // Which track to play, remembered across sessions. Same localStorage
    // convention as scoring.bestScoreKey above. Holds a track id, or the
    // sentinel defaultId for the bundled track.
    selectedKey: 'muzzdivers.selectedTrackId',
    defaultId: 'default',

    // Rejected before we even try to decode — a huge file would blow memory
    // in decodeAudioData long before it became a playable track.
    maxFileMb: 20,

    // How many magnitude samples we reduce the whole song down to. One
    // symmetric value per bucket (the waveform is drawn mirrored about a
    // centerline, so a min/max pair buys nothing). 1600 always exceeds the
    // canvas width, so drawing downsamples per column rather than stretching.
    peakBuckets: 1600,

    // Track list is PAGED, not scrolled — see TrackSelectScene. index.html
    // sets `touch-action: none` globally, so there is no native scrolling to
    // lean on and a drag-scroll container would be new machinery for nothing.
    listPageSize: 3,

    // --- Waveform editor -----------------------------------------------------
    editor: {
      waveformHeight: 230, // the paintable waveform body
      scrubHeight: 46, // the seek-only strip beneath it

      // Scale.FIT shrinks the design space to the device (~0.54x on a typical
      // landscape phone), so this 48 becomes ~26 real px. Anything smaller is
      // not grabbable with a thumb. Pair with the nudge buttons for precision.
      handleGrabPx: 48,

      minWindowSec: 1.0, // shorter drags are discarded as accidental taps
      mergeGapSec: 0.05, // regions this close (or overlapping) fuse into one
      nudgeSec: 0.5, // how far one +/- button press moves a selected edge

      // Colors
      waveColor: 0x64748b, // the silhouette
      rulerColor: 0x475569,
      rulerTextColor: '#94a3b8',
      regionFill: 0x16a34a, // a super-mode window
      regionAlpha: 0.35, // translucent so the waveform reads through it
      regionEdge: 0x4ade80,
      selectedFill: 0xfde047, // the region currently in the nudge panel
      selectedAlpha: 0.3,
      playhead: 0xf472b6,
      scrubTrack: 0x334155,
      scrubFill: 0x22d3ee,
    },
  },

  // --- Enemies (per-type stats; behaviour lives in systems/EnemyManager.js) ---
  // size = hitbox [w, h] in px (the art is drawn bigger than the box). points =
  // score per kill before the combo multiplier. All bug art faces left.
  enemies: {
    poolSize: 40, // bugs alive at once, all types together
    walker: {
      hp: 1,
      speed: 110, // walk speed toward the player (px/s)
      size: [44, 44],
      points: 10,
      jumpVelocity: -700, // hop up steps and leap pits
      leapSpeed: 300, // horizontal speed while airborne from a hop (clears a 3-tile pit)
    },
    flyer: {
      hp: 1,
      speed: 150,
      size: [32, 24],
      points: 15,
      wobblePx: 70, // sideways weave as it homes in
      wobbleMs: 900,
      hoverAbove: 40, // aims this far above the player's center
    },
    brute: {
      hp: 6,
      speed: 60,
      size: [80, 60],
      points: 40,
      damage: 35, // contact damage (others use player.contactDamage)
      knockbackScale: 0.2, // bullets barely shove it
      jumpVelocity: -720,
      leapSpeed: 240,
      chargeRange: 380, // starts a charge when the player is this close, same height
      windupMs: 450, // telegraph: stops and flashes before charging
      chargeSpeed: 460,
      chargeMs: 700,
      cooldownMs: 2200,
    },
    spitter: {
      hp: 2,
      speed: 90,
      size: [52, 44],
      points: 25,
      jumpVelocity: -700,
      leapSpeed: 280,
      keepDistance: 380, // stops approaching inside this range, backs off under 60% of it
      range: 720, // spits when the player is within this
      windupMs: 650, // telegraph: sac glows before the spit
      cooldownMs: 2600,
      globSpeed: 640,
      globDamage: 20,
    },
  },

  // --- Waves (owned by systems/WaveDirector.js) ------------------------------
  waves: {
    firstBreakMs: 3500, // lead-in before wave 1
    breakMs: 5000, // breather between waves
    base: 8, // bugs in wave 1
    perWave: 4, // + this many per wave
    spawnStartMs: 1300, // gap between spawns in wave 1
    spawnStepMs: 90, // ...shrinks by this each wave
    spawnMinMs: 380, // ...down to this floor
    superSpawnFactor: 0.5, // spawn gap x this during a music drop (the horde)
    clearBonus: 50, // score for clearing a wave, x the wave number
    // Past this wave, each wave adds these fractions to bug hp and speed.
    scaleFrom: 5,
    hpPerWave: 0.15,
    speedPerWave: 0.04,
    // Which bugs a wave sends: [fromWave, { kind: weight }]. Every type shows
    // up by wave 4 so players meet the whole cast early.
    mix: [
      [1, { walker: 1 }],
      [2, { walker: 3, flyer: 1 }],
      [3, { walker: 3, flyer: 2, brute: 1 }],
      [4, { walker: 3, flyer: 2, brute: 1, spitter: 1 }],
      [7, { walker: 3, flyer: 3, brute: 2, spitter: 2 }],
    ],
  },

  // --- Level (the map itself is src/levels/level1.js) -----------------------
  level: {
    tileSize: 64, // one map tile is this wide & tall
  },

  // --- Supply pickups (placed with 'g' in the level map) --------------------
  // Collected pickups come back at the start of each wave break.
  pickups: {
    points: 25, // score per pickup
    heal: 25, // HP restored per pickup (capped at max health)
  },

  // --- Scoring ---------------------------------------------------------------
  scoring: {
    pointsPerSecond: 1, // score = seconds * this + kill points (x combo) + pickups + wave bonuses
    comboMs: 2000, // a kill within this long of the last one grows the combo
    comboMax: 5, // combo multiplier cap
    bestScoreKey: 'muzzdivers.bestScore', // localStorage key
    bestWaveKey: 'muzzdivers.bestWave',
  },

  // --- Combat feedback ("juice"), owned by src/systems/Juice.js ------------
  // Shakes are [durationMs, intensity]. Turn any of these down if effects
  // start hiding the bugs.
  feel: {
    shake: {
      shot: [40, 0.0012],
      kill: [70, 0.003],
      hurt: [160, 0.008],
      big: [220, 0.01], // brute death, lucky explosion, player death
    },
    hitFlashMs: 60, // bug flashes white on each hit
    enemyKnockback: 160, // px/s a bullet shoves a bug (brute resists, see enemies)
    knockMs: 110, // how long a shoved bug stops steering
    hitStopMs: 40, // physics freeze on a kill
    hitStopCooldownMs: 150, // at most one freeze per this long
    kickPx: 5, // camera jolt against each shot
    kickDecay: 0.8, // per-frame falloff of the jolt
    lookAheadPx: 110, // camera leans this far toward the aim
    lookAheadLerp: 0.06,
    muzzleDist: 66, // shoulder -> barrel tip, px
    muzzleGlowMs: 50,
    muzzleGlowScale: 0.28,
    muzzleGlowColor: 0xffc46b,
    bigExplosionChance: 0.33, // share of kills that get the big explosion
    splatMax: 30, // ground splats kept; the oldest is reused
    hurtFlashMs: 150,
    deathTimeScale: 0.3, // slow-motion on death
    deathMs: 1300, // real time from death to the game-over screen
  },

  // --- Sound effects (files in src/assets/audio/sfx, loaded by BootScene) ---
  // volume 0..1, gapMs = min time between two plays, detune = +- cents.
  sfx: {
    shot: { volume: 0.35, gapMs: 60, detune: 120 },
    hit: { volume: 0.4, gapMs: 40, detune: 150 },
    kill: { volume: 0.5, gapMs: 40, detune: 150 },
    explode: { volume: 0.6, gapMs: 80, detune: 100 },
    hurt: { volume: 0.7, gapMs: 200, detune: 50 },
    death: { volume: 0.8, gapMs: 0, detune: 0 },
    pickup: { volume: 0.6, gapMs: 50, detune: 0 },
    charge: { volume: 0.6, gapMs: 200, detune: 80 },
    spit: { volume: 0.5, gapMs: 100, detune: 120 },
    waveStart: { volume: 0.6, gapMs: 0, detune: 0 },
    waveClear: { volume: 0.7, gapMs: 0, detune: 0 },
    drop: { volume: 0.7, gapMs: 0, detune: 0 },
    suitUp: { volume: 0.8, gapMs: 0, detune: 0 },
    suitDown: { volume: 0.7, gapMs: 0, detune: 0 },
  },

  // --- Virtual joysticks -----------------------------------------------------
  joystick: {
    baseRadius: 70, // outer ring radius (the area you can drag within)
    thumbRadius: 35, // inner draggable knob radius
    deadZone: 0.15, // ignore tiny deflections (0..1 of base radius)
    baseAlpha: 0.35, // translucency so the joystick doesn't hide gameplay
  },
};
