// "Call in a favor" (SPEC §17, docs/RETENTION.md F4): the video, or its cash price, sends an everyday visitor away
// with no hard feelings. A fixed result, never a random re-roll: no onIgnore, no "ignored_me", the card is not used
// up (it can come back), and the next visitor arrives in retention.json → favor's 90–150 s.
import type { Card, GameData } from '../../content/types';
import type { SimContext } from '../context';
import type { GameState, VisitState } from '../state';
import { now } from '../helpers';
import { randRange } from '../rng';

/**
 * Whether the favor may be offered on this visitor. Never on story cards (priority > 0), follow-ups, notes or
 * crisis pools (economy.json → rewarded.favor): those are the visits the story or a crisis depends on.
 */
export function favorAllowed(data: GameData, v: VisitState | null, card: Card | undefined): boolean {
  if (!v || !card || v.stage !== 'waiting' || v.place) return false;
  const F = data.economy.rewarded.favor;
  return (
    card.priority <= 0 &&
    !v.followUp &&
    !F.hiddenOnKinds.includes(card.kind) &&
    !F.hiddenOnPools.includes(card.pool)
  );
}

/** Sends the waiting office visitor away, no hard feelings. False where favorAllowed says no. */
export function sendAwayVisit(s: GameState, ctx: SimContext): boolean {
  const v = s.visits.current;
  const card = v ? ctx.data.card.get(v.cardId) : undefined;
  if (!v || !card || !favorAllowed(ctx.data, v, card)) return false;
  // Not used up: the visitor never got their say, so the card may come back later.
  if (s.visits.seen[card.id] && s.visits.seen[card.id] <= 1) delete s.visits.seen[card.id];
  delete s.visits.cooldownUntilDay[card.id];
  s.visits.current = null;
  const F = ctx.data.retention.favor;
  s.visits.nextAtMs = now(s) + randRange(s, F.nextVisitMinSec * 1000, F.nextVisitMaxSec * 1000);
  ctx.events.push({ type: 'visitEnded', cardId: card.id, target: 'office', sentAway: true });
  return true;
}
