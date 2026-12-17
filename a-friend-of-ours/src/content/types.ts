// Types for everything in /data. The zod schemas in schemas.ts validate the same shapes
// (dev and test only); the shipped game trusts these types.

export type Lang = 'en' | 'es';
export type LocalizedText = { en: string; es?: string };
export type Profile = 'portal12' | 'mature';
export type AgencyId = 'cops' | 'vice' | 'da' | 'feds';
export type MeterId = 'greed' | 'anxiety' | 'fear';
export type FactionId = 'ferro' | 'bellini' | 'varela' | 'saints';
export type Owner = 'player' | FactionId | 'neutral';

export const AGENCIES: AgencyId[] = ['cops', 'vice', 'da', 'feds'];

// ---------- conditions & effects (SPEC §8.2, §8.3) ----------
export type NumOp = { eq?: number; gte?: number; gt?: number; lte?: number; lt?: number };
export type Condition =
  | { all: Condition[] }
  | { any: Condition[] }
  | { not: Condition }
  | ({ stat: string } & NumOp & { rival?: undefined })
  | ({ flag: string } & { eq?: boolean | number; gte?: number; gt?: number; lte?: number; lt?: number })
  | { rank: NumOp }
  | { chapter: number | NumOp }
  | { beat: NumOp }
  | { faction: FactionId[] }
  | { origin: string[] }
  | { npc: string; loyalty?: NumOp; hasTag?: string; status?: string; inCrew?: boolean }
  | ({ owns: string } & NumOp)
  | { blocks: NumOp }
  | ({ rival: string; stat?: string; phase?: string } & NumOp)
  | { hasItem: string }
  | { hasPet: string }
  | { chance: number }
  | { profile: Profile };

export type Effect =
  | { add: Record<string, number>; hidden?: boolean }
  | { addPct: Record<string, number>; hidden?: boolean }
  | { flag: Record<string, boolean | number | string>; hidden?: boolean }
  | {
      npc: string;
      addTag?: string;
      removeTag?: string;
      tagDays?: number;
      loyalty?: number;
      status?: string;
      days?: number;
      join?: string;
      /** Back on the crew in the role they had (exCrew visits). */
      rejoin?: boolean;
      setLoyalty?: number;
      hidden?: boolean;
    }
  | { rival: string; stat?: string; add?: number; phase?: string; hidden?: boolean }
  | {
      business: string;
      /** How long, in real minutes or in in-game days (days wins when both are given). */
      close?: { minutes?: number; days?: number; copies: string | number };
      remove?: number;
      hidden?: boolean;
    }
  | { unlock: string; hidden?: boolean }
  | { boost: { id: string; mult: number; minutes: number }; hidden?: boolean }
  | { followUp: { card: string; inDays: number }; hidden?: boolean }
  | { news: LocalizedText; hidden?: boolean }
  | { war: { target: string }; hidden?: boolean }
  | { setFaction: FactionId; hidden?: boolean }
  | { rankUp: boolean; hidden?: boolean }
  | { bribe: { agency: AgencyId; setLevel: number }; hidden?: boolean }
  | { unlockTattoo: string; hidden?: boolean }
  | { addScar: string; hidden?: boolean }
  | { beat: number; hidden?: boolean }
  | { endChapter: number; hidden?: boolean }
  | { ending: string; hidden?: boolean }
  | { chance: number; then: Effect[]; else?: Effect[]; hidden?: boolean };

// ---------- storylet cards (SPEC §8.1) ----------
export interface CardOption {
  label: LocalizedText;
  requires?: Condition;
  visibleWhen?: Condition;
  effects: Effect[];
  result: LocalizedText;
}

export interface Card {
  id: string;
  pool: string;
  place?: string;
  chapter: number;
  speaker: string;
  kind: 'visit' | 'note' | 'phone' | 'scene';
  profiles: Profile[];
  priority: number;
  once: boolean;
  weight: number;
  cooldownDays: number;
  when: Condition;
  text: LocalizedText;
  options: CardOption[];
  onIgnore?: Effect[];
  scene?: string;
  draft?: boolean;
  /** A note for writers and reviewers; never shown in the game. */
  note?: string;
}

