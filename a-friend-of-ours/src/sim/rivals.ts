import type { GameData, Owner } from '../content/types';
import type { SimContext } from './context';
import type { GameState, RivalMove, RivalState } from './state';
import * as F from './formulas';
import {
  activeCrew,
  addRespect,
  blocksOwned,
  bossRivalId,
  clamp,
  dayLength,
  newsFrom,
  pushNews,
  spend,
} from './helpers';
import { closeCopies } from './economy';
import { pick, rand } from './rng';
import { rivalAttack } from './turf';

export function rivalForFaction(s: GameState, data: GameData, owner: Owner | string): RivalState | null {
  const def = data.factions.rivals.find((r) => r.factionId === owner);
  return def ? (s.rivals[def.id] ?? null) : null;
}

export function rivalPhaseMult(s: GameState, data: GameData, owner: Owner | string): number {
  const r = rivalForFaction(s, data, owner);
  if (!r) return 1;
  return data.factions.ai.phaseStrengthMult[r.phase] ?? 1;
}

/**
 * A family's move on the map (0.4.0): kept for the Families panel (last few, newest first) and sent to the City
 * to ping the block. Only called from active play: rival AI never runs while the game is hidden or closed.
 */
export function recordMove(
  s: GameState,
  ctx: SimContext,
  faction: Owner | string,
  kind: RivalMove['kind'],
  blockId: string,
): void {
  const r = rivalForFaction(s, ctx.data, faction);
  if (!r) return;
  r.moves = [{ day: s.clock.day, kind, blockId }, ...(r.moves ?? [])].slice(
    0,
    ctx.data.factions.ai.movesKept,
  );
  ctx.events.push({ type: 'rivalMove', kind, faction: r.factionId, blockId });
}

/** End of a day: each family's strength, for the trend arrow. */
function noteStrength(s: GameState, data: GameData): void {
  for (const r of Object.values(s.rivals))
    r.history = [...(r.history ?? []), r.strength].slice(-data.factions.ai.historyDays);
}

export function factionBlocks(s: GameState, faction: string): string[] {
  return Object.keys(s.blocks).filter((id) => s.blocks[id].owner === faction);
}

export function factionStrength(s: GameState, faction: string): number {
  return factionBlocks(s, faction).reduce((a, id) => a + s.blocks[id].defenders, 0);
}

export function playerStrength(s: GameState): number {
  return s.soldiers + blocksOwned(s).reduce((a, id) => a + s.blocks[id].defenders, 0);
}

/** Clamped stat change; the Shepherd's patience running out starts The Silence (§10). */
export function addRivalStat(
  s: GameState,
  ctx: SimContext,
  rivalId: string,
  stat: string,
  delta: number,
): void {
  const r = s.rivals[rivalId];
  if (!r || !delta) return;
  const before = r.stats[stat] ?? 0;
  r.stats[stat] = clamp(before + delta, 0, 100);
  if (rivalId === 'shepherd' && stat === 'patience' && r.stats[stat] <= 0 && !s.silence) startSilence(s, ctx);
}

export function startSilence(s: GameState, ctx: SimContext): void {
  const data = ctx.data;
  const cfg = data.rival.get('shepherd')?.silence;
  if (!cfg) return;
  let closedId: string | undefined;
  if (cfg.closeRandomBusinessType) {
    const owned = data.economy.businesses.filter((b) => !b.front && (s.businesses[b.id]?.owned ?? 0) > 0);
    if (owned.length) {
      closedId = pick(s, owned).id;
      closeCopies(s, closedId, s.businesses[closedId].owned, (cfg.days * dayLength(data)) / 60000);
    }
  }
  s.silence = { untilDay: s.clock.day + cfg.days, closedId };
  s.flags.silence_active = true;
  pushNews(s, ctx, {
    en: 'SUPPLIERS IN THE FLATS SUDDENLY "OUT OF STOCK"',
    es: 'PROVEEDORES DE LOS BAJOS DE PRONTO "SIN EXISTENCIAS"',
  });
  ctx.events.push({ type: 'silence', on: true });
}

export function endSilence(s: GameState, ctx: SimContext): void {
  if (!s.silence) return;
  const closed = s.silence.closedId;
  if (closed && s.businesses[closed]) {
    s.businesses[closed].closedCopies = 0;
    s.businesses[closed].closedUntilMs = 0;
  }
  s.silence = null;
  s.flags.silence_active = false;
  s.flags.silence_survived = true;
  const sh = s.rivals.shepherd;
  if (sh) sh.stats.patience = Math.max(sh.stats.patience ?? 0, ctx.data.factions.ai.silenceEndPatience);
  ctx.events.push({ type: 'silence', on: false });
}

export function tributeCost(s: GameState, data: GameData): number {
  const pct = data.rival.get('shepherd')?.silence?.tributePctOfCash ?? 0.25;
  return Math.max(1000, s.cash * pct);
}

