import type { Effect } from '../../content/types';

export interface PreviewArrow {
  key: string; // icon key: cash, respect, fear, greed, anxiety, cops, vice, da, feds, soldiers, rival:<id>, npc:<id>
  up: boolean;
  tone: 'good' | 'bad' | 'neutral';
}

// Which direction is good for the player. Greed is double-edged, so it stays neutral.
const UP_GOOD: Record<string, boolean | null> = {
  cash: true,
  respect: true,
  fear: true,
  soldiers: true,
  anxiety: false,
  greed: null,
  cops: false,
  vice: false,
  da: false,
  feds: false,
};
const RIVAL_UP_GOOD: Record<string, boolean | null> = {
  patience: true,
  debt: false,
  evidence: true,
  grudge: false,
};

function push(out: PreviewArrow[], key: string, delta: number, upGood: boolean | null): void {
  if (!delta || out.some((a) => a.key === key)) return;
  const up = delta > 0;
  out.push({ key, up, tone: upGood === null ? 'neutral' : up === upGood ? 'good' : 'bad' });
}

/** Direction-only effect preview for an option (§8.3, the Reigns lesson): never the size. */
export function previewEffects(effects: readonly Effect[], out: PreviewArrow[] = []): PreviewArrow[] {
  for (const e of effects) {
    const o = e as Record<string, unknown>;
    if (o.hidden) continue;
    if ('chance' in o && 'then' in o) {
      previewEffects(o.then as Effect[], out);
      continue;
    }
    if ('add' in o && typeof o.add === 'object') {
      for (const [k, v] of Object.entries(o.add as Record<string, number>)) {
        const key = k.startsWith('suspicion.') ? k.slice(10) : k;
        push(out, key, v, UP_GOOD[key] ?? null);
      }
    } else if ('addPct' in o) {
      for (const [k, v] of Object.entries(o.addPct as Record<string, number>))
        push(out, k, v, UP_GOOD[k] ?? null);
    } else if ('rival' in o && typeof o.add === 'number' && o.stat) {
      push(out, `rival:${o.rival}`, o.add, RIVAL_UP_GOOD[o.stat as string] ?? null);
    } else if ('npc' in o && typeof o.loyalty === 'number') {
      push(out, `npc:${o.npc}`, o.loyalty, true);
    } else if ('bribe' in o) {
      push(out, (o.bribe as { agency: string }).agency, -1, false);
    } else if ('boost' in o) {
      const b = o.boost as { mult: number };
      push(out, 'income', b.mult - 1, true);
    } else if ('war' in o) {
      push(out, 'war', 1, null);
    }
  }
  return out;
}
