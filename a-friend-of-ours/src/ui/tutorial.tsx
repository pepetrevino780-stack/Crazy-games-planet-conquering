// The spotlight tutorial (SPEC §13.6): seven steps right after the intro. The screen dims, the real element gets a
// gold ring, and a short text box (never on top of the ring) explains it with Next and Skip. Steps with an action
// move on when the player does it. Progress lives in the save, so a reload or a rotation keeps the step.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { quoteBuy } from '../sim/economy';
import type { GameState } from '../sim/state';
import { money, t } from '../i18n';
import { data, dispatch, hasGame, S, save, tab } from '../store';
import { layout } from './layout';
import { modals, sceneView, story } from './uistate';
import { POP_MS } from './strips/draw';

export type Place = 'below' | 'above' | 'right' | 'left';
interface Base {
  clicks: number;
  protection: number;
  answered: number;
}
interface StepDef {
  id: 'goal' | 'hustle' | 'buy' | 'money' | 'heat' | 'visit' | 'tabs';
  target: () => string;
  /** Where the text box may go, best first; it never covers the ring. */
  order: Place[];
  /** The step's action, counted from when the step began. Steps without one only take Next. */
  done?: (s: GameState, b: Base) => boolean;
  /** Pause after the action so its result can be seen (the new storefront popping in). */
  hold?: number;
}

const HUSTLES = 5;

function protectionCost(s: GameState): number {
  return quoteBuy(s, data, 'protection', 1).cost;
}

const STEPS: StepDef[] = [
  { id: 'goal', target: () => 'goals-chip', order: ['below', 'right', 'above', 'left'] },
  {
    id: 'hustle',
    target: () => 'stage-office',
    order: ['right', 'below', 'left', 'above'],
    done: (s, b) => s.stats.clicks - b.clicks >= HUSTLES && s.cash >= protectionCost(s),
    hold: 250,
  },
  {
    id: 'buy',
    target: () => 'biz-protection',
    order: ['below', 'above', 'left', 'right'],
    done: (s, b) => (s.businesses.protection?.owned ?? 0) > b.protection,
    // The first storefront pops in, then stays in view for 1.5 s before the next step dims the screen.
    hold: POP_MS + 1500,
  },
  // Beside the cash panel (over the office in landscape, above it in portrait), never over the new street.
  { id: 'money', target: () => 'cash', order: ['left', 'above', 'right', 'below'] },
  { id: 'heat', target: () => 'heat-group', order: ['below', 'above'] },
  {
    id: 'visit',
    target: () => (document.getElementById('visit') ? 'visit' : 'stage-office'),
    order: ['right', 'above', 'left', 'below'],
    // Answered and closed (the result's Continue pressed), so the next step never sits on top of it.
    done: (s, b) =>
      s.stats.visitsAnswered > b.answered && (!s.visits.current || s.visits.current.stage === 'waiting'),
    hold: 200,
  },
  { id: 'tabs', target: () => 'tabbar', order: ['above', 'below'] },
];
export const TUTORIAL_STEPS = STEPS.length;
const VISIT_STEP = STEPS.findIndex((x) => x.id === 'visit');

export function tutorialActive(): boolean {
  if (!hasGame()) return false;
  const tut = S().tutorial;
  return !!tut && !tut.done;
}

/** The first visitor waits off-screen until the tutorial reaches the Visitors step. */
export function visitHeld(): boolean {
  return tutorialActive() && (S().tutorial?.step ?? 0) < VISIT_STEP;
}

export function replayTutorial(): void {
  tab.value = 'desk';
  sceneView.value = 'office';
  dispatch({ type: 'tutorial', step: 0 });
}

function go(step: number): void {
  if (step >= STEPS.length) {
    dispatch({ type: 'tutorial', step: STEPS.length, done: true });
    // Saved at once: a skipped or finished tutorial must never come back, even after a crash.
    save();
  } else dispatch({ type: 'tutorial', step });
}

/** The part of `el` actually on screen: clipped by every scrolling ancestor (a tall visit in the short layout
 *  scrolls inside the right column, and the ring must not spill over the tab bar). */
export function visibleRect(
  el: HTMLElement,
): { left: number; top: number; right: number; bottom: number } | null {
  const b = el.getBoundingClientRect();
  if (b.width <= 0 || b.height <= 0) return null;
  let { left, top, right, bottom } = b;
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if (oy !== 'auto' && oy !== 'scroll' && oy !== 'hidden') continue;
    const c = p.getBoundingClientRect();
    left = Math.max(left, c.left);
    top = Math.max(top, c.top);
    right = Math.min(right, c.right);
    bottom = Math.min(bottom, c.bottom);
  }
  return right - left > 0 && bottom - top > 0 ? { left, top, right, bottom } : null;
}

interface Box {
  left: number;
  top: number;
}