/** Ending The Silence early: cash, a block or a capo (§10). */
export function payTribute(s: GameState, ctx: SimContext, kind: 'cash' | 'block' | 'capo'): boolean {
  if (!s.silence) return false;
  if (kind === 'cash') {
    if (!spend(s, tributeCost(s, ctx.data))) return false;
  } else if (kind === 'block') {
    const owned = blocksOwned(s);
    if (owned.length <= 1) return false;
    const id = owned.sort((a, b) => s.blocks[a].defenders - s.blocks[b].defenders)[0];
    s.blocks[id] = { owner: 'ferro', defenders: Math.max(3, s.blocks[id].defenders), safehouse: false };
  } else {
    const capo = activeCrew(s).find((n) => n.role === 'capo');
    if (!capo) return false;
    capo.status = 'gone';
    s.crew = s.crew.filter((id) => id !== capo.id);
  }
  endSilence(s, ctx);
  return true;
}

export function updatePhases(s: GameState, data: GameData): void {
  const A = data.factions.ai;
  for (const r of Object.values(s.rivals)) {
    const blocks = factionBlocks(s, r.factionId).length;
    r.strength = factionStrength(s, r.factionId);
    if (r.startBlocks === 0) continue;
    const ratio = blocks / r.startBlocks;
    r.phase =
      blocks === 0
        ? 'gone'
        : ratio >= A.phaseRisingRatio
          ? 'rising'
          : ratio <= A.phaseFallingRatio
            ? 'falling'
            : 'stable';
  }
}

export function traitAggression(data: GameData, r: RivalState): number {
  return r.traits.reduce((m, t) => m * (data.factions.ai.traitAggression[t] ?? 1), 1);
}

/** `hidden`: a short tab switch being caught up. Defenders still regrow, but no family moves or attacks then. */
export function dailyRivals(s: GameState, ctx: SimContext, hidden = false): void {
  const data = ctx.data;
  const A = data.factions.ai;
  const boss = bossRivalId(s, data);
  // Rivals regrow their defenders and creep into neutral ground.
  for (const def of data.city.blocks) {
    const b = s.blocks[def.id];
    if (b.owner === 'player') continue;
    const regen = b.owner === 'neutral' ? data.city.war.neutralDefenderRegen : A.defenderRegenPerDay;
    if (b.defenders < def.startDefenders) b.defenders = Math.min(def.startDefenders, b.defenders + regen);
  }
  if (hidden) {
    updatePhases(s, data);
    noteStrength(s, data);
    if (s.silence && s.clock.day >= s.silence.untilDay) endSilence(s, ctx);
    return;
  }
  if (s.clock.day >= A.expandFromDay) {
    for (const r of Object.values(s.rivals)) {
      if (rand(s) >= A.expandChancePerDay) continue;
      const own = factionBlocks(s, r.factionId);
      const targets = own
        .flatMap((id) => data.block.get(id)?.neighbors ?? [])
        .filter((n) => s.blocks[n]?.owner === 'neutral');
      if (!targets.length) continue;
      const t = pick(s, [...new Set(targets)].sort());
      s.blocks[t] = { owner: r.factionId, defenders: 3, safehouse: false };
      recordMove(s, ctx, r.factionId, 'expand', t);
      const fname = data.faction.get(r.factionId)?.name ?? { en: r.factionId };
      pushNews(
        s,
        ctx,
        newsFrom(data, 'news.rival.expand', { family: fname, block: data.block.get(t)?.name ?? t }),
      );
    }
  }
  // Attacks on the player's blocks, once the story has introduced turf wars.
  if (s.flags.city_unlocked && s.chapter.beat >= A.attacksFromBeat && !s.war) {
    const ps = playerStrength(s);
    for (const r of Object.values(s.rivals)) {
      if (r.id === boss || r.factionId === s.player.factionId) continue;
      const def = data.rival.get(r.id);
      if (!def) continue;
      const targets = blocksOwned(s).filter((id) =>
        data.block.get(id)?.neighbors.some((n) => s.blocks[n]?.owner === r.factionId),
      );
      if (!targets.length) continue;
      const aggression = F.rivalAggression(
        def.baseAggression,
        traitAggression(data, r),
        ps,
        Math.max(1, factionStrength(s, r.factionId)),
      );
      const chance = Math.min(A.maxAttackChancePerDay, aggression * A.attackChanceMult);
      if (rand(s) < chance) {
        rivalAttack(s, ctx, r.factionId, pick(s, targets.sort()));
        break; // one fight a day is plenty
      }
    }
  }
  updatePhases(s, data);
  noteStrength(s, data);
  if (s.silence && s.clock.day >= s.silence.untilDay) endSilence(s, ctx);
}

export function weeklyRivals(s: GameState, ctx: SimContext): void {
  const data = ctx.data;
  const velvet = data.rival.get('velvet');
  if (velvet?.respectDrainPerWeek && bossRivalId(s, data) !== 'velvet' && s.rivals.velvet?.phase !== 'gone') {
    addRespect(s, data, -velvet.respectDrainPerWeek);
  }
}
