# A Friend of Ours — Game & Technical Specification (v1.1, Dec 2026)

Scope of this spec: the **Chapter 1 browser release** (CrazyGames, PEGI 12), built so Chapters 2–3, new playable families and the mature Steam edition plug in later without rewrites. Numbers here are starting values; balance lives in `data/` and is tuned with `npm run sim` and playtests.

---

## 0. Glossary
| Term | Meaning |
|---|---|
| Business | A racket the player owns copies of (protection route, numbers spot, bar…). Produces cash per second. |
| Block / District | City map cells. Blocks belong to factions; owning blocks gives business capacity ("lots"). |
| Visit / Storylet | A story event: a character walks into the office and offers 2–3 choices. Data-driven. |
| Note | A visit variant from The Shepherd: a courier drops a folded note. |
| Suspicion | Four police meters (Cops, Vice, D.A., Feds), 0–100 each. |
| Greed, Anxiety, Fear | 0–100 meters. Respect is an open-ended score used for ranks. |
| Profile | Content edition: `portal12` (browser) or `mature` (future Steam). |
| Day | In-game day = 120 s of active play. Calendar starts Monday, March 6, 1972. |

### 0.1 Setting & tone (official decisions)
- **Title:** A Friend of Ours. **City:** Port Haven, a fictional industrial port city on the US East Coast. **Era:** the 1970s; Chapter 1 opens Monday, March 6, 1972.
- **Tone:** grounded, cinematic crime drama. Realistic characters and believable dialogue; nobody is exaggerated or cartoonish (pets and luxury buys stay grounded too). **Themes:** loyalty, family, ambition, reputation, betrayal.
- **Districts:** The Flats, The Docks, Midtown, Downtown, The Heights, Route 9 (The Hills, the Shepherd's home, stay off-map).
- **Main cast:** Salvatore "Sal" Vescovi (Ferro capo, your father's old friend) · Tommy Rizzo (Ferro underboss, the numbers man) · Lou Marchetti (driver, your first friend) · Frankie Bellini (Bellini capo, Velvet's nephew) · Officer Pat Doyle (the cop on the take) · Mayor Frank Whitaker (City Hall) · the Fed (a Justice Department agent who never gives his name). Rival bosses: the Shepherd, Velvet Bellini, Sunny Varela, Preacher Hollis.
- **"Open world" = the open city:** the City tab is a map of Port Haven you can go anywhere on. Every district has places (a cab stand, the docks, a disco, City Hall, a motel on Route 9…) where you do things: visit and meet people, cope, shop, bribe, recruit (§11.1). No walking or driving avatar.
- **Chapters:** 1 = 1972 (the rise) · 2 = 1975–76 (the federal strike force, the shore casino vote, the lifestyle peak) · 3 = 1977–79 (the blackout night, RICO cases, witness protection, the eight endings).
- **Era cheat-sheet** (text and art): wide lapels, big shirt collars, wide ties, leather jackets, turtlenecks, aviator glasses, sideburns, mustaches, feathered or long hair; hats only on old-timers. Rotary and early push-button phones, hi-fi stereos and turntables, 8-tracks, CB radios, Polaroids, color TV, big sedans. Disco and funk in the clubs, soul and jazz-funk on the radio. Law: local police and the vice squad, the D.A., the Justice Department's organized crime strike forces, Treasury/IRS, Secret Service (counterfeiting), BNDD → DEA (July 1973), ATF (its own bureau from July 1972), FBI. RICO (1970), federal witness protection (1971).
- **Avoid:** 1940s–50s defaults (fedoras on everyone, zoot suits, spats, "swell"), anything after 1979 (cell phones, home computers, 1980s fashion), real criminals' names, film scenes and quotes.

---

## 1. Pillars (design tie-breakers)
1. **Live the movie** — the fantasy of the life; consequences are cinematic, never a lost save.
2. **Every capo remembers** — characters carry memory tags; choices come back days later.
3. **Greed is the antagonist** — more money always brings more danger.
4. **Respect the player's time** — idle progress, short sessions, no forced ads, no pay-to-win.
5. **Light enough for the web** — fast load, runs on mid-range phones.

---

## 2. Platforms, editions, constraints
| Build | Platform adapter | Profile | Ads | Notes |
|---|---|---|---|---|
| `build:crazygames` | `crazygames` | `portal12` | CrazyGames SDK v3 (midgame + rewarded) | Primary release |
| `build:itch` | `local` | `portal12` | none (rewarded offers use the cash alternative only) | Playtests, devlog |
| `build:mature` | `local` (Steam wrapper later) | `mature` | none | Future paid edition |
| `npm run dev` | `local` | `portal12` (switch with `?profile=mature`) | fake ad overlay | Debug panel on |

Hard constraints:
- Must load and play in current Chrome, Firefox, Safari, Edge, on desktop and mobile, in **landscape and portrait** (both first-class; rotating never loses state; desktop plays in landscape; see §15.1).
- CrazyGames: initial download ≤ 20 MB (mobile homepage limit), total ≤ 250 MB, ≤ 1,500 files. **Our budget: ≤ 5 MB initial, ≤ 25 MB total with music lazy-loaded** (§22).
- PEGI 12 for `portal12` (see §24 for the full profile matrix).
- Works with ad blockers; works offline after load (except platform cloud sync).

---

## 3. Architecture

### 3.1 Folder layout
```
/data                      # all content & balance (JSON). Validated by zod.
  economy.json  agencies.json  factions.json  origins.json  crew.json
  lifestyle.json  city.json  npcs.json  ranks (inside factions.json)
  /cards/ch1_*.json        # storylets, split by pool
  /strings/en.json  es.json
/src
  main.ts                  # boot: platform init → load data → load save → start loop → mount UI → start Phaser
  /sim                     # PURE game logic (no DOM/Phaser)
    state.ts               # GameState types + createInitialState()
    reducer.ts             # dispatch(action) → new state (immutable-ish; structuredClone avoided, use small copies)
    tick.ts                # advance(state, dtMs) fixed-step
    formulas.ts            # every number formula (tested)
    economy.ts  meters.ts  ranks.ts  crew.ts  rivals.ts  turf.ts  lifestyle.ts
    storylets/conditions.ts  effects.ts  selector.ts  queue.ts  explain.ts
    chapters.ts  endings.ts  offline.ts  rng.ts  calendar.ts
  /content                 # loading + zod schemas + profile filtering + cross-ref checks
  /platform                # Platform interface, crazygames.ts, local.ts, storage.ts, audio.ts
  /ui                      # Preact overlay
    App.tsx  /screens  /components  /hooks  styles.css  pixel.css
  /scenes                  # Phaser: BootScene, OfficeScene, CityScene, FxScene
  /i18n                    # t(), number/date formatting
  /debug                   # debug panel (tree-shaken from production unless VITE_DEBUG)
/assets
  /art        # pixel art generated by /tools/art (never hand-edited or auto-deleted)
  /placeholder# generated placeholders
  /audio /fonts (Press Start 2P, VT323 — OFL; the TTFs and their licenses ship in the kit's assets/fonts)
  manifest.json            # asset keys → files, sizes, frames
/scripts                   # sim.ts, validate.ts, check-size.ts, zip.ts
/tools/art                 # Python art generator (pixelkit, faces, outfits, cast, office, icons)
/tests                     # vitest + playwright
/docs                      # SPEC, ROADMAP, CHANGELOG, CREDITS
```

### 3.2 Runtime loop
- One `GameState` object owned by `src/sim/store.ts`.
- **Fixed-step simulation at 10 Hz** (100 ms). `requestAnimationFrame` accumulates real time; `advance(state, 100)` runs as many steps as needed (max 50 per frame; beyond that, use the offline calculator).
- When the tab is hidden: stop the RAF loop; on return, compute elapsed real time and apply **offline progress** (§5.9) if > 60 s, else run the fixed steps.
- The UI subscribes through signals. Numbers that change every tick (cash, income) update the DOM at most **4×/s**.
- Phaser scenes read the same store via a tiny adapter and react to sim events (`visitStarted`, `warResolved`, `raid`, `purchase`, …) emitted on an event bus.

### 3.3 Actions (player intents → reducer)
`hustleClick`, `visitPlace{placeId}`, `placeAction{placeId, actionIndex}`, `buyBusiness{id, mode: 1|10|'max'}`, `buyUpgrade{id}`, `chooseOption{visitId, optionIndex}`, `ignoreVisit`, `hireCrew{roleId}`, `fireCrew{npcId}`, `assignCapo{npcId, districtId}`, `payBribe{agency}`, `startAttack{blockId, soldiers}`, `buildSafehouse{blockId}`, `doActivity{id}`, `buyLuxury{id}`, `buyPet{id}`, `feedPets`, `buyOfficeItem{id}`, `setAppearance{...}`, `acceptRewardedOffer{offerId, viaAd: boolean}`, `newGame{...}`, `settings{...}`.

### 3.4 Determinism
- RNG: `mulberry32(seed)`; the seed and the RNG state are saved. Every random roll goes through `rng.next()` stored in state.
- Given the same save and the same actions, the sim must produce the same result (tested).

---

## 4. Game state model (TypeScript)
```ts
type AgencyId = 'cops' | 'vice' | 'da' | 'feds';
type MeterId = 'greed' | 'anxiety' | 'fear';
type FactionId = 'ferro' | 'bellini' | 'varela' | 'saints';
type Owner = 'player' | FactionId | 'neutral';

interface GameState {
  version: number;                 // save schema version
  profile: 'portal12' | 'mature';
  seed: number; rngState: number;
  clock: { activeMs: number; day: number; dayMs: number; lastSavedAt: number };
  player: {
    name: string; gender: 'man' | 'woman';
    appearance: { skin: number; face: number; hair: number; hairColor: number; outfit: string; facial: string | null; eyewear: string | null;
                  earrings: string | null; accessories: string[]; tattoos: { design: string; slot: 'neck' | 'hand' | 'forearm' }[]; scars: string[] };
                  // numbers index the option lists in player/portrait_parts.atlas.json (skin 1–6 → skin1…skin6)
    originId: string; factionId: FactionId | null; rankIndex: number;
  };
  cash: number; lifetimeEarnings: number;
  respect: number;                 // open-ended score
  meters: Record<MeterId, number>; // 0..100
  suspicion: Record<AgencyId, number>;      // 0..100 current value
  bribes: Record<AgencyId, { level: number; paidUntilDay: number }>;
  businesses: Record<string, { owned: number; upgrades: number; closedUntilMs: number; closedCopies: number }>;
  unlocked: Record<string, true>;  // businesses, activities, items, offers
  flags: Record<string, boolean | number>;
  npcs: Record<string, NpcState>;
  crew: string[];                  // npc ids currently in your crew
  rivals: Record<string, RivalState>;
  blocks: Record<string, { owner: Owner; defenders: number; safehouse: boolean }>;
  soldiers: number;                // unassigned soldiers
  places: { lastVisitDay: Record<string, number>; current: string | null };  // the open city (§11.1)
  visits: { current: VisitState | null; nextAtMs: number; history: string[]; seen: Record<string, number>; cooldownUntilDay: Record<string, number> };
  queue: { cardId: string; dueDay: number; context?: Record<string, string> }[];
  news: { day: number; text: LocalizedText }[];   // newest first, keep 30
  lifestyle: { owned: string[]; recentUses: { id: string; atMs: number }[]; pets: Record<string, { fedUntilDay: number; age: number }>; officeItems: string[] };
  boosts: { id: string; untilMs: number; mult: number }[];
  chapter: { id: number; beat: number; completed: boolean };
  ending: string | null;
  stats: { clicks: number; visitsAnswered: number; warsWon: number; warsLost: number; raids: number };
  settings: { lang: 'en' | 'es'; music: number; sfx: number; reducedMotion: boolean; textScale: number };
}
interface NpcState { id: string; status: 'active' | 'jailed' | 'gone' | 'defected'; loyalty: number; fear: number; tags: { tag: string; untilDay?: number }[]; role?: string; districtId?: string; traits: string[]; hiredDay?: number; unpaidDays: number }
interface RivalState { id: string; factionId: FactionId; phase: 'rising' | 'stable' | 'falling' | 'gone'; strength: number; traits: string[]; scars: number; stats: Record<string, number> } // stats: debt, patience, evidence…
interface VisitState { cardId: string; speakerId: string; startedMs: number; context?: Record<string, string> }
type LocalizedText = { en: string; es?: string };
```
`createInitialState(newGameOptions, data, seed)` builds the state from `origins.json` + `factions.json`.

---

## 5. Economy

### 5.1 Businesses (data: `economy.json`)
| id | Name | Base cost | Base income/s | Unlock | Lots used | Suspicion pressure per copy (cops/vice/da/feds) |
|---|---|---|---|---|---|---|
| protection | Protection route | 15 | 0.10 | start | 1 | 0.5 / 0 / 0 / 0 |
| numbers | Numbers spot | 120 | 0.9 | start | 1 | 0.6 / 0.8 / 0 / 0 |
| bar | Bar & grill | 1,500 | 9 | start | 1 | 0.2 / 0.4 / 0 / 0 |
| social_club | Social club | 18,000 | 55 | rank ≥ 1 (made) | 2 | 0 / 1.5 / 0.5 / 0 |
| nightclub | Nightclub | 250,000 | 400 | rank ≥ 2 (capo) | 3 | 1 / 4 / 2 / 0 |
| casino_hotel | Casino hotel | 4,000,000 | 2,600 | Chapter 2 | 5 | 0 / 8 / 6 / 4 |
| *Faction racket* | see §5.6 | | | rank ≥ 1 | | |
| counterfeit (portal12) / narcotics (mature) | Forbidden racket | 60,000 | 900 | accepted via storylet | 2 | 0 / 0 / 1 / 6 |
| laundromat | Laundromat (front) | 5,000 | 5 | rank ≥ 1 | 1 | feds −1.5 |
| restaurant | Family restaurant (front) | 40,000 | 30 | rank ≥ 2 | 2 | da −2 |

### 5.2 Formulas (`formulas.ts`)
- Cost of the next copy: `cost(n) = base × 1.15^n` (n = copies owned).
- Cost of buying k copies: `base × 1.15^n × (1.15^k − 1) / 0.15`.
- Max affordable: `k = floor( log( cash × 0.15 / (base × 1.15^n) + 1 ) / log(1.15) )`.
- Business income/s: `owned_active × baseIncome × 2^upgrades × factionMult × capoMult × globalMult`
  - `owned_active = owned − closedCopies` (raids close copies temporarily).
  - `capoMult = 1 + 0.25` if an Earner is assigned to that business type; capo district bonus per §9.
  - `globalMult = greedBonus × anxietyPenalty × boostMult × silencePenalty` (§6, §10, §17).
- Upgrades: one ×2 upgrade available at 1, 10, 25 and 50 owned. Upgrade cost `i` (0-based) = `base × 12 × 6^i`.
- Lots: each owned block gives `lots` (default 12). Total lots used = Σ owned × lotsUsed. Buying beyond capacity is blocked with the message "Need more territory". If capacity drops (block lost), close copies of the lowest tier first until it fits.
- Wages (crew upkeep): paid each in-game day (§9). Shown as $/s equivalent in the cash panel.
- **One income number.** Everywhere the game shows income (cash panel, Operation header, street chips) it reads the same selector, `incomeSummary()` in `src/sim/economy.ts`: income = Σ (racket gross − crew skim) per second; costs = (wages + upkeep per day) ÷ day length; kept = income − costs. Every rate is written with "/s".

### 5.3 Hustle (click)
`clickValue = (1 + clickFlat) × clickMult + grossIncome × clickPct`, starting `clickFlat 0, clickMult 1, clickPct 0`. Click upgrades in `economy.json` (e.g., "Better shoes" +1 flat, "Know the beat" clickPct 1%, "Street rep" clickPct +1%). Clicking also adds a tiny Respect trickle early (0.02 per click, capped at 30 total) so the first rank feels reachable.

### 5.4 Buy modes
The business list has a toggle **×1 / ×10 / Max**. Disabled buttons show the reason (cost, rank, lots).

### 5.5 Number formatting
`formatMoney(n)`: < 1,000 → `$842`; then 3 significant digits with suffixes K, M, B, T, Qa (`$12.4K`, `$3.51M`). Spanish uses a comma decimal (`$3,51M`). Income shows `+$56/s`. Pure function, tested.

### 5.6 Faction rackets (unlock at rank ≥ 1)
| Faction | Racket | Base cost | Income/s | Pressure | Notes |
|---|---|---|---|---|---|
| Ferro | Union local | 20,000 | 70 | da 2 | Ferro income mult 1.0, Respect gain ×1.25 |
| Bellini | Cargo hijacking | 30,000 | 120 | cops 3, da 1 | Nightclub cost −25%, nightlife income ×1.25 |
| Varela | Border run | 25,000 | 160 | feds 5 | All income ×1.15, Fear gain ×1.5 |
| Saints | Gun-running | 22,000 | 120 | feds 4, cops 1 | Soldiers cost −40% |

### 5.7 Fronts
Fronts have negative pressure (they lower an agency's pressure). Fronts never get raided.

### 5.8 Money sinks (important for pacing)
Bribes (§6.2), crew wages (§9), soldiers and safehouses (§11), lifestyle and pets (§12), office items, rewarded-offer cash alternatives (§17), storylet costs.

### 5.9 Offline progress (`offline.ts`)
- Elapsed real time `t`, capped at **8 h**.
- Earnings = `max(0, netIncomePerSecAtSave × t × 0.5)` (50% offline efficiency). Wages are already in net income; when they exceed income, time away earns $0 and never takes cash.
- Suspicion **never rises while away**: it may fall toward its target at the normal rate (falling suspicion falls all the way), and nothing adds heat out of sight. The same holds for short hidden-tab catch-ups (normal steps marked hidden): whatever a new day would add (crew, bribes, rivals) is held back, so the player comes back to no more heat than they left (decided 0.4.2; before, heat could climb up to the raid line). Anxiety drops 20% of its value; no visits, no wars, no raids, no calendar advance (story pacing stays tied to active play). **Being away never costs the player anything**: a waiting visitor keeps their place and their wait (§8.4), boosts keep their minutes.
- On return, show **"While you were away"**: hours, cash earned, 1–3 flavor headlines, and the rewarded offer "Double it" (§17).

### 5.10 Pacing targets (tune with `npm run sim`)
| Milestone | Target (active play, normal player) |
|---|---|
| First protection route | < 10 s |
| First numbers spot | < 1 min |
| First bar | 5–8 min |
| Made (rank 1) | 25–40 min |
| Capo (rank 2) | 80–110 min |
| Chapter 1 climax | 3–4 h |
| Visits seen in Chapter 1 | 60–90 |
Reference: a greedy bot with these numbers plus 12% wages reaches $145/s at 20 min, ~$4K/s at 60 min, ~$40K/s at 120 min.

---

## 6. Meters

### 6.1 Suspicion (Cops, Vice, D.A., Feds)
- **Pressure** `P_a = Σ owned × pressure_a × (1 − bribeReduction_a) + eventPressure_a` (fronts subtract; floor 0).
- **Target** `T_a = 100 × P_a / (P_a + halfPoint_a)` with halfPoints: cops 40, vice 30, da 60, feds 80 (Chapter 1; `agencies.json`).
- **Movement:** each second `S_a += (T_a − S_a) × 0.01`. Events add instant spikes (`S_a += x`) that relax toward the target naturally.
- **Thresholds** (per agency, each with a 4-minute cooldown):
  - ≥ 50: the agency's warning pool becomes eligible (e.g., a tip-off visit).
  - ≥ 75: **Raid** — close `ceil(10%)` of copies (min 1) of the most pressured business type for 5 min; lose 5% cash on hand; headline.
  - = 100 (≥ 99.5): **Crisis** storylet forced: Cops crackdown (all street rackets closed 3 min), Vice ban (one business type closed 10 min), D.A. grand jury (a crew member jailed 5 days), Feds seizure (lose 20% cash + 1 copy of the highest tier).
- The FBI is a Feds sub-source that stays dormant in Chapter 1 (flavor only); Chapter 3 turns it on.

### 6.2 Bribes
Per agency, levels 0–3, paid weekly (every 7 days) from cash. Level reduces that agency's pressure by 15% / 30% / 45%. Cost per week = `bribeBase_a × (1 + level) × (1 + lifetimeEarnings / 1e6)^0.5` (bases: cops 200, vice 500, da 2,000, feds unavailable in Ch1). Missing a payment drops the level by 1 and adds a spike of +10. The Shepherd's "Silence" disables bribes (§10).

### 6.3 Greed (0–100)
- Rises only from choices and purchases (storylet effects, lifestyle buys, forbidden racket, betraying allies). Falls only through sacrifices (sharing a cut, giving up a racket, confession).
- Bonuses: ≥ 25 opportunity pool eligible; ≥ 50 income ×1.15; ≥ 75 exclusive pool + soldiers −20%.
- Costs: betrayal odds × (1 + greed/100); feds halfPoint × (1 − greed/250); endings weight toward The Raid.

### 6.4 Anxiety (0–100)
- Per minute: `+0.6 × max(0, avgSuspicion − 30)/10` `+ 2 × activeThreats` (rival attack in progress, Night Ledger active, crisis in last 5 min) `− 0.5` if avgSuspicion < 30.
- Event spikes from storylets (betrayals, notes, hits).
- Effects: ≥ 50 paranoid options appear in visits (`requires: anxiety ≥ 50` options); ≥ 75 income ×0.9 and crew loyalty −0.5/day; = 100 breakdown storylet (forced).
- Coping activities lower it (§12) with tolerance `effect × 0.7^(uses of that activity in the last 20 min)`.

### 6.5 Fear (0–100) and Respect
- **Fear**: from wins, intimidation choices, pets, office items. Decays 0.2/min toward 30. Too low (< 10): rivals and crew test you (disrespect pool). Too high (> 90): crew turns quiet (rat odds ×1.5).
- **Respect**: open-ended score. From storylets, wars won, rank gates, Ferro bonus. Shown as a level badge. Used for rank gates and soldier recruiting.

---

## 7. Ranks & progression (`factions.json`)
Each faction has a 5-step ladder (names differ). Rank gates (Chapter 1):
| Rank | Families name | Gate | Unlocks |
|---|---|---|---|
| 0 | Associate | start | protection, numbers, bar, hire Muscle/Earner |
| 1 | Soldier (made) | Respect ≥ 150 + lifetime ≥ $50K + the ceremony storylet | social club, faction racket, laundromat, forbidden-racket offer, 1 capo slot |
| 2 | Capo | Respect ≥ 600 + lifetime ≥ $2M + own ≥ 4 blocks + storylet | nightclub, restaurant, 2 capo slots, lifestyle tier 2 |
| 3 | Underboss | Chapter 2 | casino hotel |
| 4 | Boss | Chapter 2/3 | — |
- Rank-ups are presented as a scene + `happytime()` call (§17).
- The Kid origin in Ferro/Bellini: max rank 0 with the special title "Earner"; gets +25% income and a separate story path. Joining another faction removes the ceiling (later releases).

---

## 8. Storylets: office visits engine

### 8.1 Card schema (`data/cards/*.json`, validated with zod)
```jsonc
{
  "id": "ch1_doyle_first_shakedown",      // unique, snake_case, prefixed by chapter
  "pool": "police",                        // police | crew | rival | family | street | story | note | lifestyle | opportunity | paranoid | place | letgo
  // "place": "starlight_room",            // optional: only drawn by that place's Visit action (§11.1), never in the office
  "chapter": 1,
  "speaker": "doyle",                      // npc id, "generic:<template>" for generated characters, or "exCrew" (below)
  "kind": "visit",                         // visit | note | phone | scene
  "profiles": ["portal12", "mature"],
  "priority": 0,                           // > 0 = story card, jumps the queue when eligible
  "once": true,                            // never repeat
  "weight": 10,
  "cooldownDays": 0,
  "when": { "all": [ { "stat": "suspicion.cops", "gte": 15 }, { "flag": "doyle_on_payroll", "eq": false } ] },
  "text": { "en": "...", "es": "..." },
  "options": [
    {
      "label": { "en": "Pay him", "es": "Pagarle" },
      "requires": { "stat": "cash", "gte": 200 },          // optional; disabled with reason if false
      "effects": [ { "add": { "cash": -200, "suspicion.cops": -10 } }, { "flag": { "doyle_on_payroll": true } } ],
      "result": { "en": "Doyle pockets the envelope.", "es": "Doyle se guarda el sobre." }
    }
  ],
  "onIgnore": [ { "add": { "respect": -5 } } ]            // optional; default: respect -3
}
```
- `speaker: "generic:<template>"` draws a name from `npcs.json → generated.<template>.namePool` (seeded) and replaces `{name}` in the card text. A template with `look: { gender, outfit }` (the detective) gets its face from the portrait parts atlas, seeded by that name; its `portrait` is then only the seated body in the office.
- `speaker: "exCrew"` (0.4.3) is a former crew member a Let go follow-up is about (§10, `crew.json → letGo.followUps`). Only the `letgo` pool may use it, and `letgo` cards come only from the follow-up queue, never from a draw: the queue entry carries the person's id and name, so `{name}`, the face and `{ "npc": "exCrew" }` effects are theirs.
- Flags set by systems (not only cards): `pet_unfed_<petId>` (pet unfed 2 days), `lion_grown` (cub older than 30 days), `therapy_leaked` (therapist leak roll, §12), `public_violence_recent` (war on a block with busyness ≥ 1, cleared by the witness card).

### 8.2 Conditions DSL (`conditions.ts`)
Combinators: `{ "all": [...] }`, `{ "any": [...] }`, `{ "not": {...} }`. Predicates:
| Predicate | Example |
|---|---|
| stat compare | `{ "stat": "cash", "gte": 500 }` — paths: `cash`, `income`, `lifetime`, `respect`, `greed`, `anxiety`, `fear`, `suspicion.<agency>`, `soldiers`, `day`, `crewSize`, `crew.<role>` (how many of that role are on the crew, e.g. `crew.lawyer`) |
| flag | `{ "flag": "met_sunny", "eq": true }` (missing flag = false / 0); numeric flags support gte/lte |
| rank | `{ "rank": { "gte": 1 } }` |
| chapter / beat | `{ "chapter": 1 }`, `{ "beat": { "gte": 4 } }` |
| faction / origin | `{ "faction": ["ferro", "bellini"] }`, `{ "origin": ["kid"] }` |
| npc | `{ "npc": "sal", "loyalty": { "gte": 60 } }`, `{ "npc": "doyle", "hasTag": "payer" }`, `{ "npc": "x", "status": "active" }` |
| owns | `{ "owns": "nightclub", "gte": 1 }`, `{ "blocks": { "gte": 3 } }` |
| rival | `{ "rival": "sunny", "stat": "debt", "gte": 40 }`, `{ "rival": "velvet", "phase": "rising" }` |
| item | `{ "hasItem": "bodyguard" }`, `{ "hasPet": "tiger" }` |
| chance | `{ "chance": 0.3 }` (rolled once when the card is evaluated for selection) |
| profile | `{ "profile": "mature" }` |
Operators: `eq`, `gte`, `gt`, `lte`, `lt`, `in`. Unknown keys fail validation.

### 8.3 Effects DSL (`effects.ts`)
| Effect | Example |
|---|---|
| add numbers | `{ "add": { "cash": -200, "respect": 5, "fear": 3, "greed": 2, "anxiety": -5, "suspicion.vice": 8, "soldiers": 2 } }` (meters clamp 0–100) |
| percent of cash | `{ "addPct": { "cash": -0.1 } }` |
| flags | `{ "flag": { "doyle_on_payroll": true, "favors_owed": "+1" } }` |
| npc | `{ "npc": "doyle", "addTag": "payer" }`, `{ "npc": "lou", "loyalty": 10 }`, `{ "npc": "lou", "status": "jailed", "days": 5 }`, `{ "npc": "kid_tony", "join": "muscle" }`, `{ "npc": "exCrew", "rejoin": true, "setLoyalty": 35 }` (back on the crew in the role they had; a capo comes back as what they were promoted from) |
| rival | `{ "rival": "sunny", "stat": "debt", "add": 10 }`, `{ "rival": "velvet", "phase": "rising" }` |
| business | `{ "business": "numbers", "close": { "minutes": 5, "copies": "10%" } }` (or `"days": 1`, in-game days), `{ "business": "bar", "remove": 1 }`, `{ "unlock": "counterfeit" }` |
| boost | `{ "boost": { "id": "lucky_week", "mult": 1.25, "minutes": 10 } }` |
| follow-up | `{ "followUp": { "card": "ch1_doyle_raises_price", "inDays": 7 } }` |
| news | `{ "news": { "en": "VICE RAIDS CLUB ON 5TH", "es": "ANTIVICIO REDADA EN CLUB DE LA 5TA" } }` |
| war | `{ "war": { "target": "adjacent_rival_block" } }` |
| faction / rank | `{ "setFaction": "ferro" }`, `{ "rankUp": true }` |
| bribe | `{ "bribe": { "agency": "cops", "setLevel": 1 } }` (starts weekly payments at that level, §6.2) |
| appearance | `{ "unlockTattoo": "family_mark" }`, `{ "addScar": "cheek" }` |
| chapter | `{ "beat": 5 }`, `{ "endChapter": 1 }`, `{ "ending": "witness_protection" }` |
| random branch | `{ "chance": 0.5, "then": [ ... ], "else": [ ... ] }` |
Options auto-generate an **effect preview**: arrows for each meter/stat touched (▲ / ▼, colored), never the size (Reigns lesson: show direction, hide magnitude). Effects marked `"hidden": true` are not previewed.

### 8.4 Selection (`selector.ts`)
- A visit starts every **90–150 s** of active play (random), only if no visit is open and no modal/scene is up. Story cards (`priority > 0`) that become eligible start within 10 s.
- Due follow-ups (`queue`) are checked first; if their `when` passes, they are forced. One whose `when` keeps failing is dropped after its `untilDay` (default: due day + 30).
- Cards with a `place` field are never candidates for office visits; only that place's Visit action draws them (§11.1).
- Otherwise: candidates = cards whose `when` passes, chapter ≤ current, profile allowed, not `once`-seen, not on cooldown. Weight = `weight × (0.25 if same pool as either of the last 2 visits) × (0.3 if speaker appeared in the last 3)`. Weighted pick with the state RNG.
- If no candidate: skip and retry in 60 s.
- **Waiting:** the visitor sits in the office; a badge pulses on the Desk tab. After **180 s** unanswered, apply `onIgnore` and the NPC gets tag `ignored_me`. Only **visible** play counts: time with the tab hidden or the game closed is held (`VisitState.heldMs`), no new visitor arrives while hidden, and returning from any absence, up to the 8 h offline cap, never fires `onIgnore`.
- **Notes** (The Shepherd): `kind: "note"`, a courier sprite drops a folded paper; usually 1–2 options; ignoring a note always lowers Patience by 15.
- `explain.ts` returns, for any card id, which predicates pass or fail (used by the debug panel and tests).

### 8.5 Writing guide (for every card)
- 1–3 sentences, ≤ 220 characters in English; 2–3 options (4 at most); option labels ≤ 28 characters.
- Every card has at least one non-obvious "smart" option; avoid pure good/evil binaries.
- Use memory: tag the NPC, and pay it off days later with a follow-up.
- About one in five cards can carry dry humor that comes from character (crew bickering, mothers, pasta). Never slapstick, never cartoonish.
- Period voice, 1970s: "the outfit", "a piece of the action", "the joint", "the heat", "a sit-down", "on the pad" (bribed cop), "button man", "a beef". No 1940s slang ("swell", "see?") and nothing after 1979.
- portal12: violence only implied ("He won't be a problem anymore"), no drugs, no drinking/smoking as actions, mild language.
- Spanish text is natural Latin American Spanish, not literal.

---

## 9. Characters & crew (`npcs.json`, `crew.json`)
- **NPC data:** id, name, role (`capo`, `underboss`, `crew`, `cop`, `rival_boss`, `family`, `civilian`, `agent`, `politician`…), faction, portrait layers, traits[], baseLoyalty, voice notes.
- **Crew roles** (hire from the Crew screen; generated NPCs from name pools and trait lists):
| Role | Hire cost | Wage/day | Effect |
|---|---|---|---|
| Muscle | 500 | 40 | +3 soldiers; protects against rival-raid visits |
| Earner | 2,000 | 150 | +25% income on one business type (assign) |
| Bookkeeper | 10,000 | 600 | Feds pressure −30% |
| Lawyer | 50,000 | 2,500 | D.A. pressure −30%; jailed crew out in 1 day |
| Capo | promote a crew member at rank ≥ 1 | 1,500 | Runs a district: +15% income of businesses in that district's blocks; auto-defends its blocks (+25% defense) |
- Wages scale with `(1 + lifetimeEarnings / 2e6)^0.4` so they stay relevant.
- **Loyalty (0–100)** drifts 1/day toward `baseLoyalty + traitMods`; paid on time +0.5/day; unpaid −5/day; storylet effects; Sunny's charm −0.5/day while his Debt > 30.
  - < 40: skims 10% of their assignment's income (shown as a red "−" on that row).
  - < 25: daily snitch chance 3% (D.A. +10 spike, tag `snitched`) and defect chance 2% to the rival with the highest charm.
- **Traits** (2 per NPC): Greedy, Loyal, Hothead, Cautious, Loudmouth, Family man, Ambitious, Superstitious, Sharp dresser, Old-school. Each has small modifiers in `crew.json` and unlocks trait-specific cards.
- **Memory tags:** strings with optional expiry day (`shorted_my_cut`, `saved_my_brother`, `ignored_me`). Cards read and write them.

---

## 10. Rivals (`factions.json` + `rivals.ts`)
Each run has three rival bosses, assigned by the player's family choice: the boss of your family becomes **your boss**; the others are rivals. Chapter 1 playable families: Ferro and Bellini.
| Rival | Stat | Mechanic |
|---|---|---|
| Sunny Varela (the Smiler) | `debt` 0–100 | Best deals in the game; accepting raises Debt. Debt > 30 drains crew loyalty; Debt > 60 unlocks "collection" cards (a capo defects, a business is "bought out", a dinner turns into an ambush). |
| The Shepherd (Don Ferro) | `patience` 100–0 | Notes only. Patience drops for: entering his districts, the forbidden racket, public violence, ignored notes. At 0: **The Silence** for 10 in-game days: bribes disabled, Cops+Vice targets +25, income ×0.6, suppliers refuse (one random business type closed). Ends early with tribute (cash, a block or a capo). If he is your boss, the same stat measures his trust. |
| Velvet Bellini (Teflon) | `evidence` 0–100 | Law cards against him fail until Evidence = 100. His parties steal Respect (−5/week if you are rivals). His public violence spills +5 Cops onto your districts. Evidence rises from bugging, protected witnesses, baiting him into bragging. |
- **Rival AI (daily):** for each rival, `aggression = baseAggression × traitMod × (1 + playerStrength / rivalStrength − 1)`. If a rival block borders a player block and `rng < aggression × 0.15`, it attacks (resolved like §11 with the player defending). Rivals also expand into neutral blocks (10%/day).
- **Phase:** rising / stable / falling / gone, from blocks owned and strength; portraits get scar overlays when they lose wars.

---

## 11. City map & turf wars (`city.json`, `CityScene`)
- Grid map of **8 × 5 blocks** in six districts: The Flats (poor, where you start), The Docks, Midtown (nightlife), Downtown (courthouse, banks), The Heights (mansions) and Route 9 (the highway outskirts, biker country); The Hills (The Shepherd) are off-map. Each block: `id, district, x, y, neighbors[], lots, busyness (0–2), defenders, owner`.
- Start: the player owns 2 Flats blocks; families own their districts; the rest is neutral.
- **Attack:** pick a block adjacent to one you own → choose soldiers to send (slider) → show win odds → confirm.
  - `S_att = sent × 1.0 × (1 + fear/200) × factionMod × (capoInDistrict ? 1.1 : 1)`
  - `S_def = defenders × 1.0 × (safehouse ? 1.25 : 1) × rivalMod` (neutral blocks: defenders 2–6)
  - `pWin = S_att^1.2 / (S_att^1.2 + S_def^1.2)` (displayed as a %).
  - Losses: attacker `round(sent × (0.15 + 0.35 × (1 − pWin)) × rng(0.7–1.3))`; defender `round(defenders × (0.15 + 0.35 × pWin) × rng(0.7–1.3))`.
  - Win: block owner → player, its defenders = survivors left behind (player chooses), +Respect `10 × (1 + busyness)`, +Fear 5. Loss: +Fear −3.
  - Either way: Cops +`6 × (1 + busyness)`, D.A. +`2 × busyness`; if busyness ≥ 1, 25% chance to queue the witness storylet.
- **Soldiers:** recruited at `soldierCost = 300 × (1 + soldiers/20)^1.3` (faction mods apply); Muscle hires add soldiers.
- **Safehouse:** 5,000 per block, +25% defense.
- **Animation (CityScene):** looping cars along streets, flickering neon on owned nightlife, police cars patrolling where Cops > 50; during a war: muzzle flashes, smoke puffs, sirens arriving, block border pulsing, ownership color filling over 2 s; result popup. No blood, no bodies. Sprites come from the `map_sprites` atlas (`assets/art/map/sprites.png` + `sprites.atlas.json`, native map pixels): cars in 7 colors, taxis and trucks facing e/w/n/s (2 px wide, one lane each side of the dash), 2-frame police cars, the harbor patrol boat, `fx_muzzle_flash` (3 frames, play once per shot), `fx_fire`, `fx_smoke`, and `marker_player_ring` for the player's marker (draw the player's portrait head scaled to 10 × 10 under the ring).

### 11.1 Places — the open city (`city.json → places`)
The map is the "open world": the player opens the City tab, picks a place anywhere in Port Haven and does something there. 19 places in Chapter 1, two to four per district (cab stand, Mama's house, St. Anthony's, the union hall, Pier 9, the marina, the Starlight Room, the steam baths, Harbor Field, City Hall, the courthouse, the 9th Precinct, Dr. Weiss's office, Heights Avenue, Heights Motors, the country club, the Route 9 motel, Dottie Mae's roadhouse, the animal farm).
- **On the map:** each place has a landmark in the map art and a marker icon (`place_<id>`) at its `pos` (map pixels). Hover shows its name and blurb; locked places (`unlock` condition) show a padlock and the reason.
- **Place panel** (opens on click, over the map): name, district, who owns the block, blurb, and one button per action:
  - `visit` — draws a card whose `place` equals this place (weighted, `once`/cooldown rules apply). If none is eligible: a short flavor line and `placeRules.emptyVisit` (Respect +1). One visit per place per in-game day (`visitCooldownDays`).
  - `activity` — runs a coping activity from `lifestyle.json` (same effect and tolerance as §12).
  - `shop` — buys from `lifestyle.json` (`kind`: `luxury` or `pets`), only the listed `items`.
  - `bribe` — opens the bribe dialog for the listed agencies (§6.2).
  - `recruit` — opens hiring for the listed crew roles (§9).
  - Any action may carry `when` (conditions DSL) and `profiles` (mature-only actions like drinking are hidden in `portal12`).
- **Territory matters:** visiting a place on a rival-owned block has a 15% chance (`rivalBlockEncounterChance`) to start a rival card first. Places on your blocks show your color on the marker.
- **No travel time:** going somewhere is instant (it's a menu, not a drive); a visitor arriving at the office still waits for you (§8.4).
- Activities, shops, bribes and hiring stay reachable from HQ and the Crew screen too; places are the fun way in, not the only way.

---

## 12. Lifestyle, pets, office, character (`lifestyle.json`)
- **Coping activities** (portal12): Therapist (−20 anxiety, costs cash; if a Loudmouth is in the crew, 15% chance to set `therapy_leaked` and queue the "they found out" card), Night at the club (−20, Vice +5, 20% rival encounter card), Steam room (−10, cheap), Ball game (−15, 25% chance to meet a contact card), Fishing trip (−25, businesses at 70% for 3 min), Church (−15, cooldown 3 days), Family dinner (−15, requires family flags), Shopping spree (−10, Greed +2). Tolerance per §6.4.
- **Mature-only:** Drinking at the bar (−15, hangover: next 2 min click value ×0.5), Card night (opens casino minigames).
- **Luxury buys** (one-time, cosmetic + effects): sedan → coupe → limousine, tailored suits, watch, rings; yacht (Chapter 2), private plane (Chapter 3). Each: −Anxiety, +Greed, Feds +spike ("unexplained money"), unlocks wardrobe items or cards.
- **Pets:** Doberman pair, talking parrot, crocodile tank, lion cub, tiger. Upkeep per day; unfed 2 days → escape/news card. Effects: +Fear in visits (unlocks intimidation options via `hasPet`), small Anxiety relief, Vice/Cops attention for big cats.
- **Office items:** the oak desk, wall safe, bodyguard (blocks ambush outcomes), drawer gun (last-resort option, off-screen, icon only), family portrait, jukebox, aquarium, hi-fi stereo. Visible in the OfficeScene; some gate options.
- **The office shows what you own** (`lifestyle.json → office`, `officeSlots`, `officeRules`): every pet and office item names its sprite (`office_pet_<id>` / `office_item_<id>` in `assets/art/office/extras/`, with `x, y, layer, z` in office pixels) and a slot. Draw order: `office_bg` → owned `bg` sprites by `z` → the seated visitor → `office_fg` (or `office_fg_oak` once the oak desk is bought) → owned `fg` sprites → the player's hand layers. Slots: `painting` (the wall safe: an opaque patch showing the painting swung open), `wall` (family portrait), `credenza` (hi-fi speakers), `bay` (jukebox **or** aquarium), `chair` (the parrot on top of the visitor's chair; it hears everything), `floor_left` (the dobermans), `floor_right` (crocodile tank **or** tiger **or** grown lion), `door` (the bodyguard), `desk` (the lion cub asleep on the blotter). A `pick` slot shows one owned sprite: the player's choice in the Office tab, default the newest purchase. The cub becomes `office.grown` (`office_pet_lion`) after `growsAfterDays`. Every buy and activity has a 32 × 32 icon (`icon` field: `lux_`, `pet_`, `item_`, `act_` + id).
- **Character creator / wardrobe:** man or woman, 6 skin tones, 4 faces, 6 hair styles × 6 colors, starting outfits (street, work, Sunday best; the tailored suit unlocks with the luxury buy), facial hair (stubble, three mustaches, goatee, full beard), eyewear (aviators, tinted aviators, square, wire), earrings; tattoos on the neck, hand and forearm (`family_mark` from the ceremony, `club_patch_ink` from the Iron Saints, `anchor` from the docks); scars added by events (cheek, brow, lip, hand). Unlocks by rank and purchase.
  - **Portrait (64 × 64):** compose from `player_portrait_parts` (sheet + `portrait_parts.atlas.json`: each part has its sheet rect `x, y, w, h` and its offset `dx, dy`) in the atlas `order`: outfit, neck, tattoo_neck, head, stubble, facial, brows, scar, hair, earrings, eyewear, over `player_bg_portrait`. Brows and facial hair follow the hair color. Every combination is valid, so Randomize can pick anything. `options` and `keyFormat` in the atlas list every choice.
  - **The player's hand in the office:** compose `player_hand_parts` (office pixels) after `office_fg` in the order hand, hand_scar, tattoo_hand, tattoo_forearm, sleeve, watch, ring. Sleeve = current outfit; steel watch by default, gold with `acc_gold_watch`; pinky ring with `acc_rings`; the forearm tattoo shows only with the rolled-up work sleeve.
  - The look shows on the HQ screen, the player's portrait in visits and the map marker.
  - **Generated crew faces:** recruits without a drawn portrait (e.g. "Lucia Brody") get a face built from the same portrait parts, seeded from their name (FNV-1a of the name into the seeded RNG; women's first names from `crew.json → namePools.women`). The same face is used in the Crew list, the crew detail sheet and visits, and it never changes between sessions.
- **HQ shop cards:** Lifestyle (activities and luxury), Pets and Office items are cards with the 32 × 32 icon, the name, the price and the effect in plain words ("Respect +5 in visits · Anxiety −0.25/min · Upkeep $60/day"). Owned cards get a gold border and an OWNED tag; locked ones say why ("Coming in Chapter 2", "Get made").

---

## 13. New game flow & onboarding
0. **First visit (no save), on every portal:** no title, creator, origin or intro. The game starts at once as the quick-start origin (`origins.json → quickStart`, The Kid) with a random look and the player's CrazyGames username (`SDK.user.getUser()`, cleaned like any name), or a 1970s name from the crew name pools for guests and other portals, and lands on the Desk with the spotlight tutorial (step 6 below). This is CrazyGames Full Launch's "land new users in gameplay immediately" (a slow start also lowers Basic Launch's conversion-to-gameplay score, which decides whether a game reaches Full Launch, the only stage with ad revenue). The name changes in Settings → You, the look in HQ → Wardrobe, and Back to the title → New game offers steps 2–4 and every origin.
1. **Title screen** (returning players outside CrazyGames, and Settings → Back to the title): Continue / New game / Settings.
2. **Who are you:** name (12 chars, profanity-filtered list), man/woman, quick look picker (face, skin, hair style and color, outfit; randomize button) built from the portrait parts (§12).
3. **Origin:** five cards (The Kid, The Heir, The Exile, The Veteran, The Debtor) with a one-line pitch and difficulty, plus "Surprise me".
4. **Intro scene** (3–5 short panels of text over the origin's illustration `scene_origin_<id>`; skippable) → lands on the Desk with the first visit already in the office.
5. **Family choice** happens inside the first story visits (beat 2), not in a menu.
6. **Spotlight tutorial (7 steps, right after the intro):** the screen dims, a gold ring circles the real element, and a short text box with **Next** and **Skip tutorial** sits beside it (never over the ring, the visitor or the dialogue). Steps: (1) the goal — "Rise from nobody to boss of Port Haven. Earn, get made, take the city — without the Feds taking you." (the Goals chip); (2) click the desk to hustle (moves on by itself after 5 hustles and enough cash for the first route); (3) buy the first protection route and watch it appear on its street; (4) cash, +$/s and wages — rackets earn while you're away; (5) HEAT: every racket raises the police meters, bribes and fronts lower them, at the raid threshold (75) you get raided; (6) visitors: choices matter and people remember (the first visitor waits until this step; answering moves on); (7) the tabs: City (turf and places), Crew, HQ, and the Goals chip tells you what's next. Every step continues when the player does the action or presses Next. Progress is saved in the game state (`tutorial: { step, done }`), survives rotation and reloads; Skip ends the whole tutorial for good; Settings → "Replay tutorial" starts it again.
7. **Goals panel:** a small chip on the Desk scene, always visible (top-left corner of the scene, off the desk, in both layouts), shows the next short goal and its progress; tap it for the panel: the current story goal, the next rank with progress toward it ("Get made: Respect 40/120 · $2,000/$5,000 earned"), and the next 3 short goals (`chapters.json → goals`: clicks, own, visits, lifetime, upgrades, crew, bribe, blocks, rank). The first goal takes seconds (hustle 10 times). Finishing one shows a toast that also names the next goal, read from the same function as the chip (`chipGoal()`), so the two never disagree.
8. **Contextual hints** after the tutorial: one at a time, never with the tutorial, never over the visitor, the dialogue or the element they point at; each retires after its action or 15 s on screen ("Watch the Cops meter", "Hire some muscle", "Your first block", "Crew tab").
9. **How to Play:** a "?" button in the top bar opens a sheet with Goal, Money, Rackets, Heat, Visits, Crew, City, HQ and a glossary (made man, capo, front, the Feds, turf, tribute). All tutorial and help text is in `data/strings` (en + es).

---

## 14. Chapters & endings (`chapters.ts`, `endings.ts`)
- A chapter is an ordered list of **beats**; each beat has a condition and a story card (`priority > 0`). Advancing beats is done by story-card effects (`{ "beat": n }`).
- **Chapter 1 beats:** 1 origin intro → 2 the family offer (choose Ferro or Bellini) → 3 first job and first block (City unlocks) → 4 Officer Doyle → 5 the sponsor (your capo) → 6 first skirmish → 7 the ceremony (rank 1) → 8 the skimmer (first betrayal) → 9 the rival push (war for the Flats) → 10 the first big raid → 11 the sit-down (peace / war / betray) → 12 the hook: a federal strike force opens an office in Port Haven. Chapter 1 runs in 1972; Chapter 2 in 1975–76; Chapter 3 in 1977–79 (§0.1).
- **End of chapter:** summary screen (days, money earned, wars, who trusts you, who you crossed), `happytime()`, then **sandbox continues** (endless play, new visits keep coming) with a "Chapter 2 coming soon" banner.
- **Endings** (framework built now, used from Chapter 3): `endings.json` lists conditions and priority; when `{ "ending": id }` fires or the final beat evaluates, show the ending scene, the epilogue text and stats, then New Game+ (keep wardrobe unlocks).

---

## 15. UI specification
### 15.1 Layout: landscape and portrait, both first-class
The game is fully playable in **landscape and portrait** on desktops, tablets and phones, and the player can rotate at any moment. Mockups: `docs/layout_landscape.png` (desktop), `docs/layout_phone_portrait.png`, `docs/layout_phone_landscape.png`.
- **Choose the layout by shape, never by device:** landscape when width ≥ 1.1 × height, portrait otherwise. Don't use touch detection for layout (if the device type is ever needed, CrazyGames asks you to use the SDK's system info).
- **Responsive CSS in CSS pixels**, not a scaled picture of the whole UI: text ≥ 16 px (VT323), touch targets ≥ 44 × 44 px, at every size. Reference sizes: desktop 1280 × 720, phone portrait 390 × 844, phone landscape 844 × 390. A large desktop window may zoom the UI up (`clamp(1, height / 720, 1.5)`).
- **Pixel-art canvases** (office, city, scenes, title): size each canvas to its box in **device pixels** (CSS size × the `devicePixelRatio` in effect; CrazyGames forces 1 on iOS and low-memory Android) and draw the art at the **largest integer scale that fits**, centred; fill the margin with the art's edge color (office: the wall red, city: dark water, scenes: black). **Exception, the office:** when the largest integer scale would leave more than **30%** of the stage empty, the office scales up to the largest scale that fits, which need not be an integer (nearest-neighbour via `pixelArt`, so pixels stay sharp and some are one device pixel wider; never below ×1, never cropped). One function decides it for the camera and the UI (`officeScale` in `src/scenes/officeArt.ts`). Decided in 0.4.2: at common iframe sizes (1216 × 684, 1077 × 606, 1080 × 607) ×1 covered only 26–35% of the stage. Full-screen backgrounds (the title) use the **smallest integer scale that covers** the screen and crop the overflow (`ui_title_bg` in landscape, `ui_title_bg_portrait` in portrait); the logo and buttons are separate layers on top.
- **Rotating mid-game:** re-layout at once (Phaser `scale.resize` on resize/orientation change, debounced ~100 ms). No reload, no lost state; an open visit, panel or modal stays open on the same step.
- **Safe areas:** `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">` and `env(safe-area-inset-*)` padding on the top bar, the tab bar and the side columns (the CrazyGames app runs games full-screen, under notches and home bars).
- `body { user-select: none; -webkit-user-select: none; touch-action: manipulation; }`; nothing is hover-only (long-press shows the same tooltip); no double-tap zoom.
- On CrazyGames set the supported orientations to **both** in the submission; the site shows its own rotate prompt when needed, so the game never locks orientation. Desktop always plays in landscape.

**Landscape** (desktop, tablets and phones on their side):
- **Top bar (48–64 px):** title mark; two labelled groups — **YOU** (Fear, Respect level, Greed, Anxiety) and **HEAT** (Cops, Vice, D.A., Feds; pulse at ≥ 75) — each meter an icon, a segmented bar and a number, with a hover / long-press tooltip that says what the meter does and what raises or lowers it; rival tags (small portraits, colored by phase); the "?" How to Play button; settings gear.
- **Left: the scene** — the Phaser OfficeScene drawing the 384 × 280 office at the office scale of §15.1 (×2 on a 1280 × 720 desktop, ≈ 776 × 564; ≈ ×1.93 at 1216 × 684, where ×1 would cover only a quarter of the stage). Clicking the table hustles (+$ floaters). Visits appear here, and only over the Office: if the player is on OPERATION when a visit starts or is pending, the scene switches back to OFFICE and OPERATION stays disabled ("Answer the visitor first") until the visit is answered. The dialogue never covers the strips. The visitor walks in, sits, and a dialogue box rises over the bottom of the scene with portrait, name, text and option buttons (with effect-direction arrows). The box never rises above the seated visitor's shoulders (head and shoulders stay visible); a wide office lays it out in two columns, and a card that still does not fit under the shoulders opens in the right column instead (as in short landscape).
- **Right column (≥ 300 px, ≈ 470 on desktop):** Cash panel (big number; one line under it with the income "+$3.4/s" and, smaller, "wages −$0.7/s"; the tooltips give wages and upkeep per day and what you keep after them); News box (newspaper style, latest headline, tap for the last 10); the **racket list** as store bars with a street strip under each, one sprite per owned copy (`docs/STRIPS.md`; ×1/×10/Max in the list header; locked rackets as a dimmed bar with the unlock reason; the biz-icon rows remain as the fallback if the strips sheet is missing).
- **Scene toggle:** OFFICE | OPERATION in the scene area. OPERATION replaces the office with every owned racket's strip stacked full width and the total income in a header (`docs/STRIPS.md`); hustling works on the Office view only.
- **Toasts and offers** share one stack (`src/ui/toasts.tsx`): at most 2 toasts at a time, each gone after ~4 s, plus the offer (Hot streak etc.) as one compact row that never moves the racket list and can be dismissed (5 minutes of play). The stack goes where it covers nothing important: on the Desk, the office wall under the toggle and the Goals chip (never the desk, where clicks hustle); else under the top bar on the right; else above the tab bar. It never covers the top bar, tab bar, Goals chip, toggle, cash panel, racket header, store bars, sub-tabs, section headers, the visit box, the tutorial box or a dialog.
- **Bottom tabs (44–64 px):** Desk, City (the map with blocks and places), Crew, HQ (office, pets, lifestyle, wardrobe).
- **Short landscape** (height < 500 px, a phone on its side): one-row top bar (rival tags open from a small strip), no news box (headlines arrive as toasts), compact 48 px business rows, and the visit dialogue opens **in the right column** so it never covers the office.

### 15.2 Portrait (phones, narrow windows)
One column, top to bottom: safe-area padding, the **top bar in two rows** (meters; police bars, rival tags and the gear), the **scene at full width** (the office scale of §15.1), the active panel, and the **tab bar** fixed at the bottom above the home indicator. Per screen:
- **Title:** `ui_title_bg_portrait` cover-scaled, the logo near the top, Continue / New game / Settings stacked at the bottom.
- **Character creator / wardrobe:** the 64 × 64 portrait large on top (×4 or more), option rows below (man/woman, face, skin, hair, color, outfit, extras) with ◀ ▶ buttons and Randomize; the name field stays visible above the on-screen keyboard.
- **Origin picker:** the five origin cards stacked and scrolling; "Surprise me" at the bottom.
- **Intro, key beats, chapter end:** the scene on top (largest integer scale that fits the width), the text panel below; tap anywhere to advance.
- **Desk:** the office at full width; a visit opens **below** the scene (portrait, name, text, options as full-width 44+ px buttons) and pushes the rest down; then cash and news side by side; then the business list, which scrolls; onboarding hints point at the real elements.
- **City:** the map at full width; pinch or double-tap zooms to the next integer scale, drag pans; every marker has a 44 × 44 hit area; the place panel and the attack dialog open as bottom sheets (max 60% of the height, swipe down to close).
- **Crew and HQ:** single-column cards; HQ sub-pages as a horizontal tab strip; the Office page shows the office with choosers for the `pick` slots.
- **Modals** (settings, while you were away, rank-up, raid, news archive): full-width sheets.
### 15.3 Visual style
- Pixel UI in CSS: 4 px black borders, inset light/dark bevels, no gradients, no rounded corners. Palette (lock it in `pixel.css`): felt green `#1f5a3e`, dark felt `#16352a`, gold `#d4a64a`, cream `#efe3c2`, oxblood `#7a2e22`, navy `#1b2238`, ink `#0b0b0b`, warning `#c9583c`.
- Fonts: Press Start 2P (titles, numbers, buttons), VT323 (body). Self-hosted from `assets/fonts` (TTF in the kit; convert to woff2 at build time if you like).
- **Fixed type scale** (CSS variables in `pixel.css`): Press Start 2P only at 8 / 12 / 16 / 24 px (`--t-xs/s/m/l`); VT323 only at 18 px or more (`--b-s/m/l` = 18 / 20 / 24 px). Spacing on an **8 px grid** (`--g1/2/3` = 8 / 16 / 24 px; 4 px for tight gaps); the 4 px borders and bevels stay.
- **Disabled buttons always say why** ("Need $370", "Get made"), as a tooltip on hover / long-press and when tapped.
- Integer scaling in device pixels for every pixel-art canvas, except the office's fitted scale (§15.1; Phaser `pixelArt: true`, `roundPixels: true`).
### 15.4 Feedback ("juice")
**Photosensitivity:** nothing flashes more than **3 times a second** (WCAG 2.3.1); every repeating light change takes its timing from `src/ui/flashrate.ts`, and a unit test checks those timings, the repeating CSS animations and the looping map sprites. Purchase: coin burst + row flash, and the new copy **pops in** on its street (drops 6 px with a 150 ms bounce and a sparkle; a ×10 buy pops them in 30 ms apart, at most 10 animated); people on the strips bob 1 px every ~1.5 s and neon flickers rarely; rank-up: full-screen stamp; raid: red flash, siren SFX, a "CLOSED" board over the newest sprite on the racket's strip; meter thresholds: shake the meter; news: slide-in. `reducedMotion` turns all motion off.
### 15.5 Accessibility
Meters always show an icon and a number, and a tooltip on hover/long-press; colorblind-safe (icons + patterns); text scale 100/125/150%; all buttons are real `<button>` elements; keyboard: Space = hustle, 1–3 = visit options, Tab cycles.

---

## 16. Art & audio pipeline
- **Art pass 1 is in `assets/art/`** (hi-bit pixel art, palette-locked; contact sheet: `docs/art_preview.png`):
  - `office/office_bg.png` (384 × 280: room, door, painting, window with the HOTEL sign, hi-fi, the visitor's red chair) and `office/office_fg.png` (384 × 280, transparent: desk, banker's lamp, phone, ledger, cash, coffee; the player's own hand is drawn on top from the hand parts, §12). The view is first person from behind the desk. Draw order: bg → owned bg sprites → seated visitor → fg → owned fg sprites → the player's hand (§12). Scale ×2 (integer) into the scene area and fill the rest with the wall color. The desk blotter is the hustle hit zone. Lamp glow, neon flicker, coffee steam and the hi-fi dial are good candidates for small overlay animations.
  - `portraits/<key>.png` 64 × 64 for every named NPC and every generic template (`<key>` = the `portrait` field in `npcs.json` without `portrait_`). Faction backdrops: Ferro green, Bellini blue, Varela red, Saints brown, law and City Hall gray. The Shepherd is never shown: his portrait is his hand on a crook-handled cane.
  - `icons/biz_<businessId>.png` 32 × 32 for every business (narcotics shows only a taped package and is used by the `mature` profile only); `icons/meter_<id>.png` 16 × 16 for cash, fear, respect, greed, anxiety, cops, vice, da, feds.
- **Generator, not hand-painted:** `tools/art/` (Python 3 with numpy, pillow, scipy). `pixelkit.py` renders (material ramps, point lights, ordered dithering, selective outlines); `cast.py` builds portraits from paper-doll parameters (face, eyes, brows, nose, mouth, facial hair, hair, eyewear, outfit, age); `office.py`, `icons.py`, `icons2.py`, `city.py`, `place_icons.py`, `seated.py`, `title.py`, `office_extras.py`, `creator.py`, `map_sprites.py`, `scenes.py`, `preview*.py`. To add or change art: edit the generator, run it, copy the PNGs into `assets/art/`, update the manifest. Never hand-edit the PNGs. The character creator (§12) can reuse the `faces.py` parameters for the player's portrait.
- **Art pass 2 is in too** (contact sheet: `docs/art_preview_2.png`):
  - `city/city_map.png` — Port Haven at night, 384 × 280 on the exact 8 × 5 block grid (block x, y = pixels x·48…x·48+47, y·56…y·56+55), oblique top-down, every place's landmark drawn in. Shown ×2; owner tints, markers, cars and war effects go on top in the CityScene.
  - `icons/place_<id>.png` — 16 × 16 gold-rimmed markers with a pictogram, centred on each place's `pos`.
  - `seated/<key>.png` — 64 × 108 visitors sitting in the red chair, for every cast member and generic template (same face and clothes as the portrait). Draw at office pixel (160, 92) between `office_bg` and `office_fg`; rows 104+ are hidden by the desk. Metadata in `seated/<key>.json`.
  - `ui/logo.png` (the gold "A FRIEND OF OURS" logo) and `ui/title_bg.png` (640 × 360 harbor skyline at night with the HOTEL sign, the moon and a lone figure on the pier) for the title screen at ×2; `ui/title_bg_portrait.png` (320 × 640) is the same harbor for portrait screens (cover-scaled, §15.1).
  - Store art for CrazyGames (not game assets): `docs/store/cover_landscape_1920x1080.png`, `cover_portrait_800x1200.png`, `cover_square_800x800.png`.
- **Art pass 3 is in too** (contact sheet: `docs/art_preview_3.png`), so every Chapter 1 asset exists:
  - `office/extras/office_item_<id>.png`, `office_pet_<id>.png` (+ `.json`: `x, y, layer, z, slot`) and `office/extras/office_fg_oak.png` (the oak desk, replaces `office_fg`). Slots and rules in §12.
  - `icons/lux_<id>`, `pet_<id>`, `item_<id>`, `act_<id>` (32 × 32) for every luxury buy, pet, office item and coping activity (`act_drinking` and `act_card_night` are `mature`-only).
  - `player/portrait_parts.png` + `portrait_parts.atlas.json` (483 parts), `player/hand_parts.png` + `hand_parts.atlas.json` (50 parts), `player/bg_portrait.png`. Composition in §12.
  - `map/sprites.png` + `sprites.atlas.json`: per sprite `frames` (`[x, y, w, h]`), `fps`, `loop`, `anchor`. See §11.
  - `scenes/<id>.png`, 256 × 144 (+ `.json` with `use` and `desc`): the five origin intros (`origin_kid`, `origin_heir`, `origin_exile`, `origin_veteran`, `origin_debtor`); the beats `ceremony` (7), `war` (9), `raid` (10), `sitdown` (11), `strike_force` (12); `newspaper` for news cards (write the headline inside its `headline` rect `[x, y, w, h]`, ink color, max two lines); `chapter_end`. Show at ×3 (768 × 432) in a panel or ×5 full screen with letterbox; a slow 2–4 px pan is all the motion they need. Violence is implied only (PEGI 12).
  - Left to code (no art needed): lamp glow and neon flicker, coffee steam, the visitor's idle bob, small pet idles (2–3 px offsets), map ownership tints, the flicker of the fire glow in `scene_war`.
  - UI layout mockups for both orientations (docs only): `docs/layout_landscape.png`, `docs/layout_phone_portrait.png`, `docs/layout_phone_landscape.png` (`tools/art/layouts.py`).
- **Art pass 4: racket strips** (`docs/STRIPS.md`, mockup `docs/layout_strips.png`): `strips/sheet.png` + `sheet.atlas.json` (manifest key `strips_sheet`), generator `tools/art/strips.py`. A 96 × 40 tiling street background and 2–4 same-size sprite variants per racket for all 14 rackets, plus four milestone badges. Placement is a deterministic hash of `id:i`, so a street never reshuffles; `strip_image()` in the generator is the reference the game matches pixel for pixel.
- `assets/manifest.json` maps keys → files: `{ "key": "portrait_doyle", "file": "art/portraits/doyle.png", "w": 64, "h": 64 }`. Loading uses the manifest; a missing file falls back to a generated placeholder (colored block with the key label), so new art drops in by file name with no code changes.
- Sizes: portraits 64 × 64; seated visitors 64 × 108; scenes 256 × 144; icons 32 × 32 (meters and place markers 16 × 16); map sprites at native map scale; loops of 2–4 frames. The player parts and map sprites are already packed (`*.atlas.json`); pack the rest into atlases at build time (texture packer CLI or Phaser's atlas format).
- Placeholder generator: `scripts/placeholders.ts` draws simple shapes for every manifest key that has no file yet (outputs to `assets/placeholder/`).
- Audio: `assets/audio/` (MP3 music, OGG or MP3 SFX); music via a tiny player with crossfade; SFX pool. **The soundtrack is chosen:** 12 Kevin MacLeod tracks (CC BY 4.0) listed in `docs/MUSIC.md` and `data/audio.json` (`moments` maps game situations to tracks); download them with `python3 tools/fetch_music.py` (launch set) or `--all`. SFX are CC0 (Kenney packs, freesound CC0 filter). Every credit line is in `docs/CREDITS.md` and must appear on the in-game credits screen. No "NC" licenses, because ads make the game commercial. Mute toggles for music and SFX; obey the platform mute.
- If the game later goes to Steam, its content survey must disclose that the art is AI-generated (made by Claude through code).

---

## 17. Platform layer & ads (`src/platform`)
```ts
interface Platform {
  id: 'local' | 'crazygames';
  init(): Promise<void>;
  loadingStart(): void; loadingStop(): void;
  gameplayStart(): void; gameplayStop(): void;
  happyTime(): void;                                   // rank-up, chapter complete only
  showMidgame(): Promise<void>;                        // resolves when finished, errored or skipped
  showRewarded(): Promise<boolean>;                    // true only if the ad finished
  storage: { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };
  isAdBlocked?(): Promise<boolean>;
  onMuteChange?(cb: (muted: boolean) => void): void;
}
```
- **CrazyGames adapter:** the `build:crazygames` template adds `<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>` in `<head>`; `await window.CrazyGames.SDK.init()` during boot; `SDK.game.loadingStart()` / `loadingStop()`; `SDK.game.gameplayStart()` / `gameplayStop()` on every pause/resume (menus, modals, ads, chapter summary); `SDK.game.happytime()` sparingly; ads with `SDK.ad.requestAd('midgame' | 'rewarded', { adStarted, adFinished, adError })`; saves with `SDK.data.getItem/setItem` (same API as localStorage, preloaded at init, ~1 MB limit, debounced sync). If `SDK.environment` is `'disabled'`, fall back to the Local adapter. Check the mute/settings API in the official docs at implementation time.
- **Local adapter:** localStorage; dev builds show a fake 3-second ad overlay; itch/mature builds have no ads.
- **Ad pause rule:** on `adStarted` → `gameplayStop()`, pause sim, block input, mute audio. On finish/error → resume. On error (including cooldown) → continue silently; for rewarded, show "No video available right now, try again later".
- **Midgame placements (natural breaks only):** after an intro or chapter scene closes; after a turf-war result popup closes; after the weekly summary (every 7 days) closes. Never from tab/menu buttons, and **never when the player returns**: closing the "While you were away" screen is not a break. **No midgame ad in a session's first 5 minutes** (`economy.json → midgameSessionGuardMinutes`); a page load starts a session, and so does a return from time away (any absence long enough for the away report). CrazyGames caps frequency (≈ 1 per 3 min); we also enforce our own 3-minute minimum between midgame ads (`midgameGuardMinutes`). Rules in `src/platform/adguard.ts`.
- **Rewarded offers** (each shows a video icon, a timer or hides when unavailable, and a **cash alternative**):
| Offer | Reward | Cooldown | Cash alternative |
|---|---|---|---|
| Hot streak | Income ×2 for 10 min | 15 min after it ends | 5 min of current income |
| Double it | Double the offline earnings | once per return | — (decline is the alternative) |
| Call in a favor | Re-roll the current visit (everyday visitors only: never story cards (`priority > 0`), follow-ups, notes or crisis pools, `economy.json → rewarded.favor`) | 3 per day | $ = 2 min of income |
| Make bail | Free a jailed crew member now | per event | Lawyer or $ = 5 min of income |
- **Ad blockers:** never block play; hide rewarded buttons (or show the cash alternative only) and keep everything working.

---

## 18. Save system (`storage.ts`, `save.ts`)
- One JSON blob under key `afoo.save` (plus `afoo.save.bak`, the previous save). Must stay < 200 KB (CrazyGames data limit is 1 MB).
- Fields: the full `GameState` minus derived values; `version` for migrations (`migrations[v] = (old) => new`, tested).
- Autosave every 15 s of active play, on `visibilitychange` → hidden, on `pagehide`, after rank-ups, chapter beats and purchases over $10K.
- Settings → Save: export (base64 string) and import (with validation), reset (double confirm).
- Corrupt save: load `.bak`; if both fail, start a new game and keep the corrupt blob under `afoo.save.corrupt` for debugging.

---

## 19. Localization
- `t(key, params)` with `data/strings/en.json` and `es.json`; content text objects `{ en, es }` with fallback to English (validator warns on missing `es`).
- Numbers and dates through `Intl` with the selected locale; the calendar shows `Mon, March 6, 1972` / `lun 6 de marzo de 1972`.
- Language picker in settings; default from `navigator.language` (es* → Spanish).

---

## 20. Debug tools (`?debug=1` or dev builds)
Panel with: add cash (×10, ×1000), time scale (×1, ×10, ×100), set any meter or suspicion, set rank/beat, spawn card by id, **eligible cards list with an explanation for every ineligible card**, force a rival attack, trigger raid per agency, toggle profile, show RNG seed, FPS, reset save. Stripped from portal builds unless `VITE_DEBUG=1`.

---

## 21. Testing & balance
- **Unit (Vitest), ≥ 80% coverage of `src/sim`:** every formula, the conditions evaluator (each predicate and combinator), every effect, the selector (weights, cooldowns, once, follow-ups), offline calculation, save migrations, number formatting, war resolution, wages and loyalty, determinism (same seed + actions → same state).
- **Content validation (`npm run validate`):** zod schemas; unique ids; every `speaker`, `followUp.card`, `npc`, `business`, `rival`, `unlock` reference exists; options 1–4; text ≤ limits; `es` present (warning); profile tags valid; no mature-only keyword in portal12 text (simple banned-word list: drug names, "booze", "whiskey", "cigar", "blackjack", "roulette", "poker").
- **Balance sim (`npm run sim -- --hours 4 --strategy greedy|casual`):** headless run of `src/sim` with a bot (clicks 3/s for the first 20 min, then idle with occasional clicks; buys best payback; answers visits by a policy). Prints a markdown report: time to each unlock and rank, income at 20-minute marks, % of income spent per sink, average meters, raids, visits shown. Flags anything outside the §5.10 targets.
- **E2E (Playwright):** boot → new game → click 20× → buy a protection route → answer the first visit → reload → state persists; run it at 1280 × 720, 390 × 844 (portrait) and 844 × 390 (phone landscape), and once with a rotation in the middle of a visit.

---

## 22. Performance & size budgets
| Budget | Target | Hard fail |
|---|---|---|
| Initial download (gzipped) | ≤ 5 MB | > 20 MB |
| Total build (music ≈ 15 MB at 64 kbps mono, lazy-loaded) | ≤ 25 MB | > 50 MB |
| Time to playable on 4G mid phone | ≤ 4 s | > 8 s |
| FPS on mid phone | 60 | < 30 sustained |
| Sim step | < 1 ms | > 4 ms |
Use texture atlases, OGG/MP3 at 96 kbps, lazy-load chapter art and music after the Desk is playable, no Phaser Canvas renderer fallback features (WebGL focus).

---

## 23. Build, release & submission checklist
- `npm run build:crazygames` → `dist/` → `npm run check:size` → `npm run zip`.
- Vite `base: './'`; no absolute URLs; all assets local.
- CrazyGames submission: Basic Launch works with ads disabled and no SDK features required; mute setting present; no custom fullscreen button; game lands straight into gameplay: new players with zero clicks (§13, item 0), returning players too (Continue skips the title on CrazyGames); progress saved via the data module; description, controls, supported orientations **both**, the three cover images (ready in `docs/store/`) and the gameplay videos (one landscape 16:9 at 1080p and one portrait 2:3 at 1080p, recorded from the real game; no logo or black-screen intro).
- itch.io: `build:itch` zipped as HTML5, "This file will be played in the browser", viewport 1280 × 720 with fullscreen allowed by itch.
- Before each release: full test suite, sim report attached to the CHANGELOG, manual playthrough of Chapter 1 on desktop and a phone, Spanish pass.

---

## 24. Content profile matrix
| Content | portal12 (CrazyGames) | mature (Steam, later) |
|---|---|---|
| Violence | Implied, off-screen, no blood | Stronger implied violence, still no gore |
| Forbidden racket | Counterfeiting (Secret Service heat) | Narcotics (BNDD heat; the DEA from July 1973) |
| Gambling | Background rackets only (numbers spot, casino hotel as businesses) | Playable blackjack, poker, roulette; "make him disappear" after a loss |
| Alcohol / tobacco | Places only (bar, club); no player use; no cigar animations | Drinking coping activity, cigars, bar card nights |
| Language | Mild | Stronger |
| Content tagging | `profiles` on cards, businesses, activities, items; filtered at load | Same data, other profile |
