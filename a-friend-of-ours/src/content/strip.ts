// Build-time twin of buildGameData's profile filter (load.ts). The loader already hides mature-only content from
// a portal game; this drops it from the data files before bundling, so a portal build does not even carry its
// text (CLAUDE.md: never ship mature content in a portal build). Used by vite.config.ts; never in the bundle.

type Json = unknown;

const isObj = (v: Json): v is Record<string, Json> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** True for an entry whose `profiles` list leaves out the build's profile (no list: every edition). */
export function excluded(v: Json, profile: string): boolean {
  return isObj(v) && Array.isArray(v.profiles) && !v.profiles.includes(profile);
}

/** Drops every array entry excluded from `profile`, at any depth; adds the ids it drops to `dropped`. */
export function stripProfile(value: Json, profile: string, dropped: Set<string> = new Set()): Json {
  if (Array.isArray(value)) {
    const kept: Json[] = [];
    for (const v of value) {
      if (excluded(v, profile)) {
        if (isObj(v) && typeof v.id === 'string') dropped.add(v.id);
        continue;
      }
      kept.push(stripProfile(v, profile, dropped));
    }
    return kept;
  }
  if (isObj(value)) {
    const out: Record<string, Json> = {};
    for (const [k, v] of Object.entries(value)) out[k] = stripProfile(v, profile, dropped);
    return out;
  }
  return value;
}

/** UI strings that only describe dropped rackets or activities (`biz.<id>.*`, `act.<id>.*`). */
export function stripStrings(table: Record<string, string>, dropped: Set<string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(table)) {
    const [head, id] = k.split('.');
    if ((head === 'biz' || head === 'act') && id !== undefined && dropped.has(id)) continue;
    out[k] = v;
  }
  return out;
}

/** The icon key of a dropped racket or activity (`biz_<id>`, `act_<id>`): never drawn in this edition. */
export function droppedIcon(key: string, dropped: Set<string>): boolean {
  const m = /^(?:biz|act)_(.+)$/.exec(key);
  return !!m && m[1] !== undefined && dropped.has(m[1]);
}

/** The art manifest without the icons of dropped rackets and activities. */
export function stripManifest(manifest: Json, dropped: Set<string>): Json {
  if (!isObj(manifest) || !Array.isArray(manifest.assets)) return manifest;
  const assets = manifest.assets.filter(
    (a) => !(isObj(a) && a.kind === 'icons' && typeof a.key === 'string' && droppedIcon(a.key, dropped)),
  );
  return { ...manifest, assets };
}
