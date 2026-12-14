// Choice callbacks (docs/RETENTION.md A7): people remember what you did. The sim keeps each named NPC's last
// answered card; the visit box shows it the next time they come in, and a follow-up shows the choice that caused it.
import type { Card } from '../content/types';
import type { SimContext } from './context';
import type { ChoiceRef, GameState } from './state';
import { retention } from './helpers';

/** Records the choice and reports whether the speaker will remember it (their loyalty, a tag or a follow-up). */
export function rememberChoice(s: GameState, ctx: SimContext, card: Card, option: number): void {
  const npc = card.speaker;
  if (!s.npcs[npc]) return; // generated speakers ("generic:…") have no memory
  const R = retention(s);
  R.memory = R.memory.filter((m) => m.npc !== npc);
  R.memory.unshift({ npc, card: card.id, option, day: s.clock.day });
  R.memory.length = Math.min(R.memory.length, ctx.data.retention.callbacks.memory);
  const effects = JSON.stringify(card.options[option]?.effects ?? []);
  if (effects.includes(`"npc":"${npc}"`) || effects.includes('"followUp"'))
    ctx.events.push({ type: 'remember', npcId: npc });
}

/** The speaker's last answered card before this one, if they have one (shown as "Last time: …"). */
export function lastChoiceWith(s: GameState, npc: string, exceptCard?: string): ChoiceRef | null {
  const m = s.retention?.memory.find((x) => x.npc === npc && x.card !== exceptCard);
  return m ? { card: m.card, option: m.option, day: m.day } : null;
}
