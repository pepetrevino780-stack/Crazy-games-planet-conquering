# Finishes recorded frames: scales the cover frames to the video size (nearest neighbour, so the pixel art stays
# sharp), and fills the pixels a headless screenshot dropped (alpha 0) from the canvas read back on the same frame.
# Usage: python3 tools/video/fill.py tools/video/out/landscape
import json, os, sys
from PIL import Image
d = sys.argv[1]
frames = sorted(x for x in os.listdir(d) if x[0].isdigit() and x.endswith('.png'))
size = Image.open(f'{d}/{frames[-1]}').size
fixed = 0
for f in frames:
    base = f[:-4]
    shot = Image.open(f'{d}/{f}').convert('RGBA')
    if shot.size != size:
        shot = shot.resize(size, Image.NEAREST)
        shot.save(f'{d}/{f}')
    a = shot.getchannel('A')
    if a.getextrema()[0] == 255:
        if shot.mode != 'RGB': shot.convert('RGB').save(f'{d}/{f}')
        continue
    cj = f'{d}/c{base}.json'
    if not os.path.exists(cj):
        print('no canvas for', f); continue
    r = json.load(open(cj))
    can = Image.open(f'{d}/c{base}.png').convert('RGBA')
    if can.size != (round(r['w']), round(r['h'])): can = can.resize((round(r['w']), round(r['h'])), Image.NEAREST)
    under = Image.new('RGBA', shot.size, (11, 11, 11, 255))
    under.paste(can, (round(r['x']), round(r['y'])))
    out = Image.alpha_composite(under, shot).convert('RGB')
    out.save(f'{d}/{f}')
    fixed += 1
print('fixed', fixed)
