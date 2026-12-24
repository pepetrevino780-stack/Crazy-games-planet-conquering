// Battle setup, simulation loop, player commands, victory and saving.
import { MAP_SIZE } from '../world/continents.js';
import { isLand, T, TERRAIN } from '../world/themes.js';
import { placePoints } from '../world/generate.js';
import { rng } from '../world/noise.js';
import { AI_PROFILES, SITE_TYPES, BUILDINGS, RESEARCH, nationName, NATION_COLORS, MAX_LEVEL } from '../campaign.js';
import { DIFFICULTIES, ABILITIES, SPECIES_IDS } from '../progression.js';
import {
  TICK, PLAYER, world, config, setOwner, launchAttack, notice, siteOwner, isShielded, isPowered,
  maxTroops, regen, income, tileCost, tileLocked, neighbors4, TileHeap, eventPhase, sitesOf, countSites, buildCost,
  alive, borders, upgradeCost, mapScale, areaScale, attackFronts, rt, isConnected, connectedLand,
  EXILE, capitalOf, isCapitalSite, inLandingReserve,
} from './core.js';
import { isAllied, relation, onPlayerAttack, driftTrust } from './diplomacy.js';
import { planRoute } from './path.js';
import { think } from './ai.js';
import { advanceShips, buildShip, orderFleet } from './ships.js';
import { advanceStrikes, launchStrike } from './strikes.js';
import { packWorld, packedCount, tierFor, resolveNation } from './packed.js';

export const STATE_VERSION = 4;
export { TICK, PLAYER };

