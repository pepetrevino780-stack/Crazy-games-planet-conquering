"""icons.py — 32x32 business icons and 16x16 meter icons (transparent, palette-locked).

Run:  python3 icons.py  ->  out/icons/biz_<id>.png, out/icons/meter_<id>.png, out/icons_sheet_x4.png
"""
import os
import numpy as np
from PIL import Image
from scipy import ndimage
from pixelkit import Canvas, upscale, text_mask


def big_text(cv, s, x, y, k=2):
    small = text_mask(cv, s, 0, 0)
    m = np.zeros_like(small)
    ys, xs = np.nonzero(small)
    for yy, xx in zip(ys, xs):
        m[y + yy * k: y + yy * k + k, x + xx * k: x + xx * k + k] = True
    return m


def ring(cv, mask):
    return mask & ~ndimage.binary_erosion(mask)


# ------------------------------------------------------------------ 32 x 32 businesses
def protection(cv):
    cv.paint(cv.poly([(4, 12), (27, 12), (15.5, 4)]), "cream", 0.55, outline=0.3)                        # open flap
    cv.paint(cv.rect(9, 3, 25, 15), "money", cv.vgrad(3, 15, 0.62, 0.45), outline=0.3)                   # bills
    cv.paint(cv.rect(7, 6, 23, 17), "money", cv.vgrad(6, 17, 0.7, 0.5), outline=0.3)
    cv.detail(ring(cv, cv.rect(8, 7, 22, 16)), add=0.12)
    cv.paint(cv.ellipse(13, 8, 17, 13), "money", 0.42, outline=0.0)
    front = cv.poly([(4, 13), (15.5, 20), (27, 13), (27, 27), (4, 27)])
    cv.paint(front, "cream", cv.vgrad(13, 27, 0.82, 0.62), outline=0.32)
    cv.detail(cv.line([(4, 27), (15.5, 19), (27, 27)]) & front, add=-0.08)


def numbers(cv):
    slip = cv.rect(5, 3, 22, 28)
    cv.paint(slip, "cream", cv.vgrad(3, 28, 0.85, 0.7), outline=0.32)
    for y in (11, 15, 19, 23):
        cv.detail(cv.rect(7, y, 20, y) & slip, add=-0.12)
    cv.paint(text_mask(cv, "427", 8, 5), "red", 0.5, outline=0.0)
    cv.paint(text_mask(cv, "19", 8, 13) | text_mask(cv, "70", 8, 21), "night", 0.35, outline=0.0)
    pencil = cv.line([(15, 29), (27, 13)], width=3)
    cv.paint(pencil, "amber", 0.72, outline=0.3)
    cv.paint(cv.line([(26, 14), (28, 11)], width=3), "pink", 0.55, outline=0.25)                          # eraser
    cv.paint(cv.line([(14, 30), (15, 29)], width=2), "ink", 0.3, outline=0.0)                             # tip


def bar(cv):
    cv.paint(cv.rrect(2, 7, 29, 24, 3), "ink", 0.3, outline=0.3)
    cv.paint(cv.rect(15, 2, 16, 7), "silver", 0.5, outline=0.2)
    t = big_text(cv, "BAR", 5, 10, 2)
    cv.paint(t, "pink", 0.82, emissive=True, outline=0.0)
    cv.detail(ndimage.binary_dilation(t) & ~t & cv.rect(3, 8, 28, 23), ramp="pink", level=0.22)
    cv.paint(cv.rect(6, 26, 25, 27), "cyan", 0.6, emissive=True, outline=0.0)


def social_club(cv):
    cv.paint(cv.rect(5, 1, 26, 30), "gray", cv.vgrad(1, 30, 0.5, 0.3), outline=0.3)                     # frame
    door = cv.rrect(8, 4, 23, 30, 2)
    cv.paint(door, "wood", cv.sphere(12, 10, 16, 24, base=0.28, k=0.5), outline=0.3)
    for r in (cv.rect(10, 15, 21, 21), cv.rect(10, 23, 21, 28)):
        cv.detail(ring(cv, r), add=-0.1)
    cv.paint(cv.rect(11, 8, 20, 11), "ink", 0.15, outline=0.25)                                          # peephole slot
    cv.px(13, 9, "#efe3c2"); cv.px(17, 9, "#efe3c2")
    cv.paint(cv.ellipse(19, 17, 21, 19), "gold", 0.8, outline=0.2)


