// City marks (0.4.0 §6): family emblems on their blocks, the warning plaque on your threatened border blocks, the
// ping when a family moves, and the short animation when a block changes hands. All timings come from
// flashrate.ts (never above 3 Hz); reduced motion turns the movement off and Calm mode the muzzle flashes.
import * as Phaser from 'phaser';
import { EMBLEM_SIZE, eachEmblemPixel, emblemKey, hasEmblem } from '../ui/emblems';
import { FLASH } from '../ui/flashrate';
import { alarmsQuiet, motionReduced } from '../ui/motion';

export interface Cell {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A family's emblem in the block's top-left corner: art if loaded (returned for the caller to destroy), else
 *  painted into `g`. */
export function paintEmblem(
  scene: Phaser.Scene,
  g: Phaser.GameObjects.Graphics,
  faction: string,
  cell: Cell,
): Phaser.GameObjects.Image | null {
  const x = cell.x + 5;
  const y = cell.y + 5;
  if (scene.textures.exists(emblemKey(faction)))
    return scene.add.image(x, y, emblemKey(faction)).setOrigin(0).setDepth(8);
  if (!hasEmblem(faction)) return null;
  eachEmblemPixel(faction, (px, py, color) => g.fillStyle(color, 1).fillRect(x + px, y + py, 1, 1));
  return null;
}

/** The warning plaque (bottom-left of the block): red, with a cream "!". */
export function paintThreat(g: Phaser.GameObjects.Graphics, cell: Cell): void {
  const x = cell.x + 5;
  const y = cell.y + cell.h - 5 - 9;
  g.fillStyle(0x0b0b0b, 1).fillRect(x, y, 7, 9);
  g.fillStyle(0xc9583c, 1).fillRect(x + 1, y + 1, 5, 7);
  g.fillStyle(0xefe3c2, 1)
    .fillRect(x + 3, y + 2, 1, 3)
    .fillRect(x + 3, y + 6, 1, 1);
}

/** The plaques breathe once per FLASH.threatCycleMs (well under 3 Hz); still under reduced motion. */
export function threatAlpha(timeMs: number): number {
  if (motionReduced()) return 1;
  const t = (timeMs % FLASH.threatCycleMs) / FLASH.threatCycleMs;
  return 0.65 + 0.35 * Math.abs(Math.cos(t * Math.PI));
}

/** Two expanding outlines in the family's color around a block it moved on (one still outline when reduced). */
export function ping(scene: Phaser.Scene, cell: Cell, color: number): void {
  const g = scene.add.graphics().setDepth(55);
  if (motionReduced()) {
    g.lineStyle(2, color, 1).strokeRect(cell.x + 1, cell.y + 1, cell.w - 3, cell.h - 3);
    scene.time.delayedCall(1500, () => g.destroy());
    return;
  }
  const state = { k: 0 };
  scene.tweens.add({
    targets: state,
    k: 1,
    duration: FLASH.pingPulseMs,
    repeat: 1,
    onUpdate: () => {
      const grow = Math.round(state.k * 6);
      g.clear();
      g.lineStyle(2, color, 1 - state.k).strokeRect(
        cell.x + 1 - grow,
        cell.y + 1 - grow,
        cell.w - 3 + grow * 2,
        cell.h - 3 + grow * 2,
      );
    },
    onComplete: () => g.destroy(),
  });
}

/** A block changing hands: the new owner's color washes over it while a few shots go off (≤ 3 Hz). */
export function changeHands(scene: Phaser.Scene, cell: Cell, color: number): void {
  if (motionReduced()) return;
  const wash = scene.add
    .rectangle(cell.x + 3, cell.y + 3, cell.w - 7, 0, color, 0.55)
    .setOrigin(0)
    .setDepth(44);
  scene.tweens.add({
    targets: wash,
    height: cell.h - 7,
    duration: 900,
    ease: 'Stepped',
    easeParams: [6],
    onComplete: () =>
      scene.tweens.add({ targets: wash, alpha: 0, duration: 700, onComplete: () => wash.destroy() }),
  });
  if (alarmsQuiet() || !scene.textures.exists('map_sprites')) return;
  for (let i = 0; i < 3; i++) {
    scene.time.delayedCall(i * FLASH.handsShotMs, () => {
      const fx = scene.add
        .sprite(
          cell.x + 8 + Math.round(Math.random() * (cell.w - 16)),
          cell.y + 8 + Math.round(Math.random() * (cell.h - 16)),
          'map_sprites',
          'fx_muzzle_flash#0',
        )
        .setDepth(50);
      if (scene.anims.exists('fx_muzzle_flash')) {
        fx.play('fx_muzzle_flash');
        fx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => fx.destroy());
      } else scene.time.delayedCall(160, () => fx.destroy());
    });
  }
}

export { EMBLEM_SIZE };
