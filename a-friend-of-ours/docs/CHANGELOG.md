# Changelog

## 0.4.3 follow-up — Origin variants approved (2026-12-17)

- [x] **All 10 origin variants for beats 2 and 3 approved as written** (`"draft": true` removed in
  `data/cards/ch1_story.json`; their notes now say "approved"). No text, effect or number changed, and they
  already played in the 0.4.3 build, so gameplay is the same.
- [x] `npm run drafts` now lists 0 draft cards. The unit test that pinned the variants as drafts now checks
  they are approved.
- [x] Deployed to Pages: `play/` rebuilt so the served bundle carries no draft flags. The version stays 0.4.3
  (nothing a player sees changed). Booted in a fresh browser profile with no console errors.

## 0.4.3 — Story review: drafts approved, Let go follow-ups, origin variants for beats 2–3 (2026-12-17)

Your review of `docs/DRAFT_CARDS.md` and `docs/DRAFT_CARDS_0.4.md`. New numbers live in `data/` (the follow-up
cards and `crew.json → letGo.followUps`); no existing balance number changed.

### Drafts approved, with your edits (en + es)
- [x] **All 58 drafts approved** (`"draft": true` removed in `ch1_beats`, `ch1_more`, `ch1_rivals`), after these edits:
  1. `ch1_beat_soldiers_ferro`, "Pay them a week up front": Sal smiles for the first time. "The good ones always
     pay up front."
  2. `ch1_beat_rival_push`: "Hire more guns first" → "Hire more muscle first".
  3. `ch1_debtor_payment_late`: "Take it out of my next jobs." → "Give him half of everything I have." (result and
     effects unchanged).
  4. `ch1_street_whitaker_campaign`: Mayor Whitaker keeps his coat on. "Reelection's in November. Campaigns are
     expensive. Friends of the campaign find that City Hall returns their calls." (This also matches his npc
     entry, Mayor of Port Haven.)
  5. `ch1_street_shop_thanks`: "Cannoli" → "Sfogliatelle".
  6. `ch1_paranoid_gray_sedan`: "a bakery drive-up" → "a gas station".
  7. `ch1_street_hal_profile`: "'Leave me out of it.' (slip him an envelope)".
  8. Tyrell Banks's nickname "Kid" → **"Wheels"** (`data/npcs.json`; no card used the old nickname).
  9. **Tony Russo is an adult:** `ch1_street_lookout_kid` is now `ch1_street_lookout` ("Tony Russo, nineteen and
     all elbows…", "Send him to night school"). To keep one age everywhere, his intro card
     `ch1_kid_tony_wants_in` now says "I'm nineteen" (it said eighteen) and his npc note says 19.
  10. Checked and pinned by a test: `ch1_velvet_poach` comes only on the Ferro path, `ch1_velvet_cut` only on
      the Bellini path.
- [x] **Saves keep working:** save version 2. Its migration renames `ch1_street_lookout_kid` wherever a save holds
  a card id (seen, cooldowns, history, the follow-up queue, an open visit, memories). Unit-tested.

### The 4 Let go follow-ups, approved as proposed and wired in
- [x] When a let-go member's talk lands (active play only, as before), three visits are queued
  (`crew.json → letGo.followUps.afterTalk`): **Doyle calls** 1 day later (if he is around), **a detective
  visits** 2 days later if Cops are at 40+ within 3 days, **the Fed mentions it** 3 days later if Feds are at 30+
  within 3 days. A follow-up whose condition still fails when its window closes is dropped (new `untilDay` on
  queue entries; the old default of 30 days stays for everything else).
- [x] On the talker's return day (12–24 days later) the headline still runs, and now **the ex-member walks in**
  (`onReturn`, within 5 days): "One more chance" puts them back on the crew in the role they had (a capo comes
  back as what they were promoted from), at loyalty 35, tagged `saw_something`, Respect −3.
- [x] **New speaker `generic:detective`:** six fictional names; the face is built from the portrait parts atlas,
  seeded by the name (a man in the brown street jacket, `look` in `npcs.json`), and the office seats the
  brown-suit body.
- [x] **New speaker `exCrew`:** the follow-up's own person. `{name}`, the face (their crew face) and
  `{ "npc": "exCrew" }` effects are theirs. Only the new `letgo` pool may use it, and `letgo` cards come only from
  the queue, never from a draw; `npm run validate` checks both, and that every scheduled card exists.
- [x] New content tools, in SPEC §8: the stat `crew.<role>` ("needs a Lawyer on the crew"), the effects
  `rejoin` and `setLoyalty`, and `close: { days }` for "the front pays nothing for 1 day" (laundromat and
  restaurant, one in-game day).
- [x] Seen in the real UI on a fresh profile: Detective Starks with his built face and the locked lawyer option
  with its reason; Manny Ferrante's return with his own face and name. A test caught the detective first showing
  the ex-member's name (the queued name covered the generated one); fixed: only the `exCrew` card takes `{name}`.

### 10 origin variants for beats 2 and 3, written as drafts for your review
- [x] Beat 2, each origin's own family offer (priority 96, so it plays instead of the shared offer for that
  origin; both families, the same family effects, plus a small origin touch): the Kid, Lou vouches for you; the
  Heir, Sal offers your father's seat; the Exile, Tommy knows whose sentence you served; the Veteran, Sal pitches
  the Ferros as payback; the Debtor, Sunny Varela holds a small marker on you (Sunny debt +5, which can later
  bring his "tiny favor" visit).
- [x] Beat 3, each origin's first-street visit (after the soldiers card, before the first new block; it does not
  move the beat): your mother's corner, your father's bakery, a block where no one knows you, the diner where your
  father's attackers eat, Sunny's Grove Street.
- [x] All in en + es, PEGI 12, listed in `docs/DRAFT_CARDS.md`. `npm run drafts` now stars only beat cards with no
  approved stand-in, says what plays if a card is cut, and lists what every option does.

### Checks
- [x] `npm test` 299 passed (new: the follow-ups, the save migration, the Velvet faction gates, the origin
  variants' order), `npm run validate` OK (125 cards, 124 portal12), lint and both typechecks clean, `npm run e2e`
  72 passed (24 single-viewport skips), `npm run sim -- --hours 1` paces as before (beat 3 at 0.5 min, rank 1 at
  22.6 min).
- [x] Both zips rebuilt (166 files, 12.44 MB each) and played through the UI with the real SDK in local mode at
  1216 × 684, including a return 2 hours later: no console errors; Basic zip with zero video buttons; Full zip
  with a rewarded ad paid only on `adFinished`.

## 0.4.2 — The office fills the stage; heat never rises while away (2026-12-16)

The two decisions left open in 0.4.1 (SUBMISSION.md §8 item 9), both written into `docs/SPEC.md`. No balance
numbers changed.

- [x] **The office scales up to fill the stage** (SPEC §15.1, §15.2, §15.3). When the largest integer scale would
  leave more than 30% of the stage empty, the office draws at the largest scale that fits instead, not an
  integer (nearest-neighbour, so pixels stay sharp; never below ×1, never cropped). One function,
  `officeScale` in `src/scenes/officeArt.ts`, drives both the Phaser camera and the UI that keeps the visit box
  off the visitor's face and toasts off the desk. Share of the stage the office covers, by area (0.4.1 described
  ×1 as "about half empty": that was the width; by area it was worse):

  | Iframe | Before | After |
  |---|---|---|
  | 1216 × 684 | ×1, 26% | ×1.93, 99% |
  | 1077 × 606 / 1080 × 607 | ×1, 35% | ×1.65, 96% |
  | 1150 × 631 | ×1, 31% | ×1.74, 94% |
  | 907 × 510 | ×1, 53% | ×1.31, 91% |
  | 1536 × 864 | ×2, 58% | ×2.57, 96% |
  | 1280 × 720, 1366 × 768, 1920 × 1080 | ×2, ×2, ×3 (94%, 81%, 73%) | unchanged |
  | 800 × 450, 821 × 462, phones | ×1 | unchanged |

  Where the bigger office leaves no room under the visitor's shoulders (1077 × 606, 907 × 510), the visit opens
  in the right column, the rule short landscape already used; every answer stays reachable. The portrait
  preview video was re-recorded (the office there now draws at ×2.74, full width); the landscape one is
  unchanged (×3).
