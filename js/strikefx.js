// Everything you see of a strike: plasma missiles with a burning trail, saucer
// squadrons and their bombs, the singularity, orbital beams, EMP arcs, drop
// pods and Shield Dome interceptions. Cosmetic only: positions of flights come
// from the simulation (sim/strikes.js), the rest is timed here.
import { STRIKES } from './sim/strikes.js';
import { mapScale, PLAYER } from './sim/core.js';
import { hash2 } from './world/noise.js';

// Hot to cold: core, inner, flame, dark flame, smoke.
export const FIRE = {
  missile: ['#ffffff', '#c8fff0', '#38f5c0', '#0f9a90', '#20303c'],
  raid: ['#ffffff', '#ffe3ff', '#d06bff', '#6a2fc0', '#2a2140'],
  nova: ['#ffffff', '#ffd0f4', '#ff4fc0', '#7a1a9a', '#1c1030'],
  strike: ['#ffffff', '#fff3b8', '#ffb02e', '#e0481a', '#33242a'],
};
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
  clear() { this.vis = new Map(); this.blasts = []; this.beams = []; this.arcs = []; this.pods = []; this.locks = []; this.zaps = []; }

  // ---------- Triggers ----------
  blast(kind, x, y, r) {
    const seed = Math.floor(Math.random() * 1e6), rd = this.r;
    this.blasts.push({ kind, x, y, r, t: 0, dur: kind === 'nova' ? 1.9 : kind === 'raid' ? 0.85 : 1.15, seed });
    const F = FIRE[kind] || FIRE.missile, n = kind === 'nova' ? 60 : kind === 'raid' ? 12 : 26;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * TAU, v = (0.8 + Math.random() * 2.2) * r;
      rd.addParticle({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - r * 0.8, life: 0.6 + Math.random() * 0.8, color: F[1 + Math.floor(Math.random() * 3)] });
    }
    for (let k = 0; k < n / 2; k++) rd.addParticle({ kind: 'smoke', x: x + (Math.random() - 0.5) * r * 1.4, y: y + (Math.random() - 0.5) * r * 1.4, vx: (Math.random() - 0.5) * 2, vy: -2 - Math.random() * 3, life: 1.6 + Math.random() * 1.2, max: 2.8, color: F[4] });
    rd.shake(kind === 'nova' ? 1 : 0.35, kind === 'nova' ? 10 : kind === 'raid' ? 3 : 5);
    this.scorch(x, y, r, kind);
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
  disc(p, rad, color, u) {
    const ctx = this.r.ctx, n = Math.max(1, Math.round(rad / u));
    ctx.fillStyle = color;
    const cx = Math.round(p.x / u) * u, cy = Math.round(p.y / u) * u;
    for (let y = -n; y <= n; y++) { const h = Math.floor(Math.sqrt(n * n + n * 0.8 - y * y)); if (h >= 0) ctx.fillRect(cx - h * u, cy + y * u, (h * 2 + 1) * u, u); }
  }
  ring(p, rad, color, u, thick = 1) {
    const ctx = this.r.ctx, n = Math.max(12, Math.floor(rad * TAU / u / 1.1));
    ctx.fillStyle = color;
    for (let k = 0; k < n; k++) { const a = (k / n) * TAU; ctx.fillRect(Math.round((p.x + Math.cos(a) * rad) / u) * u, Math.round((p.y + Math.sin(a) * rad) / u) * u, u * thick, u * thick); }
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
    const live = new Set();
    for (const s of st.strikes || []) {
      live.add(s.id);
      let v = this.vis.get(s.id);
      if (!v) this.vis.set(s.id, v = { t: s.t, trail: [] });
      v.t = clamp(v.t + dt * speed, s.t - 0.12, s.t + 0.12); // smooth between simulation ticks
      if (s.kind === 'raid') this.drawRaid(s, v, T, z, u, lin, now); else this.drawMissile(s, v, T, z, u, d, lin, now);
    }
    for (const id of this.vis.keys()) if (!live.has(id)) this.vis.delete(id);

    const run = (list, fn) => list.filter(f => { f.t += dt; if (f.t >= f.dur) return false; if (f.t >= 0) fn(f, f.t / f.dur); return true; });
    this.blasts = run(this.blasts, (b, k) => this.drawBlast(b, k, T, z, u));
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
    return { x, y, h: Math.min(s.dist * 0.32, 32 * lin) * Math.sin(p * Math.PI) };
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
    // Trail: plasma cooling into smoke.
    const N = 26;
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
    ctx.save(); ctx.translate(Math.round(q.x), Math.round(q.y)); ctx.rotate(ang); ctx.scale(u, u);
    if (big) { // A caged black hole.
      ctx.fillStyle = '#0a0612'; ctx.fillRect(-6, -5, 12, 10); ctx.fillStyle = '#4b3f78'; ctx.fillRect(-5, -4, 10, 8);
      ctx.fillStyle = '#ff4fc0'; ctx.fillRect(-3, -3, 6, 6); ctx.fillStyle = '#05020a'; ctx.fillRect(-2, -2, 4, 4); ctx.fillStyle = '#c9b8ff'; ctx.fillRect(4, -2, 4, 4);
    } else { // Organic shell with fins and a hot nose.
      ctx.fillStyle = '#0a0612'; ctx.fillRect(-6, -3, 13, 6); ctx.fillRect(-7, -5, 4, 10); ctx.fillStyle = '#7d6bd6'; ctx.fillRect(-5, -2, 9, 4); ctx.fillStyle = '#c9b8ff'; ctx.fillRect(-4, -2, 7, 1);
      ctx.fillStyle = s.owner === PLAYER ? '#3fd0ff' : '#ff4b3e'; ctx.fillRect(-6, -4, 2, 8); ctx.fillStyle = F[1]; ctx.fillRect(4, -2, 3, 4);
    }
    ctx.restore();
    if (v.t < 0.35) { const h = T(s.x0 + 0.5, s.y0 + 0.5); this.disc(h, u * 9 * (1 - v.t / 0.35), F[1], u); this.light(h, u * 40, F[2], 1 - v.t / 0.35); }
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
      const x = g.x, y = g.y - h, R = (a, b, w, hh, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x + a * U), Math.round(y + b * U), Math.ceil(w * U), Math.ceil(hh * U)); };
      this.light({ x, y: y + 4 * U }, u * 26, '#d06bff', 0.6);
      R(-5, -6, 10, 6, '#0a0612'); R(-4, -5, 8, 5, '#7fe8ff'); R(-3, -5, 3, 2, '#ffffff');
      R(-11, -1, 22, 5, '#0a0612'); R(-10, 0, 20, 3, '#a79cd8'); R(-10, 0, 20, 1, '#e9e2ff'); R(-6, 3, 12, 2, '#5b4d92');
      for (let k = 0; k < 5; k++) R(-9 + k * 4, 1, 2, 1, (k + Math.floor(now * 9)) % 3 ? '#d06bff' : s.owner === PLAYER ? '#aef8ff' : '#ff7a6a');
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

  drawBlast(b, k, T, z, u) {
    const F = FIRE[b.kind] || FIRE.missile, q = T(b.x + 0.5, b.y + 0.5), R = b.r * z, ctx = this.r.ctx, big = b.kind === 'nova';
    this.light(q, R * (3.2 - k), F[2], (1 - k) * (b.kind === 'raid' ? 0.3 : 0.7));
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
