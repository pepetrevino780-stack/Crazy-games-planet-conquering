"""creator.py — the player's paper-doll parts (character creator / wardrobe) and the player's hand in the office.

PORTRAIT parts (64 x 64, same light as the cast portraits). Draw every chosen part at the same origin, in this order:
    outfit, neck, tattoo_neck, head, stubble, facial, brows, scar, hair, earrings, eyewear
HAND parts (office foreground space, 384 x 280). Draw after office_fg (and fg pets), in this order:
    hand, hand_scar, tattoo_hand, tattoo_forearm, sleeve, watch, ring
    (the forearm tattoo only shows with the rolled "work" sleeve; the sleeve hides it otherwise)
Every part is cropped and packed into one sheet; the JSON gives the sheet rect (x, y, w, h) and the offset (dx, dy)
where the part goes in the 64 x 64 portrait / 384 x 280 office space.

Outputs (out/player/):
    portrait_parts.png + portrait_parts.json     hand_parts.png + hand_parts.json
    bg_portrait.png (64 x 64 backdrop)           hands_demo.png (default hand, full 384 x 280, for previews)
    creator_preview_x3.png (contact sheet)
Run:  python3 creator.py
"""
import json, os
import numpy as np
from PIL import Image
from pixelkit import Canvas, upscale
import faces
from faces import head70, hair70, eyewear, jewelry, geom, _brows, _facial_hair
from outfits import background, body, neck

S, CX = 64, 32
SKINS = ["skinL", "skinA", "skinO", "skinB", "skinM", "skinC"]            # skin1 (lightest) .. skin6 (deepest)
HAIR_COLORS = {"black": "ink", "darkbrown": "hair", "brown": "wood", "auburn": "red", "blond": "blond", "gray": "silver"}
FACES = {
    "man": {
        "oval":   dict(face="oval", eyes="normal", iris="brown", brows="flat", nose="straight", mouth="neutral"),
        "square": dict(face="square", eyes="narrow", iris="dark", brows="angry", nose="big", mouth="stern"),
        "long":   dict(face="long", eyes="heavy", iris="hazel", brows="arched", nose="hooked", mouth="smirk"),
        "round":  dict(face="round", eyes="bright", iris="green", brows="flat", brow_w=1, nose="broad", mouth="smile"),
    },
    "woman": {
        "oval":   dict(fem=True, face="oval", eyes="normal", iris="brown", brows="arched", nose="small", mouth="neutral"),
        "round":  dict(fem=True, face="round", eyes="bright", iris="hazel", brows="flat", nose="straight", mouth="smile", lipstick=True),
        "long":   dict(fem=True, face="long", eyes="narrow", iris="dark", brows="angry", nose="straight", mouth="smirk", lipstick=True),
        "square": dict(fem=True, face="square", eyes="heavy", iris="green", brows="arched", nose="small", mouth="stern"),
    },
}
HAIRSTYLES = {"man": ["sidepart", "combedback", "feathered", "shaggy", "afro", "buzz"],
              "woman": ["longstraight", "feathered", "setcurls", "afro", "shaggy", "sidepart"]}
OUTFITS = {
    "man": {
        "street":   dict(body="leatherjacket", shirt="cream"),
        "work":     dict(body="workshirt"),
        "sunday":   dict(body="suit70", suit="night", shirt="cream", tie="red"),
        "tailored": dict(body="suit70", suit="gray", suit_lv=0.03, pinstripe=True, shirt="cream", tie="gold",
                         tie_pattern="dots", pocket_square=True),
    },
    "woman": {
        "street":   dict(body="leatherjacket", shirt="amber"),
        "work":     dict(body="workshirt"),
        "sunday":   dict(body="cardigan", suit="red", shirt="cream", pearls=True),
        "tailored": dict(body="suit70", suit="night", lapel="ink", shirt="cream", pocket_square=True, pearls=True),
    },
}
FACIAL = ["chevron", "pencil", "horseshoe", "goatee", "full"]
SCARS = ["cheek", "brow", "lip"]
EYEWEAR = {"aviator": dict(glasses="aviator", frame="gold"), "aviator_tint": dict(glasses="aviator", frame="gold", tint="wood"),
           "square": dict(glasses="square", frame="ink"), "wire": dict(glasses="wire", frame="silver")}
