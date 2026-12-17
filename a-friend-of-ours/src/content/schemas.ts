// Content schemas (SPEC §8.1, §21). Dev/test only: imported by scripts/validate.ts and unit tests,
// never by the game bundle.
import { z } from 'zod';

export const Profile = z.enum(['portal12', 'mature']);
export const Localized = z.object({ en: z.string().min(1), es: z.string().optional() });
export const AgencyId = z.enum(['cops', 'vice', 'da', 'feds']);

const NumOp = {
  eq: z.number().optional(),
  gte: z.number().optional(),
  gt: z.number().optional(),
  lte: z.number().optional(),
  lt: z.number().optional(),
};
const NumOpObj = z.strictObject(NumOp);

export type ConditionT = unknown;
export const Condition: z.ZodType<ConditionT> = z.lazy(() =>
  z.union([
    z.strictObject({ all: z.array(Condition) }),
    z.strictObject({ any: z.array(Condition) }),
    z.strictObject({ not: Condition }),
    z.strictObject({ stat: z.string(), ...NumOp }),
    z.strictObject({ flag: z.string(), ...NumOp, eq: z.union([z.boolean(), z.number()]).optional() }),
    z.strictObject({ rank: NumOpObj }),
    z.strictObject({ chapter: z.union([z.number(), NumOpObj]) }),
    z.strictObject({ beat: NumOpObj }),
    z.strictObject({ blocks: NumOpObj }),
    z.strictObject({ faction: z.array(z.string()) }),
    z.strictObject({ origin: z.array(z.string()) }),
    z.strictObject({ owns: z.string(), ...NumOp }),
    z.strictObject({ hasItem: z.string() }),
    z.strictObject({ hasPet: z.string() }),
    z.strictObject({ chance: z.number().min(0).max(1) }),
    z.strictObject({ profile: Profile }),
    z.strictObject({
      rival: z.string(),
      stat: z.string().optional(),
      phase: z.string().optional(),
      ...NumOp,
    }),
    z.strictObject({
      npc: z.string(),
      loyalty: NumOpObj.optional(),
      hasTag: z.string().optional(),
      status: z.string().optional(),
      inCrew: z.boolean().optional(),
    }),
  ]),
);

export type EffectT = unknown;
const hidden = { hidden: z.boolean().optional() };
export const Effect: z.ZodType<EffectT> = z.lazy(() =>
  z.union([
    z.strictObject({
      chance: z.number().min(0).max(1),
      then: z.array(Effect),
      else: z.array(Effect).optional(),
      ...hidden,
    }),
    z.strictObject({ add: z.record(z.string(), z.number()), ...hidden }),
    z.strictObject({ addPct: z.record(z.string(), z.number()), ...hidden }),
    z.strictObject({ flag: z.record(z.string(), z.union([z.boolean(), z.number(), z.string()])) }),
    z.strictObject({
      npc: z.string(),
      addTag: z.string().optional(),
      removeTag: z.string().optional(),
      tagDays: z.number().optional(),
      loyalty: z.number().optional(),
      status: z.enum(['active', 'jailed', 'gone', 'defected']).optional(),
      days: z.number().optional(),
      join: z.string().optional(),
      rejoin: z.boolean().optional(),
      setLoyalty: z.number().min(0).max(100).optional(),
      ...hidden,
    }),
    z.strictObject({
      rival: z.string(),
      stat: z.string().optional(),
      add: z.number().optional(),
      phase: z.string().optional(),
      ...hidden,
    }),
    z.strictObject({
      business: z.string(),
      close: z
        .strictObject({
          minutes: z.number().positive().optional(),
          days: z.number().positive().optional(),
          copies: z.union([z.number(), z.string().regex(/^\d+%$/)]),
        })
        .refine((c) => c.minutes !== undefined || c.days !== undefined, 'close needs minutes or days')
        .optional(),
      remove: z.number().optional(),
    }),
    z.strictObject({ unlock: z.string() }),
    z.strictObject({
      boost: z.strictObject({ id: z.string(), mult: z.number().positive(), minutes: z.number().positive() }),
    }),
    z.strictObject({ followUp: z.strictObject({ card: z.string(), inDays: z.number().min(0) }) }),
    z.strictObject({ news: Localized }),
    z.strictObject({ war: z.strictObject({ target: z.enum(['adjacent_rival_block', 'adjacent_block']) }) }),
    z.strictObject({ setFaction: z.string() }),
    z.strictObject({ rankUp: z.literal(true) }),
    z.strictObject({ bribe: z.strictObject({ agency: AgencyId, setLevel: z.number().int().min(0).max(3) }) }),
    z.strictObject({ unlockTattoo: z.string() }),
    z.strictObject({ addScar: z.string() }),
    z.strictObject({ beat: z.number().int().min(1) }),
    z.strictObject({ endChapter: z.number().int().min(1) }),
    z.strictObject({ ending: z.string() }),
  ]),
);

