import type { Card, GameData } from '../../content/types';
import type { SimContext } from '../context';
import type { GameState, VisitState } from '../state';
import { addRespect, addTag, hasItem, isEnemyFaction, now } from '../helpers';
import { addRivalStat } from '../rivals';
import { pick, rand, randRange } from '../rng';
import { applyEffects } from './effects';
import { evalCondition } from './conditions';
import { cardEligible, pickFromPool, pickOfficeCard, readyStoryCard } from './selector';

export type VisitTarget = 'office' | 'encounter';

/** Generated speakers ("generic:witness") get a seeded name from their template (§8.1). */
export function speakerContext(s: GameState, data: GameData, card: Card): Record<string, string> {
  if (!card.speaker.startsWith('generic:')) return {};
  const tpl = data.npcs.generated[card.speaker.slice(8)];
  if (!tpl) return {};
  if (tpl.useCrewNamePools || !tpl.namePool.length) {
    const P = data.crew.namePools;
    return { name: `${pick(s, P.first)} ${pick(s, P.last)}` };
  }
  return { name: pick(s, tpl.namePool) };
}

function makeVisit(
  s: GameState,
  data: GameData,
  card: Card,
  extra?: Record<string, string>,
  place?: string,
): VisitState {
  const context = { ...speakerContext(s, data, card), ...(extra ?? {}) };
  return {
    cardId: card.id,
    speakerId: card.speaker,
    startedMs: now(s),
    context: Object.keys(context).length ? context : undefined,
    stage: 'waiting',
    place,
  };
}

function markShown(s: GameState, card: Card): void {
  s.visits.seen[card.id] = (s.visits.seen[card.id] ?? 0) + 1;
  if (card.cooldownDays > 0) s.visits.cooldownUntilDay[card.id] = s.clock.day + card.cooldownDays;
  s.visits.history.unshift(card.id);
  if (s.visits.history.length > 40) s.visits.history.length = 40;
  s.visits.recentPools.unshift(card.pool);
  s.visits.recentPools.length = Math.min(s.visits.recentPools.length, 3);
  s.visits.recentSpeakers.unshift(card.speaker);
  s.visits.recentSpeakers.length = Math.min(s.visits.recentSpeakers.length, 3);
}

export function startOfficeVisit(
  s: GameState,
  ctx: SimContext,
  card: Card,
  context?: Record<string, string>,
  followUp = false,
): void {
  s.visits.current = makeVisit(s, ctx.data, card, context);
  if (followUp) s.visits.current.followUp = true;
  markShown(s, card);
  ctx.events.push({
    type: 'visitStarted',
    cardId: card.id,
    speakerId: card.speaker,
    kind: card.kind,
    target: 'office',
  });
}

export function startEncounter(
  s: GameState,
  ctx: SimContext,
  card: Card,
  place: string | null,
  context?: Record<string, string>,
): void {
  s.places.encounter = makeVisit(s, ctx.data, card, context, place ?? undefined);
  markShown(s, card);
  ctx.events.push({
    type: 'visitStarted',
    cardId: card.id,
    speakerId: card.speaker,
    kind: card.kind,
    target: 'encounter',
  });
}

export function startEncounterFromPool(
  s: GameState,
  ctx: SimContext,
  pool: string,
  place: string | null,
): boolean {
  if (s.places.encounter) return false;
  const card = pickFromPool(s, ctx, pool, null);
  if (!card) return false;
  startEncounter(s, ctx, card, place);
  return true;
}

function scheduleNext(s: GameState, ctx: SimContext): void {
  const V = ctx.data.economy.visits;
  s.visits.nextAtMs = now(s) + randRange(s, V.minGapMs, V.maxGapMs);
}

export function getVisit(s: GameState, target: VisitTarget): VisitState | null {
  return target === 'office' ? s.visits.current : s.places.encounter;
}

export function optionVisible(s: GameState, data: GameData, card: Card, i: number): boolean {
  const opt = card.options[i];
  return !!opt && evalCondition(s, data, opt.visibleWhen, { roll: false });
}

export function optionAllowed(s: GameState, data: GameData, card: Card, i: number): boolean {
  const opt = card.options[i];
  return !!opt && optionVisible(s, data, card, i) && evalCondition(s, data, opt.requires, { roll: false });
}

