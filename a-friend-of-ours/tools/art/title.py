"""title.py — logo, title-screen background and CrazyGames store covers.

Outputs
  out/ui/logo.png            transparent logo (game UI, title screen)
  out/ui/title_bg.png        640 x 360 Port Haven harbor at night (title screen, shown x2)
  out/ui/title_bg_portrait.png  320 x 640 the same harbor for portrait screens (cover-scale; keep the logo and buttons as overlays)
  out/store/cover_landscape_1920x1080.png, cover_portrait_800x1200.png, cover_square_800x800.png
Fonts: Crimson Text SemiBold (SIL OFL), rendered to pixels and recolored with the game palette.
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage
from pixelkit import Canvas, RAMPS, upscale, text_mask

# Crimson Text SemiBold (SIL OFL, github.com/google/fonts ofl/crimsontext); AFOO_TITLE_FONT points elsewhere.
FONT = os.environ.get("AFOO_TITLE_FONT", "/usr/share/fonts/truetype/google-fonts/ofl/crimsontext/CrimsonText-SemiBold.ttf")
RNG = np.random.default_rng(72)


def hexrgb(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


# ------------------------------------------------------------------ skyline
def skyline(w, h, horizon=0.6, seed=7):
    rng = np.random.default_rng(seed)
    cv = Canvas(w, h); cv.ambient = 0.55
    hy = int(h * horizon)                                   # waterline
    cv.paint(cv.rect(0, 0, w - 1, hy), "night", cv.vgrad(0, hy, 0.08, 0.32), outline=0.0, dither=0.8)   # sky
    for _ in range(w * h // 900):                           # stars
        x, y = int(rng.integers(0, w)), int(rng.integers(0, int(hy * 0.55)))
        cv.paint(cv.rect(x, y, x, y), "cream", 0.5 + 0.4 * rng.random(), emissive=True, outline=0.0)
    mx, my = int(w * 0.78), int(h * 0.16)                   # moon
    cv.paint(cv.ellipse(mx - 9, my - 9, mx + 9, my + 9), "cream", cv.sphere(mx - 3, my - 3, 10, 10, base=0.62, k=0.4), emissive=True, outline=0.0)
    cv.detail(cv.ellipse(mx - 2, my - 5, mx + 3, my) | cv.ellipse(mx + 3, my + 2, mx + 6, my + 5), add=-0.12)
    cv.light(mx, my, 60, 0.25)
    # far skyline
    x = 0
    while x < w:
        bw = int(rng.integers(8, 20)); bh = int(rng.integers(int(h * 0.08), int(h * 0.22)))
        cv.paint(cv.rect(x, hy - bh, x + bw - 1, hy), "night", 0.2, outline=0.0)
        for wy in range(hy - bh + 2, hy - 1, 3):
            for wx in range(x + 1, x + bw - 1, 3):
                if rng.random() < 0.18:
                    cv.paint(cv.rect(wx, wy, wx, wy), "amber", 0.5, emissive=True, outline=0.0)
        x += bw
    # near skyline with landmarks: stepped tops, antennas, some dark buildings
    x = int(w * 0.02); idx = 0; refl = []
    while x < w:
        bw = int(rng.integers(14, 34)); bh = int(rng.integers(int(h * 0.12), int(h * 0.36)))
        ramp = ["night", "wood", "gray", "red"][int(rng.integers(0, 4))]
        lit = 0.08 if rng.random() < 0.2 else 0.42
        body = cv.rect(x, hy - bh, x + bw - 1, hy)
        top_y = hy - bh
        if rng.random() < 0.35 and bw > 18:
            sb = int(rng.integers(5, 12)); ins = int(rng.integers(3, bw // 3))
            body |= cv.rect(x + ins, hy - bh - sb, x + bw - 1 - ins, hy - bh)
            top_y = hy - bh - sb
        cv.paint(body, ramp, cv.hgrad(x, x + bw, 0.28, 0.16), outline=0.3)
        for wy in range(top_y + 3, hy - 2, 3):
            for wx in range(x + 2, x + bw - 2, 3):
                if wx < w and body[wy, wx] and rng.random() < lit:
                    cv.paint(cv.rect(wx, wy, wx + (1 if rng.random() < 0.3 else 0), wy), "amber" if rng.random() < 0.8 else "cream",
                             0.5 + 0.4 * rng.random(), emissive=True, outline=0.0)
        if rng.random() < 0.25:
            ax = x + bw // 2
            cv.paint(cv.rect(ax, top_y - 9, ax, top_y - 1), "gray", 0.3, outline=0.0)
            cv.paint(cv.rect(ax, top_y - 10, ax, top_y - 10), "red", 0.95, emissive=True, outline=0.0)
        if idx == 3:                                        # the HOTEL sign
            for i, ch in enumerate("HOTEL"):
                cv.paint(text_mask(cv, ch, x + bw - 5, hy - bh + 4 + i * 6), "pink", 0.9, emissive=True, outline=0.0)
            cv.light(x + bw - 4, hy - bh + 18, 28, 0.35)
        if idx == 6:                                        # water tower
            cv.paint(cv.rect(x + 4, top_y - 8, x + 11, top_y - 3), "wood", 0.32, outline=0.3)
            cv.paint(cv.poly([(x + 3, top_y - 8), (x + 7.5, top_y - 12), (x + 12, top_y - 8)]), "wood", 0.4, outline=0.3)
        refl.append((x, bw, lit, "pink" if idx == 3 else "amber"))
        x += bw + int(rng.integers(0, 4)); idx += 1
    # docks crane on the left
    cx0 = int(w * 0.06)
    crane = cv.rect(cx0, hy - int(h * 0.3), cx0 + 1, hy) | cv.rect(cx0 + 16, hy - int(h * 0.3), cx0 + 17, hy)
    crane |= cv.rect(cx0 - 6, hy - int(h * 0.3), cx0 + 34, hy - int(h * 0.3) + 2) | cv.line([(cx0, hy - int(h * 0.2)), (cx0 + 17, hy - int(h * 0.3))])
    cv.paint(crane, "amber", 0.32, outline=0.25)
    cv.paint(cv.rect(cx0 + 33, hy - int(h * 0.3) - 2, cx0 + 33, hy - int(h * 0.3) - 1), "red", 0.95, emissive=True, outline=0.0)
    # water with reflections
    water = cv.rect(0, hy + 1, w - 1, h - 1)
    lev = cv.vgrad(hy, h, 0.18, 0.08) + 0.05 * (((cv.yy + (cv.xx // 11)) % 5) == 0)
    cv.paint(water, "night", lev, outline=0.0, dither=0.9)
    for (bx0, bw, lit, rc) in refl:                         # reflections under the lit buildings
        for ry in range(hy + 2, h - 1, 2):
            fade = 1 - (ry - hy) / (h - hy)
            for rx in range(bx0 + 1, min(w - 1, bx0 + bw - 1), 3):
                if rng.random() < lit * 0.55 * fade:
                    ln = int(rng.integers(1, 4))
                    cv.paint(cv.rect(rx, ry, rx + ln, ry), rc, 0.22 + 0.3 * fade * rng.random(), emissive=True, outline=0.0)
    for k in range(0, h - hy - 2, 2):                       # moon path
        jx = mx + int(rng.integers(-4, 5))
        cv.paint(cv.rect(jx - 2, hy + 2 + k, jx + 2, hy + 2 + k), "cream", 0.35 + 0.25 * rng.random(), emissive=True, outline=0.0)
    # pier with a lamp and a lone figure in a long coat
    py = int(h * 0.86)
    cv.paint(cv.rect(0, py, int(w * 0.42), h - 1), "wood", cv.vgrad(py, h, 0.3, 0.16), outline=0.3)
    for px in range(4, int(w * 0.42), 9):
        cv.detail(cv.rect(px, py + 1, px, h - 1), add=-0.08)
    lx = int(w * 0.3)
    cv.paint(cv.rect(lx, py - 38, lx + 1, py), "ink", 0.3, outline=0.0)
    cv.paint(cv.rect(lx - 2, py - 41, lx + 3, py - 38), "amber", 0.95, emissive=True, outline=0.2)
    cv.light(lx, py - 39, 46, 0.55, gamma=1.3)
    fx = int(w * 0.2)
    fig = cv.poly([(fx - 4, py), (fx - 3, py - 16), (fx - 4, py - 22), (fx - 2, py - 26), (fx + 2, py - 26), (fx + 4, py - 22), (fx + 3, py - 16), (fx + 4, py)])
    fig |= cv.ellipse(fx - 2, py - 31, fx + 2, py - 26)
    cv.paint(fig, "ink", 0.18, outline=0.0)
    cv.paint(cv.rect(fx - 2, py - 32, fx + 2, py - 31), "ink", 0.22, outline=0.0)
    return cv.render(transparent_bg=False)


# ------------------------------------------------------------------ logo
def logo(size=30, track=3, words="A FRIEND OF OURS"):
    font = ImageFont.truetype(FONT, size)
    widths = [font.getbbox(ch)[2] - font.getbbox(ch)[0] if ch != " " else size // 3 for ch in words]
    W = sum(widths) + track * (len(words) - 1) + 12
    H = size + 14
    m = Image.new("L", (W, H), 0); d = ImageDraw.Draw(m)
    x = 6
    for ch, wd in zip(words, widths):
        if ch != " ":
            bb = font.getbbox(ch)
            d.text((x - bb[0], 4), ch, font=font, fill=255)
        x += wd + track
    a = np.array(m) > 110
    ys = np.where(a.any(axis=1))[0]; top, bot = ys.min(), ys.max()
    gold = [hexrgb(c) for c in RAMPS["gold"]]
    out = np.zeros((H, W, 4), np.uint8)
    shadow = np.roll(np.roll(a, 2, 0), 2, 1) & ~a
    outline = ndimage.binary_dilation(a) & ~a
    out[shadow] = (11, 11, 14, 200)
    out[outline] = (*hexrgb(RAMPS["ink"][0]), 255)
    for y in range(H):
        t = (y - top) / max(1, bot - top)
        idx = int(np.clip(round(6 - t * 4.2), 1, 6))
        row = a[y]
        out[y, row] = (*gold[idx], 255)
    # highlight on the top edge of each stroke, darker bottom edge
    top_edge = a & ~np.roll(a, 1, 0)
    out[top_edge] = (*gold[6], 255)
    bot_edge = a & ~np.roll(a, -1, 0)
    out[bot_edge] = (*gold[2], 255)
    im = Image.fromarray(out, "RGBA")
    return im.crop(im.getbbox())


def subtitle(text, color="#efe3c2", scale=1):
    cv = Canvas(len(text) * 4 + 2, 7)
    m = text_mask(cv, text, 1, 1)
    im = Image.new("RGBA", (cv.w, cv.h), (0, 0, 0, 0)); px = im.load()
    ys, xs = np.nonzero(m)
    for y, x in zip(ys, xs): px[int(x), int(y)] = (*hexrgb(color), 255)
    return upscale(im, scale) if scale > 1 else im


def bust(key, rows=84):
    path = f"out/seated/{key}.png"
    if not os.path.exists(path):
        import seated, cast
        os.makedirs("out/seated", exist_ok=True)
        seated.render(key, cast.CAST[key]).save(path)
    im = Image.open(path).convert("RGBA")
    return im.crop((0, 0, 64, rows))


def cover(w, h, scale, horizon, cast, logo_scale, seed):
    bg = upscale(skyline(w // scale + (1 if w % scale else 0), h // scale + (1 if h % scale else 0), horizon, seed), scale)
    bg = bg.crop((0, 0, w, h)).convert("RGBA")
    # characters along the bottom, the boss in the middle a little bigger
    n = len(cast)
    for i, (key, s) in enumerate(cast):
        b = upscale(bust(key), s)
        cx = int(w * (i + 0.5) / n)
        bg.alpha_composite(b, (cx - b.width // 2, h - b.height))
    # darken the top for the logo
    grad = Image.new("RGBA", (w, h), (0, 0, 0, 0)); gp = np.array(grad)
    for y in range(int(h * 0.32)):
        gp[y, :, 3] = int(170 * (1 - y / (h * 0.32)))
    bg.alpha_composite(Image.fromarray(gp, "RGBA"))
    lg = upscale(logo(), logo_scale)
    if lg.width > w * 0.92:
        lg = lg.resize((int(w * 0.92), int(lg.height * w * 0.92 / lg.width)), Image.NEAREST)
    bg.alpha_composite(lg, ((w - lg.width) // 2, int(h * 0.05)))
    # No "PORT HAVEN · 1972" tagline: CrazyGames covers may carry no text except the game's title.
    return bg.convert("RGB")


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    os.makedirs("out/ui", exist_ok=True); os.makedirs("out/store", exist_ok=True)
    lg = logo(); lg.save("out/ui/logo.png")
    bgimg = skyline(640, 360, 0.62, 7); bgimg.save("out/ui/title_bg.png")
    bgp = skyline(320, 640, 0.64, 7); bgp.save("out/ui/title_bg_portrait.png")         # portrait screens: cover-scale, crop the sides
    # title preview with the logo at x2
    prev = upscale(bgimg, 2).convert("RGBA"); l2 = upscale(lg, 2)
    prev.alpha_composite(l2, ((prev.width - l2.width) // 2, 70)); prev.convert("RGB").save("out/title_preview.png")
    cover(1920, 1080, 3, 0.62, [("sal", 5), ("velvet", 6), ("frankie", 5)], 4, 7).save("out/store/cover_landscape_1920x1080.png")
    cover(800, 1200, 3, 0.55, [("velvet", 6)], 2, 11).save("out/store/cover_portrait_800x1200.png")
    cover(800, 800, 3, 0.58, [("sal", 4), ("velvet", 5)], 2, 13).save("out/store/cover_square_800x800.png")
    print("logo", lg.size, "| title_bg", bgimg.size, "| covers done")
