// Earner picker (0.4.0 §5): for one Earner, every racket type you own with what he would add there. The numbers
// come from computeEconomy itself (assign him, measure, put him back), so the picker can never disagree with the
// income the game then pays.
import type { GameData } from '../content/types';
import { computeEconomy, rowIncome } from './economy';
import type { GameState, NpcState } from './state';

export interface EarnerOption {
  id: string;
  owned: number;
  /** The racket's $/s right now, after skim, with whoever works it now. */
  perSec: number;
  /** What this Earner adds there: total $/s with him on it minus total $/s with him on nothing. */
  gain: number;
  /** The racket's $/s per lot it takes up, with him on it. */
  perLot: number;
  /** Heat per copy: every agency's pressure added up (fronts are negative). */
  heat: number;
  current: boolean;
  /** "Best money": the biggest gain (the default for a new hire). */
  best: boolean;
  /** "Least heat": the coolest racket where he still adds something. */
  leastHeat: boolean;
}

function earner(s: GameState, npcId: string): NpcState | undefined {
  const n = s.npcs[npcId];
  return n && n.role === 'earner' && n.status === 'active' && s.crew.includes(npcId) ? n : undefined;
}

/** Runs `f` with the Earner on `target` (or on nothing), then puts him back: the state is left as it was. */
function withAssignment<T>(npc: NpcState, target: string | undefined, f: () => T): T {
  const prev = npc.assignment;
  npc.assignment = target;
  try {
    return f();
  } finally {
    npc.assignment = prev;
  }
}

export function heatPerCopy(data: GameData, id: string): number {
  const p = data.business.get(id)?.pressure ?? {};
  return Object.values(p).reduce((a, v) => a + (v ?? 0), 0);
}

export function earnerOptions(s: GameState, data: GameData, npcId: string): EarnerOption[] {
  const npc = earner(s, npcId);
  if (!npc) return [];
  const now = computeEconomy(s, data);
  const base = withAssignment(npc, undefined, () => computeEconomy(s, data).netPerSec);
  const opts: EarnerOption[] = now.rows
    .filter((r) => r.owned > 0)
    .map((r) => {
      const econ = withAssignment(npc, r.def.id, () => computeEconomy(s, data));
      const row = econ.byId.get(r.def.id);
      return {
        id: r.def.id,
        owned: r.owned,
        perSec: rowIncome(r),
        gain: econ.netPerSec - base,
        perLot: row ? rowIncome(row) / (row.owned * r.def.lots) : 0,
        heat: heatPerCopy(data, r.def.id),
        current: npc.assignment === r.def.id,
        best: false,
        leastHeat: false,
      };
    })
    .sort((a, b) => b.gain - a.gain);
  if (opts.length) {
    opts[0].best = true;
    const paying = opts.filter((o) => o.gain > 0);
    const cool = (paying.length ? paying : opts).reduce((m, o) => (o.heat < m.heat ? o : m));
    cool.leastHeat = true;
  }
  return opts;
}

/** What he adds where he works now (0 if he works nowhere you own). */
export function earnerGain(s: GameState, data: GameData, npcId: string): number {
  const npc = earner(s, npcId);
  if (!npc?.assignment) return 0;
  const base = withAssignment(npc, undefined, () => computeEconomy(s, data).netPerSec);
  return computeEconomy(s, data).netPerSec - base;
}

/** "Best money": where a new Earner goes by default. */
export function bestEarnerTarget(s: GameState, data: GameData, npcId: string): string | undefined {
  return earnerOptions(s, data, npcId)[0]?.id;
}
