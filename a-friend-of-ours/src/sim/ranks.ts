import type { GameData, LocalizedText, RankGate } from '../content/types';
import type { GameState } from './state';
import { blocksOwned } from './helpers';
import { officeStage } from './office';

/** Chapter 1 tops out at capo; underboss and boss arrive with Chapter 2 (§7). */
export function maxRankForChapter(chapter: number): number {
  return chapter <= 1 ? 2 : 4;
}

export function rankTitle(s: GameState, data: GameData): LocalizedText {
  if (s.flags.never_made && (s.flags.top_earner_path || s.chapter.beat >= 8)) return data.factions.kidTitle;
  const f = data.faction.get(s.player.factionId ?? 'ferro') ?? data.factions.factions[0];
  return f.ladder[Math.min(s.player.rankIndex, f.ladder.length - 1)];
}

export interface GateProgress {
  gate: RankGate;
  respect: { have: number; need: number } | null;
  lifetime: { have: number; need: number } | null;
  blocks: { have: number; need: number } | null;
  /** 0.4.0 §9: the office stage the rank needs. */
  office: { have: number; need: number } | null;
  /** 0..1, the slowest requirement */
  progress: number;
}

export function nextRankGate(s: GameState, data: GameData): GateProgress | null {
  const nextRank = s.flags.never_made ? (s.chapter.beat >= 8 ? 2 : 1) : s.player.rankIndex + 1;
  if (nextRank > maxRankForChapter(s.chapter.id)) return null;
  const gate = data.factions.rankGates.find((g) => g.rank === nextRank);
  if (!gate || gate.chapter) return null;
  const respect = gate.respect !== undefined ? { have: s.respect, need: gate.respect } : null;
  const lifetime = gate.lifetime !== undefined ? { have: s.lifetimeEarnings, need: gate.lifetime } : null;
  const blocks = gate.blocks !== undefined ? { have: blocksOwned(s).length, need: gate.blocks } : null;
  const office =
    gate.officeStage !== undefined && !s.flags.never_made
      ? { have: officeStage(s, data), need: gate.officeStage }
      : null;
  const parts = [respect, lifetime, blocks, office].filter((x): x is { have: number; need: number } => !!x);
  const progress = parts.length ? Math.min(...parts.map((p) => Math.min(1, p.have / p.need))) : 1;
  return { gate, respect, lifetime, blocks, office, progress };
}