function rand(state) {
  let t = (state.rng = (state.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function makeFaction(id, props) {
  return {
    id, alive: true, troops: 0, minerals: 0, energy: 0, exotic: 0, tiles: 0, sx: 0, sy: 0,
    growth: 1, atk: 1, def: 1, speed: 1, income: 1, maxMult: 1, research: [], attackedBy: {},
    profile: null, ...props,
  };
}

// Claim the `radius`-equivalent area of unclaimed land nearest to a point.
// Counting tiles (not a fixed radius) keeps starts fair on narrow coasts.
function claimBlob(state, x0, y0, radius, owner) {
  const terrain = world(state).terrain;
  // An organic outline, not a stamped circle: the reach wobbles with the angle.
  const ph = ((state.seed | 0) * 0.37 + owner * 2.17 + x0 * 0.013) % (Math.PI * 2);
  const wobble = a => 1 / (1 + 0.22 * Math.sin(3 * a + ph) + 0.12 * Math.sin(5 * a + ph * 1.7));
  const target = Math.round(Math.PI * radius * radius * 0.92);
  const start = y0 * state.w + x0;
  const seen = new Set([start]);
  const heap = new TileHeap();
  heap.push(0, start);
  let n = 0;
  while (heap.size && n < target) {
    const i = heap.pop();
    const x = i % state.w, y = (i - x) / state.w;
    if (Math.hypot(x - x0, y - y0) > radius * 2.2) continue;
    if (!isLand(terrain[i]) || (state.owner[i] && state.owner[i] !== owner)) continue;
    if (state.owner[i] !== owner) setOwner(state, i, owner);
    n++;
    for (const j of neighbors4(state, i)) {
      if (seen.has(j)) continue;
      seen.add(j);
      const jx = j % state.w, jy = (j - jx) / state.w;
      heap.push(Math.hypot(jx - x0, jy - y0) * wobble(Math.atan2(jy - y0, jx - x0)), j);
    }
  }
}

// Nearest good land tile to (x, y) on the given component.
// West and east ends of the main continent.
function mainSpan(state) {
  const w = world(state);
  const main = w.compSize.indexOf(Math.max(...w.compSize));
  let min = state.w, max = 0;
  for (let i = 0; i < w.comp.length; i++) if (w.comp[i] === main) { const x = i % state.w; if (x < min) min = x; if (x > max) max = x; }
  return { min, max };
}

function nearestLand(state, x, y, comp) {
  const w = world(state);
  for (let r = 0; r < 120; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const xx = Math.round(x + dx), yy = Math.round(y + dy);
      if (xx < 2 || yy < 2 || xx >= state.w - 2 || yy >= state.h - 2) continue;
      const i = yy * state.w + xx;
      const t = w.terrain[i];
      if ((t === T.PLAINS || t === T.WILD || t === T.HIGHLAND || t === T.RUINS) && (comp === undefined || w.comp[i] === comp)) return { x: xx, y: yy };
    }
  }
  return null;
}

/**
 * Create a battle. cfg: a planet config (campaign.js). loadout: player
 * modifiers from progression.playerLoadout(). opts: { difficulty, assist,
 * seed (rng seed), playerProfile, spawnTime }.
 */
export function createBattle(configId, loadout, opts = {}) {
  const base = configId === 'skirmish' ? null : configId;
  const state = {
    v: STATE_VERSION,
    configId: base ? configId : 'skirmish',
    theme: null, seed: 0, w: 0, h: 0,
  };
  // Packed: nations fill the whole planet on landing (packed.js). The game
  // always plays this way, except in the calm tutorial lessons.
  if (opts.packed && configId !== 'tutorial') state.packed = true;
  if (configId === 'tutorial') state.lesson = opts.lesson || 1;
  const cfgSeed = opts.worldSeed;
  // Resolve the config (skirmish worlds are defined by theme + seed).
  if (!base) { state.theme = opts.theme || 'noctyra'; state.seed = cfgSeed ?? 1; state.mode = opts.mode || 'classic'; }
  const cfg0 = base ? config(state) : null;
  if (cfg0) { state.theme = cfg0.theme; state.seed = cfgSeed ?? cfg0.seed; }
  const cfg = config(state);
  // map: the planet's own hand-drawn continents (world/continents.js), not a random world.
  if (opts.map && configId !== 'tutorial') state.map = 1;
  [state.w, state.h] = state.map ? MAP_SIZE : cfg.size;

  const diff = DIFFICULTIES[opts.difficulty || 'commander'];
  const assist = opts.assist || 0;
  const R = rng((opts.seed ?? 12345) ^ state.seed);

  Object.assign(state, {
    time: 0, rng: (opts.seed ?? 12345) | 0, status: 'spawn', spawnLeft: opts.spawnTime ?? 10,
    difficulty: opts.difficulty || 'commander', assist,
    owner: new Uint8Array(state.w * state.h),
    factions: [null], sites: [], buildings: [], attacks: [], dropships: [], ships: [], strikes: [], scorch: [], frozen: [], nextId: 1,
    cooldowns: { strike: 0, rally: 0, emp: 0 }, hold: cfg.victory.conds.map(() => 0),
    objectivesDone: [], flags: {}, notices: [], ai: {}, eventWasActive: false,
    tutorial: cfg.tutorial && opts.tutorial !== false ? 0 : -1,
    tutorialShort: opts.tutorial === 'short' && !!cfg.tutorialShort,
    stats: {
      attacks: 0, conquered: 0, spent: 0, failedAttacks: 0, repelled: 0, lost: 0, peakTiles: 0,
      stormLoss: 0, guardedTiles: 0, shieldBlocked: 0, cappedSeconds: 0, enemyFrontsPeak: 0, lostTo: null,
      battlesWon: 0, defeated: 0,
    },
    // Land per faction, sampled every 5 seconds, for the results chart.
    history: [], historyAt: 0,
  });
  const w = world(state);
  const main = w.compSize.indexOf(Math.max(...w.compSize));
  const lin = mapScale(state), k = areaScale(state);

  // Player faction (spawns later, during the spawn phase).
  state.factions.push(makeFaction(PLAYER, {
    name: loadout.name || 'You', color: loadout.color, kind: 'player', civ: loadout.civ,
    troops: (600 + 150 * loadout.reserves) * k, growth: loadout.growth, atk: loadout.atk, def: loadout.def,
    speed: loadout.speed, income: loadout.income, cooldown: loadout.cooldown, scouting: loadout.scouting,
    abilities: loadout.abilities, arsenal: [...(loadout.arsenal || [])], maxMult: loadout.maxMult || 1, species: loadout.civ, minerals: 150, energy: 30,
    profile: opts.playerProfile ? { ...AI_PROFILES[opts.playerProfile] } : null,
  }));

  // Main enemy civilization and its capital, far from the west coast.
  const e = cfg.enemy;
  const prof = AI_PROFILES[e.profile];
  const enemyProfile = {
    ...prof,
    interval: prof.interval * diff.aiInterval * (1 + 0.12 * assist),
    attackAt: Math.min(0.9, prof.attackAt + diff.aiMargin * 0.5 + 0.04 * assist),
  };
  const enemyId = state.factions.length;
  state.factions.push(makeFaction(enemyId, {
    name: e.name, color: e.color, kind: 'enemy', troops: e.troops * k, minerals: 200, profile: enemyProfile, persona: e.profile,
  }));
  // The enemy capital sits in the east of the main continent, the player lands in the west.
  const span = mainSpan(state);
  // `enemy.east` (0..1) brings it closer, for short maps such as the tutorial.
  const east = e.east ?? 0.72, near = e.east !== undefined;
  const capPt = placePoints(w, 1, { rand: R, accept: (x, y, i) => w.comp[i] === main && x > span.min + (span.max - span.min) * east, score: x => (near ? -Math.abs(x - (span.min + (span.max - span.min) * (east + 0.08))) : x * 0.5) })[0]
    || nearestLand(state, span.max - (span.max - span.min) * 0.1, state.h / 2, main);
  const capType = e.capitalType || 'capital';
  const enemyCapital = { id: 'enemy-capital', type: capType, x: capPt.x, y: capPt.y, name: e.capitalName, faction: enemyId };
  if (e.shieldedBy) enemyCapital.shieldedBy = e.shieldedBy;
  state.sites.push(enemyCapital);
  claimBlob(state, capPt.x, capPt.y, e.radius * lin, enemyId);

  // Enemy infrastructure in rings around the capital, each with an outpost.
  for (const spec of e.sites || []) {
    for (let k = 0; k < spec.count; k++) {
      const ang = (k / spec.count) * Math.PI * 2 + R() * 0.8 + Math.PI * 0.6;
      const dist = (spec.ring[0] + R() * (spec.ring[1] - spec.ring[0])) * lin;
      const p = nearestLand(state, capPt.x + Math.cos(ang) * dist, capPt.y + Math.sin(ang) * dist * 0.8, main);
      if (!p || state.sites.some(s => Math.hypot(s.x - p.x, s.y - p.y) < 5)) continue;
      state.sites.push({ id: `${spec.type}${k + 1}`, type: spec.type, x: p.x, y: p.y, name: `${spec.name} ${'ABCDEFG'[k]}`, faction: enemyId });
      claimBlob(state, p.x, p.y, 3 * lin, enemyId);
    }
  }
  state.factions[enemyId].troops = Math.max(state.factions[enemyId].troops, 1);

  // Independent nations spread over the land.
  const avoid = [{ x: capPt.x, y: capPt.y, r: (e.radius + (state.packed ? 6 : 22)) * lin }];
  const natCount = state.packed ? packedCount(state) : cfg.nations.count, natRadius = state.packed ? 3 : cfg.nations.radius;
  const natPts = placePoints(w, natCount, { rand: R, minDist: (state.packed ? 9 : 22) * lin, avoid, accept: state.packed ? (x, y, i) => state.owner[i] === 0 : cfg.nations.mainOnly ? (x, y, i) => w.comp[i] === main : undefined });
  const names = new Set();
  const newName = () => {
    let n = nationName(state.theme, R);
    if (!state.packed) return n;
    for (let t = 0; t < 40; t++) { n = n.split(' ')[0]; if (!names.has(n)) break; n = nationName(state.theme, R); }
    names.add(n);
    return n;
  };
  natPts.forEach((p, k) => {
    const id = state.factions.length;
    // Nations get a mix of personalities, cycling through the planet's list.
    const persona = cfg.nations.profiles ? cfg.nations.profiles[k % cfg.nations.profiles.length] : cfg.nations.profile;
    state.factions.push(makeFaction(id, {
      name: newName(), tier: state.packed ? tierFor(k) : undefined, color: NATION_COLORS[k % NATION_COLORS.length], kind: 'nation',
      troops: cfg.nations.troops * k, minerals: 100, persona,
      profile: { ...AI_PROFILES[persona], interval: AI_PROFILES[persona].interval * (0.85 + R() * 0.3) },
    }));
    state.sites.push({ id: `nation${id}`, type: 'capital', x: p.x, y: p.y, name: state.factions[id].name, faction: id });
    claimBlob(state, p.x, p.y, natRadius * lin, id);
  });

  // Teams mode: alternate nations join the player's side or the Dominion's.
  if (cfg.teams) {
    state.teams = { [PLAYER]: 1, [enemyId]: 2 };
    let k = 0;
    for (const f of state.factions) {
      if (!f || f.kind !== 'nation') continue;
      state.teams[f.id] = k++ % 2 === 0 ? 1 : 2;
      if (state.teams[f.id] === 1) Object.assign(relation(state, f.id), { allied: true, locked: true, trust: 100 });
    }
  }

  // Contested resource and objective sites.
  for (const spec of cfg.sites || []) {
    const pts = placePoints(w, spec.count, {
      rand: R, minDist: 14 * lin, tries: 1500,
      avoid: state.sites.map(s => ({ x: s.x, y: s.y, r: 10 * lin })),
      accept: (x, y, i) => state.owner[i] === 0 && (spec.where !== 'middle' || (x > state.w * 0.3 && x < state.w * 0.68 && w.comp[i] === main)),
    });
    pts.forEach((p, k) => state.sites.push({ id: `${spec.type}${k + 1}`, type: spec.type, x: p.x, y: p.y, name: `${SITE_TYPES[spec.type].label} ${'ABCDEFG'[k]}` }));
  }

  // Everyone else gets a species too: it shows in their soldiers.
  for (const f of state.factions) if (f && f.id !== PLAYER) f.species = SPECIES_IDS[(f.id * 5 + (state.seed % 7)) % SPECIES_IDS.length];
  for (const f of state.factions) if (f && f.profile) state.ai[f.id] = { next: (f.kind === 'enemy' ? e.startDelay * lin : 2) + f.profile.interval * R(), lastTarget: null };
  if (state.factions[PLAYER].profile) state.ai[PLAYER] = { next: 0.5, lastTarget: null };
  if (opts.autoSpawn) autoSpawn(state);
  // Tutorial lessons hand out what each lesson needs.
  const setup = cfg.setup || {};
  const pf = state.factions[PLAYER];
  for (const k of ['minerals', 'energy', 'exotic']) if (setup[k]) pf[k] = setup[k];
  if (setup.troops) pf.troops += setup.troops;
  // A boosted world (the first one) starts with more troops and faster attacks.
  if (cfg.boost) { pf.troops *= cfg.boost.troops || 1; pf.speed = (pf.speed || 1) * (cfg.boost.speed || 1); }
  if (setup.abilities) pf.abilities = [...new Set([...pf.abilities, ...setup.abilities])];
  return state;
}

// ---------- Spawn phase ----------

export function canSpawnAt(state, x, y) {
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 3 || y < 3 || x >= state.w - 3 || y >= state.h - 3) return false;
  const w = world(state);
  const i = y * state.w + x;
  const main = w.compSize.indexOf(Math.max(...w.compSize));
  if (!isLand(w.terrain[i]) || w.terrain[i] === T.MOUNTAIN || w.terrain[i] === T.VOLCANO) return false;
  if (!config(state).skirmish && w.comp[i] !== main) return false;
  if (state.owner[i] && state.owner[i] !== PLAYER) return false;
  // Land well clear of every other civilization: nations by 24 base tiles, the main enemy by 45.
  return state.sites.every(s => s.faction === PLAYER || Math.hypot(s.x - x, s.y - y) >= (s.id === 'enemy-capital' ? 45 : state.packed ? 7 : s.faction ? 24 : 14) * mapScale(state));
}

export function spawnPlayer(state, x, y) {
  if (state.status !== 'spawn' || !canSpawnAt(state, x, y)) return false;
  // Re-picking during the spawn phase moves the landing site.
  for (let i = 0; i < state.owner.length; i++) if (state.owner[i] === PLAYER) setOwner(state, i, 0);
  state.sites = state.sites.filter(s => s.id !== 'player-capital');
  state.sites.push({ id: 'player-capital', type: 'capital', x, y, name: 'Landing Zone', faction: PLAYER });
  claimBlob(state, x, y, 7 * mapScale(state), PLAYER);
  return true;
}

export function autoSpawn(state) {
  if (!state.sites.some(s => s.id === 'player-capital')) {
    const w = world(state);
    const span = mainSpan(state), west = span.min + (span.max - span.min) * 0.12;
    const main = w.compSize.indexOf(Math.max(...w.compSize));
    const pts = placePoints(w, 1, { rand: rng(state.seed + 7), accept: (x, y, i) => w.comp[i] === main && x < span.min + (span.max - span.min) * 0.4 && canSpawnAt(state, x, y), score: x => -Math.abs(x - west) * 0.4 });
    const p = pts[0] || placePoints(w, 1, { rand: rng(state.seed + 8), accept: (x, y) => canSpawnAt(state, x, y) })[0];
    spawnPlayer(state, p.x, p.y);
  }
  state.status = 'playing';
  state.spawnLeft = 0;
  if (state.packed) packWorld(state);
  notice(state, 'start');
}

// ---------- Player commands ----------

export function playerAttack(state, tileIndex, ratio) {
  if (state.status !== 'playing') return { ok: false, reason: 'notStarted' };
  const target = state.owner[tileIndex];
  if (!isLand(world(state).terrain[tileIndex])) return { ok: false, reason: 'water' };
  if (target === PLAYER) return { ok: false, reason: 'own' };
  if (tileLocked(state, tileIndex)) { state.stats.shieldBlocked++; return { ok: false, reason: 'shielded' }; }
  if (target && isAllied(state, PLAYER, target)) return { ok: false, reason: 'allied' };
  const f = state.factions[PLAYER];
  // Troops never teleport: if the nearest land we hold there is cut off from
  // our capital (a beachhead), they sail there first, then attack.
  if (state.packed) {
    if (borders(state, PLAYER, target)) return attackNow(state, tileIndex, f.troops * ratio, ratio);
    // Nobody marches through a neighbour: far-off nations are reached by sea.
    if (!canDropship(state)) return { ok: false, reason: 'notBordering' };
    const res = launchExpedition(state, PLAYER, tileIndex, f.troops * ratio);
    if (res.ok) { res.expedition = true; state.flags.attacked = true; }
    return res;
  }
  const src = nearestOwn(state, PLAYER, tileIndex);
  if (src >= 0 && !isConnected(state, src) && state.sites.some(s => s.id === 'player-capital')) {
    const res = launchExpedition(state, PLAYER, src, f.troops * ratio, { focus: tileIndex });
    if (res.ok) res.reinforce = true;
    return res;
  }
  // Land we don't border, or on a continent where we hold nothing: march
  // there along the cheapest route, or sail.
  if (!borders(state, PLAYER, target) || src < 0 || world(state).comp[src] !== world(state).comp[tileIndex]) return playerRouteAttack(state, tileIndex, ratio);
  return attackNow(state, tileIndex, f.troops * ratio, ratio);
}

function attackNow(state, tileIndex, troops, ratio) {
  const target = state.owner[tileIndex];
  if (target === PLAYER || (target && isAllied(state, PLAYER, target)) || tileLocked(state, tileIndex)) return { ok: false, reason: 'invalid' };
  if (!borders(state, PLAYER, target)) return playerRouteAttack(state, tileIndex, ratio, troops);
  const res = launchAttack(state, PLAYER, target, troops, tileIndex);
  if (res.ok) {
    onPlayerAttack(state, target);
    if (target && state.factions[target].kind === 'nation') state.flags.attackedNation = true;
    // Aim now, so the HUD can show the push direction straight away.
    const a = state.attacks.find(x => x.attacker === PLAYER && x.target === target);
    if (a) { buildFrontier(state, a); res.aim = { x0: a.ox, y0: a.oy, x1: a.fx ?? a.ox, y1: a.fy ?? a.oy }; }
    state.stats.attacks++;
    state.flags.attacked = true;
    if (ratio >= 0.5) state.flags.ratioAttack = true;
  }
  return res;
}

// Attack land we don't border: the spearhead follows an A* route across the
// continent, taking a corridor as it goes, then pushes on around the click.
export function playerRouteAttack(state, tileIndex, ratio, amount = null) {
  const route = planRoute(state, PLAYER, tileIndex);
  if (!route) return { ok: false, reason: 'noPath' };
  const f = state.factions[PLAYER];
  // Another continent: send an expedition instead.
  if (route.kind === 'sea') {
    const res = launchExpedition(state, PLAYER, tileIndex, amount ?? f.troops * ratio);
    if (res.ok) res.expedition = true;
    return res;
  }
  const troops = Math.floor(amount ?? f.troops * ratio);
  if (troops < 1) return { ok: false, reason: 'noTroops' };
  if (state.attacks.filter(a => a.attacker === PLAYER).length >= attackFronts(state, f) + 2) return { ok: false, reason: 'fronts' };
  const target = state.owner[tileIndex];
  f.troops -= troops;
  const sx = route.start % state.w, sy = Math.floor(route.start / state.w);
  state.attacks.push({
    id: state.nextId++, attacker: PLAYER, target, troops, initial: troops, conquered: 0, focus: tileIndex,
    frontier: null, progress: 0, path: route.path, pathPos: 0, ox: sx, oy: sy,
  });
  if (target) { state.factions[target].attackedBy[PLAYER] = state.time; onPlayerAttack(state, target); }
  state.stats.attacks++;
  state.flags.attacked = true;
  state.flags.routeAttack = true;
  if (ratio >= 0.5) state.flags.ratioAttack = true;
  return { ok: true, sent: troops, route: route.path, aim: { x0: sx, y0: sy, x1: tileIndex % state.w, y1: Math.floor(tileIndex / state.w) } };
}

// Recall the player's attacks on one target: survivors come home minus 25%.
export function playerRetreat(state, target) {
  let n = 0;
  for (let k = state.attacks.length - 1; k >= 0; k--) {
    const a = state.attacks[k];
    if (a.attacker === PLAYER && a.target === target) { endAttack(state, a, k, 0.25); n++; }
  }
  return n ? { ok: true, count: n } : { ok: false, reason: 'noAttack' };
}

// ---------- Expeditions ----------
// Troops sent across the sea (or anywhere, with the expedition tool). They
// launch from the fastest coastal border tile; a Starport is optional but
// speeds them up 40% per level. Travel takes distance / speed: about
// 14 x mapScale tiles/s over land and 20 x mapScale over sea. If the target
// changes hands before they arrive, they turn back home.

export const DROPSHIP_COST = 100; // minerals per expedition
const LAND_SPEED = 14, SEA_SPEED = 20;

// Our land tiles next to water. Game logic always scans fresh; the HUD may
// use a copy cached for half a second.
export function coastalTiles(state, owner, cached = false) {
  const c = rt(state);
  c.coast = c.coast || {};
  const e = c.coast[owner];
  const bucket = Math.floor(state.time * 2);
  if (cached && e && e.time === bucket) return e.tiles;
  const { owner: own, w: W } = state, terrain = world(state).terrain, N = own.length;
  const tiles = [];
  for (let i = 0; i < N; i++) {
    if (own[i] !== owner) continue;
    const x = i % W;
    if ((x > 0 && !isLand(terrain[i - 1])) || (x < W - 1 && !isLand(terrain[i + 1])) || (i >= W && !isLand(terrain[i - W])) || (i + W < N && !isLand(terrain[i + W]))) tiles.push(i);
  }
  c.coast[owner] = { time: bucket, tiles };
  return tiles;
}

export function canDropship(state, owner = PLAYER) {
  return coastalTiles(state, owner, true).length > 0;
}

// Seconds to travel in a straight line, land and sea at their own speeds.
export function travelTime(state, x0, y0, x1, y1, bonus = 1) {
  const terrain = world(state).terrain, lin = mapScale(state);
  const dist = Math.hypot(x1 - x0, y1 - y0), steps = Math.max(1, Math.ceil(dist));
  let t = 0;
  for (let k = 0; k < steps; k++) {
    const f = (k + 0.5) / steps;
    const i = Math.round(y0 + (y1 - y0) * f) * state.w + Math.round(x0 + (x1 - x0) * f);
    t += (dist / steps) / ((isLand(terrain[i]) ? LAND_SPEED : SEA_SPEED) * lin * bonus);
  }
  return t;
}

// Where an expedition to tile `goal` would launch from, and how long it takes.
export function expeditionPlan(state, owner, goal) {
  const W = state.w, gx = goal % W, gy = Math.floor(goal / W);
  // Troops sail from home: only coast still connected to the capital counts
  // (unless the capital is gone, then any coast).
  const hasCap = state.sites.some(s => s.faction === owner && (s.type === 'capital' || s.type === 'citadel') && state.owner[s.y * W + s.x] === owner);
  const home = i => !hasCap || (owner === PLAYER ? isConnected(state, i) : !!connectedLand(state).mask[i]);
  const ports = state.buildings.filter(b => b.type === 'starport' && state.owner[b.y * W + b.x] === owner && home(b.y * W + b.x));
  const coast = coastalTiles(state, owner).filter(home);
  const cands = coast.map(i => ({ x: i % W, y: Math.floor(i / W), bonus: 1 }))
    .sort((a, b) => Math.hypot(a.x - gx, a.y - gy) - Math.hypot(b.x - gx, b.y - gy)).slice(0, 24);
  for (const p of ports) cands.push({ x: p.x, y: p.y, bonus: 1 + 0.4 * (p.level || 1) });
  if (!cands.length) return null;
  let best = null;
  for (const c of cands) {
    const eta = travelTime(state, c.x, c.y, gx, gy, c.bonus);
    if (!best || eta < best.eta) best = { ...c, eta };
  }
  return best;
}

// Launch an expedition carrying `troops` to tile `goal`. `then` describes what
// the troops do on arrival at our own land (a reinforcement): { focus }.
export function launchExpedition(state, owner, goal, troops, then = null) {
  const f = state.factions[owner];
  const plan = expeditionPlan(state, owner, goal);
  if (!plan) return { ok: false, reason: 'noCoast' };
  if (f.minerals < DROPSHIP_COST) return { ok: false, reason: 'minerals' };
  troops = Math.floor(Math.min(troops, f.troops));
  if (troops < 5) return { ok: false, reason: 'noTroops' };
  f.minerals -= DROPSHIP_COST;
  f.troops -= troops;
  const tx = goal % state.w, ty = Math.floor(goal / state.w);
  state.dropships.push({
    id: state.nextId++, owner, troops, x: plan.x, y: plan.y, tx, ty, px: plan.x, py: plan.y,
    targetOwner: state.owner[goal], bonus: plan.bonus, eta: plan.eta, then,
  });
  if (owner === PLAYER) { state.flags.dropship = true; state.stats.attacks++; }
  const t = state.owner[goal];
  if (t && t !== owner) state.factions[t].attackedBy[owner] = state.time;
  return { ok: true, sent: troops, eta: plan.eta };
}

export function playerDropship(state, tileIndex, ratio) {
  if (state.status !== 'playing') return { ok: false, reason: 'notStarted' };
  const f = state.factions[PLAYER];
  if (!isLand(world(state).terrain[tileIndex]) || state.owner[tileIndex] === PLAYER) return { ok: false, reason: 'invalid' };
  if (tileLocked(state, tileIndex)) return { ok: false, reason: 'shielded' };
  if (state.owner[tileIndex] && isAllied(state, PLAYER, state.owner[tileIndex])) return { ok: false, reason: 'allied' };
  return launchExpedition(state, PLAYER, tileIndex, f.troops * ratio);
}

// Battleships: build one at the Starport nearest the clicked tile and send it
// there; or move the whole fleet.
export function playerBuildShip(state, tileIndex) {
  if (state.status !== 'playing') return { ok: false, reason: 'notStarted' };
  const res = buildShip(state, PLAYER, tileIndex);
  if (res.ok) state.flags.ship = true;
  return res;
}

export function playerStrike(state, kind, tileIndex) {
  if (state.status !== 'playing') return { ok: false, reason: 'notStarted' };
  return launchStrike(state, PLAYER, kind, tileIndex);
}

export function playerMoveFleet(state, tileIndex) {
  if (state.status !== 'playing') return { ok: false, reason: 'notStarted' };
  return orderFleet(state, PLAYER, tileIndex);
}

// The player's own tile nearest to tile i (or -1).
function nearestOwn(state, owner, i) {
  const W = state.w, x = i % W, y = Math.floor(i / W);
  let best = -1, bd = Infinity;
  for (let j = 0; j < state.owner.length; j++) {
    if (state.owner[j] !== owner) continue;
    const d = (j % W - x) ** 2 + (Math.floor(j / W) - y) ** 2;
    if (d < bd) { bd = d; best = j; }
  }
  return best;
}

export function canBuildAt(state, type, i) {
  const x = i % state.w, y = (i - x) / state.w;
  const t = world(state).terrain[i];
  if (state.owner[i] !== PLAYER || !isLand(t) || t === T.MOUNTAIN || t === T.VOLCANO || t === T.RIVER) return 'terrain';
  if (state.buildings.some(b => Math.abs(b.x - x) < buildSpacing(state) && Math.abs(b.y - y) < buildSpacing(state))) return 'crowded';
  if (state.sites.some(s => Math.abs(s.x - x) < 3 && Math.abs(s.y - y) < 3)) return 'crowded';
  if (BUILDINGS[type].coastal) {
    let coast = false;
    for (let dy = -3; dy <= 3 && !coast; dy++) for (let dx = -3; dx <= 3; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < state.w && yy < state.h && !isLand(world(state).terrain[yy * state.w + xx])) { coast = true; break; }
    }
    if (!coast) return 'coast';
  }
  return null;
}

