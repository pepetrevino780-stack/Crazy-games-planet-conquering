import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CardFile, Chapters, City, Economy, Endings, Npcs, Strings } from '../../src/content/schemas';
import { loadGameData } from '../../src/content/load';

const ROOT = join(import.meta.dirname, '..', '..');
const json = (rel: string): unknown => JSON.parse(readFileSync(join(ROOT, 'data', rel), 'utf8'));
const en = json('strings/en.json') as Record<string, string>;
const es = json('strings/es.json') as Record<string, string>;

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
}

describe('content schemas (§21)', () => {
  it.each([
    ['economy.json', Economy],
    ['npcs.json', Npcs],
    ['city.json', City],
    ['chapters.json', Chapters],
    ['endings.json', Endings],
    ['strings/en.json', Strings],
    ['strings/es.json', Strings],
  ] as const)('%s matches its schema', (file, schema) => {
    const r = schema.safeParse(json(file));
    expect(r.success ? [] : r.error.issues.slice(0, 5)).toEqual([]);
  });
  it('every card file matches the card schema', () => {
    for (const f of readdirSync(join(ROOT, 'data', 'cards')).filter((x) => x.endsWith('.json'))) {
      const r = CardFile.safeParse(json(`cards/${f}`));
      expect(r.success ? f : `${f}: ${JSON.stringify(r.error.issues.slice(0, 3))}`).toBe(f);
    }
  });
  it('the portal build never loads mature-only content', () => {
    const portal = loadGameData('portal12');
    const mature = loadGameData('mature');
    expect(portal.cards.every((c) => c.profiles.includes('portal12'))).toBe(true);
    expect(mature.cards.length).toBeGreaterThanOrEqual(portal.cards.length);
  });
});

describe('strings (en + es)', () => {
  it('Spanish has every English key and the same placeholders', () => {
    const ph = (v: string) => (v.match(/\{\w+\}/g) ?? []).sort().join(',');
    for (const k of Object.keys(en)) {
      expect(es[k], `es missing ${k}`).toBeTypeOf('string');
      expect(ph(es[k]), `placeholders differ in ${k}`).toBe(ph(en[k]));
    }
  });
  it('every literal t() key in the code exists', () => {
    const missing: string[] = [];
    for (const file of walk(join(ROOT, 'src'))) {
      const src = readFileSync(file, 'utf8');
      for (const m of src.matchAll(/\bt\(\s*'([a-z0-9_.]+)'/g))
        if (!(m[1] in en)) missing.push(`${m[1]} (${file.slice(ROOT.length + 1)})`);
    }
    expect(missing).toEqual([]);
  });
  it('a crisis that can find nothing to take has its own line (never "and one .")', () => {
    const agencies = json('agencies.json') as { agencies: { crisis: { id: string; effect: string } }[] };
    const targeted = ['closeBusinessType', 'jailCrewMember', 'seizeCashAndTopBusiness'];
    for (const { crisis } of agencies.agencies) {
      expect(en[`crisis.${crisis.id}.title`], crisis.id).toBeTruthy();
      if (!targeted.includes(crisis.effect)) continue;
      expect(en[`crisis.${crisis.id}.text_none`], crisis.id).toBeTruthy();
      expect(es[`crisis.${crisis.id}.text_none`], crisis.id).toBeTruthy();
      expect(en[`crisis.${crisis.id}.text_none`]).not.toContain('{');
    }
  });

  it('dynamic key families are complete', () => {
    const need = [
      ...Array.from({ length: 12 }, (_, i) => `away.headline.${i + 1}`),
      ...['desk', 'city', 'crew', 'hq'].map((x) => `tab.${x}`),
      ...['fear', 'respect', 'greed', 'anxiety'].map((m) => `meter.${m}`),
      ...['rising', 'stable', 'falling', 'gone'].map((p) => `rival.phase.${p}`),
      ...[1, 2, 3, 4].map((n) => `rank.goal.${n}`),
      ...['fear', 'respect', 'greed', 'anxiety', 'cops', 'vice', 'da', 'feds'].map((m) => `meter.${m}.tip`),
      ...['cops', 'vice', 'da', 'feds'].map((a) => `agency.short.${a}`),
      ...['goal', 'hustle', 'buy', 'money', 'heat', 'visit', 'tabs'].flatMap((x) => [
        `tut.${x}.title`,
        `tut.${x}.text`,
      ]),
      ...['goal', 'money', 'rackets', 'heat', 'visits', 'crew', 'city', 'hq'].flatMap((x) => [
        `howto.${x}.title`,
        `howto.${x}.text`,
      ]),
      ...['made', 'capo', 'front', 'feds', 'turf', 'tribute'].flatMap((x) => [
        `gloss.${x}.term`,
        `gloss.${x}.text`,
      ]),
      ...['clicks', 'own', 'visits', 'lifetime', 'upgrades', 'crew', 'bribe', 'blocks'].map(
        (g) => `goal.${g}`,
      ),
      ...['office', 'operation'].map((v) => `scene.${v}`),
      ...['visits', 'upgrades', 'crew', 'blocks'].map((g) => `goal.${g}_one`),
    ];
    expect(need.filter((k) => !(k in en))).toEqual([]);
  });
});
