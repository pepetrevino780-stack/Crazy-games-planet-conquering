// UI-only state: modal queue, toasts, flashes, story overlays, sheets. Never part of the save.
import { signal } from '@preact/signals';
import type { AgencyId, LocalizedText } from '../content/types';
import type { WarResult } from '../sim/state';
import type { WeekSummary } from '../sim/context';
import type { OfflineReport } from '../sim/offline';
import type { BuyMode } from '../sim/economy';
import { screenFlashAllowed } from './flashrate';

export type ModalSpec =
  | { kind: 'settings' }
  | { kind: 'credits' }
  | { kind: 'away'; report: OfflineReport }
  | { kind: 'rest' }
  | { kind: 'rankUp'; rank: number }
  | { kind: 'raid'; agency: AgencyId; businessId: string | null; copies: number; cashLost: number }
  | { kind: 'crisis'; agency: AgencyId; crisisId: string; detail?: string }
  | { kind: 'news' }
  | { kind: 'war'; result: WarResult }
  | { kind: 'week'; summary: WeekSummary }
  | { kind: 'chapterEnd' }
  | { kind: 'silence' }
  | { kind: 'ending'; id: string }
  | { kind: 'meter'; id: string }
  | { kind: 'rival'; rivalId: string }
  | { kind: 'bribes'; agencies?: AgencyId[] }
  | { kind: 'hire'; roles?: string[] }
  | { kind: 'shop'; shop: 'luxury' | 'pets'; items?: string[] }
  | { kind: 'npc'; npcId: string }
  | { kind: 'earner'; npcId: string }
  | { kind: 'letgo'; npcId: string }
  | { kind: 'goals' }
  | { kind: 'howto' }
  | { kind: 'confirm'; title: string; text: string; yes: string; onYes: () => void; danger?: boolean };

/** Modals shown one at a time, first in first out. */
export const modals = signal<ModalSpec[]>([]);

export function openModal(m: ModalSpec): void {
  // One of each informational kind at a time (two raids in a row stack into the queue, settings never duplicates).
  const single =
    m.kind === 'settings' ||
    m.kind === 'credits' ||
    m.kind === 'news' ||
    m.kind === 'goals' ||
    m.kind === 'howto';
  if (single && modals.value.some((x) => x.kind === m.kind)) return;
  modals.value = [...modals.value, m];
}

/** Shows `m` on top of whatever is open (closing it goes back there): a picker opened from inside a sheet. */
export function openModalOnTop(m: ModalSpec): void {
  modals.value = [m, ...modals.value];
}

export function closeModal(): ModalSpec | undefined {
  const [first, ...rest] = modals.value;
  modals.value = rest;
  return first;
}

export interface Toast {
  id: number;
  text: string;
  tone?: 'good' | 'bad';
}
export const toasts = signal<Toast[]>([]);
let toastId = 0;
/** At most two at a time (the newest push the oldest out), each gone after ~4 s. See toasts.tsx for where. */
export function toast(text: string, tone?: 'good' | 'bad', ms = 4000): void {
  const id = ++toastId;
  toasts.value = [...toasts.value.slice(-1), { id, text, tone }];
  setTimeout(() => {
    toasts.value = toasts.value.filter((x) => x.id !== id);
  }, ms);
}

export const flash = signal<{ id: number; tone: 'red' | 'gold' } | null>(null);
let lastFlashAt: number | null = null;
/** A full-screen flash; one that would start within FLASH.screenFlashGapMs of the last is dropped (flashrate.ts). */
export function doFlash(tone: 'red' | 'gold'): void {
  const id = Date.now();
  if (!screenFlashAllowed(lastFlashAt, id)) return;
  lastFlashAt = id;
  flash.value = { id, tone };
  setTimeout(() => {
    if (flash.value?.id === id) flash.value = null;
  }, 700);
}

/** A full-screen story overlay: origin intro panels, a key beat's scene, the chapter end. */
export interface StorySpec {
  art: string; // manifest key (scene_*)
  panels: LocalizedText[];
  /** Called when the last panel is dismissed; natural break for a midgame ad. */
  done?: () => void;
}
export const story = signal<StorySpec | null>(null);

export const buyMode = signal<BuyMode>(1);
/** Business rows that just got bought (row flash) or raided (CLOSED board). */
export const rowFx = signal<Record<string, { kind: 'buy' | 'raid'; at: number }>>({});
export function markRow(id: string, kind: 'buy' | 'raid'): void {
  rowFx.value = { ...rowFx.value, [id]: { kind, at: Date.now() } };
}

/** Meters that just crossed a threshold shake for a moment. */
export const shaking = signal<Record<string, number>>({});
export function shake(id: string): void {
  shaking.value = { ...shaking.value, [id]: Date.now() };
}

/** City selection: a place panel or a block (attack/garrison) panel. */
export const citySel = signal<{ kind: 'place'; id: string } | { kind: 'block'; id: string } | null>(null);

export const hqPage = signal<'office' | 'lifestyle' | 'pets' | 'wardrobe' | 'bribes' | 'hustle'>('office');

/** Fresh headline for the news box slide-in. */
export const newsFresh = signal(0);

export const showDebug = signal(false);

/** Desk scene area: the office (hustle clicks) or the operation (every owned street). */
export const sceneView = signal<'office' | 'operation'>('office');

/**
 * The landscape visit box that could not show all of itself under the visitor's shoulders: it opens in the right
 * column instead. Keyed by visit and window size, so a new visitor or a resize tries the office again.
 */
export const visitDocked = signal<string | null>(null);
