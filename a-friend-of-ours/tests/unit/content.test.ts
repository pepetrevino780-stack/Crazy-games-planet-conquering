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
  it('dynamic key families are complete', () => {
    const need = [
      ...Array.from({ length: 12 }, (_, i) => `away.headline.${i + 1}`),
      ...['desk', 'city', 'crew', 'hq'].map((x) => `tab.${x}`),
      ...['fear', 'respect', 'greed', 'anxiety'].map((m) => `meter.${m}`),
      ...['rising', 'stable', 'falling', 'gone'].map((p) => `rival.phase.${p}`),
    ];
    expect(need.filter((k) => !(k in en))).toEqual([]);
  });
});
