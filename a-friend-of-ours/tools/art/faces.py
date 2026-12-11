"""faces.py — 1970s faces, hair and eyewear for 64x64 portraits (paper-doll parts).

Every part is a parameter, so the same code builds the named cast, generic NPCs
and the player's custom character.

  face:  oval | square | long | round | narrow | heavy        fem, wide
  eyes:  normal | narrow | heavy | bright      iris: brown | dark | blue | green | hazel | gray
  brows: flat | arched | angry | worried       brow_w: 1 | 2
  nose:  straight | big | broad | hooked | small
  mouth: neutral | smile | grin | smirk | stern | frown        lipstick
  mustache: chevron | pencil | horseshoe | walrus     beard: full | goatee     stubble, scar
  hair:  combedback | sidepart | feathered | shaggy | afro | longstraight | longbiker |
         setcurls | receding | slick | buzz | pompadour | bald_sides
  sideburns: short | long      gray_temples      hair_ramp, brow_ramp, facial_ramp
  glasses: aviator | square | wire     tint: ramp      frame: ramp
  age: young | adult | middle | old    hoops, earrings
"""
import numpy as np
from scipy import ndimage

S, CX = 64, 32
IRIS = {"brown": ("hair", 0.25), "dark": ("ink", 0.3), "blue": ("night", 0.62),
        "green": ("felt", 0.55), "hazel": ("wood", 0.55), "gray": ("gray", 0.55)}


def geom(p):
    fem = p.get("fem", False); shape = p.get("face", "oval")
    g = dict(w=10 if fem else 11, chin=38 if fem else 39, jx=3, jin=3, top=11)
    if shape == "square": g.update(jx=4, jin=1)
    elif shape == "long": g.update(chin=g["chin"] + 2, top=10)
    elif shape == "round": g.update(jx=4, jin=2)
    elif shape == "narrow": g.update(w=g["w"] - 1, jx=2)
    elif shape == "heavy": g.update(jx=5, jin=0, chin=g["chin"] + 1)
    if p.get("wide"): g["w"] += 1
    g["jy"] = g["chin"] - (2 if shape in ("square", "heavy") else 4)
    g["my"] = 34 + (1 if shape in ("long", "heavy") else 0)
    return g


def eye_masks(cv, p):
    kind = p.get("eyes", "normal"); look = p.get("look", 0)
    out = []
    for side in (-1, 1):
        ex = CX - 6 if side < 0 else CX + 3
        wy0 = 26 if kind in ("narrow", "heavy") else 25
        ix = ex + 1 + look
        out.append((side, ex, wy0, 26, cv.rect(ex, wy0, ex + 3, 26), cv.rect(ix, wy0, ix + 1, 26), ix))
    return out


