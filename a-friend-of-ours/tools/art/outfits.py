"""outfits.py — backdrops, bodies and hats for the 64x64 portraits (paper-doll parts).

Body styles: suit (narrow 1960s lapels), suit70 (wide lapels), opencollar, turtleneck (+blazer),
leatherjacket, denimvest, fieldjacket, uniform, cardigan, trench, shawl, floral, leather.
Options: suit, lapel, shirt, tie, tie_pattern (dots|stripe), pinstripe, pocket_square, chain,
flag_pin, cross, pearls, suit_lv.   Hats: fedora, police, flatcap, lady.
"""
import numpy as np

S = 64
CX, CY = 32, 27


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