// ---------- economy.json ----------
export interface BusinessDef {
  id: string;
  name: LocalizedText;
  baseCost: number;
  baseIncome: number;
  lots: number;
  /** Extra owned counts that unlock a ×2 upgrade on top of economy.upgrade.thresholds (low tiers: [100]). */
  extraUpgradeAt?: number[];
  unlock: { rank?: number; faction?: FactionId; flag?: string; chapter?: number };
  pressure: Partial<Record<AgencyId, number>>;
  profiles: Profile[];
  forbidden?: boolean;
  front?: boolean;
  fedsSource?: string;
  street?: boolean;
  nightlife?: boolean;
}

export interface ClickUpgrade {
  id: string;
  name: LocalizedText;
  /** What the tier is, for its tooltip (0.4.0 Hustle row). */
  desc: LocalizedText;
  cost: number;
  effect: { flat?: number; pct?: number };
}

/** economy.json → escalation: everything bought again costs more (0.4.0). */
export interface EscalationData {
  hire: { growth: Record<string, number>; wageGrowth: number };
  soldiers: { perBlock: number };
  safehouse: { perBlock: number; perOwned: number };
  bribe: { perRank: number; heatFrom: number; perHeat: number };
  activity: { perTier: number };
}

export interface EconomyData {
  costGrowth: number;
  upgrade: { thresholds: number[]; baseCostMult: number; costGrowthPerUpgrade: number; incomeMult: number };
  lotsPerBlock: number;
  offline: { capHours: number; efficiency: number; minSeconds: number; anxietyDropPct: number };
  dayLengthMs: number;
  calendarStart: string;
  click: { flat: number; upgrades: ClickUpgrade[]; respectPerClick: number; respectFromClicksCap: number };
  businesses: BusinessDef[];
  wageScaling: { divisor: number; exponent: number };
  soldiers: { baseCost: number; growthDivisor: number; exponent: number };
  safehouseCost: number;
  escalation: EscalationData;
  visits: {
    minGapMs: number;
    maxGapMs: number;
    storyDelayMs: number;
    retryMs: number;
    waitMs: number;
    defaultIgnoreRespect: number;
    samePoolMult: number;
    sameSpeakerMult: number;
    noteIgnorePatience: number;
  };
  rewarded: {
    hotStreak: { mult: number; minutes: number; cooldownMinutes: number; cashIncomeMinutes: number };
    /** Never offered on story cards or follow-ups; nor on these card kinds and pools (notes, crises). */
    favor: { perDay: number; cashIncomeMinutes: number; hiddenOnKinds: string[]; hiddenOnPools: string[] };
    bail: { cashIncomeMinutes: number };
    minCash: number;
  };
  /** At least this long between two midgame ads (on top of the portal's own cap). */
  midgameGuardMinutes: number;
  /** No midgame ad in a session's first minutes; a return from time away starts a new session. */
  midgameSessionGuardMinutes: number;
  autosaveMs: number;
}

// ---------- agencies.json ----------
export interface AgencyDef {
  id: AgencyId;
  name: LocalizedText;
  halfPoint: number;
  watches: string[];
  bribe: { base: number; reductionPerLevel: number; maxLevel: number } | null;
  crisis: { id: string; effect: string; minutes?: number; days?: number; cashPct?: number };
  subSources?: Record<string, LocalizedText & { dormantUntilChapter?: number }>;
}

export interface AgenciesData {
  movementPerSecond: number;
  thresholds: { warning: number; raid: number; crisis: number };
  thresholdCooldownMinutes: number;
  raid: {
    closeCopiesPct: number;
    minCopies: number;
    closeMinutes: number;
    cashLossPct: number;
    relief: number;
  };
  crisisRelief: number;
  bribe: { weekDays: number; missedSpike: number; lifetimeDivisor: number; exponent: number };
  agencies: AgencyDef[];
  meters: {
    greed: {
      bonuses: { at: number; unlockPool?: string; incomeMult?: number; soldierCostMult?: number }[];
      betrayalMultPer100: number;
      fedsHalfPointReductionPer250: number;
    };
    anxiety: {
      perMinute: { perTenSuspicionOver30: number; perActiveThreat: number; calmWhenBelow30: number };
      thresholds: { paranoid: number; penalty: number; breakdown: number };
      penaltyIncomeMult: number;
      penaltyLoyaltyPerDay: number;
      toleranceBase: number;
      toleranceWindowMinutes: number;
    };
    fear: { decayPerMinute: number; restingValue: number; lowCrisis: number; highCrisis: number };
  };
}

