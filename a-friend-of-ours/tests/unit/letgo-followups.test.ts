// Let go follow-ups (0.4.3): a talker brings Doyle, a detective and the Fed, then comes back in person
// (crew.json letGo.followUps). Everything waits for active play; letgo cards only ever come from the queue.
import { describe, expect, it } from 'vitest';
import { generateCrewNpc, joinCrew } from '../../src/sim/crew';
import { dailyExCrew, letGo, rejoinRole } from '../../src/sim/letgo';
import { applyEffects } from '../../src/sim/storylets/effects';
import { statValue } from '../../src/sim/storylets/conditions';
import { pickOfficeCard } from '../../src/sim/storylets/selector';
import { chooseOption, optionAllowed, tickVisits } from '../../src/sim/storylets/visits';
import { step } from '../../src/sim/tick';
import { now } from '../../src/sim/helpers';
import type { GameState } from '../../src/sim/state';
import type { SimContext } from '../../src/sim/context';
import { data, fresh } from './setup';

const U = data.crew.letGo.followUps;
const card = (id: string) => {
  const c = data.card.get(id);
  if (!c) throw new Error(`missing card ${id}`);
  return c;
};

/** A seed where letting a disloyal loudmouth go ends in a talk, landed in active play. */
function talker(role = 'muscle'): { s: GameState; ctx: SimContext; id: string } {
  for (let seed = 1; seed < 500; seed++) {
    const { s, ctx } = fresh(seed);
    s.cash = 1e6;
    s.businesses.protection.owned = 10;
    const npc = generateCrewNpc(s, data, role);
    joinCrew(s, ctx, npc, role);
    npc.traits = ['Loudmouth', 'Greedy'];
    npc.loyalty = 10;
    npc.hiredDay = s.clock.day;
    s.clock.day += 6;
    s.meters.fear = 40;
    letGo(s, ctx, npc.id, 'plain');
    if (s.exCrew?.[0].outcome === 'talk') return { s, ctx, id: npc.id };
  }
  throw new Error('no talk seed');
}

/** Lands the talk: the record's due day, one active daily pass. */
function land(s: GameState, ctx: SimContext): number {
  const rec = s.exCrew![0];
  s.clock.day = rec.dueDay;
  dailyExCrew(s, ctx, false);
  return s.clock.day;
}

/** Read through a call: TypeScript keeps `s.visits.current` narrowed to null after the reset below. */
const current = (s: GameState) => s.visits.current;

/** Starts whatever follow-up is due on `day` in an empty office. */
function visitOn(s: GameState, ctx: SimContext, day: number): string | null {
  s.clock.day = day;
  s.visits.current = null;
  tickVisits(s, ctx);
  return current(s)?.cardId ?? null;
}

describe('let go follow-ups: what a talker brings', () => {
  it('queues Doyle, the detective and the Fed when the talk lands, with the ex-member in the context', () => {
    const { s, ctx, id } = talker();
    const name = s.npcs[id].name ?? '';
    // Hidden days queue nothing: the talk waits for active play.
    const due = s.exCrew![0].dueDay;
    while (s.clock.day < due + 2) step(s, ctx, 100, true);
    expect(s.queue.filter((q) => q.cardId.startsWith('ch1_exc_'))).toHaveLength(0);
    const day = land(s, ctx);
    const queued = s.queue.filter((q) => q.cardId.startsWith('ch1_exc_'));
    expect(queued.map((q) => q.cardId)).toEqual(U.afterTalk.map((f) => f.card));
    for (const [i, q] of queued.entries()) {
      expect(q.dueDay).toBe(day + U.afterTalk[i].inDays);
      expect(q.untilDay).toBe(q.dueDay + U.afterTalk[i].windowDays);
      expect(q.context).toEqual({ exName: name, npc: id });
    }
  });

  it('Doyle calls the day after; his options move Cops and his loyalty', () => {
    const { s, ctx } = talker();
    const day = land(s, ctx);
    expect(visitOn(s, ctx, day + 1)).toBe('ch1_exc_doyle_calls');
    const cops = s.suspicion.cops;
    const loyal = s.npcs.doyle.loyalty;
    expect(chooseOption(s, ctx, 'office', 0)).toBe(true);
    expect(s.suspicion.cops).toBe(Math.max(0, cops - 8));
    expect(s.npcs.doyle.loyalty).toBe(Math.min(100, loyal + 5));
  });

  it('the detective comes only while Cops are hot, and is dropped once the window passes', () => {
    const a = talker();
    const dayA = land(a.s, a.ctx);
    a.s.queue = a.s.queue.filter((q) => q.cardId === 'ch1_exc_detective');
    a.s.suspicion.cops = 20;
    const f = U.afterTalk.find((x) => x.card === 'ch1_exc_detective')!;
    for (let d = dayA + f.inDays; d <= dayA + f.inDays + f.windowDays; d++)
      expect(visitOn(a.s, a.ctx, d)).toBe(null);
    a.s.suspicion.cops = 80; // too late: the window has passed
    expect(visitOn(a.s, a.ctx, dayA + f.inDays + f.windowDays + 1)).toBe(null);
    expect(a.s.queue).toHaveLength(0);

    const b = talker();
    const dayB = land(b.s, b.ctx);
    b.s.queue = b.s.queue.filter((q) => q.cardId === 'ch1_exc_detective');
    b.s.suspicion.cops = 45;
    expect(visitOn(b.s, b.ctx, dayB + f.inDays)).toBe('ch1_exc_detective');
    // A generated speaker: a name from the detective template (its face is seeded from it in the UI).
    expect(data.npcs.generated.detective.namePool).toContain(b.s.visits.current?.context?.name);
    expect(data.npcs.generated.detective.look).toEqual({ gender: 'man', outfit: 'outfit_street' });
  });

  it('"Call my lawyer first" needs a Lawyer on the crew; "Look all you want" shuts the fronts for a day', () => {
    const { s, ctx } = fresh(3);
    const det = card('ch1_exc_detective');
    expect(statValue(s, data, 'crew.lawyer')).toBe(0);
    expect(optionAllowed(s, data, det, 1)).toBe(false);
    joinCrew(s, ctx, generateCrewNpc(s, data, 'lawyer'), 'lawyer');
    expect(statValue(s, data, 'crew.lawyer')).toBe(1);
    expect(optionAllowed(s, data, det, 1)).toBe(true);
    s.businesses.laundromat.owned = 2;
    applyEffects(s, ctx, det.options[0].effects);
    expect(s.businesses.laundromat.closedCopies).toBe(2);
    expect(s.businesses.laundromat.closedUntilMs).toBe(now(s) + data.economy.dayLengthMs);
  });

  it('the Fed needs Feds at 30 or more', () => {
    const { s, ctx } = talker();
    const day = land(s, ctx);
    s.queue = s.queue.filter((q) => q.cardId === 'ch1_exc_fed_mentions');
    const f = U.afterTalk.find((x) => x.card === 'ch1_exc_fed_mentions')!;
    s.suspicion.feds = 10;
    expect(visitOn(s, ctx, day + f.inDays)).toBe(null);
    s.suspicion.feds = 35;
    expect(visitOn(s, ctx, day + f.inDays + 1)).toBe('ch1_exc_fed_mentions');
  });
});

