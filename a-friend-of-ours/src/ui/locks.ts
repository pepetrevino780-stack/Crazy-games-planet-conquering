// Lock reasons in words: the long form for tooltips and sheets, the short form for dimmed bars ("Get made").
import { L, t } from '../i18n';
import { data, S } from '../store';
import { lotsCapacity, lotsUsed } from '../sim/economy';

export function lockText(reason: string): string {
  const [kind, arg] = reason.split(':');
  if (kind === 'rank') {
    const s = S();
    const f = data.faction.get(s.player.factionId ?? 'ferro') ?? data.factions.factions[0];
    return t('lock.rank', { rank: L(f.ladder[Number(arg)]) });
  }
  if (kind === 'chapter') return t('lock.chapter', { chapter: arg });
  if (kind === 'faction') return t('lock.faction', { family: L(data.faction.get(arg as 'ferro')?.name) });
  if (kind === 'lots') {
    const s = S();
    return t('lock.lots', { used: lotsUsed(s, data), cap: lotsCapacity(s, data) });
  }
  if (kind === 'cash') return t('lock.cash');
  return t('lock.story');
}

/** The rank goal as a short imperative: "Get made", "Be a capo". */
export function rankGoal(rank: number): string {
  return t(`rank.goal.${Math.max(1, Math.min(4, rank))}`);
}

export function lockShort(reason: string): string {
  const [kind, arg] = reason.split(':');
  if (kind === 'rank') return rankGoal(Number(arg));
  if (kind === 'chapter') return t('lock.chapter_short', { chapter: arg });
  if (kind === 'flag' || kind === 'story') return t('lock.story_short');
  return lockText(reason);
}