EARRINGS = {"hoops": dict(hoops=True), "studs": dict(earrings=True)}
TATTOOS = ["family_mark", "club_patch_ink", "anchor"]
ORDER_PORTRAIT = ["outfit", "neck", "tattoo_neck", "head", "stubble", "facial", "brows", "scar", "hair", "earrings", "eyewear"]
ORDER_HAND = ["hand", "hand_scar", "tattoo_hand", "tattoo_forearm", "sleeve", "watch", "ring"]


# ============================================================ portrait helpers
def pcv():
    cv = Canvas(S, S); cv.ambient = 0.55
    return cv


def prender(cv):
    cv.light(10, 6, 80, 0.55, gamma=1.2)
    cv.light(62, 24, 22, 0.18, gamma=1.0)
    return cv.render(transparent_bg=True)


def head_canvas(p):
    """Head (ears, face, eyes, nose, mouth) without brows, facial hair or scars."""
    cv = pcv()
    orig = faces._brows
    faces._brows = lambda *a, **k: None
    try:
        face = head70(cv, p)
    finally:
        faces._brows = orig
    return cv, face


def workshirt(cv, p):
    """Chambray work shirt over a white undershirt: open collar, placket, flap pockets."""
    sh = cv.poly([(2, 63), (6, 50), (20, 44), (44, 44), (58, 50), (62, 63)])
    cv.paint(sh, "night", cv.sphere(24, 44, 40, 26, base=0.42, k=0.4), outline=0.25)
    cv.detail(sh & (((cv.xx + cv.yy) % 2) == 0), add=0.03)
    cv.paint(cv.poly([(26, 44), (38, 44), (33, 54), (31, 54)]), "cream", cv.vgrad(44, 54, 0.85, 0.7), outline=0.2)
    for side in (1, -1):
        cv.paint(cv.poly([(32 - 6 * side, 44), (32 - 10 * side, 43), (32 - 15 * side, 50), (32 - 8 * side, 49)]), "night", 0.64, outline=0.25)
    cv.paint(cv.rect(31, 54, 33, 63), "night", 0.5, outline=0.1)
    for by in (56, 60):
        cv.paint(cv.rect(32, by, 32, by), "cream", 0.8, outline=0.0)
    for px0 in (16, 41):
        cv.paint(cv.rect(px0, 51, px0 + 7, 58), "night", 0.46, outline=0.2)
        cv.paint(cv.rect(px0, 51, px0 + 7, 53), "night", 0.56, outline=0.2)
        cv.paint(cv.rect(px0 + 3, 53, px0 + 4, 53), "cream", 0.7, outline=0.0)


def outfit_layer(sex, key):
    p = dict(OUTFITS[sex][key]); p["skin"] = "skinA"; p["fem"] = sex == "woman"
    cv = pcv()
    if p["body"] == "workshirt":
        workshirt(cv, p)
    else:
        body(cv, p)
    return prender(cv)


def neck_layer(skin):
    cv = pcv(); neck(cv, {"skin": skin}); return prender(cv)


TAT_BITMAPS = {   # tiny neck versions; 'X' ink, 'R' red, 'G' green
    "anchor": [".X.", "XXX", ".X.", "X.X", ".X."],
    "family_mark": ["RRR", "RXR", ".G.", "GG.", ".G."],
    "club_patch_ink": ["X...X", "XX.XX", ".XXX.", "..X.."],
}


def tattoo_neck_layer(design):
    cv = pcv()
    bm = TAT_BITMAPS[design]; x0, y0 = 34 - (len(bm[0]) > 3), 40
    for r, row in enumerate(bm):
        for c, ch in enumerate(row):
            if ch == ".":
                continue
            ramp, lv = {"X": ("night", 0.24), "R": ("red", 0.42), "G": ("felt", 0.32)}[ch]
            cv.paint(cv.rect(x0 + c, y0 + r, x0 + c, y0 + r), ramp, lv, outline=0.0)
    return prender(cv)


def head_layer(sex, face, skin):
    p = dict(FACES[sex][face]); p["skin"] = skin
    cv, _ = head_canvas(p)
    return prender(cv)


def brows_layer(sex, face, color):
    p = dict(FACES[sex][face]); p["hair_ramp"] = HAIR_COLORS[color]
    if color in ("blond", "gray"):
        p["brow_lv"] = 0.36
    cv = pcv(); _brows(cv, p, None)
    return prender(cv)


def facial_layer(face, style, color):
    p = dict(FACES["man"][face]); p["facial_ramp"] = HAIR_COLORS[color]
    if color in ("blond", "gray"):
        p["facial_lv"] = 0.4
    if style in ("goatee", "full"):
        p["beard"] = style
    else:
        p["mustache"] = style
    cv = pcv(); _facial_hair(cv, p, np.zeros((S, S), bool), geom(p))
    return prender(cv)


