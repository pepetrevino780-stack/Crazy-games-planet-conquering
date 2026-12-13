import { describe, expect, it } from 'vitest';
import { reduce, type Action } from '../../src/sim/reducer';
import { step } from '../../src/sim/tick';
import { computeEconomy } from '../../src/sim/economy';
import { AGENCIES } from '../../src/content/types';
import { data, fresh } from './setup';

function rich(seed = 1) {
  const f = fresh(seed);
  f.s.cash = 1e12;
  f.s.respect = 5000;
  f.s.flags.city_unlocked = true;
  f.s.soldiers = 40;
  return { ...f, act: (a: Action) => reduce(f.s, f.ctx, a) };
}

describe('reducer: every player intent', () => {
  it('hustles and buys rackets and upgrades', () => {
    const { s, act } = rich();
    const cash = s.cash;
    expect(act({ type: 'hustleClick' })).toBe(true);
    expect(s.stats.clicks).toBe(1);
    expect(act({ type: 'buyBusiness', id: 'protection', mode: 10 })).toBe(true);
    expect(s.businesses.protection.owned).toBe(10);
    expect(act({ type: 'buyUpgrade', id: 'protection' })).toBe(true);
    expect(s.businesses.protection.upgrades).toBe(1);
    expect(act({ type: 'buyClickUpgrade', id: 'better_shoes' })).toBe(true);
    expect(s.cash).toBeLessThan(cash);
    expect(computeEconomy(s, data).gross).toBeGreaterThan(0);
  });
  it('refuses what it cannot afford', () => {
    const { s, ctx } = fresh();
    s.cash = 0;
    expect(reduce(s, ctx, { type: 'buyBusiness', id: 'protection', mode: 1 })).toBe(false);
    expect(reduce(s, ctx, { type: 'buyBusiness', id: 'nope', mode: 1 })).toBe(false);
  });
  it('answers, dismisses and ignores visits', () => {
    const { s, act } = rich();
    expect(s.visits.current?.stage).toBe('waiting');
    expect(act({ type: 'chooseOption', target: 'office', index: 0 })).toBe(true);
    expect(s.visits.current?.stage).toBe('result');
    expect(act({ type: 'dismissVisit', target: 'office' })).toBe(true);
    expect(s.visits.current).toBeNull();
    expect(act({ type: 'ignoreVisit', target: 'office' })).toBe(false);
  });
  it('runs the crew: hire, assign, promote, fire', () => {
    const { s, act } = rich();
    s.player.rankIndex = 2;
    expect(act({ type: 'hireCrew', roleId: 'earner' })).toBe(true);
    const earner = s.crew[s.crew.length - 1];
    act({ type: 'buyBusiness', id: 'numbers', mode: 1 });
    act({ type: 'assignCrew', npcId: earner, target: 'numbers' });
    expect(act({ type: 'hireCrew', roleId: 'muscle' })).toBe(true);
    const muscle = s.crew[s.crew.length - 1];
    act({ type: 'assignCapo', npcId: muscle, districtId: 'flats' });
    expect(act({ type: 'fireCrew', npcId: earner })).toBe(true);
    expect(s.crew).not.toContain(earner);
  });
  it('pays bribes and keeps the city: soldiers, safehouses, garrisons, attacks', () => {
    const { s, act } = rich();
    for (const a of AGENCIES) act({ type: 'payBribe', agency: a, level: 1 });
    expect(s.bribes.cops.level).toBe(1);
    expect(act({ type: 'recruitSoldiers', count: 5 })).toBe(true);
    const mine = Object.keys(s.blocks).find((k) => s.blocks[k].owner === 'player')!;
    act({ type: 'buildSafehouse', blockId: mine });
    expect(s.blocks[mine].safehouse).toBe(true);
    const before = s.blocks[mine].defenders;
    act({ type: 'garrison', blockId: mine, delta: 2 });
    expect(s.blocks[mine].defenders).toBe(before + 2);
    const target = data.city.blocks.find(
      (b) => s.blocks[b.id].owner === 'neutral' && b.neighbors.includes(mine),
    );
    if (target) {
      expect(act({ type: 'startAttack', blockId: target.id, soldiers: 10 })).toBe(true);
      for (let i = 0; i < 60 && s.war; i++) step(s, rich().ctx);
    }
  });
  it('lives the life: activities, luxury, pets, office items, looks', () => {
    const { s, act } = rich();
    s.player.rankIndex = 3;
    for (const a of data.lifestyle.activities) act({ type: 'doActivity', id: a.id });
    for (const l of data.lifestyle.luxury) act({ type: 'buyLuxury', id: l.id });
    for (const p of data.lifestyle.pets) act({ type: 'buyPet', id: p.id });
    act({ type: 'feedPets' });
    for (const i of data.lifestyle.officeItems) act({ type: 'buyOfficeItem', id: i.id });
    act({ type: 'setOfficePick', slot: 'desk', id: 'desk_oak' });
    act({ type: 'setAppearance', appearance: { hair: 2 } });
    expect(s.player.appearance.hair).toBe(2);
    expect(act({ type: 'setName', name: '  Sal Rizzo ' })).toBe(true);
    expect(s.player.name).toBe('Sal Rizzo');
    expect(act({ type: 'setName', name: '   ' })).toBe(false);
    expect(act({ type: 'setName', name: 'Bartholomew Rizzo' })).toBe(false);
    expect(s.player.name).toBe('Sal Rizzo');
    expect(s.lifestyle.officeItems.length).toBeGreaterThan(0);
  });
  it('visits places, accepts offers, pays tribute and saves settings', () => {
    const { s, act } = rich();
    for (const p of data.city.places) {
      act({ type: 'visitPlace', placeId: p.id });
      act({ type: 'leavePlace' });
    }
    act({ type: 'acceptOffer', offer: 'hotStreak', viaAd: false });
    act({ type: 'payTribute', kind: 'cash' });
    act({ type: 'settings', settings: { textScale: 9, lang: 'es' } });
    expect(s.settings.textScale).toBe(1.5);
    expect(s.settings.lang).toBe('es');
  });
  it('supports every debug op', () => {
    const { s, act } = rich();
    const ops = [
      { op: 'cash', mult: 2 },
      { op: 'meter', id: 'greed', value: 70 },
      { op: 'suspicion', agency: 'cops', value: 80 },
      { op: 'rank', value: 1 },
      { op: 'beat', value: 5 },
      { op: 'card', id: 'ch1_mama_sunday' },
      { op: 'rivalAttack' },
      { op: 'raid', agency: 'cops' },
      { op: 'crisis', agency: 'feds' },
      { op: 'flag', name: 'x', value: true },
      { op: 'respect', value: 10 },
    ] as const;
    for (const debug of ops) act({ type: 'debug', debug });
    expect(s.meters.greed).toBe(70);
    expect(s.flags.x).toBe(true);
  });
});

