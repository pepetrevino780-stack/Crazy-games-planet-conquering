// Onboarding by doing (SPEC §13): one hint at a time, only when relevant, pointing at the real element,
// gone after the action. Which hints are done is a UI preference (platform storage), not game state.
import { signal } from '@preact/signals';
import { t } from '../i18n';
import { storage } from '../platform';
import { quoteBuy } from '../sim/economy';
import type { GameState } from '../sim/state';
import { data, S, tab } from '../store';
import { layout } from './layout';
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

const HINTS: HintDef[] = [
  {
    id: 'visit',
    target: 'visit',
    tab: 'desk',
    when: (s) => !!s.visits.current && s.stats.visitsAnswered === 0,
    done: (s) => s.stats.visitsAnswered > 0,
  },
  {
    id: 'hustle',
    target: 'stage-office',
    tab: 'desk',
    when: (s) => !s.visits.current || s.stats.visitsAnswered > 0,
    done: (s) => s.stats.clicks >= 8,
  },
  {
    id: 'buy',
    target: 'biz-protection',
    tab: 'desk',
    when: (s) => !quoteBuy(s, data, 'protection', 1).reason,
    done: (s) => (s.businesses.protection?.owned ?? 0) > 0,
  },
  {
    id: 'cops',
    target: 'meter-cops',
    when: (s) => s.suspicion.cops >= 25,
    done: (s) => s.suspicion.cops >= 45 || s.clock.day >= 20,
  },
  {
    id: 'muscle',
    target: 'tab-crew',
    when: (s) => s.chapter.beat >= 3 && s.cash >= (data.role.get('muscle')?.hireCost ?? 500),
    done: (s) => s.crew.length > (data.origin.get(s.player.originId)?.start.crew.length ?? 0),
  },
  {
    id: 'block',
    target: 'tab-city',
    when: (s) => !!s.flags.city_unlocked,
    done: (s) => s.stats.blocksTaken > 0,
  },
  { id: 'crew', target: 'tab-crew', when: (s) => s.chapter.beat >= 5, done: () => tab.value === 'crew' },
];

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

export function HintLayer() {
  const s = S();
  if (modals.value.length || story.value) return null;
  const h = currentHint(s);
  if (!h) return null;
  if (h.tab && tab.value !== h.tab) return null;
  const el = document.getElementById(h.target);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (!r.width) return null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const W = Math.min(260, vw - 16);
  // Above tabs and lower elements, below the top bar; inside the stage for the hustle hint.
  const inside = h.target === 'stage-office';
  let top = inside ? r.top + r.height * 0.62 : r.bottom + 8;
  if (!inside && top + 70 > vh) top = r.top - 78;
  if (h.target.startsWith('tab-')) top = r.top - (layout.value === 'portrait' ? 86 : 78);
  const left = Math.max(8, Math.min(vw - W - 8, r.left + r.width / 2 - W / 2));
  return (
    <div
      class="hint-bubble"
      style={{ position: 'fixed', top: `${top}px`, left: `${left}px`, width: `${W}px`, zIndex: 40 }}
      onClick={() => markDone(h.id)}
      role="status"
    >
      {t(`hint.${h.id}`)}
    </div>
  );
}
