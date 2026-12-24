// Everything you see of a strike: plasma missiles with a burning trail, saucer
// squadrons and their bombs, the singularity, orbital beams, EMP arcs, drop
// pods and Shield Dome interceptions. Cosmetic only: positions of flights come
// from the simulation (sim/strikes.js), the rest is timed here.
import { STRIKES, impactsOf } from './sim/strikes.js';
import { artAt, drawArt } from './art/hd.js';
import { mapScale, PLAYER } from './sim/core.js';
import { hash2 } from './world/noise.js';

// Hot to cold: core, inner, flame, dark flame, smoke.
export const FIRE = {
  missile: ['#ffffff', '#c8fff0', '#38f5c0', '#0f9a90', '#20303c'],
  salvo: ['#ffffff', '#c8fff0', '#38f5c0', '#0f9a90', '#20303c'],
  raid: ['#ffffff', '#ffe3ff', '#d06bff', '#6a2fc0', '#2a2140'],
  nova: ['#ffffff', '#ffd0f4', '#ff4fc0', '#7a1a9a', '#1c1030'],
  cluster: ['#ffffff', '#fff0b0', '#ff9a2e', '#d8401a', '#33242a'],
  cryo: ['#ffffff', '#e6fbff', '#8fe6ff', '#3f9fe0', '#c8ecff'],
  spore: ['#ffffff', '#f0ffb0', '#a8f03c', '#3f9a2a', '#27401c'],
  lance: ['#ffffff', '#fff6c0', '#ffd23c', '#ff8a1a', '#3a2a1c'],
  meteor: ['#ffffff', '#ffe0a0', '#ff7a1a', '#c02a10', '#2c1c20'],
  strike: ['#ffffff', '#fff3b8', '#ffb02e', '#e0481a', '#33242a'],
};
// Strikes that raise a mushroom cloud, and its colours as it cools: each step
// is [lit side, body, shaded side]. life: seconds from flash to last smoke.
const CLOUD = {
  missile: { life: 5.4, size: 1.35, heat: [['#ffffff', '#fffbe0', '#ffe98a'], ['#fff6b0', '#ffd84a', '#f39a1e'], ['#ffd25e', '#ff9a24', '#c9541a'], ['#ff9a4a', '#dd4f1e', '#8c2a1c'], ['#c9a9b4', '#8f7790', '#574763'], ['#b3a8c4', '#83789c', '#514a6b']] },
  nova: { life: 6.6, size: 1.5, heat: [['#ffffff', '#fff0fb', '#ffc4f0'], ['#ffe0f8', '#ff9ae0', '#e04fb8'], ['#ffb0ea', '#ff5fc8', '#a82a9a'], ['#e88af0', '#a83ac0', '#5a1f80'], ['#b79ad0', '#7d5f9e', '#47346a'], ['#a898c4', '#73648f', '#403558']] },
  spore: { life: 4.4, size: 1, heat: [['#ffffff', '#f6ffd0', '#d8ff8a'], ['#f0ffb0', '#c4f04a', '#7fb82a'], ['#d0f060', '#94d23a', '#4f8a2a'], ['#a8d060', '#64a03a', '#35662a'], ['#a9b890', '#74855f', '#465239'], ['#a0ab92', '#6d7862', '#434c3c']] },
};
CLOUD.salvo = CLOUD.missile;
CLOUD.strike = { ...CLOUD.missile, size: 1.5 };
CLOUD.meteor = { ...CLOUD.missile, life: 3.2, size: 0.9 };
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const glows = new Map();

function glow(color) {
  if (glows.has(color)) return glows.get(color);
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, color); g.addColorStop(0.35, color + '88'); g.addColorStop(1, color + '00');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  glows.set(color, c);
  return c;
}

export class StrikeFx {
  constructor(renderer) { this.r = renderer; this.clear(); }
  clear() { this.vis = new Map(); this.blasts = []; this.beams = []; this.arcs = []; this.pods = []; this.locks = []; this.zaps = []; this.frost = []; this.contrails = []; }

