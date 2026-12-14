// Static imports of every data file so the same bundle works in Vite, Vitest and tsx scripts.
import economy from '../../data/economy.json';
import agencies from '../../data/agencies.json';
import factions from '../../data/factions.json';
import origins from '../../data/origins.json';
import crew from '../../data/crew.json';
import npcs from '../../data/npcs.json';
import city from '../../data/city.json';
import lifestyle from '../../data/lifestyle.json';
import chapters from '../../data/chapters.json';
import endings from '../../data/endings.json';
import audio from '../../data/audio.json';
import retention from '../../data/retention.json';
import office from '../../data/office.json';
import cardsStory from '../../data/cards/ch1_story.json';
import cardsSample from '../../data/cards/ch1_sample.json';
import cardsPlaces from '../../data/cards/ch1_places.json';
import cardsBeats from '../../data/cards/ch1_beats.json';
import cardsMore from '../../data/cards/ch1_more.json';
import cardsRivals from '../../data/cards/ch1_rivals.json';
import stringsEn from '../../data/strings/en.json';
import stringsEs from '../../data/strings/es.json';
import type { RawData } from './types';

export const CARD_FILES: Record<string, unknown> = {
  ch1_story: cardsStory,
  ch1_sample: cardsSample,
  ch1_places: cardsPlaces,
  ch1_beats: cardsBeats,
  ch1_more: cardsMore,
  ch1_rivals: cardsRivals,
};

// The JSON shapes are checked by `npm run validate` (zod); here they are trusted.
export function rawData(): RawData {
  const cards = Object.values(CARD_FILES).flatMap((f) => (f as { cards: unknown[] }).cards);
  return {
    economy,
    agencies,
    factions,
    origins,
    crew,
    npcs,
    city,
    lifestyle,
    chapters,
    endings,
    audio,
    retention,
    office,
    cards,
    strings: { en: stringsEn, es: stringsEs },
  } as unknown as RawData;
}
