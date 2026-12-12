// Short goals for the Goals panel (SPEC §13.6). Progress is read straight from the state, so a goal finished
// early is simply skipped, and nothing extra is saved.
import type { GameData, GoalDef } from '../content/types';
import type { GameState } from './state';
import { blocksOwned } from './helpers';

export interface GoalProgress {
  goal: GoalDef;
  have: number;
  need: number;
  done: boolean;
}

export function goalHave(s: GameState, g: GoalDef): number {
  switch (g.kind) {
    case 'clicks':
      return s.stats.clicks;
    case 'own':
      return s.businesses[g.biz ?? '']?.owned ?? 0;
    case 'visits':
      return s.stats.visitsAnswered;
    case 'lifetime':
      return s.lifetimeEarnings;
    case 'upgrades':
      return Object.values(s.businesses).reduce((n, b) => n + b.upgrades, 0);
    case 'crew':
      return s.crew.length;
    case 'bribe':
      return Object.values(s.bribes).some((b) => b.level > 0) ? 1 : 0;
    case 'blocks':
      return blocksOwned(s).length;
    case 'rank':
      return s.player.rankIndex;
  }
}

export function goalProgress(s: GameState, g: GoalDef): GoalProgress {
  const have = goalHave(s, g);
  return { goal: g, have: Math.min(have, g.n), need: g.n, done: have >= g.n };
}

/** The first `count` unfinished goals, in data order. */
export function openGoals(s: GameState, data: GameData, count: number): GoalProgress[] {
  const out: GoalProgress[] = [];
  for (const g of data.chapters.goals) {
    const p = goalProgress(s, g);
    if (!p.done) out.push(p);
    if (out.length >= count) break;
  }
  return out;
}