// Buildings keep 3 base tiles apart, so their art has room at close zoom.
const buildSpacing = state => 3 * mapScale(state);

// An own building of this type under the click (its art stands above its
// tile, so the area reaches up): building there upgrades it.
export function upgradeTarget(state, owner, type, i) {
  const x = i % state.w, y = (i - x) / state.w, lin = mapScale(state);
  return state.buildings.find(b => b.type === type && Math.abs(b.x - x) <= lin && y - b.y <= lin && b.y - y <= 2 * lin && state.owner[b.y * state.w + b.x] === owner) || null;
}

function upgradeBuilding(state, owner, b) {
  const f = state.factions[owner];
  if ((b.level || 1) >= MAX_LEVEL) return { ok: false, reason: 'maxLevel' };
  const cost = upgradeCost(b, state);
  if (f.minerals < cost) return { ok: false, reason: 'minerals' };
  f.minerals -= cost;
  b.level = (b.level || 1) + 1;
  if (owner === PLAYER) state.flags['upgraded_' + b.type] = true;
  notice(state, 'upgraded', { building: b.type, id: b.id, x: b.x, y: b.y, owner, level: b.level, cost });
  return { ok: true, upgraded: true, level: b.level };
}

export function npcUpgrade(state, fid, type) {
  const own = state.buildings.filter(b => b.type === type && (b.level || 1) < MAX_LEVEL && state.owner[b.y * state.w + b.x] === fid);
  if (!own.length) return false;
  return upgradeBuilding(state, fid, own[0]).ok;
}

