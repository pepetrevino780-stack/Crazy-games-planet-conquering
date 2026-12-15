import type { GameData, LocalizedText, Owner } from '../content/types';
import type { SimContext } from './context';
import type { GameState, WarResult } from './state';
import * as F from './formulas';
import { safehousePrice, soldierHeldMult } from './prices';
import {
  activeCrew,
  addMeter,
  addRespect,
  addSuspicion,
  blocksOwned,
  crewHasTrait,
  factionPerk,
  isEnemyFaction,
  now,
  pushNews,
  spend,
} from './helpers';
import { rand, randRange } from './rng';
import { noteWarSeen } from './letgo';
import { forceMult, guardMult, hurtInFight } from './squads';
import { addRivalStat, recordMove, rivalForFaction, rivalPhaseMult } from './rivals';

export function isAdjacentToPlayer(s: GameState, data: GameData, blockId: string): boolean {
  return !!data.block.get(blockId)?.neighbors.some((n) => s.blocks[n]?.owner === 'player');
}

/** Why a block can't be attacked right now, or null. */
export function attackBlockReason(s: GameState, data: GameData, blockId: string): string | null {
  const b = s.blocks[blockId];
  if (!b || !data.block.has(blockId)) return 'unknown';
  if (!s.flags.city_unlocked) return 'city_locked';
  if (b.owner === 'player') return 'own';
  if (b.owner === s.player.factionId) return 'family';
  if (!isAdjacentToPlayer(s, data, blockId)) return 'not_adjacent';
  if (s.war) return 'war_in_progress';
  if (s.soldiers <= 0) return 'no_soldiers';
  return null;
}

function attackTraitMult(s: GameState, data: GameData): number {
  let m = 1;
  if (crewHasTrait(s, 'Hothead')) m *= data.trait.get('Hothead')?.warStrengthMult ?? 1;
  if (crewHasTrait(s, 'Cautious')) m *= data.trait.get('Cautious')?.warStrengthMult ?? 1;
  return m;
}

function capoIn(s: GameState, district: string | undefined): boolean {
  return !!district && activeCrew(s).some((n) => n.role === 'capo' && n.districtId === district);
}

export function attackOdds(s: GameState, data: GameData, blockId: string, sent: number) {
  const def = data.block.get(blockId);
  const b = s.blocks[blockId];
  // Grades and full squads make each man count for more (0.4.0 §11).
  const att = F.attackStrength(
    sent * forceMult(s, data),
    s.meters.fear,
    factionPerk(s, data, 'attackMult', 1),
    capoIn(s, def?.district),
    attackTraitMult(s, data),
  );
  const dfn = F.defenseStrength(
    b?.defenders ?? 0,
    !!b?.safehouse,
    rivalPhaseMult(s, data, b?.owner ?? 'neutral'),
  );
  return { att, def: dfn, pWin: F.winProbability(att, dfn) };
}

export function startAttack(
  s: GameState,
  ctx: SimContext,
  blockId: string,
  sent: number,
  story = false,
): boolean {
  const data = ctx.data;
  const n = Math.floor(Math.min(sent, s.soldiers));
  if (n <= 0 || attackBlockReason(s, data, blockId)) return false;
  const odds = attackOdds(s, data, blockId, n);
  s.soldiers -= n;
  s.war = {
    blockId,
    attacker: 'player',
    defender: s.blocks[blockId].owner,
    sent: n,
    pWin: odds.pWin,
    startedMs: now(s),
    resolveAtMs: now(s) + data.city.war.durationMs,
    story,
  };
  s.week.wars += 1;
  ctx.events.push({ type: 'warStarted', blockId, playerAttacked: true });
  return true;
}

/** Heat, witnesses and the Shepherd's patience after any fight on a block (§11, §10). */
function warFallout(s: GameState, ctx: SimContext, blockId: string, previousOwner: Owner): void {
  const data = ctx.data;
  const def = data.block.get(blockId);
  const W = data.city.war;
  const busy = def?.busyness ?? 0;
  addSuspicion(s, 'cops', W.copsPerWar * (1 + busy));
  addSuspicion(s, 'da', W.daPerBusyness * busy);
  const loss = data.rival.get('shepherd')?.patienceLoss ?? {};
  if (busy >= 1) {
    if (rand(s) < W.witnessChance) s.flags.public_violence_recent = true;
    addRivalStat(s, ctx, 'shepherd', 'patience', -(loss.publicViolence ?? 0));
  }
  if (previousOwner === 'ferro' && s.player.factionId !== 'ferro') {
    addRivalStat(s, ctx, 'shepherd', 'patience', -(loss.enterHisDistrict ?? 0));
  }
}