def nightclub(cv):
    cv.paint(cv.rect(15, 0, 16, 5), "silver", 0.45, outline=0.0)
    ball = cv.ellipse(5, 5, 26, 26)
    cv.paint(ball, "silver", cv.sphere(12, 11, 11, 11, base=0.22, k=0.7), outline=0.3)
    grid = ((cv.xx.astype(int) % 3) == 0) | ((cv.yy.astype(int) % 3) == 0)
    cv.detail(ball & grid, add=-0.14)
    rng = np.random.default_rng(5)
    cols = ["pink", "cyan", "amber"]
    for _ in range(12):
        x, y = int(rng.integers(7, 25)), int(rng.integers(7, 25))
        cell = cv.rect(x - x % 3 + 1, y - y % 3 + 1, x - x % 3 + 2, y - y % 3 + 2) & ball
        cv.detail(cell, ramp=cols[_ % 3], level=0.7, emissive=True)
    for (x, y) in ((10, 9), (21, 13), (13, 21)):
        cv.px(x, y, "#fbf6e8")
    cv.px(27, 4, "#ffd0dc"); cv.px(28, 3, "#ffd0dc"); cv.px(3, 22, "#c4f4f4")


def casino_hotel(cv):
    tower = cv.rect(9, 6, 22, 29)
    cv.paint(tower, "gray", cv.hgrad(9, 22, 0.5, 0.25), outline=0.3)
    cv.paint(cv.rect(7, 26, 24, 29), "gray", 0.35, outline=0.3)
    rng = np.random.default_rng(2)
    for y in range(8, 24, 3):
        for x in range(11, 21, 3):
            lit = rng.random() < 0.6
            cv.paint(cv.rect(x, y, x + 1, y + 1), "amber" if lit else "night", 0.75 if lit else 0.25, emissive=lit, outline=0.0)
    star = cv.poly([(15.5, 0), (17, 3), (20, 3), (17.5, 5), (18.5, 8), (15.5, 6), (12.5, 8), (13.5, 5), (11, 3), (14, 3)])
    cv.paint(star, "gold", 0.85, emissive=True, outline=0.2)
    for x in range(8, 24, 2):
        cv.paint(cv.rect(x, 25, x, 25), "gold", 0.9, emissive=True, outline=0.0)


def counterfeit(cv):
    bill = cv.rect(2, 8, 23, 22)
    cv.paint(bill, "money", cv.vgrad(8, 22, 0.66, 0.5), outline=0.32)
    cv.detail(ring(cv, cv.rect(4, 10, 21, 20)), add=0.12)
    cv.paint(cv.ellipse(9, 11, 15, 19), "money", 0.35, outline=0.0)
    cv.paint(text_mask(cv, "$", 4, 11) | text_mask(cv, "$", 18, 15), "money", 0.85, outline=0.0)
    glass = cv.ellipse(14, 9, 27, 22)
    cv.paint(glass & ~ndimage.binary_erosion(ndimage.binary_erosion(glass)), "silver", 0.7, outline=0.3)
    inner = ndimage.binary_erosion(ndimage.binary_erosion(glass))
    cv.paint(inner, "money", 0.55, outline=0.0)
    cv.paint(big_text(cv, "$", 18, 11, 2) & inner, "money", 0.92, outline=0.0)
    cv.detail(inner & cv.line([(17, 13), (19, 11)]), ramp="cyan", level=0.9)
    cv.paint(cv.line([(25, 21), (30, 27)], width=3), "wood", 0.45, outline=0.3)


def narcotics(cv):          # mature edition only: a taped contraband package, nothing shown inside
    pkg = cv.poly([(4, 11), (24, 8), (28, 12), (28, 24), (8, 27), (4, 23)])
    cv.paint(pkg, "wood", cv.sphere(10, 12, 20, 18, base=0.3, k=0.5), outline=0.32)
    cv.paint(cv.poly([(4, 15), (28, 12), (28, 16), (4, 19)]), "amber", 0.55, outline=0.2)
    cv.paint(cv.poly([(14, 9), (18, 9), (19, 26), (15, 26)]), "amber", 0.5, outline=0.2)
    cv.paint(text_mask(cv, "X", 21, 19), "red", 0.45, outline=0.0)


