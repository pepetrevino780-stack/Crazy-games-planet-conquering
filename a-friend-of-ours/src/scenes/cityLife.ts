// Light street life at close zoom (0.4.0, data.city.view.life): windows lighting up at night, smoke over the
// docks, patrol boats in the harbor, and police cars parked by your busiest blocks while the Cops are hot.
// Reduced motion stops everything that moves; Calm mode keeps the police light bars dark. Cheap by design:
// the windows are one image built once from the map art, and the rest is a handful of sprites.
import * as Phaser from 'phaser';
import { data } from '../store';
import type { GameState } from '../sim/state';
import { alarmsQuiet, motionReduced } from '../ui/motion';
import { mapAtlas } from '../assets';
import type { MapGeom } from './cityZoom';

const CW = data.city.map.cell[0];
const CH = data.city.map.cell[1];
const LIFE = data.city.view.life;
const WINDOWS_KEY = 'city_windows';

/** A cheap seeded hash, so the same windows light every night. */
function lit(i: number): boolean {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x) < LIFE.windowsLit;
}

function sprite(
  scene: Phaser.Scene,
  name: string,
  x: number,
  y: number,
  depth: number,
): Phaser.GameObjects.Sprite {
  const img = scene.add.sprite(x, y, 'map_sprites', `${name}#0`).setDepth(depth);
  const sp = mapAtlas.sprites[name];
  if (sp) img.setOrigin(sp.anchor[0] / sp.frames[0][2], sp.anchor[1] / sp.frames[0][3]);
  return img;
}

export class CityLife {
  private night: Phaser.GameObjects.Rectangle;
  private windows: Phaser.GameObjects.Image | null = null;
  private boats: { img: Phaser.GameObjects.Sprite; dir: 1 | -1; lane: [number, number, number] }[] = [];
  private smoke: Phaser.GameObjects.Sprite[] = [];
  private police: Phaser.GameObjects.Sprite[] = [];
  private policeKey = '';
  private nextSmoke = 0;
  private smokeSpot = 0;
  private on = false;

  constructor(
    private scene: Phaser.Scene,
    private geom: MapGeom,
  ) {
    this.night = scene.add
      .rectangle(0, 0, geom.w, geom.h, 0x0b1024, 1)
      .setOrigin(0)
      .setDepth(2)
      .setAlpha(0)
      .setVisible(false);
    const has = scene.textures.exists('map_sprites');
    LIFE.boatLanes.forEach((lane) => {
      for (let i = 0; i < (has ? LIFE.boats : 0); i++) {
        const dir: 1 | -1 = i % 2 ? -1 : 1;
        const x = lane[1] + ((i + 0.5) / LIFE.boats) * (lane[2] - lane[1]);
        const img = sprite(scene, dir > 0 ? 'boat_patrol_e' : 'boat_patrol_w', x, lane[0], 21).setVisible(
          false,
        );
        this.boats.push({ img, dir, lane });
      }
    });
  }

  /** The lit windows: every warm pixel of the map art, a fixed share of them on, as one image. */
  private buildWindows(): void {
    if (this.windows || !this.scene.textures.exists('city_map')) return;
    const src = this.scene.textures.get('city_map').getSourceImage() as CanvasImageSource & {
      width: number;
      height: number;
    };
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    const g = c.getContext('2d', { willReadFrequently: true });
    if (!g) return;
    g.drawImage(src, 0, 0);
    const img = g.getImageData(0, 0, c.width, c.height);
    const px = img.data;
    for (let i = 0; i < px.length; i += 4) {
      const warm = px[i] >= 230 && px[i + 1] >= 140 && px[i + 2] <= 130;
      if (warm && lit(i >> 2)) {
        px[i] = 255;
        px[i + 1] = 214;
        px[i + 2] = 120;
        px[i + 3] = 255;
      } else px[i + 3] = 0;
    }
    g.putImageData(img, 0, 0);
    if (this.scene.textures.exists(WINDOWS_KEY)) this.scene.textures.remove(WINDOWS_KEY);
    this.scene.textures.addCanvas(WINDOWS_KEY, c);
    this.windows = this.scene.add
      .image(0, 0, WINDOWS_KEY)
      .setOrigin(0)
      .setScale(1 / this.geom.r)
      .setDepth(3)
      .setAlpha(0);
  }

