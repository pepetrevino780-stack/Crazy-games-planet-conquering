// Faces for people who have no drawn portrait (generated crew such as "Lucia Brody", a generated detective): built
// from the portrait parts atlas with a seed made from the name, so the same person always has the same face in the
// crew list, on their page and in visits.
import { entry } from '../assets';
import type { GeneratedTemplate } from '../content/types';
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

/** `look` pins gender and outfit for a generated speaker (npcs.json generated.*.look), e.g. the detective's suit. */
export function lookForName(name: string, look?: GeneratedTemplate['look']): Appearance {
  let st = fnv1a32(name) | 0;
  const rand = () => {
    const [v, n] = mulberry32Next(st);
    st = n;
    return v;
  };
  const O = portraitOptions;
  const r = (n: number) => Math.floor(rand() * n);
  const women = data.crew.namePools.women ?? [];
  const gender = look?.gender ?? (women.includes(firstName(name)) ? 'woman' : 'man');
  const outfits = CREW_OUTFITS.filter((o) => data.lifestyle.appearance.outfitParts[o]);
  const outfit = outfits[r(outfits.length)] ?? 'outfit_street';
  return {
    gender,
    skin: 1 + r(6),
    face: r(O.faces[gender].length),
    hair: r(O.hairStyles[gender].length),
    hairColor: r(O.hairColors.length),
    outfit: look?.outfit ?? outfit,
    facial: gender === 'man' && rand() < 0.55 ? FACIAL[r(FACIAL.length)] : null,
    eyewear: rand() < 0.2 ? O.eyewear[r(O.eyewear.length)] : null,
    earrings: gender === 'woman' && rand() < 0.6 ? O.earrings[r(O.earrings.length)] : null,
    accessories: [],
    tattoos: [],
    scars: [],
  };
}

/** A drawn portrait when the key exists, otherwise the generated face for this person's name. A generated speaker
 *  whose template has a `look` (the detective) always gets the built face, seeded by the name its visit drew. */
export function NpcFace({
  npc,
  fallback,
  generated,
}: {
  npc?: NpcState | null;
  fallback: string;
  generated?: { name: string; look: NonNullable<GeneratedTemplate['look']> };
}) {
  if (generated) return <PlayerPortrait appearance={lookForName(generated.name, generated.look)} />;
  const key = npc?.portrait ?? fallback;
  if (entry(key)) return <PixelImage k={key} w={64} h={64} fill="#16352a" />;
  if (npc?.name) return <PlayerPortrait appearance={lookForName(npc.name)} />;
  return <PixelImage k="portrait_civilian_generic" w={64} h={64} fill="#16352a" />;
}
