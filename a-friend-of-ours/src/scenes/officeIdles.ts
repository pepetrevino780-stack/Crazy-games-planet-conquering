// The pets' and bodyguard's idle loops (0.4.0 §10): quiet, lifelike, never a cartoon bounce. Each owned sprite
// gets a rig of cropped copies of itself (the chest, a head, a tail) nudged 1-2 px on staggered timers, eye rects
// covered with the sprite's own color to blink, and for the aquarium, fish and bubbles. When a visitor walks in
// the animals glance at the door, and on a threatening visit the bodyguard steps forward. If the art pipeline
// ships idle frames (office_<key>_idle_<n>, as images or atlas frames) they play at data fps instead, with no code
// change. Reduced motion builds no rigs at all: every sprite stays as drawn.
import * as Phaser from 'phaser';
import type { IdleKey, IdleSprite, Rect } from '../content/types';
import { data } from '../store';
import { breathLift, Seq, type Off } from './idleSeq';

type Img = Phaser.GameObjects.Image;
type Box = Phaser.GameObjects.Rectangle;

const between = (a: number, b: number) => a + Math.random() * (b - a);
const rectKey = (r: Rect) => r.join(',');
const contains = (o: Rect, i: Rect) =>
  i[0] >= o[0] && i[1] >= o[1] && i[0] + i[2] <= o[0] + o[2] && i[1] + i[3] <= o[1] + o[3];

interface Act {
  rect?: Rect;
  every: [number, number];
  keys: IdleKey[];
  nextAt: number;
  seq: Seq | null;
}

/** Frames the art pipeline may ship for a sprite: stand-alone images first, then frames inside any atlas. */
export function idleFrames(scene: Phaser.Scene, key: string): { key: string; frame?: string }[] {
  const out: { key: string; frame?: string }[] = [];
  const atlases = scene.textures.getTextureKeys();
  for (let n = 0; n < 32; n++) {
    const name = `${key}_idle_${n}`;
    if (scene.textures.exists(name)) out.push({ key: name });
    else {
      const owner = atlases.find((k) => scene.textures.get(k).has(name));
      if (!owner) break;
      out.push({ key: owner, frame: name });
    }
  }
  return out;
}

class Rig {
  private body: Img | null = null;
  private top: Img | null = null;
  private parts: { rect: Rect; img: Img }[] = [];
  private acts: Act[];
  private blinks: { rect: Rect; box: Box }[] = [];
  private blinkAt = 0;
  private blinkUntil = 0;
  private lookFrom = 0;
  private lookUntil = 0;
  private step: Seq | null = null;
  private breathPhase = Math.random();
  private fish: { box: Box; x: number; y: number; vx: number }[] = [];
  private bubbles: { box: Box; y: number }[] = [];
  private bubbleAt = 0;
  private anim: Phaser.GameObjects.Sprite | null = null;
  private made: Phaser.GameObjects.GameObject[] = [];

