// The strips sheet and its atlas (manifest key strips_sheet). Both are optional at build time: if either is
// missing the racket list falls back to the plain icon rows, so nothing breaks (docs/STRIPS.md).
import { signal } from '@preact/signals';
import { assetUrl, entry, loadImage } from '../../assets';
import type { Frame, StripAtlas } from './placement';

const found = import.meta.glob('../../../assets/art/strips/sheet.atlas.json', {
  eager: true,
  import: 'default',
}) as Record<string, unknown>;

export const stripAtlas: StripAtlas | null = (Object.values(found)[0] as StripAtlas | undefined) ?? null;

/** undefined while loading, null when the sheet is missing or failed to load. */
export const stripSheet = signal<HTMLImageElement | null | undefined>(undefined);

let started = false;
export function ensureStripSheet(): void {
  if (started) return;
  started = true;
  if (!stripAtlas || !assetUrl('strips_sheet')) {
    stripSheet.value = null;
    return;
  }
  void loadImage('strips_sheet').then((img) => (stripSheet.value = img));
}

/** True unless we know the art is missing (while loading, rows already take their final shape). */
export function stripsUsable(): boolean {
  ensureStripSheet();
  return !!stripAtlas && stripSheet.value !== null;
}

export function frameOf(key: string): Frame | null {
  return stripAtlas?.frames[key] ?? null;
}

/** CSS for a sheet frame drawn as an element background at an integer CSS scale (badges in the info chips). */
export function frameStyle(key: string, scale: number): Record<string, string> | null {
  const f = frameOf(key);
  const url = assetUrl('strips_sheet');
  const e = entry('strips_sheet');
  if (!f || !url || !e?.w || !e.h) return null;
  const [x, y, w, h] = f;
  return {
    width: `${w * scale}px`,
    height: `${h * scale}px`,
    backgroundImage: `url(${url})`,
    backgroundPosition: `${-x * scale}px ${-y * scale}px`,
    backgroundSize: `${e.w * scale}px ${e.h * scale}px`,
  };
}
