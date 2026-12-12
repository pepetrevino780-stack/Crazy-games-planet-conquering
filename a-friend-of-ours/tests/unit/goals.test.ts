// Goals panel (SPEC §13.6) and the saved tutorial step: progress is read from state, the first goal is quick.
import { describe, expect, it } from 'vitest';
import { goalProgress, openGoals } from '../../src/sim/goals';
import { reduce } from '../../src/sim/reducer';
import { deserialize, serialize } from '../../src/sim/save';
import { data, fresh } from './setup';

describe('short goals', () => {
  it('a new game opens with three goals, and the first is a few clicks', () => {
    const { s } = fresh(1, 'kid');
    const open = openGoals(s, data, 3);
    expect(open).toHaveLength(3);
    expect(open[0].goal.kind).toBe('clicks');
    expect(open[0].need).toBeLessThanOrEqual(20);
  });
  it('finishing a goal moves the list on, and progress never overshoots', () => {
    const { s, ctx } = fresh(1, 'kid');
    const first = openGoals(s, data, 1)[0];
    for (let i = 0; i < first.need + 5; i++) reduce(s, ctx, { type: 'hustleClick' });
    expect(goalProgress(s, first.goal)).toMatchObject({ have: first.need, done: true });
    expect(openGoals(s, data, 3).some((g) => g.goal.id === first.goal.id)).toBe(false);
  });
  it('every goal id is unique and every own-goal names a racket', () => {
    const ids = data.chapters.goals.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const g of data.chapters.goals)
      if (g.kind === 'own') expect(data.business.has(g.biz ?? '')).toBe(true);
  });
});

describe('tutorial progress', () => {
  it('is saved by the reducer and refuses junk', () => {
    const { s, ctx } = fresh();
    expect(reduce(s, ctx, { type: 'tutorial', step: 3 })).toBe(true);
    expect(s.tutorial).toEqual({ step: 3, done: false });
    expect(reduce(s, ctx, { type: 'tutorial', step: -1 })).toBe(false);
    expect(reduce(s, ctx, { type: 'tutorial', step: 2.5 })).toBe(false);
    expect(reduce(s, ctx, { type: 'tutorial', step: 6, done: true })).toBe(true);
    expect(s.tutorial).toEqual({ step: 6, done: true });
  });
  it('survives a save and load', () => {
    const { s, ctx } = fresh();
    reduce(s, ctx, { type: 'tutorial', step: 4 });
    expect(deserialize(serialize(s)).tutorial).toEqual({ step: 4, done: false });
  });
});
