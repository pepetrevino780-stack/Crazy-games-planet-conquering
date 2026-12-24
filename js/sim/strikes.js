// Long-range strikes launched from a Launch Hive, and the Shield Domes that
// shoot them down. Flights are part of the simulation (deterministic, saved);
// everything you see of them is drawn by js/strikefx.js.
import { isLand } from '../world/themes.js';
import { PLAYER, world, setOwner, notice, alive, mapScale, tileLocked, isCapitalSite, empActive } from './core.js';
import { isAllied, onPlayerAttack } from './diplomacy.js';
import { BUILDINGS } from '../campaign.js';
import { hash2 } from '../world/noise.js';

// level: the Launch Hive level it needs. Distances are in base tiles.
// hit: share of the target's whole army each impact kills at least.
// shop: bought in the Bazaar (coins, or that many ads). orbital: fired from
// space, so it needs no hive, only energy and its own cooldown.
// hits/every: several impacts; effect: what an impact does (default: blast).
export const STRIKES = {
  missile: { key: 'F', name: 'Plasma Missile', label: 'Missile', level: 1, minerals: 200, energy: 0, radius: 4, hit: 0.06, speed: 34, reload: 14, desc: 'One hit anywhere on the planet. Vaporizes land, buildings and the troops on it.' },
  salvo: { key: 'P', name: 'Doomsday Salvo', label: 'Salvo', level: 1, minerals: 700, energy: 0, radius: 4, hit: 0.03, speed: 34, reload: 40, hits: 6, every: 0.32, spread: 15, desc: 'Six plasma missiles at once: a wall of mushroom clouds.' },
  raid: { key: 'G', name: 'Saucer Raid', label: 'Saucers', level: 2, minerals: 380, energy: 15, radius: 3, hit: 0.02, speed: 27, reload: 24, bombs: 6, spacing: 4.2, desc: 'Three saucers drop a line of six bombs. Great for cutting a border open.' },
  nova: { key: 'V', name: 'Singularity', label: 'Black Hole', level: 3, minerals: 850, energy: 50, radius: 10, hit: 0.2, speed: 26, reload: 50, fuse: 1.5, desc: 'A black hole swallows a whole region, then detonates.' },
  cluster: { key: 'B', name: 'Swarm Rockets', label: 'Swarm', level: 1, minerals: 320, energy: 0, radius: 2.4, hit: 0.012, speed: 34, reload: 18, hits: 9, every: 0.09, spread: 8.5, shop: { coins: 40, ads: 2 }, desc: 'Splits into nine rockets that pepper a wide area.' },
  cryo: { key: 'N', name: 'Cryo Bomb', label: 'Cryo', level: 1, minerals: 260, energy: 10, radius: 9, speed: 30, reload: 26, effect: 'freeze', shop: { coins: 55, ads: 3 }, desc: 'Freezes a region for 25 s: land there costs a third as much to conquer, and buildings shut down.' },
  spore: { key: 'M', name: 'Spore Pod', label: 'Spores', level: 2, minerals: 480, energy: 20, radius: 6, hit: 0.04, speed: 24, reload: 32, effect: 'infect', shop: { coins: 80, ads: 3 }, desc: 'Infects enemy land. Everything it touches becomes yours, buildings included.' },
  lance: { key: 'H', name: 'Solar Lance', label: 'Lance', orbital: true, minerals: 150, energy: 35, radius: 2.6, hit: 0.012, reload: 40, hits: 12, every: 0.14, spread: 13, shop: { coins: 70, ads: 3 }, desc: 'From orbit: a beam of sunfire carves a long line through enemy land. Shield Domes cannot stop it.' },
  meteor: { key: 'J', name: 'Meteor Storm', label: 'Meteors', orbital: true, minerals: 400, energy: 45, radius: 3.4, hit: 0.015, reload: 60, hits: 12, every: 0.3, spread: 14, shop: { coins: 110, ads: 4 }, desc: 'From orbit: twelve meteors rain on a huge area.' },
  abduct: { key: 'K', name: 'Mass Abduction', label: 'Abduct', orbital: true, minerals: 200, energy: 40, radius: 7, reload: 55, effect: 'abduct', shop: { coins: 90, ads: 4 }, desc: 'A mothership beams up a fifth of the target\'s army and drops it into yours.' },
};
export const SHOP_STRIKES = Object.keys(STRIKES).filter(k => STRIKES[k].shop);
export const FREEZE_TIME = 25;
// Planet-wide shots never take longer than this to arrive (hand-drawn worlds).
const MAX_FLIGHT = 6.5;
const ORBIT_DELAY = 1.3; // seconds from the order to the first impact

