# A Friend of Ours — Build Roadmap for Claude Code

How to use this file: open Claude Code in the repo, switch to **plan mode** for the first message of each milestone, paste the milestone's prompt, review the plan, then let it build. One milestone per session keeps context clean. After each milestone: play it for 5 minutes, then commit.

Every prompt assumes Claude Code has read `CLAUDE.md` (it loads automatically) and the SPEC sections named in the prompt.

---

## M0 — Project setup
**Goal:** an empty but complete project skeleton with all tooling working.
**Build:** Vite + TypeScript strict, Phaser 4, Preact + signals, Vitest, Playwright, ESLint + Prettier, zod; folder layout from SPEC §3.1; npm scripts from CLAUDE.md (stubs allowed for sim/validate/check-size/zip); `docs/CHANGELOG.md`; copy the kit's `data/` and `assets/` folders in; self-host the two fonts from `assets/fonts` with their OFL license files; a blank Phaser canvas plus a Preact overlay saying "A Friend of Ours".
**Acceptance:**
- [ ] `npm run dev` shows the canvas and the overlay with pixel fonts.
- [ ] `npm test`, `npm run lint`, `npm run e2e` (one trivial test) pass.
- [ ] `npm run build:itch` produces `dist/` that runs from a static file server.
**Prompt:**
> Read CLAUDE.md and docs/SPEC.md §2, §3 and §22. Do Milestone M0 from docs/ROADMAP.md: set up the project exactly as the stack and folder layout describe, with every npm script from CLAUDE.md wired (stubs are fine where later milestones fill them in). Self-host Press Start 2P and VT323 from assets/fonts with their licenses. Show me the plan first, then build it, run all checks, and write the first CHANGELOG entry.

---

## M1 — Simulation core
**Goal:** the idle economy works headless and is fully tested.
**Build:** `GameState` types and `createInitialState` (SPEC §4); fixed-step `advance()`; seeded RNG; calendar (§0, day = 120 s); `formulas.ts` (costs, buy-k, max affordable, income, upgrades, click value, wages placeholder); `economy.ts` (buy, upgrade, hustle, lots capacity); `offline.ts` (§5.9); number formatting (§5.5); load `economy.json` with zod; the balance sim script (`npm run sim`) with the greedy and casual bots (§21).
**Acceptance:**
- [ ] Unit tests for every formula and for determinism (same seed + same actions → same state).
- [ ] `npm run sim -- --hours 4` prints a pacing report; first-purchase times land inside SPEC §5.10 (except rank-gated items, which the sim treats as unlocked at the target minute for now).
- [ ] Offline progress: 8-hour cap and 50% efficiency tested.
**Prompt:**
> Read docs/SPEC.md §0, §3.2–3.4, §4, §5 and §21. Do Milestone M1: build the pure simulation core in src/sim with the state model, fixed 10 Hz step, seeded RNG, calendar, all economy formulas, buying (×1/×10/max), upgrades, hustle, lots capacity, offline progress and number formatting, loading data/economy.json through a zod schema. Then build `npm run sim` with the greedy and casual bots and print the pacing report. No UI yet. Tests first for every formula.

---

