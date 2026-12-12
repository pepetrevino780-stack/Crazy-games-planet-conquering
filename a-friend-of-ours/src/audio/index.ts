// Audio (SPEC §16): music player with crossfades, sound effects, and the mute rules. See core.ts, music.ts, sfx.ts.
export { setMuted, setVolumes, unlockAudio } from './core';
export { playMoment, shippedTracks, trackFor } from './music';
export { sfx, type Sfx } from './sfx';