export function chooseOption(s: GameState, ctx: SimContext, target: VisitTarget, i: number): boolean {
  const v = getVisit(s, target);
  if (!v || v.stage !== 'waiting') return false;
  const card = ctx.data.card.get(v.cardId);
  if (!card || !optionAllowed(s, ctx.data, card, i)) return false;
  v.stage = 'result';
  v.chosen = i;
  applyEffects(s, ctx, card.options[i].effects);
  s.stats.visitsAnswered += 1;
  if (target === 'office') {
    const oak = ctx.data.item.get('desk_oak');
    if (oak && hasItem(s, 'desk_oak')) addRespect(s, ctx.data, Number(oak.effects.respectInVisits ?? 0));
  }
  ctx.events.push({ type: 'visitResolved', cardId: card.id, option: i, target });
  return true;
}

export function dismissVisit(s: GameState, ctx: SimContext, target: VisitTarget): boolean {
  const v = getVisit(s, target);
  if (!v || v.stage !== 'result') return false;
  if (target === 'office') {
    s.visits.current = null;
    scheduleNext(s, ctx);
  } else s.places.encounter = null;
  ctx.events.push({ type: 'visitEnded', cardId: v.cardId, target });
  return true;
}

/** Sending a visitor away (or letting them wait too long) applies onIgnore (§8.4). */
export function ignoreVisit(s: GameState, ctx: SimContext, target: VisitTarget): boolean {
  const v = getVisit(s, target);
  if (!v || v.stage !== 'waiting') return false;
  const card = ctx.data.card.get(v.cardId);
  if (card && card.priority > 0) return false; // story visitors wait for an answer
  if (card?.onIgnore?.length) applyEffects(s, ctx, card.onIgnore);
  else addRespect(s, ctx.data, ctx.data.economy.visits.defaultIgnoreRespect);
  if (card?.kind === 'note' && !JSON.stringify(card.onIgnore ?? []).includes('patience')) {
    addRivalStat(s, ctx, 'shepherd', 'patience', ctx.data.economy.visits.noteIgnorePatience);
  }
  const npc = card ? s.npcs[card.speaker] : undefined;
  if (npc) addTag(npc, 'ignored_me');
  if (target === 'office') {
    s.visits.current = null;
    scheduleNext(s, ctx);
  } else s.places.encounter = null;
  ctx.events.push({ type: 'visitEnded', cardId: v.cardId, target, ignored: true });
  return true;
}

/** How long a visitor has waited while the game was visible: hidden time is held, never counted (§8.4). */
export function visitWaitedMs(s: GameState, v: VisitState): number {
  return now(s) - v.startedMs - (v.heldMs ?? 0);
}

/**
 * Whether "Call in a favor" may swap this visitor (§17). Never on story cards (priority > 0), follow-ups, notes
 * or crisis pools (economy.json → rewarded.favor): those are the visits the story or a crisis depends on.
 */
export function favorAllowed(data: GameData, v: VisitState | null, card: Card | undefined): boolean {
  if (!v || !card || v.stage !== 'waiting') return false;
  const F = data.economy.rewarded.favor;
  return (
    card.priority <= 0 &&
    !v.followUp &&
    !F.hiddenOnKinds.includes(card.kind) &&
    !F.hiddenOnPools.includes(card.pool)
  );
}

/** "Call in a favor": swap the visitor for someone else (§17), only where favorAllowed says so. */
export function rerollVisit(s: GameState, ctx: SimContext): boolean {
  const v = s.visits.current;
  const card = v ? ctx.data.card.get(v.cardId) : undefined;
  if (!v || !card || !favorAllowed(ctx.data, v, card)) return false;
  const next = pickOfficeCard(s, ctx, card.id);
  if (!next || next.priority > 0) return false;
  if (s.visits.seen[card.id] && s.visits.seen[card.id] <= 1) delete s.visits.seen[card.id];
  delete s.visits.cooldownUntilDay[card.id];
  startOfficeVisit(s, ctx, next);
  return true;
}

