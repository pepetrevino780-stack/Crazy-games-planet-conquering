import { describe, expect, it } from 'vitest';
import { reduce, type Action } from '../../src/sim/reducer';
import { step } from '../../src/sim/tick';
import { serialize } from '../../src/sim/save';
import { fresh } from './setup';

// Same seed + same actions → the same state, byte for byte (§3.4).
function play(seed: number): string {
  const { s, ctx } = fresh(seed, 'kid');
  const script: [number, Action][] = [
    [5, { type: 'hustleClick' }],
    [12, { type: 'buyBusiness', id: 'protection', mode: 1 }],
    [40, { type: 'chooseOption', target: 'office', index: 0 }],
    [45, { type: 'dismissVisit', target: 'office' }],
    [300, { type: 'buyBusiness', id: 'protection', mode: 'max' }],
  ];
  for (let i = 0; i < 6000; i++) {
    for (const [at, a] of script) if (at === i) reduce(s, ctx, a);
    if (i % 7 === 0) reduce(s, ctx, { type: 'hustleClick' });
    step(s, ctx);
    ctx.events.length = 0;
  }
  return serialize(s);
}

describe('determinism', () => {
  it('replays identically from the same seed', () => {
    expect(play(1234)).toBe(play(1234));
  });
  it('different seeds lead to different games', () => {
    expect(play(1)).not.toBe(play(2));
  });
});
