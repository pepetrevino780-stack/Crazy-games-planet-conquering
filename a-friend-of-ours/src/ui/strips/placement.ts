// Where each owned copy of a racket stands on its street (docs/STRIPS.md). Pure and deterministic: copy i of a
// racket always lands in the same spot with the same variant, so buying more never reshuffles the street.
// tools/art/strips.py → strip_image() is the reference; this matches it pixel for pixel.

export type Frame = [number, number, number, number];

export interface StripRacket {
  bg: string;
  sprites: string[];
  w: number;
  h: number;
  spacing: number;
  jitterX: number;
  jitterY: number;
  pad: number;
  sortByY: boolean;
}

export interface StripAtlas {
  stripHeight: number;
  baseline: number;
  tileWidth: number;
  frames: Record<string, Frame>;
  badges: string[];
  rackets: Record<string, StripRacket>;
}

export interface PlacedCopy {
  i: number;
  x: number;
  y: number;
  frame: string;
}

/** Native pixels kept free at the right end of a strip for the ×N chip. */
export const CHIP_ROOM = 18;

/** How tall a street row is meant to be (docs/STRIPS.md, docs/layout_strips.png). */
export interface StripFit {
  /** The row's strip height in CSS pixels at a 1× screen: 80 = ×2. */
  targetCss: number;
  /** Never draw smaller than this, whatever the pixel ratio: a zoomed-out browser (devicePixelRatio 0.9) must not
   *  halve the street. Only the short landscape layout allows ×1. */
  minScale: number;
}
export const FIT_FULL: StripFit = { targetCss: 80, minScale: 2 };
export const FIT_SHORT: StripFit = { targetCss: 60, minScale: 1 };

/** Device pixels per native pixel: the largest whole number whose `nativeH × scale` fits the row's strip height in
 *  device pixels, but never below the layout's minimum. */
export function stripScale(fit: StripFit, dpr: number, nativeH = 40): number {
  return Math.max(fit.minScale, Math.floor((fit.targetCss * dpr) / nativeH + 1e-6));
}

export function fnv1a32(text: string): number {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(text)) {
    h ^= b;
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** murmur3 fmix32: spreads every input byte over all 32 bits. */
export function mix32(h: number): number {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Python's round() (half to even), so the game matches the mockups exactly. */
export function roundHalfEven(v: number): number {
  const f = Math.floor(v);
  const d = v - f;
  if (d > 0.5) return f + 1;
  if (d < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
}

/**
 * The copies that fit on a strip `width` native pixels wide, in draw order (back to front when sortByY).
 * `shown` < `owned` means the street is full and the ×N chip shows.
 */
export function placeCopies(
  atlas: StripAtlas,
  id: string,
  owned: number,
  width: number,
): { placed: PlacedCopy[]; shown: number } {
  const R = atlas.rackets[id];
  if (!R) return { placed: [], shown: 0 };
  const placed: PlacedCopy[] = [];
  for (let i = 0; i < owned; i++) {
    const h = mix32(fnv1a32(`${id}:${i}`));
    const r1 = (h & 255) / 256 - 0.5;
    const r2 = ((h >>> 8) & 255) / 256 - 0.5;
    const r3 = ((h >>> 16) & 255) / 256;
    const x = R.pad + i * R.spacing + roundHalfEven(R.jitterX * r1);
    if (x + R.w > width - CHIP_ROOM) break;
    const y = atlas.baseline - R.h + 1 + roundHalfEven(R.jitterY * r2);
    placed.push({ i, x, y, frame: R.sprites[Math.floor(r3 * R.sprites.length)] });
  }
  const shown = placed.length;
  if (R.sortByY) placed.sort((a, b) => a.y - b.y || a.i - b.i);
  return { placed, shown };
}

/** How many copies fit before the street is full (independent of how many are owned). */
export function stripCapacity(atlas: StripAtlas, id: string, width: number): number {
  const R = atlas.rackets[id];
  if (!R) return 0;
  return placeCopies(atlas, id, Math.ceil(width / Math.max(1, R.spacing)) + 2, width).shown;
}
