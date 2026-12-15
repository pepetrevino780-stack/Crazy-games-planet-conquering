// Sound effects: a file from assets/audio/sfx when one ships, otherwise a short sound synthesized with WebAudio
// (original, no samples). Every main action has one (SPEC §15.4).
import { assetUrl } from '../assets';
import { ctx, isUnlocked, muted, sfxBus, sfxVolume } from './core';

export type Sfx =
  | 'click'
  | 'coin'
  | 'buy'
  | 'door'
  | 'paper'
  | 'stamp'
  | 'siren'
  | 'phone'
  | 'typewriter'
  | 'thud'
  | 'error'
  | 'drip';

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

/** Band-passed noise burst; the music module uses it for hi-hats on its own bus. */
export function noise(
  dur: number,
  gain: number,
  at = 0,
  filterFreq = 2000,
  bus: GainNode | null = sfxBus,
): void {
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
  // A water drop into a tin bucket: a short rising plink, quiet (the office leak, 0.4.0 §9).
  drip: () => tone(900, 0.07, 'sine', 0.035, 0, 1700),
};

const files = new Map<string, HTMLAudioElement | null>();

export function sfx(name: Sfx): void {
  if (!isUnlocked() || muted() || sfxVolume() <= 0) return;
  const key = `sfx_${name}`;
  if (!files.has(key)) {
    const url = assetUrl(key);
    files.set(key, url ? new Audio(url) : null);
  }
  const file = files.get(key);
  if (file) {
    const a = file.cloneNode(true) as HTMLAudioElement;
    a.volume = sfxVolume() * 0.7;
    void a.play().catch(() => undefined);
  } else SYNTH[name]();
}
