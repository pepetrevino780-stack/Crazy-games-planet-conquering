import type { AgencyId, Condition, GameData, NumOp } from '../../content/types';
import type { GameState } from '../state';
import { activeCrew, blocksOwned, hasItem, hasPet } from '../helpers';
import { computeEconomy } from '../economy';
import { rand } from '../rng';
import { officeStage } from '../office';

export interface EvalOpts {
  /** Roll `chance` predicates with the state RNG (selection); false treats them as passing (UI, debug). */
  roll: boolean;
}

const NUM_KEYS = ['eq', 'gte', 'gt', 'lte', 'lt'] as const;

export function compare(v: number, op: NumOp): boolean {
  if (op.eq !== undefined && v !== op.eq) return false;
  if (op.gte !== undefined && !(v >= op.gte)) return false;
  if (op.gt !== undefined && !(v > op.gt)) return false;
  if (op.lte !== undefined && !(v <= op.lte)) return false;
  if (op.lt !== undefined && !(v < op.lt)) return false;
  return true;
}

export function hasNumOp(o: object): boolean {
  return NUM_KEYS.some((k) => k in o);
}

export function statValue(s: GameState, data: GameData, path: string): number {
  if (path.startsWith('suspicion.')) return s.suspicion[path.slice(10) as AgencyId] ?? 0;
  // crew.<role>: how many of that role are on the crew now ("needs a Lawyer").
  if (path.startsWith('crew.')) return activeCrew(s).filter((n) => n.role === path.slice(5)).length;
  switch (path) {
    case 'cash':
      return s.cash;
    case 'income':
      return computeEconomy(s, data).netPerSec;
    case 'lifetime':
      return s.lifetimeEarnings;
    case 'respect':
      return s.respect;
    case 'greed':
    case 'anxiety':
    case 'fear':
      return s.meters[path];
    case 'soldiers':
      return s.soldiers;
    case 'day':
      return s.clock.day;
    case 'crewSize':
      return activeCrew(s).length;
    case 'blocks':
      return blocksOwned(s).length;
    case 'rank':
      return s.player.rankIndex;
    case 'officeStage':
      return officeStage(s, data);
    default:
      return 0;
  }
}

function flagValue(s: GameState, name: string): number {
  const v = s.flags[name];
  return typeof v === 'number' ? v : v ? 1 : 0;
}

export function evalCondition(
  s: GameState,
  data: GameData,
  c: Condition | undefined,
  opts: EvalOpts,
): boolean {
  if (!c) return true;
  const o = c as Record<string, unknown>;
  if ('all' in o) return (o.all as Condition[]).every((x) => evalCondition(s, data, x, opts));
  if ('any' in o) return (o.any as Condition[]).some((x) => evalCondition(s, data, x, opts));
  if ('not' in o) return !evalCondition(s, data, o.not as Condition, opts);
  if ('rival' in o) {
    const r = s.rivals[o.rival as string];
    if (!r) return false;
    if (o.phase !== undefined && r.phase !== o.phase) return false;
    if (o.stat !== undefined) return compare(r.stats[o.stat as string] ?? 0, o as NumOp);
    return true;
  }
  if ('npc' in o) {
    const n = s.npcs[o.npc as string];
    if (!n) return false;
    if (o.status !== undefined && n.status !== o.status) return false;
    if (o.hasTag !== undefined && !n.tags.some((t) => t.tag === o.hasTag)) return false;
    if (o.loyalty !== undefined && !compare(n.loyalty, o.loyalty as NumOp)) return false;
    if (o.inCrew !== undefined && s.crew.includes(n.id) !== o.inCrew) return false;
    return true;
  }
  if ('owns' in o) {
    const owned = s.businesses[o.owns as string]?.owned ?? 0;
    return hasNumOp(o) ? compare(owned, o as NumOp) : owned > 0;
  }
  if ('stat' in o) return compare(statValue(s, data, o.stat as string), o as NumOp);
  if ('flag' in o) {
    const name = o.flag as string;
    if (typeof o.eq === 'boolean') return !!s.flags[name] === o.eq;
    if (hasNumOp(o)) return compare(flagValue(s, name), o as NumOp);
    return !!s.flags[name];
  }
  if ('rank' in o) return compare(s.player.rankIndex, o.rank as NumOp);
  if ('chapter' in o) {
    const ch = o.chapter;
    return typeof ch === 'number' ? s.chapter.id === ch : compare(s.chapter.id, ch as NumOp);
  }
  if ('beat' in o) return compare(s.chapter.beat, o.beat as NumOp);
  if ('faction' in o) return !!s.player.factionId && (o.faction as string[]).includes(s.player.factionId);
  if ('origin' in o) return (o.origin as string[]).includes(s.player.originId);
  if ('blocks' in o) return compare(blocksOwned(s).length, o.blocks as NumOp);
  if ('hasItem' in o)
    return hasItem(s, o.hasItem as string) || s.lifestyle.owned.includes(o.hasItem as string);
  if ('hasPet' in o) return hasPet(s, o.hasPet as string);
  if ('chance' in o) return opts.roll ? rand(s) < (o.chance as number) : true;
  if ('profile' in o) return s.profile === o.profile;
  return false;
}
