"""A Friend of Ours — the boss's office, Port Haven, 1970s (384x280 native).
Layers: bg (room + chair), fg (desk + props). The player's hand is separate: creator.py -> art/player/hand_parts."""
import numpy as np
from pixelkit import Canvas, text_mask, upscale
import os

W, H = 384, 280
DESK_Y = 196          # back edge of the desk top

def room(cv):
    # ---- wall: dark oxblood damask wallpaper ----
    wall = cv.rect(0, 0, W - 1, 150)
    lev = cv.vgrad(0, 150, 0.30, 0.42)
    # damask diamonds
    pat = (((cv.xx + cv.yy * 0.0) % 16 - 8) ** 2 / 64 + ((cv.yy % 20) - 10) ** 2 / 100) < 0.28
    pat2 = (((cv.xx + 8) % 16 - 8) ** 2 / 64 + (((cv.yy + 10) % 20) - 10) ** 2 / 100) < 0.12
    lev = lev + pat * 0.07 + pat2 * 0.05
    cv.paint(wall, "red", lev, outline=0.0, dither=0.22)
    # crown molding
    cv.paint(cv.rect(0, 0, W - 1, 5), "wood", cv.vgrad(0, 5, 0.55, 0.25), outline=0.0)
    cv.detail(cv.rect(0, 6, W - 1, 6), level=0.12)
    # chair rail
    cv.paint(cv.rect(0, 146, W - 1, 152), "wood", cv.vgrad(146, 152, 0.75, 0.35), outline=0.1)
    # wainscot panels
    cv.paint(cv.rect(0, 153, W - 1, DESK_Y + 10), "wood", 0.33, outline=0.0, dither=0.3)
    for x0 in range(6, W, 46):
        panel = cv.rect(x0, 160, x0 + 38, DESK_Y + 8)
        cv.detail(panel, level=cv.vgrad(160, DESK_Y, 0.42, 0.3))
        cv.detail(cv.rect(x0, 160, x0 + 38, 160), level=0.16)
        cv.detail(cv.rect(x0, 160, x0, DESK_Y + 8), level=0.18)
        cv.detail(cv.rect(x0 + 38, 160, x0 + 38, DESK_Y + 8), level=0.55)

def door(cv):
    x0, x1, y0 = 16, 84, 26
    cv.paint(cv.rect(x0 - 5, y0 - 5, x1 + 5, DESK_Y + 10), "wood", cv.vgrad(y0, DESK_Y, 0.55, 0.35), outline=0.2)   # frame
    cv.paint(cv.rect(x0, y0, x1, DESK_Y + 10), "wood", cv.vgrad(y0, DESK_Y, 0.48, 0.32) + cv.hgrad(x0, x1, 0.04, -0.04), outline=0.22)
    # frosted glass with hallway light behind
    glass = cv.rect(x0 + 8, y0 + 8, x1 - 8, y0 + 62)
    cv.paint(glass, "cream", cv.vgrad(y0 + 8, y0 + 62, 0.62, 0.42) + cv.hgrad(x0, x1, 0.06, -0.06), emissive=True, outline=0.25, dither=0.8)
    t = text_mask(cv, "PRIVATE", x0 + 11, y0 + 20, mirror=True)
    cv.detail(t, level=0.2)
    t2 = text_mask(cv, "OFFICE", x0 + 14, y0 + 28, mirror=True)
    cv.detail(t2, level=0.25)
    # lower panels
    for (a, b, c, d) in ((x0 + 8, y0 + 70, x1 - 8, y0 + 110), (x0 + 8, y0 + 116, x1 - 8, DESK_Y + 6)):
        cv.paint(cv.rect(a, b, c, d), "wood", cv.vgrad(b, d, 0.42, 0.28), outline=0.12)
    # brass knob
    cv.paint(cv.ellipse(x1 - 13, 118, x1 - 6, 125), "gold", cv.sphere(x1 - 9.5, 121.5, 4, 4, lx=0.6, ly=-0.5), outline=0.3)

