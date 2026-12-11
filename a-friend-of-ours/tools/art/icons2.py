"""icons2.py — 32x32 icons for luxury buys, pets, office items and activities (shops, HQ, place panels).

Run:  python3 icons2.py  ->  out/icons/lux_<id>.png, pet_<id>.png, item_<id>.png, act_<id>.png
"""
import os
import numpy as np
from PIL import Image
from scipy import ndimage
from pixelkit import Canvas, upscale


def ring(cv, m): return m & ~ndimage.binary_erosion(m)


def side_car(cv, body_ramp, roof_ramp, x0=2, x1=29, long=False, sporty=False):
    y = 20
    if sporty:
        body = cv.poly([(x0, y + 3), (x0, y - 1), (x0 + 6, y - 2), (x0 + 12, y - 7), (x0 + 19, y - 7), (x0 + 22, y - 2), (x1, y - 1), (x1, y + 3)])
    else:
        body = cv.poly([(x0, y + 3), (x0, y - 2), (x0 + 5, y - 3), (x0 + 8, y - 8), (x1 - 9, y - 8), (x1 - 5, y - 3), (x1, y - 2), (x1, y + 3)])
    cv.paint(body, body_ramp, cv.vgrad(y - 8, y + 3, 0.66, 0.4), outline=0.32)
    roof = cv.poly([(x0 + 9, y - 7), (x1 - 10, y - 7), (x1 - 7, y - 3), (x0 + 6, y - 3)]) if not sporty else cv.poly([(x0 + 13, y - 6), (x0 + 18, y - 6), (x0 + 21, y - 3), (x0 + 10, y - 3)])
    cv.paint(roof, roof_ramp, 0.3, outline=0.0)
    cv.paint(cv.poly([(x0 + 10, y - 6), (x1 - 11, y - 6), (x1 - 8, y - 4), (x0 + 8, y - 4)]) if not sporty else cv.poly([(x0 + 14, y - 5), (x0 + 18, y - 5), (x0 + 20, y - 4), (x0 + 12, y - 4)]), "cyan", 0.5, outline=0.0)
    cv.paint(cv.rect(x0, y, x1, y), "silver", 0.85, outline=0.0)
    for wx in (x0 + 4, x1 - 8):
        cv.paint(cv.ellipse(wx, y + 1, wx + 5, y + 6), "ink", 0.25, outline=0.3)
        cv.paint(cv.ellipse(wx + 2, y + 3, wx + 3, y + 4), "silver", 0.75, outline=0.0)
    cv.paint(cv.rect(x1, y - 2, x1, y - 1), "amber", 0.9, emissive=True, outline=0.0)


# ---------------- luxury
def lux_car_sedan(cv): side_car(cv, "cream", "wood")
def lux_car_coupe(cv): side_car(cv, "red", "ink", sporty=True)
def lux_car_limo(cv):
    side_car(cv, "night", "ink", x0=0, x1=31)
    cv.paint(cv.rect(14, 13, 15, 19), "ink", 0.3, outline=0.0)


def lux_suit_tailored(cv):
    cv.paint(cv.line([(16, 2), (16, 5)]) | cv.line([(8, 8), (16, 5), (24, 8)]), "silver", 0.6, outline=0.2)
    jacket = cv.poly([(7, 9), (25, 9), (27, 29), (5, 29)])
    cv.paint(jacket, "wood", cv.hgrad(5, 27, 0.6, 0.35), outline=0.32)
    cv.paint(cv.poly([(13, 9), (19, 9), (17, 20), (15, 20)]), "cream", 0.85, outline=0.2)
    cv.paint(cv.poly([(15, 10), (17, 10), (18, 18), (16, 21), (14, 18)]), "red", 0.55, outline=0.15)
    for s in (-1, 1):
        cv.paint(cv.poly([(16 - 3 * s, 9), (16 - 9 * s, 9), (16 - 10 * s, 16), (16 - 2 * s, 21)]), "wood", 0.42, outline=0.2)
    cv.paint(cv.poly([(20, 17), (24, 17), (23, 15), (21, 15)]), "cream", 0.9, outline=0.1)


