// =============================================================================
// trackSource.js — the ONE place the "bundled default" vs "player upload"
// distinction lives.
//
// Super mode is driven by playback position (see GameScene.update), and for a
// long time there was exactly one track, so GameScene could read CONFIG.music
// directly. Now there are two kinds of track. Rather than teach every consumer
// to branch on which kind it got, both collapse into one descriptor here:
//
//     { id, key, name, superWindows, isDefault }
//
//   id           : 'default' or a stored track id (matches CONFIG.tracks)
//   key          : the Phaser audio-cache key to sound.add()
//   name         : for display in the track list
//   superWindows : [{ start, end }] in seconds — what drives super mode
//   isDefault    : the bundled track is never editable
//
// GameScene therefore never learns which kind of track it is playing, and stays
// a ~6 line diff away from where it started.
// =============================================================================

import { CONFIG } from '../config.js';
// Imported as URLs so Vite bundles + fingerprints them for production builds.
import provantUrl from '../assets/audio/PROVANT_Fatestrange_Fake.mp3';
import inertiaUrl from '../assets/audio/INERTIA_to_be_hero_X.mp3';
import levelUrl from '../assets/audio/LEveL_solo_leveling.mp3';

// Built-in track id (CONFIG.music.builtIn) -> bundled audio URL.
export const BUILT_IN_AUDIO = {
  default: provantUrl,
  'builtin-inertia': inertiaUrl,
  'builtin-level': levelUrl,
};

// Audio-cache key for a stored track. Namespaced so it can never collide with
// a built-in track's key or a generated texture key.
export function audioKeyFor(id) {
  return `track:${id}`;
}

// A bundled track (CONFIG.music.builtIn), or null if `id` isn't one. Built-ins
// carry isDefault: true — their windows are hardcoded, so never editable.
export function builtInTrackDescriptor(id) {
  const t = CONFIG.music.builtIn.find((b) => b.id === id);
  return t
    ? { id: t.id, key: t.key, name: t.name, superWindows: t.superWindows, isDefault: true }
    : null;
}

// The fallback track when nothing is selected.
export function defaultTrackDescriptor() {
  return builtInTrackDescriptor(CONFIG.tracks.defaultId);
}

// A track the player uploaded, as stored by TrackStore.
export function customTrackDescriptor(record) {
  return {
    id: record.id,
    key: audioKeyFor(record.id),
    name: record.name,
    superWindows: record.windows ?? [],
    isDefault: false,
  };
}

// Every key we have decoded into the audio cache this session, other than the
// default track (BootScene preloads that one and it stays). A decoded
// AudioBuffer for a 4-minute song is tens of MB uncompressed, so a library of
// them must not accumulate — see releaseTrackAudio().
const releasableKeys = new Set();

// Drop decoded audio for every releasable track EXCEPT `keepKey`. Called just
// before loading a different track, which is the only moment at which nothing
// is playing the old one.
export function releaseTrackAudio(scene, keepKey = null) {
  for (const key of [...releasableKeys]) {
    if (key === keepKey) continue;
    scene.sound.removeByKey(key); // kill Sound instances first...
    scene.cache.audio.remove(key); // ...then free the decoded buffer
    releasableKeys.delete(key);
  }
}

// Make `record`'s audio playable and hand back its descriptor.
//
// Pass `null` (the default track), `{ id }` of a built-in, or a stored record.
// Only the default track is preloaded (BootScene); the other built-ins load
// from their bundled URL on first use, and custom tracks from a blob URL.
//
// Both go through this.load.audio, NOT sound.decodeAudio() — the latter only
// exists on WebAudioSoundManager and would throw under Phaser's HTML5 audio
// fallback. "Fetching" a blob URL is a local memory read, so it's fast.
export function ensureTrackAudio(scene, record) {
  const builtIn = record ? builtInTrackDescriptor(record.id) : defaultTrackDescriptor();
  const descriptor = builtIn ?? customTrackDescriptor(record);
  const { key } = descriptor;

  releaseTrackAudio(scene, key);
  if (scene.cache.audio.exists(key)) return Promise.resolve(descriptor);

  return new Promise((resolve, reject) => {
    const blobUrl = builtIn ? null : URL.createObjectURL(record.blob);

    // Revoke on either outcome — a leaked blob URL pins the whole file in
    // memory for the lifetime of the document.
    const cleanup = () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      scene.load.off('loaderror', onError);
    };

    const onError = (file) => {
      if (file?.key !== key) return;
      cleanup();
      reject(new Error(`Could not decode "${descriptor.name}".`));
    };

    scene.load.once(`filecomplete-audio-${key}`, () => {
      cleanup();
      if (descriptor.id !== CONFIG.tracks.defaultId) releasableKeys.add(key);
      resolve(descriptor);
    });
    scene.load.on('loaderror', onError);

    scene.load.audio(key, blobUrl ?? BUILT_IN_AUDIO[descriptor.id]);
    scene.load.start();
  });
}
