// Retention features (docs/RETENTION.md F4 send-away, A1 tip-off, A5 Bookkeeper, A6 calm, A7 callbacks, F5 gates).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { acceptOffer } from '../../src/sim/offers';
import { chooseOption, startOfficeVisit, tickVisits } from '../../src/sim/storylets/visits';
import { sendAwayVisit } from '../../src/sim/storylets/favor';
import { lastChoiceWith } from '../../src/sim/memory';
import { answerTipoff, greaseCost, tickTipoff, tipoffPatienceMs } from '../../src/sim/tipoff';
import { applyOffline, awayRules, projectAway } from '../../src/sim/offline';
import { computeEconomy, nextUpgradeAt, nextUpgradeCost, upgradeThresholds } from '../../src/sim/economy';
import { joinCrew, generateCrewNpc } from '../../src/sim/crew';
import { advance } from '../../src/sim/tick';
import { reduce } from '../../src/sim/reducer';
import { effectsAllowed } from '../../src/ui/flashrate';
import type { Card } from '../../src/content/types';
import type { GameState, VisitState } from '../../src/sim/state';
import { data, fresh } from './setup';

const card = (id: string): Card => {
  const c = data.card.get(id);
  if (!c) throw new Error(`no card ${id}`);
  return c;
};
const current = (s: GameState): VisitState | null => s.visits.current;
const EVERYDAY = 'ch1_disrespect_graffiti';
const R = data.retention;

describe('F4: the favor sends the visitor away, a fixed result', () => {
  it('no onIgnore, the card is not used up, and the next visitor comes in 90–150 s', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { s, ctx } = fresh(seed);
      s.businesses.protection.owned = 20;
      startOfficeVisit(s, ctx, card(EVERYDAY));
      const before = JSON.stringify([s.cash, s.respect, s.meters, s.suspicion]);
      ctx.events.length = 0;
      expect(sendAwayVisit(s, ctx)).toBe(true);
      expect(current(s)).toBeNull();
      expect(JSON.stringify([s.cash, s.respect, s.meters, s.suspicion])).toBe(before);
      expect(s.visits.seen[EVERYDAY]).toBeUndefined();
      const gap = s.visits.nextAtMs - s.clock.activeMs;
      expect(gap).toBeGreaterThanOrEqual(R.favor.nextVisitMinSec * 1000);
      expect(gap).toBeLessThanOrEqual(R.favor.nextVisitMaxSec * 1000);
      expect(ctx.events).toEqual([
        { type: 'visitEnded', cardId: EVERYDAY, target: 'office', sentAway: true },
      ]);
      expect(ctx.events.some((e) => e.type === 'visitStarted')).toBe(false); // never an instant re-roll
    }
  });

  it('the paid offer does the same, and refuses story visits', () => {
    const { s, ctx } = fresh();
    s.cash = 1e6;
    startOfficeVisit(s, ctx, card(EVERYDAY));
    expect(acceptOffer(s, ctx, 'favor', false)).toBe(true);
    expect(current(s)).toBeNull();
    const story = data.cards.find((c) => c.priority > 0 && c.kind === 'visit');
    expect(story).toBeTruthy();
    startOfficeVisit(s, ctx, story!);
    expect(acceptOffer(s, ctx, 'favor', false)).toBe(false);
    expect(current(s)?.cardId).toBe(story!.id);
  });
});