def lux_watch_gold(cv):
    cv.paint(cv.rect(12, 1, 19, 30), "gold", cv.hgrad(12, 19, 0.75, 0.45), outline=0.3)
    for y in range(3, 30, 3): cv.detail(cv.rect(12, y, 19, y), add=-0.15)
    face = cv.ellipse(7, 8, 24, 23)
    cv.paint(face, "gold", cv.sphere(12, 12, 10, 10, base=0.4, k=0.6), outline=0.32)
    cv.paint(cv.ellipse(10, 11, 21, 20), "cream", 0.88, outline=0.0)
    cv.paint(cv.line([(15.5, 15.5), (15.5, 12)]) | cv.line([(15.5, 15.5), (19, 16)]), "ink", 0.25, outline=0.0)
    cv.px(11, 12, "#fff0bc")


def lux_rings(cv):
    for (x, y, stone) in ((3, 10, "red"), (14, 12, None)):
        band = cv.ellipse(x, y, x + 14, y + 14) & ~cv.ellipse(x + 3, y + 3, x + 11, y + 11)
        cv.paint(band, "gold", cv.sphere(x + 4, y + 3, 9, 9, base=0.35, k=0.6), outline=0.32)
        if stone:
            cv.paint(cv.rrect(x + 4, y - 4, x + 10, y + 2, 1), "gold", 0.6, outline=0.3)
            cv.paint(cv.rect(x + 5, y - 3, x + 9, y + 1), stone, 0.6, outline=0.0); cv.px(x + 5, y - 3, "#e48b5e")


def lux_yacht(cv):
    cv.paint(cv.rect(0, 24, 31, 31), "night", 0.4 + 0.1 * ((cv.xx.astype(int) + cv.yy.astype(int)) % 4 == 0), outline=0.0)
    hull = cv.poly([(1, 18), (31, 18), (27, 25), (5, 25)])
    cv.paint(hull, "cream", cv.vgrad(18, 25, 0.9, 0.6), outline=0.32)
    cv.paint(cv.rect(2, 21, 29, 21), "night", 0.5, outline=0.0)
    cv.paint(cv.poly([(8, 18), (24, 18), (22, 13), (11, 13)]), "cream", 0.8, outline=0.3)
    cv.paint(cv.rect(12, 14, 20, 15), "cyan", 0.5, outline=0.0)
    cv.paint(cv.poly([(14, 13), (19, 13), (18, 9), (15, 9)]), "cream", 0.72, outline=0.3)
    cv.paint(cv.rect(16, 4, 16, 9), "silver", 0.6, outline=0.0)


def lux_plane(cv):
    body = cv.poly([(2, 16), (6, 13), (26, 13), (30, 15), (26, 18), (6, 18)])
    cv.paint(body, "cream", cv.vgrad(13, 18, 0.92, 0.65), outline=0.32)
    cv.paint(cv.rect(6, 16, 26, 16), "red", 0.6, outline=0.0)
    cv.paint(cv.poly([(12, 17), (20, 17), (14, 26), (10, 26)]), "silver", 0.6, outline=0.3)
    cv.paint(cv.poly([(3, 14), (6, 14), (5, 7), (2, 7)]), "red", 0.55, outline=0.3)
    for wx in range(10, 24, 3): cv.paint(cv.rect(wx, 14, wx + 1, 14), "night", 0.5, outline=0.0)
    cv.paint(cv.poly([(26, 13), (29, 14), (27, 15)]), "cyan", 0.55, outline=0.0)


