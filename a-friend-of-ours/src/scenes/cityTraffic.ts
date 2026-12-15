// City traffic and war effects (SPEC §11): cars on the streets, police patrols while the Cops are hot, and the
// muzzle flashes over a block at war (FLASH.warShotMs, under 3 Hz). Reduced motion parks the cars; Calm mode
// darkens the light bars and stops the flashes.
import * as Phaser from 'phaser';
import { mapAtlas } from '../assets';
import { data, S } from '../store';
import { FLASH } from '../ui/flashrate';
import { alarmsQuiet, motionReduced } from '../ui/motion';

const [W, H] = data.city.map.native;
const [CW, CH] = data.city.map.cell;
const COLORS = ['black', 'red', 'blue', 'green', 'cream', 'silver', 'brown'];

interface Car {
  img: Phaser.GameObjects.Sprite;
  axis: 'h' | 'v';
  dir: 1 | -1;
  speed: number;
  police: boolean;
  /** Its looping animation (police light bar, wheels), paused on frame 0 when motion or alarms are off. */
  anim: string | null;
}

export class CityTraffic {
  private cars: Car[] = [];
  private warFx: Phaser.Time.TimerEvent | null = null;

  constructor(private scene: Phaser.Scene) {
    const rnd = new Phaser.Math.RandomDataGenerator(['port-haven']);
    for (let i = 0; i < 16; i++) this.cars.push(this.makeCar(rnd, false));
  }

  private makeCar(rnd: Phaser.Math.RandomDataGenerator, police: boolean): Car {
    const axis: 'h' | 'v' = rnd.frac() < 0.55 ? 'h' : 'v';
    const dir: 1 | -1 = rnd.frac() < 0.5 ? 1 : -1;
    const kind = police
      ? 'police'
      : rnd.frac() < 0.12
        ? 'taxi'
        : rnd.frac() < 0.1
          ? 'truck'
          : `car_${COLORS[rnd.between(0, COLORS.length - 1)]}`;
    const face = axis === 'h' ? (dir > 0 ? 'e' : 'w') : dir > 0 ? 's' : 'n';
    const name = `${kind}_${face}`;
    const sp = mapAtlas.sprites[name];
    let x: number;
    let y: number;
    if (axis === 'h') {
      const road = CH * rnd.between(1, 4) - 1;
      y = road + (dir > 0 ? 2 : -2);
      x = rnd.between(0, W);
    } else {
      const road = CW * rnd.between(1, 7) - 1;
      x = road + (dir > 0 ? -2 : 2);
      y = rnd.between(0, H);
    }
    const img = this.scene.add.sprite(x, y, 'map_sprites', `${name}#0`).setDepth(20);
    if (sp) img.setOrigin(sp.anchor[0] / sp.frames[0][2], sp.anchor[1] / sp.frames[0][3]);
    const anim = sp && sp.frames.length > 1 && this.scene.anims.exists(name) ? name : null;
    if (anim && !(police ? alarmsQuiet() : motionReduced())) img.play(anim);
    return { img, axis, dir, speed: (police ? 22 : 10) + rnd.frac() * 12, police, anim };
  }

  /** Cars drive (not under reduced motion); their light bars and wheels loop only while allowed. */
  update(dtMs: number): void {
    const dt = Math.min(0.1, dtMs / 1000);
    const reduce = motionReduced();
    const quiet = alarmsQuiet();
    for (const c of this.cars) if (c.anim) this.loopAnim(c, c.police ? quiet : reduce);
    if (reduce) return;
    for (const c of this.cars) {
      if (c.axis === 'h') {
        c.img.x += c.dir * c.speed * dt;
        if (c.img.x > W + 12) c.img.x = -12;
        if (c.img.x < -12) c.img.x = W + 12;
      } else {
        c.img.y += c.dir * c.speed * dt;
        if (c.img.y > H + 12) c.img.y = -12;
        if (c.img.y < -12) c.img.y = H + 12;
      }
      c.img.x = Math.round(c.img.x * 4) / 4;
    }
  }

  /** A car's loop plays only while allowed; stopped, it rests on its first frame (light bar off). */
  private loopAnim(c: Car, still: boolean): void {
    const a = c.img.anims;
    if (still && a.isPlaying) {
      a.stop();
      c.img.setFrame(`${c.anim}#0`);
    } else if (!still && !a.isPlaying && c.anim) c.img.play(c.anim);
  }

  syncPolice(on: boolean): void {
    const have = this.cars.filter((c) => c.police);
    if (on && !have.length) {
      const rnd = new Phaser.Math.RandomDataGenerator([String(this.scene.time.now)]);
      for (let i = 0; i < 3; i++) this.cars.push(this.makeCar(rnd, true));
    } else if (!on && have.length) {
      for (const c of have) c.img.destroy();
      this.cars = this.cars.filter((c) => !c.police);
    }
  }

  syncWar(on: boolean): void {
    if (on && this.warFx && alarmsQuiet()) {
      this.warFx.remove();
      this.warFx = null;
    } else if (on && !this.warFx && !alarmsQuiet()) {
      this.warFx = this.scene.time.addEvent({
        delay: FLASH.warShotMs, // under 3 flashes a second: see flashrate.ts
        loop: true,
        callback: () => {
          const w = S().war;
          const b = w ? data.block.get(w.blockId) : undefined;
          if (!b) return;
          const x = b.x * CW + 8 + Math.random() * (CW - 16);
          const y = b.y * CH + 8 + Math.random() * (CH - 16);
          const fx = this.scene.add.sprite(x, y, 'map_sprites', 'fx_muzzle_flash#0').setDepth(50);
          if (this.scene.anims.exists('fx_muzzle_flash')) {
            fx.play('fx_muzzle_flash');
            fx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => fx.destroy());
          } else this.scene.time.delayedCall(160, () => fx.destroy());
          if (Math.random() < 0.08 && this.scene.anims.exists('fx_smoke')) {
            const sm = this.scene.add
              .sprite(x, y - 6, 'map_sprites', 'fx_smoke#0')
              .setDepth(49)
              .setAlpha(0.8);
            sm.play('fx_smoke');
            this.scene.tweens.add({
              targets: sm,
              y: y - 18,
              alpha: 0,
              duration: 1600,
              onComplete: () => sm.destroy(),
            });
          }
        },
      });
    } else if (!on && this.warFx) {
      this.warFx.remove();
      this.warFx = null;
    }
  }
}