// ---------- factions.json ----------
export interface FactionDef {
  id: FactionId;
  name: LocalizedText;
  feel: LocalizedText;
  color: string;
  homeDistrict: string;
  bossNpc: string;
  rivalId: string;
  ladder: LocalizedText[];
  perks: Record<string, number>;
  rules: string[];
  uniqueRacket: string;
  kidCeiling: boolean;
  playable?: boolean;
  special?: string;
}

export interface RankGate {
  rank: number;
  respect?: number;
  lifetime?: number;
  blocks?: number;
  /** 0.4.0 §9: the office stage this rank needs. */
  officeStage?: number;
  storyCard?: string;
  chapter?: number;
}

export interface RivalDef {
  id: string;
  npc: string;
  factionId: FactionId;
  stat: string;
  statStart: number;
  baseAggression: number;
  traitsPool: string[];
  respectDrainPerWeek?: number;
  heatSpillCops?: number;
  silence?: {
    days: number;
    incomeMult: number;
    copsViceTargetBonus: number;
    disableBribes: boolean;
    closeRandomBusinessType: boolean;
    tributePctOfCash: number;
  };
  patienceLoss?: Record<string, number>;
  loyaltyDrainPerDay?: number;
  loyaltyDrainAboveDebt?: number;
  collectionAboveDebt?: number;
}

export interface FactionsData {
  playableAtLaunch: FactionId[];
  factions: FactionDef[];
  rankGates: RankGate[];
  rivals: RivalDef[];
  ai: {
    attackChanceMult: number;
    expandChancePerDay: number;
    defenderRegenPerDay: number;
    phaseRisingRatio: number;
    phaseFallingRatio: number;
    phaseStrengthMult: Record<string, number>;
    traitAggression: Record<string, number>;
    maxAttackChancePerDay: number;
    attacksFromBeat: number;
    expandFromDay: number;
    attackSizeFromNeighbors: number;
    attackSizeFlat: number;
    silenceEndPatience: number;
    /** 0.4.0: a rival's odds of taking a border block at which it shows a warning marker. */
    threatAt: number;
    /** 0.4.0: daily attack chance at which a family reads as wary / hostile. */
    attitude: { wary: number; hostile: number };
    movesKept: number;
    historyDays: number;
  };
  kidTitle: LocalizedText;
}

// ---------- origins.json ----------
export interface OriginDef {
  id: string;
  name: LocalizedText;
  pitch: LocalizedText;
  difficulty: string;
  defaultFaction: FactionId;
  start: {
    cash: number;
    respect: number;
    fear: number;
    anxiety: number;
    greed: number;
    soldiers: number;
    crew: string[];
  };
  crewRoles?: Record<string, string>;
  flags: Record<string, boolean | number>;
  perks: Record<string, number>;
  introPanels: LocalizedText[];
  firstCard: string;
}

// ---------- crew.json ----------
export interface CrewRoleDef {
  id: string;
  name: LocalizedText;
  hireCost: number;
  wagePerDay: number;
  effect: Record<string, unknown>;
  unlock: { rank: number };
  promoteFrom?: string[];
  slotsByRank?: Record<string, number>;
}

export interface TraitDef {
  id: string;
  name: LocalizedText;
  loyaltyBase?: number;
  skimMult?: number;
  defectMult?: number;
  warStrengthMult?: number;
  pressureMult?: number;
  secretLeakChance?: number;
  daPressureAdd?: number;
  unpaidPenaltyMult?: number;
  incomeMult?: number;
  respectGainMult?: number;
  wageMult?: number;
  forbiddenRacketLoyaltyHit?: number;
  publicViolenceChance?: number;
  unlocksPool?: string;
  /** 0.4.0 §11: only a heavy hitter Muscle comes with it; never rolled on other hires. */
  heavyOnly?: boolean;
}

