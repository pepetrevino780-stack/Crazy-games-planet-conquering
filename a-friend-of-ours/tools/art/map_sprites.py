"""map_sprites.py — small animated sprites for the city map (native map scale; the map is shown x2).

Traffic (2 px wide, fits one lane), police cars with a 2-frame light bar, a harbor patrol boat,
war effects (muzzle flash, fire, smoke) and the ring for the player's map marker.
Directions: e (east), w, n, s. Every sprite has an anchor = the car's / effect's centre point.

Outputs: out/map/map_sprites.png + map_sprites.json
    { "sheet": "map_sprites.png",
      "sprites": { "<key>": { "frames": [[x, y, w, h], ...], "fps": n, "loop": true, "anchor": [ax, ay] } } }
Run:  python3 map_sprites.py
"""
import json, os
import numpy as np
from PIL import Image
from pixelkit import RAMPS, upscale


def hexrgb(h):
    h = h.lstrip("#"); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def C(ramp, i):
    return hexrgb(RAMPS[ramp][i])


class Spr:
    def __init__(self, w, h):
        self.a = np.zeros((h, w, 4), np.float32)
        self.w, self.h = w, h

    def px(self, x, y, rgb, alpha=1.0):
        if 0 <= x < self.w and 0 <= y < self.h:
            src = np.array([*rgb, 255 * alpha], np.float32)
            dst = self.a[y, x]
            sa = src[3] / 255; da = dst[3] / 255
            oa = sa + da * (1 - sa)
            if oa > 0:
                self.a[y, x, :3] = (src[:3] * sa + dst[:3] * da * (1 - sa)) / oa
            self.a[y, x, 3] = oa * 255

    def glow(self, cx, cy, r, rgb, k=0.45):
        for y in range(self.h):
            for x in range(self.w):
                d = np.hypot(x - cx, y - cy)
                if d < r:
                    a = k * (1 - d / r) ** 1.6
                    if a > 0.03:
                        self.px(x, y, rgb, a)

    def img(self):
        return Image.fromarray(np.clip(self.a, 0, 255).astype(np.uint8), "RGBA")


def rot(im, d):
    """Sprites are drawn facing east; rotate losslessly for the other directions."""
    return {"e": im, "w": im.transpose(Image.FLIP_LEFT_RIGHT), "n": im.transpose(Image.ROTATE_90),
            "s": im.transpose(Image.ROTATE_270)}[d]


HEAD = C("gold", 6); TAIL = C("pink", 2); BEAM = C("amber", 5); GLASS = C("night", 1)


def car(body, roof=None, length=5, beam=True, roof_light=None):
    """East-facing top-down car: 2 px wide body in rows 2-3 of a (length+6) x 6 canvas, beam ahead."""
    w = length + 6; s = Spr(w, 6)
    if beam:
        for x in range(length + 1, w):
            t = (x - length) / (w - length)
            for y in range(1, 5):
                spread = abs(y - 2.5)
                if spread <= 0.5 + t * 1.6:
                    s.px(x, y, BEAM, 0.42 * (1 - t) ** 1.2)
    for y in (2, 3):
        s.px(0, y, TAIL)
        for x in range(1, length):
            s.px(x, y, body)
        s.px(length, y, HEAD)
    rx = max(2, length - 3)                 # roof / windshield
    s.px(rx, 2, roof or body); s.px(rx, 3, roof or body)
    s.px(rx + 1, 2, GLASS); s.px(rx + 1, 3, GLASS)
    s.px(1, 2, tuple(min(255, c + 30) for c in body))          # top highlight
    if roof_light:
        s.px(rx, 2, roof_light)
    return s.img()


def police(frame):
    s = Spr(11, 6)
    for x in range(6, 11):
        t = (x - 5) / 6
        for y in range(1, 5):
            if abs(y - 2.5) <= 0.5 + t * 1.6:
                s.px(x, y, BEAM, 0.42 * (1 - t) ** 1.2)
    red, blue = C("pink", 2), C("night", 5)
    s.glow(3, 2.5, 6, red if frame == 0 else blue, k=0.35)
    white, black = C("cream", 5), C("ink", 1)
    for y in (2, 3):
        s.px(0, y, TAIL)
        for x, col in ((1, white), (2, black), (3, black), (4, white)):
            s.px(x, y, col)
        s.px(5, y, HEAD)
    s.px(3, 2, GLASS); s.px(3, 3, GLASS)
    s.px(2, 2, red if frame == 0 else blue); s.px(2, 3, blue if frame == 0 else red)
    return s.img()


