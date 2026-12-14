// The City map (SPEC §11): ownership colors, place markers (44 px hit areas), your marker, traffic,
// police patrols when the Cops are hot, and the war effects. Tap a marker for its place, a block for its panel.
import * as Phaser from 'phaser';
import { mapAtlas } from '../assets';
import { evalCondition } from '../sim/storylets/conditions';
import type { SimEvent } from '../sim/context';
import { data, hasGame, onSimEvent, S } from '../store';
import { citySel } from '../ui/uistate';
import { composePortrait } from '../ui/gfx';
import { L } from '../i18n';
import { FLASH } from '../ui/flashrate';
import { alarmsQuiet, motionReduced } from '../ui/motion';
import { threatenedBlocks } from '../sim/families';
import { emblemColor } from '../ui/emblems';
import { changeHands, paintEmblem, paintThreat, ping, threatAlpha, type Cell } from './cityMarks';

const W = 384;
const H = 280;
const CW = 48;
const CH = 56;
const WATER = 0x1b2238;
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

function cellOf(b: { x: number; y: number }): Cell {
  return { x: b.x * CW, y: b.y * CH, w: CW, h: CH };
}

function ownerColor(owner: string): number | null {
  if (owner === 'player') return 0xd4a64a;
  if (owner === 'neutral') return null;
  const hex = data.faction.get(owner as 'ferro')?.color;
  return hex ? parseInt(hex.slice(1), 16) : null;
}

export class CityScene extends Phaser.Scene {
  private tint!: Phaser.GameObjects.Graphics;
  private sel!: Phaser.GameObjects.Graphics;
  /** Warning plaques on threatened border blocks (0.4.0); their alpha breathes in update(). */
  private threats!: Phaser.GameObjects.Graphics;
  private emblemArt: Phaser.GameObjects.Image[] = [];
  private markers: { id: string; img: Phaser.GameObjects.Image; x: number; y: number }[] = [];
  private cars: Car[] = [];
  private tip: Phaser.GameObjects.Text | null = null;
  private me: Phaser.GameObjects.Container | null = null;
  private ownKey = '';
  private meKey = '';
  private zoomExtra = 0;
  private drag: { x: number; y: number; sx: number; sy: number; moved: boolean } | null = null;
  private lastTap = 0;
  private warFx: Phaser.Time.TimerEvent | null = null;
  private off: (() => void) | null = null;

  constructor() {
    super('city');
  }