def laundromat(cv):
    body = cv.rrect(5, 2, 26, 29, 2)
    cv.paint(body, "cream", cv.sphere(10, 8, 20, 24, base=0.55, k=0.35), outline=0.32)
    cv.paint(cv.rect(6, 3, 25, 7), "gray", 0.6, outline=0.0)
    cv.paint(cv.ellipse(7, 4, 9, 6) | cv.ellipse(11, 4, 13, 6), "ink", 0.35, outline=0.0)
    cv.paint(cv.rect(17, 4, 23, 5), "cyan", 0.6, emissive=True, outline=0.0)
    door = cv.ellipse(8, 10, 23, 25)
    cv.paint(door, "silver", 0.62, outline=0.3)
    glass = cv.ellipse(10, 12, 21, 23)
    cv.paint(glass, "cyan", cv.sphere(13, 14, 7, 7, base=0.12, k=0.4), outline=0.2)
    for (x, y) in ((12, 16), (16, 14), (17, 19), (13, 20)):
        cv.paint(cv.rect(x, y, x + 2, y + 1), "money", 0.6, outline=0.0)
    cv.px(12, 13, "#fbf6e8")


def restaurant(cv):
    plate = cv.ellipse(2, 11, 26, 28)
    cv.paint(plate, "cream", 0.85, outline=0.3)
    cv.detail(cv.ellipse(5, 13, 23, 26), add=-0.08)
    pasta = cv.ellipse(7, 13, 21, 24)
    cv.paint(pasta, "blond", cv.sphere(11, 15, 10, 8, base=0.4, k=0.5), outline=0.28)
    for k in range(5):
        cv.detail(cv.ellipse(8 + k * 2, 14 + (k % 2), 14 + k * 2, 20 + (k % 2)) & ~cv.ellipse(9 + k * 2, 15 + (k % 2), 13 + k * 2, 19 + (k % 2)) & pasta, add=-0.12)
    cv.paint(cv.ellipse(10, 14, 17, 19), "red", cv.sphere(12, 15, 5, 4, base=0.3, k=0.5), outline=0.2)
    cv.paint(cv.rect(14, 15, 15, 16), "felt", 0.6, outline=0.0)
    fork = cv.rect(27, 9, 28, 27) | cv.rect(25, 3, 25, 8) | cv.rect(27, 3, 27, 8) | cv.rect(29, 3, 29, 8) | cv.rect(25, 7, 29, 9)
    cv.paint(fork, "silver", cv.hgrad(25, 29, 0.75, 0.45), outline=0.28)


def union_local(cv):
    dome = cv.ellipse(5, 6, 26, 30) & cv.rect(0, 0, 31, 20)
    cv.paint(dome, "blond", cv.sphere(11, 10, 13, 12, base=0.3, k=0.6), outline=0.32)
    ridge = cv.rect(14, 6, 17, 19) & dome
    cv.paint(ridge, "blond", cv.hgrad(14, 17, 0.85, 0.55), outline=0.25)
    cv.paint(cv.rrect(2, 19, 29, 23, 2), "blond", cv.vgrad(19, 23, 0.62, 0.36), outline=0.32)
    cv.paint(cv.ellipse(20, 12, 24, 16), "red", 0.55, outline=0.2)
    cv.px(21, 13, "#fbf6e8")
    cv.paint(cv.rect(6, 25, 25, 27), "gray", 0.4, outline=0.25)                                            # bench edge


def cargo_hijacking(cv):
    crate = cv.rect(3, 7, 28, 28)
    cv.paint(crate, "wood", cv.vgrad(7, 28, 0.6, 0.38), outline=0.32)
    for y in (12, 17, 22):
        cv.detail(cv.rect(4, y, 27, y), add=-0.12)
    cv.detail(cv.line([(5, 26), (26, 9)], width=2), add=0.1)
    for (x, y) in ((3, 7), (25, 7), (3, 25), (25, 25)):
        cv.paint(cv.rect(x, y, x + 3, y + 3), "gray", 0.55, outline=0.2)
    arrow = cv.poly([(15, 13), (19, 17), (17, 17), (17, 21), (13, 21), (13, 17), (11, 17)])
    cv.detail(arrow & crate, add=-0.2)