describe('a long session (bot playthrough)', () => {
  it('reaches the chapter end inside the pacing targets', async () => {
    const { runSim } = await import('../../scripts/sim');
    const r = runSim({ hours: 4, origin: 'heir', seed: 7, cps: 3, faction: 'ferro', quiet: true });
    expect(r.milestones['rank 1']).toBeGreaterThanOrEqual(20);
    expect(r.milestones['rank 1']).toBeLessThanOrEqual(45);
    expect(r.milestones['chapter end']).toBeLessThanOrEqual(240);
    expect(r.final.blocks).toBeGreaterThan(2);
    // CrazyGames data module: 1 MB for all keys; the save is stored twice (save + backup).
    expect(r.final.saveBytes).toBeLessThan(250_000);
  }, 30_000);
  // ROADMAP M11: every origin and both families have a path to the end of Chapter 1 (beat 12).
  const paths = ['kid', 'heir', 'exile', 'veteran', 'debtor'].flatMap((origin) =>
    (['ferro', 'bellini'] as const).map((faction) => [origin, faction] as const),
  );
  it.each(paths)(
    'the %s origin with the %s family reaches beat 12 in 4 hours',
    async (origin, faction) => {
      const { runSim } = await import('../../scripts/sim');
      const r = runSim({ hours: 4, origin, seed: 3, cps: 3, faction, quiet: true });
      expect(r.final.faction).toBe(faction);
      expect(r.final.beat).toBe(12);
      expect(r.milestones['chapter end']).toBeLessThanOrEqual(240);
    },
    60_000,
  );
});
