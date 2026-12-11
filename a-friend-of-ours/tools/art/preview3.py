"""preview3.py — contact sheet for art pass 3: office items and pets, the character creator, map sprites, story scenes, lifestyle icons."""
import json, os
from PIL import Image, ImageDraw, ImageFont
from pixelkit import upscale
os.chdir(os.path.dirname(os.path.abspath(__file__)))
F = "/usr/share/fonts/truetype/dejavu/"
T = ImageFont.truetype(F + "DejaVuSerif-Bold.ttf", 34); Hd = ImageFont.truetype(F + "DejaVuSansMono.ttf", 20)
BG, INK, GOLD, DIM = (14, 14, 18, 255), (233, 226, 206), (212, 166, 74), (140, 136, 128)
W = 1200
sheet = Image.new("RGBA", (W, 5200), BG); d = ImageDraw.Draw(sheet)
d.text((24, 22), "A FRIEND OF OURS", font=T, fill=GOLD)
d.text((24, 66), "Art pass 3 · what you own in the office, your character, the living map, the story scenes", font=Hd, fill=DIM)
y = 110


def head(t):
    global y
    d.text((24, y), t, font=Hd, fill=INK); y += 32


head("THE OFFICE, FULLY LOADED  (pets and items in their slots, oak desk, player hand layers)")
a = Image.open("out/office_extras_demo_a_x3.png").resize((1152, 840), Image.NEAREST)
sheet.alpha_composite(a.convert("RGBA"), (24, y)); y += 840 + 12
for i, n in enumerate("bc"):
    im = Image.open(f"out/office_extras_demo_{n}_x3.png").resize((570, 416), Image.NEAREST)
    sheet.alpha_composite(im.convert("RGBA"), (24 + i * 582, y))
y += 416 + 30
head("CHARACTER CREATOR  (64x64 paper-doll parts: 2 sexes, 6 skins, 4 faces, 6 hair x 6 colors, outfits, scars, tattoos)")
cp = Image.open("out/player/creator_preview_x3.png").convert("RGBA")
cp = cp.crop((0, 0, cp.width, 690)).resize((1152, int(690 * 1152 / cp.width)), Image.NEAREST)
sheet.alpha_composite(cp, (24, y)); y += cp.height + 30
head("STORY SCENES  (256x144, shown x3 or x5: origins, key beats, news, chapter end)")
sc = Image.open("out/scenes_sheet_x2.png").convert("RGBA").resize((1152, int(1172 * 1152 / 1552)), Image.NEAREST)
sheet.alpha_composite(sc, (24, y)); y += sc.height + 30
head("THE LIVING MAP  (traffic, patrol cars, the harbor boat, fire, smoke, gunfire flashes, your marker)")
md = Image.open("out/map_sprites_demo_x3.png").convert("RGBA")
md = md.resize((md.width * 2 // 3, md.height * 2 // 3), Image.NEAREST)
sheet.alpha_composite(md, (24, y))
ms = Image.open("out/map_sprites_sheet_x6.png").convert("RGBA")
ms = ms.resize((ms.width * 2 // 3, ms.height * 2 // 3), Image.NEAREST)
sheet.alpha_composite(ms, (24 + md.width + 20, y)); y += max(md.height, ms.height) + 30
head("LIFESTYLE ICONS  (32x32: luxury buys, pets, office items, coping activities)")
ic = Image.open("out/icons2_sheet_x3.png").convert("RGBA")
if ic.width > 1152:
    ic = ic.resize((1152, int(ic.height * 1152 / ic.width)), Image.NEAREST)
sheet.alpha_composite(ic, (24, y)); y += ic.height + 30
sheet.crop((0, 0, W, y)).convert("RGB").save("out/art_preview_3.png")
print("preview 3", (W, y))
