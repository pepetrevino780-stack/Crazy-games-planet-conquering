// Strip life (docs/STRIPS.md "Feel"): new copies pop in, people bob, neon flickers. One watcher notices every
// purchase (and story grants) by comparing owned counts; one 4 Hz ticker drives the idle life of visible strips.
// Reduced motion turns all of it off.
import { effect } from '@preact/signals';
import type { GameState } from '../../sim/state';
import { hasGame, S, version } from '../../store';
import { NEON, PEOPLE, POP_MS } from './draw';
import { FLASH, nextNeonDark } from '../flashrate';
import { motionReduced } from '../motion';

/** Racket id → (copy index → pop start, performance.now clock). */
export const pops = new Map<string, Map<number, number>>();

export interface LiveStrip {
  id: string;
  visible: boolean;
  redraw: () => void;
}
const live = new Set<LiveStrip>();

export function reducedMotion(): boolean {
  return motionReduced();
}

/** Copies past this many in one purchase appear without the cascade. */
const POP_CAP = 10;
const POP_STAGGER_MS = 30;

function startPops(id: string, from: number, to: number): void {
  if (reducedMotion()) return;
  const m = pops.get(id) ?? new Map<number, number>();
  const now = performance.now();
  for (let j = 0; j < Math.min(POP_CAP, to - from); j++) m.set(from + j, now + j * POP_STAGGER_MS);
  pops.set(id, m);
  kick();
}

let frame = 0;
/** Redraws strips with running pops every animation frame until the last one lands. */
function kick(): void {
  if (frame) return;
  const step = () => {
    frame = 0;
    let more = false;
    for (const st of live) {
      const m = pops.get(st.id);
      if (!m || m.size === 0) continue;
      st.redraw();
      if (m.size > 0) more = true;
    }
    if (more) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}

export function registerStrip(st: LiveStrip): () => void {
  live.add(st);
  ensureTicker();
  return () => live.delete(st);
}

/** Which neon sprite is dark this tick: rare, and never twice in a row. */
export const flicker = new Map<string, number>();

let ticker: ReturnType<typeof setInterval> | null = null;
function ensureTicker(): void {
  if (ticker) return;
  ticker = setInterval(() => {
    if (reducedMotion() || document.hidden) return;
    for (const st of live) {
      if (!st.visible) continue;
      if (NEON.has(st.id)) {
        const was = flicker.has(st.id);
        if (was) flicker.delete(st.id);
        else if (nextNeonDark(was, Math.random())) flicker.set(st.id, Math.floor(Math.random() * 12));
        if (was || flicker.has(st.id)) st.redraw();
      } else if (PEOPLE.has(st.id)) st.redraw();
    }
  }, FLASH.neonTickMs);
}

let watching = false;
/** Watches owned counts; a new game or a loaded save resets the baseline instead of popping everything. */
export function watchPurchases(): void {
  if (watching) return;
  watching = true;
  let seen: GameState | null = null;
  const last = new Map<string, number>();
  effect(() => {
    void version.value; // subscribe even before a game exists
    if (!hasGame()) return;
    const s = S();
    if (s !== seen) {
      seen = s;
      last.clear();
      for (const [id, b] of Object.entries(s.businesses)) last.set(id, b.owned);
      return;
    }
    for (const [id, b] of Object.entries(s.businesses)) {
      const was = last.get(id) ?? 0;
      if (b.owned > was) startPops(id, was, b.owned);
      if (b.owned !== was) last.set(id, b.owned);
    }
  });
}

export const POP_TOTAL_MS = POP_MS + POP_CAP * POP_STAGGER_MS;
