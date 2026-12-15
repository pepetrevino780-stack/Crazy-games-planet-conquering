// The build-time edition strip (vite.config.ts) must drop exactly what the loader hides, and nothing else.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadGameData } from '../../src/content/load';
import { stripManifest, stripProfile, stripStrings } from '../../src/content/strip';

const ROOT = join(import.meta.dirname, '..', '..', 'data');
const read = (rel: string): unknown => JSON.parse(readFileSync(join(ROOT, rel), 'utf8'));
const CARD_FILES = ['ch1_story', 'ch1_sample', 'ch1_places', 'ch1_beats', 'ch1_more', 'ch1_rivals'];
type WithId = { id?: string };
const ids = (list: WithId[]) => list.map((x) => x.id).sort();

function stripped(profile: string) {
  const dropped = new Set<string>();
  const economy = stripProfile(read('economy.json'), profile, dropped) as { businesses: WithId[] };
  const lifestyle = stripProfile(read('lifestyle.json'), profile, dropped) as { activities: WithId[] };
  const city = stripProfile(read('city.json'), profile, dropped) as { places: { actions: WithId[] }[] };
  const cards = CARD_FILES.flatMap(
    (f) => (stripProfile(read(`cards/${f}.json`), profile, dropped) as { cards: WithId[] }).cards,
  );
  return { dropped, economy, lifestyle, city, cards };
}

describe('build-time edition strip', () => {
  it.each(['portal12', 'mature'] as const)('a %s build keeps exactly what its loader shows', (profile) => {
    const s = stripped(profile);
    const game = loadGameData(profile);
    expect(ids(s.economy.businesses)).toEqual(ids(game.economy.businesses));
    expect(ids(s.lifestyle.activities)).toEqual(ids(game.lifestyle.activities));
    expect(ids(s.cards)).toEqual(ids(game.cards));
    expect(s.city.places.map((p) => ids(p.actions))).toEqual(game.city.places.map((p) => ids(p.actions)));
  });

  it('drops the mature-only racket, activities and card, and their strings', () => {
    const { dropped } = stripped('portal12');
    expect([...dropped].sort()).toEqual(
      ['card_night', 'ch1_forbidden_offer_narcotics', 'drinking', 'narcotics'].sort(),
    );
    const en = read('strings/en.json') as Record<string, string>;
    const out = stripStrings(en, dropped);
    expect(Object.keys(out).some((k) => k.startsWith('biz.narcotics.'))).toBe(false);
    expect(out['biz.protection.desc']).toBe(en['biz.protection.desc']);
    expect(Object.keys(en).length - Object.keys(out).length).toBeLessThan(10);
  });

  it('drops the icons of what it dropped from the art manifest, and only those', () => {
    const { dropped } = stripped('portal12');
    const manifest = JSON.parse(readFileSync(join(ROOT, '..', 'assets', 'manifest.json'), 'utf8')) as {
      assets: { key: string }[];
    };
    const out = stripManifest(manifest, dropped) as { assets: { key: string }[] };
    const gone = manifest.assets.map((a) => a.key).filter((k) => !out.assets.some((a) => a.key === k));
    expect(gone.sort()).toEqual(['act_card_night', 'act_drinking', 'biz_narcotics']);
    expect(stripManifest(manifest, new Set())).toEqual(manifest);
  });
});
