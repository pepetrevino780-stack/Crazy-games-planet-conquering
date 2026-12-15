// The sim's player bots (npm run sim -- --bot greedy|casual). "greedy" is the reference normal player of SPEC
// §5.10 (best payback first, clicks a lot early, answers fast); "casual" clicks less, looks in every 5 s, answers
// slowly and buys the cheapest good-enough thing. Both answer the tip-off messenger (docs/RETENTION.md A1).
import type { GameData } from '../src/content/types';
import type { GameState } from '../src/sim/state';
import type { Action } from '../src/sim/reducer';
import { computeEconomy, nextUpgradeCost, quoteBuy } from '../src/sim/economy';
import { nextClickUpgrade } from '../src/sim/hustle';
import { attackOdds, attackBlockReason, soldierPrice } from '../src/sim/turf';
import { optionAllowed } from '../src/sim/storylets/visits';
import { bribeCost } from '../src/sim/meters';
import { blocksOwned } from '../src/sim/helpers';
import { roleUnlocked } from '../src/sim/crew';
import { greaseCost } from '../src/sim/tipoff';
import { officeStage, projectCost, projectLock, projectsAt } from '../src/sim/office';
import type { SimContext } from '../src/sim/context';

export type BotKind = 'greedy' | 'casual';

export interface BotProfile {
  /** Sim steps (100 ms) between two looks at the game. */
  thinkEvery: number;
  /** Clicks per second at a given minute of play (baseCps comes from --cps). */
  cps: (mins: number, baseCps: number) => number;
  readMs: number;
  resultMs: number;
  altPick: number;
  buysPerLook: number;
  buySlack: number;
  buyCheapest: boolean;
  turfAt: number;
  turfOdds: number;
  bribeAt: number;
  bribeMaxLevel: number;
  bribeCashPct: number;
  hireCashPct: number;
  /** Fix the office (0.4.0 §9) when the next project costs under this share of cash. */
  repairCashPct: number;
}

export const BOTS: Record<BotKind, BotProfile> = {
  greedy: {
    thinkEvery: 10,
    cps: (m, base) => (m < 20 ? base : m < 60 ? 1 : 0.3),
    readMs: 6000,
    resultMs: 9000,
    altPick: 0.35,
    buysPerLook: 20,
    buySlack: 1.6,
    buyCheapest: false,
    turfAt: 0.75,
    turfOdds: 0.75,
    bribeAt: 45,
    bribeMaxLevel: 2,
    bribeCashPct: 0.2,
    hireCashPct: 0.1,
    repairCashPct: 0.4,
  },
  casual: {
    thinkEvery: 50,
    cps: (m) => (m < 10 ? 1.5 : m < 30 ? 0.3 : 0.05),
    readMs: 20000,
    resultMs: 12000,
    altPick: 0.2,
    buysPerLook: 2,
    buySlack: 2.5,
    buyCheapest: true,
    turfAt: 0.9,
    turfOdds: 0.8,
    bribeAt: 60,
    bribeMaxLevel: 1,
    bribeCashPct: 0.1,
    hireCashPct: 0.05,
    repairCashPct: 0.4,
  },
};

export interface BotEnv {
  s: GameState;
  ctx: SimContext;
  data: GameData;
  act: (a: Action) => boolean;
  rand: () => number;
  faction: 'ferro' | 'bellini';
}

function visits(env: BotEnv, P: BotProfile): void {
  const { s, data, act, rand } = env;
  for (const target of ['office', 'encounter'] as const) {
    const v = target === 'office' ? s.visits.current : s.places.encounter;
    if (!v) continue;
    const age = s.clock.activeMs - v.startedMs;
    if (v.empty) act({ type: 'leavePlace' });
    else if (v.stage === 'waiting' && age > P.readMs) {
      const card = data.card.get(v.cardId)!;
      const allowed = card.options.map((_, k) => k).filter((k) => optionAllowed(s, data, card, k));
      // The family offer joins the family asked for (--faction), so both families' paths get simulated.
      const joins = allowed.find((k) =>
        card.options[k].effects.some((e) => 'setFaction' in e && e.setFaction === env.faction),
      );
      const pick =
        joins ??
        (allowed.length > 1 && rand() < P.altPick
          ? allowed[1 + Math.floor(rand() * (allowed.length - 1))]
          : allowed[0]);
      if (pick !== undefined) act({ type: 'chooseOption', target, index: pick });
    } else if (v.stage === 'result' && age > P.readMs + P.resultMs) act({ type: 'dismissVisit', target });
  }
}

type Econ = ReturnType<typeof computeEconomy>;