  constructor(
    private scene: Phaser.Scene,
    private base: Img,
    private sp: IdleSprite,
    now: number,
  ) {
    const key = base.texture.key;
    const d = base.depth;
    const w = base.width;
    const h = base.height;
    // The layout's image stays put and hidden; the rig moves its own copies, and puts the image back on destroy.
    base.setVisible(false);
    this.acts = (sp.acts ?? []).map((a) => ({ ...a, nextAt: now + between(0, a.every[1]), seq: null }));
    const frames = idleFrames(scene, key);
    if (frames.length >= 2) {
      const anim = `${key}_idle`;
      if (!scene.anims.exists(anim))
        scene.anims.create({ key: anim, frames, frameRate: data.office.idles.fps, repeat: -1 });
      this.anim = scene.add.sprite(base.x, base.y, frames[0].key, frames[0].frame).setOrigin(0).setDepth(d);
      this.anim.play({ key: anim, startFrame: Math.floor(Math.random() * frames.length) });
      this.made.push(this.anim);
      this.acts = this.acts.filter((a) => !a.rect); // the frames carry the small moves; whole-body moves stay
      return;
    }
    const copy = (r: Rect, depth: number) => {
      const img = scene.add
        .image(base.x, base.y, key)
        .setOrigin(0)
        .setDepth(depth)
        .setCrop(...r);
      this.made.push(img);
      return img;
    };
    const split = sp.breathe?.split ?? 0;
    // Breathing lifts the top 1 px; the body keeps the seam row, so no gap opens under the chest.
    this.body = copy(split ? [0, split - 1, w, h - split + 1] : [0, 0, w, h], d);
    if (split) this.top = copy([0, 0, w, split], d + 0.01);
    const rects = new Map<string, Rect>();
    for (const r of [...this.acts.flatMap((a) => (a.rect ? [a.rect] : [])), ...(sp.look?.rects ?? [])])
      rects.set(rectKey(r), r);
    // Bigger parts underneath, so an ear twitches on top of the head that turns.
    [...rects.values()]
      .sort((a, b) => b[2] * b[3] - a[2] * a[3])
      .forEach((r, i) => this.parts.push({ rect: r, img: copy(r, d + 0.02 + i * 0.01) }));
    if (sp.blink) {
      const c = scene.textures.getPixel(sp.blink.sample[0], sp.blink.sample[1], key);
      for (const r of sp.blink.rects) {
        const box = scene.add
          .rectangle(0, 0, r[2], r[3], c?.color ?? 0)
          .setOrigin(0)
          .setDepth(d + 0.3);
        this.blinks.push({ rect: r, box: box.setVisible(false) });
        this.made.push(box);
      }
      this.blinkAt = now + between(...sp.blink.every);
    }
    const f = sp.fish;
    if (f) {
      const [tx, ty, tw, th] = f.tank;
      for (const col of f.colors) {
        const box = scene.add.rectangle(0, 0, 3, 2, Phaser.Display.Color.HexStringToColor(col).color);
        box.setOrigin(0).setDepth(d + 0.1);
        const vx = f.speed * between(0.6, 1.2) * (Math.random() < 0.5 ? -1 : 1);
        this.fish.push({ box, x: tx + between(0, tw - 3), y: ty + Math.floor(between(2, th - 4)), vx });
        this.made.push(box);
      }
    }
  }

  /** A visitor walked in: glance at the door; on a threat the bodyguard steps forward. */
  visitor(now: number, threat: boolean): void {
    if (this.sp.look) {
      this.lookFrom = now + between(0, 350); // not all at once
      this.lookUntil = this.lookFrom + data.office.idles.lookMs;
      for (const a of this.acts) a.seq = null;
    }
    if (threat && this.sp.step) this.step = new Seq(this.sp.step.keys, now);
  }

  update(now: number, dtMs: number): void {
    const off = new Map<string, Off>();
    let whole: Off = [0, 0];
    const busy = this.acts.some((a) => a.seq);
    for (const a of this.acts) {
      if (!a.seq && now >= a.nextAt && now >= this.lookUntil) {
        // One move at a time per animal: a second waits its turn rather than stacking offsets.
        if (busy) a.nextAt = now + 1000;
        else a.seq = new Seq(a.keys, now);
      }
      const o = a.seq?.at(now) ?? null;
      if (a.seq && !o) {
        a.seq = null;
        a.nextAt = now + between(...a.every);
      }
      if (!o) continue;
      if (a.rect) off.set(rectKey(a.rect), o);
      else whole = o;
    }
    const look = this.sp.look;
    if (look && now >= this.lookFrom && now < this.lookUntil)
      for (const r of look.rects) off.set(rectKey(r), [look.dx, 0]);
    const s = this.step?.at(now) ?? null;
    if (!s) this.step = null;
    else whole = s;
    const bx = this.base.x + whole[0];
    const by = this.base.y + whole[1];
    if (this.anim) {
      this.anim.setPosition(bx, by);
      return;
    }
    const b = this.sp.breathe;
    const lift = b ? breathLift(now, b.periodMs, this.breathPhase) : 0;
    const at = (r: Rect): Off => {
      let x = 0;
      let y = b && r[1] + r[3] <= b.split ? lift : 0;
      for (const p of this.parts) {
        const o = off.get(rectKey(p.rect));
        if (o && contains(p.rect, r)) {
          x += o[0];
          y += o[1];
        }
      }
      return [x, y];
    };
    this.body?.setPosition(bx, by);
    this.top?.setPosition(bx, by + lift);
    for (const p of this.parts) {
      const [x, y] = at(p.rect);
      p.img.setPosition(bx + x, by + y);
    }
    const bl = this.sp.blink;
    if (bl) {
      if (now >= this.blinkAt) {
        this.blinkUntil = now + bl.ms;
        this.blinkAt = now + between(...bl.every);
      }
      const shut = now < this.blinkUntil;
      for (const e of this.blinks) {
        const [x, y] = at(e.rect);
        e.box.setVisible(shut).setPosition(bx + e.rect[0] + x, by + e.rect[1] + y);
      }
    }
    this.swim(now, dtMs);
  }