describe('A1: the tip-off messenger', () => {
  function heated(heat = 65) {
    const g = fresh();
    g.s.businesses.protection.owned = 30;
    g.s.businesses.numbers.owned = 10;
    advance(g.s, g.ctx, R.tipoff.minActiveMinutes * 60_000, 100_000);
    g.s.suspicion.cops = heat;
    g.ctx.events.length = 0;
    return g;
  }

  it('arrives above warnAt, names the racket the raid would hit, and never below warnAt', () => {
    const cold = heated(R.tipoff.warnAt - 5);
    tickTipoff(cold.s, cold.ctx);
    expect(cold.s.retention?.tipoff ?? null).toBeNull();
    const { s, ctx } = heated();
    tickTipoff(s, ctx);
    expect(s.retention?.tipoff).toMatchObject({ agency: 'cops', businessId: 'protection' });
    expect(ctx.events).toContainEqual({
      type: 'tipoff',
      kind: 'arrived',
      agency: 'cops',
      businessId: 'protection',
    });
  });

  it('not in the first minutes of a game', () => {
    const { s, ctx } = fresh();
    s.businesses.protection.owned = 30;
    s.suspicion.cops = 65;
    tickTipoff(s, ctx);
    expect(s.retention?.tipoff ?? null).toBeNull();
  });

  it('lie low closes the racket for a couple of minutes and cools the heat', () => {
    const { s, ctx } = heated();
    tickTipoff(s, ctx);
    expect(answerTipoff(s, ctx, 'lieLow')).toBe(true);
    expect(s.businesses.protection.closedCopies).toBe(30);
    expect(s.suspicion.cops).toBeCloseTo(65 - R.tipoff.lieLow.suspicionDrop, 5);
    advance(s, ctx, R.tipoff.lieLow.closeMinutes * 60_000 + 1000, 100_000);
    expect(s.businesses.protection.closedCopies).toBe(0);
  });

  it('grease costs minutes of income (never below the minimum) and cools the heat', () => {
    const { s, ctx } = heated();
    tickTipoff(s, ctx);
    const cost = greaseCost(s, ctx);
    const net = computeEconomy(s, data).netPerSec;
    expect(cost).toBe(Math.max(R.tipoff.grease.minCash, Math.ceil(net * R.tipoff.grease.incomeMinutes * 60)));
    s.cash = cost - 1;
    expect(answerTipoff(s, ctx, 'grease')).toBe(false); // can't afford: nothing happens, it keeps waiting
    s.cash = cost + 10;
    expect(answerTipoff(s, ctx, 'grease')).toBe(true);
    expect(s.cash).toBe(10);
    expect(s.suspicion.cops).toBeCloseTo(65 - R.tipoff.grease.suspicionDrop, 5);
  });

  it('a warning, never a trap: ignored or left alone, nothing changes', () => {
    const { s, ctx } = heated();
    tickTipoff(s, ctx);
    const before = JSON.stringify([s.cash, s.suspicion, s.businesses]);
    expect(answerTipoff(s, ctx, 'ignore')).toBe(true);
    expect(JSON.stringify([s.cash, s.suspicion, s.businesses])).toBe(before);
    const g = heated();
    tickTipoff(g.s, g.ctx);
    advance(g.s, g.ctx, tipoffPatienceMs(g.s, g.ctx), 1000);
    expect(g.s.retention?.tipoff).toBeNull();
    expect(g.ctx.events.some((e) => e.type === 'tipoff' && e.kind === 'left')).toBe(true);
  });

  it('waits while the tab is hidden, waits longer in Calm mode, and has a cooldown', () => {
    const { s, ctx } = heated();
    tickTipoff(s, ctx);
    for (let i = 0; i < 300; i++) tickTipoff(s, ctx, true);
    expect(s.retention?.tipoff).not.toBeNull();
    s.settings.calm = true;
    expect(tipoffPatienceMs(s, ctx)).toBe((R.tipoff.expireSec + R.calm.tipoffExtraSec) * 1000);
    answerTipoff(s, ctx, 'ignore');
    tickTipoff(s, ctx);
    expect(s.retention?.tipoff).toBeNull(); // the same agency waits out its cooldown
  });

  it('answers through the reducer', () => {
    const { s, ctx } = heated();
    tickTipoff(s, ctx);
    expect(reduce(s, ctx, { type: 'answerTipoff', choice: 'lieLow' })).toBe(true);
    expect(reduce(s, ctx, { type: 'answerTipoff', choice: 'lieLow' })).toBe(false);
  });
});

describe('A5: a Bookkeeper keeps more of the take while you are away', () => {
  it('75% for up to 12 h instead of 50% for 8 h', () => {
    const { s, ctx } = fresh();
    s.businesses.protection.owned = 40;
    const base = awayRules(s, data);
    expect(base).toEqual({
      efficiency: data.economy.offline.efficiency,
      capHours: data.economy.offline.capHours,
      bookkeeper: false,
    });
    s.businesses.bar.owned = 30;
    const net0 = computeEconomy(s, data).netPerSec;
    expect(projectAway(s, data, 12)).toBeCloseTo(net0 * 8 * 3600 * 0.5, 3); // the base cap is 8 h
    joinCrew(s, ctx, generateCrewNpc(s, data, 'bookkeeper'), 'bookkeeper');
    expect(awayRules(s, data)).toEqual({
      efficiency: R.bookkeeper.offlineEfficiency,
      capHours: R.bookkeeper.capHours,
      bookkeeper: true,
    });
    const net1 = computeEconomy(s, data).netPerSec; // after the Bookkeeper's wage
    expect(projectAway(s, data, 12)).toBeCloseTo(net1 * 12 * 3600 * 0.75, 3);
    const r = applyOffline(s, ctx, 20 * 3600_000)!;
    expect(r.capSeconds).toBe(12 * 3600);
    expect(r.efficiency).toBe(0.75);
    expect(r.bookkeeper).toBe(true);
    expect(r.anxiety).toBeDefined();
  });
});

describe('A6: Calm mode', () => {
  it('a visitor waits as long as it takes', () => {
    const { s, ctx } = fresh();
    s.settings.calm = true;
    startOfficeVisit(s, ctx, card(EVERYDAY));
    advance(s, ctx, 30 * 60_000, 100_000);
    expect(current(s)?.cardId).toBe(EVERYDAY);
    s.settings.calm = false;
    tickVisits(s, ctx);
    expect(current(s)).toBeNull();
  });

  it('the settings action stores it', () => {
    const { s, ctx } = fresh();
    reduce(s, ctx, { type: 'settings', settings: { calm: true } });
    expect(s.settings.calm).toBe(true);
    reduce(s, ctx, { type: 'settings', settings: { music: 0.2 } });
    expect(s.settings.calm).toBe(true);
  });
});