def diff_layer(a, b):
    A, B = np.array(a), np.array(b)
    d = np.any(A != B, axis=2)
    out = B.copy(); out[~d] = 0
    return Image.fromarray(out, "RGBA")


def stubble_layer(face, skin):
    p = dict(FACES["man"][face]); p["skin"] = skin
    a = prender(head_canvas(p)[0])
    b = prender(head_canvas(dict(p, stubble=True))[0])
    return diff_layer(a, b)


def scar_layer(sex, face, skin, kind):
    p = dict(FACES[sex][face]); p["skin"] = skin
    cv, fm = head_canvas(p)
    lev = cv.level.copy(); my = geom(p)["my"]
    if kind == "cheek":
        light, dark = cv.line([(CX + 5, 27), (CX + 8, 33)]), cv.line([(CX + 6, 27), (CX + 9, 33)])
    elif kind == "brow":
        light = cv.line([(CX - 5, 20), (CX - 5, 25)]) | cv.rect(CX - 6, 22, CX - 6, 23)
        dark = cv.rect(CX - 4, 21, CX - 4, 24)
    else:  # lip
        light, dark = cv.line([(CX + 2, my - 4), (CX + 2, my + 1)]), cv.rect(CX + 3, my - 3, CX + 3, my - 1)
    light &= fm; dark &= fm & ~light
    cv.paint(light, skin, lev + 0.15, outline=0.0)
    cv.paint(dark, skin, lev - 0.09, outline=0.0)
    im = np.array(prender(cv)); keep = light | dark
    im[~keep] = 0
    return Image.fromarray(im, "RGBA")


def hair_layer(sex, style, color):
    p = {"fem": sex == "woman", "face": "oval", "hair": style, "hair_ramp": HAIR_COLORS[color]}
    cv = pcv(); hair70(cv, p)
    return prender(cv)


def earrings_layer(kind):
    cv = pcv(); jewelry(cv, dict(fem=True, **EARRINGS[kind])); return prender(cv)


def eyewear_layer(sex, kind):
    cv = pcv(); eyewear(cv, dict(fem=sex == "woman", **EYEWEAR[kind])); return prender(cv)


# ============================================================ hand helpers (office fg space)
W, H = 384, 280
WX, WY = 292.0, 266.0
DV = np.array([-0.87, -0.50])      # toward the fingertips (up-left)
VV = np.array([0.50, -0.87])       # toward the pinky side (far side)


def hgeom(sex):
    sc = 1.35 if sex == "man" else 1.18
    def P(u, vv):
        q = np.array([WX, WY]) + sc * (u * DV + vv * VV)
        return (float(q[0]), float(q[1]))
    return P, sc


def fcv():
    cv = Canvas(W, H); cv.ambient = 0.24
    return cv


def frender(cv):
    cv.light(58, 182, 260, 1.15, gamma=1.4)
    cv.light(320, 90, 170, 0.22, gamma=1.2)
    cv.light(230, 250, 140, 0.18, gamma=1.0)
    return cv.render(transparent_bg=True)


def uv(cv, sc):
    U = ((cv.xx - WX) * DV[0] + (cv.yy - WY) * DV[1]) / sc
    V = ((cv.xx - WX) * VV[0] + (cv.yy - WY) * VV[1]) / sc
    return U, V


def disc(cv, c, r):
    return cv.ellipse(c[0] - r, c[1] - r, c[0] + r, c[1] + r)