describe('let go follow-ups: the talker comes back', () => {
  it('on the return day (active play only) they walk in as themselves, and can rejoin as what they were', () => {
    const { s, ctx, id } = talker('earner');
    land(s, ctx);
    s.queue = [];
    const rec = s.exCrew![0];
    s.clock.day = rec.returnDay!;
    dailyExCrew(s, ctx, true);
    expect(s.queue).toHaveLength(0);
    dailyExCrew(s, ctx, false);
    expect(s.queue.map((q) => q.cardId)).toEqual([U.onReturn.card]);
    expect(visitOn(s, ctx, s.clock.day)).toBe('ch1_exc_returns');
    const v = s.visits.current!;
    expect(v.speakerId).toBe(id);
    expect(v.context?.name).toBe(s.npcs[id].name);
    const respect = s.respect;
    expect(chooseOption(s, ctx, 'office', 0)).toBe(true);
    expect(s.crew).toContain(id);
    expect(s.npcs[id].status).toBe('active');
    expect(s.npcs[id].role).toBe('earner');
    expect(s.npcs[id].loyalty).toBe(35);
    expect(s.npcs[id].tags.map((t) => t.tag)).toContain(data.crew.letGo.sawSomethingTag);
    expect(s.respect).toBeLessThan(respect);
  });

  it('a capo comes back as what they were promoted from; an old save with no role uses the fallback', () => {
    const { s } = fresh(2);
    s.exCrew = [
      { npcId: 'a', option: 'plain', outcome: 'talk', dueDay: 1, done: true, rackets: [], role: 'capo' },
      { npcId: 'b', option: 'plain', outcome: 'talk', dueDay: 1, done: true, rackets: [] },
    ];
    expect(rejoinRole(s, data, 'a')).toBe(data.role.get('capo')?.promoteFrom?.[0]);
    expect(rejoinRole(s, data, 'b')).toBe(U.rejoinFallbackRole);
  });

  it('"exCrew" effects touch nobody outside their own visit', () => {
    const { s, ctx, id } = talker();
    const before = JSON.stringify(s.npcs);
    applyEffects(s, ctx, card('ch1_exc_returns').options[0].effects);
    expect(JSON.stringify(s.npcs)).toBe(before);
    expect(s.crew).not.toContain(id);
  });
});

describe('let go follow-ups: never drawn at random', () => {
  it('letgo cards never walk in on their own, even with every condition met', () => {
    const { s, ctx } = fresh(9);
    s.suspicion.cops = 90;
    s.suspicion.feds = 90;
    s.clock.day = 30;
    for (let i = 0; i < 300; i++) {
      s.rngState = (i * 2654435761) >>> 0;
      expect(pickOfficeCard(s, ctx)?.pool).not.toBe('letgo');
    }
  });
});
