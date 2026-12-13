// The only module that talks to CrazyGames, ads or storage (CLAUDE.md, SPEC §17–18).
// Checked against the CrazyGames HTML5 SDK v3 docs (docs.crazygames.com: sdk/intro, game, video-ads, data, user;
// requirements/ads, technical, gameplay) in December 2026. Everything degrades to a no-op when the SDK is missing,
// blocked by an ad blocker or disabled (any domain that is not CrazyGames or localhost).
import { computed, signal } from '@preact/signals';
import { safeKV, type KV } from './storage';
import { midgameAllowed, type AdGuard, type AdGuardRules } from './adguard';

export type AdKind = 'midgame' | 'rewarded';
export type { KV } from './storage';

interface CgSettings {
  muteAudio?: boolean;
}
interface CgAdError {
  code?: string;
  message?: string;
}
interface CgSdk {
  init(): Promise<void>;
  environment: string;
  game: {
    loadingStart(): void;
    loadingStop(): void;
    gameplayStart(): void;
    gameplayStop(): void;
    happytime(): void;
    settings?: CgSettings;
    addSettingsChangeListener?(cb: (s: CgSettings) => void): void;
    reportGameCompletedPercentage?(pct: number): void;
    setGameContext?(ctx: Record<string, string | number>): void;
  };
  ad: {
    requestAd(
      type: AdKind,
      cb: { adStarted(): void; adFinished(): void; adError(e: CgAdError | undefined): void },
    ): void;
    hasAdblock?(): Promise<boolean>;
  };
  user?: {
    systemInfo?: { locale?: string; device?: { type?: string } };
    /** A property, not a method (sdk/user: "Check availability"). */
    isUserAccountAvailable?: boolean;
    /** Resolves null when the player is not logged in to CrazyGames (sdk/user: "Get current user"). */
    getUser?(): Promise<{ username?: string } | null>;
  };
  data?: KV;
}

declare global {
  interface Window {
    CrazyGames?: { SDK?: CgSdk };
  }
}

// On domains that are not CrazyGames, init() resolves after about 7 s with environment "disabled"; on CrazyGames
// it also preloads the player's saved data. 15 s covers both; past that the game carries on without the SDK.
const SDK_SCRIPT_WAIT = 2500;
const SDK_INIT_WAIT = 15000;
// The SDK always answers a request with adStarted, adFinished or adError. These only unfreeze the game if a
// callback is ever lost: the UI stays blocked while the request is out, as the ad requirements ask.
const AD_REQUEST_SAFETY_MS = 20000;
const AD_PLAY_SAFETY_MS = 120000;
// A first visit asks CrazyGames for the player's username; past this it starts with a period name instead.
const USER_WAIT_MS = 1500;

let sdk: CgSdk | null = null;
let active = false;
let gameplayOn = false;
// performance.now() ms: the page load starts the first session, a return from time away starts a new one.
const adGuard: AdGuard = { sessionStartMs: 0, lastMidgameMs: null };
const adRules: AdGuardRules = { sessionMs: 5 * 60000, betweenMs: 3 * 60000 };

/** True while an ad is on screen: the store pauses the sim, the audio mutes, input is blocked. */
export const adPlaying = signal(false);
/** True from an ad request until it starts or fails: input is blocked and the sim paused, audio keeps playing. */
export const adPending = signal(false);
/** The platform's own mute switch (CrazyGames settings). It wins over the in-game sound settings. */
export const platformMuted = signal(false);
/** Dev builds show a fake ad overlay so ad flows can be tested locally. */
export const fakeAd = signal<AdKind | null>(null);
/** Set when an ad blocker is detected or the portal says ads are off (Basic Launch): video buttons hide. */
const adsUnavailable = signal(false);

