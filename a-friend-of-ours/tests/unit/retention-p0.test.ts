// P0 retention fixes (docs/RETENTION.md F1–F5): time away costs nothing, fair offer prices, favors only where
// they can't break the story, no midgame ad on return or early in a session, no flash faster than 3 Hz.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { catchUpAway } from '../../src/sim/offline';
import { computeEconomy } from '../../src/sim/economy';
import { target } from '../../src/sim/meters';
import { acceptOffer, offerAvailable, offerCashCost } from '../../src/sim/offers';
import { startOfficeVisit, tickVisits, visitWaitedMs } from '../../src/sim/storylets/visits';
import { favorAllowed } from '../../src/sim/storylets/favor';
import { advance } from '../../src/sim/tick';
import { midgameAllowed, type AdGuard } from '../../src/platform/adguard';
import { NATURAL_BREAKS } from '../../src/ui/adbreaks';
import { FLASH, flashHz, MAX_FLASH_HZ, nextNeonDark, screenFlashAllowed } from '../../src/ui/flashrate';
import mapAtlas from '../../assets/art/map/sprites.atlas.json';
import { AGENCIES, type Card } from '../../src/content/types';
import type { GameState, VisitState } from '../../src/sim/state';
import { data, fresh } from './setup';

const card = (id: string): Card => {
  const c = data.card.get(id);
  if (!c) throw new Error(`no card ${id}`);
  return c;
};
// Read through a function: after `s.visits.current = null`, TypeScript would narrow later reads to null.
const current = (s: GameState): VisitState | null => s.visits.current;
// An everyday visitor: priority 0, no conditions, not a note, not a crisis pool.
const EVERYDAY = 'ch1_disrespect_graffiti';

/** A game with income and an everyday visitor who has waited `waitedSec` seconds of visible play. */
function waitingVisitor(waitedSec: number) {
  const g = fresh();
  g.s.businesses.protection.owned = 20;
  startOfficeVisit(g.s, g.ctx, card(EVERYDAY));
  advance(g.s, g.ctx, waitedSec * 1000, 100_000);
  g.ctx.events.length = 0;
  return g;
}

