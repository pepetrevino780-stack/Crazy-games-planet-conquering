// Onboarding by doing (SPEC §13): one hint at a time, only when relevant, pointing at the real element,
// gone after the action. Which hints are done is a UI preference (platform storage), not game state.
import { hirePrice } from '../sim/prices';
import { signal } from '@preact/signals';
import { t } from '../i18n';
import { storage } from '../platform';
import type { GameState } from '../sim/state';
import { data, S, tab } from '../store';
import { tutorialActive } from './tutorial';
import { modals, story } from './uistate';

const KEY = 'afoo.hints';

interface HintDef {
  id: string;
  target: string; // element id
  when: (s: GameState) => boolean;
  /** The action that retires the hint for good. */
  done: (s: GameState) => boolean;
  tab?: 'desk' | 'city' | 'crew' | 'hq';
}

// Hustling, buying and the first visit are taught by the spotlight tutorial; these come later, one at a time.
const HINTS: HintDef[] = [
  {
    id: 'cops',
    target: 'meter-cops',
    tab: 'desk',
    when: (s) => s.suspicion.cops >= 25,
    done: (s) => s.suspicion.cops >= 45 || s.clock.day >= 20 || modals.value.some((m) => m.kind === 'meter'),
  },
  {
    id: 'muscle',
    target: 'tab-crew',
    tab: 'desk',
    when: (s) => s.chapter.beat >= 3 && s.cash >= hirePrice(s, data, 'muscle'),
    done: (s) =>
      tab.value === 'crew' || s.crew.length > (data.origin.get(s.player.originId)?.start.crew.length ?? 0),
  },
  {
    id: 'block',
    target: 'tab-city',
    tab: 'desk',
    when: (s) => !!s.flags.city_unlocked,
    // Opening the City is enough: the hint must never follow the player around.
    done: (s) => tab.value === 'city' || s.stats.blocksTaken > 0,
  },
  {
    id: 'crew',
    target: 'tab-crew',
    tab: 'desk',
    when: (s) => s.chapter.beat >= 5,
    done: () => tab.value === 'crew',
  },
];

/** A hint retires after this much time on screen even if it is never acted on. */
const HINT_MAX_MS = 15_000;
const shownFor = new Map<string, number>();
let lastSeen = 0;

function loadDone(): Record<string, true> {
  try {
    return JSON.parse(storage().getItem(KEY) ?? '{}') as Record<string, true>;
  } catch {
    return {};
  }
}
const doneSet = signal<Record<string, true>>({});
let loaded = false;

function markDone(id: string): void {
  doneSet.value = { ...doneSet.value, [id]: true };
  try {
    storage().setItem(KEY, JSON.stringify(doneSet.value));
  } catch {
    /* storage full or blocked: hints simply come back next session */
  }
}

export function resetHints(): void {
  doneSet.value = {};
  storage().removeItem(KEY);
}

function currentHint(s: GameState): HintDef | null {
  if (!loaded) {
    loaded = true;
    doneSet.value = loadDone();
  }
  for (const h of HINTS) {
    if (doneSet.value[h.id]) continue;
    if (h.done(s)) {
      markDone(h.id);
      continue;
    }
    if (h.when(s)) return h;
  }
  return null;
}

function overlaps(a: DOMRect, b: { left: number; top: number; right: number; bottom: number }): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

/** Rects a hint must leave visible: what it points at, the visit dialogue and the seated visitor. */
function keepClear(target: DOMRect): DOMRect[] {
  const out = [target];
  const visit = document.getElementById('visit')?.getBoundingClientRect();
  if (visit && visit.width) out.push(visit);
  const st = document.getElementById('stage-office')?.getBoundingClientRect();
  if (st && st.width)
    out.push(
      new DOMRect(st.left + st.width * 0.25, st.top + st.height * 0.2, st.width * 0.5, st.height * 0.6),
    );
  return out;
}

export function HintLayer() {
  const s = S();
  if (modals.value.length || story.value || tutorialActive()) return null;
  const h = currentHint(s);
  if (!h) return null;
  if (h.tab && tab.value !== h.tab) return null;
  const el = document.getElementById(h.target);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (!r.width) return null;
  const now = Date.now();
  const add = lastSeen && now - lastSeen < 1000 ? now - lastSeen : 0;
  lastSeen = now;
  const total = (shownFor.get(h.id) ?? 0) + add;
  shownFor.set(h.id, total);
  if (total > HINT_MAX_MS) {
    markDone(h.id);
    return null;
  }
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const W = Math.min(260, vw - 16);
  const H = 64;
  const x = Math.max(8, Math.min(vw - W - 8, r.left + r.width / 2 - W / 2));
  const candidates = [
    { left: x, top: r.bottom + 8 },
    { left: x, top: r.top - 8 - H },
    { left: r.right + 8, top: r.top },
    { left: r.left - 8 - W, top: r.top },
  ].filter((c) => c.left >= 8 && c.left + W <= vw - 8 && c.top >= 8 && c.top + H <= vh - 8);
  const clear = keepClear(r);
  const spot = candidates.find(
    (c) =>
      !clear.some((k) => overlaps(k, { left: c.left, top: c.top, right: c.left + W, bottom: c.top + H })),
  );
  if (!spot) return null; // no free spot right now; try again on a later frame
  return (
    <div
      class="hint-bubble"
      style={{ position: 'fixed', top: `${spot.top}px`, left: `${spot.left}px`, width: `${W}px`, zIndex: 40 }}
      onClick={() => markDone(h.id)}
      role="status"
    >
      {t(`hint.${h.id}`)}
    </div>
  );
}
