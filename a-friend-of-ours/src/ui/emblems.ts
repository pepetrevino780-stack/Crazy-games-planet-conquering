// Family emblems (0.4.0 §6): a 7 × 7 pixel glyph per family, drawn in code until art keyed emblem_<family> exists.
// The map paints them on each block a family holds; the legend and the Families panel show the same glyph.
// f = the family's color (lightened so it reads on the dark map), k = ink, c = cream, . = clear.
import { assetUrl } from '../assets';
import { data } from '../store';

const GLYPHS: Record<string, string[]> = {
  // An F on a shield: the old family.
  ferro: ['fffffff', 'fkccckf', 'fkckkkf', 'fkcckkf', 'fkckkkf', 'fkckkkf', '.fffff.'],
  // A diamond: new money and the nightlife.
  bellini: ['fffffff', 'fkkckkf', 'fkccckf', 'fcccccf', 'fkccckf', 'fkkckkf', 'fffffff'],
  // A sun: the border town.
  varela: ['fffffff', 'fckckcf', 'fkccckf', 'fcccccf', 'fkccckf', 'fckckcf', 'fffffff'],
  // A wheel: the motorcycle club.
  saints: ['fffffff', 'fkccckf', 'fckckcf', 'fcccccf', 'fckckcf', 'fkccckf', 'fffffff'],
};

export const EMBLEM_SIZE = 7;

export function emblemKey(faction: string): string {
  return `emblem_${faction}`;
}

export function hasEmblem(faction: string): boolean {
  return !!GLYPHS[faction];
}

/** The family's color as 0xRRGGBB, lifted toward cream so a dark family color still reads on the map. */
export function emblemColor(faction: string): number {
  const hex = data.faction.get(faction as 'ferro')?.color ?? '#8a8f9e';
  const n = parseInt(hex.slice(1), 16);
  const lift = (v: number) => Math.round(v + (255 - v) * 0.45);
  return (lift((n >> 16) & 255) << 16) | (lift((n >> 8) & 255) << 8) | lift(n & 255);
}

const INK = 0x0b0b0b;
const CREAM = 0xefe3c2;

/** Calls `px` for every painted pixel of the glyph. */
export function eachEmblemPixel(faction: string, px: (x: number, y: number, color: number) => void): void {
  const rows = GLYPHS[faction];
  if (!rows) return;
  const f = emblemColor(faction);
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === 'f') px(x, y, f);
      else if (ch === 'k') px(x, y, INK);
      else if (ch === 'c') px(x, y, CREAM);
    }),
  );
}

const urls = new Map<string, string>();

/** A data URL for <img>: the art if it exists, else the glyph drawn once on a canvas. */
export function emblemUrl(faction: string): string | null {
  const art = assetUrl(emblemKey(faction));
  if (art) return art;
  if (!GLYPHS[faction] || typeof document === 'undefined') return null;
  const hit = urls.get(faction);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = EMBLEM_SIZE;
  c.height = EMBLEM_SIZE;
  const g = c.getContext('2d');
  if (!g) return null;
  eachEmblemPixel(faction, (x, y, color) => {
    g.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
    g.fillRect(x, y, 1, 1);
  });
  const url = c.toDataURL();
  urls.set(faction, url);
  return url;
}