# ---------------- pets
def pet_dobermans(cv):
    head = cv.poly([(6, 14), (10, 8), (16, 7), (22, 10), (29, 14), (29, 18), (20, 19), (14, 24), (8, 22)])
    cv.paint(head, "ink", cv.sphere(14, 10, 14, 10, base=0.28, k=0.6), outline=0.3)
    cv.paint(cv.poly([(10, 9), (11, 1), (15, 8)]) | cv.poly([(14, 8), (16, 0), (19, 8)]), "ink", 0.35, outline=0.3)
    cv.paint(cv.poly([(20, 16), (29, 15), (29, 18), (21, 19)]) | cv.ellipse(15, 10, 19, 13), "wood", 0.55, outline=0.0)
    cv.paint(cv.rect(17, 11, 18, 11), "ink", 0.1, outline=0.0); cv.px(17, 11, "#efe3c2")
    cv.paint(cv.rect(28, 14, 29, 15), "ink", 0.1, outline=0.0)
    cv.paint(cv.rect(9, 24, 17, 25), "red", 0.55, outline=0.2)                  # collar
    cv.paint(cv.rect(13, 25, 14, 26), "gold", 0.85, outline=0.0)


def pet_parrot(cv):
    """African grey (the best talker), same bird as the one on the visitor's chair."""
    cv.paint(cv.rect(3, 26, 28, 27), "wood", 0.5, outline=0.3)                    # perch
    cv.paint(cv.poly([(16, 22), (21, 22), (22, 31), (17, 31)]), "red", cv.vgrad(22, 31, 0.6, 0.4), outline=0.25)   # red tail
    body = cv.ellipse(9, 9, 23, 27)
    cv.paint(body, "gray", cv.sphere(12, 13, 10, 12, lx=-0.6, ly=-0.5, base=0.42, k=0.42), outline=0.3)
    cv.detail(body & (((cv.xx.astype(int) * 2 + cv.yy.astype(int) * 3) % 5) == 0) & cv.rect(0, 14, 32, 32), add=-0.06)
    wing = cv.ellipse(14, 12, 24, 27)
    cv.paint(wing, "gray", cv.sphere(16, 15, 8, 10, lx=-0.6, ly=-0.5, base=0.3, k=0.32), outline=0.28)
    for k in range(3):
        cv.detail(cv.line([(16 + k * 2, 18), (19 + k * 2, 26)]) & wing, add=-0.08)
    head = cv.ellipse(6, 2, 19, 15)
    cv.paint(head, "gray", cv.sphere(9, 5, 8, 8, lx=-0.6, ly=-0.6, base=0.5, k=0.36), outline=0.3)
    cv.paint(cv.ellipse(7, 5, 13, 11), "cream", 0.88, outline=0.0)                # bare white face
    cv.paint(cv.rect(9, 7, 10, 8), "blond", 0.9, outline=0.0); cv.px(9, 7, "#0b0b0e")
    beak = cv.poly([(7, 8), (3, 9), (2, 12), (4, 14), (6, 12), (7, 11)])
    cv.paint(beak, "ink", 0.32, outline=0.25)
    cv.detail(cv.rect(3, 9, 5, 9), add=0.25)
    cv.paint(cv.rect(11, 25, 13, 27) | cv.rect(17, 25, 19, 27), "gray", 0.2, outline=0.15)   # feet