// What dropping a building of `type` on tile i would do, for the drag ghost:
// { ok, reason, upgrade, level, cost }.
export function buildPreview(state, type, i) {
  if (!BUILDINGS[type] || i < 0) return { ok: false, reason: 'invalid' };
  const f = state.factions[PLAYER];
  const up = upgradeTarget(state, PLAYER, type, i);
  if (up) {
    const level = (up.level || 1) + 1;
    if (level > MAX_LEVEL) return { ok: false, reason: 'maxLevel', upgrade: true, level: MAX_LEVEL };
    const cost = upgradeCost(up, state);
    return { ok: f.minerals >= cost, reason: f.minerals >= cost ? null : 'minerals', upgrade: true, level, cost, x: up.x, y: up.y };
  }
  const why = canBuildAt(state, type, i);
  const cost = buildCost(state, PLAYER, type);
  if (why) return { ok: false, reason: why, cost };
  return { ok: f.minerals >= cost, reason: f.minerals >= cost ? null : 'minerals', upgrade: false, level: 1, cost };
}

export function playerBuild(state, type, i) {
  if (state.status !== 'playing' || !BUILDINGS[type]) return { ok: false, reason: 'invalid' };
  const f = state.factions[PLAYER];
  const up = upgradeTarget(state, PLAYER, type, i);
  if (up) return upgradeBuilding(state, PLAYER, up);
  const why = canBuildAt(state, type, i);
  if (why) return { ok: false, reason: why };
  const cost = buildCost(state, PLAYER, type);
  if (f.minerals < cost) return { ok: false, reason: 'minerals' };
  f.minerals -= cost;
  const x = i % state.w, y = (i - x) / state.w;
  const id = state.nextId++;
  state.buildings.push({ id, type, x, y, level: 1 });
  state.flags['built_' + type] = true;
  notice(state, 'built', { building: type, id, x, y, owner: PLAYER, cost });
  return { ok: true };
}

export function npcBuild(state, fid, type, i) {
  const f = state.factions[fid];
  const cost = buildCost(state, fid, type);
  if (f.minerals < cost) return false;
  const x = i % state.w, y = (i - x) / state.w;
  if (state.buildings.some(b => Math.abs(b.x - x) < buildSpacing(state) && Math.abs(b.y - y) < buildSpacing(state))) return false;
  f.minerals -= cost;
  state.buildings.push({ id: state.nextId++, type, x, y, level: 1 });
  return true;
}

export function playerResearch(state, id) {
  const f = state.factions[PLAYER];
  const r = RESEARCH[id];
  if (!r || f.research.includes(id)) return { ok: false, reason: 'done' };
  if (f.exotic < r.cost) return { ok: false, reason: 'exotic' };
  f.exotic -= r.cost;
  f.research.push(id);
  state.flags.researched = true;
  notice(state, 'research', { id });
  return { ok: true };
}

export const ABILITY_ENERGY = { strike: 40, rally: 30, emp: 35 };

export function abilityReady(state, id) {
  const f = state.factions[PLAYER];
  return f.abilities.includes(id) && state.cooldowns[id] <= state.time && f.energy >= ABILITY_ENERGY[id];
}

export function useAbility(state, id, i) {
  const f = state.factions[PLAYER];
  if (state.status !== 'playing' || !f.abilities.includes(id)) return { ok: false, reason: 'locked' };
  if (state.cooldowns[id] > state.time) return { ok: false, reason: 'cooldown' };
  if (f.energy < ABILITY_ENERGY[id]) return { ok: false, reason: 'energy' };
  const x = i % state.w, y = (i - x) / state.w;
  if (id === 'strike') {
    const target = state.owner[i];
    if (!target || target === PLAYER) return { ok: false, reason: 'target' };
    if (isAllied(state, PLAYER, target)) return { ok: false, reason: 'allied' };
    if (tileLocked(state, i)) return { ok: false, reason: 'shielded' };
    const tf = state.factions[target];
    const density = tf.troops / Math.max(1, tf.tiles);
    let n = 0;
    const rs = Math.round(7 * mapScale(state));
    for (let dy = -rs; dy <= rs; dy++) for (let dx = -rs; dx <= rs; dx++) {
      const xx = x + dx, yy = y + dy;
      if (dx * dx + dy * dy > rs * rs || xx < 0 || yy < 0 || xx >= state.w || yy >= state.h) continue;
      const j = yy * state.w + xx;
      if (state.owner[j] === target && !tileLocked(state, j) && !state.sites.some(s => s.x === xx && s.y === yy && (s.type === 'capital' || s.type === 'citadel'))) { setOwner(state, j, 0); n++; }
    }
    tf.troops = Math.max(0, tf.troops - density * n * 1.5);
    notice(state, 'strike', { x, y });
  } else if (id === 'rally') {
    const before = f.troops;
    f.troops = Math.min(maxTroops(state, f) * 1.1, f.troops + maxTroops(state, f) * 0.15);
    notice(state, 'gain', { x, y, text: `+${Math.round(f.troops - before)} troops`, res: 'troops' });
  } else if (id === 'emp') {
    for (const s of [...state.sites, ...state.buildings]) {
      if (Math.hypot(s.x - x, s.y - y) <= 10 * mapScale(state) && s.type !== 'capital' && s.type !== 'citadel') s.emp = state.time + 20;
    }
    notice(state, 'emp', { x, y });
  }
  f.energy -= ABILITY_ENERGY[id];
  state.cooldowns[id] = state.time + ABILITIES[id].cooldown * (f.cooldown || 1);
  state.flags['ability_' + id] = true;
  return { ok: true };
}

// ---------- Simulation ----------