def hand_canvas(sex, sk):
    """Forearm + back of the hand + fingers + thumb, palm down on the blotter."""
    cv = fcv(); P, sc = hgeom(sex); U, V = uv(cv, sc)
    fem = sex == "woman"
    arm = cv.poly([P(2, -9.3), P(2, 9.3), P(-66, 12.8), P(-66, -12.8)])
    back = cv.poly([P(0, -9), P(19, -10), P(21, 10), P(0, 9)])
    lev = np.where(U >= 0, 0.42 + 0.012 * U, 0.42 + 0.004 * U) + 0.006 * V
    cv.paint(arm | back, sk, lev, outline=0.32)
    for vv in (-6.5, -2.2, 2.1, 6.2):
        cv.detail(cv.line([P(6, vv * 0.6), P(18, vv)]) & back, add=0.06)                      # tendons
        cv.detail(disc(cv, P(19.5, vv), 1) & back, add=0.12)                                  # knuckles
    cv.detail(cv.line([P(-30, -10.5), P(-6, -9.2)]) & arm, add=0.05)                          # forearm edge light
    fingers = [(-6.6, 14.5), (-2.2, 16.5), (2.2, 15.5), (6.4, 12.0)]
    fw = 6 if not fem else 5
    lm = 1.0 if not fem else 1.06
    tipr = 2.8 if not fem else 2.3
    for i, (vv, ln) in enumerate(fingers):
        ln *= lm
        f = cv.line([P(18, vv), P(18 + ln - 2, vv + 0.6)], width=fw)
        tip = disc(cv, P(18 + ln - 1.5, vv + 0.6), tipr)
        cv.paint(f | tip, sk, 0.45 + 0.012 * U + 0.006 * V - 0.02 * i, outline=0.3)
        nail = disc(cv, P(18 + ln - 1.8, vv + 0.4), 1.2)
        if fem:
            cv.paint(nail & (f | tip), "red", 0.55, outline=0.0)
        else:
            cv.detail(nail & (f | tip), add=0.16)
        cv.detail(cv.line([P(18 + ln * 0.55, vv - 2), P(18 + ln * 0.55, vv + 2)]) & f, add=-0.07)
    th = cv.line([P(4, -9), P(12, -13.5), P(18, -14.2)], width=fw)
    ttip = disc(cv, P(18.5, -14.2), tipr)
    cv.paint(th | ttip, sk, 0.48 + 0.012 * U + 0.006 * V, outline=0.32)
    tn = disc(cv, P(17.6, -13.6), 1.1)
    if fem:
        cv.paint(tn & (th | ttip), "red", 0.6, outline=0.0)
    else:
        cv.detail(tn & (th | ttip), add=0.15)
    return cv, arm, back


def hand_layer(sex, sk):
    return frender(hand_canvas(sex, sk)[0])


def hand_scar_layer(sex, sk):
    cv, arm, back = hand_canvas(sex, sk); P, sc = hgeom(sex)
    lev = cv.level.copy()
    light = cv.line([P(8, -7), P(16, 1)]) & back
    dark = cv.line([P(8.8, -7.2), P(16.8, 0.8)]) & back & ~light
    cv.paint(light, sk, lev + 0.16, outline=0.0)
    cv.paint(dark, sk, lev - 0.08, outline=0.0)
    im = np.array(frender(cv)); im[~(light | dark)] = 0
    return Image.fromarray(im, "RGBA")


def tattoo_layer(sex, design, where):
    """Designs drawn in hand space (u toward the fingertips, v across), so they follow the hand's angle."""
    cv = fcv(); P, sc = hgeom(sex)
    u0, k = (10.0, 1.0) if where == "hand" else (-15.0, 1.25)
    Q = lambda du, dv: P(u0 + du * k, dv * k)
    ink = lambda m: cv.paint(m, "night", 0.22, outline=0.0)
    if design == "anchor":
        ink(cv.line([Q(4.5, 0), Q(-4, 0)]))                                                    # shank
        ink(cv.line([Q(3, -2.6), Q(3, 2.6)]))                                                  # stock
        ink(disc(cv, Q(5.6, 0), 1.1) & ~disc(cv, Q(5.6, 0), 0.4))                              # ring
        ink(cv.line([Q(-4, 0), Q(-3.2, -2.4), Q(-1.6, -3.4)]) | cv.line([Q(-4, 0), Q(-3.2, 2.4), Q(-1.6, 3.4)]))
        ink(cv.poly([Q(-1.0, -3.9), Q(-2.2, -3.6), Q(-1.6, -2.6)]) | cv.poly([Q(-1.0, 3.9), Q(-2.2, 3.6), Q(-1.6, 2.6)]))
    elif design == "family_mark":                                                              # a rose
        cv.paint(cv.line([Q(0.5, 0), Q(-5, 0.8)]), "felt", 0.3, outline=0.0)
        cv.paint(cv.poly([Q(-2.4, 0.6), Q(-1.2, 2.8), Q(-3.4, 2.2)]), "felt", 0.36, outline=0.0)
        petals = cv.poly([Q(4.2, 0), Q(3.2, 2.6), Q(0.8, 2.8), Q(-0.4, 0.6), Q(0.6, -2.6), Q(3.0, -2.8)])
        cv.paint(petals, "red", 0.42, outline=0.0)
        ink(cv.line([Q(2.6, -1.2), Q(2.0, 1.2), Q(0.8, 0.2), Q(1.6, -0.6)]))                     # petal swirl
    else:                                                                                      # winged wheel
        ring = disc(cv, Q(0, 0), 2.6 * k * sc) & ~disc(cv, Q(0, 0), 1.3 * k * sc)
        ink(ring)
        ink(cv.line([Q(-2, 0), Q(2, 0)]) | cv.line([Q(0, -2), Q(0, 2)]))
        for s in (-1, 1):
            ink(cv.poly([Q(1.2, 2.4 * s), Q(3.2, 7.4 * s), Q(1.4, 7.0 * s), Q(-0.6, 3.0 * s)]))
            cv.paint(cv.line([Q(0.6, 4.2 * s), Q(2.2, 6.2 * s)]), "night", 0.4, outline=0.0)
    return frender(cv)


