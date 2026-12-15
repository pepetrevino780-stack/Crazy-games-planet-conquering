// The tip-off messenger (docs/RETENTION.md A1): before an agency raids, a kid from the corner warns which racket is
// next. Lie low (close it for a couple of minutes, heat drops), grease a palm (pay a few minutes of income, heat
// drops) or ignore it. A warning, never a trap: if the player does nothing, it leaves with no penalty and the raid
// rules are unchanged. Numbers in data/retention.json → tipoff.
import type { AgencyId } from '../content/types';
import { AGENCIES } from '../content/types';
import type { SimContext } from './context';
import type { GameState, TipoffState } from './state';
import { addSuspicion, now, retention, spend } from './helpers';
import { closeCopies, computeEconomy } from './economy';
import { raidTarget } from './meters';

export type TipoffChoice = 'lieLow' | 'grease' | 'ignore';

/** Visible seconds the messenger has waited (hidden time is held, as for visitors). */
export function tipoffWaitedMs(s: GameState, t: TipoffState): number {
  return now(s) - t.startedMs - (t.heldMs ?? 0);
}

/** How long the messenger waits before leaving (Calm mode gives extra time). */
export function tipoffPatienceMs(s: GameState, ctx: SimContext): number {
  const T = ctx.data.retention.tipoff;
  return (T.expireSec + (s.settings.calm ? ctx.data.retention.calm.tipoffExtraSec : 0)) * 1000;
}

/** "Grease a palm": a few minutes of net income, never below the minimum. */
export function greaseCost(s: GameState, ctx: SimContext): number {
  const G = ctx.data.retention.tipoff.grease;
  const net = Math.max(0, computeEconomy(s, ctx.data).netPerSec);
  return Math.max(G.minCash, Math.ceil(net * G.incomeMinutes * 60));
}

function nextAgency(s: GameState, ctx: SimContext): { agency: AgencyId; businessId: string } | null {
  const T = ctx.data.retention.tipoff;
  const R = retention(s);
  const raidAt = ctx.data.agencies.thresholds.raid;
  if (now(s) < T.minActiveMinutes * 60000) return null;
  for (const a of AGENCIES) {
    const v = s.suspicion[a];
    if (v < T.warnAt || v >= raidAt) continue;
    const last = R.tipoffAtMs[a];
    if (last !== undefined && now(s) - last < T.cooldownMinutes * 60000) continue;
    const businessId = raidTarget(s, ctx.data, a);
    if (businessId) return { agency: a, businessId };
  }
  return null;
}

/** Once per second of play: the messenger arrives, waits, or leaves. Hidden seconds hold their wait. */
export function tickTipoff(s: GameState, ctx: SimContext, hidden = false): void {
  const R = retention(s);
  const t = R.tipoff;
  if (t) {
    if (hidden) t.heldMs = (t.heldMs ?? 0) + 1000;
    else if (tipoffWaitedMs(s, t) >= tipoffPatienceMs(s, ctx)) {
      R.tipoff = null;
      ctx.events.push({ type: 'tipoff', kind: 'left', agency: t.agency, businessId: t.businessId });
    }
    return;
  }
  if (hidden) return;
  const next = nextAgency(s, ctx);
  if (!next) return;
  R.tipoff = { ...next, startedMs: now(s) };
  R.tipoffAtMs[next.agency] = now(s);
  R.tipoffs += 1;
  ctx.events.push({ type: 'tipoff', kind: 'arrived', ...next });
}

export function answerTipoff(s: GameState, ctx: SimContext, choice: TipoffChoice): boolean {
  const R = retention(s);
  const t = R.tipoff;
  if (!t) return false;
  const T = ctx.data.retention.tipoff;
  if (choice === 'grease') {
    if (!spend(s, greaseCost(s, ctx))) return false;
    addSuspicion(s, t.agency, -T.grease.suspicionDrop);
  } else if (choice === 'lieLow') {
    // Already partly shut (a raid's closure): it is lying low as it is, and never shut longer than that.
    const b = s.businesses[t.businessId];
    if (b && b.closedCopies === 0) closeCopies(s, t.businessId, b.owned, T.lieLow.closeMinutes);
    addSuspicion(s, t.agency, -T.lieLow.suspicionDrop);
  }
  R.tipoff = null;
  ctx.events.push({
    type: 'tipoff',
    kind: choice === 'ignore' ? 'ignored' : choice,
    agency: t.agency,
    businessId: t.businessId,
  });
  return true;
}
