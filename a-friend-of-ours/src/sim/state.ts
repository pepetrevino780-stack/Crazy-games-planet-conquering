import type {
  AgencyId,
  FactionId,
  GameData,
  GradeId,
  LocalizedText,
  MeterId,
  Owner,
  Profile,
} from '../content/types';
import { AGENCIES } from '../content/types';
import { pickN } from './rng';

export const SAVE_VERSION = 2;

export interface Appearance {
  gender: 'man' | 'woman';
  skin: number; // 1..6
  face: number; // index into atlas faces[gender]
  hair: number; // index into atlas hairStyles[gender]
  hairColor: number; // index into atlas hairColors
  outfit: string; // outfit_street | outfit_work | outfit_sunday | outfit_tailored (lifestyle.json outfitParts)
  facial: string | null;
  eyewear: string | null;
  earrings: string | null;
  accessories: string[]; // acc_gold_watch, acc_rings (worn)
  tattoos: { design: string; slot: 'neck' | 'hand' | 'forearm' }[];
  scars: string[];
}

export interface NpcState {
  id: string;
  status: 'active' | 'jailed' | 'gone' | 'defected';
  loyalty: number;
  fear: number;
  tags: { tag: string; untilDay?: number }[];
  role?: string;
  districtId?: string;
  assignment?: string; // business id an Earner works
  traits: string[];
  hiredDay?: number;
  unpaidDays: number;
  jailedUntilDay?: number;
  baseLoyalty: number;
  name?: string; // generated crew only
  portrait?: string;
  generated?: boolean;
  /** 0.4.0: what they were part of while on the crew (wars fought, crew visits sat in on); counts toward the
   *  chance they talk once let go. Saves from before have none. */
  seen?: { wars: number; visits: number };
  /** 0.4.0 §11: a Muscle hire's grade (story joins and older saves: regular) and the soldiers they brought. */
  grade?: GradeId;
  brought?: number;
}

/** 0.4.0 §11: every five Muscle form a squad. `chief` leads (the best grade unless the player picked one);
 *  `post` is the block it guards. Below five members the bonus stops until a hire refills it. */
export interface Squad {
  id: string;
  members: string[];
  chief: string;
  /** True once the player picked this chief: kept until they leave the squad. */
  picked?: boolean;
  post?: string;
}

/** Someone you let go (0.4.0). The outcome was rolled when they left and lands on dueDay, in active play only. */
export interface ExCrewRecord {
  npcId: string;
  option: 'plain' | 'envelope' | 'word' | 'away';
  outcome: 'quiet' | 'grudge' | 'talk';
  dueDay: number;
  done: boolean;
  rackets: string[];
  rival?: FactionId;
  /** The role they had, so a talker who comes back (ch1_exc_returns) can rejoin as it. Saves before 0.4.3 lack it. */
  role?: string;
  /** Talkers turn up again later: a headline, then their visit (crew.json letGo.followUps.onReturn). */
  returnDay?: number;
  returned?: boolean;
}

export interface RivalState {
  id: string;
  factionId: FactionId;
  phase: 'rising' | 'stable' | 'falling' | 'gone';
  strength: number;
  traits: string[];
  scars: number;
  stats: Record<string, number>;
  startBlocks: number;
  /** 0.4.0: the family's last moves, newest first (Families panel). Saves from before have none. */
  moves?: RivalMove[];
  /** 0.4.0: strength at the end of each recent day, oldest first (the trend arrow). */
  history?: number[];
}

export interface RivalMove {
  day: number;
  /** expand: took a neutral block · attack: hit yours and failed · took: took yours · lost: you took theirs. */
  kind: 'expand' | 'attack' | 'took' | 'lost';
  blockId: string;
}

/** One answered visit: which card, which option, on which day (A7 choice callbacks). */
export interface ChoiceRef {
  card: string;
  option: number;
  day: number;
}

