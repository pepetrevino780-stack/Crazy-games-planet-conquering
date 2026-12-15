// Muscle grades and squads (0.4.0 §11, crew.json "muscle"). Each Muscle hire rolls a grade with the seeded RNG
// (cash only: a "top dollar" hire pays double for better odds). The grade multiplies the soldiers that hire
// brought; every five Muscle form a squad whose men fight harder and whose posted block holds better. Squads
// form and refill here, after every hire, departure, promotion and new day.
import type { GameData, GradeId } from '../content/types';
import type { SimContext } from './context';
import type { GameState, NpcState, Squad } from './state';
import * as F from './formulas';
import { activeCrew, blocksOwned, effectiveRank, npcName, pushNews } from './helpers';
import { pick, rand } from './rng';

export function gradeDef(data: GameData, id: GradeId | undefined) {
  const G = data.crew.muscle.grades;
  return G.find((g) => g.id === (id ?? 'regular')) ?? G[0];
}

/** The odds a hire would roll right now (shown on the hire screen; never the result). */
export function hireOdds(s: GameState, data: GameData, topDollar: boolean): [number, number, number] {
  const M = data.crew.muscle;
  return F.gradeOdds(topDollar ? M.odds.topDollar : M.odds.regular, effectiveRank(s), M.rankShift);
}

/** Rolls a new Muscle's grade, and a heavy hitter's trait (why they hit that hard). */
export function rollGrade(s: GameState, data: GameData, npc: NpcState, topDollar: boolean): GradeId {
  const M = data.crew.muscle;
  const grade = M.grades[F.rollGradeIndex(hireOdds(s, data, topDollar), rand(s))].id;
  npc.grade = grade;
  if (grade === 'heavy' && M.heavyTraits.length) npc.traits = [...npc.traits, pick(s, M.heavyTraits)];
  return grade;
}

export function maxSquads(s: GameState, data: GameData): number {
  const by = data.crew.muscle.squad.maxByRank;
  const r = effectiveRank(s);
  const keys = Object.keys(by)
    .map(Number)
    .filter((k) => k <= r);
  return keys.length ? by[String(Math.max(...keys))] : 0;
}

/** Muscle on the crew who can stand in a squad (active or in jail; not gone). */
function muscle(s: GameState): NpcState[] {
  return s.crew
    .map((id) => s.npcs[id])
    .filter(
      (n): n is NpcState => !!n && n.role === 'muscle' && (n.status === 'active' || n.status === 'jailed'),
    );
}

/** Best grade first, then the most loyal, then the longest on the crew. */
function rankOrder(data: GameData): (a: NpcState, b: NpcState) => number {
  return (a, b) =>
    gradeDef(data, b.grade).mult - gradeDef(data, a.grade).mult ||
    b.loyalty - a.loyalty ||
    (a.hiredDay ?? 0) - (b.hiredDay ?? 0) ||
    a.id.localeCompare(b.id);
}

/** Drops who left, refills short squads from Muscle without one, forms new squads up to the rank's limit. */
export function settleSquads(s: GameState, data: GameData): void {
  const size = data.crew.muscle.squad.size;
  const all = muscle(s);
  const ids = new Set(all.map((n) => n.id));
  let squads = (s.squads ?? []).map((q) => ({ ...q, members: q.members.filter((id) => ids.has(id)) }));
  squads = squads.filter((q) => q.members.length);
  const placed = new Set(squads.flatMap((q) => q.members));
  // Earliest hires first, so a squad keeps the men it had and new hires fill the gaps.
  const free = all
    .filter((n) => !placed.has(n.id))
    .sort((a, b) => (a.hiredDay ?? 0) - (b.hiredDay ?? 0) || a.id.localeCompare(b.id));
  for (const q of squads) while (q.members.length < size && free.length) q.members.push(free.shift()!.id);
  while (free.length >= size && squads.length < maxSquads(s, data)) {
    s.counters.squad = (s.counters.squad ?? 0) + 1;
    squads.push({
      id: `squad_${s.counters.squad}`,
      members: free.splice(0, size).map((n) => n.id),
      chief: '',
    });
  }
  const owned = new Set(blocksOwned(s));
  for (const q of squads) {
    // A chief the player picked keeps the job while in the squad; otherwise the best man leads.
    if (!q.members.includes(q.chief)) q.picked = false;
    if (!q.picked) q.chief = [...q.members].sort((a, b) => rankOrder(data)(s.npcs[a], s.npcs[b]))[0];
    if (q.post && !owned.has(q.post)) q.post = undefined;
  }
  s.squads = squads;
}

export function squadOf(s: GameState, npcId: string): Squad | undefined {
  return s.squads?.find((q) => q.members.includes(npcId));
}

