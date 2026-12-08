"""city.py — the Port Haven city map at night (384 x 280 native, shown x2 in the CityScene).

The map is laid on the 8 x 5 block grid of data/city.json: block (bx, by) covers
x = bx*48 .. bx*48+47, y = by*56 .. by*56+55. Streets run along the cell edges.
Oblique top-down view: roofs face up, the south facade of every building is visible.
Every place in city.json has its landmark here.

Run:  python3 city.py  ->  out/city/city_map.png (+ out/city_map_x3.png preview)
"""
import os
import numpy as np
from pixelkit import Canvas, upscale, text_mask

W, H, CW, CH = 384, 280, 48, 56
RNG = np.random.default_rng(1972)
DISTRICT = {}
for bx in range(8):
    for by in range(5):
        if bx == 7: d = "route9"
        elif bx <= 2 and by <= 1: d = "docks"
        elif bx in (3, 4) and by <= 2: d = "downtown"
        elif bx in (5, 6) and by <= 1: d = "heights"
        elif bx in (5, 6): d = "midtown"
        else: d = "flats"
        DISTRICT[(bx, by)] = d


def lot(bx, by, m=4):
    return bx * CW + m, by * CH + m, bx * CW + CW - 1 - m, by * CH + CH - 1 - m


class Map:
    def __init__(self):
        self.cv = Canvas(W, H)
        self.cv.ambient = 0.5
        self.blds = []      # deferred buildings, painted south-last

    # ---------------- ground ----------------
    def ground(self):
        cv = self.cv
        cv.paint(cv.rect(0, 0, W - 1, H - 1), "night", 0.16, outline=0.0, dither=0.4)        # asphalt
        for (bx, by), d in DISTRICT.items():
            x0, y0, x1, y1 = lot(bx, by, 3)
            cv.paint(cv.rect(x0, y0, x1, y1), "gray", 0.34, outline=0.0)                    # sidewalk
            x0, y0, x1, y1 = lot(bx, by, 5)
            base = {"flats": ("wood", 0.22), "docks": ("gray", 0.3), "downtown": ("gray", 0.4), "heights": ("felt", 0.34),
                    "midtown": ("gray", 0.3), "route9": ("felt", 0.26)}[d]
            cv.paint(cv.rect(x0, y0, x1, y1), base[0], base[1], outline=0.0, dither=0.6)
        # lane dashes on the avenues and streets
        for bx in range(1, 8):
            x = bx * CW
            for y in range(2, H, 8):
                cv.paint(cv.rect(x - 1, y, x - 1, y + 3), "cream", 0.42, outline=0.0)
        for by in range(1, 5):
            y = by * CH
            for x in range(2, W, 8):
                cv.paint(cv.rect(x, y - 1, x + 3, y - 1), "cream", 0.42, outline=0.0)
        # Route 9: a wider highway with a double yellow line
        hw = cv.rect(7 * CW - 6, 0, 7 * CW + 3, H - 1)
        cv.paint(hw, "night", 0.2, outline=0.0)
        cv.paint(cv.rect(7 * CW - 2, 0, 7 * CW - 2, H - 1) | cv.rect(7 * CW, 0, 7 * CW, H - 1), "amber", 0.62, outline=0.0)
        # harbor water over the top of the Docks (row 0 cells and the street under them)
        water = cv.rect(0, 0, 3 * CW - 3, CH + 2)
        lev = 0.24 + 0.07 * (((cv.yy + (cv.xx // 9)) % 6) == 0) - 0.04 * (((cv.yy + (cv.xx // 5)) % 7) == 3)
        cv.paint(water, "night", lev, outline=0.0, dither=0.7)

    # ---------------- primitives ----------------
    def bld(self, x0, y0, x1, y1, h, wall=("wood", 0.3), roof=("gray", 0.42), win=0.45, win_ramp="amber", step=(3, 3),
            roof_fn=None, face_fn=None, outline=0.3):
        self.blds.append((y1, (x0, y0, x1, y1, h, wall, roof, win, win_ramp, step, roof_fn, face_fn, outline)))

    def _paint_bld(self, x0, y0, x1, y1, h, wall, roof, win, win_ramp, step, roof_fn, face_fn, outline):
        cv = self.cv
        face = cv.rect(x0, y1 - h, x1, y1)
        cv.paint(face, wall[0], cv.vgrad(y1 - h, y1, wall[1] + 0.06, wall[1] - 0.08), outline=outline)
        top = cv.rect(x0, y0 - h, x1, y1 - h - 1)
        cv.paint(top, roof[0], roof[1] + cv.hgrad(x0, x1, 0.05, -0.05), outline=outline)
        if y1 - h - 1 - (y0 - h) >= 4 and x1 - x0 >= 6:
            inner = cv.rect(x0 + 1, y0 - h + 1, x1 - 1, y1 - h - 2)
            cv.detail(top & ~inner, add=0.1)                                                   # parapet
            cv.detail(inner & (((cv.xx.astype(int) * 7 + cv.yy.astype(int) * 3) % 11) == 0), add=-0.06)
            if RNG.random() < 0.55 and x1 - x0 >= 9:                                           # AC unit / skylight
                ax = int(RNG.integers(x0 + 2, x1 - 3)); ay = int(RNG.integers(y0 - h + 2, max(y0 - h + 3, y1 - h - 3)))
                cv.paint(cv.rect(ax, ay, ax + 1, ay + 1), "silver" if RNG.random() < 0.6 else "cyan", 0.42, outline=0.2)
        cv.detail(cv.rect(x0, y1 - h, x1, y1 - h), add=-0.12)                                 # roof lip shadow
        if win and h >= 5:
            for wy in range(y1 - h + 2, y1 - 1, step[1]):
                for wx in range(x0 + 2, x1 - 1, step[0]):
                    if RNG.random() < win:
                        cv.paint(cv.rect(wx, wy, wx, wy), win_ramp, 0.55 + 0.35 * RNG.random(), emissive=True, outline=0.0)
                    else:
                        cv.detail(cv.rect(wx, wy, wx, wy), add=-0.1)
        if roof_fn: roof_fn(cv, x0, y0 - h, x1, y1 - h - 1)
        if face_fn: face_fn(cv, x0, y1 - h, x1, y1)

    def tree(self, x, y, r=3):
        cv = self.cv
        cv.paint(cv.ellipse(x - r, y + r - 1, x + r, y + r + 1), "ink", 0.2, outline=0.0)
        cv.paint(cv.ellipse(x - r, y - r, x + r, y + r), "felt", cv.sphere(x - 1, y - 1, r + 1, r + 1, base=0.22, k=0.6), outline=0.3)

    def car(self, x, y, ramp=None, vertical=False, lights=False):
        cv = self.cv
        ramp = ramp or ["red", "cyan", "amber", "felt", "cream", "silver", "wood"][RNG.integers(0, 7)]
        r = cv.rect(x, y, x + 1, y + 3) if vertical else cv.rect(x, y, x + 3, y + 1)
        cv.paint(r, ramp, 0.55, outline=0.25)
        if lights:
            cv.paint(cv.rect(x, y, x, y) if vertical else cv.rect(x + 3, y, x + 3, y + 1), "cream", 0.95, emissive=True, outline=0.0)

    def lamp(self, x, y, r=16, k=0.3):
        self.cv.paint(self.cv.rect(x, y, x, y), "amber", 0.95, emissive=True, outline=0.0)
        self.cv.light(x, y, r, k, gamma=1.3)

    def sign(self, s, x, y, ramp="pink", lv=0.85, glow=0.22, r=16):
        cv = self.cv
        m = text_mask(cv, s, x, y)
        cv.paint(m, ramp, lv, emissive=True, outline=0.0)
        n = len(s) * 4 - 1
        cv.light(x + n / 2, y + 2, r, glow, gamma=1.2)

    def flush(self):
        for _, b in sorted(self.blds, key=lambda t: t[0]):
            self._paint_bld(*b)
        self.blds = []


# ---------------- districts ----------------
def flats(M):
    cv = M.cv
    special = {(1, 3), (0, 4), (3, 4)}
    for (bx, by), d in DISTRICT.items():
        if d != "flats" or (bx, by) in special: continue
        x0, y0, x1, y1 = lot(bx, by, 6)
        # two rows of tenements and rowhouses with a back yard between them
        for (ry0, ry1) in ((y0 + 9, y0 + 17), (y0 + 34, y0 + 42)):
            x = x0
            while x < x1 - 7:
                w = int(RNG.integers(9, 13)); w = min(w, x1 - x)
                h = int(RNG.integers(9, 14))
                ramp, lv = [("red", 0.3), ("wood", 0.3), ("wood", 0.38), ("red", 0.26), ("gray", 0.36)][RNG.integers(0, 5)]
                def water_tower(cv, a, b, c, d_):
                    if RNG.random() < 0.3 and c - a > 8:
                        tx = a + 2
                        cv.paint(cv.rect(tx, b - 3, tx + 3, b), "wood", 0.42, outline=0.3)
                        cv.paint(cv.ellipse(tx, b - 5, tx + 3, b - 3), "wood", 0.55, outline=0.2)
                def stoop(cv, a, b, c, d_):
                    cv.paint(cv.rect((a + c) // 2, d_ - 3, (a + c) // 2 + 1, d_), "ink", 0.25, outline=0.0)
                    if RNG.random() < 0.5:
                        for yy in range(b + 3, d_ - 3, 4):
                            cv.detail(cv.rect(a + 1, yy, a + 3, yy), add=-0.15)
                M.bld(x, ry0, x + w - 1, ry1, h, wall=(ramp, lv), roof=(["gray", "wood", "night"][RNG.integers(0, 3)], 0.4),
                      win=0.4, roof_fn=water_tower, face_fn=stoop)
                x += w + 1
        yard = cv.rect(x0, y0 + 19, x1, y0 + 26)
        cv.paint(yard, "wood", 0.2, outline=0.0, dither=0.8)
        ly = y0 + 22
        for lx in range(x0 + 2, x1 - 2, 3):
            cv.paint(cv.rect(lx, ly + (lx // 3) % 2, lx, ly + (lx // 3) % 2), ["cream", "red", "cyan", "cream"][(lx // 3) % 4], 0.6, outline=0.0)
        if RNG.random() < 0.6:
            M.tree(x1 - 4, y0 + 22, 2)
    # Ash Street cab stand: garage with yellow cabs
    x0, y0, x1, y1 = lot(1, 3, 6)
    M.bld(x0 + 2, y0 + 8, x0 + 26, y0 + 24, 9, wall=("wood", 0.36), roof=("gray", 0.44), win=0.2,
          face_fn=lambda cv, a, b, c, d: (cv.paint(cv.rect(a + 3, d - 6, c - 3, d), "ink", 0.2, outline=0.0),
                                          M.sign("CAB", a + 7, b + 1, "amber", 0.9, 0.25, 14)))
    for i in range(4):
        M.car(x0 + 3 + i * 6, y1 - 8, "amber")
    M.bld(x1 - 12, y0 + 6, x1, y1 - 2, 14, wall=("red", 0.3), roof=("gray", 0.36), win=0.4)
    # Mama's house: little rowhouse with a warm window and a garden
    x0, y0, x1, y1 = lot(0, 4, 6)
    for i, xx in enumerate((x0, x0 + 13, x0 + 26)):
        M.bld(xx, y0 + 10, xx + 11, y0 + 24, 12, wall=("wood", 0.32 + 0.04 * i), roof=("red", 0.32), win=0.25)
    cv.paint(cv.rect(x0 + 2, y0 + 28, x1 - 2, y1 - 2), "felt", 0.3, outline=0.2)
    for gx in range(x0 + 4, x1 - 3, 4):
        cv.paint(cv.rect(gx, y0 + 30, gx, y1 - 4), "felt", 0.5, outline=0.0)
        cv.paint(cv.rect(gx, y0 + 32, gx, y0 + 32), "red", 0.7, outline=0.0)
    # St. Anthony's: nave, steeple, rose window
    x0, y0, x1, y1 = lot(3, 4, 6)
    def rose(cv, a, b, c, d):
        cx = (a + c) // 2
        cv.paint(cv.ellipse(cx - 3, b + 3, cx + 3, b + 9), "pink", 0.6, emissive=True, outline=0.2)
        cv.paint(cv.rect(cx, b + 3, cx, b + 9) | cv.rect(cx - 3, b + 6, cx + 3, b + 6), "amber", 0.8, emissive=True, outline=0.0)
        cv.light(cx, b + 6, 14, 0.2)
        cv.paint(cv.rect(cx - 2, d - 6, cx + 2, d), "wood", 0.25, outline=0.2)
    M.bld(x0 + 6, y0 + 14, x1 - 6, y1 - 4, 18, wall=("cream", 0.42), roof=("gray", 0.3), win=0.0, face_fn=rose)
    def spire(cv, a, b, c, d):
        cv.paint(cv.poly([(a, b), ((a + c) / 2, b - 12), (c, b)]), "gray", 0.36, outline=0.3)
        cv.paint(cv.rect((a + c) // 2, b - 15, (a + c) // 2, b - 12) | cv.rect((a + c) // 2 - 1, b - 14, (a + c) // 2 + 1, b - 14), "gold", 0.8, outline=0.0)
    M.bld(x0 + 18, y0 + 6, x0 + 25, y0 + 13, 30, wall=("cream", 0.38), roof=("gray", 0.4), win=0.0, roof_fn=spire)


def docks(M):
    cv = M.cv
    # piers on the water (row 0)
    for bx in range(3):
        x0, y0, x1, y1 = lot(bx, 0, 4)
        cv.paint(cv.rect(x0 + 4, y0 + 6, x1 - 4, CH + 2), "gray", 0.36, outline=0.3, dither=0.5)
        for px in range(x0 + 6, x1 - 4, 5):
            cv.detail(cv.rect(px, y0 + 6, px, CH + 2), add=-0.06)
    # Pier 9: long warehouse with a big 9, gantry crane, containers
    x0, y0, x1, y1 = lot(0, 0, 4)
    def nine(cv, a, b, c, d):
        cv.paint(text_mask(cv, "9", (a + c) // 2 - 1, b + 2), "cream", 0.7, outline=0.0)
    M.bld(x0 + 6, y0 + 14, x1 - 6, y0 + 30, 8, wall=("gray", 0.3), roof=("cyan", 0.32), win=0.15, roof_fn=nine)
    for i in range(6):
        ramp = ["red", "cyan", "amber", "felt", "red", "gray"][i]
        cx = x0 + 7 + (i % 3) * 8; cy = y0 + 36 + (i // 3) * 5
        cv.paint(cv.rect(cx, cy, cx + 6, cy + 3), ramp, 0.45, outline=0.3)
    # container yard + gantry crane (block 1,0)
    x0, y0, x1, y1 = lot(1, 0, 4)
    for i in range(12):
        ramp = ["red", "cyan", "amber", "felt", "gray", "red"][i % 6]
        cx = x0 + 7 + (i % 4) * 8; cy = y0 + 22 + (i // 4) * 6
        M.bld(cx, cy, cx + 6, cy + 3, 3, wall=(ramp, 0.36), roof=(ramp, 0.5), win=0.0)
    crane = cv.rect(x0 + 8, y0 + 2, x0 + 9, y0 + 20) | cv.rect(x1 - 9, y0 + 2, x1 - 8, y0 + 20) | cv.rect(x0 + 6, y0 + 2, x1 - 6, y0 + 4)
    crane |= cv.line([(x0 + 9, y0 + 12), (x0 + 16, y0 + 4)]) | cv.line([(x1 - 9, y0 + 12), (x1 - 16, y0 + 4)])
    M._crane = crane
    # marina: floating docks and boats
    x0, y0, x1, y1 = lot(2, 0, 4)
    cv.paint(cv.rect(x0 + 2, y0 + 2, x1 - 2, y1 - 2), "night", 0.25, outline=0.0, dither=0.7)     # basin water
    for dy in (12, 26, 40):
        cv.paint(cv.rect(x0 + 4, y0 + dy, x1 - 8, y0 + dy + 1), "wood", 0.45, outline=0.2)
        for bxx in range(x0 + 6, x1 - 10, 8):
            cv.paint(cv.ellipse(bxx, y0 + dy - 4, bxx + 5, y0 + dy - 1), "cream", 0.75, outline=0.3)
            cv.paint(cv.rect(bxx + 2, y0 + dy - 3, bxx + 3, y0 + dy - 2), "wood", 0.5, outline=0.0)
    M.bld(x1 - 9, y0 + 6, x1 - 2, y0 + 50, 6, wall=("wood", 0.4), roof=("cream", 0.5), win=0.3)
    # row 1: warehouses, union hall, fish market
    for bx in (0, 2):
        x0, y0, x1, y1 = lot(bx, 1, 6)
        M.bld(x0 + 1, y0 + 12, x1 - 1, y0 + 28, 10, wall=("gray", 0.3), roof=("wood", 0.36), win=0.2)
        M.bld(x0 + 1, y0 + 34, x1 - 1, y1, 8, wall=("wood", 0.28), roof=("gray", 0.38), win=0.25)
    x0, y0, x1, y1 = lot(1, 1, 6)
    def local117(cv, a, b, c, d):
        M.sign("117", (a + c) // 2 - 5, b + 3, "cream", 0.75, 0.15, 10)
        cv.paint(cv.rect((a + c) // 2 - 2, d - 5, (a + c) // 2 + 2, d), "wood", 0.25, outline=0.2)
    M.bld(x0 + 2, y0 + 14, x1 - 2, y1 - 6, 16, wall=("red", 0.32), roof=("gray", 0.34), win=0.45, face_fn=local117)
    for i in range(3):
        M.car(x0 + 4 + i * 7, y1 - 3)


def downtown(M):
    cv = M.cv
    # towers
    for (bx, by) in ((3, 0), (3, 2)):
        x0, y0, x1, y1 = lot(bx, by, 5)
        M.bld(x0 + 2, y0 + 10, x0 + 18, y0 + 26, 34, wall=("night", 0.42), roof=("gray", 0.46), win=0.55, win_ramp="cream", step=(2, 3))
        M.bld(x0 + 22, y0 + 18, x1 - 2, y1 - 2, 26, wall=("gray", 0.32), roof=("gray", 0.5), win=0.5, win_ramp="amber", step=(2, 2))
    # City Hall with a copper dome
    x0, y0, x1, y1 = lot(3, 1, 4)
    def dome(cv, a, b, c, d):
        cx = (a + c) / 2
        cv.paint(cv.ellipse(cx - 8, b - 4, cx + 8, b + 8) & (cv.yy < b + 5), "felt", cv.sphere(cx - 3, b - 1, 9, 7, base=0.32, k=0.6), outline=0.3)
        cv.paint(cv.rect(int(cx) - 1, b - 8, int(cx) + 1, b - 4), "cream", 0.6, outline=0.2)
        cv.paint(cv.rect(int(cx), b - 10, int(cx), b - 9), "gold", 0.9, outline=0.0)
    def columns(cv, a, b, c, d):
        for xx in range(a + 3, c - 1, 3):
            cv.detail(cv.rect(xx, b + 3, xx, d - 2), add=0.12)
        cv.paint(cv.rect(a + 1, d - 1, c - 1, d), "cream", 0.55, outline=0.0)
    M.bld(x0 + 2, y0 + 16, x1 - 2, y1 - 6, 12, wall=("cream", 0.42), roof=("gray", 0.46), win=0.0, roof_fn=dome, face_fn=columns)
    cv.paint(cv.rect(x0 + 4, y1 - 4, x1 - 4, y1 - 1), "gray", 0.44, outline=0.0)
    # Courthouse with pediment and columns
    x0, y0, x1, y1 = lot(4, 0, 4)
    def pediment(cv, a, b, c, d):
        cv.paint(cv.poly([(a, d + 1), ((a + c) / 2, d - 6), (c, d + 1)]), "cream", 0.5, outline=0.3)
    M.bld(x0 + 3, y0 + 14, x1 - 3, y1 - 8, 14, wall=("cream", 0.38), roof=("gray", 0.42), win=0.0, roof_fn=pediment, face_fn=columns)
    for sy in range(y1 - 7, y1 - 1, 2):
        cv.paint(cv.rect(x0 + 6, sy, x1 - 6, sy), "gray", 0.5, outline=0.0)
    # 9th Precinct with the blue lamp and patrol cars
    x0, y0, x1, y1 = lot(4, 2, 5)
    def police(cv, a, b, c, d):
        M.sign("POLICE", (a + c) // 2 - 11, b + 2, "cream", 0.75, 0.12, 10)
        for lx in (a + 3, c - 3):
            cv.paint(cv.rect(lx, d - 7, lx, d - 6), "cyan", 0.95, emissive=True, outline=0.0)
            cv.light(lx, d - 6, 12, 0.3)
    M.bld(x0 + 2, y0 + 10, x1 - 2, y1 - 10, 14, wall=("gray", 0.36), roof=("night", 0.4), win=0.5, win_ramp="cream", face_fn=police)
    for i in range(3):
        cx = x0 + 5 + i * 10
        cv.paint(cv.rect(cx, y1 - 6, cx + 4, y1 - 5), "ink", 0.35, outline=0.25)
        cv.paint(cv.rect(cx + 1, y1 - 6, cx + 3, y1 - 6), "cream", 0.8, outline=0.0)
    # extra midrise in block 4,1
    x0, y0, x1, y1 = lot(4, 1, 5)
    M.bld(x0 + 2, y0 + 8, x1 - 2, y0 + 28, 22, wall=("wood", 0.3), roof=("gray", 0.44), win=0.5)
    M.bld(x0 + 2, y0 + 34, x1 - 2, y1, 10, wall=("gray", 0.34), roof=("gray", 0.4), win=0.45, win_ramp="cream")


def heights(M):
    cv = M.cv
    # Dr. Weiss: brownstones with trees, one warm window
    x0, y0, x1, y1 = lot(5, 0, 5)
    for i, xx in enumerate((x0 + 1, x0 + 13, x0 + 25)):
        M.bld(xx, y0 + 14, xx + 11, y0 + 30, 14, wall=("wood", 0.3), roof=("gray", 0.4), win=0.3 if i != 1 else 0.9)
    for tx in (x0 + 6, x0 + 18, x0 + 30):
        M.tree(tx, y1 - 8, 3)
    # Heights Avenue: storefronts with awnings
    x0, y0, x1, y1 = lot(5, 1, 5)
    def shopfront(cv, a, b, c, d, aw="red"):
        cv.paint(cv.rect(a + 1, d - 5, c - 1, d - 2), "cream", 0.75, emissive=True, outline=0.0)
        aw_m = cv.rect(a, d - 8, c, d - 6)
        cv.paint(aw_m, aw, 0.55, outline=0.2)
        cv.detail(aw_m & ((cv.xx.astype(int) % 2) == 0), ramp="cream", level=0.7)
        cv.light((a + c) / 2, d - 3, 10, 0.18)
    for i, xx in enumerate((x0 + 1, x0 + 13, x0 + 25)):
        aw = ["red", "felt", "night"][i]
        M.bld(xx, y0 + 18, xx + 11, y0 + 34, 13, wall=("cream", 0.36), roof=("gray", 0.42), win=0.35,
              face_fn=lambda cv, a, b, c, d, aw=aw: shopfront(cv, a, b, c, d, aw))
    for lx in (x0 + 3, x0 + 20, x0 + 36):
        M.lamp(lx, y1 - 4, 12, 0.2)
    # Country club: golf green, bunker, flag, clubhouse, pool
    x0, y0, x1, y1 = lot(6, 0, 4)
    cv.paint(cv.ellipse(x0 + 2, y0 + 20, x1 - 2, y1 - 2), "felt", 0.52, outline=0.2)
    cv.paint(cv.ellipse(x0 + 6, y1 - 12, x0 + 14, y1 - 7), "blond", 0.6, outline=0.2)
    cv.paint(cv.rect(x1 - 12, y0 + 26, x1 - 12, y0 + 32), "cream", 0.8, outline=0.0)
    cv.paint(cv.rect(x1 - 11, y0 + 26, x1 - 9, y0 + 27), "red", 0.7, outline=0.0)
    M.bld(x0 + 4, y0 + 6, x0 + 26, y0 + 16, 7, wall=("cream", 0.44), roof=("red", 0.34), win=0.6)
    cv.paint(cv.rect(x0 + 30, y0 + 8, x1 - 3, y0 + 14), "cyan", 0.55, emissive=True, outline=0.25)
    # Heights Motors: showroom, lot of cars, pennants
    x0, y0, x1, y1 = lot(6, 1, 4)
    def showroom(cv, a, b, c, d):
        cv.paint(cv.rect(a + 2, b + 4, c - 2, d - 1), "cream", 0.7, emissive=True, outline=0.0)
        M.sign("MOTORS", (a + c) // 2 - 11, b + 0, "amber", 0.9, 0.2, 12)
    M.bld(x0 + 3, y0 + 6, x1 - 3, y0 + 18, 9, wall=("gray", 0.4), roof=("gray", 0.5), win=0.0, face_fn=showroom)
    cv.paint(cv.rect(x0 + 2, y0 + 22, x1 - 2, y1 - 2), "gray", 0.4, outline=0.0)
    for r in range(3):
        for c in range(5):
            M.car(x0 + 4 + c * 8, y0 + 25 + r * 8)
    for px in range(x0 + 2, x1 - 1, 2):
        cv.paint(cv.rect(px, y0 + 21, px, y0 + 21), ["red", "amber", "cyan"][(px // 2) % 3], 0.75, outline=0.0)


def midtown(M):
    cv = M.cv
    # The Starlight Room: neon star, marquee, line outside
    x0, y0, x1, y1 = lot(5, 2, 4)
    def starlight(cv, a, b, c, d):
        M.sign("STARLIGHT", a + 2, d - 7, "pink", 0.9, 0.35, 22)
        for bxx in range(a + 2, c - 1, 2):
            cv.paint(cv.rect(bxx, d - 9, bxx, d - 9), "amber", 0.95, emissive=True, outline=0.0)
    def star_roof(cv, a, b, c, d):
        cx, cy = (a + c) / 2, b + 3
        st = cv.poly([(cx, cy - 6), (cx + 2, cy - 1), (cx + 7, cy - 1), (cx + 3, cy + 2), (cx + 5, cy + 7), (cx, cy + 4), (cx - 5, cy + 7), (cx - 3, cy + 2), (cx - 7, cy - 1), (cx - 2, cy - 1)])
        cv.paint(st, "pink", 0.85, emissive=True, outline=0.15)
        cv.light(cx, cy, 30, 0.35)
    M.bld(x0 + 2, y0 + 12, x1 - 2, y1 - 8, 18, wall=("night", 0.3), roof=("night", 0.42), win=0.2, win_ramp="pink", roof_fn=star_roof, face_fn=starlight)
    for i in range(7):
        cv.paint(cv.rect(x0 + 6 + i * 4, y1 - 5, x0 + 6 + i * 4, y1 - 4), ["cream", "red", "cyan", "amber"][i % 4], 0.7, outline=0.0)
    # theater with marquee
    x0, y0, x1, y1 = lot(6, 2, 4)
    def marquee(cv, a, b, c, d):
        m = cv.rect(a + 2, d - 9, c - 2, d - 6)
        cv.paint(m, "gold", 0.6, outline=0.2)
        for bxx in range(a + 2, c - 1, 2):
            cv.paint(cv.rect(bxx, d - 9, bxx, d - 9) | cv.rect(bxx, d - 6, bxx, d - 6), "cream", 0.95, emissive=True, outline=0.0)
        cv.light((a + c) / 2, d - 7, 16, 0.25)
    M.bld(x0 + 2, y0 + 10, x1 - 2, y1 - 8, 20, wall=("red", 0.28), roof=("gray", 0.36), win=0.3, face_fn=marquee)
    # hotel with the vertical HOTEL sign seen from your office window
    x0, y0, x1, y1 = lot(5, 3, 4)
    def hotel_sign(cv, a, b, c, d):
        for i, ch in enumerate("HOTEL"):
            cv.paint(text_mask(cv, ch, c - 5, b + 2 + i * 6), "pink", 0.88, emissive=True, outline=0.0)
        cv.light(c - 4, b + 16, 20, 0.3)
    M.bld(x0 + 3, y0 + 20, x1 - 4, y1 - 4, 26, wall=("wood", 0.3), roof=("gray", 0.44), win=0.55, step=(3, 3), face_fn=hotel_sign)
    # steam baths: skylight dome, chimney steam, BATHS sign
    x0, y0, x1, y1 = lot(6, 3, 4)
    def baths(cv, a, b, c, d):
        M.sign("BATHS", (a + c) // 2 - 9, b + 2, "cyan", 0.85, 0.22, 14)
    def steam(cv, a, b, c, d):
        cv.paint(cv.ellipse(a + 4, b + 1, a + 12, b + 5), "cyan", 0.5, outline=0.2)
        cv.paint(cv.rect(c - 6, b - 4, c - 4, b + 1), "red", 0.32, outline=0.2)
        for k in range(3):
            cv.paint(cv.ellipse(c - 8 - k * 2, b - 10 - k * 4, c - 2 - k * 2, b - 6 - k * 4), "cream", 0.38, outline=0.0, dither=0.95)
    M.bld(x0 + 3, y0 + 14, x1 - 3, y1 - 6, 13, wall=("cream", 0.34), roof=("gray", 0.42), win=0.25, roof_fn=steam, face_fn=baths)
    # Harbor Field: the ballpark under lights
    x0, y0, x1, y1 = lot(5, 4, 3)
    stands = cv.ellipse(x0, y0 + 2, x1, y1)
    cv.paint(stands, "gray", 0.36 + 0.06 * ((cv.yy.astype(int) % 2) == 0), outline=0.3)
    field = cv.ellipse(x0 + 6, y0 + 9, x1 - 6, y1 - 6)
    cv.paint(field, "felt", 0.62, outline=0.2)
    cv.paint(cv.poly([((x0 + x1) / 2, y1 - 9), ((x0 + x1) / 2 + 7, y1 - 16), ((x0 + x1) / 2, y1 - 23), ((x0 + x1) / 2 - 7, y1 - 16)]), "blond", 0.55, outline=0.0)
    for (lx, ly) in ((x0 + 3, y0 + 4), (x1 - 3, y0 + 4), (x0 + 2, y1 - 6), (x1 - 2, y1 - 6)):
        cv.paint(cv.rect(lx - 1, ly - 1, lx + 1, ly), "cream", 0.95, emissive=True, outline=0.0)
        cv.light(lx, ly, 28, 0.35, gamma=1.1)
    # clubs and bars on 6,4
    x0, y0, x1, y1 = lot(6, 4, 5)
    for i, (xx, nm, rp) in enumerate(((x0 + 1, "CLUB", "cyan"), (x0 + 20, "SOUL", "amber"))):
        M.bld(xx, y0 + 12, xx + 17, y1 - 4, 15, wall=("night", 0.32), roof=("gray", 0.36), win=0.35, win_ramp=rp,
              face_fn=lambda cv, a, b, c, d, nm=nm, rp=rp: M.sign(nm, a + 2, b + 2, rp, 0.9, 0.25, 14))


def route9(M):
    cv = M.cv
    # pines and a billboard (7,0)
    x0, y0, x1, y1 = lot(7, 0, 4)
    for _ in range(9):
        M.tree(int(RNG.integers(x0 + 4, x1 - 3)), int(RNG.integers(y0 + 4, y1 - 4)), 2)
    M.bld(x0 + 4, y0 + 22, x1 - 6, y0 + 24, 9, wall=("cream", 0.5), roof=("gray", 0.3), win=0.0,
          face_fn=lambda cv, a, b, c, d: (cv.paint(cv.rect(a + 1, b + 1, c - 1, d - 3), "red", 0.45, outline=0.0),
                                          cv.paint(text_mask(cv, "PORT", a + 2, b + 2), "cream", 0.85, outline=0.0)))
    # Route 9 Motel with a tall neon sign
    x0, y0, x1, y1 = lot(7, 1, 4)
    M.bld(x0 + 2, y0 + 8, x1 - 2, y0 + 22, 8, wall=("cream", 0.36), roof=("red", 0.32), win=0.55, step=(4, 3))
    M.bld(x0 + 2, y0 + 26, x0 + 12, y1 - 4, 8, wall=("cream", 0.34), roof=("red", 0.3), win=0.5, step=(4, 3))
    def motel_sign(cv, a, b, c, d):
        for i, ch in enumerate("MOTEL"):
            cv.paint(text_mask(cv, ch, a + 1, b + 1 + i * 6), "pink", 0.9, emissive=True, outline=0.0)
        cv.light(a + 2, b + 14, 22, 0.35)
    M.bld(x1 - 8, y1 - 8, x1 - 3, y1 - 6, 32, wall=("ink", 0.25), roof=("ink", 0.3), win=0.0, face_fn=motel_sign)
    for i in range(3):
        M.car(x0 + 16 + i * 6, y1 - 12)
    # gas station (7,2)
    x0, y0, x1, y1 = lot(7, 2, 4)
    M.bld(x0 + 4, y0 + 10, x1 - 4, y0 + 20, 4, wall=("cream", 0.4), roof=("cream", 0.66), win=0.0,
          roof_fn=lambda cv, a, b, c, d: [cv.paint(cv.rect(xx, b + 1, xx + 1, b + 2), "cream", 0.95, emissive=True, outline=0.0) for xx in range(a + 3, c - 2, 6)])
    for px in (x0 + 10, x0 + 18, x0 + 26):
        cv.paint(cv.rect(px, y0 + 24, px + 1, y0 + 27), "red", 0.6, outline=0.25)
    cv.light((x0 + x1) / 2, y0 + 20, 26, 0.3)
    M.bld(x0 + 6, y0 + 34, x1 - 6, y1 - 4, 9, wall=("gray", 0.36), roof=("gray", 0.44), win=0.5, face_fn=lambda cv, a, b, c, d: M.sign("GAS", a + 2, b + 1, "amber", 0.9, 0.2, 12))
    # Dottie Mae's roadhouse with motorcycles
    x0, y0, x1, y1 = lot(7, 3, 4)
    M.bld(x0 + 3, y0 + 12, x1 - 3, y0 + 30, 11, wall=("wood", 0.34), roof=("wood", 0.44), win=0.45,
          face_fn=lambda cv, a, b, c, d: M.sign("DOTTIES", a + 2, b + 1, "amber", 0.9, 0.25, 14))
    for i in range(6):
        bx_ = x0 + 4 + i * 6
        cv.paint(cv.rect(bx_, y0 + 34, bx_ + 3, y0 + 35), "silver", 0.5, outline=0.25)
        cv.paint(cv.rect(bx_ + 1, y0 + 33, bx_ + 2, y0 + 33), "ink", 0.3, outline=0.0)
    M.car(x0 + 8, y1 - 8, "wood"); M.car(x0 + 20, y1 - 8, "felt")
    # Route 9 animal farm: red barn, pens
    x0, y0, x1, y1 = lot(7, 4, 4)
    M.bld(x0 + 4, y0 + 8, x0 + 22, y0 + 22, 12, wall=("red", 0.36), roof=("gray", 0.36), win=0.0,
          face_fn=lambda cv, a, b, c, d: (cv.paint(cv.rect(a + 6, d - 7, c - 6, d), "wood", 0.3, outline=0.2),
                                          cv.paint(cv.line([(a + 6, d - 7), (c - 6, d)]) | cv.line([(c - 6, d - 7), (a + 6, d)]), "cream", 0.6, outline=0.0)))
    pen = cv.rect(x0 + 4, y0 + 28, x1 - 4, y1 - 3) & ~cv.rect(x0 + 5, y0 + 29, x1 - 5, y1 - 4)
    cv.paint(pen, "wood", 0.5, outline=0.0)
    cv.paint(cv.rect(x0 + 5, y0 + 29, x1 - 5, y1 - 4), "blond", 0.32, outline=0.0, dither=0.8)
    for (ax, ay, rp) in ((x0 + 10, y0 + 34, "amber"), (x0 + 22, y0 + 38, "ink"), (x0 + 30, y0 + 33, "cream")):
        cv.paint(cv.rect(ax, ay, ax + 2, ay + 1), rp, 0.55, outline=0.2)
    M.bld(x1 - 14, y0 + 10, x1 - 4, y0 + 20, 6, wall=("wood", 0.4), roof=("gray", 0.4), win=0.4,
          face_fn=lambda cv, a, b, c, d: cv.paint(text_mask(cv, "FARM", a + 1, b - 0), "cream", 0.7, outline=0.0))


def street_life(M):
    cv = M.cv
    # street lamps at intersections, moving cars with headlights
    for bx in range(1, 8):
        for by in range(1, 5):
            x, y = bx * CW, by * CH
            if bx <= 3 and by == 1:     # harbor edge
                continue
            M.lamp(x - 4, y - 4, 16, 0.22)
    for _ in range(14):
        if RNG.random() < 0.5:
            bx = int(RNG.integers(1, 8)); y = int(RNG.integers(60, H - 6))
            M.car(bx * CW - 3 + (1 if RNG.random() < 0.5 else -2), y, vertical=True, lights=True)
        else:
            by = int(RNG.integers(1, 5)); x = int(RNG.integers(150, W - 10))
            M.car(x, by * CH - 3 + (1 if RNG.random() < 0.5 else -2), lights=True)


def build():
    M = Map()
    M.ground()
    docks(M); flats(M); downtown(M); heights(M); midtown(M); route9(M)
    M.flush()
    cv = M.cv
    # the gantry crane and the moored ship sit on top of the dock buildings
    cv.paint(M._crane, "amber", 0.55, outline=0.3)
    street_life(M)
    cv.ambient = 0.5
    cv.light(150, 10, 220, 0.12, gamma=1.0)      # moonlight wash from the north
    return cv.render(transparent_bg=False)


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    os.makedirs("out/city", exist_ok=True)
    im = build()
    im.save("out/city/city_map.png")
    upscale(im, 3).save("out/city_map_x3.png")
    print("city map", im.size)