def border_run(cv):
    dust = cv.ellipse(0, 18, 8, 26) | cv.ellipse(2, 15, 9, 21)
    cv.paint(dust, "cream", 0.38, outline=0.0, dither=0.9)
    body = cv.poly([(3, 23), (3, 18), (8, 17), (11, 12), (21, 12), (25, 17), (31, 18), (31, 23)])
    cv.paint(body, "felt", cv.vgrad(12, 23, 0.65, 0.4), outline=0.32)
    cv.paint(cv.poly([(12, 13), (20, 13), (23, 17), (10, 17)]), "ink", 0.3, outline=0.0)                  # vinyl roof / glass
    cv.paint(cv.poly([(13, 14), (16, 14), (16, 16), (11, 16)]) | cv.poly([(17, 14), (20, 14), (22, 16), (17, 16)]), "cyan", 0.45, outline=0.0)
    cv.paint(cv.rect(3, 20, 31, 20), "silver", 0.8, outline=0.0)                                         # chrome strip
    for x0 in (6, 22):
        w = cv.ellipse(x0, 20, x0 + 6, 26)
        cv.paint(w, "ink", 0.25, outline=0.3)
        cv.paint(cv.ellipse(x0 + 2, 22, x0 + 4, 24), "silver", 0.7, outline=0.0)
    cv.paint(cv.rect(29, 19, 30, 19), "amber", 0.9, emissive=True, outline=0.0)


def gun_running(cv):        # a sealed army ammo can: no weapon on screen
    can = cv.rect(5, 10, 26, 28)
    cv.paint(can, "money", cv.hgrad(5, 26, 0.42, 0.22), outline=0.32)
    cv.paint(cv.rect(4, 8, 27, 12), "money", cv.vgrad(8, 12, 0.55, 0.36), outline=0.3)
    cv.paint(cv.rect(11, 4, 20, 7) & ~cv.rect(13, 5, 18, 7), "gray", 0.45, outline=0.25)
    cv.paint(cv.rect(24, 13, 26, 19), "silver", 0.55, outline=0.2)
    cv.paint(cv.rect(8, 17, 21, 18), "amber", 0.65, outline=0.0)
    cv.paint(cv.rect(8, 21, 16, 21), "amber", 0.55, outline=0.0)


BUSINESS = dict(protection=protection, numbers=numbers, bar=bar, social_club=social_club, nightclub=nightclub,
                casino_hotel=casino_hotel, counterfeit=counterfeit, narcotics=narcotics, laundromat=laundromat,
                restaurant=restaurant, union_local=union_local, cargo_hijacking=cargo_hijacking,
                border_run=border_run, gun_running=gun_running)


# ------------------------------------------------------------------ 16 x 16 meters
def m_cash(cv):
    cv.paint(cv.rect(2, 7, 14, 13), "money", 0.45, outline=0.3)
    cv.paint(cv.rect(1, 4, 13, 10), "money", cv.vgrad(4, 10, 0.72, 0.52), outline=0.3)
    cv.paint(cv.rect(6, 4, 8, 10), "cream", 0.8, outline=0.15)


def m_fear(cv):              # brass knuckles
    rings = cv.rect(0, 0, -1, -1) if False else np.zeros((16, 16), bool)
    for x0 in (0, 4, 8, 12):
        rings |= cv.ellipse(x0, 2, x0 + 3, 7)
    holes = np.zeros((16, 16), bool)
    for x0 in (0, 4, 8, 12):
        holes |= cv.rect(x0 + 1, 4, x0 + 2, 5)
    grip = cv.ellipse(2, 3, 13, 14) & ~cv.ellipse(4, 3, 11, 11) & (cv.yy >= 7)
    cv.paint((rings | cv.rect(0, 6, 15, 8) | grip) & ~holes, "gold", cv.sphere(4, 3, 12, 9, base=0.22, k=0.55), outline=0.32)


def m_respect(cv):
    band = cv.ellipse(2, 5, 13, 15) & ~cv.ellipse(4, 7, 11, 13)
    cv.paint(band, "gold", cv.sphere(5, 7, 7, 6, base=0.35, k=0.6), outline=0.32)
    cv.paint(cv.rrect(5, 1, 10, 6, 1), "gold", 0.62, outline=0.3)
    cv.paint(cv.rect(6, 2, 9, 4), "red", 0.6, outline=0.0)
    cv.px(6, 2, "#e48b5e")


