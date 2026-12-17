// Asset lookup by manifest key (SPEC §16). Files are bundled by Vite (self-hosted, no outbound requests).
// Missing art falls back to a placeholder, missing audio to silence.
import manifest from '../assets/manifest.json';
import portraitAtlasJson from '../assets/art/player/portrait_parts.atlas.json';
import handAtlasJson from '../assets/art/player/hand_parts.atlas.json';
import mapAtlasJson from '../assets/art/map/sprites.atlas.json';
import type { GameData } from './content/types';

export interface ManifestEntry {
  key: string;
  file: string;
  w?: number;
  h?: number;
  kind: string;
  x?: number;
  y?: number;
  layer?: string;
  z?: number;
  slot?: string;
  atlas?: string;
}

export interface Part {
  x: number;
  y: number;
  w: number;
  h: number;
  dx: number;
  dy: number;
}
export interface PartAtlas {
  canvas: [number, number];
  order: string[];
  keyFormat: Record<string, string>;
  options: Record<string, unknown>;
  parts: Record<string, Part>;
}
export interface MapSprite {
  frames: [number, number, number, number][];
  fps: number;
  loop: boolean;
  anchor: [number, number];
}

export const portraitAtlas = portraitAtlasJson as unknown as PartAtlas;
export const handAtlas = handAtlasJson as unknown as PartAtlas;
export const mapAtlas = mapAtlasJson as unknown as { sprites: Record<string, MapSprite> };

const urls = import.meta.glob('../assets/{art,audio}/**/*.{png,mp3,ogg}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const sceneMeta = import.meta.glob('../assets/art/scenes/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, { w: number; h: number; headline?: [number, number, number, number] }>;

const entries = new Map<string, ManifestEntry>((manifest.assets as ManifestEntry[]).map((a) => [a.key, a]));

export function entry(key: string): ManifestEntry | undefined {
  return entries.get(key);
}

export function assetUrl(key: string): string | null {
  const e = entries.get(key);
  if (!e) return null;
  return urls[`../assets/${e.file}`] ?? null;
}

export function keysOfKind(kind: string): string[] {
  return [...entries.values()].filter((e) => e.kind === kind).map((e) => e.key);
}

export function sceneHeadlineRect(key: string): [number, number, number, number] | null {
  const e = entries.get(key);
  if (!e) return null;
  const meta = sceneMeta[`../assets/${e.file.replace(/\.png$/, '.json')}`];
  return meta?.headline ?? null;
}

const images = new Map<string, Promise<HTMLImageElement | null>>();

/** Loads (once) the image for a manifest key; resolves null when the file is missing. */
export function loadImage(key: string): Promise<HTMLImageElement | null> {
  let p = images.get(key);
  if (!p) {
    const url = assetUrl(key);
    p = url
      ? new Promise((resolve) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => resolve(null);
          img.src = url;
        })
      : Promise.resolve(null);
    images.set(key, p);
  }
  return p;
}

/** Portrait key for a card speaker: named NPC, generated template, or the generic civilian. */
export function speakerPortraitKey(data: GameData, speaker: string): string {
  if (speaker === 'exCrew') return 'portrait_crew_generic'; // a former crew member (Let go follow-ups)
  if (speaker.startsWith('generic:')) {
    const g = data.npcs.generated[speaker.slice(8)] as { portrait?: string } | undefined;
    return g?.portrait ?? 'portrait_civilian_generic';
  }
  const npc = data.npc.get(speaker) as { portrait?: string } | undefined;
  return npc?.portrait ?? 'portrait_civilian_generic';
}

/** The seated sprite that matches a portrait (seated_<same>), or null (notes, phones, the courier). */
export function seatedKeyFor(portraitKey: string): string | null {
  const k = portraitKey.replace(/^portrait_/, 'seated_');
  return entries.has(k) ? k : null;
}
