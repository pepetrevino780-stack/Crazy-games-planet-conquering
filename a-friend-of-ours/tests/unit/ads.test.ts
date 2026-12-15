// The reward rule (CLAUDE.md portal rules, docs/RETENTION.md item 4): a rewarded ad pays only on adFinished after
// adStarted. Never on adError, never after the safety timer, and the Hot streak offer never shows over a decision.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { runAdRequest, type AdCallbacks, type AdHooks, type AdKind } from '../../src/platform/adrequest';

function harness() {
  const timers: { fn: () => void; id: number }[] = [];
  let n = 0;
  const log: string[] = [];
  const hooks: AdHooks = {
    pending: (on) => log.push(`pending:${on}`),
    playing: (on) => log.push(`playing:${on}`),
    unavailable: () => log.push('unavailable'),
    setTimer: (fn) => {
      const id = ++n;
      timers.push({ fn, id });
      return id;
    },
    clearTimer: (id) => {
      const i = timers.findIndex((x) => x.id === id);
      if (i >= 0) timers.splice(i, 1);
    },
  };
  let cb: AdCallbacks | null = null;
  const run = (kind: AdKind, script?: (c: AdCallbacks) => void) =>
    runAdRequest(
      (_k, c) => {
        cb = c;
        script?.(c);
      },
      kind,
      hooks,
      { requestMs: 1, playMs: 1 },
    );
  return { run, timers, log, cb: () => cb! };
}

describe('rewarded ads pay only when the video finished', () => {
  it('adError never grants a reward', async () => {
    const h = harness();
    expect(await h.run('rewarded', (c) => c.adError({ code: 'other' }))).toBe(false);
    const h2 = harness();
    expect(await h2.run('rewarded', (c) => (c.adStarted(), c.adError()))).toBe(false);
  });

  it('adFinished without adStarted is no reward', async () => {
    const h = harness();
    expect(await h.run('rewarded', (c) => c.adFinished())).toBe(false);
  });

  it('adStarted then adFinished is the only way to a reward', async () => {
    const h = harness();
    expect(await h.run('rewarded', (c) => (c.adStarted(), c.adFinished()))).toBe(true);
    expect(h.log.at(-1)).toBe('playing:false'); // the game resumes
  });

  it('after the safety timer gives up, a late finish changes nothing', async () => {
    const h = harness();
    const p = h.run('rewarded');
    h.timers[0].fn();
    h.cb().adStarted();
    h.cb().adFinished();
    expect(await p).toBe(false);
  });

  it('a blocker or Basic Launch hides the video buttons, and a throw just continues', async () => {
    const h = harness();
    expect(await h.run('rewarded', (c) => c.adError({ code: 'adblock' }))).toBe(false);
    expect(h.log).toContain('unavailable');
    const h2 = harness();
    const p = runAdRequest(
      () => {
        throw new Error('sdk');
      },
      'rewarded',
      {
        pending: () => {},
        playing: () => {},
        unavailable: () => {},
        setTimer: () => 0,
        clearTimer: () => {},
      },
      { requestMs: 1, playMs: 1 },
    );
    expect(await p).toBe(false);
    void h2;
  });
});

describe('no rewarded button over a decision', () => {
  it('the Hot streak offer hides while a visit, a place encounter, a modal, a story panel or a tip-off is open', () => {
    const src = readFileSync('src/ui/desk.tsx', 'utf8');
    const gate = src.slice(src.indexOf('export function OfferToast'), src.indexOf('const cost ='));
    for (const part of [
      's.visits.current',
      's.places.encounter',
      'modals.value.length',
      'story.value',
      'tipoff',
    ])
      expect(gate, part).toContain(part);
  });

  it('the favor button only sits inside an everyday visit; Double it only inside the away report', () => {
    expect(readFileSync('src/ui/visit.tsx', 'utf8')).toMatch(/offerAvailable\(s, ctx, 'favor'\)/);
    expect(readFileSync('src/ui/modals.tsx', 'utf8')).toMatch(/offerAvailable\(s, ctx, 'double'\)/);
  });
});
