import type { BusinessDef, GameData } from '../content/types';
import type { SimContext } from './context';
import type { GameState } from './state';
import * as F from './formulas';
import { wageMult } from './prices';
import {
  activeCrew,
  addCash,
  addRespect,
  blocksOwned,
  effectiveRank,
  factionPerk,
  now,
  spend,
} from './helpers';

export type BuyMode = 1 | 10 | 'max';

export interface BizRow {
  def: BusinessDef;
  owned: number;
  active: number;
  closed: number;
  shuttered: number;
  upgrades: number;
  upgradesAvailable: number;
  mult: number;
  gross: number;
  skim: number;
  unlocked: boolean;
  lockReason: string | null;
}

export interface EconomySnapshot {
  rows: BizRow[];
  byId: Map<string, BizRow>;
  gross: number;
  skim: number;
  wagesPerDay: number;
  upkeepPerDay: number;
  netPerSec: number;
  lotsUsed: number;
  capacity: number;
  globalMult: number;
  clickValue: number;
}

export function lockReason(s: GameState, _data: GameData, def: BusinessDef): string | null {
  const u = def.unlock;
  if (u.chapter !== undefined && s.chapter.id < u.chapter) return `chapter:${u.chapter}`;
  // A story unlock ({ "unlock": id }) opens a racket early, whatever the rank.
  if (s.unlocked[def.id]) return null;
  if (u.faction && s.player.factionId !== u.faction) return `faction:${u.faction}`;
  if (u.rank !== undefined && effectiveRank(s) < u.rank) return `rank:${u.rank}`;
  if (u.flag && !s.flags[u.flag]) return `flag:${u.flag}`;
  return null;
}

export function lotsCapacity(s: GameState, data: GameData): number {
  return blocksOwned(s).reduce((sum, id) => sum + (data.block.get(id)?.lots ?? data.economy.lotsPerBlock), 0);
}

export function lotsUsed(s: GameState, data: GameData): number {
  return data.economy.businesses.reduce((sum, b) => sum + (s.businesses[b.id]?.owned ?? 0) * b.lots, 0);
}

export function boostMult(s: GameState): number {
  return s.boosts.reduce((m, b) => m * b.mult, 1);
}

export function greedIncomeMult(s: GameState, data: GameData): number {
  let m = 1;
  for (const b of data.agencies.meters.greed.bonuses)
    if (b.incomeMult && s.meters.greed >= b.at) m *= b.incomeMult;
  return m;
}

/** Capos run a district: their bonus scales with the share of your blocks in that district. */
export function capoMult(s: GameState, data: GameData): number {
  const owned = blocksOwned(s);
  if (!owned.length) return 1;
  const capo = data.role.get('capo');
  const per = Number(capo?.effect.districtIncomeMult ?? 1.15) - 1;
  let bonus = 0;
  for (const npc of activeCrew(s)) {
    if (npc.role !== 'capo' || !npc.districtId) continue;
    const share = owned.filter((id) => data.block.get(id)?.district === npc.districtId).length / owned.length;
    bonus += per * share;
  }
  return 1 + bonus;
}

export function globalMult(s: GameState, data: GameData): number {
  const origin = data.origin.get(s.player.originId);
  const anx = data.agencies.meters.anxiety;
  const silence = data.rival.get('shepherd')?.silence;
  let m = greedIncomeMult(s, data) * boostMult(s) * capoMult(s, data);
  m *= origin?.perks.incomeMult ?? 1;
  m *= factionPerk(s, data, 'incomeMult', 1);
  if (s.meters.anxiety >= anx.thresholds.penalty) m *= anx.penaltyIncomeMult;
  if (s.silence && silence) m *= silence.incomeMult;
  return m;
}

function earnerMult(s: GameState, data: GameData, id: string): number {
  const role = data.role.get('earner');
  const per = Number(role?.effect.assignBusinessIncomeMult ?? 1.25);
  let m = 1;
  for (const npc of activeCrew(s)) {
    if (npc.role !== 'earner' || npc.assignment !== id) continue;
    m *= per;
    for (const t of npc.traits) m *= data.trait.get(t)?.incomeMult ?? 1;
  }
  return m;
}

