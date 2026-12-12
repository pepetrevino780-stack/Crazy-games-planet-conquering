"""layouts.py — reference mockups of the UI in both orientations (docs only, not game assets).

    docs/layout_landscape.png        desktop, 1280 x 720 CSS px: the Desk with a visit open
    docs/layout_phone_portrait.png   a 390 x 844 phone, drawn x2: Title, Desk with a visit, City with a place panel
    docs/layout_phone_landscape.png  the same phone turned, 844 x 390, drawn x2: the Desk with the visit in the right column

Everything is drawn from the real art (office, extras, visitor, hand, city map, map sprites, icons, portraits, the
portrait title background, the logo) and the UI palette and fonts of SPEC §15.3 (Press Start 2P, VT323 from
assets/fonts). Pixel art is placed at integer scales only, exactly as the game must do it (SPEC §15.2).
Run after the other generators:  python3 layouts.py
"""
import glob, json, os
from PIL import Image, ImageDraw, ImageFont
from pixelkit import upscale

os.chdir(os.path.dirname(os.path.abspath(__file__)))
FONT_DIRS = [os.environ.get("FONT_DIR", ""), "../../assets/fonts", "fonts"]
FD = next(d for d in FONT_DIRS if d and os.path.exists(os.path.join(d, "VT323-Regular.ttf")))
DATA = next(d for d in (os.environ.get("KIT_DATA", ""), "../../data", "/home/claude/a-friend-of-ours-build-kit/data") if d and os.path.exists(d))
FELT, DFELT, GOLD, CREAM, OX, NAVY, INK, WARN = "#1f5a3e", "#16352a", "#d4a64a", "#efe3c2", "#7a2e22", "#1b2238", "#0b0b0b", "#c9583c"
GREEN, RED, DIM = "#6fbf73", "#e0614a", "#8c8676"


def font(name, px):
    return ImageFont.truetype(os.path.join(FD, "PressStart2P-Regular.ttf" if name == "p2p" else "VT323-Regular.ttf"), px)


class UI:
    """Draws in CSS px; S = image px per CSS px."""
    def __init__(self, w, h, S, bg=INK):
        self.S = S
        self.im = Image.new("RGBA", (w * S, h * S), bg)
        self.d = ImageDraw.Draw(self.im)
        self.d.fontmode = "1"

    def r(self, *v):
        return [int(round(a * self.S)) for a in v]

    def box(self, x, y, w, h, fill, border=INK, bw=3, bevel=True):
        x0, y0, x1, y1 = self.r(x, y, x + w, y + h)
        b = max(1, int(bw * self.S))
        self.d.rectangle([x0, y0, x1 - 1, y1 - 1], fill=border)
        self.d.rectangle([x0 + b, y0 + b, x1 - 1 - b, y1 - 1 - b], fill=fill)
        if bevel:
            k = max(1, self.S)
            self.d.rectangle([x0 + b, y0 + b, x1 - 1 - b, y0 + b + k - 1], fill=shade(fill, 1.25))
            self.d.rectangle([x0 + b, y1 - b - k, x1 - 1 - b, y1 - 1 - b], fill=shade(fill, 0.7))

    def t(self, x, y, s, f="vt", px=16, fill=CREAM, anchor="la"):
        self.d.text(self.r(x, y), s, font=font(f, int(px * self.S)), fill=fill, anchor=anchor)

    def art(self, img, x, y, scale):
        """Pixel art at an integer scale of IMAGE px (= CSS scale x S)."""
        im = upscale(img.convert("RGBA"), scale) if scale > 1 else img.convert("RGBA")
        self.im.alpha_composite(im, tuple(self.r(x, y)))

    def bar(self, x, y, w, h, frac, color, segs=10):
        self.box(x, y, w, h, "#0f0f12", bw=1, bevel=False)
        sw = (w - 2) / segs
        for i in range(segs):
            if (i + 0.5) / segs <= frac:
                x0, y0, x1, y1 = self.r(x + 1 + i * sw + 0.5, y + 1.5, x + 1 + (i + 1) * sw - 0.5, y + h - 1.5)
                self.d.rectangle([x0, y0, x1 - 1, y1 - 1], fill=color)


def shade(hexc, k):
    c = tuple(int(hexc[i:i + 2], 16) for i in (1, 3, 5))
    return tuple(max(0, min(255, int(v * k))) for v in c)


O = "out"
ICON = lambda k: Image.open(f"{O}/icons/{k}.png")
PORTRAIT = lambda k: Image.open(f"{O}/portraits/{k}.png")
LOGO = Image.open(f"{O}/ui/logo.png")


