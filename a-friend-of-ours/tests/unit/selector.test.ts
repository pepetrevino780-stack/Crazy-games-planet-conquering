import { describe, expect, it } from 'vitest';
import {
  cardBasicsOk,
  cardEligible,
  pickFromPool,
  pickOfficeCard,
  poolOpen,
  readyStoryCard,
  speakerAvailable,
} from '../../src/sim/storylets/selector';
import { weightedPick } from '../../src/sim/rng';
import { data, fresh } from './setup';

const card = (id: string) => {
  const c = data.card.get(id);
  if (!c) throw new Error(`missing card ${id}`);
  return c;
};

describe('storylet selector (§8.4)', () => {
  it('skips once-cards already seen', () => {
    const { s } = fresh();
    const c = card('ch1_lou_wheels');
    s.visits.seen[c.id] = 1;
    expect(cardBasicsOk(s, data, c)).toBe(false);
  });
  it('respects cooldowns until the day passes', () => {
    const { s } = fresh();
    const c = card('ch1_mama_sunday');
    s.visits.cooldownUntilDay[c.id] = s.clock.day + 3;
    expect(cardBasicsOk(s, data, c)).toBe(false);
    s.clock.day += 3;
    expect(cardBasicsOk(s, data, c)).toBe(true);
  });
  it('never offers cards from a later chapter', () => {
    const { s } = fresh();
    expect(cardBasicsOk(s, data, { ...card('ch1_mama_sunday'), chapter: 2 })).toBe(false);
  });
  it('needs the speaker to be free', () => {
    const { s } = fresh();
    expect(speakerAvailable(s, 'generic:cop')).toBe(true);
    expect(speakerAvailable(s, 'sal')).toBe(true);
    s.npcs.sal.status = 'jailed';
    expect(speakerAvailable(s, 'sal')).toBe(false);
  });
  it('opens meter pools only past their thresholds', () => {
    const { s } = fresh();
    s.meters.anxiety = 0;
    expect(poolOpen(s, data, 'paranoid')).toBe(false);
    s.meters.anxiety = 100;
    expect(poolOpen(s, data, 'paranoid')).toBe(true);
    expect(poolOpen(s, data, 'anything_else')).toBe(true);
  });
  it('story cards come before the weighted draw', () => {
    const { s, ctx } = fresh();
    const story = readyStoryCard(s, ctx);
    if (story) expect(pickOfficeCard(s, ctx)?.id).toBe(story.id);
  });
  it('never returns an excluded or ineligible card', () => {
    const { s, ctx } = fresh(3);
    s.chapter.beat = 5;
    for (let i = 0; i < 50; i++) {
      const c = pickOfficeCard(s, ctx, 'ch1_mama_sunday');
      if (!c) continue;
      expect(c.id).not.toBe('ch1_mama_sunday');
      expect(cardBasicsOk(s, data, c)).toBe(true);
      expect(c.place).toBeUndefined();
    }
  });
  it('place pools only draw cards for that place', () => {
    const { s, ctx } = fresh(5);
    const placeCard = data.cards.find((c) => c.place && cardEligible(s, data, c, false));
    if (!placeCard?.place) return;
    for (let i = 0; i < 20; i++) {
      const c = pickFromPool(s, ctx, 'place', placeCard.place);
      if (c) expect(c.place).toBe(placeCard.place);
    }
  });
  it('weighted picks follow the weights', () => {
    const { s } = fresh(11);
    const counts = { a: 0, b: 0, c: 0 };
    for (let i = 0; i < 4000; i++) {
      const k = weightedPick(s, [
        { item: 'a' as const, weight: 1 },
        { item: 'b' as const, weight: 3 },
        { item: 'c' as const, weight: 0 },
      ]);
      if (k) counts[k]++;
    }
    expect(counts.c).toBe(0);
    expect(counts.b / counts.a).toBeGreaterThan(2.4);
    expect(counts.b / counts.a).toBeLessThan(3.6);
    expect(weightedPick(s, [])).toBeNull();
  });
  it('follow-ups queued by an effect jump ahead of everything when due', async () => {
    const { tickVisits } = await import('../../src/sim/storylets/visits');
    const { s, ctx } = fresh(2);
    s.visits.current = null;
    const target = data.cards.find(
      (c) =>
        c.priority <= 0 &&
        !c.place &&
        JSON.stringify(c.when).indexOf('chance') < 0 &&
        cardEligible(s, data, c, false),
    );
    expect(target).toBeDefined();
    s.queue.push({ cardId: target!.id, dueDay: s.clock.day + 1 });
    s.visits.nextAtMs = Number.MAX_SAFE_INTEGER;
    tickVisits(s, ctx);
    const current = () => s.visits.current as { cardId: string } | null;
    expect(current()?.cardId).not.toBe(target!.id);
    s.clock.day += 1;
    s.visits.current = null;
    tickVisits(s, ctx);
    expect(current()?.cardId).toBe(target!.id);
    expect(s.queue.some((q) => q.cardId === target!.id)).toBe(false);
  });
});