def m_greed(cv):
    for k, (x, y) in enumerate(((2, 9), (5, 6), (3, 3))):
        c = cv.ellipse(x, y, x + 10, y + 5)
        cv.paint(c, "gold", 0.5 + 0.08 * k, outline=0.32)
        cv.detail(cv.rect(x + 2, y + 1, x + 4, y + 1) & c, add=0.2)


def m_anxiety(cv):
    cv.paint(cv.rrect(0, 1, 15, 14, 2), "ink", 0.3, outline=0.3)
    cv.paint(cv.line([(1, 9), (5, 9), (6, 6), (8, 12), (10, 3), (11, 9), (14, 9)]), "red", 0.85, emissive=True, outline=0.0)


def m_cops(cv):
    shield = cv.poly([(2, 2), (8, 0), (13, 2), (13, 8), (8, 15), (2, 8)])
    cv.paint(shield, "silver", cv.sphere(5, 4, 9, 9, base=0.35, k=0.55), outline=0.32)
    cv.paint(cv.ellipse(5, 4, 10, 9), "night", 0.4, outline=0.2)
    cv.paint(cv.rect(7, 5, 8, 8), "gold", 0.8, outline=0.0)


def m_vice(cv):
    for x0 in (0, 8):
        r = cv.ellipse(x0, 5, x0 + 7, 13) & ~cv.ellipse(x0 + 2, 7, x0 + 5, 11)
        cv.paint(r, "silver", cv.sphere(x0 + 2, 6, 6, 6, base=0.35, k=0.55), outline=0.32)
    cv.paint(cv.rect(6, 3, 9, 4) | cv.rect(6, 5, 6, 5) | cv.rect(9, 5, 9, 5), "silver", 0.55, outline=0.25)


def m_da(cv):
    cv.paint(cv.rect(1, 12, 10, 14), "wood", 0.45, outline=0.3)                                         # sound block
    cv.paint(cv.line([(7, 8), (14, 14)], width=2), "wood", 0.55, outline=0.3)                           # handle
    head = cv.poly([(1, 5), (6, 0), (10, 4), (5, 9)])
    cv.paint(head, "wood", cv.sphere(4, 3, 6, 6, base=0.3, k=0.55), outline=0.32)
    cv.detail(cv.line([(2, 4), (5, 1)]) & head, ramp="gold", level=0.7)


def m_feds(cv):
    cv.paint(cv.rrect(0, 2, 15, 13, 1), "ink", 0.3, outline=0.3)
    cv.paint(cv.rect(1, 3, 6, 12), "cream", 0.75, outline=0.15)
    for y in (5, 7, 9):
        cv.detail(cv.rect(2, y, 5, y), add=-0.3)
    badge = cv.poly([(8, 4), (11, 3), (14, 4), (14, 8), (11, 12), (8, 8)])
    cv.paint(badge, "gold", cv.sphere(10, 5, 5, 5, base=0.35, k=0.55), outline=0.3)
    cv.paint(cv.rect(10, 6, 12, 8), "gold", 0.4, outline=0.0)


METERS = dict(cash=m_cash, fear=m_fear, respect=m_respect, greed=m_greed, anxiety=m_anxiety,
              cops=m_cops, vice=m_vice, da=m_da, feds=m_feds)


def render(fn, size):
    cv = Canvas(size, size); cv.ambient = 0.62
    cv.dither[:] = 0.35
    fn(cv)
    cv.light(size * 0.2, size * 0.15, size * 1.3, 0.45, gamma=1.2)
    return cv.render(transparent_bg=True)


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    os.makedirs("out/icons", exist_ok=True)
    biz = [(k, render(f, 32)) for k, f in BUSINESS.items()]
    met = [(k, render(f, 16)) for k, f in METERS.items()]
    for k, im in biz: im.save(f"out/icons/biz_{k}.png")
    for k, im in met: im.save(f"out/icons/meter_{k}.png")
    # preview on a UI-like dark panel
    sheet = Image.new("RGBA", (7 * 40 + 8, 2 * 40 + 34), (21, 22, 28, 255))
    for i, (k, im) in enumerate(biz):
        sheet.alpha_composite(im, (8 + (i % 7) * 40, 8 + (i // 7) * 40))
    for i, (k, im) in enumerate(met):
        sheet.alpha_composite(im, (8 + i * 30, 2 * 40 + 12))
    upscale(sheet, 4).save("out/icons_sheet_x4.png")
    print(len(biz), "business icons,", len(met), "meter icons")
