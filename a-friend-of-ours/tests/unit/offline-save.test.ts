import { describe, expect, it } from 'vitest';
import { applyOffline } from '../../src/sim/offline';
import { computeEconomy } from '../../src/sim/economy';
import { deserialize, exportSave, importSave, migrations, SaveError, serialize } from '../../src/sim/save';
import { SAVE_VERSION } from '../../src/sim/state';
import { data, fresh } from './setup';

describe('offline progress (§5.9)', () => {
  it('ignores short gaps', () => {
    const { s, ctx } = fresh();
    expect(applyOffline(s, ctx, 30_000)).toBeNull();
  });
  it('pays half of net income, capped at the cap', () => {
    const { s, ctx } = fresh();
    s.businesses.protection.owned = 20;
    const net = computeEconomy(s, data).netPerSec;
    const cash = s.cash;
    const r = applyOffline(s, ctx, 3600_000);
    expect(r?.seconds).toBe(3600);
    expect(r?.earned).toBeCloseTo(Math.max(0, net) * 3600 * data.economy.offline.efficiency, 6);
    expect(s.cash).toBeCloseTo(cash + (r?.earned ?? 0), 6);
    expect(s.offers.awayEarned).toBeCloseTo(r?.earned ?? 0, 6);
    const capped = fresh();
    capped.s.businesses.protection.owned = 20;
    const rc = applyOffline(capped.s, capped.ctx, 1000 * 3600_000);
    expect(rc?.seconds).toBe(data.economy.offline.capHours * 3600);
  });
  it('eases anxiety and picks away headlines', () => {
    const { s, ctx } = fresh();
    s.meters.anxiety = 50;
    const r = applyOffline(s, ctx, 7200_000);
    expect(s.meters.anxiety).toBeCloseTo(50 * (1 - data.economy.offline.anxietyDropPct));
    expect(r?.headlines.length).toBe(3);
    for (const h of r?.headlines ?? []) expect(h).toMatch(/^away\.headline\.\d+$/);
  });
  it('moves suspicion toward its target, not past it', () => {
    const { s, ctx } = fresh();
    s.suspicion.cops = 90;
    applyOffline(s, ctx, 8 * 3600_000);
    expect(s.suspicion.cops).toBeLessThan(90);
    expect(s.suspicion.cops).toBeGreaterThanOrEqual(0);
  });
});

describe('saves (§18)', () => {
  it('round-trips through serialize / deserialize', () => {
    const { s } = fresh(9);
    s.cash = 1234.5;
    s.flags.test = 3;
    const back = deserialize(serialize(s));
    expect(back).toEqual(s);
  });
  it('round-trips through export / import, including non-ASCII names', () => {
    const { s } = fresh();
    s.player.name = 'Niño Muñoz';
    expect(importSave(exportSave(s)).player.name).toBe('Niño Muñoz');
  });
  it('migrates a version-0 save forward', () => {
    const { s } = fresh();
    const old = JSON.parse(serialize(s)) as Record<string, unknown>;
    old.version = 0;
    delete (old.offers as Record<string, unknown>).awayEarned;
    const back = deserialize(JSON.stringify(old));
    expect(back.version).toBe(SAVE_VERSION);
    expect(back.offers.awayEarned).toBe(0);
    expect(Object.keys(migrations).length).toBeGreaterThanOrEqual(SAVE_VERSION);
  });
  it('migrates a version-1 save that knew the lookout card by its old id', () => {
    const { s } = fresh();
    const old = JSON.parse(serialize(s)) as Record<string, unknown>;
    old.version = 1;
    const was = 'ch1_street_lookout_kid';
    const visits = old.visits as Record<string, unknown>;
    visits.seen = { [was]: 1, ch1_beat_rival_push: 1 };
    visits.cooldownUntilDay = { [was]: 12 };
    visits.history = ['ch1_beat_rival_push', was];
    old.queue = [{ cardId: was, dueDay: 9, from: { card: was, option: 0, day: 4 } }];
    const back = deserialize(JSON.stringify(old));
    expect(back.version).toBe(2);
    expect(back.visits.seen).toEqual({ ch1_street_lookout: 1, ch1_beat_rival_push: 1 });
    expect(back.visits.cooldownUntilDay).toEqual({ ch1_street_lookout: 12 });
    expect(back.visits.history).toEqual(['ch1_beat_rival_push', 'ch1_street_lookout']);
    expect(back.queue[0]?.cardId).toBe('ch1_street_lookout');
    expect(back.queue[0]?.from?.card).toBe('ch1_street_lookout');
    expect(JSON.stringify(back)).not.toContain(was);
    expect(data.cards.some((c) => c.id === 'ch1_street_lookout')).toBe(true);
  });
  it('rejects broken, foreign and future saves', () => {
    const { s } = fresh();
    expect(() => deserialize('not json')).toThrow(SaveError);
    expect(() => deserialize('[]')).toThrow(SaveError);
    expect(() => deserialize(JSON.stringify({ ...s, version: SAVE_VERSION + 1 }))).toThrow(SaveError);
    expect(() => deserialize(JSON.stringify({ ...s, cash: 'lots' }))).toThrow(SaveError);
    expect(() => deserialize(JSON.stringify({ ...s, player: undefined }))).toThrow(SaveError);
    expect(() => importSave('%%%')).toThrow(SaveError);
  });
});