export interface CrewData {
  roles: CrewRoleDef[];
  loyalty: {
    driftPerDay: number;
    paidBonusPerDay: number;
    unpaidPenaltyPerDay: number;
    skimBelow: number;
    skimPct: number;
    snitchBelow: number;
    snitchChancePerDay: number;
    snitchDaSpike: number;
    defectBelow: number;
    defectChancePerDay: number;
    baseLoyaltyGenerated: number;
    highFearRatMult: number;
  };
  traits: TraitDef[];
  namePools: { first: string[]; last: string[]; nicknames: string[]; women?: string[] };
  letGo: LetGoRules;
  muscle: MuscleRules;
}

export type GradeId = 'regular' | 'tough' | 'heavy';

/** 0.4.0 §11 (crew.json "muscle"): Muscle grades, top-dollar hires and squads. */
export interface MuscleRules {
  note: string;
  grades: { id: GradeId; mult: number; name: LocalizedText }[];
  /** [regular, tough, heavy], summing to 1. */
  odds: { regular: [number, number, number]; topDollar: [number, number, number] };
  rankShift: { tough: number; heavy: number };
  topDollarCostMult: number;
  heavyTraits: string[];
  squad: {
    size: number;
    strengthBonus: number;
    guardDefenseBonus: number;
    maxByRank: Record<string, number>;
    name: LocalizedText;
  };
  hurtPerSoldierLost: number;
  hurtHeadline: LocalizedText;
  capoLoyalty: number;
}

export type LetGoOption = 'plain' | 'envelope' | 'word' | 'away';

/** Letting someone go (0.4.0, crew.json "letGo"): the chance they talk, the options, what follows. */
export interface LetGoRules {
  note: string;
  base: number;
  loyaltyPivot: number;
  loyaltyWeight: number;
  perDayOnCrew: number;
  daysCap: number;
  perRacketKnown: number;
  knowsRacketEveryDays: number;
  perWar: number;
  perVisit: number;
  perUnpaidDay: number;
  traits: Record<string, number>;
  sawSomethingTag: string;
  sawSomething: number;
  heatWeight: number;
  fearWeight: number;
  min: number;
  max: number;
  bands: { medium: number; high: number };
  grudge: {
    base: number;
    lowLoyaltyBelow: number;
    lowLoyaltyAdd: number;
    traits: Record<string, number>;
    max: number;
    rivalDefenders: number;
  };
  options: Record<
    LetGoOption,
    {
      wageDays: number;
      talkMult: number;
      grudgeMult: number;
      fearAtLeast?: number;
      backfireTalkMult?: number;
      backfireGrudgeMult?: number;
    }
  >;
  talk: { cops: number; da: number; pressureMult: number; pressureDays: number; racketsTold: number };
  consequenceDays: [number, number];
  returnAfterDays: [number, number];
  followUps: LetGoFollowUps;
}

/** One visit queued after a Let go outcome: due inDays later, dropped if its card's `when` fails for windowDays. */
export interface LetGoFollowUp {
  card: string;
  inDays: number;
  windowDays: number;
}

export interface LetGoFollowUps {
  note: string;
  /** Queued when a talker's talk lands (Doyle, the detective, the Fed). */
  afterTalk: LetGoFollowUp[];
  /** Queued on the talker's return day (returnAfterDays); inDays counts from that day. */
  onReturn: LetGoFollowUp;
  /** The role a talker rejoins as when the save has no record of theirs (saves before 0.4.3). */
  rejoinFallbackRole: string;
}

// ---------- npcs.json ----------
export interface NpcDef {
  id: string;
  name: string;
  nickname?: string | null;
  role: string;
  faction: FactionId | null;
  traits: string[];
  baseLoyalty: number;
  portrait: string;
  visitStyle: string;
  voice: string;
}

