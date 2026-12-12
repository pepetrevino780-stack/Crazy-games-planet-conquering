// Audio core (SPEC §16): one AudioContext with master, music and SFX buses. Everything mutes for ads, the
// platform's mute switch (CrazyGames settings.muteAudio, which wins over the in-game setting), the in-game
// Sound setting, and while the tab is hidden.
import { effect } from '@preact/signals';
import { adPlaying, platformMuted } from '../platform';

let ac: AudioContext | null = null;
let master: GainNode | null = null;
export let musicBus: GainNode | null = null;
export let sfxBus: GainNode | null = null;
let volumes = { music: 0.6, sfx: 0.8 };
let userMuted = false;
let hidden = false;
// No AudioContext exists until the first gesture: creating one earlier only gets it suspended (and warned about).
let unlocked = false;
const onUnlock: (() => void)[] = [];

export function ctx(): AudioContext | null {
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

export const isUnlocked = () => unlocked;
export const sfxVolume = () => volumes.sfx;

export function muted(): boolean {
  return adPlaying.value || platformMuted.value || userMuted || hidden;
}

function applyVolumes(): void {
  if (!ac || !master || !musicBus || !sfxBus) return;
  const t = ac.currentTime;
  master.gain.setTargetAtTime(muted() ? 0 : 1, t, 0.05);
  musicBus.gain.setTargetAtTime(volumes.music * 0.5, t, 0.1);
  sfxBus.gain.setTargetAtTime(volumes.sfx * 0.6, t, 0.02);
}

/** Runs once audio is unlocked (the music player starts a mood asked for before the first gesture). */
export function whenUnlocked(fn: () => void): void {
  onUnlock.push(fn);
}

/** Browsers start audio only after a user gesture: call from a click/tap. */
export function unlockAudio(): void {
  const first = !unlocked;
  unlocked = true;
  const c = ctx();
  if (c && c.state !== 'running') void c.resume().catch(() => undefined);
  if (first) for (const fn of onUnlock) fn();
}

export function setVolumes(music: number, sfx: number): void {
  volumes = { music, sfx };
  applyVolumes();
}

export function setMuted(on: boolean): void {
  userMuted = on;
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
  // iOS suspends (or "interrupts") the AudioContext when the app is backgrounded or a call comes in, and only a
  // real gesture may resume it: retry on every tap and click, not just the first (CrazyGames technical notes).
  const revive = () => {
    if (ac && ac.state !== 'running') void ac.resume().catch(() => undefined);
  };
  document.addEventListener('touchend', revive, { passive: true });
  document.addEventListener('click', revive);
}