// Where and when each impact of a multi-hit strike lands (deterministic).
export function impactsOf(state, s) {
  const spec = STRIKES[s.kind], lin = mapScale(state), n = spec.hits || 1;
  if (n === 1) return [{ x: s.x1, y: s.y1, at: s.dur + (spec.fuse || 0) }];
  const a0 = hash2(s.id, 1, 17) * Math.PI;
  return Array.from({ length: n }, (_, k) => {
    let dx, dy;
    if (s.kind === 'lance') { const d = (k / (n - 1) - 0.5) * 2 * spec.spread; dx = Math.cos(a0) * d; dy = Math.sin(a0) * d; }
    else { const a = k * 2.4 + a0, r = spec.spread * Math.sqrt((k + 0.4) / n); dx = Math.cos(a) * r; dy = Math.sin(a) * r * 0.8; }
    // A salvo is not wasted on the sea: shots pull in towards the target.
    if (s.kind === 'salvo') {
      const t = world(state).terrain, land = f => { const x = Math.round(s.x1 + dx * lin * f), y = Math.round(s.y1 + dy * lin * f); return x >= 0 && y >= 0 && x < state.w && y < state.h && isLand(t[y * state.w + x]); };
      let f = 1;
      while (f > 0.2 && !land(f)) f -= 0.1;
      dx *= f; dy *= f;
    }
    return { x: Math.round(s.x1 + dx * lin), y: Math.round(s.y1 + dy * lin), at: s.dur + k * spec.every };
  });
}
export const SCORCH_TIME = 45; // scorched ground costs 3x to settle meanwhile (core.js tileCost)
const DOME_RELOAD = 24;

export const domeRadius = (state, b) => (BUILDINGS.dome.radius + 2 * ((b.level || 1) - 1)) * mapScale(state);
export const strikeRadius = (state, kind) => STRIKES[kind].radius * mapScale(state);
const ownerOf = (state, b) => state.owner[b.y * state.w + b.x];

// The nearest hive that could launch `kind` at (x, y), or why none can.
export function strikeSource(state, owner, kind, x, y) {
  const spec = STRIKES[kind];
  if (owner === PLAYER && spec.shop && !(state.factions[PLAYER].arsenal || []).includes(kind)) return { reason: 'notOwned' };
  if (spec.orbital) {
    const left = (state.cooldowns[kind] || 0) - state.time;
    return left > 0 ? { reason: 'reloading', left } : { orbital: true };
  }
  const hives = state.buildings.filter(b => b.type === 'silo' && ownerOf(state, b) === owner);
  if (!hives.length) return { reason: 'noHive' };
  const fit = hives.filter(b => (b.level || 1) >= spec.level);
  if (!fit.length) return { reason: 'hiveLevel' };
  const ready = fit.filter(b => (b.reload || 0) <= state.time && !empActive(state, b));
  if (!ready.length) return { reason: 'reloading', left: Math.min(...fit.map(b => Math.max((b.reload || 0) - state.time, (b.emp || 0) - state.time, 0))) };
  ready.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
  return { hive: ready[0] };
}

