// Procedural emblems: every civilization flies its own alien sigil, a smooth
// enamel badge with a symmetrical creature or star on it.
import { hash2 } from '../world/noise.js';
import { mixHex, shadeHex } from './sprites.js';

const cache = new Map(), N = 64;
export function sigilCanvas(id, color) {
  const key = id + color;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const x = c.getContext('2d'), h = k => hash2(id, k, 41);
  const g = x.createLinearGradient(0, 0, N * 0.4, N);
  g.addColorStop(0, mixHex(color, '#ffffff', 0.35)); g.addColorStop(0.5, color); g.addColorStop(1, shadeHex(color, 0.45));
  x.beginPath(); x.roundRect(3, 3, N - 6, N - 6, 16); x.fillStyle = g; x.fill();
  x.lineWidth = 5; x.strokeStyle = '#0c0718'; x.stroke();
  x.beginPath(); x.roundRect(7, 7, N - 14, N - 14, 12); x.lineWidth = 2; x.strokeStyle = 'rgba(255,255,255,0.45)'; x.stroke();
  x.translate(N / 2, N / 2 + 1);
  const pale = '#fffdf4', ink = '#160c28';
  const blob = (a, b, r, s = 1, col = pale) => { x.fillStyle = col; x.beginPath(); x.ellipse(a, b, r, r * s, 0, 0, 7); x.fill(); };
  const both = f => { f(1); f(-1); };
  const kind = id === 1 ? 9 : Math.floor(h(1) * 5);
  if (kind === 9) { // Yours: a ship over a ringed world.
    x.fillStyle = pale; x.beginPath(); x.moveTo(0, -20); x.quadraticCurveTo(9, -6, 8, 8); x.lineTo(16, 16); x.lineTo(-16, 16); x.lineTo(-8, 8); x.quadraticCurveTo(-9, -6, 0, -20); x.fill();
    blob(0, -3, 4, 1.2, color); x.strokeStyle = '#ffd25e'; x.lineWidth = 3.5; x.beginPath(); x.ellipse(0, 8, 21, 6, -0.25, 0, 7); x.stroke();
  } else if (kind === 0) { // A face: head, horns or antennae, one to five eyes.
    both(s => { x.strokeStyle = pale; x.lineWidth = 4; x.lineCap = 'round'; x.beginPath(); x.moveTo(s * 7, -8); x.quadraticCurveTo(s * (10 + h(2) * 8), -14, s * (8 + h(3) * 10), -21); x.stroke(); });
    blob(0, 3, 15, 0.85 + h(4) * 0.35); const n = 1 + Math.floor(h(5) * 5);
    for (let k = 0; k < n; k++) blob((k - (n - 1) / 2) * (24 / Math.max(3, n)), 1 + (k % 2) * 5, n === 1 ? 6 : 3.4, 1.25, ink);
  } else if (kind === 1) { // A star with a core.
    const n = 3 + Math.floor(h(2) * 6); x.fillStyle = pale; x.beginPath();
    for (let k = 0; k < n * 2; k++) { const a = -Math.PI / 2 + k * Math.PI / n, r = k % 2 ? 7 + h(3) * 5 : 22; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    x.fill(); blob(0, 0, 6, 1, shadeHex(color, 0.5));
  } else if (kind === 2) { // A squid.
    blob(0, -7, 12, 1.15); x.strokeStyle = pale; x.lineWidth = 4; x.lineCap = 'round';
    both(s => { for (const q of [3, 9]) { x.beginPath(); x.moveTo(s * q, 2); x.bezierCurveTo(s * q, 12, s * (q + 10), 10, s * (q + 5 + h(q) * 5), 21); x.stroke(); } blob(s * 5, -5, 3.2, 1.2, ink); });
  } else if (kind === 3) { // Wings around an eye.
    both(s => { x.fillStyle = pale; x.beginPath(); x.moveTo(s * 4, 8); x.quadraticCurveTo(s * 26, 6, s * 23, -18 + h(2) * 10); x.quadraticCurveTo(s * 12, -8, s * 4, -6); x.fill(); });
    blob(0, 0, 9); blob(0, 0, 4.5, 1.3, ink);
  } else { // A crystal or a moon.
    if (h(2) > 0.5) { x.fillStyle = pale; x.beginPath(); for (const [a, b] of [[0, -22], [13, -6], [8, 18], [-8, 18], [-13, -6]]) x.lineTo(a, b); x.fill(); x.strokeStyle = shadeHex(color, 0.6); x.lineWidth = 2; x.beginPath(); x.moveTo(0, -22); x.lineTo(0, 18); x.moveTo(-13, -6); x.lineTo(13, -6); x.stroke(); }
    else { x.fillStyle = pale; x.beginPath(); x.arc(0, 0, 19, 0, 7); x.arc(8, -5, 14, 0, 7, true); x.fill('evenodd'); blob(9, -6, 4.5); }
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