describe('F1: a visitor waits only while the game is visible', () => {
  it('a short tab switch holds the clock: hidden seconds never count toward onIgnore', () => {
    const { s, ctx } = waitingVisitor(170);
    expect(visitWaitedMs(s, s.visits.current!)).toBe(170_000);
    expect(catchUpAway(s, ctx, 55_000)).toBeNull(); // short: normal steps, marked hidden
    expect(s.visits.current?.cardId).toBe(EVERYDAY);
    expect(visitWaitedMs(s, s.visits.current!)).toBe(170_000);
    advance(s, ctx, 9_000, 1000);
    expect(s.visits.current?.cardId).toBe(EVERYDAY); // 179 s visible
    advance(s, ctx, 1_000, 1000);
    expect(s.visits.current).toBeNull(); // 180 s visible: now it is ignored
    expect(ctx.events.some((e) => e.type === 'visitEnded' && e.ignored)).toBe(true);
  });

  it('no new visitor arrives while hidden', () => {
    const { s, ctx } = fresh();
    s.visits.current = null;
    s.queue.push({ cardId: EVERYDAY, dueDay: s.clock.day }); // due now: forced at the next visible second
    catchUpAway(s, ctx, 59_000);
    expect(current(s)).toBeNull();
    advance(s, ctx, 1_000, 1000);
    expect(current(s)?.cardId).toBe(EVERYDAY); // the first visible second brings them in
  });

  it('an 8-hour gap loses nothing and fires no onIgnore', () => {
    const { s, ctx } = waitingVisitor(170);
    s.boosts.push({ id: 'hot_streak', untilMs: s.clock.activeMs + 300_000, mult: 2 });
    const before = {
      cash: s.cash,
      respect: s.respect,
      active: s.clock.activeMs,
      day: s.clock.day,
      owned: s.businesses.protection.owned,
      tags: JSON.stringify(s.npcs),
    };
    const r = catchUpAway(s, ctx, 8 * 3600_000);
    expect(r?.seconds).toBe(8 * 3600);
    expect(s.visits.current?.cardId).toBe(EVERYDAY);
    expect(s.visits.current?.stage).toBe('waiting');
    expect(visitWaitedMs(s, s.visits.current!)).toBe(170_000);
    expect(ctx.events.filter((e) => e.type === 'visitEnded')).toEqual([]);
    expect(s.cash).toBeGreaterThan(before.cash);
    expect(s.respect).toBe(before.respect);
    expect(s.clock.activeMs).toBe(before.active); // boosts keep their minutes, no calendar, no wars
    expect(s.clock.day).toBe(before.day);
    expect(s.businesses.protection.owned).toBe(before.owned);
    expect(JSON.stringify(s.npcs)).toBe(before.tags);
    expect(s.boosts.find((b) => b.id === 'hot_streak')?.untilMs).toBe(before.active + 300_000);
  });

  it('wages above income: being away costs no cash', () => {
    const { s, ctx } = fresh();
    s.cash = 5_000;
    s.lifestyle.pets.tiger = { fedUntilDay: 99, age: 0, unfedDays: 0 };
    expect(computeEconomy(s, data).netPerSec).toBeLessThan(0);
    const r = catchUpAway(s, ctx, 8 * 3600_000);
    expect(r?.earned).toBe(0);
    expect(s.cash).toBe(5_000);
    expect(s.offers.awayEarned).toBe(0); // nothing to double
  });

  it('suspicion never rises while away, so no raid waits on return', () => {
    const { s, ctx } = fresh();
    s.businesses.protection.owned = 400;
    s.suspicion.cops = 60;
    const raidAt = data.agencies.thresholds.raid;
    expect(target(s, data, 'cops')).toBeGreaterThan(raidAt);
    const before = { ...s.suspicion };
    const r = catchUpAway(s, ctx, 8 * 3600_000);
    expect(s.suspicion.cops).toBe(60);
    for (const a of AGENCIES) expect(s.suspicion[a]).toBeLessThanOrEqual(before[a]);
    // The away screen only ever reports heat going down.
    expect((r?.heat ?? []).every((h) => h.after < h.before)).toBe(true);
    ctx.events.length = 0;
    advance(s, ctx, 1_000, 100);
    expect(ctx.events.some((e) => e.type === 'raid')).toBe(false);
    // Falling suspicion still falls all the way.
    const low = fresh();
    low.s.suspicion.cops = 60;
    catchUpAway(low.s, low.ctx, 8 * 3600_000);
    expect(low.s.suspicion.cops).toBeLessThan(60);
  });
});

describe('F2: the Hot streak cash price is 5 minutes of income', () => {
  it('costs net income × 300 s (above the minimum)', () => {
    const { s, ctx } = fresh();
    s.businesses.bar.owned = 10;
    const net = computeEconomy(s, data).netPerSec;
    expect(data.economy.rewarded.hotStreak.cashIncomeMinutes).toBe(5);
    expect(offerCashCost(s, ctx, 'hotStreak')).toBe(Math.ceil(net * 5 * 60));
  });
});