const sdkActive = signal(false);
const ADS = import.meta.env.VITE_ADS;
const adsReady = computed(
  () => ADS === 'fake' || (ADS === 'sdk' && sdkActive.value && !adsUnavailable.value),
);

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
    // "disabled" (any other domain): every SDK call would throw, so the game runs as if there were no SDK.
    active = sdk.environment === 'crazygames' || sdk.environment === 'local';
  } catch (e) {
    console.warn('[platform] SDK init failed', e);
    active = false;
  }
  sdkActive.value = active;
  if (active) {
    call((s) => {
      platformMuted.value = !!s.game.settings?.muteAudio;
      s.game.addSettingsChangeListener?.((next) => {
        if (next && 'muteAudio' in next) platformMuted.value = !!next.muteAudio;
      });
    });
    void call((s) => s.ad.hasAdblock?.())
      ?.then((blocked) => {
        if (blocked) adsUnavailable.value = true;
      })
      .catch(() => undefined);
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

/** economy.json → midgameGuardMinutes (between ads) and midgameSessionGuardMinutes (start of a session). */
export function setMidgameGuardMinutes(betweenMin: number, sessionMin: number): void {
  adRules.betweenMs = betweenMin * 60000;
  adRules.sessionMs = sessionMin * 60000;
}

/** The player is back from time away: a new session, so no midgame ad for its first minutes (SPEC §17). */
export function startAdSession(nowMs: number): void {
  adGuard.sessionStartMs = nowMs;
}

export const loadingStart = () => call((s) => s.game.loadingStart());
export const loadingStop = () => call((s) => s.game.loadingStop());
/** Sparingly: rank-ups and the chapter end (the docs: "the celebration should remain a special moment"). */
export const happyTime = () => call((s) => s.game.happytime());
/** Story progress, 0–100; 100 only at a real completion point (the end of the last chapter shipped). */
export const reportProgress = (pct: number) =>
  call((s) => s.game.reportGameCompletedPercentage?.(Math.max(0, Math.min(100, Math.round(pct)))));
/** Attached to player feedback on CrazyGames, so a report says where in the story the player was. */
export const setGameContext = (ctx: Record<string, string | number>) =>
  call((s) => s.game.setGameContext?.(ctx));
/**
 * The CrazyGames username of a logged-in player, for the name of a first-visit character (requirements/
 * account-integration: "Use CrazyGames profile"; guests play as guests). Null for guests, on other portals, if
 * accounts are unavailable, or if the answer takes longer than USER_WAIT_MS: the game never waits on it for long.
 */
export async function platformUsername(): Promise<string | null> {
  const pending = call((s) => (s.user?.isUserAccountAvailable ? s.user.getUser?.() : undefined));
  if (!pending) return null;
  try {
    const timeout = new Promise<null>((r) => setTimeout(() => r(null), USER_WAIT_MS));
    const user = await Promise.race([pending, timeout]);
    return typeof user?.username === 'string' ? user.username : null;
  } catch (e) {
    console.warn('[platform]', e);
    return null;
  }
}

/** The player's locale from CrazyGames (the docs ask games to follow it, falling back to English). */
export const platformLocale = (): string | undefined => call((s) => s.user?.systemInfo?.locale);

// Gameplay start/stop mark real game breaks (menus, pauses, story panels, ads). Tab switches are left to
// CrazyGames: the docs say not to send these events when the player leaves the game area.
// The SDK throttles calls less than a second apart (it logs "gameplayStart() call throttled"), and a new game
// opens and closes a few panels in that time, so the state is sent at most once a second, and only if it changed.
const GAMEPLAY_MIN_GAP_MS = 1000;
let gameplayWanted = false;
let gameplaySentAt = -Infinity;
let gameplayTimer: ReturnType<typeof setTimeout> | null = null;

function flushGameplay(): void {
  gameplayTimer = null;
  if (gameplayWanted === gameplayOn) return;
  const wait = gameplaySentAt + GAMEPLAY_MIN_GAP_MS - performance.now();
  if (wait > 0) {
    gameplayTimer = setTimeout(flushGameplay, wait);
    return;
  }
  gameplayOn = gameplayWanted;
  gameplaySentAt = performance.now();
  call((s) => (gameplayOn ? s.game.gameplayStart() : s.game.gameplayStop()));
}

function wantGameplay(on: boolean): void {
  gameplayWanted = on;
  if (!gameplayTimer) flushGameplay();
}

export const gameplayStart = () => wantGameplay(true);
export const gameplayStop = () => wantGameplay(false);

// ---------- storage ----------
/** On CrazyGames all progress goes through the data module (guests and logged-in players alike). */
export function storage(): KV {
  return safeKV(active ? sdk?.data : undefined);
}

// ---------- ads ----------
/** Whether video buttons may show. Reactive: reading it in a component re-renders when ads become unavailable. */
export function adsEnabled(): boolean {
  return adsReady.value;
}

function fakeRequest(kind: AdKind): Promise<boolean> {
  return new Promise((resolve) => {
    adPlaying.value = true;
    fakeAd.value = kind;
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
    let safety: ReturnType<typeof setTimeout>;
    const end = (ok: boolean) => {
      clearTimeout(safety);
      adPending.value = false;
      adPlaying.value = false;
      if (!settled) {
        settled = true;
        resolve(ok);
      }
    };
    adPending.value = true;
    safety = setTimeout(() => end(false), AD_REQUEST_SAFETY_MS);
    try {
      sdk.ad.requestAd(kind, {
        adStarted: () => {
          // Mute and pause only once the video really plays (not on request), per the ad requirements.
          started = true;
          adPending.value = false;
          adPlaying.value = true;
          clearTimeout(safety);
          safety = setTimeout(() => end(false), AD_PLAY_SAFETY_MS);
        },
        // A reward is granted only here: never on adError, never after the safety timer gave up.
        adFinished: () => end(started || kind === 'midgame'),
        adError: (e) => {
          // adsDisabled: Basic Launch, kids mode or offline; adblock: a blocker. Hide video buttons for the session.
          if (e?.code === 'adsDisabled' || e?.code === 'adblock') adsUnavailable.value = true;
          end(false);
        },
      });
    } catch (e) {
      console.warn('[platform] ad request failed', e);
      end(false);
    }
  });
}

/** A midgame ad at a natural break (SPEC §17), only when the guard allows it (adguard.ts). */
export async function midgameAd(nowMs: number): Promise<void> {
  if (!adsEnabled() || !midgameAllowed(adGuard, nowMs, adRules)) return;
  adGuard.lastMidgameMs = nowMs;
  await (ADS === 'fake' ? fakeRequest('midgame') : sdkRequest('midgame'));
}

/** Resolves true only when the rewarded video played to the end (adFinished). */
export function rewardedAd(): Promise<boolean> {
  if (!adsEnabled()) return Promise.resolve(false);
  return ADS === 'fake' ? fakeRequest('rewarded') : sdkRequest('rewarded');
}
