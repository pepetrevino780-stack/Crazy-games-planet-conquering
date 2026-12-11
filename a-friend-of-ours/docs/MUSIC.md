# Music & sound — A Friend of Ours

Everything here is safe for a commercial game with ads. **Music:** Kevin MacLeod (incompetech.com), licensed **CC BY 4.0**: free for commercial use as long as the credit line appears in the game's credits and on the store page. **Sound effects:** CC0 only (no credit required, credit Kenney anyway).

Picked for a 1970s Port Haven: electric piano, tenor sax, wah guitar, horn sections, disco strings. Titles, lengths, ISRC codes and file names were checked against incompetech's own catalog (`pieces.json`) in December 2026.

## Get the files
```
python3 tools/fetch_music.py            # launch set (7 tracks)
python3 tools/fetch_music.py --all      # all 12 tracks
```
The script downloads from incompetech into `assets/audio/music/<key>.mp3` and, if `ffmpeg` is installed, re-encodes each track to 64 kbps mono (about 0.5 MB per minute) so the game stays light. Music is lazy-loaded after the Desk is playable (SPEC §22).

## Tracks
| Key | Where it plays | Track | Length | Launch set |
|---|---|---|---|---|
| `music_title` | Title screen and main theme | Night on the Docks - Sax | 2:54 | yes |
| `music_office` | The office, default loop | Hard Boiled | 3:01 | yes |
| `music_city` | City map (the open city) | Style Funk | 5:07 | yes |
| `music_club` | Midtown, the Starlight Room, club nights | Stringed Disco | 2:55 | yes |
| `music_sitdown` | Story visits, sit-downs, rival bosses | I Knew a Guy | 2:47 | yes |
| `music_war` | Turf wars and raids | Faster Does It | 3:02 | yes |
| `music_sad` | Therapy, losses, end of chapter | Night on the Docks - Piano | 2:54 | yes |
| `music_office_alt` | The office at night (alternate) | Groove Grove | 3:26 | later |
| `music_heat` | Any suspicion meter at 50 or more | On the Cool Side | 1:42 | later |
| `music_shepherd` | The Shepherd's notes and The Silence | Bass Walker | 2:42 | later |
| `music_streak` | Hot streak boost (short loop) | Funk Game Loop | 0:57 | later |
| `music_rankup` | Rank-ups and celebrations | Funkorama | 3:21 | later |

Alternative (also CC BY 4.0, credit "Scott Buckley – www.scottbuckley.com.au"): Scott Buckley, *Funk* (sax, bass, electric piano, drums), https://www.scottbuckley.com.au/library/funk/.

## Sound effects checklist (CC0)
| Key | Use | Where to get it |
|---|---|---|
| `sfx_click` | Buttons, tabs | Kenney Interface Sounds or UI Audio (https://kenney.nl/assets/interface-sounds) |
| `sfx_coin` | Hustle click, income tick | Kenney Interface Sounds (confirmation) or freesound CC0 'coin' (https://kenney.nl/assets/interface-sounds) |
| `sfx_buy` | Buying a business | Kenney UI Audio (switch/confirm) (https://kenney.nl/assets/ui-audio) |
| `sfx_door` | Visitor walks in / out | freesound.org, CC0 filter: 'door open wood' (https://freesound.org) |
| `sfx_paper` | Notes, news, cards | freesound.org, CC0 filter: 'paper rustle' (https://freesound.org) |
| `sfx_stamp` | Rank-up stamp, CLOSED board | freesound.org, CC0 filter: 'rubber stamp' (https://freesound.org) |
| `sfx_siren` | Raids | freesound.org, CC0 filter: 'police siren 1970s' (mechanical wail) (https://freesound.org) |
| `sfx_phone` | Phone visits | freesound.org, CC0 filter: 'rotary phone ring' (https://freesound.org) |
| `sfx_typewriter` | Headlines | freesound.org, CC0 filter: 'typewriter' (https://freesound.org) |
| `sfx_crowd` | Club, ballpark ambience | freesound.org, CC0 filter: 'crowd murmur bar' (https://freesound.org) |
| `sfx_thud` | Turf war hits (no gunshots needed) | Kenney Impact Sounds (https://kenney.nl/assets/impact-sounds) |

On freesound.org, tick the **Creative Commons 0** license filter before downloading; other licenses there vary (some are non-commercial). Note each file's URL in `docs/CREDITS.md`.

## Rules
- Only CC0 or CC-BY. No "NC" (non-commercial) or "ND" licenses: ads make the game commercial.
- No tracks from YouTube's audio library, Spotify, TikTok sounds or commercial records.
- Keep `docs/CREDITS.md` and the in-game credits screen in sync with what ships.
