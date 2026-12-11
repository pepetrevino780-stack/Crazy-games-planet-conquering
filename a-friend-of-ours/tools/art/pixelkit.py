"""pixelkit — a tiny deferred-shading pixel-art renderer.

Objects are painted into buffers (material ramp, base shade level, object id,
emissive flag). A render pass applies lighting, quantizes each pixel to its
material ramp with light ordered dithering, and darkens object edges
(selective outline). Output colors always come from the locked palette.
"""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

RAMPS = {
    "ink":      ["#0b0b0e", "#15161c", "#1f2029", "#2a2b36"],
    "night":    ["#0e1424", "#1b2238", "#26304d", "#33416a", "#4a5d8f", "#6f86b8", "#a9bde0"],
    "wood":     ["#1c0f0a", "#2e1a11", "#452617", "#5f3720", "#7c4a2a", "#9c6238", "#c08250"],
    "felt":     ["#0a1d15", "#112c21", "#1a4232", "#245a43", "#317457", "#4a9170", "#79b894"],
    "gold":     ["#3a2508", "#614012", "#8f621e", "#b98a2e", "#d4a64a", "#efcd7c", "#fff0bc"],
    "cream":    ["#5c5246", "#857a68", "#ada08a", "#d1c4a6", "#efe3c2", "#fbf6e8"],
    "red":      ["#240a09", "#3f1210", "#5e1c17", "#7a2e22", "#9c3d2b", "#c25a3c", "#e48b5e"],
    "skinA":    ["#4a2a1d", "#6b3e2b", "#8f5a3f", "#b37653", "#cf946b", "#e8b58c", "#f6d2ad"],
    "skinB":    ["#33200f", "#4e2f1c", "#6c4229", "#8b5737", "#a8704a", "#c48c63", "#dcab84"],
    "skinL":    ["#4e2b22", "#7a4535", "#a3654f", "#c78a6e", "#e0ab8e", "#f0c8ab", "#fbe2cc"],
    "skinC":    ["#1d120c", "#2e1c13", "#42291b", "#583826", "#714a33", "#8c5f43", "#a87a5a"],
    "gray":     ["#131418", "#212228", "#32333b", "#474852", "#62636f", "#82838f", "#a7a8b3", "#d2d3da"],
    "money":    ["#14281a", "#1f3d26", "#2f5a35", "#467a47", "#64995a", "#8db97a", "#bcd9a2"],
    "pink":     ["#5e1430", "#9c2450", "#e04677", "#ff8aa6", "#ffd0dc"],
    "cyan":     ["#103e47", "#1d6f7a", "#35a7b2", "#6fd6dc", "#c4f4f4"],
    "amber":    ["#4a1f06", "#86400e", "#c66a1a", "#ee9a36", "#ffc66b", "#ffe9b0"],
    "hair":     ["#0d0b0a", "#1d1714", "#2f241d", "#46362b", "#5f4a3a", "#7d6450"],
    "blond":    ["#5a3f17", "#8a6426", "#b58b3a", "#d9b25a", "#f0d58a", "#fff0c2"],
    "silver":   ["#3c3d44", "#5c5e68", "#83858f", "#a9abb4", "#cfd1d8", "#eef0f4"],
    # added for the character creator (6 skin tones: skinL, skinA, skinO, skinB, skinM, skinC)
    "skinO":    ["#3d2a1a", "#5c3f27", "#7d5836", "#9c7148", "#b98b5c", "#d1a776", "#e5c497"],
    "skinM":    ["#28170e", "#3e2617", "#573722", "#6f4630", "#895a3f", "#a37253", "#bb8b6a"],
}
RAMP_NAMES = list(RAMPS)
def _rgb(h):
    h = h.lstrip("#"); return [int(h[i:i + 2], 16) for i in (0, 2, 4)]
RAMP_RGB = [np.array([_rgb(c) for c in RAMPS[n]], np.uint8) for n in RAMP_NAMES]
PALETTE = [c for n in RAMP_NAMES for c in RAMPS[n]]

BAYER4 = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]], np.float32) / 16.0


