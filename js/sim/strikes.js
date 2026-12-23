// Long-range strikes launched from a Launch Hive, and the Shield Domes that
// shoot them down. Flights are part of the simulation (deterministic, saved);
// everything you see of them is drawn by js/strikefx.js.
import { PLAYER, setOwner, notice, alive, mapScale, tileLocked, isCapitalSite, empActive } from './core.js';
import { isAllied, onPlayerAttack } from './diplomacy.js';
import { BUILDINGS } from '../campaign.js';

// level: the Launch Hive level it needs. Distances are in base tiles.
export const STRIKES = {
  missile: { key: 'F', name: 'Plasma Missile', label: 'Missile', level: 1, minerals: 200, energy: 0, radius: 4, speed: 34, reload: 14, desc: 'One hit anywhere on the planet. Vaporizes land, buildings and the troops on it.' },
  raid: { key: 'G', name: 'Saucer Raid', label: 'Saucers', level: 2, minerals: 380, energy: 15, radius: 3, speed: 27, reload: 24, bombs: 6, spacing: 4.2, desc: 'Three saucers drop a line of six bombs. Great for cutting a border open.' },
  nova: { key: 'V', name: 'Singularity', label: 'Black Hole', level: 3, minerals: 850, energy: 50, radius: 10, speed: 26, reload: 50, fuse: 1.5, desc: 'A black hole swallows a whole region, then detonates.' },
};
export const SCORCH_TIME = 45; // scorched ground costs 3x to settle meanwhile (core.js tileCost)
const DOME_RELOAD = 24;

export const domeRadius = (state, b) => (BUILDINGS.dome.radius + 2 * ((b.level || 1) - 1)) * mapScale(state);
export const strikeRadius = (state, kind) => STRIKES[kind].radius * mapScale(state);
const ownerOf = (state, b) => state.owner[b.y * state.w + b.x];

// The nearest hive that could launch `kind` at (x, y), or why none can.
export function strikeSource(state, owner, kind, x, y) {
  const spec = STRIKES[kind];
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
  if (!src.hive) return { ok: false, reason: src.reason };
  if (f.minerals < spec.minerals) return { ok: false, reason: 'minerals' };
  if (f.energy < spec.energy) return { ok: false, reason: 'energy' };
  f.minerals -= spec.minerals; f.energy -= spec.energy;
  const lin = mapScale(state), h = src.hive;
  h.reload = state.time + spec.reload;
  const dist = Math.max(1, Math.hypot(x - h.x, y - h.y));
  const lead = kind === 'raid' ? ((spec.bombs - 1) / 2) * spec.spacing * lin : 0;
  const s = {
    id: state.nextId++, kind, owner, target, x0: h.x, y0: h.y, x1: x, y1: y, dist, t: 0, bombs: 0,
    dur: kind === 'raid' ? Math.max(0.6, (dist - lead) / (spec.speed * lin)) : Math.max(1.2, dist / (spec.speed * lin)),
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
export function blast(state, owner, kind, cx, cy, r) {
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
      setOwner(state, i, 0);
      lost.set(o, (lost.get(o) || 0) + 1);
      tiles++;
    }
  }
  let killed = 0, mine = 0;
  for (const [o, n] of lost) {
    const f = state.factions[o], k = Math.min(f.troops, density.get(o) * n * 1.4);
    f.troops -= k; killed += k;
    f.attackedBy[owner] = state.time;
    if (o === PLAYER) { mine += k; state.stats.lost += n; }
  }
  const hit = b => (b.x - cx) ** 2 + (b.y - cy) ** 2 <= r * r && ownerOf(state, b) === 0;
  const razed = state.buildings.filter(hit).length;
  if (razed) state.buildings = state.buildings.filter(b => !hit(b));
  state.scorch = [...(state.scorch || []), { x: cx, y: cy, r, until: state.time + SCORCH_TIME, kind }].slice(-60);
  notice(state, 'blast', { strike: kind, owner, x: cx, y: cy, r, tiles, killed, razed, mine });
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
    if (!s.checked && s.t >= s.dur * 0.78) {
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
        blast(state, s.owner, 'raid', p.x, p.y, spec.radius * lin);
      }
      if (s.t >= s.dur + spec.bombs * spec.spacing / spec.speed + 1.4) done.add(s.id);
    } else if (s.t >= s.dur + (spec.fuse || 0)) {
      blast(state, s.owner, s.kind, s.x1, s.y1, spec.radius * lin);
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