describe('A7: people remember what you did', () => {
  it('a named speaker remembers your last answer; the follow-up says what caused it', () => {
    const { s, ctx } = fresh();
    s.cash = 1e6;
    startOfficeVisit(s, ctx, card('ch1_sunny_loan'));
    ctx.events.length = 0;
    expect(chooseOption(s, ctx, 'office', 0)).toBe(true);
    expect(ctx.events).toContainEqual({ type: 'remember', npcId: 'sunny' });
    expect(lastChoiceWith(s, 'sunny')).toEqual({ card: 'ch1_sunny_loan', option: 0, day: s.clock.day });
    expect(lastChoiceWith(s, 'sunny', 'ch1_sunny_loan')).toBeNull();
    const q = s.queue.find((x) => x.cardId === 'ch1_sunny_favor_called');
    expect(q?.from).toEqual({ card: 'ch1_sunny_loan', option: 0, day: s.clock.day });
  });

  it('the memory is capped and keeps one entry per person', () => {
    const { s, ctx } = fresh();
    s.cash = 1e6;
    for (let i = 0; i < 3; i++) {
      s.visits.current = null;
      startOfficeVisit(s, ctx, card('ch1_sunny_loan'));
      chooseOption(s, ctx, 'office', 0);
    }
    expect(s.retention?.memory.filter((m) => m.npc === 'sunny')).toHaveLength(1);
    expect(s.retention!.memory.length).toBeLessThanOrEqual(R.callbacks.memory);
  });
});

describe('P2: a fifth ×2 at 100 owned for the low tiers', () => {
  it('protection, numbers and the bar get one at 100; the others keep 1/10/25/50', () => {
    for (const id of ['protection', 'numbers', 'bar'])
      expect(upgradeThresholds(data.business.get(id)!, data)).toEqual([1, 10, 25, 50, 100]);
    expect(upgradeThresholds(data.business.get('social_club')!, data)).toEqual([1, 10, 25, 50]);
    expect(nextUpgradeAt(data.business.get('protection')!, data, 60)).toBe(100);
    expect(nextUpgradeAt(data.business.get('social_club')!, data, 60)).toBeNull();
  });

  it('the fifth upgrade opens at 100 copies', () => {
    const { s } = fresh();
    s.businesses.protection.owned = 99;
    s.businesses.protection.upgrades = 4;
    expect(nextUpgradeCost(s, data, 'protection')).toBeNull();
    s.businesses.protection.owned = 100;
    expect(nextUpgradeCost(s, data, 'protection')).toBeGreaterThan(0);
  });
});

describe('F5: reduced motion and Calm mode turn the flashes off', () => {
  it('reduced motion (Settings or the system) stops everything; Calm mode stops the alarms', () => {
    expect(effectsAllowed({ reducedMotion: false }, false)).toEqual({ motion: true, alarms: true });
    expect(effectsAllowed({ reducedMotion: true }, false)).toEqual({ motion: false, alarms: false });
    expect(effectsAllowed({ reducedMotion: false }, true)).toEqual({ motion: false, alarms: false });
    expect(effectsAllowed({ reducedMotion: false, calm: true }, false)).toEqual({
      motion: true,
      alarms: false,
    });
  });

  it('the raid flash never shows as a static block when animations are off', () => {
    const css = readFileSync('src/ui/pixel.css', 'utf8');
    expect(css).toMatch(/\.reduced-motion \.screen-flash\s*\{\s*display:\s*none/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\)\s*\{[^@]*\.screen-flash\s*\{\s*display:\s*none/);
  });

  it('every scene effect asks the shared gate, not the save copy of the setting', () => {
    // City effects moved out of city.ts in 0.4.0: traffic and war flashes, street life, family marks.
    const scenes = [
      'src/scenes/office.ts',
      'src/scenes/cityTraffic.ts',
      'src/scenes/cityLife.ts',
      'src/scenes/cityMarks.ts',
      'src/ui/components.tsx',
    ];
    for (const f of scenes) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/settings\.reducedMotion/);
      expect(src, f).toMatch(/motionReduced|alarmsQuiet/);
    }
    const city = readFileSync('src/scenes/cityTraffic.ts', 'utf8');
    expect(city).toMatch(/syncWar[\s\S]*alarmsQuiet\(\)/); // war muzzle flashes
    expect(city).toMatch(/loopAnim\(c, c\.police \? quiet : reduce\)/); // police light bars
    expect(readFileSync('src/scenes/office.ts', 'utf8')).toMatch(/policeLights[\s\S]*alarmsQuiet\(\)/);
  });
});
