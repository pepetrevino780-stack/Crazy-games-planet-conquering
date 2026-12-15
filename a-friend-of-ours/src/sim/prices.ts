// Everything bought again costs more (0.4.0, economy.json → escalation). Crew hires grow per member of the role,
// wages grow per extra member, soldiers and safehouses grow with the ground held, bribes with rank and heat, and
// repeatable activities with the income tier. Rackets keep their own costGrowth. The UI shows each next price and
// says why it rose, from the counts returned here.
import type { AgencyId, GameData } from '../content/types';
import type { GameState } from './state';
import * as F from './formulas';
import { blocksOwned } from './helpers';

/** Members of a role on the crew now (jailed count; gone and defected do not). */
export function roleCount(s: GameState, roleId: string): number {
  return s.crew.filter((id) => {
    const n = s.npcs[id];
    return !!n && n.role === roleId && n.status !== 'gone' && n.status !== 'defected';
  }).length;
}

export function hireGrowth(data: GameData, roleId: string): number {
  return data.economy.escalation.hire.growth[roleId] ?? 1;
}

/** The next hire of a role: base × growth^(members of that role already on the crew). */
export function hirePrice(s: GameState, data: GameData, roleId: string): number {
  const role = data.role.get(roleId);
  if (!role) return Infinity;
  return Math.round(F.repeatCost(role.hireCost, hireGrowth(data, roleId), roleCount(s, roleId)));
}

/** A "top dollar" Muscle hire (0.4.0 §11): the next hire price × topDollarCostMult. */
export function topDollarPrice(s: GameState, data: GameData): number {
  return Math.round(hirePrice(s, data, 'muscle') * data.crew.muscle.topDollarCostMult);
}

/** Wage multiplier of the (index+1)th member of a role: the first is paid the base, each later one ×wageGrowth. */
export function wageMult(data: GameData, index: number): number {
  return F.repeatCost(1, data.economy.escalation.hire.wageGrowth, index);
}

/** The next hire's daily wage (before trait and lifetime scaling), for the hire list. */
export function nextWage(s: GameState, data: GameData, roleId: string): number {
  return (data.role.get(roleId)?.wagePerDay ?? 0) * wageMult(data, roleCount(s, roleId));
}

/** Soldiers (attackers and defenders) cost more the more blocks you have to hold. */
export function soldierHeldMult(s: GameState, data: GameData): number {
  return F.perHeldMult(data.economy.escalation.soldiers.perBlock, blocksOwned(s).length);
}

export function safehousesBuilt(s: GameState): number {
  return Object.values(s.blocks).filter((b) => b.owner === 'player' && b.safehouse).length;
}

export function safehousePrice(s: GameState, data: GameData): number {
  const E = data.economy.escalation.safehouse;
  return Math.round(
    F.repeatCost(data.economy.safehouseCost, E.perOwned, safehousesBuilt(s)) *
      F.perHeldMult(E.perBlock, blocksOwned(s).length),
  );
}

export function bribeMult(s: GameState, data: GameData, a: AgencyId): number {
  const B = data.economy.escalation.bribe;
  return F.bribeEscalation(s.player.rankIndex, s.suspicion[a], B.perRank, B.heatFrom, B.perHeat);
}

export function activityTierMult(data: GameData, netPerSec: number): number {
  return 1 + data.economy.escalation.activity.perTier * F.incomeTier(netPerSec);
}