  update(dtMs: number, show: boolean, s: GameState): void {
    if (show !== this.on) {
      this.on = show;
      if (show) this.buildWindows();
      this.night.setVisible(show);
      this.windows?.setVisible(show);
      for (const b of this.boats) b.img.setVisible(show);
      if (!show) {
        this.smoke.forEach((o) => o.destroy());
        this.smoke = [];
        this.syncPolice(s, false);
      }
    }
    if (!show) return;
    const reduce = motionReduced();
    // Night falls with the in-game clock (the same rule as the night music); the tint eases in, no flash.
    const night = s.clock.dayMs / data.economy.dayLengthMs >= data.audio.nightFromDayFraction;
    const target = night ? LIFE.nightTint : 0;
    const a =
      this.night.alpha +
      Math.sign(target - this.night.alpha) * Math.min(Math.abs(target - this.night.alpha), dtMs / 2000);
    this.night.setAlpha(a);
    this.windows?.setAlpha(LIFE.nightTint ? a / LIFE.nightTint : 0);
    for (const b of this.boats) {
      const anim = b.img.anims;
      if (reduce) {
        if (anim.isPlaying) anim.stop();
        continue;
      }
      const key = b.dir > 0 ? 'boat_patrol_e' : 'boat_patrol_w';
      if (!anim.isPlaying && this.scene.anims.exists(key)) b.img.play(key);
      b.img.x += (b.dir * LIFE.boatSpeed * dtMs) / 1000;
      if (b.img.x > b.lane[2]) b.img.x = b.lane[1];
      if (b.img.x < b.lane[1]) b.img.x = b.lane[2];
    }
    if (!reduce) this.puff(dtMs);
    this.syncPolice(s, true);
  }

  private puff(dtMs: number): void {
    this.nextSmoke -= dtMs;
    if (this.nextSmoke > 0 || !LIFE.smoke.length || this.smoke.length >= LIFE.smokeMax) return;
    if (!this.scene.textures.exists('map_sprites')) return;
    this.nextSmoke = LIFE.smokeEveryMs;
    const [x, y] = LIFE.smoke[this.smokeSpot++ % LIFE.smoke.length];
    const sm = sprite(this.scene, 'fx_smoke', x, y, 25).setAlpha(0.55);
    if (this.scene.anims.exists('fx_smoke')) sm.play('fx_smoke');
    this.smoke.push(sm);
    this.scene.tweens.add({
      targets: sm,
      y: y - LIFE.smokeRisePx,
      alpha: 0,
      duration: LIFE.smokeLifeMs,
      onComplete: () => {
        this.smoke = this.smoke.filter((o) => o !== sm);
        sm.destroy();
      },
    });
  }

  /** Police parked by your busiest blocks while the Cops are hot; their light bars dark in Calm mode. */
  private syncPolice(s: GameState, show: boolean): void {
    const blocks =
      show && s.suspicion.cops >= LIFE.policeCopsFrom
        ? data.city.blocks
            .filter((b) => s.blocks[b.id]?.owner === 'player' && b.busyness >= LIFE.policeBusyFrom)
            .sort((a, b) => b.busyness - a.busyness)
            .slice(0, LIFE.policeMax)
        : [];
    const quiet = alarmsQuiet();
    const key = `${blocks.map((b) => b.id).join()}|${quiet}`;
    if (key === this.policeKey) return;
    this.policeKey = key;
    this.police.forEach((p) => p.destroy());
    this.police = [];
    if (!this.scene.textures.exists('map_sprites')) return;
    for (const b of blocks) {
      // At the kerb of the street above the block (below it for the top row, which has no street above).
      const y = b.y > 0 ? b.y * CH + 1 : (b.y + 1) * CH - 3;
      const car = sprite(this.scene, 'police_e', b.x * CW + 12, y, 22);
      if (!quiet && this.scene.anims.exists('police_e')) car.play('police_e');
      this.police.push(car);
    }
  }
}