def sleeve_layer(sex, outfit):
    cv = fcv(); P, sc = hgeom(sex); U, V = uv(cv, sc)
    if outfit in ("sunday", "tailored"):
        sl = cv.poly([P(-3, -12), P(-3, 12), P(-66, 16), P(-66, -16)])
        ramp, base = ("night", 0.30) if outfit == "sunday" else ("gray", 0.27)
        cv.paint(sl, ramp, base + 0.004 * U + 0.006 * V, outline=0.3)
        if outfit == "tailored":
            for vv in range(-14, 15, 3):
                cv.detail(cv.line([P(-3, vv * 0.8), P(-66, vv * 1.1)]) & sl, add=0.07)
        cv.detail(cv.line([P(-40, -14.5), P(-4, -11.6)]) & sl, add=0.06)
        cuff = cv.poly([P(1, -11), P(1, 11), P(-5, 12), P(-5, -12)])
        cv.paint(cuff, "cream", 0.82 + 0.01 * V, outline=0.3)
        if outfit == "tailored":
            cv.paint(cv.poly([P(-1, -9), P(-1, -6), P(-4, -6), P(-4, -9)]), "gold", 0.9, outline=0.2)
        else:
            cv.paint(disc(cv, P(-2, -8), 0.8), "cream", 0.6, outline=0.15)
    elif outfit == "street":
        sl = cv.poly([P(-2, -12.6), P(-2, 12.6), P(-66, 16.5), P(-66, -16.5)])
        cv.paint(sl, "wood", 0.3 + 0.004 * U + 0.008 * V, outline=0.3)
        cv.detail(cv.line([P(-50, -15.2), P(-6, -12.0)], width=2) & sl, add=0.1)                # leather sheen
        cv.detail(cv.line([P(-30, 6), P(-22, 13)]) & sl, add=-0.06)                            # crease
        knit = cv.poly([P(1.5, -10.6), P(1.5, 10.6), P(-3, 12), P(-3, -12)])
        cv.paint(knit, "wood", 0.18, outline=0.3)
        for vv in range(-10, 11, 2):
            cv.detail(cv.line([P(1.2, vv), P(-2.6, vv * 1.1)]) & knit, add=0.06)
    else:  # work: chambray sleeve rolled up to mid-forearm
        sl = cv.poly([P(-31, -14.2), P(-31, 14.2), P(-66, 16.5), P(-66, -16.5)])
        cv.paint(sl, "night", 0.46 + 0.003 * U + 0.006 * V, outline=0.3)
        cv.detail(sl & (((cv.xx + cv.yy) % 2) == 0), add=0.03)
        roll = cv.poly([P(-23, -13.4), P(-23, 13.4), P(-31, 14.6), P(-31, -14.6)])
        cv.paint(roll, "night", 0.62 + 0.006 * V, outline=0.3)
        cv.detail(cv.line([P(-27, -14), P(-27, 14)]) & roll, add=-0.1)
        cv.detail(cv.line([P(-24, -13), P(-24, 13)]) & roll, add=0.06)
    return frender(cv)


