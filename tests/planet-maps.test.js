// The planets' own continents (js/world/continents.js) and the strikes on them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONTINENTS, MAP_SIZE } from '../js/world/continents.js';
import { PLANETS } from '../js/campaign.js';
import { THEME_IDS, isLand } from '../js/world/themes.js';
import { generateWorld } from '../js/world/generate.js';
import { createBattle, advance, serialize, deserialize, PLAYER } from '../js/sim/engine.js';
import { world } from '../js/sim/core.js';
import { launchStrike, impactsOf } from '../js/sim/strikes.js';
import { newCampaign, playerLoadout } from '../js/progression.js';

const [W, H] = MAP_SIZE;
const battle = (id, opts = {}) => createBattle(id, playerLoadout(newCampaign()), { seed: 7, autoSpawn: true, packed: true, map: true, tutorial: false, ...opts });

test('every planet has its own continents, all named and always the same shape', () => {
  assert.deepEqual(Object.keys(CONTINENTS).sort(), [...THEME_IDS].sort());
  const shapes = new Set();
  for (const p of PLANETS) {
    const w = generateWorld({ theme: p.theme, seed: p.seed, width: W, height: H, map: true });
    const names = CONTINENTS[p.theme].lands.map(l => l[0]);
    assert.deepEqual(w.continents.map(c => c.name).sort(), [...names].sort(), p.id);
    assert.equal(w.continents[0].name, names[0], `${p.id}: the first continent is the biggest`);
    // Another seed moves the details, not the geography.
    const o = generateWorld({ theme: p.theme, seed: p.seed + 500, width: W, height: H, map: true });
    let same = 0, n = 0;
    for (let i = 0; i < w.terrain.length; i += 7) { n++; if (isLand(w.terrain[i]) === isLand(o.terrain[i])) same++; }
    assert.ok(same / n > 0.85, `${p.id}: ${(same / n).toFixed(2)} alike`);
    shapes.add(w.landCount);
  }
  assert.equal(shapes.size, 5);
});

test('planet maps hold about a hundred nations, on every continent, and survive a save', () => {
  const s = battle('vulkara'), w = world(s);
  assert.deepEqual([s.w, s.h], MAP_SIZE);
  const nations = s.factions.filter(f => f && f.kind === 'nation');
  assert.ok(nations.length >= 90, `${nations.length} nations`);
  const settled = new Set(s.sites.filter(x => x.type === 'capital').map(x => w.comp[x.y * s.w + x.x]));
  for (const c of w.continents) assert.ok(settled.has(c.id), `${c.name} is inhabited`);
  const back = deserialize(serialize(s));
  assert.equal(back.map, 1);
  assert.deepEqual(world(back).terrain, w.terrain);
});

test('random worlds are still there, apart from the planet maps', () => {
  const s = createBattle('skirmish', playerLoadout(newCampaign()), { seed: 7, autoSpawn: true, packed: true, theme: 'vulkara', worldSeed: 11 });
  assert.ok(!s.map && s.w < W);
  const own = createBattle('skirmish', playerLoadout(newCampaign()), { seed: 7, autoSpawn: true, packed: true, map: true, theme: 'vulkara', worldSeed: 11 });
  assert.deepEqual([own.w, own.h], MAP_SIZE);
});

test('a salvo crosses the planet in seconds and all six shots hit land', () => {
  const s = battle('noctyra'), cap = s.sites.find(x => x.id === 'player-capital'), e = s.sites.find(x => x.id === 'enemy-capital');
  s.buildings.push({ id: 900, type: 'silo', x: cap.x, y: cap.y, level: 1 });
  s.factions[PLAYER].minerals = 5000;
  assert.ok(launchStrike(s, PLAYER, 'salvo', e.y * s.w + e.x + 6).ok);
  const shot = s.strikes[0], hits = impactsOf(s, shot);
  assert.ok(shot.dur <= 6.5);
  assert.equal(hits.length, 6);
  for (const h of hits) assert.ok(isLand(world(s).terrain[h.y * s.w + h.x]));
});

test('nations never bring the ruler down: the last battle is the player\'s', () => {
  const s = battle('noctyra', { seed: 1 }), id = s.factions.find(f => f && f.kind === 'enemy').id;
  for (let t = 0; t < 120; t += 4) {
    advance(s, 4);
    assert.ok(!s.attacks.some(a => a.target === id && s.factions[a.attacker].kind === 'nation'), `at ${t} s`);
  }
  assert.ok(s.factions[id].alive);
});
