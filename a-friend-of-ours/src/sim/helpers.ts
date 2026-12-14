import type { AgencyId, GameData, LocalizedText, MeterId } from '../content/types';
import type { SimContext } from './context';
import type { GameState, NpcState, RetentionState } from './state';

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const now = (s: GameState) => s.clock.activeMs;

/** The retention state (docs/RETENTION.md), created on first use so older saves need no migration. */
export function retention(s: GameState): RetentionState {
  return (s.retention ??= { tipoff: null, tipoffAtMs: {}, tipoffs: 0, memory: [] });
}

export function addMeter(s: GameState, id: MeterId, delta: number, data?: GameData): void {
  let d = delta;
  if (id === 'fear' && d > 0 && data) d *= factionPerk(s, data, 'fearGainMult', 1);
  s.meters[id] = clamp(s.meters[id] + d, 0, 100);
}

export function addSuspicion(s: GameState, a: AgencyId, delta: number): void {
  s.suspicion[a] = clamp(s.suspicion[a] + delta, 0, 100);
}

/** Respect gains are boosted by the Ferro family and the Exile; losses are never softened. */
export function addRespect(s: GameState, data: GameData, delta: number): void {
  if (delta > 0) delta *= respectMult(s, data);
  s.respect = Math.max(0, s.respect + delta);
}

export function respectMult(s: GameState, data: GameData): number {
  const origin = data.origin.get(s.player.originId);
  let m = factionPerk(s, data, 'respectGainMult', 1) * (origin?.perks.respectGainMult ?? 1);
  for (const npc of activeCrew(s)) for (const t of npc.traits) m *= data.trait.get(t)?.respectGainMult ?? 1;
  return m;
}

export function factionPerk(s: GameState, data: GameData, key: string, fallback: number): number {
  const f = s.player.factionId ? data.faction.get(s.player.factionId) : undefined;
  return f?.perks[key] ?? fallback;
}

export function addCash(s: GameState, delta: number, countAsEarnings = true): void {
  s.cash = Math.max(0, s.cash + delta);
  if (delta > 0 && countAsEarnings) {
    s.lifetimeEarnings += delta;
    s.week.earned += delta;
  }
}

export function spend(s: GameState, amount: number): boolean {
  if (amount > s.cash + 1e-9) return false;
  s.cash = Math.max(0, s.cash - amount);
  return true;
}

/** A Herald line from data/strings (en and es), with params that may themselves be localized (0.4.0). */
export function newsFrom(
  data: GameData,
  key: string,
  params: Record<string, string | number | LocalizedText> = {},
): LocalizedText {
  const fill = (lang: 'en' | 'es') =>
    (data.strings[lang][key] ?? data.strings.en[key] ?? key).replace(/\{(\w+)\}/g, (m, k: string) => {
      const v = params[k];
      if (v === undefined) return m;
      return typeof v === 'object' ? ((lang === 'es' ? v.es : undefined) ?? v.en) : String(v);
    });
  return { en: fill('en'), es: fill('es') };
}

export function pushNews(s: GameState, ctx: SimContext, text: LocalizedText): void {
  s.news.unshift({ day: s.clock.day, text });
  if (s.news.length > 30) s.news.length = 30;
  ctx.events.push({ type: 'news', text });
}

export function activeCrew(s: GameState): NpcState[] {
  return s.crew.map((id) => s.npcs[id]).filter((n): n is NpcState => !!n && n.status === 'active');
}

export function crewHasTrait(s: GameState, trait: string): boolean {
  return activeCrew(s).some((n) => n.traits.includes(trait));
}

export function hasItem(s: GameState, id: string): boolean {
  return s.lifestyle.officeItems.includes(id);
}

export function hasPet(s: GameState, id: string): boolean {
  return !!s.lifestyle.pets[id];
}

/** The rival entry that is the boss of the player's own family (not an enemy). */
export function bossRivalId(s: GameState, data: GameData): string | null {
  if (!s.player.factionId) return null;
  return data.faction.get(s.player.factionId)?.rivalId ?? null;
}

export function isEnemyFaction(s: GameState, owner: string): boolean {
  return owner !== 'player' && owner !== 'neutral' && owner !== s.player.factionId;
}

/**
 * The Kid can never be made (SPEC §7) but follows a parallel "top earner" path:
 * business unlocks follow the story beats instead of the rank.
 */
export function effectiveRank(s: GameState): number {
  if (s.flags.never_made) {
    if (s.chapter.beat >= 11 || s.flags.top_earner) return 2;
    if (s.chapter.beat >= 8) return 1;
    return 0;
  }
  return s.player.rankIndex;
}

export function blocksOwned(s: GameState): string[] {
  return Object.keys(s.blocks).filter((id) => s.blocks[id].owner === 'player');
}

export function dayLength(data: GameData): number {
  return data.economy.dayLengthMs;
}

export function addTag(npc: NpcState, tag: string, untilDay?: number): void {
  npc.tags = npc.tags.filter((t) => t.tag !== tag);
  npc.tags.push(untilDay ? { tag, untilDay } : { tag });
}

export function npcName(s: GameState, data: GameData, id: string): string {
  const npc = s.npcs[id];
  if (npc?.name) return npc.name;
  const def = data.npc.get(id);
  return def?.name ?? id;
}
