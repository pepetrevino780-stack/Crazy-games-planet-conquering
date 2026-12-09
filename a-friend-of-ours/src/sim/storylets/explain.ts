import type { Card, Condition, GameData, NumOp } from '../../content/types';
import type { GameState } from '../state';
import { evalCondition, statValue } from './conditions';
import { poolOpen, SIDE_POOLS, speakerAvailable } from './selector';

export interface Explanation {
  text: string;
  pass: boolean;
  children?: Explanation[];
}

function opText(op: NumOp): string {
  return Object.entries(op)
    .filter(([k]) => ['eq', 'gte', 'gt', 'lte', 'lt'].includes(k))
    .map(([k, v]) => `${{ eq: '=', gte: '≥', gt: '>', lte: '≤', lt: '<' }[k]} ${v}`)
    .join(' and ');
}

/** Describes a condition tree with pass/fail per predicate (debug panel, tests). */
export function explainCondition(s: GameState, data: GameData, c: Condition | undefined): Explanation {
  if (!c) return { text: 'always', pass: true };
  const o = c as Record<string, unknown>;
  const pass = evalCondition(s, data, c, { roll: false });
  if ('all' in o || 'any' in o) {
    const list = (o.all ?? o.any) as Condition[];
    return {
      text: 'all' in o ? 'all of' : 'any of',
      pass,
      children: list.map((x) => explainCondition(s, data, x)),
    };
  }
  if ('not' in o) return { text: 'not', pass, children: [explainCondition(s, data, o.not as Condition)] };
  if ('stat' in o && !('rival' in o))
    return {
      text: `${o.stat} ${opText(o as NumOp)} (now ${Math.round(statValue(s, data, o.stat as string) * 10) / 10})`,
      pass,
    };
  if ('flag' in o)
    return {
      text: `flag ${o.flag} ${'eq' in o ? `= ${o.eq}` : opText(o as NumOp)} (now ${s.flags[o.flag as string] ?? 'unset'})`,
      pass,
    };
  if ('rank' in o) return { text: `rank ${opText(o.rank as NumOp)} (now ${s.player.rankIndex})`, pass };
  if ('beat' in o) return { text: `beat ${opText(o.beat as NumOp)} (now ${s.chapter.beat})`, pass };
  if ('rival' in o)
    return {
      text: `rival ${o.rival} ${o.stat ?? o.phase ?? ''} ${opText(o as NumOp)} (now ${s.rivals[o.rival as string]?.stats[o.stat as string] ?? s.rivals[o.rival as string]?.phase})`,
      pass,
    };
  return { text: JSON.stringify(c), pass };
}

export function explainCard(s: GameState, data: GameData, card: Card): Explanation {
  const checks: Explanation[] = [
    { text: `chapter ${card.chapter} ≤ ${s.chapter.id}`, pass: card.chapter <= s.chapter.id },
    {
      text: card.once ? `once (seen ${s.visits.seen[card.id] ?? 0})` : 'repeats',
      pass: !(card.once && s.visits.seen[card.id]),
    },
    {
      text: `cooldown until day ${s.visits.cooldownUntilDay[card.id] ?? 0}`,
      pass: (s.visits.cooldownUntilDay[card.id] ?? 0) <= s.clock.day,
    },
    { text: `speaker ${card.speaker} available`, pass: speakerAvailable(s, card.speaker) },
    { text: `pool ${card.pool} open`, pass: poolOpen(s, data, card.pool) },
    {
      text: card.place
        ? `only at ${card.place}`
        : SIDE_POOLS.has(card.pool)
          ? `side pool ${card.pool}`
          : 'office visit',
      pass: true,
    },
    explainCondition(s, data, card.when),
  ];
  return { text: card.id, pass: checks.every((c) => c.pass), children: checks };
}