## M2 — The Desk screen (main UI)
**Goal:** the game is playable as an idle clicker with the real layout.
**Build:** Preact overlay per SPEC §15.1–15.3 in **both orientations** (top bar, cash panel, news box, businesses list with ×1/×10/Max, bottom tabs; the portrait and short-landscape variants; viewport meta, safe areas, `user-select: none`; match `docs/layout_*.png`); OfficeScene with the real office art (`assets/art/office/office_bg.png` under `office_fg.png`, ×2 integer scale, with the player's hand on top composed from `player_hand_parts` in a default look, SPEC §12; the desk blotter is the hustle hit zone; +$ floaters); business icons and meter icons from `assets/art/icons/` through the manifest; canvases sized in device pixels with integer art scaling (§15.1); instant re-layout on rotation; i18n `t()` with en/es and a language switch; settings modal (music, SFX, language, text size, reduced motion); localStorage save/load + autosave (§18, without cloud yet).
**Acceptance:**
- [ ] Click the table to earn; buy businesses; income ticks; numbers update ≤ 4×/s without jank.
- [ ] Locked rows show the reason; buy buttons disable with a reason.
- [ ] Reload keeps progress; "While you were away" appears after > 60 s hidden.
- [ ] Works at 1280 × 720, 390 × 844 (portrait) and 844 × 390 (phone landscape); Playwright smoke covers all three.
- [ ] Rotating the phone mid-session keeps the state and any open panel; the office art stays crisp (integer scale) at every size.
- [x] Racket list as store bars + street strips (`docs/STRIPS.md`): one sprite per owned copy placed by the hash rule (unit test against the Python reference), integer scale in device pixels (×2 on desktop and phones), ×N chip when the street is full, locked rackets as a dimmed bar with the reason, biz-icon rows as the fallback when the sheet is missing.
- [x] OFFICE | OPERATION toggle: every owned strip stacked with the total income; hustling only on the Office view.
- [x] Strip juice: pop-in on buy, people bob, rare neon flicker, CLOSED board on a raided racket; `reducedMotion` turns it all off.
- [x] Playwright: buying adds a sprite and the store bar count matches, in all three viewports; rotating keeps the count and an integer scale.
- [x] Top bar in two labelled groups (YOU, HEAT) with icon, bar and number, and a tooltip on hover / long-press; fixed type scale (Press Start 2P 8/12/16/24 px, VT323 ≥ 18 px) on an 8 px grid; disabled buttons say why; cash panel with "+$/s · Wages $/day" on one line; offers as toasts that never move the list.
**Prompt:**
> Read docs/SPEC.md §15, §18, §19 and look at the layout description carefully. Do Milestone M2: build the Desk screen as a Preact overlay over the Phaser canvas, wired to the sim through signals and actions, with the pixel CSS style, both landscape and portrait layouts, i18n (en/es), the settings modal, and local save/load with autosave and the "While you were away" screen. Load the office art and the icons from assets/art through assets/manifest.json (SPEC §16), with generated placeholders for anything missing. Add the Playwright smoke test for both viewports.

---

## M3 — Meters, police and bribes
**Goal:** suspicion, greed, anxiety, fear and respect work and matter.
**Build:** `meters.ts` per SPEC §6 (pressure → target → movement, thresholds with cooldowns, raids that close copies, crisis hooks as events), bribes (§6.2), greed bonuses, anxiety per-minute formula and thresholds, fear decay; top-bar meters with pulses at thresholds; raid feedback (CLOSED board on rows, headline); `agencies.json`.
**Acceptance:**
- [ ] Buying street rackets raises Cops/Vice; fronts and bribes lower them; meters relax when pressure drops.
- [ ] A raid at 75 closes copies for 5 minutes and shows feedback; cooldown prevents spam.
- [ ] Unit tests for every meter formula and threshold.
**Prompt:**
> Read docs/SPEC.md §6 and data/agencies.json. Do Milestone M3: implement all meters (four suspicion agencies with pressure/target/movement, bribes, raids and crisis events; greed, anxiety, fear, respect), connect them to income multipliers, and show them in the top bar with threshold feedback. Raids must close business copies temporarily and post a headline. Tests for every formula and threshold.

---

## M4 — Content pipeline and storylet engine
**Goal:** data-driven office visits work end to end (text UI first).
**Build:** zod schemas for every data file (§8.1); `npm run validate` with cross-references and the banned-word check (§21); profile filtering at load; `conditions.ts`, `effects.ts`, `selector.ts`, `queue.ts`, `explain.ts` (§8.2–8.4); a simple dialogue box in the overlay (portrait placeholder, text, options with effect-direction arrows, result line); waiting + `onIgnore`; the debug panel's card tools (§20); load every file in `data/cards/` and `npcs.json`.
**Acceptance:**
- [ ] Visits appear every 90–150 s; story cards jump the queue; follow-ups fire on their day.
- [ ] Option previews show arrows only (direction, not size); disabled options show why.
- [ ] Debug panel lists eligible cards and explains why each other card is not eligible.
- [ ] Tests: each predicate, each effect, weights, cooldowns, once, follow-ups, ignore.
**Prompt:**
> Read docs/SPEC.md §8, §20, §21 and every file in data/cards and data/npcs.json. Do Milestone M4: build the content pipeline (zod schemas for all data files, `npm run validate` with cross-reference and banned-word checks, profile filtering) and the full storylet engine (conditions DSL, effects DSL, selector with weights/cooldowns/once/pool variety, follow-up queue, explainer). Present visits in a simple dialogue box in the overlay with effect-direction arrows, waiting and ignore handling, and add the debug card tools. Test every predicate and effect.

---

## M5 — The Office scene
**Goal:** visits feel like people walking into your office.
**Build:** OfficeScene in Phaser from the office art (first-person view: bg layer, seated visitor, fg layer with the desk and the player's hand); the visitor walks in through the door at left (a short fade or slide of their seated sprite is enough) and sits in the red chair using `assets/art/seated/<key>.png` at office pixel (160, 92), with a subtle idle breathing bob; the speaker's 64 × 64 portrait from `assets/art/portraits/` in the dialogue box; dialogue box anchored to the scene; Shepherd notes (courier drops a note, leaves); owned office items and pets drawn from `assets/art/office/extras` in their slots (`lifestyle.json → office`, `officeSlots`, SPEC §12), with a chooser for the `pick` slots; the player's hand composed from the hand parts atlas; small code idles for pets (2–3 px offsets); waiting visitor badge on the Desk tab; reduced-motion support.
**Acceptance:**
- [ ] A visit plays: walk-in → sit → dialogue → choice → result → walk-out.
- [ ] Notes use the courier variant; ignoring lowers Shepherd patience.
- [ ] Owned office items and pets appear in their slots; a pick slot shows the chosen one.
- [ ] The player's hand matches the character (skin, sleeve, watch, ring, tattoos).
- [ ] In portrait the visit opens below the scene; in short landscape it opens in the right column; rotating mid-visit keeps the visit on the same step.
**Prompt:**
> Read docs/SPEC.md §8.4, §12 and §16. Do Milestone M5: build the Phaser OfficeScene that presents storylet visits (walk-in, sit, dialogue, choice, result, walk-out), the Shepherd note variant with a courier, and slots that render owned office items and pets. Use the office layers, the seated visitor sprites and the portraits from assets/art through the manifest; draw owned pets and office items from assets/art/office/extras in their slots (SPEC §12) and the player's hand from the hand parts atlas.

---

## M6 — Crew
**Goal:** hire, pay, assign and lose people.
**Build:** `crew.ts` per SPEC §9: roles from `crew.json`, generated NPCs (name pools, traits), hiring costs, daily wages, loyalty drift and thresholds (skimming, snitching, defecting), memory tags with expiry, capo promotion and district assignment, jail status; the Crew screen (cards with portrait, role, traits, loyalty bar, wage, assign/fire/promote).
**Acceptance:**
- [ ] Wages are paid daily; unpaid crew lose loyalty; skimming shows on the affected row.
- [ ] Capos boost their district; Earners boost a business type.
- [ ] Tests for wages, drift, thresholds and tag expiry.
**Prompt:**
> Read docs/SPEC.md §9 and data/crew.json. Do Milestone M6: implement crew roles, generated NPCs with traits, hiring, daily wages, loyalty drift and thresholds (skim, snitch, defect), memory tags with expiry, capo promotion and assignment, and jail status. Build the Crew screen. Tests for all crew rules.

---

## M7 — New game flow, origins and factions
**Goal:** the first five minutes from the title screen.
**Build:** title screen (`ui_title_bg` at ×2 with `ui_logo`; slow parallax or twinkling windows are welcome); character creator (name, man/woman, look with randomize; composed from `player_portrait_parts` in the atlas order, SPEC §12); origin picker (five origins from `origins.json`, "Surprise me"); intro scene panels over `scene_origin_<id>` (skippable); faction choice via the beat-2 story card; onboarding hints (§13) driven by state; `factions.json` ranks and rank-up gates (§7) with the rank-up scene; Kid ceiling rule.
**Acceptance:**
- [ ] From "New game" to first click in under 60 seconds including the intro (or 10 s if skipped).
- [ ] Each origin starts with its own cash, crew, flags and first story card.
- [ ] Hints appear one at a time and never repeat after the action is done.
- [ ] Randomize composes a complete portrait every time (test 50 random looks against the atlas).
- [ ] Title (with `ui_title_bg_portrait`), creator, origin picker and intro panels work in both orientations.
- [x] 7-step spotlight tutorial after the intro (dim, ring on the real element, Next / Skip); each step moves on when the player does the action; progress saved, kept across rotation; Skip ends it for good; Settings → Replay tutorial.
- [x] Goals chip on the Desk and the Goals panel (story goal, next rank with progress, 3 short goals); the first goal takes seconds.
- [x] "?" How to Play (Goal, Money, Rackets, Heat, Visits, Crew, City, HQ + glossary), en + es.
- [x] Never two hints at once, never over the visitor, the dialogue or their target; a hint retires after its action or 15 s on screen.
- [x] Playwright: a new game shows step 1; each action moves on; Skip ends it; a reload does not bring it back; How to Play opens at 1280 × 720, 390 × 844 and 844 × 390.
**Prompt:**
> Read docs/SPEC.md §7, §12 (character creator), §13 and data/origins.json and data/factions.json. Do Milestone M7: build the title screen, character creator, origin picker, skippable intro panels, family choice through the story card, rank gates and rank-up scenes (with the Kid's ceiling), and the contextual onboarding hints.

---

## M8 — City map and turf wars
**Goal:** territory matters and wars look alive.
**Build:** CityScene from `city.json` on top of the city map art (`assets/art/city/city_map.png`, 384 × 280 at ×2; block (x, y) = map pixels x·48…, y·56…; owner tints as translucent overlays or borders); lots capacity tied to owned blocks (§5.2); attack flow (select block → soldiers slider → odds → resolve) with §11 formulas; soldiers and safehouses; rival daily moves (§10 AI); ambient animation (cars, neon, patrols where Cops > 50) and war animation (flashes, smoke, sirens, fill) with the `map_sprites` atlas (SPEC §11); result popup (a midgame-ad natural break later). **The open city (§11.1):** the 19 places from `city.json → places` as markers on the map, the place panel with every action type (visit, activity, shop, bribe, recruit), visit cooldowns, rival-block encounters, place cards from `data/cards/ch1_places.json`.
**Acceptance:**
- [ ] Taking blocks raises capacity; losing blocks closes the lowest-tier copies.
- [ ] Odds shown before attacking match the resolved probability (tested).
- [ ] Rivals attack and expand; the player gets a headline and a visit about it.
- [ ] Every place opens its panel; each action type works; Visit draws a place card or the empty-visit line; place cards never show up as office visits.
- [ ] In portrait the map fills the width, zooms to the next integer scale and pans; markers have 44 × 44 hit areas; the place panel is a bottom sheet.
**Prompt:**
> Read docs/SPEC.md §10, §11, §11.1 and data/city.json and data/cards/ch1_places.json. Do Milestone M8: build the CityScene on the city map art with block ownership, lots capacity, the attack flow with the exact odds and loss formulas, soldiers and safehouses, rival AI moves, and the ambient and war animations described (no blood). Then build the open city: place markers, the place panel with all five action types, visit cooldowns, rival-block encounters and place cards. Tests for the war math, capacity rules and place actions.

---

## M9 — Rival systems
**Goal:** Sunny, The Shepherd and Velvet each feel different.
**Build:** rival state machine and stats (debt, patience, evidence), The Silence (§10), Velvet's Teflon rule and Respect drain, Sunny's loyalty drain and collection cards, rival phases and scar overlays; wire to the sample cards and add 6 more rival cards per rival (draft text in en/es, flagged for review).
**Acceptance:**
- [ ] Each rival's special stat changes from cards and actions and triggers its consequences.
- [ ] The Silence disables bribes, hurts income and ends with tribute.
**Prompt:**
> Read docs/SPEC.md §10 and data/factions.json. Do Milestone M9: implement the three rival mechanics (Sunny's debt, The Shepherd's patience and The Silence, Velvet's evidence and Teflon), rival phases and scars, and write 6 new storylets per rival following the writing guide in SPEC §8.5 (en + es, marked "draft": true for my review).

---

## M10 — Lifestyle, pets, office, wardrobe
**Goal:** money sinks that feel good.
**Build:** coping activities with tolerance (§12, §6.4), luxury buys, pets with upkeep and events, office items, wardrobe screen using the portrait and hand parts (SPEC §12), item icons from the `icon` fields, HQ tab with sub-pages; the same activities and shops also run from their places on the City map (§11.1).
**Acceptance:**
- [ ] Tolerance reduces repeated activity effects (tested).
- [ ] Unfed pets trigger their event after 2 days.
- [ ] Purchased items appear in the office and the wardrobe.
- [ ] Every HQ page and the wardrobe work in both orientations.
- [x] Lifestyle, Pets and Office items as cards (32 × 32 icon, name, price, effect in plain words); owned cards have a gold border and OWNED; locked ones say why.
- [x] Generated crew get a face from the portrait parts seeded by their name, the same in the Crew list, the detail sheet and visits.
**Prompt:**
> Read docs/SPEC.md §6.4 and §12 and data/lifestyle.json. Do Milestone M10: implement coping activities with tolerance, luxury purchases, pets with upkeep and events, office items, and the HQ tab with Office, Pets, Lifestyle and Wardrobe pages.

---

## M11 — Chapter 1 story
**Goal:** Chapter 1 is playable start to finish.
**Build:** chapter and beat engine (§14), the 12 Chapter 1 beats as story cards (expand the sample), origin-specific variants of beats 1–3, the climax sit-down, the end-of-chapter summary and sandbox continuation; full-screen scenes for the key beats (`scene_ceremony`, `scene_war`, `scene_raid`, `scene_sitdown`, `scene_strike_force`, `scene_chapter_end`) and `scene_newspaper` with the headline written in for news cards; endings framework (data + evaluation + ending screen) ready for later chapters; write the remaining Chapter 1 storylets to reach ~80 total (en + es, `draft: true`).
**Acceptance:**
- [ ] A full run reaches beat 12 in 3–4 hours of active play (sim + one manual run).
- [ ] Every origin and both families have a coherent path.
- [ ] `npm run validate` passes with ~80 cards.
**Prompt:**
> Read docs/SPEC.md §8.5, §13 and §14, and every card in data/cards. Do Milestone M11: build the chapter/beat engine, all 12 Chapter 1 beats with origin variants for beats 1–3, the climax and the end-of-chapter summary with sandbox continuation, and the endings framework. Then write storylets until Chapter 1 has about 80, following the writing guide, in English and Latin American Spanish, each marked "draft": true.

---

## M12 — Platform layer, CrazyGames SDK and ads
**Goal:** release-ready on CrazyGames.
**Build:** `Platform` interface and the CrazyGames adapter (SDK v3) and Local adapter (§17); cloud save through the data module; gameplayStart/Stop on every pause; happytime on rank-ups and chapter end; midgame ads only at the listed natural breaks with our 3-minute guard; the four rewarded offers with video icons, timers and cash alternatives; ad pause/mute; ad blocker handling; mute setting.
**Acceptance:**
- [ ] In the CrazyGames QA tool: loading events fire, gameplay events pair correctly, ads pause and mute, rewards only on finish.
- [ ] With ads disabled or blocked the game plays normally and rewarded buttons fall back to the cash alternative.
**Prompt:**
> Read docs/SPEC.md §17 and §18, then read the official CrazyGames HTML5 SDK v3 docs (intro, game, video ads, data, requirements/ads) before writing code. Do Milestone M12: implement the Platform interface with the CrazyGames and Local adapters, cloud save via the data module, all gameplay/loading events, midgame ads only at the listed natural breaks, the four rewarded offers with cash alternatives, ad pause/mute, and ad-blocker fallbacks. Tell me anything in the docs that differs from the SPEC.

---

## M13 — Audio and juice
**Goal:** it feels good.
**Build:** music player with crossfade, SFX pool (click, coin, buy, raid siren, door, paper, stamp), feedback effects from §15.4, news slide-in, reduced-motion paths, `docs/CREDITS.md` with every asset's source and license.
**Acceptance:**
- [ ] Every main action has audio-visual feedback; mute works and obeys the platform.
**Prompt:**
> Read docs/SPEC.md §15.4 and §16, docs/MUSIC.md and data/audio.json. Do Milestone M13: run `python3 tools/fetch_music.py` (ask me to run it if you have no network), add the music player with crossfades driven by the `moments` table in data/audio.json, SFX hooks for every main action (CC0 sounds from the checklist in docs/MUSIC.md), all feedback effects with reduced-motion support, and an in-game credits screen that shows every line from docs/CREDITS.md.

---

## M14 — Polish, performance, release
**Goal:** ship Chapter 1.
**Build:** Spanish pass; performance pass against §22; size check; full test run; sim report; accessibility check (§15.5); submission checklist (§23); itch.io build for playtests.
**Acceptance:**
- [ ] Every budget in §22 met; no console errors; all checks pass.
- [ ] Played on a real phone in both orientations (rotating mid-visit, mid-war and during an ad) and in the CrazyGames preview tool's mobile view.
- [ ] `dist` zips for CrazyGames and itch ready, plus a submission notes file.
**Prompt:**
> Read docs/SPEC.md §19, §22, §23. Do Milestone M14: run a Spanish pass, a performance and size pass against the budgets, an accessibility pass, the full test suite and a 4-hour sim, then prepare both release zips and a submission notes file. List anything still blocking release.

---

## 0.4.0 — Big update (engagement, prices, tooltips, office, squads)
**Goal:** keep players longer without punishing them for leaving, explain everything on hover, and give the boss's
rise more to work with: the office, the crew, the city. Rule for everything: nothing bad happens while offline.
**Acceptance:**
- [x] 1. Engagement: F4 favor sends the visitor away; F5 flashes ≤ 3 Hz and off with reduced motion; A1 tip-off
  messenger; A2 away screen; A3 progress bars; A4 rest points; A5 Bookkeeper offline; A6 break nudge and Calm mode;
  A7 callbacks; P2 costGrowth 1.15 kept, ×2 at 100 for the low tiers.
- [x] 2. Every repeat purchase costs more, the next price shows first and its tooltip says why; the sim shows nobody
  owns everything in Chapter 1.
- [x] 3. A tooltip on every control and label (hover, long-press, focus), first-time hints, a "?" guide per page,
  replay in Settings; an e2e audit fails on any untipped control.
- [x] 4. The Hustle row: ten click tiers with desk items and a floater on every click.
- [x] 5. The Earner picker shows which racket pays best (Best money / Least heat).
- [x] 6. Block summaries, family emblems and legend, the Families panel, visible rival moves; rival AI only in
  active play.
- [x] 7. City zoom at integer scales with pan, detail by zoom, street life and a minimap.
- [x] 8. Let go risk preview, four options, seeded outcomes landing in active play. Follow-up visit cards wait on
  approval (`docs/DRAFT_CARDS_0.4.md`).
- [x] 9. Office stages by origin, repair projects, rank gates on the stage, code-drawn defects with the drip and the
  flicker (art placeholders until the pipeline draws them).
- [x] 10. Pet and bodyguard idles in code, door glances, the bodyguard's step forward; idle frames replace them when
  the art exists.
- [x] 11. Muscle grades (with top-dollar hires), squads with chiefs, posts and bonuses, squad strength in the attack
  odds.
- [ ] Art for the new overlays, desk items, project icons and idle frames (code placeholders until then).
- [ ] SPEC.md updated for the conflicts listed in the 0.4.0 CHANGELOG entry, once approved.

---

## After Chapter 1
- **Update 1:** Iron Saints MC playable (new ladder, gun-running, The Table votes).
- **Update 2:** Varela Outfit playable (the enforcers mechanic).
- **Chapter 2 (1975–76):** the federal strike force, the shore casino vote and the casino hotel, lifestyle peak, the Night Ledger, Underboss/Boss.
- **Chapter 3 (1977–79):** the blackout night, the summit raid, RICO cases, witness protection, the island, the agency's deal, all eight endings.
- **Mature edition:** `build:mature` with narcotics, casino minigames, drinking and cigars.
