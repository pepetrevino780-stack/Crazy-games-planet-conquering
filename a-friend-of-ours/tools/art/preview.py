"""preview.py — one contact sheet of the current art pass (office, cast, icons)."""
from PIL import Image, ImageDraw, ImageFont
from pixelkit import upscale
import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))

F = "/usr/share/fonts/truetype/dejavu/"
title_f = ImageFont.truetype(F + "DejaVuSerif-Bold.ttf", 34)
head_f = ImageFont.truetype(F + "DejaVuSansMono.ttf", 20)
lab_f = ImageFont.truetype(F + "DejaVuSansMono.ttf", 15)
BG, INK, GOLD, DIM = (14, 14, 18, 255), (233, 226, 206), (212, 166, 74), (140, 136, 128)

CAST_LABELS = [
    ("sal", "Sal Vescovi"), ("tommy", "Tommy Rizzo"), ("lou", "Lou"), ("frankie", "Frankie Bellini"),
    ("doyle", "Officer Doyle"), ("whitaker", "Mayor Whitaker"), ("velvet", "Velvet Bellini"),
    ("sunny", "Sunny Varela"), ("preacher", "Preacher Hollis"), ("shepherd_hands", "The Shepherd"),
    ("weiss", "Dr. Ada Weiss"), ("mama", "Mama"), ("hal", "Hal Brenner"), ("kid_tony", "Tony Russo"),
    ("kid_driver", "Kid Banks"), ("rios", "El Capitan Rios"), ("marisol", "Marisol Duarte"), ("boone", "Boone"),
    ("dottie", "Dottie Mae"), ("courier", "The courier"), ("civilian_generic", "witness / neighbor"),
    ("official_generic", "city contact"), ("the_fed", "The Fed"), ("fed_generic", "federal agent"), ("crew_generic", "crew member"),
]
BIZ = ["protection", "numbers", "bar", "social_club", "nightclub", "casino_hotel", "counterfeit",
       "laundromat", "restaurant", "union_local", "cargo_hijacking", "border_run", "gun_running", "narcotics"]
MET = ["cash", "fear", "respect", "greed", "anxiety", "cops", "vice", "da", "feds"]

W = 1152
office = upscale(Image.open("out/office_full.png"), 3)
rows = []
y = 0
sheet = Image.new("RGBA", (W + 48, 2700), BG)
d = ImageDraw.Draw(sheet)
d.text((24, 22), "A FRIEND OF OURS", font=title_f, fill=GOLD)
d.text((24, 66), "Art pass 1 · hi-bit pixel art · Port Haven, 1970s · all original, palette-locked", font=head_f, fill=DIM)
y = 110
d.text((24, y), "THE OFFICE  (384x280 native, two layers: room / desk+hands)", font=head_f, fill=INK); y += 32
sheet.alpha_composite(office, (24, y)); y += office.height + 36
d.text((24, y), "CAST  (64x64 portraits, paper-doll parts; faction backdrops)", font=head_f, fill=INK); y += 34
cell = 192
for i, (k, name) in enumerate(CAST_LABELS):
    im = upscale(Image.open(f"out/portraits/{k}.png"), 3)
    x = 24 + (i % 6) * cell
    yy = y + (i // 6) * (cell + 30)
    sheet.alpha_composite(im, (x, yy))
    d.text((x + 2, yy + cell + 4), name, font=lab_f, fill=INK if i < 10 else DIM)
y += 4 * (cell + 30) + 24
d.text((24, y), "BUSINESSES  (32x32)", font=head_f, fill=INK); y += 34
for i, k in enumerate(BIZ):
    im = upscale(Image.open(f"out/icons/biz_{k}.png"), 3)
    x = 24 + (i % 7) * 164; yy = y + (i // 7) * 130
    sheet.alpha_composite(im, (x + 30, yy))
    lab = k.replace("_", " ") + (" (mature)" if k == "narcotics" else "")
    d.text((x + 4, yy + 100), lab, font=lab_f, fill=DIM)
y += 2 * 130 + 16
d.text((24, y), "METERS  (16x16)", font=head_f, fill=INK); y += 34
for i, k in enumerate(MET):
    im = upscale(Image.open(f"out/icons/meter_{k}.png"), 4)
    x = 24 + i * 126
    sheet.alpha_composite(im, (x + 30, y))
    d.text((x + 34, y + 70), k.upper() if k in ("da",) else k, font=lab_f, fill=DIM)
y += 110
sheet = sheet.crop((0, 0, W + 48, y))
sheet.convert("RGB").save("out/art_preview.png")
print(sheet.size)