export interface GeneratedTemplate {
  namePool: string[];
  useCrewNamePools?: boolean;
  role: string;
  /** The drawn portrait; with `look`, only the seated body in the office uses it. */
  portrait: string;
  /** A face built from the portrait parts atlas, seeded by the generated name (gender and outfit fixed here). */
  look?: { gender: 'man' | 'woman'; outfit: string };
}

export interface NpcsData {
  npcs: NpcDef[];
  generated: Record<string, GeneratedTemplate>;
}

// ---------- city.json ----------
export interface DistrictDef {
  id: string;
  name: LocalizedText;
  lots: number;
  busyness: number;
}

export interface BlockDef {
  id: string;
  name: string;
  district: string;
  x: number;
  y: number;
  neighbors: string[];
  lots: number;
  busyness: number;
  startOwner: Owner;
  startDefenders: number;
}

export interface PlaceAction {
  type: 'visit' | 'activity' | 'shop' | 'bribe' | 'recruit';
  id?: string;
  kind?: 'luxury' | 'pets';
  items?: string[];
  agencies?: AgencyId[];
  roles?: string[];
  when?: Condition;
  profiles?: Profile[];
}

export interface PlaceDef {
  id: string;
  name: LocalizedText;
  district: string;
  block: string;
  blurb: LocalizedText;
  actions: PlaceAction[];
  pos: [number, number];
  icon: string;
  unlock?: Condition;
  emptyLines?: LocalizedText[];
}

/** City map zoom levels, detail thresholds and ambient life (0.4.0, data/city.json "view"). */
export interface CityView {
  note: string;
  /** Multipliers of the fit scale; level index 1 = fit. */
  levels: number[];
  /** The first level index (1 = fit) at which each layer shows. */
  detail: {
    districts: number;
    borders: number;
    streetNames: number;
    districtNames: number;
    placeNames: number;
    defenders: number;
    life: number;
  };
  doubleTapMs: number;
  wheelStepMs: number;
  pinchStep: number;
  /** Map labels keep this on-screen size (CSS px) at every zoom. */
  labelCssPx: { district: number; street: number; place: number; defenders: number };
  minimapCssWidth: number;
  storageKey: string;
  budgetMs: number;
  life: {
    smoke: [number, number][];
    smokeEveryMs: number;
    smokeMax: number;
    smokeRisePx: number;
    smokeLifeMs: number;
    /** [y, fromX, toX] in native map pixels. */
    boatLanes: [number, number, number][];
    boats: number;
    boatSpeed: number;
    nightTint: number;
    windowsLit: number;
    policeCopsFrom: number;
    policeBusyFrom: number;
    policeMax: number;
  };
}

export interface CityData {
  cityName: LocalizedText;
  grid: { w: number; h: number };
  districts: DistrictDef[];
  blocks: BlockDef[];
  places: PlaceDef[];
  map: { art: string; native: [number, number]; cell: [number, number] };
  view: CityView;
  placeRules: {
    visitCooldownDays: number;
    rivalBlockEncounterChance: number;
    emptyVisit: { respect: number };
  };
  war: {
    respectPerWin: number;
    fearOnWin: number;
    fearOnLoss: number;
    copsPerWar: number;
    daPerBusyness: number;
    witnessChance: number;
    durationMs: number;
    neutralDefenderRegen: number;
    garrisonShare: number;
    muscleDefenseBonus: number;
    muscleDefenseCap: number;
    holdRespect: number;
    holdFear: number;
    storySendShare: number;
  };
}

// ---------- lifestyle.json ----------
export interface ActivityDef {
  id: string;
  name: LocalizedText;
  anxiety: number;
  cost: { incomeSeconds: number; min: number };
  cooldownMinutes?: number;
  cooldownDays?: number;
  side: {
    leakCardIfTrait?: string;
    leakChance?: number;
    leakCard?: string;
    suspicion?: Partial<Record<AgencyId, number>>;
    cardChance?: number;
    cardPool?: string;
    incomeMult?: number;
    minutes?: number;
    greed?: number;
    hangoverMinutes?: number;
    clickMult?: number;
    opensMinigames?: string[];
  };
  unlock: { rank?: number; flag?: string };
  profiles: Profile[];
  icon: string;
}