/** Who skims which row: earners skim what they run, muscle skims the protection routes. */
function skimShare(s: GameState, data: GameData, id: string): number {
  const L = data.crew.loyalty;
  let pct = 0;
  for (const npc of activeCrew(s)) {
    if (npc.loyalty >= L.skimBelow) continue;
    const target = npc.role === 'earner' ? npc.assignment : npc.role === 'muscle' ? 'protection' : null;
    if (target !== id) continue;
    let mult = 1;
    for (const t of npc.traits) mult *= data.trait.get(t)?.skimMult ?? 1;
    pct += L.skimPct * mult;
  }
  return Math.min(0.9, pct);
}

export function wagesPerDay(s: GameState, data: GameData): number {
  const scale = F.wageScale(
    s.lifetimeEarnings,
    data.economy.wageScaling.divisor,
    data.economy.wageScaling.exponent,
  );
  let total = 0;
  const seen: Record<string, number> = {};
  for (const npc of activeCrew(s)) {
    const role = data.role.get(npc.role ?? 'muscle');
    if (!role) continue;
    // Each extra member of a role is paid more than the one before (escalation.hire.wageGrowth).
    const index = (seen[role.id] = (seen[role.id] ?? -1) + 1);
    let mult = wageMult(data, index);
    for (const t of npc.traits) mult *= data.trait.get(t)?.wageMult ?? 1;
    total += role.wagePerDay * mult;
  }
  return total * scale;
}

export function upkeepPerDay(s: GameState, data: GameData): number {
  let total = 0;
  for (const id of Object.keys(s.lifestyle.pets)) total += data.pet.get(id)?.upkeepPerDay ?? 0;
  for (const id of s.lifestyle.officeItems) total += data.item.get(id)?.upkeepPerDay ?? 0;
  return total;
}

export function clickStats(s: GameState, data: GameData): { flat: number; pct: number } {
  let flat = 0;
  let pct = 0;
  for (const u of data.economy.click.upgrades) {
    if (!s.unlocked[`click:${u.id}`]) continue;
    flat += u.effect.flat ?? 0;
    pct += u.effect.pct ?? 0;
  }
  return { flat, pct };
}

export function computeEconomy(s: GameState, data: GameData): EconomySnapshot {
  const gm = globalMult(s, data);
  const nightlife = factionPerk(s, data, 'nightlifeIncomeMult', 1);
  const capacity = lotsCapacity(s, data);
  const used = lotsUsed(s, data);
  let overflow = Math.max(0, used - capacity);
  const rows: BizRow[] = [];
  // Cheapest rackets are shuttered first when territory is lost (SPEC §5.2).
  const ordered = [...data.economy.businesses].sort((a, b) => a.baseCost - b.baseCost);
  for (const def of ordered) {
    const b = s.businesses[def.id] ?? { owned: 0, upgrades: 0, closedUntilMs: 0, closedCopies: 0 };
    const closed = Math.min(b.owned, b.closedCopies);
    let shuttered = 0;
    if (overflow > 0 && b.owned - closed > 0) {
      shuttered = Math.min(b.owned - closed, Math.ceil(overflow / def.lots));
      overflow -= shuttered * def.lots;
    }
    const active = Math.max(0, b.owned - closed - shuttered);
    const mult = gm * earnerMult(s, data, def.id) * (def.nightlife ? nightlife : 1);
    const gross = F.businessIncome(active, def.baseIncome, b.upgrades, mult, data.economy.upgrade.incomeMult);
    const skim = gross * skimShare(s, data, def.id);
    const reason = lockReason(s, data, def);
    rows.push({
      def,
      owned: b.owned,
      active,
      closed,
      shuttered,
      upgrades: b.upgrades,
      upgradesAvailable: F.upgradesAvailable(b.owned, upgradeThresholds(def, data)),
      mult,
      gross,
      skim,
      unlocked: reason === null,
      lockReason: reason,
    });
  }
  const gross = rows.reduce((a, r) => a + r.gross, 0);
  const skim = rows.reduce((a, r) => a + r.skim, 0);
  const wages = wagesPerDay(s, data);
  const upkeep = upkeepPerDay(s, data);
  const daySec = data.economy.dayLengthMs / 1000;
  const click = clickStats(s, data);
  return {
    rows,
    byId: new Map(rows.map((r) => [r.def.id, r])),
    gross,
    skim,
    wagesPerDay: wages,
    upkeepPerDay: upkeep,
    netPerSec: gross - skim - (wages + upkeep) / daySec,
    lotsUsed: used,
    capacity,
    globalMult: gm,
    clickValue: F.clickValue(click.flat + data.economy.click.flat - 1, 1, gross, click.pct),
  };
}