def office_composite(visitor="doyle", extras=("item_family_portrait", "item_hifi_stereo", "pet_parrot", "pet_dobermans")):
    bg = Image.open(f"{O}/office_bg.png").convert("RGBA")
    metas = {os.path.basename(p)[7:-5]: json.load(open(p)) for p in glob.glob(f"{O}/office_extras/office_*.json") if "fg_oak" not in p}
    for k in sorted(extras, key=lambda k: metas[k]["z"]):
        m = metas[k]
        if m["layer"] == "bg":
            bg.alpha_composite(Image.open(f"{O}/office_extras/office_{k}.png"), (m["x"], m["y"]))
    bg.alpha_composite(Image.open(f"{O}/seated/{visitor}.png").convert("RGBA"), (160, 92))
    bg.alpha_composite(Image.open(f"{O}/office_fg.png").convert("RGBA"))
    bg.alpha_composite(Image.open(f"{O}/player/hands_demo.png").convert("RGBA"))
    return bg


def player_face():
    import creator
    sheet = Image.open(f"{O}/player/portrait_parts.png")
    idx = json.load(open(f"{O}/player/portrait_parts.json"))
    look = creator.portrait_look("man", 3, "oval", "feathered", "darkbrown", "street", stubble=True)
    p = Image.open(f"{O}/player/bg_portrait.png").convert("RGBA")
    p.alpha_composite(creator.compose(sheet, idx["parts"], (64, 64), look, idx["order"]))
    return p.crop((18, 10, 46, 38)).resize((10, 10), Image.LANCZOS)


def city_composite():
    city = Image.open(f"{O}/city/city_map.png").convert("RGBA")
    tint = Image.new("RGBA", city.size, (0, 0, 0, 0)); td = ImageDraw.Draw(tint)
    owners = {(1, 3): (212, 166, 74), (0, 4): (212, 166, 74), (5, 2): (70, 110, 200), (6, 2): (70, 110, 200), (6, 3): (70, 110, 200),
              (0, 0): (40, 130, 80), (1, 0): (40, 130, 80), (2, 0): (40, 130, 80), (7, 3): (130, 90, 50), (7, 4): (130, 90, 50)}
    for (bx, by), col in owners.items():
        td.rectangle([bx * 48 + 1, by * 56 + 1, bx * 48 + 46, by * 56 + 54], fill=col + (52,), outline=col + (200,))
    city.alpha_composite(tint)
    places = json.load(open(os.path.join(DATA, "city.json")))["places"]
    for p in places:
        ic = Image.open(f"{O}/icons/place_{p['id']}.png").convert("RGBA")
        city.alpha_composite(ic, (p["pos"][0] - 8, p["pos"][1] - 8))
    at = json.load(open(f"{O}/map/map_sprites.json")); sh = Image.open(f"{O}/map/map_sprites.png")
    def put(key, x, y, fi=0):
        f = at["sprites"][key]["frames"][fi]; ax, ay = at["sprites"][key]["anchor"]
        city.alpha_composite(sh.crop((f[0], f[1], f[0] + f[2], f[1] + f[3])), (x - ax, y - ay))
    put("police_e", 196, 113); put("car_red_n", 191, 150); put("taxi_w", 100, 169); put("car_cream_s", 143, 60)
    ring = sh.crop(tuple(at["sprites"]["marker_player_ring"]["frames"][0][i] + (0 if i < 2 else at["sprites"]["marker_player_ring"]["frames"][0][i - 2]) for i in range(4)))
    face = player_face()
    city.alpha_composite(face, (60 - 5, 196 - 5)); city.alpha_composite(ring, (60 - 8, 196 - 8))
    return city


def top_bar(ui, x, y, w, rows=1):
    ui.box(x, y, w, 40 if rows == 1 else 78, DFELT, bw=2)
    meters = [("meter_fear", 0.4, WARN), ("meter_respect", 0.6, GOLD), ("meter_greed", 0.2, GREEN), ("meter_anxiety", 0.3, "#b48ad6")]
    police = [("meter_cops", 0.42), ("meter_vice", 0.61), ("meter_da", 0.12), ("meter_feds", 0.05)]
    if rows == 1:
        cx = x + 10
        for k, f_, col in meters:
            ui.art(ICON(k), cx, y + 12, ui.S); ui.bar(cx + 20, y + 15, 46, 10, f_, col); cx += 74
        cx += 8
        for k, f_ in police:
            ui.art(ICON(k), cx, y + 12, ui.S); ui.bar(cx + 20, y + 15, 34, 10, f_, RED if f_ > 0.5 else "#8fa7d6", segs=5); cx += 60
        gear(ui, x + w - 30, y + 9)
    else:
        cx = x + 8
        for k, f_, col in meters:
            ui.art(ICON(k), cx, y + 10, ui.S); ui.bar(cx + 19, y + 13, 66, 10, f_, col); cx += 93
        cx = x + 8
        for k, f_ in police:
            ui.art(ICON(k), cx, y + 46, ui.S); ui.bar(cx + 19, y + 49, 40, 10, f_, RED if f_ > 0.5 else "#8fa7d6", segs=5); cx += 66
        for i, k in enumerate(("sunny", "velvet")):
            p = PORTRAIT(k).crop((14, 4, 50, 40)).resize((18, 18), Image.LANCZOS)
            ui.art(p, x + w - 92 + i * 24, y + 44, ui.S)
        gear(ui, x + w - 30, y + 44)