def painting(cv):
    x0, y0, x1, y1 = 108, 36, 170, 86
    cv.paint(cv.rect(x0, y0, x1, y1), "gold", cv.vgrad(y0, y1, 0.75, 0.45), outline=0.3)
    cv.detail(cv.rect(x0 + 3, y0 + 3, x1 - 3, y1 - 3), level=0.3)
    inner = cv.rect(x0 + 5, y0 + 5, x1 - 5, y1 - 5)
    # old-country sunset: sky, sea, hills, little house
    cv.paint(inner, "amber", cv.vgrad(y0 + 5, y0 + 30, 0.25, 0.75), outline=0.0, dither=0.7)
    cv.paint(cv.ellipse(140, 50, 152, 62) & inner, "amber", 0.98, outline=0.0)
    sea = cv.rect(x0 + 5, y0 + 30, x1 - 5, y1 - 5)
    cv.paint(sea, "night", cv.vgrad(y0 + 30, y1 - 5, 0.55, 0.25), outline=0.0, dither=0.7)
    hill = cv.poly([(x0 + 5, y1 - 5), (x0 + 5, y0 + 24), (x0 + 18, y0 + 18), (x0 + 30, y0 + 26), (x0 + 40, y1 - 5)]) & inner
    cv.paint(hill, "felt", cv.vgrad(y0 + 18, y1, 0.45, 0.2), outline=0.0)
    cv.paint(cv.rect(x0 + 15, y0 + 21, x0 + 20, y0 + 25), "cream", 0.8, outline=0.0)
    cv.paint(cv.poly([(x0 + 14, y0 + 21), (x0 + 17, y0 + 18), (x0 + 21, y0 + 21)]), "red", 0.6, outline=0.0)
    # picture light
    cv.paint(cv.rect(x0 + 18, y0 - 6, x1 - 18, y0 - 3), "gold", cv.vgrad(y0 - 6, y0 - 3, 0.85, 0.4), outline=0.25)

def window(cv):
    x0, y0, x1, y1 = 258, 20, 364, 132
    cv.paint(cv.rect(x0 - 6, y0 - 6, x1 + 6, y1 + 8), "wood", cv.vgrad(y0, y1, 0.5, 0.3), outline=0.25)
    glass = cv.rect(x0, y0, x1, y1)
    cv.paint(glass, "night", cv.vgrad(y0, y1, 0.18, 0.52), emissive=True, outline=0.0, dither=0.9)
    # stars
    rng = np.random.default_rng(3)
    for _ in range(18):
        sx, sy = rng.integers(x0, x1), rng.integers(y0, y0 + 40)
        cv.px(int(sx), int(sy), "#a9bde0")
    # moon
    cv.paint(cv.ellipse(338, 30, 352, 44), "cream", cv.sphere(345, 37, 7, 7, lx=-0.6, ly=-0.4, base=0.6, k=0.4), emissive=True, outline=0.0)
    # skyline silhouettes
    rng = np.random.default_rng(7)
    x = x0
    while x < x1:
        bw = int(rng.integers(8, 18)); bh = int(rng.integers(30, 80))
        b = cv.rect(x, y1 - bh, min(x + bw, x1), y1) & glass
        cv.paint(b, "ink", cv.hgrad(x, x + bw, 0.55, 0.25), emissive=True, outline=0.0, dither=0.2)
        # lit windows
        for wy in range(y1 - bh + 4, y1 - 2, 5):
            for wx in range(x + 2, min(x + bw, x1) - 1, 4):
                if rng.random() < 0.38:
                    cv.paint(cv.rect(wx, wy, wx + 1, wy + 1) & glass, "amber", float(rng.uniform(0.55, 0.95)), emissive=True, outline=0.0)
        x += bw + int(rng.integers(0, 3))
    # neon sign on the building across the street (vertical "HOTEL")
    sign = cv.rect(326, 70, 338, 126) & glass
    cv.paint(sign, "ink", 0.3, emissive=True, outline=0.0)
    t = np.zeros_like(sign)
    for i, ch in enumerate("HOTEL"):
        t |= text_mask(cv, ch, 331, 73 + i * 10)
    cv.paint(t & glass, "pink", 0.85, emissive=True, outline=0.0)
    glow = cv.rect(322, 66, 342, 130) & glass & ~sign
    cv.detail(glow, add=0.12)
    # venetian blinds over the top 40%
    for sy in range(y0, y0 + 46, 4):
        slat = cv.rect(x0, sy, x1, sy + 2)
        cv.paint(slat, "cream", cv.hgrad(x0, x1, 0.32, 0.5), outline=0.0, dither=0.4)
        cv.detail(cv.rect(x0, sy + 2, x1, sy + 2), level=0.16)
    cv.paint(cv.rect(x0, y0 + 46, x1, y0 + 49), "wood", 0.45, outline=0.2)     # bottom rail
    for cx in (x0 + 20, x1 - 20):
        cv.paint(cv.rect(cx, y0 + 49, cx, y0 + 60), "cream", 0.55, outline=0.0)  # cord
        cv.paint(cv.ellipse(cx - 1, y0 + 60, cx + 1, y0 + 63), "gold", 0.7, outline=0.0)
    # mullions
    cv.paint(cv.rect(x0 + 52, y0 + 49, x0 + 54, y1), "wood", 0.42, outline=0.15)
    cv.paint(cv.rect(x0, 88, x1, 90), "wood", 0.42, outline=0.15)
    # sill
    cv.paint(cv.rect(x0 - 10, y1 + 8, x1 + 10, y1 + 13), "wood", cv.vgrad(y1 + 8, y1 + 13, 0.75, 0.35), outline=0.2)