/** What one racket actually brings in per second: its gross minus what the crew skims off it. */
export function rowIncome(row: BizRow): number {
  return row.gross - row.skim;
}

export interface IncomeSummary {
  /** Rackets after skim, per second: the "+$/s" every screen shows (cash panel, Operation header). */
  incomePerSec: number;
  /** Wages and upkeep, paid daily, spread per second. */
  costsPerSec: number;
  /** income − costs: what the cash actually grows by while idle. Equals EconomySnapshot.netPerSec. */
  netPerSec: number;
  wagesPerDay: number;
  upkeepPerDay: number;
  /** Owned copies across all rackets. */
  copies: number;
}

/** The one income selector: the cash panel, the Operation header and the street chips all read from here, so
 *  the numbers can never disagree. */
export function incomeSummary(econ: EconomySnapshot, data: GameData): IncomeSummary {
  const incomePerSec = econ.rows.reduce((a, r) => a + rowIncome(r), 0);
  const costsPerSec = (econ.wagesPerDay + econ.upkeepPerDay) / (data.economy.dayLengthMs / 1000);
  return {
    incomePerSec,
    costsPerSec,
    netPerSec: incomePerSec - costsPerSec,
    wagesPerDay: econ.wagesPerDay,
    upkeepPerDay: econ.upkeepPerDay,
    copies: econ.rows.reduce((n, r) => n + r.owned, 0),
  };
}

export function businessCostMult(s: GameState, data: GameData, def: BusinessDef): number {
  return def.id === 'nightclub' ? factionPerk(s, data, 'nightclubCostMult', 1) : 1;
}

export interface BuyQuote {
  count: number;
  cost: number;
  reason: string | null; // why nothing can be bought
}

export function quoteBuy(s: GameState, data: GameData, id: string, mode: BuyMode): BuyQuote {
  const def = data.business.get(id);
  if (!def) return { count: 0, cost: 0, reason: 'unknown' };
  const lock = lockReason(s, data, def);
  if (lock) return { count: 0, cost: 0, reason: lock };
  const owned = s.businesses[id]?.owned ?? 0;
  const g = data.economy.costGrowth;
  const base = def.baseCost * businessCostMult(s, data, def);
  const room = Math.floor((lotsCapacity(s, data) - lotsUsed(s, data)) / def.lots);
  if (room <= 0) return { count: 0, cost: F.nextCost(base, owned, g), reason: 'lots' };
  if (mode === 'max') {
    const k = Math.min(room, F.maxAffordable(s.cash, base, owned, g));
    if (k <= 0) return { count: 1, cost: F.nextCost(base, owned, g), reason: 'cash' };
    return { count: k, cost: F.bulkCost(base, owned, k, g), reason: null };
  }
  const k = mode;
  if (k > room) return { count: k, cost: F.bulkCost(base, owned, k, g), reason: 'lots' };
  const cost = F.bulkCost(base, owned, k, g);
  return { count: k, cost, reason: cost > s.cash + 1e-9 ? 'cash' : null };
}