export function resolveWar(s: GameState, ctx: SimContext): WarResult | null {
  const war = s.war;
  if (!war) return null;
  const data = ctx.data;
  const W = data.city.war;
  const def = data.block.get(war.blockId);
  const block = s.blocks[war.blockId];
  const won = rand(s) < war.pWin;
  noteWarSeen(s);
  const lossAtt = F.attackerLosses(war.sent, war.pWin, randRange(s, 0.7, 1.3));
  const lossDef = F.defenderLosses(block.defenders, war.pWin, randRange(s, 0.7, 1.3));
  const survivors = war.sent - lossAtt;
  let garrison = 0;
  let respect = 0;
  const previous = block.owner;
  if (won) {
    garrison = survivors > 0 ? Math.max(1, Math.min(survivors, Math.ceil(survivors * W.garrisonShare))) : 0;
    block.owner = 'player';
    block.defenders = garrison;
    block.safehouse = false;
    s.soldiers += survivors - garrison;
    respect = W.respectPerWin * (1 + (def?.busyness ?? 0));
    addRespect(s, data, respect);
    addMeter(s, 'fear', W.fearOnWin, data);
    s.stats.warsWon += 1;
    s.stats.blocksTaken += 1;
    const rival = rivalForFaction(s, data, previous);
    if (rival) rival.scars += 1;
    recordMove(s, ctx, previous, 'lost', war.blockId);
  } else {
    block.defenders = Math.max(0, block.defenders - lossDef);
    s.soldiers += survivors;
    addMeter(s, 'fear', W.fearOnLoss, data);
    s.stats.warsLost += 1;
  }
  hurtInFight(s, ctx, lossAtt, def?.name ?? war.blockId);
  warFallout(s, ctx, war.blockId, previous);
  const result: WarResult = {
    blockId: war.blockId,
    attacker: 'player',
    defender: war.defender,
    won,
    playerAttacked: true,
    pWin: war.pWin,
    lossesPlayer: lossAtt,
    lossesEnemy: lossDef,
    garrison,
    respect,
  };
  s.war = null;
  s.lastWar = result;
  const name = def?.name ?? war.blockId;
  pushNews(
    s,
    ctx,
    won
      ? { en: `NEW FACES RUN ${name.toUpperCase()}`, es: `CARAS NUEVAS MANDAN EN ${name.toUpperCase()}` }
      : {
          en: `BRAWL ON ${name.toUpperCase()}, NO ARRESTS`,
          es: `PELEA EN ${name.toUpperCase()}, SIN DETENIDOS`,
        },
  );
  ctx.events.push({ type: 'warResolved', result });
  ctx.events.push({ type: 'save' });
  return result;
}

/** How a family's hit on one of your blocks would go: the men it sends and its odds (also the threat marker). */
export function rivalHitOdds(
  s: GameState,
  data: GameData,
  attacker: Owner,
  blockId: string,
): { sent: number; pRival: number } | null {
  const def = data.block.get(blockId);
  const block = s.blocks[blockId];
  if (!def || block?.owner !== 'player') return null;
  const W = data.city.war;
  const neighborDef = def.neighbors
    .filter((n) => s.blocks[n]?.owner === attacker)
    .reduce((a, n) => a + s.blocks[n].defenders, 0);
  const A = data.factions.ai;
  const sent = Math.max(1, Math.round(neighborDef * A.attackSizeFromNeighbors) + A.attackSizeFlat);
  const muscle = Math.min(
    W.muscleDefenseCap,
    activeCrew(s).filter((n) => n.role === 'muscle').length * W.muscleDefenseBonus,
  );
  const capoDef = capoIn(s, def.district)
    ? Number(data.role.get('capo')?.effect.districtDefenseMult ?? 1.25)
    : 1;
  const att = F.attackStrength(sent, 0, rivalPhaseMult(s, data, attacker));
  const held = (block.defenders + muscle) * forceMult(s, data) * guardMult(s, data, blockId);
  const dfn = F.defenseStrength(held, block.safehouse, 1, capoDef);
  return { sent, pRival: F.winProbability(att, dfn) };
}