/** A1: a messenger warns that an agency is about to raid a racket. */
export interface TipoffState {
  agency: AgencyId;
  businessId: string;
  startedMs: number;
  /** Hidden time while waiting, never counted toward leaving (like a visitor's). */
  heldMs?: number;
}

/** Retention systems (docs/RETENTION.md). Missing on older saves until first used: read it through retention(s). */
export interface RetentionState {
  tipoff: TipoffState | null;
  /** activeMs of each agency's last tip-off (for the cooldown). */
  tipoffAtMs: Partial<Record<AgencyId, number>>;
  tipoffs: number;
  /** Most recent first, per named NPC: their last answered card (A7). */
  memory: (ChoiceRef & { npc: string })[];
}

export interface VisitState {
  cardId: string;
  speakerId: string;
  startedMs: number;
  /** Time the game was hidden while this visitor waited: it never counts toward onIgnore (§8.4). */
  heldMs?: number;
  /** Came from the follow-up queue (a due follow-up, a war's aftermath, the breakdown): no favor on it. */
  followUp?: boolean;
  /** The earlier choice that scheduled this follow-up, shown as a callback (docs/RETENTION.md A7). */
  cause?: ChoiceRef;
  context?: Record<string, string>;
  stage: 'waiting' | 'result';
  chosen?: number;
  place?: string;
  empty?: boolean; // a place visit with nobody around (flavor line only)
}

export interface WarState {
  blockId: string;
  attacker: Owner;
  defender: Owner;
  sent: number;
  pWin: number;
  startedMs: number;
  resolveAtMs: number;
  story?: boolean;
}

export interface WarResult {
  blockId: string;
  attacker: Owner;
  defender: Owner;
  won: boolean; // from the player's point of view
  playerAttacked: boolean;
  pWin: number;
  lossesPlayer: number;
  lossesEnemy: number;
  garrison: number;
  respect: number;
}

export interface NewsItem {
  day: number;
  text: LocalizedText;
}

