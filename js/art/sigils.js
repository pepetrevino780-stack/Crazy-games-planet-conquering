// Procedural emblems: every civilization flies its own symmetric alien sigil.
import { hash2 } from '../world/noise.js';
import { mixHex, shadeHex } from './sprites.js';

const cache = new Map();
export function sigilCanvas(id, color) {
  const key = id + color;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = 11;
  const x = c.getContext('2d');
  x.fillStyle = shadeHex(color, 0.45); x.fillRect(0, 0, 11, 11);
  x.fillStyle = shadeHex(color, 0.8); x.fillRect(1, 1, 9, 9);
  if (id === 1) { // Yours: a landing craft over a crescent.
    const rows = ['....h....', '...hhh...', '..hh.hh..', '.hhh.hhh.', '.h.....h.', '.hh...hh.', '..hhhhh..', '...hhh...'];
    x.fillStyle = '#f4fdff';
    rows.forEach((r, j) => [...r].forEach((ch, i) => ch === 'h' && x.fillRect(i + 1, j + 1, 1, 1)));
  } else {
    const light = mixHex(color, '#ffffff', 0.75);
    for (let j = 0; j < 7; j++) for (let i = 0; i < 4; i++) {
      const v = hash2(i, j, id * 131 + 7) + (3 - i) * -0.04 + (i === 3 ? 0.18 : 0);
      if (v < 0.5) continue;
      x.fillStyle = v > 0.86 ? '#0c0816' : light;
      x.fillRect(2 + i, 2 + j, 1, 1); x.fillRect(8 - i, 2 + j, 1, 1);
    }
  }
  cache.set(key, c);
  return c;
}
const urls = new Map();
export function sigilURL(id, color) {
  const key = id + color;
  if (!urls.has(key)) urls.set(key, sigilCanvas(id, color).toDataURL());
  return urls.get(key);
}
