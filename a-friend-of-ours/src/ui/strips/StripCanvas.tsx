// One racket's street: a canvas at the largest integer device-pixel scale that fits the row height, redrawn only
// when what it shows changes (owned, closures, width, scale) or while it is animating.
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { drawStrip } from './draw';
import { flicker, pops, registerStrip, reducedMotion, type LiveStrip } from './juice';
import { placeCopies } from './placement';
import { stripAtlas, stripSheet } from './atlas';

export interface StripProps {
  id: string;
  owned: number;
  inactive: number;
  board: boolean;
  /** Tallest the street may be, in CSS pixels (80 = ×2 on a 1× screen). */
  maxCss?: number;
  /** Overlays (info chip) drawn over the sky. */
  children?: ComponentChildren;
}

/** Device pixels per native pixel: the largest whole number that keeps the strip within maxCss. */
export function stripScale(maxCss: number, dpr: number): number {
  return Math.max(1, Math.floor((maxCss * dpr) / 40 + 1e-6));
}

export function StripCanvas({ id, owned, inactive, board, maxCss = 80, children }: StripProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [cssW, setCssW] = useState(0);
  const sheet = stripSheet.value;
  const atlas = stripAtlas;
  const dpr = window.devicePixelRatio || 1;
  const k = stripScale(maxCss, dpr);
  const devW = Math.max(0, Math.round(cssW * dpr));
  const H = (atlas?.stripHeight ?? 40) * k;
  const shown = atlas ? placeCopies(atlas, id, owned, Math.floor(devW / k)).shown : 0;
  const props = useRef({ owned, inactive, board, k });
  props.current = { owned, inactive, board, k };

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    setCssW(el.clientWidth);
    const ro = new ResizeObserver(() => setCssW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // One live entry per mounted strip: the ticker and pop loop call redraw() with the latest props.
  const liveRef = useRef<LiveStrip | null>(null);
  useEffect(() => {
    const st: LiveStrip = {
      id,
      visible: true,
      redraw: () => {
        const c = cv.current;
        const img = stripSheet.peek();
        if (!c || !img || !stripAtlas || c.width === 0) return;
        const p = props.current;
        drawStrip(c, img, stripAtlas, {
          id,
          owned: p.owned,
          inactive: p.inactive,
          board: p.board,
          scale: p.k,
          now: performance.now(),
          pops: pops.get(id),
          life: !reducedMotion(),
          flickerIndex: flicker.get(id),
        });
      },
    };
    liveRef.current = st;
    const off = registerStrip(st);
    const io = new IntersectionObserver((es) => (st.visible = es.some((e) => e.isIntersecting)));
    if (wrap.current) io.observe(wrap.current);
    return () => {
      off();
      io.disconnect();
    };
  }, [id]);

  useEffect(() => {
    liveRef.current?.redraw();
  }, [sheet, owned, inactive, board, devW, k]);

  return (
    <div
      ref={wrap}
      class="street"
      style={{ height: `${H / dpr}px` }}
      data-strip={id}
      data-owned={owned}
      data-shown={shown}
      data-scale={k}
    >
      <canvas
        ref={cv}
        width={devW}
        height={H}
        style={{ width: `${devW / dpr}px`, height: `${H / dpr}px` }}
        aria-hidden="true"
      />
      {children}
      {shown < owned && <span class="strip-count num">×{owned}</span>}
    </div>
  );
}