  private swim(now: number, dtMs: number): void {
    const f = this.sp.fish;
    if (f) {
      const [tx, ty, tw, th] = f.tank;
      for (const fish of this.fish) {
        fish.x += (fish.vx * dtMs) / 1000;
        if (fish.x < tx || fish.x > tx + tw - 3) {
          // Turn at the glass, sometimes a row up or down.
          fish.vx = -fish.vx;
          fish.x = Math.min(Math.max(fish.x, tx), tx + tw - 3);
          const dy = Math.random() < 0.5 ? 0 : Math.random() < 0.5 ? -1 : 1;
          fish.y = Math.min(ty + th - 3, Math.max(ty + 1, fish.y + dy));
        }
        fish.box.setPosition(this.base.x + Math.round(fish.x), this.base.y + fish.y);
      }
    }
    const bu = this.sp.bubbles;
    if (!bu) return;
    if (now >= this.bubbleAt && this.bubbles.length < bu.max) {
      this.bubbleAt = now + bu.everyMs * between(0.7, 1.3);
      const box = this.scene.add.rectangle(0, 0, 1, 1, 0xd8f0ff, 0.8).setOrigin(0);
      this.bubbles.push({ box: box.setDepth(this.base.depth + 0.11), y: bu.from[1] });
    }
    for (const bub of this.bubbles) {
      bub.y -= (bu.speed * dtMs) / 1000;
      const sway = Math.round(Math.sin(bub.y / 3)); // a 1 px wobble on the way up
      bub.box.setPosition(this.base.x + bu.from[0] + sway, this.base.y + Math.round(bub.y));
      if (bub.y <= bu.top) bub.box.destroy();
    }
    this.bubbles = this.bubbles.filter((bub) => bub.y > bu.top);
  }

  destroy(): void {
    this.made.forEach((m) => m.destroy());
    this.bubbles.forEach((b) => b.box.destroy());
    this.made = [];
    this.bubbles = [];
    if (this.base.active) this.base.setVisible(true);
  }
}

export class OfficeIdles {
  private rigs: Rig[] = [];
  private key = '';
  private last = 0;
  /** The last frame's cost, for the 0.5 ms budget check (read by the e2e probe). */
  frameMs = 0;

  constructor(private scene: Phaser.Scene) {}

  /** Rigs the owned sprites that have idles; rebuilt when the layout or reduced motion changes. */
  sync(images: Img[], layoutKey: string, reduce: boolean): void {
    const key = `${layoutKey}|${reduce}`;
    if (key === this.key) return;
    this.key = key;
    this.rigs.forEach((r) => r.destroy());
    this.rigs = [];
    if (reduce) return;
    const now = this.scene.time.now;
    for (const img of images) {
      const sp = data.office.idles.sprites[img.texture.key];
      if (!sp) continue;
      this.rigs.push(new Rig(this.scene, img, sp, now));
    }
  }

  visitor(threat: boolean): void {
    const now = this.scene.time.now;
    for (const r of this.rigs) r.visitor(now, threat);
  }

  update(now: number): void {
    if (!this.rigs.length) return;
    const t0 = performance.now();
    const dt = this.last ? Math.min(100, now - this.last) : 16;
    this.last = now;
    for (const r of this.rigs) r.update(now, dt);
    this.frameMs = performance.now() - t0;
  }
}
