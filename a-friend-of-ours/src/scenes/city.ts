// The City map (SPEC §11): ownership colors, place markers (44 px hit areas), your marker, family marks, and
// (0.4.0) zoom, detail by zoom and street life. Traffic and war effects live in cityTraffic.ts. Tap a marker for
// its place, a block for its panel.
import * as Phaser from 'phaser';
import { evalCondition } from '../sim/storylets/conditions';
import type { SimEvent } from '../sim/context';
import { data, hasGame, onSimEvent, S } from '../store';
import { citySel } from '../ui/uistate';
import { composePortrait } from '../ui/gfx';
import { L } from '../i18n';
import { threatenedBlocks } from '../sim/families';
import { emblemColor } from '../ui/emblems';
import { changeHands, paintEmblem, paintThreat, ping, threatAlpha, type Cell } from './cityMarks';
import { CityCamera } from './cityControl';
import { CityDetail } from './cityDetail';
import { CityLife } from './cityLife';
import { detailAt } from './cityZoom';
import { CityTraffic } from './cityTraffic';

const [CW, CH] = data.city.map.cell;
const WATER = 0x1b2238;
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
  private traffic!: CityTraffic;
  private tip: Phaser.GameObjects.Text | null = null;
  private me: Phaser.GameObjects.Container | null = null;
  private ownKey = '';
  private meKey = '';
  private cam!: CityCamera;
  private detail!: CityDetail;
  private life!: CityLife;
  private level = 1;
  /** Threatened blocks change slowly: recomputed a few times a second, not every frame. */
  private threatCache: { at: number; ids: string[] } = { at: -1e9, ids: [] };
  /** Rolling average of update() in ms (dev probes and the e2e budget check read it). */
  frameMs = 0;
  private off: (() => void) | null = null;

  constructor() {
    super('city');
  }

  create(): void {
    this.cameras.main.setBackgroundColor(WATER);
    this.cam = new CityCamera(
      this,
      (x, y) => this.pick(x, y),
      (x, y) => this.hover(x, y),
    );
    // The map art at the size the manifest gives, drawn in native map pixels (a 2× map draws at ½ scale).
    if (this.textures.exists('city_map'))
      this.add
        .image(0, 0, 'city_map')
        .setOrigin(0)
        .setScale(1 / this.cam.geom.r)
        .setDepth(0);
    this.tint = this.add.graphics().setDepth(5);
    this.sel = this.add.graphics().setDepth(40);
    this.threats = this.add.graphics().setDepth(35);
    for (const p of data.city.places) {
      const key = `place_${p.id}`;
      if (!this.textures.exists(key)) continue;
      const img = this.add.image(p.pos[0], p.pos[1], key).setDepth(30);
      this.markers.push({ id: p.id, img, x: p.pos[0], y: p.pos[1] });
    }
    this.detail = new CityDetail(this);
    this.life = new CityLife(this, this.cam.geom);
    this.cam.onZoom = (zoom, level) => {
      this.level = level;
      this.detail.setLevel(level, zoom);
    };
    this.traffic = new CityTraffic(this);
    this.scale.on('resize', () => this.cam.apply());
    this.events.on(Phaser.Scenes.Events.WAKE, () => {
      this.cam.apply();
      this.redraw(true);
    });
    this.off = onSimEvent((e) => this.onEvent(e));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.off?.());
    this.cam.apply();
    this.redraw(true);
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

  update(_t: number, dtMs: number): void {
    if (!hasGame()) return;
    const t0 = performance.now();
    this.traffic.update(dtMs);
    this.redraw(false);
    this.threats.setAlpha(threatAlpha(this.time.now));
    const s = S();
    this.detail.sync(s);
    this.life.update(Math.min(100, dtMs), detailAt(this.level, data.city.view).life, s);
    this.frameMs = this.frameMs * 0.95 + (performance.now() - t0) * 0.05;
  }

  /** Ownership colors, the selection, police patrols, your marker: redrawn when they change. */
  private redraw(force: boolean): void {
    const s = S();
    if (force || this.time.now - this.threatCache.at > 250)
      this.threatCache = { at: this.time.now, ids: [...threatenedBlocks(s, data).keys()] };
    const threatened = this.threatCache.ids;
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
      this.traffic.syncPolice(s.suspicion.cops >= 50);
      this.traffic.syncWar(!!war);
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
