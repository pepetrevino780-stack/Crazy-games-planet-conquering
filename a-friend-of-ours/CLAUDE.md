# CLAUDE.md — A Friend of Ours

You are building **A Friend of Ours**: a hi-bit pixel-art mafia boss idle game for the browser (CrazyGames first), set in Port Haven, a fictional industrial American city, in the 1970s (Chapter 1 opens in March 1972). Tone: grounded, cinematic crime drama with realistic characters and believable dialogue, never cartoonish. Themes: loyalty, family, ambition, reputation, betrayal. Click to hustle, buy rackets that earn while you idle, manage police suspicion, greed and anxiety, run a crew whose members remember what you did, take city blocks in turf wars, and make story choices when people walk into your office.

## Read this first, every session
1. `docs/SPEC.md` — the full game and technical spec. It is the source of truth.
2. `docs/ROADMAP.md` — milestones. Work on **one milestone at a time**, in order, unless told otherwise.
3. `data/` — all game content and numbers live here as JSON. Code reads data; code never hardcodes story text, prices or balance numbers.
4. `docs/MUSIC.md` and `docs/CREDITS.md` when you touch audio or credits; `tools/art/README.md` when you need new art; the `*.atlas.json` files in `assets/art/player/` and `assets/art/map/` when you compose the player's look or the map sprites (SPEC §11, §12).

At the start of a milestone: restate its goal and acceptance criteria in 3–6 bullets, list the files you expect to touch, then build. At the end: run the checks below, update `docs/CHANGELOG.md`, and summarize what changed and what is left.

## Stack (do not swap without asking)
- **Vite + TypeScript** (`strict: true`, no `any`; use `unknown` and narrow).
- **Phaser 4** (latest 4.x) for the canvas world: the Office scene, the City map, visual effects. WebGL renderer, `pixelArt: true`. Phaser's GitHub repo ships a `skills/` folder for AI coding agents: read it when unsure about a Phaser 4 API, and prefer Phaser 4 docs over Phaser 3 examples.
- **Preact + @preact/signals** for the HTML UI overlay (HUD, panels, lists, dialogs).
- **Vitest** (unit), **Playwright** (smoke), **zod** (content validation; dev/test only, never in the shipped bundle).
- No other runtime dependencies without a clear reason written in the CHANGELOG.

## Commands (keep these working)
| Command | Does |
|---|---|
| `npm run dev` | Local dev server (platform `local`, profile `portal12`, debug on) |
| `npm test` | Vitest unit tests |
| `npm run validate` | Validates every file in `data/` against the zod schemas and cross-references (ids, follow-ups, speakers) |
| `npm run sim -- --hours 4` | Headless balance simulation; prints a pacing report |
| `npm run e2e` | Playwright smoke test |
| `npm run build:crazygames` | Production build, CrazyGames SDK, profile `portal12` |
| `npm run build:itch` | Production build, no ads, profile `portal12` |
| `npm run build:mature` | Production build for the future Steam edition, profile `mature` |
| `npm run check:size` | Fails if the build exceeds the size budget in SPEC §22 |
| `npm run lint` | ESLint + Prettier check |
| `python3 tools/fetch_music.py` | Downloads the soundtrack (Kevin MacLeod, CC BY 4.0) listed in `data/audio.json` into `assets/audio/music/` |
| `python3 tools/build_manifest.py` | Rebuilds `assets/manifest.json` from `assets/art/` and `data/audio.json` (run after adding art or audio) |

## Architecture rules
- `src/sim/` is **pure TypeScript**: no DOM, no Phaser, no Preact, no `Date.now()`, no `Math.random()`. Time comes in as an argument; randomness comes from the seeded RNG in state. Everything in `src/sim/` must be unit-testable and deterministic.
- `src/ui/` (Preact) and `src/scenes/` (Phaser) only **read** state through signals/selectors and **send** player intents as actions to the sim (`dispatch({ type: 'buy', ... })`). They never mutate state directly.
- `src/platform/` is the only place that talks to CrazyGames, ads or storage. Everything else calls the `Platform` interface.
- All player-facing text goes through i18n (`t('key')`) or content text objects `{ en, es }`. No hardcoded English in components.
- Every formula in SPEC lives in one named function in `src/sim/formulas.ts` with a unit test.
- Content profiles: every piece of content may carry `profiles: ["portal12"]`, `["mature"]` or both. The build's profile filters content at load. **Never ship mature content in a portal build.**

## Content rules (portal12 profile = what ships on CrazyGames)
- PEGI 12: violence is implied and off-screen (no blood, no bodies, no gore). No illegal drug content; the forbidden racket is counterfeiting. No playable gambling (no blackjack, poker, roulette, slots). No drinking or smoking as player actions; bars and clubs can exist as places. Mild language only.
- All names, families, places, logos and characters are fictional. Never use real criminals' names, real gang or cartel names, or names, dialogue or scenes from films and TV shows.
- Real agency names (FBI, Treasury/IRS, Secret Service, BNDD, DEA from July 1973, ATF, CIA) may appear in text; never their seals or logos.
- Era accuracy: the 1970s (SPEC §0.1). No 1940s–50s defaults (fedoras on everyone, spats, "swell") and nothing after 1979.

## Portal rules (CrazyGames)
- Only ads served through the platform layer. Midgame ads only at natural breaks listed in SPEC §17, never from menu or navigation buttons. Rewarded ads are optional, show a video icon, always have a non-ad alternative, and grant the reward **only** on `adFinished`.
- Pause the sim, block input and mute audio while an ad plays; resume on finish or error. If an ad errors or is on cooldown, just continue.
- The game must work with ad blockers and with ads disabled (Basic Launch).
- **Landscape and portrait are both first-class** (SPEC §15.1): every screen works in both, rotating never loses state, pixel art is drawn at integer scales in device pixels, and the game never locks orientation (CrazyGames handles rotate prompts; submit with both orientations).
- **No custom fullscreen button.** Respect the platform mute setting. No outbound links, no external logins, no third-party analytics or network requests in portal builds. Fonts and assets are self-hosted.

## Code style
- Small modules (aim < 300 lines). Pure functions for rules; thin components.
- Name things after the SPEC's terms (`suspicion`, `greed`, `anxiety`, `respect`, `fear`, `visit`, `storylet`, `block`).
- Prefer data-driven tables over `switch` statements on ids.
- Comments explain *why*, not *what*.

## Definition of done (every milestone)
1. `npm test`, `npm run validate` and `npm run lint` pass; `npm run e2e` passes from Milestone 2 on.
2. The milestone's acceptance criteria in ROADMAP are met and listed as checked in the CHANGELOG entry.
3. No console errors in the dev build.
4. New numbers live in `data/`, new text is in en and es.
5. A commit per milestone: `M<n>: <short summary>`.

## Never
- Never change balance numbers silently: if a number must change, change it in `data/` and note it in the CHANGELOG with the reason.
- Never add pay-to-win, loot boxes or real-money purchases.
- Never hand-edit, delete or overwrite files in `assets/art/`. That art is generated by `tools/art/` (Python): to change or add art, edit the generator, re-run it and copy the output (SPEC §16).
- Never call a platform SDK method you have not checked against its official docs; if docs and SPEC disagree, follow the docs and note it.
