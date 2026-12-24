// Pixel map renderer. One tile = one map pixel, scaled by an integer zoom
// so pixels stay crisp. Terrain is painted once; the ownership layer is
// updated only where tiles changed; everything else is drawn per frame.
import { paintWorld } from './world/paint.js';
import { isLand, T as TT } from './world/themes.js';
import { SITE_TYPES } from './campaign.js';
import { spriteCanvas, spriteCanvasHi, glyphCanvas, spriteAccent, CAPITAL_SPRITE, mixHex, shadeHex } from './art/sprites.js';
import { backdropCanvas } from './art/backdrop.js';
import { spawnBattleFx, pushCapped } from './battlefx.js';
import { StrikeFx } from './strikefx.js';
import { sigilCanvas } from './art/sigils.js';
import { drawArt, hasArt } from './art/hd.js';
import { hash2 } from './world/noise.js';
import { rt, world, config, borders, siteOwner, isShielded, isPowered, empActive, eventPhase, mapScale, PLAYER } from './sim/core.js';

// Floating numbers stay readable (spec G4: at least 14 px), and freshly
// captured tiles flash for FLASH seconds.
export const POP_PX = 15;
const FLASH = 0.35;
const NEUTRAL = '#8a8478';
const shadeColor = (c, k) => shadeHex(c, k);
const hexRgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

export function fmt(n) {
  n = Math.max(0, Math.round(n));
  if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (n >= 1e4) return (n / 1e3).toFixed(1) + 'K';
  if (n >= 1e3) return (n / 1e3).toFixed(2) + 'K';
  return String(n);
}

