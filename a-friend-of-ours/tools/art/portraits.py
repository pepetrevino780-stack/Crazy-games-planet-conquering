"""64x64 hi-bit character portraits built from layered parts (paper-doll friendly)."""
import os
import numpy as np
from pixelkit import Canvas, upscale
from PIL import Image

S = 64
CX, CY = 32, 27            # head center

def background(cv, ramp="night", lv=(0.12, 0.32)):
    cv.paint(cv.rect(0, 0, S - 1, S - 1), ramp, cv.sphere(24, 18, 46, 46, base=lv[0], k=lv[1]), outline=0.0, dither=0.5)

def body(cv, p):
    suit, shirt, tie = p.get("suit", "gray"), p.get("shirt", "cream"), p.get("tie", "red")
    style = p.get("body", "suit")
    sh = cv.poly([(2, 63), (6, 50), (20, 44), (44, 44), (58, 50), (62, 63)])
    cv.paint(sh, suit, cv.sphere(24, 44, 40, 26, base=0.22, k=0.5) + p.get("suit_lv", 0.0), outline=0.25)
    if style in ("suit", "double", "cardigan", "trench", "uniform", "jacket"):
        v = cv.poly([(25, 44), (39, 44), (34, 63), (30, 63)])
        cv.paint(v, shirt, cv.vgrad(44, 63, 0.85, 0.65), outline=0.25)
        if style in ("suit", "double", "trench"):
            for side in (1, -1):
                lap = cv.poly([(32 - 9 * side, 44), (32 - 3 * side, 52), (32 - 1 * side, 63), (32 - 14 * side, 63), (32 - 16 * side, 50)])
                cv.paint(lap, suit, cv.vgrad(44, 63, 0.38, 0.2) + p.get("suit_lv", 0.0), outline=0.2)
        if p.get("tie") and style != "trench":
            t = cv.poly([(30, 46), (34, 46), (35, 60), (32, 63), (29, 60)])
            cv.paint(t, tie, cv.vgrad(46, 63, 0.62, 0.35), outline=0.22)
            cv.paint(cv.poly([(30, 45), (34, 45), (33, 48), (31, 48)]), tie, 0.7, outline=0.2)
            if p.get("tie_pattern"):
                for ty in range(50, 60, 3): cv.px(32, ty, "#efcd7c")
        if style == "double":
            for (bx, by) in ((24, 55), (24, 60), (40, 55), (40, 60)):
                cv.paint(cv.rect(bx, by, bx + 1, by + 1), "gold", 0.8, outline=0.0)
            if p.get("pinstripe"):
                for x in range(4, 60, 4):
                    cv.detail(cv.rect(x, 46, x, 63) & sh, add=0.07)
        if p.get("pocket_square"):
            cv.paint(cv.poly([(43, 53), (49, 53), (47, 50), (45, 50)]), "cream", 0.95, outline=0.2)
        if style == "uniform":
            for by in (49, 54, 59):
                cv.paint(cv.rect(31, by, 32, by + 1), "gold", 0.9, outline=0.1)
            cv.paint(cv.poly([(42, 49), (47, 49), (47, 54), (44.5, 56), (42, 54)]), "gold", cv.sphere(44, 51, 4, 4), outline=0.3)
        if style == "cardigan":
            for by in (50, 55, 60): cv.paint(cv.rect(37, by, 38, by + 1), "cream", 0.6, outline=0.1)
        if style == "trench":
            cv.paint(cv.poly([(18, 44), (26, 44), (24, 52), (16, 50)]), suit, 0.5, outline=0.2)
            cv.paint(cv.poly([(46, 44), (38, 44), (40, 52), (48, 50)]), suit, 0.45, outline=0.2)
    elif style in ("suit70", "opencollar", "turtleneck", "leatherjacket", "denimvest", "fieldjacket"):
        body70(cv, p, sh, suit, shirt, tie, style)
    elif style == "floral":
        cv.detail(sh, ramp=suit)
        rng = np.random.default_rng(4)
        for _ in range(26):
            fx, fy = int(rng.integers(4, 60)), int(rng.integers(46, 63))
            if sh[fy, fx]:
                cv.paint(cv.rect(fx, fy, fx + 1, fy + 1), "gold", 0.8, outline=0.0)
                cv.px(fx, fy, "#fff0bc")
        cv.paint(cv.poly([(24, 44), (32, 54), (40, 44)]), "skinB" if p.get("skin") == "skinB" else p.get("skin", "skinA"), 0.45, outline=0.2)
        for side in (1, -1):
            cv.paint(cv.poly([(32 - 8 * side, 44), (32 - 1 * side, 53), (32 - 12 * side, 52)]), suit, 0.6, outline=0.25)
    elif style == "leather":
        cv.detail(sh, ramp="ink", level=cv.sphere(24, 44, 40, 26, base=0.25, k=0.6))
        cv.paint(cv.poly([(26, 44), (38, 44), (33, 56), (31, 56)]), shirt, 0.7, outline=0.2)
        for side in (1, -1):
            cv.paint(cv.poly([(32 - 7 * side, 44), (32 - 2 * side, 56), (32 - 13 * side, 54), (32 - 15 * side, 47)]), "ink", 0.55, outline=0.25)
    elif style == "shawl":
        cv.detail(sh, ramp=suit)
        cv.paint(cv.poly([(10, 50), (32, 58), (54, 50), (52, 63), (12, 63)]), suit, 0.3, outline=0.25)
        if p.get("cross"):
            cv.paint(cv.rect(31, 47, 32, 52) | cv.rect(29, 48, 34, 49), "gold", 0.9, outline=0.15)
    if p.get("pearls"):
        for a in np.linspace(0.3, np.pi - 0.3, 9):
            px_, py_ = int(32 + np.cos(a) * 8), int(44 + np.sin(a) * 4)
            cv.paint(cv.rect(px_, py_, px_, py_), "cream", 0.98, outline=0.0)


