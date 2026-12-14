// The look editor (SPEC §12, §13): man/woman, face, skin, hair, color, outfit, extras, Randomize.
// Used by the character creator and by the HQ wardrobe (which only offers unlocked outfits/accessories).
import { t } from '../i18n';
import type { Appearance } from '../sim/state';
import { data } from '../store';
import { Btn } from './components';
import { PlayerPortrait, portraitOptions } from './gfx';

const FACIAL = ['none', 'stubble', 'chevron', 'pencil', 'horseshoe', 'goatee', 'full'];

function cycle<T>(list: readonly T[], cur: T, dir: number): T {
  const i = Math.max(0, list.indexOf(cur));
  return list[(i + dir + list.length) % list.length];
}

function Stepper({ label, value, onStep }: { label: string; value: string; onStep: (dir: number) => void }) {
  return (
    <div class="stepper">
      <span>{label}</span>
      <Btn class="navy" onClick={() => onStep(-1)} tip={t('tip.look_prev', { part: label })}>
        ◀
      </Btn>
      <span class="val">{value}</span>
      <Btn class="navy" onClick={() => onStep(1)} tip={t('tip.look_next', { part: label })}>
        ▶
      </Btn>
    </div>
  );
}

export function randomLook(rand: () => number, outfits: string[]): Appearance {
  const O = portraitOptions;
  const r = (n: number) => Math.floor(rand() * n);
  const gender = rand() < 0.5 ? 'man' : 'woman';
  return {
    gender,
    skin: 1 + r(6),
    face: r(O.faces[gender].length),
    hair: r(O.hairStyles[gender].length),
    hairColor: r(5), // gray is rare at 25
    outfit: outfits[r(outfits.length)],
    facial: gender === 'man' && rand() < 0.6 ? FACIAL[1 + r(FACIAL.length - 1)] : null,
    eyewear: rand() < 0.3 ? O.eyewear[r(O.eyewear.length)] : null,
    earrings: gender === 'woman' && rand() < 0.6 ? O.earrings[r(O.earrings.length)] : null,
    accessories: [],
    tattoos: [],
    scars: [],
  };
}

export function LookEditor({
  value,
  onChange,
  outfits,
  accessories,
}: {
  value: Appearance;
  onChange: (a: Appearance) => void;
  outfits: string[];
  accessories?: { id: string; on: boolean }[];
}) {
  const O = portraitOptions;
  const a = value;
  const set = (p: Partial<Appearance>) => onChange({ ...a, ...p });
  const sex = a.gender;
  const opt = (k: string) => t(`look.opt.${k}`);
  const nullable = (list: string[], cur: string | null, dir: number) => {
    const all = ['none', ...list];
    const next = cycle(all, cur ?? 'none', dir);
    return next === 'none' ? null : next;
  };
  return (
    <div class="creator">
      <div style={{ width: 'min(256px, 60vw)', aspectRatio: '1', border: '4px solid #0b0b0b' }}>
        <PlayerPortrait appearance={a} />
      </div>
      <div class="col" style={{ gap: '4px', width: '100%' }}>
        <Stepper
          label={t('look.sex')}
          value={t(`look.${sex}`)}
          onStep={() => set({ gender: sex === 'man' ? 'woman' : 'man', facial: null, earrings: null })}
        />
        <Stepper
          label={t('look.face')}
          value={opt(O.faces[sex][a.face % 4])}
          onStep={(d) => set({ face: (a.face + d + 4) % 4 })}
        />
        <Stepper
          label={t('look.skin')}
          value={t('look.skin_n', { n: a.skin })}
          onStep={(d) => set({ skin: ((a.skin - 1 + d + 6) % 6) + 1 })}
        />
        <Stepper
          label={t('look.hair')}
          value={opt(O.hairStyles[sex][a.hair % 6])}
          onStep={(d) => set({ hair: (a.hair + d + 6) % 6 })}
        />
        <Stepper
          label={t('look.color')}
          value={opt(O.hairColors[a.hairColor % 6])}
          onStep={(d) => set({ hairColor: (a.hairColor + d + 6) % 6 })}
        />
        <Stepper
          label={t('look.outfit')}
          value={opt(data.lifestyle.appearance.outfitParts[a.outfit] ?? 'street')}
          onStep={(d) => set({ outfit: cycle(outfits, a.outfit, d) })}
        />
        {sex === 'man' && (
          <Stepper
            label={t('look.facial')}
            value={opt(a.facial ?? 'none')}
            onStep={(d) => set({ facial: nullable(FACIAL.slice(1), a.facial, d) })}
          />
        )}
        <Stepper
          label={t('look.eyewear')}
          value={opt(a.eyewear ?? 'none')}
          onStep={(d) => set({ eyewear: nullable(O.eyewear, a.eyewear, d) })}
        />
        {sex === 'woman' && (
          <Stepper
            label={t('look.earrings')}
            value={opt(a.earrings ?? 'none')}
            onStep={(d) => set({ earrings: nullable(O.earrings, a.earrings, d) })}
          />
        )}
        {accessories?.map((acc) => (
          <Stepper
            label={t(`look.${acc.id}`)}
            value={acc.on ? t('ui.on') : t('ui.off')}
            onStep={() =>
              set({
                accessories: acc.on ? a.accessories.filter((x) => x !== acc.id) : [...a.accessories, acc.id],
              })
            }
          />
        ))}
        <Btn
          class="gold"
          tip={t('tip.randomize')}
          onClick={() =>
            onChange({
              ...randomLook(Math.random, outfits),
              accessories: a.accessories,
              tattoos: a.tattoos,
              scars: a.scars,
            })
          }
        >
          🎲 {t('look.randomize')}
        </Btn>
      </div>
    </div>
  );
}
