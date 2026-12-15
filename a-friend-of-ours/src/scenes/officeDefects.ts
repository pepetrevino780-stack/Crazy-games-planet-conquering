// Code placeholders for the office's condition overlays (0.4.0 §9), until office_defect_<id> and
// office_upgrade_<id> art exists. Each paint draws in its box's own pixels (data office.condition.art), in the
// office palette, flat and pixel-aligned like the base art.
import type * as Phaser from 'phaser';

export type Paint = (g: Phaser.GameObjects.Graphics, w: number, h: number) => void;
type G = Phaser.GameObjects.Graphics;

const INK = 0x0b0b0b;
const WALLPAPER = 0x6e241d;
const WALL_DOT = 0x7e2e24;

/** A convex polygon, as a fan of triangles (Graphics.fillPoints wants Vector2 objects). */
function quad(g: G, color: number, pts: [number, number][], alpha = 1): void {
  g.fillStyle(color, alpha);
  for (let i = 1; i + 1 < pts.length; i++)
    g.fillTriangle(pts[0][0], pts[0][1], pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
}

/** Rough horizontal planks with seams, staggered joints and nail heads. */
function planks(g: G, x: number, y: number, w: number, h: number, rowH: number): void {
  const tones = [0x8a6a3a, 0x7d5f33, 0x86643a];
  for (let r = 0, yy = y; yy < y + h; r++, yy += rowH) {
    const hh = Math.min(rowH, y + h - yy);
    g.fillStyle(tones[r % tones.length], 1).fillRect(x, yy, w, hh);
    g.fillStyle(0x3a2a16, 1).fillRect(x, yy, w, 1);
    for (let jx = x + ((r * 53) % 90) + 40; jx < x + w; jx += 120) {
      g.fillRect(jx, yy, 1, hh);
      g.fillStyle(0xb8b0a0, 1)
        .fillRect(jx - 3, yy + 3, 1, 1)
        .fillRect(jx + 3, yy + 3, 1, 1);
      g.fillStyle(0x3a2a16, 1);
    }
  }
}

function paper(g: G, x: number, y: number, w: number, h: number, band: number | null): void {
  g.fillStyle(INK, 0.35).fillRect(x + 1, y + 1, w, h);
  g.fillStyle(0xefe3c2, 1).fillRect(x, y, w, h);
  if (band !== null) g.fillStyle(band, 1).fillRect(x + 2, y + 2, w - 4, 3);
  g.fillStyle(0x8a8f9e, 1);
  for (let ly = y + 8; ly < y + h - 2; ly += 3) g.fillRect(x + 2, ly, w - 4 - ((ly * 7) % 5), 1);
  g.fillStyle(0xd8c890, 0.9)
    .fillRect(x - 1, y - 1, 4, 2)
    .fillRect(x + w - 3, y - 1, 4, 2);
}

export const PAINT: Record<string, Paint> = {
  // A brown ring on the ceiling, a streak where the water runs, and a dented bucket on the desk below it.
  roof_leak: (g) => {
    g.fillStyle(0x4a2a14, 0.55).fillEllipse(13, 3, 24, 8);
    g.fillStyle(0x3a2010, 0.6).fillRect(12, 5, 2, 8);
    const by = 199;
    quad(g, 0x5a6068, [
      [3, by],
      [23, by],
      [21, by + 15],
      [5, by + 15],
    ]);
    g.fillStyle(0x7d8590, 1).fillRect(5, by + 2, 3, 12);
    g.fillStyle(0xa8b0b8, 1).fillRect(3, by, 20, 2);
    g.fillStyle(0x2a3a4a, 1).fillRect(5, by + 2, 16, 2);
    g.fillStyle(INK, 0.5).fillRect(5, by + 15, 16, 1);
  },
  boarded_window: (g, w, h) => {
    g.fillStyle(0x14161c, 1).fillRect(2, 2, w - 4, h - 4);
    for (let i = 0; i < 4; i++) {
      const y = 8 + i * 28;
      const tilt = i % 2 ? 4 : -3;
      quad(g, i % 2 ? 0x8a6236 : 0x7a5630, [
        [-2, y],
        [w + 2, y + tilt],
        [w + 2, y + tilt + 13],
        [-2, y + 13],
      ]);
      g.fillStyle(0x5a3c1e, 1).fillRect(0, y + 12, w, 1);
      g.fillStyle(0xb8b0a0, 1)
        .fillRect(6, y + 5, 2, 2)
        .fillRect(w - 8, y + 5 + tilt, 2, 2);
    }
  },
  // The desk lamp is dead (its shade dark, no pool of light) and a bare bulb hangs on a cord instead.
  bare_bulb: (g) => {
    // The shade's lit underside goes dark: a dead lamp.
    g.fillStyle(0x23352a, 1).fillRect(4, 166, 70, 6);
    g.fillStyle(0x2e3a30, 1).fillRect(8, 172, 62, 16);
    g.fillStyle(0x3a463a, 1).fillRect(8, 172, 62, 1);
    g.fillStyle(0x1a1a1a, 1).fillRect(216, 0, 1, 30);
    g.fillStyle(0x3a3a3a, 1).fillRect(214, 29, 5, 3);
    g.fillStyle(0x8a8060, 1).fillRect(214, 32, 5, 5);
  },
  crate_desk: (g, w, h) => {
    planks(g, 0, 0, w, h, 12);
    // A stenciled produce mark on the front crate.
    g.fillStyle(0x3a2a16, 0.55)
      .fillRect(150, 52, 84, 2)
      .fillRect(150, 66, 84, 2)
      .fillRect(158, 57, 6, 6)
      .fillRect(170, 57, 6, 6)
      .fillRect(182, 57, 16, 6)
      .fillRect(204, 57, 6, 6)
      .fillRect(216, 57, 10, 6);
  },
  cracked_plaster: (g) => {
    // Plaster broken away down to the lath: a dull rim, the dark gap, the wooden strips across it.
    quad(g, 0x9a8466, [
      [10, 8],
      [36, 4],
      [50, 18],
      [40, 36],
      [14, 34],
      [4, 20],
    ]);
    quad(g, 0x2a1a10, [
      [14, 12],
      [34, 9],
      [44, 19],
      [37, 31],
      [16, 30],
      [9, 21],
    ]);
    g.fillStyle(0x7a5a32, 1).fillRect(10, 14, 32, 2).fillRect(9, 20, 35, 2).fillRect(11, 26, 30, 2);
    g.fillStyle(0x2a1a12, 1);
    const crack: [number, number][] = [
      [36, 4],
      [40, 0],
      [44, 2],
      [50, 0],
      [4, 20],
      [0, 26],
      [2, 32],
      [40, 36],
      [44, 40],
      [42, 41],
    ];
    for (let i = 0; i + 1 < crack.length; i += 2)
      g.lineStyle(1, 0x2a1a12, 1).lineBetween(crack[i][0], crack[i][1], crack[i + 1][0], crack[i + 1][1]);
  },
  water_stain: (g) => {
    g.fillStyle(0x5a3418, 0.4).fillEllipse(26, 18, 44, 26).fillEllipse(18, 28, 22, 18);
    g.fillStyle(0x5a3418, 0.3).fillEllipse(34, 30, 20, 16);
    g.lineStyle(1, 0x3e2410, 0.55).strokeEllipse(26, 18, 44, 26);
    g.fillStyle(0x4a2a14, 0.4).fillRect(14, 30, 2, 14).fillRect(30, 34, 2, 10);
  },
  broken_blinds: (g) => {
    g.fillStyle(0x1a2030, 1).fillRect(58, 20, 46, 24);
    g.fillStyle(0xd8b04a, 1).fillRect(66, 30, 2, 2).fillRect(84, 26, 2, 2).fillRect(94, 36, 2, 2);
    quad(g, 0xb8b0a0, [
      [56, 18],
      [60, 18],
      [106, 34],
      [104, 37],
    ]);
    quad(g, 0x9a9488, [
      [70, 40],
      [104, 44],
      [104, 46],
      [70, 43],
    ]);
  },
  scuffed_paint: (g) => {
    g.fillStyle(INK, 0.28)
      .fillEllipse(104, 34, 18, 6)
      .fillEllipse(128, 44, 22, 5)
      .fillEllipse(116, 20, 10, 4);
    g.fillStyle(0xc8a070, 0.8);
    for (const [x, y] of [
      [9, 6],
      [10, 18],
      [8, 31],
      [11, 44],
      [87, 12],
      [86, 38],
    ])
      g.fillRect(x, y, 2, 3);
    g.fillStyle(0xa88458, 0.6).fillRect(22, 30, 14, 6).fillRect(54, 40, 18, 5);
  },
  bare_wall: (g, w, h) => {
    g.fillStyle(WALLPAPER, 1).fillRect(0, 0, w, h);
    g.fillStyle(WALL_DOT, 1);
    for (let y = 2; y < h; y += 8) for (let x = (y / 8) % 2 ? 6 : 2; x < w; x += 8) g.fillRect(x, y, 2, 2);
    // Where the picture hung, the paper never faded.
    g.lineStyle(1, 0x8a3a2e, 1).strokeRect(4, 8, w - 8, h - 12);
    g.fillStyle(0x9a9a9a, 1).fillRect(w / 2 - 1, 4, 2, 2);
  },
  worn_chair: (g) => {
    g.fillStyle(0x9a9a92, 1);
    quad(g, 0x9a9a92, [
      [18, 18],
      [22, 16],
      [36, 32],
      [32, 34],
    ]);
    quad(g, 0x9a9a92, [
      [34, 16],
      [36, 19],
      [20, 34],
      [18, 31],
    ]);
    g.fillStyle(0x9a9a92, 1).fillRect(44, 50, 14, 4);
    g.fillStyle(INK, 0.5).fillRect(28, 66, 10, 2);
    g.fillStyle(0xe8dcc0, 1).fillRect(30, 62, 6, 4).fillRect(32, 60, 3, 2);
  },
  repo_notices: (g) => {
    paper(g, 8, 6, 22, 28, 0xb02a20);
    paper(g, 32, 16, 20, 24, 0xb02a20);
    paper(g, 74, 10, 14, 20, 0xb02a20);
  },
  cab_board: (g) => {
    g.fillStyle(0xd8b030, 1).fillRect(6, 4, 46, 16);
    g.fillStyle(INK, 1);
    for (let x = 6; x < 52; x += 4) g.fillRect(x, 16, 2, 2).fillRect(x + 2, 18, 2, 2);
    g.fillRect(10, 8, 38, 2).fillRect(10, 12, 26, 1);
    g.fillStyle(0x9a6a3a, 1).fillRect(70, 6, 16, 30);
    g.fillStyle(0xb8b0a0, 1);
    for (let i = 0; i < 4; i++) g.fillRect(73 + (i % 2) * 7, 10 + i * 6, 2, 4);
    paper(g, 4, 30, 18, 22, null);
  },
  dust: (g, w, h) => {
    g.fillStyle(0x9a9080, 0.12).fillRect(0, 0, w, h);
    g.fillStyle(0xd8d0c0, 0.3);
    for (let i = 0; i < 70; i++) g.fillRect((i * 97) % w, (i * 61) % h, 1, 1);
  },
  cobwebs: (g, w) => {
    g.lineStyle(1, 0xc8c8c0, 0.45);
    for (const [cx, dir] of [
      [0, 1],
      [w, -1],
    ]) {
      for (let a = 0; a <= 4; a++) {
        const t = (a / 4) * (Math.PI / 2);
        g.lineBetween(cx, 0, cx + dir * Math.cos(t) * 30, Math.sin(t) * 30);
      }
      for (const r of [10, 18, 26])
        for (let a = 0; a < 4; a++) {
          const t0 = (a / 4) * (Math.PI / 2);
          const t1 = ((a + 1) / 4) * (Math.PI / 2);
          g.lineBetween(
            cx + dir * Math.cos(t0) * r,
            Math.sin(t0) * r,
            cx + dir * Math.cos(t1) * r * 0.9,
            Math.sin(t1) * r * 0.9,
          );
        }
    }
  },
  name_plate: (g, w, h) => {
    g.fillStyle(0x7a5a1a, 1).fillRect(0, 0, w, h);
    g.fillStyle(0xc89a3a, 1).fillRect(1, 1, w - 2, h - 2);
    g.fillStyle(0x5a4010, 1)
      .fillRect(6, 4, w - 12, 1)
      .fillRect(10, 7, w - 20, 1);
  },
  drapes: (g, w, h) => {
    for (const x0 of [0, w - 14]) {
      g.fillStyle(0x1f4a32, 1).fillRect(x0, 0, 14, h);
      g.fillStyle(0x163828, 1);
      for (let x = x0 + 2; x < x0 + 14; x += 4) g.fillRect(x, 6, 1, h - 6);
      g.fillStyle(0xd4a64a, 1).fillRect(x0, 80, 14, 3);
    }
    g.fillStyle(0x1f4a32, 1).fillRect(0, 0, w, 8);
    g.fillStyle(0xd4a64a, 1).fillRect(0, 8, w, 1);
  },
  chandelier: (g) => {
    g.fillStyle(0x8a6a2a, 1).fillRect(23, 0, 2, 9);
    g.fillStyle(0xc89a3a, 1).fillEllipse(24, 13, 18, 6);
    g.lineStyle(1, 0xc89a3a, 1).lineBetween(16, 13, 6, 18).lineBetween(32, 13, 42, 18);
    g.lineBetween(20, 15, 14, 21).lineBetween(28, 15, 34, 21);
    g.fillStyle(0xfff2b0, 1);
    for (const [x, y] of [
      [5, 15],
      [13, 18],
      [33, 18],
      [41, 15],
    ])
      g.fillRect(x, y, 2, 3);
    g.fillStyle(0xffe08a, 0.18).fillCircle(24, 18, 16);
  },
};

/** Where each overlay sits among the office layers (office.ts: bg 0, extras 10+, visitor 100, desk 300). */
export const DEPTH: Record<string, number> = {
  broken_blinds: 4,
  crate_desk: 305,
  roof_leak: 306,
  bare_bulb: 306,
  chandelier: 150,
  dust: 899,
};
export const WALL_DEPTH = 5;
