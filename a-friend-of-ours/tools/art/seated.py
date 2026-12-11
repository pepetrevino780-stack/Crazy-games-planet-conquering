"""seated.py — visitors sitting in the red chair of the office (64 x 108 sprites, transparent).

Same face, hair and outfit as each character's portrait, with the body continued down to the desk.
Place the sprite's top-left at office pixel (160, 92); the desk layer (office_fg) hides everything
below office y = 196, i.e. sprite rows 104+. Lit like the office: lamp from the left, neon from the right.

Run:  python3 seated.py  ->  out/seated/<key>.png (+ out/seated_sheet_x3.png)
"""
import os
import numpy as np
from PIL import Image
from scipy import ndimage
from pixelkit import Canvas, upscale
from outfits import body, neck, hat
from faces import head70, hair70, eyewear, jewelry, geom
from cast import CAST

W, H = 64, 108
ANCHOR = (160, 92)


def outfit_colors(p):
    st = p.get("body", "suit")
    suit, shirt = p.get("suit", "gray"), p.get("shirt", "cream")
    if st in ("turtleneck",):
        return (suit if p.get("blazer") else shirt), shirt
    if st == "leatherjacket": return "wood", shirt
    if st == "denimvest": return shirt, shirt
    if st == "fieldjacket": return "felt", shirt
    return suit, shirt


def lower_body(cv, p):
    st = p.get("body", "suit")
    jacket, shirt = outfit_colors(p)
    lv = p.get("suit_lv", 0.0)
    low = cv.yy >= 62
    torso = cv.poly([(10, 58), (54, 58), (51, 108), (13, 108)]) & low
    cv.paint(torso, jacket, cv.vgrad(62, 104, 0.3, 0.18) + lv, outline=0.0)
    if st == "denimvest":
        for side in (1, -1):
            vest = cv.poly([(32 - 6 * side, 58), (32 - 21 * side, 58), (32 - 18 * side, 104), (32 - 5 * side, 104)]) & low
            cv.paint(vest, "night", cv.vgrad(62, 104, 0.5, 0.32), outline=0.0, dither=0.8)
    # centre: shirt strip, tie, jacket opening, buttons
    if st in ("suit", "suit70", "double", "cardigan", "trench", "uniform", "opencollar", "jacket"):
        close_y = 70 if st != "opencollar" else 74
        cv.paint(cv.poly([(29, 58), (35, 58), (33, close_y), (31, close_y)]) & low, shirt, 0.62, outline=0.0)
        if p.get("tie") and st not in ("trench", "opencollar"):
            cv.paint(cv.poly([(30, 58), (34, 58), (34, 80), (32, 83), (30, 80)]) & low, p["tie"], cv.vgrad(58, 83, 0.5, 0.32), outline=0.0)
        cv.detail(cv.rect(32, close_y, 32, 108) & torso, add=-0.12)
        for by in (close_y + 5, close_y + 16):
            cv.paint(cv.rect(33, by, 33, by), "gold" if st in ("uniform", "double") else "ink", 0.6, outline=0.0)
    elif st == "turtleneck" and p.get("blazer"):
        cv.paint(cv.rect(24, 62, 40, 108), shirt, cv.vgrad(62, 104, 0.32, 0.2), outline=0.0)
    elif st == "leatherjacket":
        cv.paint(cv.poly([(27, 58), (37, 58), (35, 108), (29, 108)]) & low, shirt, 0.55, outline=0.0)
    elif st == "fieldjacket":
        for (px, py) in ((16, 76), (40, 76)):
            cv.paint(cv.rect(px, py, px + 8, py + 7), "felt", 0.36, outline=0.0)
    if st in ("uniform", "trench"):
        cv.paint(cv.rect(13, 94, 51, 96), "ink" if st == "uniform" else jacket, 0.3 if st == "uniform" else 0.36, outline=0.0)
        cv.paint(cv.rect(30, 94, 34, 96), "gold", 0.75, outline=0.0)
    # arms resting toward the lap
    sleeve = shirt if st == "denimvest" else jacket
    arms = np.zeros_like(torso)
    for side in (-1, 1):
        pts = [(2, 58), (13, 58), (15, 76), (17, 88), (27, 99), (25, 108), (11, 108), (4, 96), (1, 78)]
        if side > 0:
            pts = [(63 - x, y) for (x, y) in pts]
        a = cv.poly(pts) & (cv.yy >= 62)
        arms |= a
        cv.paint(a, sleeve, cv.vgrad(60, 104, 0.3, 0.18) + (0.05 if side < 0 else -0.04) + lv, outline=0.0)
        edge = a & ~ndimage.binary_erosion(a) & (cv.yy > 64)
        cv.detail(edge, add=-0.12)
    if st == "uniform":
        for side in (-1, 1):
            x = 8 if side < 0 else 55
            cv.paint(cv.rect(x - 1, 70, x + 1, 71), "gold", 0.7, outline=0.0)


def render(name, p):
    cv = Canvas(W, H); cv.ambient = 0.4
    body(cv, p); neck(cv, p)
    lower_body(cv, p)          # after the portrait chest, with no outline, so the seam at row 62 disappears
    head70(cv, p); hair70(cv, p); jewelry(cv, p); eyewear(cv, p); hat(cv, p)
    sil = cv.obj > 0
    edge = sil & ~ndimage.binary_erosion(sil)
    cv.detail(edge & (cv.yy > 58), add=-0.15)
    cv.light(-100, 95, 240, 0.55, gamma=1.1)      # the desk lamp, far left
    cv.light(170, -10, 160, 0.2, gamma=1.0)        # window neon, right
    return cv.render(transparent_bg=True)


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    os.makedirs("out/seated", exist_ok=True)
    ims = []
    for name, p in CAST.items():
        if name in ("courier",):
            continue
        im = render(name, p); im.save(f"out/seated/{name}.png"); ims.append((name, im))
    # preview: some of them in the office chair (run office.py first for this demo)
    if not os.path.exists("out/office_bg.png"):
        print(len(ims), "seated sprites (run office.py for the in-office demo)"); raise SystemExit
    office = Image.open("out/office_bg.png").convert("RGBA"); fg = Image.open("out/office_fg.png").convert("RGBA")
    demo = []
    for name in ("sal", "frankie", "whitaker", "marisol"):
        o = office.copy(); o.alpha_composite(dict(ims)[name], ANCHOR); o.alpha_composite(fg)
        demo.append(o.crop((100, 60, 290, 230)))
    sheet = Image.new("RGBA", (len(demo) * 192, 172), (10, 10, 12, 255))
    for i, d in enumerate(demo): sheet.paste(d, (i * 192 + 1, 1))
    upscale(sheet, 3).save("out/seated_demo_x3.png")
    cols = 8; rows = (len(ims) + cols - 1) // cols
    s2 = Image.new("RGBA", (cols * 66 + 2, rows * 110 + 2), (40, 24, 22, 255))
    for i, (n, im) in enumerate(ims):
        s2.alpha_composite(im, (2 + (i % cols) * 66, 2 + (i // cols) * 110))
    upscale(s2, 2).save("out/seated_sheet_x2.png")
    print(len(ims), "seated sprites")