export const POOLS = [
  'police',
  'crew',
  'rival',
  'family',
  'street',
  'story',
  'note',
  'lifestyle',
  'opportunity',
  'exclusive',
  'paranoid',
  'disrespect',
  'superstition',
  'place',
  'rival_encounter',
  'contact',
  'war',
  'letgo',
] as const;

export const TEXT_LIMIT = 360;
export const LABEL_LIMIT = 48;
export const RESULT_LIMIT = 240;

export const CardOption = z.strictObject({
  label: Localized,
  requires: Condition.optional(),
  visibleWhen: Condition.optional(),
  effects: z.array(Effect),
  result: Localized,
});

export const Card = z.strictObject({
  id: z.string().regex(/^ch\d+_[a-z0-9_]+$/),
  pool: z.enum(POOLS),
  place: z.string().optional(),
  chapter: z.number().int().min(1),
  speaker: z.string().min(1),
  kind: z.enum(['visit', 'note', 'phone', 'scene']),
  profiles: z.array(Profile).min(1),
  priority: z.number().min(0),
  once: z.boolean(),
  weight: z.number().min(0),
  cooldownDays: z.number().min(0),
  when: Condition,
  text: Localized,
  options: z.array(CardOption).min(1).max(4),
  onIgnore: z.array(Effect).optional(),
  scene: z.string().optional(),
  draft: z.boolean().optional(),
  note: z.string().optional(),
});

export const CardFile = z.object({ note: z.string().optional(), cards: z.array(Card) });

