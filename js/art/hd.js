// High-definition art: 3D-rendered sprites (tools/art3d) from one atlas, with
// a mask that says which parts wear the owner's colour. Tinted and scaled
// copies are cached, so drawing one is a plain drawImage.
import { ATLAS } from './atlas.js';

let color = null, mask = null;
const load = src => new Promise((ok, no) => { const i = new window.Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
export async function loadArt() {
  try { [color, mask] = await Promise.all([load('assets/art/sprites.webp'), load('assets/art/mask.webp')]); return true; } catch { color = mask = null; return false; }
}
export const hasArt = name => !!color && !!ATLAS[name];

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };
const tinted = new Map(), scaled = new Map(), urls = new Map();

function tint(name, own) {
  const key = name + own;
  if (tinted.has(key)) return tinted.get(key);
  const [x, y, w, h] = ATLAS[name], c = canvas(w, h), g = c.getContext('2d');
  // The owner's parts, multiplied by the owner's colour, back over the sprite.
  const m = canvas(w, h), q = m.getContext('2d');
  q.drawImage(color, x, y, w, h, 0, 0, w, h);
  q.globalCompositeOperation = 'multiply'; q.fillStyle = own; q.fillRect(0, 0, w, h);
  q.globalCompositeOperation = 'destination-in'; q.drawImage(mask, x, y, w, h, 0, 0, w, h);
  g.drawImage(color, x, y, w, h, 0, 0, w, h); g.drawImage(m, 0, 0);
  tinted.set(key, c);
  return c;
}

// A copy at scale s (in 5% steps), with its anchor (the spot on the ground).
export function artAt(name, own, s) {
  const step = Math.max(1, Math.round(Math.log(s) / Math.log(1.05) + 200)), key = name + own + step;
  let e = scaled.get(key);
  if (!e) {
    const k = Math.pow(1.05, step - 200), [, , w, h, ax, ay] = ATLAS[name];
    let src = tint(name, own), sw = w, sh = h;
    // Halve first when shrinking a lot, for clean edges.
    while (k * w < sw / 2) { const c = canvas(Math.ceil(sw / 2), Math.ceil(sh / 2)), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, sw, sh, 0, 0, c.width, c.height); src = c; sw = c.width; sh = c.height; }
    const c = canvas(Math.round(w * k), Math.round(h * k)), g = c.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, sw, sh, 0, 0, c.width, c.height);
    e = { c, ax: ax * k, ay: ay * k, w: c.width, h: c.height };
    if (scaled.size > 1500) scaled.clear();
    scaled.set(key, e);
  }
  return e;
}

export function drawArt(ctx, name, own, x, y, s, flip = false) {
  const e = artAt(name, own, s);
  if (flip) { ctx.save(); ctx.translate(Math.round(x), 0); ctx.scale(-1, 1); ctx.drawImage(e.c, Math.round(-e.ax), Math.round(y - e.ay)); ctx.restore(); }
  else ctx.drawImage(e.c, Math.round(x - e.ax), Math.round(y - e.ay));
  return e;
}

// The same art as an <img> source, on a square so icons line up.
export function artURL(name, own = '#3fd0ff', size = 0) {
  const key = name + own + size;
  if (!urls.has(key)) {
    const t = tint(name, own), n = size || Math.max(t.width, t.height), k = n / Math.max(t.width, t.height), c = canvas(n, n), g = c.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.drawImage(t, (n - t.width * k) / 2, (n - t.height * k) / 2, t.width * k, t.height * k);
    urls.set(key, c.toDataURL());
  }
  return urls.get(key);
}

// Old icon names -> 3D icons. Anything missing falls back to the pixel icon.
const ALIAS = { t_salvo: 't_missile', strike: 't_strike', rally: 't_rally', emp: 't_emp', fleet: 't_dropship', ship: 't_ship', research: 't_research', exotic: 'exotic', objectives: 'territory', upgrades: 'shop' };
export const iconArt = n => { const k = 'i_' + (ALIAS[n] || n); return hasArt(k) ? k : null; };