def pet_crocodile(cv):
    cv.paint(cv.rect(0, 20, 31, 31), "night", 0.38 + 0.08 * ((cv.xx.astype(int) // 3 + cv.yy.astype(int)) % 3 == 0), outline=0.0)
    head = cv.poly([(2, 19), (8, 14), (30, 15), (31, 19), (28, 21), (4, 22)])
    cv.paint(head, "felt", cv.vgrad(14, 22, 0.55, 0.3), outline=0.32)
    for bx in range(10, 28, 3): cv.detail(cv.rect(bx, 15, bx + 1, 15), add=0.12)
    cv.paint(cv.ellipse(7, 11, 12, 15), "felt", 0.5, outline=0.25)
    cv.paint(cv.rect(9, 12, 10, 13), "amber", 0.9, outline=0.0); cv.px(9, 12, "#0b0b0b")
    for tx in range(12, 29, 3): cv.paint(cv.rect(tx, 19, tx, 20), "cream", 0.9, outline=0.0)


def big_cat(cv, ramp, stripes=False, cub=False):
    """Front view, grounded: broad head, eyes under a brow, tear marks, big nose pad, whisker pads, no smile."""
    if cub:
        ears = cv.ellipse(3, 4, 12, 13) | cv.ellipse(20, 4, 29, 13)
        head = cv.poly([(8, 8), (13, 6), (19, 6), (24, 8), (28, 14), (28, 20), (24, 26), (18, 29), (14, 29), (8, 26), (4, 20), (4, 14)])
    else:
        ears = cv.ellipse(3, 2, 11, 10) | cv.ellipse(21, 2, 29, 10)
        head = cv.poly([(7, 6), (12, 4), (20, 4), (25, 6), (29, 13), (31, 19), (26, 25), (20, 29), (12, 29), (6, 25), (1, 19), (3, 13)])
    if stripes:
        cv.paint(ears, "ink", 0.34, outline=0.3)
        cv.detail(cv.ellipse(5, 4, 9, 8) | cv.ellipse(23, 4, 27, 8), ramp="cream", level=0.7)
    else:
        cv.paint(ears, ramp, 0.3, outline=0.3)
        cv.detail(cv.ellipse(6, 7, 10, 11) | cv.ellipse(22, 7, 26, 11), ramp="wood", level=0.32)
    cv.paint(head, ramp, cv.sphere(12, 11, 15, 15, lx=-0.5, ly=-0.6, base=0.36, k=0.36), outline=0.32)
    if stripes:
        cv.detail((cv.poly([(1, 18), (7, 19), (10, 27), (6, 25)]) | cv.poly([(31, 18), (25, 19), (22, 27), (26, 25)])) & head, ramp="cream", level=0.68)
        cv.detail(cv.rect(8, 10, 13, 11) | cv.rect(19, 10, 24, 11), ramp="cream", level=0.78)
    else:
        rng = np.random.default_rng(3)
        for _ in range(9):
            x, y = int(rng.integers(9, 23)), int(rng.integers(8, 13))
            cv.detail(cv.rect(x, y, x, y) & head, add=-0.07)
    cv.paint(cv.rect(15, 8, 17, 18) & head, ramp, 0.5, outline=0.0)              # nose bridge
    pads = cv.ellipse(10, 18, 16, 24) | cv.ellipse(16, 18, 22, 24)
    cv.paint(pads, "cream", cv.vgrad(18, 24, 0.86, 0.68), outline=0.0)
    for (x, y) in ((12, 20), (13, 22), (11, 22), (20, 20), (19, 22), (21, 22)):
        cv.px(x, y, "#857a68")
    cv.paint(cv.rect(13, 24, 19, 27) & head, "cream", 0.72, outline=0.0)                    # chin
    nose = cv.poly([(13, 17), (19, 17), (17, 20), (15, 20)])
    cv.paint(nose, "red", 0.45 if stripes else 0.36, outline=0.0)
    cv.detail(cv.rect(15, 20, 17, 20), ramp="red", level=0.15)
    cv.paint(cv.line([(16, 20), (16, 22)]) | cv.line([(11, 24), (15, 23)]) | cv.line([(17, 23), (21, 24)]), "ink", 0.3, outline=0.0)
    for s_ in (-1, 1):                                                                      # eyes + tear marks
        e0 = 9 if s_ < 0 else 19
        cv.paint(cv.rect(e0, 13, e0 + 4, 14), "ink", 0.12, outline=0.0)
        cv.paint(cv.rect(e0 + 1, 13, e0 + 3, 13), "amber" if not cub else "night", 0.82 if not cub else 0.55, outline=0.0)
        cv.px(e0 + (3 if s_ < 0 else 1), 13, "#0b0b0e")
        cv.paint(cv.line([(16 + s_ * 3, 15), (16 + s_ * 2, 18)]), "ink" if stripes else "wood", 0.25, outline=0.0)
    if stripes:
        marks = [((15, 4), (15, 7)), ((17, 4), (17, 7)), ((12, 5), (13, 8)), ((20, 5), (19, 8)), ((8, 7), (11, 9)), ((24, 7), (21, 9)),
                 ((2, 15), (7, 16)), ((2, 19), (7, 20)), ((4, 23), (8, 22)), ((30, 15), (25, 16)), ((30, 19), (25, 20)), ((28, 23), (24, 22))]
        for a_, b_ in marks:
            cv.detail(cv.line([a_, b_]) & head, ramp="ink", level=0.28)


def pet_lion_cub(cv): big_cat(cv, "blond", cub=True)
def pet_tiger(cv): big_cat(cv, "amber", stripes=True)


# ---------------- office items
def item_desk_oak(cv):
    top = cv.rect(1, 9, 30, 12)
    cv.paint(top, "wood", 0.62, outline=0.3)
    body = cv.rect(2, 13, 29, 27)
    cv.paint(body, "wood", cv.vgrad(13, 27, 0.5, 0.32), outline=0.3)
    for (x0, x1) in ((3, 11), (20, 28)):
        for y0 in (14, 19, 24):
            d = cv.rect(x0, y0, x1, y0 + 3)
            cv.detail(ring(cv, d), add=-0.12); cv.paint(cv.rect((x0 + x1) // 2, y0 + 1, (x0 + x1) // 2 + 1, y0 + 1), "gold", 0.8, outline=0.0)
    cv.paint(cv.rect(3, 4, 9, 8), "felt", 0.55, outline=0.2); cv.paint(cv.rect(22, 5, 27, 8), "cream", 0.8, outline=0.2)


def item_safe(cv):
    box = cv.rrect(4, 3, 27, 29, 2)
    cv.paint(box, "gray", cv.sphere(10, 8, 18, 20, base=0.32, k=0.5), outline=0.32)
    cv.detail(ring(cv, cv.rect(7, 6, 24, 26)), add=-0.12)
    dial = cv.ellipse(11, 11, 20, 20)
    cv.paint(dial, "silver", cv.sphere(14, 13, 5, 5, base=0.4, k=0.6), outline=0.3)
    for a in np.linspace(0, 2 * np.pi, 9)[:-1]:
        cv.px(int(15.5 + 3.5 * np.cos(a)), int(15.5 + 3.5 * np.sin(a)), "#1f2029")
    cv.paint(cv.rect(21, 14, 23, 18), "silver", 0.6, outline=0.2)
    cv.paint(cv.rect(6, 29, 9, 30) | cv.rect(22, 29, 25, 30), "ink", 0.3, outline=0.0)


def item_bodyguard(cv):
    cv.paint(cv.poly([(3, 31), (6, 20), (12, 17), (20, 17), (26, 20), (29, 31)]), "ink", 0.35, outline=0.3)
    cv.paint(cv.poly([(14, 17), (18, 17), (17, 27), (15, 27)]), "cream", 0.75, outline=0.0)
    cv.paint(cv.rect(15, 18, 16, 26), "ink", 0.2, outline=0.0)
    cv.paint(cv.ellipse(10, 3, 22, 18), "skinA", cv.sphere(13, 7, 8, 8, base=0.35, k=0.6), outline=0.3)
    cv.paint(cv.ellipse(10, 2, 22, 9) & cv.rect(0, 0, 31, 7), "hair", 0.25, outline=0.2)
    cv.paint(cv.rect(11, 10, 21, 12), "ink", 0.2, outline=0.0)                      # sunglasses
    cv.px(12, 10, "#5a6170"); cv.px(18, 10, "#5a6170")
    cv.paint(cv.line([(21, 12), (24, 16), (23, 20)]), "silver", 0.7, outline=0.0)   # earpiece wire


def item_drawer_gun(cv):            # implied only: a half-open drawer and its shadow
    cv.paint(cv.rect(2, 6, 29, 14), "wood", 0.55, outline=0.3)
    drawer = cv.poly([(4, 14), (27, 14), (30, 25), (1, 25)])
    cv.paint(drawer, "wood", cv.vgrad(14, 25, 0.45, 0.3), outline=0.32)
    cv.paint(cv.poly([(6, 15), (25, 15), (27, 21), (4, 21)]), "ink", 0.12, outline=0.0)
    cv.paint(cv.rect(13, 22, 18, 23), "gold", 0.8, outline=0.0)
    cv.paint(cv.rect(9, 16, 20, 18), "ink", 0.25, outline=0.0)                     # wrapped cloth bundle
    cv.paint(cv.rect(9, 16, 20, 16), "red", 0.32, outline=0.0)


def item_family_portrait(cv):
    frame = cv.rect(3, 3, 28, 28)
    cv.paint(frame, "gold", cv.sphere(8, 6, 20, 20, base=0.38, k=0.5), outline=0.32)
    cv.paint(cv.rect(6, 6, 25, 25), "cream", cv.vgrad(6, 25, 0.62, 0.45), outline=0.2)
    for (x, y, r, rp) in ((10, 13, 3, "wood"), (16, 11, 3, "ink"), (21, 14, 2, "wood"), (14, 16, 2, "hair")):
        cv.paint(cv.ellipse(x - r, y - r, x + r, y + r), "skinA", 0.5, outline=0.1)
        cv.paint(cv.ellipse(x - r - 1, y + r, x + r + 1, y + r + 8) & cv.rect(6, 6, 25, 25), rp, 0.35, outline=0.1)


def item_jukebox(cv):
    body = cv.poly([(5, 30), (5, 13), (8, 6), (16, 3), (24, 6), (27, 13), (27, 30)])
    cv.paint(body, "wood", cv.hgrad(5, 27, 0.55, 0.32), outline=0.32)
    arch = cv.ellipse(8, 5, 24, 21) & ~cv.ellipse(11, 8, 21, 18)
    cv.paint(arch, "amber", 0.8, emissive=True, outline=0.0)
    cv.paint(cv.ellipse(11, 8, 21, 18) & cv.rect(0, 0, 31, 17), "cyan", 0.55, emissive=True, outline=0.0)
    cv.paint(cv.rect(9, 19, 23, 24), "silver", 0.6, outline=0.2)
    for x in range(10, 23, 2): cv.paint(cv.rect(x, 20, x, 23), "ink", 0.3, outline=0.0)
    cv.paint(cv.rect(7, 25, 9, 30) | cv.rect(23, 25, 25, 30), "pink", 0.8, emissive=True, outline=0.0)


def item_aquarium(cv):
    tank = cv.rect(2, 7, 29, 23)
    cv.paint(tank, "cyan", cv.vgrad(7, 23, 0.55, 0.3), outline=0.32)
    cv.paint(cv.rect(2, 7, 29, 8), "silver", 0.6, outline=0.0)
    for (x, y, rp) in ((8, 12, "amber"), (18, 16, "red"), (23, 11, "amber")):
        cv.paint(cv.ellipse(x, y, x + 4, y + 2) | cv.poly([(x, y + 1), (x - 2, y - 1), (x - 2, y + 3)]), rp, 0.7, outline=0.0)
    for x in (5, 13, 26): cv.paint(cv.line([(x, 23), (x + 1, 17), (x, 14)]), "felt", 0.55, outline=0.0)
    cv.paint(cv.rect(2, 21, 29, 23), "blond", 0.5, outline=0.0)
    cv.paint(cv.rect(4, 24, 27, 30), "wood", 0.4, outline=0.3)
    cv.px(6, 10, "#fbf6e8"); cv.px(20, 9, "#fbf6e8")


def item_hifi_stereo(cv):
    for x0 in (1, 24):
        sp = cv.rect(x0, 8, x0 + 6, 29)
        cv.paint(sp, "wood", 0.45, outline=0.3)
        for cy in (13, 22): cv.paint(cv.ellipse(x0 + 1, cy - 3, x0 + 5, cy + 1), "ink", 0.3, outline=0.0)
    cv.paint(cv.rect(9, 18, 22, 25), "silver", cv.vgrad(18, 25, 0.7, 0.45), outline=0.3)
    cv.paint(cv.rect(10, 19, 17, 21), "cyan", 0.6, emissive=True, outline=0.0)
    cv.paint(cv.rect(19, 20, 20, 21), "ink", 0.35, outline=0.0)
    cv.paint(cv.rect(9, 13, 22, 17), "wood", 0.55, outline=0.3)
    cv.paint(cv.ellipse(10, 11, 18, 15), "ink", 0.3, outline=0.2); cv.paint(cv.rect(13, 13, 14, 13), "red", 0.6, outline=0.0)


# ---------------- activities
def act_therapist(cv):
    seat = cv.poly([(2, 22), (25, 22), (29, 18), (29, 25), (2, 26)])
    cv.paint(cv.poly([(2, 22), (4, 13), (9, 12), (10, 21)]), "red", 0.42, outline=0.3)
    cv.paint(seat, "red", cv.vgrad(18, 26, 0.55, 0.32), outline=0.32)
    cv.paint(cv.rect(3, 26, 4, 29) | cv.rect(27, 26, 28, 29), "wood", 0.4, outline=0.0)
    cv.paint(cv.rect(19, 4, 27, 14), "cream", 0.85, outline=0.3)
    for y in (7, 9, 11): cv.paint(cv.rect(21, y, 25, y), "night", 0.4, outline=0.0)


def act_club_night(cv):
    for r in range(4):
        for c in range(4):
            rp = ["pink", "cyan", "amber", "red"][(r + c) % 4]
            cv.paint(cv.rect(2 + c * 7, 4 + r * 7, 7 + c * 7, 9 + r * 7), rp, 0.75 if (r * 3 + c) % 3 else 0.45, emissive=True, outline=0.2)


def act_steam_room(cv):
    cv.paint(cv.rect(2, 22, 29, 27), "wood", 0.5, outline=0.3)
    cv.paint(cv.rect(4, 27, 6, 31) | cv.rect(25, 27, 27, 31), "wood", 0.35, outline=0.0)
    for x in (8, 15, 22):
        cv.paint(cv.line([(x, 19), (x - 2, 15), (x, 11), (x - 2, 7), (x, 3)], width=2), "cream", 0.6, outline=0.0)
    cv.paint(cv.rect(10, 20, 21, 22), "cream", 0.9, outline=0.2)


def act_ball_game(cv):
    cv.paint(cv.line([(4, 28), (24, 6)], width=4), "wood", 0.55, outline=0.3)
    ball = cv.ellipse(17, 16, 29, 28)
    cv.paint(ball, "cream", cv.sphere(20, 19, 7, 7, base=0.6, k=0.4), outline=0.3)
    cv.paint(cv.line([(20, 17), (19, 22), (20, 27)]) | cv.line([(26, 17), (27, 22), (26, 27)]), "red", 0.6, outline=0.0)


def act_fishing_trip(cv):
    cv.paint(cv.line([(3, 29), (22, 3)], width=2), "wood", 0.5, outline=0.2)
    cv.paint(cv.line([(22, 3), (27, 16)]), "silver", 0.75, outline=0.0)
    fish = cv.ellipse(16, 16, 30, 24) | cv.poly([(16, 20), (11, 15), (11, 25)])
    cv.paint(fish, "felt", cv.sphere(22, 17, 7, 5, base=0.4, k=0.6), outline=0.3)
    cv.paint(cv.rect(26, 18, 27, 19), "cream", 0.9, outline=0.0); cv.px(27, 18, "#0b0b0b")
    cv.paint(cv.rect(4, 26, 8, 30), "silver", 0.55, outline=0.2)


def act_church(cv):
    glass = cv.rrect(9, 12, 22, 29, 2)
    cv.paint(glass, "red", cv.vgrad(12, 29, 0.7, 0.4), emissive=True, outline=0.32)
    cv.paint(cv.ellipse(13, 3, 18, 12), "amber", 0.9, emissive=True, outline=0.0)
    cv.paint(cv.ellipse(14, 6, 17, 11), "cream", 0.95, emissive=True, outline=0.0)
    cv.paint(cv.rect(15, 11, 15, 13), "ink", 0.3, outline=0.0)
    cv.light(16, 8, 20, 0.35)


def act_family_dinner(cv):
    pot = cv.poly([(4, 13), (27, 13), (25, 28), (6, 28)])
    cv.paint(pot, "gray", cv.hgrad(4, 27, 0.6, 0.35), outline=0.32)
    cv.paint(cv.ellipse(4, 10, 27, 16), "red", cv.sphere(12, 12, 10, 4, base=0.45, k=0.5), outline=0.3)
    cv.paint(cv.rect(1, 15, 4, 17) | cv.rect(27, 15, 30, 17), "gray", 0.45, outline=0.2)
    cv.paint(cv.line([(20, 13), (27, 2)], width=2), "wood", 0.55, outline=0.2)
    for (x, y) in ((10, 6), (14, 4), (12, 2)):
        cv.paint(cv.rect(x, y, x, y + 2), "cream", 0.6, outline=0.0)


def act_shopping(cv):
    bag = cv.poly([(5, 11), (27, 11), (29, 30), (3, 30)])
    cv.paint(bag, "pink", cv.hgrad(3, 29, 0.6, 0.35), outline=0.32)
    cv.paint(cv.ellipse(10, 3, 22, 15) & ~cv.ellipse(12, 5, 20, 15) & cv.rect(0, 0, 31, 11), "gold", 0.7, outline=0.2)
    cv.paint(cv.rect(14, 18, 18, 22), "gold", 0.8, outline=0.2)
    cv.paint(cv.rect(5, 11, 27, 12), "cream", 0.85, outline=0.0)


def act_drinking(cv):                # mature edition only
    glass = cv.poly([(7, 8), (25, 8), (23, 28), (9, 28)])
    cv.paint(glass, "cyan", 0.35, outline=0.32)
    cv.paint(cv.poly([(8, 16), (24, 16), (23, 27), (9, 27)]), "amber", cv.vgrad(16, 27, 0.7, 0.45), outline=0.0)
    cv.paint(cv.rect(12, 13, 17, 17), "cream", 0.85, outline=0.2)
    cv.px(10, 10, "#fbf6e8"); cv.px(10, 11, "#fbf6e8")


def act_card_night(cv):              # mature edition only
    for i, (dx, rot) in enumerate(((-6, -0.35), (0, 0.0), (6, 0.35))):
        cx, cy = 16 + dx, 18
        c, s = np.cos(rot), np.sin(rot)
        pts = [(cx + x * c - y * s, cy + x * s + y * c) for x, y in ((-6, -9), (6, -9), (6, 9), (-6, 9))]
        cv.paint(cv.poly(pts), "cream", 0.9, outline=0.32)
        cv.paint(cv.ellipse(cx - 2, cy - 2, cx + 2, cy + 2), "red" if i != 1 else "ink", 0.55, outline=0.0)


GROUPS = {"lux": ["car_sedan", "car_coupe", "car_limo", "suit_tailored", "watch_gold", "rings", "yacht", "plane"],
          "pet": ["dobermans", "parrot", "crocodile", "lion_cub", "tiger"],
          "item": ["desk_oak", "safe", "bodyguard", "drawer_gun", "family_portrait", "jukebox", "aquarium", "hifi_stereo"],
          "act": ["therapist", "club_night", "steam_room", "ball_game", "fishing_trip", "church", "family_dinner", "shopping", "drinking", "card_night"]}


def render(fn):
    cv = Canvas(32, 32); cv.ambient = 0.62; cv.dither[:] = 0.35
    fn(cv)
    cv.light(6, 5, 42, 0.45, gamma=1.2)
    return cv.render(transparent_bg=True)


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    os.makedirs("out/icons", exist_ok=True)
    rows = []
    for g, ids in GROUPS.items():
        row = []
        for i in ids:
            im = render(globals()[f"{g}_{i}"]); im.save(f"out/icons/{g}_{i}.png"); row.append(im)
        rows.append(row)
    sheet = Image.new("RGBA", (10 * 38 + 6, len(rows) * 38 + 6), (21, 22, 28, 255))
    for r, row in enumerate(rows):
        for c, im in enumerate(row): sheet.alpha_composite(im, (6 + c * 38, 6 + r * 38))
    upscale(sheet, 3).save("out/icons2_sheet_x3.png")
    print(sum(len(v) for v in GROUPS.values()), "icons")