# ------------------------------------------------------------------ head
def head70(cv, p):
    sk = p.get("skin", "skinA"); age = p.get("age", "adult"); fem = p.get("fem", False)
    g = geom(p); w, chin, my = g["w"], g["chin"], g["my"]
    # ears
    for side in (-1, 1):
        ex = CX - w - 2 if side < 0 else CX + w - 1
        cv.paint(cv.ellipse(ex, 23, ex + 3, 31), sk, 0.44 if side < 0 else 0.3, outline=0.3)
        cv.detail(cv.rect(ex + 1, 26, ex + 2, 28), add=-0.1)
    # skull + jaw
    face = cv.ellipse(CX - w, g["top"], CX + w, 35)
    face |= cv.poly([(CX - w, 25), (CX + w, 25), (CX + w - g["jin"], g["jy"]), (CX + g["jx"], chin),
                     (CX - g["jx"], chin), (CX - w + g["jin"], g["jy"])])
    if p.get("face") == "round": face |= cv.ellipse(CX - w, 15, CX + w, chin)
    if p.get("face") == "heavy":
        face |= cv.ellipse(CX - w, 26, CX - w + 7, chin + 1) | cv.ellipse(CX + w - 7, 26, CX + w, chin + 1)
    cv.paint(face, sk, cv.sphere(CX - 4, 20, w + 7, 19, lx=-0.55, ly=-0.55, base=0.34, k=0.6), outline=0.3)
    # planes: shadow side, temple, cheekbone light, chin
    cv.detail(face & cv.rect(CX + 5, 27, CX + w, g["jy"] + 1), add=-0.05)
    cv.detail(face & cv.rect(CX + w - 2, 14, CX + w, 24), add=-0.05)
    cv.detail(face & cv.rect(CX - 8, 29, CX - 6, 30), add=0.04)
    cv.detail(face & cv.rect(CX - 2, chin - 1, CX + 2, chin), add=-0.05)
    if p.get("face") == "narrow":
        for x0 in (CX - w + 1, CX + w - 3):
            cv.detail(face & cv.rect(x0, 30, x0 + 2, 33), add=-0.07)
    if p.get("face") == "heavy":
        cv.detail(face & cv.rect(CX - 4, chin, CX + 4, chin + 1), add=-0.07)
    _brows(cv, p, face)
    _eyes(cv, p, face)
    _nose(cv, p, face)
    _mouth(cv, p, face, g)
    _age(cv, p, face, g)
    _facial_hair(cv, p, face, g)
    if p.get("scar"):
        cv.detail(cv.line([(CX + 5, 27), (CX + 8, 33)]) & face, add=0.14)
        cv.detail(cv.line([(CX + 6, 27), (CX + 9, 33)]) & face, add=-0.08)
    return face


def jewelry(cv, p):
    """Drawn after the hair so long hair does not hide it."""
    w = geom(p)["w"]
    for ex in (CX - w - 2, CX + w):
        if p.get("hoops"):
            cv.paint(cv.ellipse(ex - 1, 31, ex + 3, 37) & ~cv.ellipse(ex, 32, ex + 2, 36), "gold", 0.85, outline=0.0)
        elif p.get("earrings"):
            cv.paint(cv.rect(ex + 1, 31, ex + 1, 32), "cream", 0.95, outline=0.0)


def _brows(cv, p, face):
    kind = p.get("brows", "flat"); hr = p.get("brow_ramp", p.get("hair_ramp", "hair"))
    bw = p.get("brow_w", 1 if p.get("fem") else 2); by = 22 + p.get("brow_dy", 0)
    lv = p.get("brow_lv", 0.28)
    for side in (-1, 1):
        o, i = (CX - 8, CX - 3) if side < 0 else (CX + 8, CX + 3)
        mid = o + (2 if side < 0 else -2)
        yo, ym, yi = {"flat": (0, 0, 0), "arched": (1, -1, 0), "angry": (-1, 0, 1), "worried": (1, 0, -1)}[kind]
        pts = [(o, by + yo), (mid, by + ym), (i, by + yi)]
        m = cv.line(pts)
        if bw == 2:
            m |= cv.line([(o + (1 if side < 0 else -1), by + yo + 1), (mid, by + ym + 1), (i, by + yi + 1)])
        cv.paint(m, hr, lv, outline=0.0)


