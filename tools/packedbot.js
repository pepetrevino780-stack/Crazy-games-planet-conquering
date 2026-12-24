// Balance probe for packed worlds: a simple human-like player attacks its weakest
// neighbour whenever it has an army, and builds with spare minerals.
// Usage: node tools/packedbot.js <planet> [seeds] [seconds] [difficulty]
import { createBattle, advance, playerAttack, playerBuild, PLAYER } from '../js/sim/engine.js';
import { borderMap, maxTroops, buildCost } from '../js/sim/core.js';
import { newCampaign, playerLoadout } from '../js/progression.js';

const [,, id = 'vulkara', seeds = 2, secs = 900, difficulty = 'commander'] = process.argv;
for (let seed = 1; seed <= +seeds; seed++) {
  const s = createBattle(id, playerLoadout(newCampaign()), { seed, autoSpawn: true, packed: true, map: !process.env.OLDMAP, tutorial: false, difficulty });
  const me = s.factions[PLAYER], log = [];
  for (let t = 0; t < +secs && s.status === 'playing'; t += 4) {
    if (me.troops > maxTroops(s, me) * 0.45) {
      const near = [...(borderMap(s).get(PLAYER) || [])].filter(([o]) => !s.attacks.some(a => a.attacker === PLAYER && a.target === o));
      near.sort(([a], [b]) => (a ? s.factions[a].troops / Math.max(1, s.factions[a].tiles) : 0) - (b ? s.factions[b].troops / Math.max(1, s.factions[b].tiles) : 0));
      const o = near[0]?.[0];
      if (o !== undefined) {
        const cap = s.sites.find(x => x.faction === o && x.type === 'capital');
        const i = cap && s.owner[cap.y * s.w + cap.x] === o ? cap.y * s.w + cap.x : s.owner.indexOf(o);
        if (i < 0) { advance(s, 1); continue; }
        playerAttack(s, i, 0.5);
      }
    }
    const type = t % 8 ? 'extractor' : 'habitat';
    if (me.minerals > buildCost(s, PLAYER, type)) for (let k = 0; k < 200; k++) { const i = Math.floor(Math.random() * s.owner.length); if (s.owner[i] === PLAYER && playerBuild(s, type, i).ok) break; }
    if (t % 60 === 0) log.push(`${t}s ${me.tiles}t ${Math.round(me.troops)} e${s.factions[2].tiles} n${s.factions.filter(f => f && f.alive).length}`);
    advance(s, 4);
  }
  console.log(id, seed, s.status, Math.round(s.time), '|', log.join(' | '));
}
