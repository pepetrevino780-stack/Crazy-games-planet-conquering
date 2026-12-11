"""office_extras.py — what you own shows up in the office.

Every sprite is painted on a full 384 x 280 office canvas with the office's own lights, then cropped, so it
lines up and is lit like the room. Outputs per sprite:
    out/office_extras/office_<id>.png  +  office_<id>.json   {"x", "y", "layer": "bg" | "fg", "z", "slot"}
    (ids: item_safe, item_family_portrait, item_hifi_stereo, item_aquarium, item_jukebox, item_bodyguard,
     pet_parrot, pet_dobermans, pet_crocodile, pet_tiger, pet_lion, pet_lion_cub) + office_fg_oak.png (the oak desk)
Draw order in the game:
    office_bg -> "bg" sprites by z -> visitor (seated sprite) -> office_fg (or office_fg_oak) -> "fg" sprites by z
    -> player's hand layers (art/player/hands_*)
Slots: sprites that share a slot are alternatives (same spot). The game shows one of them: the player's pick,
default = the newest purchase. Sprites with their own slot always show when owned.
"""
import json, os
import numpy as np
from PIL import Image
from pixelkit import Canvas, upscale
import office

W, H = 384, 280
BG_LIGHTS = [(58, 182, 300, 1.25, 1.5), (320, 80, 150, 0.30, 1.2), (192, 140, 230, 0.18, 1.0), (306, 145, 30, 0.16, 1.3)]
FG_LIGHTS = [(58, 182, 260, 1.15, 1.4), (320, 90, 170, 0.22, 1.2), (230, 250, 140, 0.18, 1.0)]


def new(layer="bg"):
    cv = Canvas(W, H)
    cv.ambient = 0.22 if layer == "bg" else 0.24
    cv._layer = layer
    return cv


def finish(cv, extra=(), crop=None):
    for l in list(BG_LIGHTS if cv._layer == "bg" else FG_LIGHTS) + list(extra):
        cv.light(l[0], l[1], l[2], l[3], gamma=(l[4] if len(l) > 4 else 1.2))
    im = cv.render(transparent_bg=True)
    if crop:
        x0, y0, x1, y1 = crop
        return im.crop((x0, y0, x1 + 1, y1 + 1)), x0, y0
    bb = im.getbbox()
    return im.crop(bb), bb[0], bb[1]


# ============================================================ office items
def safe():
    """Wall safe behind the painting: an opaque wall patch that replaces the painting area."""
    cv = new()
    office.room(cv)                                              # identical wallpaper under the patch
    sx0, sy0, sx1, sy1 = 130, 44, 166, 82
    cv.paint(cv.rect(sx0 - 3, sy0 - 3, sx1 + 3, sy1 + 3), "gray", cv.vgrad(sy0, sy1, 0.16, 0.1), outline=0.0)   # recess
    cv.paint(cv.rect(sx0 - 3, sy0 - 3, sx1 + 3, sy0 - 2), "gray", 0.05, outline=0.0)                          # shadow lip
    door = cv.rect(sx0, sy0, sx1, sy1)
    cv.paint(door, "gray", cv.vgrad(sy0, sy1, 0.64, 0.44) + cv.hgrad(sx0, sx1, 0.05, -0.05), outline=0.3)
    cv.detail(cv.rect(sx0 + 2, sy0 + 2, sx1 - 2, sy0 + 2) | cv.rect(sx0 + 2, sy0 + 2, sx0 + 2, sy1 - 2), add=0.12)
    cv.detail(cv.rect(sx0 + 2, sy1 - 2, sx1 - 2, sy1 - 2) | cv.rect(sx1 - 2, sy0 + 2, sx1 - 2, sy1 - 2), add=-0.12)
    for hy in (sy0 + 6, sy1 - 9):                                                                             # hinges
        cv.paint(cv.rect(sx0 - 2, hy, sx0 + 1, hy + 3), "silver", 0.45, outline=0.25)
    dcx, dcy = sx0 + 13, sy0 + 17                                                                             # dial
    cv.paint(cv.ellipse(dcx - 7, dcy - 7, dcx + 7, dcy + 7), "silver", cv.sphere(dcx - 2, dcy - 2, 7, 7, base=0.3, k=0.6), outline=0.3)
    cv.paint(cv.ellipse(dcx - 4, dcy - 4, dcx + 4, dcy + 4), "gray", cv.sphere(dcx - 1, dcy - 1, 4, 4, base=0.38, k=0.5), outline=0.2)
    for a in np.linspace(0, 2 * np.pi, 12, endpoint=False):
        tx, ty = int(round(dcx + np.cos(a) * 6)), int(round(dcy + np.sin(a) * 6))
        cv.detail(cv.rect(tx, ty, tx, ty), add=-0.22)
    cv.paint(cv.rect(dcx, dcy - 9, dcx, dcy - 8), "red", 0.75, outline=0.0)
    hx = sx0 + 27                                                                                             # handle
    cv.paint(cv.ellipse(hx - 3, dcy - 3, hx + 3, dcy + 3), "silver", 0.55, outline=0.3)
    for (ex, ey) in ((hx + 5, dcy + 6), (hx - 6, dcy + 4), (hx + 1, dcy - 7)):
        cv.paint(cv.line([(hx, dcy), (ex, ey)], width=2), "silver", 0.72, outline=0.25)
    cv.paint(cv.rect(sx0 + 7, sy1 - 9, sx0 + 21, sy1 - 5), "gold", 0.66, outline=0.25)                       # maker's plate
    cv.detail(cv.rect(sx0 + 9, sy1 - 7, sx0 + 19, sy1 - 7), add=-0.25)
    # the painting swung open on its left hinge (~75 deg): thin foreshortened trapezoid, free edge nearer = taller
    cv.detail(cv.poly([(124, 36), (130, 38), (130, 86), (124, 88)]), add=-0.08)                              # its shadow
    frame = cv.poly([(108, 36), (124, 32), (124, 90), (108, 86)])
    cv.paint(frame, "gold", cv.vgrad(32, 90, 0.78, 0.42), outline=0.3)
    inner = cv.poly([(110, 40), (122, 37), (122, 85), (110, 82)])
    cv.paint(inner, "amber", cv.vgrad(38, 60, 0.25, 0.75), outline=0.0, dither=0.7)
    cv.paint(cv.ellipse(117, 50, 120, 54) & inner, "amber", 0.98, outline=0.0)                               # sun
    sea = inner & cv.poly([(108, 62), (126, 61), (126, 92), (108, 92)])
    cv.paint(sea, "night", cv.vgrad(61, 86, 0.55, 0.25), outline=0.0, dither=0.7)
    hill = inner & cv.poly([(108, 86), (108, 56), (112, 52), (116, 57), (119, 88)])
    cv.paint(hill, "felt", cv.vgrad(52, 88, 0.45, 0.2), outline=0.0)
    cv.paint(cv.rect(111, 55, 112, 57), "cream", 0.8, outline=0.0)
    cv.paint(cv.rect(124, 33, 125, 89), "gold", 0.35, outline=0.2)                                            # frame thickness
    # picture light stays on the wall
    cv.paint(cv.rect(126, 30, 152, 33), "gold", cv.vgrad(30, 33, 0.85, 0.4), outline=0.25)
    return finish(cv, crop=(100, 22, 178, 98))


