# CrazyGames submission: A Friend of Ours, Chapter 1 (v0.4.3)

Everything the CrazyGames developer portal asks for, plus what was checked and what still blocks release.
Requirements as read on docs.crazygames.com (SDK v3 intro, game, video ads, data, user, requirements, covers,
preview videos, Basic Launch metrics) in December 2026.

## 0. Step by step in the developer portal

1. **Build both zips:** `npm run release:crazygames`. It type-checks, builds, size-checks and zips twice:
   - `a-friend-of-ours-basic-launch.zip`: SDK on (saves, gameplay events, locale, mute), **ads compiled out**.
   - `a-friend-of-ours-full-launch.zip`: the same game with SDK video ads.
2. **Basic Launch (now):** upload `a-friend-of-ours-basic-launch.zip`. Basic Launch disables ads, and the SDK only
   reports that when a request fails, so the Full Launch build would show video buttons that do nothing until
   tapped. The Basic build never shows one.
3. Fill in the form from §1–§4: HTML5, **both orientations**, **Progress Save on**, PEGI 12, English and Spanish,
   the description and controls.
4. Upload the three covers from `docs/store/` (§5) and the two preview videos:
   `preview_landscape_1920x1080.mp4` and `preview_portrait_1080x1620.mp4` (§6).
5. **Run the CrazyGames QA tool** on the uploaded build, desktop and its mobile view; check that the SDK calls it
   lists match §7.
6. **Play it on a real phone** from the portal's preview link, in both orientations (rotate mid-visit).
7. Submit. Basic Launch runs 7–21 days (500 plays); watch the four metrics in §10.
8. **When invited to Full Launch:** upload `a-friend-of-ours-full-launch.zip` as the new version, run the QA tool
   again (rewarded ads: Hot streak on the desk, favor in a visit, Double it on the away screen), then submit.

## 1. Upload

| Field | Value |
|---|---|
| File | Basic Launch: `a-friend-of-ours-basic-launch.zip`; Full Launch: `a-friend-of-ours-full-launch.zip`. Both made by `npm run release:crazygames` (§0); `index.html` at the root, relative paths only, SDK v3 `<script>` in `<head>` before the game. Sizes in §9. |
| Engine | HTML5 (Phaser 4 + Preact, Vite build) |
| Orientation | **Both** (landscape and portrait). The game never locks orientation. |
| Progress Save | **On.** Saves go through `SDK.data`; if the toggle is off the SDK throws `dataModuleDisabled` and the game falls back to localStorage without breaking. |
| Launch type | Built for **Full Launch**. Every new game starts in Basic Launch (7–21 days, at least 500 plays, ads off, no revenue) and is invited to Full Launch, the only stage with ads and revenue share, if its metrics meet the benchmarks (§10). New players land in gameplay with zero clicks (Full Launch rule), which also feeds Basic Launch's conversion score. |
| Age rating | PEGI 12 (see §4) |
| Languages | English, Spanish (Latin American). The game follows `SDK.user.systemInfo.locale` on a first visit. |

## 2. Description

**Short (≤ 160 characters)**
Run a 1970s crime family from a back-room office: hustle, buy rackets that earn while you're away, keep the law off
your back and choose who to trust.

**Long**
Port Haven, 1972. You start with a desk, a phone and one friend who vouches for you. Tap the office to hustle your
first dollars, buy rackets that keep earning while you're away, and climb from associate to capo in a city run by
rival families.

People walk through your door every day: a driver with an envelope, a shopkeeper who can't pay, a detective who
wants a favor. Every choice changes your respect, your greed and your nerves, and the people around you remember what
you did.

- Idle empire: protection routes, laundromats, a social club, a nightclub and more, each with its own street.
- Story visits: 110 story cards across 12 Chapter 1 beats, with five origins and two families to join.
- Heat: four agencies watch you. Bribe, lie low, or take the raid.
- Turf: take city blocks in wars your crew remembers.
- Hi-bit pixel art and a 70s crime-funk soundtrack.
- Plays in landscape and portrait; saves in the cloud.

