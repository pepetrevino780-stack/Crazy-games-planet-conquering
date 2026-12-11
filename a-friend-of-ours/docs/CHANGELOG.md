# Changelog

## 0.1.0 — Chapter 1 playable build (2026-12-09)

First complete build of Chapter 1 ("Port Haven, March 1972"), milestones M0–M13 of `docs/ROADMAP.md`, with the
M14 release tooling (size check, zip, smoke tests). Built in one pass rather than one commit per milestone, so this
entry covers all of them; the git history has two commits (simulation + content, then UI + scenes + platform) and
this release.

### What is in the game
- **Desk** (M2): click the office to hustle (+$ floaters, Space works too), 13 rackets with ×1 / ×10 / Max buying,
  ×2 upgrades at 1/10/25/50 owned, click upgrades, lots per block, locked rows that say why, hot-streak offer.
- **Meters, police, bribes** (M3): fear, respect (shown as progress to the next rank gate), greed, anxiety; four
  agencies (Precinct cops, Vice, DA, Feds) whose suspicion relaxes toward a pressure target; raids at 75 close
  copies with a cooldown; crises; weekly bribes per agency.
- **Storylets** (M4): 111 Chapter 1 cards (110 in the portal build) in en + es; visits every 90–150 s; story beats
  jump the queue; follow-ups fire on their day; direction-only arrows on options; disabled options say why;
  the debug panel (`?debug`, or F2 / backtick) lists eligibility and explains every failing condition.
- **Office scene** (M5, Phaser 4): integer-scaled office in device pixels; seated visitors fade in and breathe;
  notes on the blotter, ringing phone; office items and pets in their slots; the player's hand matches the look
  (skin, sleeve, watch, ring, tattoos); police lights on raids; coin bursts.
- **Crew** (M6): hire muscle, earners, bookkeeper, lawyer; capos per district; daily wages; loyalty drift, skimming,
  snitching and defection; jail and bail (rewarded or cash).
- **New game flow** (M7): title, "Who are you" creator with Randomize, five origins (Kid, Heir, Exile, Veteran,
  Debtor), intro story panels, one-at-a-time onboarding hints.
- **City** (M8): the Port Haven map with ownership tint, traffic, police cars at high heat, 44 px hit areas,
  drag/zoom; places with visit / activity / shop / bribe / recruit actions; soldiers, garrisons, safehouses,
  turf wars with the odds shown before you commit.
- **Rivals** (M9): Velvet (evidence), the Shepherd (patience → the Silence and tribute), Sunny (debt), the Preacher
  (grudge); rival phases, attacks and expansion.
- **Lifestyle** (M10): activities with tolerance, luxury, pets (feed them), office items with pick slots,
  wardrobe.
- **Chapter 1 story** (M11): 12 beats from the cab stand to the sit-down, chapter summary, sandbox afterwards.
- **Platform** (M12): CrazyGames SDK v3 adapter + local adapter; loading/gameplay events; midgame ads only at natural
  breaks (after the intro, a war result, the weekly summary, the away screen) behind our own 3-minute guard;
  rewarded offers (hot streak, favor, bail, double the away earnings) with a cash alternative, reward only on
  `adFinished`; sim paused, input blocked and audio muted during ads; cloud save through `SDK.data`; returning
  players on CrazyGames skip the title (SPEC §23).
- **Audio and juice** (M13): soundtrack from `data/audio.json` when the files are present, otherwise a generative
  lounge score; synthesized SFX; mute obeys the platform setting; reduced-motion setting; text size 100/125/150 %.
- **Layouts**: desktop landscape, phone portrait and short (phone) landscape, switching live on rotation.

### Fixed in this release
- Story effects of the form `{ "rival": …, "stat": …, "add": n }` were swallowed by the generic `add` handler, so
  45 card effects never moved a rival's evidence / patience / debt / grudge, and their preview arrows never showed.
  Rival arcs now progress as written. `npm run validate` now rejects a non-numeric `add` on a rival effect.
- "Max" bought one copy fewer than affordable when the cash matched the price exactly (floating-point error in
  `maxAffordable`).
- No AudioContext is created before the first gesture (browsers warned on every frame of the title screen).
- Late-starting rewarded videos: the start timeout for rewarded ads is 12 s (midgame 4 s) so a slow video does not
  play for nothing.
- Layout: two-row top bar in portrait and one row in short landscape (stretchy meters, four rival faces in one
  button); title logo box no longer stretches and push the buttons off short screens; pixel canvases no longer feed
  their own size back into aspect-ratio boxes; business rows no longer squash into each other; toasts sit over the
  office in landscape and above the tab bar in portrait; the origin picker footer fits 360 px phones.
- Portrait: the business list was squeezed inside the page (728 px of 1171 px shown) so the tab bar covered its
  buy buttons; the Desk now scrolls as one page.
- Shipped builds no longer carry the music download URLs from `data/audio.json` (a build step drops `source`,
  `page`, `suggested` and `note`; `tools/fetch_music.py` still reads them from the data file).

### Data changes (numbers live in `data/`; reasons)
- `economy.click.upgrades[better_shoes].cost` **50 → 400**: at $50 the first click upgrade was bought in the first
  seconds, ahead of the first racket; at $400 it competes with the numbers spot as intended by §5.10.