def body70(cv, p, sh, suit, shirt, tie, style):
    """1970s wardrobe: wide lapels, big collars, turtlenecks, leather, denim."""
    sk = p.get("skin", "skinA")
    if style in ("suit70", "opencollar"):
        # shirt V
        v = cv.poly([(24, 44), (40, 44), (35, 63), (29, 63)])
        cv.paint(v, shirt, cv.vgrad(44, 63, 0.82, 0.6), outline=0.25)
        if style == "opencollar":
            cv.paint(cv.poly([(27, 44), (37, 44), (32, 54)]), sk, cv.vgrad(44, 54, 0.4, 0.25), outline=0.2)
            if p.get("chain"):
                cv.paint(cv.line([(27, 46), (32, 51), (37, 46)], width=1), "gold", 0.85, outline=0.0)
                cv.paint(cv.rect(31, 51, 33, 53), "gold", 0.95, outline=0.1)
        # very wide lapels
        for side in (1, -1):
            lap = cv.poly([(32 - 8 * side, 44), (32 - 4 * side, 51), (32 - 2 * side, 63), (32 - 17 * side, 63), (32 - 21 * side, 52), (32 - 13 * side, 46)])
            cv.paint(lap, p.get("lapel", suit), cv.vgrad(44, 63, 0.40, 0.2) + p.get("suit_lv", 0.0), outline=0.2)
            if p.get("pinstripe"):
                for x in range(4, 60, 4):
                    cv.detail(cv.rect(x, 46, x, 63) & lap, add=0.07)
        if style == "opencollar":
            for side in (1, -1):   # huge pointed collar spread over the lapels
                col = cv.poly([(32 - 5 * side, 44), (32 - 9 * side, 43), (32 - 17 * side, 50), (32 - 10 * side, 49)])
                cv.paint(col, shirt, 0.78, outline=0.25)
        elif p.get("tie"):
            t = cv.poly([(29, 46), (35, 46), (37, 60), (32, 63), (27, 60)])
            cv.paint(t, tie, cv.vgrad(46, 63, 0.62, 0.35), outline=0.22)
            cv.paint(cv.poly([(29, 45), (35, 45), (34, 48), (30, 48)]), tie, 0.72, outline=0.2)
            if p.get("tie_pattern") == "stripe":
                cv.detail(t & (((cv.xx + cv.yy) % 4) == 0), ramp="cream", level=0.75)
            elif p.get("tie_pattern"):
                for ty in range(49, 61, 3):
                    cv.px(30 + (ty % 2) * 3, ty, "#efcd7c"); cv.px(33 - (ty % 2) * 2, ty + 1, "#efcd7c")
            for side in (1, -1):
                cv.paint(cv.poly([(32 - 3 * side, 44), (32 - 8 * side, 43), (32 - 12 * side, 48), (32 - 6 * side, 47)]), shirt, 0.8, outline=0.22)
        if p.get("pocket_square"):
            cv.paint(cv.poly([(43, 54), (50, 54), (48, 50), (45, 51)]), "cream", 0.95, outline=0.2)
        if p.get("flag_pin"):
            cv.paint(cv.rect(19, 52, 21, 53), "red", 0.6, outline=0.0); cv.px(19, 52, "#a9bde0"); cv.px(21, 53, "#fbf6e8")
    elif style == "turtleneck":
        cv.paint(cv.rrect(24, 39, 40, 48, 3), shirt, cv.cyl(24, 40, base=0.3, k=0.5), outline=0.25)
        for ry in (41, 44): cv.detail(cv.rect(25, ry, 39, ry), add=-0.08)
        cv.detail(sh, ramp=shirt, level=cv.sphere(24, 44, 40, 26, base=0.22, k=0.5))
        if p.get("blazer"):
            for side in (1, -1):
                bz = cv.poly([(32 - 8 * side, 47), (32 - 7 * side, 63), (32 - 31 * side, 63), (32 - 28 * side, 50), (32 - 14 * side, 45)])
                cv.paint(bz, suit, cv.vgrad(45, 63, 0.42, 0.22) + p.get("suit_lv", 0.0), outline=0.22)
                lap = cv.poly([(32 - 8 * side, 47), (32 - 9 * side, 56), (32 - 17 * side, 52), (32 - 14 * side, 46)])
                cv.paint(lap, suit, 0.3 + p.get("suit_lv", 0.0), outline=0.2)
    elif style == "leatherjacket":
        cv.detail(sh, ramp="wood", level=cv.sphere(22, 44, 40, 26, base=0.25, k=0.6))
        cv.paint(cv.poly([(25, 44), (39, 44), (34, 60), (30, 60)]), shirt, 0.72, outline=0.2)
        for side in (1, -1):
            col = cv.poly([(32 - 6 * side, 44), (32 - 3 * side, 57), (32 - 16 * side, 55), (32 - 18 * side, 46)])
            cv.paint(col, "wood", 0.5, outline=0.25)
        cv.paint(cv.rect(31, 58, 32, 63), "silver", 0.6, outline=0.0)
        if p.get("chain"):
            cv.paint(cv.line([(28, 46), (32, 50), (36, 46)]), "gold", 0.85, outline=0.0)
    elif style == "denimvest":
        cv.detail(sh, ramp="ink", level=cv.sphere(22, 44, 40, 26, base=0.3, k=0.5))
        cv.paint(cv.poly([(25, 44), (39, 44), (34, 58), (30, 58)]), shirt, 0.6, outline=0.2)
        for side in (1, -1):
            vest = cv.poly([(32 - 6 * side, 45), (32 - 4 * side, 63), (32 - 26 * side, 63), (32 - 24 * side, 50), (32 - 13 * side, 45)])
            cv.paint(vest, "night", cv.vgrad(45, 63, 0.55, 0.35), outline=0.25, dither=0.8)
        cv.paint(cv.rect(41, 52, 49, 58), "red", 0.55, outline=0.2)        # club patch
        cv.paint(cv.rect(43, 54, 47, 56), "gold", 0.8, outline=0.0)
    elif style == "fieldjacket":
        cv.detail(sh, ramp="felt", level=cv.sphere(22, 44, 40, 26, base=0.25, k=0.45))
        cv.paint(cv.poly([(26, 44), (38, 44), (34, 56), (30, 56)]), shirt, 0.45, outline=0.2)
        for (px0, py0) in ((14, 52), (40, 52)):
            cv.paint(cv.rect(px0, py0, px0 + 9, py0 + 7), "felt", 0.42, outline=0.22)
            cv.paint(cv.rect(px0, py0, px0 + 9, py0 + 2), "felt", 0.5, outline=0.2)

