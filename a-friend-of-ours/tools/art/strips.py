"""strips.py — Cookie Clicker-style racket strips: every copy you own appears as a little sprite on its own street.

For each racket: a tileable background (96 x 40) and 2-4 sprite variants standing on the strip's baseline (y 37).
The game tiles the background across the row and places copy i at
    x = pad + i * spacing + jitter(i),   y = baseline - h + jitterY(i),   variant = hash(i) % variants
(seeded by the copy index, so the street never reshuffles), draws copies left to right (people back to front by y),
and when the row is full shows "xN" at the right end. A new copy pops in (short bounce). Milestone badges
(1, 10, 25, 50 owned = upgrade tiers) sit at the strip's left end, with the multiplier written by the game.

Outputs: out/strips/sheet.png + sheet.atlas.json (frames and placement rules), out/strips_preview_x2.png
Run:  python3 strips.py
"""
import json, os
import numpy as np
from PIL import Image
from pixelkit import Canvas, upscale
from scenes import text

SH, BASE, TW = 40, 37, 96          # strip height, baseline (ground contact), background tile width


def cvs(w, h, amb=0.62):
    cv = Canvas(w, h); cv.ambient = amb
    return cv


def lit(cv, night=True):
    cv.light(-12, -14, 150, 0.55 if night else 0.75, gamma=1.2)
    return cv.render(transparent_bg=True)


