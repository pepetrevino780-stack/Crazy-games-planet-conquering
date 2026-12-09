// Layout by shape, never by device (SPEC §15.1): landscape when width ≥ 1.1 × height, "short" landscape
// below 500 px tall, portrait otherwise. Re-layout on resize/rotation, debounced ~100 ms.
import { signal } from '@preact/signals';

export type Layout = 'landscape' | 'short' | 'portrait';

export function layoutFor(w: number, h: number): Layout {
  if (w >= 1.1 * h) return h < 500 ? 'short' : 'landscape';
  return 'portrait';
}

export const layout = signal<Layout>(layoutFor(window.innerWidth, window.innerHeight));
export const viewport = signal({
  w: window.innerWidth,
  h: window.innerHeight,
  dpr: window.devicePixelRatio || 1,
});

function apply(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const l = layoutFor(w, h);
  layout.value = l;
  viewport.value = { w, h, dpr: window.devicePixelRatio || 1 };
  document.documentElement.dataset.layout = l;
  // Big desktop windows zoom the UI up a little (clamp(1, h/720, 1.5)); phones stay at 1.
  const zoom = l === 'landscape' ? Math.min(1.5, Math.max(1, h / 720)) : 1;
  document.documentElement.style.setProperty('--ui', zoom.toFixed(3));
}

let timer: ReturnType<typeof setTimeout> | null = null;
export function installLayout(): void {
  apply();
  const later = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(apply, 100);
  };
  window.addEventListener('resize', later);
  window.addEventListener('orientationchange', later);
  window.visualViewport?.addEventListener('resize', later);
}