def truck():
    s = Spr(14, 6)
    for x in range(9, 14):
        t = (x - 8) / 6
        for y in range(1, 5):
            if abs(y - 2.5) <= 0.5 + t * 1.6:
                s.px(x, y, BEAM, 0.4 * (1 - t) ** 1.2)
    for y in (2, 3):
        s.px(0, y, TAIL)
        for x in range(1, 6):
            s.px(x, y, C("silver", 2 if y == 3 else 3))
        s.px(6, y, C("ink", 0))
        s.px(7, y, C("red", 4)); s.px(8, y, HEAD)
    s.px(7, 2, GLASS)
    return s.img()


def boat(frame):
    """Harbor patrol boat heading east with a wake."""
    s = Spr(16, 7)
    foam = C("cream", 5)
    for i, x in enumerate(range(0, 6)):
        for y in (2, 3, 4):
            a = 0.12 + 0.05 * i
            if (x + y + frame) % 3 == 0:
                a += 0.18
            if y != 3 or x > 3:
                s.px(x, y + (1 if (x + frame) % 4 == 0 and y == 4 else 0), foam, a)
    hull = C("cream", 3)
    for x in range(6, 14):
        s.px(x, 2, hull); s.px(x, 4, hull)
        s.px(x, 3, C("cream", 4))
    s.px(14, 3, hull)
    for x in (9, 10, 11):
        s.px(x, 3, C("night", 3))
    s.px(10, 2, C("night", 2))
    s.px(11, 3 if frame else 2, C("pink", 2) if frame else C("night", 5))   # mast light blinks
    s.px(13, 3, HEAD)
    return s.img()


def flash(frame):
    s = Spr(9, 9)
    core, hot, warm = C("cream", 5), C("amber", 5), C("amber", 3)
    if frame == 0:
        s.glow(4, 4, 4, warm, 0.5)
        for (x, y) in ((4, 4), (3, 4), (5, 4), (4, 3), (4, 5)):
            s.px(x, y, hot)
        s.px(4, 4, core)
    elif frame == 1:
        s.glow(4, 4, 5, warm, 0.6)
        for k in range(1, 5):
            for (dx, dy) in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                s.px(4 + dx * k, 4 + dy * k, hot if k < 3 else warm, 1.0 if k < 4 else 0.6)
        for k in (1, 2):
            for (dx, dy) in ((1, 1), (-1, -1), (1, -1), (-1, 1)):
                s.px(4 + dx * k, 4 + dy * k, hot, 0.9 if k == 1 else 0.5)
        s.px(4, 4, core); s.px(3, 4, core); s.px(4, 3, core)
    else:
        s.glow(4, 4, 4, warm, 0.25)
        for (x, y) in ((4, 4), (2, 4), (6, 4), (4, 2), (4, 6)):
            s.px(x, y, warm, 0.7)
    return s.img()


def fire(frame):
    s = Spr(12, 14)
    rng = np.random.default_rng(30 + frame)
    s.glow(6, 10, 7, C("amber", 2), 0.35)
    for y in range(13, 1, -1):
        t = (13 - y) / 12
        half = (1 - t) * 4.6 + 0.4 + rng.uniform(-0.6, 0.6)
        sway = np.sin(t * 3.2 + frame * 2.1) * 1.4 * t
        for x in range(12):
            d = abs(x - 6 - sway)
            if d <= half:
                core = d < half * 0.45 and t < 0.6
                col = C("cream", 5) if core and t < 0.3 else (C("amber", 4) if core else (C("amber", 3) if t < 0.5 else C("red", 5)))
                s.px(x, y, col, 1.0 if t < 0.75 else 0.7)
    return s.img()


def smoke(frame, frames=4):
    s = Spr(18, 26)
    for k in range(5):
        prog = ((k * 6 + frame * (24 / frames)) % 26) / 26
        cy = 24 - prog * 22
        cx = 8 + np.sin(prog * 3.0 + k) * 1.5 + prog * 4
        r = 2.0 + prog * 4.2
        a = 0.75 * (1 - prog) ** 0.8
        for y in range(26):
            for x in range(18):
                d = np.hypot(x - cx, (y - cy) * 1.1)
                if d < r:
                    shade = 3 + int(2 * (1 - (y - cy + r) / (2 * r)))
                    s.px(x, y, C("gray", min(6, max(2, shade))), a * (1 - (d / r) ** 3))
    return s.img()


def player_ring():
    """16 x 16 gold ring for the player's map marker; draw the player's portrait head (scaled) inside the 10 x 10 hole."""
    s = Spr(16, 16)
    for y in range(16):
        for x in range(16):
            d = np.hypot(x - 7.5, y - 7.5)
            if 5.2 <= d <= 7.6:
                lv = 5 if (x + y) < 13 else (4 if d < 6.6 else 3)
                s.px(x, y, C("gold", lv))
            elif 7.6 < d <= 8.3:
                s.px(x, y, C("gold", 1))
    s.px(4, 3, C("gold", 6))
    return s.img()


SPRITES = {}


def add(key, frames, fps=0, loop=True, anchor=None):
    SPRITES[key] = dict(frames=frames, fps=fps, loop=loop, anchor=anchor)


