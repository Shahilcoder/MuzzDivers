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
    // Spawn position comes from the 'P' in the level map.
  },

  // --- Bullets ---------------------------------------------------------------
  bullet: {
    size: 12,
    speed: 1200, // travel speed (px/s)
    fireRateMs: 540, // minimum gap between shots (cooldown)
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

      // Tint pulse — player color breathes between these two cyans.
      tintFrom: 0x22d3ee, // base cyan (matches the player texture)
      tintTo: 0x67e8f9, // brighter cyan at the pulse peak

      // Camera shake fired on each shot while super is active.
      shakeMs: 60,
      shakeIntensity: 0.004,

      accent: 0x38bdf8, // aura + trail tint color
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

  // --- Enemies ---------------------------------------------------------------
  enemy: {
    size: 44,
    speed: 110, // walk speed toward the player (px/s)
    poolSize: 20,
    health: 1, // hits to kill
    spawnIntervalMs: 1200, // time between spawns (alternating L / R spawn points)
    jumpVelocity: -700, // hop up steps and leap pits
    leapSpeed: 300, // horizontal speed while airborne from a hop (clears a 3-tile pit)
  },

  // --- Level (the map itself is src/levels/level1.js) -----------------------
  level: {
    tileSize: 64, // one map tile is this wide & tall
  },

  // --- Supply pickups (placed with 'g' in the level map) --------------------
  pickups: {
    points: 25, // score per pickup
    respawnMs: 20000, // a collected pickup comes back after this long
  },

  // --- Scoring ---------------------------------------------------------------
  scoring: {
    pointsPerSecond: 1, // score = seconds * this + kills * killPoints + pickup points
    killPoints: 10,
    bestScoreKey: 'muzzdivers.bestScore', // localStorage key
  },

  // --- Virtual joysticks -----------------------------------------------------
  joystick: {
    baseRadius: 70, // outer ring radius (the area you can drag within)
    thumbRadius: 35, // inner draggable knob radius
    deadZone: 0.15, // ignore tiny deflections (0..1 of base radius)
    baseAlpha: 0.35, // translucency so the joystick doesn't hide gameplay
  },
};
