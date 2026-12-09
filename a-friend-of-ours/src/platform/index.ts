// The only module that talks to CrazyGames, ads or storage (CLAUDE.md, SPEC §17–18).
// Everything degrades to a no-op when the SDK is missing, blocked by an ad blocker or disabled.
import { signal } from '@preact/signals';

export type AdKind = 'midgame' | 'rewarded';

interface CgSdk {
  init(): Promise<void>;
  environment: string;
  game: {
    loadingStart(): void;
    loadingStop(): void;
    gameplayStart(): void;
    gameplayStop(): void;
    happytime(): void;
    settings?: { muteAudio?: boolean };
    addSettingsChangeListener?(cb: (s: { muteAudio?: boolean }) => void): void;
  };
  ad: {
    requestAd(type: AdKind, cb: { adStarted(): void; adFinished(): void; adError(e: unknown): void }): void;
  };
  data?: {
    getItem(k: string): string | null;
    setItem(k: string, v: string): void;
    removeItem(k: string): void;
  };
}

declare global {
  interface Window {
    CrazyGames?: { SDK?: CgSdk };
  }
}

// How long to wait for an ad to start before carrying on. Rewarded videos get longer: the player asked for
// one, and giving up early would let a late video play with no reward at the end.
const AD_START_TIMEOUT: Record<AdKind, number> = { midgame: 4000, rewarded: 12000 };
const SDK_SCRIPT_WAIT = 2500;
const SDK_INIT_WAIT = 3000;

let sdk: CgSdk | null = null;
let active = false;
let gameplayOn = false;
// Measured from page load (performance.now), so no midgame ad can play in the first few minutes.
let lastMidgameAt = 0;
let midgameGuardMs = 3 * 60000;

/** True while an ad is on screen: the store pauses the sim, the audio mutes, input is blocked. */
export const adPlaying = signal(false);
/** The platform's own mute switch (CrazyGames settings). */
export const platformMuted = signal(false);
/** Dev builds show a fake ad overlay so ad flows can be tested locally. */
export const fakeAd = signal<AdKind | null>(null);

const ADS = import.meta.env.VITE_ADS;

export async function initPlatform(): Promise<'crazygames' | 'local' | 'none'> {
  if (import.meta.env.VITE_PLATFORM !== 'crazygames') return 'none';
  const tag = document.getElementById('cg-sdk');
  if (!window.CrazyGames?.SDK && tag) {
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(done, SDK_SCRIPT_WAIT);
      tag.addEventListener('load', done, { once: true });
      tag.addEventListener('error', done, { once: true });
    });
  }
  sdk = window.CrazyGames?.SDK ?? null;
  if (!sdk) return 'none';
  try {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('SDK init timed out')), SDK_INIT_WAIT);
    });
    await Promise.race([sdk.init(), late]).finally(() => clearTimeout(timer));
    active = sdk.environment === 'crazygames' || sdk.environment === 'local';
  } catch (e) {
    console.warn('[platform] SDK init failed', e);
    active = false;
  }
  if (active) {
    call((s) => {
      platformMuted.value = !!s.game.settings?.muteAudio;
      s.game.addSettingsChangeListener?.((next) => {
        if (next && 'muteAudio' in next) platformMuted.value = !!next.muteAudio;
      });
    });
  }
  return active ? (sdk.environment as 'crazygames' | 'local') : 'none';
}

function call<T>(fn: (s: CgSdk) => T): T | undefined {
  if (!active || !sdk) return undefined;
  try {
    return fn(sdk);
  } catch (e) {
    console.warn('[platform]', e);
    return undefined;
  }
}

export function setMidgameGuardMinutes(m: number): void {
  midgameGuardMs = m * 60000;
}

export const loadingStart = () => call((s) => s.game.loadingStart());
export const loadingStop = () => call((s) => s.game.loadingStop());
export const happyTime = () => call((s) => s.game.happytime());

export function gameplayStart(): void {
  if (gameplayOn) return;
  gameplayOn = true;
  call((s) => s.game.gameplayStart());
}

export function gameplayStop(): void {
  if (!gameplayOn) return;
  gameplayOn = false;
  call((s) => s.game.gameplayStop());
}

// ---------- storage ----------
export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

const memory = new Map<string, string>();
const memoryKV: KV = {
  getItem: (k) => memory.get(k) ?? null,
  setItem: (k, v) => void memory.set(k, v),
  removeItem: (k) => void memory.delete(k),
};

export function storage(): KV {
  if (active && sdk?.data) return sdk.data;
  try {
    const ls = window.localStorage;
    ls.getItem('afoo.probe');
    return ls;
  } catch {
    return memoryKV;
  }
}

// ---------- ads ----------
export function adsEnabled(): boolean {
  return ADS === 'fake' || (ADS === 'sdk' && active);
}

function fakeRequest(kind: AdKind): Promise<boolean> {
  return new Promise((resolve) => {
    adPlaying.value = true;
    fakeAd.value = kind;
    gameplayStop();
    setTimeout(() => {
      fakeAd.value = null;
      adPlaying.value = false;
      resolve(true);
    }, 3000);
  });
}

function sdkRequest(kind: AdKind): Promise<boolean> {
  return new Promise((resolve) => {
    if (!active || !sdk) return resolve(false);
    let started = false;
    let settled = false;
    const end = (ok: boolean) => {
      if (started) adPlaying.value = false;
      if (!settled) {
        settled = true;
        resolve(ok);
      }
    };
    // If no ad starts promptly (ignored request, cooldown, slow network), carry on.
    setTimeout(() => {
      if (!started && !settled) {
        settled = true;
        resolve(false);
      }
    }, AD_START_TIMEOUT[kind]);
    try {
      sdk.ad.requestAd(kind, {
        adStarted: () => {
          // Even an ad that starts after we stopped waiting pauses and mutes the game while it plays.
          started = true;
          adPlaying.value = true;
          gameplayStop();
        },
        adFinished: () => end(true),
        adError: () => end(false),
      });
    } catch (e) {
      console.warn('[platform] ad request failed', e);
      end(false);
    }
  });
}

/** A midgame ad at a natural break (SPEC §17). Our own 3-minute guard on top of the portal's. */
export async function midgameAd(nowMs: number): Promise<void> {
  if (!adsEnabled() || nowMs - lastMidgameAt < midgameGuardMs) return;
  lastMidgameAt = nowMs;
  await (ADS === 'fake' ? fakeRequest('midgame') : sdkRequest('midgame'));
}

/** Resolves true only when the rewarded video played to the end (adFinished). */
export function rewardedAd(): Promise<boolean> {
  if (!adsEnabled()) return Promise.resolve(false);
  return ADS === 'fake' ? fakeRequest('rewarded') : sdkRequest('rewarded');
}
