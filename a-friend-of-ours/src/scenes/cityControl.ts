// The City map's camera (0.4.0): integer zoom levels (fit, ×2, ×3, ×4 of the fit scale) by wheel, pinch,
// double-tap or the +/− buttons; drag to pan with the edges clamped. The view lives in ui/cityview.ts, so the
// buttons, the minimap, a rotation or a later session all land on the same spot.
import * as Phaser from 'phaser';
import { entry } from '../assets';
import { data, hasGame } from '../store';
import { cityView, cityViewport, loadCityView, setCityView } from '../ui/cityview';
import {
  artRatio,
  clampCenter,
  clampLevel,
  fitZoom,
  viewRect,
  zoomAround,
  zoomAt,
  type MapGeom,
} from './cityZoom';

interface Drag {
  x: number;
  y: number;
  cx: number;
  cy: number;
  moved: boolean;
}

export class CityCamera {
  readonly geom: MapGeom;
  /** Called after every change of zoom, with the device px per map px and the level (1 = fit). */
  onZoom: (zoom: number, level: number) => void = () => {};
  private fit = 1;
  private center = { cx: 0, cy: 0 };
  private drag: Drag | null = null;
  private pinch: { d: number } | null = null;
  private lastTap = { t: 0, x: 0, y: 0 };
  private tapTimer: Phaser.Time.TimerEvent | null = null;
  private wheelAt = 0;
  private unsub: () => void;

  constructor(
    private scene: Phaser.Scene,
    private pick: (wx: number, wy: number) => void,
    private hover: (wx: number, wy: number) => void,
  ) {
    const [w, h] = data.city.map.native;
    this.geom = { w, h, r: artRatio(data.city.map.native, entry(data.city.map.art)) };
    scene.input.addPointer(1);
    loadCityView();
    this.unsub = cityView.subscribe(() => this.apply());
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.unsub());
    this.listen();
  }

  get level(): number {
    return clampLevel(cityView.value.level, data.city.view.levels);
  }

  /** Puts the camera where the view says, at the current canvas size (also after a resize or rotation). */
  apply(): void {
    const cam = this.scene.cameras.main;
    const { width, height } = this.scene.scale;
    cam.setSize(width, height);
    this.fit = fitZoom(width, height, this.geom);
    const v = cityView.value;
    const level = this.level;
    const z = zoomAt(level, data.city.view.levels, this.fit);
    this.center = clampCenter(v.cx, v.cy, z, width, height, this.geom);
    cam.setZoom(z);
    cam.centerOn(this.center.cx, this.center.cy);
    cityViewport.value = {
      ...viewRect(this.center.cx, this.center.cy, z, width, height, this.geom),
      zoom: z,
    };
    this.onZoom(z, level);
  }

  /** A new level; 'around' keeps the map point under (px, py) still, 'center' brings it to the middle. */
  zoomTo(level: number, px: number, py: number, mode: 'around' | 'center'): void {
    const cam = this.scene.cameras.main;
    const l1 = clampLevel(level, data.city.view.levels);
    if (l1 === 1) {
      setCityView({ level: 1, cx: NaN, cy: NaN });
      return;
    }
    const z1 = zoomAt(l1, data.city.view.levels, this.fit);
    const w = cam.getWorldPoint(px, py);
    const c =
      mode === 'center'
        ? { cx: w.x, cy: w.y }
        : zoomAround(this.center.cx, this.center.cy, cam.zoom, z1, px, py, cam.width, cam.height);
    setCityView({ level: l1, ...clampCenter(c.cx, c.cy, z1, cam.width, cam.height, this.geom) });
  }

  private listen(): void {
    const input = this.scene.input;
    const { view } = data.city;
    input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (input.pointer1.isDown && input.pointer2?.isDown) {
        this.pinch = { d: this.pinchDistance() };
        this.drag = null;
        return;
      }
      this.drag = { x: p.x, y: p.y, cx: this.center.cx, cy: this.center.cy, moved: false };
    });
    input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.pinch) {
        if (!(input.pointer1.isDown && input.pointer2?.isDown)) return;
        const d = this.pinchDistance();
        const ratio = d / Math.max(1, this.pinch.d);
        const step = ratio >= view.pinchStep ? 1 : ratio <= 1 / view.pinchStep ? -1 : 0;
        if (step) {
          const mid = this.pinchMid();
          this.zoomTo(this.level + step, mid.x, mid.y, 'around');
          this.pinch.d = d;
        }
        return;
      }
      const d = this.drag;
      if (d && p.isDown) {
        const dx = p.x - d.x;
        const dy = p.y - d.y;
        if (Math.abs(dx) + Math.abs(dy) > 8 * (window.devicePixelRatio || 1)) d.moved = true;
        if (d.moved && this.level > 1) {
          const z = this.scene.cameras.main.zoom;
          const cam = this.scene.cameras.main;
          const c = clampCenter(d.cx - dx / z, d.cy - dy / z, z, cam.width, cam.height, this.geom);
          setCityView({ level: this.level, ...c });
        }
        return;
      }
      this.hover(p.worldX, p.worldY);
    });
    input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.pinch) {
        // A pinch never counts as a tap; it ends when the last finger lifts.
        if (!input.pointer1.isDown && !input.pointer2?.isDown) this.pinch = null;
        this.drag = null;
        return;
      }
      const d = this.drag;
      this.drag = null;
      if (!d || d.moved || !hasGame()) return;
      this.tap(p);
    });
    input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      const now = this.scene.time.now;
      if (!dy || now - this.wheelAt < view.wheelStepMs) return;
      this.wheelAt = now;
      this.zoomTo(this.level + (dy < 0 ? 1 : -1), p.x, p.y, 'around');
    });
  }

  /** One tap picks (after the double-tap window, so a double-tap never opens a panel); two zoom on the spot. */
  private tap(p: Phaser.Input.Pointer): void {
    const now = this.scene.time.now;
    const near =
      Math.abs(p.x - this.lastTap.x) + Math.abs(p.y - this.lastTap.y) < 40 * (window.devicePixelRatio || 1);
    if (now - this.lastTap.t < data.city.view.doubleTapMs && near) {
      this.tapTimer?.remove();
      this.tapTimer = null;
      this.lastTap.t = 0;
      const max = data.city.view.levels.length;
      this.zoomTo(this.level >= max ? 1 : this.level + 1, p.x, p.y, 'center');
      return;
    }
    this.lastTap = { t: now, x: p.x, y: p.y };
    const wx = p.worldX;
    const wy = p.worldY;
    this.tapTimer?.remove();
    this.tapTimer = this.scene.time.delayedCall(data.city.view.doubleTapMs, () => {
      this.tapTimer = null;
      this.pick(wx, wy);
    });
  }

  private pinchDistance(): number {
    const { pointer1: a, pointer2: b } = this.scene.input;
    return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  private pinchMid(): { x: number; y: number } {
    const { pointer1: a, pointer2: b } = this.scene.input;
    return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : { x: a.x, y: a.y };
  }
}