class Canvas:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.ramp = np.full((h, w), -1, np.int16)
        self.level = np.zeros((h, w), np.float32)
        self.obj = np.zeros((h, w), np.int32)
        self.emis = np.zeros((h, w), bool)
        self.lightk = np.ones((h, w), np.float32)
        self.dither = np.full((h, w), 0.55, np.float32)
        self.outline = {0: 0.0}
        self.n = 0
        yy, xx = np.mgrid[0:h, 0:w]
        self.xx, self.yy = xx.astype(np.float32), yy.astype(np.float32)
        self.overrides = []          # (mask, rgb) applied after render
        self.lights = []
        self.ambient = 0.35

    # ---------- masks ----------
    def _m(self, fn):
        im = Image.new("L", (self.w, self.h), 0); fn(ImageDraw.Draw(im)); return np.array(im) > 0
    def rect(self, x0, y0, x1, y1): return self._m(lambda d: d.rectangle([x0, y0, x1, y1], fill=255))
    def ellipse(self, x0, y0, x1, y1): return self._m(lambda d: d.ellipse([x0, y0, x1, y1], fill=255))
    def poly(self, pts): return self._m(lambda d: d.polygon([tuple(p) for p in pts], fill=255))
    def line(self, pts, width=1): return self._m(lambda d: d.line([tuple(p) for p in pts], fill=255, width=width))
    def rrect(self, x0, y0, x1, y1, r): return self._m(lambda d: d.rounded_rectangle([x0, y0, x1, y1], r, fill=255))
    def pieslice(self, x0, y0, x1, y1, a0, a1): return self._m(lambda d: d.pieslice([x0, y0, x1, y1], a0, a1, fill=255))

    # ---------- shading fields ----------
    def vgrad(self, y0, y1, v0, v1):
        t = np.clip((self.yy - y0) / max(1, (y1 - y0)), 0, 1); return v0 + (v1 - v0) * t
    def hgrad(self, x0, x1, v0, v1):
        t = np.clip((self.xx - x0) / max(1, (x1 - x0)), 0, 1); return v0 + (v1 - v0) * t
    def sphere(self, cx, cy, rx, ry, lx=-0.5, ly=-0.6, base=0.35, k=0.55):
        nx = (self.xx - cx) / max(rx, 1); ny = (self.yy - cy) / max(ry, 1)
        nz = np.sqrt(np.clip(1 - nx ** 2 - ny ** 2, 0, 1))
        L = np.array([lx, ly, 0.6]); L = L / np.linalg.norm(L)
        return base + k * np.clip(nx * L[0] + ny * L[1] + nz * L[2], 0, 1)
    def cyl(self, x0, x1, lx=-0.4, base=0.3, k=0.6):
        cx = (x0 + x1) / 2; r = max(1, (x1 - x0) / 2)
        nx = np.clip((self.xx - cx) / r, -1, 1); nz = np.sqrt(1 - nx ** 2)
        return base + k * np.clip(nx * lx + nz * 0.8, 0, 1)

    # ---------- painting ----------
    def paint(self, mask, ramp, level, emissive=False, lightk=1.0, outline=0.18, newobj=True, dither=None):
        lev = level if np.ndim(level) == 2 else np.full((self.h, self.w), level, np.float32)
        if newobj:
            self.n += 1; self.outline[self.n] = outline
        oid = self.n
        r = RAMP_NAMES.index(ramp)
        self.ramp[mask] = r; self.level[mask] = lev[mask]; self.obj[mask] = oid
        self.emis[mask] = emissive; self.lightk[mask] = lightk
        if dither is not None: self.dither[mask] = dither
        return oid

    def detail(self, mask, ramp=None, level=None, add=None, emissive=None):
        """Change material/shade inside the current object without making a new object (no outline)."""
        if ramp is not None: self.ramp[mask] = RAMP_NAMES.index(ramp)
        if level is not None:
            lev = level if np.ndim(level) == 2 else np.full((self.h, self.w), level, np.float32)
            self.level[mask] = lev[mask]
        if add is not None:
            a = add if np.ndim(add) == 2 else np.full((self.h, self.w), add, np.float32)
            self.level[mask] = self.level[mask] + a[mask]
        if emissive is not None: self.emis[mask] = emissive

    def px(self, x, y, color):
        m = np.zeros((self.h, self.w), bool)
        if 0 <= x < self.w and 0 <= y < self.h: m[y, x] = True
        self.overrides.append((m, _rgb(color)))

    def light(self, x, y, radius, intensity, gamma=1.6):
        self.lights.append((x, y, radius, intensity, gamma))

    def lightmap(self):
        L = np.full((self.h, self.w), self.ambient, np.float32)
        for x, y, r, i, g in self.lights:
            d = np.sqrt((self.xx - x) ** 2 + (self.yy - y) ** 2)
            L += i * np.clip(1 - d / r, 0, 1) ** g
        return L

    # ---------- render ----------
    def render(self, transparent_bg=True):
        L = self.lightmap()
        lev = np.where(self.emis, self.level, self.level * (0.45 + 0.55 * (L * self.lightk + (1 - self.lightk) * 0.9)) * 1.25)
        # selective outline: darken pixels on an object's border with something behind it
        o = self.obj
        edge = np.zeros_like(lev)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            nb = np.roll(np.roll(o, dy, 0), dx, 1)
            behind = nb < o
            edge = np.maximum(edge, behind.astype(np.float32))
        out_strength = np.zeros_like(lev)
        for k, s in self.outline.items():
            out_strength[o == k] = s
        lev = lev - edge * out_strength
        lev = np.clip(lev, 0, 0.999)
        img = np.zeros((self.h, self.w, 4), np.uint8)
        by = BAYER4[(np.arange(self.h) % 4)[:, None], (np.arange(self.w) % 4)[None, :]]
        for ri, rgb in enumerate(RAMP_RGB):
            m = self.ramp == ri
            if not m.any(): continue
            n = len(rgb)
            v = lev[m] * (n - 1) + (by[m] - 0.5) * self.dither[m] + 0.5
            idx = np.clip(np.floor(v).astype(int), 0, n - 1)
            img[m, :3] = rgb[idx]; img[m, 3] = 255
        if not transparent_bg:
            img[self.ramp < 0] = [11, 11, 14, 255]
        for m, rgb in self.overrides:
            img[m, :3] = rgb; img[m, 3] = 255
        return Image.fromarray(img, "RGBA")


