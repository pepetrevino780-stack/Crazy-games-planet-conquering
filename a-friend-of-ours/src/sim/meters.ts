import type { AgencyId, GameData } from '../content/types';
import { AGENCIES } from '../content/types';
import type { SimContext } from './context';
import type { GameState } from './state';
import * as F from './formulas';
import { bribeMult } from './prices';
import { closeCopies } from './economy';
import {
  activeCrew,
  addMeter,
  addSuspicion,
  factionPerk,
  hasItem,
  hasPet,
  now,
  pushNews,
  spend,
} from './helpers';
import { pick } from './rng';
import { jailCrewMember } from './crew';
import { ratPressureMult } from './letgo';
import { officeAnxietyRelief } from './office';

/** Crew and family modifiers on one agency's pressure (bookkeeper, lawyer, cautious, loudmouth, faction). */
export function pressureMods(s: GameState, data: GameData, a: AgencyId): { mult: number; add: number } {
  let mult = 1;
  let add = 0;
  let cautious = false;
  for (const npc of activeCrew(s)) {
    const role = data.role.get(npc.role ?? '');
    const pm = role?.effect.pressureMult as Partial<Record<AgencyId, number>> | undefined;
    if (pm?.[a] !== undefined) mult *= pm[a] as number;
    for (const t of npc.traits) {
      const td = data.trait.get(t);
      if (td?.pressureMult) cautious = true;
      if (a === 'da' && td?.daPressureAdd) add += td.daPressureAdd;
    }
  }
  if (cautious) mult *= data.trait.get('Cautious')?.pressureMult ?? 1;
  if (a === 'cops') mult *= factionPerk(s, data, 'copsPressureMult', 1);
  if (a === 'feds') mult *= factionPerk(s, data, 'fedsPressureMult', 1);
  return { mult, add };
}

export function bribesActive(s: GameState): boolean {
  return !s.silence;
}

export function pressure(s: GameState, data: GameData, a: AgencyId): number {
  let positive = 0;
  let fronts = 0;
  for (const def of data.economy.businesses) {
    const owned = s.businesses[def.id]?.owned ?? 0;
    const p = def.pressure[a] ?? 0;
    if (!owned || !p) continue;
    if (p > 0) positive += owned * p * ratPressureMult(s, data, def.id);
    else fronts += owned * p;
  }
  // Big cats draw the vice squad and the beat cops (SPEC §12).
  for (const id of Object.keys(s.lifestyle.pets)) {
    const sus = data.pet.get(id)?.risks.suspicion;
    if (sus?.[a]) positive += sus[a] as number;
  }
  const agency = data.agency.get(a);
  const level = bribesActive(s) ? s.bribes[a].level : 0;
  const reduction = agency?.bribe ? F.bribeReduction(level, agency.bribe.reductionPerLevel) : 0;
  const mods = pressureMods(s, data, a);
  return Math.max(0, (positive * mods.mult + mods.add) * (1 - reduction) + fronts);
}

export function target(s: GameState, data: GameData, a: AgencyId): number {
  const agency = data.agency.get(a);
  if (!agency) return 0;
  let half = agency.halfPoint;
  if (a === 'feds') half = F.fedsHalfPoint(half, s.meters.greed);
  let t = F.suspicionTarget(pressure(s, data, a), half);
  const silence = data.rival.get('shepherd')?.silence;
  if (s.silence && silence && (a === 'cops' || a === 'vice')) t += silence.copsViceTargetBonus;
  return Math.min(100, t);
}

export function avgSuspicion(s: GameState): number {
  return AGENCIES.reduce((sum, a) => sum + s.suspicion[a], 0) / AGENCIES.length;
}

export function activeThreats(s: GameState): number {
  let n = 0;
  if (s.war) n += 1;
  if (s.silence) n += 1;
  if (now(s) - s.lastCrisisMs < 5 * 60000) n += 1;
  return n;
}

/** Most pressured business type for an agency (fronts are never raided). */
export function raidTarget(s: GameState, data: GameData, a: AgencyId): string | null {
  let best: string | null = null;
  let bestP = 0;
  for (const def of data.economy.businesses) {
    if (def.front) continue;
    const b = s.businesses[def.id];
    const active = (b?.owned ?? 0) - (b?.closedCopies ?? 0);
    const p = active * (def.pressure[a] ?? 0) * ratPressureMult(s, data, def.id);
    if (p > bestP) {
      bestP = p;
      best = def.id;
    }
  }
  return best;
}