def neck(cv, p):
    sk = p.get("skin", "skinA")
    cv.paint(cv.rect(27, 36, 37, 46), sk, cv.hgrad(27, 37, 0.4, 0.22), outline=0.25)
    cv.detail(cv.rect(27, 36, 37, 39), add=-0.12)

def head(cv, p):
    sk = p.get("skin", "skinA"); age = p.get("age", "adult"); fem = p.get("fem", False)
    w = 10 if fem else 11
    # ears
    for ex in (CX - w - 2, CX + w - 1):
        cv.paint(cv.ellipse(ex, 24, ex + 3, 31), sk, 0.42 if ex < CX else 0.3, outline=0.3)
    jaw = 38 if fem else 39
    face = cv.ellipse(CX - w, 11, CX + w, 35) | cv.poly([(CX - w, 25), (CX + w, 25), (CX + w - 3, jaw - 3), (CX + 3, jaw), (CX - 3, jaw), (CX - w + 3, jaw - 3)])
    if p.get("wide"):
        face |= cv.ellipse(CX - w - 1, 14, CX + w + 1, 36)
    cv.paint(face, sk, cv.sphere(CX - 4, 21, w + 6, 18, lx=-0.55, ly=-0.55, base=0.32, k=0.6), outline=0.3)
    # cheekbone / jaw shading
    cv.detail(face & cv.rect(CX + 4, 28, CX + w, jaw), add=-0.06)
    cv.detail(face & cv.rect(CX - 3, jaw - 2, CX + 3, jaw), add=-0.05)
    # brows
    hr = p.get("brow_ramp", p.get("hair_ramp", "hair"))
    by = 22 + p.get("brow_dy", 0)
    tilt = p.get("brow_tilt", 0)
    for side in (-1, 1):
        x0 = CX + side * 3 if side > 0 else CX - 8
        cv.paint(cv.line([(x0, by + (tilt if side < 0 else 0)), (x0 + 5, by + (0 if side < 0 else tilt))], width=1 if fem else 2), hr, 0.3, outline=0.0)
    # eyes
    for side in (-1, 1):
        ex = CX - 6 if side < 0 else CX + 3
        cv.detail(cv.rect(ex - 1, 24, ex + 4, 27) & face, add=-0.1)           # socket
        cv.paint(cv.rect(ex, 25, ex + 3, 26), "cream", 0.8, outline=0.0)       # white
        px_ = ex + 1 + p.get("look", 0)
        cv.paint(cv.rect(px_, 25, px_ + 1, 26), p.get("eye_ramp", "hair"), 0.15, outline=0.0)
        cv.paint(cv.rect(ex, 24, ex + 3, 24), "ink", 0.2, outline=0.0)       # upper lid
        if fem:
            cv.paint(cv.rect(ex - 1, 24, ex - 1, 24) if side < 0 else cv.rect(ex + 4, 24, ex + 4, 24), "ink", 0.2, outline=0.0)
        if age == "old":
            cv.detail(cv.rect(ex, 28, ex + 3, 28) & face, add=-0.1)
            cv.detail(cv.rect(ex + (4 if side > 0 else -2), 23, ex + (5 if side > 0 else -1), 25) & face, add=-0.08)
    # nose (light from upper left: shadow on the right)
    cv.detail(cv.rect(CX + 1, 26, CX + 1, 31) & face, add=-0.13)
    cv.detail(cv.rect(CX - 1, 27, CX - 1, 30) & face, add=0.08)
    cv.detail(cv.rect(CX - 2, 31, CX + 2, 32) & face, add=-0.1)
    cv.detail(cv.rect(CX + 2, 31, CX + 2, 31) & face, add=-0.2)
    # mouth
    m = p.get("mouth", "neutral"); my = 34
    if m == "grin":
        cv.paint(cv.rect(CX - 4, my - 1, CX + 4, my + 1), "ink", 0.2, outline=0.0)
        cv.paint(cv.rect(CX - 3, my - 1, CX + 3, my), "cream", 0.9, outline=0.0)
        cv.detail(cv.rect(CX - 5, my - 2, CX - 5, my - 2) | cv.rect(CX + 5, my - 2, CX + 5, my - 2), add=-0.15)
    elif m == "smile":
        cv.paint(cv.line([(CX - 4, my - 1), (CX - 2, my), (CX + 2, my), (CX + 4, my - 1)]), "red" if fem and p.get("lipstick") else sk, 0.12 if not (fem and p.get("lipstick")) else 0.55, outline=0.0)
    elif m == "smirk":
        cv.paint(cv.line([(CX - 3, my), (CX + 2, my), (CX + 4, my - 2)]), sk, 0.1, outline=0.0)
    elif m == "stern":
        cv.paint(cv.line([(CX - 4, my), (CX + 4, my)]), sk, 0.08, outline=0.0)
        cv.detail(cv.rect(CX - 5, my + 1, CX - 5, my + 1) | cv.rect(CX + 5, my + 1, CX + 5, my + 1), add=-0.1)
    else:
        cv.paint(cv.line([(CX - 3, my), (CX + 3, my)]), sk, 0.12, outline=0.0)
    if fem and p.get("lipstick") and m != "smile":
        cv.paint(cv.rect(CX - 3, my, CX + 3, my + 1), "red", 0.6, outline=0.0)
    elif fem and p.get("lipstick"):
        cv.paint(cv.rect(CX - 2, my + 1, CX + 2, my + 1), "red", 0.55, outline=0.0)
    cv.detail(cv.rect(CX - 2, my + 2, CX + 2, my + 2) & face, add=0.05)          # lower lip light
    # facial hair
    if p.get("mustache"):
        mr = p.get("mustache_ramp", hr)
        if p["mustache"] == "thick":
            cv.paint(cv.poly([(CX - 6, my - 1), (CX - 1, my - 3), (CX + 1, my - 3), (CX + 6, my - 1), (CX + 5, my), (CX - 5, my)]), mr, 0.35, outline=0.12)
        else:
            cv.paint(cv.rect(CX - 4, my - 2, CX + 4, my - 2), mr, 0.3, outline=0.0)
    if p.get("beard"):
        br = p.get("beard_ramp", hr)
        cv.paint(cv.poly([(CX - w + 1, 28), (CX - w + 3, 36), (CX - 3, jaw + 3), (CX + 3, jaw + 3), (CX + w - 3, 36), (CX + w - 1, 28), (CX + 5, my + 2), (CX - 5, my + 2)]), br, cv.vgrad(28, jaw, 0.45, 0.2), outline=0.2, dither=0.8)
        cv.paint(cv.poly([(CX - 6, my - 1), (CX - 1, my - 3), (CX + 1, my - 3), (CX + 6, my - 1), (CX + 5, my), (CX - 5, my)]), br, 0.4, outline=0.1)
    if p.get("stubble"):
        cv.detail(face & cv.rect(CX - w + 2, 30, CX + w - 2, jaw) & ((cv.xx + cv.yy) % 2 == 0), add=-0.08)
    if p.get("scar"):
        cv.paint(cv.line([(CX + 5, 27), (CX + 8, 33)]), "red", 0.6, outline=0.0)
    if age == "old":
        cv.detail(cv.line([(CX - 6, 31), (CX - 4, 35)]) & face, add=-0.08)
        cv.detail(cv.line([(CX + 6, 31), (CX + 4, 35)]) & face, add=-0.08)
    if p.get("glasses"):
        for gx in (CX - 7, CX + 2):
            ring = cv.rect(gx, 23, gx + 5, 28) & ~cv.rect(gx + 1, 24, gx + 4, 27)
            cv.paint(ring, p.get("glasses_ramp", "gold"), 0.6, outline=0.0)
        cv.paint(cv.rect(CX - 2, 24, CX + 1, 24), p.get("glasses_ramp", "gold"), 0.6, outline=0.0)
        cv.px(CX - 6, 24, "#fbf6e8"); cv.px(CX + 3, 24, "#fbf6e8")
    if p.get("sideburns"):
        sb = p.get("hair_ramp", "hair")
        for sx in (CX - w, CX + w - 2):
            cv.paint(cv.rect(sx, 22, sx + 2, 31), sb, 0.3, outline=0.1)
    if p.get("bigglasses"):
        lens = p.get("tint")
        for gx in (CX - 8, CX + 2):
            frame = cv.rect(gx, 22, gx + 6, 29) & ~cv.rect(gx + 1, 23, gx + 5, 28)
            if lens:
                cv.paint(cv.rect(gx + 1, 23, gx + 5, 28), lens, cv.vgrad(23, 28, 0.55, 0.3), outline=0.0, dither=0.6)
            cv.paint(frame, p.get("glasses_ramp", "gold"), 0.65, outline=0.0)
        cv.paint(cv.rect(CX - 2, 23, CX + 2, 23), p.get("glasses_ramp", "gold"), 0.65, outline=0.0)
        cv.px(CX - 7, 23, "#fbf6e8"); cv.px(CX + 3, 23, "#fbf6e8")
    if p.get("hoops"):
        for ex in (CX - w - 2, CX + w):
            ring = cv.ellipse(ex - 1, 31, ex + 3, 37) & ~cv.ellipse(ex, 32, ex + 2, 36)
            cv.paint(ring, "gold", 0.85, outline=0.0)
    if p.get("earrings"):
        for ex in (CX - w - 1, CX + w):
            cv.paint(cv.rect(ex, 31, ex + 1, 32), "cream", 0.95, outline=0.0)

