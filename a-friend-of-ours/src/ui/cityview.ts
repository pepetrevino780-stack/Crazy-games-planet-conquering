// The City map's view (0.4.0): the zoom level and the map point at the middle. The Phaser scene applies it and
// writes back what the player does on the map (drag, wheel, pinch, double-tap); the zoom buttons and the minimap
// change it from the HTML side. It is remembered across tabs, rotations and sessions (a UI preference, not save
// data), so a player who left the map zoomed on the Flats finds it there again.
import { signal } from '@preact/signals';
import { data } from '../store';
import { storage } from '../platform';
import { clampLevel, type ViewState } from '../scenes/cityZoom';

/** NaN centre = the middle of the map. */
export const cityView = signal<ViewState>({ level: 1, cx: NaN, cy: NaN });

/** What the scene shows right now, in map pixels (for the minimap frame and the zoom buttons). */
export const cityViewport = signal<{ x: number; y: number; w: number; h: number; zoom: number } | null>(null);

let loaded = false;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

export function loadCityView(): ViewState {
  if (loaded) return cityView.value;
  loaded = true;
  try {
    const raw = storage().getItem(data.city.view.storageKey);
    const v = raw ? (JSON.parse(raw) as Partial<ViewState>) : null;
    if (v && typeof v.level === 'number')
      cityView.value = {
        level: clampLevel(v.level, data.city.view.levels),
        cx: typeof v.cx === 'number' ? v.cx : NaN,
        cy: typeof v.cy === 'number' ? v.cy : NaN,
      };
  } catch {
    /* unreadable: start at fit */
  }
  return cityView.value;
}

export function setCityView(v: ViewState): void {
  const cur = cityView.value;
  if (cur.level === v.level && cur.cx === v.cx && cur.cy === v.cy) return;
  cityView.value = v;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const { level, cx, cy } = cityView.value;
      storage().setItem(data.city.view.storageKey, JSON.stringify({ level, cx, cy }));
    } catch {
      /* storage blocked: the view lasts for this session */
    }
  }, 400);
}

export function zoomLevels(): number {
  return data.city.view.levels.length;
}

/** +1 / −1 level, keeping the middle of the view. */
export function stepZoom(delta: number): void {
  const v = cityView.value;
  setCityView({ ...v, level: clampLevel(v.level + delta, data.city.view.levels) });
}

export function fitView(): void {
  setCityView({ level: 1, cx: NaN, cy: NaN });
}

/** Centres the view on a map point (the minimap's tap). */
export function lookAt(cx: number, cy: number): void {
  setCityView({ ...cityView.value, cx, cy });
}