def _eyes(cv, p, face):
    kind = p.get("eyes", "normal"); age = p.get("age", "adult")
    ir, il = IRIS[p.get("iris", "brown")]
    for side, ex, wy0, wy1, white, iris, ix in eye_masks(cv, p):
        cv.detail(cv.rect(ex - 1, 23, ex + 4, 27) & face, add=-0.08)                      # socket
        cv.paint(white, "cream", 0.7, outline=0.0)
        cv.paint(iris, ir, il, outline=0.0)
        pup = ix + (1 if side < 0 else 0)
        cv.paint(cv.rect(pup, wy0, pup, wy0), "ink", 0.1, outline=0.0)
        lid = cv.rect(ex, wy0 - 1, ex + 3, wy0 - 1)
        lid |= cv.rect(ex - 1 if side < 0 else ex + 4, wy0, ex - 1 if side < 0 else ex + 4, wy0) if p.get("fem") else lid
        cv.paint(lid, "ink", 0.22, outline=0.0)
        if kind == "heavy":
            cv.detail(cv.rect(ex - 1, wy0 - 2, ex + 4, wy0 - 2) & face, add=-0.1)
            cv.paint(cv.rect(ex + (3 if side < 0 else 0), wy0, ex + (3 if side < 0 else 0), wy0), "ink", 0.22, outline=0.0)
        cv.detail(cv.rect(ex, wy1 + 1, ex + 3, wy1 + 1) & face, add=-0.05)                # lower lid
        if kind == "bright":
            cv.px(ix, wy0, "#fbf6e8")
        if kind == "heavy" or age == "old":
            cv.detail(cv.rect(ex, wy1 + 2, ex + 3, wy1 + 2) & face, add=-0.06)            # bags
        if age == "old":
            cx_ = ex - 2 if side < 0 else ex + 5
            cv.detail(cv.rect(cx_, 25, cx_, 26) & face, add=-0.06)                        # crow's feet


def _nose(cv, p, face):
    kind = p.get("nose", "straight")
    top, tip = {"big": (25, 32), "small": (27, 30)}.get(kind, (26, 31))
    hw = {"big": 3, "broad": 3, "small": 1}.get(kind, 2)
    cv.detail(cv.rect(CX + 1, top, CX + 1, tip - 1) & face, add=-0.12)
    cv.detail(cv.rect(CX - 1, top + 1, CX - 1, tip - 2) & face, add=0.07)
    if kind == "hooked":
        cv.detail(cv.rect(CX - 1, 27, CX, 28) & face, add=0.1)
        cv.detail(cv.rect(CX + 1, 28, CX + 2, 29) & face, add=-0.08)
    cv.detail(cv.rect(CX - hw, tip, CX + hw, tip) & face, add=-0.05)
    cv.detail(cv.rect(CX - hw + 1, tip + 1, CX + hw, tip + 1) & face, add=-0.11)
    cv.detail((cv.rect(CX - hw, tip, CX - hw, tip) | cv.rect(CX + hw, tip, CX + hw, tip)) & face, add=-0.15)
    if kind in ("big", "broad"):
        cv.detail((cv.rect(CX - hw, tip - 1, CX - hw, tip - 1) | cv.rect(CX + hw, tip - 1, CX + hw, tip - 1)) & face, add=-0.07)
    cv.detail(cv.rect(CX - 1, tip - 1, CX - 1, tip - 1) & face, add=0.11)


def _mouth(cv, p, face, g):
    m = p.get("mouth", "neutral"); my = g["my"]; sk = p.get("skin", "skinA")
    lips = p.get("lipstick")
    # lip planes first (upper lip in shadow, lower lip catches light)
    cv.detail(cv.rect(CX - 2, my - 1, CX + 2, my - 1) & face, add=-0.04)
    cv.detail(cv.rect(CX - 2, my + 1, CX + 2, my + 1) & face, add=0.06)
    cv.detail(cv.rect(CX - 1, my + 2, CX + 1, my + 2) & face, add=-0.07)
    if lips:
        cv.paint(cv.rect(CX - 2, my - 1, CX + 2, my - 1), "red", 0.42, outline=0.0)
        cv.paint(cv.rect(CX - 2, my + 1, CX + 2, my + 1), "red", 0.58, outline=0.0)
    ramp, lv = ("red", 0.22) if lips else (sk, 0.1)
    line = lambda pts: cv.paint(cv.line(pts), ramp, lv, outline=0.0)
    if m == "smile":
        line([(CX - 4, my - 1), (CX - 3, my), (CX + 3, my), (CX + 4, my - 1)])
    elif m == "grin":
        cv.paint(cv.rect(CX - 3, my - 1, CX + 3, my), "ink", 0.25, outline=0.0)
        cv.paint(cv.rect(CX - 2, my - 1, CX + 2, my - 1), "cream", 0.74, outline=0.0)
        cv.detail((cv.rect(CX - 4, my - 2, CX - 4, my - 2) | cv.rect(CX + 4, my - 2, CX + 4, my - 2)) & face, add=-0.12)
    elif m == "smirk":
        line([(CX - 3, my), (CX + 2, my), (CX + 4, my - 1)])
        cv.detail(cv.rect(CX + 5, my - 1, CX + 5, my - 1) & face, add=-0.08)
    elif m == "stern":
        line([(CX - 4, my), (CX + 4, my)])
        cv.detail((cv.rect(CX - 5, my + 1, CX - 5, my + 1) | cv.rect(CX + 5, my + 1, CX + 5, my + 1)) & face, add=-0.09)
    elif m == "frown":
        line([(CX - 4, my + 1), (CX - 3, my), (CX + 3, my), (CX + 4, my + 1)])
    else:
        line([(CX - 3, my), (CX + 3, my)])


