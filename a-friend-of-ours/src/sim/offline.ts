import { AGENCIES } from '../content/types';
import type { SimContext } from './context';
import type { GameState } from './state';
import * as F from './formulas';
import { computeEconomy } from './economy';
import { addCash } from './helpers';
import { target } from './meters';
import { pickN } from './rng';

export interface OfflineReport {
  seconds: number;
  earned: number;
  headlines: string[]; // string keys away.headline.N
}

export const AWAY_HEADLINES = 12;

/**
 * Time away (§5.9): capped, half efficiency, suspicion drifts toward its target, anxiety eases.
 * No visits, wars, raids or calendar: story pacing stays tied to active play.
 */
export function applyOffline(s: GameState, ctx: SimContext, elapsedMs: number): OfflineReport | null {
  const O = ctx.data.economy.offline;
  const seconds = F.offlineSeconds(elapsedMs, O.capHours);
  if (seconds < O.minSeconds) return null;
  const econ = computeEconomy(s, ctx.data);
  const earned = F.offlineEarnings(econ.netPerSec, seconds, O.efficiency);
  if (earned >= 0) addCash(s, earned);
  else s.cash = Math.max(0, s.cash + earned);
  const rate = ctx.data.agencies.movementPerSecond;
  for (const a of AGENCIES)
    s.suspicion[a] = F.suspicionAfter(s.suspicion[a], target(s, ctx.data, a), rate, seconds);
  s.meters.anxiety = Math.max(0, s.meters.anxiety * (1 - O.anxietyDropPct));
  const ids = Array.from({ length: AWAY_HEADLINES }, (_, i) => `away.headline.${i + 1}`);
  const headlines = pickN(s, ids, seconds > 3600 ? 3 : seconds > 600 ? 2 : 1);
  s.offers.awayEarned = Math.max(0, earned);
  return { seconds, earned, headlines };
}