- [x] **Heat never rises while the player is away** (SPEC §5.9). Time away lets suspicion fall toward its target
  but never rise (it used to climb up to the raid line), and a short hidden-tab catch-up holds back any heat a
  new day would add (crew, bribes, rivals), clamped per step whatever the source. The away screen can only
  show heat going down, under "Nothing bad happens while you're away." Unit tests cover both paths.
  `docs/RETENTION.md`, named in the request, is still not in the repository; the rule lives in SPEC §5.9.
- [x] Checks: `npm test` 276 passed, `npm run validate` OK, lint and both typechecks clean, `npm run e2e` 72
  passed (24 single-viewport skips); both zips played with the real SDK in local mode at 1216 × 684, including
  a return 2 hours later, with no console errors.

## 0.4.1 — CrazyGames launch pass: Basic and Full Launch builds, preview videos, fixes (2026-12-15)

Getting the game ready to submit for either launch. The CrazyGames requirements, technical and ads pages were read
again (December 2026) and every item checked against the real builds; what changed is below, what was checked is
under QA. No balance numbers changed.

### Builds
- [x] **Two zips, one per launch:** `npm run release:crazygames` builds and size-checks
  `a-friend-of-ours-basic-launch.zip` (new mode `crazygames-basic`: SDK on, ads compiled out) and
  `a-friend-of-ours-full-launch.zip` (SDK ads). Basic Launch has ads disabled, but the SDK only says so when a
  request fails (`adsDisabled`; there is no getter), so the Full Launch build would show Hot streak, favor and
  Double it buttons that do nothing until tapped. The Basic build never shows a video button.
- [x] **No mature-only content in a portal bundle, not even as text:** the loader already hid it, but the JSON was
  bundled whole. A build-time strip (`src/content/strip.ts`, a Vite plugin) now drops every entry whose `profiles`
  leave out the build's profile, and the strings of what it dropped (`biz.<id>.*`, `act.<id>.*`). In the portal
  build that removes the narcotics racket, the drinking and card-night activities and the
  `ch1_forbidden_offer_narcotics` card, plus their three icon files and manifest entries (169 → 166 files).
  Unit-tested to drop exactly what the loader hides, for both profiles. Known: the street-strip sheet is one
  shared image, so the narcotics strip frames (never drawn in a portal build) stay in it until `tools/art/`
  writes a sheet per edition. The Feds' lore still names "Federal narcotics agents (BNDD, the DEA…)", which
  CLAUDE.md allows.
- [x] **Safe areas inside the CrazyGames iframe:** `env(safe-area-inset-*)` is 0 on Android in an iframe and ignores
  the iframe's place on iOS. The layout now prefers the SDK's `--safe-area-inset-*` variables (the part of each
  inset that covers the game, updated on rotation) and falls back to `env()`.

### Fixes
- [x] **Crisis text with nothing to take:** a grand jury with nobody on the payroll, a seizure with no racket worth
  taking, or a vice padlock with nothing to close read "…and one ." Each now has its own line
  (`crisis.<id>.text_none`, en and es); a content test checks every such crisis has one.
- [x] **Seen hints came back every session:** the spotlight hints (`{ id: true }`) and the first-time hints (a list)
  shared the `afoo.hints` key, and each one's write wiped the other's record. The first-time hints moved to
  `afoo.firstHints`; a list left under the old key is carried over (`src/ui/hintstore.ts`, unit-tested).
- [x] **No favicon 404:** opened top-level (the GitHub Pages copy), browsers asked for `/favicon.ico` and logged a
  404. `index.html` now declares an empty icon. Inside the CrazyGames iframe the request never happened.

### Store assets
- [x] **Both preview videos,** recorded from the real game: `docs/store/preview_landscape_1920x1080.mp4` (3.2 MB) and
  `docs/store/preview_portrait_1080x1620.mp4` (2.3 MB). 18.7 s, 30 fps, H.264, no sound, real speed, first frame the
  static cover; then the first minutes at the desk, the Operation at ×10, a visit, a turf fight won in the City. No
  ad buttons, cursor, tooltips or promotional text. The recorder is in `tools/video/` (README there).

### QA (what was checked, on the builds)
- [x] Every iframe size CrazyGames lists (ten sizes, 800 × 450 to 1920 × 1080): no overflow, nothing
  off-screen, no console errors; text legible at full size.
- [x] Basic Launch zip with the real SDK in local mode: 3 minutes of play through the UI, then a return 2 hours
  later: SDK calls in order (init, settings listener, `hasAdblock`, `loadingStart`, `getUser`, `loadingStop`,
  `gameplayStart`, progress), zero video buttons anywhere, the away screen and the save restored, no tutorial on
  return, no console errors.
- [x] Full Launch zip: video buttons on the desk (Hot streak), visits (favor) and the away screen (Double it); a
  rewarded ad runs `requestAd` → `adStarted` → `adFinished` → `gameplayStart` and pays only after `adFinished`.
- [x] Dev late-game sweep: rank-ups, raid, crisis, rival attack, beats up to 12 and the chapter-end card, with no
  console errors. Motion is frame-rate independent (fixed 100 ms sim steps, time-based tweens and city motion).
- [x] Shipped bundle: no outbound links or network requests; incompetech.com appears only as the CC BY credit text.
- [x] `npm test`, `npm run validate`, `npm run lint`, both typechecks and `npm run e2e` pass; both zips pass
  `check:size`.

### Not changed, waiting for a decision
- The office art draws at ×1 with about half the stage empty at 1216 × 684, 1077 × 606 and 1080 × 607 (three of
  the common iframe sizes). A ×2 "cover" with a small crop would fill it, but SPEC §15.1 says "largest integer
  scale that fits". Proposed rule: use the next scale up when it crops at most 18 % and no more than half the
  empty share.
- Heat can rise while away (SPEC §5.9 allows it up to the raid line), and the away screen shows it in red right
  above "Nothing bad happens while you're away". Freezing heat while away would match that line.

## 0.4.0 — Big update: engagement, escalating prices, tooltips everywhere, the office grows, squads (2026-12-15)

All eleven sections of the "Big update" request, in order. The rule from the retention brief holds everywhere:
nothing bad happens while the player is offline. Hidden time (a tab switch, an absence) keeps income and the
calendar, but no visitor waits out, no raid, war, rival move, betrayal, ex-crew consequence or fight injury lands.
`docs/RETENTION.md` itself never arrived with the requests; A1–A7 were built from their names and are listed below
for review. New art is drawn in code as placeholders until the art pipeline ships it: nothing in `assets/art/` was
touched.

### 1. Finishing the engagement update
- [x] **F4: "Call in a favor" sends the visitor away, no hard feelings.** Hidden on story cards (priority > 0),
  follow-ups, crises and notes. The video (or its cash price) pays a fixed result: no onIgnore, no `ignored_me`, the
  next visitor in 90–150 s (`retention.json → favor`), no random re-roll. The card is not used up.
- [x] **F5: no raid or war flash faster than 3 Hz,** and reduced motion turns them off (one shared motion gate,
  `src/ui/motion.ts`, for the raid flash, the office police lights and the City war effect).
- [x] **A1: tip-off messenger.** When an agency's suspicion reaches 60, a messenger warns before a raid: lie low
  (close for 2 min, −15) or grease a palm (3 min of income, −12). At most once per 6 min per agency, never in the
  first 3 min, gone after 45 s of visible play with no penalty.
- [x] **A2: a better "While you were away" screen:** time counted and the share kept (with the Bookkeeper hint),
  heat and Anxiety changes, headlines, what is waiting (a visitor, ×2 upgrades you can afford), the next goal,
  Double it, and "Nothing bad happens while you're away."
- [x] **A3: goal and street progress bars.** The Goal chip and each racket's next-×2 bar turn gold from 80% (a
  still color: nothing blinks).
- [x] **A4: "Take a break / Keep going" rest points** at the weekly summary, the chapter end and the break nudge,
  showing what the crew earns in 1 h and 8 h away.
- [x] **A5: Bookkeeper offline upgrade:** a hired, free Bookkeeper keeps 75% for up to 12 h away (base 50% / 8 h).
- [x] **A6: break nudge and Calm mode.** After 45 min of one session a gentle note suggests a break (Keep going
  snoozes 30 min; never during the tutorial, a visit or a panel). Calm mode (Settings): visitors wait as long as
  you like, the messenger waits 60 s more, alarm flashes are off.
