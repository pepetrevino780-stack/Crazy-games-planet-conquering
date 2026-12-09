// ROADMAP acceptance items that need a test of their own.
import { describe, expect, it } from 'vitest';
import { attackOdds, startAttack } from '../../src/sim/turf';
import { doActivity } from '../../src/sim/lifestyle';
import { mulberry32Next } from '../../src/sim/rng';
import { data, fresh } from './setup';

describe('M7: Randomize always composes a complete portrait', () => {
  it('50 random looks resolve every layer against the atlas', async () => {
    const { randomLook } = await import('../../src/ui/look');
    const { portraitPartKeys } = await import('../../src/ui/gfx');
    let seed = 99;
    const rand = () => {
      const [v, next] = mulberry32Next(seed);
      seed = next;
      return v;
    };
    const outfits = Object.keys(data.lifestyle.appearance.outfitParts);
    for (let i = 0; i < 50; i++) {
      const a = randomLook(rand, outfits);
      const keys = portraitPartKeys(a);
      const has = (prefix: string) => keys.some((k) => k.startsWith(prefix));
      for (const layer of ['outfit/', 'neck/', 'head/', 'brows/', 'hair/'])
        expect(has(layer), `${layer} for ${JSON.stringify(a)}`).toBe(true);
      if (a.eyewear) expect(has('eyewear/')).toBe(true);
      if (a.earrings) expect(has('earrings/')).toBe(true);
      if (a.facial === 'stubble') expect(has('stubble/')).toBe(true);
      else if (a.facial && a.facial !== 'none') expect(has('facial/')).toBe(true);
    }
  });
});

describe('M8: the odds shown before an attack are the odds it resolves with', () => {
  it('startAttack records exactly the previewed win probability', () => {
    const { s, ctx } = fresh();
    s.flags.city_unlocked = true;
    s.soldiers = 30;
    const target = data.city.blocks.find(
      (b) => s.blocks[b.id].owner !== 'player' && b.neighbors.some((n) => s.blocks[n]?.owner === 'player'),
    )!;
    s.blocks[target.id].defenders = 6;
    const shown = attackOdds(s, data, target.id, 12).pWin;
    expect(startAttack(s, ctx, target.id, 12)).toBe(true);
    expect(s.war?.pWin).toBe(shown);
  });
});

describe('M10: tolerance weakens repeated coping activities', () => {
  it('the second use in a row relieves less anxiety than the first', () => {
    const act = data.lifestyle.activities.find((a) => a.id === 'therapist')!;
    const { s, ctx } = fresh();
    s.cash = 1e9;
    s.player.rankIndex = 5;
    s.flags.therapist_unlocked = true;
    s.meters.anxiety = 90;
    expect(doActivity(s, ctx, act.id, 0)).toBe(true);
    const first = 90 - s.meters.anxiety;
    s.meters.anxiety = 90;
    s.lifestyle.cooldownUntil = {};
    expect(doActivity(s, ctx, act.id, 0)).toBe(true);
    const second = 90 - s.meters.anxiety;
    expect(second).toBeLessThan(first);
  });
});