**Spanish (optional translation)**
Port Haven, 1972. Empiezas con un escritorio, un teléfono y un amigo que responde por ti. Toca la oficina para
ganar tus primeros dólares, compra negocios que siguen ganando mientras no estás y sube de asociado a capo en una
ciudad repartida entre familias rivales. Cada visita es una decisión, y la gente recuerda lo que hiciste.

## 3. Controls

| Action | Mouse / touch | Keyboard |
|---|---|---|
| Hustle | Click or tap the office | Space (on the Office view) |
| Buy a racket | Tap its Buy button (×1 / ×10 / MAX) | Tab to it, Enter |
| Answer a visitor | Tap an option | 1–4 |
| Sound on/off | Settings → Sound | M |
| Close a panel | ✕ button | Esc (optional: on CrazyGames Esc also exits fullscreen, so every panel has a ✕) |
| Move between buttons | — | Tab / Shift+Tab |

No custom fullscreen button. No Ctrl/Cmd+W or other restricted shortcuts.

## 4. Content (PEGI 12)

Violence is implied and off-screen (no blood, no bodies). The illegal racket is counterfeiting; no drug content.
No playable gambling. No drinking or smoking as player actions; bars and clubs exist as places. Mild language only.
All people, families, places and logos are fictional. Real agency names (FBI, Treasury) appear in text only, never
their seals.

## 5. Covers (`docs/store/`)

| File | Size | Check |
|---|---|---|
| `cover_landscape_1920x1080.png` | 1920 × 1080 (16:9) | OK |
| `cover_portrait_800x1200.png` | 800 × 1200 (2:3) | OK |
| `cover_square_800x800.png` | 800 × 800 (1:1) | OK |

Rules checked: no borders; no text except the title (the "PORT HAVEN · 1972" tagline was removed this release, by
re-running `tools/art/title.py`); no icons, logos or buttons; sharp pixel art drawn at integer scale (not upscaled
blur). The only other lettering is the "HOTEL" neon in the skyline art.

## 6. Preview videos (`docs/store/`)

| File | Size | Length |
|---|---|---|
| `preview_landscape_1920x1080.mp4` | 1920 × 1080 (16:9), H.264, 30 fps, no sound, 3.2 MB | 18.7 s |
| `preview_portrait_1080x1620.mp4` | 1080 × 1620 (2:3), H.264, 30 fps, no sound, 2.4 MB (re-recorded for 0.4.2: the office fills the width) | 18.7 s |

Recorded from the real game at real speed (no fast-forward) by `tools/video/record.cjs` (how to remake them in
`tools/video/README.md`). The first frame is the static cover (1.5 s); no black or logo intro, no black bars, no
cursor, no tooltips, no ad buttons, no "Play now" or promotional text.

| # | Time | Shot |
|---|---|---|
| 1 | 0.0–1.5 s | The cover as a still frame |
| 2 | 1.5–4.8 s | The first minutes: taps on the desk, "+$" pops, the first two Protection routes bought, the street fills |
| 3 | 4.8–8.8 s | An hour and a half in: the Operation at ×10, three rackets bought, income climbing |
| 4 | 8.8–13.2 s | A visit: Velvet in a white suit sits down, an answer is picked |
| 5 | 13.2–18.7 s | The City: a fight for a Bellini block, the block taken, back to the map |

## 7. SDK integration, as verified

Tested with the real SDK v3.8.2 in its localhost mode (`?useLocalSdk=true`), driven by Playwright with a spy on
every SDK call. CrazyGames' own QA tool has not been run yet (§8).