export function buyBusiness(s: GameState, ctx: SimContext, id: string, mode: BuyMode): boolean {
  const q = quoteBuy(s, ctx.data, id, mode);
  if (q.reason || q.count <= 0 || !spend(s, q.cost)) return false;
  s.businesses[id].owned += q.count;
  ctx.events.push({ type: 'purchase', id, count: q.count, cost: q.cost });
  if (q.cost >= 10000) ctx.events.push({ type: 'save' });
  return true;
}

/** Owned counts that unlock a ×2 upgrade: the shared 1/10/25/50 plus the racket's own extra ones (the low tiers
 *  get a fifth at 100, so the cheap rackets keep paying off late; docs/RETENTION.md P2). */
export function upgradeThresholds(def: BusinessDef, data: GameData): number[] {
  const extra = def.extraUpgradeAt;
  return extra?.length ? [...data.economy.upgrade.thresholds, ...extra] : data.economy.upgrade.thresholds;
}

/** The owned count of the next ×2 milestone (null when all are reached), for the store bar's progress bar. */
export function nextUpgradeAt(def: BusinessDef, data: GameData, owned: number): number | null {
  return upgradeThresholds(def, data).find((t) => owned < t) ?? null;
}

export function nextUpgradeCost(s: GameState, data: GameData, id: string): number | null {
  const def = data.business.get(id);
  const b = s.businesses[id];
  if (!def || !b) return null;
  const avail = F.upgradesAvailable(b.owned, upgradeThresholds(def, data));
  if (b.upgrades >= avail) return null;
  const u = data.economy.upgrade;
  return F.upgradeCost(def.baseCost, b.upgrades, u.baseCostMult, u.costGrowthPerUpgrade);
}

export function buyUpgrade(s: GameState, ctx: SimContext, id: string): boolean {
  const cost = nextUpgradeCost(s, ctx.data, id);
  if (cost === null || !spend(s, cost)) return false;
  s.businesses[id].upgrades += 1;
  ctx.events.push({ type: 'upgrade', id });
  return true;
}

export function buyClickUpgrade(s: GameState, ctx: SimContext, id: string): boolean {
  const u = ctx.data.economy.click.upgrades.find((x) => x.id === id);
  if (!u || s.unlocked[`click:${id}`] || !spend(s, u.cost)) return false;
  s.unlocked[`click:${id}`] = true;
  ctx.events.push({ type: 'upgrade', id: `click:${id}` });
  return true;
}

export function hustle(s: GameState, ctx: SimContext, econ: EconomySnapshot): number {
  const v = econ.clickValue;
  addCash(s, v);
  s.stats.clicks += 1;
  s.stats.earnedByClicks += v;
  const c = ctx.data.economy.click;
  if (s.respectFromClicks < c.respectFromClicksCap) {
    const r = Math.min(c.respectPerClick, c.respectFromClicksCap - s.respectFromClicks);
    s.respectFromClicks += r;
    addRespect(s, ctx.data, r);
  }
  ctx.events.push({ type: 'hustle', amount: v });
  return v;
}

/** copies: a count or a percentage string like "10%". Returns how many were closed. */
export function closeCopies(s: GameState, id: string, copies: string | number, minutes: number): number {
  const b = s.businesses[id];
  if (!b || b.owned <= 0) return 0;
  const n =
    typeof copies === 'string' && copies.endsWith('%')
      ? Math.max(1, Math.ceil((b.owned * parseFloat(copies)) / 100))
      : Math.max(0, Math.floor(Number(copies)));
  const total = Math.min(b.owned, Math.max(b.closedCopies, n));
  b.closedCopies = total;
  b.closedUntilMs = Math.max(b.closedUntilMs, now(s) + minutes * 60000);
  return n;
}

export function reopenBusinesses(s: GameState): void {
  const t = now(s);
  for (const b of Object.values(s.businesses)) {
    if (b.closedCopies > 0 && b.closedUntilMs <= t) {
      b.closedCopies = 0;
      b.closedUntilMs = 0;
    }
  }
}