// The economy is read once per look (as a player reads the screen), so a look's later buys use its first numbers.
function buy(env: BotEnv, P: BotProfile, econ: Econ): void {
  const { s, data, act } = env;
  for (let n = 0; n < P.buysPerLook; n++) {
    const opts: { ratio: number; cost: number; a: Action }[] = [];
    for (const row of econ.rows) {
      if (!row.unlocked) continue;
      const q = quoteBuy(s, data, row.def.id, 1);
      const per = row.def.baseIncome * Math.pow(2, row.upgrades) * row.mult;
      if (q.count > 0 || q.reason === 'cash')
        opts.push({ ratio: q.cost / per, cost: q.cost, a: { type: 'buyBusiness', id: row.def.id, mode: 1 } });
      const uc = nextUpgradeCost(s, data, row.def.id);
      if (uc !== null && row.gross > 0)
        opts.push({ ratio: uc / row.gross, cost: uc, a: { type: 'buyUpgrade', id: row.def.id } });
    }
    // The Hustle row sells one tier at a time, in order.
    const u = nextClickUpgrade(s, data);
    if (u && u.cost < s.cash * 0.25)
      opts.push({ ratio: 0, cost: u.cost, a: { type: 'buyClickUpgrade', id: u.id } });
    if (!opts.length) return;
    opts.sort((a, b) => a.ratio - b.ratio);
    const best = opts[0].ratio;
    const ok = opts.filter((o) => o.cost <= s.cash && o.ratio <= best * P.buySlack);
    if (P.buyCheapest) ok.sort((a, b) => a.cost - b.cost);
    if (!ok.length || !act(ok[0].a)) return;
  }
}

function turf(env: BotEnv, P: BotProfile, econ: Econ): void {
  const { s, data, act } = env;
  if (!s.flags.city_unlocked || s.war || econ.lotsUsed < econ.capacity * P.turfAt) return;
  const targets = Object.keys(s.blocks)
    .filter((id) => !attackBlockReason(s, data, id) || attackBlockReason(s, data, id) === 'no_soldiers')
    .sort((a, b) => s.blocks[a].defenders - s.blocks[b].defenders);
  const t = targets[0];
  if (!t) return;
  let need = 1;
  while (need < 200 && attackOdds(s, data, t, need).pWin < P.turfOdds) need++;
  if (s.soldiers < need) {
    const price = soldierPrice(s, data);
    if (price * (need - s.soldiers) < s.cash * 0.5)
      act({ type: 'recruitSoldiers', count: need - s.soldiers });
  }
  if (s.soldiers >= need) act({ type: 'startAttack', blockId: t, soldiers: need });
}

function upkeep(env: BotEnv, P: BotProfile, econ: Econ): void {
  const { s, data, act } = env;
  for (const a of ['cops', 'vice', 'da'] as const) {
    const next = s.bribes[a].level + 1;
    if (
      s.suspicion[a] > P.bribeAt &&
      s.bribes[a].level < P.bribeMaxLevel &&
      bribeCost(s, data, a, next) < s.cash * P.bribeCashPct
    )
      act({ type: 'payBribe', agency: a, level: next });
  }
  const crewCap = 2 + s.player.rankIndex * 2 + blocksOwned(s).length / 4;
  // Whichever of the two it has fewer of first, so Muscle lost in fights get replaced and squads fill (0.4.0 §11).
  const have = (role: string) => s.crew.filter((id) => s.npcs[id]?.role === role).length;
  for (const role of ['earner', 'muscle'].sort((a, b) => have(a) - have(b))) {
    const r = data.role.get(role)!;
    if (
      s.crew.length < crewCap &&
      roleUnlocked(s, data, role) &&
      r.hireCost < s.cash * P.hireCashPct &&
      r.wagePerDay * 3 < econ.netPerSec * 120
    )
      act({ type: 'hireCrew', roleId: role });
  }
  if (s.lifestyle.pets && s.meters.anxiety > 70) act({ type: 'doActivity', id: 'church' });
}

/** Fixes the office one project at a time, cheapest first: rank gates need the stage (0.4.0 §9). */
function repairs(env: BotEnv, P: BotProfile): void {
  const { s, data, act } = env;
  const open = projectsAt(data, officeStage(s, data))
    .filter((p) => !projectLock(s, data, p))
    .sort((a, b) => projectCost(s, data, a) - projectCost(s, data, b));
  const p = open[0];
  if (p && projectCost(s, data, p) < s.cash * P.repairCashPct) act({ type: 'repairOffice', id: p.id });
}

/** The tip-off messenger: greedy greases a palm when it is cheap, otherwise both bots lie low. */
function tipoff(env: BotEnv, kind: BotKind): void {
  const { s, ctx, act } = env;
  if (!s.retention?.tipoff) return;
  const cost = greaseCost(s, ctx);
  act({ type: 'answerTipoff', choice: kind === 'greedy' && cost < s.cash * 0.2 ? 'grease' : 'lieLow' });
}

/** One look at the game; returns the economy it read (the sim marks first purchases from it). */
export function think(env: BotEnv, kind: BotKind): Econ {
  const P = BOTS[kind];
  const econ = computeEconomy(env.s, env.data);
  visits(env, P);
  tipoff(env, kind);
  repairs(env, P);
  buy(env, P, econ);
  turf(env, P, econ);
  upkeep(env, P, econ);
  return econ;
}
