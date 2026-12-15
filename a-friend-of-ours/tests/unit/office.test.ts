// The office grows with you (0.4.0 §9): origin start stages, repairs that raise the stage, rank gates that check
// it, items and pets that need it, and nothing that wears out or happens while away.
import { describe, expect, it } from 'vitest';
import {
  officeAnxietyRelief,
  officeOverlays,
  officeRespectInVisits,
  officeStage,
  projectsAt,
  repairOffice,
  stageLock,
  startStage,
} from '../../src/sim/office';
import { buyOfficeItem, buyPet } from '../../src/sim/lifestyle';
import { evalCondition } from '../../src/sim/storylets/conditions';
import { nextRankGate } from '../../src/sim/ranks';
import { applyOffline } from '../../src/sim/offline';
import { reduce } from '../../src/sim/reducer';
import { MAX_FLASH_HZ, flashHz } from '../../src/ui/flashrate';
import type { GameState } from '../../src/sim/state';
import type { SimContext } from '../../src/sim/context';
import { data, fresh } from './setup';

const C = data.office.condition;

function repairStage(s: GameState, ctx: SimContext): void {
  for (const p of projectsAt(data, officeStage(s, data))) expect(repairOffice(s, ctx, p.id)).toBe(true);
}

describe('office: where each origin starts', () => {
  it('Debtor and Kid start in the dump, the Exile in a shabby room, the Veteran and the Heir in a plain office', () => {
    const want: Record<string, number> = { debtor: 0, kid: 0, exile: 1, veteran: 2, heir: 2 };
    for (const [origin, stage] of Object.entries(want)) {
      const { s } = fresh(1, origin);
      expect(officeStage(s, data), origin).toBe(stage);
      expect(startStage(data, origin)).toBe(stage);
    }
  });

  it("the Heir inherits the father's portrait; the Debtor's office has repo notices until the debt is paid", () => {
    const heir = fresh(1, 'heir').s;
    expect(heir.lifestyle.officeItems).toContain('family_portrait');
    const debtor = fresh(1, 'debtor').s;
    const ids = () => officeOverlays(debtor, data).map((o) => o.id);
    expect(ids()).toContain('repo_notices');
    expect(ids()).toContain('roof_leak');
    expect(ids()).toContain('crate_desk');
    debtor.flags.debt_paid = true;
    expect(ids()).not.toContain('repo_notices');
    expect(officeOverlays(fresh(1, 'kid').s, data).map((o) => o.id)).toContain('cab_board');
    expect(officeOverlays(fresh(1, 'exile').s, data).map((o) => o.id)).toContain('cobwebs');
  });

  it('a save from before 0.4.0 (no office state) keeps the office it had', () => {
    const { s } = fresh(1, 'debtor');
    delete s.office;
    expect(officeStage(s, data)).toBe(C.legacyStage);
    expect(officeOverlays(s, data).filter((o) => o.kind === 'defect')).toEqual([]);
  });
});

