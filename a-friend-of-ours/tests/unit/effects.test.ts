import { describe, expect, it } from 'vitest';
import { applyEffect, applyEffects } from '../../src/sim/storylets/effects';
import type { Effect } from '../../src/content/types';
import { fresh } from './setup';

function run(effects: Effect[], mutate?: (s: ReturnType<typeof fresh>['s']) => void) {
  const f = fresh();
  mutate?.(f.s);
  applyEffects(f.s, f.ctx, effects);
  return f;
}

describe('effects (§8.3)', () => {
  it('adds cash, never below zero, and counts gains as earnings', () => {
    const { s } = run([{ add: { cash: 100 } }]);
    expect(s.cash).toBe(600);
    expect(s.lifetimeEarnings).toBeGreaterThanOrEqual(100);
    expect(run([{ add: { cash: -10000 } }]).s.cash).toBe(0);
  });
  it('adds meters, suspicion, respect and soldiers', () => {
    const { s } = run(
      [{ add: { greed: 10, anxiety: 5, 'suspicion.cops': 7, soldiers: 2.4, respect: 3 } }],
      (x) => {
        x.meters.greed = 0;
        x.meters.anxiety = 0;
        x.suspicion.cops = 0;
        x.respect = 0;
      },
    );
    expect(s.meters.greed).toBeGreaterThan(0);
    expect(s.meters.anxiety).toBeGreaterThan(0);
    expect(s.suspicion.cops).toBe(7);
    expect(s.soldiers).toBe(5);
    expect(s.respect).toBeGreaterThan(0);
  });
  it('takes a percentage of cash', () => {
    expect(run([{ addPct: { cash: -0.5 } }]).s.cash).toBe(250);
  });
  it('sets and increments flags', () => {
    const { s } = run([
      { flag: { met_doyle: true, debt: 2 } },
      { flag: { debt: '+3' } },
      { flag: { word: 'yes' } },
    ]);
    expect(s.flags.met_doyle).toBe(true);
    expect(s.flags.debt).toBe(5);
    expect(s.flags.word).toBe(true);
  });
  it('changes npcs: tags, loyalty (clamped), status and joining', () => {
    const { s } = run([{ npc: 'sal', addTag: 'owed', tagDays: 3, loyalty: 500 }]);
    expect(s.npcs.sal.tags.find((t) => t.tag === 'owed')?.untilDay).toBe(s.clock.day + 3);
    expect(s.npcs.sal.loyalty).toBe(100);
    const removed = run([
      { npc: 'sal', addTag: 'owed' },
      { npc: 'sal', removeTag: 'owed' },
    ]).s;
    expect(removed.npcs.sal.tags.some((t) => t.tag === 'owed')).toBe(false);
    const gone = run([{ npc: 'sal', status: 'gone' }]).s;
    expect(gone.crew).not.toContain('sal');
    expect(gone.npcs.sal.status).toBe('gone');
    const jailed = run([{ npc: 'sal', status: 'jailed', days: 4 }]).s;
    expect(jailed.npcs.sal.status).toBe('jailed');
    const joined = run([{ npc: 'tommy', join: 'muscle' }]).s;
    expect(joined.crew).toContain('tommy');
    expect(run([{ npc: 'nobody', loyalty: 5 }]).s.crew).toEqual(fresh().s.crew);
  });
  it('changes rival stats and phases', () => {
    const { s } = run([
      { rival: 'velvet', stat: 'evidence', add: 3 },
      { rival: 'velvet', phase: 'falling' },
    ]);
    expect(s.rivals.velvet.stats.evidence).toBe(3);
    expect(s.rivals.velvet.phase).toBe('falling');
  });
  it('closes and removes business copies', () => {
    const { s } = run([{ business: 'protection', remove: 2 }], (x) => (x.businesses.protection.owned = 5));
    expect(s.businesses.protection.owned).toBe(3);
    const closed = run(
      [{ business: 'protection', close: { minutes: 5, copies: 2 } }],
      (x) => (x.businesses.protection.owned = 5),
    ).s;
    expect(closed.businesses.protection.closedCopies).toBe(2);
  });
  it('unlocks, boosts and queues follow-ups', () => {
    const f = run([
      { unlock: 'laundromat' },
      { boost: { id: 'test', mult: 2, minutes: 1 } },
      { followUp: { card: 'ch1_sal_first_job', inDays: 2 } },
    ]);
    expect(f.s.unlocked.laundromat).toBe(true);
    expect(f.s.boosts.find((b) => b.id === 'test')?.untilMs).toBe(f.s.clock.activeMs + 60000);
    expect(f.s.queue).toContainEqual({ cardId: 'ch1_sal_first_job', dueDay: f.s.clock.day + 2 });
    expect(f.ctx.events.some((e) => e.type === 'boost')).toBe(true);
  });
  it('replaces a boost with the same id instead of stacking', () => {
    const { s } = run([
      { boost: { id: 'x', mult: 2, minutes: 1 } },
      { boost: { id: 'x', mult: 3, minutes: 1 } },
    ]);
    expect(s.boosts.filter((b) => b.id === 'x')).toHaveLength(1);
    expect(s.boosts.find((b) => b.id === 'x')?.mult).toBe(3);
  });
  it('posts news, sets the faction, the bribe, tattoos and scars', () => {
    const { s } = run([
      { news: { en: 'HELLO', es: 'HOLA' } },
      { setFaction: 'ferro' },
      { bribe: { agency: 'cops', setLevel: 2 } },
      { unlockTattoo: 'rose' },
      { addScar: 'cheek' },
      { addScar: 'cheek' },
    ]);
    expect(s.news[0]?.text.en ?? JSON.stringify(s.news)).toContain('HELLO');
    expect(s.player.factionId).toBe('ferro');
    expect(s.bribes.cops.level).toBe(2);
    expect(s.player.appearance.tattoos).toContainEqual({ design: 'rose', slot: 'hand' });
    expect(s.player.appearance.scars.filter((x) => x === 'cheek')).toHaveLength(1);
  });
  it('ranks up within the chapter ceiling, never for the Kid', () => {
    const up = run([{ rankUp: true }]);
    expect(up.s.player.rankIndex).toBe(1);
    expect(up.ctx.events.some((e) => e.type === 'rankUp')).toBe(true);
    expect(run([{ rankUp: true }], (s) => (s.flags.never_made = true)).s.player.rankIndex).toBe(0);
    expect(
      run([
        { rankUp: true },
        { rankUp: true },
        { rankUp: true },
        { rankUp: true },
        { rankUp: true },
        { rankUp: true },
      ]).s.player.rankIndex,
    ).toBeLessThan(6);
  });
  it('moves the story: beats, chapter end and endings', () => {
    const f = run([{ beat: 4 }, { endChapter: 1 }, { ending: 'quiet' }]);
    expect(f.s.chapter.beat).toBe(4);
    expect(f.s.chapter.completed).toBe(true);
    expect(f.s.ending).toBe('quiet');
    expect(f.ctx.events.map((e) => e.type)).toEqual(
      expect.arrayContaining(['beat', 'chapterEnd', 'ending', 'save']),
    );
  });
  it('branches on chance with then / else', () => {
    expect(run([{ chance: 1, then: [{ flag: { a: true } }], else: [{ flag: { b: true } }] }]).s.flags.a).toBe(
      true,
    );
    const f = run([{ chance: 0, then: [{ flag: { a: true } }], else: [{ flag: { b: true } }] }]);
    expect(f.s.flags.b).toBe(true);
    expect(f.s.flags.a).toBeUndefined();
    const g = fresh();
    applyEffect(g.s, g.ctx, { chance: 0, then: [{ flag: { a: true } }] });
    expect(g.s.flags.a).toBeUndefined();
  });
});