def cabinet(cv):
    x0, x1, y0 = 266, 362, 156
    cv.paint(cv.rect(x0, y0, x1, DESK_Y + 10), "wood", cv.vgrad(y0, DESK_Y, 0.5, 0.28), outline=0.25)
    cv.paint(cv.rect(x0 - 3, y0 - 4, x1 + 3, y0), "wood", cv.vgrad(y0 - 4, y0, 0.8, 0.45), outline=0.2)
    # 1970s hi-fi: silver receiver with a glowing dial, wood-plinth turntable on top
    rx0, rx1 = 286, 346
    cv.paint(cv.rect(rx0 - 2, 139, rx0, 151) | cv.rect(rx1, 139, rx1 + 2, 151), "wood", 0.55, outline=0.25)
    cv.paint(cv.rect(rx0 + 1, 139, rx1 - 1, 151), "silver", cv.vgrad(139, 151, 0.66, 0.42) + cv.hgrad(rx0, rx1, 0.04, -0.06), outline=0.28)
    dial = cv.rect(rx0 + 5, 142, rx0 + 36, 147)
    cv.paint(dial, "cyan", cv.vgrad(142, 147, 0.62, 0.45), emissive=True, outline=0.2)
    for tx in range(rx0 + 7, rx0 + 35, 3):
        cv.detail(cv.rect(tx, 142, tx, 143) & dial, add=-0.18)
    cv.paint(cv.rect(rx0 + 23, 142, rx0 + 23, 147), "red", 0.85, emissive=True, outline=0.0)   # tuning needle
    for kx in (rx0 + 41, rx0 + 49):
        k = cv.ellipse(kx, 142, kx + 5, 147)
        cv.paint(k, "silver", cv.sphere(kx + 1.5, 143, 4, 4, base=0.3, k=0.6), outline=0.3)
    for bx in range(rx0 + 40, rx0 + 56, 3):
        cv.paint(cv.rect(bx, 149, bx + 1, 149), "ink", 0.35, outline=0.0)
    cv.paint(cv.rect(rx1 - 5, 148, rx1 - 4, 149), "amber", 0.9, emissive=True, outline=0.0)
    # turntable
    cv.paint(cv.rect(rx0 + 2, 131, rx1 - 2, 138), "wood", cv.vgrad(131, 138, 0.62, 0.36), outline=0.28)
    cv.paint(cv.rect(rx0 + 2, 131, rx1 - 2, 131), "silver", 0.7, outline=0.0)
    rec = cv.ellipse(rx0 + 6, 126, rx0 + 40, 133)
    cv.paint(rec, "ink", 0.3, outline=0.25)
    cv.detail(rec & ~cv.ellipse(rx0 + 9, 127, rx0 + 37, 132), add=0.25)                      # groove sheen
    cv.paint(cv.ellipse(rx0 + 19, 128, rx0 + 27, 131), "red", 0.6, outline=0.0)              # label
    cv.paint(cv.rect(rx0 + 23, 129, rx0 + 23, 129), "silver", 0.9, outline=0.0)              # spindle
    cv.paint(cv.rect(rx1 - 11, 126, rx1 - 7, 130), "silver", cv.sphere(rx1 - 10, 127, 3, 3, base=0.3, k=0.6), outline=0.25)
    cv.paint(cv.line([(rx1 - 9, 127), (rx0 + 36, 128), (rx0 + 33, 129)]), "silver", 0.75, outline=0.15)  # tonearm