// An attack is over: its surviving troops come home (minus `loss`, e.g. a
// retreat), and the HUD is told how it went.
function endAttack(state, a, i, loss = 0) {
  state.attacks.splice(i, 1);
  const f = state.factions[a.attacker];
  const home = Math.round(a.troops * (1 - loss));
  if (alive(f)) f.troops += home;
  if (a.attacker === PLAYER && home > 0) state.flags.returned = true;
  if (a.attacker === PLAYER && loss > 0) state.flags.retreated = true;
  const k = areaScale(state);
  if (a.attacker === PLAYER || a.target === PLAYER) {
    notice(state, 'ended', {
      attacker: a.attacker, target: a.target, conquered: a.conquered, killed: Math.round(a.killed || 0), returned: alive(f) ? home : 0,
      retreat: loss > 0, won: a.conquered >= 5 * k, x: a.lx ?? a.ox ?? null, y: a.ly ?? a.oy ?? null,
      repelled: a.target === PLAYER && a.conquered < 12 * k && a.initial >= 20 * k,
    });
  }
  if (a.target === PLAYER && a.conquered < 12 * k && a.initial >= 20 * k) {
    state.stats.repelled++;
    notice(state, 'repelled', { attacker: a.attacker });
  }
  if (a.attacker === PLAYER && a.target && a.conquered < 5 * k) state.stats.failedAttacks++;
  if (a.attacker === PLAYER && a.target && a.conquered >= 5 * k) state.stats.battlesWon = (state.stats.battlesWon || 0) + 1;
}

// Where an attack radiates from: the clicked tile, else the attacker's capital.
function attackOrigin(state, a) {
  const W = state.w;
  if (a.focus !== null && a.focus !== undefined) return { x: a.focus % W, y: Math.floor(a.focus / W) };
  const cap = capitalOf(state, a.attacker);
  if (cap) return { x: cap.x, y: cap.y };
  const f = state.factions[a.attacker];
  return { x: f.sx / Math.max(1, f.tiles), y: f.sy / Math.max(1, f.tiles) };
}

// Which tile an attack takes next: the lowest key first.
// A clicked attack is a spearhead: it pushes from the attacker's border tile
// nearest the click along a line toward it (distance along the line plus 3x
// the sideways distance, so it only widens a little), then spreads out around
// the click once it gets there. Other attacks grow outward from their origin.
function frontKey(state, a, i, from) {
  const x = i % state.w, y = (i - x) / state.w;
  // Packed worlds: the whole border rolls forward together, ring by ring,
  // slower over rough ground, and a little sooner near the click.
  if (state.packed) {
    const jit = (((i * 2654435761) >>> 0) % 1000) / 1000;
    if (from === undefined) return a.focus == null ? jit * 2 : jit * 2 + Math.min(14, Math.hypot(x - a.focus % state.w, y - Math.floor(a.focus / state.w)) * 0.12);
    return from + 0.6 + jit * 0.8 + (TERRAIN[world(state).terrain[i]].cost - 1) * 0.7;
  }
  const jitter = (((i * 2654435761) >>> 0) % 1000) / 1000;
  if (a.fx !== undefined && a.fx !== null) {
    const vx = a.fx - a.ox, vy = a.fy - a.oy, L = Math.hypot(vx, vy);
    if (L >= 1) {
      const ux = vx / L, uy = vy / L, rx = x - a.ox, ry = y - a.oy;
      const along = rx * ux + ry * uy, side = Math.abs(rx * uy - ry * ux);
      if (along < 0) return -along * 2 + side * 3 + jitter;
      if (along <= L) return along + side * 3 + jitter;
      return L + Math.hypot(x - a.fx, y - a.fy) * 1.5 + jitter;
    }
  }
  return Math.hypot(x - a.ox, y - a.oy) + jitter * 2.5;
}

