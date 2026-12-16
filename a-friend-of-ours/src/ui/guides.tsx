// Help for players who skip tutorials: a "?" in each page header plays a 2–4 step guide for that page (never on its
// own), and the first time a player meets something new (the City, a raid, a full street, a first hire) one small
// hint says that anything can be hovered. Each hint shows once per browser; Settings can bring them back.
import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { t } from '../i18n';
import { storage } from '../platform';
import { tab } from '../store';
import { DONE_KEY, FIRST_KEY, parseSeen } from './hintstore';
import { layout } from './layout';
import { modals, story } from './uistate';
import { placeBox, visibleRect, type Place } from './tutorial';

export type GuidePage = 'city' | 'crew' | 'hq' | 'operation';

/** Each step points at an element by id; a step whose element is missing is skipped. */
const GUIDES: Record<GuidePage, string[]> = {
  city: ['stage-city', 'city-soldiers', 'city-places'],
  crew: ['crew-hire', 'crew-list', 'crew-squads'],
  hq: ['hq-tabs', 'hq-page-office', 'hq-page-bribes'],
  operation: ['op-income', 'operation'],
};
const ORDER: Place[] = ['below', 'above', 'right', 'left'];

const guide = signal<{ page: GuidePage; step: number } | null>(null);

function steps(page: GuidePage): { id: string; n: number }[] {
  return GUIDES[page].map((id, n) => ({ id, n })).filter((x) => document.getElementById(x.id));
}

export function GuideButton({ page }: { page: GuidePage }) {
  return (
    <button
      class="px-btn navy icon-btn guide-btn"
      id={`guide-${page}`}
      aria-label={t('tip.page_guide')}
      data-tip={t('tip.page_guide')}
      onClick={() => (guide.value = { page, step: 0 })}
    >
      ?
    </button>
  );
}

export function GuideLayer() {
  const g = guide.value;
  const [, force] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 300, h: 140 });
  useEffect(() => {
    if (!g) return;
    const id = setInterval(() => force((n) => n + 1), 200);
    return () => clearInterval(id);
  }, [g?.page]);
  useLayoutEffect(() => {
    const el = box.current;
    if (el && (Math.abs(el.offsetWidth - size.w) > 1 || Math.abs(el.offsetHeight - size.h) > 1))
      setSize({ w: el.offsetWidth, h: el.offsetHeight });
  });
  if (!g || modals.value.length || story.value) return null;
  void layout.value;
  const list = steps(g.page);
  const cur = list[g.step];
  if (!cur) return null;
  const el = document.getElementById(cur.id);
  const r = el ? visibleRect(el) : null;
  const rect = r ? new DOMRect(r.left - 4, r.top - 4, r.right - r.left + 8, r.bottom - r.top + 8) : null;
  const at = placeBox(rect, size.w, size.h, ORDER);
  const last = g.step >= list.length - 1;
  return (
    <div class="guide" id="guide" data-page={g.page} data-step={g.step + 1}>
      {rect && (
        <div
          class="tut-ring"
          style={{
            left: `${rect.left}px`,
            top: `${rect.top}px`,
            width: `${rect.width}px`,
            height: `${rect.height}px`,
          }}
        />
      )}
      <div
        ref={box}
        class="tut-box px-panel"
        role="dialog"
        style={{ left: `${at.left}px`, top: `${at.top}px` }}
      >
        <div class="tut-step">{t('tut.step', { n: g.step + 1, total: list.length })}</div>
        <p class="tut-text">{t(`guide.${g.page}.${cur.n + 1}`)}</p>
        <div class="tut-buttons">
          <button class="px-btn ghost" data-tip={t('tip.close')} onClick={() => (guide.value = null)}>
            {t('ui.close')}
          </button>
          <button
            class="px-btn gold"
            id="guide-next"
            data-tip={last ? t('tip.close') : t('ui.next')}
            onClick={() => (guide.value = last ? null : { page: g.page, step: g.step + 1 })}
          >
            {last ? t('tut.done') : t('ui.next')}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------- first-time hints ----------
export type FirstHintKind = 'city' | 'raid' | 'lots' | 'hire';
const firstHint = signal<FirstHintKind | null>(null);

function seen(): Set<string> {
  try {
    return parseSeen(storage().getItem(FIRST_KEY), storage().getItem(DONE_KEY));
  } catch {
    return new Set();
  }
}

/** Shows the hint for something new, once per browser; never while another hint is up. */
export function meetFirst(kind: FirstHintKind): void {
  const s = seen();
  if (s.has(kind) || firstHint.peek()) return;
  s.add(kind);
  try {
    storage().setItem(FIRST_KEY, JSON.stringify([...s]));
  } catch {
    /* storage blocked: it may show again next session */
  }
  firstHint.value = kind;
}

/** Settings: "Show the first-time hints again". */
export function resetFirstHints(): void {
  try {
    storage().removeItem(FIRST_KEY);
  } catch {
    /* nothing to clear */
  }
}

export function FirstHint() {
  const k = firstHint.value;
  // Waits behind an open sheet (it would sit on the sheet's close button); its 12 s start once it is on screen.
  const hidden = modals.value.length > 0;
  useEffect(() => {
    if (!k || hidden) return;
    const id = setTimeout(() => (firstHint.value = null), 12000);
    return () => clearTimeout(id);
  }, [k, hidden]);
  if (!k || hidden) return null;
  return (
    <div class="offer-toast first-hint px-panel" id="first-hint" role="status">
      <span class="offer-title">
        {t(`hint.first.${k}`)} {t('hint.hover')}
      </span>
      <button
        class="px-btn ghost close"
        aria-label={t('ui.close')}
        data-tip={t('tip.close')}
        onClick={() => (firstHint.value = null)}
      >
        ✕
      </button>
    </div>
  );
}

/** The City hint fires the first time the City tab opens. */
export function watchFirstHints(): void {
  let was = tab.peek();
  tab.subscribe((v) => {
    if (v === 'city' && was !== 'city') meetFirst('city');
    was = v;
  });
}