export function launchStrike(state, owner, kind, i) {
  const spec = STRIKES[kind], f = state.factions[owner];
  if (!spec || !alive(f) || i < 0 || i >= state.owner.length) return { ok: false, reason: 'invalid' };
  const x = i % state.w, y = (i - x) / state.w, target = state.owner[i];
  if (!target || target === owner) return { ok: false, reason: 'target' };
  if (isAllied(state, owner, target)) return { ok: false, reason: 'allied' };
  if (tileLocked(state, i)) return { ok: false, reason: 'shielded' };
  const src = strikeSource(state, owner, kind, x, y);
  if (!src.hive && !src.orbital) return { ok: false, reason: src.reason };
  if (f.minerals < spec.minerals) return { ok: false, reason: 'minerals' };
  if (f.energy < spec.energy) return { ok: false, reason: 'energy' };
  f.minerals -= spec.minerals; f.energy -= spec.energy;
  const lin = mapScale(state), h = src.hive || { x, y: Math.max(0, y - 40) };
  if (src.hive) h.reload = state.time + spec.reload; else state.cooldowns[kind] = state.time + spec.reload * (f.cooldown || 1);
  const dist = Math.max(1, Math.hypot(x - h.x, y - h.y));
  const lead = kind === 'raid' ? ((spec.bombs - 1) / 2) * spec.spacing * lin : 0;
  const s = {
    id: state.nextId++, kind, owner, target, x0: h.x, y0: h.y, x1: x, y1: y, dist, t: 0, bombs: 0,
    dur: spec.orbital ? ORBIT_DELAY : kind === 'raid' ? Math.max(0.6, (dist - lead) / (spec.speed * lin)) : Math.max(1.2, Math.min(state.map ? MAX_FLIGHT : Infinity, dist / (spec.speed * lin))),
  };
  state.strikes = [...(state.strikes || []), s];
  state.factions[target].attackedBy[owner] = state.time;
  if (owner === PLAYER) { onPlayerAttack(state, target); state.flags['strike_' + kind] = true; }
  notice(state, 'launch', { strike: kind, owner, target, x: h.x, y: h.y, tx: x, ty: y });
  return { ok: true };
}

// Where bomb k of a raid falls: a line along the direction of flight.
export function bombPoint(state, s, k) {
  const spec = STRIKES.raid, ux = (s.x1 - s.x0) / s.dist, uy = (s.y1 - s.y0) / s.dist;
  const d = (k - (spec.bombs - 1) / 2) * spec.spacing * mapScale(state);
  return { x: Math.round(s.x1 + ux * d), y: Math.round(s.y1 + uy * d) };
}

// Blow a hole: the land becomes scorched wilderness, its garrison and
// buildings are gone. Capitals stand (they must be stormed), the attacker
// and its allies are spared.
export function blast(state, owner, kind, cx, cy, r, aimed = 0) {
  const spec = STRIKES[kind], infect = spec.effect === 'infect';
  const R = Math.ceil(r), density = new Map(), lost = new Map();
  let tiles = 0;
  for (let y = Math.max(0, cy - R); y <= Math.min(state.h - 1, cy + R); y++) {
    for (let x = Math.max(0, cx - R); x <= Math.min(state.w - 1, cx + R); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
      const i = y * state.w + x, o = state.owner[i];
      if (!o || o === owner || isAllied(state, owner, o) || tileLocked(state, i)) continue;
      if (state.sites.some(s => isCapitalSite(s) && s.x === x && s.y === y)) continue;
      const f = state.factions[o];
      if (!density.has(o)) density.set(o, f.troops / Math.max(1, f.tiles));
      if (f.tiles <= 1) continue;
      setOwner(state, i, infect ? owner : 0);
      lost.set(o, (lost.get(o) || 0) + 1);
      tiles++;
    }
  }
  let killed = 0, mine = 0;
  // A hit always hurts, even where the ground was already burnt.
  if (aimed && !lost.has(aimed) && alive(state.factions[aimed]) && !isAllied(state, owner, aimed)) { lost.set(aimed, 0); density.set(aimed, 0); }
  for (const [o, n] of lost) {
    const f = state.factions[o], k = Math.min(f.troops, Math.max(density.get(o) * n * 1.4, f.troops * (spec.hit || 0)));
    f.troops -= k; killed += k;
    f.attackedBy[owner] = state.time;
    if (o === PLAYER) { mine += k; state.stats.lost += n; }
  }
  if (infect) { notice(state, 'blast', { strike: kind, owner, x: cx, y: cy, r, tiles, killed, razed: 0, mine }); return; }
  const hit = b => (b.x - cx) ** 2 + (b.y - cy) ** 2 <= r * r && ownerOf(state, b) === 0;
  const razed = state.buildings.filter(hit).length;
  if (razed) state.buildings = state.buildings.filter(b => !hit(b));
  state.scorch = [...(state.scorch || []), { x: cx, y: cy, r, until: state.time + SCORCH_TIME, kind }].slice(-60);
  notice(state, 'blast', { strike: kind, owner, x: cx, y: cy, r, tiles, killed, razed, mine });
}

