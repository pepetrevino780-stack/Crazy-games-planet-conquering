// The music player (SPEC §16, docs/MUSIC.md): the game names a moment ("office", "war", "visit:story"…), the
// `moments` table in data/audio.json picks the track, `fallbacks` stand in for tracks this build does not ship,
// and tracks crossfade. Files stream lazily (an <audio> element per track, loaded when first played) and play
// through WebAudio gain nodes, so mute and fades also work on iOS, where <audio>.volume is read-only.
// With no music files at all (a fresh clone), a small generative lounge score plays instead.
import audioData from '../../data/audio.json';
import type { AudioData } from '../content/types';
import { assetUrl } from '../assets';
import { ctx, musicBus, whenUnlocked } from './core';
import { noise } from './sfx';

const AUDIO = audioData as unknown as AudioData;

interface Slot {
  el: HTMLAudioElement;
  gain: GainNode;
}
const slots = new Map<string, Slot>();
let currentMoment: string | null = null;
let currentTrack: string | null = null;
let genTimer: ReturnType<typeof setInterval> | null = null;
let genFeel: string | null = null;

/** The track a moment plays in this build: the moments table, then fallbacks until a shipped file is found. */
export function trackFor(
  moment: string,
  has: (key: string) => boolean = (k) => !!assetUrl(k),
): string | null {
  let key: string | undefined = AUDIO.moments[moment] ?? (moment.startsWith('music_') ? moment : undefined);
  for (let hops = 0; key && hops < 6; hops++) {
    if (has(key)) return key;
    key = AUDIO.fallbacks[key];
  }
  return null;
}

function slotFor(track: string): Slot | null {
  const cached = slots.get(track);
  if (cached) return cached;
  const c = ctx();
  const url = assetUrl(track);
  if (!c || !musicBus || !url) return null;
  const el = new Audio(url);
  el.loop = true;
  el.preload = 'auto';
  const gain = c.createGain();
  gain.gain.value = 0;
  c.createMediaElementSource(el).connect(gain).connect(musicBus);
  const slot = { el, gain };
  slots.set(track, slot);
  return slot;
}

function fadeTo(slot: Slot, to: number, ms: number): void {
  const c = ctx();
  if (!c) return;
  const t = c.currentTime;
  slot.gain.gain.cancelScheduledValues(t);
  slot.gain.gain.setValueAtTime(slot.gain.gain.value, t);
  slot.gain.gain.linearRampToValueAtTime(to, t + ms / 1000);
}

// With no file for a moment, the generative score plays the feel of the track it would have used.
const feelFor = (moment: string) => trackFor(moment, (k) => k in FEELS) ?? 'music_office';

function switchTo(track: string | null): void {
  const gen = track ? null : feelFor(currentMoment ?? 'office');
  if (track ? track === currentTrack : gen === genFeel) return;
  const fade = AUDIO.crossfadeMs;
  const old = currentTrack ? slots.get(currentTrack) : undefined;
  if (old) {
    fadeTo(old, 0, fade);
    const el = old.el;
    setTimeout(() => {
      if (slots.get(currentTrack ?? '') !== old) el.pause();
    }, fade + 50);
  }
  stopGenerative();
  currentTrack = track;
  const next = track ? slotFor(track) : null;
  if (next) {
    void next.el.play().catch(() => undefined);
    fadeTo(next, 1, fade);
  } else if (gen) startGenerative(gen);
}

/** Switches the score to a moment; does nothing when that moment's track is already playing. */
export function playMoment(moment: string): void {
  if (moment === currentMoment) return;
  currentMoment = moment;
  if (!ctx()) return; // remembered; starts once audio unlocks
  switchTo(trackFor(moment));
}

whenUnlocked(() => {
  if (currentMoment) switchTo(trackFor(currentMoment));
});

