// Rival families on the map (0.4.0 §6), read-only views for the City: what a block gives and risks, which of your
// border blocks a family could take, how each family stands toward you. Every number comes from the rules the
// rival AI and the wars use (rivals.ts, turf.ts), so the panels can't promise what the game won't do.
import type { GameData, Owner } from '../content/types';
import * as F from './formulas';
import { lotsCapacity, lotsUsed } from './economy';
import { blocksOwned, bossRivalId, effectiveRank } from './helpers';
import { factionStrength, playerStrength, traitAggression } from './rivals';
import { rivalHitOdds } from './turf';
import type { GameState, RivalState } from './state';

export type Attitude = 'family' | 'distant' | 'calm' | 'wary' | 'hostile';

/** A family that can move against you: not your own family, still on the map. */
function hostileFamily(s: GameState, data: GameData, r: RivalState | undefined): r is RivalState {
  return !!r && r.factionId !== s.player.factionId && r.id !== bossRivalId(s, data) && r.phase !== 'gone';
}

function rivalOfFaction(s: GameState, faction: string): RivalState | undefined {
  return Object.values(s.rivals).find((r) => r.factionId === faction);
}

function attacksOpen(s: GameState, data: GameData): boolean {
  return !!s.flags.city_unlocked && s.chapter.beat >= data.factions.ai.attacksFromBeat;
}

/** Your blocks a family could take, with the worst odds against each (≥ ai.threatAt): time to add defenders. */
export function threatenedBlocks(
  s: GameState,
  data: GameData,
): Map<string, { faction: string; pRival: number }> {
  const out = new Map<string, { faction: string; pRival: number }>();
  if (!attacksOpen(s, data)) return out;
  for (const id of blocksOwned(s)) {
    const def = data.block.get(id);
    if (!def) continue;
    const owners = new Set(def.neighbors.map((n) => s.blocks[n]?.owner).filter((o): o is Owner => !!o));
    for (const o of owners) {
      if (!hostileFamily(s, data, rivalOfFaction(s, o))) continue;
      const odds = rivalHitOdds(s, data, o, id);
      if (!odds || odds.pRival < data.factions.ai.threatAt) continue;
      const cur = out.get(id);
      if (!cur || odds.pRival > cur.pRival) out.set(id, { faction: o, pRival: odds.pRival });
    }
  }
  return out;
}

/** The daily chance this family hits one of your blocks (the same sum dailyRivals rolls against). */
export function dailyAttackChance(s: GameState, data: GameData, r: RivalState): number {
  const def = data.rival.get(r.id);
  if (!def || !hostileFamily(s, data, r) || !attacksOpen(s, data)) return 0;
  const A = data.factions.ai;
  const aggression = F.rivalAggression(
    def.baseAggression,
    traitAggression(data, r),
    playerStrength(s),
    Math.max(1, factionStrength(s, r.factionId)),
  );
  return Math.max(0, Math.min(A.maxAttackChancePerDay, aggression * A.attackChanceMult));
}

export function bordersYou(s: GameState, data: GameData, faction: string): boolean {
  return blocksOwned(s).some((id) =>
    data.block.get(id)?.neighbors.some((n) => s.blocks[n]?.owner === faction),
  );
}

export function rivalAttitude(s: GameState, data: GameData, r: RivalState): Attitude {
  if (r.factionId === s.player.factionId || r.id === bossRivalId(s, data)) return 'family';
  if (!bordersYou(s, data, r.factionId)) return 'distant';
  const recent = (r.moves ?? []).some(
    (m) => (m.kind === 'took' || m.kind === 'attack') && s.clock.day - m.day <= 3,
  );
  const c = dailyAttackChance(s, data, r);
  const A = data.factions.ai.attitude;
  if (recent || c >= A.hostile) return 'hostile';
  return c >= A.wary ? 'wary' : 'calm';
}

/** Strength now minus strength a few days ago (ai.historyDays): the Families panel's trend arrow. */
export function strengthTrend(s: GameState, r: RivalState): number {
  const h = r.history ?? [];
  return h.length ? factionStrength(s, r.factionId) - h[0] : 0;
}

export interface BlockInfo {
  lots: number;
  respect: number;
  places: string[];
  capoBonusPct: number;
  rank: { rank: number; need: number; have: number } | null;
  borders: Owner[];
  /** The owner's whole strength (defenders on all its blocks), for a rival block. */
  ownerStrength: number | null;
  /** What a fight here adds: Cops and D.A. heat (warFallout). */
  heat: { cops: number; da: number };
  /** For your block: rackets that would stand idle if it were taken (lots you'd lose past your other room). */
  idleIfLost: number;
  threat: { faction: string; pRival: number } | null;
}

export function blockInfo(s: GameState, data: GameData, id: string): BlockInfo | null {
  const def = data.block.get(id);
  const b = s.blocks[id];
  if (!def || !b) return null;
  const W = data.city.war;
  const gate = data.factions.rankGates.find((g) => g.rank === effectiveRank(s) + 1 && g.blocks);
  const owned = blocksOwned(s).length;
  const borders = [...new Set(def.neighbors.map((n) => s.blocks[n]?.owner).filter((o): o is Owner => !!o))];
  const mine = b.owner === 'player';
  return {
    lots: def.lots,
    respect: W.respectPerWin * (1 + def.busyness),
    places: data.city.places.filter((p) => p.block === id).map((p) => p.id),
    capoBonusPct: Math.round((Number(data.role.get('capo')?.effect.districtIncomeMult ?? 1) - 1) * 100),
    rank: gate?.blocks ? { rank: gate.rank, need: gate.blocks, have: owned } : null,
    borders,
    ownerStrength: b.owner === 'player' || b.owner === 'neutral' ? null : factionStrength(s, b.owner),
    heat: { cops: W.copsPerWar * (1 + def.busyness), da: W.daPerBusyness * def.busyness },
    idleIfLost: mine ? Math.max(0, lotsUsed(s, data) - (lotsCapacity(s, data) - def.lots)) : 0,
    threat: mine ? (threatenedBlocks(s, data).get(id) ?? null) : null,
  };
}