function freeze(state, s, r) {
  state.frozen = [...(state.frozen || []).filter(z => z.until > state.time), { x: s.x1, y: s.y1, r, until: state.time + FREEZE_TIME, owner: s.owner }];
  for (const b of [...state.sites, ...state.buildings]) if (!isCapitalSite(b) && ownerOf(state, b) !== s.owner && Math.hypot(b.x - s.x1, b.y - s.y1) <= r) b.emp = state.time + FREEZE_TIME;
  notice(state, 'blast', { strike: 'cryo', owner: s.owner, x: s.x1, y: s.y1, r, tiles: 0, killed: 0, razed: 0, mine: 0 });
}

function abduct(state, s) {
  const f = state.factions[s.target], me = state.factions[s.owner];
  if (!alive(f) || !alive(me)) return;
  const n = f.troops * 0.2;
  f.troops -= n; me.troops += n;
  notice(state, 'abducted', { owner: s.owner, target: s.target, x: s.x1, y: s.y1, troops: Math.round(n) });
}

function interceptor(state, s) {
  return state.buildings.find(b => {
    const o = ownerOf(state, b);
    return b.type === 'dome' && o && o !== s.owner && !isAllied(state, o, s.owner) && (b.reload || 0) <= state.time && !empActive(state, b)
      && Math.hypot(b.x - s.x1, b.y - s.y1) <= domeRadius(state, b);
  });
}

export function advanceStrikes(state, dt) {
  if (!state.strikes || !state.strikes.length) return;
  const lin = mapScale(state), done = new Set();
  for (const s of state.strikes) {
    const spec = STRIKES[s.kind];
    s.t += dt;
    if (!spec.orbital && !s.checked && s.t >= s.dur * 0.78) {
      s.checked = true;
      const d = interceptor(state, s);
      if (d) {
        d.reload = state.time + DOME_RELOAD / (d.level || 1);
        done.add(s.id);
        notice(state, 'intercepted', { strike: s.kind, id: s.id, owner: s.owner, by: ownerOf(state, d), x: d.x, y: d.y, tx: s.x1, ty: s.y1 });
        continue;
      }
    }
    if (s.kind === 'raid') {
      while (s.bombs < spec.bombs && s.t >= s.dur + s.bombs * spec.spacing / spec.speed) {
        const p = bombPoint(state, s, s.bombs++);
        blast(state, s.owner, 'raid', p.x, p.y, spec.radius * lin, s.target);
      }
      if (s.t >= s.dur + spec.bombs * spec.spacing / spec.speed + 1.4) done.add(s.id);
    } else if (spec.hits) {
      const list = impactsOf(state, s);
      while (s.bombs < list.length && s.t >= list[s.bombs].at) { const p = list[s.bombs++]; blast(state, s.owner, s.kind, p.x, p.y, spec.radius * lin, s.target); }
      if (s.bombs >= list.length) done.add(s.id);
    } else if (s.t >= s.dur + (spec.fuse || 0)) {
      if (spec.effect === 'freeze') freeze(state, s, spec.radius * lin);
      else if (spec.effect === 'abduct') { if (!s.taken) { s.taken = true; abduct(state, s); } if (s.t < s.dur + 2.2) continue; }
      else blast(state, s.owner, s.kind, s.x1, s.y1, spec.radius * lin, s.target);
      done.add(s.id);
    } else if (spec.fuse && !s.open && s.t >= s.dur) { s.open = true; notice(state, 'singularity', { x: s.x1, y: s.y1, owner: s.owner }); }
  }
  if (done.size) state.strikes = state.strikes.filter(s => !done.has(s.id));
}

// Enemy commanders aim at one of the player's buildings.
export function aiStrikeTarget(state, fid, rand) {
  const list = state.buildings.filter(b => ownerOf(state, b) === PLAYER);
  if (!list.length) return -1;
  const b = list[Math.floor(rand() * list.length)];
  return b.y * state.w + b.x;
}
