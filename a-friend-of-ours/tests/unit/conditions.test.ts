import { describe, expect, it } from 'vitest';
import { compare, evalCondition, statValue } from '../../src/sim/storylets/conditions';
import type { Condition } from '../../src/content/types';
import { data, fresh } from './setup';

const NO_ROLL = { roll: false };

describe('compare', () => {
  it('checks every numeric operator', () => {
    expect(compare(5, { eq: 5 })).toBe(true);
    expect(compare(5, { eq: 4 })).toBe(false);
    expect(compare(5, { gte: 5, lte: 5 })).toBe(true);
    expect(compare(5, { gt: 5 })).toBe(false);
    expect(compare(5, { lt: 6 })).toBe(true);
    expect(compare(5, {})).toBe(true);
  });
});

describe('evalCondition (§8.2)', () => {
  const ev = (c: Condition, mutate?: (s: ReturnType<typeof fresh>['s']) => void) => {
    const { s } = fresh();
    mutate?.(s);
    return evalCondition(s, data, c, NO_ROLL);
  };

  it('treats a missing condition as true', () => {
    const { s } = fresh();
    expect(evalCondition(s, data, undefined, NO_ROLL)).toBe(true);
  });

  it('combines with all / any / not', () => {
    const t: Condition = { stat: 'cash', gte: 0 };
    const f: Condition = { stat: 'cash', lt: 0 };
    expect(ev({ all: [t, t] })).toBe(true);
    expect(ev({ all: [t, f] })).toBe(false);
    expect(ev({ any: [f, t] })).toBe(true);
    expect(ev({ any: [f, f] })).toBe(false);
    expect(ev({ not: f })).toBe(true);
    expect(ev({ all: [] })).toBe(true);
    expect(ev({ any: [] })).toBe(false);
  });

  it('reads stats', () => {
    expect(ev({ stat: 'cash', gte: 1000 }, (s) => (s.cash = 1000))).toBe(true);
    expect(ev({ stat: 'greed', gt: 40 }, (s) => (s.meters.greed = 50))).toBe(true);
    expect(ev({ stat: 'suspicion.feds', gte: 10 }, (s) => (s.suspicion.feds = 12))).toBe(true);
    expect(ev({ stat: 'day', eq: 1 })).toBe(true);
    expect(ev({ stat: 'soldiers', gte: 1 }, (s) => (s.soldiers = 0))).toBe(false);
    expect(ev({ stat: 'blocks', eq: 2 })).toBe(true);
    const { s } = fresh();
    expect(statValue(s, data, 'nonsense')).toBe(0);
    expect(statValue(s, data, 'crewSize')).toBe(s.crew.length);
  });

  it('reads flags as booleans, numbers or exact booleans', () => {
    expect(ev({ flag: 'father_killed' })).toBe(true);
    expect(ev({ flag: 'never_set' })).toBe(false);
    expect(ev({ flag: 'never_set', eq: false } as Condition)).toBe(true);
    expect(ev({ flag: 'debt', gte: 2 } as Condition, (s) => (s.flags.debt = 3))).toBe(true);
    expect(ev({ flag: 'father_killed', gte: 1 } as Condition)).toBe(true);
  });

  it('checks ownership with and without counts', () => {
    expect(ev({ owns: 'protection' })).toBe(false);
    expect(ev({ owns: 'protection' }, (s) => (s.businesses.protection.owned = 2))).toBe(true);
    expect(ev({ owns: 'protection', gte: 3 } as Condition, (s) => (s.businesses.protection.owned = 2))).toBe(
      false,
    );
  });

  it('checks rank, chapter, beat, faction, origin and blocks', () => {
    expect(ev({ rank: { eq: 0 } })).toBe(true);
    expect(ev({ chapter: 1 })).toBe(true);
    expect(ev({ chapter: { gte: 2 } })).toBe(false);
    expect(ev({ beat: { gte: 1 } })).toBe(true);
    expect(ev({ faction: ['ferro'] })).toBe(false);
    expect(ev({ faction: ['ferro'] }, (s) => (s.player.factionId = 'ferro'))).toBe(true);
    expect(ev({ origin: ['heir', 'kid'] })).toBe(true);
    expect(ev({ origin: ['kid'] })).toBe(false);
    expect(ev({ blocks: { gte: 3 } })).toBe(false);
  });

  it('checks npcs by status, tag, loyalty and crew membership', () => {
    expect(ev({ npc: 'sal', inCrew: true } as Condition)).toBe(true);
    expect(ev({ npc: 'sal', status: 'active' } as Condition)).toBe(true);
    expect(ev({ npc: 'sal', status: 'jailed' } as Condition)).toBe(false);
    expect(
      ev({ npc: 'sal', hasTag: 'owed' } as Condition, (s) => s.npcs.sal.tags.push({ tag: 'owed' })),
    ).toBe(true);
    expect(ev({ npc: 'sal', loyalty: { gte: 101 } } as Condition)).toBe(false);
    expect(ev({ npc: 'nobody' } as Condition)).toBe(false);
  });

  it('checks rivals by phase and stat', () => {
    expect(ev({ rival: 'velvet', phase: 'stable' } as Condition)).toBe(true);
    expect(ev({ rival: 'velvet', phase: 'gone' } as Condition)).toBe(false);
    expect(
      ev(
        { rival: 'velvet', stat: 'evidence', gte: 5 } as Condition,
        (s) => (s.rivals.velvet.stats.evidence = 6),
      ),
    ).toBe(true);
    expect(ev({ rival: 'nobody' } as Condition)).toBe(false);
  });

  it('checks items, pets and profile', () => {
    expect(ev({ hasItem: 'safe' })).toBe(false);
    expect(ev({ hasItem: 'safe' }, (s) => s.lifestyle.officeItems.push('safe'))).toBe(true);
    expect(ev({ hasItem: 'car_sedan' }, (s) => s.lifestyle.owned.push('car_sedan'))).toBe(true);
    expect(ev({ hasPet: 'parrot' })).toBe(false);
    expect(
      ev({ hasPet: 'parrot' }, (s) => (s.lifestyle.pets.parrot = { fedUntilDay: 9, age: 0, unfedDays: 0 })),
    ).toBe(true);
    expect(ev({ profile: 'portal12' })).toBe(true);
    expect(ev({ profile: 'mature' })).toBe(false);
  });

  it('only rolls chance when asked, deterministically from the seed', () => {
    const { s } = fresh(42);
    const before = s.rngState;
    expect(evalCondition(s, data, { chance: 0 }, NO_ROLL)).toBe(true);
    expect(s.rngState).toBe(before);
    expect(evalCondition(s, data, { chance: 0 }, { roll: true })).toBe(false);
    expect(evalCondition(s, data, { chance: 1 }, { roll: true })).toBe(true);
    const a = fresh(7).s;
    const b = fresh(7).s;
    const rolls = (x: typeof a) =>
      Array.from({ length: 20 }, () => evalCondition(x, data, { chance: 0.5 }, { roll: true }));
    expect(rolls(a)).toEqual(rolls(b));
  });

  it('rejects unknown predicates', () => {
    expect(ev({ bogus: 1 } as unknown as Condition)).toBe(false);
  });
});

describe('faction-locked story cards (0.4.3 review)', () => {
  const card = (id: string) => {
    const c = data.cards.find((x) => x.id === id);
    if (!c) throw new Error(`missing card ${id}`);
    return c;
  };
  const on = (faction: 'ferro' | 'bellini' | null, id: string) => {
    const { s } = fresh();
    s.player.factionId = faction;
    s.player.rankIndex = 3;
    s.clock.day = 40;
    return evalCondition(s, data, card(id).when, NO_ROLL);
  };
  it('offers the Velvet poach only on the Ferro path', () => {
    expect(on('ferro', 'ch1_velvet_poach')).toBe(true);
    expect(on('bellini', 'ch1_velvet_poach')).toBe(false);
    expect(on(null, 'ch1_velvet_poach')).toBe(false);
  });
  it('offers the Velvet cut only on the Bellini path', () => {
    expect(on('bellini', 'ch1_velvet_cut')).toBe(true);
    expect(on('ferro', 'ch1_velvet_cut')).toBe(false);
    expect(on(null, 'ch1_velvet_cut')).toBe(false);
  });
});