def watch_layer(sex, kind):
    cv = fcv(); P, sc = hgeom(sex); U, V = uv(cv, sc)
    band = cv.poly([P(1.0, -9.7), P(3.8, -9.7), P(3.8, 9.7), P(1.0, 9.7)])
    if kind == "gold":
        cv.paint(band, "gold", 0.55 + 0.02 * V, outline=0.25)
        for k in range(-9, 10, 3):
            cv.detail(cv.line([P(1.0, k), P(3.8, k)]) & band, add=-0.12)
        cv.paint(cv.poly([P(0.2, -4.2), P(4.6, -4.2), P(4.6, 1.6), P(0.2, 1.6)]), "gold", 0.72, outline=0.3)
    else:
        cv.paint(band, "ink", 0.3 + 0.01 * V, outline=0.25)
        cv.paint(cv.poly([P(0.2, -4.0), P(4.6, -4.0), P(4.6, 1.4), P(0.2, 1.4)]), "silver", 0.6, outline=0.3)
    cv.paint(cv.poly([P(1.0, -3.3), P(3.8, -3.3), P(3.8, 0.7), P(1.0, 0.7)]), "cream", 0.9, outline=0.0)
    q = P(2.4, -1.3); cv.px(int(q[0]), int(q[1]), "#1f2029")
    return frender(cv)


def ring_layer(sex):
    cv = fcv(); P, sc = hgeom(sex)
    lm = 1.0 if sex == "man" else 1.06
    cv.paint(cv.line([P(22.5 * lm, 4.0), P(22.5 * lm, 8.8)], width=2), "gold", 0.95, outline=0.25)
    cv.paint(disc(cv, P(22.5 * lm, 9.0), 1), "red", 0.8, outline=0.15)
    q = P(22.3 * lm, 4.6); cv.px(int(q[0]), int(q[1]), "#fff0bc")
    return frender(cv)


# ============================================================ packing
def crop(img):
    bb = img.getbbox()
    if bb is None:
        return None
    return img.crop(bb), bb[0], bb[1]


def pack(items, sheet_w=1024):
    items = sorted(items, key=lambda t: (-t[1].height, -t[1].width, t[0]))
    x = y = shelf = 0; placed = []
    for key, im, dx, dy in items:
        if x + im.width > sheet_w:
            x = 0; y += shelf + 1; shelf = 0
        placed.append((key, im, x, y, dx, dy)); x += im.width + 1; shelf = max(shelf, im.height)
    sheet = Image.new("RGBA", (sheet_w, y + shelf), (0, 0, 0, 0))
    index = {}
    for key, im, x, y, dx, dy in placed:
        sheet.paste(im, (x, y))
        index[key] = {"x": x, "y": y, "w": im.width, "h": im.height, "dx": dx, "dy": dy}
    return sheet, dict(sorted(index.items()))


def build_portrait_parts():
    items = []
    def add(key, img):
        c = crop(img)
        if c: items.append((key, *c))
    for sex in ("man", "woman"):
        for o in OUTFITS[sex]:
            add(f"outfit/{sex}/{o}", outfit_layer(sex, o))
        for f in FACES[sex]:
            for i, sk in enumerate(SKINS, 1):
                add(f"head/{sex}/{f}/skin{i}", head_layer(sex, f, sk))
                for sc in SCARS:
                    add(f"scar/{sex}/{f}/skin{i}/{sc}", scar_layer(sex, f, sk, sc))
            for col in HAIR_COLORS:
                add(f"brows/{sex}/{f}/{col}", brows_layer(sex, f, col))
        for st in HAIRSTYLES[sex]:
            for col in HAIR_COLORS:
                add(f"hair/{sex}/{st}/{col}", hair_layer(sex, st, col))
        for e in EYEWEAR:
            add(f"eyewear/{sex}/{e}", eyewear_layer(sex, e))
    for f in FACES["man"]:
        for i, sk in enumerate(SKINS, 1):
            add(f"stubble/man/{f}/skin{i}", stubble_layer(f, sk))
        for st in FACIAL:
            for col in HAIR_COLORS:
                add(f"facial/man/{f}/{st}/{col}", facial_layer(f, st, col))
    for i, sk in enumerate(SKINS, 1):
        add(f"neck/skin{i}", neck_layer(sk))
    for t in TATTOOS:
        add(f"tattoo_neck/{t}", tattoo_neck_layer(t))
    for e in EARRINGS:
        add(f"earrings/woman/{e}", earrings_layer(e))
    return pack(items)


