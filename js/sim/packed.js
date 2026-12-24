// Packed worlds: every scrap of land belongs to someone. Dozens of nations of
// very different strength fill the planet edge to edge; you carve your empire
// out of them. Attacks press along the whole shared border, and a beaten
// nation surrenders all its land to whoever beat it.
import { isLand, T } from '../world/themes.js';
import { fbm } from '../world/noise.js';
import { PLAYER, world, setOwner, maxTroops, areaScale, mapScale, borderMap, rt, TileHeap, isCapitalSite, notice, siteOwner } from './core.js';

export const SURRENDER_SHARE = 0.6;    // capital taken with less land than this: surrender
export const CRUMBLE_SHARE = 0.14;     // with this little land left, a nation gives up anyway

// Five strengths, shown as 1 to 5 skulls. size: share of land; troops: how full
// the army is; cap: troop cap (and growth) multiplier.
export const TIERS = [null,
  { size: 0.55, fill: 0.28, cap: 0.6 },
  { size: 0.8, fill: 0.36, cap: 0.75 },
  { size: 1.15, fill: 0.45, cap: 0.95 },
  { size: 1.7, fill: 0.55, cap: 1.15 },
  { size: 2.5, fill: 0.65, cap: 1.35 },
];
const TIER_MIX = [1, 2, 1, 3, 2, 1, 4, 2, 3, 1, 2, 5, 1, 3, 2, 1, 4, 2, 1, 3];

// How many nations fit: about one per 430 base tiles of land.
export const packedCount = state => Math.max(24, Math.min(state.map ? 110 : 70, Math.round(world(state).landCount / areaScale(state) / 430)));
export const tierFor = k => TIER_MIX[k % TIER_MIX.length];

// Hues that never read as you (cyan) or the main enemy.
const COLORS = ['#f08a3c', '#9b5de5', '#7fc42f', '#ef5da8', '#2fae8e', '#e6c229', '#5a78f0', '#b8674a', '#c79bff', '#4f9d4a', '#e8a98a', '#8a93b8', '#c23fa0', '#b5b84a', '#6f4fb0', '#d9774a'];
const rgb = h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16));
const apart = (a, b) => { const A = rgb(a), B = rgb(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };

/** Grow every civilization at once until no land is left. Called on landing. */
export function packWorld(state) {
  const w = world(state), { owner, w: W } = state, N = owner.length;
  const me = state.sites.find(s => s.id === 'player-capital');
  // The weakest neighbours land next to you: the first wars are winnable.
  if (me) {
    const near = state.sites.filter(s => s.faction && state.factions[s.faction].kind === 'nation')
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y));
    near.slice(0, 6).forEach((s, k) => { const f = state.factions[s.faction]; f.tier = Math.min(f.tier, [1, 1, 2, 2, 3, 3][k]); });
  }
  const weight = f => (f.id === PLAYER ? 1.15 : f.kind === 'enemy' ? 2.2 : TIERS[f.tier].size);
  const heap = new TileHeap(), done = new Uint8Array(N);
  const lin = mapScale(state), inv = state.factions.map(f => (f ? 1 / Math.sqrt(weight(f)) : 1));
  // Heap entries carry the claimant with the tile, so the cheapest claim wins.
  for (let i = 0; i < N; i++) {
    const o = owner[i];
    if (!o) continue;
    const x = i % W;
    if ((x > 0 && owner[i - 1] !== o) || (x < W - 1 && owner[i + 1] !== o) || (i >= W && owner[i - W] !== o) || (i + W < N && owner[i + W] !== o)) heap.push(0, o * N + i);
    else done[i] = 1;
  }
  while (heap.size) {
    const key = heap.k[0], v = heap.pop(), i = v % N, o = (v - i) / N;
    if (done[i]) continue;
    done[i] = 1;
    if (!owner[i] && isLand(w.terrain[i])) setOwner(state, i, o);
    const x = i % W;
    for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
      if (j < 0 || j >= N || done[j] || owner[j]) continue;
      const t = w.terrain[j], jx = j % W, jy = (j - jx) / W;
      // Borders follow the land: slow over mountains and rivers, ragged elsewhere.
      const ground = !isLand(t) ? 2.2 : t === T.MOUNTAIN || t === T.VOLCANO || t === T.RIVER ? 2.6 : 1;
      heap.push(key + ground * (0.35 + 1.3 * fbm(jx * 0.27 / lin, jy * 0.27 / lin, (state.seed | 0) + 57, 2)) * inv[o], o * N + j);
    }
  }
  // Starting armies by strength.
  for (const f of state.factions) {
    if (!f || f.kind !== 'nation') continue;
    const t = TIERS[f.tier];
    f.maxMult = t.cap; f.growth = 0.75 + 0.25 * t.cap;
    f.troops = maxTroops(state, f) * t.fill;
    f.home = f.tiles;
    // Dozens of small commanders: each decides less often.
    if (f.profile) f.profile.interval *= 7;
    if (state.ai[f.id]) state.ai[f.id].next = state.time + 10 + ((f.id * 0.618) % 1) * 40;
  }
  for (const f of state.factions) if (f?.kind === 'enemy') { f.def = (f.def || 1) * 1.4; f.troops = Math.max(f.troops, maxTroops(state, f) * 0.4); }
  paintNations(state);
  rt(state).allDirty = true;
}