export function raid(s: GameState, ctx: SimContext, a: AgencyId): void {
  const data = ctx.data;
  const R = data.agencies.raid;
  const id = raidTarget(s, data, a);
  let copies = 0;
  if (id) {
    copies = F.raidCopies(
      s.businesses[id].owned - s.businesses[id].closedCopies,
      R.closeCopiesPct,
      R.minCopies,
    );
    closeCopies(s, id, copies + s.businesses[id].closedCopies, R.closeMinutes);
  }
  const safe = data.item.get('safe');
  const lossMult = hasItem(s, 'safe') ? Number(safe?.effects.raidCashLossMult ?? 1) : 1;
  const cashLost = s.cash * R.cashLossPct * lossMult;
  s.cash -= cashLost;
  addSuspicion(s, a, -R.relief);
  s.stats.raids += 1;
  s.week.raids += 1;
  const biz = id ? data.business.get(id) : null;
  const ag = data.agency.get(a);
  pushNews(s, ctx, {
    en: `${(ag?.name.en ?? a).toUpperCase()} RAID ${biz ? biz.name.en.toUpperCase() : 'YOUR BOOKS'}`,
    es: `REDADA DE ${(ag?.name.es ?? a).toUpperCase()}: ${biz ? (biz.name.es ?? biz.name.en).toUpperCase() : 'TUS LIBROS'}`,
  });
  ctx.events.push({ type: 'raid', agency: a, businessId: id, copies, cashLost });
}

export function crisis(s: GameState, ctx: SimContext, a: AgencyId): void {
  const data = ctx.data;
  const ag = data.agency.get(a);
  if (!ag) return;
  const c = ag.crisis;
  let detail: string | undefined;
  if (c.effect === 'closeStreetRackets') {
    for (const def of data.economy.businesses)
      if (def.street) closeCopies(s, def.id, s.businesses[def.id].owned, c.minutes ?? 3);
  } else if (c.effect === 'closeBusinessType') {
    const id = raidTarget(s, data, a);
    if (id) {
      closeCopies(s, id, s.businesses[id].owned, c.minutes ?? 10);
      detail = id;
    }
  } else if (c.effect === 'jailCrewMember') {
    const crew = activeCrew(s);
    if (crew.length) {
      const npc = pick(s, crew);
      jailCrewMember(s, ctx, npc.id, c.days ?? 5);
      detail = npc.id;
    }
  } else if (c.effect === 'seizeCashAndTopBusiness') {
    s.cash *= 1 - (c.cashPct ?? 0.2);
    const top = [...data.economy.businesses]
      .filter((d) => !d.front && s.businesses[d.id].owned > 0)
      .sort((x, y) => y.baseCost - x.baseCost)[0];
    if (top) {
      s.businesses[top.id].owned -= 1;
      s.businesses[top.id].closedCopies = Math.min(
        s.businesses[top.id].closedCopies,
        s.businesses[top.id].owned,
      );
      detail = top.id;
    }
  }
  addSuspicion(s, a, -data.agencies.crisisRelief);
  s.lastCrisisMs = now(s);
  s.stats.raids += 1;
  ctx.events.push({ type: 'crisis', agency: a, crisisId: c.id, detail });
}

function checkThresholds(s: GameState, ctx: SimContext, a: AgencyId): void {
  const A = ctx.data.agencies;
  const cd = A.thresholdCooldownMinutes * 60000;
  const t = s.thresholds[a];
  const v = s.suspicion[a];
  const n = now(s);
  if (v >= A.thresholds.crisis && n - t.crisisAtMs >= cd) {
    t.crisisAtMs = n;
    t.raidAtMs = n;
    ctx.events.push({ type: 'threshold', agency: a, level: 'crisis' });
    crisis(s, ctx, a);
  } else if (v >= A.thresholds.raid && n - t.raidAtMs >= cd) {
    t.raidAtMs = n;
    ctx.events.push({ type: 'threshold', agency: a, level: 'raid' });
    raid(s, ctx, a);
  } else if (v >= A.thresholds.warning && n - t.warnAtMs >= cd) {
    t.warnAtMs = n;
    ctx.events.push({ type: 'threshold', agency: a, level: 'warning' });
  }
}

