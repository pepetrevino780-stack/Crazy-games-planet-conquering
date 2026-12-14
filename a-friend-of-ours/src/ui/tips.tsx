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

export function TipLayer() {
  const tip = tipState.value;
  const ref = useRef<HTMLDivElement>(null);
  // Below its element, so a BUY button's "Need $X" never covers the ×1/×10/MAX bar above the list; above only when
  // the bubble would run off the bottom of the screen (the tab bar, the last rows).
  const [flip, setFlip] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !tip) return;
    const h = el.offsetHeight;
    const want = tip.rect.bottom + 8 + h > window.innerHeight - 8 && tip.rect.top - 8 - h >= 8;
    if (want !== flip) setFlip(want);
  });
  if (!tip) return null;
  const vw = window.innerWidth;
  const W = Math.min(280, vw - 16);
  const r = tip.rect;
  const left = Math.max(8, Math.min(vw - W - 8, r.left + r.width / 2 - W / 2));
  const style = flip
    ? { left: `${left}px`, bottom: `${window.innerHeight - r.top + 8}px`, width: `${W}px` }
    : { left: `${left}px`, top: `${r.bottom + 8}px`, width: `${W}px` };
  return (
    <div class="tip-bubble" role="tooltip" style={style} ref={ref}>
      {tip.text}
    </div>
  );
}