- New tunables moved out of code into data (no behaviour change unless noted):
  `economy.visits` (visit timing, same-pool / same-speaker damping, ignore penalties), `economy.rewarded`
  (hot streak ×2 for 10 min with a 15 min cooldown or 20 min of income in cash; 3 favors a day; bail at 5 min of
  income; `minCash` $100 floor for cash alternatives), `economy.offline.minSeconds` 60 and `anxietyDropPct` 0.2,
  `economy.autosaveMs` 15 000, `economy.midgameGuardMinutes` 3, `city.war` (war constants), `factions.ai`
  (rival AI), `agencies.bribe` (week length, missed-payment spike, lifetime scaling), `crew.loyalty`
  `baseLoyaltyGenerated` 50 and `highFearRatMult` 1.5, `lifestyle.passive` (pets and items easing anxiety / fear),
  `factions.kidTitle`, `factions.rivals[shepherd].silence.tributePctOfCash` 0.25.
- `agencies.raid.relief` **10** and `agencies.crisisRelief` **30** (new): suspicion drops this much after a raid or
  crisis so one hot agency does not raid again the moment the cooldown ends.
- `economy.businesses` gained `street` / `nightlife` tags (used by Earners, capos and pressure rules).
- `origins[heir].crewRoles` (Sal is muscle) and `origins[exile].crewRoles` (the kid driver is an earner): starting
  crew needed roles.
- Story pacing: beat cards are gated on `beat = N` with priority 80 so the chapter plays in order.
  `ch1_doyle_first_shakedown` fires at beat 4 when cop suspicion ≥ 10 **or** day ≥ 4 (was suspicion ≥ 15 at
  beat ≥ 3, which some runs never reached). The skimmer cards wait for day ≥ 24 (was crew ≥ 2 and day ≥ 10).
  `ch1_story_capo` also needs the big raid to have happened. `ch1_story_sitdown` needs 10 blocks, $250M lifetime
  and day 95, so the finale lands at the 3–4 hour target instead of right after beat 11.
- 58 new cards (`ch1_beats.json`, `ch1_more.json`, `ch1_rivals.json`) for a total of 111; scenes on the
  ceremony, the strike force and the sit-down; `data/chapters.json` and `data/endings.json` added.
- `data/strings/en.json` and `es.json` (384 keys each) for all UI text.

### Balance sim (`npm run sim -- --hours 4`, Heir, seed 7, Ferro)
| Milestone | Active minutes | SPEC §5.10 target |
|---|---|---|
| first protection route | 0 | < 10 s |
| first numbers spot | 0 | < 1 min |
| first bar | 2.7 | 5–8 min (early) |
| made (rank 1) | 28.1 | 25–40 min |
| capo (rank 2) | 82.6 | 80–110 min |
| chapter end | 188.5 | 3–4 h |
| visits shown | 111 | 60–90 (high) |

Wars 75, raids 74; final lifetime $675M, 31 blocks, $104K/s. Two numbers sit outside target (the bar comes early
and the bot sees more visits than a person would, since it answers instantly); left as is for a manual playtest
before retuning.

### Checks
- `npm test`: 111 unit tests (formulas, formatting, every condition predicate and combinator, every effect,
  selector weights / cooldowns / once / follow-ups, offline, save round-trip and migration, wars, wages and loyalty,
  determinism, every reducer action, content schemas, en/es string parity, a 4-hour bot playthrough and the four
  other origins). Coverage of `src/sim`: 86 % of lines.
- `npm run validate`: 111 cards, 0 warnings. `npm run lint`: clean. `npm run e2e`: passes; the SPEC §21 smoke test
  at 1280 × 720, 390 × 844 and 844 × 390 (on short phones the open visit fills the right column, so the test
  answers it before buying), plus a rotation portrait → short → landscape → portrait in the middle of a visit.
- `npm run build:crazygames` / `build:itch` / `build:mature`: build. `npm run check:size`: initial download
  1.23 MB gzipped (target ≤ 5 MB), whole build 2.71 MB (target ≤ 25 MB). `npm run zip`: 161 files, 1.25 MB.
- Production builds started in Chromium and played (new game, hustle, buy): no console errors. The itch build makes
  no outside requests; the CrazyGames build requests only the SDK, and keeps working when it is blocked (the
  ad-blocker case).

### Acceptance status
Checked in code and tests: M0–M13 items above. Still to do by hand before submitting (ROADMAP M12/M14): the
CrazyGames QA tool run (event pairing, ads pause and mute), a real-phone pass in both orientations (rotating
mid-war and during an ad), the gameplay videos, and a Spanish read-through.

### Notes
- `docs.crazygames.com` could not be reached from the build machine, so the SDK calls follow SPEC §17
  (`init`, `game.loadingStart/Stop`, `game.gameplayStart/Stop`, `game.happytime`, `ad.requestAd`, `data.*`).
  The mute setting (`game.settings.muteAudio` and `game.addSettingsChangeListener`) is used only if present;
  check it against the current docs before submitting, as SPEC §17 asks.
- Music: run `python3 tools/fetch_music.py` (needs access to incompetech.com) and then
  `python3 tools/build_manifest.py`; until then the generative score plays and no music file is requested.
