// Letting someone go can come back to bite you (0.4.0 §8). The Crew page previews the chance they talk, with the
// reasons; the player picks how they leave (plain, a send-off envelope, a word, a job out of town). The outcome is
// rolled once, right then, from the same numbers the preview showed, and lands 1-3 in-game days later as a
// headline and heat, only during active play: nothing happens while the player is away. A talker also brings
// visits (crew.json letGo.followUps): Doyle, a detective, the Fed, and 12-24 days on, the talker in person.
import type { FactionId, GameData, LetGoFollowUp, LetGoOption } from '../content/types';
import type { SimContext } from './context';
import type { ExCrewRecord, GameState, NpcState } from './state';
import * as F from './formulas';
import { addSuspicion, addTag, newsFrom, npcName, pushNews, spend } from './helpers';
import { rand, randInt } from './rng';
import { wageMult } from './prices';
import { fireCrew } from './crew';
import { factionBlocks, factionStrength } from './rivals';

export interface RiskFactor {
  /** i18n key under letgo.r.* */
  key: string;
  params: Record<string, string | number>;
  /** How much it moves the chance they talk (+ raises, − lowers). */
  delta: number;
}

export interface LetGoPreview {
  npcId: string;
  option: LetGoOption;
  talk: number;
  grudge: number;
  band: 'low' | 'medium' | 'high';
  factors: RiskFactor[];
  cost: number;
  /** "Have a word" when you are not feared enough: it makes things worse. */
  backfire: boolean;
  rackets: string[];
}

const daysOn = (s: GameState, npc: NpcState) => Math.max(0, s.clock.day - (npc.hiredDay ?? s.clock.day));

/** The racket types they know about: an Earner's own first, then your biggest, one more every few days. */
export function racketsKnown(s: GameState, data: GameData, npc: NpcState): string[] {
  const owned = data.economy.businesses
    .filter((d) => !d.front && (s.businesses[d.id]?.owned ?? 0) > 0)
    .sort((a, b) => (s.businesses[b.id]?.owned ?? 0) - (s.businesses[a.id]?.owned ?? 0))
    .map((d) => d.id);
  if (npc.assignment && owned.includes(npc.assignment))
    owned.splice(0, 0, ...owned.splice(owned.indexOf(npc.assignment), 1));
  const n = 1 + Math.floor(daysOn(s, npc) / data.crew.letGo.knowsRacketEveryDays);
  return owned.slice(0, n);
}

/** One member's daily wage, as the wage run pays it (role, place in the role's line, traits, wage scale). */
export function memberWage(s: GameState, data: GameData, npcId: string): number {
  const npc = s.npcs[npcId];
  const role = data.role.get(npc?.role ?? '');
  if (!npc || !role) return 0;
  const same = s.crew.filter((id) => s.npcs[id]?.status === 'active' && s.npcs[id]?.role === role.id);
  let mult = wageMult(data, Math.max(0, same.indexOf(npcId)));
  for (const t of npc.traits) mult *= data.trait.get(t)?.wageMult ?? 1;
  const W = data.economy.wageScaling;
  return role.wagePerDay * mult * F.wageScale(s.lifetimeEarnings, W.divisor, W.exponent);
}

export function letGoCost(s: GameState, data: GameData, npcId: string, option: LetGoOption): number {
  return Math.ceil(memberWage(s, data, npcId) * data.crew.letGo.options[option].wageDays);
}

function maxHeat(s: GameState): number {
  return Math.max(0, ...Object.values(s.suspicion));
}

/** Everything that moves the chance they talk, before Fear and the option. */
export function letGoFactors(s: GameState, data: GameData, npc: NpcState): RiskFactor[] {
  const R = data.crew.letGo;
  const out: RiskFactor[] = [];
  const add = (key: string, delta: number, params: Record<string, string | number> = {}) =>
    out.push({ key, delta, params });
  add('loyalty', ((R.loyaltyPivot - npc.loyalty) / R.loyaltyPivot) * R.loyaltyWeight, {
    n: Math.round(npc.loyalty),
  });
  const days = daysOn(s, npc);
  if (days > 0) add('days', Math.min(days, R.daysCap) * R.perDayOnCrew, { n: days });
  const rackets = racketsKnown(s, data, npc).length;
  if (rackets > 0) add('rackets', rackets * R.perRacketKnown, { n: rackets });
  const seen = npc.seen ?? { wars: 0, visits: 0 };
  if (seen.wars > 0) add('wars', seen.wars * R.perWar, { n: seen.wars });
  if (seen.visits > 0) add('visits', seen.visits * R.perVisit, { n: seen.visits });
  if (npc.unpaidDays > 0) add('unpaid', npc.unpaidDays * R.perUnpaidDay, { n: npc.unpaidDays });
  for (const t of npc.traits) if (R.traits[t]) add('trait', R.traits[t], { trait: t });
  if (npc.tags.some((t) => t.tag === R.sawSomethingTag)) add('saw', R.sawSomething);
  const heat = maxHeat(s);
  if (heat > 0) add('heat', (heat / 100) * R.heatWeight, { n: Math.round(heat) });
  return out;
}