  // ---------- Triggers ----------
  blast(kind, x, y, r) {
    const seed = Math.floor(Math.random() * 1e6), rd = this.r;
    this.blasts.push({ kind, x, y, r, t: 0, dur: CLOUD[kind]?.life || (kind === 'raid' ? 0.85 : 1.15), seed });
    if (this.blasts.length > 40) this.blasts.shift();
    const F = FIRE[kind] || FIRE.missile, n = kind === 'nova' ? 60 : ['raid', 'cluster', 'lance'].includes(kind) ? 12 : 20;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * TAU, v = (0.8 + Math.random() * 2.2) * r;
      rd.addParticle({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - r * 0.8, life: 0.6 + Math.random() * 0.8, color: F[1 + Math.floor(Math.random() * 3)] });
    }
    if (!CLOUD[kind]) for (let k = 0; k < n / 2; k++) rd.addParticle({ kind: 'smoke', x: x + (Math.random() - 0.5) * r * 1.4, y: y + (Math.random() - 0.5) * r * 1.4, vx: (Math.random() - 0.5) * 2, vy: -2 - Math.random() * 3, life: 1.6 + Math.random() * 1.2, max: 2.8, color: F[4] });
    rd.shake(kind === 'nova' ? 1 : 0.35, kind === 'nova' ? 10 : ['raid', 'cluster', 'lance'].includes(kind) ? 3 : 5);
    if (kind === 'cryo') this.frost.push({ x, y, r, t: 0, dur: 25 });
    else if (kind !== 'spore') this.scorch(x, y, r, kind);
  }
  // The orbital strike ability: a beam from space, then a fireball.
  beam(x, y, r) { this.beams.push({ x, y, r, t: 0, dur: 1.1, hit: false }); }
  emp(x, y, r) { this.arcs.push({ x, y, r, t: 0, dur: 1.2 }); }
  muster(x, y, color) { for (let k = 0; k < 7; k++) this.pods.push({ x: x + (Math.random() - 0.5) * 14, y: y + (Math.random() - 0.5) * 9, t: -k * 0.11, dur: 0.7, color }); }
  // Target brackets snapping shut where you clicked to attack.
  lock(x, y, color = '#ffd25e') { this.locks = [{ x, y, t: 0, dur: 0.7, color }]; }
  zap(x0, y0, x1, y1, id) {
    const p = this.vis.get(id)?.pos;
    this.zaps.push({ x0, y0, x1: p ? p.x : x1, y1: p ? p.y - p.h : y1, t: 0, dur: 0.9 });
    this.vis.delete(id);
  }

  // Burn the painted ground for good: char, ragged rim, glowing cracks.
  scorch(cx, cy, r, kind) {
    const rd = this.r, ctx = rd.base.getContext('2d'), F = FIRE[kind] || FIRE.missile, R = Math.ceil(r * 1.15) * 2;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const px = Math.round(cx * 2 + dx), py = Math.round(cy * 2 + dy), x = px >> 1, y = py >> 1;
      if (!rd.landAt(x, y)) continue;
      const n = hash2(px, py, 77), n2 = hash2(px >> 1, py >> 1, 78), d = Math.hypot(dx, dy) / 2 / r + (n2 - 0.5) * 0.22;
      if (d > 1) continue;
      ctx.fillStyle = d < 0.28 ? (n < 0.5 ? '#0c0a10' : '#15121a') : d < 0.7 ? (n < 0.12 ? F[3] : n < 0.6 ? '#1e1a22' : '#29232b') : n < 0.55 ? '#3a3034' : '#4b3f3f';
      if (d < 0.6 && n2 > 0.93) ctx.fillStyle = F[2];
      ctx.fillRect(px, py, 1, 1);
    }
  }

  // ---------- Drawing helpers ----------
  disc(p, rad, color) {
    const ctx = this.r.ctx;
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.5, rad), 0, 7); ctx.fill();
  }
  ring(p, rad, color, u, thick = 1) {
    const ctx = this.r.ctx;
    ctx.strokeStyle = color; ctx.lineWidth = u * thick; ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.5, rad), 0, 7); ctx.stroke();
  }
  light(p, rad, color, alpha) {
    const ctx = this.r.ctx;
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = clamp(alpha);
    ctx.drawImage(glow(color), p.x - rad, p.y - rad, rad * 2, rad * 2);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  // ---------- Per frame ----------
  draw(T, z, u, dt, speed, now) {
    const st = this.r.state, ctx = this.r.ctx, d = this.r.dpr, lin = mapScale(st);
    this.u = u;
    // What flies past the edge of the screen must not cost anything.
    const seen = (x, y, m) => { const q = T(x, y); return q.x > -m && q.y > -m && q.x < this.r.canvas.width + m && q.y < this.r.canvas.height + m; };
    const live = new Set();
    for (const s of st.strikes || []) {
      live.add(s.id);
      let v = this.vis.get(s.id);
      if (!v) this.vis.set(s.id, v = { t: s.t, trail: [] });
      v.t = clamp(v.t + dt * speed, s.t - 0.12, s.t + 0.12); // smooth between simulation ticks
      if (s.kind === 'raid') this.drawRaid(s, v, T, z, u, lin, now);
      else if (s.kind === 'lance') this.drawLance(s, v, T, z, u, now);
      else if (s.kind === 'meteor') this.drawMeteors(s, v, T, z, u, now);
      else if (s.kind === 'abduct') this.drawAbduct(s, v, T, z, u, d, now);
      else if (s.kind === 'salvo') this.drawSalvo(s, v, T, z, u, d, lin, now);
      else if (s.kind === 'cluster' && v.t > s.dur * 0.72) this.drawSplit(s, v, T, z, u, lin);
      else this.drawMissile(s, v, T, z, u, d, lin, now);
    }
    for (const id of this.vis.keys()) if (!live.has(id)) this.vis.delete(id);

    const run = (list, fn) => list.filter(f => { f.t += dt; if (f.t >= f.dur) return false; if (f.t >= 0) fn(f, f.t / f.dur); return true; });
    this.frost = run(this.frost, (f, k) => this.drawFrost(f, k, T, z, u, now));
    this.contrails = run(this.contrails, (c, k) => this.drawContrail(c.s, c.end, 1 - k, T, u, lin));
    // Far clouds first, so nearer ones stand in front.
    this.blasts.sort((a, b) => a.y - b.y || a.x - b.x);
    this.blasts = run(this.blasts, (b, k) => { if (!seen(b.x, b.y, 400 * d)) return; if (CLOUD[b.kind]) this.drawMushroom(b, T, z, u, d); else this.drawBlast(b, k, T, z, u); });
    this.beams = run(this.beams, (b, k) => this.drawBeam(b, k, T, z, u));
    this.arcs = run(this.arcs, (a, k) => this.drawEmp(a, k, T, z, u, now));
    this.pods = run(this.pods, (p, k) => {
      const q = T(p.x + 0.5, p.y + 0.5), w = u * (k < 0.6 ? 3 : Math.ceil(3 * (1 - k) / 0.4));
      const h = q.y * (k < 0.35 ? k / 0.35 : 1);
      ctx.globalAlpha = 0.75; ctx.fillStyle = '#d9fff4'; ctx.fillRect(Math.round(q.x - w / 2), Math.round(q.y - h), w, Math.round(h));
      ctx.globalAlpha = 0.3; ctx.fillStyle = p.color; ctx.fillRect(Math.round(q.x - w * 1.5), Math.round(q.y - h), w * 3, Math.round(h)); ctx.globalAlpha = 1;
      if (k > 0.35) this.ring(q, (k - 0.35) * z * 7, '#7ff0c8', u);
    });
    this.locks = run(this.locks, (l, k) => {
      const q = T(l.x + 0.5, l.y + 0.5), s = (34 - 22 * clamp(k * 2.2)) * d, a = u * 4;
      ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const x = q.x + sx * s, y = q.y + sy * s;
        for (const [c, g] of [['#0a0612', u], [l.color, 0]]) { ctx.fillStyle = c; ctx.fillRect(x - (sx > 0 ? a : 0) - g, y - u / 2 - g, a + g * 2, u + g * 2); ctx.fillRect(x - u / 2 - g, y - (sy > 0 ? a : 0) - g, u + g * 2, a + g * 2); }
      }
      if (k > 0.4) this.ring(q, (k - 0.4) * 40 * d, l.color, u);
      ctx.globalAlpha = 1;
    });
    this.zaps = run(this.zaps, (b, k) => {
      const a = T(b.x0 + 0.5, b.y0 - 1), e = T(b.x1 + 0.5, b.y1 + 0.5);
      if (k < 0.45) { this.bolt(a, e, '#8dfcff', u * 2, now, 3); this.bolt(a, e, '#ffffff', u, now + 0.3, 2); this.light(a, z * 6, '#3fd0ff', 0.7); }
      const h = Math.max(0, 1 - k);
      this.disc(e, z * 3 * h * (k < 0.15 ? k / 0.15 : 1), k < 0.2 ? '#ffffff' : '#8dfcff', u);
      this.ring(e, z * (2 + k * 9), '#8dfcff', u); this.light(e, z * 10, '#3fd0ff', h);
      // The dome itself flares: rows of cells over the hive.
      ctx.globalAlpha = h * 0.8;
      for (let j = 0; j < 3; j++) this.ring({ x: a.x, y: a.y + z * 2 }, z * (4 + j * 2.2), j % 2 ? '#3fd0ff' : '#d8ffff', u);
      ctx.globalAlpha = 1;
    });
  }

  // Where a missile is at time t: ground point plus height, on an arc.
  arc(s, t, lin) {
    const p = clamp(t / s.dur), x = s.x0 + (s.x1 - s.x0) * p, y = s.y0 + (s.y1 - s.y0) * p;
    return { x, y, h: Math.min(s.dist * 0.2, 24 * lin) * Math.sin(p * Math.PI) };
  }

  drawTarget(s, T, z, u, now, left) {
    const q = T(s.x1 + 0.5, s.y1 + 0.5), r = STRIKES[s.kind].radius * mapScale(this.r.state) * z, c = s.owner === PLAYER ? '#ffd25e' : '#ff4b3e';
    this.ring(q, r, c, u); this.ring(q, r * (0.25 + 0.75 * (left % 0.5) * 2), c, u);
    const ctx = this.r.ctx, a = now * 2;
    for (let k = 0; k < 4; k++) { const an = a + k * TAU / 4; ctx.fillStyle = c; for (let j = 0; j < 4; j++) ctx.fillRect(Math.round(q.x + Math.cos(an) * (r + u * 2 * j) - u / 2), Math.round(q.y + Math.sin(an) * (r + u * 2 * j) - u / 2), u, u); }
  }

  drawMissile(s, v, T, z, u, d, lin, now) {
    const ctx = this.r.ctx, F = FIRE[s.kind], big = s.kind === 'nova';
    if (v.t >= s.dur) { this.drawHole(s, (v.t - s.dur) / STRIKES.nova.fuse, T, z, u, now); return; }
    this.drawTarget(s, T, z, u, now, s.dur - v.t);
    const at = t => { const p = this.arc(s, t, lin); return { p, q: T(p.x + 0.5, p.y + 0.5 - p.h) }; };
    const { p, q } = at(v.t);
    v.pos = p;
    // Shadow sliding over the ground.
    const g = T(p.x + 0.5, p.y + 0.5);
    ctx.globalAlpha = 0.35; this.disc(g, u * (big ? 5 : 3), '#000000', u); ctx.globalAlpha = 1;
    // The long white trail it leaves across the sky, then the burning tail.
    this.drawContrail(s, v.t, 1, T, u, lin);
    if (!v.left && v.t > s.dur - 0.1) { v.left = true; this.contrails.push({ s, end: s.dur, t: 0, dur: 1.8 }); }
    const N = 14;
    for (let k = N; k > 0; k--) {
      const t = v.t - k * 0.028;
      if (t < 0) continue;
      const w = at(t).q, f = k / N, size = u * Math.max(1, Math.round((big ? 5 : 3.4) * (f < 0.25 ? 1 : 0.6 + f)));
      const j = (hash2(Math.floor(t * 60), k, 3) - 0.5) * u * 5 * f;
      ctx.globalAlpha = 1 - f * 0.9; ctx.fillStyle = f < 0.12 ? F[0] : f < 0.28 ? F[1] : f < 0.5 ? F[2] : f < 0.7 ? F[3] : '#8f8aa8';
      ctx.fillRect(Math.round(w.x - size / 2 + j), Math.round(w.y - size / 2 + j * 0.6), size, size);
    }
    ctx.globalAlpha = 1;
    this.light(q, u * (big ? 34 : 24), F[2], 0.75);
    const n = at(Math.min(s.dur, v.t + 0.03)).q, ang = Math.atan2(n.y - q.y, n.x - q.x);
    const e = artAt('f_' + (s.kind === 'salvo' ? 'missile' : s.kind), s.owner === PLAYER ? '#3fd0ff' : '#ff4b3e', Math.max(0.3, Math.min(0.75, z / d * 0.085)) * d * (big ? 0.75 : 0.9));
    ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(s.kind === 'spore' || big ? now * 5 : ang); if (Math.abs(ang) > Math.PI / 2 && !big) ctx.scale(1, -1);
    ctx.drawImage(e.c, -e.w / 2, -e.h / 2); ctx.restore();
    if (v.t < 0.35) { const h = T(s.x0 + 0.5, s.y0 + 0.5); this.disc(h, u * 9 * (1 - v.t / 0.35), F[1], u); this.light(h, u * 40, F[2], 1 - v.t / 0.35); }
  }

  // Twin vapour lines from where the shot was `span` seconds ago to where it is
  // now: bright and thin at the head, wider, broken and fading at the tail.
  drawContrail(s, t, alpha, T, u, lin) {
    const ctx = this.r.ctx, span = Math.max(1.6, s.dur * 0.55), from = Math.max(0, t - span), n = 30, P = [];
    if (t - from < 0.05) return;
    for (let k = 0; k <= n; k++) { const p = this.arc(s, from + ((t - from) * k) / n, lin); P.push(T(p.x + 0.5, p.y + 0.5 - p.h)); }
    const L = Math.hypot(P[n].x - P[0].x, P[n].y - P[0].y) || 1, nx = -(P[n].y - P[0].y) / L, ny = (P[n].x - P[0].x) / L;
    ctx.strokeStyle = '#eef6ff'; ctx.lineCap = 'butt';
    for (let k = 0; k < n; k++) {
      const f = (k + 1) / n, gap = hash2(k, s.id, 41);
      if (f < 0.4 && gap < 0.3) continue; // the old end breaks up
      ctx.globalAlpha = alpha * f * 0.85; ctx.lineWidth = Math.max(1, u * (1.7 - f * 0.7));
      const w = u * (3.2 - f * 1.6);
      ctx.beginPath();
      for (const q of [-1, 1]) { const j = (gap - 0.5) * u * (1 - f) * 2; ctx.moveTo(P[k].x + nx * (w * q + j), P[k].y + ny * (w * q + j)); ctx.lineTo(P[k + 1].x + nx * (w * q + j), P[k + 1].y + ny * (w * q + j)); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // Six missiles leave the hive one after another and fan out.
  drawSalvo(s, v, T, z, u, d, lin, now) {
    v.shots ||= impactsOf(this.r.state, s).map((h, k) => ({ s: { ...s, id: s.id * 10 + k, x1: h.x, y1: h.y, dist: Math.max(1, Math.hypot(h.x - s.x0, h.y - s.y0)) }, v: {} }));
    for (const [k, m] of v.shots.entries()) {
      const t = v.t - k * STRIKES.salvo.every;
      if (t <= 0 || t >= s.dur) { if (t <= 0) this.drawTarget(m.s, T, z, u, now, s.dur - t); continue; }
      m.v.t = t; this.drawMissile(m.s, m.v, T, z, u, d, lin, now);
    }
  }

  // Ground zero: a star flash, shock rings rolling over the ground, and a
  // cloud that climbs, spreads into a cap and cools from white to grey smoke.
  drawMushroom(b, T, z, u, d) {
    const C = CLOUD[b.kind], ctx = this.r.ctx, q = T(b.x + 0.5, b.y + 0.5), t = b.t, big = b.kind === 'nova';
    // Never too small to enjoy, however far you are zoomed out.
    const R = Math.max(b.r * z * (big ? 0.62 : 0.8), 13 * d) * C.size, F = FIRE[b.kind] || FIRE.missile;
    if (big && t < 0.2) { ctx.globalAlpha = 0.7 * (1 - t / 0.2); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, this.r.canvas.width, this.r.canvas.height); ctx.globalAlpha = 1; }
    this.light({ x: q.x, y: q.y - R * 0.6 }, R * 4.6, C.heat[2][1], Math.max(0, 0.42 - t * 0.2));
    // Shock rings, flat on the ground, breaking up as they spread.
    for (let j = 0; j < 4; j++) {
      const a = t - j * 0.17, life = 1.7;
      if (a <= 0 || a >= life) continue;
      const g = 1 - (1 - a / life) ** 3, rx = R * (0.5 + (2.3 - j * 0.32) * g), n = 22;
      ctx.globalAlpha = (1 - a / life) * (j === 0 ? 1 : 0.8); ctx.strokeStyle = j === 1 ? F[1] : '#ffffff'; ctx.lineWidth = Math.max(1, u * (j === 0 ? 2 : 1.3) * (1.3 - g * 0.6));
      ctx.beginPath();
      for (let k = 0; k < n; k++) {
        if (hash2(k, j, b.seed) < g * 0.75 - 0.08) continue;
        const a0 = (k / n) * TAU + j, a1 = a0 + (TAU / n) * 1.02;
        ctx.moveTo(q.x + Math.cos(a0) * rx, q.y + Math.sin(a0) * rx * 0.42); ctx.ellipse(q.x, q.y, rx, rx * 0.42, 0, a0, a1);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // The cloud.
    const rise = 1 - (1 - clamp((t - 0.08) / 1.3)) ** 3, H = R * 2.5 * rise + t * R * 0.09, gone = clamp((t - (C.life - 1.3)) / 1.3);
    const heatAt = add => C.heat[Math.max(0, Math.min(5, Math.floor((t / C.life) * 6.6 + add)))];
    const puff = (x, y, r, h) => {
      r *= 1 - gone * 0.55;
      if (r < 0.7) return;
      this.disc({ x: x + r * 0.12, y: y + r * 0.16 }, r, h[2]); this.disc({ x, y }, r * 0.94, h[1]); this.disc({ x: x - r * 0.24, y: y - r * 0.28 }, r * 0.56, h[0]);
    };
    ctx.globalAlpha = 1 - gone ** 2;
    if (t > 0.08) {
      const S = (j, m) => hash2(j, m, b.seed), roll = t * 1.6;
      // Dust skirt around the foot.
      const skirt = R * (0.35 + 0.75 * rise);
      for (let j = 0; j < 11; j++) { const a = (j / 11) * TAU + S(j, 1); puff(q.x + Math.cos(a) * skirt, q.y + Math.sin(a) * skirt * 0.34, R * (0.15 + 0.13 * S(j, 2)) * (0.5 + rise * 0.6), heatAt(1.4 + S(j, 3))); }
      // Stem: narrow, hotter towards the top.
      const m = 9;
      for (let j = 0; j < m; j++) { const f = j / (m - 1), wob = Math.sin(j * 2.1 + roll) * R * 0.06; puff(q.x + wob, q.y - H * f * 0.92, R * (0.3 - 0.13 * Math.sin(f * Math.PI)) * (0.55 + rise * 0.45), heatAt(1.1 - f * 0.9)); }
      // Cap: a rolling ring of lumps, back to front, then the crown.
      const cap = R * (0.34 + 0.72 * rise), cy = q.y - H;
      for (let j = 0; j < 9; j++) { const f = j / 8 - 0.5; puff(q.x + f * cap * 1.9, cy + R * 0.2 + Math.abs(f) * R * 0.05, cap * (0.3 + 0.08 * S(j, 5)), heatAt(1 + S(j, 6) * 0.6)); }
      for (let j = 0; j < 13; j++) { const a = Math.PI + (j / 12) * Math.PI, k = 0.72 + 0.25 * S(j, 7); puff(q.x + Math.cos(a) * cap * k, cy + Math.sin(a) * cap * 0.5 * k + Math.sin(roll + j) * R * 0.025, cap * (0.34 + 0.12 * S(j, 8)), heatAt(S(j, 9) * 0.7)); }
      for (let j = 0; j < 5; j++) puff(q.x + (j - 2) * cap * 0.26, cy - cap * (0.16 + 0.12 * S(j, 10)), cap * 0.36, heatAt(-0.35 + S(j, 11) * 0.5));
    }
    ctx.globalAlpha = 1;
    // Flash: a white ball with a long horizontal glare.
    if (t < 0.26) {
      const f = 1 - t / 0.26;
      this.disc(q, R * (0.65 + 0.75 * (1 - f)) * (0.35 + f * 0.65), '#ffffff');
      ctx.fillStyle = '#ffffff'; ctx.globalAlpha = f;
      const w = R * 4.4 * f + R, h2 = Math.max(1, u * 1.6);
      ctx.fillRect(q.x - w, q.y - h2 / 2, w * 2, h2); ctx.fillRect(q.x - h2 / 2, q.y - w * 0.5, h2, w);
      ctx.globalAlpha = 1;
    }
  }

  // The singularity: everything spirals in, then it blows (the blast follows).
  drawHole(s, k, T, z, u, now) {
    const ctx = this.r.ctx, q = T(s.x1 + 0.5, s.y1 + 0.5), R = STRIKES.nova.radius * mapScale(this.r.state) * z;
    k = clamp(k);
    ctx.globalAlpha = 0.55 * Math.min(1, k * 3); this.disc(q, R * (1.15 - k * 0.3), '#0a0416', u * 2); ctx.globalAlpha = 1;
    for (let j = 0; j < 150; j++) {
      const ph = (hash2(j, 1, 9) + now * (0.7 + hash2(j, 2, 9) * 0.8)) % 1, rr = R * 1.35 * (1 - ph) + u * 3, a = hash2(j, 3, 9) * TAU + ph * 7 + now * 2;
      ctx.fillStyle = ph > 0.75 ? '#ffffff' : ph > 0.45 ? '#ff8fd8' : j % 3 ? '#9b5de5' : '#ff4fc0';
      const w = u * (ph > 0.6 ? 2 : 1); ctx.fillRect(Math.round(q.x + Math.cos(a) * rr), Math.round(q.y + Math.sin(a) * rr * 0.62), w * 2, w);
    }
    const core = R * (0.12 + 0.24 * k) * (k > 0.85 ? (1 - k) / 0.15 : 1);
    this.light(q, core * 4 + u * 10, '#ff4fc0', 0.9); this.disc(q, core + u * 2, '#ffd0f4', u); this.disc(q, core, '#05020a', u);
    this.r.shake(0.12, 2 + k * 3);
  }

  drawRaid(s, v, T, z, u, lin, now) {
    const ctx = this.r.ctx, spec = STRIKES.raid, ux = (s.x1 - s.x0) / s.dist, uy = (s.y1 - s.y0) / s.dist, lead = ((spec.bombs - 1) / 2) * spec.spacing * lin;
    const run = v.t < s.dur ? (s.dist - lead) * v.t / s.dur : (s.dist - lead) + (v.t - s.dur) * spec.speed * lin;
    const end = s.dur + spec.bombs * spec.spacing / spec.speed;
    if (v.t < end) this.drawTarget(s, T, z, u, now, end - v.t);
    const alt = 9 * lin * Math.min(1, v.t * 1.6) + Math.max(0, v.t - end) ** 2 * 26 * lin;
    v.pos = { x: s.x0 + ux * run, y: s.y0 + uy * run, h: alt };
    for (const [back, side, lead1] of [[0, 0, 1], [5.5, -5, 0], [5.5, 5, 0]]) {
      const gx = s.x0 + ux * (run - back * lin / 1.6) - uy * side * lin / 1.6, gy = s.y0 + uy * (run - back * lin / 1.6) + ux * side * lin / 1.6;
      const g = T(gx + 0.5, gy + 0.5), h = alt * z + Math.sin(now * 7 + side) * u * 1.5, U = u * (lead1 ? 1.25 : 1);
      ctx.globalAlpha = 0.3; ctx.fillStyle = '#000'; ctx.fillRect(Math.round(g.x - 8 * u), Math.round(g.y - u), 16 * u, 3 * u); ctx.globalAlpha = 1;
      this.light({ x: g.x, y: g.y - h + 4 * U }, u * 26, '#d06bff', 0.6);
      drawArt(ctx, 'saucer', s.owner === PLAYER ? '#3fd0ff' : '#ff4b3e', g.x, g.y - h, this.r.artScale() * (lead1 ? 0.95 : 0.75));
    }
    // Bombs falling from the leader.
    for (let k = 0; k < spec.bombs; k++) {
      const land = s.dur + k * spec.spacing / spec.speed, f = 1 - (land - v.t) / 0.4;
      if (f <= 0 || f >= 1 || k < s.bombs) continue;
      const d = (k - (spec.bombs - 1) / 2) * spec.spacing * lin, q = T(s.x1 + ux * d + 0.5, s.y1 + uy * d + 0.5), y = q.y - 9 * lin * z * (1 - f * f);
      this.light({ x: q.x, y }, u * 12, '#d06bff', 0.8);
      ctx.fillStyle = '#0a0612'; ctx.fillRect(Math.round(q.x - 2 * u), Math.round(y - 3 * u), 4 * u, 6 * u); ctx.fillStyle = '#ffe3ff'; ctx.fillRect(Math.round(q.x - u), Math.round(y - 2 * u), 2 * u, 4 * u);
    }
  }

  // Swarm rockets: one becomes nine, each on its own little arc.
  drawSplit(s, v, T, z, u, lin) {
    const p0 = this.arc(s, s.dur * 0.72, lin), ctx = this.r.ctx, t0 = s.dur * 0.72;
    for (const h of impactsOf(this.r.state, s)) {
      const k = (v.t - t0) / (h.at - t0);
      if (k >= 1) continue;
      const pos = f => { const g = Math.max(0, Math.min(1, f)); return T(p0.x + (h.x - p0.x) * g + 0.5, p0.y - p0.h * (1 - g * g) + (h.y - p0.y) * g + 0.5); };
      const q = pos(k), n = pos(k + 0.03);
      for (let j = 6; j > 0; j--) { const w = pos(k - j * 0.03); ctx.globalAlpha = 1 - j / 7; ctx.fillStyle = j < 3 ? '#fff0b0' : '#ff9a2e'; ctx.fillRect(w.x - u, w.y - u, u * 2, u * 2); }
      ctx.globalAlpha = 1;
      const e = artAt('f_cluster', s.owner === PLAYER ? '#3fd0ff' : '#ff4b3e', this.r.artScale() * 0.8);
      ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(Math.atan2(n.y - q.y, n.x - q.x)); ctx.drawImage(e.c, -e.w / 2, -e.h / 2); ctx.restore();
      this.ring(T(h.x + 0.5, h.y + 0.5), 2.4 * lin * z, '#ff9a2e', u);
    }
  }

  // Solar lance: aim points light up, then sunfire sweeps along the line.
  drawLance(s, v, T, z, u, now) {
    const L = impactsOf(this.r.state, s), ctx = this.r.ctx, a = L[0], b = L[L.length - 1], A = T(a.x + 0.5, a.y + 0.5), B = T(b.x + 0.5, b.y + 0.5);
    const k = clamp((v.t - s.dur) / (b.at - s.dur));
    if (v.t < s.dur) { const f = v.t / s.dur; ctx.setLineDash([u * 5, u * 4]); ctx.lineWidth = u * 1.5; ctx.strokeStyle = '#ffd23c'; ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(A.x + (B.x - A.x) * f, A.y + (B.y - A.y) * f); ctx.stroke(); ctx.setLineDash([]); return; }
    const x = A.x + (B.x - A.x) * k, y = A.y + (B.y - A.y) * k, w = u * (7 + Math.sin(now * 40) * 1.5), sky = x + (x - A.x) * 0.2 + 60;
    ctx.globalCompositeOperation = 'lighter';
    for (const [m, c, al] of [[3.4, '#ff8a1a', 0.3], [2, '#ffd23c', 0.55], [0.9, '#ffffff', 1]]) { ctx.globalAlpha = al; ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(sky - w * m * 0.35, 0); ctx.lineTo(sky + w * m * 0.35, 0); ctx.lineTo(x + w * m, y); ctx.lineTo(x - w * m, y); ctx.fill(); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    this.light({ x, y }, u * 60, '#ffd23c', 0.9);
  }

  drawMeteors(s, v, T, z, u, now) {
    const ctx = this.r.ctx, lin = mapScale(this.r.state);
    for (const [j, h] of impactsOf(this.r.state, s).entries()) {
      const left = h.at - v.t, q = T(h.x + 0.5, h.y + 0.5);
      if (left <= 0 || left > 1) { if (left > 1 && v.t < s.dur) this.ring(q, 3.4 * lin * z * 0.5, '#ff7a1a', u); continue; }
      this.ring(q, 3.4 * lin * z * (0.5 + left * 0.6), '#ff7a1a', u);
      const D = Math.max(420, this.r.canvas.height * 0.7), x = q.x - D * 0.62 * left, y = q.y - D * left, e = artAt('f_meteor', '#ffffff', this.r.artScale() * (1.1 + hash2(j, s.id, 3) * 0.7));
      this.light({ x, y }, u * 34, '#ff7a1a', 0.8);
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(1, 0.62)); ctx.drawImage(e.c, -e.w * 0.62, -e.h / 2); ctx.restore();
    }
    void now;
  }

  // The mothership glides in, drops its beam, and up they go.
  drawAbduct(s, v, T, z, u, d, now) {
    const ctx = this.r.ctx, q = T(s.x1 + 0.5, s.y1 + 0.5), k = v.t / s.dur, out = clamp((v.t - s.dur - 1.5) / 0.7), H = 150 * d;
    const inn = 1 - clamp(k), x = q.x + (inn ** 2) * -700 * d + out ** 2 * 900 * d, y = q.y - H - inn * 120 * d - out ** 2 * 260 * d + Math.sin(now * 3) * 4 * d, sc = this.r.artScale() * 2;
    ctx.globalAlpha = 0.3; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x, q.y, 70 * d, 20 * d, 0, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    if (k > 0.85 && !out) {
      const open = clamp((v.t - s.dur * 0.85) / 0.3), w = STRIKES.abduct.radius * mapScale(this.r.state) * z * open;
      const g = ctx.createLinearGradient(0, y, 0, q.y); g.addColorStop(0, 'rgba(180,255,140,0.75)'); g.addColorStop(1, 'rgba(120,255,160,0.18)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - 16 * d, y); ctx.lineTo(x + 16 * d, y); ctx.lineTo(q.x + w, q.y); ctx.ellipse(q.x, q.y, w, w * 0.4, 0, 0, Math.PI); ctx.lineTo(x - 16 * d, y); ctx.fill();
      this.ring(q, w, '#c8ff9a', u);
      const f = this.r.state.factions[s.target];
      for (let j = 0; j < 14; j++) { const p = (now * (0.5 + hash2(j, 2, 7) * 0.4) + hash2(j, 1, 7)) % 1, off = (hash2(j, 3, 7) - 0.5) * w * 1.5 * (1 - p); this.r.alien(q.x + (x - q.x) * p + off, q.y + (y - q.y) * p, this.r.artScale() * 0.5 * (1 - p * 0.6), f?.color || '#fff', f?.species || 'terran', j % 2); }
    }
    this.light({ x, y }, 90 * d, '#a8ff8a', 0.45);
    const e = artAt('mothership', s.owner === PLAYER ? '#3fd0ff' : '#ff4b3e', sc); ctx.drawImage(e.c, Math.round(x - e.w / 2), Math.round(y - e.h / 2));
  }

  drawFrost(f, k, T, z, u, now) {
    const ctx = this.r.ctx, q = T(f.x + 0.5, f.y + 0.5), R = f.r * z * Math.min(1, k * 30), a = k > 0.9 ? (1 - k) * 10 : 1;
    ctx.save(); ctx.globalAlpha = 0.42 * a; const g = ctx.createRadialGradient(q.x, q.y, R * 0.2, q.x, q.y, R); g.addColorStop(0, '#f4fdff'); g.addColorStop(0.8, '#9fe2ff'); g.addColorStop(1, 'rgba(159,226,255,0.1)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, q.y, R, 0, 7); ctx.fill();
    ctx.globalAlpha = 0.9 * a; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = u; ctx.beginPath();
    for (let j = 0; j < 9; j++) { const t = j * 0.7 + 0.2; let r = R * 0.1, x = q.x + Math.cos(t) * r, y = q.y + Math.sin(t) * r; ctx.moveTo(x, y); for (let m = 1; m < 5; m++) { r = R * (0.1 + m * 0.21); const b = t + (hash2(j, m, 5) - 0.5) * 0.5; x = q.x + Math.cos(b) * r; y = q.y + Math.sin(b) * r; ctx.lineTo(x, y); } }
    ctx.stroke(); ctx.restore();
    for (let j = 0; j < 12; j++) { const p = (now * 0.5 + hash2(j, 4, 6)) % 1, t = hash2(j, 5, 6) * 7, r = R * hash2(j, 6, 6); ctx.globalAlpha = Math.sin(p * Math.PI) * a; ctx.fillStyle = '#fff'; ctx.fillRect(q.x + Math.cos(t) * r, q.y + Math.sin(t) * r - p * 14 * u, u * 1.5, u * 1.5); }
    ctx.globalAlpha = 1;
  }

  drawBlast(b, k, T, z, u) {
    const F = FIRE[b.kind] || FIRE.missile, q = T(b.x + 0.5, b.y + 0.5), R = b.r * z, ctx = this.r.ctx, big = b.kind === 'nova';
    this.light(q, R * (3.2 - k), F[2], (1 - k) * (['raid', 'cluster', 'lance', 'meteor'].includes(b.kind) ? 0.3 : 0.7));
    if (big && k < 0.12) { ctx.globalAlpha = 0.8 * (1 - k / 0.12); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, this.r.canvas.width, this.r.canvas.height); ctx.globalAlpha = 1; }
    if (k < 0.16) this.disc(q, R * (0.5 + 4.2 * k), F[0], u);
    else {
      // A boiling fireball: lumps that rise, cool and shrink. Coldest first.
      const e = (k - 0.16) / 0.84, n = big ? 34 : 18;
      for (let pass = 4; pass >= 1; pass--) for (let j = 0; j < n; j++) {
        const h = hash2(j, 5, b.seed), a = hash2(j, 6, b.seed) * TAU, age = e * (0.75 + h * 0.7), stage = 1 + Math.floor(age * 4.2);
        if (stage > 4 || Math.max(stage, 1) !== pass) continue;
        const dist = R * (0.15 + 0.75 * hash2(j, 7, b.seed)) * (0.7 + e * 0.5), rad = R * (0.18 + 0.26 * h) * (1.1 - age * 0.85);
        if (rad < u) continue;
        const c = { x: q.x + Math.cos(a) * dist, y: q.y + Math.sin(a) * dist * 0.8 - e * R * (0.25 + h * 0.6) };
        this.disc(c, rad, F[stage], u);
        // Lit from inside: a hotter heart, off-centre.
        if (rad > u * 3) { this.disc({ x: c.x - rad * 0.22, y: c.y - rad * 0.25 }, rad * 0.6, F[stage - 1], u); if (stage < 3) this.disc({ x: c.x - rad * 0.3, y: c.y - rad * 0.32 }, rad * 0.28, F[0], u); }
      }
    }
    ctx.globalAlpha = 1 - k;
    const w = 1 - (1 - k) ** 2;
    this.ring(q, R * (0.4 + 1.7 * w), F[1], u, k < 0.4 ? 2 : 1);
    if (big) { this.ring(q, R * (0.2 + 2.8 * w), F[2], u, 2); this.ring(q, R * 3.4 * w, F[1], u); }
    ctx.globalAlpha = 1;
  }

  drawBeam(b, k, T, z, u) {
    const q = T(b.x + 0.5, b.y + 0.5), ctx = this.r.ctx, F = FIRE.strike;
    const w = k < 0.3 ? 1 : k < 0.75 ? 6 + Math.floor(k * 40) % 3 : 6 * (1 - k) / 0.25;
    if (k < 0.3) { this.ring(q, b.r * z * (1.4 - k * 3), '#ffd25e', u); this.ring(q, b.r * z, '#ffb02e', u); }
    if (k >= 0.3 && !b.hit) { b.hit = true; this.blast('strike', b.x, b.y, b.r); this.r.onImpact?.(true); }
    for (const [m, c, a] of [[3, F[3], 0.35], [2, F[2], 0.6], [1, F[0], 1]]) { const ww = Math.max(1, Math.round(w * m)) * u; ctx.globalAlpha = a; ctx.fillStyle = c; ctx.fillRect(Math.round(q.x - ww / 2), 0, ww, Math.round(q.y)); }
    ctx.globalAlpha = 1; this.light(q, b.r * z * 2.4, F[2], k < 0.3 ? 0.4 : 1 - k);
  }

  bolt(a, b, color, w, now, amp = 3) {
    const ctx = this.r.ctx, n = 12, f = Math.floor(now * 24);
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a.x, a.y);
    const L = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / L, ny = (b.x - a.x) / L;
    for (let k = 1; k < n; k++) { const j = (hash2(k, f, 5) - 0.5) * L * 0.03 * amp; ctx.lineTo(a.x + (b.x - a.x) * k / n + nx * j, a.y + (b.y - a.y) * k / n + ny * j); }
    ctx.lineTo(b.x, b.y); ctx.stroke();
  }

  drawEmp(a, k, T, z, u, now) {
    const q = T(a.x + 0.5, a.y + 0.5), R = a.r * z, w = 1 - (1 - k) ** 3, ctx = this.r.ctx;
    ctx.globalAlpha = 1 - k; this.light(q, R * 1.6, '#3ad8ff', 1 - k); ctx.globalAlpha = 1 - k;
    this.ring(q, R * w, '#e8ffff', u, 2); this.ring(q, R * w * 0.8, '#3ad8ff', u); this.ring(q, R * w * 0.55, '#3ad8ff', u);
    if (k < 0.8) for (let j = 0; j < 9; j++) { const an = hash2(j, Math.floor(now * 12), 4) * TAU; this.bolt(q, { x: q.x + Math.cos(an) * R * w, y: q.y + Math.sin(an) * R * w }, j % 2 ? '#a8f4ff' : '#ffffff', u, now + j, 5); }
    ctx.globalAlpha = 1;
  }

  // Aiming: the blast circle(s) under the cursor and a dashed arc from the hive.
  drawAim(aim, T, z, u, now, d) {
    const ctx = this.r.ctx, c = aim.ok ? '#ffd25e' : '#ff4b3e', q = T(aim.x + 0.5, aim.y + 0.5);
    for (const p of aim.points || [aim]) {
      const g = T(p.x + 0.5, p.y + 0.5);
      ctx.globalAlpha = 0.16; this.disc(g, aim.r * z, c, u); ctx.globalAlpha = 1; this.ring(g, aim.r * z, c, u);
    }
    ctx.fillStyle = c;
    for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) for (let k = 2; k < 6; k++) ctx.fillRect(Math.round(q.x + x * k * u * 1.5), Math.round(q.y + y * k * u * 1.5), u, u);
    if (aim.from) {
      const lin = mapScale(this.r.state), s = { x0: aim.from.x, y0: aim.from.y, x1: aim.x, y1: aim.y, dur: 1, dist: Math.hypot(aim.x - aim.from.x, aim.y - aim.from.y) };
      const n = Math.max(8, Math.round(s.dist * z / (9 * d)));
      for (let k = 0; k < n; k++) { const p = this.arc(s, (k + (now * 2) % 1) / n, lin), g = T(p.x + 0.5, p.y + 0.5 - (aim.flat ? 0 : p.h)); ctx.fillRect(Math.round(g.x), Math.round(g.y), u, u); }
    }
  }
}
