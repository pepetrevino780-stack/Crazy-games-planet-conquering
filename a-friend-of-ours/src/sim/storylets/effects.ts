import type { AgencyId, Effect, FactionId, MeterId } from '../../content/types';
import type { SimContext } from '../context';
import type { GameState } from '../state';
import { addCash, addMeter, addRespect, addSuspicion, addTag, now, pushNews } from '../helpers';
import { closeCopies } from '../economy';
import { addRivalStat } from '../rivals';
import { forbiddenRacketLoyaltyHit, joinCrew, jailCrewMember } from '../crew';
import { rejoinRole } from '../letgo';
import { storyWar } from '../turf';
import { rand } from '../rng';
import { maxRankForChapter } from '../ranks';
import { settleSquads } from '../squads';

const METERS = new Set<MeterId>(['greed', 'anxiety', 'fear']);
/** The speaker id (and effect npc) of a Let go follow-up about one ex-member. */
export const EX_CREW = 'exCrew';

function addStat(s: GameState, ctx: SimContext, key: string, v: number): void {
  if (key === 'cash') {
    if (v >= 0) addCash(s, v);
    else s.cash = Math.max(0, s.cash + v);
  } else if (key === 'respect') addRespect(s, ctx.data, v);
  else if (METERS.has(key as MeterId)) addMeter(s, key as MeterId, v, ctx.data);
  else if (key.startsWith('suspicion.')) addSuspicion(s, key.slice(10) as AgencyId, v);
  else if (key === 'soldiers') s.soldiers = Math.max(0, s.soldiers + Math.round(v));
}

function setFlag(s: GameState, name: string, value: boolean | number | string): void {
  if (typeof value === 'string' && /^[+-]\d+(\.\d+)?$/.test(value)) {
    const cur = s.flags[name];
    s.flags[name] = (typeof cur === 'number' ? cur : cur ? 1 : 0) + parseFloat(value);
  } else if (typeof value === 'string') {
    s.flags[name] = true;
  } else s.flags[name] = value;
}

export function applyEffects(s: GameState, ctx: SimContext, effects: readonly Effect[] | undefined): void {
  for (const e of effects ?? []) applyEffect(s, ctx, e);
}