export interface LuxuryDef {
  id: string;
  name: LocalizedText;
  cost: number;
  anxiety: number;
  greed: number;
  fedsSpike: number;
  unlocks: string[];
  chapter: number;
  icon: string;
}

export interface PetDef {
  id: string;
  name: LocalizedText;
  cost: number;
  upkeepPerDay: number;
  effects: {
    ambushChanceMult?: number;
    fearInVisits?: number;
    anxietyRelief?: number;
    respectWithRivals?: number;
    greed?: number;
  };
  risks: {
    unfedDays?: number;
    card?: string;
    growsAfterDays?: number;
    repeatsSecretsChance?: number;
    suspicion?: Partial<Record<AgencyId, number>>;
  };
  icon: string;
  office: { sprite: string; slot: string; grown?: { sprite: string; slot: string } };
}

export interface OfficeItemDef {
  id: string;
  name: LocalizedText;
  cost: number;
  upkeepPerDay?: number;
  effects: Record<string, number | boolean>;
  icon: string;
  office?: { sprite: string; slot?: string; replaces?: string };
}

export interface LifestyleData {
  activities: ActivityDef[];
  tolerance: { base: number; windowMinutes: number };
  luxury: LuxuryDef[];
  pets: PetDef[];
  officeItems: OfficeItemDef[];
  appearance: {
    genders: string[];
    skinTones: number;
    faces: number;
    hairStyles: number;
    hairColors: number;
    startOutfits: string[];
    tattooSlots: string[];
    storyTattoos: string[];
    scars: string[];
    outfitParts: Record<string, string>;
    accessories: Record<string, string>;
  };
  officeSlots: Record<string, { pick?: boolean; note: string }>;
  passive: { anxietyReliefPerPointPerMinute: number; fearRestPerPetPoint: number };
}

// ---------- chapters.json / endings.json ----------
export interface BeatDef {
  beat: number;
  title: LocalizedText;
  goal: LocalizedText;
}

export interface ChapterDef {
  id: number;
  year: number;
  title: LocalizedText;
  beats: BeatDef[];
}

export type GoalKind =
  'clicks' | 'own' | 'visits' | 'lifetime' | 'upgrades' | 'crew' | 'bribe' | 'blocks' | 'rank';

/** A short goal for the Goals panel (SPEC §13.6); progress is read from the save. */
export interface GoalDef {
  id: string;
  kind: GoalKind;
  n: number;
  biz?: string;
}

export interface ChaptersData {
  chapters: ChapterDef[];
  goals: GoalDef[];
}

export interface EndingDef {
  id: string;
  title: LocalizedText;
  epilogue: LocalizedText;
  priority: number;
  when: Condition;
  scene?: string;
}

export interface EndingsData {
  endings: EndingDef[];
}

// ---------- audio.json ----------
export interface AudioData {
  music: { key: string; title: string; artist: string; file: string; launch: boolean; use: string }[];
  sfx: { key: string; use: string; file: string }[];
  moments: Record<string, string>;
  /** A track that is not shipped plays this one instead (keys starting with _ are notes). */
  fallbacks: Record<string, string>;
  crossfadeMs: number;
  /** From this share of the game day on, the office plays its night cue. */
  nightFromDayFraction: number;
}

// ---------- strings ----------
export type Strings = Record<string, string>;

// ---------- the loaded bundle ----------
// ---------- retention.json (docs/RETENTION.md A1–A7, F4) ----------
export interface RetentionData {
  favor: { nextVisitMinSec: number; nextVisitMaxSec: number };
  tipoff: {
    warnAt: number;
    cooldownMinutes: number;
    minActiveMinutes: number;
    expireSec: number;
    lieLow: { closeMinutes: number; suspicionDrop: number };
    grease: { incomeMinutes: number; minCash: number; suspicionDrop: number };
  };
  away: { heatChangeMin: number };
  progress: { nearPct: number };
  restPoint: { projectHours: number[] };
  bookkeeper: { offlineEfficiency: number; capHours: number };
  breakNudge: { afterMinutes: number; snoozeMinutes: number };
  calm: { tipoffExtraSec: number };
  callbacks: { memory: number };
}

