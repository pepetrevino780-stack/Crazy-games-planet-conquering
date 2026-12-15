// City map zoom math (0.4.0): every zoom is a whole number of device pixels per map pixel, and per texel of the
// map art too, so a 2× detailed map (768×560) drops in with no code change. No Phaser here: it is unit-tested.
import type { CityView } from '../content/types';

/** The map in its own units: native map pixels (data.city.map.native), and texels of the art per map pixel. */
export interface MapGeom {
  w: number;
  h: number;
  r: number;
}

/** What the player chose: a zoom level (1 = fit) and the map point at the middle of the view. */
export interface ViewState {
  level: number;
  cx: number;
  cy: number;
}

/** Texels of the map art per native map pixel, from the size the manifest gives (1 now, 2 for a 2× map). */
export function artRatio(native: [number, number], art: { w?: number; h?: number } | undefined): number {
  const r = art?.w ? art.w / native[0] : 1;
  return r >= 1 ? Math.round(r) : 1;
}

/** The largest zoom that shows the whole map: an integer number of device px per texel, times the texel ratio. */
export function fitZoom(viewW: number, viewH: number, g: MapGeom): number {
  const t = Math.floor(Math.min(viewW / (g.w * g.r), viewH / (g.h * g.r)));
  return Math.max(1, t) * g.r;
}

export function clampLevel(level: number, levels: number[]): number {
  return Math.max(1, Math.min(levels.length, Math.round(level) || 1));
}

/** Device px per map px at a level: the fit zoom times that level's multiplier, so always an integer. */
export function zoomAt(level: number, levels: number[], fit: number): number {
  return fit * levels[clampLevel(level, levels) - 1];
}

/** Keeps the view on the map: centred when the map fits that way, edges clamped when zoomed in. */
export function clampCenter(
  cx: number,
  cy: number,
  zoom: number,
  viewW: number,
  viewH: number,
  g: MapGeom,
): { cx: number; cy: number } {
  const vw = viewW / zoom;
  const vh = viewH / zoom;
  const fix = (c: number, v: number, size: number) =>
    v >= size || !Number.isFinite(c) ? size / 2 : Math.min(size - v / 2, Math.max(v / 2, c));
  return { cx: fix(cx, vw, g.w), cy: fix(cy, vh, g.h) };
}

/** The new centre that keeps the map point under (px, py) still while the zoom goes from z0 to z1. */
export function zoomAround(
  cx: number,
  cy: number,
  z0: number,
  z1: number,
  px: number,
  py: number,
  viewW: number,
  viewH: number,
): { cx: number; cy: number } {
  const dx = px - viewW / 2;
  const dy = py - viewH / 2;
  return { cx: cx + dx / z0 - dx / z1, cy: cy + dy / z0 - dy / z1 };
}

/** The map rectangle a view shows (for the minimap's frame). */
export function viewRect(
  cx: number,
  cy: number,
  zoom: number,
  viewW: number,
  viewH: number,
  g: MapGeom,
): { x: number; y: number; w: number; h: number } {
  const w = Math.min(g.w, viewW / zoom);
  const h = Math.min(g.h, viewH / zoom);
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

export type DetailLayer = keyof CityView['detail'];

/** Which layers show at a level: fit has districts, owners and markers; closer adds names, then street life. */
export function detailAt(level: number, view: CityView): Record<DetailLayer, boolean> {
  const out = {} as Record<DetailLayer, boolean>;
  for (const k of Object.keys(view.detail) as DetailLayer[]) out[k] = level >= view.detail[k];
  return out;
}