export function applyEffect(s: GameState, ctx: SimContext, e: Effect): void {
  const data = ctx.data;
  const o = e as Record<string, unknown>;
  if ('chance' in o && 'then' in o) {
    const branch =
      rand(s) < (o.chance as number) ? (o.then as Effect[]) : ((o.else as Effect[] | undefined) ?? []);
    applyEffects(s, ctx, branch);
    return;
  }
  // `add` is also a number inside rival effects ({ rival, stat, add }): only the object form is a stat bag.
  if ('add' in o && typeof o.add === 'object' && !('rival' in o)) {
    for (const [k, v] of Object.entries(o.add as Record<string, number>)) addStat(s, ctx, k, v);
    return;
  }
  if ('addPct' in o) {
    for (const [k, v] of Object.entries(o.addPct as Record<string, number>))
      if (k === 'cash') addStat(s, ctx, 'cash', s.cash * v);
    return;
  }
  if ('flag' in o && typeof o.flag === 'object') {
    for (const [k, v] of Object.entries(o.flag as Record<string, boolean | number | string>))
      setFlag(s, k, v);
    return;
  }
  if ('npc' in o) {
    // "exCrew" is whoever the visit is about (a Let go follow-up); nobody when no such visit is running.
    const id = o.npc === EX_CREW ? ctx.visitNpc : (o.npc as string);
    const npc = id ? s.npcs[id] : undefined;
    if (!npc) return;
    if (o.addTag)
      addTag(npc, o.addTag as string, o.tagDays ? s.clock.day + (o.tagDays as number) : undefined);
    if (o.removeTag) npc.tags = npc.tags.filter((t) => t.tag !== o.removeTag);
    if (typeof o.setLoyalty === 'number') npc.loyalty = Math.max(0, Math.min(100, o.setLoyalty));
    if (typeof o.loyalty === 'number') npc.loyalty = Math.max(0, Math.min(100, npc.loyalty + o.loyalty));
    if (o.status === 'jailed') jailCrewMember(s, ctx, npc.id, (o.days as number) ?? 5);
    else if (o.status === 'gone' || o.status === 'defected') {
      npc.status = o.status;
      s.crew = s.crew.filter((id) => id !== npc.id);
    } else if (o.status === 'active') npc.status = 'active';
    if (o.join) joinCrew(s, ctx, npc, o.join as string);
    if (o.rejoin && !s.crew.includes(npc.id)) joinCrew(s, ctx, npc, rejoinRole(s, data, npc.id));
    return;
  }
  if ('rival' in o) {
    const id = o.rival as string;
    if (o.stat && typeof o.add === 'number') addRivalStat(s, ctx, id, o.stat as string, o.add);
    if (o.phase && s.rivals[id]) s.rivals[id].phase = o.phase as never;
    return;
  }
  if ('business' in o) {
    const id = o.business as string;
    const b = s.businesses[id];
    if (!b) return;
    const close = o.close as { minutes?: number; days?: number; copies: string | number } | undefined;
    if (close) {
      const minutes =
        close.days !== undefined ? (close.days * data.economy.dayLengthMs) / 60000 : close.minutes;
      closeCopies(s, id, close.copies, minutes ?? 0);
    }
    if (typeof o.remove === 'number') {
      b.owned = Math.max(0, b.owned - o.remove);
      b.closedCopies = Math.min(b.closedCopies, b.owned);
    }
    return;
  }
  if ('unlock' in o) {
    const id = o.unlock as string;
    s.unlocked[id] = true;
    if (data.business.get(id)?.forbidden) forbiddenRacketLoyaltyHit(s, data);
    return;
  }
  if ('boost' in o) {
    const b = o.boost as { id: string; mult: number; minutes: number };
    s.boosts = s.boosts.filter((x) => x.id !== b.id);
    s.boosts.push({ id: b.id, mult: b.mult, untilMs: now(s) + b.minutes * 60000 });
    ctx.events.push({ type: 'boost', id: b.id, on: true });
    return;
  }
  if ('followUp' in o) {
    const f = o.followUp as { card: string; inDays: number };
    s.queue.push({ cardId: f.card, dueDay: s.clock.day + f.inDays, from: ctx.cause });
    return;
  }
  if ('news' in o) {
    pushNews(s, ctx, o.news as { en: string; es?: string });
    return;
  }
  if ('war' in o) {
    storyWar(s, ctx, (o.war as { target: string }).target);
    return;
  }
  if ('setFaction' in o) {
    s.player.factionId = o.setFaction as FactionId;
    return;
  }
  if ('rankUp' in o) {
    if (s.flags.never_made) return; // the Kid's ceiling (§7)
    if (s.player.rankIndex >= maxRankForChapter(s.chapter.id)) return;
    s.player.rankIndex += 1;
    settleSquads(s, data); // a higher rank runs more squads (§11)
    ctx.events.push({ type: 'rankUp', rank: s.player.rankIndex });
    ctx.events.push({ type: 'save' });
    return;
  }
  if ('bribe' in o) {
    const b = o.bribe as { agency: AgencyId; setLevel: number };
    s.bribes[b.agency] = { level: b.setLevel, paidUntilDay: s.clock.day + data.agencies.bribe.weekDays };
    return;
  }
  if ('unlockTattoo' in o) {
    const id = o.unlockTattoo as string;
    s.unlocked[`tattoo_${id}`] = true;
    const ap = s.player.appearance;
    if (!ap.tattoos.some((t) => t.slot === 'hand')) ap.tattoos.push({ design: id, slot: 'hand' });
    return;
  }
  if ('addScar' in o) {
    const id = o.addScar as string;
    if (!s.player.appearance.scars.includes(id)) s.player.appearance.scars.push(id);
    return;
  }
  if ('beat' in o) {
    s.chapter.beat = o.beat as number;
    ctx.events.push({ type: 'beat', beat: s.chapter.beat });
    ctx.events.push({ type: 'save' });
    return;
  }
  if ('endChapter' in o) {
    s.chapter.completed = true;
    ctx.events.push({ type: 'chapterEnd', chapter: o.endChapter as number });
    ctx.events.push({ type: 'save' });
    return;
  }
  if ('ending' in o) {
    s.ending = o.ending as string;
    ctx.events.push({ type: 'ending', id: s.ending });
  }
}