def gear(ui, x, y):
    ui.box(x, y, 22, 22, NAVY, bw=2)
    ui.t(x + 11, y + 12, "*", "p2p", 12, GOLD, "mm")


def tabs(ui, x, y, w, active="DESK", h=48):
    names = ["DESK", "CITY", "CREW", "HQ"]
    tw = w / 4
    for i, n in enumerate(names):
        ui.box(x + i * tw, y, tw, h, GOLD if n == active else NAVY, bw=2)
        ui.t(x + i * tw + tw / 2, y + h / 2 + 1, n, "p2p", 8 if ui.S > 1 else 12, INK if n == active else CREAM, "mm")


def visit_panel(ui, x, y, w, h, portrait_scale):
    ui.box(x, y, w, h, NAVY, bw=3)
    ps = 64 * portrait_scale // ui.S
    ui.box(x + 8, y + 8, ps + 6, ps + 6, INK, bw=1, bevel=False)
    ui.art(PORTRAIT("doyle"), x + 11, y + 11, portrait_scale)
    tx = x + ps + 22
    ui.t(tx, y + 12, "OFFICER PAT DOYLE", "p2p", 8, GOLD)
    lines = ['"Nice little operation, pal." Doyle', 'taps his badge. "Be a shame if the', 'precinct noticed. Two hundred a', "week and I'm half blind.\""]
    if w - ps - 30 > 420:
        lines = ['"Nice little operation, pal." Doyle taps his badge.', '"Be a shame if the precinct noticed.', "Two hundred a week and I'm half blind.\""]
    for i, ln in enumerate(lines):
        ui.t(tx, y + 26 + i * 16, ln, "vt", 18, CREAM)
    return y + max(ps + 20, 30 + len(lines) * 16)


def options(ui, x, y, w, bh=44, gap=6):
    opts = [("PAY HIM", [("meter_cops", "v", GREEN), ("meter_cash", "v", RED)]),
            ("REFUSE", [("meter_cops", "^", RED), ("meter_respect", "^", GREEN)]),
            ("TELL THE FAMILY", [("meter_respect", "^", GREEN), ("meter_fear", "v", RED)])]
    for i, (lab, eff) in enumerate(opts):
        yy = y + i * (bh + gap)
        ui.box(x, yy, w, bh, FELT, bw=2)
        ui.t(x + 12, yy + bh / 2 + 1, f"{i + 1}  {lab}", "p2p", 8, CREAM, "lm")
        ex = x + w - 18 - len(eff) * 34
        for k, ar, col in eff:
            ui.art(ICON(k), ex, yy + bh / 2 - 8, ui.S)
            tx_, ty_ = ui.r(ex + 20, yy + bh / 2)
            k_ = 4 * ui.S
            pts = [(tx_, ty_ + k_), (tx_ + 2 * k_, ty_ + k_), (tx_ + k_, ty_ - k_)] if ar == "^" else [(tx_, ty_ - k_), (tx_ + 2 * k_, ty_ - k_), (tx_ + k_, ty_ + k_)]
            ui.d.polygon(pts, fill=col)
            ex += 34
    return y + 3 * (bh + gap)


def biz_rows(ui, x, y, w, rows, rh=56, compact=False):
    data = [("biz_protection", "PROTECTION ROUTE", "12 owned · +$1.8/s", "$97", True),
            ("biz_numbers", "NUMBERS SPOT", "5 owned · +$4.5/s", "$243", True),
            ("biz_bar", "BAR & GRILL", "1 owned · +$9/s", "$1.7K", True),
            ("biz_social_club", "SOCIAL CLUB", "Get made first", "LOCKED", False),
            ("biz_nightclub", "NIGHTCLUB", "Become a capo", "LOCKED", False)]
    for i, (ic, name, sub, cost, ok) in enumerate(data[:rows]):
        yy = y + i * (rh + 4)
        ui.box(x, yy, w, rh, DFELT if ok else "#1a1a1e", bw=2)
        ui.art(ICON(ic), x + 8, yy + (rh - 32) / 2, ui.S)
        ui.t(x + 48, yy + 10, name, "p2p", 8, CREAM if ok else DIM)
        ui.t(x + 48, yy + 24, sub, "vt", 18, GREEN if ok else DIM)
        bw_ = 92
        ui.box(x + w - bw_ - 8, yy + (rh - 34) / 2, bw_, 34, GOLD if ok else "#2a2a30", bw=2)
        ui.t(x + w - bw_ / 2 - 8, yy + rh / 2 + 1, ("BUY " if ok else "") + cost, "p2p", 8, INK if ok else DIM, "mm")