# =========================================================== backgrounds (tileable, 96 x 40)
def bg_street(kind="flats"):
    cv = cvs(TW, SH, 0.5)
    sky = {"flats": ("night", 0.16), "midtown": ("night", 0.12), "docks": ("night", 0.2)}[kind]
    cv.paint(cv.rect(0, 0, TW - 1, 12), sky[0], cv.vgrad(0, 12, sky[1], sky[1] + 0.1), emissive=True, outline=0.0, dither=0.8)
    rng = np.random.default_rng(3)
    for x0 in range(0, TW, 16):                                                       # far rooftops, period 96
        h = int(rng.integers(3, 9))
        cv.paint(cv.rect(x0, 12 - h, x0 + 15, 12), "ink", 0.3, emissive=True, outline=0.0)
        for wx in range(x0 + 2, x0 + 14, 4):
            if rng.random() < 0.35:
                cv.paint(cv.rect(wx, 12 - h + 2, wx, 12 - h + 2), "amber", 0.7, emissive=True, outline=0.0)
    wall = cv.rect(0, 12, TW - 1, 33)
    ramp = {"flats": "red", "midtown": "night", "docks": "gray"}[kind]
    cv.paint(wall, ramp, 0.2 if kind != "docks" else 0.3, outline=0.0, dither=0.5)
    cv.detail(wall & (((cv.yy - 12) % 3) == 0), add=-0.05)
    cv.detail(wall & ((((cv.xx + ((cv.yy - 12) // 3) % 2 * 3)) % 6) == 0), add=-0.04)
    if kind == "midtown":                                                              # neon spill on the wet wall
        for x in range(10, TW, 32):
            cv.detail(cv.rect(x, 14, x + 1, 31) & ((cv.yy % 2) == 0), ramp="pink", level=0.35)
            cv.detail(cv.rect(x + 14, 18, x + 15, 31) & ((cv.yy % 2) == 1), ramp="cyan", level=0.35)
    cv.paint(cv.rect(0, 34, TW - 1, 37), "gray", cv.vgrad(34, 37, 0.42, 0.34), outline=0.0)          # sidewalk
    for x in range(0, TW, 12):
        cv.detail(cv.rect(x, 34, x, 37), add=-0.08)
    cv.paint(cv.rect(0, 38, TW - 1, 38), "gray", 0.55, outline=0.0)                                     # curb
    cv.paint(cv.rect(0, 39, TW - 1, 39), "night", 0.15, outline=0.0)
    return lit(cv)


def bg_corner():
    """A plain brick corner: one dim candy-store window and a lamppost, so the runners read as the subject."""
    cv = cvs(TW, SH, 0.45)
    cv.paint(cv.rect(0, 0, TW - 1, 33), "wood", 0.2, outline=0.0, dither=0.5)
    cv.detail(cv.rect(0, 0, TW - 1, 33) & ((cv.yy % 3) == 0), add=-0.05)
    cv.detail(cv.rect(0, 0, TW - 1, 33) & ((((cv.xx + ((cv.yy // 3) % 2) * 3)) % 6) == 0), add=-0.04)
    cv.paint(cv.rect(54, 12, 78, 26), "amber", cv.vgrad(12, 26, 0.36, 0.26), emissive=True, outline=0.25, dither=0.7)
    cv.paint(cv.rect(54, 9, 78, 11), "felt", 0.3, outline=0.2)
    cv.paint(cv.rect(14, 4, 14, 33), "ink", 0.3, outline=0.0)                                         # lamppost
    cv.paint(cv.rect(11, 3, 17, 5), "ink", 0.3, outline=0.0)
    cv.paint(cv.rect(12, 5, 16, 6), "cream", 0.9, emissive=True, outline=0.0)
    cv.light(14, 8, 30, 0.35)
    cv.paint(cv.rect(0, 34, TW - 1, 37), "gray", cv.vgrad(34, 37, 0.42, 0.34), outline=0.0)
    for x in range(0, TW, 12):
        cv.detail(cv.rect(x, 34, x, 37), add=-0.08)
    cv.paint(cv.rect(0, 38, TW - 1, 39), "gray", 0.5, outline=0.0)
    return lit(cv)


def bg_basement():
    cv = cvs(TW, SH, 0.35)
    cv.paint(cv.rect(0, 0, TW - 1, 31), "gray", cv.vgrad(0, 31, 0.2, 0.28), outline=0.0, dither=0.6)
    for x in range(0, TW, 24):
        cv.detail(cv.rect(x, 0, x, 31), add=-0.06)
    cv.paint(cv.rect(0, 3, TW - 1, 4), "silver", 0.35, outline=0.1)                                     # pipe
    for x in range(24, TW, 48):
        cv.paint(cv.rect(x, 0, x, 6), "ink", 0.3, outline=0.0)
        cv.paint(cv.ellipse(x - 2, 6, x + 2, 10), "cream", 0.95, emissive=True, outline=0.0)
        cv.light(x, 10, 34, 0.6, gamma=1.3)
    cv.paint(cv.rect(0, 32, TW - 1, 39), "gray", cv.vgrad(32, 39, 0.3, 0.22), outline=0.0, dither=0.6)
    return lit(cv)


def bg_alley():
    cv = cvs(TW, SH, 0.35)
    cv.paint(cv.rect(0, 0, TW - 1, 33), "red", 0.16, outline=0.0, dither=0.5)
    cv.detail(cv.rect(0, 0, TW - 1, 33) & ((cv.yy % 3) == 0), add=-0.05)
    for x in range(10, TW, 48):
        for k in range(3):
            cv.paint(cv.rect(x, 6 + k * 9, x + 20, 6 + k * 9), "ink", 0.3, outline=0.0)
            cv.paint(cv.line([(x + 2, 7 + k * 9), (x + 18, 14 + k * 9)]), "ink", 0.3, outline=0.0)
        cv.paint(cv.rect(x + 30, 26, x + 36, 33), "gray", 0.35, outline=0.25)                           # trash can
    cv.paint(cv.rect(0, 34, TW - 1, 39), "ink", cv.vgrad(34, 39, 0.35, 0.25), outline=0.0, dither=0.6)
    return lit(cv)


def bg_pier():
    cv = cvs(TW, SH, 0.5)
    cv.paint(cv.rect(0, 0, TW - 1, 14), "night", cv.vgrad(0, 14, 0.2, 0.32), emissive=True, outline=0.0, dither=0.8)
    cv.paint(cv.line([(12, 14), (16, 1)], width=2) | cv.line([(4, 3), (40, 1)], width=1) | cv.rect(34, 1, 34, 8), "amber", 0.35, emissive=True, outline=0.0)  # crane
    cv.paint(cv.rect(56, 8, 92, 14) | cv.rect(64, 4, 74, 8), "ink", 0.3, emissive=True, outline=0.0)          # ship
    cv.paint(cv.rect(0, 15, TW - 1, 25), "night", cv.vgrad(15, 25, 0.3, 0.18), emissive=True, outline=0.0, dither=0.8)
    for y in range(16, 25, 3):
        cv.detail(cv.rect(0, y, TW - 1, y) & (((cv.xx + y * 5) % 11) < 4), add=0.08)
    for x in range(0, TW, 32):
        cv.paint(cv.rect(x + 4, 25, x + 14, 33), "wood", 0.26, outline=0.2)                             # crates
        cv.detail(cv.rect(x + 4, 29, x + 14, 29), add=-0.08)
    cv.paint(cv.rect(0, 33, TW - 1, 39), "wood", cv.vgrad(33, 39, 0.4, 0.3), outline=0.0)
    for x in range(0, TW, 8):
        cv.detail(cv.rect(x, 33, x, 39), add=-0.1)
    return lit(cv)


def bg_dock():
    cv = cvs(TW, SH, 0.45)
    cv.paint(cv.rect(0, 0, TW - 1, 31), "gray", cv.vgrad(0, 31, 0.3, 0.36), outline=0.0, dither=0.5)
    for x in range(6, TW, 48):                                                        # roll-up doors
        door = cv.rect(x, 6, x + 34, 31)
        cv.paint(door, "silver", 0.3, outline=0.25)
        cv.detail(door & ((cv.yy % 2) == 0), add=-0.06)
        cv.paint(cv.rect(x + 14, 1, x + 20, 4), "amber", 0.85, emissive=True, outline=0.2)
        cv.light(x + 17, 5, 30, 0.4)
    cv.paint(cv.rect(0, 32, TW - 1, 39), "ink", cv.vgrad(32, 39, 0.4, 0.3), outline=0.0, dither=0.5)
    for x in range(0, TW, 24):
        cv.paint(cv.rect(x, 36, x + 10, 36), "gold", 0.6, outline=0.0)
    return lit(cv)


def bg_highway():
    cv = cvs(TW, SH, 0.45)
    cv.paint(cv.rect(0, 0, TW - 1, 18), "night", cv.vgrad(0, 18, 0.14, 0.3), emissive=True, outline=0.0, dither=0.8)
    hills = cv.yy > 14 + 3 * np.sin(cv.xx * 2 * np.pi / 96) + 2 * np.sin(cv.xx * 4 * np.pi / 96 + 1)
    cv.paint(hills & cv.rect(0, 0, TW - 1, 24), "ink", 0.3, emissive=True, outline=0.0)
    for x in (20, 68):                                                                 # telephone poles
        cv.paint(cv.rect(x, 4, x, 26), "wood", 0.25, outline=0.0)
        cv.paint(cv.rect(x - 3, 6, x + 3, 6), "wood", 0.25, outline=0.0)
    cv.paint(cv.line([(0, 7), (20, 9), (68, 9), (96, 7)]), "ink", 0.3, outline=0.0)
    cv.paint(cv.rect(0, 25, TW - 1, 39), "ink", cv.vgrad(25, 39, 0.36, 0.42), outline=0.0, dither=0.5)
    for x in range(0, TW, 16):
        cv.paint(cv.rect(x, 32, x + 7, 32), "cream", 0.75, outline=0.0)
    cv.paint(cv.rect(0, 26, TW - 1, 26) | cv.rect(0, 38, TW - 1, 38), "amber", 0.45, outline=0.0)
    return lit(cv)


def bg_roadhouse():
    cv = cvs(TW, SH, 0.5)
    cv.paint(cv.rect(0, 0, TW - 1, 20), "amber", cv.vgrad(0, 20, 0.2, 0.5), emissive=True, outline=0.0, dither=0.8)
    cv.paint(cv.rect(0, 0, TW - 1, 8), "red", cv.vgrad(0, 8, 0.15, 0.3), emissive=True, outline=0.0, dither=0.8)
    cv.paint(cv.rect(0, 18, TW - 1, 30), "wood", 0.28, outline=0.0)                                     # fence
    for x in range(0, TW, 6):
        cv.detail(cv.rect(x, 18, x, 30), add=-0.1)
    cv.paint(cv.rect(40, 8, 60, 14), "ink", 0.3, outline=0.2)                                           # neon sign on a pole
    cv.paint(text(cv, "EAT", 44, 9, 1), "pink", 0.9, emissive=True, outline=0.0)
    cv.paint(cv.rect(50, 14, 50, 18), "ink", 0.3, outline=0.0)
    cv.paint(cv.rect(0, 31, TW - 1, 39), "wood", cv.vgrad(31, 39, 0.4, 0.3), outline=0.0, dither=0.8)
    rng = np.random.default_rng(5)
    for _ in range(40):
        x, y = int(rng.integers(0, TW)), int(rng.integers(32, 40))
        cv.detail(cv.rect(x, y, x, y), add=float(rng.choice([-0.1, 0.1])))
    return lit(cv)


def bg_boardwalk():
    cv = cvs(TW, SH, 0.5)
    cv.paint(cv.rect(0, 0, TW - 1, 22), "night", cv.vgrad(0, 22, 0.1, 0.25), emissive=True, outline=0.0, dither=0.8)
    rng = np.random.default_rng(9)
    for _ in range(10):
        x, y = int(rng.integers(0, TW)), int(rng.integers(0, 14))
        cv.paint(cv.rect(x, y, x, y), "cream", 0.8, emissive=True, outline=0.0)
    cv.paint(cv.rect(0, 20, TW - 1, 31), "night", cv.vgrad(20, 31, 0.32, 0.2), emissive=True, outline=0.0, dither=0.7)
    for y in (22, 25, 28):
        cv.detail(cv.rect(0, y, TW - 1, y) & (((cv.xx + y * 7) % 13) < 5), add=0.08)
    cv.paint(cv.rect(0, 30, TW - 1, 31), "wood", 0.5, outline=0.0)                                       # rail
    for x in range(0, TW, 8):
        cv.paint(cv.rect(x, 28, x, 31), "wood", 0.45, outline=0.0)
    cv.paint(cv.rect(0, 32, TW - 1, 39), "wood", cv.vgrad(32, 39, 0.46, 0.34), outline=0.0)
    for x in range(0, TW, 4):
        cv.detail(cv.rect(x, 32, x, 39), add=-0.05)
    return lit(cv)


# =========================================================== sprites (bottom row = ground contact)
def facade(cv, w, h, ramp, lv, upper=True, seed=0):
    cv.paint(cv.rect(0, 0, w - 1, h - 1), ramp, cv.vgrad(0, h, lv + 0.06, lv - 0.04), outline=0.3, dither=0.5)
    cv.detail(cv.rect(0, 0, w - 1, h - 1) & ((cv.yy % 3) == 0), add=-0.05)
    cv.paint(cv.rect(0, 0, w - 1, 1), ramp, lv + 0.18, outline=0.25)                                    # cornice
    if upper:
        rng = np.random.default_rng(seed)
        for wx in (3, w - 8):
            on = rng.random() < 0.6
            cv.paint(cv.rect(wx, 3, wx + 4, 8), "amber" if on else "night", 0.7 if on else 0.2, emissive=on, outline=0.2)


def spr_shop(v):
    w, h = 24, 30
    cv = cvs(w, h)
    facade(cv, w, h, ["red", "wood", "gray", "red"][v], [0.3, 0.32, 0.38, 0.24][v], seed=v)
    aw = ["red", "felt", "night", "amber"][v]
    awn = cv.poly([(1, 11), (22, 11), (23, 16), (0, 16)])
    cv.paint(awn, aw, 0.5, outline=0.25)
    cv.detail(awn & (((cv.xx // 3) % 2) == 0), ramp="cream", level=0.78)
    win = cv.rect(2, 18, 14, 27)
    cv.paint(win, "amber", cv.vgrad(18, 27, 0.62, 0.45), emissive=True, outline=0.25, dither=0.6)
    goods = [("felt", "red", "amber"), ("red", "cream", "red"), ("night", "gray", "cream"), ("cream", "amber", "wood")][v]
    for k, g in enumerate(goods):
        cv.paint(cv.rect(3 + k * 4, 24, 5 + k * 4, 26), g, 0.6, emissive=True, outline=0.0)
    cv.paint(cv.rect(16, 18, 21, 29), "wood", 0.28, outline=0.25)
    cv.paint(cv.rect(17, 20, 20, 23), "amber", 0.5, emissive=True, outline=0.0)
    cv.paint(cv.rect(15, 29, 22, 29), "gray", 0.5, outline=0.0)
    return lit(cv)


def spr_runner(v):
    w, h = 12, 22
    cv = cvs(w, h)
    jacket = ["wood", "night", "felt", "red"][v]
    for s in (-1, 1):
        cv.paint(cv.rect(5 + s * 2, 14, 6 + s * 2, 20), "night" if v != 1 else "gray", 0.25, outline=0.25)
        cv.paint(cv.rect(4 + s * 2, 20, 7 + s * 2, 21), "ink", 0.2, outline=0.2)
    cv.paint(cv.poly([(2, 15), (3, 8), (9, 8), (10, 15)]), jacket, 0.42, outline=0.3)
    cv.paint(cv.rect(1, 9, 2, 14) | cv.rect(10, 9, 11, 13), jacket, 0.36, outline=0.25)
    cv.paint(cv.rect(9, 11, 12, 15), "cream", 0.85, outline=0.25)                                     # slip pad
    cv.paint(cv.rect(10, 12, 11, 12), "red", 0.5, outline=0.0)
    skin = ["skinA", "skinB", "skinC", "skinL"][v]
    cv.paint(cv.ellipse(3, 2, 9, 8), skin, 0.5, outline=0.3)
    cv.paint(cv.rect(3, 1, 9, 3), ["gray", "wood", "red", "night"][v], 0.4, outline=0.25)          # flat cap
    cv.paint(cv.rect(8, 3, 10, 3), ["gray", "wood", "red", "night"][v], 0.3, outline=0.2)
    cv.px(7, 5, "#1f2029")
    return lit(cv)


def spr_bar(v):
    w, h = 26, 30
    cv = cvs(w, h)
    facade(cv, w, h, "ink", 0.32, upper=False)
    cv.paint(cv.rect(2, 3, 23, 9), "ink", 0.15, outline=0.2)
    neon = ["pink", "cyan", "amber"][v]
    cv.paint(text(cv, "BAR", 7, 4, 1), neon, 0.95, emissive=True, outline=0.0)
    cv.paint(cv.rect(2, 3, 23, 3) | cv.rect(2, 9, 23, 9), neon, 0.5, emissive=True, outline=0.0)
    cv.paint(cv.rect(2, 13, 13, 24), "amber", cv.vgrad(13, 24, 0.55, 0.35), emissive=True, outline=0.25, dither=0.7)
    cv.paint(cv.ellipse(4, 16, 8, 20), "ink", 0.3, emissive=True, outline=0.0)                       # a silhouette at the bar
    cv.paint(cv.rect(16, 13, 22, 29), "wood", 0.3, outline=0.25)
    cv.paint(cv.rect(18, 15, 20, 19), neon, 0.5, emissive=True, outline=0.0)
    return lit(cv)


def spr_social(v):
    w, h = 28, 30
    cv = cvs(w, h)
    facade(cv, w, h, ["gray", "wood", "red"][v], [0.34, 0.3, 0.26][v], upper=False)
    cv.paint(cv.rect(1, 3, 26, 9), "ink", 0.25, outline=0.2)
    cv.paint(text(cv, "CLUB", 7, 4, 1), "cream", 0.8, outline=0.0)
    bl = cv.rect(2, 12, 15, 23)
    cv.paint(bl, "cream", 0.55, emissive=True, outline=0.25)
    cv.detail(bl & ((cv.yy % 2) == 0), add=-0.2)
    cv.paint(cv.rect(18, 12, 25, 29), "wood", 0.32, outline=0.25)
    cv.paint(cv.ellipse(23, 20, 24, 21), "gold", 0.7, outline=0.0)
    # an old man on a folding chair out front
    cv.paint(cv.rect(3, 25, 10, 26) | cv.rect(3, 26, 3, 29) | cv.rect(10, 26, 10, 29), "silver", 0.45, outline=0.2)
    cv.paint(cv.poly([(4, 25), (5, 19), (10, 19), (10, 25)]), ["night", "felt", "wood"][v], 0.4, outline=0.3)
    cv.paint(cv.rect(8, 25, 13, 27) | cv.rect(12, 27, 13, 29), "gray", 0.3, outline=0.25)
    cv.paint(cv.ellipse(5, 14, 10, 19), "skinA", 0.5, outline=0.3)
    cv.paint(cv.rect(4, 14, 11, 15), "gray", 0.45, outline=0.25)                                     # flat cap
    return lit(cv)


def spr_nightclub(v):
    w, h = 30, 32
    cv = cvs(w, h)
    facade(cv, w, h, "ink", 0.26, upper=False)
    marq = cv.rect(1, 6, 28, 13)
    cv.paint(marq, "ink", 0.15, outline=0.25)
    neon = ["pink", "cyan", "amber"][v]
    for x in range(2, 28, 2):
        cv.paint(cv.rect(x, 6, x, 6) | cv.rect(x, 13, x, 13), "amber" if x % 4 else "cream", 0.95, emissive=True, outline=0.0)
    cv.paint(text(cv, "DISCO", 5, 8, 1), neon, 0.95, emissive=True, outline=0.0)
    cv.paint(cv.ellipse(12, 0, 17, 5), "silver", 0.8, emissive=True, outline=0.2)                   # mirror ball
    cv.paint(cv.rect(9, 17, 20, 31), "pink" if v != 1 else "cyan", cv.vgrad(17, 31, 0.6, 0.35), emissive=True, outline=0.3)
    cv.paint(cv.rect(2, 22, 5, 31) | cv.rect(24, 22, 27, 31), "gold", 0.6, outline=0.2)              # rope posts
    cv.paint(cv.line([(4, 24), (14, 27), (26, 24)]), "red", 0.6, outline=0.0)
    return lit(cv)


def spr_casino(v):
    w, h = 26, 36
    cv = cvs(w, h)
    facade(cv, w, h, ["red", "night", "gray"][v], 0.3, upper=False)
    rng = np.random.default_rng(v)
    for y in range(8, 30, 3):
        for x in range(3, 23, 3):
            if rng.random() < 0.55:
                cv.paint(cv.rect(x, y, x + 1, y + 1), "amber", float(rng.uniform(0.6, 0.9)), emissive=True, outline=0.0)
    crown = cv.rect(2, 1, 23, 6)
    cv.paint(crown, "ink", 0.2, outline=0.25)
    cv.paint(text(cv, "777", 6, 1, 1), ["pink", "cyan", "amber"][v], 0.95, emissive=True, outline=0.0)
    cv.paint(cv.rect(8, 30, 17, 35), "amber", 0.8, emissive=True, outline=0.25)
    return lit(cv)


def spr_press(v):
    """A cast-iron job press with its flywheel, a sheet going through and a stack of fresh bills."""
    w, h = 24, 20
    cv = cvs(w, h, 0.5)
    iron = ["gray", "night", "felt"][v]
    cv.paint(cv.rect(6, 12, 17, 19) | cv.rect(8, 4, 15, 12), iron, cv.vgrad(4, 19, 0.42, 0.28), outline=0.3)   # frame
    wheel = cv.ellipse(0, 4, 11, 15) & ~cv.ellipse(2, 6, 9, 13)
    cv.paint(wheel, "silver", 0.45, outline=0.25)
    for a in (0.3, 1.35, 2.4):
        cv.paint(cv.line([(5.5, 9.5), (5.5 + np.cos(a) * 4.5, 9.5 + np.sin(a) * 4.5)]) | cv.line([(5.5, 9.5), (5.5 - np.cos(a) * 4.5, 9.5 - np.sin(a) * 4.5)]), "silver", 0.4, outline=0.0)
    cv.paint(cv.ellipse(4, 8, 7, 11), "ink", 0.3, outline=0.0)
    cv.paint(cv.poly([(11, 3), (19, 1), (20, 3), (12, 5)]), "cream", 0.85, outline=0.2)                 # sheet feeding in
    cv.paint(cv.rect(10, 9, 14, 10), "money", 0.6, outline=0.0)
    for k in range(4):                                                                     # stack of fresh bills
        cv.paint(cv.rect(18, 17 - k * 2, 23, 18 - k * 2), "money", 0.5 + k * 0.05, outline=0.2)
    cv.paint(cv.rect(5, 19, 18, 19), "ink", 0.3, outline=0.0)
    return lit(cv)


def spr_van(v):
    w, h = 28, 16
    cv = cvs(w, h, 0.45)
    col = ["cream", "gray", "wood"][v]
    cv.paint(cv.rect(1, 2, 21, 12) | cv.poly([(21, 4), (25, 6), (27, 9), (27, 12), (21, 12)]), col, cv.vgrad(2, 12, 0.55, 0.38), outline=0.3)
    cv.paint(cv.poly([(22, 5), (25, 7), (26, 9), (22, 9)]), "night", 0.3, outline=0.1)
    for cx in (6, 21):
        cv.paint(cv.ellipse(cx - 3, 10, cx + 3, 15), "ink", 0.2, outline=0.25)
        cv.paint(cv.ellipse(cx - 1, 12, cx + 1, 13), "silver", 0.5, outline=0.0)
    cv.paint(cv.rect(27, 9, 27, 10), "cream", 0.95, emissive=True, outline=0.0)
    return lit(cv)


def spr_laundry(v):
    w, h = 24, 30
    cv = cvs(w, h)
    facade(cv, w, h, ["cyan", "cream", "gray"][v], [0.25, 0.4, 0.4][v], seed=v + 3)
    cv.paint(cv.rect(1, 10, 22, 13), "night", 0.3, outline=0.2)
    cv.paint(text(cv, "WASH", 4, 10, 1) & cv.rect(0, 10, w, 13), "cream", 0.9, emissive=True, outline=0.0)
    win = cv.rect(2, 15, 21, 27)
    cv.paint(win, "cyan", cv.vgrad(15, 27, 0.6, 0.42), emissive=True, outline=0.25, dither=0.6)
    for cx in (6, 12, 18):
        cv.paint(cv.ellipse(cx - 2, 19, cx + 2, 24) & ~cv.ellipse(cx - 1, 20, cx + 1, 23), "silver", 0.8, emissive=True, outline=0.0)
    cv.paint(cv.rect(1, 28, 22, 29), "gray", 0.45, outline=0.0)
    return lit(cv)


def spr_restaurant(v):
    w, h = 26, 30
    cv = cvs(w, h)
    facade(cv, w, h, ["cream", "wood", "red"][v], [0.45, 0.32, 0.3][v], seed=v + 11)
    awn = cv.poly([(1, 11), (24, 11), (25, 16), (0, 16)])
    band = (cv.xx // 3).astype(int) % 3
    cv.paint(awn & (band == 0), "felt", 0.5, outline=0.25)
    cv.paint(awn & (band == 1), "cream", 0.8, outline=0.25)
    cv.paint(awn & (band == 2), "red", 0.5, outline=0.25)
    win = cv.rect(2, 18, 15, 27)
    cv.paint(win, "amber", 0.55, emissive=True, outline=0.25)
    cv.detail(win & cv.rect(0, 18, w, 21) & (((cv.xx + cv.yy) % 2) == 0), ramp="red", level=0.55)   # checked curtain
    cv.paint(cv.ellipse(6, 23, 11, 25), "cream", 0.9, emissive=True, outline=0.0)                    # candle-lit table
    cv.paint(cv.rect(17, 18, 23, 29), "wood", 0.32, outline=0.25)
    cv.paint(cv.rect(18, 26, 22, 29) & cv.rect(0, 0, 0, 0), "ink", 0.2, outline=0.0)
    return lit(cv)


def spr_docker(v):
    w, h = 12, 22
    cv = cvs(w, h)
    for s in (-1, 1):
        cv.paint(cv.rect(5 + s * 2, 14, 6 + s * 2, 20), "night", 0.3, outline=0.25)
        cv.paint(cv.rect(4 + s * 2, 20, 7 + s * 2, 21), "ink", 0.2, outline=0.2)
    coat = ["night", "felt", "wood", "gray"][v]
    cv.paint(cv.poly([(2, 15), (3, 8), (9, 8), (10, 15)]), coat, 0.4, outline=0.3)
    if v % 2 == 0:                                                                        # carrying a crate
        cv.paint(cv.rect(0, 9, 7, 14), "wood", 0.5, outline=0.3)
        cv.detail(cv.rect(0, 11, 7, 11), add=-0.1)
    else:                                                                                 # cargo hook on the belt
        cv.paint(cv.line([(9, 11), (11, 13), (10, 15)]), "silver", 0.7, outline=0.0)
    skin = ["skinA", "skinC", "skinL", "skinB"][v]
    cv.paint(cv.ellipse(3, 2, 9, 8), skin, 0.5, outline=0.3)
    cv.paint(cv.ellipse(2, 0, 10, 5) & cv.rect(0, 0, w, 3), ["amber", "blond", "cream", "red"][v], 0.7, outline=0.25)   # hard hat
    cv.paint(cv.rect(1, 3, 11, 3), ["amber", "blond", "cream", "red"][v], 0.55, outline=0.2)
    return lit(cv)


def spr_truck(v):
    w, h = 32, 20
    cv = cvs(w, h, 0.5)
    box = ["cream", "silver", "wood"][v]
    cv.paint(cv.rect(1, 1, 21, 15), box, cv.vgrad(1, 15, 0.6, 0.42), outline=0.3)
    cv.detail(cv.rect(1, 1, 21, 15) & ((cv.xx % 5) == 0), add=-0.06)
    cab = ["red", "night", "felt"][v]
    cv.paint(cv.poly([(22, 5), (27, 5), (30, 9), (31, 15), (22, 15)]), cab, 0.45, outline=0.3)
    cv.paint(cv.poly([(23, 6), (27, 6), (29, 9), (23, 9)]), "night", 0.35, outline=0.1)
    for cx in (6, 16, 26):
        cv.paint(cv.ellipse(cx - 3, 14, cx + 3, 19), "ink", 0.2, outline=0.25)
        cv.paint(cv.ellipse(cx - 1, 16, cx + 1, 17), "silver", 0.5, outline=0.0)
    cv.paint(cv.rect(31, 11, 31, 12), "cream", 0.95, emissive=True, outline=0.0)
    return lit(cv)


def spr_car(v):
    w, h = 30, 14
    cv = cvs(w, h, 0.45)
    col = ["felt", "red", "cream", "night"][v]
    body = cv.poly([(1, 7), (6, 6), (10, 2), (20, 2), (24, 6), (29, 7), (29, 11), (1, 11)])
    cv.paint(body, col, cv.vgrad(2, 11, 0.55, 0.38), outline=0.3)
    cv.paint(cv.poly([(11, 3), (19, 3), (22, 6), (9, 6)]), "night", 0.3, outline=0.1)
    cv.paint(cv.rect(15, 3, 15, 6), col, 0.45, outline=0.0)
    for cx in (7, 23):
        cv.paint(cv.ellipse(cx - 3, 8, cx + 3, 13), "ink", 0.2, outline=0.25)
        cv.paint(cv.ellipse(cx - 1, 10, cx + 1, 11), "silver", 0.5, outline=0.0)
    cv.paint(cv.rect(28, 8, 29, 9), "cream", 0.98, emissive=True, outline=0.0)
    cv.paint(cv.rect(1, 8, 1, 9), "pink", 0.8, emissive=True, outline=0.0)
    return lit(cv)


def spr_bike(v):
    w, h = 24, 22
    cv = cvs(w, h)
    for cx in (5, 19):
        cv.paint(cv.ellipse(cx - 4, 13, cx + 4, 21) & ~cv.ellipse(cx - 2, 15, cx + 2, 19), "ink", 0.22, outline=0.2)
    cv.paint(cv.line([(5, 17), (11, 13), (19, 17)], width=2) | cv.rect(9, 11, 16, 13), "silver", 0.6, outline=0.25)
    cv.paint(cv.ellipse(10, 9, 17, 14), ["red", "night", "ink"][v], 0.45, outline=0.25)               # tank
    cv.paint(cv.line([(17, 10), (21, 6)]), "silver", 0.7, outline=0.0)                                 # bars
    # rider in a leather vest
    cv.paint(cv.rect(8, 12, 11, 17), "night", 0.3, outline=0.25)
    cv.paint(cv.poly([(7, 12), (8, 4), (13, 4), (13, 12)]), "wood", 0.3, outline=0.3)
    cv.paint(cv.rect(8, 6, 12, 10), "ink", 0.25, outline=0.0)                                          # vest
    cv.paint(cv.line([(12, 6), (19, 7)], width=2), "wood", 0.32, outline=0.2)
    cv.paint(cv.ellipse(8, 0, 13, 5), "skinA" if v != 1 else "skinB", 0.5, outline=0.3)
    cv.paint(cv.rect(8, 0, 13, 1), "hair", 0.2, outline=0.0)
    return lit(cv)


def badge(tier):
    w, h = 14, 14
    cv = cvs(w, h, 0.7)
    ramp = ["felt", "silver", "gold", "pink"][tier]
    shield = cv.poly([(1, 1), (12, 1), (12, 8), (6.5, 13), (1, 8)])
    cv.paint(shield, ramp, cv.sphere(4, 3, 8, 8, base=0.45, k=0.4), emissive=tier == 3, outline=0.35)
    cv.detail(cv.poly([(3, 3), (10, 3), (10, 7), (6.5, 10), (3, 7)]) & shield, add=-0.08)
    return lit(cv)


RACKETS = {
    # id: (bg fn, sprite fn, variants, spacing, jitterX, jitterY, people?)
    "protection":      (lambda: bg_street("flats"), spr_shop, 4, 24, 0, 0, False),
    "numbers":         (bg_corner, spr_runner, 4, 9, 3, 2, True),
    "bar":             (lambda: bg_street("midtown"), spr_bar, 3, 26, 0, 0, False),
    "social_club":     (lambda: bg_street("flats"), spr_social, 3, 28, 0, 0, False),
    "nightclub":       (lambda: bg_street("midtown"), spr_nightclub, 3, 30, 0, 0, False),
    "casino_hotel":    (bg_boardwalk, spr_casino, 3, 26, 0, 0, False),
    "counterfeit":     (bg_basement, spr_press, 3, 20, 2, 1, False),
    "narcotics":       (bg_alley, spr_van, 3, 26, 2, 1, False),
    "laundromat":      (lambda: bg_street("flats"), spr_laundry, 3, 24, 0, 0, False),
    "restaurant":      (lambda: bg_street("flats"), spr_restaurant, 3, 26, 0, 0, False),
    "union_local":     (bg_pier, spr_docker, 4, 9, 3, 2, True),
    "cargo_hijacking": (bg_dock, spr_truck, 3, 30, 2, 1, False),
    "border_run":      (bg_highway, spr_car, 4, 22, 6, 4, True),
    "gun_running":     (bg_roadhouse, spr_bike, 3, 16, 3, 2, True),
}


def build():
    frames, items = {}, []
    for rid, (bgf, sf, nv, sp, jx, jy, people) in RACKETS.items():
        items.append((f"bg_{rid}", bgf()))
        for v in range(nv):
            items.append((f"{rid}_{v}", sf(v)))
    for t in range(4):
        items.append((f"badge_{t}", badge(t)))
    sheet_w = 512
    x = y = shelf = 0; rects = {}
    for key, im in sorted(items, key=lambda t: (-t[1].height, t[0])):
        if x + im.width > sheet_w:
            x = 0; y += shelf + 1; shelf = 0
        rects[key] = (x, y, im.width, im.height); x += im.width + 1; shelf = max(shelf, im.height)
    sheet = Image.new("RGBA", (sheet_w, y + shelf), (0, 0, 0, 0))
    imgs = dict(items)
    for k, r in rects.items():
        sheet.paste(imgs[k], r[:2])
    rackets = {}
    for rid, (bgf, sf, nv, sp, jx, jy, people) in RACKETS.items():
        w, h = imgs[f"{rid}_0"].size
        rackets[rid] = {"bg": f"bg_{rid}", "sprites": [f"{rid}_{v}" for v in range(nv)], "w": w, "h": h,
                        "spacing": sp, "jitterX": jx, "jitterY": jy, "pad": 4, "sortByY": people}
    meta = {"sheet": "sheet.png", "stripHeight": SH, "baseline": BASE, "tileWidth": TW,
            "frames": {k: list(v) for k, v in sorted(rects.items())},
            "badges": ["badge_0", "badge_1", "badge_2", "badge_3"],
            "badgeRule": "n = upgrades bought for this racket (they unlock at economy.upgrade.thresholds 1/10/25/50 owned). n >= 1: show badges[n-1] in the strip's info chip with the multiplier incomeMult^n (x2, x4, x8, x16).",
            "placement": "copy i (0-based): h = mix32(fnv1a32(`${racketId}:${i}`)) (FNV-1a 32-bit, then the murmur3 fmix32 finalizer: h^=h>>>16; h=Math.imul(h,0x85ebca6b); h^=h>>>13; h=Math.imul(h,0xc2b2ae35); h^=h>>>16; h>>>=0); r1 = (h & 255)/256 - 0.5; r2 = ((h >>> 8) & 255)/256 - 0.5; r3 = ((h >>> 16) & 255)/256. x = pad + i*spacing + round(jitterX*r1), y = baseline - h_sprite + 1 + round(jitterY*r2), sprite = sprites[floor(r3*sprites.length)]. Stop at the first copy with x + w > stripWidth - 18 and show 'xN' (owned) at the right end. Draw in i order; if sortByY, sort by (y, i). round = Python round (half to even) in the mockups; Math.round is fine in the game.",
            "scale": "largest integer scale in device pixels that fits the row height (rows on a 1280 x 720 desktop: x2 = 80 device px)",
            "rackets": rackets}
    return sheet, meta


def fnv1a32(text_):
    h = 0x811C9DC5
    for ch in text_.encode("utf-8"):
        h = ((h ^ ch) * 0x01000193) & 0xFFFFFFFF
    h ^= h >> 16; h = (h * 0x85EBCA6B) & 0xFFFFFFFF                  # murmur3 finalizer, so every byte is well mixed
    h ^= h >> 13; h = (h * 0xC2B2AE35) & 0xFFFFFFFF
    return h ^ (h >> 16)


def strip_image(meta, sheet, rid, owned, width):
    """Reference implementation of the placement rule (the mockups use it)."""
    R = meta["rackets"][rid]; F = meta["frames"]
    out = Image.new("RGBA", (width, SH), (0, 0, 0, 0))
    bx, by, bw, bh = F[R["bg"]]
    tile = sheet.crop((bx, by, bx + bw, by + bh))
    for x in range(0, width, bw):
        out.alpha_composite(tile, (x, 0))
    placed = []
    for i in range(owned):
        hv = fnv1a32(f"{rid}:{i}")
        r1, r2, r3 = (hv & 255) / 256 - 0.5, ((hv >> 8) & 255) / 256 - 0.5, ((hv >> 16) & 255) / 256
        x = R["pad"] + i * R["spacing"] + round(R["jitterX"] * r1)
        if x + R["w"] > width - 18:
            break
        y = BASE - R["h"] + 1 + round(R["jitterY"] * r2)
        placed.append((y if R["sortByY"] else 0, i, x, y, R["sprites"][int(r3 * len(R["sprites"]))]))
    for _, i, x, y, key in sorted(placed):
        fx, fy, fw, fh = F[key]
        out.alpha_composite(sheet.crop((fx, fy, fx + fw, fy + fh)), (x, y))
    return out, len(placed)


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    os.makedirs("out/strips", exist_ok=True)
    sheet, meta = build()
    sheet.save("out/strips/sheet.png")
    json.dump(meta, open("out/strips/sheet.atlas.json", "w"), indent=1)
    rows = []
    for rid, n in (("protection", 9), ("numbers", 22), ("bar", 5), ("social_club", 3), ("nightclub", 4), ("casino_hotel", 4),
                   ("counterfeit", 6), ("narcotics", 4), ("laundromat", 4), ("restaurant", 3), ("union_local", 20),
                   ("cargo_hijacking", 4), ("border_run", 8), ("gun_running", 10)):
        im, shown = strip_image(meta, sheet, rid, n, 240)
        rows.append(im)
    prev = Image.new("RGBA", (240, len(rows) * (SH + 2)), (11, 11, 14, 255))
    for i, im in enumerate(rows):
        prev.alpha_composite(im, (0, i * (SH + 2)))
    upscale(prev, 2).save("out/strips_preview_x2.png")
    print("strips:", len(meta["rackets"]), "rackets,", len(meta["frames"]), "frames", sheet.size)