export class MapRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.state = null;
    this.cam = { zoom: 2, cx: 0, cy: 0 };
    this.insets = { top: 0, right: 0, bottom: 0, left: 0 };
    this.particles = [];
    this.fx = [];       // timed effects: crash landings
    this.pops = [];     // floating numbers
    this.marches = [];  // survivors walking home
    this.aims = [];     // short-lived arrows showing where a push is headed
    this.shells = [];   // battleship shells in flight
    this.strikes = new StrikeFx(this);
    this.shakeT = 0; this.shakeAmp = 0;
    this.holdOwner = 0; // territory hidden until a landing ship touches down...
    this.landing = 0;   // ...and its capital and label until the impact
    this.reveal = null; // after impact, territory spreads out from the crater
    this.rising = new Map(); // building id -> time its build animation started
    this.labels = new Map();
    this.labelTime = -10;
    this.dpr = 1;
  }

  attach(state, simple = false) {
    this.state = state;
    const w = world(state);
    this.W = state.w; this.H = state.h;
    // Terrain and territory are painted at 2x2 texels per tile: the same
    // texel size as the building sprites (one pixel scale everywhere).
    this.base = this.makeCanvas(this.W * 2, this.H * 2);
    this.baseSimple = null;
    this.base.getContext('2d').putImageData(new ImageData(paintWorld(w, false, 2), this.W * 2, this.H * 2), 0, 0);
    this.over = this.makeCanvas(this.W * 2, this.H * 2);
    this.overCtx = this.over.getContext('2d');
    this.overImg = this.overCtx.createImageData(this.W * 2, this.H * 2);
    this.hi = this.makeCanvas(this.W, this.H);
    this.hiOwner = -1; this.hiTime = 0;
    this.colors = new Map();
    this.simple = simple;
    rt(state).allDirty = true;
    this.labels.clear();
    this.labelTime = -10;
    this.particles = []; this.fx = []; this.pops = []; this.shakeT = 0; this.holdOwner = 0; this.landing = 0; this.reveal = null;
    this.strikes.clear(); this.seen = null;
    this.placeProps();
    for (const s of state.scorch || []) this.strikes.scorch(s.x, s.y, s.r, s.kind);
    this.fit();
  }

  // Mountains, trees and other scenery, scattered once per world.
  placeProps() {
    const w = world(this.state), lin = mapScale(this.state), C = Math.max(4, Math.round(3.6 * lin)), th = this.state.theme;
    this.props = [];
    for (let cy = 0; cy * C < this.H; cy++) for (let cx = 0; cx * C < this.W; cx++) {
      const x = Math.floor(cx * C + hash2(cx, cy, 201) * C), y = Math.floor(cy * C + hash2(cx, cy, 202) * C), t = w.terrain[y * this.W + x], r = hash2(cx, cy, 203);
      if (x >= this.W || y >= this.H || !isLand(t ?? 0)) continue;
      const kind = t === TT.MOUNTAIN ? (r < 0.5 ? 'mountain' : '') : t === TT.WILD ? (r < 0.45 ? 'tree' : '') : t === TT.HIGHLAND ? (r < 0.04 ? 'mountain' : r < 0.22 ? 'tree' : '') : t === TT.PLAINS && r < 0.07 ? 'tree' : '';
      if (kind) this.props.push({ x, y, n: `${kind}_${th}`, s: (kind === 'mountain' ? 0.62 : 0.6) + hash2(cx, cy, 204) * 0.4, f: r * 100 % 2 < 1 });
    }
    this.props.sort((a, b) => a.y - b.y);
  }

  // Sprite scale on the map: grows with the zoom, never too small to read.
  artScale() { const d = this.dpr, z = this.cam.zoom / d; return Math.max(0.15, Math.min(0.72, z * 0.092)) * d; }

  drawProps(T, now) {
    const z = this.cam.zoom / this.dpr;
    if (z < 2.2 || this.simple || !hasArt(`tree_${this.state.theme}`)) return;
    const s = this.artScale() * 0.8, st = this.state, cw = this.canvas.width, ch = this.canvas.height, m = 60 * this.dpr;
    const near = [...st.sites, ...st.buildings], clear = 4.4 * mapScale(st);
    if (!this.propsAt || now - this.propsAt > 0.7 || this.propsN !== near.length) {
      this.propsAt = now; this.propsN = near.length;
      this.shownProps = this.props.filter(p => !near.some(b => Math.abs(b.x - p.x) < clear && Math.abs(b.y - p.y) < clear) && !(st.scorch || []).some(c => (c.x - p.x) ** 2 + (c.y - p.y) ** 2 < c.r * c.r));
    }
    for (const p of this.shownProps) {
      const q = T(p.x + 0.5, p.y + 0.5);
      if (q.x < -m || q.y < -m || q.x > cw + m || q.y > ch + m) continue;
      drawArt(this.ctx, p.n, '#ffffff', q.x, q.y, s * p.s, p.f);
    }
  }

  landAt(x, y) { return x >= 0 && y >= 0 && x < this.W && y < this.H && isLand(world(this.state).terrain[y * this.W + x]); }
  addParticle(p) { return pushCapped(this.particles, p); }

  makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  setSimple(on) {
    if (this.simple === on) return;
    this.simple = on;
    if (on && !this.baseSimple) {
      this.baseSimple = this.makeCanvas(this.W, this.H);
      this.baseSimple.getContext('2d').putImageData(new ImageData(paintWorld(world(this.state), true), this.W, this.H), 0, 0);
    }
    rt(this.state).allDirty = true;
  }

  resize(cssW, cssH, dpr, insets) {
    if (!(cssW > 0 && cssH > 0)) return; // never shrink the canvas to nothing
    const wasEmpty = !this.cssW;
    this.dpr = dpr;
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.cssW = cssW; this.cssH = cssH;
    if (insets) this.insets = insets;
    // The first real size (e.g. a phone finishing its layout): frame the map.
    if (this.state && (wasEmpty || !this.target)) this.fit();
    else if (this.state) this.clamp();
  }

  // Smallest zoom that covers the whole window with map. Zoom is continuous
  // (device pixels per tile); the map is drawn with smoothing off, so pixels
  // stay sharp at in-between zooms.
  minZoom() {
    const d = this.dpr;
    return Math.max((this.cssW * d) / this.W, (this.cssH * d) / this.H);
  }

  maxZoom() {
    // 8 device px per tile = 4 px per texel, the closest crisp step.
    return Math.max(this.minZoom(), 8 * this.dpr);
  }

  fit() {
    if (!this.cssW) return;
    this.cam.zoom = this.minZoom();
    this.cam.cx = this.W / 2; this.cam.cy = this.H / 2;
    this.clamp();
    this.target = { zoom: this.cam.zoom, cx: this.cam.cx, cy: this.cam.cy, anchor: null };
  }

  // The map is laid out against the full window; HUD insets only decide
  // where "centre" is (the free area between panels).
  origin() {
    const d = this.dpr;
    return { x: Math.round((this.cssW * d) / 2 - this.cam.cx * this.cam.zoom), y: Math.round((this.cssH * d) / 2 - this.cam.cy * this.cam.zoom) };
  }

  // Keep a camera ({zoom, cx, cy}) inside the map: the map always covers the
  // whole window, so the space backdrop never shows past its edge.
  clampCam(cam) {
    const { W, H } = this, d = this.dpr;
    // Whatever goes wrong, the map never disappears: back to the middle.
    if (!Number.isFinite(cam.zoom)) cam.zoom = this.minZoom();
    if (!Number.isFinite(cam.cx) || !Number.isFinite(cam.cy)) { cam.cx = W / 2; cam.cy = H / 2; cam.anchor = null; }
    cam.zoom = Math.max(this.minZoom(), Math.min(this.maxZoom(), cam.zoom));
    const vw = (this.cssW * d) / cam.zoom, vh = (this.cssH * d) / cam.zoom;
    cam.cx = Math.max(vw / 2, Math.min(W - vw / 2, cam.cx));
    cam.cy = Math.max(vh / 2, Math.min(H - vh / 2, cam.cy));
  }

  // One pixel scale: zoom settles on an even number of device pixels per
  // tile (2 per texel), so terrain, territory and sprites stay crisp. Far
  // out (below 2 px per tile) the overview zooms freely.
  snapZoom(z) {
    const d = this.dpr, min = this.minZoom();
    if (z < 2 * d) return Math.max(min, z);
    return Math.max(min, Math.min(this.maxZoom(), Math.round(z / (2 * d)) * 2 * d));
  }

  clamp() {
    this.clampCam(this.cam);
    if (this.target) this.clampCam(this.target);
  }

  // Zoom toward a target by a factor; the camera eases there over ~150 ms,
  // keeping the point under (sx, sy) fixed when given.
  zoomByFactor(f, sx, sy) {
    if (!(f > 0 && f < Infinity)) return;
    if (!this.target) this.fit();
    const t = this.target;
    // The wheel moves a raw zoom smoothly; the camera settles on the snapped one.
    t.raw = Math.max(this.minZoom(), Math.min(this.maxZoom(), (t.raw ?? t.zoom) * f));
    t.zoom = this.snapZoom(t.raw);
    if (sx !== undefined) t.anchor = { sx, sy, tile: this.screenToTileF(sx, sy) };
    else t.anchor = { sx: this.cssW / 2, sy: this.cssH / 2, tile: this.screenToTileF(this.cssW / 2, this.cssH / 2) };
  }

  // Step-wise zoom for keys and the landing camera: about a quarter per step.
  zoomBy(dir, sx, sy) {
    this.zoomByFactor(dir > 0 ? 1.25 : 0.8, sx, sy);
  }

  zoomTo(zoom) {
    if (!this.target) this.fit();
    this.zoomByFactor(zoom / this.target.zoom);
  }

  // Move the live camera toward its target (called once per frame).
  ease(dt) {
    const t = this.target;
    if (!t) return;
    this.clampCam(t);
    const k = 1 - Math.exp(-dt * 14);
    const c = this.cam;
    c.zoom += (t.zoom - c.zoom) * k;
    if (Math.abs(t.zoom - c.zoom) < 0.002) c.zoom = t.zoom;
    if (t.anchor) {
      // Re-anchor every frame so the point under the cursor stays put.
      const d = this.dpr;
      c.cx = t.anchor.tile.x - (t.anchor.sx * d - (this.cssW * d) / 2) / c.zoom;
      c.cy = t.anchor.tile.y - (t.anchor.sy * d - (this.cssH * d) / 2) / c.zoom;
      this.clampCam(c);
      if (c.zoom === t.zoom) { t.cx = c.cx; t.cy = c.cy; t.anchor = null; }
    } else {
      c.cx += (t.cx - c.cx) * k; c.cy += (t.cy - c.cy) * k;
      this.clampCam(c);
    }
  }

  // Dragging moves the camera directly.
  panBy(dxCss, dyCss) {
    if (!Number.isFinite(dxCss) || !Number.isFinite(dyCss)) return;
    const d = this.dpr;
    this.cam.cx -= (dxCss * d) / this.cam.zoom;
    this.cam.cy -= (dyCss * d) / this.cam.zoom;
    this.clampCam(this.cam);
    if (this.target) { this.target.zoom = this.target.raw = this.snapZoom(this.cam.zoom); this.target.cx = this.cam.cx; this.target.cy = this.cam.cy; this.target.anchor = null; }
  }

  // Glide to put a tile in the middle of the free area between the HUD panels.
  centerOn(x, y, instant = false) {
    if (!this.target) this.fit();
    const i = this.insets, d = this.dpr, z = this.target.zoom;
    const t = this.target;
    t.cx = x - ((i.left - i.right) / 2) * d / z;
    t.cy = y - ((i.top - i.bottom) / 2) * d / z;
    t.anchor = null;
    this.clampCam(t);
    if (instant) { this.cam.cx = t.cx; this.cam.cy = t.cy; this.cam.zoom = t.zoom; }
  }

  screenToTileF(sxCss, syCss) {
    const o = this.origin();
    return { x: (sxCss * this.dpr - o.x) / this.cam.zoom, y: (syCss * this.dpr - o.y) / this.cam.zoom };
  }

  screenToTile(sxCss, syCss) {
    const t = this.screenToTileF(sxCss, syCss);
    const x = Math.floor(t.x), y = Math.floor(t.y);
    if (x < 0 || y < 0 || x >= this.W || y >= this.H) return -1;
    return y * this.W + x;
  }

  tileToCss(x, y) {
    const o = this.origin();
    return { x: (o.x + (x + 0.5) * this.cam.zoom) / this.dpr, y: (o.y + (y + 0.5) * this.cam.zoom) / this.dpr };
  }

  colorOf(o) {
    if (!this.colors.has(o)) {
      const f = this.state.factions[o];
      const c = f ? f.color : NEUTRAL;
      // Your own border is brighter than anyone else's.
      this.colors.set(o, { rgb: hexRgb(c), edge: hexRgb(mixHex(c, '#ffffff', o === PLAYER ? 0.7 : 0.45)), glow: hexRgb(mixHex(c, '#ffffff', 0.3)), kind: f?.kind });
    }
    return this.colors.get(o);
  }

  // Recompute ownership pixels for changed tiles (and their neighbours).
  updateOverlay() {
    const st = this.state, c = rt(st), W = this.W, H = this.H;
    if (c.allDirty) this.colors.clear(); // colours may have been dealt out on landing
    const img = this.overImg.data;
    const owner = st.owner, terrain = world(st).terrain;
    // Each tile is 2x2 texels: a solid tint inside, and a bright border
    // one texel wide (2 px at the default zoom) along the outer edge.
    const W2 = W * 2;
    const put = (q, rgb, a) => { img[q] = rgb[0]; img[q + 1] = rgb[1]; img[q + 2] = rgb[2]; img[q + 3] = a; };
    // Fairly solid fills (no see-through look); your own empire is the
    // most solid, with a bright edge and a soft glow on the land around it.
    const fillA0 = this.simple ? 215 : 142, mineA = this.simple ? 230 : 158;
    const me = this.colorOf(PLAYER);
    const paint = i => {
      const o = owner[i];
      const x = i % W, y = (i - x) / W;
      const q0 = ((y * 2) * W2 + x * 2) * 4, q1 = q0 + W2 * 4;
      if (!o || !isLand(terrain[i]) || (o === this.holdOwner && !this.revealed(i))) {
        img[q0 + 3] = 0; img[q0 + 7] = 0; img[q1 + 3] = 0; img[q1 + 7] = 0;
        // Glow: unclaimed land right next to your border.
        if (!o && isLand(terrain[i]) && PLAYER !== this.holdOwner) {
          const mine = j => owner[j] === PLAYER;
          if ((x > 0 && mine(i - 1)) || (x < W - 1 && mine(i + 1)) || (y > 0 && mine(i - W)) || (y < H - 1 && mine(i + W))) {
            put(q0, me.glow, 60); put(q0 + 4, me.glow, 60); put(q1, me.glow, 60); put(q1 + 4, me.glow, 60);
          }
        }
        return;
      }
      const col = this.colorOf(o);
      const fillA = o === PLAYER ? mineA : fillA0;
      const diff = j => owner[j] !== o && isLand(terrain[j]);
      const L = x > 0 && diff(i - 1), Rt = x < W - 1 && diff(i + 1), U = y > 0 && diff(i - W), D = y < H - 1 && diff(i + W);
      put(q0, L || U ? col.edge : col.rgb, L || U ? 255 : fillA);
      put(q0 + 4, Rt || U ? col.edge : col.rgb, Rt || U ? 255 : fillA);
      put(q1, L || D ? col.edge : col.rgb, L || D ? 255 : fillA);
      put(q1 + 4, Rt || D ? col.edge : col.rgb, Rt || D ? 255 : fillA);
    };
    // What each tile last showed: tiles that just became ours flash (spec G4).
    if (!this.seen || this.seen.length !== W * H) { this.seen = new Uint8Array(owner); this.flashes = []; }
    const seen = this.seen;
    // Only the 64-tile blocks that changed are sent to the canvas.
    const B = 64, BW = Math.ceil(W / B), blocks = new Set();
    const touch = i => blocks.add(Math.floor(Math.floor(i / W) / B) * BW + Math.floor((i % W) / B));
    if (c.allDirty) {
      for (let i = 0; i < W * H; i++) paint(i);
      for (let k = 0; k < BW * Math.ceil(H / B); k++) blocks.add(k);
      seen.set(owner);
      c.allDirty = false;
      c.dirty.length = 0;
    } else if (c.dirty.length) {
      const fresh = [];
      for (const i of c.dirty) {
        if (seen[i] !== owner[i]) {
          if (owner[i] === PLAYER && fresh.length < 4000) fresh.push(i);
          seen[i] = owner[i];
        }
        paint(i); touch(i);
        const x = i % W;
        if (x > 0) { paint(i - 1); touch(i - 1); }
        if (x < W - 1) { paint(i + 1); touch(i + 1); }
        if (i >= W) { paint(i - W); touch(i - W); }
        if (i + W < W * H) { paint(i + W); touch(i + W); }
      }
      c.dirty.length = 0;
      if (fresh.length) { this.flashes.push({ tiles: fresh, life: FLASH }); if (this.flashes.length > 12) this.flashes.shift(); }
    } else return;
    for (const k of blocks) this.overCtx.putImageData(this.overImg, 0, 0, (k % BW) * B * 2, Math.floor(k / BW) * B * 2, B * 2, B * 2);
  }

  // Bright outline of one civilization's whole territory (hover/inspect).
  updateHighlight(owner, now) {
    if (owner === this.hiOwner && now - this.hiTime < 400) return;
    this.hiOwner = owner; this.hiTime = now;
    const ctx = this.hi.getContext('2d');
    ctx.clearRect(0, 0, this.W, this.H);
    if (owner <= 0) return;
    const img = ctx.createImageData(this.W, this.H);
    const st = this.state, W = this.W, o = owner;
    for (let i = 0; i < W * this.H; i++) {
      if (st.owner[i] !== o) continue;
      const x = i % W;
      const edge = (x > 0 && st.owner[i - 1] !== o) || (x < W - 1 && st.owner[i + 1] !== o) || (i >= W && st.owner[i - W] !== o) || (i + W < st.owner.length && st.owner[i + W] !== o);
      if (edge) { img.data[i * 4] = 255; img.data[i * 4 + 1] = 255; img.data[i * 4 + 2] = 255; img.data[i * 4 + 3] = 255; }
    }
    ctx.putImageData(img, 0, 0);
  }

  updateLabels() {
    const st = this.state;
    if (st.time - this.labelTime < 1 && this.labels.size) return;
    this.labelTime = st.time;
    for (const f of st.factions) {
      if (!f || !f.alive || f.tiles < 8) { if (f) this.labels.delete(f.id); continue; }
      let x = Math.round(f.sx / f.tiles), y = Math.round(f.sy / f.tiles);
      if (st.owner[y * st.w + x] !== f.id) {
        let found = null;
        for (let r = 1; r < 60 && !found; r++) {
          for (let k = 0; k < r * 8 && !found; k++) {
            const a = (k / (r * 8)) * Math.PI * 2;
            const xx = Math.round(x + Math.cos(a) * r), yy = Math.round(y + Math.sin(a) * r);
            if (xx >= 0 && yy >= 0 && xx < st.w && yy < st.h && st.owner[yy * st.w + xx] === f.id) found = { x: xx, y: yy };
          }
        }
        if (found) ({ x, y } = found);
      }
      this.labels.set(f.id, { x, y });
    }
  }

  burst(x, y, color, n = 14) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, v = 6 + Math.random() * 14;
      pushCapped(this.particles, { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.8 + Math.random() * 0.5, color });
    }
  }

  // A ship streaks down onto (x, y), then impacts with a flash, debris, a
  // shockwave, a shake and a crater. The owner's territory appears on impact.
  // small: the dropship version (no crater, no hidden territory).
  crashLanding(x, y, { small = false, owner = 0, color = '#3fd0ff' } = {}) {
    this.fx.push({ x, y, t: 0, dur: small ? 0.7 : 1.2, small, owner, color });
    if (owner) { this.holdOwner = owner; this.landing = owner; this.reveal = null; rt(this.state).allDirty = true; }
  }

  revealed(i) {
    const r = this.reveal;
    if (!r) return false;
    const x = i % this.W, y = (i - x) / this.W;
    return (x - r.x) ** 2 + (y - r.y) ** 2 <= r.r * r.r;
  }

  // Grow the revealed circle and repaint the ring of tiles it just uncovered.
  advanceReveal(dt) {
    const r = this.reveal;
    if (!r) return;
    const st = this.state, c = rt(st), lin = mapScale(st);
    const prev = r.r;
    r.r += dt * 32 * lin;
    const R = Math.ceil(r.r);
    for (let y = Math.max(0, r.y - R); y <= Math.min(this.H - 1, r.y + R); y++) {
      for (let x = Math.max(0, r.x - R); x <= Math.min(this.W - 1, r.x + R); x++) {
        const d2 = (x - r.x) ** 2 + (y - r.y) ** 2;
        if (d2 > prev * prev - 2 * prev && d2 <= r.r * r.r + 2 * r.r) c.dirty.push(y * this.W + x);
      }
    }
    if (r.r > 30 * lin) { this.reveal = null; this.holdOwner = 0; c.allDirty = true; }
  }

  // Zoomed-out structure badge: a fixed-size shape in the owner's colour
  // with a white glyph (pentagon = starport, hexagon = bastion, diamond =
  // spire, square = capital, circle = everything else).
  drawBadge(p, kind, color, accent, level = 1) {
    const ctx = this.ctx, d = this.dpr;
    const site = kind === 'site';
    const R = Math.round((site ? 5.5 : 7.5) * d);
    const sides = { starport: 5, bastion: 6, spire: 4, capital: 4 }[kind] || 0;
    const fill = site && color === NEUTRAL ? accent[0] : color;
    const cx = Math.round(p.x), cy = Math.round(p.y);
    ctx.beginPath();
    if (sides) {
      const rot = kind === 'capital' ? Math.PI / 4 : -Math.PI / 2;
      const rr = kind === 'capital' ? R * 1.25 : R * 1.1;
      for (let k = 0; k < sides; k++) {
        const a = rot + (k / sides) * Math.PI * 2;
        const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
        if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.closePath();
    } else ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = shadeColor(fill, 0.78);
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, 1.5 * d);
    ctx.strokeStyle = '#0a0a14';
    ctx.stroke();
    const g = glyphCanvas(kind);
    const gs = Math.max(1, Math.round((site ? 1.2 : 1.7) * d));
    ctx.drawImage(g, cx - Math.round((g.width * gs) / 2), cy - Math.round((g.height * gs) / 2), g.width * gs, g.height * gs);
    if (level > 1) this.levelTag(cx - R - 2 * d, cy - R - 6 * d, level);
    return { p: { x: cx, y: cy + R }, w: R * 2, h: R * 2 };
  }

  // Small white-on-black level number, as in FrontWars.
  levelTag(x, y, level) {
    const ctx = this.ctx, d = this.dpr;
    const s = Math.round(9 * d);
    ctx.fillStyle = '#0a0a14';
    ctx.fillRect(Math.round(x), Math.round(y), s, s);
    ctx.font = `700 ${Math.round(8 * d)}px "Alien Body", monospace`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(level), Math.round(x + s / 2), Math.round(y + s / 2 + d * 0.5));
  }

  // Rails: for every civilization, a minimum spanning tree over its
  // buildings and capital (short links over its own land only), drawn as
  // white sleepers on a dark bed. Recomputed once a second.
  railNetwork() {
    const st = this.state;
    if (this.rails && st.time - this.railsTime < 1) return this.rails;
    this.railsTime = st.time;
    const lin = mapScale(st), maxLen = 45 * lin;
    const byOwner = new Map();
    const add = (o, x, y) => { if (!o) return; if (!byOwner.has(o)) byOwner.set(o, []); byOwner.get(o).push({ x, y }); };
    for (const b of st.buildings) add(st.owner[b.y * st.w + b.x], b.x, b.y);
    for (const s of st.sites) if ((s.type === 'capital' || s.type === 'citadel') && byOwner.has(siteOwner(st, s))) add(siteOwner(st, s), s.x, s.y);
    const segs = [];
    const ownLine = (o, a, b) => {
      for (const f of [0.2, 0.4, 0.5, 0.6, 0.8]) {
        const x = Math.round(a.x + (b.x - a.x) * f), y = Math.round(a.y + (b.y - a.y) * f);
        if (st.owner[y * st.w + x] !== o) return false;
      }
      return true;
    };
    for (const [o, nodes] of byOwner) {
      if (nodes.length < 2) continue;
      const inTree = [nodes[0]], rest = nodes.slice(1);
      while (rest.length) {
        let best = null, bd = Infinity, bi = -1;
        for (let i = 0; i < rest.length; i++) {
          for (const t of inTree) {
            const dd = Math.hypot(rest[i].x - t.x, rest[i].y - t.y);
            if (dd < bd) { bd = dd; best = t; bi = i; }
          }
        }
        const n = rest.splice(bi, 1)[0];
        inTree.push(n);
        if (bd <= maxLen && ownLine(o, best, n)) segs.push({ x0: best.x, y0: best.y, x1: n.x, y1: n.y, len: bd });
      }
    }
    this.rails = segs;
    return segs;
  }

  drawRails(T, z, now, motion, near) {
    const ctx = this.ctx, d = this.dpr;
    const segs = this.railNetwork();
    if (!segs.length) return;
    const bed = near ? Math.max(3 * d, z * 0.55) : 3 * d;
    ctx.lineCap = 'butt';
    ctx.strokeStyle = 'rgba(16,12,24,0.85)';
    ctx.lineWidth = bed;
    ctx.beginPath();
    for (const s of segs) { const a = T(s.x0 + 0.5, s.y0 + 0.5), b = T(s.x1 + 0.5, s.y1 + 0.5); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
    ctx.stroke();
    ctx.strokeStyle = '#f2ecff';
    ctx.lineWidth = bed * 0.5;
    ctx.setLineDash([bed * 0.6, bed * 0.6]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (!near || !motion) return;
    // A little train shuttles along each line.
    for (const s of segs) {
      const u = (now * 6 * mapScale(this.state)) / Math.max(1, s.len) + (s.x0 * 0.37 + s.y1 * 0.11);
      const f = u % 2 < 1 ? u % 2 : 2 - (u % 2);
      const p = T(s.x0 + 0.5 + (s.x1 - s.x0) * f, s.y0 + 0.5 + (s.y1 - s.y0) * f);
      const w = Math.round(bed * 1.6), h = Math.round(bed * 0.9);
      ctx.fillStyle = '#0a0a14'; ctx.fillRect(Math.round(p.x - w / 2) - 1, Math.round(p.y - h / 2) - 1, w + 2, h + 2);
      ctx.fillStyle = '#d8323c'; ctx.fillRect(Math.round(p.x - w / 2), Math.round(p.y - h / 2), w, h);
      ctx.fillStyle = '#ffd0d0'; ctx.fillRect(Math.round(p.x - w / 2) + 1, Math.round(p.y - h / 2) + 1, Math.max(1, Math.round(w / 3)), Math.max(1, Math.round(h / 3)));
    }
  }

  // Start a building's rise-from-the-ground animation.
  raise(id, now) {
    this.rising.set(id, now);
  }

  shake(seconds, amp) {
    this.shakeT = Math.max(this.shakeT, seconds);
    this.shakeAmp = Math.max(this.shakeT > seconds ? this.shakeAmp : 0, amp);
  }

  // Show for a second which way a new (or re-aimed) attack will push.
  aim(x0, y0, x1, y1, color) {
    this.aims = [{ x0, y0, x1, y1, color, life: 1.2 }];
  }

  // A battleship shell arcing from (x0, y0) to (x1, y1); bursts on arrival.
  shell(x0, y0, x1, y1) {
    this.shells.push({ x0, y0, x1, y1, t: 0, dur: 0.5 });
  }

  // A small column of survivors walking from a front back to the capital.
  march(x0, y0, x1, y1, color, n = 3, species = 'terran') {
    const dur = Math.min(1.8, 0.6 + Math.hypot(x1 - x0, y1 - y0) / (60 * mapScale(this.state)));
    this.marches.push({ x0, y0, x1, y1, color, t: 0, dur, n, species });
  }

  // An alien soldier of its species: pose 0-1 walks, 2 attacks.
  alien(x, y, s, color, species, pose, flip = false) {
    const n = `a_${species}_${pose}`;
    if (!hasArt(n)) return this.walker(Math.round(x), Math.round(y), Math.max(1, Math.round(s * 9)), color, pose);
    return drawArt(this.ctx, n, color, x, y, s, flip);
  }

  // An alien war walker: a domed cockpit in its owner's colour on three legs.
  walker(x, y, u, color, step) {
    const ctx = this.ctx, R = (a, b, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x + a * u, y + b * u, w * u, h * u); };
    const s = step & 1;
    R(-3, -6, 6, 5, '#0a0612'); R(-2, -5, 4, 3, color); R(-2, -5, 2, 1, '#ffffff'); R(0, -4, 1, 1, '#0a0612');
    R(s ? -3 : -2, -2, 1, s ? 2 : 3, '#d8d2f0'); R(0, -2, 1, s ? 3 : 2, '#d8d2f0'); R(s ? 2 : 1, -2, 1, s ? 2 : 3, '#d8d2f0');
  }

  drawMarches(T, dt) {
    const d = this.dpr;
    this.marches = this.marches.filter(m => (m.t += dt) < m.dur);
    for (const m of this.marches) {
      const L = Math.hypot(m.x1 - m.x0, m.y1 - m.y0) || 1, nx = -(m.y1 - m.y0) / L, ny = (m.x1 - m.x0) / L;
      for (let k = 0; k < m.n; k++) {
        const f = m.t / m.dur * 1.25 - k * 0.03;
        if (f <= 0 || f >= 1) continue;
        const side = ((k % 3) - 1) * 2.4;
        const p = T(m.x0 + 0.5 + (m.x1 - m.x0) * f + nx * side, m.y0 + 0.5 + (m.y1 - m.y0) * f + ny * side);
        this.alien(p.x, p.y - Math.abs(Math.sin(m.t * 11 + k)) * 3 * d, this.artScale() * 0.62, m.color, m.species, Math.floor(m.t * 9 + k) % 2, m.x1 < m.x0);
      }
    }
  }

  pop(x, y, text, color = '#ffffff') {
    this.pops.push({ x, y, text, color, life: 1.3, max: 1.3 });
    if (this.pops.length > 24) this.pops.shift();
  }

  impact(f) {
    const { x, y, small } = f;
    this.burst(x, y, '#fff6c8', small ? 8 : 18);
    this.burst(x, y, '#ff9a3c', small ? 10 : 30);
    this.burst(x, y, '#6a6070', small ? 6 : 20);
    this.ring(x, y, '#ffe9a8', small ? 6 : 14);
    if (!small) { this.ring(x, y, f.color, 22); this.stampCrater(x, y); }
    this.shake(small ? 0.2 : 0.45, small ? 2 : 5);
    this.onImpact?.(small);
    if (f.owner && this.holdOwner === f.owner) { this.landing = 0; this.reveal = { x: f.x, y: f.y, r: 0 }; }
  }

  // Scorch a small crater into the painted terrain (cosmetic only).
  stampCrater(cx, cy) {
    const ctx = this.base.getContext('2d');
    const terrain = world(this.state).terrain;
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx, y = cy + dy, r = Math.hypot(dx, dy);
        if (x < 0 || y < 0 || x >= this.W || y >= this.H || r > 4.2 || !isLand(terrain[y * this.W + x])) continue;
        if (r < 2.2) ctx.fillStyle = (dx + dy) & 1 ? '#1b1418' : '#251c20';
        else if (r < 3.2) ctx.fillStyle = (dx * 3 + dy) % 4 ? '#3a2c2a' : '#5a4436';
        else if ((dx + dy * 2) % 3 === 0) ctx.fillStyle = '#7a6250';
        else continue;
        ctx.fillRect(x * 2, y * 2, 2, 2); // the base is 2 texels per tile
      }
    }
  }

  drawFx(T, z, dt, motion) {
    const ctx = this.ctx, d = this.dpr;
    for (const f of this.fx) {
      f.t += dt;
      const k = Math.min(1, f.t / f.dur);
      if (k >= 1) { f.done = true; this.impact(f); continue; }
      // Falls in from the upper left, accelerating.
      const e = k * k;
      const dist = f.small ? 30 : 70;
      const sx = f.x - dist * (1 - e), sy = f.y - dist * 1.2 * (1 - e);
      const u = Math.max(2, Math.round(z / 2));
      // Fire trail.
      for (let j = 1; j <= 10; j++) {
        const tk = Math.max(0, k - j * 0.025), te = tk * tk;
        const tx = f.x - dist * (1 - te), ty = f.y - dist * 1.2 * (1 - te);
        ctx.fillStyle = j < 3 ? '#fff2a8' : j < 6 ? '#ff9a3c' : '#a03a2a';
        const q = T(tx + 0.5, ty + 0.5), size = Math.max(u, (f.small ? 2 : 4) * u - j * u * 0.3);
        if (!motion && j % 2) continue;
        ctx.fillRect(Math.round(q.x - size / 2), Math.round(q.y - size / 2), size, size);
      }
      const spr = spriteCanvas('fleet', f.color);
      const sc = Math.max(1, Math.round((z / 2) * (f.small ? 1 : 2)));
      const p = T(sx + 0.5, sy + 0.5);
      if (hasArt('fleet')) drawArt(ctx, 'fleet', f.color, p.x, p.y, this.artScale() * (f.small ? 1 : 2));
      else ctx.drawImage(spr, Math.round(p.x - (spr.width * sc) / 2), Math.round(p.y - (spr.height * sc) / 2), spr.width * sc, spr.height * sc);
      // Target marker on the ground.
      this.dotCircle(T(f.x + 0.5, f.y + 0.5), (f.small ? 3 : 6) * z * (1 - k * 0.6), '#ffe066', Math.max(1, d));
    }
    this.fx = this.fx.filter(f => !f.done);
  }

  // Each batch of freshly captured tiles flashes white, then fades.
  drawFlashes(o, z, dt, reduced) {
    if (!this.flashes || !this.flashes.length) return;
    const ctx = this.ctx, W = this.W, s = Math.ceil(z);
    ctx.fillStyle = '#fff6dc';
    for (const f of this.flashes) {
      ctx.globalAlpha = (reduced ? 0.3 : 0.65) * Math.max(0, f.life / FLASH);
      for (const i of f.tiles) { const x = i % W; ctx.fillRect(Math.floor(o.x + x * z), Math.floor(o.y + (i - x) / W * z), s, s); }
    }
    ctx.globalAlpha = 1;
    this.flashes = this.flashes.filter(f => (f.life -= dt) > 0);
  }

  drawPops(T, dt) {
    const ctx = this.ctx, d = this.dpr;
    this.pops = this.pops.filter(p => (p.life -= dt) > 0);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(POP_PX * d)}px "Alien Body", monospace`;
    ctx.lineWidth = Math.max(2, 3 * d);
    ctx.strokeStyle = 'rgba(5,4,12,0.9)';
    for (const p of this.pops) {
      const k = 1 - p.life / p.max;
      const q = T(p.x + 0.5, p.y + 0.5);
      const y = Math.round(q.y - 10 * d - k * 26 * d);
      ctx.globalAlpha = Math.min(1, p.life / 0.4);
      ctx.strokeText(p.text, Math.round(q.x), y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, Math.round(q.x), y);
    }
    ctx.globalAlpha = 1;
  }

  drawIntent(a, b, it, z, now, motion) {
    const ctx = this.ctx, d = this.dpr;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 8 * d) return;
    const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
    const u = Math.max(2, Math.round(Math.min(z, 3 * d) * it.weight));
    const stepPx = u * 3;
    const shift = motion ? (now * 40 * d) % stepPx : 0;
    // Marching dashes towards the target, outlined so they read on any terrain.
    for (let t = shift; t < len - u * 4; t += stepPx) {
      const x = Math.round(a.x + ux * t), y = Math.round(a.y + uy * t);
      ctx.fillStyle = '#12060a'; ctx.fillRect(x - u, y - u, u * 2 + 1, u * 2 + 1);
      ctx.fillStyle = it.color; ctx.fillRect(x - u / 2, y - u / 2, u, u);
    }
    // Arrowhead.
    const hx = b.x, hy = b.y, s = u * 5;
    const px = -uy, py = ux;
    ctx.beginPath();
    ctx.moveTo(Math.round(hx), Math.round(hy));
    ctx.lineTo(Math.round(hx - ux * s + px * s * 0.6), Math.round(hy - uy * s + py * s * 0.6));
    ctx.lineTo(Math.round(hx - ux * s - px * s * 0.6), Math.round(hy - uy * s - py * s * 0.6));
    ctx.closePath();
    ctx.lineWidth = Math.max(2, u);
    ctx.strokeStyle = '#12060a'; ctx.stroke();
    ctx.fillStyle = it.color; ctx.fill();
    if (it.label) {
      ctx.font = `700 ${Math.round(11 * d)}px "Alien Body", monospace`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const mx = Math.round((a.x + b.x) / 2), my = Math.round((a.y + b.y) / 2 - 8 * d);
      ctx.lineWidth = Math.max(2, 3 * d); ctx.strokeStyle = 'rgba(5,4,12,0.9)';
      ctx.strokeText(it.label, mx, my);
      ctx.fillStyle = '#ffb4b4'; ctx.fillText(it.label, mx, my);
    }
  }

  // The training pointer: a pixel hand tapping the target, with a ripple on
  // each tap (works as a mouse click or a finger tap).
  drawPointer(p, now, motion) {
    const ctx = this.ctx, d = this.dpr;
    const u = Math.max(3, Math.round(3 * d));
    const phase = motion ? (now * 1.1) % 1 : 0.3;
    const press = phase > 0.45 && phase < 0.6;
    if (motion && phase > 0.5) this.dotCircle(p, (2 + (phase - 0.5) * 22) * u, '#ffe066', u, true);
    else if (!motion) this.dotCircle(p, 6 * u, '#ffe066', u, true);
    const rows = ['...oo....', '..oho....', '..oao....', '..oaoooo.', '.ooaoaoao', 'oaoaaaaao', 'oaaaaaaao', '.oaaaaao.', '..ooooo..'];
    // Fingertip on the target, hand below it; it dips when it taps.
    const x0 = Math.round(p.x - 3.5 * u), y0 = Math.round(p.y - (press ? 0 : 1.5) * u);
    const col = { o: '#1a1020', a: '#ffe2c4', h: '#ffffff' };
    for (let y = 0; y < rows.length; y++) for (let x = 0; x < 9; x++) {
      const c = col[rows[y][x]];
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(x0 + x * u, y0 + y * u, u, u);
    }
  }

  ring(x, y, color, r = 10) {
    pushCapped(this.particles, { ring: true, x, y, r0: 1, r, life: 0.9, max: 0.9, color });
  }

  render(ui) {
    const st = this.state, ctx = this.ctx;
    if (!st) return;
    this.ease(ui.dt || 0.016);
    const z = this.cam.zoom, d = this.dpr;
    const o = this.origin();
    const now = ui.now / 1000;
    const motion = !ui.reducedMotion;
    if (this.shakeT > 0) {
      this.shakeT -= ui.dt || 0.016;
      if (motion) {
        const a = Math.round(this.shakeAmp * d * Math.min(1, this.shakeT / 0.15));
        o.x += Math.round((Math.random() * 2 - 1) * a); o.y += Math.round((Math.random() * 2 - 1) * a);
      }
    }
    // Even while shaking, the map covers the whole canvas (no backdrop at the edges).
    o.x = Math.min(0, Math.max(this.canvas.width - this.W * z, o.x));
    o.y = Math.min(0, Math.max(this.canvas.height - this.H * z, o.y));
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // Space backdrop at a fixed pixel scale.
    const bs = Math.max(2, Math.round(2 * d));
    const sky = backdropCanvas(st.theme, Math.ceil(this.canvas.width / bs), Math.ceil(this.canvas.height / bs));
    ctx.drawImage(sky, 0, 0, sky.width * bs, sky.height * bs);

    // Map frame, terrain, ownership.
    ctx.fillStyle = '#05040a';
    ctx.fillRect(o.x - z, o.y - z, (this.W + 2) * z, (this.H + 2) * z);
    ctx.drawImage(this.simple && this.baseSimple ? this.baseSimple : this.base, o.x, o.y, this.W * z, this.H * z);
    this.advanceReveal(ui.reducedMotion ? 99 : ui.dt || 0.016);
    this.updateOverlay();
    ctx.drawImage(this.over, o.x, o.y, this.W * z, this.H * z);
    this.drawFlashes(o, z, ui.dt || 0.016, ui.reducedMotion);
    const hiOwner = ui.hoverOwner > 0 ? ui.hoverOwner : ui.inspectOwner;
    this.updateHighlight(hiOwner || 0, ui.now);
    if (hiOwner > 0) {
      ctx.globalAlpha = motion ? 0.55 + 0.35 * Math.sin(now * 4) : 0.8;
      ctx.drawImage(this.hi, o.x, o.y, this.W * z, this.H * z);
      ctx.globalAlpha = 1;
    }

    const T = (x, y) => ({ x: o.x + x * z, y: o.y + y * z });
    const ev = eventPhase(st);

    // Defense ranges.
    const hx = ui.hoverTile >= 0 ? ui.hoverTile % st.w : -1, hy = ui.hoverTile >= 0 ? Math.floor(ui.hoverTile / st.w) : -1;
    for (const s of st.sites) {
      const so = siteOwner(st, s);
      const lin = mapScale(st);
      // Ranges show only while you point inside them, so the map stays clean.
      const near = r => hx >= 0 && Math.hypot(hx - s.x, hy - s.y) <= r;
      if (s.type === 'turret' && isPowered(st, s) && near(SITE_TYPES.turret.radius * lin)) this.dotCircle(T(s.x + 0.5, s.y + 0.5), SITE_TYPES.turret.radius * lin * z, ev.type === 'surge' && ev.active ? '#ff6a4a' : '#ff3b3b', z);
      if (s.type === 'hub' && so && !empActive(st, s) && near(SITE_TYPES.hub.radius * lin)) this.dotCircle(T(s.x + 0.5, s.y + 0.5), SITE_TYPES.hub.radius * lin * z, '#b8ff5a', z * 3);
      if ((s.type === 'capital' || s.type === 'citadel') && isShielded(st, s)) {
        const r = (4.5 + (motion ? Math.sin(now * 3) * 0.4 : 0)) * z;
        this.dotCircle(T(s.x + 0.5, s.y + 0.5), r, '#c4ff6a', Math.max(1, z / 2), true);
      }
    }

    // Attack fronts: the next tiles each attack will take.
    for (const a of st.attacks) {
      if (!a.frontier) continue;
      // The player's own fronts pulse so the advancing edge reads as alive.
      const mine = motion && Math.floor(now * 5) % 2 ? '#ffd25e' : '#fff2a8';
      const col = a.target === PLAYER ? '#ff2a2a' : a.attacker === PLAYER ? mine : mixHex(st.factions[a.attacker].color, '#ffffff', 0.3);
      ctx.fillStyle = col;
      const front = a.frontier.v;
      const end = Math.min(front.length, 200);
      for (let k = 0; k < end; k++) {
        const i = front[k];
        if (st.owner[i] !== a.target) continue;
        if (motion && (k + Math.floor(now * 8)) % 3 === 0) continue;
        const x = i % this.W, y = (i - x) / this.W;
        // Snap to whole pixels so neighbouring front tiles never leave gaps.
        const px = Math.floor(o.x + x * z), py = Math.floor(o.y + y * z);
        ctx.fillRect(px, py, Math.floor(o.x + (x + 1) * z) - px, Math.floor(o.y + (y + 1) * z) - py);
      }
    }

    // Route preview: where a click would march (dotted, marching ants).
    if (ui.route && ui.route.length) {
      const step = Math.max(2, Math.round(6 / Math.max(0.5, z / d)));
      const off = motion ? Math.floor(now * 8) % step : 0;
      const u = Math.max(2, Math.round(2 * d));
      for (let k = off; k < ui.route.length; k += step) {
        const i = ui.route[k];
        const p = T((i % st.w) + 0.5, Math.floor(i / st.w) + 0.5);
        ctx.fillStyle = '#0a0a14'; ctx.fillRect(Math.round(p.x) - u, Math.round(p.y) - u, u * 2 + 1, u * 2 + 1);
        ctx.fillStyle = '#fff2a8'; ctx.fillRect(Math.round(p.x) - u + 1, Math.round(p.y) - u + 1, u * 2 - 1, u * 2 - 1);
      }
    }

    // The player's own aim arrow, fading out.
    this.aims = this.aims.filter(a => (a.life -= ui.dt || 0.016) > 0);
    for (const a of this.aims) {
      ctx.globalAlpha = Math.min(1, a.life / 0.4);
      this.drawIntent(T(a.x0 + 0.5, a.y0 + 0.5), T(a.x1 + 0.5, a.y1 + 0.5), { color: a.color, weight: 1, label: '' }, z, now, motion);
      ctx.globalAlpha = 1;
    }

    // Enemy intent: arrows from attacking empires to where they are pushing into you.
    for (const it of ui.intents || []) this.drawIntent(T(it.x0 + 0.5, it.y0 + 0.5), T(it.x1 + 0.5, it.y1 + 0.5), it, z, now, motion);

    // Structures, with two levels of detail (like FrontWars). Zoomed out,
    // every structure is a fixed-size badge: an owner-coloured shape with a
    // white glyph. Zoomed in, it is a large detailed sprite on a ground
    // shadow. Rails link each civilization's structures at both levels.
    const sc = Math.max(1, Math.round(z / 2));
    const near = z / d >= 2.6;
    const ps = Math.max(1, Math.round(z / 2)); // sprite texel = terrain texel (2 per tile)
    // Lights blink out of step with each other.
    const frameAt = (x, y) => (motion ? Math.floor(now * 2 + ((x * 7 + y * 13) % 10) / 10) % 2 : 0);
    this.drawRails(T, z, now, motion, near);
    const as = this.artScale();
    this.drawProps(T, now);
    const drawStructure = (name, x, y, color, opts = {}) => {
      const p = T(x + 0.5, y + 0.5);
      if (hasArt(name)) {
        const k = Math.min(1, opts.rise ?? 1), s = as * (opts.big || 1) * (k < 1 ? 0.35 + 0.65 * (1 - (1 - k) ** 3) * (1 + 0.25 * Math.sin(k * Math.PI)) : 1);
        const e = drawArt(ctx, name, color, p.x, p.y, s);
        if (opts.level > 1 && near) this.levelTag(Math.round(p.x - 62 * s), Math.round(p.y - 62 * s), opts.level);
        return { p: { x: p.x, y: p.y + e.h * 0.2 }, w: Math.min(e.w, 150 * s), h: e.ay * 0.9 };
      }
      if (!near) return this.drawBadge(p, opts.badge || 'site', color, spriteAccent(name), opts.level);
      const spr = spriteCanvasHi(name, color, frameAt(x, y));
      const w = spr.width * ps, h = spr.height * ps;
      const base = Math.round(p.y + ps * 2);
      const k = opts.rise ?? 1;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(Math.round(p.x), base, w * 0.55, Math.max(2, ps * 2.2), 0, 0, Math.PI * 2);
      ctx.fill();
      if (k >= 1) ctx.drawImage(spr, Math.round(p.x - w / 2), base - h, w, h);
      else if (k > 0) {
        // Rising out of the ground: the top of the sprite appears first.
        const rows = Math.max(1, Math.round(spr.height * k));
        ctx.drawImage(spr, 0, 0, spr.width, rows, Math.round(p.x - w / 2), base - rows * ps, w, rows * ps);
      }
      if (opts.level > 1) this.levelTag(Math.round(p.x - w / 2), base - h, opts.level);
      return { p: { x: p.x, y: base }, w, h };
    };
    for (const b of st.buildings) {
      const bo = st.owner[b.y * st.w + b.x];
      const lvl = b.level || 1;
      const t0 = this.rising.get(b.id);
      let rise = 1;
      if (t0 !== undefined) {
        rise = motion ? (ui.now - t0) / 700 : 1;
        if (rise >= 1) this.rising.delete(b.id);
      }
      drawStructure(lvl > 1 ? `${b.type}_${lvl}` : b.type, b.x, b.y, bo ? st.factions[bo].color : NEUTRAL, { badge: b.type, rise, level: lvl });
    }
    // Drag-and-drop ghost: green where the building can go, red (with the
    // reason) where it cannot; a Bastion shows the reach of its defence.
    let ghostLabel = null;
    if (ui.ghost) {
      const g = ui.ghost, col = g.ok ? '#7ff0c8' : '#ff4b3e';
      const c = T(g.x + 0.5, g.y + 0.5);
      if (g.radius) this.dotCircle(c, g.radius * z, col, Math.max(2, Math.round(3 * d)));
      ctx.globalAlpha = 0.65;
      const r = drawStructure(g.level > 1 ? `${g.type}_${g.level}` : g.type, g.x, g.y, g.ok ? st.factions[PLAYER].color : '#7a7a8a', { badge: g.type, level: g.level });
      ctx.globalAlpha = 1;
      const half = Math.max(3 * d, z * 1.5);
      ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, 2 * d);
      ctx.strokeRect(Math.round(c.x - half), Math.round(c.y - half), Math.round(half * 2), Math.round(half * 2));
      // Its label goes on top of everything, map labels included.
      ghostLabel = { text: g.label, x: Math.round(c.x), y: Math.round(r && r.h ? r.p.y - r.h - 6 * d : c.y - 18 * d), col };
    }
    for (const s of st.sites) {
      const so = siteOwner(st, s);
      const color = so ? st.factions[so].color : NEUTRAL;
      if (this.landing && so === this.landing) continue;
      let name = s.type;
      if (s.type === 'capital') name = s.id === 'enemy-capital' ? CAPITAL_SPRITE[st.theme] : s.id === 'player-capital' ? 'fortress' : ['normal', 'normal', 'normal', 'normal_2', 'normal_2', 'normal_3'][st.factions[s.faction]?.tier || 1];
      const r = drawStructure(name, s.x, s.y, color, { badge: s.type === 'capital' || s.type === 'citadel' ? 'capital' : 'site' });
      if (empActive(st, s)) {
        ctx.strokeStyle = '#7fd8ff'; ctx.lineWidth = Math.max(1, d);
        if (!motion || Math.floor(now * 6) % 2) ctx.strokeRect(r.p.x - r.w / 2 - 2, r.p.y - r.h - 2, r.w + 4, r.h + 4);
      }
      if (ui.highlights && (ui.highlights.has(s.type) || ui.highlights.has(s.id)) && so !== PLAYER) {
        const pulse = motion ? Math.floor(now * 3) % 2 : 1;
        ctx.strokeStyle = pulse ? '#ffe066' : '#ffb020'; ctx.lineWidth = Math.max(2, 2 * d);
        const pad = 4 * d;
        ctx.strokeRect(r.p.x - r.w / 2 - pad, r.p.y - r.h - pad, r.w + pad * 2, r.h + pad * 2);
      }
    }
    // Provisional capitals of empires that lost theirs: a smaller capital with
    // a flashing outline, so it reads as temporary.
    for (const f of st.factions) {
      if (!f || !f.alive || !f.seat || st.owner[f.seat.y * st.w + f.seat.x] !== f.id) continue;
      const r = drawStructure('normal', f.seat.x, f.seat.y, f.color, { badge: 'capital' });
      if (!motion || Math.floor(now * 2) % 2) {
        ctx.strokeStyle = '#ffd25e'; ctx.lineWidth = Math.max(1, d);
        ctx.setLineDash([Math.max(2, 3 * d), Math.max(2, 3 * d)]);
        ctx.strokeRect(r.p.x - r.w / 2 - 2, r.p.y - r.h - 2, r.w + 4, r.h + 4);
        ctx.setLineDash([]);
      }
    }
    const drawSprite = (name, x, y, color) => {
      if (hasArt(name)) { const q = T(x + 0.5, y + 0.5); drawArt(ctx, name, color, q.x, q.y, as * 1.1); return; }
      const spr = spriteCanvas(name, color);
      const p = T(x + 0.5, y + 0.5);
      ctx.drawImage(spr, Math.round(p.x - (spr.width * sc) / 2), Math.round(p.y - (spr.height * sc) / 2), spr.width * sc, spr.height * sc);
    };

    // Tutorial pointer: a bouncing arrow over the tile the current step is about.
    if (ui.pointer) this.drawPointer(T(ui.pointer.x + 0.5, ui.pointer.y + 0.5), now, motion);

    // Dropships.
    // Expeditions: a ship marker, with a countdown on the player's.
    for (const ds of st.dropships) {
      drawSprite('fleet', ds.x, ds.y, st.factions[ds.owner].color);
      if (ds.owner === PLAYER && ds.eta !== undefined) {
        const p = T(ds.x + 0.5, ds.y + 0.5);
        ctx.font = `700 ${Math.round(10 * d)}px "Alien Body", monospace`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = Math.max(2, 3 * d); ctx.strokeStyle = 'rgba(5,4,12,0.9)';
        const label = ds.returning ? `back ${Math.ceil(ds.eta)}s` : `${Math.ceil(ds.eta)}s`;
        ctx.strokeText(label, Math.round(p.x), Math.round(p.y - 9 * d));
        ctx.fillStyle = ds.returning ? '#ffd25e' : '#7fe8ff';
        ctx.fillText(label, Math.round(p.x), Math.round(p.y - 9 * d));
      }
    }

    // Battleships with a hit-point bar; shells in flight.
    for (const sh of st.ships || []) {
      // Never smaller than a badge, and bigger up close.
      const hd = hasArt('ship');
      const spr = spriteCanvas('ship', st.factions[sh.owner].color), ss = Math.max(Math.round(3 * d), sc, Math.round(z * 0.75));
      const sp = T(sh.x + 0.5, sh.y + 0.5);
      const sw = spr.width * ss, shh = spr.height * ss;
      // A wake while sailing, and a dark hull shadow so it reads on any sea.
      const wp = sh.path && sh.path[0];
      if (wp && motion) {
        const ang = Math.atan2(wp.y - sh.y, wp.x - sh.x);
        ctx.fillStyle = 'rgba(220,240,255,0.55)';
        for (let k = 1; k <= 5; k++) {
          const q = T(sh.x + 0.5 - Math.cos(ang) * k * 1.2, sh.y + 0.5 - Math.sin(ang) * k * 1.2);
          const u = Math.max(1, Math.round(ss * (1 - k / 7)));
          ctx.fillRect(Math.round(q.x - u / 2), Math.round(q.y + shh * 0.2), u, u);
        }
      }
      if (hd) drawArt(ctx, 'ship', st.factions[sh.owner].color, sp.x, sp.y, as * 1.15, wp && wp.x < sh.x);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      if (!hd) ctx.fillRect(Math.round(sp.x - sw / 2) + ss, Math.round(sp.y + shh / 2 - ss), sw - ss, ss * 2);
      if (!hd) ctx.drawImage(spr, Math.round(sp.x - sw / 2), Math.round(sp.y - shh / 2), sw, shh);
      if (sh.hp < 100) {
        const bw = Math.max(Math.round(12 * d), Math.round(sw * 0.8)), bh = Math.max(2, Math.round(2 * d));
        const by = Math.round(sp.y - shh / 2 - 4 * d);
        ctx.fillStyle = 'rgba(5,4,12,0.9)';
        ctx.fillRect(Math.round(sp.x - bw / 2) - 1, by - 1, bw + 2, bh + 2);
        ctx.fillStyle = sh.hp > 50 ? '#7ff0c8' : sh.hp > 25 ? '#ffd25e' : '#ff4b3e';
        ctx.fillRect(Math.round(sp.x - bw / 2), by, Math.round(bw * Math.max(0, sh.hp) / 100), bh);
      }
    }
    const dt = ui.dt || 0.016;
    this.shells = this.shells.filter(s => (s.t += dt) < s.dur || (this.burst(s.x1, s.y1, '#ff9a3c', 10), this.burst(s.x1, s.y1, '#6a6070', 5), false));
    for (const s of this.shells) {
      // A glowing round with a short fading trail along its arc.
      const u = Math.max(2, Math.round(z * 0.6));
      for (let j = 4; j >= 0; j--) {
        const k = Math.max(0, s.t / s.dur - j * 0.04);
        const x = s.x0 + (s.x1 - s.x0) * k, y = s.y0 + (s.y1 - s.y0) * k - Math.sin(k * Math.PI) * 4;
        const q = T(x + 0.5, y + 0.5), uu = j ? Math.max(1, Math.round(u * (1 - j / 6))) : u;
        ctx.fillStyle = j ? (j < 3 ? '#ffd25e' : '#ff7a1f') : '#fff6c8';
        ctx.fillRect(Math.round(q.x - uu / 2), Math.round(q.y - uu / 2), uu, uu);
      }
    }

    // Battle on the fronts: soldiers, muzzle flashes, explosions, smoke.
    // Only fronts on screen spawn anything; reduced motion turns it all off.
    if (motion) {
      const a = this.screenToTileF(0, 0), b = this.screenToTileF(this.canvas.width / d, this.canvas.height / d);
      const view = { x0: a.x - 2, y0: a.y - 2, x1: b.x + 2, y1: b.y + 2 };
      const shots = spawnBattleFx(st, view, this.particles, dt, owner => st.factions[owner]?.color || NEUTRAL);
      if (shots) this.onSkirmish?.(shots);
    } else this.particles = this.particles.filter(p => !p.kind);

    // Particles and rings (capped at 600; off-screen ones are not drawn).
    this.particles = this.particles.filter(p => (p.life -= dt) > 0);
    const cw = this.canvas.width, chh = this.canvas.height;
    const u = Math.max(Math.round(d), Math.round(z / 3));
    for (const p of this.particles) {
      if (p.ring) {
        const k = 1 - p.life / p.max;
        this.dotCircle(T(p.x + 0.5, p.y + 0.5), (p.r0 + (p.r - p.r0) * k) * z, p.color, Math.max(1, z / 2));
        continue;
      }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (!p.kind || p.kind === 'spark') p.vy += 10 * dt;
      const q = T(p.x, p.y);
      if (q.x < -20 || q.y < -20 || q.x > cw + 20 || q.y > chh + 20) continue;
      const qx = Math.round(q.x), qy = Math.round(q.y);
      if (p.kind === 'soldier') {
        // They run up, then strike for the last third of their time.
        const hit = p.life < p.max * 0.45;
        if (hit) { p.vx *= 0.8; p.vy *= 0.8; }
        this.alien(q.x, q.y - (hit ? 0 : Math.abs(Math.sin(p.life * 16)) * 2.5 * d), this.artScale() * 0.55 * (hit ? 1.12 : 1), p.color, p.species || 'terran', hit ? 2 : Math.floor(p.life * 9) % 2, p.flip);
      } else if (p.kind === 'bolt') {
        // A laser bolt from the walker into the defenders.
        const e = T(p.x1, p.y1);
        ctx.globalAlpha = Math.min(1, p.life / p.max * 1.5);
        ctx.strokeStyle = p.color; ctx.lineWidth = u * 1.6; ctx.beginPath(); ctx.moveTo(q.x, q.y - 3 * u); ctx.lineTo(e.x, e.y); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, u * 0.6); ctx.stroke(); ctx.globalAlpha = 1;
      } else if (p.kind === 'flash') {
        ctx.fillStyle = p.color; ctx.fillRect(qx - u, qy - u, u * 3, u * 3);
        ctx.fillStyle = '#ffd25e'; ctx.fillRect(qx - 2 * u, qy, u * 5, u);
      } else if (p.kind === 'smoke') {
        ctx.globalAlpha = Math.max(0, Math.min(0.6, p.life / p.max));
        const sz = Math.max(u * 2, Math.round(z * (1.8 - p.life / p.max)));
        ctx.fillStyle = p.color; ctx.fillRect(qx - (sz >> 1), qy - (sz >> 1), sz, sz);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(qx, qy, Math.max(1, z), Math.max(1, z));
      }
    }

    this.drawFx(T, z, dt, motion);
    this.strikes.draw(T, z, Math.max(1, Math.round(Math.max(d, z / 2.6))), dt, ui.speed ?? 1, now);
    if (ui.aimStrike) this.strikes.drawAim(ui.aimStrike, T, z, Math.max(1, Math.round(1.5 * d)), now, d);
    if (motion) this.drawMarches(T, dt); else this.marches = [];
    this.drawPops(T, dt);

    // Planetary events over the map.
    this.drawEvent(ev, o, z, now, motion);

    // Spawn phase.
    if (st.status === 'spawn') {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(o.x, o.y, this.W * z, this.H * z);
      if (ui.spawnHover) {
        const c = T(ui.spawnHover.x + 0.5, ui.spawnHover.y + 0.5);
        const col = ui.spawnHover.ok ? '#7ff0c8' : '#ff4b3e';
        for (let k = 0; k < 3; k++) {
          const rr = ((motion ? (now * 0.8 + k / 3) % 1 : k / 3) * 14 + 4) * z;
          this.dotCircle(c, rr, col, Math.max(1, z / 2));
        }
      }
    }

    if (ui.labels !== false) { this.drawContinents(o, z); this.drawLabels(o, z); }
    if (ui.goal) this.drawGoal(o, z, ui.goal, now, motion);
    if (ghostLabel) {
      ctx.font = `700 ${Math.round(12 * d)}px "Alien Body", monospace`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.lineWidth = Math.max(2, 3 * d); ctx.strokeStyle = 'rgba(5,4,12,0.92)';
      ctx.strokeText(ghostLabel.text, ghostLabel.x, ghostLabel.y);
      ctx.fillStyle = ghostLabel.col;
      ctx.fillText(ghostLabel.text, ghostLabel.x, ghostLabel.y);
    }
  }

  // The current goal: a bobbing marker above it when on screen, else a gold
  // arrow at the screen edge pointing at it, with its name.
  drawGoal(o, z, g, now, motion) {
    const ctx = this.ctx, d = this.dpr, i = this.insets;
    const px = o.x + (g.x + 0.5) * z, py = o.y + (g.y + 0.5) * z;
    const m = 30 * d;
    const x0 = (i.left || 0) * d + m, x1 = this.canvas.width - (i.right || 0) * d - m;
    const y0 = (i.top || 0) * d + m, y1 = this.canvas.height - (i.bottom || 0) * d - m;
    const bob = motion ? Math.sin(now * 5) * 3 * d : 0;
    ctx.save();
    ctx.fillStyle = '#ffd25e';
    ctx.strokeStyle = '#1a1206';
    ctx.lineWidth = 2 * d;
    if (px >= x0 && px <= x1 && py >= y0 && py <= y1) {
      // On screen: a small downward chevron above the target.
      const y = py - 18 * d + bob, s = 7 * d;
      ctx.beginPath(); ctx.moveTo(px - s, y - s); ctx.lineTo(px + s, y - s); ctx.lineTo(px, y + s * 0.4); ctx.closePath();
      ctx.stroke(); ctx.fill();
      ctx.restore();
      return;
    }
    // Off screen: clamp the direction from the centre to the free area's edge.
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, dx = px - cx, dy = py - cy;
    const k = Math.min(Math.abs((x1 - cx) / (dx || 1e-6)), Math.abs((y1 - cy) / (dy || 1e-6)));
    const ax = cx + dx * k, ay = cy + dy * k, ang = Math.atan2(dy, dx), s = 15 * d;
    ctx.translate(ax + Math.cos(ang) * bob, ay + Math.sin(ang) * bob);
    ctx.rotate(ang);
    ctx.beginPath(); ctx.moveTo(s, 0); ctx.lineTo(-s * 0.7, -s * 0.8); ctx.lineTo(-s * 0.3, 0); ctx.lineTo(-s * 0.7, s * 0.8); ctx.closePath();
    ctx.stroke(); ctx.fill();
    ctx.rotate(-ang);
    // The name, on the inner side of the arrow.
    ctx.font = `700 ${Math.round(13 * d)}px "Alien Body", monospace`;
    // Aligned so the name always reads inward from the edge.
    const c = Math.cos(ang);
    ctx.textAlign = c > 0.3 ? 'right' : c < -0.3 ? 'left' : 'center';
    ctx.textBaseline = 'middle';
    const lx = -c * 22 * d, ly = -Math.sin(ang) * 22 * d;
    ctx.lineWidth = 3 * d;
    ctx.strokeStyle = 'rgba(5,4,12,0.9)';
    ctx.strokeText(g.name, lx, ly);
    ctx.fillText(g.name, lx, ly);
    ctx.restore();
  }

  // True if a screen box reaches into the HUD bars at the top or bottom.
  underHud(b) {
    const d = this.dpr, i = this.insets;
    return b.y0 < (i.top || 0) * d || b.y1 > this.canvas.height - (i.bottom || 0) * d;
  }

  // Continent names, large and faint, underneath the nation labels. The
  // tutorial map has none: there it is just "the tutorial".
  drawContinents(o, z) {
    const ctx = this.ctx, d = this.dpr;
    if (config(this.state).tutorialWorld || (this.state.packed && !(this.state.map && this.state.status === 'spawn'))) return;
    const list = world(this.state).continents || [];
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const c of list) {
      const size = Math.round(Math.max(11 * d, Math.min(26 * d, Math.sqrt(c.size) * z * 0.05)));
      ctx.font = `700 ${size}px "Silkscreen", monospace`;
      const name = c.name.toUpperCase().split('').join(' ');
      const x = o.x + (c.x + 0.5) * z, y = o.y + (c.y + 0.5) * z + size * 1.6;
      const half = ctx.measureText(name).width / 2;
      if (this.underHud({ x0: x - half, x1: x + half, y0: y - size, y1: y + size })) continue;
      ctx.lineWidth = Math.max(2, size / 6);
      ctx.strokeStyle = 'rgba(5,4,12,0.35)';
      ctx.strokeText(name, x, y);
      ctx.fillStyle = 'rgba(255,248,230,0.32)';
      ctx.fillText(name, x, y);
    }
  }

  dotCircle(c, r, color, step, solid = false) {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    const n = Math.max(12, Math.floor((r * 2 * Math.PI) / Math.max(2, step * 2)));
    const s = Math.max(1, Math.round(this.dpr));
    for (let k = 0; k < n; k++) {
      if (!solid && k % 2) continue;
      const a = (k / n) * Math.PI * 2;
      ctx.fillRect(Math.round(c.x + Math.cos(a) * r), Math.round(c.y + Math.sin(a) * r), s * (solid ? 2 : 1), s * (solid ? 2 : 1));
    }
  }

  drawEvent(ev, o, z, now, motion) {
    if (!ev.type || (!ev.active && !ev.warning)) return;
    const ctx = this.ctx, W = this.W * z, H = this.H * z;
    if (ev.type === 'eclipse' && ev.active) {
      ctx.fillStyle = 'rgba(10,0,8,0.38)';
      ctx.fillRect(o.x, o.y, W, H);
    }
    if (!motion) return;
    const count = ev.active ? 160 : 40;
    const seedT = Math.floor(now * 20);
    const colors = { storm: '#e6f6ff', bloom: '#c4ff6a', eruption: '#ffb02e', surge: '#7fe8ff', eclipse: '#ff3a4a' };
    ctx.fillStyle = colors[ev.type] || '#ffffff';
    for (let k = 0; k < count; k++) {
      const u = ((k * 9301 + 49297) % 233280) / 233280, v = ((k * 4513 + 1931) % 104729) / 104729;
      let x, y;
      if (ev.type === 'storm') { x = (u * W + now * 120 * this.dpr) % W; y = (v * H + now * 60 * this.dpr) % H; }
      else { x = u * W; y = (v * H - now * 25 * this.dpr * (0.5 + u)) % H; if (y < 0) y += H; }
      if (ev.type !== 'storm' && (k + seedT) % 4 === 0) continue;
      ctx.fillRect(Math.round(o.x + x), Math.round(o.y + y), Math.max(1, z), Math.max(1, z));
    }
  }

  drawLabels(o, z) {
    const st = this.state, ctx = this.ctx, d = this.dpr;
    this.updateLabels();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Biggest empires first; skip labels that would overlap one already drawn.
    // Only your own name, the main enemy and the nations you border: the rest
    // stay unlabelled (hover a nation to see its card).
    const shown = id => st.packed || id === PLAYER || st.factions[id].kind === 'enemy' || borders(st, PLAYER, id);
    const order = [...this.labels.keys()].filter(id => st.factions[id]?.alive && id !== this.landing && shown(id))
      .sort((a, b) => (a === PLAYER ? -1 : b === PLAYER ? 1 : st.factions[b].tiles - st.factions[a].tiles));
    const placed = [];
    // Never on top of your own capital or buildings, and never under the HUD.
    const r = Math.max(10 * d, 2.5 * z);
    const blocks = [...st.sites.filter(x => x.type === 'capital' && st.owner[x.y * st.w + x.x] === PLAYER), ...st.buildings.filter(b => st.owner[b.y * st.w + b.x] === PLAYER)]
      .map(b => { const x = o.x + (b.x + 0.5) * z, y = o.y + (b.y + 0.5) * z; return { x0: x - r, x1: x + r, y0: y - r, y1: y + r }; });
    const hit = (box, list) => list.some(b => b.x0 < box.x1 && b.x1 > box.x0 && b.y0 < box.y1 && b.y1 > box.y0);
    for (const id of order) {
      const pos = this.labels.get(id);
      const f = st.factions[id];
      const base = Math.sqrt(f.tiles) * z * 0.2;
      const size = Math.max(10 * d, Math.min((id === PLAYER ? 24 : 19) * d, base));
      if (id !== PLAYER && base < (st.packed ? 7.5 : 6) * d) continue;
      const p = { x: o.x + (pos.x + 0.5) * z, y: o.y + (pos.y + 0.5) * z };
      const name = f.name;
      const big = id === PLAYER || f.kind === 'enemy';
      ctx.font = `${big ? 700 : 400} ${Math.round(size)}px "Alien Body", monospace`;
      const wHalf = ctx.measureText(name).width / 2 + 4;
      // Try the spot, then a little above or below it.
      let box = null;
      for (const k of [0, -1, 1, -2, 2]) {
        const y = p.y + k * size * 2.4;
        const b = { x0: p.x - wHalf, x1: p.x + wHalf, y0: y - size * 1.1, y1: y + size * 1.1 };
        if (this.underHud(b) || hit(b, blocks) || (id !== PLAYER && hit(b, placed))) continue;
        box = b; p.y = y; break;
      }
      if (!box) continue;
      placed.push(box);
      ctx.lineWidth = Math.max(2, size / 5);
      ctx.strokeStyle = 'rgba(8,5,18,0.92)';
      ctx.fillStyle = id === PLAYER ? '#ffe89a' : '#f7f3ff';
      // Its sigil flies beside the name, like a flag.
      const sg = Math.round(size * 1.15), sx = Math.round(p.x - ctx.measureText(name).width / 2 - sg - 4 * d);
      if (size >= 12 * d) { ctx.fillStyle = '#0a0612'; ctx.fillRect(sx - d, Math.round(p.y - size * 1.12) - d, sg + 2 * d, sg + 2 * d); ctx.drawImage(sigilCanvas(id, f.color), sx, Math.round(p.y - size * 1.12), sg, sg); ctx.fillStyle = id === PLAYER ? '#ffe89a' : '#f7f3ff'; }
      ctx.strokeText(name, p.x, p.y - size * 0.55);
      ctx.fillText(name, p.x, p.y - size * 0.55);
      const troops = fmt(f.troops);
      ctx.font = `700 ${Math.round(size * 0.95)}px "Alien Body", monospace`;
      ctx.strokeText(troops, p.x, p.y + size * 0.5);
      ctx.fillStyle = id === PLAYER ? '#7fe8ff' : f.kind === 'enemy' ? mixHex(f.color, '#ffffff', 0.4) : '#ffffff';
      ctx.fillText(troops, p.x, p.y + size * 0.5);
    }
  }
}