// No two neighbours share a similar colour.
function paintNations(state) {
  const near = borderMap(state), used = new Map([[PLAYER, state.factions[PLAYER].color]]);
  for (const f of state.factions) if (f && f.kind === 'enemy') used.set(f.id, f.color);
  const list = state.factions.filter(f => f && f.kind === 'nation').sort((a, b) => b.tiles - a.tiles);
  for (const f of list) {
    const around = [...(near.get(f.id)?.keys() || [])].map(o => used.get(o)).filter(Boolean);
    let best = COLORS[0], bs = -1;
    COLORS.forEach((c, k) => {
      const s = Math.min(200, ...around.map(a => apart(a, c))) + ((f.id * 7 + k * 5) % COLORS.length) * 2;
      if (s > bs) { bs = s; best = c; }
    });
    f.color = best; used.set(f.id, best);
  }
}

// Hand every tile (and building) of `fid` to `by`.
function annex(state, fid, by) {
  let n = 0;
  for (let i = 0; i < state.owner.length; i++) if (state.owner[i] === fid) { setOwner(state, i, by); n++; }
  return n;
}

/**
 * A nation's capital just fell, or it has almost no land left.
 * Returns true when it surrendered (the caller then retires it).
 */
export function resolveNation(state, f, by, pickSeat) {
  const cap = state.sites.find(s => s.faction === f.id && isCapitalSite(s));
  const share = f.tiles / Math.max(1, f.home || 1);
  const fell = cap && siteOwner(state, cap) !== f.id;
  if (!by || !state.factions[by]?.alive) return false;
  if ((fell && share <= SURRENDER_SHARE) || share <= CRUMBLE_SHARE) {
    const x = cap ? cap.x : 0, y = cap ? cap.y : 0, spare = f.troops * 0.15;
    const tiles = annex(state, f.id, by);
    // A few of its soldiers change sides.
    state.factions[by].troops += spare;
    state.factions[by].minerals += f.minerals * 0.5;
    notice(state, 'surrender', { faction: f.id, by, tiles, x, y, spare: Math.round(spare) });
    return true;
  }
  if (fell) {
    // Still strong: it loses a third of its army and moves its capital inland.
    f.troops *= 2 / 3;
    const seat = pickSeat(state, f.id);
    if (seat) { notice(state, 'capitalMoved', { faction: f.id, by, x: cap.x, y: cap.y }); cap.x = seat.x; cap.y = seat.y; rt(state).ownerVersion++; }
  }
  return false;
}
