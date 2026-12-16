import { AGENCIES } from '../content/types';
import type { SimContext } from './context';
import type { GameState } from './state';
import { dailyCrew, payWages } from './crew';
import { computeEconomy, reopenBusinesses } from './economy';
import { addCash, now, spend } from './helpers';
import { dailyPets } from './lifestyle';
import { dailyBribes, stepMeters } from './meters';
import { dailyRivals, weeklyRivals } from './rivals';
import { resolveWar } from './turf';
import { tickVisits } from './storylets/visits';
import { dailyExCrew } from './letgo';
import { settleSquads } from './squads';
import { tickTipoff } from './tipoff';

export const STEP_MS = 100;
export const BREAKDOWN_CARD = 'ch1_story_breakdown';

/**
 * `hidden`: a short tab switch being caught up (offline.ts). The calendar, wages and income move, but nothing bad
 * happens out of sight (docs/RETENTION.md): no betrayal rolls, no family moves or attacks.
 */
function newDay(s: GameState, ctx: SimContext, hidden: boolean): void {
  const data = ctx.data;
  s.clock.day += 1;
  const econ = computeEconomy(s, data);
  const paid = payWages(s, ctx, econ.wagesPerDay);
  const upkeepPaid = econ.upkeepPerDay <= 0 || spend(s, econ.upkeepPerDay);
  dailyCrew(s, ctx, paid, hidden);
  dailyExCrew(s, ctx, hidden);
  settleSquads(s, data); // jail, defections and rank-ups since yesterday
  dailyBribes(s, ctx);
  dailyRivals(s, ctx, hidden);
  dailyPets(s, ctx, upkeepPaid);
  s.offers.favorsDay = s.clock.day;
  s.offers.favorsUsed = 0;
  ctx.events.push({ type: 'day', day: s.clock.day });
  if (s.clock.day - s.week.startDay >= 7) {
    weeklyRivals(s, ctx);
    ctx.events.push({
      type: 'week',
      summary: {
        week: Math.floor((s.clock.day - 1) / 7),
        earned: s.week.earned,
        wages: s.week.spentWages,
        bribes: s.week.spentBribes,
        raids: s.week.raids,
        wars: s.week.wars,
        incomePerSec: computeEconomy(s, data).netPerSec,
      },
    });
    s.week = { startDay: s.clock.day, earned: 0, spentWages: 0, spentBribes: 0, raids: 0, wars: 0 };
  }
}

function expireBoosts(s: GameState, ctx: SimContext): void {
  const t = now(s);
  for (const b of s.boosts) {
    if (b.untilMs > t) continue;
    if (b.id === 'hot_streak')
      s.offers.hotStreakReadyAtMs = t + ctx.data.economy.rewarded.hotStreak.cooldownMinutes * 60000;
    ctx.events.push({ type: 'boost', id: b.id, on: false });
  }
  s.boosts = s.boosts.filter((b) => b.untilMs > t);
}

/** Anxiety at 100 forces the breakdown storylet (§6.4); its cooldown keeps it from looping. */
function checkBreakdown(s: GameState, ctx: SimContext): void {
  const anx = ctx.data.agencies.meters.anxiety.thresholds.breakdown;
  if (s.meters.anxiety < anx || !ctx.data.card.has(BREAKDOWN_CARD)) return;
  if (s.queue.some((q) => q.cardId === BREAKDOWN_CARD)) return;
  if ((s.visits.cooldownUntilDay[BREAKDOWN_CARD] ?? 0) > s.clock.day) return;
  if (s.visits.current?.cardId === BREAKDOWN_CARD) return;
  s.queue.unshift({ cardId: BREAKDOWN_CARD, dueDay: s.clock.day });
}

/** One fixed 100 ms step of play (§3.2). `hidden`: the tab was hidden (short absences only, see offline.ts). */
export function step(s: GameState, ctx: SimContext, dtMs = STEP_MS, hidden = false): void {
  const data = ctx.data;
  const before = s.clock.activeMs;
  // Out of sight, heat may settle but never rises, whatever adds it (a new day's crew, bribes or rivals; §5.9).
  const heatBefore = hidden ? { ...s.suspicion } : null;
  s.clock.activeMs += dtMs;
  s.clock.dayMs += dtMs;
  while (s.clock.dayMs >= data.economy.dayLengthMs) {
    s.clock.dayMs -= data.economy.dayLengthMs;
    newDay(s, ctx, hidden);
  }
  expireBoosts(s, ctx);
  const econ = computeEconomy(s, data);
  const earn = (econ.gross - econ.skim) * (dtMs / 1000);
  if (earn > 0) addCash(s, earn);
  stepMeters(s, ctx, dtMs / 1000, hidden);
  // A fight in progress waits for the player to be watching.
  if (!hidden && s.war && now(s) >= s.war.resolveAtMs) resolveWar(s, ctx);
  if (Math.floor(before / 1000) !== Math.floor(s.clock.activeMs / 1000)) {
    checkBreakdown(s, ctx);
    tickVisits(s, ctx, hidden);
    tickTipoff(s, ctx, hidden);
    // Businesses reopen on whole seconds; nobody notices the 100 ms.
    reopenBusinesses(s);
  }
  if (heatBefore) for (const a of AGENCIES) s.suspicion[a] = Math.min(s.suspicion[a], heatBefore[a]);
}

/** Runs as many fixed steps as fit in elapsedMs (the store caps it at 50 per frame). */
export function advance(
  s: GameState,
  ctx: SimContext,
  elapsedMs: number,
  maxSteps = 50,
  hidden = false,
): number {
  const steps = Math.min(maxSteps, Math.floor(elapsedMs / STEP_MS));
  for (let i = 0; i < steps; i++) step(s, ctx, STEP_MS, hidden);
  return steps * STEP_MS;
}