def build_hand_parts():
    items = []
    def add(key, img):
        c = crop(img)
        if c: items.append((key, *c))
    for sex in ("man", "woman"):
        for i, sk in enumerate(SKINS, 1):
            add(f"hand/{sex}/skin{i}", hand_layer(sex, sk))
            add(f"hand_scar/{sex}/skin{i}", hand_scar_layer(sex, sk))
        for t in TATTOOS:
            add(f"tattoo_hand/{sex}/{t}", tattoo_layer(sex, t, "hand"))
            add(f"tattoo_forearm/{sex}/{t}", tattoo_layer(sex, t, "forearm"))
        for o in ("street", "work", "sunday", "tailored"):
            add(f"sleeve/{sex}/{o}", sleeve_layer(sex, o))
        for k in ("steel", "gold"):
            add(f"watch/{sex}/{k}", watch_layer(sex, k))
        add(f"ring/{sex}/pinky", ring_layer(sex))
    return pack(items, sheet_w=768)


def compose(sheet, index, size, look, order):
    """look: {group: key}; returns the composed image (for previews and as the reference algorithm)."""
    out = Image.new("RGBA", size, (0, 0, 0, 0))
    for g in order:
        key = look.get(g)
        if not key or key not in index:
            continue
        r = index[key]
        out.alpha_composite(sheet.crop((r["x"], r["y"], r["x"] + r["w"], r["y"] + r["h"])), (r["dx"], r["dy"]))
    return out


def portrait_look(sex="man", skin=2, face="oval", hair="sidepart", color="darkbrown", outfit="sunday",
                  facial=None, stubble=False, scar=None, eyewear=None, earrings=None, tattoo=None):
    L = {"outfit": f"outfit/{sex}/{outfit}", "neck": f"neck/skin{skin}", "head": f"head/{sex}/{face}/skin{skin}",
         "brows": f"brows/{sex}/{face}/{color}", "hair": f"hair/{sex}/{hair}/{color}"}
    if tattoo: L["tattoo_neck"] = f"tattoo_neck/{tattoo}"
    if stubble and sex == "man": L["stubble"] = f"stubble/man/{face}/skin{skin}"
    if facial and sex == "man": L["facial"] = f"facial/man/{face}/{facial}/{color}"
    if scar: L["scar"] = f"scar/{sex}/{face}/skin{skin}/{scar}"
    if eyewear: L["eyewear"] = f"eyewear/{sex}/{eyewear}"
    if earrings and sex == "woman": L["earrings"] = f"earrings/woman/{earrings}"
    return L


