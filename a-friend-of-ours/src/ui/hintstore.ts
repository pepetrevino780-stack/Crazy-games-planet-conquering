// Which hints a player has seen (UI preferences, not game state). Up to 0.4.0 the spotlight hints (an object of
// ids) and the first-time hints (a list of kinds) shared one storage key, so each wiped the other's record and
// seen hints came back next session. The first-time hints now have their own key; these parsers read either
// shape and carry over a first-time list left under the old key.

export const DONE_KEY = 'afoo.hints';
export const FIRST_KEY = 'afoo.firstHints';

function parse(raw: string | null): unknown {
  if (raw == null) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

/** The spotlight hints that are done: `{ id: true }`. A list here was the other module's record: ignore it. */
export function parseDone(raw: string | null): Record<string, true> {
  const v = parse(raw);
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Record<string, true> = {};
  for (const [k, on] of Object.entries(v)) if (on === true) out[k] = true;
  return out;
}

/** The first-time hints already shown, from their own key or, before 0.4.1, from a list under the old one. */
export function parseSeen(raw: string | null, legacy: string | null): Set<string> {
  const v = parse(raw) ?? parse(legacy);
  return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
}
