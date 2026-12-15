// One stack for every pop-up message and the optional offer (SPEC §15.4): at most two toasts, ~4 s each, in a
// spot that never hides what the player is using. After each render the stack measures the screen and takes the
// first candidate spot that clears the keep-clear list (Goal chip, OFFICE | OPERATION, cash, headers, tabs, the
// open visit, the tutorial box, and the desk where the player clicks to hustle). Toasts let clicks through; only
// the offer's buttons take them.
import { useLayoutEffect, useRef } from 'preact/hooks';
import { hasGame, screen, tab } from '../store';
import { layout } from './layout';
import { OfferToast } from './desk';
import { BreakNudge, TipoffPanel } from './retention';
import { FirstHint } from './guides';
import { showingOperation } from './operation';
import { modals, toasts } from './uistate';
import { DESK_TOP, officeArtRect } from '../scenes/officeArt';

/** Elements a toast must never cover. Headers count by their text, not their full-width box. */
const KEEP_CLEAR = [
  '.topbar',
  '.tabbar',
  '#goals-chip',
  '.scene-toggle',
  '#cash',
  '.biz-head',
  // The store bars hold the BUY buttons: the offer's own buttons must never sit on top of them.
  '.store-bar',
  '.biz',
  '.subtabs',
  '#visit',
  '.tut-box',
  '.modal',
  // The City legend holds the Families button.
  '#city-legend',
];
const HEADERS = '.h-title';
/** Navigation costs more to cover than content: a toast on the tabs blocks the way out, one on a row does not. */
const HEAVY = new Set(['.topbar', '.tabbar', '.subtabs', '.scene-toggle']);
const HEAVY_WEIGHT = 10;
const GAP = 8;

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
  weight?: number;
}

/** A plain copy: DOMRect fields are prototype getters, so spreading a DOMRect loses them. */
function box(r: DOMRect): Box | null {
  return r.width && r.height ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
}

function visibleBox(el: Element): Box | null {
  return box(el.getBoundingClientRect());
}

function textBox(el: Element): Box | null {
  const range = document.createRange();
  range.selectNodeContents(el);
  return box(range.getBoundingClientRect());
}

function overlap(a: Box, b: Box): number {
  const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
}

function keepClear(stack: HTMLElement): Box[] {
  const boxes: Box[] = [];
  for (const sel of KEEP_CLEAR)
    for (const el of document.querySelectorAll(sel)) {
      if (stack.contains(el)) continue;
      const b = visibleBox(el);
      if (b) boxes.push(HEAVY.has(sel) ? { ...b, weight: HEAVY_WEIGHT } : b);
    }
  for (const el of document.querySelectorAll(HEADERS)) {
    if (stack.contains(el)) continue;
    const b = textBox(el);
    if (b) boxes.push(b);
  }
  // The desk in the office art, where the player clicks to hustle (on the Desk tab only).
  const slot = tab.peek() === 'desk' ? document.querySelector('.stage:not(.op-on) #stage-office') : null;
  const sr = slot?.getBoundingClientRect();
  if (sr && sr.width) {
    const art = officeArtRect(sr);
    boxes.push({
      left: art.left,
      right: art.left + art.width,
      top: art.top + DESK_TOP * art.px,
      bottom: art.top + art.height,
    });
  }
  return boxes;
}

interface Spot {
  top: number;
  right: number;
  width: number;
}