def cash_box(ui, x, y, w, h, big=24):
    ui.box(x, y, w, h, DFELT, bw=3)
    ui.art(ICON("meter_cash"), x + 10, y + 12, ui.S * (2 if big >= 24 else 1))
    ui.t(x + (48 if big >= 24 else 30), y + 10, "$12.4K", "p2p", big, GOLD)
    ui.t(x + (48 if big >= 24 else 30), y + 14 + big, "+$56/s", "p2p", 8, GREEN)
    if h > 70:
        ui.t(x + 48, y + 30 + big, "Wages $180/day", "vt", 18, CREAM)


def news_box(ui, x, y, w, h, small=False):
    ui.box(x, y, w, h, CREAM, bw=3)
    ui.t(x + 10, y + 8, "PORT HAVEN HERALD", "vt", 16, INK)
    ui.t(x + 10, y + 26, "VICE RAIDS CLUB" if small else "VICE RAIDS CLUB ON 5TH", "p2p", 8, OX)
    if small:
        ui.t(x + 10, y + 38, "ON 5TH", "p2p", 8, OX)


def phone_frame(ui, w, h, landscape=False):
    """Status bar / notch and home indicator, to show the safe areas."""
    d = ui.d
    if not landscape:
        x0, y0, x1, y1 = ui.r(0, 0, w, 47); d.rectangle([x0, y0, x1, y1], fill="#000000")
        nx0, ny0, nx1, ny1 = ui.r(w / 2 - 62, 10, w / 2 + 62, 36); d.rounded_rectangle([nx0, ny0, nx1, ny1], radius=int(13 * ui.S), fill="#111114")
        ui.t(30, 24, "9:41", "vt", 18, "#ffffff", "lm")
        hx0, hy0, hx1, hy1 = ui.r(w / 2 - 67, h - 13, w / 2 + 67, h - 8); d.rounded_rectangle([hx0, hy0, hx1, hy1], radius=int(3 * ui.S), fill="#d8d8d8")
    else:
        x0, y0, x1, y1 = ui.r(0, 0, 47, h); d.rectangle([x0, y0, x1, y1], fill="#000000")
        nx0, ny0, nx1, ny1 = ui.r(10, h / 2 - 62, 36, h / 2 + 62); d.rounded_rectangle([nx0, ny0, nx1, ny1], radius=int(13 * ui.S), fill="#111114")
        hx0, hy0, hx1, hy1 = ui.r(w / 2 - 67, h - 9, w / 2 + 67, h - 5); d.rounded_rectangle([hx0, hy0, hx1, hy1], radius=int(3 * ui.S), fill="#d8d8d8")


def round_corners(im, r):
    m = Image.new("L", im.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, im.width - 1, im.height - 1], radius=r, fill=255)
    out = Image.new("RGBA", im.size, (0, 0, 0, 0)); out.paste(im, (0, 0), m)
    return out


# ------------------------------------------------------------------ desktop landscape 1280 x 720
def desktop():
    ui = UI(1280, 720, 1)
    ui.box(0, 0, 1280, 64, DFELT, bw=3)
    ui.art(LOGO, 14, 20, 1)
    cx = 346
    for k, f_, col in (("meter_fear", 0.4, WARN), ("meter_respect", 0.6, GOLD), ("meter_greed", 0.2, GREEN), ("meter_anxiety", 0.3, "#b48ad6")):
        ui.art(ICON(k), cx, 16, 2); ui.bar(cx + 36, 24, 56, 14, f_, col); cx += 104
    for i, k in enumerate(("sunny", "velvet")):
        ui.art(PORTRAIT(k).crop((14, 4, 50, 40)), cx + 4 + i * 42, 14, 1)
    cx += 96
    for k, f_ in (("meter_cops", 0.42), ("meter_vice", 0.61), ("meter_da", 0.12), ("meter_feds", 0.05)):
        ui.art(ICON(k), cx, 16, 2); ui.bar(cx + 36, 24, 40, 14, f_, RED if f_ > 0.5 else "#8fa7d6", segs=5); cx += 86
    gear(ui, 1240, 20)
    ui.box(8, 70, 776, 568, INK, bw=3, bevel=False)
    ui.art(office_composite(), 12, 74, 2)
    yb = visit_panel(ui, 22, 420, 748, 210, 1)
    options(ui, 104, 520, 660, bh=34, gap=4)
    cash_box(ui, 792, 70, 480, 104)
    news_box(ui, 792, 180, 480, 58)
    ui.box(792, 244, 480, 36, NAVY, bw=2)
    ui.t(804, 263, "BUSINESSES", "p2p", 8, GOLD, "lm")
    for i, lab in enumerate(("x1", "x10", "MAX")):
        ui.box(1100 + i * 56, 248, 50, 28, GOLD if i == 0 else DFELT, bw=2)
        ui.t(1125 + i * 56, 263, lab, "p2p", 8, INK if i == 0 else CREAM, "mm")
    biz_rows(ui, 792, 286, 480, 5, rh=66)
    tabs(ui, 8, 646, 1264, "DESK", h=66)
    return ui.im


