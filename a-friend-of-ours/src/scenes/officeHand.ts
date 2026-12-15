// The player's hand on the desk (SPEC §12): which hand-atlas parts to draw, in order, for a look.
import { handAtlas } from '../assets';
import type { Appearance } from '../sim/state';
import { data } from '../store';

/** Hand-part frame names in draw order for a look (SPEC §12). */
export function handParts(a: Appearance): string[] {
  const sex = a.gender;
  const skin = `skin${a.skin}`;
  const outfit = data.lifestyle.appearance.outfitParts[a.outfit] ?? 'street';
  const handTattoo = a.tattoos.find((x) => x.slot === 'hand');
  const armTattoo = a.tattoos.find((x) => x.slot === 'forearm');
  const by: Record<string, string[]> = {
    hand: [`hand/${sex}/${skin}`],
    hand_scar: a.scars.includes('hand') ? [`hand_scar/${sex}/${skin}`] : [],
    tattoo_hand: handTattoo ? [`tattoo_hand/${sex}/${handTattoo.design}`] : [],
    tattoo_forearm: armTattoo && outfit === 'work' ? [`tattoo_forearm/${sex}/${armTattoo.design}`] : [],
    sleeve: [`sleeve/${sex}/${outfit}`],
    watch: [`watch/${sex}/${a.accessories.includes('acc_gold_watch') ? 'gold' : 'steel'}`],
    ring: a.accessories.includes('acc_rings') ? [`ring/${sex}/pinky`] : [],
  };
  return handAtlas.order.flatMap((k) => by[k] ?? []).filter((k) => !!handAtlas.parts[k]);
}
