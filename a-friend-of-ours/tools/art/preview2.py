"""preview2.py — contact sheet for art pass 2: the open city map with place markers, seated visitors, title, covers."""
import json, os
from PIL import Image, ImageDraw, ImageFont
from pixelkit import upscale
os.chdir(os.path.dirname(os.path.abspath(__file__)))
F = "/usr/share/fonts/truetype/dejavu/"
T = ImageFont.truetype(F + "DejaVuSerif-Bold.ttf", 34); Hd = ImageFont.truetype(F + "DejaVuSansMono.ttf", 20); L = ImageFont.truetype(F + "DejaVuSansMono.ttf", 14)
BG, INK, GOLD, DIM = (14, 14, 18, 255), (233, 226, 206), (212, 166, 74), (140, 136, 128)
city = json.load(open(os.environ.get("CITY_JSON", os.path.join("..", "..", "data", "city.json"))))   # run from tools/art in the kit
W = 1200
sheet = Image.new("RGBA", (W, 3200), BG); d = ImageDraw.Draw(sheet)
d.text((24, 22), "A FRIEND OF OURS", font=T, fill=GOLD)
d.text((24, 66), "Art pass 2 · the open city, visitors in the chair, title and store covers", font=Hd, fill=DIM)
y = 110
d.text((24, y), "THE OPEN CITY  (384x280 native, 19 places with markers)", font=Hd, fill=INK); y += 32
m = Image.open("out/city/city_map.png").convert("RGBA")
for p in city["places"]:
    ic = Image.open(f"out/icons/place_{p['id']}.png")
    m.alpha_composite(ic, (p["pos"][0] - 8, p["pos"][1] - 8))
m3 = upscale(m, 3); sheet.alpha_composite(m3, (24, y)); y += m3.height + 30
d.text((24, y), "VISITORS IN THE CHAIR  (64x108 sprites, drawn between the office layers)", font=Hd, fill=INK); y += 32
office = Image.open("out/office_bg.png").convert("RGBA"); fg = Image.open("out/office_fg.png").convert("RGBA")
for i, k in enumerate(("sal", "tommy", "doyle", "whitaker", "velvet", "marisol")):
    o = office.copy(); o.alpha_composite(Image.open(f"out/seated/{k}.png"), (160, 92)); o.alpha_composite(fg)
    if os.path.exists("out/player/hands_demo.png"): o.alpha_composite(Image.open("out/player/hands_demo.png"))
    c = upscale(o.crop((128, 80, 256, 216)), 3) if False else upscale(o.crop((132, 84, 252, 214)), 3)
    c = c.resize((c.width * 2 // 3, c.height * 2 // 3), Image.NEAREST)
    sheet.alpha_composite(c, (24 + (i % 3) * 384, y + (i // 3) * 270))
y += 2 * 270 + 20
d.text((24, y), "TITLE SCREEN  (640x360 background + logo)", font=Hd, fill=INK); y += 32
tp = Image.open("out/title_preview.png").convert("RGBA"); tp = tp.resize((1152, 648), Image.NEAREST)
sheet.alpha_composite(tp, (24, y)); y += 648 + 30
d.text((24, y), "CRAZYGAMES COVERS  (1920x1080, 800x1200, 800x800)", font=Hd, fill=INK); y += 32
a = Image.open("out/store/cover_landscape_1920x1080.png").resize((640, 360)); b = Image.open("out/store/cover_portrait_800x1200.png").resize((240, 360)); c = Image.open("out/store/cover_square_800x800.png").resize((260, 260))
sheet.paste(a, (24, y)); sheet.paste(b, (680, y)); sheet.paste(c, (936, y)); y += 380
sheet.crop((0, 0, W, y)).convert("RGB").save("out/art_preview_2.png")
print("preview 2", (W, y))
