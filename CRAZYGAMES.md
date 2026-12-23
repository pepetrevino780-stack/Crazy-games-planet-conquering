# Publishing on CrazyGames

## 1. Build the upload

```sh
npm run build
```

This writes `dist/dominion-first-contact.zip` (well under 1 MB, with `index.html` at the root) and the unpacked files in `dist/game/`.
Upload the zip as an **HTML5** game in the CrazyGames developer portal.

## 2. Submission settings

| Setting | Value |
| --- | --- |
| Engine / type | HTML5 |
| SDK | HTML5 SDK v3 (already integrated) |
| **Progress Save** | **Enable the Data module option.** Saves go through `CrazyGames.SDK.data`; CrazyGames disables that module if this toggle is off. |
| Orientation | Landscape (portrait also works) |
| Mobile | Touch controls and a compact phone layout are in. **Leave "supports mobile" off until the game has been played on a real iPhone and Android phone** (only emulated phones were tested). |
| Audio mute through SDK | Supported: tick it |
| Cover images | `assets/crazygames/cover-landscape-1920x1080.png`, `cover-portrait-800x1200.png`, `cover-square-800x800.png`: only the title as text, with a hint of play (territories, capitals, a battleship shelling enemy land). Rebuild with `node tools/render-covers.cjs`. |
| Screenshots | `assets/crazygames/screenshot-*.png` (1920x1080 gameplay) |
| Preview videos | `assets/crazygames/preview-landscape-1920x1080.mp4` (16:9) and `preview-portrait-1080x1620.mp4` (2:3). 17 s, 30 fps, no sound, no cursor, normal speed; each opens on its cover for 0.5 s, then cuts to a late-game war (a busy front, a battleship duel, a capital falling). Rebuild with `tools/make-previews.sh`. |

### Listing text (ready to paste)

**Title:** Dominion: First Contact (23 characters; it matches the in-game title). Formerly Planetfall Conquest: "Planetfall" is a registered video-game trademark, so the game was renamed.

**Short description:** A single-player strategy game: conquer five alien planets in real time. Expand, defend, disrupt and outplan smarter enemy civilizations, and earn permanent upgrades as you go.

**Description:** Land on a strange alien world and grow your empire tile by tile. Push your borders into the wilderness, then go to war with rival civilizations. Take a rival's capital to throw it into disarray, and guard your own. A five-world campaign teaches a new strategy on each planet: expand on volcanic Vulkara, defend the crystal fields of Cryonis, disable the ancient defenses of Xythera, cut the fungal hubs of Mycelion, and time your assault to the eclipse on Noctyra. Earn Stellar Cores for permanent upgrades, unlock abilities and alien civilizations, or play endless skirmishes on procedurally generated worlds.

**Controls:**
- Click or tap land next to your border to attack it with your attack ratio of troops.
- Drag to pan; mouse wheel or pinch to zoom.
- Drag a building from the bar onto your land (or press 1–5 and click); 6 expedition, 0 battleship, R research, 7–9 abilities
- [ / ] attack ratio, L leaderboard, O objectives, C center on capital, Space pause

### Resubmission note (paste into the portal)

Latest changes (Conquest edition, December 2026):
- Worlds are packed: 45 to 70 rival civilizations of different strength fill all the land, fight each other and surrender to whoever beats them.
- Attacks press along the whole shared border, with marching war walkers and laser fire.
- New animated strikes: Plasma Missile, Saucer Raid, Singularity, and Shield Domes that shoot them down.
- Brighter planets with relief and coloured seas; every civilization has its own emblem.
- New battle screen: resource bar, ranking, war log and a grouped arsenal.
- New players land straight in the first world.
- All buildings, units, icons and scenery are now high-definition 3D renders.
- Eight alien species with buffs, six new weapons, and the Void Bazaar: buy with coins from every match, or unlock with rewarded ads (2 to 5 per item, always optional).
- TODO before uploading: the covers, screenshots and preview videos in `assets/crazygames/` still show the old look. Re-record them.

Earlier changes (launch review and revision plan, November 2026):
- Renamed to Dominion: First Contact (formerly Planetfall Conquest), because "Planetfall" is a registered video-game trademark. Worlds, civilizations and art are unchanged.
- Map tooltips wait 0.5 s and sit in a top corner, never next to the cursor; the current goal has an arrow at the screen edge.
- Building: tap the tool, then tap your land (dragging also works); a building you can afford glows, and tool tiles are bigger.
- Loading: a logo and progress bar show from the first frame; the SDK loads without blocking and its start-up is capped, so the screen is never black.
- Map: brighter ground, more solid territory, organic starting borders instead of circles, your empire highlighted with a bright edge and glow, labels only for you, the main enemy and your neighbours, range rings only on hover.
- Text: nothing under 14 px; tools grouped into Build / Fleet / Powers tabs (5 buttons in view instead of 12).
- Opening: for the first 2 minutes rival nations grow slower and leave the land around your landing free, so new players are never boxed in.
- Every mission starts with three tools; the rest appear as they become useful.
- Play leads new players to the tutorial and the easiest unbeaten world; the campaign shows the five worlds on one path with the next one marked.
- Rewarded ads with a video mark and the exact reward: +50% troops once per battle, revive at your capital after a defeat, double Stellar Cores on victory. Midgame ads only when moving on from a results screen.
- Daily challenge: one seeded skirmish per day.
- Store: new 18 s preview videos showing the crash-landing, a big border push and a capital capture.