export function anxietyRelief(s: GameState, data: GameData): number {
  let r = 0;
  for (const id of Object.keys(s.lifestyle.pets)) r += data.pet.get(id)?.effects.anxietyRelief ?? 0;
  for (const id of s.lifestyle.officeItems) r += Number(data.item.get(id)?.effects.anxietyRelief ?? 0);
  return r + officeAnxietyRelief(s, data);
}

export function fearResting(s: GameState, data: GameData): number {
  let pts = 0;
  for (const id of Object.keys(s.lifestyle.pets))
    if (hasPet(s, id)) pts += data.pet.get(id)?.effects.fearInVisits ?? 0;
  return data.agencies.meters.fear.restingValue + pts * data.lifestyle.passive.fearRestPerPetPoint;
}

/**
 * One fixed step of meter movement. `hidden` (a short tab switch caught up): heat may settle but never climbs past
 * the raid line, and no raid or crisis fires, as for longer absences (applyOffline).
 */
export function stepMeters(s: GameState, ctx: SimContext, dtSec: number, hidden = false): void {
  const data = ctx.data;
  const rate = data.agencies.movementPerSecond;
  const raidLine = data.agencies.thresholds.raid - 1;
  for (const a of AGENCIES) {
    const was = s.suspicion[a];
    const next = F.suspicionStep(was, target(s, data, a), rate, dtSec);
    if (hidden) {
      s.suspicion[a] = next > was ? Math.min(next, Math.max(was, raidLine)) : next;
      continue;
    }
    s.suspicion[a] = next;
    checkThresholds(s, ctx, a);
  }
  const M = data.agencies.meters;
  const dtMin = dtSec / 60;
  const perMin =
    F.anxietyPerMinute(avgSuspicion(s), activeThreats(s), M.anxiety.perMinute) -
    anxietyRelief(s, data) * data.lifestyle.passive.anxietyReliefPerPointPerMinute;
  addMeter(s, 'anxiety', perMin * dtMin);
  s.meters.fear = F.fearStep(s.meters.fear, fearResting(s, data), M.fear.decayPerMinute, dtMin);
}

// ---------- bribes (§6.2) ----------
export function bribeCost(s: GameState, data: GameData, a: AgencyId, level: number): number {
  const ag = data.agency.get(a);
  if (!ag?.bribe) return Infinity;
  const B = data.agencies.bribe;
  return F.bribeWeeklyCost(
    ag.bribe.base,
    level,
    s.lifetimeEarnings,
    B.lifetimeDivisor,
    B.exponent,
    factionPerk(s, data, 'bribeCostMult', 1) * bribeMult(s, data, a),
  );
}

/** Sets a weekly bribe level and pays the first week now. Level 0 stops paying. */
export function payBribe(s: GameState, ctx: SimContext, a: AgencyId, level: number): boolean {
  const ag = ctx.data.agency.get(a);
  if (!ag?.bribe || !bribesActive(s)) return false;
  const lv = Math.max(0, Math.min(ag.bribe.maxLevel, Math.floor(level)));
  if (lv === 0) {
    s.bribes[a] = { level: 0, paidUntilDay: 0 };
    return true;
  }
  const cost = bribeCost(s, ctx.data, a, lv);
  if (!spend(s, cost)) return false;
  s.week.spentBribes += cost;
  s.bribes[a] = { level: lv, paidUntilDay: s.clock.day + ctx.data.agencies.bribe.weekDays };
  return true;
}

export function dailyBribes(s: GameState, ctx: SimContext): void {
  const B = ctx.data.agencies.bribe;
  for (const a of AGENCIES) {
    const b = s.bribes[a];
    if (b.level <= 0 || s.clock.day < b.paidUntilDay) continue;
    if (!bribesActive(s)) continue;
    const cost = bribeCost(s, ctx.data, a, b.level);
    if (spend(s, cost)) {
      s.week.spentBribes += cost;
      b.paidUntilDay = s.clock.day + B.weekDays;
    } else {
      b.level -= 1;
      b.paidUntilDay = b.level > 0 ? s.clock.day + B.weekDays : 0;
      addSuspicion(s, a, B.missedSpike);
      ctx.events.push({ type: 'toast', key: 'toast.bribe_missed', params: { agency: a } });
    }
  }
}

export function greedPoolOpen(s: GameState, data: GameData, pool: string): boolean {
  const bonus = data.agencies.meters.greed.bonuses.find((b) => b.unlockPool === pool);
  return !bonus || s.meters.greed >= bonus.at;
}
