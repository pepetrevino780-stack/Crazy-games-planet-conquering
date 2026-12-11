import type { AgencyId, GameData, LocalizedText } from '../content/types';
import type { WarResult } from './state';

// Events the sim emits for the UI, the Phaser scenes and audio. The sim never reacts to them.
export type SimEvent =
  | { type: 'visitStarted'; cardId: string; speakerId: string; kind: string; target: 'office' | 'encounter' }
  | { type: 'visitResolved'; cardId: string; option: number; target: 'office' | 'encounter' }
  | { type: 'visitEnded'; cardId: string; target: 'office' | 'encounter'; ignored?: boolean }
  | { type: 'purchase'; id: string; count: number; cost: number }
  | { type: 'upgrade'; id: string }
  | { type: 'hustle'; amount: number }
  | { type: 'raid'; agency: AgencyId; businessId: string | null; copies: number; cashLost: number }
  | { type: 'crisis'; agency: AgencyId; crisisId: string; detail?: string }
  | { type: 'threshold'; agency: AgencyId; level: 'warning' | 'raid' | 'crisis' }
  | { type: 'news'; text: LocalizedText }
  | { type: 'rankUp'; rank: number }
  | { type: 'beat'; beat: number }
  | { type: 'chapterEnd'; chapter: number }
  | { type: 'ending'; id: string }
  | { type: 'warStarted'; blockId: string; playerAttacked: boolean }
  | { type: 'warResolved'; result: WarResult }
  | {
      type: 'crew';
      kind: 'hired' | 'fired' | 'snitch' | 'defect' | 'jailed' | 'released' | 'unpaid' | 'promoted';
      npcId: string;
    }
  | { type: 'pet'; kind: 'unfed' | 'grown'; petId: string }
  | { type: 'silence'; on: boolean }
  | { type: 'day'; day: number }
  | { type: 'week'; summary: WeekSummary }
  | { type: 'toast'; key: string; params?: Record<string, string | number> }
  | { type: 'activity'; id: string; anxiety: number }
  | { type: 'boost'; id: string; on: boolean }
  | { type: 'save' };

export interface WeekSummary {
  week: number;
  earned: number;
  wages: number;
  bribes: number;
  raids: number;
  wars: number;
  incomePerSec: number;
}

export interface SimContext {
  data: GameData;
  events: SimEvent[];
}

export function makeContext(data: GameData): SimContext {
  return { data, events: [] };
}
