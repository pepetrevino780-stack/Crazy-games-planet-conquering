import type { AgencyId, LetGoOption, MeterId, Owner } from '../content/types';
import { AGENCIES } from '../content/types';
import type { SimContext } from './context';
import type { Appearance, GameState } from './state';
import type { BuyMode } from './economy';
import { buyBusiness, buyUpgrade, computeEconomy, hustle } from './economy';
import { buyClickUpgrade } from './hustle';
import { assignCrew, fireCrew, hireCrew, promoteCapo } from './crew';
import { postSquad, setSquadChief } from './squads';
import { letGo } from './letgo';
import { repairOffice } from './office';
import { buyLuxury, buyOfficeItem, buyPet, doActivity, feedPets, setOfficePick } from './lifestyle';
import { crisis, payBribe, raid } from './meters';
import { payTribute, rivalForFaction } from './rivals';
import { buildSafehouse, garrison, recruitSoldiers, rivalAttack, startAttack } from './turf';
import { acceptOffer, type OfferId } from './offers';
import { answerTipoff, type TipoffChoice } from './tipoff';
import {
  chooseOption,
  dismissVisit,
  ignoreVisit,
  startOfficeVisit,
  visitPlace,
  type VisitTarget,
} from './storylets/visits';
import { addCash, blocksOwned, clamp } from './helpers';
import { pick } from './rng';

export type DebugOp =
  | { op: 'cash'; mult: number }
  | { op: 'meter'; id: MeterId; value: number }
  | { op: 'suspicion'; agency: AgencyId; value: number }
  | { op: 'rank'; value: number }
  | { op: 'beat'; value: number }
  | { op: 'card'; id: string }
  | { op: 'rivalAttack' }
  | { op: 'raid'; agency: AgencyId }
  | { op: 'crisis'; agency: AgencyId }
  | { op: 'flag'; name: string; value: boolean | number }
  | { op: 'respect'; value: number };

export type Action =
  | { type: 'hustleClick' }
  | { type: 'buyBusiness'; id: string; mode: BuyMode }
  | { type: 'buyUpgrade'; id: string }
  | { type: 'buyClickUpgrade'; id: string }
  | { type: 'chooseOption'; target: VisitTarget; index: number }
  | { type: 'dismissVisit'; target: VisitTarget }
  | { type: 'ignoreVisit'; target: VisitTarget }
  | { type: 'visitPlace'; placeId: string }
  | { type: 'leavePlace' }
  | { type: 'hireCrew'; roleId: string; topDollar?: boolean }
  | { type: 'setSquadChief'; squadId: string; npcId: string }
  | { type: 'postSquad'; squadId: string; blockId: string | null }
  | { type: 'fireCrew'; npcId: string }
  | { type: 'letGo'; npcId: string; option: LetGoOption }
  | { type: 'repairOffice'; id: string }
  | { type: 'assignCapo'; npcId: string; districtId: string }
  | { type: 'assignCrew'; npcId: string; target: string }
  | { type: 'payBribe'; agency: AgencyId; level: number }
  | { type: 'startAttack'; blockId: string; soldiers: number }
  | { type: 'recruitSoldiers'; count: number }
  | { type: 'buildSafehouse'; blockId: string }
  | { type: 'garrison'; blockId: string; delta: number }
  | { type: 'doActivity'; id: string }
  | { type: 'buyLuxury'; id: string }
  | { type: 'buyPet'; id: string }
  | { type: 'feedPets' }
  | { type: 'buyOfficeItem'; id: string }
  | { type: 'setOfficePick'; slot: string; id: string }
  | { type: 'setAppearance'; appearance: Partial<Appearance> }
  | { type: 'setName'; name: string }
  | { type: 'answerTipoff'; choice: TipoffChoice }
  | { type: 'acceptOffer'; offer: OfferId; viaAd: boolean; npcId?: string }
  | { type: 'payTribute'; kind: 'cash' | 'block' | 'capo' }
  | { type: 'settings'; settings: Partial<GameState['settings']> }
  | { type: 'tutorial'; step: number; done?: boolean }
  | { type: 'debug'; debug: DebugOp };

