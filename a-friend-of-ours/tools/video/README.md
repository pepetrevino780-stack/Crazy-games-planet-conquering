# Preview videos

The CrazyGames preview videos in `docs/store/` (`preview_landscape_1920x1080.mp4`,
`preview_portrait_1080x1620.mp4`) are recorded from the real game, not edited by hand.

What the portal asks for (docs.crazygames.com, "Covers and videos"): landscape 1920×1080 and portrait
1080×1620, 15–20 s, at most 50 MB, real speed (no fast-forward), no black or logo intro, no promotional
text, and the first frame is the static cover. The recorder follows that: 1.5 s on the cover, then four
shots of play (the first minutes at the desk, the Operation an hour and a half in, a visit, a turf fight
in the City), 18.7 s in all, no sound.

## How it works

`record.cjs` drives a dev build with Playwright on a fake clock: every frame advances the game by exactly
1/30 s and takes a screenshot, so the video runs at real speed however long a capture takes. The cursor
never shows and hover tooltips are hidden. `save-video.json` is the staged save for the later shots (a
greedy-bot run at 95 minutes, with the Bellini and Saints blocks handed back so there is a rival to fight).

Headless Chromium sometimes drops tiles of the opaque WebGL canvas in a screenshot (they come out
transparent). The recorder keeps the WebGL drawing buffer and saves the canvas as drawn on the same
frame; `fill.py` paints the dropped pixels from it and scales the portrait cover to the video size.

## Remaking them

The ads must be off, or the dev build's fake "WATCH" buttons show:

```bash
VITE_ADS=none npx vite --port 5174 --strictPort --bypass-lock
```

```bash
node tools/video/record.cjs landscape && python3 tools/video/fill.py tools/video/out/landscape
```

```bash
node tools/video/record.cjs portrait && python3 tools/video/fill.py tools/video/out/portrait
```

```bash
ffmpeg -framerate 30 -i tools/video/out/landscape/%05d.png -c:v libx264 -crf 17 -preset slow -pix_fmt yuv420p -movflags +faststart -an docs/store/preview_landscape_1920x1080.mp4
```

```bash
ffmpeg -framerate 30 -i tools/video/out/portrait/%05d.png -c:v libx264 -crf 17 -preset slow -pix_fmt yuv420p -movflags +faststart -an docs/store/preview_portrait_1080x1620.mp4
```

Look at the frames before encoding: a new save format, art or layout can move a button the recorder clicks.
`tools/video/out/` is ignored by git.
