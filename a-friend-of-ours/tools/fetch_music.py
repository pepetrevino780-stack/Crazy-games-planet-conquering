#!/usr/bin/env python3
"""Download the game's music from incompetech.com (Kevin MacLeod, CC BY 4.0) into assets/audio/music/.

    python3 tools/fetch_music.py          # launch set
    python3 tools/fetch_music.py --all    # every track in data/audio.json

If ffmpeg is installed, each file is re-encoded to 64 kbps mono to keep the build small.
Credits for every track are in docs/CREDITS.md (required by the license).
"""
import json, os, shutil, subprocess, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
audio = json.load(open(os.path.join(ROOT, "data", "audio.json")))
want_all = "--all" in sys.argv
out_dir = os.path.join(ROOT, "assets", "audio", "music")
os.makedirs(out_dir, exist_ok=True)
ffmpeg = shutil.which("ffmpeg")
for t in audio["music"]:
    if not (want_all or t["launch"]):
        continue
    dest = os.path.join(ROOT, "assets", t["file"])
    if os.path.exists(dest):
        print("have", t["key"]); continue
    tmp = dest + ".download"
    print("get ", t["key"], "<-", t["title"])
    req = urllib.request.Request(t["source"], headers={"User-Agent": "Mozilla/5.0 (fetch_music.py)"})
    with urllib.request.urlopen(req) as r, open(tmp, "wb") as f:
        shutil.copyfileobj(r, f)
    if ffmpeg:
        subprocess.run([ffmpeg, "-loglevel", "error", "-y", "-i", tmp, "-ac", "1", "-b:a", "64k", dest], check=True)
        os.remove(tmp)
    else:
        os.replace(tmp, dest)
print("done. Remember: credits are in docs/CREDITS.md and must appear in the game.")
