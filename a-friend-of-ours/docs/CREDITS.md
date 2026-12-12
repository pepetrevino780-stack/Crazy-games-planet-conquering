# Credits

Shown in-game on the Credits screen (Settings → Credits) and on the store page. `npm run validate` fails if a
launch track below is missing from this file.

## Music
All music by Kevin MacLeod (incompetech.com), licensed under Creative Commons: By Attribution 4.0 (https://creativecommons.org/licenses/by/4.0/). Downloaded by `python3 tools/fetch_music.py` and re-encoded (64 kbps mono MP3) to fit the size budget; no other change.

### In this build
- "Night on the Docks - Sax" Kevin MacLeod (incompetech.com) — Licensed under Creative Commons: By Attribution 4.0 License — http://creativecommons.org/licenses/by/4.0/ — Title screen and main theme
- "Hard Boiled" Kevin MacLeod (incompetech.com) — Licensed under Creative Commons: By Attribution 4.0 License — http://creativecommons.org/licenses/by/4.0/ — The office, default loop
- "Style Funk" Kevin MacLeod (incompetech.com) — Licensed under Creative Commons: By Attribution 4.0 License — http://creativecommons.org/licenses/by/4.0/ — City map (the open city)
- "Stringed Disco" Kevin MacLeod (incompetech.com) — Licensed under Creative Commons: By Attribution 4.0 License — http://creativecommons.org/licenses/by/4.0/ — Midtown, the Starlight Room, club nights
- "I Knew a Guy" Kevin MacLeod (incompetech.com) — Licensed under Creative Commons: By Attribution 4.0 License — http://creativecommons.org/licenses/by/4.0/ — Story visits, sit-downs, rival bosses
- "Faster Does It" Kevin MacLeod (incompetech.com) — Licensed under Creative Commons: By Attribution 4.0 License — http://creativecommons.org/licenses/by/4.0/ — Turf wars and raids
- "Night on the Docks - Piano" Kevin MacLeod (incompetech.com) — Licensed under Creative Commons: By Attribution 4.0 License — http://creativecommons.org/licenses/by/4.0/ — Therapy, losses, end of chapter

### Listed in `data/audio.json` but not shipped yet (their moments fall back to the tracks above)
- "Groove Grove" Kevin MacLeod (incompetech.com) — Licensed under Creative Commons: By Attribution 4.0 License — http://creativecommons.org/licenses/by/4.0/
- "On the Cool Side" Kevin MacLeod (incompetech.com) — Licensed under Creative Commons: By Attribution 4.0 License — http://creativecommons.org/licenses/by/4.0/
- "Bass Walker" Kevin MacLeod (incompetech.com) — Licensed under Creative Commons: By Attribution 4.0 License — http://creativecommons.org/licenses/by/4.0/
- "Funk Game Loop" Kevin MacLeod (incompetech.com) — Licensed under Creative Commons: By Attribution 4.0 License — http://creativecommons.org/licenses/by/4.0/
- "Funkorama" Kevin MacLeod (incompetech.com) — Licensed under Creative Commons: By Attribution 4.0 License — http://creativecommons.org/licenses/by/4.0/

## Sound effects
- Synthesized in the game with WebAudio (`src/audio/sfx.ts`), made for this game. No sample files ship.
- If CC0 files are added later (Kenney, kenney.nl, or freesound.org), list each file, its author and its URL here; files in `assets/audio/sfx/` replace the synthesized sound with the same key automatically.

## Fonts
- Press Start 2P (CodeMan38) — SIL Open Font License 1.1
- VT323 (Peter Hull) — SIL Open Font License 1.1
- Crimson Text (Sebastian Kosch) — SIL Open Font License 1.1 (rendered into the logo and the newspaper masthead; the font file itself is not shipped)

## Code
- Phaser (MIT), Preact and @preact/signals (MIT), built with Vite (MIT).

## Art
- All pixel art generated for this game by Claude (Anthropic) through code in `tools/art/`.