def hair(cv, p):
    st = p.get("hair"); hr = p.get("hair_ramp", "hair")
    if not st: return
    fem = p.get("fem", False); w = 10 if fem else 11
    shine = lambda m: cv.detail(m, add=0.18)
    if st == "slick":
        m = cv.ellipse(CX - w - 1, 8, CX + w + 1, 30) & cv.rect(0, 0, S, 20)
        m |= cv.rect(CX - w - 1, 18, CX - w + 1, 27) | cv.rect(CX + w - 1, 18, CX + w + 1, 27)
        cv.paint(m, hr, cv.sphere(CX - 4, 12, w + 4, 10, base=0.25, k=0.6), outline=0.25)
        for k in range(3): shine(cv.line([(CX - 7 + k * 5, 11), (CX - 3 + k * 5, 17)]) & m)
    elif st == "pompadour":
        m = cv.ellipse(CX - w - 2, 3, CX + w + 2, 24) & cv.rect(0, 0, S, 19)
        m |= cv.rect(CX - w - 1, 16, CX - w + 1, 27) | cv.rect(CX + w - 1, 16, CX + w + 1, 27)
        cv.paint(m, hr, cv.sphere(CX - 5, 8, w + 6, 10, base=0.25, k=0.65), outline=0.25)
        shine(cv.line([(CX - 8, 7), (CX + 4, 5)]) & m); shine(cv.line([(CX - 6, 11), (CX + 6, 9)]) & m)
        if p.get("temples"):
            cv.detail(m & (cv.rect(CX - w - 2, 16, CX - w + 1, 27) | cv.rect(CX + w - 1, 16, CX + w + 2, 27)), ramp="silver", level=0.55)
    elif st == "receding":
        m = (cv.rect(CX - w - 1, 14, CX - w + 3, 27) | cv.rect(CX + w - 3, 14, CX + w + 1, 27) | (cv.ellipse(CX - w, 9, CX + w, 25) & cv.rect(0, 0, S, 13)))
        cv.paint(m, hr, cv.sphere(CX - 4, 12, w + 4, 12, base=0.3, k=0.5), outline=0.2, dither=0.8)
    elif st == "bald_sides":
        m = cv.rect(CX - w - 1, 19, CX - w + 2, 28) | cv.rect(CX + w - 2, 19, CX + w + 1, 28)
        cv.paint(m, hr, 0.4, outline=0.15, dither=0.8)
    elif st == "messy":
        m = cv.ellipse(CX - w - 1, 6, CX + w + 1, 26) & cv.rect(0, 0, S, 19)
        for k in range(6):
            m |= cv.line([(CX - 9 + k * 4, 12), (CX - 11 + k * 4, 19 + (k % 2) * 2)], width=2)
        m |= cv.rect(CX - w - 1, 16, CX - w + 1, 26) | cv.rect(CX + w - 1, 16, CX + w + 1, 26)
        cv.paint(m, hr, cv.sphere(CX - 4, 10, w + 4, 10, base=0.25, k=0.55), outline=0.25)
    elif st == "buzz":
        m = cv.ellipse(CX - w, 9, CX + w, 28) & cv.rect(0, 0, S, 17)
        cv.paint(m, hr, cv.sphere(CX - 4, 12, w + 3, 8, base=0.3, k=0.4), outline=0.15, dither=0.9)
    elif st == "feathered":
        m = cv.ellipse(CX - w - 3, 5, CX + w + 3, 28) & cv.rect(0, 0, S, 20)
        m |= cv.poly([(CX - w - 3, 14), (CX - w + 1, 14), (CX - w + 1, 31), (CX - w - 3, 30)])
        m |= cv.poly([(CX + w + 3, 14), (CX + w - 1, 14), (CX + w - 1, 31), (CX + w + 3, 30)])
        cv.paint(m, hr, cv.sphere(CX - 5, 9, w + 7, 12, base=0.27, k=0.62), outline=0.25)
        for k in range(4): shine(cv.line([(CX - 10 + k * 5, 8), (CX - 14 + k * 5, 15)]) & m)
    elif st == "afro":
        m = cv.ellipse(CX - w - 7, 0, CX + w + 7, 30) & cv.rect(0, 0, S, 22)
        m |= cv.rect(CX - w - 2, 16, CX - w + 1, 28) | cv.rect(CX + w - 1, 16, CX + w + 2, 28)
        lev = cv.sphere(CX - 6, 6, w + 10, 15, base=0.22, k=0.5) + 0.05 * (((cv.xx * 3 + cv.yy * 5) % 7) < 2)
        cv.paint(m, hr, lev, outline=0.2, dither=0.9)
    elif st == "longstraight":
        m = cv.ellipse(CX - w - 2, 7, CX + w + 2, 28) & cv.rect(0, 0, S, 19)
        m |= cv.poly([(CX - w - 2, 15), (CX - w + 2, 15), (CX - w + 3, 46), (CX - w - 5, 50)])
        m |= cv.poly([(CX + w + 2, 15), (CX + w - 2, 15), (CX + w - 3, 46), (CX + w + 5, 50)])
        cv.paint(m, hr, cv.sphere(CX - 4, 10, w + 8, 22, base=0.28, k=0.55), outline=0.25)
        cv.detail(cv.line([(CX, 8), (CX, 13)]) & m, add=-0.15)             # center part
        shine(cv.line([(CX - 8, 10), (CX - 11, 22)]) & m); shine(cv.line([(CX + 7, 10), (CX + 10, 22)]) & m)
    elif st == "shaggy":
        m = cv.ellipse(CX - w - 2, 5, CX + w + 2, 27) & cv.rect(0, 0, S, 19)
        for k in range(7):
            m |= cv.line([(CX - 11 + k * 4, 14), (CX - 12 + k * 4, 20 + (k % 2) * 2)], width=2)
        m |= cv.poly([(CX - w - 2, 14), (CX - w + 1, 14), (CX - w + 1, 33), (CX - w - 3, 34)])
        m |= cv.poly([(CX + w + 2, 14), (CX + w - 1, 14), (CX + w - 1, 33), (CX + w + 3, 34)])
        cv.paint(m, hr, cv.sphere(CX - 4, 9, w + 6, 14, base=0.25, k=0.55), outline=0.25)
    elif st == "combedback":
        m = cv.ellipse(CX - w - 1, 7, CX + w + 1, 30) & cv.rect(0, 0, S, 17)
        m |= cv.rect(CX - w - 1, 15, CX - w + 1, 28) | cv.rect(CX + w - 1, 15, CX + w + 1, 28)
        cv.paint(m, hr, cv.sphere(CX - 4, 10, w + 4, 9, base=0.3, k=0.6), outline=0.25)
        for k in range(4): shine(cv.line([(CX - 8 + k * 4, 9), (CX - 6 + k * 4, 15)]) & m)
    elif st == "setcurls":
        m = cv.ellipse(CX - w - 3, 6, CX + w + 3, 26) & cv.rect(0, 0, S, 20)
        m |= cv.rect(CX - w - 2, 15, CX - w + 1, 27) | cv.rect(CX + w - 1, 15, CX + w + 2, 27)
        lev = cv.sphere(CX - 4, 10, w + 6, 10, base=0.3, k=0.55) + 0.08 * ((((cv.xx // 3) + (cv.yy // 3)) % 2) == 0)
        cv.paint(m, hr, lev, outline=0.22, dither=0.7)
    elif st == "longbiker":
        m = cv.ellipse(CX - w - 1, 7, CX + w + 1, 28) & cv.rect(0, 0, S, 18)
        m |= cv.poly([(CX - w - 1, 14), (CX - w + 2, 14), (CX - w + 2, 44), (CX - w - 4, 47)])
        m |= cv.poly([(CX + w + 1, 14), (CX + w - 2, 14), (CX + w - 2, 44), (CX + w + 4, 47)])
        cv.paint(m, hr, cv.sphere(CX - 4, 10, w + 6, 20, base=0.28, k=0.5), outline=0.25, dither=0.7)
    elif st == "bun":
        m = cv.ellipse(CX - w - 1, 8, CX + w + 1, 30) & cv.rect(0, 0, S, 19)
        m |= cv.rect(CX - w - 1, 16, CX - w + 1, 29) | cv.rect(CX + w - 1, 16, CX + w + 1, 29)
        m |= cv.ellipse(CX + 4, 3, CX + 14, 12)
        cv.paint(m, hr, cv.sphere(CX - 3, 10, w + 5, 11, base=0.28, k=0.55), outline=0.25)
        shine(cv.line([(CX - 6, 11), (CX + 3, 9)]) & m)
    elif st == "victory":
        m = cv.ellipse(CX - w - 3, 6, CX + w + 3, 30) & cv.rect(0, 0, S, 18)
        m |= cv.ellipse(CX - w - 5, 6, CX - 1, 16) | cv.ellipse(CX + 1, 6, CX + w + 5, 16)
        m |= cv.poly([(CX - w - 3, 16), (CX - w + 1, 16), (CX - w + 2, 36), (CX - w - 4, 38)])
        m |= cv.poly([(CX + w + 3, 16), (CX + w - 1, 16), (CX + w - 2, 36), (CX + w + 4, 38)])
        cv.paint(m, hr, cv.sphere(CX - 5, 10, w + 8, 14, base=0.28, k=0.6), outline=0.25)
        shine(cv.line([(CX - 10, 9), (CX - 5, 7)]) & m); shine(cv.line([(CX + 4, 8), (CX + 9, 9)]) & m)

def hat(cv, p):
    h = p.get("hat"); hr = p.get("hat_ramp", "gray")
    if not h: return
    if h == "fedora":
        crown = cv.poly([(CX - 10, 18), (CX - 9, 7), (CX - 3, 4), (CX + 3, 4), (CX + 9, 7), (CX + 10, 18)])
        cv.paint(crown, hr, cv.sphere(CX - 4, 8, 14, 10, base=0.25, k=0.5), outline=0.28)
        cv.detail(cv.line([(CX, 5), (CX, 10)]) & crown, add=-0.12)
        cv.paint(cv.rect(CX - 10, 14, CX + 10, 17), p.get("band", "ink"), 0.3, outline=0.1)
        brim = cv.ellipse(CX - 19, 14, CX + 19, 21)
        cv.paint(brim & ~cv.rect(CX - 9, 0, CX + 9, 16), hr, cv.vgrad(14, 21, 0.45, 0.2), outline=0.28)
        if p.get("press"):
            cv.paint(cv.rect(CX + 4, 10, CX + 9, 14), "cream", 0.9, outline=0.2)
        if p.get("shadow_face"):
            cv.detail(cv.rect(CX - 12, 21, CX + 12, 27) & (cv.obj > 0), add=-0.18)
    elif h == "police":
        crown = cv.poly([(CX - 13, 15), (CX - 15, 8), (CX - 6, 4), (CX + 6, 4), (CX + 15, 8), (CX + 13, 15)])
        cv.paint(crown, "night", cv.sphere(CX - 4, 7, 16, 8, base=0.25, k=0.45), outline=0.28)
        cv.paint(cv.rect(CX - 12, 13, CX + 12, 17), "ink", 0.35, outline=0.25)
        visor = cv.poly([(CX - 11, 17), (CX + 11, 17), (CX + 8, 21), (CX - 8, 21)])
        cv.paint(visor, "ink", cv.vgrad(17, 21, 0.55, 0.2), outline=0.25)
        cv.paint(cv.poly([(CX - 2, 7), (CX + 2, 7), (CX + 2, 11), (CX, 12), (CX - 2, 11)]), "gold", cv.sphere(CX, 8, 3, 3), outline=0.25)
    elif h == "flatcap":
        cap = cv.ellipse(CX - 13, 6, CX + 13, 21) & cv.rect(0, 0, S, 18)
        cv.paint(cap, hr, cv.sphere(CX - 4, 9, 15, 9, base=0.25, k=0.5), outline=0.28, dither=0.8)
        cv.paint(cv.poly([(CX - 11, 16), (CX + 11, 16), (CX + 9, 21), (CX - 9, 21)]), hr, cv.vgrad(16, 21, 0.5, 0.25), outline=0.25)
        cv.paint(cv.rect(CX - 1, 6, CX + 1, 7), hr, 0.6, outline=0.1)
    elif h == "lady":
        cv.paint(cv.ellipse(CX - 16, 6, CX + 4, 13), hr, cv.sphere(CX - 8, 8, 10, 4), outline=0.25)
        cv.paint(cv.line([(CX - 2, 7), (CX + 8, 0)], width=1), "red", 0.6, outline=0.0)

def shadow_figure(cv, p):
    """The Shepherd: never seen. Dark silhouette, fedora, a glint of glasses."""
    sil = cv.poly([(2, 63), (8, 50), (22, 44), (42, 44), (56, 50), (62, 63)]) | cv.ellipse(CX - 11, 10, CX + 11, 38) | cv.rect(27, 34, 37, 46)
    sil |= cv.ellipse(CX - 19, 13, CX + 19, 20) | cv.poly([(CX - 10, 17), (CX - 9, 6), (CX + 9, 6), (CX + 10, 17)])
    cv.paint(sil, "ink", cv.sphere(CX - 12, 20, 30, 30, base=0.15, k=0.35), outline=0.0, dither=0.6)
    for gx in (CX - 8, CX + 2):
        cv.paint(cv.rect(gx, 24, gx + 6, 24) | cv.rect(gx, 29, gx + 6, 29), "gold", 0.45, outline=0.0)
    cv.px(CX - 7, 24, "#fff0bc"); cv.px(CX + 3, 24, "#fff0bc")

CAST = {
    # --- main cast (official names) ---
    "sal":          dict(bg=("felt", (0.08, 0.2)), skin="skinA", age="old", body="suit70", suit="wood", suit_lv=0.05, shirt="cream", tie="red", tie_pattern=True, hair="combedback", hair_ramp="silver", brow_ramp="silver", mustache="thick", mustache_ramp="silver", bigglasses=True, tint="amber", mouth="stern", wide=True),
    "tommy":        dict(bg=("felt", (0.08, 0.2)), skin="skinA", body="suit70", suit="gray", shirt="cream", tie="wood", hair="receding", hair_ramp="hair", sideburns=True, bigglasses=True, glasses_ramp="silver", mouth="neutral", mustache="thin"),
    "lou":          dict(bg=("night", (0.10, 0.25)), skin="skinA", body="leatherjacket", shirt="amber", hair="shaggy", hair_ramp="hair", sideburns=True, mustache="thick", mouth="grin", wide=True),
    "frankie":      dict(bg=("night", (0.08, 0.22)), skin="skinA", body="opencollar", suit="ink", shirt="red", chain=True, hair="feathered", hair_ramp="hair", sideburns=True, mouth="smirk", scar=True, brow_tilt=1, stubble=True),
    "doyle":        dict(bg=("night", (0.10, 0.25)), skin="skinA", body="uniform", suit="night", shirt="night", hair="bald_sides", hair_ramp="blond", sideburns=True, hat="police", mustache="thick", mustache_ramp="blond", mouth="smirk", brow_tilt=1, look=1, wide=True),
    "whitaker":     dict(bg=("night", (0.12, 0.3)), skin="skinA", age="old", body="suit70", suit="night", shirt="cream", tie="red", tie_pattern=True, flag_pin=True, hair="combedback", hair_ramp="silver", brow_ramp="silver", mouth="smile", wide=True),
    # --- rival bosses ---
    "velvet":       dict(bg=("night", (0.10, 0.28)), skin="skinA", body="suit70", suit="night", pinstripe=True, shirt="cream", tie="gold", tie_pattern=True, pocket_square=True, hair="pompadour", hair_ramp="hair", temples=True, sideburns=True, mouth="smirk", brow_tilt=-1),
    "sunny":        dict(bg=("red", (0.08, 0.24)), skin="skinB", body="opencollar", suit="cream", suit_lv=-0.05, shirt="amber", chain=True, hair="slick", hair_ramp="hair", sideburns=True, mustache="thin", mouth="grin", brow_tilt=-1),
    "preacher":     dict(bg=("night", (0.08, 0.22)), skin="skinA", age="old", body="denimvest", shirt="cream", hair="longbiker", hair_ramp="silver", beard=True, beard_ramp="silver", brow_ramp="silver", mouth="stern"),
    # --- supporting cast ---
    "dr_weiss":     dict(bg=("felt", (0.08, 0.22)), skin="skinA", fem=True, body="turtleneck", shirt="cream", hair="longstraight", hair_ramp="hair", bigglasses=True, glasses_ramp="ink", mouth="neutral"),
    "mama":         dict(bg=("red", (0.08, 0.2)), skin="skinA", fem=True, age="old", body="shawl", suit="ink", cross=True, hair="setcurls", hair_ramp="silver", mouth="smile", wide=True),
    "reporter_hal": dict(bg=("night", (0.10, 0.25)), skin="skinA", body="turtleneck", shirt="ink", blazer=True, suit="wood", suit_lv=0.04, hair="shaggy", hair_ramp="blond", mustache="thick", mustache_ramp="blond", sideburns=True, mouth="grin"),
    "kid_tony":     dict(bg=("night", (0.10, 0.25)), skin="skinA", body="leatherjacket", shirt="cream", hair="feathered", hair_ramp="hair", mouth="neutral", look=-1),
    "kid_driver":   dict(bg=("night", (0.10, 0.25)), skin="skinC", body="turtleneck", shirt="amber", blazer=True, suit="ink", suit_lv=0.06, hair="afro", hair_ramp="hair", mouth="smirk", mustache="thin"),
    "capitan_rios": dict(bg=("red", (0.06, 0.2)), skin="skinB", body="fieldjacket", shirt="felt", hair="buzz", hair_ramp="hair", mustache="thick", mouth="stern", stubble=True),
    "marisol":      dict(bg=("red", (0.06, 0.22)), skin="skinB", fem=True, body="opencollar", suit="night", shirt="cream", hair="longstraight", hair_ramp="hair", mouth="neutral", lipstick=True, hoops=True),
    "boone":        dict(bg=("night", (0.08, 0.2)), skin="skinA", body="denimvest", shirt="red", hair="longbiker", hair_ramp="blond", beard=True, beard_ramp="blond", mouth="neutral", wide=True),
    "dottie":       dict(bg=("night", (0.08, 0.2)), skin="skinA", fem=True, age="old", body="leatherjacket", shirt="red", hair="setcurls", hair_ramp="blond", mouth="smile", hoops=True),
    "courier":      dict(bg=("ink", (0.05, 0.2)), skin="skinA", body="trench", suit="gray", hair="slick", hat="fedora", hat_ramp="gray", shadow_face=True, mouth="neutral"),
    "civilian_generic": dict(bg=("night", (0.10, 0.22)), skin="skinA", body="cardigan", suit="wood", shirt="cream", hair="receding", hair_ramp="hair", bigglasses=True, glasses_ramp="ink", mouth="neutral", age="old"),
    "official_generic": dict(bg=("night", (0.10, 0.22)), skin="skinA", body="suit70", suit="gray", shirt="cream", tie="night", hair="combedback", hair_ramp="hair", sideburns=True, mouth="smile", wide=True),
}

def render_portrait(name, p):
    cv = Canvas(S, S); cv.ambient = 0.55
    background(cv, *p.get("bg", ("night", (0.12, 0.3))))
    if name == "shepherd":
        shadow_figure(cv, p)
    else:
        body(cv, p); neck(cv, p); hair_back = p.get("hair") in ("victory", "bun")
        head(cv, p); hair(cv, p); hat(cv, p)
    cv.light(10, 6, 80, 0.55, gamma=1.2)
    return cv.render(transparent_bg=False)

if __name__ == "__main__":
    os.makedirs("out/portraits", exist_ok=True)
    cast = dict(CAST); cast["shepherd"] = dict(bg=("ink", (0.04, 0.16)))
    imgs = []
    for name, p in cast.items():
        im = render_portrait(name, p); im.save(f"out/portraits/portrait_{name}.png"); imgs.append((name, im))
    cols = 6; rows = (len(imgs) + cols - 1) // cols
    sheet = Image.new("RGBA", (cols * 68 + 4, rows * 68 + 4), (11, 11, 14, 255))
    for i, (n, im) in enumerate(imgs):
        sheet.paste(im, (4 + (i % cols) * 68, 4 + (i // cols) * 68))
    upscale(sheet, 4).save("out/portraits_sheet_x4.png")
    print(len(imgs), "portraits")