export interface GameState {
  version: number;
  profile: Profile;
  seed: number;
  rngState: number;
  /** lastSavedAt is wall-clock ms written by the store (never read by the sim) for offline progress. */
  clock: { activeMs: number; day: number; dayMs: number; lastSavedAt: number };
  player: {
    name: string;
    appearance: Appearance;
    originId: string;
    factionId: FactionId | null;
    rankIndex: number;
  };
  cash: number;
  lifetimeEarnings: number;
  respect: number;
  respectFromClicks: number;
  meters: Record<MeterId, number>;
  suspicion: Record<AgencyId, number>;
  bribes: Record<AgencyId, { level: number; paidUntilDay: number }>;
  thresholds: Record<AgencyId, { warnAtMs: number; raidAtMs: number; crisisAtMs: number }>;
  businesses: Record<
    string,
    { owned: number; upgrades: number; closedUntilMs: number; closedCopies: number }
  >;
  unlocked: Record<string, true>;
  flags: Record<string, boolean | number>;
  npcs: Record<string, NpcState>;
  crew: string[];
  rivals: Record<string, RivalState>;
  blocks: Record<string, { owner: Owner; defenders: number; safehouse: boolean }>;
  soldiers: number;
  places: { lastVisitDay: Record<string, number>; current: string | null; encounter: VisitState | null };
  visits: {
    current: VisitState | null;
    nextAtMs: number;
    history: string[];
    seen: Record<string, number>;
    cooldownUntilDay: Record<string, number>;
    recentPools: string[];
    recentSpeakers: string[];
    storyCheckAtMs: number;
  };
  /** Follow-ups. A due entry whose card's `when` fails waits until untilDay (default dueDay + 30), then drops. */
  queue: {
    cardId: string;
    dueDay: number;
    untilDay?: number;
    context?: Record<string, string>;
    from?: ChoiceRef;
  }[];
  news: NewsItem[];
  lifestyle: {
    owned: string[];
    recentUses: { id: string; atMs: number }[];
    cooldownUntil: Record<string, { ms?: number; day?: number }>;
    pets: Record<string, { fedUntilDay: number; age: number; unfedDays: number }>;
    officeItems: string[];
    picks: Record<string, string>;
  };
  boosts: { id: string; untilMs: number; mult: number }[];
  war: WarState | null;
  lastWar: WarResult | null;
  chapter: { id: number; beat: number; completed: boolean };
  ending: string | null;
  silence: { untilDay: number; closedId?: string } | null;
  /** 0.4.0: people you let go, and what is still coming from them. Saves from before have none. */
  exCrew?: ExCrewRecord[];
  /** 0.4.0 §9: the office's condition stage and this stage's finished projects. Saves from before have none
   *  (they keep the office they had: office.condition.legacyStage). */
  office?: { stage: number; done: string[] };
  /** 0.4.0: rackets an ex-crew member told the cops about, drawing extra pressure until untilDay. */
  ratTips?: { businessId: string; untilDay: number }[];
  /** 0.4.0 §11: the Muscle squads. Saves from before have none (formed on the next day or hire). */
  squads?: Squad[];
  offers: { hotStreakReadyAtMs: number; favorsDay: number; favorsUsed: number; awayEarned: number };
  lastCrisisMs: number;
  counters: { npc: number; squad?: number };
  week: {
    startDay: number;
    earned: number;
    spentWages: number;
    spentBribes: number;
    raids: number;
    wars: number;
  };
  stats: {
    clicks: number;
    visitsAnswered: number;
    warsWon: number;
    warsLost: number;
    raids: number;
    earnedByClicks: number;
    blocksTaken: number;
  };
  settings: {
    lang: 'en' | 'es';
    music: number;
    sfx: number;
    reducedMotion: boolean;
    textScale: number;
    muted?: boolean;
    /** Calm mode (A6): visitors wait as long as you like, the messenger waits longer, alarm flashes are off. */
    calm?: boolean;
  };
  /**
   * The spotlight tutorial (SPEC §13.6): which step is showing, or done. Missing on saves from before the
   * tutorial existed (those players are past it) and on headless runs, which never show one.
   */
  tutorial?: { step: number; done: boolean };
  retention?: RetentionState;
}

export interface NewGameOptions {
  name: string;
  appearance: Appearance;
  originId: string;
  lang?: 'en' | 'es';
}

export const DEFAULT_APPEARANCE: Appearance = {
  gender: 'man',
  skin: 2,
  face: 0,
  hair: 0,
  hairColor: 1,
  outfit: 'outfit_street',
  facial: null,
  eyewear: null,
  earrings: null,
  accessories: [],
  tattoos: [],
  scars: [],
};

export function makeNpcState(data: GameData, id: string): NpcState {
  const def = data.npc.get(id);
  const base = def?.baseLoyalty ?? 50;
  return {
    id,
    status: 'active',
    loyalty: base,
    fear: 0,
    tags: [],
    traits: def ? [...def.traits] : [],
    unpaidDays: 0,
    baseLoyalty: base,
  };
}

