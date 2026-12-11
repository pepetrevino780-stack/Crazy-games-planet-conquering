// Pixel-art drawing helpers for the HTML UI: integer-scaled canvases in device pixels (SPEC §15.1)
// and the player's composed portrait (SPEC §12).
import { useEffect, useRef, useState } from 'preact/hooks';
import { loadImage, portraitAtlas } from '../assets';
import type { Appearance } from '../sim/state';
import { data } from '../store';

export function useImage(key: string | null | undefined): HTMLImageElement | null {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    let live = true;
    setImg(null);
    if (key) void loadImage(key).then((i) => live && setImg(i));
    return () => {
      live = false;
    };
  }, [key]);
  return img;
}

export type Fit = 'contain' | 'cover';

/** Largest integer scale that fits (contain) or smallest that covers (cover), at least 1. */
export function integerScale(boxW: number, boxH: number, w: number, h: number, fit: Fit): number {
  if (fit === 'cover') return Math.max(1, Math.ceil(Math.max(boxW / w, boxH / h)));
  return Math.max(1, Math.floor(Math.min(boxW / w, boxH / h)));
}

export interface DrawInfo {
  scale: number;
  ox: number;
  oy: number;
}

interface PixelCanvasProps {
  src: CanvasImageSource | null;
  w: number;
  h: number;
  fit?: Fit;
  fill?: string;
  class?: string;
  /** Draws on top in art pixels (ctx is already scaled and offset). */
  overlay?: (ctx: CanvasRenderingContext2D, info: DrawInfo) => void;
  redrawKey?: unknown;
  title?: string;
}

/** A canvas that fills its box in device pixels and draws `src` at an integer scale, centred. */
export function PixelCanvas({
  src,
  w,
  h,
  fit = 'contain',
  fill = '#000',
  class: cls,
  overlay,
  redrawKey,
  title,
}: PixelCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el || !box.w || !box.h) return;
    const dpr = window.devicePixelRatio || 1;
    const cw = Math.round(box.w * dpr);
    const ch = Math.round(box.h * dpr);
    if (el.width !== cw) el.width = cw;
    if (el.height !== ch) el.height = ch;
    const g = el.getContext('2d');
    if (!g) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    g.fillStyle = fill;
    g.fillRect(0, 0, cw, ch);
    const scale = integerScale(cw, ch, w, h, fit);
    const ox = Math.floor((cw - w * scale) / 2);
    const oy = Math.floor((ch - h * scale) / 2);
    if (src) g.drawImage(src, ox, oy, w * scale, h * scale);
    if (overlay) {
      g.save();
      g.translate(ox, oy);
      g.scale(scale, scale);
      overlay(g, { scale, ox, oy });
      g.restore();
    }
  }, [src, box.w, box.h, w, h, fit, fill, overlay, redrawKey]);
  // The canvas is taken out of flow so its pixel size never feeds back into the box it is measuring.
  return (
    <div
      ref={wrap}
      class={cls}
      title={title}
      style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}
    >
      <canvas
        ref={ref}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}
      />
    </div>
  );
}

/** A manifest image at integer scale (portraits, scenes, title art). */
export function PixelImage(props: {
  k: string;
  w: number;
  h: number;
  fit?: Fit;
  fill?: string;
  class?: string;
  overlay?: PixelCanvasProps['overlay'];
  redrawKey?: unknown;
}) {
  const img = useImage(props.k);
  return <PixelCanvas {...props} src={img} />;
}

// ---------- the player's portrait ----------
interface PortraitOptions {
  skins: Record<string, string>;
  faces: Record<string, string[]>;
  hairStyles: Record<string, string[]>;
  hairColors: string[];
  facial: string[];
  eyewear: string[];
  earrings: string[];
  scars: string[];
}
export const portraitOptions = portraitAtlas.options as unknown as PortraitOptions;

/** Atlas part keys for a look, in draw order. Every combination is valid (§12). */
export function portraitPartKeys(a: Appearance): string[] {
  const O = portraitOptions;
  const sex = a.gender;
  const skin = `skin${a.skin}`;
  const faces = O.faces[sex];
  const face = faces[a.face % faces.length];
  const styles = O.hairStyles[sex];
  const style = styles[a.hair % styles.length];
  const color = O.hairColors[a.hairColor % O.hairColors.length];
  const outfit = data.lifestyle.appearance.outfitParts[a.outfit] ?? 'street';
  const neckTattoo = a.tattoos.find((x) => x.slot === 'neck');
  const keys: Record<string, string[]> = {
    outfit: [`outfit/${sex}/${outfit}`],
    neck: [`neck/${skin}`],
    tattoo_neck: neckTattoo ? [`tattoo_neck/${neckTattoo.design}`] : [],
    head: [`head/${sex}/${face}/${skin}`],
    stubble: sex === 'man' && a.facial === 'stubble' ? [`stubble/man/${face}/${skin}`] : [],
    facial:
      sex === 'man' && a.facial && a.facial !== 'stubble' && a.facial !== 'none'
        ? [`facial/man/${face}/${a.facial}/${color}`]
        : [],
    brows: [`brows/${sex}/${face}/${color}`],
    scar: a.scars.filter((k) => k !== 'hand').map((k) => `scar/${sex}/${face}/${skin}/${k}`),
    hair: [`hair/${sex}/${style}/${color}`],
    earrings: sex === 'woman' && a.earrings ? [`earrings/woman/${a.earrings}`] : [],
    eyewear: a.eyewear ? [`eyewear/${sex}/${a.eyewear}`] : [],
  };
  return portraitAtlas.order.flatMap((layer) => keys[layer] ?? []).filter((k) => !!portraitAtlas.parts[k]);
}

const portraitCache = new Map<string, HTMLCanvasElement>();

export async function composePortrait(a: Appearance): Promise<HTMLCanvasElement> {
  const key = JSON.stringify(a);
  const hit = portraitCache.get(key);
  if (hit) return hit;
  const [sheet, bg] = await Promise.all([
    loadImage('player_portrait_parts'),
    loadImage('player_bg_portrait'),
  ]);
  const [W, H] = portraitAtlas.canvas;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  if (bg) g.drawImage(bg, 0, 0);
  if (sheet) {
    for (const k of portraitPartKeys(a)) {
      const p = portraitAtlas.parts[k];
      g.drawImage(sheet, p.x, p.y, p.w, p.h, p.dx, p.dy, p.w, p.h);
    }
  }
  if (portraitCache.size > 40) portraitCache.clear();
  portraitCache.set(key, c);
  return c;
}

export function usePortrait(a: Appearance | null): HTMLCanvasElement | null {
  const [c, setC] = useState<HTMLCanvasElement | null>(null);
  const key = a ? JSON.stringify(a) : '';
  useEffect(() => {
    let live = true;
    if (a) void composePortrait(a).then((x) => live && setC(x));
    return () => {
      live = false;
    };
  }, [key]);
  return c;
}

export function PlayerPortrait({ appearance, class: cls }: { appearance: Appearance; class?: string }) {
  const c = usePortrait(appearance);
  return <PixelCanvas src={c} w={64} h={64} class={cls} fill="#16352a" />;
}