| Requirement | How it's met | Seen in testing |
|---|---|---|
| `SDK.init()` before anything else | `initPlatform()` awaits it (15 s cap, then the game runs without the SDK) | init → `local` |
| Loading events | `loadingStart` at boot, `loadingStop` before the first frame | in order, once each |
| Gameplay events | `gameplayStart`/`gameplayStop` on every pause (menus, modals, story, ads), not on tab switches; at most one per second, only on change | no "throttled" console errors |
| Returning players skip the title | Continue loads the save directly on CrazyGames | lands on the Desk |
| Saves through the data module | `storage()` wraps `SDK.data` (falls back to localStorage on `dataModuleDisabled`; throws on `dataLimitExcedeed`) | 24 saves in a session; save is 18.7 KB at chapter end (limit 1 MB) |
| Mute setting | `settings.muteAudio` + listener; wins over the in-game Sound setting; Settings says so | `?muteAudio=true` mutes and shows the note |
| Rewarded ads | Video icon, cash price always next to it; input blocked and clock paused from the request; muted only once the ad starts; reward only on `adFinished` | hot streak granted after the ad; nothing on error |
| Midgame ads | Only at natural breaks (SPEC §17), never from menu buttons, never on return from time away, none in a session's first 5 minutes; CrazyGames enforces the 3-minute spacing, we add our own guard | — |
| Ad blocker / ads disabled | `hasAdblock()` and `adsDisabled`/`adblock` errors hide every video button; cash alternatives stay | SDK script blocked: game plays, 0 video buttons |
| Progress | `reportGameCompletedPercentage` (beats done ÷ beats, 100 only at chapter end) and `setGameContext` | 0 → 8 % at beat 2 |
| Language | `SDK.user.systemInfo.locale` picks es for any Spanish locale, else en | unit-tested |
| `happytime` | Rank-ups and chapter end only | — |

## 8. Still blocking release