def hand_look(sex="man", skin=2, outfit="sunday", watch="steel", ring=False, tattoo=None, forearm=None, scar=False):
    L = {"hand": f"hand/{sex}/skin{skin}", "sleeve": f"sleeve/{sex}/{outfit}", "watch": f"watch/{sex}/{watch}"}
    if ring: L["ring"] = f"ring/{sex}/pinky"
    if tattoo: L["tattoo_hand"] = f"tattoo_hand/{sex}/{tattoo}"
    if forearm: L["tattoo_forearm"] = f"tattoo_forearm/{sex}/{forearm}"
    if scar: L["hand_scar"] = f"hand_scar/{sex}/skin{skin}"
    return L


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    os.makedirs("out/player", exist_ok=True)
    psheet, pidx = build_portrait_parts()
    psheet.save("out/player/portrait_parts.png")
    options = {"sexes": ["man", "woman"], "skins": {f"skin{i}": r for i, r in enumerate(SKINS, 1)},
               "faces": {s: list(FACES[s]) for s in FACES}, "hairStyles": HAIRSTYLES, "hairColors": list(HAIR_COLORS),
               "outfits": {"start": ["street", "work", "sunday"], "unlock": {"tailored": "luxury:suit_tailored"}},
               "facial": ["none", "stubble"] + FACIAL, "scars": SCARS + ["hand"], "eyewear": list(EYEWEAR),
               "earrings": list(EARRINGS), "tattoos": TATTOOS, "tattooSlots": ["neck", "hand", "forearm"]}
    json.dump({"canvas": [S, S], "sheet": "portrait_parts.png", "order": ORDER_PORTRAIT, "options": options,
               "keyFormat": {"outfit": "outfit/<sex>/<outfit>", "neck": "neck/<skin>", "tattoo_neck": "tattoo_neck/<design>",
                             "head": "head/<sex>/<face>/<skin>", "stubble": "stubble/man/<face>/<skin>",
                             "facial": "facial/man/<face>/<style>/<hairColor>", "brows": "brows/<sex>/<face>/<hairColor>",
                             "scar": "scar/<sex>/<face>/<skin>/<kind>", "hair": "hair/<sex>/<style>/<hairColor>",
                             "earrings": "earrings/woman/<kind>", "eyewear": "eyewear/<sex>/<kind>"},
               "parts": pidx}, open("out/player/portrait_parts.json", "w"), indent=0)
    hsheet, hidx = build_hand_parts()
    hsheet.save("out/player/hand_parts.png")
    json.dump({"canvas": [W, H], "sheet": "hand_parts.png", "order": ORDER_HAND,
               "keyFormat": {"hand": "hand/<sex>/<skin>", "hand_scar": "hand_scar/<sex>/<skin>",
                             "tattoo_hand": "tattoo_hand/<sex>/<design>", "tattoo_forearm": "tattoo_forearm/<sex>/<design>",
                             "sleeve": "sleeve/<sex>/<outfit>", "watch": "watch/<sex>/steel|gold", "ring": "ring/<sex>/pinky"},
               "notes": "Draw after office_fg in this order. Default look: steel watch; gold watch = luxury watch_gold; ring = luxury rings; "
                        "forearm tattoo shows only with the 'work' sleeve (rolled up).",
               "parts": hidx}, open("out/player/hand_parts.json", "w"), indent=0)
    bg = pcv(); background(bg, "wood", (0.12, 0.26)); bg.light(10, 6, 80, 0.55, gamma=1.2)
    bg.render(transparent_bg=False).save("out/player/bg_portrait.png")
    compose(hsheet, hidx, (W, H), hand_look(), ORDER_HAND).save("out/player/hands_demo.png")
    # ---- contact sheet
    bgim = Image.open("out/player/bg_portrait.png")
    looks = [
        portrait_look("man", 2, "oval", "sidepart", "darkbrown", "sunday"),
        portrait_look("man", 4, "square", "combedback", "black", "street", facial="chevron", scar="cheek"),
        portrait_look("man", 6, "round", "afro", "black", "work", facial="goatee"),
        portrait_look("man", 1, "long", "feathered", "blond", "tailored", eyewear="aviator_tint"),
        portrait_look("man", 3, "oval", "shaggy", "brown", "street", stubble=True, tattoo="anchor"),
        portrait_look("man", 5, "square", "buzz", "black", "work", facial="full", scar="brow"),
        portrait_look("man", 2, "long", "combedback", "gray", "tailored", facial="pencil", eyewear="square"),
        portrait_look("man", 1, "round", "sidepart", "auburn", "sunday", facial="horseshoe", tattoo="family_mark"),
        portrait_look("woman", 2, "oval", "longstraight", "darkbrown", "sunday", earrings="studs"),
        portrait_look("woman", 4, "round", "feathered", "brown", "street", earrings="hoops"),
        portrait_look("woman", 6, "long", "afro", "black", "tailored", earrings="hoops", scar="lip"),
        portrait_look("woman", 1, "square", "setcurls", "blond", "work", eyewear="wire"),
        portrait_look("woman", 3, "oval", "shaggy", "auburn", "street", tattoo="club_patch_ink"),
        portrait_look("woman", 5, "round", "sidepart", "black", "tailored", eyewear="aviator"),
        portrait_look("woman", 2, "long", "longstraight", "blond", "work", scar="cheek"),
        portrait_look("woman", 1, "oval", "feathered", "gray", "sunday", earrings="studs"),
    ]
    cols = 8
    sheet = Image.new("RGBA", (cols * 68 + 4, 2 * 68 + 4 + 150), (11, 11, 14, 255))
    for i, L in enumerate(looks):
        im = bgim.copy(); im.alpha_composite(compose(psheet, pidx, (S, S), L, ORDER_PORTRAIT))
        sheet.paste(im, (4 + (i % cols) * 68, 4 + (i // cols) * 68))
    office = Image.open("out/office_bg.png").convert("RGBA"); office.alpha_composite(Image.open("out/office_fg.png").convert("RGBA"))
    hl = [hand_look("man", 1, "tailored", "gold", True), hand_look("man", 4, "street", tattoo="anchor"),
          hand_look("man", 6, "work", forearm="club_patch_ink", scar=True), hand_look("woman", 2, "sunday", ring=True),
          hand_look("woman", 5, "work", "gold", tattoo="family_mark", forearm="anchor")]
    for i, L in enumerate(hl):
        o = office.copy(); o.alpha_composite(compose(hsheet, hidx, (W, H), L, ORDER_HAND))
        sheet.paste(o.crop((230, 196, 330, 280)).resize((100, 84)), (4 + i * 104, 2 * 68 + 8))
    upscale(sheet, 3).save("out/player/creator_preview_x3.png")
    print("portrait parts:", len(pidx), psheet.size, "| hand parts:", len(hidx), hsheet.size)
