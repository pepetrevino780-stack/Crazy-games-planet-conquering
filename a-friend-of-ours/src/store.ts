// Owns the one GameState (SPEC §3.2): fixed 100 ms steps from requestAnimationFrame, actions through the
// reducer, sim events fanned out to the UI, the Phaser scenes and audio. UI re-renders via `version`.
import { batch, signal } from '@preact/signals';
import type { GameData, Profile } from './content/types';
import { loadGameData } from './content/load';
import type { SimContext, SimEvent } from './sim/context';
import { makeContext } from './sim/context';
import { createInitialState, type GameState, type NewGameOptions } from './sim/state';
import { reduce, type Action } from './sim/reducer';
import { advance, STEP_MS } from './sim/tick';
import { catchUpAway, type OfflineReport } from './sim/offline';
import { BACKUP_KEY, CORRUPT_KEY, deserialize, SAVE_KEY, serialize } from './sim/save';
import { gameplayStart, gameplayStop, startAdSession, storage } from './platform';
import { defaultLang, lang } from './i18n';

export type Screen = 'boot' | 'title' | 'creator' | 'origin' | 'game';
export type Tab = 'desk' | 'city' | 'crew' | 'hq';

/** Bumped whenever state changed and the UI should re-read it (at most 4×/s from the loop). */
export const version = signal(0);
export const screen = signal<Screen>('boot');
export const tab = signal<Tab>('desk');
/** Anything that should stop the clock: ads, story scenes, the title. */
export const pauseReasons = signal<Set<string>>(new Set());

const PROFILE = (import.meta.env.VITE_PROFILE ?? 'portal12') as Profile;
export const data: GameData = loadGameData(PROFILE);

let s: GameState | null = null;
let ctx: SimContext = makeContext(data);
const listeners = new Set<(e: SimEvent) => void>();
let timeScale = 1;

export function hasGame(): boolean {
  return s !== null;
}

/**
 * The live state. Reading `version` here subscribes whichever component calls S() to sim ticks: with
 * @preact/signals, components only re-render when their props or the signals they read change.
 */
export function S(): GameState {
  void version.value;
  if (!s) throw new Error('no game');
  return s;
}

export function sim(): { s: GameState; ctx: SimContext } {
  return { s: S(), ctx };
}

export function onSimEvent(fn: (e: SimEvent) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function drain(): void {
  if (!ctx.events.length) return;
  const events = ctx.events.splice(0);
  for (const e of events) for (const fn of listeners) fn(e);
}

export function bump(): void {
  version.value++;
}

export function dispatch(a: Action): boolean {
  if (!s) return false;
  const ok = reduce(s, ctx, a);
  batch(() => {
    drain();
    bump();
  });
  return ok;
}

export function setPaused(reason: string, on: boolean): void {
  // peek(): this runs inside effects, so it must not subscribe to what it writes.
  const cur = pauseReasons.peek();
  if (cur.has(reason) === on) return;
  const next = new Set(cur);
  if (on) next.add(reason);
  else next.delete(reason);
  pauseReasons.value = next;
  if (screen.peek() === 'game' && !next.size) gameplayStart();
  else gameplayStop();
}

export function setTimeScale(x: number): void {
  timeScale = x;
}

// ---------- saves (SPEC §18) ----------
export function save(): void {
  if (!s) return;
  s.clock.lastSavedAt = Date.now();
  const kv = storage();
  try {
    const prev = kv.getItem(SAVE_KEY);
    if (prev) kv.setItem(BACKUP_KEY, prev);
    kv.setItem(SAVE_KEY, serialize(s));
  } catch (e) {
    console.warn('[save] failed', e);
  }
}

export function hasSave(): boolean {
  return !!storage().getItem(SAVE_KEY);
}

/** Loads the save (or its backup). Keeps an unreadable blob under afoo.save.corrupt. */
export function loadSave(): GameState | null {
  const kv = storage();
  for (const key of [SAVE_KEY, BACKUP_KEY]) {
    const raw = kv.getItem(key);
    if (!raw) continue;
    try {
      return deserialize(raw);
    } catch (e) {
      console.warn(`[save] ${key} unreadable`, e);
      kv.setItem(CORRUPT_KEY, raw);
    }
  }
  return null;
}

export function wipeSave(): void {
  const kv = storage();
  kv.removeItem(SAVE_KEY);
  kv.removeItem(BACKUP_KEY);
}

// ---------- preferences (settings that also apply on the title screen, before any game exists) ----------
export type Prefs = GameState['settings'];
const PREFS_KEY = 'afoo.prefs';
export const prefs = signal<Prefs>({
  lang: defaultLang(),
  music: 0.6,
  sfx: 0.8,
  reducedMotion: false,
  textScale: 1,
});

/** Saved settings win; a first visit takes its language from the platform's locale (CrazyGames) or the browser. */
export function initPrefs(platformLocale?: string): void {
  if (platformLocale) prefs.value = { ...prefs.value, lang: defaultLang(platformLocale) };
  try {
    const raw = storage().getItem(PREFS_KEY);
    if (raw) prefs.value = { ...prefs.value, ...(JSON.parse(raw) as Partial<Prefs>) };
  } catch {
    /* unreadable prefs: keep the defaults */
  }
  lang.value = prefs.value.lang;
}

export function setPrefs(p: Partial<Prefs>): void {
  prefs.value = { ...prefs.value, ...p };
  lang.value = prefs.value.lang;
  try {
    storage().setItem(PREFS_KEY, JSON.stringify(prefs.value));
  } catch {
    /* storage blocked: prefs last for this session */
  }
  if (s) dispatch({ type: 'settings', settings: p });
}

if (import.meta.env.DEV && typeof window !== 'undefined') {
  // Dev builds only: lets the Playwright smoke test and local probes drive the sim directly.
  (window as unknown as Record<string, unknown>).__afoo = { dispatch, S: () => s };
}

export function adoptState(next: GameState): void {
  s = next;
  ctx = makeContext(data);
  prefs.value = { ...next.settings };
  lang.value = next.settings.lang;
  bump();
}

export function startNewGame(opts: NewGameOptions): void {
  const seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) | 0;
  const next = createInitialState({ ...opts, lang: prefs.value.lang }, data, seed);
  next.settings = { ...prefs.value };
  next.tutorial = { step: 0, done: false };
  adoptState(next);
  save();
}