export function createInitialState(opts: NewGameOptions, data: GameData, seed: number): GameState {
  const origin = data.origin.get(opts.originId) ?? data.origins.origins[0];
  const s = origin.start;
  const zeroAgency = <T>(f: () => T) =>
    Object.fromEntries(AGENCIES.map((a) => [a, f()])) as Record<AgencyId, T>;
  const state: GameState = {
    version: SAVE_VERSION,
    profile: data.profile,
    seed,
    rngState: seed | 0,
    clock: { activeMs: 0, day: 1, dayMs: 0, lastSavedAt: 0 },
    player: {
      name: opts.name,
      appearance: opts.appearance,
      originId: origin.id,
      factionId: null,
      rankIndex: 0,
    },
    cash: s.cash,
    lifetimeEarnings: 0,
    respect: s.respect,
    respectFromClicks: 0,
    meters: { greed: s.greed, anxiety: s.anxiety, fear: s.fear },
    suspicion: zeroAgency(() => 0),
    bribes: zeroAgency(() => ({ level: 0, paidUntilDay: 0 })),
    thresholds: zeroAgency(() => ({ warnAtMs: -1e12, raidAtMs: -1e12, crisisAtMs: -1e12 })),
    businesses: Object.fromEntries(
      data.economy.businesses.map((b) => [
        b.id,
        { owned: 0, upgrades: 0, closedUntilMs: 0, closedCopies: 0 },
      ]),
    ),
    unlocked: {},
    flags: { ...origin.flags },
    npcs: {},
    crew: [],
    rivals: {},
    blocks: {},
    soldiers: s.soldiers,
    places: { lastVisitDay: {}, current: null, encounter: null },
    visits: {
      current: null,
      nextAtMs: data.economy.visits.minGapMs,
      history: [],
      seen: {},
      cooldownUntilDay: {},
      recentPools: [],
      recentSpeakers: [],
      storyCheckAtMs: 0,
    },
    queue: [],
    news: [],
    lifestyle: { owned: [], recentUses: [], cooldownUntil: {}, pets: {}, officeItems: [], picks: {} },
    boosts: [],
    war: null,
    lastWar: null,
    chapter: { id: 1, beat: 1, completed: false },
    ending: null,
    silence: null,
    offers: { hotStreakReadyAtMs: 0, favorsDay: 1, favorsUsed: 0, awayEarned: 0 },
    lastCrisisMs: -1e12,
    counters: { npc: 0 },
    week: { startDay: 1, earned: 0, spentWages: 0, spentBribes: 0, raids: 0, wars: 0 },
    stats: {
      clicks: 0,
      visitsAnswered: 0,
      warsWon: 0,
      warsLost: 0,
      raids: 0,
      earnedByClicks: 0,
      blocksTaken: 0,
    },
    settings: { lang: opts.lang ?? 'en', music: 0.6, sfx: 0.8, reducedMotion: false, textScale: 1 },
  };
  for (const n of data.npcs.npcs) state.npcs[n.id] = makeNpcState(data, n.id);
  for (const id of s.crew) {
    const npc = state.npcs[id];
    if (!npc) continue;
    npc.role = origin.crewRoles?.[id] ?? 'muscle';
    npc.hiredDay = 1;
    state.crew.push(id);
  }
  for (const b of data.city.blocks) {
    state.blocks[b.id] = { owner: b.startOwner, defenders: b.startDefenders, safehouse: false };
  }
  for (const r of data.factions.rivals) {
    const startBlocks = data.city.blocks.filter((b) => b.startOwner === r.factionId).length;
    state.rivals[r.id] = {
      id: r.id,
      factionId: r.factionId,
      phase: 'stable',
      strength: 0,
      traits: pickN(state, r.traitsPool, 2),
      scars: 0,
      stats: { [r.stat]: r.statStart },
      startBlocks,
    };
  }
  for (const o of data.lifestyle.appearance.startOutfits) state.unlocked[o] = true;
  // The office as the origin left it (0.4.0 §9), and the heir's inherited portrait.
  const cond = data.office.condition;
  state.office = { stage: cond.startByOrigin[origin.id] ?? cond.legacyStage, done: [] };
  const inherited = cond.inherited[origin.id];
  if (inherited && data.item.has(inherited)) state.lifestyle.officeItems.push(inherited);
  // The first visit is already in the office when the intro ends (SPEC §13).
  const first = data.card.get(origin.firstCard);
  if (first) {
    state.visits.current = { cardId: first.id, speakerId: first.speaker, startedMs: 0, stage: 'waiting' };
    state.visits.seen[first.id] = 1;
    state.visits.history.push(first.id);
  }
  return state;
}