function buildFrontier(state, a) {
  const { owner, w: W } = state;
  const terrain = world(state).terrain;
  const cands = [];
  for (let i = 0; i < owner.length; i++) {
    if (owner[i] !== a.target || !isLand(terrain[i])) continue;
    const x = i % W;
    if ((x > 0 && owner[i - 1] === a.attacker) || (x < W - 1 && owner[i + 1] === a.attacker) || (i >= W && owner[i - W] === a.attacker) || (i + W < owner.length && owner[i + W] === a.attacker)) cands.push(i);
  }
  if (a.focus !== null && a.focus !== undefined && a.attacker === PLAYER && cands.length) {
    // Spearhead: start from the border tile closest to the click.
    const fx = a.focus % W, fy = Math.floor(a.focus / W);
    let best = cands[0], bd = Infinity;
    for (const i of cands) {
      const d = (i % W - fx) ** 2 + (Math.floor(i / W) - fy) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    a.ox = best % W; a.oy = Math.floor(best / W);
    if (!state.packed) { a.fx = fx; a.fy = fy; }
    if (Math.hypot(fx - a.ox, fy - a.oy) >= 8 * mapScale(state)) state.flags.spearhead = true;
  } else {
    const o = attackOrigin(state, a);
    a.ox = o.x; a.oy = o.y; a.fx = null; a.fy = null;
  }
  a.frontier = new TileHeap();
  for (const i of cands) a.frontier.push(frontKey(state, a, i), i);
}

function adjacentTo(state, i, owner) {
  return neighbors4(state, i).some(j => state.owner[j] === owner);
}

// Take tile i for attack a (whoever owns it). Returns false if unaffordable.
function captureTile(state, a, att, i) {
  const cost = tileCost(state, att, i);
  if (a.troops < cost) return false;
  const prev = state.owner[i];
  const def = prev ? state.factions[prev] : null;
  a.troops -= cost;
  if (def) {
    const density = def.troops / Math.max(1, def.tiles);
    def.troops = Math.max(0, def.troops - Math.min(def.troops, density * 0.9));
    def.attackedBy[a.attacker] = state.time;
  }
  setOwner(state, i, a.attacker);
  a.lx = i % state.w; a.ly = (i - a.lx) / state.w;
  a.conquered++;
  if (a.attacker === PLAYER) { state.stats.conquered++; state.stats.spent += cost; }
  if (prev === PLAYER) state.stats.lost++;
  const site = state.sites.find(s => s.y * state.w + s.x === i);
  if (site) notice(state, 'site', { site: site.id, owner: a.attacker, prev });
  return true;
}

// One step of a route attack. Returns 'ok', 'arrived' or 'stop'.
function stepRoute(state, a, att) {
  const terrain = world(state).terrain;
  while (a.pathPos < a.path.length && state.owner[a.path[a.pathPos]] === a.attacker) a.pathPos++;
  if (a.pathPos >= a.path.length) return 'arrived';
  const i = a.path[a.pathPos];
  const o = state.owner[i];
  // Cut off, or blocked by an ally / a shield: the march stops here.
  if (!adjacentTo(state, i, a.attacker) || (o && isAllied(state, a.attacker, o)) || tileLocked(state, i)) return 'stop';
  // Routes only march through wilderness. At someone's land the march
  // becomes a normal front against them, so a thin corridor can never slip
  // through a nation to its capital.
  if (o && o !== a.attacker) { a.target = o; return 'arrived'; }
  if (!o && inLandingReserve(state, a.attacker, i)) return 'stop';
  if (!captureTile(state, a, att, i)) return 'stop';
  a.pathPos++;
  // Widen the corridor a little: the neighbours of the tile just taken.
  for (const j of neighbors4(state, i)) {
    const oj = state.owner[j];
    if (oj === a.attacker || !isLand(terrain[j]) || (oj && isAllied(state, a.attacker, oj)) || tileLocked(state, j)) continue;
    if (a.troops < tileCost(state, att, j) * 3) break;
    captureTile(state, a, att, j);
  }
  return 'ok';
}

function advanceAttacks(state, dt) {
  const terrain = world(state).terrain;
  for (let k = state.attacks.length - 1; k >= 0; k--) {
    const a = state.attacks[k];
    const att = state.factions[a.attacker];
    const def = a.target ? state.factions[a.target] : null;
    if (!alive(att) || (def && !alive(def) && !a.path)) { endAttack(state, a, k); continue; }
    if (a.path) {
      const ks0 = areaScale(state);
      a.progress += ks0 * (7 + Math.sqrt(a.troops / ks0) * 0.55) * (att.speed || 1) * (att.research.includes('swift') ? 1.3 : 1) * dt;
      let res = 'ok';
      while (a.progress >= 1 && res === 'ok') { res = stepRoute(state, a, att); a.progress -= 1; }
      if (res === 'stop') { endAttack(state, a, k); continue; }
      if (res === 'arrived') {
        // At the click, or at someone's land: carry on as a normal spearhead toward the click.
        a.path = null;
        a.frontier = null;
        if (a.target && !alive(state.factions[a.target])) a.target = 0;
      }
      continue;
    }
    if (!a.frontier) buildFrontier(state, a);
    // Tiles per second; scaled with the map so attacks take the same time.
    const ks = areaScale(state);
    let speed = ks * (7 + Math.sqrt(a.troops / ks) * 0.55) * (a.target ? 1 : 1.6) * (att.speed || 1);
    if (att.research.includes('swift')) speed *= 1.3;
    // Your fronts sweep; wars between computer civilizations grind on longer,
    // so the planet stays crowded.
    if (state.packed) speed *= a.attacker === PLAYER ? 1.35 : 0.65;
    a.progress += speed * dt;
    let ended = false;
    while (a.progress >= 1) {
      if (!a.frontier.size) { ended = true; break; }
      const ring = a.frontier.k[0], i = a.frontier.pop();
      if (state.owner[i] !== a.target || !adjacentTo(state, i, a.attacker)) continue;
      if (a.target === 0 && inLandingReserve(state, a.attacker, i)) continue;
      if (tileLocked(state, i)) { if (a.attacker === PLAYER) state.stats.shieldBlocked++; continue; }
      const cost = tileCost(state, att, i);
      if (a.troops < cost) {
        if (!state.packed) { ended = true; break; }
        // All in: too strong for now (a capital, a fortress). Keep it for
        // later and take what else can be taken; see the siege below.
        (a.siege = a.siege || []).push(i);
        if (!a.frontier.size) break;
        continue;
      }
      a.progress -= 1;
      a.troops -= cost;
      if (def) {
        const density = def.troops / Math.max(1, def.tiles);
        // Taking ground kills its garrison, and the fighting costs more.
        const k = Math.min(def.troops, density * 0.9 + (state.packed ? cost * (a.target === PLAYER ? 0.1 : 0.4) : 0));
        def.troops -= k; a.killed = (a.killed || 0) + k; a.fresh = (a.fresh || 0) + k;
      }
      setOwner(state, i, a.attacker);
      a.lx = i % state.w; a.ly = (i - a.lx) / state.w;
      a.conquered++;
      if (a.attacker === PLAYER) {
        state.stats.conquered++;
        state.stats.spent += cost;
        const ev = eventPhase(state);
        const cit = state.sites.find(s => s.type === 'citadel');
        if (cit && ev.type === 'eclipse' && ev.active && Math.hypot(cit.x - i % state.w, cit.y - Math.floor(i / state.w)) < 12 * mapScale(state)) state.flags.eclipseStrike = true;
      }
      if (a.target === PLAYER) state.stats.lost++;
      const site = state.sites.find(s => s.y * state.w + s.x === i);
      if (site) notice(state, 'site', { site: site.id, owner: a.attacker, prev: a.target });
      for (const j of neighbors4(state, i)) if (state.owner[j] === a.target && isLand(terrain[j])) a.frontier.push(frontKey(state, a, j, ring), j);
    }
    if (state.packed) {
      // Siege: nothing left that the army can afford, so it throws itself at
      // the walls until they give or nobody is left. No one goes home early.
      if (!ended && !a.frontier.size && a.siege?.length && def) {
        a.progress = 0;
        const d = Math.min(a.troops, Math.max(4 * ks, a.troops * 0.35) * dt);
        a.troops -= d;
        const k = Math.min(def.troops, d * (a.target === PLAYER ? 0.45 : 0.75));
        def.troops -= k; a.killed = (a.killed || 0) + k; a.fresh = (a.fresh || 0) + k;
        for (const j of a.siege) a.frontier.push(0, j);
        a.siege = [];
        if (a.troops < 1) ended = true;
      } else if (ended && a.siege?.length && def) { for (const j of a.siege) a.frontier.push(0, j); a.siege = []; ended = false; }
      else if (!def && a.siege?.length && !a.frontier.size) { a.troops = 0; ended = true; }
      // Losses, called out about once a second.
      if ((a.attacker === PLAYER || a.target === PLAYER) && (a.fresh || 0) >= 1 && (ended || state.time - (a.told || 0) >= 0.9)) {
        notice(state, 'losses', { attacker: a.attacker, target: a.target, n: a.fresh, x: a.lx ?? a.ox, y: a.ly ?? a.oy });
        a.fresh = 0; a.told = state.time;
      }
    }
    if (ended) endAttack(state, a, k);
  }
}

function advanceDropships(state, dt) {
  for (let k = state.dropships.length - 1; k >= 0; k--) {
    const d = state.dropships[k];
    const dist = Math.hypot(d.tx - d.x, d.ty - d.y);
    const here = Math.round(d.y) * state.w + Math.round(d.x);
    const step = (isLand(world(state).terrain[here]) ? LAND_SPEED : SEA_SPEED) * mapScale(state) * (d.bonus || 1) * dt;
    d.eta = Math.max(0, (d.eta ?? 0) - dt);
    // Auto-return: if the target changes hands before landing, turn back home.
    if (!d.returning && d.targetOwner !== undefined && state.owner[d.ty * state.w + d.tx] !== d.targetOwner) {
      d.returning = true; d.tx = d.px ?? Math.round(d.x); d.ty = d.py ?? Math.round(d.y);
      d.eta = travelTime(state, d.x, d.y, d.tx, d.ty, d.bonus || 1);
      notice(state, 'dropReturn', { owner: d.owner, x: Math.round(d.x), y: Math.round(d.y) });
      continue;
    }
    if (dist > step) { d.x += (d.tx - d.x) / dist * step; d.y += (d.ty - d.y) / dist * step; continue; }
    state.dropships.splice(k, 1);
    if (d.returning) { const f = state.factions[d.owner]; if (alive(f)) f.troops += d.troops; continue; }
    const i = d.ty * state.w + d.tx;
    const f = state.factions[d.owner];
    const target = state.owner[i];
    if (target === d.owner) {
      // Reinforcements arrive at our own land: now they attack from here.
      f.troops += d.troops;
      if (d.then && d.owner === PLAYER) attackNow(state, d.then.focus, d.troops, 0);
      continue;
    }
    const cost = tileCost(state, f, i) * 2; // landing under fire
    if (d.troops <= cost || tileLocked(state, i)) { notice(state, 'dropFailed', { owner: d.owner }); continue; }
    setOwner(state, i, d.owner);
    const a = { id: state.nextId++, attacker: d.owner, target, troops: d.troops - cost, initial: d.troops, conquered: 1, focus: i, frontier: new TileHeap(), progress: 0, ox: d.tx, oy: d.ty };
    for (const j of neighbors4(state, i)) if (state.owner[j] === target && isLand(world(state).terrain[j])) a.frontier.push(frontKey(state, a, j), j);
    state.attacks.push(a);
    notice(state, 'landed', { owner: d.owner, x: d.tx, y: d.ty });
  }
}

function lastAttacker(state, f) {
  let best = 0, at = -1;
  for (const [k, t] of Object.entries(f.attackedBy)) if (t > at && state.factions[k]?.alive) { at = t; best = Number(k); }
  return best;
}

function collapse(state, fid, by, surrendered = false) {
  const f = state.factions[fid];
  if (!alive(f)) return;
  f.alive = false;
  for (let i = 0; i < state.owner.length; i++) if (state.owner[i] === fid) setOwner(state, i, 0);
  f.troops = 0;
  for (let k = state.attacks.length - 1; k >= 0; k--) {
    const a = state.attacks[k];
    if (a.attacker === fid) state.attacks.splice(k, 1);
    else if (a.target === fid) endAttack(state, a, k);
  }
  state.dropships = state.dropships.filter(d => d.owner !== fid);
  state.ships = (state.ships || []).filter(s => s.owner !== fid);
  if (fid === PLAYER) state.stats.lostTo = by || state.stats.lostTo;
  else if (by === PLAYER) state.stats.defeated = (state.stats.defeated || 0) + 1;
  notice(state, 'collapse', { faction: fid, by, surrendered });
}

// ---------- Capitals ----------
// Small nations collapse when their capital falls. Empires (the player and
// the main enemy) survive it, badly hurt: see EXILE in core.js. They fall
// only when they hold no land at all.

function capitalFalls(state, f, by, site) {
  const shock = f.troops * EXILE.shock;
  f.troops -= shock;
  const loot = f.minerals * EXILE.plunder;
  f.minerals -= loot;
  if (by && state.factions[by]) state.factions[by].minerals += loot;
  // The armies in the field lose heart.
  for (const a of state.attacks) if (a.attacker === f.id) a.troops *= 1 - EXILE.attackLoss;
  f.exile = { since: state.time, seatAt: state.time + EXILE.disarray, by };
  f.seat = null;
  f.capitalFalls = (f.capitalFalls || 0) + 1;
  if (f.id === PLAYER) state.stats.lostTo = by;
  else if (by === PLAYER) state.stats.capitalsTaken = (state.stats.capitalsTaken || 0) + 1;
  rt(state).ownerVersion++;
  notice(state, 'capitalFell', { faction: f.id, by, troops: Math.round(shock), loot: Math.round(loot), x: site.x, y: site.y, name: site.name });
}

function capitalRestored(state, f, site) {
  f.exile = null;
  f.seat = null;
  rt(state).ownerVersion++;
  notice(state, 'capitalRestored', { faction: f.id, x: site.x, y: site.y, name: site.name });
}

// The best place for a provisional capital: the own tile deepest inside the
// civilization's land (farthest from any border), found by a breadth-first
// sweep inward from the border. Ties go to the lowest tile index.
export function pickSeat(state, fid) {
  const { owner, w: W } = state, N = owner.length;
  const depth = new Int32Array(N).fill(-1);
  const queue = new Int32Array(N);
  let head = 0, tail = 0;
  for (let i = 0; i < N; i++) {
    if (owner[i] !== fid) continue;
    const x = i % W;
    if (x === 0 || x === W - 1 || i < W || i >= N - W || owner[i - 1] !== fid || owner[i + 1] !== fid || owner[i - W] !== fid || owner[i + W] !== fid) {
      depth[i] = 0; queue[tail++] = i;
    }
  }
  let best = -1;
  while (head < tail) {
    const i = queue[head++];
    if (best < 0 || depth[i] > depth[best]) best = i;
    const x = i % W;
    for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
      if (j < 0 || j >= N || owner[j] !== fid || depth[j] >= 0) continue;
      depth[j] = depth[i] + 1; queue[tail++] = j;
    }
  }
  return best < 0 ? null : { x: best % W, y: Math.floor(best / W), name: 'Provisional capital' };
}

