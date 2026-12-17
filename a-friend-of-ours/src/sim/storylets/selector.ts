import type { Card, GameData } from '../../content/types';
import type { SimContext } from '../context';
import type { GameState } from '../state';
import { crewHasTrait } from '../helpers';
import { greedPoolOpen } from '../meters';
import { weightedPick } from '../rng';
import { evalCondition } from './conditions';

/** Pools only reachable from places and activities, never as office visits (§8.4, §11.1). */
// Side pools never walk in on their own: places and encounters draw them, and `letgo` cards come only from the
// follow-up queue (they need the ex-member's name and id in the visit's context).
export const SIDE_POOLS = new Set(['place', 'rival_encounter', 'contact', 'letgo']);

export function poolOpen(s: GameState, data: GameData, pool: string): boolean {
  const M = data.agencies.meters;
  switch (pool) {
    case 'opportunity':
    case 'exclusive':
      return greedPoolOpen(s, data, pool);
    case 'paranoid':
      return s.meters.anxiety >= M.anxiety.thresholds.paranoid;
    case 'disrespect':
      return s.meters.fear < M.fear.lowCrisis;
    case 'superstition':
      return crewHasTrait(s, 'Superstitious');
    default:
      return true;
  }
}

export function speakerAvailable(s: GameState, speaker: string): boolean {
  if (speaker.startsWith('generic:')) return true;
  const npc = s.npcs[speaker];
  return !npc || npc.status === 'active';
}

/** Everything but the `when` clause: chapter, once, cooldown, speaker, pool gates. */
export function cardBasicsOk(s: GameState, data: GameData, card: Card): boolean {
  if (card.chapter > s.chapter.id) return false;
  if (card.once && s.visits.seen[card.id]) return false;
  if ((s.visits.cooldownUntilDay[card.id] ?? 0) > s.clock.day) return false;
  if (!speakerAvailable(s, card.speaker)) return false;
  if (!poolOpen(s, data, card.pool)) return false;
  return true;
}

export function cardEligible(s: GameState, data: GameData, card: Card, roll: boolean): boolean {
  return cardBasicsOk(s, data, card) && evalCondition(s, data, card.when, { roll });
}

function isOfficeCard(card: Card): boolean {
  return !card.place && !SIDE_POOLS.has(card.pool);
}

/** The highest-priority story card that could walk in now (no chance rolls). */
export function readyStoryCard(s: GameState, ctx: SimContext): Card | null {
  let best: Card | null = null;
  for (const card of ctx.data.cards) {
    if (card.priority <= 0 || !isOfficeCard(card)) continue;
    if (best && card.priority <= best.priority) continue;
    if (cardEligible(s, ctx.data, card, false)) best = card;
  }
  return best;
}

function weightFor(s: GameState, ctx: SimContext, card: Card): number {
  const V = ctx.data.economy.visits;
  let w = card.weight;
  if (s.visits.recentPools.slice(0, 2).includes(card.pool)) w *= V.samePoolMult;
  if (s.visits.recentSpeakers.slice(0, 3).includes(card.speaker)) w *= V.sameSpeakerMult;
  return w;
}

/** Picks the next office visitor: story cards first, then a weighted draw (§8.4). */
export function pickOfficeCard(s: GameState, ctx: SimContext, exclude?: string): Card | null {
  const data = ctx.data;
  const story = readyStoryCard(s, ctx);
  if (story && story.id !== exclude) return story;
  const candidates: { item: Card; weight: number }[] = [];
  for (const card of data.cards) {
    if (card.priority > 0 || !isOfficeCard(card) || card.id === exclude) continue;
    if (!cardEligible(s, data, card, true)) continue;
    candidates.push({ item: card, weight: weightFor(s, ctx, card) });
  }
  return weightedPick(s, candidates);
}

export function pickFromPool(s: GameState, ctx: SimContext, pool: string, place: string | null): Card | null {
  const candidates: { item: Card; weight: number }[] = [];
  for (const card of ctx.data.cards) {
    if (place ? card.place !== place : card.pool !== pool) continue;
    if (!cardEligible(s, ctx.data, card, true)) continue;
    candidates.push({ item: card, weight: card.weight });
  }
  return weightedPick(s, candidates);
}