/** Applies time away; returns the report for the "While you were away" screen. */
export function catchUp(elapsedMs: number): OfflineReport | null {
  if (!s) return null;
  const r = catchUpAway(s, ctx, elapsedMs);
  // Back from time away (the away report): a new session, so no midgame ad in its first minutes (SPEC §17).
  if (r) startAdSession(performance.now());
  drain();
  bump();
  return r;
}

// ---------- the loop ----------
let last = 0;
let acc = 0;
let lastBump = 0;
let raf = 0;

function frame(t: number): void {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(1000, t - (last || t));
  last = t;
  if (!s || screen.value !== 'game' || pauseReasons.value.size) {
    acc = 0;
    return;
  }
  acc += dt * timeScale;
  const steps = Math.min(Math.floor(acc / STEP_MS), timeScale > 1 ? 5000 : 50);
  if (steps > 0) {
    advance(s, ctx, steps * STEP_MS, steps);
    acc -= steps * STEP_MS;
    if (acc > STEP_MS * 50) acc = 0; // fell far behind (slow device): don't spiral
    drain();
  }
  if (t - lastBump >= 250) {
    lastBump = t;
    bump();
  }
}

export function startLoop(): void {
  if (!raf) raf = requestAnimationFrame(frame);
}

let hiddenAt = 0;
let autosave: ReturnType<typeof setInterval> | null = null;
export const awayReport = signal<OfflineReport | null>(null);

export function installLifecycle(): void {
  if (autosave) return;
  autosave = setInterval(() => {
    if (s && screen.value === 'game' && !document.hidden) save();
  }, data.economy.autosaveMs);
  document.addEventListener('visibilitychange', () => {
    // No gameplayStop/Start here: CrazyGames tracks tab switches itself and asks games not to report them.
    if (document.hidden) {
      hiddenAt = Date.now();
      last = 0; // the first frame back must not count the hidden time again (catchUp below covers it)
      save();
    } else if (hiddenAt && s && screen.value === 'game') {
      const r = catchUp(Date.now() - hiddenAt);
      hiddenAt = 0;
      if (r) awayReport.value = r;
    }
  });
  window.addEventListener('pagehide', () => save());
  onSimEvent((e) => {
    if (
      e.type === 'save' ||
      e.type === 'rankUp' ||
      e.type === 'beat' ||
      (e.type === 'purchase' && e.cost >= 10000)
    )
      save();
  });
}
