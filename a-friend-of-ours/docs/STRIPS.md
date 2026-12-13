# Racket strips: see what you own (Cookie Clicker style)

Every copy of a racket the player owns shows up as its own little sprite on that racket's street: 12 protection routes = 12 storefronts with awnings, 30 numbers runners = a crowd on the corner, 4 hijacking crews = 4 box trucks at the loading dock. Buying one makes a new sprite pop in. Mockup: `docs/layout_strips.png`.

## Art (done, in `assets/art/strips/`)
- `sheet.png` + `sheet.atlas.json` (manifest key `strips_sheet`, atlas attached). Generator: `tools/art/strips.py`. Never hand-edit the PNG.
- Per racket (`atlas.rackets[id]`): `bg` (a 96 × 40 background that tiles horizontally), `sprites` (2–4 variants, all the same size `w × h`), `spacing`, `jitterX`, `jitterY`, `pad`, `sortByY` (true for people and cars, so the ones lower down draw on top).
- `frames[key] = [x, y, w, h]` in the sheet. `stripHeight` 40, `baseline` 37 (where feet and wheels touch the ground), `tileWidth` 96.
- `badges`: four milestone shields (green, silver, gold, neon) for the racket upgrades.
- All 14 rackets: protection (storefronts), numbers (runners), bar (neon bar fronts), social_club (club front, old man on a folding chair), nightclub (disco fronts), casino_hotel (towers on the boardwalk), counterfeit (printing presses, `portal12` + `mature`), narcotics (vans in an alley, `mature` only), laundromat, restaurant, union_local (dock workers), cargo_hijacking (box trucks), border_run (sedans on the night highway), gun_running (bikers outside a roadhouse; no weapons shown). PEGI 12 safe.

## Placement (deterministic, so the street never reshuffles)
For copy `i` (0-based) of racket `id`:
```ts
const fnv1a32 = (s: string) => { let h = 0x811c9dc5; for (const b of new TextEncoder().encode(s)) { h ^= b; h = Math.imul(h, 0x01000193); } return h >>> 0; };
const mix32 = (h: number) => { h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; };
const h = mix32(fnv1a32(`${id}:${i}`));
const r1 = (h & 255) / 256 - 0.5, r2 = ((h >>> 8) & 255) / 256 - 0.5, r3 = ((h >>> 16) & 255) / 256;
x = pad + i * spacing + Math.round(jitterX * r1);
y = baseline - spriteH + 1 + Math.round(jitterY * r2);
frame = sprites[Math.floor(r3 * sprites.length)];
```
Stop at the first copy whose `x + w > stripWidth - 18` (native pixels) and show a small `×N` chip (N = owned) at the bottom right. Draw in index order; if `sortByY`, sort by `(y, i)`. `tools/art/strips.py → strip_image()` is the reference implementation the mockups use.

## Where strips appear
1. **The racket list (Desk, right column / phone list)** — each unlocked racket is a **store bar + street**:
   - Store bar (52 px): icon, name with the **info line** under it (milestone badge + multiplier and the racket's +$/s, or "$X/s each" before the first copy; closed counts), the **owned count big in gold** (Press Start 2P), and the BUY button with the next cost (gold when affordable, gray otherwise; disabled buttons say why on hover/long-press, in a bubble below the button). The info line used to sit as a chip in the street's sky corner, where it hid the first copy.
   - Street below it (40 native px tall at the largest integer scale that fits the row, the row sized for ×2 = 80 device px on desktop and phones at any browser zoom or devicePixelRatio; ×1 only in the short landscape layout, height < 500). Tile the background across the full row width, then place the copies. An empty street shows a faint ghost of copy 0 where it will stand and "Buy your first".
   - **Locked rackets** collapse to the store bar only, dimmed, with the unlock reason ("LOCKED · GET MADE").
   - The list scrolls; ×1 / ×10 / MAX buy modes stay in the list header.
2. **The Operation view** — an "OFFICE | OPERATION" toggle in the scene area (Desk). OPERATION replaces the office with every owned racket stacked as full-width strips (thin label bar: badge, name, +$/s, owned) and a header with total income. Same rendering code as the list. Hustle clicks still work on the Office view only.

## Feel (the Cookie Clicker part)
- **Pop-in:** a new copy drops in from 6 px above with a 150 ms bounce and a coin sparkle; buying ×10 pops them in one after another (30 ms apart, cap the animation at 10).
- **Idle life (cheap):** people sprites bob 1 px every ~1.5 s, out of phase by index; neon on bar/nightclub/casino flickers rarely; the strips are otherwise static (`reducedMotion` turns all of this off).
- Strips are **canvas-drawn** (one small canvas per visible row, or one Phaser render texture each) and only redrawn when owned count, width or scale changes.
- Raids: a raided racket's strip gets a "CLOSED" board over the newest sprite (SPEC §15.4).
- Fallback: if `strips_sheet` is missing, show the old row (biz icon) so nothing breaks.

## Tests
- Unit: placement for (`protection`, 0..49) is stable across runs and matches `strip_image()` for a few fixed cases (x, y, frame).
- E2E: buy one protection route → the protection strip has one more sprite; the owned count in the store bar matches; rotate 390 × 844 ↔ 844 × 390 keeps the strips crisp (integer scale) and the count.