function bandOf(data: GameData, p: number): LetGoPreview['band'] {
  const B = data.crew.letGo.bands;
  return p >= B.high ? 'high' : p >= B.medium ? 'medium' : 'low';
}

/** What letting them go this way would risk: the same numbers the roll uses. */
export function letGoPreview(
  s: GameState,
  data: GameData,
  npcId: string,
  option: LetGoOption,
): LetGoPreview | null {
  const npc = s.npcs[npcId];
  if (!npc || !s.crew.includes(npcId)) return null;
  const R = data.crew.letGo;
  const O = R.options[option];
  const fear = s.meters.fear;
  const highFear = data.agencies.meters.fear.highCrisis;
  const ratMult = data.crew.loyalty.highFearRatMult;
  const factors = letGoFactors(s, data, npc);
  const sum = R.base + factors.reduce((a, f) => a + f.delta, 0);
  const before = Math.min(R.max, Math.max(R.min, sum));
  const base = F.letGoTalkChance(sum, fear, R, highFear, ratMult);
  if (Math.abs(base - before) >= 0.005)
    factors.push({
      key: fear > highFear ? 'terrified' : 'feared',
      delta: base - before,
      params: { n: Math.round(fear) },
    });
  const backfire = option === 'word' && fear < (O.fearAtLeast ?? 0);
  const talkMult = backfire ? (O.backfireTalkMult ?? 1) : O.talkMult;
  const grudgeMult = backfire ? (O.backfireGrudgeMult ?? 1) : O.grudgeMult;
  const talk = Math.min(0.95, base * talkMult);
  const G = R.grudge;
  let g = G.base + (npc.loyalty < G.lowLoyaltyBelow ? G.lowLoyaltyAdd : 0);
  for (const t of npc.traits) g += G.traits[t] ?? 0;
  const anyRival = Object.values(s.rivals).some((r) => r.phase !== 'gone');
  const grudge = anyRival ? Math.min(1 - talk, Math.max(0, Math.min(G.max, g)) * grudgeMult) : 0;
  // The loyalty line first (the player's anchor), then whatever moves the chance most.
  const [loyalty, ...rest] = factors;
  rest.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  return {
    npcId,
    option,
    talk,
    grudge,
    band: bandOf(data, talk),
    factors: [loyalty, ...rest.filter((f) => Math.abs(f.delta) >= 0.01)],
    cost: letGoCost(s, data, npcId, option),
    backfire,
    rackets: racketsKnown(s, data, npc),
  };
}

/** The family a sore ex-member goes to: the strongest one still standing. */
function grudgeRival(s: GameState): FactionId | undefined {
  const live = Object.values(s.rivals).filter((r) => r.phase !== 'gone');
  live.sort((a, b) => factionStrength(s, b.factionId) - factionStrength(s, a.factionId));
  return live[0]?.factionId;
}

/** Lets them go: pays the option, rolls the outcome once (seeded), and books it for later. */
export function letGo(s: GameState, ctx: SimContext, npcId: string, option: LetGoOption): boolean {
  const data = ctx.data;
  const pv = letGoPreview(s, data, npcId, option);
  if (!pv) return false;
  if (pv.cost > 0 && !spend(s, pv.cost)) return false;
  const r = rand(s);
  const outcome: ExCrewRecord['outcome'] =
    r < pv.talk ? 'talk' : r < pv.talk + pv.grudge ? 'grudge' : 'quiet';
  const [d0, d1] = data.crew.letGo.consequenceDays;
  const rec: ExCrewRecord = {
    npcId,
    option,
    outcome,
    dueDay: s.clock.day + randInt(s, d0, d1),
    done: false,
    rackets: pv.rackets.slice(0, data.crew.letGo.talk.racketsTold),
    rival: outcome === 'grudge' ? grudgeRival(s) : undefined,
    role: s.npcs[npcId]?.role,
  };
  fireCrew(s, ctx, npcId);
  (s.exCrew ??= []).push(rec);
  return true;
}

/** Extra pressure on a racket an ex-member told the cops about (meters.pressure and the raid target use it). */
export function ratPressureMult(s: GameState, data: GameData, businessId: string): number {
  const tips = s.ratTips;
  if (!tips?.length) return 1;
  return tips.some((t) => t.businessId === businessId && t.untilDay > s.clock.day)
    ? data.crew.letGo.talk.pressureMult
    : 1;
}

/** Wars count for the muscle and capos who fought them. */
export function noteWarSeen(s: GameState): void {
  for (const id of s.crew) {
    const npc = s.npcs[id];
    if (npc?.status !== 'active' || (npc.role !== 'muscle' && npc.role !== 'capo')) continue;
    npc.seen = { wars: (npc.seen?.wars ?? 0) + 1, visits: npc.seen?.visits ?? 0 };
  }
}