# ------------------------------------------------------------------ phone portrait 390 x 844 (x2)
def phone_title():
    W_, H_ = 390, 844; ui = UI(W_, H_, 2)
    bg = Image.open(f"{O}/ui/title_bg_portrait.png").convert("RGBA")
    sc = 3                                                                 # smallest integer scale that covers 780 x 1688
    big = upscale(bg, sc); ox, oy = (big.width - W_ * 2) // 2, (big.height - H_ * 2) // 2
    ui.im.alpha_composite(big.crop((ox, oy, ox + W_ * 2, oy + H_ * 2)))
    ui.art(LOGO, (W_ - LOGO.width) / 2, 150, 2)
    ui.t(W_ / 2, 196, "PORT HAVEN · 1972", "vt", 20, CREAM, "mm")
    for i, lab in enumerate(("CONTINUE", "NEW GAME", "SETTINGS")):
        ui.box(40, 600 + i * 62, W_ - 80, 50, GOLD if i == 0 else NAVY, bw=3)
        ui.t(W_ / 2, 626 + i * 62, lab, "p2p", 12, INK if i == 0 else CREAM, "mm")
    phone_frame(ui, W_, H_)
    return round_corners(ui.im, 80)


def phone_desk():
    W_, H_ = 390, 844; ui = UI(W_, H_, 2)
    top_bar(ui, 0, 47, W_, rows=2)
    ui.box(0, 125, W_, 288, "#2a1414", bw=0, bevel=False)
    ui.art(office_composite(), 3, 129, 2)
    y = visit_panel(ui, 4, 413, W_ - 8, 260, 2)
    options(ui, 10, 506, W_ - 20, bh=44, gap=6)
    cash_box(ui, 4, 664, 186, 62, big=16)
    news_box(ui, 196, 664, 190, 62, small=True)
    biz_rows(ui, 4, 730, W_ - 8, 1, rh=52)
    tabs(ui, 0, 762, W_, "DESK")
    ui.box(0, 810, W_, 34, INK, bw=0, bevel=False)
    phone_frame(ui, W_, H_)
    return round_corners(ui.im, 80)


def phone_city():
    W_, H_ = 390, 844; ui = UI(W_, H_, 2)
    top_bar(ui, 0, 47, W_, rows=2)
    ui.box(0, 125, W_, 288, "#101420", bw=0, bevel=False)
    ui.art(city_composite(), 3, 129, 2)
    d = ui.d
    cx, cy = ui.r(3 + 85, 129 + 179)                                       # 44 x 44 hit area around a 16 px marker
    hr = 22 * ui.S
    d.ellipse([cx - hr, cy - hr, cx + hr, cy + hr], outline=GOLD, width=2)
    ui.box(4, 418, W_ - 8, 36, NAVY, bw=2)
    ui.t(14, 437, "THE FLATS  ·  YOU HOLD 2 OF 13 BLOCKS", "p2p", 8, CREAM, "lm")
    ui.box(0, 460, W_, 300, DFELT, bw=3)
    hx0, hy0, hx1, hy1 = ui.r(W_ / 2 - 24, 466, W_ / 2 + 24, 470); d.rectangle([hx0, hy0, hx1, hy1], fill=DIM)
    ui.art(ICON("place_cab_stand"), 14, 482, 4)
    ui.t(86, 486, "ASH STREET CAB STAND", "p2p", 8, GOLD)
    ui.t(86, 502, "The Flats · your block", "vt", 18, GREEN)
    ui.t(86, 520, "Drivers hear everything.", "vt", 20, CREAM)
    for i, (lab, sub) in enumerate((("VISIT", "Who's around today?"), ("HIRE MUSCLE", "$500 · +3 soldiers"), ("HIRE AN EARNER", "$2,000 · +25% on one racket"))):
        yy = 552 + i * 62
        ui.box(14, yy, W_ - 28, 54, GOLD if i == 0 else FELT, bw=2)
        ui.t(28, yy + 18, lab, "p2p", 8, INK if i == 0 else CREAM)
        ui.t(28, yy + 34, sub, "vt", 18, INK if i == 0 else CREAM)
    ui.box(W_ - 46, 476, 32, 32, NAVY, bw=2); ui.t(W_ - 30, 493, "X", "p2p", 8, CREAM, "mm")
    tabs(ui, 0, 762, W_, "CITY")
    ui.box(0, 810, W_, 34, INK, bw=0, bevel=False)
    phone_frame(ui, W_, H_)
    return round_corners(ui.im, 80)


# ------------------------------------------------------------------ phone landscape 844 x 390 (x2)
def phone_landscape():
    W_, H_ = 844, 390; ui = UI(W_, H_, 2)
    L = 47                                                                 # safe-area inset on the notch side
    top_bar(ui, L, 0, W_ - L, rows=1)
    ui.box(L, 40, 392, 306, "#2a1414", bw=0, bevel=False)
    ui.art(office_composite(), L + 4, 52, 2)
    rx = L + 396; rw = W_ - rx - 4
    visit_panel(ui, rx, 42, rw, 302, 1)
    options(ui, rx + 8, 150, rw - 16, bh=44, gap=6)
    ui.t(rx + 8, 318, "Cash $12.4K  +$56/s", "p2p", 8, GOLD)
    tabs(ui, L, 346, W_ - L, "DESK", h=40)
    phone_frame(ui, W_, H_, landscape=True)
    return round_corners(ui.im, 80)