// ---------- generative fallback ----------
// A walking bass and soft electric-piano chords in a 70s crime-lounge minor key, one feel per track's mood.
type Feel = { root: number; chords: number[][]; tempo: number; bass: number };
const FEELS: Record<string, Feel> = {
  music_title: {
    root: 45,
    chords: [
      [0, 3, 7, 10],
      [5, 8, 12, 15],
      [-2, 2, 5, 9],
      [3, 7, 10, 14],
    ],
    tempo: 84,
    bass: 0.9,
  },
  music_office: {
    root: 45,
    chords: [
      [0, 3, 7, 10],
      [5, 8, 12, 15],
      [7, 10, 14, 17],
      [0, 3, 7, 10],
    ],
    tempo: 92,
    bass: 1,
  },
  music_city: {
    root: 47,
    chords: [
      [0, 4, 7, 10],
      [5, 9, 12, 15],
      [0, 4, 7, 10],
      [7, 11, 14, 17],
    ],
    tempo: 104,
    bass: 1,
  },
  music_war: {
    root: 43,
    chords: [
      [0, 3, 6, 10],
      [1, 4, 8, 11],
      [0, 3, 6, 10],
      [-1, 3, 6, 9],
    ],
    tempo: 120,
    bass: 1.2,
  },
  music_sad: {
    root: 43,
    chords: [
      [0, 3, 7, 10],
      [-4, 0, 3, 7],
      [-2, 2, 5, 9],
      [0, 3, 7, 10],
    ],
    tempo: 70,
    bass: 0.7,
  },
  music_club: {
    root: 48,
    chords: [
      [0, 4, 7, 11],
      [2, 5, 9, 12],
      [0, 4, 7, 11],
      [5, 9, 12, 16],
    ],
    tempo: 116,
    bass: 1.1,
  },
  music_sitdown: {
    root: 41,
    chords: [
      [0, 3, 7, 10],
      [0, 3, 7, 10],
      [-2, 2, 5, 9],
      [-4, 0, 3, 7],
    ],
    tempo: 76,
    bass: 0.8,
  },
};

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

function note(freq: number, at: number, dur: number, type: OscillatorType, gain: number): void {
  const c = ctx();
  if (!c || !musicBus) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(musicBus);
  o.start(at);
  o.stop(at + dur + 0.05);
}

function startGenerative(feel: string): void {
  const c = ctx();
  if (!c) return;
  genFeel = feel;
  const sc = FEELS[feel] ?? FEELS.music_office;
  const beat = 60 / sc.tempo;
  let bar = 0;
  let next = c.currentTime + 0.1;
  const scheduleBar = () => {
    const chord = sc.chords[bar % sc.chords.length];
    for (let b = 0; b < 4; b++) {
      const at = next + b * beat;
      // Walking bass: chord tones with a chromatic approach on beat 4.
      const step = b === 3 ? sc.chords[(bar + 1) % sc.chords.length][0] - 1 : chord[b % 3];
      note(midi(sc.root - 12 + step), at, beat * 0.9, 'triangle', 0.22 * sc.bass);
      noise(0.04, b % 2 ? 0.05 : 0.025, at - c.currentTime + beat * 0.5, 6000, musicBus);
    }
    // Soft chord stabs on 1 and the "and" of 2.
    for (const off of [0, 1.5]) {
      for (const iv of chord) note(midi(sc.root + 12 + iv), next + off * beat, beat * 1.2, 'sine', 0.035);
    }
    next += 4 * beat;
    bar++;
  };
  scheduleBar();
  genTimer = setInterval(() => {
    while (next < c.currentTime + 1.5) scheduleBar();
  }, 400);
}

function stopGenerative(): void {
  if (genTimer) clearInterval(genTimer);
  genTimer = null;
  genFeel = null;
}

/** Credit lines for the tracks this build ships (CC BY 4.0 requires them in the game). */
export const shippedTracks = () =>
  AUDIO.music.filter((m) => !!assetUrl(m.key)).map((m) => ({ title: m.title, artist: m.artist }));