Earlier changes (second quality review, spec v2):

Visuals
- V1 Terrain repainted: a few flat tones per biome, no dithering on land, seas darker and desaturated, a soft highlight along the shore. Land and sea read apart in grayscale.
- V2 One pixel scale: the map opens at 4 screen pixels per tile or more, zoom snaps to whole pixels, and buildings use the same texel size as the ground.
- V3 The space backdrop never shows: the map always covers the window, even while the screen shakes.
- V4 Territory is a solid tint with a bright 2 px border (no hatching).

UI
- U1 The HUD covers under 20% of the screen at 907x510 (about 5% at 1920x1080): one-row empire bar (troops / cap and the ratio), other resources in its tooltip, compact two-row tool tiles.
- U2 One transient layer at a time: toasts queue one by one and wait while the training card, controls card or battle list is open.
- U3 Tooltips appear after 400 ms of still hover, on the far side of the cursor, and never while dragging or attacking.
- U4 The first world shows only Troops, Land and three tools (Habitat, Extractor, Strike); each later world unlocks more.
- U5 Full tool names (Extractor, Starport, Expedition, Research); no text under 12 px.

Gameplay
- G1 The first landing starts with twice the troops and 1.5x faster attacks (1.5x on world 1): the first click takes land within a second.
- G2 Three-step tutorial: tap land, drag a Habitat, take the enemy capital. The ratio step is gone; the first lesson is won in well under two minutes.
- G3 A goal chip with one line and a progress bar; a finished goal shows a banner with the next goal.
- G4 Floating numbers at 15 px, captured tiles flash, and the screen pulses when you take a capital.
- Capitals now need a real army to storm (half the defender's troops), so a thin spearhead can no longer win a world in seconds.

Audio and keys
- A1 Effects play at one loudness, music sits 6 dB under them, and at most 4 effects play per 250 ms.
- K1 Escape is never used; movement keys follow the physical layout (ZQSD on AZERTY); Ctrl/Cmd+W is blocked only in fullscreen.
- M1 "Supports mobile" is left off until the game has been played on real phones.
- P1 Store screenshots and both preview videos re-recorded with the new look (16:9 and 2:3, 17 s, opening on their cover, no toasts).

## 3. What the SDK integration does

Code: `js/platform.js`, wired up in `js/main.js`. Tests: `tests/platform.test.js`.

- **Init:** `SDK.init()` runs during loading, wrapped in `loadingStart` / `loadingStop`.
- **Gameplay events:** `gameplayStart` fires while a battle runs (including choosing a landing site). `gameplayStop` fires on pause, help, menus, debriefs, ads and hidden tabs. Repeated calls are filtered out.
- **Happy time:** `happytime` fires when a planet is conquered.
- **Midgame ads:** requested only at natural breaks, when starting a battle after a previous one ended (never before the session's first battle). The SDK enforces its own minimum interval. The game pauses while an ad plays.
- **Rewarded ads:** optional. After a victory the debrief offers "Watch an ad: +50% bonus cores", and the reward is granted only on `adFinished`.
- **Ad blockers:** unfilled ads, ad errors, blocked ads and ignored requests never stop the game. If no ad starts within 4 seconds, play continues.
- **Saving:** on CrazyGames, all saving uses the Data module (cloud-synced for logged-in players). Off the portal it falls back to `localStorage`.
- **Other platform rules:**
  - No custom fullscreen button: CrazyGames provides fullscreen.
  - No external links and no third-party ads or branding.
  - Space and the arrow keys don't scroll the page.
  - The right-click menu is disabled on the map.
- **Off-portal:** the game runs normally with the SDK missing, blocked, or in the `disabled` environment (any other website).

## 4. Test before submitting

1. Local test with the SDK in local mode: run `npx http-server dist/game -p 8080`, then open `http://localhost:8080/`. The SDK treats localhost as its local environment and shows test ads.
2. Upload to the portal and play it in the **QA tool**. Check:
   - A midgame ad appears when starting the second battle.
   - The rewarded button on a victory screen grants the bonus.
   - Progress persists after a reload.
3. Play once on a phone in landscape.

## 5. Notes and known gaps

- **Gameplay screenshots** for the listing are in `assets/crazygames/` (`screenshot-*.png`).
- **Sound** is synthesised (no audio files): effects, a looping chiptune per world, planet ambience and a distant-battle bed that rises with your fronts. Settings has master, music and effects volume. It is muted while ads play and follows CrazyGames' mute setting (`SDK.game.settings.muteAudio` and its settings listener), so tick **"The game supports CrazyGames muting audio through SDK"** in the portal.
- **No sitelock:** nothing stops other sites from embedding a copy of the build. Add one only if needed.
- **Requirements not checked directly:** the CrazyGames documentation site could not be reached from the build environment. This integration follows their SDK v3 docs as summarised in search results. Re-check the [technical requirements](https://docs.crazygames.com/requirements/technical) and [ad requirements](https://docs.crazygames.com/requirements/ads/) before submitting.