describe('office: repairs', () => {
  it('each project fixes one defect; finishing the stage raises it; costs escalate', () => {
    const { s, ctx } = fresh(1, 'debtor');
    s.cash = 1e7;
    const before = officeOverlays(s, data).length;
    const first = projectsAt(data, 0)[0];
    expect(reduce(s, ctx, { type: 'repairOffice', id: first.id })).toBe(true);
    expect(officeOverlays(s, data).map((o) => o.id)).not.toContain(first.defect);
    expect(officeOverlays(s, data).length).toBe(before - 1);
    expect(officeStage(s, data)).toBe(0);
    expect(repairOffice(s, ctx, first.id)).toBe(false); // once is enough
    for (const p of projectsAt(data, 0).slice(1)) repairOffice(s, ctx, p.id);
    expect(officeStage(s, data)).toBe(1);
    expect(ctx.events.some((e) => e.type === 'officeStage' && e.stage === 1)).toBe(true);
    const costs = C.projects.filter((p) => !p.item).map((p) => p.cost);
    expect(costs).toEqual([...costs].sort((a, b) => a - b));
  });

  it("a later stage's project waits, and nothing is bought without the money", () => {
    const { s, ctx } = fresh(1, 'debtor');
    s.cash = 1e7;
    expect(repairOffice(s, ctx, projectsAt(data, 1)[0].id)).toBe(false);
    s.cash = 0;
    expect(repairOffice(s, ctx, projectsAt(data, 0)[0].id)).toBe(false);
    expect(s.office?.done).toEqual([]);
  });

  it('from the dump to a boss office: the oak desk project buys the desk, and every Boss touch shows', () => {
    const { s, ctx } = fresh(1, 'debtor');
    s.cash = 1e9;
    for (let st = 0; st < C.maxStage; st++) repairStage(s, ctx);
    expect(officeStage(s, data)).toBe(C.maxStage);
    expect(s.lifestyle.officeItems).toContain('desk_oak');
    const ids = officeOverlays(s, data).map((o) => o.id);
    expect(ids).toEqual(expect.arrayContaining(['name_plate', 'drapes', 'chandelier']));
    expect(officeOverlays(s, data).filter((o) => o.kind !== 'upgrade')).toEqual([]);
    expect(officeAnxietyRelief(s, data)).toBe(
      C.projects.reduce((a, p) => a + (p.effects.anxietyRelief ?? 0), 0),
    );
    expect(officeRespectInVisits(s, data)).toBeGreaterThan(0);
  });

  it('buying the oak desk in HQ ticks off its Boss project', () => {
    const { s, ctx } = fresh(1, 'heir');
    s.cash = 1e9;
    repairStage(s, ctx);
    expect(officeStage(s, data)).toBe(3);
    for (const p of projectsAt(data, 3).filter((p) => !p.item)) repairOffice(s, ctx, p.id);
    expect(officeStage(s, data)).toBe(3);
    expect(buyOfficeItem(s, ctx, 'desk_oak')).toBe(true);
    expect(officeStage(s, data)).toBe(4);
  });

  it('repairs never wear out, and nothing happens to the office while away', () => {
    const { s, ctx } = fresh(1, 'debtor');
    s.cash = 1e6;
    repairOffice(s, ctx, projectsAt(data, 0)[0].id);
    const office = JSON.stringify(s.office);
    applyOffline(s, ctx, 12 * 3600 * 1000);
    expect(JSON.stringify(s.office)).toBe(office);
  });
});

describe('office: what needs the stage', () => {
  it('getting made needs stage 1 and capo stage 3, in the gate and in the story card', () => {
    expect(data.factions.rankGates.find((g) => g.rank === 1)?.officeStage).toBe(1);
    expect(data.factions.rankGates.find((g) => g.rank === 2)?.officeStage).toBe(3);
    const { s, ctx } = fresh(1, 'debtor');
    const ceremony = data.card.get('ch1_story_ceremony');
    if (!ceremony) throw new Error('no ceremony');
    s.chapter.beat = 7;
    s.respect = 500;
    s.lifetimeEarnings = 1e6;
    s.player.factionId = 'ferro';
    expect(evalCondition(s, data, ceremony.when, { roll: false })).toBe(false);
    expect(nextRankGate(s, data)?.office).toEqual({ have: 0, need: 1 });
    s.cash = 1e6;
    repairStage(s, ctx);
    expect(evalCondition(s, data, ceremony.when, { roll: false })).toBe(true);
    const capo = data.card.get('ch1_story_capo');
    if (!capo) throw new Error('no capo');
    expect(JSON.stringify(capo.when)).toContain('"officeStage","gte":3');
  });

  it('some office items and pets need a better office', () => {
    const { s, ctx } = fresh(1, 'debtor');
    s.cash = 1e7;
    expect(stageLock(s, data, 'jukebox')).toBe(2);
    expect(buyOfficeItem(s, ctx, 'jukebox')).toBe(false);
    expect(buyPet(s, ctx, 'crocodile')).toBe(false);
    expect(buyOfficeItem(s, ctx, 'drawer_gun')).toBe(true);
    repairStage(s, ctx);
    repairStage(s, ctx);
    expect(stageLock(s, data, 'jukebox')).toBeNull();
    expect(buyOfficeItem(s, ctx, 'jukebox')).toBe(true);
    expect(buyPet(s, ctx, 'crocodile')).toBe(true);
  });

  it('the bulb flickers under 3 Hz', () => {
    expect(flashHz(C.flicker.halfMs * 2)).toBeLessThanOrEqual(MAX_FLASH_HZ);
  });
});