def _age(cv, p, face, g):
    age = p.get("age", "adult")
    if age in ("middle", "old"):
        k = -0.06 if age == "middle" else -0.1
        cv.detail(cv.line([(CX - 5, 31), (CX - 5, 33), (CX - 4, g["my"] + 1)]) & face, add=k)
        cv.detail(cv.line([(CX + 5, 31), (CX + 5, 33), (CX + 4, g["my"] + 1)]) & face, add=k)
    if age == "old":
        cv.detail((cv.rect(CX - 5, 17, CX + 3, 17) | cv.rect(CX - 3, 19, CX + 5, 19)) & face, add=-0.06)
        w = g["w"]
        cv.detail(face & (cv.rect(CX - w + 2, g["jy"] - 1, CX - w + 3, g["jy"] + 1) | cv.rect(CX + w - 3, g["jy"] - 1, CX + w - 2, g["jy"] + 1)), add=-0.06)


def _facial_hair(cv, p, face, g):
    fr = p.get("facial_ramp", p.get("brow_ramp", p.get("hair_ramp", "hair")))
    flv = p.get("facial_lv", 0.36); my = g["my"]; w = g["w"]
    if p.get("stubble"):
        zone = face & cv.rect(CX - w + 2, 30, CX + w - 2, g["chin"]) & ~cv.rect(CX - 3, 27, CX + 3, my - 2)
        cv.detail(zone & ((cv.xx + cv.yy) % 2 == 0), add=-0.07)
    beard = p.get("beard")
    if beard == "full":
        b = cv.poly([(CX - w + 1, 27), (CX - w + 2, g["jy"]), (CX - g["jx"] - 1, g["chin"] + 3), (CX + g["jx"] + 1, g["chin"] + 3),
                     (CX + w - 2, g["jy"]), (CX + w - 1, 27), (CX + 4, my + 2), (CX - 4, my + 2)])
        lev = cv.vgrad(27, g["chin"] + 3, flv + 0.1, flv - 0.12) + 0.06 * ((cv.xx % 3) == 0) - 0.05 * ((cv.xx % 3) == 1)
        cv.paint(b, fr, lev, outline=0.22, dither=0.8)
    elif beard == "goatee":
        b = cv.poly([(CX - 4, my + 2), (CX + 4, my + 2), (CX + 3, g["chin"] + 2), (CX - 3, g["chin"] + 2)])
        cv.paint(b, fr, cv.vgrad(my + 2, g["chin"] + 2, flv + 0.05, flv - 0.1), outline=0.2, dither=0.7)
    ms = p.get("mustache") or ("chevron" if beard else None)
    if ms in ("chevron", "horseshoe"):
        m = cv.poly([(CX - 5, my - 1), (CX - 1, my - 3), (CX + 1, my - 3), (CX + 5, my - 1), (CX + 4, my), (CX - 4, my)])
        if ms == "horseshoe":
            m |= cv.rect(CX - 5, my - 1, CX - 4, my + 4) | cv.rect(CX + 4, my - 1, CX + 5, my + 4)
        cv.paint(m, fr, cv.hgrad(CX - 5, CX + 5, flv + 0.08, flv - 0.08), outline=0.12)
    elif ms == "pencil":
        cv.paint(cv.line([(CX - 4, my - 2), (CX - 1, my - 2)]) | cv.line([(CX + 1, my - 2), (CX + 4, my - 2)]), fr, flv - 0.05, outline=0.0)
    elif ms == "walrus":
        m = cv.poly([(CX - 6, my), (CX - 2, my - 3), (CX + 2, my - 3), (CX + 6, my), (CX + 5, my + 1), (CX - 5, my + 1)])
        cv.paint(m, fr, flv + 0.04 * ((cv.xx % 2) == 0) - 0.04, outline=0.12)


