// mulberry32 (SPEC §3.4). The generator state lives in GameState.rngState so a save
// replays exactly: every random roll in the sim goes through these helpers.

export interface RngHolder {
  rngState: number;
}

export function mulberry32Next(a: number): [value: number, next: number] {
  const next = (a + 0x6d2b79f5) | 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}

export function rand(s: RngHolder): number {
  const [v, n] = mulberry32Next(s.rngState);
  s.rngState = n;
  return v;
}

export function randRange(s: RngHolder, min: number, max: number): number {
  return min + rand(s) * (max - min);
}

/** Inclusive on both ends. */
export function randInt(s: RngHolder, min: number, max: number): number {
  return min + Math.floor(rand(s) * (max - min + 1));
}

export function pick<T>(s: RngHolder, arr: readonly T[]): T {
  return arr[Math.floor(rand(s) * arr.length)];
}

export function pickN<T>(s: RngHolder, arr: readonly T[], n: number): T[] {
  const pool = [...arr];
  const out: T[] = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rand(s) * pool.length), 1)[0]);
  return out;
}

export function weightedPick<T>(s: RngHolder, items: readonly { item: T; weight: number }[]): T | null {
  const total = items.reduce((a, b) => a + Math.max(0, b.weight), 0);
  if (total <= 0) return null;
  let r = rand(s) * total;
  for (const it of items) {
    r -= Math.max(0, it.weight);
    if (r < 0) return it.item;
  }
  return items[items.length - 1].item;
}
