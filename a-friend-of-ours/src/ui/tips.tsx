// The one tooltip for anything with data-tip (docs: "hover to learn, everywhere"): hover 300 ms with a mouse,
// long-press on touch, keyboard focus, or a tap on a disabled button to see why. One bubble at a time, placed below
// its element or above it, never over it, so it never covers what it explains.
import { signal } from '@preact/signals';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';

interface TipState {
  text: string;
  rect: DOMRect;
}
export const tipState = signal<TipState | null>(null);

let hideTimer: ReturnType<typeof setTimeout> | null = null;

export function showTip(el: Element, text: string, ms?: number): void {
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = null;
  tipState.value = { text, rect: el.getBoundingClientRect() };
  if (ms) hideTimer = setTimeout(hideTip, ms);
}

export function hideTip(): void {
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = null;
  tipState.value = null;
}

function tipTarget(t: EventTarget | null): HTMLElement | null {
  const el = t instanceof Element ? t.closest<HTMLElement>('[data-tip]') : null;
  return el && el.dataset.tip ? el : null;
}

const LONG_PRESS_MS = 450;
let installed = false;

export function installTips(): void {
  if (installed) return;
  installed = true;
  let hoverTimer: ReturnType<typeof setTimeout> | null = null;
  let pressTimer: ReturnType<typeof setTimeout> | null = null;
  let pressAt: { x: number; y: number } | null = null;
  let swallowClick = false;
  const clearPress = () => {
    if (pressTimer) clearTimeout(pressTimer);
    pressTimer = null;
    pressAt = null;
  };
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const el = tipTarget(e.target);
    if (hoverTimer) clearTimeout(hoverTimer);
    if (!el) return;
    hoverTimer = setTimeout(() => showTip(el, el.dataset.tip ?? ''), 300);
  });
  document.addEventListener('pointerout', (e) => {
    if (e.pointerType !== 'mouse') return;
    const el = tipTarget(e.target);
    if (!el || (e.relatedTarget instanceof Node && el.contains(e.relatedTarget))) return;
    if (hoverTimer) clearTimeout(hoverTimer);
    if (!hideTimer) hideTip();
  });
  document.addEventListener(
    'pointerdown',
    (e) => {
      swallowClick = false;
      if (e.pointerType === 'mouse') return;
      if (tipState.value && !hideTimer) hideTip();
      const el = tipTarget(e.target);
      if (!el) return;
      pressAt = { x: e.clientX, y: e.clientY };
      pressTimer = setTimeout(() => {
        showTip(el, el.dataset.tip ?? '', 2600);
        swallowClick = true; // a long-press reads the tip; it does not also press the button
      }, LONG_PRESS_MS);
    },
    true,
  );
  document.addEventListener('pointermove', (e) => {
    if (pressAt && Math.hypot(e.clientX - pressAt.x, e.clientY - pressAt.y) > 10) clearPress();
  });
  document.addEventListener('pointerup', clearPress);
  document.addEventListener('pointercancel', clearPress);
  document.addEventListener(
    'click',
    (e) => {
      if (!swallowClick) return;
      swallowClick = false;
      e.preventDefault();
      e.stopPropagation();
    },
    true,
  );
  // Keyboard: a tab onto anything with a tip shows it (mouse focus does not, so clicks stay quiet).
  document.addEventListener('focusin', (e) => {
    const el = tipTarget(e.target);
    if (el && el.matches(':focus-visible')) showTip(el, el.dataset.tip ?? '');
  });
  document.addEventListener('focusout', () => {
    if (tipState.value && !hideTimer) hideTip();
  });
  document.addEventListener('scroll', () => tipState.value && hideTip(), true);
  // Long-press on touch would otherwise open the browser's context menu over the game.
  document.addEventListener('contextmenu', (e) => {
    if (tipTarget(e.target)) e.preventDefault();
  });
}

/** Bars a bubble must never sit on even when it is not theirs: the ×1/×10/MAX bar over the racket list. */
const TIP_KEEP_CLEAR = ['.biz-head'];
type TipPos = 'below' | 'above' | 'left' | 'right';

function clearOf(top: number, bottom: number, left: number, right: number): boolean {
  for (const sel of TIP_KEEP_CLEAR)
    for (const el of document.querySelectorAll(sel)) {
      const b = el.getBoundingClientRect();
      if (b.width && b.height && left < b.right && right > b.left && top < b.bottom && bottom > b.top)
        return false;
    }
  return true;
}

export function TipLayer() {
  const tip = tipState.value;
  const ref = useRef<HTMLDivElement>(null);
  // Below its element, so a BUY button's "Need $X" never covers the ×1/×10/MAX bar above the list; above when the
  // bubble would run off the bottom of the screen and the space above is clear of that bar; else beside it.
  const [pos, setPos] = useState<TipPos>('below');
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const W = Math.min(280, vw - 16);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !tip) return;
    const h = el.offsetHeight;
    const r = tip.rect;
    const left = Math.max(8, Math.min(vw - W - 8, r.left + r.width / 2 - W / 2));
    const midTop = Math.max(8, Math.min(vh - 8 - h, r.top + r.height / 2 - h / 2));
    let want: TipPos = 'below';
    if (r.bottom + 8 + h > vh - 8) {
      if (r.top - 8 - h >= 8 && clearOf(r.top - 8 - h, r.top - 8, left, left + W)) want = 'above';
      else if (r.left - 8 - W >= 8 && clearOf(midTop, midTop + h, r.left - 8 - W, r.left - 8)) want = 'left';
      else if (r.right + 8 + W <= vw - 8 && clearOf(midTop, midTop + h, r.right + 8, r.right + 8 + W))
        want = 'right';
      else if (r.top - 8 - h >= 8) want = 'above';
    }
    if (want !== pos) setPos(want);
  });
  if (!tip) return null;
  const r = tip.rect;
  const left = Math.max(8, Math.min(vw - W - 8, r.left + r.width / 2 - W / 2));
  const h = ref.current?.offsetHeight ?? 0;
  const midTop = Math.max(8, Math.min(vh - 8 - h, r.top + r.height / 2 - h / 2));
  const style =
    pos === 'above'
      ? { left: `${left}px`, bottom: `${vh - r.top + 8}px`, width: `${W}px` }
      : pos === 'left'
        ? { left: `${r.left - 8 - W}px`, top: `${midTop}px`, width: `${W}px` }
        : pos === 'right'
          ? { left: `${r.right + 8}px`, top: `${midTop}px`, width: `${W}px` }
          : { left: `${left}px`, top: `${r.bottom + 8}px`, width: `${W}px` };
  return (
    <div class="tip-bubble" role="tooltip" data-pos={pos} style={style} ref={ref}>
      {tip.text}
    </div>
  );
}