# ------------------------------------------------------------------ hair
HAIR = {
    #               side vol, top vol, hairline y, temple drop, side length, edge, part, flow, M-recede, inset
    "combedback":   dict(vs=1, vt=3, yc=14, a=2, side=25, edge="flat", part=None, flow="back", rec=0.5, inset=2),
    "sidepart":     dict(vs=1, vt=3, yc=14, a=2, side=27, edge="flat", part=-4, flow="sweep", rec=0, inset=2),
    "feathered":    dict(vs=3, vt=4, yc=13, a=4, side=30, edge="flick", part=-3, flow="wings", rec=0, inset=2),
    "shaggy":       dict(vs=3, vt=4, yc=18, a=1, side=34, edge="jagged", part=None, flow="down", rec=0, inset=2),
    "afro":         dict(vs=7, vt=9, yc=15, a=2, side=29, edge="round", part=None, flow="tex", rec=0, inset=1),
    "longstraight": dict(vs=2, vt=3, yc=13, a=7, side=52, edge="flat", part=0, flow="down", rec=0, inset=3),
    "longbiker":    dict(vs=2, vt=3, yc=14, a=5, side=48, edge="jagged", part=0, flow="down", rec=1, inset=2),
    "setcurls":     dict(vs=4, vt=5, yc=14, a=3, side=28, edge="round", part=None, flow="curls", rec=0, inset=2),
    "receding":     dict(vs=1, vt=1, yc=12, a=1, side=26, edge="flat", part=None, flow="back", rec=4, inset=2, thin=True),
    "slick":        dict(vs=1, vt=2, yc=14, a=2, side=25, edge="flat", part=None, flow="back", rec=0, inset=2),
    "buzz":         dict(vs=0, vt=1, yc=14, a=2, side=23, edge="flat", part=None, flow="fine", rec=0, inset=1),
    "pompadour":    dict(vs=2, vt=7, yc=14, a=2, side=26, edge="flat", part=None, flow="back", rec=0, inset=2),
    "bald_sides":   dict(vs=1, vt=0, yc=99, a=0, side=28, edge="flat", part=None, flow="fine", rec=0, inset=2, sides_only=True),
}