/** A rival family hits one of the player's blocks; resolved at once (§10 rival AI). */
export function rivalAttack(
  s: GameState,
  ctx: SimContext,
  attacker: Owner,
  blockId: string,
): WarResult | null {
  const data = ctx.data;
  s.week.wars += 1;
  const W = data.city.war;
  const def = data.block.get(blockId);
  const block = s.blocks[blockId];
  const odds = rivalHitOdds(s, data, attacker, blockId);
  if (!def || !odds || block?.owner !== 'player') return null;
  const { sent, pRival } = odds;
  const rivalWon = rand(s) < pRival;
  noteWarSeen(s);
  const lossDef = F.defenderLosses(block.defenders, pRival, randRange(s, 0.7, 1.3));
  const lossAtt = F.attackerLosses(sent, pRival, randRange(s, 0.7, 1.3));
  const lostDefenders = block.defenders;
  if (rivalWon) {
    block.owner = attacker;
    block.defenders = Math.max(1, sent - lossAtt);
    block.safehouse = false;
    s.stats.warsLost += 1;
  } else {
    block.defenders = Math.max(0, block.defenders - lossDef);
    addRespect(s, data, W.holdRespect);
    addMeter(s, 'fear', W.holdFear, data);
    s.stats.warsWon += 1;
  }
  hurtInFight(s, ctx, rivalWon ? lostDefenders : lossDef, def.name);
  const busy = def.busyness;
  addSuspicion(s, 'cops', W.copsPerWar * (1 + busy) * 0.5);
  const velvet = data.rival.get('velvet');
  if (attacker === 'bellini' && velvet?.heatSpillCops) addSuspicion(s, 'cops', velvet.heatSpillCops);
  if (busy >= 1 && rand(s) < W.witnessChance) s.flags.public_violence_recent = true;
  const result: WarResult = {
    blockId,
    attacker,
    defender: 'player',
    won: !rivalWon,
    playerAttacked: false,
    pWin: 1 - pRival,
    lossesPlayer: rivalWon ? lostDefenders : lossDef,
    lossesEnemy: lossAtt,
    garrison: rivalWon ? 0 : block.defenders,
    respect: rivalWon ? 0 : W.holdRespect,
  };
  s.lastWar = result;
  const fname = data.faction.get(attacker as never)?.name ?? ({ en: attacker } as LocalizedText);
  pushNews(
    s,
    ctx,
    rivalWon
      ? {
          en: `${fname.en.toUpperCase()} TAKE ${def.name.toUpperCase()}`,
          es: `${(fname.es ?? fname.en).toUpperCase()} TOMAN ${def.name.toUpperCase()}`,
        }
      : {
          en: `${def.name.toUpperCase()} HOLDS AFTER NIGHT OF TROUBLE`,
          es: `${def.name.toUpperCase()} RESISTE TRAS NOCHE DE PROBLEMAS`,
        },
  );
  s.queue.push({
    cardId: rivalWon ? 'ch1_rival_hit_lost' : 'ch1_rival_hit_held',
    dueDay: s.clock.day,
    context: { block: def.name, family: fname.en, family_es: fname.es ?? fname.en },
  });
  recordMove(s, ctx, attacker, rivalWon ? 'took' : 'attack', blockId);
  ctx.events.push({ type: 'warResolved', result });
  return result;
}

/** `{ war: { target: "adjacent_rival_block" } }` from a story card. */
export function storyWar(s: GameState, ctx: SimContext, target: string): boolean {
  const data = ctx.data;
  if (s.war || s.soldiers <= 0) {
    pushNews(s, ctx, {
      en: 'TENSION IN THE FLATS, STREETS QUIET',
      es: 'TENSIÓN EN LOS BAJOS, CALLES EN SILENCIO',
    });
    return false;
  }
  let candidates = Object.keys(s.blocks).filter(
    (id) => isEnemyFaction(s, s.blocks[id].owner) && isAdjacentToPlayer(s, data, id),
  );
  if (!candidates.length || target === 'adjacent_block') {
    candidates = Object.keys(s.blocks).filter(
      (id) =>
        s.blocks[id].owner !== 'player' &&
        s.blocks[id].owner !== s.player.factionId &&
        isAdjacentToPlayer(s, data, id),
    );
  }
  if (!candidates.length) return false;
  candidates.sort((a, b) => s.blocks[a].defenders - s.blocks[b].defenders || a.localeCompare(b));
  const sent = Math.max(1, Math.ceil(s.soldiers * data.city.war.storySendShare));
  return startAttack(s, ctx, candidates[0], sent, true);
}

export function soldierPrice(s: GameState, data: GameData): number {
  const S = data.economy.soldiers;
  // More ground to hold, dearer men (escalation.soldiers.perBlock).
  let mult = factionPerk(s, data, 'soldierCostMult', 1) * soldierHeldMult(s, data);
  for (const b of data.agencies.meters.greed.bonuses)
    if (b.soldierCostMult && s.meters.greed >= b.at) mult *= b.soldierCostMult;
  return F.soldierCost(s.soldiers, S.baseCost, S.growthDivisor, S.exponent, mult);
}

export function recruitSoldiers(s: GameState, ctx: SimContext, count: number): number {
  let n = 0;
  while (n < count) {
    const price = soldierPrice(s, ctx.data);
    if (!spend(s, price)) break;
    s.soldiers += 1;
    n += 1;
  }
  return n;
}

export function buildSafehouse(s: GameState, ctx: SimContext, blockId: string): boolean {
  const b = s.blocks[blockId];
  if (!b || b.owner !== 'player' || b.safehouse) return false;
  if (!spend(s, safehousePrice(s, ctx.data))) return false;
  b.safehouse = true;
  return true;
}

/** Move soldiers between the free pool and a block's defenders (delta > 0 reinforces). */
export function garrison(s: GameState, blockId: string, delta: number): boolean {
  const b = s.blocks[blockId];
  if (!b || b.owner !== 'player') return false;
  const d = delta > 0 ? Math.min(delta, s.soldiers) : -Math.min(-delta, b.defenders);
  if (!d) return false;
  b.defenders += d;
  s.soldiers -= d;
  return true;
}

export function playerBlockCount(s: GameState): number {
  return blocksOwned(s).length;
}
