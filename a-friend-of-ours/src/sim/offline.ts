import { AGENCIES, type AgencyId, type GameData } from '../content/types';
import type { SimContext } from './context';
import type { GameState } from './state';
import * as F from './formulas';
import { computeEconomy } from './economy';
import { activeCrew, addCash } from './helpers';
import { target } from './meters';
import { pickN } from './rng';
import { advance } from './tick';

export interface OfflineReport {
  seconds: number;
  earned: number;
  headlines: string[]; // string keys away.headline.N
  /** A2: what the away screen explains. The cap and share used (a Bookkeeper raises both, A5). */
  capSeconds?: number;
  efficiency?: number;
  bookkeeper?: boolean;
  /** Agencies whose heat moved by at least retention.json → away.heatChangeMin. */
  heat?: { agency: AgencyId; before: number; after: number }[];
  anxiety?: { before: number; after: number };
}

/** How much of net income time away keeps, and for how long: the base, or a hired, free Bookkeeper's (A5). */
export function awayRules(
  s: GameState,
  data: GameData,
): { efficiency: number; capHours: number; bookkeeper: boolean } {
  const O = data.economy.offline;
  const B = data.retention.bookkeeper;
  const bookkeeper = activeCrew(s).some((n) => n.role === 'bookkeeper');
  return bookkeeper
    ? {
        efficiency: Math.max(O.efficiency, B.offlineEfficiency),
        capHours: Math.max(O.capHours, B.capHours),
        bookkeeper,
      }
    : { efficiency: O.efficiency, capHours: O.capHours, bookkeeper };
}

/** A4: what the crew would earn in this many hours away, at the current net income (rest-point projections). */
export function projectAway(s: GameState, data: GameData, hours: number): number {
  const r = awayRules(s, data);
  const seconds = F.offlineSeconds(hours * 3600_000, r.capHours);
  return F.offlineEarnings(computeEconomy(s, data).netPerSec, seconds, r.efficiency);
}

export const AWAY_HEADLINES = 12;

/**
 * Time away (§5.9): capped, half efficiency, suspicion drifts toward its target, anxiety eases.
 * No visits, wars, raids or calendar: story pacing stays tied to active play.
 * Being away never costs the player anything: earnings are never negative (wages above income just earn 0), and
 * suspicion never drifts up past the raid line, so no raid is waiting the moment the player comes back.
 */
export function applyOffline(s: GameState, ctx: SimContext, elapsedMs: number): OfflineReport | null {
  const O = ctx.data.economy.offline;
  const rules = awayRules(s, ctx.data);
  const seconds = F.offlineSeconds(elapsedMs, rules.capHours);
  if (seconds < O.minSeconds) return null;
  const econ = computeEconomy(s, ctx.data);
  const earned = Math.max(0, F.offlineEarnings(econ.netPerSec, seconds, rules.efficiency));
  const heatBefore = { ...s.suspicion };
  const anxietyBefore = s.meters.anxiety;
  addCash(s, earned);
  const rate = ctx.data.agencies.movementPerSecond;
  const raidLine = ctx.data.agencies.thresholds.raid - 1;
  for (const a of AGENCIES) {
    const was = s.suspicion[a];
    const next = F.suspicionAfter(was, target(s, ctx.data, a), rate, seconds);
    s.suspicion[a] = next > was ? Math.min(next, Math.max(was, raidLine)) : next;
  }
  s.meters.anxiety = Math.max(0, s.meters.anxiety * (1 - O.anxietyDropPct));
  const ids = Array.from({ length: AWAY_HEADLINES }, (_, i) => `away.headline.${i + 1}`);
  const headlines = pickN(s, ids, seconds > 3600 ? 3 : seconds > 600 ? 2 : 1);
  s.offers.awayEarned = earned;
  const min = ctx.data.retention.away.heatChangeMin;
  const heat = AGENCIES.filter((a) => Math.abs(s.suspicion[a] - heatBefore[a]) >= min).map((a) => ({
    agency: a,
    before: heatBefore[a],
    after: s.suspicion[a],
  }));
  return {
    seconds,
    earned,
    headlines,
    capSeconds: rules.capHours * 3600,
    efficiency: rules.efficiency,
    bookkeeper: rules.bookkeeper,
    heat,
    anxiety: { before: anxietyBefore, after: s.meters.anxiety },
  };
}

/**
 * Time the game was hidden or closed. Short absences (up to offline.minSeconds) run normal steps marked hidden:
 * income, meters and the calendar move, but a waiting visitor's clock is held and no new visitor arrives. Longer
 * ones are offline progress with the "While you were away" report. Either way only visible time counts toward a
 * visitor's onIgnore (§8.4).
 */
export function catchUpAway(s: GameState, ctx: SimContext, elapsedMs: number): OfflineReport | null {
  if (elapsedMs <= ctx.data.economy.offline.minSeconds * 1000) {
    advance(s, ctx, Math.min(elapsedMs, 60000), 600, true);
    return null;
  }
  return applyOffline(s, ctx, elapsedMs);
}