/** Puts the text box beside the ring: the first side in `order` where it fits, else the roomiest edge. */
export function placeBox(r: DOMRect | null, w: number, h: number, order: Place[]): Box {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const m = 12;
  const clampX = (x: number) => Math.max(8, Math.min(vw - w - 8, x));
  const clampY = (y: number) => Math.max(8, Math.min(vh - h - 8, y));
  if (!r) return { left: clampX((vw - w) / 2), top: clampY((vh - h) / 2) };
  for (const p of order) {
    if (p === 'below' && r.bottom + m + h <= vh - 8)
      return { left: clampX(r.left + r.width / 2 - w / 2), top: r.bottom + m };
    if (p === 'above' && r.top - m - h >= 8)
      return { left: clampX(r.left + r.width / 2 - w / 2), top: r.top - m - h };
    if (p === 'right' && r.right + m + w <= vw - 8)
      return { left: r.right + m, top: clampY(r.top + r.height / 2 - h / 2) };
    if (p === 'left' && r.left - m - w >= 8)
      return { left: r.left - m - w, top: clampY(r.top + r.height / 2 - h / 2) };
  }
  // Nothing fits beside it: use whichever screen edge is farther from the ring.
  return r.top > vh - r.bottom
    ? { left: clampX((vw - w) / 2), top: 8 }
    : { left: clampX((vw - w) / 2), top: vh - h - 8 };
}

function Spotlight({ index }: { index: number }) {
  const s = S();
  const step = STEPS[index];
  const [, force] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 320, h: 170 });
  const base = useRef<{ index: number; b: Base } | null>(null);
  if (!base.current || base.current.index !== index)
    base.current = {
      index,
      b: {
        clicks: s.stats.clicks,
        protection: s.businesses.protection?.owned ?? 0,
        answered: s.stats.visitsAnswered,
      },
    };
  const b = base.current.b;
  const actionDone = !!step.done?.(s, b);

  // Every step happens on the Desk with the office showing; the target is scrolled into view.
  useEffect(() => {
    tab.value = 'desk';
    if (step.id !== 'goal') sceneView.value = 'office';
    const id = setTimeout(
      () => document.getElementById(step.target())?.scrollIntoView({ block: 'nearest', inline: 'nearest' }),
      50,
    );
    return () => clearTimeout(id);
  }, [index]);

  // Layout moves (rotation, scrolling, panels opening): re-measure a few times a second while showing.
  useEffect(() => {
    const id = setInterval(() => force((n) => n + 1), 150);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!actionDone) return;
    const id = setTimeout(() => go(index + 1), step.hold ?? 0);
    return () => clearTimeout(id);
  }, [actionDone, index]);

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    if (Math.abs(w - size.w) > 1 || Math.abs(h - size.h) > 1) setSize({ w, h });
  });

  void layout.value; // re-place on rotation
  const el = document.getElementById(step.target());
  const r = el ? visibleRect(el) : null;
  const pad = 6;
  const hole = r
    ? {
        left: Math.max(0, r.left - pad),
        top: Math.max(0, r.top - pad),
        right: Math.min(window.innerWidth, r.right + pad),
        bottom: Math.min(window.innerHeight, r.bottom + pad),
      }
    : null;
  const box = placeBox(
    hole ? new DOMRect(hole.left, hole.top, hole.right - hole.left, hole.bottom - hole.top) : null,
    size.w,
    size.h,
    step.order,
  );
  const raid = data.agencies.thresholds.raid;
  let progress = '';
  if (step.id === 'hustle') {
    const n = Math.min(HUSTLES, s.stats.clicks - b.clicks);
    const cost = protectionCost(s);
    progress =
      s.cash < cost
        ? t('tut.hustle.progress_cash', { n, need: HUSTLES, cash: money(s.cash), cost: money(cost) })
        : t('tut.hustle.progress', { n, need: HUSTLES });
  }
  const last = index === STEPS.length - 1;
  return (
    <div class="tutorial" id="tutorial" data-step={index + 1} data-id={step.id}>
      {hole ? (
        <>
          <div class="tut-block" style={{ left: 0, top: 0, right: 0, height: `${hole.top}px` }} />
          <div class="tut-block" style={{ left: 0, top: `${hole.bottom}px`, right: 0, bottom: 0 }} />
          <div
            class="tut-block"
            style={{
              left: 0,
              top: `${hole.top}px`,
              width: `${hole.left}px`,
              height: `${hole.bottom - hole.top}px`,
            }}
          />
          <div
            class="tut-block"
            style={{
              left: `${hole.right}px`,
              top: `${hole.top}px`,
              right: 0,
              height: `${hole.bottom - hole.top}px`,
            }}
          />
          <div
            class={`tut-ring${actionDone ? ' ok' : ''}`}
            style={{
              left: `${hole.left}px`,
              top: `${hole.top}px`,
              width: `${hole.right - hole.left}px`,
              height: `${hole.bottom - hole.top}px`,
            }}
          />
        </>
      ) : (
        <div class="tut-block dim" style={{ inset: 0 }} />
      )}
      <div
        ref={boxRef}
        class="tut-box px-panel"
        role="dialog"
        aria-label={t(`tut.${step.id}.title`)}
        style={{ left: `${box.left}px`, top: `${box.top}px` }}
      >
        <div class="tut-step">{t('tut.step', { n: index + 1, total: STEPS.length })}</div>
        <div class="tut-title">{t(`tut.${step.id}.title`)}</div>
        <p class="tut-text">{t(`tut.${step.id}.text`, { raid })}</p>
        {progress && <div class="tut-progress num">{progress}</div>}
        <div class="tut-buttons">
          <button id="tut-skip" class="px-btn ghost" onClick={() => go(STEPS.length)}>
            {t('tut.skip')}
          </button>
          <button id="tut-next" class="px-btn gold" onClick={() => go(index + 1)}>
            {last ? t('tut.done') : t('ui.next')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Tutorial() {
  if (!hasGame()) return null;
  const tut = S().tutorial;
  if (!tut || tut.done || tut.step >= STEPS.length) return null;
  if (modals.value.length || story.value) return null;
  return <Spotlight index={tut.step} />;
}
