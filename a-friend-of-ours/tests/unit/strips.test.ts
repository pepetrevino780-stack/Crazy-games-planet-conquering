// Racket strips (docs/STRIPS.md): placement is deterministic and matches the Python reference that draws the mockups.
import { describe, expect, it } from 'vitest';
import atlasJson from '../../assets/art/strips/sheet.atlas.json';
import fixture from './fixtures/strip_placement.json';
import { data } from './setup';
import {
  fnv1a32,
  mix32,
  placeCopies,
  roundHalfEven,
  stripCapacity,
  type StripAtlas,
} from '../../src/ui/strips/placement';

const atlas = atlasJson as unknown as StripAtlas;
// JSON imports widen tuples to (string | number)[]; the fixture is written by tools/art/strips.py as [i, x, y, frame].
const cases = fixture.cases as unknown as Record<string, [number, number, number, string][]>;

describe('strip placement', () => {
  it('hashes like the reference (FNV-1a then fmix32)', () => {
    expect(fnv1a32('')).toBe(0x811c9dc5);
    expect(fnv1a32('a')).toBe(0xe40c292c);
    expect(mix32(0)).toBe(0);
    expect(mix32(fnv1a32('protection:0'))).toBe(mix32(fnv1a32('protection:0')));
  });

  it('rounds half to even, like Python', () => {
    expect([0.5, 1.5, 2.5, -0.5, -1.5, 0.49, 0.51].map(roundHalfEven)).toEqual([0, 2, 2, 0, -2, 0, 1]);
  });

  it('matches tools/art/strips.py for every reference case', () => {
    for (const [key, want] of Object.entries(cases)) {
      const [, id, owned, width] = /^(.+)_(\d+)_(\d+)$/.exec(key) ?? [];
      const { placed } = placeCopies(atlas, id, Number(owned), Number(width));
      expect(
        placed.map((p) => [p.i, p.x, p.y, p.frame]),
        key,
      ).toEqual(want);
    }
  });

  it('is stable: protection 0..49 lands in the same place on every run and never moves when more are bought', () => {
    const a = placeCopies(atlas, 'protection', 50, 2000).placed;
    const b = placeCopies(atlas, 'protection', 50, 2000).placed;
    expect(a).toEqual(b);
    const fewer = placeCopies(atlas, 'protection', 20, 2000).placed;
    expect(fewer).toEqual(a.filter((p) => p.i < 20));
    // People strips sort by depth, but each copy keeps its spot whatever else is owned.
    const crowd = new Map(placeCopies(atlas, 'numbers', 40, 2000).placed.map((p) => [p.i, p]));
    for (const p of placeCopies(atlas, 'numbers', 12, 2000).placed) expect(crowd.get(p.i)).toEqual(p);
  });

  it('stops before the ×N chip and reports how many fit', () => {
    const { placed, shown } = placeCopies(atlas, 'protection', 30, 120);
    expect(shown).toBe(placed.length);
    expect(shown).toBeLessThan(30);
    for (const p of placed) expect(p.x + atlas.rackets.protection.w).toBeLessThanOrEqual(120 - 18);
    expect(stripCapacity(atlas, 'protection', 120)).toBe(shown);
  });

  it('has a strip for every racket in the economy, with frames that exist', () => {
    for (const def of data.economy.businesses) {
      const r = atlas.rackets[def.id];
      expect(r, def.id).toBeDefined();
      for (const k of [r.bg, ...r.sprites]) expect(atlas.frames[k], k).toBeDefined();
      for (const k of r.sprites) {
        const [, , w, h] = atlas.frames[k];
        expect([w, h], k).toEqual([r.w, r.h]);
      }
    }
    for (const b of atlas.badges) expect(atlas.frames[b]).toBeDefined();
  });
});
