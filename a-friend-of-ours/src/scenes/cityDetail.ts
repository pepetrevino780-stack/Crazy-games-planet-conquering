// What the City map shows at each zoom (0.4.0, data.city.view.detail): district lines from fit; block borders,
// street and district names from ×2; place names and defender counts from ×3. Labels keep one on-screen size at
// every zoom (as on a road map) and are drawn 1:1 in device pixels, so they stay crisp. All static: the
// per-frame cost is a key compare.
import * as Phaser from 'phaser';
import { data } from '../store';
import { L, lang } from '../i18n';
import type { GameState } from '../sim/state';
import { detailAt, type DetailLayer } from './cityZoom';

const [CW, CH] = data.city.map.cell;
const PX = data.city.view.labelCssPx;
const INK = '#0b0b0b';
const LABEL_DEPTH = 70;

interface Label {
  text: Phaser.GameObjects.Text;
  layer: DetailLayer;
  /** For place names: the block the label must stay inside. */
  within?: { x0: number; x1: number; x: number };
}

function ownerHex(owner: string): string {
  if (owner === 'player') return '#d4a64a';
  return data.faction.get(owner as 'ferro')?.color ?? '#b8ad94';
}

export class CityDetail {
  private lines: Phaser.GameObjects.Graphics;
  private borders: Phaser.GameObjects.Graphics;
  private labels: Label[] = [];
  private defenders = new Map<string, Phaser.GameObjects.Text>();
  private show: Record<DetailLayer, boolean> = detailAt(1, data.city.view);
  private zoom = 1;
  private dpr = 1;
  private langKey = '';
  private defKey = '';

  constructor(private scene: Phaser.Scene) {
    this.lines = scene.add.graphics().setDepth(4);
    this.borders = scene.add.graphics().setDepth(4);
    this.drawLines();
  }

  /** District lines run down the middle of the street between two districts; block borders sit just inside. */
  private drawLines(): void {
    const at = new Map(data.city.blocks.map((b) => [`${b.x},${b.y}`, b]));
    this.lines.lineStyle(1, 0xefe3c2, 0.45);
    for (const b of data.city.blocks) {
      const right = at.get(`${b.x + 1},${b.y}`);
      const down = at.get(`${b.x},${b.y + 1}`);
      if (right && right.district !== b.district)
        this.lines.lineBetween((b.x + 1) * CW - 0.5, b.y * CH, (b.x + 1) * CW - 0.5, (b.y + 1) * CH);
      if (down && down.district !== b.district)
        this.lines.lineBetween(b.x * CW, (b.y + 1) * CH - 0.5, (b.x + 1) * CW, (b.y + 1) * CH - 0.5);
    }
    this.borders.lineStyle(1, 0xefe3c2, 0.22);
    for (const b of data.city.blocks) this.borders.strokeRect(b.x * CW + 1.5, b.y * CH + 1.5, CW - 4, CH - 4);
  }

  private label(
    x: number,
    y: number,
    s: string,
    css: number,
    style: Phaser.Types.GameObjects.Text.TextStyle,
    layer: DetailLayer,
  ): Label {
    const d = this.dpr;
    const text = this.scene.add
      .text(x, y, s, {
        fontFamily: '"VT323"',
        fontSize: `${Math.round(css * d)}px`,
        stroke: INK,
        strokeThickness: Math.max(2, Math.round(3 * d)),
        ...style,
      })
      .setDepth(LABEL_DEPTH);
    const l: Label = { text, layer };
    this.labels.push(l);
    return l;
  }

  /** (Re)builds the names in the current language and device pixel ratio. */
  private build(): void {
    this.labels.forEach((l) => l.text.destroy());
    this.labels = [];
    this.defenders.clear();
    this.defKey = '';
    this.dpr = window.devicePixelRatio || 1;
    for (const d of data.city.districts) {
      const bs = data.city.blocks.filter((b) => b.district === d.id);
      if (!bs.length) continue;
      const x = ((Math.min(...bs.map((b) => b.x)) + Math.max(...bs.map((b) => b.x)) + 1) * CW) / 2;
      // In the middle of the district's top row of blocks, clear of the street names along the block edges.
      const y = Math.min(...bs.map((b) => b.y)) * CH + CH / 2;
      this.label(
        x,
        y,
        L(d.name).toUpperCase(),
        PX.district,
        { color: '#d4a64a' },
        'districtNames',
      ).text.setOrigin(0.5);
    }
    for (const b of data.city.blocks)
      this.label(
        b.x * CW + CW / 2,
        (b.y + 1) * CH - 1,
        b.name,
        PX.street,
        { color: '#cfc6b0' },
        'streetNames',
      ).text.setOrigin(0.5);
    for (const p of data.city.places) {
      const b = data.block.get(p.block);
      const l = this.label(p.pos[0], p.pos[1] + 9, L(p.name), PX.place, { color: '#efe3c2' }, 'placeNames');
      l.text.setOrigin(0.5, 0);
      if (b) l.within = { x0: b.x * CW, x1: (b.x + 1) * CW, x: p.pos[0] };
    }
    for (const b of data.city.blocks) {
      const t = this.label(
        (b.x + 1) * CW - 4,
        (b.y + 1) * CH - 4,
        '',
        PX.defenders,
        { color: INK },
        'defenders',
      ).text;
      t.setStroke(INK, 0).setPadding(Math.round(3 * this.dpr), 0);
      this.defenders.set(b.id, t.setOrigin(1, 1));
    }
    this.apply();
  }

  /** Shows the layers of this level; labels counter-scale so they keep their on-screen size. */
  setLevel(level: number, zoom: number): void {
    this.show = detailAt(level, data.city.view);
    this.zoom = zoom;
    this.apply();
  }

  private apply(): void {
    this.lines.setVisible(this.show.districts);
    this.borders.setVisible(this.show.borders);
    const k = 1 / this.zoom;
    for (const l of this.labels) {
      const on = this.show[l.layer];
      l.text.setVisible(on);
      if (!on) continue;
      l.text.setScale(k);
      if (l.within) {
        // Keep a place name inside its own block, so it never spills over the neighbour's marker.
        const half = l.text.displayWidth / 2;
        const lo = l.within.x0 + half + 1;
        const hi = l.within.x1 - half - 1;
        l.text.x = lo > hi ? (l.within.x0 + l.within.x1) / 2 : Phaser.Math.Clamp(l.within.x, lo, hi);
      }
    }
  }

  /** Per frame: only a key compare unless the language, the pixel ratio or a defender count changed. */
  sync(s: GameState): void {
    const lk = `${lang.value}|${window.devicePixelRatio || 1}`;
    if (this.langKey !== lk) {
      this.langKey = lk;
      this.build();
    }
    if (!this.show.defenders) return;
    const key = data.city.blocks
      .map((b) => `${s.blocks[b.id]?.owner}:${s.blocks[b.id]?.defenders ?? 0}`)
      .join();
    if (key === this.defKey) return;
    this.defKey = key;
    // A small plaque in the owner's color with the number of men holding the block.
    for (const b of data.city.blocks) {
      const st = s.blocks[b.id];
      const t = this.defenders.get(b.id);
      if (!t) continue;
      const n = st?.defenders ?? 0;
      t.setText(n > 0 ? String(n) : '');
      t.setBackgroundColor(n > 0 && st ? ownerHex(st.owner) : '');
    }
  }
}
