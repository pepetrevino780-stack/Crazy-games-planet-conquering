// The Hustle (0.4.0): working the street yourself, one click at a time. Ten tiers in economy.json click.upgrades,
// bought in order: flat dollars per click first, then a share of gross income per click (Cookie Clicker style).
import type { ClickUpgrade, GameData } from '../content/types';
import type { SimContext } from './context';
import * as F from './formulas';
import { spend } from './helpers';
import type { GameState } from './state';

export interface ClickStats {
  flat: number;
  pct: number;
}

export function clickOwned(s: GameState, id: string): boolean {
  return !!s.unlocked[`click:${id}`];
}

export function clickStats(s: GameState, data: GameData): ClickStats {
  let flat = 0;
  let pct = 0;
  for (const u of data.economy.click.upgrades) {
    if (!clickOwned(s, u.id)) continue;
    flat += u.effect.flat ?? 0;
    pct += u.effect.pct ?? 0;
  }
  return { flat, pct };
}

/** Dollars per click for these upgrades at this gross income per second. */
export function clickValueFrom(data: GameData, stats: ClickStats, gross: number): number {
  return F.clickValue(stats.flat + data.economy.click.flat - 1, 1, gross, stats.pct);
}

/** The next tier in the row, or undefined once all are bought. Tiers are bought in order. */
export function nextClickUpgrade(s: GameState, data: GameData): ClickUpgrade | undefined {
  return data.economy.click.upgrades.find((u) => !clickOwned(s, u.id));
}

/** What a click would pay with `u` bought too: the number the Hustle row shows before you buy. */
export function clickValueAfter(s: GameState, data: GameData, u: ClickUpgrade, gross: number): number {
  const st = clickStats(s, data);
  return clickValueFrom(
    data,
    { flat: st.flat + (u.effect.flat ?? 0), pct: st.pct + (u.effect.pct ?? 0) },
    gross,
  );
}

/** Tiers you own, in order (the office draws a desk item for each). */
export function ownedClickUpgrades(s: GameState, data: GameData): ClickUpgrade[] {
  return data.economy.click.upgrades.filter((u) => clickOwned(s, u.id));
}

export function buyClickUpgrade(s: GameState, ctx: SimContext, id: string): boolean {
  const next = nextClickUpgrade(s, ctx.data);
  // Only the next tier is for sale: the row reads like a ladder, and older saves that skipped one can still catch up.
  if (!next || next.id !== id || !spend(s, next.cost)) return false;
  s.unlocked[`click:${id}`] = true;
  ctx.events.push({ type: 'upgrade', id: `click:${id}` });
  return true;
}