describe('F3: "Call in a favor" only on everyday visitors', () => {
  const offered = (id: string, followUp = false) => {
    const { s, ctx } = fresh();
    startOfficeVisit(s, ctx, card(id), undefined, followUp);
    return { s, ctx, v: s.visits.current!, avail: offerAvailable(s, ctx, 'favor') };
  };
  it('shows on an everyday visit', () => {
    const { v, avail } = offered(EVERYDAY);
    expect(favorAllowed(data, v, card(EVERYDAY))).toBe(true);
    expect(avail).toBe(true);
  });
  it('is hidden on story cards (priority > 0)', () => {
    expect(offered('ch1_doyle_first_shakedown').avail).toBe(false);
  });
  it('is hidden on follow-ups, and a due follow-up is marked as one', () => {
    expect(offered(EVERYDAY, true).avail).toBe(false);
    const { s, ctx } = fresh();
    s.visits.current = null;
    s.queue.push({ cardId: EVERYDAY, dueDay: s.clock.day });
    tickVisits(s, ctx);
    expect(current(s)?.cardId).toBe(EVERYDAY);
    expect(current(s)?.followUp).toBe(true);
    expect(offerAvailable(s, ctx, 'favor')).toBe(false);
  });
  it('is hidden on crisis pools and notes', () => {
    const notes = [...data.card.values()].filter((c) => c.kind === 'note' && c.priority <= 0);
    const crisis = [...data.card.values()].filter((c) => c.pool === 'war' || c.pool === 'paranoid');
    expect(notes.length).toBeGreaterThan(0);
    expect(crisis.length).toBeGreaterThan(0);
    for (const c of [...notes, ...crisis]) expect(offered(c.id).avail, c.id).toBe(false);
  });
  it('cannot be forced through the sim either (paid or by video)', () => {
    const { s, ctx } = offered('ch1_rival_hit_lost');
    s.cash = 1e9;
    expect(acceptOffer(s, ctx, 'favor', false)).toBe(false);
    expect(acceptOffer(s, ctx, 'favor', true)).toBe(false);
    expect(s.visits.current?.cardId).toBe('ch1_rival_hit_lost');
  });
});

describe('F4: no midgame ad on return or early in a session', () => {
  const rules = {
    sessionMs: data.economy.midgameSessionGuardMinutes * 60000,
    betweenMs: data.economy.midgameGuardMinutes * 60000,
  };
  it('the data says 5 minutes per session and 3 between ads', () => {
    expect(data.economy.midgameSessionGuardMinutes).toBe(5);
    expect(data.economy.midgameGuardMinutes).toBe(3);
  });
  it('none in the first 5 minutes of a session', () => {
    const g: AdGuard = { sessionStartMs: 0, lastMidgameMs: null };
    expect(midgameAllowed(g, 4 * 60000 + 59_000, rules)).toBe(false);
    expect(midgameAllowed(g, 5 * 60000, rules)).toBe(true);
  });
  it('a return from time away starts a new session', () => {
    const g: AdGuard = { sessionStartMs: 30 * 60000, lastMidgameMs: 10 * 60000 };
    expect(midgameAllowed(g, 31 * 60000, rules)).toBe(false);
    expect(midgameAllowed(g, 35 * 60000, rules)).toBe(true);
  });
  it('at least 3 minutes between two midgame ads', () => {
    const g: AdGuard = { sessionStartMs: 0, lastMidgameMs: 10 * 60000 };
    expect(midgameAllowed(g, 12 * 60000, rules)).toBe(false);
    expect(midgameAllowed(g, 13 * 60000, rules)).toBe(true);
  });
  it('closing the "While you were away" report is not a natural break', () => {
    expect(NATURAL_BREAKS.has('away')).toBe(false);
    expect([...NATURAL_BREAKS].sort()).toEqual(['chapterEnd', 'war', 'week']);
  });
  it('a gap long enough for the away report is what restarts the session (store.catchUp)', () => {
    const { s, ctx } = fresh();
    expect(catchUpAway(s, ctx, data.economy.offline.minSeconds * 1000)).toBeNull();
    expect(catchUpAway(s, ctx, data.economy.offline.minSeconds * 1000 + 1000)).not.toBeNull();
  });
});