// ---------- office.json (0.4.0: Hustle desk items, office condition) ----------
export interface ArtBox {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface OfficeData {
  /** Hustle tier id → where its desk item (office_hustle_<id>) sits in office art pixels. */
  hustleItems: Record<string, ArtBox>;
  condition: OfficeCondition;
  idles: OfficeIdles;
}

/** [x, y, w, h] in a sprite's own pixels. */
export type Rect = [number, number, number, number];
/** [dx, dy, holdMs]: a part's offset and how long it holds there. */
export type IdleKey = [number, number, number];

/** 0.4.0 §10: the pets' and bodyguard's idle loops, drawn in code over each sprite. */
export interface OfficeIdles {
  fps: number;
  lookMs: number;
  budgetMs: number;
  threatPools: string[];
  sprites: Record<string, IdleSprite>;
}
export interface IdleSprite {
  breathe?: { split: number; periodMs: number };
  acts?: { rect?: Rect; every: [number, number]; keys: IdleKey[] }[];
  blink?: { rects: Rect[]; sample: [number, number]; every: [number, number]; ms: number };
  look?: { rects: Rect[]; dx: number };
  step?: { keys: IdleKey[] };
  fish?: { tank: Rect; colors: string[]; speed: number };
  bubbles?: { from: [number, number]; top: number; everyMs: number; speed: number; max: number };
}

/** A repair (removes `defect`) or, at stage 3, a Boss touch (adds `upgrade`, or is done by owning `item`). */
export interface OfficeProject {
  id: string;
  stage: number;
  defect?: string;
  upgrade?: string;
  item?: string;
  cost: number;
  effects: { anxietyRelief?: number; respectInVisits?: number };
  name: LocalizedText;
  desc: LocalizedText;
}

export interface OfficeCondition {
  legacyStage: number;
  maxStage: number;
  stages: { id: number; name: LocalizedText; desc: LocalizedText }[];
  startByOrigin: Record<string, number>;
  /** Origin → an office item they start with (the heir's father's portrait). */
  inherited: Record<string, string>;
  /** Origin flavor overlays, gone once the stage reaches untilStage (or the flag is set). */
  originDecor: Record<string, { id: string; untilStage: number; untilFlag?: string }[]>;
  requires: { items: Record<string, number>; pets: Record<string, number> };
  projects: OfficeProject[];
  /** Overlay id → where office_defect_<id> / office_upgrade_<id> sits (art px). */
  art: Record<string, ArtBox>;
  drip: { from: [number, number]; to: [number, number]; everyMs: number; jitterMs: number; fallMs: number };
  flicker: { everyMs: [number, number]; flickers: [number, number]; halfMs: number };
}

export interface RawData {
  economy: EconomyData;
  agencies: AgenciesData;
  factions: FactionsData;
  /** `quickStart`: the origin a first visit starts as, with no title or creator (screens.tsx → quickStart). */
  origins: { quickStart: string; origins: OriginDef[] };
  crew: CrewData;
  npcs: NpcsData;
  city: CityData;
  lifestyle: LifestyleData;
  chapters: ChaptersData;
  endings: EndingsData;
  audio: AudioData;
  retention: RetentionData;
  office: OfficeData;
  cards: Card[];
  strings: { en: Strings; es: Strings };
}

export interface GameData extends RawData {
  profile: Profile;
  business: Map<string, BusinessDef>;
  agency: Map<AgencyId, AgencyDef>;
  faction: Map<FactionId, FactionDef>;
  rival: Map<string, RivalDef>;
  origin: Map<string, OriginDef>;
  role: Map<string, CrewRoleDef>;
  trait: Map<string, TraitDef>;
  npc: Map<string, NpcDef>;
  block: Map<string, BlockDef>;
  district: Map<string, DistrictDef>;
  place: Map<string, PlaceDef>;
  activity: Map<string, ActivityDef>;
  luxury: Map<string, LuxuryDef>;
  pet: Map<string, PetDef>;
  item: Map<string, OfficeItemDef>;
  card: Map<string, Card>;
}
