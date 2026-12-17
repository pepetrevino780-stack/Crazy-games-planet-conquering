import type { GameState } from './state';
import { SAVE_VERSION } from './state';

export const SAVE_KEY = 'afoo.save';
export const BACKUP_KEY = 'afoo.save.bak';
export const CORRUPT_KEY = 'afoo.save.corrupt';

type Json = Record<string, unknown>;

/** Card ids renamed in 1 → 2 (0.4.3 story review). Old saves keep their history and cooldowns. */
export const CARD_RENAMES_V2: Readonly<Record<string, string>> = {
  ch1_street_lookout_kid: 'ch1_street_lookout',
};

/** Rewrites every string value and object key found in `renames`, at any depth. */
function renameIds(v: unknown, renames: Readonly<Record<string, string>>): unknown {
  if (typeof v === 'string') return renames[v] ?? v;
  if (Array.isArray(v)) return v.map((x) => renameIds(x, renames));
  if (typeof v === 'object' && v !== null) {
    const out: Json = {};
    for (const [k, x] of Object.entries(v)) out[renames[k] ?? k] = renameIds(x, renames);
    return out;
  }
  return v;
}

/** migrations[v] turns a version-v save into version v+1 (§18). */
export const migrations: Record<number, (old: Json) => Json> = {
  // 0 → 1: pre-release saves had no offers.awayEarned.
  0: (old) => {
    const offers = (old.offers as Json | undefined) ?? {};
    return {
      ...old,
      version: 1,
      offers: { hotStreakReadyAtMs: 0, favorsDay: 1, favorsUsed: 0, ...offers, awayEarned: 0 },
    };
  },
  // 1 → 2: card ids renamed (seen, cooldowns, history, queue, the open visit, memories).
  1: (old) => ({ ...(renameIds(old, CARD_RENAMES_V2) as Json), version: 2 }),
};

export function serialize(s: GameState): string {
  return JSON.stringify(s);
}

export class SaveError extends Error {}

function isObj(v: unknown): v is Json {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Parses, migrates and sanity-checks a save. Throws SaveError when it can't be trusted. */
export function deserialize(raw: string): GameState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new SaveError('not json');
  }
  if (!isObj(parsed)) throw new SaveError('not an object');
  let obj: Json = parsed;
  let v = typeof obj.version === 'number' ? obj.version : 0;
  if (v > SAVE_VERSION) throw new SaveError(`save from a newer version (${v})`);
  while (v < SAVE_VERSION) {
    const m = migrations[v];
    if (!m) throw new SaveError(`no migration from ${v}`);
    obj = m(obj);
    v += 1;
  }
  const required = [
    'player',
    'clock',
    'meters',
    'suspicion',
    'businesses',
    'blocks',
    'visits',
    'chapter',
    'npcs',
    'rivals',
  ];
  for (const k of required) if (!isObj(obj[k])) throw new SaveError(`missing ${k}`);
  if (typeof obj.cash !== 'number' || !Number.isFinite(obj.cash)) throw new SaveError('bad cash');
  if (typeof obj.rngState !== 'number') throw new SaveError('bad rng');
  return obj as unknown as GameState;
}

/** Export string for Settings → Save (base64 of UTF-8 JSON). */
export function exportSave(s: GameState): string {
  const bytes = new TextEncoder().encode(serialize(s));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

export function importSave(b64: string): GameState {
  let json: string;
  try {
    const bin = atob(b64.trim());
    json = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    throw new SaveError('not base64');
  }
  return deserialize(json);
}