/** Free styling choices; outfits and accessories must be unlocked first (§12). */
function setAppearance(s: GameState, a: Partial<Appearance>): boolean {
  const atlasOk = (v: number | undefined) => v === undefined || (Number.isInteger(v) && v >= 0 && v < 64);
  if (!atlasOk(a.face) || !atlasOk(a.hair) || !atlasOk(a.hairColor)) return false;
  if (a.skin !== undefined && (a.skin < 1 || a.skin > 6)) return false;
  if (a.outfit !== undefined && !s.unlocked[a.outfit]) return false;
  if (a.accessories && a.accessories.some((x) => !s.unlocked[x])) return false;
  const cur = s.player.appearance;
  s.player.appearance = {
    ...cur,
    ...(a.gender ? { gender: a.gender } : {}),
    ...(a.skin !== undefined ? { skin: a.skin } : {}),
    ...(a.face !== undefined ? { face: a.face } : {}),
    ...(a.hair !== undefined ? { hair: a.hair } : {}),
    ...(a.hairColor !== undefined ? { hairColor: a.hairColor } : {}),
    ...(a.outfit ? { outfit: a.outfit } : {}),
    ...('facial' in a ? { facial: a.facial ?? null } : {}),
    ...('eyewear' in a ? { eyewear: a.eyewear ?? null } : {}),
    ...('earrings' in a ? { earrings: a.earrings ?? null } : {}),
    ...(a.accessories ? { accessories: [...a.accessories] } : {}),
  };
  return true;
}

function runDebug(s: GameState, ctx: SimContext, d: DebugOp): boolean {
  switch (d.op) {
    case 'cash':
      addCash(s, Math.max(1000, s.cash) * (d.mult - 1));
      return true;
    case 'meter':
      s.meters[d.id] = clamp(d.value, 0, 100);
      return true;
    case 'suspicion':
      s.suspicion[d.agency] = clamp(d.value, 0, 100);
      return true;
    case 'rank':
      s.player.rankIndex = clamp(Math.floor(d.value), 0, 4);
      ctx.events.push({ type: 'rankUp', rank: s.player.rankIndex });
      return true;
    case 'beat':
      s.chapter.beat = Math.max(1, Math.floor(d.value));
      if (s.chapter.beat >= 3) s.flags.city_unlocked = true;
      ctx.events.push({ type: 'beat', beat: s.chapter.beat });
      return true;
    case 'card': {
      const card = ctx.data.card.get(d.id);
      if (!card) return false;
      s.visits.current = null;
      startOfficeVisit(s, ctx, card);
      return true;
    }
    case 'rivalAttack': {
      const owned = blocksOwned(s);
      if (!owned.length) return false;
      const target = pick(s, owned.sort());
      const nb = ctx.data.block
        .get(target)
        ?.neighbors.map((n) => s.blocks[n]?.owner)
        .find((o) => o && o !== 'player' && o !== 'neutral');
      const attacker = (nb ??
        Object.values(s.rivals).find((r) => r.factionId !== s.player.factionId)?.factionId) as
        Owner | undefined;
      if (!attacker || !rivalForFaction(s, ctx.data, attacker)) return false;
      return !!rivalAttack(s, ctx, attacker, target);
    }
    case 'raid':
      raid(s, ctx, d.agency);
      return true;
    case 'crisis':
      crisis(s, ctx, d.agency);
      return true;
    case 'flag':
      s.flags[d.name] = d.value;
      return true;
    case 'respect':
      s.respect = Math.max(0, d.value);
      return true;
  }
}

