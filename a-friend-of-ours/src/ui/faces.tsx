// Faces for people who have no drawn portrait (generated crew such as "Lucia Brody"): built from the portrait parts
// atlas with a seed made from the name, so the same person always has the same face in the crew list, on their
// page and in visits.
import { entry } from '../assets';
import type { Appearance, NpcState } from '../sim/state';
import { mulberry32Next } from '../sim/rng';
import { data } from '../store';
import { fnv1a32 } from './strips/placement';
import { PixelImage, PlayerPortrait, portraitOptions } from './gfx';

const FACIAL = ['stubble', 'chevron', 'pencil', 'horseshoe', 'goatee', 'full'];
const CREW_OUTFITS = ['outfit_street', 'outfit_street', 'outfit_work', 'outfit_work', 'outfit_sunday'];

/** "Lucia "the Clock" Brody" → "Lucia". */
function firstName(name: string): string {
  return name.split(' ')[0] ?? name;
}

export function lookForName(name: string): Appearance {
  let st = fnv1a32(name) | 0;
  const rand = () => {
    const [v, n] = mulberry32Next(st);
    st = n;
    return v;
  };
  const O = portraitOptions;
  const r = (n: number) => Math.floor(rand() * n);
  const women = data.crew.namePools.women ?? [];
  const gender = women.includes(firstName(name)) ? 'woman' : 'man';
  const outfits = CREW_OUTFITS.filter((o) => data.lifestyle.appearance.outfitParts[o]);
  return {
    gender,
    skin: 1 + r(6),
    face: r(O.faces[gender].length),
    hair: r(O.hairStyles[gender].length),
    hairColor: r(O.hairColors.length),
    outfit: outfits[r(outfits.length)] ?? 'outfit_street',
    facial: gender === 'man' && rand() < 0.55 ? FACIAL[r(FACIAL.length)] : null,
    eyewear: rand() < 0.2 ? O.eyewear[r(O.eyewear.length)] : null,
    earrings: gender === 'woman' && rand() < 0.6 ? O.earrings[r(O.earrings.length)] : null,
    accessories: [],
    tattoos: [],
    scars: [],
  };
}

/** A drawn portrait when the key exists, otherwise the generated face for this person's name. */
export function NpcFace({ npc, fallback }: { npc?: NpcState | null; fallback: string }) {
  const key = npc?.portrait ?? fallback;
  if (entry(key)) return <PixelImage k={key} w={64} h={64} fill="#16352a" />;
  if (npc?.name) return <PlayerPortrait appearance={lookForName(npc.name)} />;
  return <PixelImage k="portrait_civilian_generic" w={64} h={64} fill="#16352a" />;
}