/** A squad works as one (and earns its bonus) with a full roster of active members. */
export function squadActive(s: GameState, data: GameData, q: Squad): boolean {
  return q.members.filter((id) => s.npcs[id]?.status === 'active').length >= data.crew.muscle.squad.size;
}

/** "Rizzo's boys": the chief's last name. */
export function squadName(s: GameState, data: GameData, q: Squad, lang: 'en' | 'es'): string {
  const full = npcName(s, data, q.chief);
  const last = full.split(' ').pop() ?? full;
  const T = data.crew.muscle.squad.name;
  return (T[lang] ?? T.en).replace('{name}', last);
}

/** How hard one Muscle's men hit: the men they brought × grade × (full squad bonus). */
export function memberStrength(s: GameState, data: GameData, npc: NpcState): number {
  const brought = npc.brought ?? Number(data.role.get('muscle')?.effect.soldiers ?? 0);
  const q = squadOf(s, npc.id);
  const bonus = q && squadActive(s, data, q) ? 1 + data.crew.muscle.squad.strengthBonus : 1;
  return brought * gradeDef(data, npc.grade).mult * bonus;
}

export function squadStrength(s: GameState, data: GameData, q: Squad): number {
  return q.members.reduce((a, id) => a + (s.npcs[id] ? memberStrength(s, data, s.npcs[id]) : 0), 0);
}

/** Strength per man of the whole force (free soldiers and defenders): what grades and squads add to a fight. */
export function forceMult(s: GameState, data: GameData): number {
  const men = s.soldiers + blocksOwned(s).reduce((a, id) => a + s.blocks[id].defenders, 0);
  const fighters = activeCrew(s).filter((n) => n.role === 'muscle');
  const def = Number(data.role.get('muscle')?.effect.soldiers ?? 0);
  const brought = fighters.reduce((a, n) => a + (n.brought ?? def), 0);
  const strength = fighters.reduce((a, n) => a + memberStrength(s, data, n), 0);
  return F.forceQuality(men, brought, strength);
}

/** +10% defense on a block a full squad guards. */
export function guardMult(s: GameState, data: GameData, blockId: string): number {
  const q = s.squads?.find((x) => x.post === blockId && squadActive(s, data, x));
  return q ? 1 + data.crew.muscle.squad.guardDefenseBonus : 1;
}

/** A loyal squad chief, ready to be made a capo when a seat opens. */
export function capoMaterial(s: GameState, data: GameData, q: Squad): boolean {
  return (s.npcs[q.chief]?.loyalty ?? 0) >= data.crew.muscle.capoLoyalty;
}

export function setSquadChief(s: GameState, squadId: string, npcId: string): boolean {
  const q = s.squads?.find((x) => x.id === squadId);
  if (!q || !q.members.includes(npcId)) return false;
  q.chief = npcId;
  q.picked = true;
  return true;
}

export function postSquad(s: GameState, squadId: string, blockId: string | null): boolean {
  const q = s.squads?.find((x) => x.id === squadId);
  if (!q) return false;
  if (blockId && s.blocks[blockId]?.owner !== 'player') return false;
  // One squad per block: posting here moves any other squad off it.
  for (const x of s.squads ?? []) if (blockId && x.post === blockId) x.post = undefined;
  q.post = blockId ?? undefined;
  return true;
}

/**
 * Men lost in a fight can take Muscle with them: each lost soldier has hurtPerSoldierLost chance to put one
 * hired Muscle out of the crew (hurt, off-screen). Fights only run in active play, so this never lands offline.
 */
export function hurtInFight(s: GameState, ctx: SimContext, lost: number, blockName: string): string[] {
  const M = ctx.data.crew.muscle;
  const out: string[] = [];
  for (let i = 0; i < lost; i++) {
    if (rand(s) >= M.hurtPerSoldierLost) continue;
    // Story characters (the heir's Sal) are never written out by a random fight: only hires can be.
    const left = activeCrew(s).filter((n) => n.role === 'muscle' && n.generated && !out.includes(n.id));
    if (!left.length) break;
    out.push(pick(s, left).id);
  }
  for (const id of out) {
    const npc = s.npcs[id];
    s.crew = s.crew.filter((x) => x !== id);
    npc.status = 'gone';
    npc.role = undefined;
    npc.tags.push({ tag: 'hurt_in_war' });
    const name = npcName(s, ctx.data, id);
    const H = M.hurtHeadline;
    pushNews(s, ctx, {
      en: H.en.replace('{name}', name).replace('{block}', blockName),
      es: (H.es ?? H.en).replace('{name}', name).replace('{block}', blockName),
    });
    ctx.events.push({ type: 'crew', kind: 'hurt', npcId: id });
  }
  if (out.length) settleSquads(s, ctx.data);
  return out;
}