function candidates(): Spot[] {
  const vw = window.innerWidth;
  const out: Spot[] = [];
  const bar = document.querySelector('.topbar')?.getBoundingClientRect();
  const tabs = document.querySelector('.tabbar')?.getBoundingClientRect();
  const stage = document.querySelector('.stage:not(.op-on)')?.getBoundingClientRect();
  // 340 px at UI scale 1; big windows zoom the UI text (--ui), so the stack grows with it.
  const ui = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
  const width = Math.min(340 * ui, vw - 2 * GAP);
  // 1. On the Desk: the wall of the office, right-aligned under OFFICE | OPERATION and below the Goal chip.
  if (stage && tab.peek() === 'desk') {
    const toggle = document.querySelector('.scene-toggle')?.getBoundingClientRect();
    const chip = document.getElementById('goals-chip')?.getBoundingClientRect();
    const right = vw - stage.right + GAP;
    const w = Math.min(width, stage.width - 2 * GAP);
    const below = Math.max(toggle?.bottom ?? stage.top, stage.top);
    const chipClash = chip && chip.right > vw - right - w;
    out.push({ top: Math.max(below, chipClash ? chip.bottom : 0) + GAP, right, width: w });
  }
  // 1b. On the City: the map's top-right corner. The right column is all legend, soldiers and places there.
  if (stage && tab.peek() === 'city')
    out.push({
      top: stage.top + GAP,
      right: vw - stage.right + GAP,
      width: Math.min(width, stage.width - 2 * GAP),
    });
  // 2. Under the top bar, on the right.
  if (bar) out.push({ top: bar.bottom + GAP, right: GAP, width });
  // 3. Just above the tab bar, on the right (the stack is then measured from its bottom edge).
  if (tabs) out.push({ top: -(tabs.top - GAP), right: GAP, width });
  return out;
}

function place(stack: HTMLElement): void {
  stack.classList.remove('tight', 'under-modal');
  if (best(stack) > 0) {
    stack.classList.add('tight');
    // A dialog that fills the screen (phones) leaves no clean spot: the toasts wait behind it rather than
    // cover the line the player is reading. They are still there, dimmed, and the stack re-places on close.
    if (best(stack) > 0 && document.querySelector('.modal')) stack.classList.add('under-modal');
  }
}

/** Puts the stack on the clearest candidate spot; returns how much it still covers there (0 = clean). */
function best(stack: HTMLElement): number {
  const spots = candidates();
  if (spots.length === 0) return 0;
  const avoid = keepClear(stack);

  let pick: { spot: Spot; cost: number } | null = null;
  for (const spot of spots) {
    stack.style.width = `${spot.width}px`;
    const h = stack.offsetHeight;
    const top = spot.top >= 0 ? spot.top : -spot.top - h;
    const left = window.innerWidth - spot.right - spot.width;
    const box = { left, top, right: left + spot.width, bottom: top + h };
    const cost = h === 0 ? 0 : avoid.reduce((sum, b) => sum + overlap(box, b) * (b.weight ?? 1), 0);
    if (!pick || cost < pick.cost) pick = { spot: { ...spot, top }, cost };
    if (cost === 0) break;
  }
  if (!pick) return 0;
  stack.style.top = `${pick.spot.top}px`;
  stack.style.right = `${pick.spot.right}px`;
  stack.style.width = `${pick.spot.width}px`;
  return pick.cost;
}

export function ToastStack() {
  const ref = useRef<HTMLDivElement>(null);
  const list = toasts.value;
  const inGame = hasGame() && screen.value === 'game';
  const offer = inGame && tab.value === 'desk' && !showingOperation();
  void layout.value; // re-place on rotation
  void modals.value.length; // and when a dialog opens or closes over the stack
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    place(el);
    const again = () => place(el);
    window.addEventListener('resize', again);
    // Late layout (fonts, the scene image) can move the anchors once more.
    const t = setTimeout(again, 120);
    return () => {
      window.removeEventListener('resize', again);
      clearTimeout(t);
    };
  });
  return (
    <div class="toast-stack" id="toast-stack" ref={ref}>
      {inGame && <FirstHint />}
      {inGame && <TipoffPanel />}
      {inGame && <BreakNudge />}
      {offer && <OfferToast />}
      <div class="toasts" aria-live="polite">
        {list.map((x) => (
          <div key={x.id} class={`toast ${x.tone ?? ''}`}>
            {x.text}
          </div>
        ))}
      </div>
    </div>
  );
}