  create(): void {
    this.cameras.main.setBackgroundColor(WATER);
    if (this.textures.exists('city_map')) this.add.image(0, 0, 'city_map').setOrigin(0).setDepth(0);
    this.tint = this.add.graphics().setDepth(5);
    this.sel = this.add.graphics().setDepth(40);
    this.threats = this.add.graphics().setDepth(35);
    for (const p of data.city.places) {
      const key = `place_${p.id}`;
      if (!this.textures.exists(key)) continue;
      const img = this.add.image(p.pos[0], p.pos[1], key).setDepth(30);
      this.markers.push({ id: p.id, img, x: p.pos[0], y: p.pos[1] });
    }
    this.spawnTraffic();
    this.setupInput();
    this.scale.on('resize', this.fitCamera, this);
    this.events.on(Phaser.Scenes.Events.WAKE, () => {
      this.fitCamera();
      this.redraw(true);
    });
    this.off = onSimEvent((e) => this.onEvent(e));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.off?.());
    this.fitCamera();
    this.redraw(true);
  }

  private baseZoom(): number {
    return Math.max(1, Math.floor(Math.min(this.scale.width / W, this.scale.height / H)));
  }

  private fitCamera(): void {
    const cam = this.cameras.main;
    cam.setSize(this.scale.width, this.scale.height);
    cam.setZoom(this.baseZoom() + this.zoomExtra);
    if (!this.zoomExtra) cam.centerOn(W / 2, H / 2);
    this.clampCamera();
  }

  private clampCamera(): void {
    const cam = this.cameras.main;
    const k = cam.zoom;
    const viewW = cam.width / k;
    const viewH = cam.height / k;
    // When zoomed in, keep the map covering the view; when it fits, keep it centred.
    if (viewW >= W) cam.scrollX = (W - cam.width) / 2;
    else
      cam.scrollX = Phaser.Math.Clamp(
        cam.scrollX,
        (W - cam.width) / 2 - (W - viewW) / 2,
        (W - cam.width) / 2 + (W - viewW) / 2,
      );
    if (viewH >= H) cam.scrollY = (H - cam.height) / 2;
    else
      cam.scrollY = Phaser.Math.Clamp(
        cam.scrollY,
        (H - cam.height) / 2 - (H - viewH) / 2,
        (H - cam.height) / 2 + (H - viewH) / 2,
      );
  }

  private setupInput(): void {
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.drag = {
        x: p.x,
        y: p.y,
        sx: this.cameras.main.scrollX,
        sy: this.cameras.main.scrollY,
        moved: false,
      };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.drag && p.isDown) {
        const dx = p.x - this.drag.x;
        const dy = p.y - this.drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 8 * (window.devicePixelRatio || 1)) this.drag.moved = true;
        if (this.drag.moved && this.zoomExtra > 0) {
          const k = this.cameras.main.zoom;
          this.cameras.main.scrollX = this.drag.sx - dx / k;
          this.cameras.main.scrollY = this.drag.sy - dy / k;
          this.clampCamera();
        }
        return;
      }
      this.hover(p.worldX, p.worldY);
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const d = this.drag;
      this.drag = null;
      if (!d || d.moved || !hasGame()) return;
      const now = this.time.now;
      if (now - this.lastTap < 300) {
        // Double tap: next integer zoom, centred on the tap (SPEC §15.2).
        this.zoomExtra = (this.zoomExtra + 1) % 3;
        this.cameras.main.setZoom(this.baseZoom() + this.zoomExtra);
        this.cameras.main.centerOn(p.worldX, p.worldY);
        this.clampCamera();
        this.lastTap = 0;
        return;
      }
      this.lastTap = now;
      this.pick(p.worldX, p.worldY);
    });
  }

  private hitRadius(): number {
    // A 44 × 44 CSS px target, converted to map pixels at the current zoom.
    const dpr = window.devicePixelRatio || 1;
    return Math.max(8, (22 * dpr) / this.cameras.main.zoom);
  }

  private markerAt(x: number, y: number): string | null {
    const r = this.hitRadius();
    let best: string | null = null;
    let bestD = Infinity;
    for (const m of this.markers) {
      const d = Math.max(Math.abs(m.x - x), Math.abs(m.y - y));
      if (d <= r && d < bestD) {
        best = m.id;
        bestD = d;
      }
    }
    return best;
  }

  private pick(x: number, y: number): void {
    const place = this.markerAt(x, y);
    if (place) {
      citySel.value = { kind: 'place', id: place };
      return;
    }
    const bx = Math.floor(x / CW);
    const by = Math.floor(y / CH);
    const block = data.city.blocks.find((b) => b.x === bx && b.y === by);
    citySel.value = block ? { kind: 'block', id: block.id } : null;
  }

  private hover(x: number, y: number): void {
    const id = this.markerAt(x, y);
    const p = id ? data.place.get(id) : undefined;
    if (!p) {
      this.tip?.setVisible(false);
      return;
    }
    if (!this.tip) {
      this.tip = this.add
        .text(0, 0, '', {
          fontFamily: '"VT323"',
          fontSize: '10px',
          color: '#efe3c2',
          backgroundColor: '#0b0b0b',
          padding: { x: 2, y: 1 },
        })
        .setDepth(100)
        .setOrigin(0.5, 1);
    }
    this.tip
      .setText(L(p.name))
      .setPosition(Math.round(p.pos[0]), Math.round(p.pos[1] - 9))
      .setVisible(true);
  }

  private spawnTraffic(): void {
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
    const img = this.add.sprite(x, y, 'map_sprites', `${name}#0`).setDepth(20);
    if (sp) img.setOrigin(sp.anchor[0] / sp.frames[0][2], sp.anchor[1] / sp.frames[0][3]);
    const anim = sp && sp.frames.length > 1 && this.anims.exists(name) ? name : null;
    if (anim && !(police ? alarmsQuiet() : motionReduced())) img.play(anim);
    return { img, axis, dir, speed: (police ? 22 : 10) + rnd.frac() * 12, police, anim };
  }

  update(_t: number, dtMs: number): void {
    if (!hasGame()) return;
    const dt = Math.min(0.1, dtMs / 1000);
    const reduce = motionReduced();
    const quiet = alarmsQuiet();
    for (const c of this.cars) if (c.anim) this.loopAnim(c, c.police ? quiet : reduce);
    if (!reduce) {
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
    this.redraw(false);
    this.threats.setAlpha(threatAlpha(this.time.now));
  }

  /** A car's loop plays only while allowed; stopped, it rests on its first frame (light bar off). */
  private loopAnim(c: Car, still: boolean): void {
    const a = c.img.anims;
    if (still && a.isPlaying) {
      a.stop();
      c.img.setFrame(`${c.anim}#0`);
    } else if (!still && !a.isPlaying && c.anim) c.img.play(c.anim);
  }

  /** Ownership colors, the selection, police patrols, your marker: redrawn when they change. */
  private redraw(force: boolean): void {
    const s = S();
    const threatened = [...threatenedBlocks(s, data).keys()];
    const ok = JSON.stringify([
      Object.values(s.blocks).map((b) => b.owner),
      threatened,
      s.war?.blockId ?? '',
      citySel.value,
      s.suspicion.cops >= 50,
      s.flags.city_unlocked,
    ]);
    if (force || ok !== this.ownKey) {
      this.ownKey = ok;
      this.tint.clear();
      this.emblemArt.forEach((o) => o.destroy());
      this.emblemArt = [];
      for (const b of data.city.blocks) {
        const st = s.blocks[b.id];
        const col = st ? ownerColor(st.owner) : null;
        if (col === null) continue;
        const x = b.x * CW + 3;
        const y = b.y * CH + 3;
        this.tint.fillStyle(col, st.owner === 'player' ? 0.28 : 0.34).fillRect(x, y, CW - 7, CH - 7);
        this.tint.lineStyle(1, col, 0.95).strokeRect(x + 0.5, y + 0.5, CW - 8, CH - 8);
        // Each family marks its turf with its emblem (0.4.0); the legend under the map names them.
        if (st.owner !== 'player') {
          const art = paintEmblem(this, this.tint, st.owner, cellOf(b));
          if (art) this.emblemArt.push(art);
        }
      }
      this.threats.clear();
      for (const id of threatened) {
        const b = data.block.get(id);
        if (b) paintThreat(this.threats, cellOf(b));
      }
      this.sel.clear();
      const sel = citySel.value;
      const selBlock = sel ? (sel.kind === 'block' ? sel.id : data.place.get(sel.id)?.block) : null;
      const sb = selBlock ? data.block.get(selBlock) : undefined;
      if (sb) this.sel.lineStyle(2, 0xefe3c2, 1).strokeRect(sb.x * CW + 2, sb.y * CH + 2, CW - 5, CH - 5);
      const war = s.war ? data.block.get(s.war.blockId) : undefined;
      if (war) this.sel.lineStyle(2, 0xc9583c, 1).strokeRect(war.x * CW + 1, war.y * CH + 1, CW - 3, CH - 3);
      for (const m of this.markers) {
        const p = data.place.get(m.id);
        const locked = !!p?.unlock && !evalCondition(s, data, p.unlock, { roll: false });
        m.img.setAlpha(locked ? 0.45 : 1);
      }
      this.syncPolice(s.suspicion.cops >= 50);
      this.syncWar(!!war);
    }
    const a = s.player.appearance;
    const home = Object.entries(s.blocks).find(([, b]) => b.owner === 'player')?.[0];
    const at = s.places.current ? data.place.get(s.places.current)?.block : home;
    const mk = `${JSON.stringify(a)}|${at}`;
    if (force || mk !== this.meKey) {
      this.meKey = mk;
      void this.placeMe(a, at);
    }
  }

  private syncPolice(on: boolean): void {
    const have = this.cars.filter((c) => c.police);
    if (on && !have.length) {
      const rnd = new Phaser.Math.RandomDataGenerator([String(this.time.now)]);
      for (let i = 0; i < 3; i++) this.cars.push(this.makeCar(rnd, true));
    } else if (!on && have.length) {
      for (const c of have) c.img.destroy();
      this.cars = this.cars.filter((c) => !c.police);
    }
  }

  private syncWar(on: boolean): void {
    if (on && this.warFx && alarmsQuiet()) {
      this.warFx.remove();
      this.warFx = null;
    } else if (on && !this.warFx && !alarmsQuiet()) {
      this.warFx = this.time.addEvent({
        delay: FLASH.warShotMs, // under 3 flashes a second: see flashrate.ts
        loop: true,
        callback: () => {
          const w = S().war;
          const b = w ? data.block.get(w.blockId) : undefined;
          if (!b) return;
          const x = b.x * CW + 8 + Math.random() * (CW - 16);
          const y = b.y * CH + 8 + Math.random() * (CH - 16);
          const fx = this.add.sprite(x, y, 'map_sprites', 'fx_muzzle_flash#0').setDepth(50);
          if (this.anims.exists('fx_muzzle_flash')) {
            fx.play('fx_muzzle_flash');
            fx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => fx.destroy());
          } else this.time.delayedCall(160, () => fx.destroy());
          if (Math.random() < 0.08 && this.anims.exists('fx_smoke')) {
            const sm = this.add
              .sprite(x, y - 6, 'map_sprites', 'fx_smoke#0')
              .setDepth(49)
              .setAlpha(0.8);
            sm.play('fx_smoke');
            this.tweens.add({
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

  private async placeMe(
    a: Parameters<typeof composePortrait>[0],
    blockId: string | undefined,
  ): Promise<void> {
    const b = blockId ? data.block.get(blockId) : undefined;
    if (!b) {
      this.me?.destroy();
      this.me = null;
      return;
    }
    const face = await composePortrait(a);
    if (!this.sys || !this.scene || !this.sys.isActive()) return;
    // The head, scaled to 10 × 10 under the gold ring.
    const c = document.createElement('canvas');
    c.width = 10;
    c.height = 10;
    const g = c.getContext('2d')!;
    g.imageSmoothingEnabled = true;
    g.drawImage(face, 16, 6, 32, 32, 0, 0, 10, 10);
    const key = 'player_head';
    if (this.textures.exists(key)) this.textures.remove(key);
    this.textures.addCanvas(key, c);
    this.me?.destroy();
    const x = b.x * CW + CW / 2;
    const y = b.y * CH + CH / 2;
    const head = this.add.image(0, 0, key);
    const parts: Phaser.GameObjects.GameObject[] = [head];
    if (this.textures.exists('map_sprites'))
      parts.push(this.add.image(0, 0, 'map_sprites', 'marker_player_ring#0'));
    this.me = this.add.container(Math.round(x), Math.round(y), parts).setDepth(60);
  }

  private onEvent(e: SimEvent): void {
    if (!this.scene.isActive()) return;
    if (e.type === 'warResolved' && e.result.won) {
      const b = data.block.get(e.result.blockId);
      if (!b) return;
      // You took it: your gold washes over; you held it: a pale flash of relief.
      changeHands(this, cellOf(b), e.result.playerAttacked ? 0xd4a64a : 0xefe3c2);
    } else if (e.type === 'rivalMove') {
      const b = data.block.get(e.blockId);
      if (!b) return;
      const color = emblemColor(e.faction);
      ping(this, cellOf(b), color);
      if (e.kind === 'expand' || e.kind === 'took') changeHands(this, cellOf(b), color);
    }
  }
}