def plant(cv):
    # tall potted palm left of the window
    px0 = 226
    cv.paint(cv.poly([(px0, 176), (px0 + 26, 176), (px0 + 22, 200), (px0 + 4, 200)]), "red", cv.hgrad(px0, px0 + 26, 0.55, 0.3), outline=0.25)
    cv.paint(cv.rect(px0 - 1, 174, px0 + 27, 177), "red", 0.65, outline=0.2)
    rng = np.random.default_rng(11)
    for i in range(9):
        ang = -2.6 + i * 0.33
        L = rng.integers(26, 44)
        x2 = px0 + 13 + np.cos(ang) * L; y2 = 172 + np.sin(ang) * L
        leaf = cv.line([(px0 + 13, 172), (px0 + 13 + np.cos(ang) * L * 0.5, 172 + np.sin(ang) * L * 0.6 - 6), (x2, y2)], width=4)
        cv.paint(leaf, "felt", 0.35 + 0.1 * (i % 3), outline=0.25)

def chair(cv):
    cx = 192
    back = cv.rrect(cx - 34, 96, cx + 34, DESK_Y + 20, 16)
    cv.paint(back, "red", cv.sphere(cx - 4, 120, 46, 80, lx=-0.45, ly=-0.5, base=0.25, k=0.55), outline=0.3, dither=0.45)
    # tufting
    for ty in range(110, DESK_Y, 14):
        for tx in range(cx - 24 + (7 if (ty // 14) % 2 else 0), cx + 25, 14):
            cv.detail(cv.ellipse(tx - 1, ty - 1, tx + 1, ty + 1) & back, add=-0.18)
            cv.detail(cv.line([(tx - 5, ty - 4), (tx, ty)]) & back, add=-0.08)
    # brass studs
    for a in np.linspace(np.pi, 2 * np.pi, 15):
        sx = int(cx + np.cos(a) * 30); sy = int(116 + np.sin(a) * 16)
        cv.paint(cv.rect(sx, sy, sx, sy), "gold", 0.85, outline=0.0)
    # arms
    for ax in (cx - 46, cx + 34):
        arm = cv.rrect(ax, 150, ax + 12, DESK_Y + 20, 5)
        cv.paint(arm, "red", cv.sphere(ax + 6, 158, 8, 30, base=0.2, k=0.5), outline=0.3)

def desk(cv):
    top = cv.rect(0, DESK_Y, W - 1, H - 1)
    grain = 0.04 * np.sin(cv.yy * 1.3 + 2.5 * np.sin(cv.xx * 0.045)) + 0.03 * np.sin(cv.xx * 0.31 + cv.yy * 0.2)
    cv.paint(top, "wood", cv.vgrad(DESK_Y, H, 0.40, 0.55) + grain, outline=0.0, dither=0.28)
    cv.paint(cv.rect(0, DESK_Y, W - 1, DESK_Y + 3), "wood", cv.vgrad(DESK_Y, DESK_Y + 3, 0.95, 0.55), outline=0.35)
    # leather blotter with felt center
    bl = cv.rect(92, 210, 296, H - 1)
    cv.paint(bl, "felt", cv.vgrad(210, H, 0.38, 0.5) + 0.03 * np.sin(cv.xx * 0.9) * np.sin(cv.yy * 0.7), outline=0.25, dither=0.6)
    for (a, b) in ((92, 104), (284, 296)):
        cv.detail(cv.rect(a, 210, b, H - 1), ramp="red", level=cv.vgrad(210, H, 0.5, 0.65))
    cv.detail(cv.rect(105, 210, 283, 210), ramp="gold", level=0.7)

def lamp(cv):
    bx = 58
    cv.paint(cv.ellipse(bx - 20, 214, bx + 20, 226), "gold", cv.sphere(bx - 4, 216, 22, 8, lx=-0.3, ly=-0.8, base=0.3, k=0.65), outline=0.3)
    cv.paint(cv.rect(bx - 2, 172, bx + 2, 218), "gold", cv.cyl(bx - 2, bx + 2, lx=0.3), outline=0.3)
    cv.paint(cv.rect(bx - 6, 168, bx + 6, 172), "gold", 0.6, outline=0.3)
    # green glass shade
    shade = cv.pieslice(bx - 36, 142, bx + 36, 198, 180, 360) & cv.rect(0, 0, W, 170)
    cv.paint(shade, "felt", cv.sphere(bx - 8, 152, 40, 22, lx=-0.4, ly=-0.7, base=0.35, k=0.7), outline=0.3, dither=0.4, lightk=0.4)
    cv.paint(cv.rect(bx - 36, 168, bx + 36, 171), "gold", 0.85, outline=0.25, emissive=True)
    cv.paint(cv.rect(bx - 2, 140, bx + 2, 144), "gold", 0.7, outline=0.3)
    # warm glow under the shade
    glow = cv.pieslice(bx - 30, 158, bx + 30, 186, 0, 180)
    cv.paint(glow & ~cv.rect(0, 0, W, 171), "amber", cv.vgrad(171, 186, 0.95, 0.55), emissive=True, outline=0.0, dither=0.9)
    cv.light(bx, 182, 260, 1.15, gamma=1.4)

def phone(cv):
    x0 = 306
    base = cv.poly([(x0, 240), (x0 + 50, 240), (x0 + 44, 214), (x0 + 6, 214)])
    cv.paint(base, "gray", cv.vgrad(214, 240, 0.32, 0.16) + cv.hgrad(x0, x0 + 50, 0.06, -0.06), outline=0.3)
    dial = cv.ellipse(x0 + 17, 222, x0 + 33, 238)
    cv.paint(dial, "silver", cv.sphere(x0 + 25, 230, 8, 8, base=0.35, k=0.5), outline=0.3)
    for a in np.linspace(-0.6, 4.4, 9):
        hx = int(x0 + 25 + np.cos(a) * 5.2); hy = int(230 + np.sin(a) * 5.2)
        cv.detail(cv.rect(hx, hy, hx, hy), level=0.12)
    cv.detail(cv.ellipse(x0 + 23, 228, x0 + 27, 232) & dial, ramp="cream", level=0.75)
    # handset
    hs = cv.rrect(x0 - 4, 204, x0 + 54, 213, 4)
    cv.paint(hs, "gray", cv.vgrad(204, 213, 0.42, 0.18), outline=0.32)
    for ex in (x0 - 6, x0 + 44):
        cv.paint(cv.rrect(ex, 200, ex + 16, 212, 5), "gray", cv.sphere(ex + 6, 203, 10, 7, base=0.15, k=0.5), outline=0.32)
    # cord
    cv.paint(cv.line([(x0 + 50, 236), (x0 + 60, 246), (x0 + 58, 262), (x0 + 72, 276)], width=2), "gray", 0.2, outline=0.1)
    cv.px(x0 + 4, 205, "#d2d3da"); cv.px(x0 + 46, 201, "#d2d3da")

def ledger(cv):
    x0, y0, x1, y1 = 140, 214, 218, 248
    cv.paint(cv.rect(x0 - 2, y0 + 2, x1 + 2, y1 + 3), "red", 0.35, outline=0.25)     # cover
    pages = cv.rect(x0, y0, x1, y1)
    cv.paint(pages, "cream", cv.vgrad(y0, y1, 0.85, 0.72) + cv.hgrad(x0, x1, 0.0, -0.06), outline=0.22, dither=0.3)
    mid = (x0 + x1) // 2
    cv.detail(cv.rect(mid - 1, y0, mid + 1, y1), add=-0.28)
    for ly in range(y0 + 6, y1 - 2, 4):
        cv.detail(cv.rect(x0 + 4, ly, mid - 4, ly) | cv.rect(mid + 4, ly, x1 - 4, ly), add=-0.12)
    rng = np.random.default_rng(5)
    for ly in range(y0 + 5, y1 - 4, 4):
        for side in (x0 + 5, mid + 5):
            w = int(rng.integers(8, 28))
            cv.detail(cv.rect(side, ly, side + w, ly) & pages, ramp="ink", level=0.55)
            cv.detail(cv.rect(side + 30, ly, side + 34, ly) & pages, ramp="red", level=0.55)
    # fountain pen
    cv.paint(cv.line([(186, 262), (226, 252)], width=3), "ink", 0.35, outline=0.25)
    cv.paint(cv.line([(184, 263), (190, 261)], width=2), "gold", 0.85, outline=0.1)

def cash(cv):
    x0, y0 = 300, 240
    for i in range(6):
        b = cv.rect(x0, y0 + 14 - i * 2, x0 + 42, y0 + 22 - i * 2)
        cv.paint(b, "money", 0.42 + (i % 2) * 0.06, outline=0.25)
    top = cv.rect(x0, y0 + 2, x0 + 42, y0 + 12)
    cv.paint(top, "money", cv.vgrad(y0, y0 + 12, 0.62, 0.48), outline=0.28)
    cv.detail(cv.ellipse(x0 + 17, y0 + 3, x0 + 25, y0 + 11), add=0.16)
    cv.detail(cv.rect(x0 + 2, y0 + 3, x0 + 3, y0 + 11) | cv.rect(x0 + 39, y0 + 3, x0 + 40, y0 + 11), add=-0.12)
    cv.paint(cv.rect(x0 + 6, y0 + 2, x0 + 11, y0 + 22), "cream", cv.vgrad(y0, y0 + 22, 0.85, 0.6), outline=0.2)   # paper band
    # loose bill & coins
    for (cx, cy) in ((x0 - 36, y0 + 14), (x0 - 30, y0 + 17), (x0 + 50, y0 + 30)):
        cv.paint(cv.ellipse(cx - 3, cy - 2, cx + 3, cy + 2), "silver", cv.sphere(cx, cy - 1, 3, 2), outline=0.3)

def coffee(cv):
    cx, cy = 116, 236
    cv.paint(cv.ellipse(cx - 16, cy + 2, cx + 16, cy + 12), "cream", cv.sphere(cx - 4, cy + 4, 18, 6, base=0.45, k=0.45), outline=0.28)
    cup = cv.rect(cx - 9, cy - 12, cx + 9, cy + 6) & ~cv.rect(0, 0, W, cy - 13)
    cupm = cv.ellipse(cx - 9, cy - 2, cx + 9, cy + 9) | cv.rect(cx - 9, cy - 12, cx + 9, cy + 3)
    cv.paint(cupm, "cream", cv.cyl(cx - 9, cx + 9, lx=-0.6, base=0.4, k=0.55), outline=0.28)
    cv.paint(cv.ellipse(cx - 9, cy - 15, cx + 9, cy - 9), "cream", 0.9, outline=0.2)
    cv.paint(cv.ellipse(cx - 7, cy - 14, cx + 7, cy - 10), "wood", 0.25, outline=0.0)
    cv.paint(cv.ellipse(cx + 8, cy - 8, cx + 15, cy + 1) & ~cv.ellipse(cx + 10, cy - 6, cx + 13, cy - 1), "cream", 0.6, outline=0.25)
    # steam
    for k, sx in enumerate((cx - 3, cx + 2)):
        pts = [(sx + 2 * np.sin(t * 0.5 + k), cy - 18 - t) for t in range(0, 18, 2)]
        cv.paint(cv.line(pts, width=1), "cream", 0.55 - k * 0.05, emissive=True, outline=0.0)

def hands(cv, skin="skinA"):
    """The player's right hand resting palm-down, arm entering from the bottom-right corner,
    fingers relaxed toward the ledger (pointing up-left). Thumb on the near (lower) side,
    pinky with a gold ring on the far (upper) side."""
    wx, wy = 292.0, 266.0                              # wrist
    S = 1.35                                            # hand scale
    d = np.array([-0.87, -0.50])                        # finger direction (up-left)
    v = np.array([0.50, -0.87])                         # toward the far (pinky) side
    def P(u, vv): q = np.array([wx, wy]) + S * (u * d + vv * v); return (float(q[0]), float(q[1]))
    U = ((cv.xx - wx) * d[0] + (cv.yy - wy) * d[1]) / S
    Vf = ((cv.xx - wx) * v[0] + (cv.yy - wy) * v[1]) / S
    # sleeve and cuff
    sleeve = cv.poly([P(-3, -12), P(-3, 12), P(-60, 16), P(-60, -16)])
    cv.paint(sleeve, "night", 0.30 + 0.004 * U + 0.006 * Vf, outline=0.3)
    cuff = cv.poly([P(1, -11), P(1, 11), P(-5, 12), P(-5, -12)])
    cv.paint(cuff, "cream", 0.82 + 0.01 * Vf, outline=0.3)
    cl = cv.poly([P(-1, -9), P(-1, -6), P(-4, -6), P(-4, -9)])
    cv.paint(cl, "gold", 0.9, outline=0.2)
    # back of the hand
    back = cv.poly([P(0, -9), P(19, -10), P(21, 10), P(0, 9)])
    cv.paint(back, skin, 0.42 + 0.012 * U + 0.006 * Vf, outline=0.32)
    band = cv.poly([P(1.0, -9.7), P(3.8, -9.7), P(3.8, 9.7), P(1.0, 9.7)])
    cv.paint(band, "gold", 0.55 + 0.02 * Vf, outline=0.25)
    for k in range(-9, 10, 3):
        cv.detail(cv.line([P(1.0, k), P(3.8, k)]) & band, add=-0.12)                # bracelet links
    face = cv.poly([P(0.2, -4.2), P(4.6, -4.2), P(4.6, 1.6), P(0.2, 1.6)])
    cv.paint(face, "gold", 0.72, outline=0.3)
    dial_ = cv.poly([P(1.0, -3.3), P(3.8, -3.3), P(3.8, 0.7), P(1.0, 0.7)])
    cv.paint(dial_, "cream", 0.9, outline=0.0)
    q = P(2.4, -1.3); cv.px(int(q[0]), int(q[1]), "#1f2029")
    for k, vv in enumerate((-6.5, -2.2, 2.1, 6.2)):
        cv.detail(cv.line([P(6, vv * 0.6), P(18, vv)]) & back, add=0.06)        # tendons
        cv.detail(cv.ellipse(*P(19.5, vv), *[c + 1 for c in P(19.5, vv)]) & back, add=0.12)  # knuckles
    # fingers (index far from viewer? no: thumb is near side, pinky far side)
    fingers = [(-6.6, 14.5), (-2.2, 16.5), (2.2, 15.5), (6.4, 12.0)]   # (v, length): index, middle, ring, pinky
    for i, (vv, ln) in enumerate(fingers):
        f = cv.line([P(18, vv), P(18 + ln - 2, vv + 0.6)], width=6)
        tip = cv.ellipse(*[c - 2.8 for c in P(18 + ln - 1.5, vv + 0.6)], *[c + 2.8 for c in P(18 + ln - 1.5, vv + 0.6)])
        cv.paint(f | tip, skin, 0.45 + 0.012 * U + 0.006 * Vf - 0.02 * i, outline=0.3)
        nail = cv.ellipse(*[c - 1.2 for c in P(18 + ln - 1.8, vv + 0.4)], *[c + 1.2 for c in P(18 + ln - 1.8, vv + 0.4)])
        cv.detail(nail & (f | tip), add=0.16)
        cv.detail(cv.line([P(18 + ln * 0.55, vv - 2), P(18 + ln * 0.55, vv + 2)]) & f, add=-0.07)   # joint
    for vv in (-4.4, 0.0, 4.3):
        sep = cv.line([P(19, vv), P(30, vv + 0.5)])
        cv.detail(sep & (cv.obj > 0) & (cv.ramp == cv.ramp[int(wy), int(wx)] if False else sep), add=-0.12)
    # gold pinky ring with a small ruby
    ring = cv.line([P(22.5, 4.0), P(22.5, 8.8)], width=2)
    cv.paint(ring, "gold", 0.95, outline=0.25)
    rb = cv.ellipse(*[c - 1 for c in P(22.5, 9.0)], *[c + 1 for c in P(22.5, 9.0)])
    cv.paint(rb, "red", 0.8, outline=0.15)
    q = P(22.3, 4.6); cv.px(int(q[0]), int(q[1]), "#fff0bc")
    # thumb on the near side, resting on the blotter
    th = cv.line([P(4, -9), P(12, -13.5), P(18, -14.2)], width=6)
    ttip = cv.ellipse(*[c - 2.8 for c in P(18.5, -14.2)], *[c + 2.8 for c in P(18.5, -14.2)])
    cv.paint(th | ttip, skin, 0.48 + 0.012 * U + 0.006 * Vf, outline=0.32)
    tn = cv.ellipse(*[c - 1.1 for c in P(17.6, -13.6)], *[c + 1.1 for c in P(17.6, -13.6)])
    cv.detail(tn & (th | ttip), add=0.15)

def build(with_hands=False):
    bg = Canvas(W, H); bg.ambient = 0.22
    room(bg); door(bg); painting(bg); window(bg); cabinet(bg); plant(bg); chair(bg)
    bg.light(58, 182, 300, 1.25, gamma=1.5)
    bg.light(320, 80, 150, 0.30, gamma=1.2)
    bg.light(192, 140, 230, 0.18, gamma=1.0)
    bg.light(306, 145, 30, 0.16, gamma=1.3)          # hi-fi dial glow
    fg = Canvas(W, H); fg.ambient = 0.24
    desk(fg); lamp(fg); phone(fg); ledger(fg); cash(fg); coffee(fg)
    if with_hands:                                   # legacy look; the game draws the player's hand layers instead
        hands(fg)
    fg.light(320, 90, 170, 0.22, gamma=1.2)
    fg.light(230, 250, 140, 0.18, gamma=1.0)
    return bg.render(transparent_bg=False), fg.render()

if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    os.makedirs("out", exist_ok=True)
    bg, fg = build()
    full = bg.copy(); full.alpha_composite(fg)
    if os.path.exists("out/player/hands_demo.png"):
        from PIL import Image
        full.alpha_composite(Image.open("out/player/hands_demo.png"))
    bg.save("out/office_bg.png"); fg.save("out/office_fg.png"); full.save("out/office_full.png")
    upscale(full, 3).save("out/office_full_x3.png")
    print("done", full.size)