/** Due follow-ups whose conditions pass jump ahead of everything (§8.4). */
function takeDueFollowUp(
  s: GameState,
  ctx: SimContext,
): { card: Card; context?: Record<string, string> } | null {
  const day = s.clock.day;
  s.queue = s.queue.filter((q) => q.dueDay + 30 >= day && ctx.data.card.has(q.cardId));
  for (let i = 0; i < s.queue.length; i++) {
    const q = s.queue[i];
    if (q.dueDay > day) continue;
    const card = ctx.data.card.get(q.cardId)!;
    if (card.once && s.visits.seen[card.id]) {
      s.queue.splice(i--, 1);
      continue;
    }
    if (!evalCondition(s, ctx.data, card.when, { roll: true })) continue;
    s.queue.splice(i, 1);
    return { card, context: q.context };
  }
  return null;
}

/**
 * Called once per second of play. `hidden` seconds (a short tab switch, caught up on return) hold the waiting
 * visitor's clock and start no new visitor: only visible time counts toward onIgnore (§8.4, §5.9).
 */
export function tickVisits(s: GameState, ctx: SimContext, hidden = false): void {
  const V = ctx.data.economy.visits;
  const t = now(s);
  const cur = s.visits.current;
  if (cur) {
    const card = ctx.data.card.get(cur.cardId);
    if (cur.stage !== 'waiting') return;
    if (hidden) cur.heldMs = (cur.heldMs ?? 0) + 1000;
    else if (card && card.priority <= 0 && visitWaitedMs(s, cur) >= V.waitMs) ignoreVisit(s, ctx, 'office');
    return;
  }
  if (hidden) return;
  const due = takeDueFollowUp(s, ctx);
  if (due) {
    startOfficeVisit(s, ctx, due.card, due.context, true);
    return;
  }
  // A story visitor arrives within storyDelayMs of becoming eligible, but never on the heels of the last one.
  if (readyStoryCard(s, ctx))
    s.visits.nextAtMs = Math.min(
      s.visits.nextAtMs,
      Math.max(t + 3000, s.visits.storyCheckAtMs + V.storyDelayMs),
    );
  else s.visits.storyCheckAtMs = t;
  if (t < s.visits.nextAtMs) return;
  const card = pickOfficeCard(s, ctx);
  if (card) startOfficeVisit(s, ctx, card);
  else s.visits.nextAtMs = t + V.retryMs;
}

export type PlaceVisitResult = 'card' | 'rival' | 'empty' | 'cooldown' | 'locked' | 'busy';

export function placeVisitReason(s: GameState, data: GameData, placeId: string): PlaceVisitResult | null {
  const place = data.place.get(placeId);
  if (!place || !place.actions.some((a) => a.type === 'visit')) return 'locked';
  if (place.unlock && !evalCondition(s, data, place.unlock, { roll: false })) return 'locked';
  if (s.places.encounter) return 'busy';
  const last = s.places.lastVisitDay[placeId];
  if (last !== undefined && s.clock.day < last + data.city.placeRules.visitCooldownDays) return 'cooldown';
  return null;
}

export function visitPlace(s: GameState, ctx: SimContext, placeId: string): PlaceVisitResult {
  const data = ctx.data;
  const reason = placeVisitReason(s, data, placeId);
  if (reason) return reason;
  const place = data.place.get(placeId)!;
  s.places.lastVisitDay[placeId] = s.clock.day;
  s.places.current = placeId;
  const owner = s.blocks[place.block]?.owner ?? 'neutral';
  if (isEnemyFaction(s, owner) && rand(s) < data.city.placeRules.rivalBlockEncounterChance) {
    if (startEncounterFromPool(s, ctx, 'rival_encounter', placeId)) return 'rival';
  }
  const card = pickFromPool(s, ctx, 'place', placeId);
  if (card) {
    startEncounter(s, ctx, card, placeId);
    return 'card';
  }
  addRespect(s, data, data.city.placeRules.emptyVisit.respect);
  s.places.encounter = {
    cardId: '',
    speakerId: '',
    startedMs: now(s),
    stage: 'result',
    place: placeId,
    empty: true,
  };
  return 'empty';
}

export function storyVisitPending(s: GameState, ctx: SimContext): boolean {
  return (
    !!readyStoryCard(s, ctx) ||
    s.queue.some(
      (q) => q.dueDay <= s.clock.day && cardEligible(s, ctx.data, ctx.data.card.get(q.cardId)!, false),
    )
  );
}
