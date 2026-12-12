// Which music moment the game is in right now (the keys of the `moments` table in data/audio.json, SPEC §16).
// The first matching rule wins, so the order below is the priority: a modal beat outranks a story visit, which
// outranks war, and so on down to the office loop. Read once a second by main.ts; never touches the sim.
import { hasGame, data, S, screen, tab } from '../store';
import { modals, story } from './uistate';

const MODAL_MOMENTS: Partial<Record<string, string>> = {
  chapterEnd: 'chapter_end',
  ending: 'chapter_end',
  rankUp: 'rankup',
  raid: 'raid',
  war: 'war',
  silence: 'silence',
};

export function pickMoment(): string {
  if (screen.value !== 'game' || !hasGame()) return 'title';
  for (const m of [...modals.value].reverse()) {
    const moment = MODAL_MOMENTS[m.kind];
    if (moment) return moment;
  }
  const s = S();
  const v = s.visits.current ?? s.places.encounter;
  const card = v ? data.card.get(v.cardId) : undefined;
  if (card?.kind === 'note' && card.speaker === 'shepherd') return 'note:shepherd';
  if (card && (data.rival.has(card.speaker) || card.pool.startsWith('rival'))) return 'visit:rival';
  if (story.value || card?.scene || (card && card.priority > 0)) return 'visit:story';
  if (s.war) return 'war';
  if (s.silence) return 'silence';
  if (tab.value === 'city') {
    const place = s.places.current;
    return place && data.audio.moments[`place:${place}`] ? `place:${place}` : 'city';
  }
  if (Object.values(s.suspicion).some((x) => x >= data.agencies.thresholds.warning)) return 'suspicion>=50';
  if (s.boosts.some((b) => b.id === 'hot_streak')) return 'boost:hot_streak';
  if (s.clock.dayMs / data.economy.dayLengthMs >= data.audio.nightFromDayFraction) return 'office_night';
  return 'office';
}
