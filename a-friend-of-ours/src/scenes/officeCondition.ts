// The office's condition on screen (0.4.0 §9): each unfixed defect, the origin's flavor and the Boss touches,
// as art (office_defect_<id> / office_upgrade_<id>) when it exists, else the code placeholders. The leak drips
// into its bucket with a soft sound and the bare bulb flickers in short bursts, never faster than 3 Hz; reduced
// motion keeps both still.
import * as Phaser from 'phaser';
import type { Overlay } from '../sim/office';
import { data } from '../store';
import { sfx } from '../audio/sfx';
import { MAX_FLASH_HZ } from '../ui/flashrate';
import { decorPiece } from './officeDecor';
import { DEPTH, PAINT, WALL_DEPTH } from './officeDefects';

const between = (a: number, b: number) => a + Math.random() * (b - a);

/** The bulb's flicker cycle (off, then on) stays under the photosensitivity limit whatever the data says. */
export function bulbHalfMs(halfMs: number): number {
  return Math.max(halfMs, 1000 / MAX_FLASH_HZ / 2);
}

export class OfficeCondition {
  private pieces: Phaser.GameObjects.GameObject[] = [];
  private glow: Phaser.GameObjects.Graphics | null = null;
  private key = '';
  private leak = false;
  private nextDripAt = 0;
  private burst = { nextAt: 0, left: 0, lit: true, toggleAt: 0 };
  private still = false;

  constructor(private scene: Phaser.Scene) {}

  sync(list: Overlay[], reduce: boolean, force: boolean): void {
    const key = `${list.map((o) => o.id).join(',')}|${reduce}`;
    if (!force && key === this.key) return;
    this.key = key;
    this.clear();
    this.still = reduce;
    const C = data.office.condition;
    for (const o of list) {
      const box = C.art[o.id];
      if (!box) continue;
      const art = o.kind === 'upgrade' ? `office_upgrade_${o.id}` : `office_defect_${o.id}`;
      this.pieces.push(decorPiece(this.scene, art, box, PAINT[o.id], DEPTH[o.id] ?? WALL_DEPTH));
    }
    this.leak = list.some((o) => o.id === 'roof_leak');
    if (list.some((o) => o.id === 'bare_bulb')) {
      const b = C.art.bare_bulb;
      this.glow = this.scene.add.graphics({ x: b.x + 216, y: b.y + 34 }).setDepth(307);
      this.glow.fillStyle(0xffe08a, 0.06).fillCircle(0, 0, 20);
      this.glow.fillStyle(0xffe08a, 0.1).fillCircle(0, 0, 11);
      this.glow.fillStyle(0xfff6c8, 1).fillRect(-2, -2, 5, 5);
      this.glow.setBlendMode(Phaser.BlendModes.ADD);
      this.burst = {
        nextAt: this.scene.time.now + between(...C.flicker.everyMs),
        left: 0,
        lit: true,
        toggleAt: 0,
      };
    }
  }

  update(now: number): void {
    if (this.still) return;
    if (this.leak && now >= this.nextDripAt) {
      const D = data.office.condition.drip;
      this.nextDripAt = now + D.everyMs + between(-D.jitterMs, D.jitterMs);
      this.drip(D.from, D.to, D.fallMs);
    }
    const g = this.glow;
    if (!g) return;
    const F = data.office.condition.flicker;
    const b = this.burst;
    if (b.left === 0 && now >= b.nextAt) {
      b.left = Math.round(between(F.flickers[0], F.flickers[1])) * 2;
      b.toggleAt = now;
    }
    if (b.left > 0 && now >= b.toggleAt) {
      b.lit = !b.lit;
      g.setVisible(b.lit);
      b.left -= 1;
      b.toggleAt = now + bulbHalfMs(F.halfMs);
      if (b.left === 0) {
        g.setVisible(true);
        b.lit = true;
        b.nextAt = now + between(...F.everyMs);
      }
    }
  }

  private drip(from: [number, number], to: [number, number], fallMs: number): void {
    const drop = this.scene.add.rectangle(from[0], from[1], 1, 2, 0x8ec0e8).setOrigin(0).setDepth(306);
    this.pieces.push(drop);
    this.scene.tweens.add({
      targets: drop,
      y: to[1],
      duration: fallMs,
      ease: 'Quad.easeIn',
      onComplete: () => {
        drop.destroy();
        this.pieces = this.pieces.filter((p) => p !== drop);
        if (this.scene.sys.isVisible() && document.visibilityState === 'visible') sfx('drip');
      },
    });
  }

  private clear(): void {
    this.pieces.forEach((p) => p.destroy());
    this.pieces = [];
    this.glow?.destroy();
    this.glow = null;
    this.leak = false;
  }
}