- [x] **A7: visits that call back earlier choices:** a visitor you met before shows what you chose last time; a
  follow-up shows the choice that caused it (40 choices remembered).
- [x] **P2:** costGrowth stays 1.15 (the designer's call). The low tiers (protection, numbers, bar) get an extra ×2
  at 100 owned (`extraUpgradeAt`).

### 2. Everything you buy again costs more
- [x] Crew hires: base × growth^(members of that role): 1.35 Muscle and Earner, 1.5 Bookkeeper and Lawyer. Wages
  ×1.1 per extra member of a role.
- [x] Soldiers ×(1 + 0.04 × blocks owned); safehouses ×(1 + 0.1 × blocks) × 1.25^(already built); bribes
  ×(1 + 0.25 × rank) × (1 + 0.015 × heat over 40); repeatable activities ×(1 + 0.15 × income tier). Rackets keep
  ×1.15 per copy.
- [x] The next price shows before buying, and its tooltip says why it rose ("3 Muscle on the payroll").
- [x] Sim: nobody owns everything in Chapter 1 (results below).

### 3. Hover to learn, everywhere
- [x] One tooltip component: hover 300 ms, long-press on a phone, keyboard focus; it never covers its element.
  Every button, icon, meter, number and label on the Desk, City, Crew, HQ, Operation, visits and the top bar has
  a 1–2 line tip; an e2e audit fails on any visible control without one.
- [x] Rackets explain themselves: what it is, $/s per copy and per lot, heat dots (Cops/Vice/D.A.), unlock.
- [x] Disabled things say why: "NO LOTS" is now "Need a lot" ("Every racket needs space. Take more blocks in the
  City to get lots (X/24 used).").
- [x] First-time hints for skippers (City, raid, Need a lot, first hire): "Hover anything to see what it does.",
  once each, never blocking play.
- [x] A "?" guide (2–4 steps) in each page header (City, Crew, HQ, Operation), never automatic after a skipped
  tutorial; "Replay tutorial / page guides" in Settings.

### 4. The Hustle, upgraded
- [x] A "Hustle" row pinned on top of the racket list (store-bar look): $ per click, the next upgrade, its effect,
  Buy. Ten tiers: Better shoes, A phone line, Know the beat, A rolodex, Street rep, A driver, Silver tongue, A
  second phone, The ledger, Friends downtown; flat steps first, then +% of income per click.
- [x] Each tier adds a desk item (`office_hustle_<id>`, code-drawn until the art arrives). A "+$X" floats up on
  every click.

### 5. Earners show which racket pays best
- [x] The hire/reassign picker lists every owned racket type: owned count, $/s now, the gain with this Earner
  (+25%), $/s per lot, heat dots, with "Best money" (default) and "Least heat" badges. Reassigning is free. The
  Crew card shows each Earner's racket and gain. A unit test checks the picker's numbers against the economy.

### 6. City blocks and rival families
- [x] Block panel and tooltip: "What you get" (+12 lots, Respect on taking it, places and what they offer, the
  capo district bonus, rank progress) and "Risks" (borders, rival strength, heat, what is lost if taken back);
  the attack dialog shows the win odds and this summary.
- [x] Ferro, Bellini, Varela and the Iron Saints have a color, an emblem on their blocks and a legend; tapping a
  rival block shows the family, boss, strength, attitude and what they want. A Families panel lists blocks,
  strength trend, relationship and their last 3 moves.
- [x] Rivals act visibly: Herald headlines and map pings, a warning plaque on threatened border blocks, a short
  change-of-hands animation. Rival AI runs only during active play.

### 7. City map: zoom and detail
- [x] Wheel, pinch and +/− at integer scales (fit, ×2, ×3, ×4 in device pixels), drag to pan with clamped edges,
  double-tap zooms on the spot, a fit button, the view remembered across tabs, rotations and sessions.
- [x] Detail by zoom: districts, owner colors and markers at fit; block borders, street and district names from
  ×2; place names, defender counts and ambient life from ×3 (lit windows at night, dock smoke, harbor boats,
  cars, police near high-Cops blocks). Measured at 0.08–0.35 ms a frame; reduced motion stops it.
- [x] A minimap when zoomed in (tap to jump); 44 px hit areas and bottom sheets on phones. `city_map` loads at the
  manifest's size and markers scale with it, so a 2× map (768×560) drops in with no code change.

### 8. Letting someone go can come back to bite you
- [x] "Let go" opens a risk preview ("Chance he talks: Low/Medium/High") with reasons (loyalty, days on the crew,
  rackets known, wars and visits seen, unpaid days, traits, `saw_something`, heat, Fear; above 90 Fear raises it,
  like the rat odds ×1.5).
- [x] Four options: just let go; a send-off envelope (5 days' wages, big cut); have a word (Fear check, backfires
  below 50); a job out of town (12 days' wages, no grudge).
- [x] Rolled once, seeded: walks away quietly; holds a grudge (joins the strongest rival with 3 men); or talks
  (Cops/D.A. heat, a Herald headline, ×1.5 raid pressure for 4 days on the rackets they knew). Consequences land
  1–3 in-game days later, in active play only; talkers can turn up again 12–24 days later.
- [ ] **Waiting on approval:** the follow-up visits (Doyle calls, a detective, the Fed mentions it, the ex-member
  comes back) are drafts in `docs/DRAFT_CARDS_0.4.md`, not loaded. Until they are approved, consequences arrive
  as headlines and heat.

### 9. The office grows with you
- [x] Five condition stages (The Dump, Shabby, Plain, Respectable = the current art, Boss). Start by origin:
  Debtor 0 (repo notices on the wall), Kid 0 (the cab stand's back room), Exile 1 (dust, cobwebs), Veteran 2,
  Heir 2 (the father's office, with his portrait inherited).
- [x] 3–4 repair projects a stage, each removing one defect (patch the roof, glass for the window, a real lamp, a
  proper desk, plaster the walls, new wallpaper, fix the blinds, paint and trim, a painting, reupholster), then
  Boss touches (a name on the door, velvet drapes, a chandelier, the oak desk). Finishing a stage raises it; costs
  escalate; each gives Anxiety relief or Respect in visits. Some items and pets need stage 1 or 2.
- [x] Rank gates: getting made needs stage 1, capo stage 3. Repairs never decay; nothing changes offline.
- [x] HQ → Office lists the projects with icons, cost and effect. Each defect is an overlay (`office_defect_<id>`)
  drawn in code until the art arrives; the leak drips into a bucket with a soft drip sound and the bare bulb
  flickers in bursts under 3 Hz; reduced motion keeps both still.

### 10. Animated pets and bodyguard
- [x] Quiet idle loops drawn in code, 1–2 px moves on staggered timers: the parrot tilts its head and preens; the
  dobermans breathe, twitch an ear and turn their heads; the crocodile sways its tail and blinks; the tiger and
  lion breathe, flick a tail, blink (the tiger) and turn their heads; the lion cub breathes in its sleep; fish swim
  and bubbles rise in the aquarium; the bodyguard shifts his weight, adjusts his cuffs and glances at the door.
- [x] The animals look at the door when a visitor walks in; the bodyguard steps forward on threatening visits
  (rival, war, rival encounter, disrespect pools).
- [x] If the art pipeline ships idle frames (`office_<key>_idle_<n>`, as images or atlas frames), they play at
  5 fps instead, with no code change. Reduced motion turns the idles off. Measured at about 0.05 ms a frame
  (budget 0.5 ms).

### 11. Muscle hierarchy and squads
- [x] Every Muscle hire is a named crew member with a name-seeded portrait and a grade rolled at hire: Regular
  70% (×1.0), Tough 25% (×1.4), Heavy hitter 5% (×2.0, with a trait: Ex-boxer, Back from 'Nam or Longshoreman).
  The grade multiplies the men that hire brings to attacks and defense.
- [x] The hire row shows the odds, never the result. "Pay top dollar" costs 2× for 50/40/10. Odds improve a little
  with rank (+2% Tough, +1% Heavy a rank). Seeded RNG, cash only, never ads or real money.
- [x] Every 5 Muscle form a squad led by the best grade (the player can pick the chief), named after the chief
  ("Rizzo's boys"): +25% strength for its men and +10% defense on the block it guards. Max squads: Associate 1,
  Made 2, Capo 4. Below 5 (losses, departures) the bonus stops until a hire refills it. A loyal chief shows as
  capo material.
- [x] Crew page: squad cards with portraits, grade badges, chief, post and total strength. The attack dialog's
  win odds use squad strength ("Your men hit ×1.18").
- [x] Men lost in fights can put hired Muscle out of the crew (5% per soldier lost; story characters never).
  Letting a Muscle go takes their men from the free pool (they used to stay).

### Fixed along the way
- A rival hit that took a block reported the attacker's survivors as your losses.
- Toasts: covering the top bar, tabs or sub-tabs weighs ten times more than covering content; they wait behind a
  dialog that leaves no clean spot.
- The ×2 progress line no longer grows the racket row (BUY stayed under the finger); BUY has its own short tip.

### Sim (`npm run sim`, 4 h, seed 1)
All five origins with the greedy and the casual bot (the `npm run sim` bots, run once per origin with a scratch
loop over origins; the script is not in the repo). Times are minutes of play.

| Bot | Origin | First bar | Made | Capo | Chapter end | Visits | Blocks at end | Crew at beat 12 | Most copies of one racket |
|---|---|---|---|---|---|---|---|---|---|
| greedy | kid | 7.8 | — (by design) | — | 188.6 | 96 | 29/40 | 4 Muscle, 7 Earners | 40 |
| greedy | heir | 4.3 | 28.1 | 82.9 | 188.6 | 98 | 29/40 | 7 Muscle, 7 Earners | 43 |
| greedy | exile | 5.9 | 28.1 | 82.6 | 188.6 | 101 | 28/40 | 5 Muscle, 8 Earners | 45 |
| greedy | veteran | 5.1 | 28.1 | 82.6 | 188.6 | 97 | 30/40 | 7 Muscle, 7 Earners | 44 |
| greedy | debtor | 9.9 | 28.1 | 82.8 | 188.6 | 107 | 28/40 | 6 Muscle, 7 Earners | 43 |
| casual | kid | 16.3 | — | — | 189.5 | 91 | 30/40 | 5 Muscle, 5 Earners | 44 |
| casual | heir | 13.0 | 23.6 | 83.7 | 189.2 | 92 | 28/40 | 7 Muscle, 6 Earners | 37 |
| casual | exile | 15.7 | 23.8 | 83.2 | 189.2 | 89 | 30/40 | 7 Muscle, 7 Earners | 44 |
| casual | veteran | 14.3 | 23.2 | 83.2 | 189.2 | 89 | 29/40 | 7 Muscle, 7 Earners | 43 |
| casual | debtor | 19.1 | 27.1 | 83.7 | 189.2 | 89 | 28/40 | 5 Muscle, 8 Earners | 40 |

- Greedy heir at beat 12: 7 Muscle and 7 Earners hired; racket copies protection 39, numbers 40, bar 43, social
  club 33, nightclub 20, laundromat 21, restaurant 15, union local 39; 7 soldiers; 29 blocks.
- Nobody owns everything in Chapter 1: no racket reaches 50 copies (the ×2 at 100 is a Chapter 2 goal), and no bot
  holds more than 30 of the 40 blocks.
- Sim step time: average about 0.03 ms, p99 about 0.1 ms, worst step 0.87–3.43 ms per run once warmed up. One
  5.57 ms step appeared only in the first, cold run of the process (JIT warm-up); every later run stayed under
  4 ms.

### Tests
- New unit tests: retention (F4 favor, tip-offs, Bookkeeper, break nudge, Calm mode, callbacks), prices
  (escalation per hire and per copy), hustle tiers, Earner picker against the economy, city zoom, families (no
  rival move, raid, war or betrayal in hidden time or offline), let go (preview matches the rolled odds over 3000
  seeds; the envelope lowers it; nothing lands while hidden), office (origin stages, repairs raise the stage, rank
  gates check it), office idles, squads (grade odds match the data, top dollar, the bonus at 5 and below 5, rank
  limits, squad strength in the attack odds, the same seed gives the same crew).
- New e2e: the tooltip audit (Desk, Operation, City, Families, a place, Crew, Let go, squads, every HQ page) and
  tooltips opening on hover, long-press and focus; City zoom (integer scales, rotation, reload, wheel, double-click,
  clamped drag); office idles (budget, the glance at the door, reduced motion, idle frames), at 1280×720, 390×844
  and 844×390 (plus 1150×631).
- Results: `npm test` 264 passed (28 files); `npm run validate` OK (111 cards, 0 warnings); lint and both typechecks
  clean; e2e 72 passed, 24 skipped (single-viewport tests), 0 failed across the four viewports; production build
  smoke test with no console errors; `check:size` OK (1.33 MB gzipped initial download, 14.24 MB total); CrazyGames
  zip 12.44 MB.

### Data changes
- New `data/retention.json` (A1–A7, F4 favor timing) and `data/office.json` (Hustle desk spots, office condition,
  idles).
- `economy.json`: `escalation` (hire growth, wage growth, soldiers, safehouses, bribes, activities);
  `extraUpgradeAt: [100]` on protection, numbers and bar; ten click upgrades (`know_the_beat` is now +$4 flat at
  $4,000, was +1% at $2,500, so the early tiers are all flat).
- `crew.json`: `letGo`; `muscle` (grades, odds, top dollar, heavy traits, squads, fight injuries); three heavy-only
  traits. `factions.json`: `rankGates[].officeStage` (1 for made, 3 for capo); the ceremony and capo cards check
  the stage. `city.json`: `view` (zoom levels, detail, life).

### SPEC conflicts (flagged, not yet written into docs/SPEC.md; waiting for your approval)
- §17 favor: was a random re-roll of the visitor; now a fixed "send them away" (F4).
- §5.9 offline: a free Bookkeeper keeps 75% for 12 h (base 50% / 8 h).
- §5: escalating prices for hires, wages, soldiers, safehouses, bribes and activities (new).
- §8.4: in Calm mode visitors wait as long as you like.
- §9 / §11: Muscle grades and squads change attack and defense strength; letting a Muscle go takes their men;
  fight losses can take Muscle; Let go replaces the plain "Fire" confirm; talkers raise raid pressure.
- §10 / §11: rival moves, wars, raids, betrayals and ex-crew consequences only advance in active play.
- §7: getting made needs office stage 1 and capo stage 3; some items and pets need stage 1–2; the heir starts with
  the family portrait.
- §5.1: `know_the_beat` changed from +1% to +$4 flat.
- §15: a single tap on the City map waits 280 ms (the double-tap window).
- Some sim code still writes en/es headlines inline (turf, crew) rather than from data.

## 0.3.3 — Retention P0 fixes: time away costs nothing, fair offers, calmer ads, no fast flashes (2026-12-13)

The P0 fixes from the retention research (F1–F5), as listed in the request, deployed on their own. The report
itself (`docs/RETENTION.md`) did not arrive with the request; A1–A7, the P2 numbers and the "Never" list tests
wait for it.

### Fixed
- [x] **F1: a visitor waits only while the game is visible.** A tab switch shorter than a minute ran up to 60 s of
  normal steps on return, waiting visitor included, so a visitor near 180 s could be ignored (Respect lost,
  `ignored_me` tag) while the player was away. Those catch-up steps are now marked hidden: income, meters and the
  calendar still move, but the waiting visitor's clock is held (`VisitState.heldMs`, shown in the patience bar
  too) and no new visitor arrives. The first frame back no longer counts up to 1 s of hidden time a second time.
  Longer absences were already offline progress with no visits. Being away also never costs anything now:
  offline earnings are never negative (wages above income earn $0 instead of taking cash), and suspicion never
  drifts up past the raid line while away (so no raid fires the moment the player returns). Falling suspicion
  still falls.
- [x] **F2: the Hot streak cash price is 5 minutes of income** (was 20; `economy.json → rewarded.hotStreak.
  cashIncomeMinutes`).
- [x] **F3: "Call in a favor" only on everyday visitors.** Hidden on story cards (`priority > 0`, as before), on
  follow-ups (visits from the follow-up queue are now marked `followUp`), on notes and on crisis pools. The game
  has no "crisis" card type, so crisis pools are a list in data: `war` (a war's aftermath) and `paranoid` (high
  anxiety), in `economy.json → rewarded.favor.hiddenOnPools`; notes in `hiddenOnKinds`. `npm run validate` checks
  both lists against the cards. The sim refuses the swap too, paid or by video.
- [x] **F4: no midgame ad when the player returns, or in a session's first 5 minutes.** Closing the "While you were
  away" report is no longer a natural break. A return from time away (any absence long enough for the report)
  starts a new session, and no midgame ad plays in a session's first 5 minutes (`midgameSessionGuardMinutes`, new;
  was 3 minutes from page load only). At least 3 minutes between two midgame ads, as before
  (`midgameGuardMinutes`). The rules live in one pure function, `src/platform/adguard.ts`.
- [x] **F5: nothing flashes faster than 3 Hz.** The City war effect fired a muzzle flash every 140 ms (about 7 a
  second); now every 350 ms. The office police lights after a raid swapped red/blue every 180 ms (2.8 Hz); now
  every 250 ms (2 Hz). Full-screen flashes closer than 400 ms apart (two raids in one step) are dropped. Neon
  flicker (2 Hz at most), the Desk badge pulse (1.25 Hz), the tutorial ring (0.8 Hz) and the looping map sprites
  (≤ 2.7 Hz) were already under the limit. All timings live in `src/ui/flashrate.ts`.

### Tests
- New `tests/unit/retention-p0.test.ts` (22 tests): hidden seconds never count toward onIgnore and no visitor
  arrives while hidden; an 8-hour gap keeps the visitor, their wait, Respect, NPC tags, businesses, boosts and
  the day, and pays cash; wages above income cost nothing offline; suspicion stops under the raid line offline
  and no raid fires on return; the Hot streak price is income × 300 s; the favor is hidden on story cards,
  follow-ups (a due follow-up is marked as one), every note and every war/paranoid card, and the sim refuses it
  there; the midgame guard (5 min per session, 3 min between ads, a return restarts the session, the away report
  is no natural break); every flash timing, the neon rule, the screen-flash throttle, every repeating CSS
  animation that changes light, and every looping map sprite stay at 3 Hz or less.
- Results: `npm test` 160 passed; `npm run validate` OK (111 cards); `npm run lint` and both typechecks clean;
  `npm run e2e` 61 passed and 11 skipped (single-viewport tests) across 4 viewports.

### Data changes
- `economy.json`: `rewarded.hotStreak.cashIncomeMinutes` 20 → 5 (F2); new `rewarded.favor.hiddenOnKinds`
  (`["note"]`) and `rewarded.favor.hiddenOnPools` (`["war", "paranoid"]`) (F3); new `midgameSessionGuardMinutes`
  5 (F4).

### SPEC
- §8.4: only visible play counts toward onIgnore. §15.4: 3 Hz flash limit. §17: where the favor shows.
- Three conflicts, flagged first and then approved for this release: §17 Hot streak cash alternative 20 → 5 min of
  income; §17 midgame placements: no ad on return from the "While you were away" screen, and none in a session's
  first 5 minutes; §5.9 offline: earnings are never negative and suspicion never rises past the raid line while
  away ("being away never costs the player anything").
- `docs/SUBMISSION.md` §7 and §10 updated to match the new midgame rules.

## 0.3.2 — Full Launch first visit: new players land in gameplay in zero clicks (2026-12-13)

Choice made for the most ad revenue: build for CrazyGames **Full Launch**. From docs.crazygames.com (December 2026):
Basic Launch, where every new game starts, has monetization disabled ("video ads, banners, in-game purchases"), so
a game earns nothing until CrazyGames invites it to Full Launch. The invitation goes by four Basic Launch metrics:
average playtime (10+ min), day-1 retention (10–15 %), conversion to gameplay (80 %+) and thumbnail click-through
(top 20 %). Full Launch also requires that "games should land new users in gameplay immediately", with at most
one click if that is not feasible. A first visit went through four screens (title, creator, origin picker, intro
panels) before any gameplay, so it failed the requirement and lost players before the first gameplay event. A
first visit now takes zero clicks.

### Changed
- [x] **A first visit (no save) skips the title, creator, origin picker and intro panels** and lands on the Desk
  with the tutorial, on every portal. Measured on the CrazyGames build with the real SDK (v3.8.2, local mode): SDK
  `init` 0.49 s after load, tutorial step 1 on screen at 0.64 s; the SDK log shows `loadingStart` → `getUser` →
  `loadingStop` → first save → `gameplayStart`, all within 15 ms of `init`.
- [x] The player starts as The Kid (`data/origins.json` → `quickStart`), the origin the tutorial is paced for
  ($0 start), with a random look from the start outfits.
- [x] **The name is the player's CrazyGames username** when an account is available and the player is logged in
  (`SDK.user.isUserAccountAvailable`, then `SDK.user.getUser()`, both checked against the SDK v3 user docs), passed
  through the same filter as typed names (letters only, 12 characters, block list). Guests, players without an
  account and slow answers (over 1.5 s) get a 1970s name from the crew name pools, such as "Ray DeLuca". Checked in
  local mode: default user → "User"; `?user_response=logged_out` and `?user_account_available=false` → period
  names. The game never asks guests to log in.
- [x] **Settings → You** (in-game only): change the name (Rename), with a hint that the look changes in HQ →
  Wardrobe and that another start is on the title under New game.
- [x] Returning players are unchanged: Continue straight into the game on CrazyGames, the title elsewhere. New game
  on the title still walks the creator, every origin and the intro.

### Tests
- e2e: "a brand-new browser profile lands in the game in zero clicks, with the tutorial" (no title, name field or
  story panel; Desk tab on; a name is set; origin `kid`; a reload shows Continue). New: "the name can change in
  Settings". The `newGame()` helper now opens `/` in a fresh context and uses the quick start. The audio spec
  checks that no music plays before the first gesture on the quick-started game.
- Unit: the `setName` action trims, and refuses blank, over-12 and unchanged names.
- Production check (CrazyGames build, `vite preview`, real SDK, 3 account cases): no console errors. An earlier run
  logged dozens of "CrazySDK is not initialized yet" errors; they came from the test's own spy, which read
  `SDK.game` before `init()` finished. Without it, there were none.
- Results: `npm test` 138 passed; `npm run validate` OK (111 cards); `npm run lint` and both typechecks clean;
  `npm run e2e` 61 passed and 11 skipped (tests that run in one viewport only) across
  desktop 1280 × 720, desktop-small 1150 × 631, portrait 390 × 844 and phone landscape 844 × 390.

### Data changes
- `data/origins.json`: new `quickStart: "kid"` (validated as an origin id) and `quickStartNote`. No balance
  numbers changed.
- Strings (en + es): new `settings.you`, `settings.rename`, `settings.renamed`, `settings.you_hint`.
- Sim: new action `setName` (1–12 characters after trimming).

### Docs
- SPEC §13 (item 0, first visit) and §23 (zero clicks). SUBMISSION §1 (built for Full Launch), §8 item 3 (done)
  and new §10, "Getting from Basic Launch to Full Launch".

### Known
- **QA risk:** the ad requirements say a rewarded request button "should not appear on an active gameplay screen",
  and the Hot streak offer sits on the Desk. If Full Launch QA objects, move the offer off the Desk (into the "while
  you were away" report and HQ). Not changed now: no ads show in Basic Launch, and the offer is one of the main
  rewarded placements.

## 0.3.1 — Playtest fixes: every click counts, one toast stack, visitor stays in view (2026-12-13)

Fixes from the playtest of build `index-BoUItUdI.js` (1150 × 687 desktop and 390 × 844 portrait, fresh save and an
old save). Audio, settings, credits, the tutorial and the strips already worked with no console errors.

### Fixed
- [x] **Fast BUY clicks were dropped (3 quick clicks bought 1).** Cause: a CSS class name clash. A bought row got
  the class `flash`, and `.flash` was also the full-screen hit flash (`position: fixed; inset: 0;
  pointer-events: none`, fading to opacity 0). For 0.6 s after every buy, the whole row became an invisible,
  click-through layer, so the next clicks fell through to whatever lay under the BUY button. The row now uses
  `.bought` and the overlay `.screen-flash`. No debounce anywhere: 3 instant clicks buy 3, 10 clicks 50 ms apart
  buy 10. Also fixed: in portrait the cash line wrapped at the first income and pushed BUY down 18 px between two
  clicks; the line now stacks in portrait so the panel keeps its height.
- [x] **Toasts covered the Goal chip, the OFFICE toggle, the HQ sub-tabs, the Crew header and the desk.** All toasts
  and the Hot streak offer now live in one stack (`src/ui/toasts.tsx`), at most 2 toasts at a time (the newest
  pushes the oldest out), each gone after 4 s. The stack measures the screen and takes the first spot that covers
  nothing it must keep clear: on the Desk, the office wall under the toggle and the chip (never the desk, where the
  hustle clicks land); else under the top bar on the right; else above the tab bar. It keeps clear of the top bar,
  tab bar, Goal chip, toggle, cash panel, racket header, store bars and BUY buttons, sub-tabs, visit box, tutorial
  box, dialogs and every section header. If nothing fits, only the newest toast shows. The offer is now one
  compact row (title, Watch, price, ✕).
- [x] **The visit box covered the visitor's face in landscape (only Lou's hair showed).** The box is capped so its
  top stays under the seated visitor's shoulders (the seat and shoulder rows now live in `src/scenes/officeArt.ts`,
  shared with the Office scene). On a wide office the box opens in two columns (who and what on the left, the
  answers on the right) so it stays low. When a card still cannot fit under the shoulders (small windows such as
  907 × 510), the visit opens in the right column instead, as it does in short landscape, rather than hide answers
  behind a scroll bar. A new visitor or a resize tries the office again. Portrait is unchanged.
- [x] **The income chip covered the first storefront.** The chip ($0.1/s each, the upgrade badge and ×N, closed
  counts) moved out of the street to a line under the racket's name in the store bar. The store bar keeps its
  52 px height and the street is clear from its first pixel.
- [x] **Tutorial step 3 moved on ~1 s after buying, and the step-4 box covered the new street.** Step 3 now waits
  1.5 s after the pop-in (150 ms + 1500 ms) before the screen dims. The Money box goes beside the cash panel (over
  the office in landscape, above the panel in portrait), never over the racket list.
- [x] **Two different "next" messages.** The "Next: earn your first $100" toast came from the story beat while the
  Goal chip showed the short goal. Both now come from one function, `chipGoal()` in `src/ui/goals.tsx`: the toast
  says "Goal done: {goal}. Next: {next}" with exactly what the chip shows next. The separate beat toast is gone.
- [x] **"Need $26" covered the ×1/×10/MAX buttons.** Tooltips open below their element now, and above only when
  they would run off the bottom of the screen.
- [x] **Crew: Bookkeeper and Lawyer only said LOCKED.** A locked role's button says what opens it ("Get made"), and a
  line under the role gives the full reason ("Rise to Soldier first"), also on hover and tap.
- [x] **HQ cards looked cut off mid-sentence.** The text was all there, but the office picture filled the top of the
  page and the page edge cut every card after its first line. In landscape the office now sits on the left and the
  item cards beside it, so a full row of cards is on screen (checked at 1150 × 687, 1150 × 631, 1280 × 720,
  1366 × 768 and 1920 × 1080). Portrait is unchanged; short landscape (844 × 390) still scrolls, since a card is
  taller than the page there.
- [x] **Polish.** Origin cards show a crop of their intro scene (`scene_origin_*`, integer scale). An empty street
  shows a faint ghost of its first copy and "Buy your first". In portrait the Goal chip moved to the top-left corner
  of the scene, off the desk.

### Tests
- New e2e spec `tests/e2e/layout.spec.ts`, in all four viewports: every fast BUY click counts (3 instant clicks → 3,
  10 clicks 50 ms apart → 13 in all) and the button does not move; the toast stack, with up to 3 toasts pushed,
  holds at most 2 and covers none of the keep-clear elements, section headers or the desk (Desk with a visit, Desk
  after a purchase, Crew, HQ), and is empty again after ~4 s; the "Need $X" bubble opens below BUY, clear of the
  ×1/×10/MAX bar.
- The tutorial e2e now checks that step 3 is still up 1.3 s after the first storefront shows, and that the step-4
  box covers neither the cash panel nor the protection row.
- The e2e hustle helper clicks a point of the office where the canvas is on top (it had clicked the Goal chip
  after the chip moved to the top-left in portrait).
- Results: `npm test` 138 passed; `npm run validate` OK (111 cards); `npm run lint` and both typechecks clean;
  `npm run e2e` 57 passed and 11 skipped (tests that run in one viewport only) across desktop 1280 × 720,
  desktop-small 1150 × 631, portrait 390 × 844 and phone landscape 844 × 390, no console errors.

### Data changes
- No balance numbers changed. Toasts: at most 2 on screen, 4000 ms each (was: up to 3, 3500 ms, and 5000 ms for
  "the city is open" and "block attacked").
- Strings (en + es): new `goals.done_next` and `biz.buy_first`; removed `toast.beat` (the beat's "Next:" toast).

### Known
- A white band over the top of the office canvas shows in some headless Chromium screenshots. The last release
  (0.3.0) shows the same band in the same headless runs, so it is a capture artifact of headless WebGL, not a
  change in this build. The playtest in a real browser did not show it.

## 0.3.0 — Release readiness for CrazyGames: SDK v3 pass, music, mute, credits, budgets (2026-12-12)

The release readiness check for ROADMAP M11–M14 (SPEC §22–23). Status with proof, what was fixed, and what still
blocks release (also in `docs/SUBMISSION.md` §8). Every SDK call was checked against docs.crazygames.com first.

### M11 — Chapter 1 story
- [x] A full run reaches beat 12 in 3–4 hours (sim): beat 12 at 188.3 min, chapter end 188.5 min (heir, Ferro, seed
  7). **Fixed:** the sim bot ignored `--faction` and always joined the Ferros; it now joins the family asked for.
- [x] Every origin and both families have a path: new unit test runs all 5 origins × 2 families for 4 hours; all
  10 reach beat 12 and the chapter end, joined to the right family (`tests/unit/reducer.test.ts`).
- [x] `npm run validate` passes with 111 cards (110 portal12), 58 of them `draft: true`.
- [ ] One manual run to beat 12: yours.
- [ ] Origin variants exist for beat 1 only. Beats 2–3 variants are new story: pitched, not written, waiting for
  approval. **New:** `npm run drafts` writes `docs/DRAFT_CARDS.md`, the 58 draft cards (speaker, text, options) with
  approve / edit / cut boxes; the 10 beat cards are starred.

### M12 — CrazyGames SDK v3
- [x] Verified with the real SDK v3.8.2 (localhost mode), every call spied in Playwright: init → loadingStart →
  loadingStop → gameplayStart; gameplayStop/Start around every pause; rewarded ad blocks input and pauses, reward
  only on `adFinished`; `?muteAudio=true` mutes; SDK script blocked → the game plays with 0 video buttons; no
  console errors.
- **Fixed (found with the real SDK):** `gameplayStart` calls under 1 s apart were throttled with a console error →
  gameplay events are now sent at most once a second and only when the state changes. Continue did not skip the
  title in the SDK's localhost mode → `local` behaves like `crazygames`. `gameplayStart` could fire before
  `loadingStop` → loading now ends first.
- Saves go through `SDK.data` via `safeKV` (`src/platform/storage.ts`): reads fall back to localStorage;
  `dataModuleDisabled` falls back, `dataLimitExcedeed` is raised. Save size at chapter end: 18.7 KB (limit 1 MB).
- Tab switches no longer send gameplayStop/Start (the docs say not to). The SDK `<script>` is no longer `async`
  (the docs want it loaded before the game). Init waits up to 15 s (it preloads the player's data).
- Ads: input is blocked from the request (not just while playing), with a "Loading video…" note; audio mutes only
  once the ad starts; `hasAdblock()`, `adsDisabled` and `adblock` hide every video button for the session.
- New: `reportGameCompletedPercentage` (beats done ÷ beats; 100 only at chapter end), `setGameContext` (chapter,
  beat, day, rank, origin, family), first-visit language from `SDK.user.systemInfo.locale`.
- [ ] CrazyGames QA tool run: yours, on the uploaded zip.
- [ ] Full Launch's "new players in gameplay within one click" needs a decision (title → creator → intro today).

### M13 — Audio and juice
- [x] Music: `python3 tools/fetch_music.py` downloaded the 7 launch tracks (Kevin MacLeod, CC BY 4.0, 64 kbps mono,
  11.8 MB). The GitHub build loaded no audio before; it streams music now, only after the first tap and only the
  track a moment needs.
- [x] New music player (`src/audio/music.ts`): the `moments` table picks the track, `fallbacks` stand in for tracks
  not shipped, crossfades of `crossfadeMs`. Each track plays through WebAudio, so fades and mute also work on iOS.
  The generative score stays as the fallback when no files ship. `src/ui/moments.ts` picks the moment: chapter end,
  rank-up, raid, war, silence, Shepherd notes, rival and story visits, city and the Starlight Room, suspicion ≥ 50,
  hot streak, office at night, office.
- [x] Mute: Settings → Sound On/Off and the **M** key, saved in prefs. The platform's mute wins and Settings says so.
- [x] Credits screen (Settings → Credits): game, art, every shipped track with title, author, source and licence,
  sound effects, fonts, code. `docs/CREDITS.md` rewritten to match; `npm run validate` fails if a launch track is
  not credited there.
- [x] SFX for every main action, synthesized in-game (original): new hooks for a locked button (error), hot streak
  (coin) and crew trouble (thud). Kenney's CC0 pack could not be downloaded here (kenney.nl refused it); files
  dropped into `assets/audio/sfx/` replace the synth sound with the same key.
- Split `src/audio.ts` into `src/audio/` (core, sfx, music). AudioContext is revived on every tap (iOS).

### M14 — Polish, performance, release
- [x] Spanish pass: all 520 UI strings and 876 content texts have Spanish; the 10 identical ones are the same word
  in both languages (Capo, Color, proper names, units).
- [x] Budgets (SPEC §22): initial download 1.27 MB gz by `check:size` (661 KB actually fetched before the title,
  959 KB before the Desk), total 14.08 MB / 169 files, ≈ 1 s of CPU to the title at 4× CPU slowdown, 52–60 fps
  there, sim step avg 0.019 ms / p99 0.059 ms (new in the sim report).
- [x] No console errors (every e2e test checks; also the production builds at 4× CPU slowdown).
- [x] Tutorial on a fresh save and rotating mid-visit: e2e, fresh browser contexts, never a real save.
- **Fixed:** at CrazyGames iframe sizes 907–1150 px wide the top bar's meters were squeezed unreadable. The title
  wordmark now hides below 1200 px and narrow landscape uses the stretchy meter grid. Measured at 800 × 450 to
  1920 × 1080 in en and es: no clipped meters.
- [x] Covers: the "PORT HAVEN · 1972" tagline was removed (CrazyGames allows no text but the title) by re-running
  `tools/art/title.py` (its font path can be set with `AFOO_TITLE_FONT`). Only the tagline area changed.
- [x] Zips: `a-friend-of-ours-crazygames.zip` and `a-friend-of-ours-itch.zip` (169 files, 12.4 MB each).
  `docs/SUBMISSION.md`: description, controls, orientations, covers, video shot list, SDK checks, blockers.
- [ ] Real phone in both orientations (mid-visit, mid-war, during an ad) and the QA tool's mobile view: yours.

### Tests
- New unit tests: all 10 origin × family paths; `storyProgress`, `safeKV` fallbacks and `defaultLang` locales
  (`platform.test.ts`); music moments and fallbacks (`audio.test.ts`). 138 passed (16 files).
- New e2e tests: music streams only after a gesture, M mutes and saves, credits list the tracks (`audio.spec.ts`);
  the rewarded video blocks input, pauses the clock and rewards only on finish (`ads.spec.ts`).

### Data changes
- `data/audio.json`: new `fallbacks` (office_alt → office, heat → war, shepherd → sitdown, streak → office, rankup
  → title), `crossfadeMs: 1200`, `nightFromDayFraction: 0.75`. No balance numbers changed.
- Strings (en + es): `ad.loading`, `settings.sound`, `settings.sound_key`, `settings.sound_platform`, the credits
  headings and lines (`credits.*_head`, `credits.art`, `credits.sfx`, `credits.code`, `credits.cc_by`,
  `credits.music_none`); `credits.game` and `credits.fonts` reworded.
- Settings gain an optional `muted`. Old saves load unchanged.

### Checks
- `npm test` 138 passed. `npm run validate` OK, 0 warnings. `npm run lint` clean. Both `tsc` projects clean.
- `npm run e2e`: 45 passed, 11 skipped (56 tests in 4 projects; the skipped ones run in one viewport only).
- `npm run build:crazygames` + `check:size` OK. `npm run sim -- --hours 4`: beat 12 at 188.3 min, 102 visits, 58
  wars, 48 raids, save 18.7 KB.
- `npm run build:play`: `play/` refreshed, now with music.

## 0.2.1 — One income number, visits off the Operation view, ×2 streets at any zoom (2026-12-12)

Fixes from the live check of build `index-CtZsyeTn.js` (M2 Desk, M7 tutorial). SPEC §5 and §15 and `docs/STRIPS.md`
are updated to match.

### Fixed
- [x] **One income number.** The cash panel showed what you keep after wages ($2.7) and the Operation header the
  gross ($3.4), from two different calculations. Both now read one selector, `incomeSummary()` in
  `src/sim/economy.ts`: income = Σ (racket gross − crew skim) per second, costs = (wages + upkeep per day) ÷ day
  length, kept = income − costs. The street chips use the same per-racket term (`rowIncome()`).
- [x] **Cash panel labels.** Big "+$3.4/s" (income), and a smaller line "wages −$0.7/s" under it, red when wages
  are more than the income. Tooltips: what you keep after wages, and "Crew wages $X/day + upkeep $Y/day".
- [x] **"/s" everywhere.** Every rate goes through one formatter, `perSec()` (`fmt.per_sec` in en + es): the cash
  panel, the Operation header ("+$3.4/s from 10 rackets"), the chip on every street ("$0.7/s") and the "each" rate
  of rackets not owned yet.
- [x] **Visits never cover the strips.** Visits open only over the Office. If the player is on OPERATION when a
  visit starts or is pending, the scene switches back to OFFICE. The OPERATION button stays disabled with the
  reason "Answer the visitor first" until the visit is answered (a visit held back by the tutorial does not count).
  Found while checking this: the "Hot streak" offer toast covered the strips and the toggle in portrait; offers now
  show only on the Office view too.
- [x] **Streets too small (≈ 45 px at 1150 × 631).** Cause: the browser was zoomed to 90 % (devicePixelRatio 0.9),
  and the old rule `floor(80 × dpr ÷ 40)` dropped to ×1 (44 CSS px). The street row is now sized for ×2 (80 device
  px) on desktop and phones at any zoom: scale = the largest integer where 40 × scale fits 80 CSS px × dpr, never
  below ×2. Only the short landscape layout (height < 500) uses ×1 (60 px target). Measured at 1150 × 631: dpr 0.9 →
  ×2, 1 → ×2, 1.25 → ×2, 2 → ×4.
- [x] **Tutorial on a new game, verified.** In a brand-new Playwright browser context (empty localStorage, no
  Continue button) and with New game over an existing save, step 1 of the tutorial shows. Tested at dpr 0.9, 1,
  1.25 and 2. No test used a real save.

### Tests
- New unit tests (`tests/unit/income.test.ts`): `incomeSummary` (income = Σ `rowIncome`, kept = the economy's net,
  copy count) and the strip scale rule (dpr 0.75 / 0.9 / 1 / 1.25 → ×2, 2 → ×4, 3 → ×6; short ×1 / ×3).
- New e2e tests: one income in the cash panel, the Operation header and the chips, all with "/s"; a visit sends the
  player back to the Office and disables OPERATION until it is answered; streets stay ×2 with the browser zoomed to
  90 %; the tutorial starts in a fresh browser profile and after New game over a save. The rotation test now also
  passes through 1150 × 631, and the strip scale check is "×2 or more, ×1 only in the short layout".
- Playwright projects: desktop 1280 × 720, **desktop-small 1150 × 631 (new)**, portrait 390 × 844, phone landscape
  844 × 390.

### Data changes
- None. No balance numbers changed. Strings (en + es): new `fmt.per_sec`, `cash.income_tip`, `cash.wages_tip`,
  `scene.visit_first` and `op.income_one` ("from 1 racket", not "1 rackets"); `cash.wages` and `tut.money.text`
  reworded.

### Checks
- `npm test`: 125 passed (14 files). `npm run validate`: OK, 0 warnings. `npm run lint`: clean. Both `tsc` projects
  clean.
- `npm run e2e`: 40 passed, 8 skipped (48 tests in 4 projects: 1280 × 720, 1150 × 631, 390 × 844, 844 × 390; the
  skipped ones are the zoom test outside the desktop projects and other viewport-only tests). No console errors.
- `npm run build:crazygames` + `npm run check:size`: OK, 1.27 MB initial download (gz), 2.79 MB total.
- `npm run build:play`: `play/` refreshed. Smoke test of the built `play/` in fresh browser contexts at 1150 × 631
  (dpr 0.9), 1280 × 720, 390 × 844 and 844 × 390 (dpr 2): tutorial step 1, every rate with "/s", streets ×2 / ×2 /
  ×4 / ×3 (80, 80, 80 and 60 CSS px), no console errors.
- `npm run sim -- --hours 4`: unchanged (no balance numbers changed).

## 0.2.0 — Racket strips, UI pass and a real tutorial (2026-12-11)

Two requests in one pass: the racket strips art drop (`docs/STRIPS.md`, art pass 4) and the UI pass with a spotlight
tutorial. Touches milestones M2 (Desk), M7 (new game flow) and M10 (HQ); SPEC §12, §13, §15 and §16 are updated.

### Racket strips (M2, `docs/STRIPS.md`)
- Art installed: `assets/art/strips/sheet.png` + `sheet.atlas.json` (manifest key `strips_sheet`, rebuilt with
  `tools/build_manifest.py`), `tools/art/strips.py`, `docs/STRIPS.md`, `docs/layout_strips.png` and the patched
  `tools/art/layouts.py`. The shipped sheet is byte-identical to a fresh `strips.py` run.
- The racket list is now a **store bar + street** per racket: icon, name, the owned count big in gold, the ×2
  upgrade and BUY with the next cost; under it a canvas street with one sprite per owned copy, placed by the hash
  rule (FNV-1a + mix32, Python-style round-half-even so it matches `strip_image()` pixel for pixel), drawn at an
  integer scale in device pixels (×2 on desktop and phones, ×1 in the short layout), a ×N chip when the street is
  full and a sky chip with the milestone badge and +$/s. Locked rackets are a dimmed bar with the reason
  ("Locked · Get made"). If the sheet is missing the old biz-icon rows come back.
- **OFFICE | OPERATION** toggle in the scene area: every owned strip stacked full width under a header with the
  total income. Space hustles only on the Office view.
- **Juice:** a new copy drops in with a 150 ms bounce and a sparkle (×10 buys pop 30 ms apart, at most 10); people
  (numbers runners, dock workers, bikers) bob 1 px out of phase; neon on bar / nightclub / casino flickers rarely;
  closed copies are dimmed and a raided racket gets a CLOSED board over its newest sprite. `reducedMotion` turns all
  of it off. Strips only redraw when their count, width or scale changes, or while something on them moves and the
  row is on screen.

### UI pass (M2, M10)
- **Top bar:** two labelled groups, YOU (Fear, Respect, Greed, Anxiety) and HEAT (Cops, Vice, D.A., Feds); each
  meter shows its icon, bar and number, and a tooltip on hover or long-press says what it does and what moves it.
  A "?" button opens How to Play.
- **Type scale and grid:** Press Start 2P only at 8 / 12 / 16 / 24 px, VT323 only at 18 px or more, spacing snapped
  to an 8 px grid (CSS variables in `pixel.css`); the 4 px borders and bevels stay. Visit answers are body text now.
- **Disabled buttons say why** ("Need $370", "Get made", "Later in the story") as a tooltip, and when tapped.
- **Cash panel:** the big number with "+$/s · Wages $180/day" on one line.
- **Offers** (Hot streak) are a toast in the scene area that slides in, never moves the racket list, hides while a
  visit is open and can be dismissed for 5 minutes of play. Event toasts and goal toasts never stack over the
  tutorial box; one goal toast per update.
- **HQ cards:** Lifestyle (activities and luxury), Pets and Office items are cards with the 32 × 32 icon, name,
  price and the effect in plain words ("Respect +2 in visits · Upkeep $60/day"); owned cards get a gold border and
  OWNED, locked ones say why.
- **Generated crew faces:** recruits without a drawn portrait get one built from the portrait parts atlas, seeded
  from their name; the same face in the Crew list, the detail sheet and visits.
- **Hints:** never two at once, never during the tutorial, never over the visitor, the dialogue or their target
  (no free spot = no hint), and each retires after its action or 15 s on screen. The "The City is open" hint no
  longer sticks: it goes once the City tab is opened or a block is taken.

### Spotlight tutorial, Goals and How to Play (M7)
- Seven steps right after the intro: the goal, hustle, buy the first route (watch it appear on the street), money,
  heat, visitors, the tabs. The screen dims around a gold ring on the real element; the text box sits beside it with
  Next and Skip. Steps move on when the player acts (5 hustles and enough cash; the purchase; answering the visit)
  or presses Next. The first visitor waits until the Visitors step. Progress is saved in the game state, kept
  across rotation and reloads; Skip ends it for good (saved at once); Settings → Replay tutorial.
- **Goals chip** on the Desk (top-left of the scene; on the desk edge in portrait) with the next short goal and
  progress; tap for the panel: story goal, next rank with progress ("Respect 40/120 · $2,000/$5,000 earned"), and
  three short goals. The first takes seconds (hustle 10 times).
- **How to Play:** Goal, Money, Rackets, Heat, Visits, Crew, City, HQ and a glossary (made man, capo, front, the
  Feds, turf, tribute). All new text is in en + es.

### Data changes (numbers live in `data/`; reasons)
- `chapters.json → goals` (new, 19 goals, `goalsNote`): the short-goal ladder for the Goals panel, from "Hustle 10
  times" to "Be a capo". Validated by `npm run validate` (unique ids, `own` goals name a real racket).
- `crew.json → namePools.women` (new: Mae, Rosa, Connie, Lucia, `womenNote`): which generated first names get a
  woman's face.
- `data/strings/en.json` / `es.json`: 384 → 501 keys each (racket list, top bar tips, tutorial, goals, How to
  Play, glossary, HQ effect words). `cash.wages` now reads "Wages {amount}/day".
- No balance numbers changed. The tutorial and the Cops tip quote the raid threshold from `agencies.json` (75)
  rather than the "100" in the request, because 75 is when raids actually happen.
- Save format: optional `tutorial: { step, done }` on the game state; old saves load without it (no tutorial).

### Checks
- `npm test`: 122 unit tests in 13 files (new: strip placement against the Python reference, stability and no
  reshuffle, the ×N chip room, every racket has frames of the right size; goals progress; the tutorial action and
  its save round-trip).
- `npm run validate`: 111 cards, 0 warnings. `npm run lint`: clean.
- `npm run e2e`: 17 passed, 4 skipped (the rotation cases run once, from portrait). New: buying adds a sprite and the
  store bar count matches in all three viewports; rotating portrait → landscape → short → portrait keeps the count
  and an integer scale; a new game shows tutorial step 1, each action moves it on, Skip ends it, a reload does not
  bring it back; How to Play opens at 1280 × 720, 390 × 844 and 844 × 390; Settings replays the tutorial.
- `npm run build:crazygames` / `build:mature` / `build:play` build. `npm run check:size`: initial download 1.27 MB
  gzipped (target ≤ 5 MB), whole build 2.79 MB (target ≤ 25 MB). The itch build in `play/` was played in Chromium at
  1280 × 720 and 390 × 844 (tutorial, hustle, buy, strip at ×2): no console errors, no outside requests.

### Acceptance status
The new M2, M7 and M10 items are checked in `docs/ROADMAP.md`. Still by hand: a real-phone pass of the tutorial in
both orientations, and a Spanish read-through of the new text.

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