def hair70(cv, p):
    st = p.get("hair")
    if not st: return
    H = HAIR[st]; hr = p.get("hair_ramp", "hair"); g = geom(p); w = g["w"]
    vs, vt, side, inset = H["vs"], H["vt"], H["side"], H["inset"]
    top = g["top"] - vt
    u = (cv.xx - CX) / w; au = np.abs(u)
    # hairline: gentle curve, temple drop into the side panels, optional M-recede, part and sweep
    hl = H["yc"] + H["a"] * np.clip(au, 0, 1) ** 2
    hl -= H["rec"] * np.exp(-((au - 0.55) / 0.18) ** 2)
    if H["part"] == 0:
        hl -= 2.0 * np.exp(-((cv.xx - CX) / 2.2) ** 2)
    elif H["part"] is not None:
        hl += 1.6 * np.clip((cv.xx - (CX + H["part"])) / 8.0, 0, 1) * (au < 0.85)
    t = np.clip((au - (w - inset - 0.5) / w) / 0.12, 0, 1)
    hl = hl + (side - hl) * t * t * (3 - 2 * t)
    if H["edge"] == "jagged":
        hl += np.array([0, 2, 1, 3, 0, 1, 2])[(cv.xx.astype(int) % 7)]
    dome = cv.ellipse(CX - w - vs, top, CX + w + vs, 35 + vs) & (cv.yy < 23)
    panels = cv.rect(CX - w - vs, 18, CX - w + inset, side) | cv.rect(CX + w - inset, 18, CX + w + vs, side)
    if H["edge"] == "flick":
        panels |= cv.poly([(CX - w - vs, side - 4), (CX - w - vs - 3, side), (CX - w - vs + 2, side)])
        panels |= cv.poly([(CX + w + vs, side - 4), (CX + w + vs + 3, side), (CX + w + vs - 2, side)])
    if H["edge"] == "round":
        panels &= ~(cv.rect(0, side - 1, CX - w - vs, side) | cv.rect(CX + w + vs, side - 1, S, side))
    if side > 36:   # long hair widens over the shoulders
        panels |= cv.poly([(CX - w - vs, 30), (CX - w + inset, 30), (CX - w + inset + 1, side), (CX - w - vs - 4, side)])
        panels |= cv.poly([(CX + w + vs, 30), (CX + w - inset, 30), (CX + w - inset - 1, side), (CX + w + vs + 4, side)])
    m = (panels if H.get("sides_only") else (dome | panels)) & (cv.yy < hl)
    if H.get("sides_only"):
        m = panels & (cv.yy >= 18)
    sb = p.get("sideburns")
    if sb:
        L = 28 if sb == "short" else 32
        m |= cv.rect(CX - w, 20, CX - w + 1, L) | cv.rect(CX + w - 1, 20, CX + w, L)
        if sb == "long":
            m |= cv.rect(CX - w + 2, L - 3, CX - w + 2, L) | cv.rect(CX + w - 2, L - 3, CX + w - 2, L)
    lev = cv.sphere(CX - 5, top + 5, w + vs + 6, 14 + vt, base=0.24, k=0.6) + cv.vgrad(22, max(side, 30), 0.0, -0.12)
    if H.get("thin"):
        lev = lev - 0.06
    cv.paint(m, hr, lev, outline=0.25, dither=0.9 if H["flow"] in ("tex", "curls", "fine") else 0.6)
    # strands
    flow = H["flow"]
    def strand(pts, add): cv.detail(cv.line(pts) & m, add=add)
    if flow == "back":
        for k, x in enumerate(range(CX - w + 1, CX + w, 3)):
            strand([(x, H["yc"] + 2), (CX + (x - CX) * 0.75, top + 2)], -0.08 if k % 2 else 0.05)
    elif flow == "sweep":
        px_ = CX + H["part"]
        cv.detail(cv.line([(px_, top + 2), (px_, H["yc"])]) & m, add=-0.18)
        for k, x in enumerate(range(px_ + 3, CX + w + 2, 3)):
            strand([(px_ + 1, top + 3), (x, H["yc"] + 4)], -0.07 if k % 2 else 0.05)
        for x in range(CX - w, px_ - 1, 3):
            strand([(px_ - 1, top + 3), (x, H["yc"] + 3)], -0.07)
    elif flow == "wings":
        px_ = CX + (H["part"] or 0)
        cv.detail(cv.line([(px_, top + 2), (px_, H["yc"] - 1)]) & m, add=-0.18)
        for k in range(4):
            strand([(CX - 1, top + 3 + k), (CX - w - vs + 1, H["yc"] + 6 + 3 * k)], -0.08 if k % 2 else 0.05)
            strand([(CX + 1, top + 3 + k), (CX + w + vs - 1, H["yc"] + 6 + 3 * k)], -0.08 if k % 2 else 0.05)
        for yb in range(21, side - 1, 4):
            strand([(CX - w + inset, yb), (CX - w - vs, yb + 3)], -0.08)
            strand([(CX + w - inset, yb), (CX + w + vs, yb + 3)], -0.08)
    elif flow == "down":
        if H["part"] == 0:
            cv.detail(cv.line([(CX, top + 2), (CX, H["yc"] - 1)]) & m, add=-0.18)
        for k, x in enumerate(range(CX - w - vs, CX + w + vs + 1, 2)):
            strand([(x, top + 3), (x + (x - CX) * 0.15, side)], -0.07 if k % 2 else 0.04)
    elif flow == "tex":
        rng = np.random.default_rng(7)
        cv.detail(m, add=(rng.random(cv.xx.shape) - 0.5) * 0.16)
    elif flow == "curls":
        cv.detail(m & ((((cv.xx // 2) + (cv.yy // 2)) % 2) == 0), add=0.08)
        cv.detail(m & ((((cv.xx // 2) + (cv.yy // 2) + 1) % 4) == 0), add=-0.08)
    elif flow == "fine":
        cv.detail(m & (((cv.xx + 2 * cv.yy) % 3) == 0), add=-0.05)
    # sheen (light from the upper left)
    if flow not in ("tex", "fine"):
        ys = top + 3 + 0.06 * (cv.xx - CX + 4) ** 2
        cv.detail(m & (np.abs(cv.yy - ys) < 0.7) & (cv.xx < CX + 3) & (cv.xx > CX - w - vs + 1),
                  add=0.08 if flow == "curls" else (0.2 if flow == "back" else 0.15))
    if p.get("gray_temples"):
        gt = m & (cv.rect(CX - w - vs, 17, CX - w + inset, side) | cv.rect(CX + w - inset, 17, CX + w + vs, side))
        speck = np.random.default_rng(11).random(cv.xx.shape) < 0.4
        cv.detail(gt & speck, ramp="silver", level=0.3)


# ------------------------------------------------------------------ eyewear
def eyewear(cv, p):
    kind = p.get("glasses")
    if not kind: return
    fr = p.get("frame", "gold"); tint = p.get("tint")
    flv = {"gold": 0.62, "silver": 0.6, "ink": 0.3, "wood": 0.3}.get(fr, 0.5)
    eyes = eye_masks(cv, p)
    lenses = []
    for side in (-1, 1):
        gx = CX - 8 if side < 0 else CX + 2
        if kind == "aviator":
            pts = [(gx, 23), (gx + 6, 23), (gx + 6, 26), (gx + 4, 28), (gx + 2, 29), (gx, 28)] if side < 0 else \
                  [(gx, 23), (gx + 6, 23), (gx + 6, 28), (gx + 4, 29), (gx + 2, 28), (gx, 26)]
            lens = cv.poly(pts)
        elif kind == "square":
            lens = cv.rect(gx, 23, gx + 6, 28)
        else:
            lens = cv.ellipse(gx + 1, 23, gx + 6, 28)
        inner = ndimage.binary_erosion(lens)
        lenses.append((gx, lens, inner))
    for gx, lens, inner in lenses:
        if tint:
            cv.paint(inner, tint, cv.vgrad(23, 29, 0.1, 0.42), outline=0.0, dither=0.5)
            for side, ex, wy0, wy1, white, iris, ix in eyes:
                cv.detail(white & inner, add=0.12); cv.detail(iris & inner, add=-0.12)
        else:
            cv.detail(inner, add=0.05)
        ring = lens & ~inner
        if kind == "square":
            ring |= cv.rect(gx, 23, gx + 6, 24)
        cv.paint(ring, fr, flv, outline=0.0)
        cv.px(gx + 1, 25, "#fbf6e8"); cv.px(gx + 2, 24, "#efe3c2")
    bridge = cv.rect(CX - 1, 24, CX + 1, 24)
    if kind == "aviator": bridge |= cv.rect(CX - 1, 23, CX + 1, 23)
    w = geom(p)["w"]
    temples = cv.rect(CX - w, 24, CX - 9, 24) | cv.rect(CX + 9, 24, CX + w, 24)
    cv.paint(bridge | temples, fr, flv, outline=0.0)