function checkCapitals(state) {
  for (const s of state.sites) {
    if (!s.faction || !isCapitalSite(s)) continue;
    const f = state.factions[s.faction];
    if (!alive(f)) continue;
    const o = siteOwner(state, s);
    if (state.packed && f.kind === 'nation') {
      const by = o && o !== f.id ? o : lastAttacker(state, f);
      if (resolveNation(state, f, by, pickSeat)) collapse(state, f.id, by, true);
      continue;
    }
    if (o === s.faction) { if (f.exile) capitalRestored(state, f, s); continue; }
    if (f.kind === 'nation') collapse(state, s.faction, o);
    else if (!f.exile) capitalFalls(state, f, o, s);
  }
  for (const f of state.factions) if (f && alive(f) && f.tiles === 0 && state.status === 'playing') collapse(state, f.id, 0);
  // Empires in exile: lose the seat and it is disarray again; after the
  // disarray a new seat is set up.
  for (const f of state.factions) {
    if (!f || !alive(f) || !f.exile) continue;
    if (f.seat && state.owner[f.seat.y * state.w + f.seat.x] !== f.id) {
      notice(state, 'seatLost', { faction: f.id, x: f.seat.x, y: f.seat.y });
      f.seat = null;
      f.exile.seatAt = state.time + EXILE.disarray;
      rt(state).ownerVersion++;
    }
    if (!f.seat && state.time >= f.exile.seatAt) {
      f.seat = pickSeat(state, f.id);
      if (f.seat) { rt(state).ownerVersion++; notice(state, 'seatFounded', { faction: f.id, x: f.seat.x, y: f.seat.y }); }
    }
  }
}

function checkObjective(state, obj) {
  const p = state.factions[PLAYER];
  switch (obj.type) {
    case 'tiles': return p.tiles >= obj.n;
    case 'attack': return !!state.flags.attacked;
    case 'flag': return !!state.flags[obj.flag];
    case 'ratioAttack': return !!state.flags.ratioAttack;
    case 'ownType': return countSites(state, obj.site, PLAYER) >= obj.n;
    case 'build': return !!state.flags['built_' + obj.building];
    case 'repel': return state.stats.repelled >= obj.n;
    case 'unshield': { const c = state.sites.find(s => s.id === 'enemy-capital'); return !!c && !isShielded(state, c); }
    case 'unpowered': return sitesOf(state, 'turret').filter(t => !isPowered(state, t) || siteOwner(state, t) === PLAYER).length >= obj.n;
    case 'eclipseStrike': return !!state.flags.eclipseStrike;
    default: return false;
  }
}

export function condProgress(state, c, i, dt = 0) {
  const cap = state.sites.find(s => s.id === c.site);
  switch (c.type) {
    case 'capture': {
      // orDestroyed: the goal is to destroy the site, so it also counts once
      // its civilization has lost it, whoever took it.
      const gone = c.orDestroyed && cap && cap.faction && siteOwner(state, cap) !== cap.faction;
      return { done: !!cap && (siteOwner(state, cap) === PLAYER || !!gone) };
    }
    case 'tutorialDone': return { done: state.tutorial >= tutorialSteps(state).length && tutorialSteps(state).length > 0 };
    case 'capitals': {
      const n = state.sites.filter(s => (s.type === 'capital' || s.type === 'citadel') && s.id !== 'player-capital' && siteOwner(state, s) === PLAYER).length;
      return { done: n >= c.n, frac: n / c.n, text: ` (${Math.min(n, c.n)}/${c.n})` };
    }
    case 'ownType': { const n = countSites(state, c.site, PLAYER); return { done: n >= c.n, text: ` (${Math.min(n, c.n)}/${c.n})` }; }
    case 'holdType': {
      const n = countSites(state, c.site, PLAYER);
      if (n >= c.n) state.hold[i] += dt;
      return { done: state.hold[i] >= c.duration, frac: state.hold[i] / c.duration, holding: n >= c.n, text: ` (${n}/${c.n})` };
    }
    case 'landShare': {
      const share = state.factions[PLAYER].tiles / world(state).landCount;
      return { done: share >= c.share, frac: share / c.share, text: ` (${Math.round(share * 100)}%)` };
    }
    default: return { done: false };
  }
}

function updateVictory(state, dt) {
  const cfg = config(state);
  const res = cfg.victory.conds.map((c, i) => condProgress(state, c, i, dt).done);
  const won = cfg.victory.mode === 'any' ? res.some(Boolean) : res.every(Boolean);
  if (won) { state.status = 'won'; notice(state, 'victory'); return; }
  if (!alive(state.factions[PLAYER])) { state.status = 'lost'; notice(state, 'defeat'); }
}

export function step(state, dt = TICK) {
  if (state.status === 'spawn') {
    state.spawnLeft -= dt;
    if (state.spawnLeft <= 0) autoSpawn(state);
    return;
  }
  if (state.status !== 'playing') return;
  state.time += dt;
  const cfg = config(state);
  const ev = eventPhase(state);

  if (ev.active && !state.eventWasActive) {
    notice(state, 'eventStart', { type: ev.type });
    for (const f of state.factions) {
      if (!alive(f)) continue;
      if (ev.type === 'bloom') f.troops += maxTroops(state, f) * 0.03 * countSites(state, 'hub', f.id);
      if (ev.type === 'eruption') f.minerals += 120 * countSites(state, 'vent', f.id);
    }
    // Where the player gains something, say so on the map.
    const p = state.factions[PLAYER];
    for (const s of state.sites) {
      if (siteOwner(state, s) !== PLAYER) continue;
      if (ev.type === 'eruption' && s.type === 'vent') notice(state, 'gain', { x: s.x, y: s.y, text: '+120 minerals', res: 'minerals' });
      if (ev.type === 'bloom' && s.type === 'hub') notice(state, 'gain', { x: s.x, y: s.y, text: `+${Math.round(maxTroops(state, p) * 0.03)} troops`, res: 'troops' });
    }
  } else if (!ev.active && state.eventWasActive) notice(state, 'eventEnd', { type: ev.type });
  state.eventWasActive = ev.active;

  for (const f of state.factions) {
    if (!alive(f)) continue;
    // Above the cap (survivors coming home) troops stay for a while and
    // slowly drift back down; growth only resumes below the cap.
    const cap = maxTroops(state, f);
    if (f.troops > cap) f.troops = Math.max(cap, f.troops - (f.troops - cap) * 0.02 * dt);
    else f.troops = Math.min(cap * 1.1, f.troops + regen(state, f) * dt);
    const inc = income(state, f);
    f.minerals += inc.minerals * dt;
    f.energy = Math.min(200, f.energy + inc.energy * dt);
    f.exotic += inc.exotic * dt;
  }
  advanceAttacks(state, dt);
  advanceDropships(state, dt);
  advanceShips(state, dt);
  advanceStrikes(state, dt);

  for (const f of state.factions) {
    if (!alive(f) || !f.profile) continue;
    const ai = state.ai[f.id];
    if (state.time < ai.next) continue;
    ai.next = state.time + f.profile.interval * (0.85 + 0.3 * rand(state));
    think(state, f.id, () => rand(state));
  }

  // Periodic checks.
  state.tickCount = (state.tickCount || 0) + 1;
  const p = state.factions[PLAYER];
  state.stats.peakTiles = Math.max(state.stats.peakTiles, p.tiles);
  if (p.troops >= maxTroops(state, p) * 0.97) state.stats.cappedSeconds += dt;
  const enemy = state.factions.find(f => f && f.kind === 'enemy');
  if (enemy && alive(enemy)) state.stats.enemyFrontsPeak = Math.max(state.stats.enemyFrontsPeak, (enemy.profile?.fronts || 1) + countSites(state, 'command', enemy.id));
  if (state.history && state.time >= state.historyAt) {
    state.history.push(state.factions.map(f => (f ? f.tiles : 0)));
    state.historyAt += state.packed ? 15 : 5;
  }
  if (state.tickCount % 3 === 0) {
    checkCapitals(state);
    for (const obj of cfg.objectives) {
      if (!state.objectivesDone.includes(obj.id) && checkObjective(state, obj)) {
        state.objectivesDone.push(obj.id);
        notice(state, 'objective', { id: obj.id });
      }
    }
    advanceTutorial(state);
    driftTrust(state, dt * 3);
    updateVictory(state, dt * 3);
  }
}

// ---------- Tutorial ----------
// A planet can carry a step-by-step tutorial. Each step waits for an action
// (checked like an objective) and can unlock toolbar tools and resources.

export function tutorialSteps(state) {
  if (!(state.tutorial >= 0)) return [];
  const cfg = config(state);
  const steps = cfg.tutorial || [];
  // Players who finished the standalone tutorial get a short version.
  return state.tutorialShort && cfg.tutorialShort ? steps.filter(s => cfg.tutorialShort.includes(s.id)) : steps;
}