describe('F5: nothing flashes faster than 3 Hz', () => {
  it('every timed light change in the scenes and the HUD', () => {
    expect(flashHz(FLASH.policeSwapMs * 2)).toBeLessThanOrEqual(MAX_FLASH_HZ);
    expect(flashHz(FLASH.warShotMs)).toBeLessThanOrEqual(MAX_FLASH_HZ);
    expect(flashHz(FLASH.neonTickMs * 2)).toBeLessThanOrEqual(MAX_FLASH_HZ);
    expect(flashHz(FLASH.screenFlashGapMs)).toBeLessThanOrEqual(MAX_FLASH_HZ);
    // 0.4.0 City: rival pings, blocks changing hands, the threatened-block plaque.
    expect(flashHz(FLASH.pingPulseMs)).toBeLessThanOrEqual(MAX_FLASH_HZ);
    expect(flashHz(FLASH.handsShotMs)).toBeLessThanOrEqual(MAX_FLASH_HZ);
    expect(flashHz(FLASH.threatCycleMs)).toBeLessThanOrEqual(MAX_FLASH_HZ);
  });
  it('a neon sign is never dark two ticks running', () => {
    let dark = false;
    let changes = 0;
    for (let i = 0; i < 100; i++) {
      const next = nextNeonDark(dark, 0); // the worst case: every roll says flicker
      if (next && dark) throw new Error('dark twice in a row');
      if (next !== dark) changes++;
      dark = next;
    }
    expect(changes).toBe(100); // dark, lit, dark, lit: a cycle of two ticks, never faster
  });
  it('full-screen flashes closer than the gap are dropped', () => {
    expect(screenFlashAllowed(null, 0)).toBe(true);
    expect(screenFlashAllowed(1000, 1000 + FLASH.screenFlashGapMs - 1)).toBe(false);
    expect(screenFlashAllowed(1000, 1000 + FLASH.screenFlashGapMs)).toBe(true);
  });
  it('no repeating CSS animation that changes light runs faster than 3 Hz', () => {
    const css = readFileSync('src/ui/pixel.css', 'utf8');
    const LIGHT = /\b(background|color|opacity|outline|border-color|filter|box-shadow)\s*:/;
    const frames = new Map<string, string>();
    for (const m of css.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g))
      frames.set(m[1], m[2]);
    expect(frames.size).toBeGreaterThan(5);
    let checked = 0;
    for (const m of css.matchAll(/animation:\s*([\w-]+)\s+([\d.]+)(m?s)([^;]*);/g)) {
      const [, name, num, unit, rest] = m;
      const body = frames.get(name);
      if (!body || !LIGHT.test(body)) continue;
      const count = /\binfinite\b/.test(rest) ? Infinity : Number(/\s(\d+)\s*(?:$|\s)/.exec(rest)?.[1] ?? 1);
      if (count <= 1) continue; // one-shot entrances and flashes
      const ms = Number(num) * (unit === 's' ? 1000 : 1);
      expect(flashHz(ms), `${name} ${num}${unit}`).toBeLessThanOrEqual(MAX_FLASH_HZ);
      checked++;
    }
    expect(checked).toBeGreaterThanOrEqual(2); // the Desk badge pulse and the tutorial ring
  });
  it('no looping map sprite cycles faster than 3 Hz', () => {
    const sprites = (
      mapAtlas as { sprites: Record<string, { frames: unknown[]; fps?: number; loop?: boolean }> }
    ).sprites;
    for (const [name, sp] of Object.entries(sprites)) {
      if (!sp.loop || sp.frames.length < 2) continue;
      const fps = sp.fps || 4; // preload.ts uses the same default
      expect(flashHz((sp.frames.length / fps) * 1000), name).toBeLessThanOrEqual(MAX_FLASH_HZ);
    }
  });
});

describe('heat while hidden (§5.9)', () => {
  it('a short tab switch never raises any heat, from drift or from a new day', () => {
    const { s, ctx } = fresh();
    s.businesses.protection.owned = 400;
    for (const a of AGENCIES) s.suspicion[a] = 30;
    expect(target(s, data, 'cops')).toBeGreaterThan(30);
    s.clock.dayMs = data.economy.dayLengthMs - 5_000; // a new day falls inside the switch
    expect(catchUpAway(s, ctx, 59_000)).toBeNull();
    for (const a of AGENCIES) expect(s.suspicion[a]).toBeLessThanOrEqual(30);
    // Back in sight, heat moves as usual.
    advance(s, ctx, 5_000, 100);
    expect(s.suspicion.cops).toBeGreaterThan(30);
  });
});
