import type { SimContext } from './context';
import type { GameState } from './state';
import { computeEconomy } from './economy';
import { addCash, now, spend } from './helpers';
import { releaseJailed } from './crew';
import { rerollVisit } from './storylets/visits';

/** Rewarded offers (§17). Each has a cash alternative except "Double it", whose alternative is declining. */
export type OfferId = 'hotStreak' | 'favor' | 'bail' | 'double';

export function offerCashCost(s: GameState, ctx: SimContext, offer: OfferId): number {
  const R = ctx.data.economy.rewarded;
  const minutes =
    offer === 'hotStreak'
      ? R.hotStreak.cashIncomeMinutes
      : offer === 'favor'
        ? R.favor.cashIncomeMinutes
        : offer === 'bail'
          ? R.bail.cashIncomeMinutes
          : 0;
  if (!minutes) return 0;
  const net = Math.max(0, computeEconomy(s, ctx.data).netPerSec);
  return Math.max(R.minCash, Math.ceil(net * minutes * 60));
}

export function offerAvailable(s: GameState, ctx: SimContext, offer: OfferId, npcId?: string): boolean {
  const R = ctx.data.economy.rewarded;
  switch (offer) {
    case 'hotStreak':
      return !s.boosts.some((b) => b.id === 'hot_streak') && now(s) >= s.offers.hotStreakReadyAtMs;
    case 'favor': {
      const v = s.visits.current;
      const card = v ? ctx.data.card.get(v.cardId) : undefined;
      return (
        !!v && v.stage === 'waiting' && !!card && card.priority <= 0 && s.offers.favorsUsed < R.favor.perDay
      );
    }
    case 'bail':
      return !!npcId && s.npcs[npcId]?.status === 'jailed' && s.crew.includes(npcId);
    case 'double':
      return s.offers.awayEarned > 0;
  }
}

/** viaAd is only ever true after the platform reported adFinished. */
export function acceptOffer(
  s: GameState,
  ctx: SimContext,
  offer: OfferId,
  viaAd: boolean,
  npcId?: string,
): boolean {
  if (!offerAvailable(s, ctx, offer, npcId)) return false;
  if (offer === 'double') {
    if (viaAd) addCash(s, s.offers.awayEarned);
    s.offers.awayEarned = 0;
    return viaAd;
  }
  const cost = viaAd ? 0 : offerCashCost(s, ctx, offer);
  if (cost > s.cash) return false;
  const R = ctx.data.economy.rewarded;
  if (offer === 'hotStreak') {
    spend(s, cost);
    s.boosts.push({
      id: 'hot_streak',
      untilMs: now(s) + R.hotStreak.minutes * 60000,
      mult: R.hotStreak.mult,
    });
    ctx.events.push({ type: 'boost', id: 'hot_streak', on: true });
    return true;
  }
  if (offer === 'favor') {
    if (!rerollVisit(s, ctx)) return false;
    spend(s, cost);
    s.offers.favorsUsed += 1;
    return true;
  }
  spend(s, cost);
  return releaseJailed(s, ctx, npcId!);
}
