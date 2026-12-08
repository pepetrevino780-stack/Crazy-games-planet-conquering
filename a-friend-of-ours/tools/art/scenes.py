"""scenes.py — story illustrations, 256 x 144 (16:9), shown x3 (768 x 432) or x5 full screen.

Used for the origin intro panels (SPEC §13), key Chapter 1 beats and news cards. PEGI 12: violence is only implied
(an overturned crate and a hat on the sidewalk, police lights, a cracked window), never shown.

    origin_kid       the cab stand on Ash Street at night: the crew by the door, the kid with the errand bag
    origin_heir      the bakery the morning after: police tape, a fallen hat, the heir with his back to us
    origin_exile     the prison gate, 1972: a man in a 1947 suit walks out; Kid Banks waits by the car
    origin_veteran   the funeral in the rain: umbrellas around the casket, the soldier standing apart
    origin_debtor    the kitchen at night: the father with his head in his hands, a shadow behind the door glass
    ceremony         getting made: the burning holy card in your hands, the men around the candle
    sitdown          neutral ground: the long table in the back room of a restaurant
    raid             the raid: police cars, flashlights and rain outside the social club
    war              going to the mattresses: the crew holed up in an apartment, a man at the blinds
    newspaper        the morning paper on the desk (headline area left blank: the game writes the headline)
    strike_force     the federal strike force: the surveillance board, a reel-to-reel, the Fed
    chapter_end      dawn over Port Haven harbor: the car on the pier

Every scene is rendered with pixelkit, then coloured light (neon, police lights, fire, dawn) is added and the
result is snapped back to the game palette with 4 x 4 ordered dithering, so scenes match the rest of the art.
Outputs: out/scenes/<id>.png (256 x 144) + out/scenes/scenes.json (+ newspaper headline rect), contact sheet.
Run:  python3 scenes.py            (or: python3 scenes.py raid war)
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from pixelkit import Canvas, RAMPS, BAYER4, upscale

W, H = 256, 144
FONT = "/usr/share/fonts/truetype/google-fonts/ofl/crimsontext/CrimsonText-SemiBold.ttf"


def hexrgb(h):
    h = h.lstrip("#"); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


PAL = np.array([hexrgb(c) for r in RAMPS.values() for c in r], np.float32)
WGT = np.array([0.30, 0.59, 0.11], np.float32) * 3

# 3x5 font with every letter and digit (the shared one in pixelkit only has what signs needed)
F35 = {
    "A": "010101111101101", "B": "110101110101110", "C": "011100100100011", "D": "110101101101110", "E": "111100110100111",
    "F": "111100110100100", "G": "011100101101011", "H": "101101111101101", "I": "111010010010111", "J": "001001001101010",
    "K": "101110100110101", "L": "100100100100111", "M": "101111111101101", "N": "101111111111101", "O": "010101101101010",
    "P": "110101110100100", "Q": "010101101110011", "R": "110101110101101", "S": "011100010001110", "T": "111010010010010",
    "U": "101101101101111", "V": "101101101101010", "W": "101101111111101", "X": "101101010101101", "Y": "101101010010010",
    "Z": "111001010100111", "0": "111101101101111", "1": "010110010010111", "2": "110001010100111", "3": "110001010001110",
    "4": "101101111001001", "5": "111100110001110", "6": "011100111101111", "7": "111001010010010", "8": "111101111101111",
    "9": "111101111001111", " ": "000000000000000", ".": "000000000000010", ",": "000000000010100", "'": "010010000000000",
    "-": "000000111000000", "$": "011110010011110", "!": "010010010000010", "?": "110001010000010", "&": "010101010101011",
}


def text(cv, s, x, y, scale=1, spacing=1):
    m = np.zeros((cv.h, cv.w), bool)
    cx = x
    for ch in s.upper():
        g = F35.get(ch, F35[" "])
        for i, b in enumerate(g):
            if b == "1":
                gx, gy = i % 3, i // 3
                x0, y0 = cx + gx * scale, y + gy * scale
                m[max(0, y0):max(0, min(cv.h, y0 + scale)), max(0, x0):max(0, min(cv.w, x0 + scale))] = True
        cx += (3 + spacing) * scale
    return m


def text_w(s, scale=1, spacing=1):
    return len(s) * (3 + spacing) * scale - spacing * scale


def ttf_mask(cv, s, cx, y, size, thresh=150):
    """Centred TrueType text rendered at pixel size and thresholded (crisp, no anti-aliasing)."""
    f = ImageFont.truetype(FONT, size)
    l, t, r, b = f.getbbox(s)
    im = Image.new("L", (r - l + 4, b - t + 4), 0)
    ImageDraw.Draw(im).text((2 - l, 2 - t), s, font=f, fill=255)
    a = np.array(im) > thresh
    m = np.zeros((cv.h, cv.w), bool)
    x0 = int(cx - a.shape[1] / 2)
    ys, xs = np.nonzero(a)
    ok = (ys + y >= 0) & (ys + y < cv.h) & (xs + x0 >= 0) & (xs + x0 < cv.w)
    m[ys[ok] + y, xs[ok] + x0] = True
    return m


# ------------------------------------------------------------------ post: coloured light, rain, palette
class Post:
    def __init__(self, img):
        self.a = np.array(img.convert("RGB"), np.float32)
        self.yy, self.xx = np.mgrid[0:H, 0:W].astype(np.float32)

    def glow(self, cx, cy, r, rgb, k=0.4, gamma=1.6, sx=1.0, sy=1.0):
        d = np.sqrt(((self.xx - cx) / sx) ** 2 + ((self.yy - cy) / sy) ** 2)
        f = np.clip(1 - d / r, 0, 1) ** gamma * k
        self.a += f[..., None] * np.array(rgb, np.float32)

    def tint(self, rgb, k):
        self.a = self.a * (1 - k) + np.array(rgb, np.float32) * k * (self.a.mean(axis=2, keepdims=True) / 128)

    def rain(self, n=260, seed=1, length=5, slant=1, rgb=(170, 185, 210), alpha=0.32, ground=None):
        rng = np.random.default_rng(seed)
        for _ in range(n):
            x, y = rng.uniform(-10, W), rng.uniform(-6, H)
            L = length + rng.integers(-1, 2)
            for t in range(L):
                px, py = int(x + t * slant * 0.4), int(y + t)
                if 0 <= px < W and 0 <= py < H:
                    self.a[py, px] = self.a[py, px] * (1 - alpha) + np.array(rgb) * alpha
        if ground:
            for _ in range(n // 3):
                x, y = int(rng.uniform(0, W)), int(rng.uniform(ground, H))
                for dx in (-1, 1):
                    if 0 <= x + dx < W:
                        self.a[y, x + dx] = self.a[y, x + dx] * 0.7 + np.array(rgb) * 0.3

    def palettize(self, spread=20):
        a = np.clip(self.a, 0, 255)
        b = BAYER4[(np.arange(H) % 4)[:, None], (np.arange(W) % 4)[None, :]]
        a2 = (a + (b[..., None] - 0.5) * spread).reshape(-1, 3)
        idx = np.empty(len(a2), np.int32)
        for i in range(0, len(a2), 8192):
            chunk = a2[i:i + 8192]
            d = (((chunk[:, None, :] - PAL[None, :, :]) ** 2) * WGT).sum(-1)
            idx[i:i + 8192] = d.argmin(1)
        return Image.fromarray(PAL[idx].reshape(H, W, 3).astype(np.uint8), "RGB").convert("RGBA")


# ------------------------------------------------------------------ building blocks
def new(amb=0.3):
    cv = Canvas(W, H); cv.ambient = amb
    return cv


def stars(cv, n, y1, seed=1):
    rng = np.random.default_rng(seed)
    for _ in range(n):
        x, y = int(rng.integers(0, W)), int(rng.integers(0, y1))
        cv.paint(cv.rect(x, y, x, y), "cream", float(rng.uniform(0.5, 0.9)), emissive=True, outline=0.0)


def windows(cv, x0, y0, x1, y1, ww=3, wh=4, gx=3, gy=4, lit=0.4, seed=1, lit_ramp="amber", dark=("night", 0.18), frame=None):
    rng = np.random.default_rng(seed)
    for wy in range(y0, y1 - wh + 1, wh + gy):
        for wx in range(x0, x1 - ww + 1, ww + gx):
            m = cv.rect(wx, wy, wx + ww - 1, wy + wh - 1)
            if rng.random() < lit:
                cv.paint(m, lit_ramp, float(rng.uniform(0.55, 0.9)), emissive=True, outline=0.2)
                if rng.random() < 0.4:
                    cv.detail(cv.rect(wx, wy + wh // 2, wx + ww - 1, wy + wh - 1), add=-0.15)       # half-drawn shade
            else:
                cv.paint(m, dark[0], dark[1], outline=0.2)
            if frame:
                cv.paint(cv.rect(wx - 1, wy + wh, wx + ww, wy + wh), frame[0], frame[1], outline=0.0)


def brick(cv, m, ramp="red", lv=0.3, y0=0):
    cv.paint(m, ramp, lv + cv.vgrad(0, H, 0.04, -0.04), outline=0.2, dither=0.5)
    mortar = (((cv.yy - y0) % 3) == 0) | ((((cv.xx + ((cv.yy - y0) // 3) % 2 * 3) % 6) == 0))
    cv.detail(m & mortar, add=-0.06)


def fire_escape(cv, x0, y0, x1, floors, fh=14):
    for k in range(floors):
        y = y0 + k * fh
        cv.paint(cv.rect(x0, y, x1, y + 1), "ink", 0.3, outline=0.0)
        for x in range(x0, x1 + 1, 2):
            cv.paint(cv.rect(x, y - 3, x, y), "ink", 0.25, outline=0.0)
        cv.paint(cv.line([(x0 + 2, y + 1), (x1 - 2, y + fh - 1)]), "ink", 0.3, outline=0.0)


def lamp_post(cv, x, base, top, k=0.8, r=70, head="amber"):
    cv.paint(cv.rect(x, top, x + 1, base), "ink", 0.3, outline=0.2)
    cv.paint(cv.rect(x - 4, top - 2, x + 2, top), "ink", 0.35, outline=0.2)
    cv.paint(cv.rect(x - 4, top + 1, x - 2, top + 2), head, 0.95, emissive=True, outline=0.0)
    cv.light(x - 3, top + 4, r, k, gamma=1.4)


def reflect(cv, x0, x1, y0, y1, ramp, lv, seed=3):
    """Wet-street reflection: broken vertical streaks under a light."""
    rng = np.random.default_rng(seed)
    for x in range(x0, x1 + 1):
        if rng.random() < 0.38:
            ln = int(rng.integers(2, max(3, (y1 - y0) * 2 // 3)))
            ys = int(rng.integers(y0, y0 + 3))
            m = cv.rect(x, ys, x, min(y1, ys + ln))
            cv.paint(m & (((cv.yy.astype(int) + x) % 3) != 0), ramp, lv * float(rng.uniform(0.6, 1.0)), emissive=True, outline=0.0, dither=0.9)


def man(cv, x, base, h=48, coat="gray", lv=0.3, skin="skinA", hat="fedora", hat_ramp="ink", hair="hair", hair_lv=0.25,
        long_coat=True, hands="side", sil=False, rim=0, shirt="cream", tie=None, bag=None, back=False, width=1.0,
        legs=None, face_dir=0, arms_crossed=False, cap=None, glasses=False, afro=False):
    """A standing man in 1970s clothes; h = feet to top of head. rim = -1/1 adds a rim light on that side."""
    hh = h / 7.3; hw = hh * 0.78; top = base - h
    sw = hh * 1.12 * width
    sh_y = top + hh * 1.25; hip = top + h * 0.52; hem = top + h * (0.78 if long_coat else 0.58)
    if sil:
        coat, lv, skin_lv = "ink", 0.18, 0.12
    legs = legs or ("ink" if coat in ("ink", "night", "gray") else "night")
    # legs + shoes
    for s in (-1, 1):
        lg = cv.rect(x + (0 if s > 0 else -sw * 0.58), hip, x + (sw * 0.58 if s > 0 else 0), base - 1)
        cv.paint(lg, legs if not sil else "ink", (0.22 if not sil else 0.12) + (0.04 if s < 0 else 0), outline=0.25)
        cv.paint(cv.ellipse(x + s * sw * 0.34 - 2.5, base - 2, x + s * sw * 0.34 + 2.5, base), "ink", 0.2, outline=0.2)
    cv.detail(cv.rect(x - 0.3, hip + 2, x + 0.3, base - 2), add=-0.1)
    body = cv.poly([(x - sw, sh_y + 1), (x - sw * 0.8, sh_y - 1), (x + sw * 0.8, sh_y - 1), (x + sw, sh_y + 1),
                    (x + sw * 1.04, hem), (x - sw * 1.04, hem)])
    shade = cv.hgrad(x - sw, x + sw, 0.06, -0.06) * (-1 if rim > 0 else 1)
    cv.paint(body, coat, lv + shade + cv.vgrad(sh_y, hem, 0.04, -0.04), outline=0.28)
    if not back and not sil:
        v = cv.poly([(x - hw * 0.45, sh_y - 1), (x + hw * 0.45, sh_y - 1), (x, sh_y + hh * 1.4)])
        cv.paint(v, shirt, 0.72, outline=0.15)
        if tie:
            cv.paint(cv.poly([(x - 0.6, sh_y), (x + 0.6, sh_y), (x + 1, sh_y + hh * 1.3), (x - 1, sh_y + hh * 1.3)]), tie, 0.45, outline=0.0)
        for s in (-1, 1):
            lap = cv.poly([(x + s * hw * 0.45, sh_y - 1), (x + s * hw * 0.9, sh_y), (x + s * 1, sh_y + hh * 1.6)])
            cv.detail(lap & body, add=-0.07)
    # arms
    for s in (-1, 1):
        if arms_crossed:
            arm = cv.poly([(x + s * sw, sh_y + 1), (x + s * sw * 1.1, sh_y + hh * 1.6), (x - s * sw * 0.5, sh_y + hh * 2.3),
                           (x - s * sw * 0.5, sh_y + hh * 1.7), (x + s * sw * 0.6, sh_y + hh * 1.3)])
        else:
            hx = x + s * sw * 1.02
            arm = cv.poly([(x + s * sw * 0.98, sh_y), (x + s * sw * 1.12, sh_y + 2), (hx + s * 0.6, hip + hh * 0.5),
                           (hx - s * hh * 0.5, hip + hh * 0.5), (x + s * sw * 0.72, sh_y + 3)])
        cv.paint(arm, coat, lv - 0.03 * s * (1 if rim <= 0 else -1), outline=0.25)
        if hands == "side" and not arms_crossed:
            hx = x + s * sw * 1.02
            cv.paint(cv.ellipse(hx - hh * 0.3, hip + hh * 0.4, hx + hh * 0.3, hip + hh * 0.95), skin if not sil else "ink",
                     0.4 if not sil else 0.12, outline=0.2)
    if bag:
        bx = x + sw * 1.1
        if bag == "suitcase":
            cv.paint(cv.rect(bx - 2, hip + hh * 0.7, bx + hh * 1.6, hip + hh * 1.9), "wood", 0.45, outline=0.3)
            cv.paint(cv.rect(bx + hh * 0.4, hip + hh * 0.45, bx + hh * 0.9, hip + hh * 0.7), "ink", 0.3, outline=0.1)
        else:   # paper bag
            cv.paint(cv.rect(bx - 2, hip - hh * 0.2, bx + hh * 0.9, hip + hh * 1.0), "wood", 0.6, outline=0.3)
            cv.detail(cv.rect(bx - 2, hip - hh * 0.2, bx + hh * 0.9, hip - hh * 0.05), add=0.1)
    # neck + head
    cv.paint(cv.rect(x - hw * 0.3, top + hh * 0.9, x + hw * 0.3, sh_y), skin if not sil else "ink", 0.3 if not sil else 0.12, outline=0.15)
    head = cv.ellipse(x - hw / 2, top, x + hw / 2, top + hh)
    if back:
        cv.paint(head, skin if not sil else "ink", 0.3 if not sil else 0.12, outline=0.28)
        cv.paint(cv.ellipse(x - hw / 2, top - 0.5, x + hw / 2, top + hh * 0.85), hair if not sil else "ink", hair_lv, outline=0.28)
    else:
        lvh = cv.sphere(x - hw * 0.3 * (1 if rim <= 0 else -1), top + hh * 0.35, hw * 0.7, hh * 0.7, base=0.3, k=0.4)
        cv.paint(head, skin if not sil else "ink", lvh if not sil else 0.12, outline=0.28)
        if not sil:
            cv.paint(cv.ellipse(x - hw / 2, top - 0.5, x + hw / 2, top + hh * 0.45) & cv.rect(0, 0, W, top + hh * 0.32),
                     hair, hair_lv, outline=0.2)
            if hh >= 6:
                ey = int(top + hh * 0.5)
                for ex in (x - hw * 0.22 + face_dir, x + hw * 0.18 + face_dir):
                    cv.paint(cv.rect(int(ex), ey, int(ex), ey), "ink", 0.2, outline=0.0)
                if glasses:
                    cv.paint(cv.rect(int(x - hw * 0.4 + face_dir), ey, int(x + hw * 0.35 + face_dir), ey), "ink", 0.15, outline=0.0)
            cv.detail(cv.rect(x + hw * 0.1, top + hh * 0.35, x + hw / 2, top + hh) & head, add=-0.06)
    if afro:
        cv.paint(cv.ellipse(x - hw * 0.75, top - hh * 0.45, x + hw * 0.75, top + hh * 0.55) & ~cv.rect(0, top + hh * 0.38, W, H),
                 "hair" if not sil else "ink", 0.18, outline=0.25, dither=0.9)
    if hat == "fedora":
        crown = cv.poly([(x - hw * 0.55, top + hh * 0.22), (x - hw * 0.5, top - hh * 0.32), (x + hw * 0.5, top - hh * 0.32), (x + hw * 0.55, top + hh * 0.22)])
        cv.paint(crown, hat_ramp, 0.3 if not sil else 0.14, outline=0.25)
        cv.detail(cv.rect(x - hw * 0.55, top + hh * 0.05, x + hw * 0.55, top + hh * 0.2) & crown, add=-0.1)
        brim = cv.ellipse(x - hw * 0.95, top + hh * 0.1, x + hw * 0.95, top + hh * 0.36)
        cv.paint(brim, hat_ramp, 0.26 if not sil else 0.12, outline=0.25)
        if not sil and not back:
            cv.detail(cv.rect(x - hw / 2, top + hh * 0.36, x + hw / 2, top + hh * 0.55) & head, add=-0.1)
    elif hat == "cap":
        cv.paint(cv.ellipse(x - hw * 0.6, top - hh * 0.25, x + hw * 0.6, top + hh * 0.35) & cv.rect(0, 0, W, top + hh * 0.3),
                 cap or "night", 0.3, outline=0.25)
        cv.paint(cv.rect(x - hw * 0.65, top + hh * 0.22, x + hw * 0.65, top + hh * 0.32), "ink", 0.25, outline=0.2)
        cv.paint(cv.rect(x - 0.5, top + hh * 0.0, x + 0.5, top + hh * 0.12), "gold", 0.8, outline=0.0)
    elif hat == "garrison":
        cv.paint(cv.poly([(x - hw * 0.55, top + hh * 0.18), (x - hw * 0.45, top - hh * 0.12), (x + hw * 0.5, top - hh * 0.05),
                          (x + hw * 0.55, top + hh * 0.18)]), "felt", 0.32, outline=0.25)
    if rim:
        edge = body | head
        sh = cv.rect(x + (sw * 0.5 if rim > 0 else -sw * 1.1), top - 3, x + (sw * 1.1 if rim > 0 else -sw * 0.5), hem)
        cv.detail(edge & sh & ~np.roll(edge, -rim, axis=1), add=0.2)


def woman(cv, x, base, h=44, dress="red", lv=0.4, skin="skinA", hair="hair", hair_lv=0.25, coat=None, sil=False,
          umbrella=None, back=False):
    hh = h / 7.0; hw = hh * 0.74; top = base - h
    sw = hh * 0.92; sh_y = top + hh * 1.2; waist = top + h * 0.42; knee = top + h * 0.72
    c = coat or dress
    if sil:
        c, lv = "ink", 0.18
    for s in (-1, 1):
        cv.paint(cv.rect(x + s * 1.5 - 1, knee, x + s * 1.5, base - 1), skin if not sil else "ink", 0.3 if not sil else 0.12, outline=0.2)
        cv.paint(cv.rect(x + s * 1.5 - 1, base - 1, x + s * 1.5 + 1, base), "ink", 0.2, outline=0.0)
    bodym = cv.poly([(x - sw, sh_y + 1), (x - sw * 0.8, sh_y - 1), (x + sw * 0.8, sh_y - 1), (x + sw, sh_y + 1), (x + sw * 0.7, waist),
                     (x + sw * 1.2, knee), (x - sw * 1.2, knee), (x - sw * 0.7, waist)])
    cv.paint(bodym, c, lv + cv.hgrad(x - sw, x + sw, 0.05, -0.05), outline=0.28)
    for s in (-1, 1):
        arm = cv.poly([(x + s * sw * 0.95, sh_y), (x + s * sw * 1.1, sh_y + 2), (x + s * sw * 1.05, waist + hh * 0.6), (x + s * sw * 0.7, waist + hh * 0.6), (x + s * sw * 0.7, sh_y + 3)])
        cv.paint(arm, c, lv - 0.03, outline=0.25)
    head = cv.ellipse(x - hw / 2, top, x + hw / 2, top + hh)
    cv.paint(cv.rect(x - hw * 0.25, top + hh * 0.9, x + hw * 0.25, sh_y), skin if not sil else "ink", 0.3 if not sil else 0.12, outline=0.1)
    cv.paint(head, skin if not sil else "ink", cv.sphere(x - 1, top + hh * 0.35, hw * 0.7, hh * 0.7, base=0.3, k=0.4) if not sil else 0.12, outline=0.28)
    hairm = cv.ellipse(x - hw * 0.62, top - hh * 0.12, x + hw * 0.62, top + hh * 0.9) & ~(cv.ellipse(x - hw * 0.4, top + hh * 0.3, x + hw * 0.4, top + hh * 1.1) if not back else np.zeros_like(head))
    cv.paint(hairm, hair if not sil else "ink", hair_lv if not sil else 0.12, outline=0.25)
    if umbrella:
        ux = x + 1
        cv.paint(cv.rect(ux, top - hh * 0.6, ux, top + hh * 2.2), "ink", 0.3, outline=0.0)
        cv.paint(cv.pieslice(ux - hh * 2.2, top - hh * 1.5, ux + hh * 2.2, top + hh * 0.6, 180, 360), umbrella, 0.22, outline=0.3)


def car_side(cv, x0, base, L=64, ramp="ink", lv=0.35, facing=1, kind="sedan", lights=True, light_k=0.7):
    """1970s full-size sedan in profile. base = ground line under the tires. facing 1 = nose to the right."""
    Hc = L * 0.3; wr = L * 0.08
    belt = base - Hc * 0.62; roof = base - Hc * 1.02; bot = base - wr * 0.7
    X = (lambda t: x0 + t * L) if facing > 0 else (lambda t: x0 + L - t * L)
    body = cv.poly([(X(0.0), bot), (X(0.0), belt + 2), (X(0.03), belt), (X(0.97), belt + 1), (X(1.0), belt + 3), (X(1.0), bot)])
    green = cv.poly([(X(0.3), belt), (X(0.38), roof), (X(0.7), roof), (X(0.78), belt)])
    if kind == "police":
        cv.paint(body, "ink", lv + cv.vgrad(belt, bot, 0.06, -0.05), outline=0.3)
        doors = cv.poly([(X(0.33), belt), (X(0.76), belt), (X(0.76), bot), (X(0.33), bot)])
        cv.paint(doors & body, "cream", 0.72 + cv.vgrad(belt, bot, 0.04, -0.08), outline=0.2)
        cv.paint(green, "ink", lv, outline=0.3)
    else:
        cv.paint(body | green, ramp, lv + cv.vgrad(roof, bot, 0.06, -0.06), outline=0.3)
    win = cv.poly([(X(0.33), belt), (X(0.4), roof + 1.5), (X(0.68), roof + 1.5), (X(0.75), belt)])
    cv.paint(win, "night", cv.vgrad(roof, belt, 0.32, 0.18), outline=0.15)
    cv.detail(cv.poly([(X(0.42), roof + 2), (X(0.47), roof + 2), (X(0.41), belt - 1), (X(0.36), belt - 1)]) & win, add=0.12)
    cv.paint(cv.rect(min(X(0.535), X(0.555)), roof + 1, max(X(0.535), X(0.555)), belt), ramp if kind != "police" else "ink", lv, outline=0.1)
    cv.paint(cv.rect(min(X(0.0), X(1.0)), belt + 3, max(X(0.0), X(1.0)), belt + 3), "silver", 0.6, outline=0.0)     # trim
    for t in (0.0, 1.0):
        bx = X(t)
        cv.paint(cv.rect(bx - 1.5, bot - 3, bx + 1.5, bot - 1), "silver", 0.7, outline=0.2)                       # bumpers
    for t in (0.19, 0.81):
        cx_ = X(t)
        cv.paint(cv.ellipse(cx_ - wr - 1, base - 2 * wr - 1, cx_ + wr + 1, base - wr + 2), "ink", 0.08, outline=0.0)  # well
        cv.paint(cv.ellipse(cx_ - wr, base - 2 * wr, cx_ + wr, base), "ink", 0.22, outline=0.3)
        cv.paint(cv.ellipse(cx_ - wr * 0.5, base - wr * 1.5, cx_ + wr * 0.5, base - wr * 0.5), "silver", 0.55, outline=0.15)
    if kind == "taxi":
        cv.paint(cv.rect(X(0.5) - 3, roof - 3, X(0.5) + 3, roof - 1), "cream", 0.9, emissive=True, outline=0.2)
        for t in np.arange(0.34, 0.75, 0.04):
            cv.paint(cv.rect(X(t), belt + 5, X(t) + 1, belt + 6), "ink", 0.2, outline=0.0)
    if kind == "police":
        cv.paint(cv.rect(X(0.5) - 5, roof - 3, X(0.5) - 1, roof - 1), "pink", 0.8, emissive=True, outline=0.2)
        cv.paint(cv.rect(X(0.5), roof - 3, X(0.5) + 4, roof - 1), "night", 0.85, emissive=True, outline=0.2)
    if lights:
        fx, rx = X(1.0), X(0.0)
        cv.paint(cv.rect(min(fx, fx - facing * 2), belt + 1, max(fx, fx - facing * 2), belt + 3), "cream", 0.95, emissive=True, outline=0.0)
        cv.paint(cv.rect(min(rx, rx + facing * 2), belt + 1, max(rx, rx + facing * 2), belt + 3), "pink", 0.7, emissive=True, outline=0.0)
        if light_k:
            cv.light(fx + facing * 10, belt + 4, L * 0.6, light_k, gamma=1.6)
    return dict(roof=roof, belt=belt, bar=(X(0.5), roof - 2))


def silhouette_skyline(cv, base, x0=0, x1=W, hmin=8, hmax=40, ramp="ink", lv=0.2, lit=0.15, seed=4, emis=True):
    rng = np.random.default_rng(seed)
    x = x0
    while x < x1:
        bw = int(rng.integers(8, 22)); bh = int(rng.integers(hmin, hmax))
        m = cv.rect(x, base - bh, x + bw - 1, base)
        if rng.random() < 0.3 and bw > 12:
            m |= cv.rect(x + 3, base - bh - int(rng.integers(3, 8)), x + bw - 4, base)
        if rng.random() < 0.2:
            m |= cv.rect(x + bw // 2, base - bh - 8, x + bw // 2, base)
        cv.paint(m, ramp, lv + float(rng.uniform(-0.04, 0.04)), emissive=emis, outline=0.0)
        for wy in range(base - bh + 2, base - 1, 3):
            for wx in range(x + 2, x + bw - 2, 3):
                if 0 <= wx < W and 0 <= wy < H and rng.random() < lit and m[wy, wx]:
                    cv.paint(cv.rect(wx, wy, wx, wy), "amber", float(rng.uniform(0.5, 0.85)), emissive=True, outline=0.0)
        x += bw


# ================================================================== scenes
def origin_kid():
    cv = new(0.24)
    cv.paint(cv.rect(0, 0, W - 1, 70), "night", cv.vgrad(0, 70, 0.1, 0.3), emissive=True, outline=0.0, dither=0.8)
    stars(cv, 40, 30, 2)
    rng = np.random.default_rng(5)
    x = -4
    while x < W:                                                                                             # tenements
        bw = int(rng.integers(30, 46)); top = int(rng.integers(8, 26))
        m = cv.rect(x, top, x + bw - 1, 104)
        ramp, lv = [("red", 0.26), ("wood", 0.28), ("red", 0.22), ("wood", 0.22)][int(rng.integers(0, 4))]
        brick(cv, m, ramp, lv)
        cv.paint(cv.rect(x, top, x + bw - 1, top + 2), ramp, lv + 0.12, outline=0.2)                          # cornice
        windows(cv, x + 4, top + 7, x + bw - 4, 64, ww=4, wh=6, gx=5, gy=6, lit=0.38, seed=int(x + 50), frame=("cream", 0.35))
        if rng.random() < 0.5:
            fire_escape(cv, x + 6, top + 15, x + bw - 8, 3, 13)
        x += bw
    # the cab stand storefront
    sx0, sx1, sy0 = 46, 178, 54
    cv.paint(cv.rect(sx0, sy0, sx1, 106), "wood", cv.vgrad(sy0, 106, 0.3, 0.2), outline=0.3)
    cv.paint(cv.rect(sx0 - 2, sy0 - 3, sx1 + 2, sy0), "wood", 0.42, outline=0.25)
    win = cv.rect(58, 72, 118, 98)
    cv.paint(win, "amber", cv.vgrad(72, 98, 0.62, 0.42), emissive=True, outline=0.3, dither=0.7)
    cv.paint(cv.rect(86, 72, 88, 76) | cv.ellipse(80, 76, 94, 80), "ink", 0.2, emissive=True, outline=0.0)        # hanging lamp
    for (px_, hy, hw_) in ((72, 82, 5), (100, 81, 5), (110, 84, 4)):                                         # men inside
        cv.paint(cv.ellipse(px_ - 2, hy, px_ + 2, hy + 5) | cv.poly([(px_ - hw_, 98), (px_ - hw_ + 1, hy + 7), (px_ + hw_ - 1, hy + 7), (px_ + hw_, 98)]) & win, "ink", 0.22, emissive=True, outline=0.0)
    cv.paint(cv.rect(60, 92, 116, 98) & win, "ink", 0.16, emissive=True, outline=0.0)                       # card table edge
    cv.paint(cv.rect(58, 72, 118, 73) | cv.rect(87, 72, 88, 98), "wood", 0.4, outline=0.2)                   # mullions
    door = cv.rect(128, 74, 144, 105)
    cv.paint(door, "cream", cv.vgrad(74, 105, 0.66, 0.5), emissive=True, outline=0.3, dither=0.7)
    cv.paint(cv.rect(144, 74, 147, 105), "wood", 0.34, outline=0.25)
    sign = cv.rect(62, 58, 114, 68)
    cv.paint(sign, "ink", 0.22, outline=0.3)
    cv.paint(text(cv, "CABS", 64, 59, 2), "amber", 0.95, emissive=True, outline=0.0)
    cv.paint(text(cv, "24HR", 98, 61, 1), "cream", 0.85, emissive=True, outline=0.0)
    # sidewalk + street
    cv.paint(cv.rect(0, 106, W - 1, 112), "gray", cv.vgrad(106, 112, 0.36, 0.3), outline=0.0)
    cv.paint(cv.rect(0, 112, W - 1, 113), "gray", 0.5, outline=0.0)
    cv.paint(cv.rect(0, 114, W - 1, H - 1), "night", cv.vgrad(114, H, 0.14, 0.2), outline=0.0, dither=0.6)
    reflect(cv, 58, 118, 116, 143, "amber", 0.6, 3); reflect(cv, 128, 144, 116, 140, "cream", 0.5, 4)
    reflect(cv, 220, 226, 116, 143, "amber", 0.6, 5)
    lamp_post(cv, 226, 110, 40, k=0.75, r=70)
    cv.paint(cv.rect(186, 70, 186, 110), "ink", 0.3, outline=0.1)                                            # street sign
    cv.paint(cv.rect(180, 66, 200, 71), "felt", 0.5, outline=0.2)
    cv.paint(text(cv, "ASH", 182, 67, 1) & cv.rect(0, 67, W, 70), "cream", 0.85, outline=0.0)
    # the crew by the door
    man(cv, 154, 110, 44, coat="gray", lv=0.32, hat="fedora", hat_ramp="ink", rim=-1, tie="red")
    man(cv, 167, 110, 42, coat="wood", lv=0.3, hat=None, hair="hair", long_coat=False, arms_crossed=True, rim=-1, shirt="amber")
    man(cv, 120, 110, 43, coat="night", lv=0.3, hat="fedora", hat_ramp="gray", rim=1, long_coat=True)
    # the cabs
    car_side(cv, 172, 134, 70, "gold", 0.55, facing=-1, kind="taxi", light_k=0.5)
    car_side(cv, -30, 138, 70, "gold", 0.5, facing=1, kind="taxi", light_k=0.3)
    # the kid with the errand bag
    man(cv, 46, 111, 40, coat="night", lv=0.46, hat=None, hair="hair", hair_lv=0.2, long_coat=False, bag="paper", rim=1, legs="night", width=0.9)
    cv.light(88, 86, 80, 0.75, gamma=1.3)
    cv.light(136, 92, 50, 0.7, gamma=1.3)
    cv.light(88, 62, 40, 0.35)
    p = Post(cv.render(transparent_bg=False))
    p.glow(88, 63, 44, (255, 150, 50), 0.28); p.glow(88, 86, 70, (255, 170, 80), 0.22)
    p.glow(136, 90, 40, (255, 220, 160), 0.2); p.glow(223, 44, 46, (255, 180, 90), 0.3)
    return p.palettize()


def origin_heir():
    cv = new(0.42)
    cv.paint(cv.rect(0, 0, W - 1, 46), "night", cv.vgrad(0, 46, 0.42, 0.62), emissive=True, outline=0.0, dither=0.8)
    cv.paint(cv.rect(0, 30, W - 1, 46), "pink", cv.vgrad(30, 46, 0.1, 0.32), emissive=True, outline=0.0, dither=0.9)
    # left: barber shop; centre: the bakery building; right: tenement with stoop
    brick(cv, cv.rect(0, 20, 64, 108), "wood", 0.3)
    windows(cv, 6, 28, 60, 64, ww=5, wh=7, gx=6, gy=6, lit=0.15, seed=8, frame=("cream", 0.4))
    cv.paint(cv.rect(8, 76, 56, 104), "night", 0.28, outline=0.3)
    for k in range(6):
        cv.paint(cv.rect(60, 74 + k * 4, 62, 75 + k * 4), "red" if k % 2 else "cream", 0.7, outline=0.0)       # barber pole
    brick(cv, cv.rect(66, 8, 190, 108), "red", 0.32)
    cv.paint(cv.rect(66, 8, 190, 11), "red", 0.45, outline=0.2)
    windows(cv, 74, 18, 186, 62, ww=7, wh=10, gx=9, gy=6, lit=0.2, seed=9, frame=("cream", 0.45))
    awn = cv.poly([(72, 68), (186, 68), (190, 80), (68, 80)])
    cv.paint(awn, "felt", 0.42, outline=0.3)
    cv.detail(awn & ((((cv.xx - 68).astype(int) // 6) % 2) == 0), ramp="cream", level=0.7)
    cv.paint(cv.rect(68, 80, 190, 81), "felt", 0.25, outline=0.0)
    shop = cv.rect(78, 84, 140, 106)
    cv.paint(shop, "night", cv.vgrad(84, 106, 0.4, 0.26), outline=0.3)
    for sy in (96, 104):
        cv.paint(cv.rect(80, sy, 138, sy), "wood", 0.45, outline=0.0)
        for bx in range(82, 136, 6):
            cv.paint(cv.ellipse(bx, sy - 4, bx + 4, sy), "amber", 0.55, outline=0.2)
    cv.paint(text(cv, "BAKERY", 85, 86, 1), "gold", 0.85, outline=0.0)
    for a in np.linspace(0, 2 * np.pi, 9, endpoint=False):                                                   # cracked glass
        cv.paint(cv.line([(130, 89), (130 + np.cos(a) * (5 + 3 * (int(a * 10) % 2)), 89 + np.sin(a) * 4)]) & shop, "cream", 0.75, outline=0.0)
    door = cv.rect(148, 84, 166, 108)
    cv.paint(door, "wood", 0.3, outline=0.3)
    cv.paint(cv.rect(151, 87, 163, 98), "night", 0.38, outline=0.2)
    cv.paint(cv.rect(152, 90, 162, 94), "cream", 0.85, outline=0.2)
    cv.paint(text(cv, "CLOSED", 152, 91, 1) & cv.rect(0, 91, W, 93), "red", 0.4, outline=0.0)
    brick(cv, cv.rect(192, 14, W - 1, 108), "wood", 0.26)
    windows(cv, 198, 22, 252, 70, ww=6, wh=9, gx=7, gy=7, lit=0.25, seed=10, frame=("cream", 0.4))
    for k in range(4):
        cv.paint(cv.rect(204 - k * 2, 92 + k * 4, 240 + k * 2, 95 + k * 4), "gray", 0.4 - k * 0.03, outline=0.2)  # stoop
    # sidewalk + street
    cv.paint(cv.rect(0, 108, W - 1, 116), "gray", cv.vgrad(108, 116, 0.42, 0.36), outline=0.0)
    cv.paint(cv.rect(0, 116, W - 1, 117), "gray", 0.55, outline=0.0)
    cv.paint(cv.rect(0, 118, W - 1, H - 1), "night", cv.vgrad(118, H, 0.22, 0.3), outline=0.0, dither=0.6)
    lamp_post(cv, 68, 114, 52, k=0.0, r=1)
    tape = cv.line([(69, 86), (110, 94), (150, 95), (196, 90)], width=1)
    cv.paint(tape, "gold", 0.82, outline=0.0)
    cv.paint(tape & ((cv.xx.astype(int) % 4) == 0), "ink", 0.2, outline=0.0)
    cv.paint(cv.rect(196, 86, 197, 114), "silver", 0.45, outline=0.2)
    cv.paint(cv.rect(194, 82, 199, 88), "silver", 0.55, outline=0.25)                                       # parking meter
    # what happened: an overturned bread crate and a fallen hat
    cv.paint(cv.poly([(128, 112), (142, 110), (146, 116), (132, 118)]), "wood", 0.45, outline=0.3)
    for (lx, ly) in ((122, 115), (148, 117), (118, 118), (152, 113)):
        cv.paint(cv.ellipse(lx, ly - 2, lx + 5, ly + 1), "amber", 0.5, outline=0.25)
    cv.paint(cv.ellipse(102, 112, 114, 116) | cv.ellipse(104, 109, 112, 114), "ink", 0.3, outline=0.3)         # hat
    cv.paint(cv.rect(104, 112, 112, 112), "wood", 0.3, outline=0.0)
    # police
    car_side(cv, 4, 136, 76, facing=1, kind="police", lv=0.3, light_k=0.4)
    man(cv, 168, 114, 40, coat="night", lv=0.28, hat="cap", tie=None, long_coat=False, rim=-1)
    man(cv, 180, 114, 41, coat="night", lv=0.3, hat="cap", long_coat=False, arms_crossed=True, rim=-1)
    for (nx, nb, nh) in ((204, 100, 36), (214, 100, 35)):                                                    # neighbours on the stoop
        man(cv, nx, nb, nh, coat="gray", lv=0.34, hat=None, hair="hair", long_coat=True)
    woman(cv, 196, 104, 32, dress="cream", coat="wood", lv=0.36, hair="silver", hair_lv=0.5)
    # the heir, back to us
    man(cv, 232, H + 16, 74, coat="ink", lv=0.26, hat=None, hair="hair", hair_lv=0.18, back=True, long_coat=True, rim=-1, hands=None)
    cv.light(110, 95, 60, 0.25)
    p = Post(cv.render(transparent_bg=False))
    p.glow(38, 110, 80, (230, 60, 110), 0.5); p.glow(46, 110, 70, (90, 130, 230), 0.45)
    p.glow(42, 128, 60, (160, 90, 200), 0.18, sy=0.4)
    p.glow(128, 40, 160, (255, 170, 150), 0.12, sy=0.5)
    return p.palettize()


def origin_exile():
    cv = new(0.55)
    cv.paint(cv.rect(0, 0, W - 1, 60), "night", cv.vgrad(0, 40, 0.7, 0.86), emissive=True, outline=0.0, dither=0.6)
    cv.paint(cv.rect(0, 30, W - 1, 60), "cream", cv.vgrad(30, 48, 0.5, 0.7), emissive=True, outline=0.0, dither=0.6)
    # the wall, the wire, the tower
    wall = cv.rect(0, 40, W - 1, 104)
    cv.paint(wall, "gray", cv.vgrad(40, 104, 0.55, 0.45), outline=0.2, dither=0.5)
    cv.detail(wall & (((cv.yy.astype(int) - 40) % 8) == 0), add=-0.07)
    cv.detail(wall & ((((cv.xx + ((cv.yy - 40) // 8) % 2 * 8).astype(int)) % 16) == 0), add=-0.06)
    for x in range(0, W, 5):
        cv.paint(cv.ellipse(x, 33, x + 6, 40) & ~cv.ellipse(x + 1, 34, x + 5, 39), "ink", 0.35, outline=0.0)
    cv.paint(cv.rect(0, 39, W - 1, 40), "gray", 0.35, outline=0.0)
    tw = cv.rect(16, 18, 40, 104)
    cv.paint(tw, "gray", cv.hgrad(16, 40, 0.6, 0.42), outline=0.3)
    cv.paint(cv.rect(10, 4, 46, 20), "gray", 0.5, outline=0.3)
    cv.paint(cv.rect(14, 8, 42, 15), "night", 0.35, outline=0.2)
    cv.paint(cv.poly([(8, 4), (28, -6), (48, 4)]), "gray", 0.38, outline=0.3)
    cv.paint(cv.rect(8, 20, 48, 21), "ink", 0.3, outline=0.0)
    gate = cv.rect(92, 52, 146, 104)
    cv.paint(gate, "gray", 0.3, outline=0.3)
    cv.paint(cv.rect(96, 56, 118, 104), "cream", cv.vgrad(56, 104, 0.8, 0.6), emissive=True, outline=0.2)       # open half
    cv.paint(cv.poly([(118, 56), (128, 52), (128, 104), (118, 104)]), "gray", 0.42, outline=0.25)               # door swung in
    cv.paint(cv.rect(120, 56, 142, 104), "gray", 0.34, outline=0.25)
    for ry in range(60, 104, 8):
        for rx in (124, 130, 136):
            cv.paint(cv.rect(rx, ry, rx, ry), "gray", 0.55, outline=0.0)
    cv.paint(cv.rect(88, 48, 150, 52), "gray", 0.6, outline=0.3)
    # road toward the viewer
    road = cv.poly([(92, 104), (146, 104), (236, H), (0, H)])
    cv.paint(cv.rect(0, 104, W - 1, H - 1), "felt", cv.vgrad(104, H, 0.3, 0.38), outline=0.0, dither=0.8)
    cv.paint(road, "gray", cv.vgrad(104, H, 0.38, 0.46), outline=0.0, dither=0.5)
    for k in range(5):
        y = 108 + k * 8
        cx_ = 119 - (y - 104) * 0.35
        cv.paint(cv.rect(cx_, y, cx_ + 1 + k * 0.4, y + 3 + k), "cream", 0.7, outline=0.0)
    rng = np.random.default_rng(3)
    for _ in range(70):
        gx, gy = int(rng.integers(0, W)), int(rng.integers(104, H))
        if not road[gy, gx]:
            cv.paint(cv.rect(gx, gy - 2, gx, gy), "felt", float(rng.uniform(0.3, 0.55)), outline=0.0)
    # long morning shadows (sun from the right)
    cv.detail(cv.poly([(122, 118), (126, 118), (70, 124), (66, 122)]) & road, add=-0.12)
    cv.detail(cv.poly([(176, 134), (248, 134), (196, 144), (120, 144)]), add=-0.12)
    # the car and Kid Banks
    car_side(cv, 172, 136, 78, "felt", 0.38, facing=-1, lights=False)
    man(cv, 160, 134, 44, coat="ink", lv=0.32, skin="skinC", hat=None, hair="hair", afro=True, long_coat=False,
        arms_crossed=True, rim=1, shirt="amber", glasses=True)
    # the exile walking out: 1947 double-breasted suit, fedora, small suitcase
    man(cv, 120, 120, 50, coat="wood", lv=0.36, hat="fedora", hat_ramp="wood", long_coat=False, tie="red", bag="suitcase",
        rim=1, width=1.1, legs="wood")
    cv.light(320, 30, 300, 0.5, gamma=1.0)
    p = Post(cv.render(transparent_bg=False))
    p.glow(300, 50, 200, (255, 200, 140), 0.07)
    p.glow(108, 80, 30, (255, 245, 220), 0.2)
    return p.palettize()


def origin_veteran():
    cv = new(0.58)
    cv.paint(cv.rect(0, 0, W - 1, 62), "gray", cv.vgrad(0, 62, 0.42, 0.56), emissive=True, outline=0.0, dither=0.8)
    silhouette_skyline(cv, 62, hmin=6, hmax=22, ramp="gray", lv=0.36, lit=0.05, seed=12)
    cv.paint(cv.rect(0, 62, W - 1, H - 1), "felt", cv.vgrad(62, H, 0.22, 0.32), outline=0.0, dither=0.7)
    cv.paint(cv.poly([(150, 62), (176, 62), (256, 78), (256, 86)]), "gray", 0.36, outline=0.0)               # cemetery road
    car_side(cv, 196, 76, 46, "ink", 0.3, facing=-1, lights=False)                                         # hearse
    cv.paint(cv.rect(203, 61, 222, 65), "ink", 0.28, outline=0.2)
    rng = np.random.default_rng(14)
    for row, (y, s) in enumerate(((68, 3), (76, 4), (88, 5), (104, 7), (124, 9))):                           # headstones
        for k in range(10):
            x = int(k * 28 + rng.integers(-4, 5) + (row % 2) * 12)
            if 60 < x < 196 and y > 80:
                continue
            m = cv.rrect(x, y - s * 2, x + s * 1.6, y, max(1, s // 2))
            cv.paint(m, "gray", cv.hgrad(x, x + s * 2, 0.55, 0.4), outline=0.3)
    tree = cv.line([(30, 110), (28, 70), (22, 50), (14, 36)], width=4) | cv.line([(28, 74), (42, 52), (50, 40)], width=3) \
        | cv.line([(24, 56), (8, 48)], width=2) | cv.line([(42, 54), (56, 52)], width=2) | cv.line([(20, 44), (26, 30)], width=2)
    cv.paint(tree, "ink", 0.3, outline=0.2)
    # the casket with flowers
    cv.paint(cv.rect(104, 104, 106, 112) | cv.rect(158, 104, 160, 112), "silver", 0.5, outline=0.2)
    casket = cv.rrect(98, 94, 166, 105, 3)
    cv.paint(casket, "wood", cv.vgrad(94, 105, 0.48, 0.3), outline=0.3)
    cv.paint(cv.rect(100, 99, 164, 99), "gold", 0.6, outline=0.0)
    for k in range(18):
        fx, fy = 110 + k * 2.4, 92 + (k % 3)
        cv.paint(cv.rect(fx, fy, fx + 1, fy + 1), "red" if k % 3 else "cream", 0.6 if k % 3 else 0.9, outline=0.0)
    cv.paint(cv.ellipse(108, 90, 156, 96), "felt", 0.35, outline=0.2)
    for k in range(18):
        fx, fy = 110 + k * 2.4, 91 + (k % 3)
        cv.paint(cv.rect(fx, fy, fx + 1, fy + 1), "red" if k % 3 else "cream", 0.6 if k % 3 else 0.9, outline=0.0)
    # mourners with umbrellas
    for k, (mx, mh) in enumerate(((78, 34), (90, 36), (172, 35), (184, 34), (110, 30), (150, 31), (130, 29))):
        if k % 3 == 2:
            woman(cv, mx, 92 + (mh - 30), mh, dress="ink", lv=0.2, hair="hair", umbrella="ink")
        else:
            man(cv, mx, 92 + (mh - 30), mh, coat="ink", lv=0.22, hat="fedora" if k % 2 else None, hair="hair", long_coat=True)
            if k in (0, 3):
                cv.paint(cv.pieslice(mx - 11, 92 + (mh - 30) - mh - 6, mx + 11, 92 + (mh - 30) - mh + 8, 180, 360), "ink", 0.22, outline=0.3)
    man(cv, 196, 104, 34, coat="ink", lv=0.2, hat=None, hair="silver", hair_lv=0.5, long_coat=True)          # priest
    cv.paint(cv.rect(195, 75, 197, 76), "cream", 0.9, outline=0.0)
    # the soldier, standing apart in the rain, on the gravel path
    cv.paint(cv.poly([(196, H), (214, 112), (236, 112), (256, 124), (256, H)]), "gray", cv.vgrad(112, H, 0.36, 0.44), outline=0.0, dither=0.8)
    man(cv, 224, 144, 70, coat="felt", lv=0.4, hat="garrison", long_coat=False, tie="ink", shirt="cream", legs="felt", rim=-1)
    for k in range(3):
        cv.paint(cv.rect(216 + k * 2, 104, 216 + k * 2, 105), "red" if k != 1 else "night", 0.6, outline=0.0)   # ribbons
    p = Post(cv.render(transparent_bg=False))
    p.tint((120, 140, 165), 0.2)
    p.rain(420, seed=7, length=6, slant=1, alpha=0.28, ground=100)
    return p.palettize()


def origin_debtor():
    cv = new(0.14)
    wall = cv.rect(0, 0, W - 1, 100)
    cv.paint(wall, "cream", cv.vgrad(0, 100, 0.3, 0.38), outline=0.0, dither=0.6)
    motif = ((cv.xx.astype(int) % 10 == 0) & (cv.yy.astype(int) % 10 == 0)) | (((cv.xx.astype(int) + 5) % 10 == 0) & ((cv.yy.astype(int) + 5) % 10 == 0))
    cv.detail(wall & motif, ramp="amber", level=0.36)
    cv.detail(wall & (((cv.xx.astype(int) + 1) % 10 == 0) & (cv.yy.astype(int) % 10 == 0)), ramp="felt", level=0.3)
    cv.paint(cv.rect(0, 84, W - 1, 100), "cream", 0.42, outline=0.0)
    cv.detail(cv.rect(0, 84, W - 1, 100) & ((((cv.xx.astype(int)) % 8) == 0) | (((cv.yy.astype(int) - 84) % 8) == 0)), add=-0.08)
    cv.paint(cv.rect(0, 83, W - 1, 84), "wood", 0.4, outline=0.0)
    for r in range(6):                                                                                       # linoleum
        y0 = 100 + sum(5 + k * 1.6 for k in range(r)); y1 = y0 + 5 + r * 1.6
        tw = 10 + r * 3
        for k in range(-2, W // 8 + 2):
            x0 = 128 + (k - 0.5) * tw - (r % 2) * tw / 2
            cv.paint(cv.rect(x0, y0, x0 + tw - 1, y1), "wood" if (k + r) % 2 else "cream", 0.3 if (k + r) % 2 else 0.36, outline=0.0)
    # window with gingham curtains
    cv.paint(cv.rect(12, 18, 72, 78), "cream", 0.5, outline=0.3)
    glass = cv.rect(16, 22, 68, 74)
    cv.paint(glass, "night", cv.vgrad(22, 74, 0.2, 0.36), emissive=True, outline=0.2)
    silhouette_skyline(cv, 74, 16, 69, hmin=14, hmax=40, ramp="night", lv=0.12, lit=0.25, seed=21)
    cv.paint(cv.rect(41, 22, 43, 74) | cv.rect(16, 47, 68, 48), "cream", 0.5, outline=0.15)
    for (a, b) in ((12, 26), (58, 72)):
        cur = cv.rect(a, 16, b, 80)
        cv.paint(cur, "cream", 0.6, outline=0.25)
        cv.detail(cur & ((((cv.xx.astype(int) // 2) + (cv.yy.astype(int) // 2)) % 2) == 0), ramp="red", level=0.45)
    cv.paint(cv.rect(10, 14, 74, 19), "red", 0.45, outline=0.25)
    cv.paint(cv.rect(14, 80, 70, 96), "gray", 0.38, outline=0.25)                                            # radiator
    for x in range(16, 69, 3):
        cv.detail(cv.rect(x, 81, x, 95), add=-0.1)
    # clock, calendar, holy picture
    cv.paint(cv.ellipse(102, 10, 118, 26), "cream", 0.75, outline=0.3)
    cv.paint(cv.line([(110, 18), (110, 12)]) | cv.line([(110, 18), (114, 20)]), "ink", 0.2, outline=0.0)
    cv.paint(cv.rect(150, 32, 172, 58), "cream", 0.8, outline=0.25)
    cv.paint(cv.rect(150, 32, 172, 38), "red", 0.5, outline=0.0)
    cv.paint(text(cv, "1972", 153, 33, 1), "cream", 0.9, outline=0.0)
    for gy in range(42, 57, 3):
        for gx in range(152, 171, 3):
            cv.paint(cv.rect(gx, gy, gx + 1, gy), "ink", 0.45, outline=0.0)
    cv.paint(cv.rect(178, 36, 190, 52), "gold", 0.6, outline=0.3)
    cv.paint(cv.rect(180, 38, 188, 50), "night", 0.4, outline=0.0)
    cv.paint(cv.ellipse(182, 39, 186, 43), "gold", 0.7, outline=0.0)
    cv.paint(cv.poly([(181, 50), (184, 43), (187, 50)]), "night", 0.6, outline=0.0)
    # the door and the shadow behind its glass
    cv.paint(cv.rect(196, 20, 240, 112), "wood", 0.3, outline=0.3)
    dg = cv.rect(203, 28, 233, 70)
    cv.paint(dg, "cream", cv.vgrad(28, 70, 0.5, 0.36), emissive=True, outline=0.25, dither=0.8)
    shadow = (cv.ellipse(212, 38, 224, 52) | cv.poly([(206, 70), (208, 56), (228, 56), (230, 70)]) |
              cv.rect(209, 36, 227, 39) | cv.rect(213, 31, 223, 37)) & dg
    cv.paint(shadow, "cream", 0.12, emissive=True, outline=0.0, dither=0.9)
    cv.paint(cv.rect(201, 78, 231, 106), "wood", 0.26, outline=0.2)
    cv.paint(cv.ellipse(232, 74, 236, 78), "gold", 0.7, outline=0.2)
    # the table and the father
    for lx in (80, 178):
        cv.paint(cv.rect(lx, 104, lx + 2, 134), "silver", 0.5, outline=0.2)
    chair = cv.rect(60, 80, 74, 128)
    cv.paint(cv.rect(60, 80, 74, 84) | cv.rect(60, 80, 62, 128) | cv.rect(72, 100, 74, 128), "red", 0.4, outline=0.25)
    # the father, seated, elbows on the table, face in his hands
    cv.paint(cv.rect(136, 100, 164, 126) | cv.rect(160, 112, 166, 134), "red", 0.36, outline=0.25)            # his chair
    torso = cv.poly([(132, 104), (134, 80), (140, 74), (158, 74), (164, 80), (166, 104)])
    cv.paint(torso, "wood", cv.sphere(144, 80, 18, 24, base=0.3, k=0.35), outline=0.3)
    cv.paint(cv.poly([(144, 74), (154, 74), (149, 84)]), "cream", 0.7, outline=0.15)
    for (ex, ey, hx, hy) in ((130, 94, 143, 76), (168, 94, 155, 76)):
        cv.paint(cv.line([(ex, ey), (hx, hy)], width=7), "wood", 0.36, outline=0.3)                           # forearms
    head = cv.ellipse(141, 60, 157, 77)
    cv.paint(head, "skinA", cv.sphere(146, 64, 9, 9, base=0.3, k=0.4), outline=0.3)
    cv.paint(cv.ellipse(141, 59, 157, 70) & cv.rect(0, 0, W, 67), "silver", 0.42, outline=0.2)
    cv.detail(cv.ellipse(145, 60, 153, 65), ramp="skinA", level=0.55)                                        # thinning crown
    for s_ in (-1, 1):
        hand = cv.poly([(149 + s_ * 1, 66), (149 + s_ * 7, 66), (149 + s_ * 8, 76), (149 + s_ * 4, 80), (149 + s_ * 1, 74)])
        cv.paint(hand, "skinA", 0.42, outline=0.3)
        for k in range(1, 4):
            cv.detail(cv.line([(149 + s_ * (1 + k * 1.8), 66), (149 + s_ * (1 + k * 1.8), 71)]) & hand, add=-0.1)
    top = cv.poly([(72, 94), (186, 94), (194, 104), (64, 104)])
    cv.paint(top, "red", cv.vgrad(94, 104, 0.5, 0.42), outline=0.3)
    cv.paint(cv.rect(64, 104, 194, 106), "silver", 0.62, outline=0.25)
    for k in range(5):                                                                                       # unpaid bills
        cv.paint(cv.rect(92 + k * 3, 95 - k, 108 + k * 3, 99 - k), "cream", 0.75 + k * 0.03, outline=0.25)
    cv.paint(cv.rect(110, 90, 116, 91), "red", 0.6, outline=0.0)
    cv.paint(cv.ellipse(170, 97, 182, 101), "cream", 0.7, outline=0.25)
    cv.paint(cv.rect(173, 92, 179, 99), "cream", 0.8, outline=0.25)
    # the lamp
    cv.paint(cv.rect(129, 0, 130, 30), "ink", 0.3, outline=0.0)
    shade = cv.poly([(122, 30), (137, 30), (144, 40), (115, 40)])
    cv.paint(shade, "cream", cv.vgrad(30, 40, 0.5, 0.75), outline=0.3)
    cv.paint(cv.ellipse(124, 38, 135, 43), "amber", 0.95, emissive=True, outline=0.0)
    # you, by the window
    man(cv, 44, 130, 58, coat="wood", lv=0.3, hat=None, hair="hair", long_coat=False, rim=1, legs="night", shirt="cream")
    cv.light(130, 52, 110, 1.15, gamma=1.3)
    cv.light(218, 50, 40, 0.25)
    p = Post(cv.render(transparent_bg=False))
    p.glow(130, 70, 90, (255, 190, 110), 0.22, sy=0.8)
    p.glow(42, 48, 50, (90, 120, 200), 0.18)
    p.glow(218, 50, 40, (200, 210, 230), 0.12)
    return p.palettize()


def ceremony():
    cv = new(0.07)
    wall = cv.rect(0, 0, W - 1, 92)
    cv.paint(wall, "wood", cv.vgrad(0, 92, 0.16, 0.24), outline=0.0, dither=0.5)
    for x in range(8, W, 32):
        cv.detail(cv.rect(x, 6, x + 26, 88), add=0.03)
        cv.detail(cv.rect(x, 6, x + 26, 6) | cv.rect(x, 6, x, 88), add=-0.05)
    cv.paint(cv.rect(110, 8, 146, 46), "gold", cv.vgrad(8, 46, 0.6, 0.35), outline=0.3)                      # saint picture
    pic = cv.rect(114, 12, 142, 42)
    cv.paint(pic, "night", cv.vgrad(12, 42, 0.3, 0.16), outline=0.0)
    cv.paint(cv.ellipse(121, 15, 135, 29) & ~cv.ellipse(123, 17, 133, 27), "gold", 0.75, outline=0.0)
    cv.paint(cv.ellipse(124, 18, 132, 27), "skinA", 0.4, outline=0.0)
    cv.paint(cv.poly([(118, 42), (122, 28), (134, 28), (138, 42)]) & pic, "red", 0.4, outline=0.0)
    cv.paint(cv.poly([(124, 34), (128, 30), (132, 34), (128, 40)]), "cream", 0.55, outline=0.0)
    # the men around the table (lower bodies hidden by the cloth)
    for (mx, mh, coat, hair, sk) in ((48, 66, "ink", "hair", "skinA"), (84, 70, "gray", "hair", "skinB"), (172, 70, "ink", "hair", "skinA"),
                                     (208, 66, "gray", "silver", "skinA")):
        man(cv, mx, 152, mh + 50, coat=coat, lv=0.2, skin=sk, hat=None, hair=hair, hair_lv=0.3 if hair == "silver" else 0.18,
            long_coat=False, tie="ink", shirt="cream", hands=None)
    man(cv, 128, 160, 106, coat="ink", lv=0.22, skin="skinA", hat=None, hair="silver", hair_lv=0.45, long_coat=False,
        tie="red", shirt="cream", hands=None)                                                               # the boss, seated
    cloth = cv.rect(16, 88, 240, 116)
    cv.paint(cloth, "cream", cv.vgrad(88, 116, 0.6, 0.5), outline=0.3)
    cv.paint(cv.poly([(16, 102), (240, 102), (244, 124), (12, 124)]), "cream", cv.vgrad(102, 124, 0.5, 0.3), outline=0.3)
    for x in range(20, 240, 9):
        cv.detail(cv.line([(x, 104), (x - 1, 124)]), add=-0.06)
    cv.paint(cv.rect(94, 86, 106, 89), "gold", 0.6, outline=0.25)                                             # candle
    cv.paint(cv.rect(96, 70, 104, 86), "cream", cv.hgrad(96, 104, 0.85, 0.6), outline=0.25)
    cv.paint(cv.ellipse(98, 62, 102, 70), "amber", 0.95, emissive=True, outline=0.0)
    cv.paint(cv.ellipse(99, 65, 101, 69), "cream", 0.98, emissive=True, outline=0.0)
    # your hands, palms up, the holy card burning on them (first person)
    for s_ in (-1, 1):
        sleeve = cv.poly([(128 + s_ * 10, H), (128 + s_ * 14, 130), (128 + s_ * 40, 126), (128 + s_ * 52, H)])
        cv.paint(sleeve, "ink", 0.22, outline=0.3)
        cv.paint(cv.poly([(128 + s_ * 13, 132), (128 + s_ * 15, 126), (128 + s_ * 39, 122), (128 + s_ * 41, 128)]), "cream", 0.62, outline=0.3)
    for s_ in (-1, 1):
        palm = cv.poly([(128 + s_ * 3, 126), (128 + s_ * 4, 110), (128 + s_ * 30, 108), (128 + s_ * 37, 124)])
        cv.paint(palm, "skinA", cv.sphere(128 + s_ * 16, 112, 22, 16, lx=0.0, ly=-0.9, base=0.32, k=0.45), outline=0.3)
        for k in range(4):                                                                                   # fingers toward the table
            fx = 128 + s_ * (6 + k * 6.5)
            f = cv.rrect(min(fx, fx + s_ * 5), 92 + abs(k - 1.5) * 2.5, max(fx, fx + s_ * 5), 112, 2)
            cv.paint(f, "skinA", cv.vgrad(92, 112, 0.6, 0.42), outline=0.3)
            cv.detail(cv.rect(min(fx, fx + s_ * 5), 102 + abs(k - 1.5) * 1.5, max(fx, fx + s_ * 5), 102 + abs(k - 1.5) * 1.5), add=-0.1)
        thumb = cv.poly([(128 + s_ * 31, 122), (128 + s_ * 36, 108), (128 + s_ * 40, 104), (128 + s_ * 43, 106), (128 + s_ * 39, 120)])
        cv.paint(thumb, "skinA", 0.5, outline=0.3)
    card = cv.poly([(116, 96), (140, 94), (142, 120), (118, 122)])
    cv.paint(card, "cream", 0.82, outline=0.3)
    cv.paint(cv.poly([(121, 101), (136, 100), (137, 117), (122, 118)]), "night", 0.45, outline=0.0)
    cv.paint(cv.ellipse(126, 102, 132, 108), "gold", 0.8, outline=0.0)
    cv.paint(cv.poly([(124, 117), (129, 108), (134, 117)]), "red", 0.5, outline=0.0)
    cv.paint(cv.poly([(116, 96), (140, 94), (140, 100), (130, 103), (118, 101)]), "ink", 0.3, outline=0.0)   # char
    flame = cv.poly([(114, 98), (118, 88), (122, 92), (126, 78), (130, 90), (134, 82), (138, 92), (142, 96), (130, 100)])
    cv.paint(flame, "amber", cv.vgrad(78, 100, 0.8, 0.95), emissive=True, outline=0.0)
    cv.paint(cv.poly([(120, 97), (126, 86), (132, 96)]), "cream", 0.95, emissive=True, outline=0.0)
    cv.light(100, 66, 90, 0.6, gamma=1.5)
    cv.light(128, 90, 110, 1.05, gamma=1.4)
    p = Post(cv.render(transparent_bg=False))
    p.glow(128, 90, 80, (255, 150, 60), 0.28)
    p.glow(100, 66, 36, (255, 200, 120), 0.2)
    return p.palettize()


def sitdown():
    cv = new(0.1)
    vx, vy = 128, 48
    cv.paint(cv.rect(0, 0, W - 1, H - 1), "wood", 0.15, outline=0.0)
    cv.paint(cv.poly([(0, 0), (W, 0), (186, 8), (70, 8)]), "ink", 0.3, outline=0.0)                          # ceiling
    back = cv.rect(70, 8, 186, 66)
    cv.paint(back, "red", cv.vgrad(8, 66, 0.26, 0.3), outline=0.0, dither=0.4)
    for side in (-1, 1):                                                                                     # side walls
        pts = [(0, 0), (70, 8), (70, 66), (0, 112)] if side < 0 else [(W, 0), (186, 8), (186, 66), (W, 112)]
        m = cv.poly(pts)
        cv.paint(m, "red", 0.22, outline=0.0, dither=0.4)
        cv.detail(m & (cv.yy > 40 + np.abs(cv.xx - 128) * 0.2), ramp="wood", level=0.24)
    cv.paint(cv.rect(70, 44, 186, 66), "wood", 0.26, outline=0.0)
    cv.paint(cv.poly([(0, 112), (70, 66), (186, 66), (W, 112), (W, H), (0, H)]), "wood", cv.vgrad(66, H, 0.2, 0.32), outline=0.0)
    cv.paint(cv.rect(108, 14, 148, 38), "gold", 0.55, outline=0.3)                                            # harbor painting
    cv.paint(cv.rect(111, 17, 145, 27), "amber", cv.vgrad(17, 27, 0.4, 0.7), outline=0.0)
    cv.paint(cv.rect(111, 27, 145, 35), "night", 0.42, outline=0.0)
    cv.paint(cv.poly([(111, 35), (111, 24), (120, 21), (128, 27), (128, 35)]), "felt", 0.35, outline=0.0)
    for sx in (86, 170):
        cv.paint(cv.rect(sx - 2, 20, sx + 2, 26), "amber", 0.9, emissive=True, outline=0.2)
        cv.light(sx, 23, 36, 0.35)
    def edge(t, side):
        return (vx + side * (20 + 92 * t), 58 + 86 * t)
    def person(t, side, coat, hair="hair", sk="skinA", hair_lv=0.2):
        x, y = edge(t, side)
        h = 26 + 80 * t
        man(cv, x + side * (4 + 14 * t), y + h * 0.62, h, coat=coat, lv=0.24, skin=sk, hat=None, hair=hair, hair_lv=hair_lv,
            long_coat=False, tie="ink", shirt="cream", hands=None, rim=-side)
    person(0.12, -1, "gray"); person(0.12, 1, "ink", "silver", hair_lv=0.4)
    person(0.36, -1, "ink", sk="skinB"); person(0.36, 1, "gray", sk="skinA")
    man(cv, 128, 74, 30, coat="ink", lv=0.24, hat=None, hair="silver", hair_lv=0.5, long_coat=False, tie="red", hands=None, glasses=True)
    cloth = cv.poly([(108, 58), (148, 58), (230, H), (26, H)])
    cv.paint(cloth, "cream", cv.vgrad(58, H, 0.56, 0.7), outline=0.25)
    for side in (-1, 1):
        cv.paint(cv.poly([(128 + side * 20, 58), (128 + side * 22, 58), (128 + side * 110, H), (128 + side * 102, H)]), "cream", 0.42, outline=0.0)
    for t in (0.08, 0.24, 0.42, 0.62):                                                                        # place settings
        for side in (-1, 1):
            x, y = edge(t, side)
            x -= side * (8 + 22 * t)
            r = 2 + 6 * t
            cv.paint(cv.ellipse(x - r * 1.4, y - r * 0.5, x + r * 1.4, y + r * 0.5), "cream", 0.9, outline=0.25)
            cv.paint(cv.ellipse(x - r * 0.7, y - r * 0.25, x + r * 0.7, y + r * 0.25), "red", 0.42, outline=0.0)
            gx = x + side * r * 2.2
            cv.paint(cv.rect(gx - r * 0.3, y - r * 1.6, gx + r * 0.3, y - r * 0.2), "cyan", 0.45, outline=0.2)
        bx, by = 128, 58 + 86 * t
        if t > 0.2:
            r = 2 + 5 * t
            cv.paint(cv.ellipse(bx - r * 1.6, by - r * 0.6, bx + r * 1.6, by + r * 0.6), "wood", 0.5, outline=0.25)
            cv.paint(cv.ellipse(bx - r, by - r * 0.7, bx + r, by + r * 0.1), "amber", 0.55, outline=0.2)
    person(0.68, -1, "gray", sk="skinA"); person(0.68, 1, "ink", sk="skinC")
    for side in (-1, 1):                                                                                     # backs in the foreground
        x = 128 + side * 118
        cv.paint(cv.ellipse(x - 26, 108, x + 26, 170), "ink", 0.12, outline=0.3)
        cv.paint(cv.ellipse(x - 10, 86, x + 10, 112), "hair", 0.12, outline=0.3)
    cv.paint(cv.rect(127, 0, 128, 8), "ink", 0.3, outline=0.0)
    shade = cv.poly([(118, 8), (138, 8), (146, 16), (110, 16)])
    cv.paint(shade, "amber", cv.vgrad(8, 16, 0.5, 0.8), emissive=True, outline=0.3)
    for x in range(111, 146, 2):
        cv.paint(cv.rect(x, 16, x, 18), "gold", 0.7, emissive=True, outline=0.0)
    cv.light(128, 34, 130, 1.0, gamma=1.35)
    p = Post(cv.render(transparent_bg=False))
    p.glow(128, 40, 110, (255, 180, 100), 0.16, sy=0.8)
    return p.palettize()


def raid():
    cv = new(0.16)
    fac = cv.rect(0, 0, W - 1, 106)
    brick(cv, fac, "red", 0.22)
    windows(cv, 8, 8, 250, 40, ww=8, wh=11, gx=10, gy=6, lit=0.3, seed=31, frame=("cream", 0.35))
    fire_escape(cv, 196, 18, 236, 2, 16)
    cv.paint(cv.rect(66, 48, 194, 106), "wood", 0.24, outline=0.3)
    cv.paint(cv.rect(70, 50, 190, 58), "ink", 0.25, outline=0.2)
    cv.paint(text(cv, "SOCIAL CLUB", 108, 52, 1), "pink", 0.92, emissive=True, outline=0.0)
    blinds = cv.rect(74, 62, 118, 98)
    cv.paint(blinds, "cream", 0.5, emissive=True, outline=0.25)
    cv.detail(blinds & ((cv.yy.astype(int) % 3) == 0), add=-0.22)
    door = cv.rect(126, 62, 148, 106)
    cv.paint(door, "cream", cv.vgrad(62, 106, 0.85, 0.62), emissive=True, outline=0.3)
    cv.paint(cv.rect(156, 62, 186, 98), "night", 0.25, outline=0.25)
    cv.paint(cv.rect(0, 106, W - 1, 113), "gray", cv.vgrad(106, 113, 0.32, 0.26), outline=0.0)
    cv.paint(cv.rect(0, 113, W - 1, H - 1), "night", cv.vgrad(113, H, 0.14, 0.22), outline=0.0, dither=0.6)
    reflect(cv, 4, 72, 116, 143, "pink", 0.5, 41); reflect(cv, 182, 252, 116, 143, "night", 0.6, 42)
    reflect(cv, 126, 148, 115, 140, "cream", 0.5, 43)
    # an officer going in, one with a flashlight, the arrest, the detective with the warrant
    man(cv, 137, 106, 40, sil=True, hat="cap")
    beam = cv.poly([(104, 88), (76, 64), (90, 60)])
    cv.paint(beam, "cream", 0.42, emissive=True, outline=0.0, dither=0.95)
    man(cv, 102, 112, 42, coat="night", lv=0.3, hat="cap", long_coat=False, rim=1)
    cv.paint(cv.rect(103, 86, 107, 89), "ink", 0.3, outline=0.2)
    man(cv, 160, 112, 40, coat="wood", lv=0.3, hat=None, hair="hair", long_coat=False, hands=None)           # arrested man
    man(cv, 170, 113, 42, coat="night", lv=0.3, hat="cap", long_coat=False, rim=-1)
    man(cv, 196, 114, 44, coat="cream", lv=0.42, hat="fedora", hat_ramp="gray", long_coat=True, rim=-1, tie="red")
    cv.paint(cv.rect(184, 92, 190, 99), "cream", 0.85, outline=0.25)
    cv.paint(cv.rect(185, 94, 189, 94) | cv.rect(185, 96, 188, 96), "ink", 0.5, outline=0.0)
    car_side(cv, -6, 136, 80, facing=1, kind="police", lv=0.3, light_k=0.5)
    car_side(cv, 186, 142, 80, facing=-1, kind="police", lv=0.3, light_k=0.4)
    lamp_post(cv, 238, 108, 44, k=0.5, r=60)
    cv.light(137, 84, 60, 0.6)
    cv.light(96, 80, 50, 0.3)
    p = Post(cv.render(transparent_bg=False))
    for (cx_, cy_) in ((34, 108), (226, 114)):
        p.glow(cx_ - 4, cy_, 80, (235, 60, 110), 0.45); p.glow(cx_ + 4, cy_, 80, (80, 120, 235), 0.4)
    p.glow(137, 84, 50, (255, 240, 210), 0.18); p.glow(128, 54, 40, (255, 90, 150), 0.25)
    p.rain(380, seed=5, length=6, slant=1, alpha=0.3, ground=114)
    return p.palettize()


def war():
    """The war for the Flats: the crew has gone to the mattresses. Outside, a car burns (implied attack);
    inside, the lookout at the blinds, the map of the Flats with the blocks marked, the paper says WAR."""
    cv = new(0.1)
    wall = cv.rect(0, 0, W - 1, 98)
    cv.paint(wall, "felt", cv.vgrad(0, 98, 0.2, 0.26), outline=0.0, dither=0.5)
    cv.detail(wall & ((cv.xx.astype(int) % 7) == 0), add=0.03)
    for k in range(9):                                                                                       # firelight through the blinds
        y0 = 18 + k * 7
        band = cv.poly([(170, y0), (170, y0 + 3), (96, y0 + 34), (96, y0 + 31)]) & wall
        cv.paint(band, "amber", 0.3, emissive=True, outline=0.0, dither=0.95)
    cv.paint(cv.rect(0, 96, W - 1, 99), "wood", 0.3, outline=0.0)
    floor = cv.rect(0, 100, W - 1, H - 1)
    cv.paint(floor, "wood", cv.vgrad(100, H, 0.24, 0.34), outline=0.0, dither=0.5)
    for k, y in enumerate(range(104, H, 7)):
        cv.detail(cv.rect(0, y, W - 1, y) & floor, add=-0.08)
        for x in range((k * 23) % 40, W, 40):
            cv.detail(cv.rect(x, y - 6, x, y) & floor, add=-0.06)
    door = cv.rect(4, 18, 40, 99)
    cv.paint(door, "wood", cv.vgrad(18, 99, 0.3, 0.24), outline=0.3)
    cv.paint(cv.rect(10, 24, 34, 54) | cv.rect(10, 60, 34, 94), "wood", 0.33, outline=0.15)
    cv.paint(cv.ellipse(34, 58, 37, 61), "gold", 0.7, outline=0.2)
    cv.paint(cv.line([(30, 44), (36, 48)]), "silver", 0.7, outline=0.0)                                      # chain lock
    cv.paint(cv.line([(46, 98), (51, 66)], width=2), "blond", 0.5, outline=0.25)                             # bat by the door
    cv.paint(cv.ellipse(49, 63, 53, 68), "blond", 0.55, outline=0.25)
    # the map of the Flats taped to the wall: street grid, blocks taken (red X), blocks held (pins)
    mp = cv.rect(52, 12, 96, 44)
    cv.paint(mp, "cream", cv.vgrad(12, 44, 0.74, 0.64), outline=0.3)
    cv.paint(cv.poly([(84, 36), (96, 30), (96, 44), (78, 44)]), "night", 0.5, outline=0.0)                    # the harbor
    for gx in range(55, 96, 8):
        cv.paint(cv.rect(gx, 13, gx, 43) & mp, "gray", 0.62, outline=0.0)
    for gy in range(15, 44, 7):
        cv.paint(cv.rect(53, gy, 95, gy) & mp, "gray", 0.62, outline=0.0)
    for (bx, by) in ((57, 23), (65, 30), (73, 23)):                                                          # rival blocks crossed out
        cv.paint(cv.line([(bx, by), (bx + 5, by + 5)]) | cv.line([(bx + 5, by), (bx, by + 5)]), "red", 0.45, outline=0.0)
    for (bx, by) in ((58, 37), (66, 37), (82, 16)):                                                          # our blocks, pinned
        cv.paint(cv.rect(bx, by, bx + 4, by + 3), "felt", 0.45, outline=0.0)
        cv.paint(cv.rect(bx + 2, by - 1, bx + 2, by - 1), "red", 0.75, outline=0.0)
    cv.paint(cv.ellipse(71, 28, 81, 37) & ~cv.ellipse(72, 29, 80, 36), "red", 0.5, outline=0.0)             # the block they want
    for (tx, ty) in ((52, 11), (93, 11), (52, 42), (93, 42)):
        cv.paint(cv.rect(tx, ty, tx + 3, ty + 2), "cream", 0.9, outline=0.0)
    # the window: across the street a car is burning
    cv.paint(cv.rect(168, 12, 242, 88), "cream", 0.42, outline=0.3)
    glass = cv.rect(172, 16, 238, 84)
    cv.paint(glass, "night", 0.22, emissive=True, outline=0.2)
    silhouette_skyline(cv, 70, 172, 238, hmin=24, hmax=54, ramp="night", lv=0.14, lit=0.2, seed=33)
    cv.paint(cv.rect(172, 70, 238, 84), "ink", 0.3, emissive=True, outline=0.0)                              # street
    cv.paint(cv.rect(212, 66, 238, 75) | cv.rect(217, 61, 233, 67), "ink", 0.2, emissive=True, outline=0.0)  # the car, black against the fire
    cv.paint(cv.ellipse(214, 72, 220, 78) | cv.ellipse(230, 72, 236, 78), "ink", 0.1, emissive=True, outline=0.0)
    flames = cv.poly([(213, 66), (216, 55), (220, 60), (223, 48), (227, 57), (231, 51), (234, 59), (238, 66)])
    cv.paint(flames, "amber", cv.vgrad(48, 66, 0.75, 0.98), emissive=True, outline=0.0, dither=0.8)
    cv.paint(cv.poly([(218, 66), (222, 57), (226, 62), (229, 56), (233, 66)]), "cream", 0.96, emissive=True, outline=0.0)
    for k in range(6):                                                                                       # smoke
        cy_ = 44 - k * 6; cx_ = 224 + k * 2
        cv.paint(cv.ellipse(cx_ - 5 - k, cy_ - 4, cx_ + 5 + k, cy_ + 3) & glass, "gray", 0.3 + k * 0.02, emissive=True, outline=0.0, dither=0.9)
    cv.detail(cv.rect(172, 46, 238, 70) & glass & (cv.xx > 186) & (cv.xx < 232), ramp="amber", level=0.35)   # facades lit by the fire
    for y in range(16, 84, 3):
        gap = np.zeros((H, W), bool)
        if 40 <= y <= 46:
            gap |= cv.rect(184, 40, 200, 46)                                                                 # the lookout's fingers
        if 49 <= y <= 66:
            gap |= cv.poly([(213, 50), (238, 50), (238, 66), (216, 66)])                                      # bent slats: the flames show
        slat = cv.rect(172, y, 238, y + 1) & ~gap
        cv.paint(slat, "cream", 0.5 if y % 2 else 0.44, outline=0.0)
        cv.detail(slat & cv.rect(196, 36, 238, 84), ramp="amber", level=0.62)
    # bare bulb
    cv.paint(cv.rect(108, 0, 108, 24), "ink", 0.3, outline=0.0)
    cv.paint(cv.ellipse(105, 24, 111, 31), "cream", 0.98, emissive=True, outline=0.2)
    cv.paint(cv.rect(110, 26, 110, 38), "gold", 0.6, outline=0.0)
    # the card table: the sauce on, the radio, a man behind the paper (it says WAR)
    cv.paint(cv.rect(92, 88, 108, 112), "gray", 0.22, outline=0.25)
    cv.paint(cv.rect(90, 112, 97, 116) | cv.rect(103, 112, 110, 116), "ink", 0.2, outline=0.2)
    cv.paint(cv.ellipse(93, 54, 107, 66) & cv.rect(0, 0, W, 63), "hair", 0.22, outline=0.25)
    paper = cv.rect(86, 62, 114, 84)
    cv.paint(paper, "cream", cv.vgrad(62, 84, 0.78, 0.66), outline=0.3)
    cv.detail(cv.rect(100, 62, 100, 84), add=-0.15)
    cv.paint(text(cv, "WAR", 89, 64, 2), "ink", 0.2, outline=0.0)
    for y in range(76, 83, 2):
        cv.detail(cv.rect(88, y, 98, y) | cv.rect(102, y, 112, y), ramp="ink", level=0.55)
    cv.paint(cv.rect(86, 66, 87, 70) | cv.rect(113, 66, 114, 70), "skinA", 0.45, outline=0.2)
    cv.paint(cv.rect(74, 84, 138, 87), "felt", 0.4, outline=0.25)
    for lx in (76, 134):
        cv.paint(cv.rect(lx, 88, lx + 1, 118), "silver", 0.45, outline=0.2)
    cv.paint(cv.ellipse(118, 76, 132, 85) | cv.rect(118, 78, 132, 83), "silver", cv.hgrad(118, 132, 0.7, 0.4), outline=0.3)
    for k, sx in enumerate((122, 127)):
        cv.paint(cv.line([(sx + np.sin(t * 0.6 + k) * 1.2, 74 - t) for t in range(0, 12, 2)]), "cream", 0.5, emissive=True, outline=0.0)
    cv.paint(cv.rect(76, 76, 84, 84), "wood", 0.42, outline=0.25)
    cv.paint(cv.rect(77, 78, 83, 80), "amber", 0.85, emissive=True, outline=0.0)
    # the lookout at the blinds, striped by the firelight
    man(cv, 194, 120, 82, coat="gray", lv=0.24, hat=None, hair="hair", long_coat=False, rim=1, tie="ink", hands=None)
    cv.paint(cv.line([(204, 66), (206, 54), (198, 45)], width=4), "gray", 0.26, outline=0.25)
    cv.paint(cv.ellipse(193, 41, 200, 47), "skinA", 0.45, outline=0.25)
    stripes = np.zeros((H, W), bool)
    for y in range(38, 116, 4):
        stripes |= cv.rect(178, y, 214, y + 1)
    cv.detail(stripes & (cv.obj > 0) & (cv.xx > 178) & ~glass, add=0.14)
    # the mattresses
    m1 = cv.poly([(6, 118), (98, 112), (106, 130), (2, 138)])
    cv.paint(m1, "cream", 0.62, outline=0.3)
    cv.detail(m1 & ((((cv.xx * 0.12 + cv.yy).astype(int)) % 4) == 0), ramp="night", level=0.45)
    cv.paint(cv.ellipse(10, 114, 30, 124), "cream", 0.8, outline=0.25)
    cv.paint(cv.ellipse(18, 111, 30, 121), "skinB", 0.36, outline=0.3)
    cv.paint(cv.ellipse(18, 110, 30, 118) & cv.rect(0, 0, 25, H), "hair", 0.2, outline=0.2)
    cv.paint(cv.poly([(28, 114), (98, 110), (104, 128), (26, 132)]), "gray", cv.vgrad(110, 132, 0.42, 0.32), outline=0.3)
    m2 = cv.poly([(122, 128), (222, 122), (232, H), (116, H)])
    cv.paint(m2, "cream", 0.58, outline=0.3)
    cv.detail(m2 & ((((cv.xx * 0.12 + cv.yy).astype(int)) % 4) == 0), ramp="night", level=0.45)
    cv.paint(cv.poly([(170, 126), (220, 124), (226, 138), (160, 140)]), "wood", 0.38, outline=0.3)
    cv.light(108, 32, 120, 0.85, gamma=1.3)
    cv.light(224, 60, 90, 0.35, gamma=1.4)
    p = Post(cv.render(transparent_bg=False))
    p.glow(108, 30, 70, (255, 200, 120), 0.18)
    p.glow(225, 60, 60, (255, 120, 40), 0.35)
    p.glow(150, 60, 110, (255, 110, 40), 0.12, sy=0.7)
    return p.palettize()


def newspaper():
    cv = new(0.32)
    desk = cv.rect(0, 0, W - 1, H - 1)
    grain = 0.05 * np.sin(cv.yy * 0.9 + 3 * np.sin(cv.xx * 0.02)) + 0.02 * np.sin(cv.xx * 0.3)
    cv.paint(desk, "wood", 0.3 + grain, outline=0.0, dither=0.4)
    paper = cv.poly([(34, 3), (222, 3), (229, 142), (27, 142)])
    cv.paint(cv.poly([(37, 6), (225, 6), (232, 144), (30, 144)]), "wood", 0.12, outline=0.0)                 # shadow
    cv.paint(paper, "cream", cv.vgrad(3, 142, 0.82, 0.72) + cv.hgrad(30, 230, 0.02, -0.03), outline=0.3, dither=0.4)
    cv.detail(cv.rect(28, 74, 228, 74) & paper, add=-0.08)
    cv.paint(ttf_mask(cv, "Port Haven Herald", 128, 6, 17), "ink", 0.18, outline=0.0)
    cv.paint(cv.rect(36, 27, 220, 27) | cv.rect(36, 29, 220, 29), "ink", 0.3, outline=0.0)
    cv.paint(text(cv, "PORT HAVEN, 1972", 37, 31, 1) | text(cv, "15 CENTS", 220 - text_w("15 CENTS"), 31, 1), "ink", 0.35, outline=0.0)
    cv.paint(cv.rect(36, 37, 220, 37), "ink", 0.3, outline=0.0)
    # (headline band y 39..58 stays empty: the game writes the headline there)
    photo = cv.rect(37, 62, 120, 108)
    cv.paint(cv.rect(36, 61, 121, 109), "ink", 0.3, outline=0.0)
    cv.paint(photo, "gray", cv.vgrad(62, 108, 0.5, 0.62), outline=0.0, dither=0.9)
    rng = np.random.default_rng(44)
    x = 37
    while x < 121:
        bw = int(rng.integers(8, 16)); bh = int(rng.integers(14, 34))
        cv.paint(cv.rect(x, 96 - bh, x + bw - 1, 96) & photo, "gray", float(rng.uniform(0.22, 0.36)), outline=0.0, dither=0.9)
        x += bw
    cv.paint(cv.rect(37, 96, 120, 108) & photo, "gray", 0.4, outline=0.0, dither=0.9)
    car_side(cv, 56, 106, 40, "gray", 0.5, facing=1, kind="police", lights=False)
    cv.paint(cv.rect(37, 62, 120, 108) & (((cv.xx + cv.yy).astype(int) % 2) == 0) & (cv.obj > 0), "gray", 0.45, outline=0.0, newobj=False) if False else None
    for y in (112, 115):
        cv.paint(cv.rect(37, y, 37 + (82 if y == 112 else 50), y), "ink", 0.4, outline=0.0)
    cols = [(37, 120, 119), (126, 172, 62), (176, 221, 62)]
    for (c0, c1, y0) in cols:
        for y in range(y0, 139, 3):
            if (c0 == 126 or c0 == 176) and y in (y0, y0 + 3):
                cv.paint(cv.rect(c0, y, c1, y + 1), "ink", 0.3, outline=0.0)                                  # sub-head
                continue
            end = c1 if rng.random() > 0.12 else c0 + int(rng.integers(10, c1 - c0))
            cv.paint(cv.rect(c0, y, end, y), "ink", 0.5, outline=0.0, dither=0.9)
    cv.paint(cv.ellipse(150, 118, 170, 132) & ~cv.ellipse(152, 120, 168, 130), "wood", 0.55, outline=0.0)    # coffee ring
    cv.paint(cv.ellipse(228, 6, 254, 30), "cream", cv.sphere(236, 12, 14, 14, base=0.5, k=0.4), outline=0.3)   # cup on saucer
    cv.paint(cv.ellipse(232, 10, 250, 26), "cream", 0.85, outline=0.3)
    cv.paint(cv.ellipse(234, 12, 248, 24), "wood", 0.18, outline=0.0)
    cv.paint(cv.ellipse(237, 14, 241, 17), "wood", 0.4, outline=0.0)
    cv.paint(cv.line([(4, 140), (24, 118)], width=3), "ink", 0.35, outline=0.25)
    cv.paint(cv.line([(24, 118), (27, 115)], width=2), "gold", 0.85, outline=0.1)
    cv.light(0, 0, 300, 0.75, gamma=1.0)
    p = Post(cv.render(transparent_bg=False))
    p.glow(40, 30, 160, (255, 200, 130), 0.1)
    return p.palettize()


def strike_force(portraits=("sal", "tommy", "velvet", "sunny", "frankie", "preacher", "lou", "doyle", "whitaker")):
    cv = new(0.2)
    wall = cv.rect(0, 0, W - 1, 104)
    cv.paint(wall, "gray", cv.vgrad(0, 104, 0.38, 0.44), outline=0.0, dither=0.4)
    cv.paint(cv.rect(0, 104, W - 1, H - 1), "gray", cv.vgrad(104, H, 0.26, 0.34), outline=0.0)
    for x in range(-40, W, 18):
        cv.detail(cv.line([(x + 40, 104), (x, H)]) & cv.rect(0, 104, W, H), add=-0.04)
    cv.paint(cv.rect(12, 8, 178, 90), "wood", 0.42, outline=0.3)
    cork = cv.rect(15, 11, 175, 87)
    rng = np.random.default_rng(55)
    cv.paint(cork, "wood", 0.52 + (rng.random((H, W)) - 0.5) * 0.08, outline=0.0, dither=0.7)
    # photo slots (org chart): the strings go under the photos
    slots = {"?": (88, 14)}
    for i, (k, (x, y)) in enumerate(zip(portraits[:3], ((44, 36), (88, 38), (132, 36)))):
        slots[k] = (x, y)
    for k, (x, y) in zip(portraits[3:7], ((22, 60), (52, 62), (82, 60), (112, 62))):
        slots[k] = (x, y)
    for k, (x, y) in zip(portraits[7:], ((146, 66), (160, 40))):
        slots[k] = (x, y)
    links = [("?", portraits[0]), ("?", portraits[1]), ("?", portraits[2]), (portraits[0], portraits[3]), (portraits[0], portraits[4]),
             (portraits[1], portraits[5]), (portraits[2], portraits[6]), (portraits[1], portraits[7]), (portraits[2], portraits[8])]
    for a, b in links:
        (ax, ay), (bx, by) = slots[a], slots[b]
        cv.paint(cv.line([(ax + 6, ay + 7), (bx + 6, by + 7)]), "red", 0.55, outline=0.0)
    for (cx_, cy_) in ((150, 16), (24, 20), (160, 80), (60, 80)):                                           # index cards
        cv.paint(cv.rect(cx_, cy_, cx_ + 12, cy_ + 8), "cream", 0.8, outline=0.25)
        for ly in (cy_ + 3, cy_ + 5):
            cv.paint(cv.rect(cx_ + 2, ly, cx_ + 10, ly), "ink", 0.5, outline=0.0)
    # window with blinds, the desk, the reel-to-reel, the lamp, boxes of evidence
    cv.paint(cv.rect(190, 8, 250, 62), "gray", 0.5, outline=0.3)
    gl = cv.rect(193, 11, 247, 59)
    cv.paint(gl, "night", 0.3, emissive=True, outline=0.2)
    silhouette_skyline(cv, 59, 193, 247, hmin=16, hmax=40, ramp="night", lv=0.15, lit=0.3, seed=56)
    for y in range(11, 40, 3):
        cv.paint(cv.rect(193, y, 247, y + 1), "cream", 0.46, outline=0.0)
    desk = cv.poly([(150, 100), (W, 100), (W, 106), (146, 106)])
    cv.paint(cv.rect(146, 106, W - 1, H - 1), "gray", cv.vgrad(106, H, 0.36, 0.28), outline=0.3)
    cv.paint(desk, "gray", 0.5, outline=0.3)
    cv.paint(cv.rect(160, 112, 198, 126), "gray", 0.32, outline=0.2)
    cv.paint(cv.rect(176, 118, 182, 119), "silver", 0.7, outline=0.0)
    rr = cv.rect(170, 80, 226, 100)
    cv.paint(rr, "silver", cv.vgrad(80, 100, 0.62, 0.42), outline=0.3)
    for rx in (182, 214):
        reel = cv.ellipse(rx - 9, 64, rx + 9, 82)
        cv.paint(reel, "ink", 0.32, outline=0.3)
        cv.paint(cv.ellipse(rx - 3, 70, rx + 3, 76), "silver", 0.7, outline=0.2)
        for a in (0, 2.1, 4.2):
            cv.paint(cv.rect(rx + np.cos(a) * 6, 73 + np.sin(a) * 6, rx + np.cos(a) * 6, 73 + np.sin(a) * 6), "silver", 0.5, outline=0.0)
    cv.paint(cv.line([(182, 82), (190, 88), (206, 88), (214, 82)]), "ink", 0.3, outline=0.0)
    for (mx, ml) in ((180, 0.8), (194, 0.6)):
        cv.paint(cv.rect(mx, 90, mx + 8, 95), "amber", ml, emissive=True, outline=0.2)
    cv.paint(cv.rect(204, 92, 220, 94), "ink", 0.3, outline=0.0)
    cv.paint(cv.ellipse(228, 92, 246, 106) & ~cv.ellipse(231, 95, 243, 106) & cv.rect(0, 0, W, 100), "ink", 0.28, outline=0.2)   # headphones
    cv.paint(cv.ellipse(226, 96, 232, 102) | cv.ellipse(242, 96, 248, 102), "ink", 0.32, outline=0.2)
    for (cx_, cy_) in ((158, 94), (164, 96)):
        cv.paint(cv.rect(cx_, cy_, cx_ + 4, cy_ + 5), "cream", 0.8, outline=0.25)
    cv.paint(cv.poly([(150, 98), (166, 96), (170, 100), (152, 101)]), "amber", 0.6, outline=0.25)             # folders
    cv.paint(cv.line([(248, 100), (250, 70), (236, 58)], width=2), "ink", 0.35, outline=0.2)                 # gooseneck lamp
    cv.paint(cv.poly([(226, 60), (240, 54), (244, 62), (232, 68)]), "ink", 0.4, outline=0.3)
    cv.paint(cv.ellipse(229, 62, 239, 68), "amber", 0.95, emissive=True, outline=0.0)
    for k, (bx, by, bw, bh) in enumerate(((2, 112, 44, 30), (6, 92, 36, 20), (40, 118, 34, 24))):
        cv.paint(cv.rect(bx, by, bx + bw, by + bh), "wood", 0.5 - k * 0.04, outline=0.3)
        cv.paint(cv.rect(bx, by, bx + bw, by + 3), "wood", 0.58, outline=0.2)
    cv.paint(text(cv, "EVIDENCE", 6, 124, 1), "ink", 0.3, outline=0.0)
    # the Fed, back to us: white shirt, rolled sleeves, shoulder holster
    man(cv, 96, 158, 92, coat="cream", lv=0.62, hat=None, hair="wood", hair_lv=0.35, long_coat=False, back=True,
        legs="gray", hands=None, rim=1)
    for s_ in (-1, 1):
        cv.paint(cv.line([(96 + s_ * 12, 84), (96 - s_ * 8, 110)], width=2), "wood", 0.3, outline=0.0)
    cv.paint(cv.rect(80, 102, 86, 112), "wood", 0.25, outline=0.25)
    cv.paint(cv.ellipse(108, 100, 118, 112), "skinL", 0.4, outline=0.3)                                     # hand on the hip
    cv.light(232, 70, 110, 0.9, gamma=1.3)
    cv.light(90, 50, 120, 0.3)
    img = cv.render(transparent_bg=False)
    # pin the photos (cast portraits) and the city map onto the board
    base = img.copy()
    pdir = "out/portraits"
    for k, (x, y) in slots.items():
        if k == "?":
            ph = Image.new("RGBA", (12, 15), (40, 40, 46, 255))
            d = ImageDraw.Draw(ph); d.ellipse((3, 2, 8, 8), fill=(20, 20, 24, 255)); d.rectangle((2, 9, 9, 14), fill=(20, 20, 24, 255))
            d.text((4, 2), "?", fill=(220, 210, 180, 255))
        else:
            src = Image.open(os.path.join(pdir, f"{k}.png")).convert("RGBA").crop((14, 4, 50, 49))
            ph = src.resize((12, 15), Image.LANCZOS)
        frame = Image.new("RGBA", (14, 18), (236, 228, 205, 255))
        frame.paste(ph, (1, 1))
        base.alpha_composite(frame, (int(x), int(y)))
        base.putpixel((int(x) + 7, int(y)), (200, 50, 50, 255))
    cmap = Image.open("out/city/city_map.png").convert("RGBA").resize((40, 29), Image.LANCZOS)
    base.alpha_composite(Image.new("RGBA", (42, 31), (236, 228, 205, 255)), (128, 50))
    base.alpha_composite(cmap, (129, 51))
    p = Post(base)
    p.glow(232, 80, 80, (255, 200, 120), 0.2)
    p.glow(220, 35, 50, (110, 140, 220), 0.1)
    return p.palettize()


def chapter_end():
    cv = new(0.45)
    sky = cv.rect(0, 0, W - 1, 88)
    cv.paint(sky, "night", cv.vgrad(0, 46, 0.38, 0.6), emissive=True, outline=0.0, dither=0.8)
    cv.paint(cv.rect(0, 22, W - 1, 88), "pink", cv.vgrad(22, 70, 0.02, 0.4), emissive=True, outline=0.0, dither=0.9)
    cv.paint(cv.rect(0, 22, W - 1, 40) & (((cv.xx + cv.yy).astype(int) % 2) == 0), "night", cv.vgrad(22, 40, 0.58, 0.62), emissive=True, outline=0.0)
    cv.paint(cv.rect(0, 62, W - 1, 88), "amber", cv.vgrad(62, 88, 0.5, 0.82), emissive=True, outline=0.0, dither=0.8)
    for (cx_, cy_, cw) in ((60, 34, 60), (190, 26, 80), (120, 50, 70), (230, 56, 40)):                       # long thin clouds
        cl = cv.ellipse(cx_ - cw / 2, cy_ - 2, cx_ + cw / 2, cy_ + 2)
        cv.paint(cl, "pink", 0.5, emissive=True, outline=0.0, dither=0.6)
        cv.detail(cl & cv.rect(0, cy_ + 1, W, H), ramp="amber", level=0.7)
    cv.paint(cv.ellipse(160, 72, 182, 94), "cream", 0.95, emissive=True, outline=0.0)                       # sun
    silhouette_skyline(cv, 88, 0, W, hmin=10, hmax=42, ramp="night", lv=0.1, lit=0.12, seed=61)
    cv.paint(cv.rect(222, 46, 226, 70), "ink", 0.2, emissive=True, outline=0.0)
    cv.paint(text(cv, "HOTEL", 223, 47, 1) & cv.rect(0, 0, W, 0), "pink", 0.5, emissive=True, outline=0.0)
    for i, ch in enumerate("HOTEL"):
        cv.paint(text(cv, ch, 223, 48 + i * 6, 1), "pink", 0.55, emissive=True, outline=0.0)
    crane = cv.line([(18, 88), (22, 50)], width=2) | cv.line([(4, 52), (58, 46)], width=2) | cv.line([(52, 47), (52, 66)])
    cv.paint(crane, "ink", 0.14, emissive=True, outline=0.0)
    water = cv.rect(0, 89, W - 1, 122)
    cv.paint(water, "night", cv.vgrad(89, 122, 0.3, 0.16), emissive=True, outline=0.0, dither=0.8)
    cv.paint(cv.rect(0, 89, W - 1, 100) & (((cv.xx + cv.yy).astype(int) % 2) == 0), "pink", cv.vgrad(89, 100, 0.32, 0.12), emissive=True, outline=0.0)
    for k, y in enumerate(range(90, 122, 2)):
        w_ = 3 + k
        for x in range(160 - w_, 182 + w_, 3 + k % 3):
            if (x + k * 7) % 5 < 3:
                cv.paint(cv.rect(x, y, x + 1 + (k % 2), y), "amber" if k > 3 else "cream", 0.8 - k * 0.02, emissive=True, outline=0.0)
        cv.detail(cv.rect(0, y, W - 1, y) & water & ((cv.xx.astype(int) + k * 13) % 17 < 6), add=0.06)
    cv.paint(cv.poly([(70, 104), (96, 104), (92, 108), (74, 108)]) | cv.rect(80, 98, 82, 104), "ink", 0.15, emissive=True, outline=0.0)  # boat
    pier = cv.rect(0, 122, W - 1, H - 1)
    cv.paint(pier, "wood", cv.vgrad(122, H, 0.2, 0.3), outline=0.0)
    for y in range(124, H, 5):
        cv.detail(cv.rect(0, y, W - 1, y), add=-0.08)
    cv.paint(cv.rect(0, 122, W - 1, 123), "wood", 0.42, outline=0.0)
    for bx in (12, 240):
        cv.paint(cv.rrect(bx - 4, 116, bx + 4, 130, 3), "ink", 0.25, outline=0.3)
    car_side(cv, 26, 141, 90, "ink", 0.26, facing=1, lights=False)
    man(cv, 150, 141, 58, sil=True, hat="fedora", rim=1, long_coat=True)
    for (gx, gy) in ((62, 22), (74, 18), (206, 40)):
        cv.paint(cv.line([(gx - 3, gy - 1), (gx, gy + 1), (gx + 3, gy - 1)]), "ink", 0.2, emissive=True, outline=0.0)
    cv.light(171, 82, 150, 0.5, gamma=1.2)
    p = Post(cv.render(transparent_bg=False))
    p.glow(171, 84, 120, (255, 170, 90), 0.3)
    p.glow(171, 84, 40, (255, 230, 180), 0.3)
    return p.palettize()


SCENES = {"origin_kid": origin_kid, "origin_heir": origin_heir, "origin_exile": origin_exile, "origin_veteran": origin_veteran,
          "origin_debtor": origin_debtor, "ceremony": ceremony, "sitdown": sitdown, "raid": raid,
          "war": war, "newspaper": newspaper, "strike_force": strike_force, "chapter_end": chapter_end}


USES = {
    "origin_kid": ("origin", "The Kid: the cab stand on Ash Street at night; the crew by the door, you with the errand bag."),
    "origin_heir": ("origin", "The Heir: your father's bakery the morning after; police tape, a fallen hat, you with your back to us."),
    "origin_exile": ("origin", "The Exile: the prison gate in 1972; a man in a 1947 suit walks out, Kid Banks waits by the car."),
    "origin_veteran": ("origin", "The Veteran: the funeral in the rain; umbrellas around the casket, the soldier standing apart."),
    "origin_debtor": ("origin", "The Debtor: the kitchen at night; your father with his face in his hands, a shadow behind the door glass."),
    "ceremony": ("beat", "Beat 7, the ceremony: the holy card burning in your hands, the men around the candle."),
    "sitdown": ("beat", "Beat 11, the sit-down on neutral ground: the long table in a restaurant back room."),
    "raid": ("beat", "Beat 10, the first big raid: police cars, flashlights and rain outside the social club."),
    "war": ("beat", "Beat 9, the war for the Flats: the crew gone to the mattresses; a car burns outside, the map of the Flats on the wall."),
    "newspaper": ("news", "News cards: the morning paper on the desk. Write the headline in the blank band (headline rect)."),
    "strike_force": ("beat", "Beat 12, the hook: the federal strike force's surveillance board, a reel-to-reel and the Fed."),
    "chapter_end": ("chapter", "End of Chapter 1: dawn over Port Haven harbor, your car on the pier."),
}


def run(keys=None):
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    os.makedirs("out/scenes", exist_ok=True)
    for k, fn in SCENES.items():
        if keys and k not in keys:
            continue
        im = fn()
        im.save(f"out/scenes/{k}.png")
        upscale(im, 3).save(f"out/scenes/{k}_x3.png")
        print("scene", k)
    meta = {k: {"w": W, "h": H, "use": USES[k][0], "desc": USES[k][1]} for k in SCENES}
    meta["newspaper"]["headline"] = [38, 40, 182, 18]
    meta["newspaper"]["headlineNote"] = "x, y, w, h in scene pixels; draw the headline in ink (#1f2029) centred, max 2 lines"
    json.dump(meta, open("out/scenes/scenes.json", "w"), indent=1)
    sheet = Image.new("RGBA", (3 * 258 + 2, 4 * 146 + 2), (0, 0, 0, 255))
    for i, k in enumerate(SCENES):
        if os.path.exists(f"out/scenes/{k}.png"):
            sheet.paste(Image.open(f"out/scenes/{k}.png"), (2 + (i % 3) * 258, 2 + (i // 3) * 146))
    upscale(sheet, 2).save("out/scenes_sheet_x2.png")
    return meta


if __name__ == "__main__":
    run(sys.argv[1:] or None)