def upscale(img, k):
    return img.resize((img.width * k, img.height * k), Image.NEAREST)


# tiny 3x5 pixel font for signs/labels
FONT3x5 = {
    "A": ["010", "101", "111", "101", "101"], "B": ["110", "101", "110", "101", "110"], "C": ["011", "100", "100", "100", "011"],
    "D": ["110", "101", "101", "101", "110"], "E": ["111", "100", "110", "100", "111"], "F": ["111", "100", "110", "100", "100"],
    "G": ["011", "100", "101", "101", "011"], "H": ["101", "101", "111", "101", "101"], "I": ["111", "010", "010", "010", "111"],
    "L": ["100", "100", "100", "100", "111"], "M": ["101", "111", "111", "101", "101"], "N": ["101", "111", "111", "111", "101"],
    "O": ["010", "101", "101", "101", "010"], "P": ["110", "101", "110", "100", "100"], "R": ["110", "101", "110", "101", "101"],
    "S": ["011", "100", "010", "001", "110"], "T": ["111", "010", "010", "010", "010"], "U": ["101", "101", "101", "101", "111"],
    "V": ["101", "101", "101", "101", "010"], "W": ["101", "101", "111", "111", "101"], "Y": ["101", "101", "010", "010", "010"],
    "K": ["101", "110", "100", "110", "101"], "$": ["011", "110", "010", "011", "110"], "0": ["111", "101", "101", "101", "111"],
    "1": ["010", "110", "010", "010", "111"], "2": ["110", "001", "010", "100", "111"], "4": ["101", "101", "111", "001", "001"],
    "7": ["111", "001", "010", "010", "010"], "9": ["111", "101", "111", "001", "111"], " ": ["000", "000", "000", "000", "000"],
    "X": ["101", "101", "010", "101", "101"], "!": ["010", "010", "010", "000", "010"],
}

def text_mask(cv, s, x, y, mirror=False, spacing=1):
    m = np.zeros((cv.h, cv.w), bool)
    cx = x
    for ch in s:
        g = FONT3x5.get(ch.upper(), FONT3x5[" "])
        for gy, row in enumerate(g):
            row = row[::-1] if mirror else row
            for gx, b in enumerate(row):
                if b == "1" and 0 <= cx + gx < cv.w and 0 <= y + gy < cv.h:
                    m[y + gy, cx + gx] = True
        cx += 3 + spacing
    return m
