// Beat 2-3 origin variants (0.4.3, approved): each origin meets its own family offer and its own first-street visit,
// in story order, and the offer still lets every origin join either family.
import { describe, expect, it } from 'vitest';
import { readyStoryCard } from '../../src/sim/storylets/selector';
import { data, fresh } from './setup';

const ORIGINS = ['kid', 'heir', 'exile', 'veteran', 'debtor'] as const;
const BEAT3: Record<(typeof ORIGINS)[number], string> = {
  kid: 'ch1_story_kid_home_block',
  heir: 'ch1_story_heir_father_block',
  exile: 'ch1_story_exile_stranger_block',
  veteran: 'ch1_story_veteran_diner_block',
  debtor: 'ch1_story_debtor_sunny_block',
};

describe('origin variants for beats 2 and 3', () => {
  for (const origin of ORIGINS) {
    it(`${origin}: its own family offer at beat 2, with both families and the same core effects`, () => {
      const { s, ctx } = fresh(3, origin);
      s.chapter.beat = 2;
      s.lifetimeEarnings = 500;
      const card = readyStoryCard(s, ctx);
      expect(card?.id).toBe(`ch1_story_${origin}_family_offer`);
      const joins = card!.options.map((o) => {
        const f = o.effects.find((e) => 'setFaction' in e) as { setFaction: string } | undefined;
        const flags = o.effects.find((e) => 'flag' in e) as { flag: Record<string, unknown> } | undefined;
        expect(flags?.flag.city_unlocked).toBe(true);
        expect(o.effects).toContainEqual({ beat: 3 });
        expect(o.requires).toBeUndefined();
        return f?.setFaction;
      });
      expect(joins.sort()).toEqual(['bellini', 'ferro']);
    });

    it(`${origin}: its own first-street visit after the soldiers, gone once the first new block is taken`, () => {
      const { s, ctx } = fresh(3, origin);
      s.chapter.beat = 3;
      s.player.factionId = 'ferro';
      expect(readyStoryCard(s, ctx)?.id).toBe('ch1_beat_soldiers_ferro');
      s.visits.seen.ch1_beat_soldiers_ferro = 1;
      expect(readyStoryCard(s, ctx)?.id).toBe(BEAT3[origin]);
      const next = Object.values(s.blocks).find((b) => b.owner === 'neutral');
      next!.owner = 'player';
      expect(readyStoryCard(s, ctx)?.id).toBe('ch1_beat_first_block');
    });
  }

  it('the variants are approved (no draft flag left)', () => {
    const ids = [...ORIGINS.map((o) => `ch1_story_${o}_family_offer`), ...Object.values(BEAT3)];
    for (const id of ids) expect(data.card.get(id)?.draft, id).toBeUndefined();
  });
});