CAR_COLORS = {"black": C("ink", 2), "red": C("red", 4), "blue": C("night", 4), "green": C("felt", 4), "cream": C("cream", 4),
              "silver": C("silver", 3), "brown": C("wood", 4)}

if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    os.makedirs("out/map", exist_ok=True)
    for name, col in CAR_COLORS.items():
        im = car(col)
        for d in "ewns":
            add(f"car_{name}_{d}", [rot(im, d)], anchor=None)
    taxi = car(C("gold", 4), roof_light=C("cream", 5))
    for d in "ewns":
        add(f"taxi_{d}", [rot(taxi, d)])
    tr = truck()
    for d in "ewns":
        add(f"truck_{d}", [rot(tr, d)])
    for d in "ewns":
        add(f"police_{d}", [rot(police(0), d), rot(police(1), d)], fps=4)
    add("boat_patrol_e", [boat(0), boat(1)], fps=3)
    add("boat_patrol_w", [boat(0).transpose(Image.FLIP_LEFT_RIGHT), boat(1).transpose(Image.FLIP_LEFT_RIGHT)], fps=3)
    add("fx_muzzle_flash", [flash(0), flash(1), flash(2)], fps=18, loop=False)
    add("fx_fire", [fire(0), fire(1), fire(2)], fps=8)
    add("fx_smoke", [smoke(i) for i in range(4)], fps=5)
    add("marker_player_ring", [player_ring()])
    # pack
    items = []
    for key, sp in SPRITES.items():
        for i, im in enumerate(sp["frames"]):
            items.append((key, i, im))
    items.sort(key=lambda t: (-t[2].height, t[0], t[1]))
    sheet_w = 256; x = y = shelf = 0; rects = {}
    for key, i, im in items:
        if x + im.width > sheet_w:
            x = 0; y += shelf + 1; shelf = 0
        rects[(key, i)] = (x, y, im.width, im.height); x += im.width + 1; shelf = max(shelf, im.height)
    sheet = Image.new("RGBA", (sheet_w, y + shelf), (0, 0, 0, 0))
    out = {}
    for key, sp in SPRITES.items():
        fr = []
        for i, im in enumerate(sp["frames"]):
            r = rects[(key, i)]; sheet.paste(im, r[:2]); fr.append(list(r))
        w, h = sp["frames"][0].size
        out[key] = {"frames": fr, "fps": sp["fps"], "loop": sp["loop"], "anchor": sp["anchor"] or [w // 2, h // 2]}
    # car anchors: the car body centre (beam excluded)
    for key in out:
        if key.startswith(("car_", "taxi_", "police_", "truck_")):
            d = key[-1]; L = 6 if not key.startswith("truck") else 9
            w, h = out[key]["frames"][0][2:]
            out[key]["anchor"] = {"e": [L // 2, 3], "w": [w - 1 - L // 2, 3], "n": [3, h - 1 - L // 2], "s": [2, L // 2]}[d]
    sheet.save("out/map/map_sprites.png")
    json.dump({"sheet": "map_sprites.png", "scale": "native map pixels (map shown x2)",
               "notes": "Cars face their direction (e/w/n/s); the faint cone ahead is the headlight beam. Lanes are 2 px: "
                        "eastbound/southbound cars use the lane right of the dash. police_* loop 2 frames (light bar). "
                        "fx_muzzle_flash plays once per shot (scatter a few on a block at war); fx_fire + fx_smoke for arson; "
                        "marker_player_ring: draw the player's portrait (scaled to 10 x 10) under the ring.",
               "sprites": out}, open("out/map/map_sprites.json", "w"), indent=1)
    # preview on the map
    city = Image.open("out/city/city_map.png").convert("RGBA")
    demo = city.copy()
    def put(key, fi, x, y):
        r = out[key]["frames"][fi]; ax, ay = out[key]["anchor"]
        demo.alpha_composite(sheet.crop((r[0], r[1], r[0] + r[2], r[1] + r[3])), (x - ax, y - ay))
    put("police_e", 0, 200, 113); put("police_w", 1, 230, 110); put("car_red_n", 0, 191, 150); put("taxi_s", 0, 238, 180)
    put("truck_e", 0, 90, 113); put("boat_patrol_e", 0, 60, 30); put("fx_fire", 1, 120, 200); put("fx_smoke", 2, 122, 186)
    put("fx_muzzle_flash", 1, 70, 210); put("fx_muzzle_flash", 0, 80, 220); put("marker_player_ring", 0, 300, 60)
    upscale(demo.crop((40, 20, 320, 250)), 3).save("out/map_sprites_demo_x3.png")
    upscale(sheet, 6).save("out/map_sprites_sheet_x6.png")
    print(len(out), "map sprites,", sum(len(v["frames"]) for v in out.values()), "frames", sheet.size)
