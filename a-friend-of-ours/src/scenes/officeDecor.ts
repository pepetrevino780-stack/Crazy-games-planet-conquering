// Office decor drawn in code until its art arrives (0.4.0). Each piece has an art key (office_hustle_<id>); when
// a texture with that key is loaded it is used instead, at the manifest's x/y or else the data/office.json spot.
import type * as Phaser from 'phaser';
import type { ArtBox } from '../content/types';
import { entry } from '../assets';

/** Above the desk (fg 300) and below a note on the blotter (320) and the hand (400). */
export const DECOR_DEPTH = 315;

const INK = 0x0b0b0b;
type Paint = (g: Phaser.GameObjects.Graphics, w: number, h: number) => void;

function rect(
  g: Phaser.GameObjects.Graphics,
  color: number,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  g.fillStyle(color, 1).fillRect(x, y, w, h);
}

/** An outlined block: the shared look of every placeholder (1 px ink edge, a lighter top row). */
function block(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  body: number,
  top: number,
) {
  rect(g, INK, x, y, w, h);
  rect(g, body, x + 1, y + 1, w - 2, h - 2);
  rect(g, top, x + 1, y + 1, w - 2, 1);
}

// Rough silhouettes so each tier reads at a glance; real art replaces them by key.
const HUSTLE: Record<string, Paint> = {
  better_shoes: (g, w, h) => {
    block(g, 0, h - 7, w / 2 - 1, 7, 0x4a2a18, 0x7a4a2a);
    block(g, w / 2 + 1, h - 8, w / 2 - 1, 8, 0x4a2a18, 0x7a4a2a);
    rect(g, 0xd4a64a, 3, h - 5, 2, 1);
  },
  phone_line: (g, w, h) => {
    block(g, 0, 0, w, h, 0xefe3c2, 0xffffff);
    for (let y = 3; y < h - 1; y += 2) rect(g, 0x5a5f6e, 2, y, w - 5, 1);
  },
  know_the_beat: (g, w, h) => {
    block(g, 0, 0, w, h, 0xcdb98a, 0xe6d6ac);
    rect(g, 0x9a8a62, Math.floor(w / 2), 1, 1, h - 2);
    rect(g, 0xb03a2e, 3, 4, 6, 1);
    rect(g, 0xb03a2e, 8, 4, 1, 5);
    rect(g, 0xb03a2e, 8, 9, 8, 1);
  },
  rolodex: (g, w, h) => {
    block(g, 2, h - 5, w - 4, 5, 0x2a2a2e, 0x4a4a52);
    for (let i = 0; i < 5; i++)
      rect(g, i % 2 ? 0xd8ccb0 : 0xefe3c2, 3 + i * 2, 2 + Math.abs(2 - i), 4, h - 7);
  },
  street_rep: (g, w, h) => {
    block(g, 0, 0, w, h, 0xe4ddca, 0xf4efe2);
    rect(g, INK, 2, 2, w - 4, 2);
    for (let y = 6; y < h - 1; y += 2) rect(g, 0x8a8f9e, 2, y, w / 2 - 3, 1);
    rect(g, 0x6a6f7e, w / 2 + 1, 6, w / 2 - 3, h - 8);
  },
  a_driver: (g, w, h) => {
    rect(g, 0xc0c4cc, 0, 0, 4, 4);
    rect(g, INK, 1, 1, 2, 2);
    rect(g, 0xc0c4cc, 3, 3, w - 3, 2);
    rect(g, 0xc0c4cc, w - 3, 5, 1, h - 5);
  },
  silver_tongue: (g, w, h) => {
    block(g, 0, h - 4, w, 4, 0xa8823a, 0xd4a64a);
    rect(g, 0xf4efe2, 2, 0, w - 4, h - 4);
    rect(g, INK, 2, 0, w - 4, 1);
  },
  second_phone: (g, w, h) => {
    block(g, 2, 6, w - 4, h - 6, 0xcbb48a, 0xe2cfa6);
    block(g, 0, 1, w, 5, 0xb39c72, 0xcbb48a);
    rect(g, 0x5a5f6e, w / 2 - 3, 9, 6, 6);
  },
  the_ledger: (g, w, h) => {
    block(g, 0, 0, w, h, 0x1d1d22, 0x34343c);
    rect(g, 0x8a2a22, 2, 3, w - 4, 3);
    rect(g, 0xd4a64a, 3, 4, w - 6, 1);
  },
  friends_downtown: (g, w, h) => {
    block(g, 0, 0, w, h, 0xd4a64a, 0xf0c870);
    rect(g, 0x3a4a5a, 2, 2, w - 4, h - 5);
    rect(g, 0xefe3c2, 3, 5, 2, 3);
    rect(g, 0xefe3c2, w - 5, 5, 2, 3);
  },
};

function generic(g: Phaser.GameObjects.Graphics, w: number, h: number): void {
  block(g, 0, 0, w, h, 0x6a5a3a, 0x8a7a52);
}

/** Art if it is loaded, else the placeholder; one object per piece. */
export function decorPiece(
  scene: Phaser.Scene,
  key: string,
  box: ArtBox,
  paint: Paint | undefined,
  depth = DECOR_DEPTH,
): Phaser.GameObjects.GameObject {
  if (scene.textures.exists(key)) {
    const e = entry(key);
    return scene.add
      .image(e?.x ?? box.x, e?.y ?? box.y, key)
      .setOrigin(0)
      .setDepth(depth);
  }
  const g = scene.add.graphics({ x: box.x, y: box.y }).setDepth(depth);
  (paint ?? generic)(g, box.w, box.h);
  return g;
}

/** One desk item per Hustle tier you own (office_hustle_<id>). */
export function drawHustleItems(
  scene: Phaser.Scene,
  owned: string[],
  spots: Record<string, ArtBox>,
): Phaser.GameObjects.GameObject[] {
  return owned.flatMap((id) => {
    const box = spots[id];
    return box ? [decorPiece(scene, `office_hustle_${id}`, box, HUSTLE[id])] : [];
  });
}