// Data files: the shapes the game reads. Looser than cards (loose objects) because they carry notes.
export const BusinessDef = z.looseObject({
  id: z.string(),
  name: Localized,
  baseCost: z.number().positive(),
  baseIncome: z.number().positive(),
  lots: z.number().int().min(1),
  extraUpgradeAt: z.array(z.number().int().positive()).optional(),
  unlock: z.looseObject({}),
  profiles: z.array(Profile).optional(),
});
export const Economy = z.looseObject({
  businesses: z.array(BusinessDef).min(1),
  dayLengthMs: z.number().positive(),
  offline: z.looseObject({
    capHours: z.number(),
    efficiency: z.number(),
    minSeconds: z.number(),
    anxietyDropPct: z.number(),
  }),
  visits: z.looseObject({ minGapMs: z.number(), maxGapMs: z.number(), waitMs: z.number() }),
  rewarded: z.looseObject({ minCash: z.number() }),
  click: z.looseObject({
    flat: z.number().min(0),
    upgrades: z
      .array(
        z.looseObject({
          id: z.string(),
          name: Localized,
          desc: Localized,
          cost: z.number().positive(),
          effect: z.looseObject({
            flat: z.number().positive().optional(),
            pct: z.number().positive().optional(),
          }),
        }),
      )
      .min(1),
    respectPerClick: z.number().min(0),
    respectFromClicksCap: z.number().min(0),
  }),
  escalation: z.looseObject({
    hire: z.looseObject({ growth: z.record(z.string(), z.number().min(1)), wageGrowth: z.number().min(1) }),
    soldiers: z.looseObject({ perBlock: z.number().min(0) }),
    safehouse: z.looseObject({ perBlock: z.number().min(0), perOwned: z.number().min(1) }),
    bribe: z.looseObject({ perRank: z.number().min(0), heatFrom: z.number(), perHeat: z.number().min(0) }),
    activity: z.looseObject({ perTier: z.number().min(0) }),
  }),
});
const ArtBox = z.looseObject({
  x: z.number().int().min(0),
  y: z.number().int().min(0),
  w: z.number().int().positive(),
  h: z.number().int().positive(),
});
const Txt = z.strictObject({ en: z.string().min(1), es: z.string().min(1) });
const Rect = z.tuple([
  z.number().int().min(0),
  z.number().int().min(0),
  z.number().int().positive(),
  z.number().int().positive(),
]);
const IdleKeys = z.array(z.tuple([z.number().int(), z.number().int(), z.number().min(0)])).min(1);
const Span = z.tuple([z.number().positive(), z.number().positive()]);
const IdleSprite = z.strictObject({
  breathe: z.strictObject({ split: z.number().int().positive(), periodMs: z.number().positive() }).optional(),
  acts: z.array(z.strictObject({ rect: Rect.optional(), every: Span, keys: IdleKeys })).optional(),
  blink: z
    .strictObject({
      rects: z.array(Rect).min(1),
      sample: z.tuple([z.number().int().min(0), z.number().int().min(0)]),
      every: Span,
      ms: z.number().positive(),
    })
    .optional(),
  look: z.strictObject({ rects: z.array(Rect).min(1), dx: z.number().int() }).optional(),
  step: z.strictObject({ keys: IdleKeys }).optional(),
  fish: z
    .strictObject({ tank: Rect, colors: z.array(z.string()).min(1), speed: z.number().positive() })
    .optional(),
  bubbles: z
    .strictObject({
      from: z.tuple([z.number().int().min(0), z.number().int().min(0)]),
      top: z.number().int().min(0),
      everyMs: z.number().positive(),
      speed: z.number().positive(),
      max: z.number().int().positive(),
    })
    .optional(),
});
export const Office = z.looseObject({
  hustleItems: z.record(z.string(), ArtBox),
  idles: z.looseObject({
    fps: z.number().min(4).max(6),
    lookMs: z.number().positive(),
    budgetMs: z.number().positive(),
    threatPools: z.array(z.string()),
    sprites: z.record(z.string(), IdleSprite),
  }),
  condition: z.looseObject({
    legacyStage: z.number().int().min(0),
    maxStage: z.number().int().positive(),
    stages: z.array(z.strictObject({ id: z.number().int().min(0), name: Txt, desc: Txt })),
    startByOrigin: z.record(z.string(), z.number().int().min(0)),
    inherited: z.record(z.string(), z.string()),
    originDecor: z.record(
      z.string(),
      z.array(
        z.strictObject({
          id: z.string(),
          untilStage: z.number().int().min(0),
          untilFlag: z.string().optional(),
        }),
      ),
    ),
    requires: z.strictObject({
      items: z.record(z.string(), z.number().int().min(0)),
      pets: z.record(z.string(), z.number().int().min(0)),
    }),
    projects: z.array(
      z.strictObject({
        id: z.string(),
        stage: z.number().int().min(0),
        defect: z.string().optional(),
        upgrade: z.string().optional(),
        item: z.string().optional(),
        cost: z.number().min(0),
        effects: z.strictObject({
          anxietyRelief: z.number().min(0).optional(),
          respectInVisits: z.number().min(0).optional(),
        }),
        name: Txt,
        desc: Txt,
      }),
    ),
    art: z.record(z.string(), ArtBox),
    drip: z.strictObject({
      from: z.tuple([z.number(), z.number()]),
      to: z.tuple([z.number(), z.number()]),
      everyMs: z.number().positive(),
      jitterMs: z.number().min(0),
      fallMs: z.number().positive(),
    }),
    flicker: z.strictObject({
      everyMs: z.tuple([z.number().positive(), z.number().positive()]),
      flickers: z.tuple([z.number().int().positive(), z.number().int().positive()]),
      halfMs: z.number().positive(),
    }),
  }),
});
export const Retention = z.looseObject({
  favor: z.looseObject({ nextVisitMinSec: z.number().positive(), nextVisitMaxSec: z.number().positive() }),
  tipoff: z.looseObject({
    warnAt: z.number().min(0).max(100),
    cooldownMinutes: z.number().positive(),
    minActiveMinutes: z.number().min(0),
    expireSec: z.number().positive(),
    lieLow: z.looseObject({ closeMinutes: z.number().positive(), suspicionDrop: z.number().positive() }),
    grease: z.looseObject({
      incomeMinutes: z.number().positive(),
      minCash: z.number().min(0),
      suspicionDrop: z.number().positive(),
    }),
  }),
  away: z.looseObject({ heatChangeMin: z.number().min(0) }),
  progress: z.looseObject({ nearPct: z.number().gt(0).lte(1) }),
  restPoint: z.looseObject({ projectHours: z.array(z.number().positive()).min(1) }),
  bookkeeper: z.looseObject({ offlineEfficiency: z.number().gt(0).lte(1), capHours: z.number().positive() }),
  breakNudge: z.looseObject({ afterMinutes: z.number().positive(), snoozeMinutes: z.number().positive() }),
  calm: z.looseObject({ tipoffExtraSec: z.number().min(0) }),
  callbacks: z.looseObject({ memory: z.number().int().positive() }),
});
export const Npcs = z.looseObject({
  npcs: z.array(z.looseObject({ id: z.string(), name: z.string(), traits: z.array(z.string()) })),
  generated: z.record(
    z.string(),
    z.looseObject({
      namePool: z.array(z.string()),
      portrait: z.string(),
      look: z.strictObject({ gender: z.enum(['man', 'woman']), outfit: z.string() }).optional(),
    }),
  ),
});
export const City = z.looseObject({
  blocks: z.array(
    z.looseObject({
      id: z.string(),
      district: z.string(),
      neighbors: z.array(z.string()),
      startOwner: z.string(),
    }),
  ),
  districts: z.array(z.looseObject({ id: z.string() })),
  places: z.array(
    z.looseObject({
      id: z.string(),
      block: z.string(),
      actions: z.array(z.looseObject({ type: z.string() })),
    }),
  ),
  view: z.object({
    note: z.string(),
    levels: z.array(z.number().int().min(1)).min(1),
    detail: z.object({
      districts: z.number().int().min(1),
      borders: z.number().int().min(1),
      streetNames: z.number().int().min(1),
      districtNames: z.number().int().min(1),
      placeNames: z.number().int().min(1),
      defenders: z.number().int().min(1),
      life: z.number().int().min(1),
    }),
    doubleTapMs: z.number().positive(),
    wheelStepMs: z.number().positive(),
    pinchStep: z.number().gt(1),
    labelCssPx: z.object({
      district: z.number().positive(),
      street: z.number().positive(),
      place: z.number().positive(),
      defenders: z.number().positive(),
    }),
    minimapCssWidth: z.number().int().min(44),
    storageKey: z.string(),
    budgetMs: z.number().positive(),
    life: z.object({
      smoke: z.array(z.tuple([z.number(), z.number()])),
      smokeEveryMs: z.number().positive(),
      smokeMax: z.number().int().min(0),
      smokeRisePx: z.number(),
      smokeLifeMs: z.number().positive(),
      boatLanes: z.array(z.tuple([z.number(), z.number(), z.number()])),
      boats: z.number().int().min(0),
      boatSpeed: z.number().positive(),
      nightTint: z.number().min(0).max(1),
      windowsLit: z.number().min(0).max(1),
      policeCopsFrom: z.number(),
      policeBusyFrom: z.number(),
      policeMax: z.number().int().min(0),
    }),
  }),
});
export const Chapters = z.looseObject({
  chapters: z.array(
    z.looseObject({
      id: z.number(),
      year: z.number(),
      title: Localized,
      beats: z.array(z.looseObject({ beat: z.number(), title: Localized, goal: Localized })),
    }),
  ),
  goals: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(['clicks', 'own', 'visits', 'lifetime', 'upgrades', 'crew', 'bribe', 'blocks', 'rank']),
      n: z.number().positive(),
      biz: z.string().optional(),
    }),
  ),
});
export const Endings = z.looseObject({
  endings: z.array(
    z.looseObject({
      id: z.string(),
      priority: z.number(),
      when: Condition,
      title: Localized,
      epilogue: Localized,
    }),
  ),
});
export const Strings = z.record(z.string(), z.string());

/** Words that must never appear in portal12 text (SPEC §21): drug names, drinking, smoking, gambling. */
export const BANNED_PORTAL = [
  'cocaine',
  'heroin',
  'marijuana',
  'narcotic',
  'dope',
  'booze',
  'whiskey',
  'whisky',
  'bourbon',
  'cigar',
  'cigarette',
  'blackjack',
  'roulette',
  'poker',
  'blood',
  'corpse',
];
