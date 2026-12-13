import { AGENCIES } from '../content/types';
import type { SimContext } from './context';
import type { GameState } from './state';
import * as F from './formulas';
import { computeEconomy } from './economy';
import { addCash } from './helpers';
import { target } from './meters';
import { pickN } from './rng';
import { advance } from './tick';

export interface OfflineReport {
  seconds: number;
  earned: number;
  headlines: string[]; // string keys away.headline.N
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
  const seconds = F.offlineSeconds(elapsedMs, O.capHours);
  if (seconds < O.minSeconds) return null;
  const econ = computeEconomy(s, ctx.data);
  const earned = Math.max(0, F.offlineEarnings(econ.netPerSec, seconds, O.efficiency));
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
  return { seconds, earned, headlines };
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