def label_sheet(panels, title, sub, gap=60):
    hdr = ImageFont.truetype(os.path.join(FD, "PressStart2P-Regular.ttf"), 32)
    sm = ImageFont.truetype(os.path.join(FD, "VT323-Regular.ttf"), 40)
    W_ = sum(p.width for p, _ in panels) + gap * (len(panels) + 1)
    W_ = max(W_, int(hdr.getlength(title)) + 2 * gap, int(sm.getlength(sub)) + 2 * gap, *[int(sm.getlength(c)) + 2 * gap for _, c in panels])
    H_ = max(p.height for p, _ in panels) + 230
    sh = Image.new("RGBA", (W_, H_), (14, 14, 18, 255)); d = ImageDraw.Draw(sh); d.fontmode = "1"
    d.text((gap, 40), title, font=hdr, fill=GOLD); d.text((gap, 96), sub, font=sm, fill=DIM)
    x = gap
    for p, cap in panels:
        sh.alpha_composite(p, (x, 170)); d.text((x, 180 + p.height), cap, font=sm, fill=CREAM); x += p.width + gap
    return sh


if __name__ == "__main__":
    os.makedirs("out/layouts", exist_ok=True)
    dsk = desktop()
    s = label_sheet([(dsk, "Desk in a desktop browser (1280 x 720 CSS px): the visit opens over the office.")],
                    "A FRIEND OF OURS · LANDSCAPE", "Two columns. The office art sits at the largest integer scale that fits (here x2).")
    s.convert("RGB").save("out/layouts/layout_landscape.png")
    pt = [(phone_title(), "Title: portrait background, logo, buttons"), (phone_desk(), "Desk: scene full width, visit below it"),
          (phone_city(), "City: map full width, place panel as a sheet")]
    s = label_sheet(pt, "A FRIEND OF OURS · PHONE PORTRAIT (390 x 844, drawn x2)",
                    "One column. Safe areas kept clear (notch, home bar). Art at integer scales; 44 px touch targets.")
    s.convert("RGB").save("out/layouts/layout_phone_portrait.png")
    s = label_sheet([(phone_landscape(), "Desk on a phone turned sideways: the visit takes the right column, the office stays in view.")],
                    "A FRIEND OF OURS · PHONE LANDSCAPE (844 x 390, drawn x2)", "Short screens: compact top bar, no news box, the dialogue never covers the scene.")
    s.convert("RGB").save("out/layouts/layout_phone_landscape.png")
    print("layouts done")


# ------------------------------------------------------------------ racket strips (Cookie Clicker-style), art pass 4
def _strips():
    import strips as S_
    sheet = Image.open(f"{O}/strips/sheet.png").convert("RGBA")
    meta = json.load(open(f"{O}/strips/sheet.atlas.json"))
    return S_, sheet, meta


def plate(ui, x, y, w, h, side="left", alpha=215):
    """Dark gradient plate so text stays readable over the strip."""
    x0, y0, x1, y1 = ui.r(x, y, x + w, y + h)
    ov = Image.new("RGBA", (x1 - x0, y1 - y0), (0, 0, 0, 0))
    px = ov.load()
    for i in range(ov.width):
        t = i / max(1, ov.width - 1)
        a = int(alpha * (1 - t) ** 1.4) if side == "left" else int(alpha * t ** 1.4)
        for j in range(ov.height):
            px[i, j] = (11, 11, 14, a)
    ui.im.alpha_composite(ov, (x0, y0))


