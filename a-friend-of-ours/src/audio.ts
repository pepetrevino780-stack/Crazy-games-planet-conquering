// Audio (SPEC §16): music tracks from data/audio.json when their files exist (tools/fetch_music.py),
// otherwise a small generative lounge score; SFX synthesized with WebAudio when no file is present.
// Mutes for ads and for the platform's own mute switch.
import { effect } from '@preact/signals';
import audioData from '../data/audio.json';
import { assetUrl } from './assets';
import { adPlaying, platformMuted } from './platform';

type Mood = 'title' | 'office' | 'city' | 'tension' | 'sad' | 'club' | 'story';

let ac: AudioContext | null = null;
let master: GainNode | null = null;
let musicBus: GainNode | null = null;
let sfxBus: GainNode | null = null;
let volumes = { music: 0.6, sfx: 0.8 };
let mood: Mood | null = null;
let el: HTMLAudioElement | null = null;
let genTimer: ReturnType<typeof setInterval> | null = null;
let hidden = false;
// No AudioContext exists until the first gesture: creating one earlier only gets it suspended (and warned about).
let unlocked = false;

function ctx(): AudioContext | null {
  if (ac) return ac;
  if (!unlocked) return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ac = new Ctor();
  master = ac.createGain();
  master.connect(ac.destination);
  musicBus = ac.createGain();
  sfxBus = ac.createGain();
  musicBus.connect(master);
  sfxBus.connect(master);
  applyVolumes();
  return ac;
}

function muted(): boolean {
  return adPlaying.value || platformMuted.value || hidden;
}

function applyVolumes(): void {
  if (!ac || !master || !musicBus || !sfxBus) return;
  const t = ac.currentTime;
  master.gain.setTargetAtTime(muted() ? 0 : 1, t, 0.05);
  musicBus.gain.setTargetAtTime(volumes.music * 0.5, t, 0.1);
  sfxBus.gain.setTargetAtTime(volumes.sfx * 0.6, t, 0.02);
  if (el) el.volume = muted() ? 0 : volumes.music * 0.7;
}

/** Browsers start audio only after a user gesture: call from the first click/tap. */
export function unlockAudio(): void {
  const first = !unlocked;
  unlocked = true;
  const c = ctx();
  if (c && c.state === 'suspended') void c.resume();
  // A mood asked for before the gesture (the title screen) starts now.
  if (first && mood) {
    const m = mood;
    mood = null;
    playMood(m);
  }
}

export function setVolumes(music: number, sfx: number): void {
  volumes = { music, sfx };
  applyVolumes();
}

effect(() => {
  void adPlaying.value;
  void platformMuted.value;
  applyVolumes();
});

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    hidden = document.hidden;
    applyVolumes();
  });
}

// ---------- SFX ----------
type Sfx =
  'click' | 'coin' | 'buy' | 'door' | 'paper' | 'stamp' | 'siren' | 'phone' | 'typewriter' | 'thud' | 'error';

function tone(freq: number, dur: number, type: OscillatorType, gain: number, at = 0, slideTo?: number): void {
  const c = ctx();
  if (!c || !sfxBus) return;
  const t = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(sfxBus);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, gain: number, at = 0, filterFreq = 2000, bus: GainNode | null = sfxBus): void {
  const c = ctx();
  if (!c || !bus) return;
  const t = c.currentTime + at;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = filterFreq;
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(bus);
  src.start(t);
}

const SYNTH: Record<Sfx, () => void> = {
  click: () => tone(900, 0.05, 'square', 0.08),
  coin: () => {
    tone(1318, 0.06, 'square', 0.06);
    tone(1760, 0.12, 'square', 0.05, 0.05);
  },
  buy: () => {
    tone(523, 0.08, 'triangle', 0.2);
    tone(659, 0.08, 'triangle', 0.2, 0.07);
    tone(784, 0.16, 'triangle', 0.2, 0.14);
  },
  door: () => {
    noise(0.25, 0.5, 0, 400);
    tone(110, 0.2, 'sine', 0.3, 0.2);
  },
  paper: () => noise(0.18, 0.4, 0, 3500),
  stamp: () => {
    tone(80, 0.25, 'sine', 0.6, 0, 40);
    noise(0.08, 0.6, 0, 900);
  },
  siren: () => {
    for (let i = 0; i < 3; i++) tone(620, 0.45, 'sawtooth', 0.06, i * 0.5, 940);
  },
  phone: () => {
    for (let i = 0; i < 6; i++) tone(i % 2 ? 1180 : 980, 0.05, 'square', 0.05, i * 0.06);
  },
  typewriter: () => {
    for (let i = 0; i < 5; i++) noise(0.03, 0.5, i * 0.07, 2500);
  },
  thud: () => {
    tone(70, 0.3, 'sine', 0.7, 0, 35);
    noise(0.1, 0.4, 0, 300);
  },
  error: () => tone(160, 0.15, 'square', 0.1),
};

const sfxFiles = new Map<string, HTMLAudioElement | null>();

export function sfx(name: Sfx): void {
  if (!unlocked || muted() || volumes.sfx <= 0) return;
  const key = `sfx_${name}`;
  if (!sfxFiles.has(key)) {
    const url = assetUrl(key);
    sfxFiles.set(key, url ? new Audio(url) : null);
  }
  const file = sfxFiles.get(key);
  if (file) {
    const a = file.cloneNode(true) as HTMLAudioElement;
    a.volume = volumes.sfx * 0.7;
    void a.play().catch(() => undefined);
  } else SYNTH[name]();
}

// ---------- music ----------
const MOOD_TRACK: Record<Mood, string> = {
  title: 'music_title',
  office: 'music_office',
  city: 'music_city',
  tension: 'music_war',
  sad: 'music_sad',
  club: 'music_club',
  story: 'music_sitdown',
};

// Generative fallback: a walking bass and soft electric-piano chords in a 70s crime-lounge minor key.
const SCALES: Record<Mood, { root: number; chords: number[][]; tempo: number; bass: number }> = {
  title: {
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
  office: {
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
  city: {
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
  tension: {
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
  sad: {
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
  club: {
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
  story: {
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
  if (!ac || !musicBus) return;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(musicBus);
  o.start(at);
  o.stop(at + dur + 0.05);
}

function startGenerative(m: Mood): void {
  const c = ctx();
  if (!c) return;
  const sc = SCALES[m];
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
    if (!ac) return;
    while (next < ac.currentTime + 1.5) scheduleBar();
  }, 400);
}

function stopMusic(): void {
  if (genTimer) clearInterval(genTimer);
  genTimer = null;
  if (el) {
    el.pause();
    el = null;
  }
}

/** Switches the score to a mood; does nothing when it is already playing. */
export function playMood(m: Mood): void {
  if (mood === m) return;
  mood = m;
  stopMusic();
  if (!ctx()) return; // remembered; unlockAudio() starts it
  const url = assetUrl(MOOD_TRACK[m]);
  if (url) {
    el = new Audio(url);
    el.loop = true;
    applyVolumes();
    void el.play().catch(() => undefined);
  } else startGenerative(m);
}

export const musicCredits = audioData.music
  .filter((m) => m.launch)
  .map((m) => ({ title: m.title, artist: m.artist }));
export type { Mood, Sfx };
