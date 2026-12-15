// Pets and bodyguard idles (0.4.0 §10): key sequences hold each offset for its time and end at rest, breathing
// stays a 1 px lift for under half of each cycle, and the data keeps every move small and the frame rate in range.
import { describe, expect, it } from 'vitest';
import { BREATH_IN, breathLift, Seq } from '../../src/scenes/idleSeq';
import { data } from './setup';

const I = data.office.idles;

describe('office idles', () => {
  it('a key sequence holds each offset for its time, then ends', () => {
    const seq = new Seq(
      [
        [1, 0, 200],
        [2, 1, 300],
        [0, 0, 0],
      ],
      1000,
    );
    expect(seq.at(1000)).toEqual([1, 0]);
    expect(seq.at(1199)).toEqual([1, 0]);
    expect(seq.at(1200)).toEqual([2, 1]);
    expect(seq.at(1499)).toEqual([2, 1]);
    expect(seq.at(1500)).toBeNull();
  });

  it('a long gap between frames still lands on the right key, or ends', () => {
    const seq = new Seq(
      [
        [0, -1, 100],
        [1, -1, 100],
        [0, 0, 0],
      ],
      0,
    );
    expect(seq.at(150)).toEqual([1, -1]);
    expect(seq.at(5000)).toBeNull();
  });

  it('breathing lifts 1 px for under half of each cycle, staggered by phase', () => {
    const period = 2000;
    let up = 0;
    for (let t = 0; t < period; t += 10) up += breathLift(t, period, 0) === -1 ? 1 : 0;
    expect(up / (period / 10)).toBeCloseTo(BREATH_IN, 2);
    expect(breathLift(0, period, 0)).toBe(-1);
    expect(breathLift(0, period, 0.5)).toBe(0);
    for (let t = 0; t < 5000; t += 37) expect([0, -1]).toContain(breathLift(t, period, 0.3));
  });

  it('every move is 1-2 px, every sprite is an office sprite, and the budget and frame rate are in range', () => {
    expect(I.fps).toBeGreaterThanOrEqual(4);
    expect(I.fps).toBeLessThanOrEqual(6);
    expect(I.budgetMs).toBeLessThanOrEqual(0.5);
    const sprites = new Set([
      ...data.lifestyle.pets.flatMap((p) => [p.office.sprite, p.office.grown?.sprite ?? '']),
      ...data.lifestyle.officeItems.map((i) => i.office?.sprite ?? ''),
    ]);
    for (const [key, sp] of Object.entries(I.sprites)) {
      expect(sprites.has(key), key).toBe(true);
      const keys = [...(sp.acts ?? []).flatMap((a) => a.keys), ...(sp.step?.keys ?? [])];
      for (const [dx, dy] of keys) {
        expect(Math.abs(dx), key).toBeLessThanOrEqual(2);
        expect(Math.abs(dy), key).toBeLessThanOrEqual(2);
      }
      // Every sequence comes home: the last key is the sprite at rest.
      for (const a of sp.acts ?? []) expect(a.keys[a.keys.length - 1].slice(0, 2), key).toEqual([0, 0]);
      if (sp.step) expect(sp.step.keys[sp.step.keys.length - 1].slice(0, 2)).toEqual([0, 0]);
      if (sp.look) expect(Math.abs(sp.look.dx)).toBeLessThanOrEqual(2);
    }
  });

  it('covers every animal and the bodyguard the request lists', () => {
    for (const k of [
      'office_pet_parrot',
      'office_pet_dobermans',
      'office_pet_crocodile',
      'office_pet_tiger',
      'office_pet_lion',
      'office_pet_lion_cub',
      'office_item_aquarium',
      'office_item_bodyguard',
    ])
      expect(I.sprites[k], k).toBeDefined();
    expect(I.sprites.office_item_bodyguard.step).toBeDefined();
  });
});