/** A crew visit counts for everyone on the payroll; a visit from one of them counts for that one. */
export function noteVisitSeen(s: GameState, speaker: string): void {
  const ids = speaker === 'generic:crew_member' ? s.crew : s.crew.includes(speaker) ? [speaker] : [];
  for (const id of ids) {
    const npc = s.npcs[id];
    if (npc?.status !== 'active') continue;
    npc.seen = { wars: npc.seen?.wars ?? 0, visits: (npc.seen?.visits ?? 0) + 1 };
  }
}

/** Every follow-up knows who it is about (npc, exName). Only the ex-member's own visit (speaker exCrew) takes
 *  {name}: a generated speaker such as the detective draws its own name, which a queued name would cover up. */
function queueFollowUp(
  s: GameState,
  data: GameData,
  f: LetGoFollowUp,
  rec: ExCrewRecord,
  name: string,
): void {
  const dueDay = s.clock.day + f.inDays;
  const own = data.card.get(f.card)?.speaker === 'exCrew';
  s.queue.push({
    cardId: f.card,
    dueDay,
    untilDay: dueDay + f.windowDays,
    context: own ? { name, npc: rec.npcId } : { exName: name, npc: rec.npcId },
  });
}

/** "One more chance": back on the crew as the role they had (a capo comes back as what they were promoted from). */
export function rejoinRole(s: GameState, data: GameData, npcId: string): string {
  const rec = s.exCrew?.find((r) => r.npcId === npcId);
  const role = rec?.role ? data.role.get(rec.role) : undefined;
  if (role?.promoteFrom?.length) return role.promoteFrom[0];
  return role?.id ?? data.crew.letGo.followUps.rejoinFallbackRole;
}

function land(s: GameState, ctx: SimContext, rec: ExCrewRecord): void {
  const data = ctx.data;
  const T = data.crew.letGo.talk;
  const name = npcName(s, data, rec.npcId);
  const npc = s.npcs[rec.npcId];
  if (rec.outcome === 'talk') {
    addSuspicion(s, 'cops', T.cops);
    addSuspicion(s, 'da', T.da);
    const until = s.clock.day + T.pressureDays;
    s.ratTips = [...(s.ratTips ?? []), ...rec.rackets.map((businessId) => ({ businessId, untilDay: until }))];
    if (npc) addTag(npc, 'talked');
    const [r0, r1] = data.crew.letGo.returnAfterDays;
    rec.returnDay = s.clock.day + randInt(s, r0, r1);
    for (const f of data.crew.letGo.followUps.afterTalk) queueFollowUp(s, data, f, rec, name);
    pushNews(s, ctx, newsFrom(data, 'news.letgo.talked', { name }));
    ctx.events.push({ type: 'crew', kind: 'talked', npcId: rec.npcId });
  } else if (rec.outcome === 'grudge' && rec.rival) {
    // A small bonus to that family: the ex-member brings a few men to its weakest street.
    const blocks = factionBlocks(s, rec.rival).sort((a, b) => s.blocks[a].defenders - s.blocks[b].defenders);
    if (blocks[0]) s.blocks[blocks[0]].defenders += data.crew.letGo.grudge.rivalDefenders;
    if (npc) npc.status = 'defected';
    const family = data.faction.get(rec.rival)?.name ?? { en: rec.rival, es: rec.rival };
    pushNews(s, ctx, newsFrom(data, 'news.letgo.grudge', { name, family }));
    ctx.events.push({ type: 'crew', kind: 'grudge', npcId: rec.npcId });
  } else ctx.events.push({ type: 'crew', kind: 'quiet', npcId: rec.npcId });
  rec.done = true;
}

/** The day's ex-crew business. Hidden (offline) days change nothing: what is due waits for active play. */
export function dailyExCrew(s: GameState, ctx: SimContext, hidden: boolean): void {
  if (s.ratTips?.length) s.ratTips = s.ratTips.filter((t) => t.untilDay > s.clock.day);
  if (hidden || !s.exCrew?.length) return;
  for (const rec of s.exCrew) {
    if (!rec.done && s.clock.day >= rec.dueDay) land(s, ctx, rec);
    else if (rec.done && rec.returnDay !== undefined && !rec.returned && s.clock.day >= rec.returnDay) {
      rec.returned = true;
      const name = npcName(s, ctx.data, rec.npcId);
      queueFollowUp(s, ctx.data, ctx.data.crew.letGo.followUps.onReturn, rec, name);
      pushNews(s, ctx, newsFrom(ctx.data, 'news.letgo.returned', { name }));
      ctx.events.push({ type: 'crew', kind: 'returned', npcId: rec.npcId });
    }
  }
}