export function tutorialStep(state) {
  return tutorialSteps(state)[state.tutorial] || null;
}

function advanceTutorial(state) {
  let step = tutorialStep(state);
  while (step && step.waitFor && checkObjective(state, step.waitFor)) {
    state.tutorial++;
    notice(state, 'tutorial', { index: state.tutorial });
    step = tutorialStep(state);
    // A building step never stalls for lack of minerals.
    if (step?.ensureBuild) {
      const f = state.factions[PLAYER];
      f.minerals = Math.max(f.minerals, buildCost(state, PLAYER, step.ensureBuild));
    }
  }
}

// Revive (once per battle, after a rewarded ad): a defeated player lands
// again at their home capital, which is cleared around it, with half a
// full army. Nations that took the land simply lose that patch.
export function revivePlayer(state) {
  const f = state.factions[PLAYER];
  const home = state.sites.find(s => s.id === 'player-capital');
  if (state.status !== 'lost' || state.revived || !home) return false;
  const r = 7 * mapScale(state), terrain = world(state).terrain;
  f.alive = true;
  f.exile = null;
  f.seat = null;
  for (let y = Math.max(0, Math.floor(home.y - r)); y <= Math.min(state.h - 1, home.y + r); y++) {
    for (let x = Math.max(0, Math.floor(home.x - r)); x <= Math.min(state.w - 1, home.x + r); x++) {
      const i = y * state.w + x;
      if (isLand(terrain[i]) && Math.hypot(x - home.x, y - home.y) <= r) setOwner(state, i, PLAYER);
    }
  }
  // Attacks on that patch stop; the attackers' troops go home.
  for (let k = state.attacks.length - 1; k >= 0; k--) if (state.attacks[k].target === PLAYER) endAttack(state, state.attacks[k], k);
  f.troops = maxTroops(state, f) * 0.5;
  state.status = 'playing';
  state.revived = true;
  notice(state, 'revived', { x: home.x, y: home.y });
  return true;
}

// Reinforcements (once per battle, after a rewarded ad): +50% troops now.
export function reinforce(state) {
  const f = state.factions[PLAYER];
  if (state.status !== 'playing' || state.reinforced || !alive(f)) return 0;
  const add = Math.round(f.troops * 0.5);
  f.troops += add;
  state.reinforced = true;
  return add;
}

export function skipTutorial(state) {
  if (state.tutorial >= 0) state.tutorial = tutorialSteps(state).length;
}

// Features the player may use right now; null means everything.
export function tutorialUnlocked(state) {
  const steps = tutorialSteps(state);
  if (!(state.tutorial >= 0) || state.tutorial >= steps.length || config(state).tutorialWorld || state.tutorialShort) return null;
  const set = new Set();
  for (let k = 0; k <= state.tutorial; k++) for (const u of steps[k].unlock || []) set.add(u);
  return set;
}

export function advance(state, seconds) {
  const n = Math.round(seconds / TICK);
  for (let k = 0; k < n && (state.status === 'playing' || state.status === 'spawn'); k++) step(state, TICK);
}

export function currentObjective(state) {
  return config(state).objectives.find(o => !state.objectivesDone.includes(o.id)) || null;
}

// Where the player finished: by land among the living, or, once wiped out,
// right behind everyone who outlived them.
export function ranking(state) {
  const all = state.factions.filter(Boolean), me = state.factions[PLAYER];
  const ahead = all.filter(f => f.id !== PLAYER && f.alive && (!me.alive || f.tiles > me.tiles)).length;
  return { rank: ahead + 1, of: all.length };
}

export function battleResult(state) {
  return {
    time: Math.round(state.time),
    objectivesDone: [...state.objectivesDone],
    capitalThreatened: state.stats.lost > state.stats.peakTiles * 0.33,
    peakTiles: state.stats.peakTiles,
    battlesWon: state.stats.battlesWon || 0,
    defeated: state.stats.defeated || 0,
    repelled: state.stats.repelled,
    ...ranking(state),
  };
}

// ---------- Saving ----------

function toB64(bytes) {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(str) {
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(str, 'base64'));
  const s = atob(str);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

// Ownership is long runs of the same owner: store (owner, run length) pairs,
// with the length as a little-endian base-128 varint.
export function rleEncode(bytes) {
  const out = [];
  for (let i = 0; i < bytes.length;) {
    const v = bytes[i];
    let n = 1;
    while (i + n < bytes.length && bytes[i + n] === v) n++;
    out.push(v);
    let m = n;
    while (m >= 128) { out.push((m & 127) | 128); m >>>= 7; }
    out.push(m);
    i += n;
  }
  return Uint8Array.from(out);
}

export function rleDecode(bytes, length) {
  const out = new Uint8Array(length);
  let o = 0;
  for (let i = 0; i < bytes.length;) {
    const v = bytes[i++];
    let n = 0, shift = 0, b;
    do { b = bytes[i++]; n |= (b & 127) << shift; shift += 7; } while (b & 128);
    if (o + n > length) throw new Error('bad run');
    out.fill(v, o, o + n);
    o += n;
  }
  if (o !== length) throw new Error('short owner map');
  return out;
}

export function serialize(state) {
  const { owner, notices: _notices, ...rest } = state;
  // Attack frontiers are saved as-is (keys and tiles in heap order) so a
  // resumed battle advances exactly like the original.
  const attacks = state.attacks.map(a => ({ ...a, frontier: a.frontier ? { k: a.frontier.k, v: a.frontier.v } : null }));
  const copy = JSON.parse(JSON.stringify({ ...rest, attacks }));
  copy.owner = toB64(rleEncode(owner));
  copy.ownerEnc = 'rle';
  // Cached border and supply-line results are saved too: a resumed battle
  // must make exactly the same decisions as the original would have.
  const c = rt(state);
  copy.caches = {
    border: c.border ? [...c.border].map(([a, m]) => [a, [...m]]) : null, borderTime: c.borderTime ?? null,
    conn: c.conn ? [...c.conn.counts] : null, connTime: c.connTime ?? null,
  };
  return copy;
}

export function deserialize(data) {
  if (!data || data.v !== STATE_VERSION || typeof data.owner !== 'string') return null;
  try {
    const raw = fromB64(data.owner);
    const state = { ...data, owner: data.ownerEnc === 'rle' ? rleDecode(raw, data.w * data.h) : raw, notices: [] };
    delete state.ownerEnc;
    const caches = state.caches;
    delete state.caches;
    if (caches) {
      const c = rt(state);
      if (caches.border) { c.border = new Map(caches.border.map(([a, m]) => [a, new Map(m)])); c.borderTime = caches.borderTime; }
      if (caches.conn) {
        const fresh = connectedLand(state);
        c.conn = { mask: fresh.mask, counts: new Map(caches.conn) };
        c.connTime = caches.connTime;
        c.connVersion = -1; // stale like the original's: refresh at the next bucket
      }
    }
    if (!Array.isArray(state.history)) { state.history = []; state.historyAt = state.time; }
    for (const k of ['ships', 'strikes', 'scorch', 'frozen']) if (!Array.isArray(state[k])) state[k] = [];
    state.attacks = (state.attacks || []).map(a => {
      if (!a.frontier || !Array.isArray(a.frontier.k)) return { ...a, frontier: null };
      const h = new TileHeap();
      h.k = a.frontier.k; h.v = a.frontier.v;
      return { ...a, frontier: h };
    });
    if (state.owner.length !== state.w * state.h) return null;
    config(state);
    world(state);
    return state;
  } catch {
    return null;
  }
}

// ---------- Debrief ----------

export function analyzeDefeat(state) {
  const s = state.stats;
  const cfg = config(state);
  const tips = [];
  const by = s.lostTo ? state.factions[s.lostTo] : null;
  if (by) tips.push(`${by.name} captured your capital and your empire never recovered. Losing it costs 40% of your troops and slows everything until you retake it: keep a strong border around your landing zone, and if it falls, win it back fast.`);
  if (s.failedAttacks >= 3) tips.push(`${s.failedAttacks} of your attacks stalled almost at once. Attack where the enemy is thin, use a higher ratio, or wait until your army has regrown.`);
  if (s.cappedSeconds > state.time * 0.25) tips.push('Your army sat at its cap for a long time. Troops at the cap stop growing — keep attacking to stay below it.');
  const k = areaScale(state);
  if (s.stormLoss > 50 * k) tips.push(`Storms froze ${Math.round(s.stormLoss)} of your troops. Launch attacks between whiteouts.`);
  if (s.shieldBlocked > 0) tips.push('The Brood Heart was shielded. Capture the network hubs first; the shield falls when the Swarm holds none.');
  if (cfg.id === 'xythera' && sitesOf(state, 'turret').some(t => isPowered(state, t))) tips.push('Powered defenses made the Axiom core very costly. Capture an energy relay to switch them off.');
  if (cfg.id === 'noctyra' && s.enemyFrontsPeak >= 4) tips.push('The Dominion kept its command nodes and attacked on many fronts. Every node you take removes a front.');
  if (s.peakTiles < 400 * k) tips.push('Your empire stayed small. Expand into wilderness early: more land means a higher troop cap and more income.');
  if (!tips.length) tips.push('The enemy out-grew you. Expand earlier, take resource sites, and build Habitats and Extractors with your minerals.');
  return tips.slice(0, 4);
}

export { borders };