**v0.4.3 (story review):** the 58 reviewed drafts are approved, with your 10 edits; the 4 Let go follow-ups are in
the game (a new detective speaker with a face built from the parts atlas, and the ex-member's own return visit);
10 new origin variants for beats 2 and 3 are written as drafts for review (item 2). Saves from 0.4.2 load: the
renamed lookout card keeps its history (save version 2).

**v0.4.2:** the office fills the stage at the common iframe sizes (×1.65–×1.93 where ×1 covered only 26–35%
of it) and heat never rises while away. Both zips rebuilt and played again with the real SDK in local mode at
1216 × 684, including a return 2 hours later: no console errors, Basic zip with zero video buttons, Full zip
with a rewarded ad.

**v0.4.1 (launch pass):** two zips, one per launch (§0); mature-only content and its icons stripped from the
bundle; safe areas from the SDK; crisis lines with nothing to take; seen hints stay seen; preview videos (§6).
Both zips were played through the UI with the real SDK in local mode, including a return 2 hours later: no
console errors, Basic zip with zero video buttons, Full zip with a rewarded ad paid only on `adFinished`.

Rebuilt for v0.4.0 (the "Big update": engagement features, escalating prices, tooltips on everything, the
Hustle row, the Earner picker, families and City zoom, Let go, office stages, pet idles, Muscle squads; see
CHANGELOG). Ads are unchanged since v0.3.3 (retention P0 fixes: time away costs nothing, Hot streak price, favor
only on everyday visitors, no midgame ad on return or early in a session, no fast flashes). v0.3.2 made a first
visit land in gameplay in zero clicks (§10). The zip was checked from `vite preview` with the real SDK in local
mode: first visit lands in the tutorial with no title, SDK calls in the right order (`loadingStop` before
`gameplayStart`), no console errors. Item 3 is done; the rest is unchanged.

1. ~~58 draft story cards need your review.~~ **Approved in 0.4.3** with your 10 edits, and the 4 Let go follow-ups
   (`docs/DRAFT_CARDS_0.4.md`) are approved and wired in.
2. **10 origin variants for beats 2 and 3 need your review** (ROADMAP M11): `docs/DRAFT_CARDS.md`, regenerate with
   `npm run drafts`. Written in 0.4.3 as drafts; like every draft they ship in the build. None is needed to finish
   the chapter: each beat 2 variant falls back to the shared family offer if cut, and the beat 3 ones are extra
   visits. Each has approve / edit / cut boxes and now lists what every option does.
3. ~~Full Launch: new players in gameplay within one click.~~ **Done in 0.3.2:** a first visit skips the title,
   creator, origin and intro and lands on the Desk with the tutorial (zero clicks), as The Kid, with the
   CrazyGames username as the name (a 1970s name for guests). Name in Settings, look in HQ → Wardrobe, other
   origins through Back to the title → New game.
4. **Run the CrazyGames QA tool** on the uploaded zip, including its mobile view (ROADMAP M12, M14).
5. **Play on a real phone** in both orientations: rotate mid-visit, mid-war and during an ad (ROADMAP M14).
   Mid-visit rotation is covered by the e2e test; a real device isn't.
6. **One manual Chapter 1 run** to beat 12 (ROADMAP M11; the sim reaches it at 188 min).
7. ~~Record the two preview videos.~~ **Done in 0.4.1** (§6).
8. **Turn on Progress Save** in the submission form (§1).
9. ~~Two layout calls waiting for you.~~ **Decided and done in 0.4.2:** the office scales up to fill the stage when
   the integer scale would leave more than 30% empty (SPEC §15.1), and heat never rises while away (SPEC §5.9).

Not blocking:
- Sound effects are synthesized in-game (original). CC0 packs (Kenney) can replace any of them by dropping files
  into `assets/audio/sfx/` with the same key; the download from kenney.nl was blocked here, so that step is yours.
- Some touch targets are below the 44 px comfort size (meters 28 px tall, the OFFICE/OPERATION toggle 36 px). They
  meet SPEC §15.5 and WCAG AA (24 px).
- Five music tracks in `data/audio.json` are not shipped; their moments fall back to the seven that are.

## 9. Budgets (SPEC §22)

| Budget | Target | Measured |
|---|---|---|
| Initial download (gz) | ≤ 5 MB | 1.33 MB by `check:size` (counts all art); about 0.7 MB actually fetched before the title, under 1 MB before the Desk is playable (measured at 0.3.x) |
| Total build | ≤ 25 MB | 14.26 MB unzipped, 166 files; each zip 12.44 MB (CrazyGames limits: 50 MB initial, 250 MB / 1500 files total) |
| Time to playable, 4G mid phone | ≤ 4 s | ≈ 1 s of CPU to the title at 4× CPU slowdown; plus download ≈ 0.6 s on fast 4G (9 Mbps) or ≈ 3.5 s on slow 4G (1.6 Mbps). Real phone not measured. |
| FPS | 60 | 52–60 fps at 4× CPU slowdown in headless Chromium (software GL); real phone not measured |
| Sim step | < 1 ms | avg 0.019 ms, p99 0.059 ms, max 2.9 ms over a 4-hour run (`npm run sim`) |

## 10. Getting from Basic Launch to Full Launch (where the ad money is)

From docs.crazygames.com (home, requirements/ads, resources/basic-launch-metrics), December 2026:
- **Basic Launch has no ads and no revenue.** "Monetization (video ads, banners, in-game purchases) is disabled."
  It runs 7–21 days for a limited audience and ends after 7 days and 500 plays. The game must run smoothly with ads
  off: ours hides every video button when ads are unavailable, so no rewarded button is left without effect.
- **Full Launch is by invitation**, on four Basic Launch metrics: average playtime (benchmark 10+ minutes), day-1
  retention (10–15 %), conversion to gameplay (80 %+) and click-through rate on the thumbnail (top 20 % of its
  category). Basic Launch can be restarted once, in its first 7 days.
- What this build does for each: conversion, zero clicks to gameplay on a first visit; playtime and retention, an
  idle loop that earns while away, story visits, the "while you were away" report and cloud saves; CTR, the three
  covers in `docs/store/` (pick the strongest as the main thumbnail).
- At Full Launch: midgame ads only at natural breaks (the SDK enforces at most one every 3 minutes; ours also waits 3
  minutes between ads, never plays one when the player returns, and plays none in a session's first 5 minutes);
  rewarded ads are optional, rate-limited (the Hot streak comes back after a cooldown, a ✕ snoozes it) and never
  chained.
- **QA risk to watch:** the ads requirements say a rewarded request button "should not appear on an active gameplay
  screen". The Hot streak offer sits on the Desk, which is the main screen of an idle game. If Full QA objects, the
  fix is to move the offer off the Desk (for example into the "while you were away" report and the HQ tab); the
  favor and bail offers already sit inside visits and the Crew tab.
