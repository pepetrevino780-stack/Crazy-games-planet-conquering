// Draws one racket strip into a canvas at an integer scale in device pixels: tiled street, one sprite per owned
// copy (placement.ts), pop-ins, a little idle life, dimmed closed copies and the CLOSED board after a raid. An empty
// street gets a ghost of its first copy.
import { placeCopies, type StripAtlas } from './placement';

export interface StripDraw {
  id: string;
  owned: number;
  /** Copies closed by a raid or shuttered for lack of turf: the newest ones are drawn dimmed. */
  inactive: number;
  /** Hang the CLOSED board over the newest copy (a raid is in force). */
  board: boolean;
  /** Integer device pixels per native pixel. */
  scale: number;
  now: number;
  /** Copy index → pop start time (ms, performance.now clock). */
  pops?: Map<number, number>;
  /** Idle life on (people bob, neon flickers); off with reduced motion. */
  life: boolean;
  /** The neon sprite that is dark for this frame, if any. */
  flickerIndex?: number;
}

/** Strips whose sprites are people (they bob) or neon fronts (they flicker). */
export const PEOPLE = new Set(['numbers', 'union_local', 'gun_running']);
export const NEON = new Set(['bar', 'nightclub', 'casino_hotel']);

export const POP_MS = 150;
const GHOST_ALPHA = 0.32;
const BOB_MS = 1500;

/** 3 × 5 pixel glyphs: the board only ever says CLOSED, so only these six letters exist. */
const GLYPHS: Record<string, string[]> = {
  C: ['.##', '#..', '#..', '#..', '.##'],
  L: ['#..', '#..', '#..', '#..', '###'],
  O: ['.#.', '#.#', '#.#', '#.#', '.#.'],
  S: ['.##', '#..', '.#.', '..#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'],
};

function popOffset(t: number): number {
  if (t < 0.6) return -Math.round(6 * (1 - t / 0.6) ** 2);
  if (t < 0.8) return -1;
  return 0;
}

function drawBoard(g: CanvasRenderingContext2D, cx: number, top: number): void {
  const word = 'CLOSED';
  const w = word.length * 4 + 3;
  const h = 9;
  const x0 = Math.round(cx - w / 2);
  g.fillStyle = '#2a1c12';
  g.fillRect(x0 + 3, top - 3, 1, 3); // the strings it hangs from
  g.fillRect(x0 + w - 4, top - 3, 1, 3);
  g.fillRect(x0, top, w, h);
  g.fillStyle = '#efe3c2';
  g.fillRect(x0 + 1, top + 1, w - 2, h - 2);
  g.fillStyle = '#b0302a';
  [...word].forEach((ch, n) => {
    GLYPHS[ch].forEach((row, yy) => {
      for (let xx = 0; xx < 3; xx++) if (row[xx] === '#') g.fillRect(x0 + 2 + n * 4 + xx, top + 2 + yy, 1, 1);
    });
  });
}

function sparkle(g: CanvasRenderingContext2D, x: number, y: number, w: number, t: number): void {
  g.fillStyle = t < 0.65 ? '#ffe9a0' : '#d4a64a';
  const d = Math.round(t * 3);
  g.fillRect(x - 1 - d, y + 3, 1, 1);
  g.fillRect(x + w + d, y + 5, 1, 1);
  g.fillRect(x + Math.floor(w / 2), y - 2 - d, 1, 1);
  if (t < 0.8) g.fillRect(x + 2, y - 1 - d, 1, 1);
}

/**
 * Paints the whole canvas (its width in device pixels decides how many copies fit) and returns how many copies
 * are on the street. Pops that have finished are removed from `opts.pops`.
 */
export function drawStrip(
  canvas: HTMLCanvasElement,
  sheet: HTMLImageElement,
  atlas: StripAtlas,
  o: StripDraw,
): number {
  const g = canvas.getContext('2d');
  const R = atlas.rackets[o.id];
  if (!g || !R) return 0;
  const k = o.scale;
  const width = Math.floor(canvas.width / k);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.imageSmoothingEnabled = false;
  g.setTransform(k, 0, 0, k, 0, 0);
  const [bx, by, bw, bh] = atlas.frames[R.bg];
  for (let x = 0; x < canvas.width / k; x += bw) g.drawImage(sheet, bx, by, bw, bh, x, 0, bw, bh);

  if (o.owned === 0) {
    // An empty street shows a faint ghost of the first copy where it will stand (StripCanvas adds "Buy your first").
    const ghost = placeCopies(atlas, o.id, 1, width).placed[0];
    if (ghost) {
      const [fx, fy, fw, fh] = atlas.frames[ghost.frame];
      g.globalAlpha = GHOST_ALPHA;
      g.drawImage(sheet, fx, fy, fw, fh, ghost.x, ghost.y, fw, fh);
      g.globalAlpha = 1;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    return 0;
  }
  const { placed, shown } = placeCopies(atlas, o.id, o.owned, width);
  // The newest active-looking copy carries the board; the newest `inactive` copies are dimmed.
  const firstDim = Math.max(0, Math.min(shown, o.owned - o.inactive));
  const people = o.life && PEOPLE.has(o.id);
  let newest: { x: number; y: number } | null = null;
  for (const p of placed) {
    let y = p.y;
    let alpha = p.i >= firstDim ? 0.42 : 1;
    const start = o.pops?.get(p.i);
    let t = 1;
    if (start !== undefined) {
      t = (o.now - start) / POP_MS;
      if (t < 0) continue; // its turn in a ×10 cascade has not come yet
      if (t >= 1) o.pops?.delete(p.i);
      else y += popOffset(t);
    }
    if (people && (o.now / BOB_MS + p.i * 0.37) % 1 < 0.16) y -= 1;
    if (o.flickerIndex === p.i) alpha *= 0.55;
    const [fx, fy, fw, fh] = atlas.frames[p.frame];
    g.globalAlpha = alpha;
    g.drawImage(sheet, fx, fy, fw, fh, p.x, y, fw, fh);
    g.globalAlpha = 1;
    if (t < 1 && t > 0.25) sparkle(g, p.x, y, fw, t);
    if (p.i === shown - 1) newest = { x: p.x + fw / 2, y: p.y };
  }
  if (o.board && newest) drawBoard(g, newest.x, Math.max(2, newest.y + 4));
  g.setTransform(1, 0, 0, 1, 0, 0);
  return shown;
}
