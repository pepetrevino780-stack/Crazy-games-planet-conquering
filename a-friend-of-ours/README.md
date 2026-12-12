# A Friend of Ours

*Port Haven, March 1972. Everybody needs a friend.*

A hi-bit pixel-art mafia boss idle game for the browser (CrazyGames first). Start at a cab stand on Ash Street and
climb from associate to the man at the head of the table: hustle for cash, buy rackets that earn while you are
away, keep four police agencies off your back, pay a crew that remembers what you did, take city blocks in turf
wars, and decide what to say when people walk into your office. Grounded 1970s crime drama, PEGI 12: violence is
implied and off-screen.

**Play:** https://pepetrevino780-stack.github.io/Crazy-games-planet-conquering/a-friend-of-ours/play/
(once GitHub Pages serves this branch; see below).

Design spec: [docs/SPEC.md](docs/SPEC.md) · milestones: [docs/ROADMAP.md](docs/ROADMAP.md) ·
what changed: [docs/CHANGELOG.md](docs/CHANGELOG.md) · the original build kit: [docs/BUILD_KIT.md](docs/BUILD_KIT.md)

## How it plays

| | |
|---|---|
| **Desk** | Click (or tap) the office to hustle. Buy protection routes, numbers spots, bars and bigger rackets; each earns every second, even while you are away (8 hours max, at half rate), and every copy you own shows up on that racket's street. Upgrades double a racket's income. OFFICE / OPERATION switches the scene to all your streets at once; the Goals chip tells you what's next. |
| **Visits** | Every couple of minutes someone sits down across the desk: a cop with a price, a crew member with a problem, a rival with a message. Pick an answer (1–4 on the keyboard); the arrows show which way each choice pushes your meters, never by how much. Story beats jump the queue. |
| **Meters** | YOU (fear, respect, greed, anxiety) and HEAT (cops, vice, DA, feds) in the top bar; hover or long-press any meter for what moves it. Heat follows the rackets you run. Past 75 an agency raids you and closes copies for a while. Bribes, fronts and quiet time cool them down. |
| **Crew** | Hire muscle, earners, a bookkeeper, a lawyer; promote capos to run districts. Pay wages every day or loyalty drops, and disloyal people skim, snitch or walk. |
| **City** | Opens partway through the story. Recruit soldiers, take neighbouring blocks (the odds are shown before you commit), garrison them, build safehouses, visit places around town. |
| **HQ** | Office furniture, lifestyle and coping activities, pets, the wardrobe, bribes. |

A seven-step tutorial runs after the intro (skip it any time; Settings can replay it), and the "?" button opens How
to Play with a glossary.

Five origins (the Kid, the Heir, the Exile, the Veteran, the Debtor) and two families change how Chapter 1 opens
and plays. Chapter 1 runs about 3–4 hours of active play to the sit-down, then the city stays open as a sandbox.

Works in landscape and portrait (phones too) and switches live when you rotate. English and Spanish.

## Run it

```bash
npm install
npm run dev                 # http://localhost:5173 (debug panel: add ?debug, toggle with F2 or `)
npm test                    # unit tests (sim, content, strings)
npm run validate            # checks every file in data/ (schemas, cross-references, banned words)
npm run sim -- --hours 4    # headless balance run with a pacing report (and sim step timing)
npm run drafts              # docs/DRAFT_CARDS.md: every draft story card, for review
npm run e2e                 # Playwright tests at 1280×720, 1150×631, 390×844 and 844×390
npm run lint                # ESLint + Prettier
```

### Builds

```bash
npm run build:crazygames    # dist/ with the CrazyGames SDK v3 (ads, cloud save), profile portal12
npm run build:itch          # dist/ with no ads, profile portal12
npm run build:mature        # dist/ for a future Steam edition, profile mature
npm run check:size          # fails if dist/ breaks the SPEC §22 size budgets
npm run zip                 # a-friend-of-ours.zip of dist/, ready to upload (see docs/SUBMISSION.md)
npm run build:play          # itch build copied to play/ (GitHub Pages)
```

All builds use relative paths and self-hosted assets; the only outbound request is the CrazyGames SDK script in
the CrazyGames build.

### Music

The soundtrack is Kevin MacLeod (incompetech.com, CC BY 4.0), listed in `data/audio.json`. It is not in the
repository; fetch it, then rebuild the manifest:

```bash
python3 tools/fetch_music.py
python3 tools/build_manifest.py
```

Without the files the game plays a small generative lounge score instead and requests no audio files.

## Project layout

| Path | What |
|---|---|
| `src/sim/` | The whole game as pure, deterministic TypeScript (no DOM, no clock, seeded RNG): economy, meters, storylets, crew, turf, rivals, lifestyle, chapters, offline, saves. |
| `src/ui/` | Preact + signals overlay: title, creator, desk (racket strips in `strips/`), city, crew, HQ, modals, settings, tutorial, goals, hints, tooltips. |
| `src/scenes/` | Phaser 4: the office and the city map, drawn at integer scales in device pixels. |
| `src/platform/` | The only code that talks to CrazyGames, ads or storage. |
| `src/content/` | Loads and validates `data/` (zod schemas are dev/test only). |
| `data/` | All content and numbers: cards, economy, agencies, city, crew, factions, lifestyle, strings (en/es). |
| `assets/` | Generated pixel art (`tools/art/`, never edited by hand), fonts, manifest. |
| `tests/` | Vitest unit tests and the Playwright smoke test. |
| `scripts/` | validate, sim, check-size, zip. |

## Credits

Code and content: this project. Fonts: Press Start 2P and VT323 (SIL OFL). Music: Kevin MacLeod (CC BY 4.0). Full
list in [docs/CREDITS.md](docs/CREDITS.md) and in the game under Settings → Credits.

All names, families, places and characters are fictional.