/** Applies one player intent. Returns whether anything changed. */
export function reduce(s: GameState, ctx: SimContext, a: Action): boolean {
  const data = ctx.data;
  switch (a.type) {
    case 'hustleClick':
      hustle(s, ctx, computeEconomy(s, data));
      return true;
    case 'buyBusiness':
      return buyBusiness(s, ctx, a.id, a.mode);
    case 'buyUpgrade':
      return buyUpgrade(s, ctx, a.id);
    case 'buyClickUpgrade':
      return buyClickUpgrade(s, ctx, a.id);
    case 'chooseOption':
      return chooseOption(s, ctx, a.target, a.index);
    case 'dismissVisit': {
      const ok = dismissVisit(s, ctx, a.target);
      if (ok && a.target === 'encounter') s.places.current = null;
      return ok;
    }
    case 'ignoreVisit': {
      const ok = ignoreVisit(s, ctx, a.target);
      if (ok && a.target === 'encounter') s.places.current = null;
      return ok;
    }
    case 'visitPlace':
      return ['card', 'rival', 'empty'].includes(visitPlace(s, ctx, a.placeId));
    case 'leavePlace':
      if (s.places.encounter && s.places.encounter.stage === 'waiting' && !s.places.encounter.empty)
        return false;
      s.places.encounter = null;
      s.places.current = null;
      return true;
    case 'hireCrew':
      return hireCrew(s, ctx, a.roleId, !!a.topDollar) !== null;
    case 'setSquadChief':
      return setSquadChief(s, a.squadId, a.npcId);
    case 'postSquad':
      return postSquad(s, a.squadId, a.blockId);
    case 'fireCrew':
      return fireCrew(s, ctx, a.npcId);
    case 'letGo':
      return letGo(s, ctx, a.npcId, a.option);
    case 'repairOffice':
      return repairOffice(s, ctx, a.id);
    case 'assignCapo':
      return s.npcs[a.npcId]?.role === 'capo'
        ? assignCrew(s, data, a.npcId, a.districtId)
        : promoteCapo(s, ctx, a.npcId, a.districtId);
    case 'assignCrew':
      return assignCrew(s, data, a.npcId, a.target);
    case 'payBribe':
      return AGENCIES.includes(a.agency) && payBribe(s, ctx, a.agency, a.level);
    case 'startAttack':
      return startAttack(s, ctx, a.blockId, Math.floor(a.soldiers));
    case 'recruitSoldiers':
      return recruitSoldiers(s, ctx, Math.floor(a.count)) > 0;
    case 'buildSafehouse':
      return buildSafehouse(s, ctx, a.blockId);
    case 'garrison':
      return garrison(s, a.blockId, Math.trunc(a.delta));
    case 'doActivity':
      return doActivity(s, ctx, a.id, computeEconomy(s, data).netPerSec);
    case 'buyLuxury':
      return buyLuxury(s, ctx, a.id);
    case 'buyPet':
      return buyPet(s, ctx, a.id);
    case 'feedPets':
      return feedPets(s, ctx);
    case 'buyOfficeItem':
      return buyOfficeItem(s, ctx, a.id);
    case 'setOfficePick':
      return setOfficePick(s, data, a.slot, a.id);
    case 'setAppearance':
      return setAppearance(s, a.appearance);
    case 'answerTipoff':
      return answerTipoff(s, ctx, a.choice);
    case 'setName': {
      // A first visit starts with a given name (screens.tsx → quickStart); Settings lets the player change it.
      // The UI cleans the name (letters, 12 at most, block list); the sim only refuses empty or overlong ones.
      const name = a.name.trim();
      if (!name || name.length > 12 || name === s.player.name) return false;
      s.player.name = name;
      return true;
    }
    case 'acceptOffer':
      return acceptOffer(s, ctx, a.offer, a.viaAd, a.npcId);
    case 'payTribute':
      return payTribute(s, ctx, a.kind);
    case 'tutorial': {
      if (!Number.isInteger(a.step) || a.step < 0 || a.step > 20) return false;
      s.tutorial = { step: a.step, done: !!a.done };
      return true;
    }
    case 'settings': {
      const st = a.settings;
      s.settings = {
        lang: st.lang === 'es' || st.lang === 'en' ? st.lang : s.settings.lang,
        music: st.music !== undefined ? clamp(st.music, 0, 1) : s.settings.music,
        sfx: st.sfx !== undefined ? clamp(st.sfx, 0, 1) : s.settings.sfx,
        reducedMotion: st.reducedMotion ?? s.settings.reducedMotion,
        textScale: st.textScale !== undefined ? clamp(st.textScale, 1, 1.5) : s.settings.textScale,
        calm: st.calm ?? s.settings.calm,
      };
      return true;
    }
    case 'debug':
      return runDebug(s, ctx, a.debug);
  }
}