def strip_row(ui, x, y, w, rid, owned, name, sub, cost, ok=True, icon=None, tier=None, locked=None, hh=30, sh=80):
    """Store button (header bar) + the racket's street below it, Cookie Clicker style.
    Locked rackets collapse to the header bar only."""
    S_, sheet, meta = _strips()
    ui.box(x, y, w, hh, DFELT if not locked else "#1c1c22", bw=2)
    tx = x + 6
    if icon:
        ic = ICON(icon); s_ic = max(1, int((hh - 8) * ui.S) // ic.height)
        ui.art(ic, x + 4, y + (hh - ic.height * s_ic / ui.S) / 2, s_ic)
        tx = x + 8 + ic.width * s_ic / ui.S
    ui.t(tx, y + hh / 2 + 1, name, "p2p", 8, CREAM if not locked else DIM, "lm")
    if locked:
        ui.t(x + w - 8, y + hh / 2 + 1, "LOCKED · " + locked, "p2p", 8, DIM, "rm")
        return y + hh + 4
    bw_ = 92
    ui.box(x + w - bw_ - 3, y + 3, bw_, hh - 6, GOLD if ok else "#2a2a30", bw=2)
    ui.t(x + w - bw_ / 2 - 3, y + hh / 2 + 1, cost, "p2p", 8, INK if ok else DIM, "mm")
    ui.t(x + w - bw_ - 12, y + hh / 2 + 1, str(owned), "p2p", 12, GOLD, "rm")                     # big owned count
    # the street
    s = int(sh * ui.S) // 40
    native_w = int(w * ui.S) // s
    img, shown = S_.strip_image(meta, sheet, rid, owned, native_w)
    x0, y0 = ui.r(x, y + hh)
    ui.im.alpha_composite(upscale(img, s), (x0, y0))
    d = ui.d
    bx0, by0, bx1, by1 = ui.r(x, y + hh, x + w, y + hh + sh)
    d.rectangle([bx0, by0, bx1 - 1, by1 - 1], outline=INK, width=max(2, int(2 * ui.S)))
    # info chip on the sky: rate + milestone badge
    cw = 150
    ui.box(x + 4, y + hh + 4, cw, 20, INK, bw=1, bevel=False)
    cx = x + 8
    if tier is not None:
        bf = meta["frames"][f"badge_{tier}"]
        ui.art(sheet.crop((bf[0], bf[1], bf[0] + bf[2], bf[1] + bf[3])), cx, y + hh + 7, ui.S)
        ui.t(cx + 17, y + hh + 15, ["x2", "x4", "x8", "x16"][tier], "p2p", 8, GOLD, "lm"); cx += 44
    ui.t(cx, y + hh + 14, sub, "vt", 18, GREEN, "lm")
    if shown < owned:
        ui.box(x + w - 50, y + hh + sh - 24, 46, 20, INK, bw=1, bevel=False)
        ui.t(x + w - 27, y + hh + sh - 13, f"x{owned}", "p2p", 8, GOLD, "mm")
    return y + hh + sh + 6


ROWS = [("protection", 12, "PROTECTION ROUTE", "+$1.8/s", "$97", True, "biz_protection", 1, None),
        ("numbers", 8, "NUMBERS SPOT", "+$7.2/s", "$370", True, "biz_numbers", 0, None),
        ("bar", 3, "BAR & GRILL", "+$27/s", "$2.3K", False, "biz_bar", 0, None),
        ("social_club", 0, "SOCIAL CLUB", "", "", False, "biz_social_club", None, "GET MADE"),
        ("nightclub", 0, "NIGHTCLUB", "", "", False, "biz_nightclub", None, "BE A CAPO")]


def desktop_strips(operation=False):
    ui = UI(1280, 720, 1)
    ui.box(0, 0, 1280, 64, DFELT, bw=3)
    ui.art(LOGO, 14, 20, 1)
    cx = 346
    for k, f_, col in (("meter_fear", 0.4, WARN), ("meter_respect", 0.6, GOLD), ("meter_greed", 0.2, GREEN), ("meter_anxiety", 0.3, "#b48ad6")):
        ui.art(ICON(k), cx, 16, 2); ui.bar(cx + 36, 24, 56, 14, f_, col); cx += 104
    cx += 96
    for k, f_ in (("meter_cops", 0.42), ("meter_vice", 0.61), ("meter_da", 0.12), ("meter_feds", 0.05)):
        ui.art(ICON(k), cx, 16, 2); ui.bar(cx + 36, 24, 40, 14, f_, RED if f_ > 0.5 else "#8fa7d6", segs=5); cx += 86
    gear(ui, 1240, 20)
    ui.box(8, 70, 776, 568, INK, bw=3, bevel=False)
    if not operation:
        ui.art(office_composite(), 12, 74, 2)
    else:
        S_, sheet, meta = _strips()
        ui.box(12, 74, 768, 40, NAVY, bw=2)
        ui.t(24, 95, "THE OPERATION", "p2p", 12, GOLD, "lm")
        ui.t(260, 95, "+$56/s from 23 rackets", "vt", 20, GREEN, "lm")
        for i, lab in enumerate(("OFFICE", "OPERATION")):
            ui.box(560 + i * 108, 78, 102, 32, GOLD if i == 1 else DFELT, bw=2)
            ui.t(611 + i * 108, 95, lab, "p2p", 8, INK if i == 1 else CREAM, "mm")
        rows = [("protection", 12, "PROTECTION ROUTES", "+$1.8/s", 1), ("numbers", 30, "NUMBERS RUNNERS", "+$27/s", 2),
                ("bar", 3, "BARS", "+$27/s", 0), ("union_local", 18, "UNION LOCAL 117", "+$16/s", 1),
                ("cargo_hijacking", 4, "HIJACKING CREWS", "+$9/s", 0)]
        y = 118
        for rid, n, lab, sub, tier in rows:
            ui.box(12, y, 768, 22, DFELT, bw=1, bevel=False)
            bf = meta["frames"][f"badge_{tier}"]
            ui.art(sheet.crop((bf[0], bf[1], bf[0] + bf[2], bf[1] + bf[3])), 16, y + 4, 1)
            ui.t(36, y + 12, lab, "p2p", 8, CREAM, "lm")
            ui.t(560, y + 11, sub, "vt", 18, GREEN, "rm")
            ui.t(772, y + 12, str(n), "p2p", 8, GOLD, "rm")
            img, shown = S_.strip_image(meta, sheet, rid, n, 384)
            ui.art(img, 12, y + 22, 2)
            if shown < n:
                ui.box(722, y + 78, 52, 20, INK, bw=1, bevel=False); ui.t(748, y + 89, f"x{n}", "p2p", 8, GOLD, "mm")
            y += 104
    cash_box(ui, 792, 70, 480, 86)
    ui.box(792, 160, 480, 34, NAVY, bw=2)
    ui.t(804, 178, "RACKETS", "p2p", 8, GOLD, "lm")
    if not operation:
        ui.box(918, 163, 124, 28, DFELT, bw=2); ui.t(980, 178, "OPERATION", "p2p", 8, CREAM, "mm")
    for i, lab in enumerate(("x1", "x10", "MAX")):
        ui.box(1100 + i * 56, 163, 50, 28, GOLD if i == 0 else DFELT, bw=2)
        ui.t(1125 + i * 56, 178, lab, "p2p", 8, INK if i == 0 else CREAM, "mm")
    yy = 198
    for (rid, n, name, sub, cost, ok, ic, tier, lock) in ROWS:
        yy = strip_row(ui, 792, yy, 480, rid, n, name, sub, cost, ok, ic, tier, lock)
    tabs(ui, 8, 646, 1264, "DESK", h=66)
    return ui.im


def phone_strips():
    W_, H_ = 390, 844; ui = UI(W_, H_, 2)
    top_bar(ui, 0, 47, W_, rows=2)
    ui.box(0, 125, W_, 288, "#2a1414", bw=0, bevel=False)
    ui.art(office_composite(), 3, 129, 2)
    cash_box(ui, 4, 418, 186, 62, big=16)
    news_box(ui, 196, 418, 190, 62, small=True)
    ui.box(4, 484, W_ - 8, 30, NAVY, bw=2)
    ui.t(12, 500, "RACKETS", "p2p", 8, GOLD, "lm")
    ui.box(W_ - 104, 487, 96, 24, DFELT, bw=2); ui.t(W_ - 56, 500, "OPERATION", "p2p", 8, CREAM, "mm")
    yy = 518
    for (rid, n, name, sub, cost, ok, ic, tier, lock) in ROWS[:2]:
        yy = strip_row(ui, 4, yy, W_ - 8, rid, n, name, sub, cost, ok, ic, tier, lock, hh=30, sh=80)
    strip_row(ui, 4, yy, W_ - 8, *ROWS[2][:5], ROWS[2][5], ROWS[2][6], ROWS[2][7], None, hh=30, sh=80)
    tabs(ui, 0, 762, W_, "DESK")
    ui.box(0, 810, W_, 34, INK, bw=0, bevel=False)
    phone_frame(ui, W_, H_)
    return round_corners(ui.im, 80)


def strips_sheet():
    a = desktop_strips(False); b = desktop_strips(True); p = phone_strips()
    hdr = ImageFont.truetype(os.path.join(FD, "PressStart2P-Regular.ttf"), 32)
    sm = ImageFont.truetype(os.path.join(FD, "VT323-Regular.ttf"), 40)
    gap = 60
    W_ = gap * 3 + a.width + p.width
    H_ = 230 + a.height * 2 + gap + 60
    sh = Image.new("RGBA", (W_, H_), (14, 14, 18, 255)); d = ImageDraw.Draw(sh); d.fontmode = "1"
    d.text((gap, 40), "A FRIEND OF OURS · SEE WHAT YOU OWN", font=hdr, fill=GOLD)
    d.text((gap, 96), "Every copy you buy appears on its racket's street, like Cookie Clicker's buildings.", font=sm, fill=DIM)
    sh.alpha_composite(a, (gap, 170)); d.text((gap, 180 + a.height), "Desk: each racket row is a strip that fills up as you buy.", font=sm, fill=CREAM)
    y2 = 170 + a.height + gap + 40
    sh.alpha_composite(b, (gap, y2)); d.text((gap, y2 + b.height + 10), "The Operation: the whole empire at a glance (toggle in the scene).", font=sm, fill=CREAM)
    sh.alpha_composite(p, (gap * 2 + a.width, 170)); d.text((gap * 2 + a.width, 180 + p.height), "Phone: the same strip rows, full width.", font=sm, fill=CREAM)
    return sh


if __name__ == "__main__" and os.environ.get("STRIPS", "1") == "1" and os.path.exists(f"{O}/strips/sheet.png"):
    strips_sheet().convert("RGB").save("out/layouts/layout_strips.png")
    print("strips layout done")