def family_portrait():
    cv = new()
    x0, y0, x1, y1 = 191, 24, 231, 76
    cv.paint(cv.rect(x0, y0, x1, y1), "gold", cv.vgrad(y0, y1, 0.74, 0.42), outline=0.3)
    cv.detail(cv.rect(x0 + 1, y0 + 1, x1 - 1, y0 + 1) | cv.rect(x0 + 1, y0 + 1, x0 + 1, y1 - 1), add=0.14)
    cv.detail(cv.rect(x0 + 3, y0 + 3, x1 - 3, y1 - 3), level=0.24)
    ix0, iy0, ix1, iy1 = x0 + 4, y0 + 4, x1 - 4, y1 - 4
    inner = cv.rect(ix0, iy0, ix1, iy1)
    cv.paint(inner, "wood", cv.sphere(211, 42, 22, 30, lx=0.0, ly=-0.2, base=0.2, k=0.32), outline=0.0, dither=0.7)

    def person(head, hair, hair_ramp, hair_lv, body_pts, body_ramp, body_lv, eyes=True):
        hx0, hy0, hx1, hy1 = head
        cv.paint(cv.poly(body_pts) & inner, body_ramp, body_lv, outline=0.15)
        cv.paint(cv.rect((hx0 + hx1) // 2 - 1, hy1 - 1, (hx0 + hx1) // 2 + 1, hy1 + 2) & inner, "skinA", 0.45, outline=0.1)
        cv.paint(cv.ellipse(*head) & inner, "skinA", cv.sphere(hx0 + 2, hy0 + 2, 4, 5, base=0.42, k=0.4), outline=0.15)
        cv.paint(cv.ellipse(*hair) & inner & ~cv.rect(hx0 + 1, (hy0 + hy1) // 2 - 1, hx1 - 1, hy1), hair_ramp, hair_lv, outline=0.1)
        if eyes:
            ey = (hy0 + hy1) // 2
            cv.paint(cv.rect(hx0 + 2, ey, hx0 + 2, ey) | cv.rect(hx1 - 2, ey, hx1 - 2, ey), "skinA", 0.18, outline=0.0)

    person((201, 33, 208, 42), (200, 31, 209, 38), "hair", 0.15,                                              # father
           [(196, 52), (198, 45), (211, 45), (213, 52), (213, 72), (196, 72)], "ink", 0.35)
    cv.paint(cv.poly([(203, 45), (206, 45), (205, 51), (204, 51)]) & inner, "cream", 0.85, outline=0.0)
    cv.paint(cv.rect(204, 46, 205, 52) & inner, "red", 0.42, outline=0.0)
    person((213, 41, 220, 50), (211, 38, 222, 49), "hair", 0.32,                                              # mother
           [(208, 60), (211, 53), (222, 53), (225, 60), (226, 72), (207, 72)], "red", 0.5)
    for px in range(213, 221, 2):
        cv.paint(cv.rect(px, 54 + (1 if 215 <= px <= 218 else 0), px, 54 + (1 if 215 <= px <= 218 else 0)), "cream", 0.95, outline=0.0)
    person((197, 52, 203, 59), (196, 50, 204, 56), "hair", 0.2,                                               # son
           [(195, 66), (196, 61), (204, 61), (205, 66), (205, 72), (195, 72)], "night", 0.38, eyes=False)
    person((207, 57, 212, 63), (206, 55, 213, 62), "blond", 0.5,                                              # daughter
           [(205, 69), (206, 65), (212, 65), (213, 69), (214, 72), (204, 72)], "cream", 0.75, eyes=False)
    cv.paint(cv.rect(212, 56, 213, 57), "pink", 0.7, outline=0.0)
    glare = cv.poly([(ix0, iy0 + 14), (ix0 + 14, iy0), (ix0 + 20, iy0), (ix0, iy0 + 20)])
    cv.detail(glare & inner, add=0.1)
    return finish(cv)


def bodyguard():
    """Big man in a charcoal coat and black turtleneck, standing in front of the door, backlit by its glass."""
    cv = new()
    cx = 32
    legs = cv.rect(cx - 16, 150, cx - 2, 199) | cv.rect(cx + 2, 150, cx + 16, 199)
    cv.paint(legs, "gray", cv.hgrad(cx - 16, cx + 16, 0.16, 0.26), outline=0.3)
    torso = cv.poly([(cx - 23, 96), (cx - 19, 86), (cx - 8, 82), (cx + 8, 82), (cx + 19, 86), (cx + 23, 96),
                     (cx + 22, 150), (cx + 19, 166), (cx - 19, 166), (cx - 22, 150)])
    cv.paint(torso, "gray", cv.sphere(cx + 8, 110, 30, 50, lx=0.6, ly=0.2, base=0.12, k=0.32), outline=0.3)
    tn = cv.poly([(cx - 6, 80), (cx + 6, 80), (cx + 4, 126), (cx - 4, 126)])
    cv.paint(tn, "ink", 0.42, outline=0.2)
    for s in (-1, 1):                                                                                         # lapels
        lap = cv.poly([(cx + 6 * s, 82), (cx + 12 * s, 86), (cx + 9 * s, 104), (cx + 4 * s, 126)])
        cv.paint(lap, "gray", 0.13 if s < 0 else 0.2, outline=0.18)
    cv.paint(cv.rect(cx - 1, 132, cx + 1, 133) | cv.rect(cx - 1, 144, cx + 1, 145), "gray", 0.05, outline=0.0)  # buttons
    for s in (-1, 1):                                                                                         # arms -> hands clasped
        arm = cv.poly([(cx + 23 * s, 96), (cx + 17 * s, 98), (cx + 14 * s, 138), (cx + 4 * s, 147), (cx + 6 * s, 155), (cx + 22 * s, 144)])
        cv.paint(arm, "gray", cv.sphere(cx + 18 * s, 112, 8, 30, lx=0.6, ly=0.1, base=0.14, k=0.3), outline=0.3)
    cv.paint(cv.ellipse(cx - 7, 144, cx + 7, 156), "skinB", cv.sphere(cx + 2, 147, 7, 6, lx=0.5, ly=0.3, base=0.28, k=0.4), outline=0.3)
    cv.detail(cv.line([(cx - 3, 147), (cx - 1, 153)]) | cv.line([(cx + 2, 147), (cx + 3, 153)]), add=-0.08)
    neck = cv.rect(cx - 6, 74, cx + 6, 84)
    cv.paint(neck, "skinB", cv.hgrad(cx - 6, cx + 6, 0.2, 0.34), outline=0.2)
    head = cv.ellipse(cx - 7, 57, cx + 7, 77) | cv.rect(cx - 6, 66, cx + 6, 76)
    cv.paint(head, "skinB", cv.sphere(cx + 3, 66, 8, 11, lx=0.55, ly=0.35, base=0.22, k=0.42), outline=0.32)
    for s in (-1, 1):
        cv.paint(cv.ellipse(cx + 7 * s - 2, 63, cx + 7 * s + 2, 70), "skinB", 0.25 if s < 0 else 0.34, outline=0.25)
    hair = (cv.ellipse(cx - 8, 54, cx + 8, 68) & cv.rect(0, 0, W, 63)) | cv.rect(cx - 8, 58, cx - 6, 66) | cv.rect(cx + 6, 58, cx + 8, 66)
    cv.paint(hair, "hair", cv.vgrad(54, 66, 0.32, 0.12), outline=0.25)
    cv.detail(cv.line([(cx - 5, 57), (cx + 5, 56)]), add=0.12)
    cv.paint(cv.rect(cx - 6, 64, cx - 1, 67) | cv.rect(cx + 1, 64, cx + 6, 67) | cv.rect(cx - 1, 65, cx + 1, 65), "ink", 0.15, outline=0.12)
    cv.px(cx - 5, 64, "#5a6170"); cv.px(cx + 2, 64, "#5a6170")
    cv.paint(cv.rect(cx - 4, 71, cx + 4, 72), "hair", 0.12, outline=0.0)                                      # mustache
    cv.paint(cv.rect(cx - 2, 74, cx + 2, 74), "skinB", 0.12, outline=0.0)
    cv.paint(cv.line([(cx + 7, 69), (cx + 9, 76), (cx + 9, 86)]), "cream", 0.45, outline=0.0)                  # earpiece cord
    rim = cv.line([(cx + 23, 96), (cx + 22, 150)]) | cv.line([(cx + 19, 86), (cx + 23, 96)])
    cv.detail(rim & torso, add=0.08)
    return finish(cv)


def hifi_speakers():
    cv = new()
    for (x0, x1) in ((266, 282), (349, 365)):
        y0, y1 = 115, 151
        cv.paint(cv.rect(x0, y0, x1, y1), "wood", cv.hgrad(x0, x1, 0.5, 0.3), outline=0.3)
        cv.detail(cv.rect(x0, y0, x1, y0), add=0.18)
        grille = cv.rect(x0 + 2, y0 + 3, x1 - 2, y1 - 5)
        cv.paint(grille, "wood", cv.vgrad(y0, y1, 0.17, 0.1) + 0.03 * ((cv.xx.astype(int) % 2) == 0), outline=0.2, dither=0.2)
        cv.paint(cv.rect((x0 + x1) // 2 - 1, y1 - 3, (x0 + x1) // 2 + 1, y1 - 3), "silver", 0.75, outline=0.0)
    return finish(cv)


def aquarium():
    cv = new()
    x0, y0, x1, y1 = 93, 112, 145, 142
    stand = cv.rect(x0 + 1, y1 + 1, x1 - 1, 200)
    cv.paint(stand, "wood", cv.vgrad(y1, 200, 0.44, 0.26) + cv.hgrad(x0, x1, 0.04, -0.04), outline=0.3)
    cv.paint(cv.rect(x0 - 1, y1 + 1, x1 + 1, y1 + 4), "wood", cv.vgrad(y1, y1 + 4, 0.72, 0.42), outline=0.25)
    mid = (x0 + x1) // 2
    for (a, b) in ((x0 + 4, mid - 2), (mid + 2, x1 - 4)):
        cv.detail(cv.rect(a, y1 + 9, b, 196), add=0.05)
        cv.detail(cv.rect(a, y1 + 9, b, y1 + 9) | cv.rect(a, y1 + 9, a, 196), add=-0.1)
    for kx in (mid - 4, mid + 3):
        cv.paint(cv.rect(kx, 166, kx + 1, 168), "gold", 0.8, outline=0.2)
    cv.paint(cv.rect(x0 - 1, y0 - 6, x1 + 1, y0 - 1), "ink", cv.vgrad(y0 - 6, y0, 0.45, 0.25), outline=0.3)   # hood
    cv.paint(cv.rect(x0 - 1, y0 - 1, x1 + 1, y0 - 1), "silver", 0.55, outline=0.0)
    tank = cv.rect(x0, y0, x1, y1)
    cv.paint(tank, "cyan", cv.vgrad(y0, y1, 0.66, 0.26) + 0.04 * np.sin(cv.xx * 0.7 + cv.yy * 0.3), emissive=True, outline=0.32, dither=0.8)
    cv.paint(cv.rect(x0 + 1, y0, x1 - 1, y0 + 1), "cyan", 0.9, emissive=True, outline=0.0)
    cv.paint(cv.rect(x0 + 1, y1 - 4, x1 - 1, y1 - 1), "blond", cv.vgrad(y1 - 4, y1, 0.62, 0.4), emissive=True, outline=0.0, dither=0.9)
    rng = np.random.default_rng(4)
    for px in (x0 + 4, x0 + 7, x0 + 10, x1 - 6, x1 - 3):                                                   # vallisneria
        top = int(rng.integers(y0 + 5, y0 + 14))
        pts = [(px + 1.4 * np.sin(t * 0.35 + px), t) for t in range(y1 - 3, top, -2)]
        cv.paint(cv.line(pts, width=1), "felt", float(rng.uniform(0.45, 0.65)), emissive=True, outline=0.0)
    for (lx, ly) in ((x0 + 16, y1 - 10), (x0 + 20, y1 - 13), (x0 + 24, y1 - 9)):                          # broad plant
        cv.paint(cv.ellipse(lx - 3, ly - 5, lx + 3, ly + 5), "felt", 0.55, emissive=True, outline=0.0)
    hx, hy = x0 + 36, y1 - 10                                                                                # diving helmet
    cv.paint(cv.ellipse(hx - 4, hy - 4, hx + 4, hy + 4) | cv.rect(hx - 5, hy + 3, hx + 5, hy + 6), "gold", cv.sphere(hx - 1, hy - 2, 5, 5, base=0.4, k=0.5), emissive=True, outline=0.25)
    cv.paint(cv.ellipse(hx - 2, hy - 2, hx + 2, hy + 2), "cyan", 0.25, emissive=True, outline=0.0)
    for k, by in enumerate(range(y0 + 4, hy - 6, 4)):
        cv.paint(cv.rect(hx + (k % 2), by, hx + (k % 2), by), "cream", 0.95, emissive=True, outline=0.0)
    for (fx, fy, rp, lv, big) in ((x0 + 9, y0 + 9, "silver", 0.85, True), (x0 + 28, y0 + 7, "amber", 0.8, False), (x0 + 40, y0 + 15, "amber", 0.75, False),
                                  (x0 + 17, y0 + 18, "cyan", 0.95, False), (x0 + 22, y0 + 20, "cyan", 0.95, False), (x0 + 46, y0 + 9, "red", 0.75, False)):
        if big:                                                                                             # angelfish
            cv.paint(cv.poly([(fx, fy), (fx + 4, fy - 4), (fx + 4, fy + 4)]) | cv.rect(fx + 1, fy - 1, fx + 5, fy + 1), rp, lv, emissive=True, outline=0.0)
            cv.paint(cv.rect(fx + 3, fy - 3, fx + 3, fy + 3), "ink", 0.6, emissive=True, outline=0.0)
        else:
            cv.paint(cv.rect(fx, fy, fx + 3, fy + 1) | cv.rect(fx + 4, fy - 1, fx + 4, fy + 2), rp, lv, emissive=True, outline=0.0)
    cv.detail(cv.line([(x0 + 2, y0 + 12), (x0 + 12, y0 + 2)], width=2) & tank, add=0.1)                    # glass glare
    cv.detail(cv.line([(x0 + 6, y1 - 2), (x0 + 30, y0 + 2)]) & tank, add=0.05)
    return finish(cv, [(119, 128, 46, 0.35, 1.2)])


def jukebox():
    """Old bubbler-style jukebox: glowing arch tubes, record window, selector strip, gold grille."""
    cv = new()
    x0, x1, top = 99, 139, 118
    cx = (x0 + x1) / 2
    body = cv.ellipse(x0, top, x1, top + 38) | cv.rect(x0, top + 19, x1, 200)
    cv.paint(body, "wood", cv.hgrad(x0, x1, 0.5, 0.26), outline=0.32)
    tubes = (cv.ellipse(x0 + 1, top + 1, x1 - 1, top + 37) & ~cv.ellipse(x0 + 5, top + 5, x1 - 5, top + 33) & cv.rect(0, 0, W, top + 19)) \
        | cv.rect(x0 + 1, top + 19, x0 + 4, 190) | cv.rect(x1 - 4, top + 19, x1 - 1, 190)
    band = ((cv.yy.astype(int) + (cv.xx.astype(int) // 2)) // 6) % 3
    cv.paint(tubes, "amber", 0.8 + 0.06 * (band == 1), emissive=True, outline=0.2, dither=0.5)
    cv.detail(tubes & (band == 2), ramp="pink", level=0.72)
    cv.detail(tubes & (band == 0) & cv.rect(0, top + 30, W, H), ramp="cyan", level=0.72)
    for by in range(top + 26, 188, 7):                                                                     # bubbles
        for bx in (x0 + 2, x1 - 3):
            cv.paint(cv.rect(bx, by + (bx % 3), bx, by + (bx % 3)), "cream", 0.95, emissive=True, outline=0.0)
    win = cv.ellipse(x0 + 7, top + 6, x1 - 7, top + 34) & cv.rect(0, 0, W, top + 28)
    cv.paint(win, "cream", cv.vgrad(top + 6, top + 28, 0.72, 0.5), emissive=True, outline=0.28, dither=0.6)
    for k, ry in enumerate(range(top + 14, top + 27, 3)):                                                    # record stack
        cv.paint(cv.ellipse(cx - 10 + k, ry, cx + 10 - k, ry + 2) & win, "ink", 0.35, emissive=True, outline=0.0)
    cv.paint(cv.ellipse(cx - 2, top + 12, cx + 2, top + 14) & win, "red", 0.75, emissive=True, outline=0.0)
    cv.paint(cv.rect(x0 + 6, top + 29, x1 - 6, top + 30), "silver", 0.75, outline=0.15)
    sel = cv.rect(x0 + 7, top + 32, x1 - 7, top + 39)                                                       # selector strip
    cv.paint(sel, "silver", cv.vgrad(top + 32, top + 39, 0.7, 0.45), outline=0.28)
    for k, bx in enumerate(range(x0 + 9, x1 - 8, 2)):
        cv.paint(cv.rect(bx, top + 35, bx, top + 36), "red" if k % 4 == 0 else "cream", 0.85, emissive=True, outline=0.0)
    grille = cv.rect(x0 + 8, top + 44, x1 - 8, 192)
    cv.paint(grille, "wood", 0.14, outline=0.25)
    lattice = grille & ((((cv.xx + cv.yy).astype(int) % 5) == 0) | (((cv.xx - cv.yy).astype(int) % 5) == 0))
    cv.paint(lattice, "gold", cv.vgrad(top + 44, 192, 0.7, 0.4), outline=0.0)
    cv.paint(cv.rect(x0 + 6, top + 41, x1 - 6, top + 42) | cv.rect(x0 + 6, 194, x1 - 6, 195), "silver", 0.7, outline=0.15)
    return finish(cv, [(119, 140, 50, 0.3, 1.2)])


# ============================================================ pets
def parrot():
    """African grey on the visitor chair's top rail (it hears every word)."""
    cv = new()
    chair_back = cv.rrect(158, 96, 226, 216, 16)
    tail = cv.poly([(219, 88), (224, 91), (229, 104), (224, 106)]) & ~chair_back
    cv.paint(tail, "red", cv.vgrad(88, 106, 0.6, 0.38), outline=0.25)
    body = cv.ellipse(211, 80, 225, 99)
    cv.paint(body, "gray", cv.sphere(214, 84, 9, 12, lx=-0.6, ly=-0.5, base=0.42, k=0.4), outline=0.3)
    cv.detail(body & (((cv.xx.astype(int) * 2 + cv.yy.astype(int) * 3) % 5) == 0) & cv.rect(0, 86, W, H), add=-0.06)
    wing = cv.ellipse(216, 83, 227, 99)
    cv.paint(wing, "gray", cv.sphere(219, 86, 8, 10, lx=-0.6, ly=-0.5, base=0.3, k=0.3), outline=0.28)
    for k in range(3):
        cv.detail(cv.line([(219 + k * 2, 90), (222 + k * 2, 99)]) & wing, add=-0.08)
    cv.detail(cv.ellipse(220, 94, 228, 101) & wing, add=-0.1)
    head = cv.ellipse(208, 71, 221, 84)
    cv.paint(head, "gray", cv.sphere(211, 74, 8, 8, lx=-0.6, ly=-0.6, base=0.5, k=0.36), outline=0.3)
    cv.detail(head & (((cv.xx.astype(int) + cv.yy.astype(int) * 2) % 4) == 0), add=-0.05)
    cv.paint(cv.ellipse(209, 74, 215, 80), "cream", 0.86, outline=0.0)                                       # bare face
    cv.paint(cv.rect(211, 76, 212, 77), "blond", 0.9, outline=0.0)
    cv.px(211, 76, "#0b0b0e")
    beak = cv.poly([(209, 77), (205, 78), (204, 81), (206, 84), (208, 82), (209, 81)])
    cv.paint(beak, "ink", 0.32, outline=0.25)
    cv.detail(cv.rect(205, 78, 207, 78), add=0.25)
    cv.paint(cv.rect(213, 96, 216, 98) | cv.rect(219, 97, 222, 99), "gray", 0.18, outline=0.15)              # feet
    return finish(cv)


def doberman(cv, cx, top, tilt=0):
    """Sitting upright, facing the room (front view); top = top of the skull."""
    hx = cx + tilt
    for s in (-1, 1):                                                                                         # haunches
        cv.paint(cv.ellipse(cx + s * 7 - 6, top + 46, cx + s * 7 + 6, top + 76), "gray", 0.08, outline=0.25)
    for s in (-1, 1):                                                                                         # front legs
        leg = cv.rect(cx + s * 4 - 2, top + 44, cx + s * 4 + 1, top + 78)
        cv.paint(leg, "gray", 0.13 + (0.04 if s < 0 else 0), outline=0.25)
        cv.detail(cv.rect(cx + s * 4 - 2, top + 70, cx + s * 4 + 1, top + 78) & leg, ramp="amber", level=0.22)
    chest = cv.poly([(cx - 7, top + 50), (cx - 8, top + 32), (cx - 6, top + 21), (cx + 6, top + 21), (cx + 8, top + 32), (cx + 7, top + 50)])
    cv.paint(chest, "gray", cv.sphere(cx - 3, top + 30, 9, 18, lx=-0.4, ly=-0.5, base=0.06, k=0.28), outline=0.28)
    for s in (-1, 1):
        cv.detail(cv.poly([(cx + s * 1, top + 25), (cx + s * 4, top + 25), (cx + s * 2, top + 28)]) & chest, ramp="amber", level=0.2)
    neck = cv.poly([(hx - 5, top + 9), (hx + 5, top + 9), (cx + 6, top + 24), (cx - 6, top + 24)])
    cv.paint(neck, "gray", 0.13, outline=0.2)
    for k in range(-5, 6, 2):                                                                                 # chain collar
        cy = top + 19 + abs(k) // 3
        cv.paint(cv.rect(cx + k, cy, cx + k, cy), "silver", 0.8, outline=0.0)
    skull = cv.ellipse(hx - 6, top, hx + 6, top + 12)
    muzzle = cv.poly([(hx - 4, top + 7), (hx + 4, top + 7), (hx + 3, top + 18), (hx - 3, top + 18)])
    cv.paint(skull | muzzle, "gray", cv.sphere(hx - 2, top + 4, 8, 10, lx=-0.4, ly=-0.6, base=0.08, k=0.32), outline=0.3)
    cv.detail(muzzle & cv.rect(0, top + 12, W, H) & ~cv.rect(hx - 1, 0, hx + 1, H), ramp="amber", level=0.2)
    for s in (-1, 1):
        ear = cv.poly([(hx + s * 3, top + 2), (hx + s * 7, top - 9), (hx + s * 7, top + 3)])
        cv.paint(ear, "gray", 0.18, outline=0.3)
        cv.detail(cv.poly([(hx + s * 4, top + 1), (hx + s * 6, top - 5), (hx + s * 6, top + 2)]) & ear, add=-0.1)
        bx = hx + s * 3
        cv.paint(cv.rect(bx, top + 4, bx, top + 4), "amber", 0.3, outline=0.0)                                # brow spots
        cv.px(bx, top + 6, "#5a2a0c")                                                                        # dark eyes
    cv.paint(cv.rect(hx - 1, top + 17, hx + 1, top + 18), "ink", 0.05, outline=0.0)
    cv.px(hx, top + 17, "#474852")


def dobermans():
    """A pair flanking whatever stands in the bay (jukebox or aquarium stays visible between them)."""
    cv = new()
    doberman(cv, 97, 126, tilt=1)
    doberman(cv, 141, 125, tilt=-1)
    return finish(cv)


def crocodile():
    cv = new()
    x0, y0, x1, y1 = 266, 160, 364, 200
    tank = cv.rect(x0, y0, x1, y1)
    water = cv.rect(x0 + 2, y0 + 6, x1 - 2, y1)
    cv.paint(tank, "gray", 0.22, outline=0.3)
    cv.paint(cv.rect(x0 + 2, y0 + 2, x1 - 2, y0 + 5), "felt", 0.12, outline=0.0)                              # air gap
    cv.paint(water, "felt", cv.vgrad(y0 + 6, y1, 0.42, 0.14) + 0.03 * np.sin(cv.xx * 0.5 + cv.yy * 0.9), outline=0.0, dither=0.8)
    under = cv.ellipse(296, y0 + 8, 352, y0 + 26) | cv.line([(350, 176), (360, 184), (346, 192), (318, 194)], width=5)
    cv.detail(under & water, add=-0.12)                                                                       # body under water
    cv.paint(cv.rect(x0 + 2, y0 + 6, x1 - 2, y0 + 6), "felt", 0.62, outline=0.0)                             # waterline
    for gx in range(x0 + 6, x1 - 4, 9):
        cv.px(gx, y0 + 6, "#79b894")
    snout = cv.poly([(274, 166), (276, 162), (298, 161), (306, 158), (314, 160), (316, 166)])
    cv.paint(snout, "felt", cv.vgrad(157, 166, 0.36, 0.2), outline=0.3)
    cv.detail(snout & (((cv.xx.astype(int) + cv.yy.astype(int)) % 3) == 0), add=-0.06)
    cv.paint(cv.ellipse(273, 161, 278, 165), "felt", 0.3, outline=0.25)                                      # nostrils
    for ex in (303, 309):
        cv.paint(cv.ellipse(ex, 155, ex + 5, 160), "felt", 0.32, outline=0.3)
        cv.paint(cv.rect(ex + 2, 157, ex + 3, 157), "amber", 0.95, emissive=True, outline=0.0)
    for k, sx in enumerate(range(318, 352, 4)):                                                              # back scutes
        cv.paint(cv.rect(sx, 163 + (k % 2), sx + 2, 166), "felt", 0.28, outline=0.25)
    for gx in (x0 + 2, x1 - 3):
        cv.paint(cv.rect(gx, y0 + 2, gx + 1, y1), "gray", 0.45, outline=0.0)                                 # corner posts
    cv.paint(cv.rect(x0, y0, x1, y0 + 1), "silver", 0.55, outline=0.0)
    glare = (cv.line([(x0 + 8, y1), (x0 + 30, y0 + 2)], width=3) | cv.line([(x0 + 40, y1), (x0 + 58, y0 + 2)])) & water
    cv.detail(glare, add=0.08)
    for (rx, ry) in ((x0 + 14, 191), (x0 + 70, 193)):
        cv.paint(cv.ellipse(rx - 6, ry - 3, rx + 6, ry + 5), "gray", 0.3, outline=0.2)
    return finish(cv)


def big_cat(kind):
    """Tiger or grown lion lying in front of the credenza, head toward the camera on the right."""
    cv = new()
    tiger = kind == "tiger"
    coat = "amber" if tiger else "blond"
    clv = (0.36, 0.3) if tiger else (0.4, 0.3)
    hx, hy = 338, 162
    body = cv.poly([(262, 202), (262, 178), (270, 164), (292, 159), (316, 153), (332, 151), (344, 166), (348, 202)])
    haunch = cv.ellipse(258, 158, 302, 208)
    cv.paint(body | haunch, coat, cv.sphere(300, 158, 60, 40, lx=-0.4, ly=-0.7, base=clv[1], k=0.32), outline=0.3)
    cv.detail(cv.line([(266, 176), (276, 166), (292, 162)], width=2) & haunch, add=0.05)                    # thigh highlight
    cv.detail(cv.rect(262, 195, 348, 202) & (body | haunch), ramp="cream", level=0.52)                       # belly fur
    rng = np.random.default_rng(21 if tiger else 22)
    if tiger:                                                                                                # irregular tapered stripes
        x = 266
        while x < 330:
            y0 = int(rng.integers(152, 160)); ln = int(rng.integers(18, 34)); w0 = int(rng.integers(2, 4))
            for t in range(ln):
                yy = y0 + t
                xx = x + 2.2 * np.sin(t * 0.22 + x) - t * 0.08
                w = max(1, int(round(w0 * (1 - t / ln) + 0.4)))
                cv.detail(cv.rect(int(xx), yy, int(xx) + w - 1, yy) & (body | haunch) & cv.rect(0, 0, W, 194), ramp="ink", level=0.3)
            if rng.random() < 0.35:                                                                          # forked stripe
                for t in range(8):
                    cv.detail(cv.rect(int(x + 3 + t * 0.5), y0 + 6 + t, int(x + 3 + t * 0.5), y0 + 6 + t) & (body | haunch), ramp="ink", level=0.3)
            x += int(rng.integers(5, 9))
        tail = cv.line([(266, 192), (284, 197), (306, 195), (318, 191)], width=4)
        cv.paint(tail, coat, 0.42, outline=0.3)
        for tx in (287, 296, 306):
            cv.detail(cv.rect(tx, 190, tx + 1, 200) & tail, ramp="ink", level=0.3)
        cv.detail(cv.rect(314, 187, 320, 196) & tail, ramp="ink", level=0.25)
    else:
        tail = cv.line([(266, 192), (284, 197), (306, 195), (316, 192)], width=3)
        cv.paint(tail, coat, 0.42, outline=0.3)
        cv.paint(cv.ellipse(313, 187, 322, 196), "wood", 0.3, outline=0.25)
        ang = np.arctan2(cv.yy - hy, cv.xx - hx)
        rr = np.sqrt(((cv.xx - hx) / 25) ** 2 + ((cv.yy - hy - 3) / 27) ** 2)
        shag = rr < 1.0 + 0.08 * np.sin(ang * 9 + 1.0) + 0.06 * np.sin(ang * 17 + 0.4)
        cv.paint(shag, "wood", cv.sphere(hx - 8, hy - 12, 28, 30, lx=-0.5, ly=-0.6, base=0.22, k=0.42), outline=0.3, dither=0.8)
        cv.detail(shag & (((cv.xx.astype(int) * 3 + cv.yy.astype(int)) % 4) == 0), add=-0.07)
        inner_mane = cv.ellipse(hx - 20, hy - 19, hx + 20, hy + 22) & shag
        cv.detail(inner_mane, ramp="blond", level=cv.sphere(hx - 6, hy - 10, 22, 24, lx=-0.5, ly=-0.6, base=0.12, k=0.3))
    for s in (-1, 1):                                                                                         # front legs + paws
        lx0 = hx + (4 if s > 0 else -14)
        cv.paint(cv.rect(lx0, hy + 12, lx0 + 10, 198), coat, 0.36 + (0.04 if s < 0 else 0), outline=0.3)
        cv.paint(cv.ellipse(lx0 - 1, 188, lx0 + 11, 200), coat, 0.44, outline=0.3)
        for tx in (lx0 + 3, lx0 + 6):
            cv.detail(cv.rect(tx, 191, tx, 195), add=-0.12)
    # ears behind the head
    for s in (-1, 1):
        ear = cv.ellipse(hx + 12 * s - 5, hy - 19, hx + 12 * s + 5, hy - 9)
        if tiger:
            cv.paint(ear, "ink", 0.35, outline=0.3)
            cv.detail(cv.ellipse(hx + 12 * s - 3, hy - 17, hx + 12 * s + 3, hy - 11) & ear, ramp="cream", level=0.66)
        else:
            cv.paint(ear & cv.rect(0, 0, W, hy - 12), coat, 0.3, outline=0.25)
    # head: flat crown, broad cheeks, tapering chin
    head = cv.poly([(hx - 12, hy - 13), (hx - 5, hy - 16), (hx + 5, hy - 16), (hx + 12, hy - 13), (hx + 17, hy - 3), (hx + 18, hy + 6),
                    (hx + 13, hy + 13), (hx + 6, hy + 17), (hx - 6, hy + 17), (hx - 13, hy + 13), (hx - 18, hy + 6), (hx - 17, hy - 3)])
    cv.paint(head, coat, cv.sphere(hx - 5, hy - 7, 19, 19, lx=-0.5, ly=-0.6, base=clv[0], k=0.34), outline=0.3)
    if tiger:
        ruff = cv.poly([(hx - 18, hy + 1), (hx - 12, hy + 3), (hx - 8, hy + 14), (hx - 13, hy + 13), (hx - 18, hy + 7)])
        cv.detail((ruff | cv.poly([(hx + 18, hy + 1), (hx + 12, hy + 3), (hx + 8, hy + 14), (hx + 13, hy + 13), (hx + 18, hy + 7)])) & head, ramp="cream", level=0.68)
    else:
        cv.detail(cv.rect(hx - 16, hy - 14, hx + 16, hy - 9) & head, add=-0.05)                              # heavy brow
    cv.paint(cv.rect(hx - 3, hy - 11, hx + 3, hy + 1) & head, coat, clv[0] + 0.12, outline=0.0)                 # nose bridge
    pads = cv.ellipse(hx - 7, hy + 2, hx, hy + 9) | cv.ellipse(hx, hy + 2, hx + 7, hy + 9)
    cv.paint(pads, "cream", cv.vgrad(hy + 2, hy + 9, 0.88, 0.7), outline=0.0)
    for (dx, dy) in ((-5, 5), (-3, 6), (-5, 7), (5, 5), (3, 6), (5, 7)):
        cv.px(hx + dx, hy + dy, "#857a68")
    cv.paint(cv.rect(hx - 4, hy + 10, hx + 4, hy + 15) & head, "cream", 0.74, outline=0.0)                      # chin
    nose = cv.poly([(hx - 4, hy), (hx + 4, hy), (hx + 2, hy + 3), (hx - 2, hy + 3)])
    cv.paint(nose, "red", 0.5 if tiger else 0.38, outline=0.0)
    cv.detail(cv.rect(hx - 2, hy + 3, hx + 2, hy + 3), ramp="red", level=0.15)
    cv.detail(cv.rect(hx - 2, hy, hx - 1, hy), add=0.2)
    lip = cv.line([(hx, hy + 3), (hx, hy + 8)]) | cv.line([(hx - 6, hy + 9), (hx - 1, hy + 8)]) | cv.line([(hx + 1, hy + 8), (hx + 6, hy + 9)])
    cv.paint(lip, "ink", 0.3, outline=0.0)
    for s in (-1, 1):                                                                                         # eyes + tear marks
        e0 = hx + (4 if s > 0 else -9)
        cv.paint(cv.rect(e0, hy - 5, e0 + 5, hy - 3), "ink", 0.12, outline=0.0)
        cv.paint(cv.rect(e0 + 1, hy - 5, e0 + 4, hy - 4), "amber" if tiger else "gold", 0.82, outline=0.0)
        cv.px(e0 + (1 if s > 0 else 3), hy - 4, "#0b0b0e")
        cv.paint(cv.line([(hx + 4 * s, hy - 3), (hx + 3 * s, hy + 1)]), "ink" if tiger else "wood", 0.25, outline=0.0)
        if tiger:
            cv.detail(cv.rect(e0, hy - 8, e0 + 5, hy - 7) & head, ramp="cream", level=0.8)
    if tiger:
        marks = [((hx - 1, hy - 15), (hx - 1, hy - 11)), ((hx + 1, hy - 15), (hx + 1, hy - 11)),
                 ((hx - 5, hy - 15), (hx - 4, hy - 10)), ((hx + 5, hy - 15), (hx + 4, hy - 10)),
                 ((hx - 10, hy - 13), (hx - 7, hy - 9)), ((hx + 10, hy - 13), (hx + 7, hy - 9)),
                 ((hx - 17, hy - 1), (hx - 11, hy + 1)), ((hx - 18, hy + 4), (hx - 12, hy + 5)), ((hx - 15, hy + 9), (hx - 11, hy + 8)),
                 ((hx + 17, hy - 1), (hx + 11, hy + 1)), ((hx + 18, hy + 4), (hx + 12, hy + 5)), ((hx + 15, hy + 9), (hx + 11, hy + 8))]
        for a, b in marks:
            cv.detail(cv.line([a, b]) & head, ramp="ink", level=0.28)
    return finish(cv)


def lion_cub():
    """Asleep on the desk, far right of the blotter (fg layer): curled, head down on its big paws."""
    cv = new("fg")
    body = cv.ellipse(244, 191, 296, 214)
    cv.paint(body, "blond", cv.sphere(266, 194, 30, 14, lx=-0.5, ly=-0.8, base=0.3, k=0.34), outline=0.3)
    rng = np.random.default_rng(12)
    for _ in range(22):                                                                                      # faint cub spots
        sx, sy = int(rng.integers(248, 292)), int(rng.integers(194, 208))
        cv.detail(cv.rect(sx, sy, sx + 1, sy) & body, add=-0.06)
    hip = cv.ellipse(272, 195, 298, 214)
    cv.paint(hip, "blond", cv.sphere(282, 198, 14, 10, lx=-0.5, ly=-0.8, base=0.3, k=0.32), outline=0.28)
    tail = cv.line([(296, 208), (292, 214), (274, 216), (262, 214)], width=3)
    cv.paint(tail, "blond", 0.34, outline=0.28)
    cv.paint(cv.ellipse(258, 211, 264, 216), "wood", 0.32, outline=0.2)
    for (ex0, ey0) in ((238, 186), (246, 188)):                                                               # ears, laid back
        ear = cv.ellipse(ex0, ey0, ex0 + 8, ey0 + 8)
        cv.paint(ear, "blond", 0.3, outline=0.3)
        cv.detail(cv.ellipse(ex0 + 2, ey0 + 2, ex0 + 6, ey0 + 6) & ear, ramp="wood", level=0.3)
    head = cv.ellipse(230, 190, 254, 210)
    cv.paint(head, "blond", cv.sphere(238, 194, 13, 11, lx=-0.5, ly=-0.8, base=0.36, k=0.34), outline=0.3)
    muzzle = cv.ellipse(223, 199, 239, 210)
    cv.paint(muzzle, "blond", cv.sphere(229, 201, 8, 6, lx=-0.5, ly=-0.8, base=0.48, k=0.3), outline=0.28)
    cv.detail(cv.ellipse(224, 204, 236, 210) & muzzle, ramp="cream", level=0.74)
    cv.paint(cv.rect(223, 201, 225, 202), "red", 0.36, outline=0.0)                                         # nose
    cv.paint(cv.rect(224, 203, 224, 205) | cv.rect(225, 206, 227, 206), "wood", 0.25, outline=0.0)
    cv.paint(cv.line([(232, 199), (236, 198)]), "wood", 0.2, outline=0.0)                                    # closed eye
    cv.detail(cv.line([(233, 200), (236, 200)]) & head, add=-0.06)
    for (px0, py0, px1, py1) in ((220, 208, 234, 217), (232, 210, 246, 218)):                               # big paws
        paw = cv.ellipse(px0, py0, px1, py1)
        cv.paint(paw, "blond", cv.vgrad(py0, py1, 0.5, 0.36), outline=0.28)
        for tx in (px0 + 4, px0 + 7, px0 + 10):
            cv.detail(cv.rect(tx, py1 - 3, tx, py1 - 1) & paw, add=-0.12)
    return finish(cv)


# ============================================================ desk upgrade
def desk_oak(cv):
    D = office.DESK_Y
    top = cv.rect(0, D, W - 1, H - 1)
    grain = 0.05 * np.sin(cv.yy * 1.1 + 3.0 * np.sin(cv.xx * 0.03)) + 0.025 * np.sin(cv.xx * 0.27 + cv.yy * 0.15)
    cv.paint(top, "blond", cv.vgrad(D, H, 0.2, 0.34) + grain, outline=0.0, dither=0.3)
    cv.paint(cv.rect(0, D, W - 1, D + 3), "gold", cv.vgrad(D, D + 3, 0.9, 0.5), outline=0.35)               # brass edge
    bl = cv.rect(92, 210, 296, H - 1)
    cv.paint(bl, "red", cv.vgrad(210, H, 0.36, 0.5) + 0.025 * np.sin(cv.xx * 0.9) * np.sin(cv.yy * 0.7), outline=0.25, dither=0.6)
    cv.detail(cv.rect(97, 214, 291, 214) | cv.rect(97, 214, 97, H - 1) | cv.rect(291, 214, 291, H - 1), ramp="gold", level=0.7)
    for (a, b) in ((92, 104), (284, 296)):                                                                   # leather corners
        cv.detail(cv.poly([(a, 210), (b, 210), (b, 222)]) if a < 150 else cv.poly([(a, 210), (b, 210), (a, 222)]), ramp="red", level=0.25)


def office_fg_oak():
    fg = Canvas(W, H); fg.ambient = 0.24
    desk_oak(fg); office.lamp(fg); office.phone(fg); office.ledger(fg); office.cash(fg); office.coffee(fg)
    fg.light(320, 90, 170, 0.22, gamma=1.2); fg.light(230, 250, 140, 0.18, gamma=1.0)
    return fg.render()


# id -> (fn, layer, z, slot)
SPRITES = {
    "item_safe": (safe, "bg", 5, "painting"),
    "item_family_portrait": (family_portrait, "bg", 10, "wall"),
    "item_hifi_stereo": (hifi_speakers, "bg", 20, "credenza"),
    "item_aquarium": (aquarium, "bg", 30, "bay"),
    "item_jukebox": (jukebox, "bg", 30, "bay"),
    "pet_parrot": (parrot, "bg", 40, "chair"),
    "pet_dobermans": (dobermans, "bg", 50, "floor_left"),
    "pet_crocodile": (crocodile, "bg", 60, "floor_right"),
    "pet_tiger": (lambda: big_cat("tiger"), "bg", 60, "floor_right"),
    "pet_lion": (lambda: big_cat("lion"), "bg", 60, "floor_right"),
    "item_bodyguard": (bodyguard, "bg", 70, "door"),
    "pet_lion_cub": (lion_cub, "fg", 10, "desk"),
}


def compose(meta, imgs, pick, visitor="velvet", oak=True):
    bg = Image.open("out/office_bg.png").convert("RGBA")
    chosen = {}
    for sid, m in meta.items():
        if m["slot"] in pick and pick[m["slot"]] != sid:
            continue
        chosen[sid] = m
    for sid, m in sorted(chosen.items(), key=lambda kv: kv[1]["z"]):
        if m["layer"] == "bg":
            bg.alpha_composite(imgs[sid], (m["x"], m["y"]))
    if visitor and os.path.exists(f"out/seated/{visitor}.png"):
        bg.alpha_composite(Image.open(f"out/seated/{visitor}.png").convert("RGBA"), (160, 92))
    bg.alpha_composite(Image.open("out/office_extras/office_fg_oak.png") if oak else Image.open("out/office_fg.png").convert("RGBA"))
    for sid, m in sorted(chosen.items(), key=lambda kv: kv[1]["z"]):
        if m["layer"] == "fg":
            bg.alpha_composite(imgs[sid], (m["x"], m["y"]))
    if os.path.exists("out/player/hands_demo.png"):
        bg.alpha_composite(Image.open("out/player/hands_demo.png"))
    return bg


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    os.makedirs("out/office_extras", exist_ok=True)
    if not os.path.exists("out/office_bg.png"):
        b, f = office.build(); b.save("out/office_bg.png"); f.save("out/office_fg.png")
    meta, imgs = {}, {}
    for sid, (fn, layer, z, slot) in SPRITES.items():
        im, x, y = fn()
        im.save(f"out/office_extras/office_{sid}.png")
        m = {"x": int(x), "y": int(y), "layer": layer, "z": z, "slot": slot}
        json.dump(m, open(f"out/office_extras/office_{sid}.json", "w"))
        meta[sid], imgs[sid] = m, im
    office_fg_oak().save("out/office_extras/office_fg_oak.png")
    json.dump({"x": 0, "y": 0, "layer": "fg_base", "replaces": "office_fg"}, open("out/office_extras/office_fg_oak.json", "w"))
    json.dump({f"office_{k}": v for k, v in meta.items()}, open("out/office_extras_index.json", "w"), indent=1)
    a = compose(meta, imgs, {"bay": "item_aquarium", "floor_right": "pet_tiger"})
    b = compose(meta, imgs, {"bay": "item_jukebox", "floor_right": "pet_lion"}, visitor="doyle", oak=False)
    c = compose(meta, imgs, {"bay": "item_jukebox", "floor_right": "pet_crocodile"}, visitor="tommy")
    upscale(a, 3).save("out/office_extras_demo_a_x3.png")
    upscale(b, 3).save("out/office_extras_demo_b_x3.png")
    upscale(c, 3).save("out/office_extras_demo_c_x3.png")
    print(len(meta), "office sprites + oak desk")
