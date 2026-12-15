// The office (SPEC §12, §15.1): bg → owned bg extras by z → seated visitor → desk (fg / oak) → fg extras →
// the player's hand. Click anywhere to hustle (+$ floaters). Visitors fade in and breathe; raids flash the lights.
import * as Phaser from 'phaser';
import { entry, handAtlas, speakerPortraitKey, seatedKeyFor } from '../assets';
import { officeLayout } from '../sim/lifestyle';
import { ownedClickUpgrades } from '../sim/hustle';
import type { Appearance } from '../sim/state';
import type { SimEvent } from '../sim/context';
import { data, dispatch, hasGame, onSimEvent, S } from '../store';
import { money } from '../i18n';

import { OFFICE_H as H, OFFICE_W as W, SEAT_X, SEAT_Y } from './officeArt';
import { FLASH } from '../ui/flashrate';
import { alarmsQuiet, motionReduced } from '../ui/motion';
import { drawHustleItems } from './officeDecor';
import { OfficeCondition } from './officeCondition';
import { officeOverlays } from '../sim/office';

// The wallpaper's dark edge (office_bg at its borders), so the margin around the art reads as more wall.
const WALL = 0x5e1c17;

/** Hand-part frame names in draw order for a look (SPEC §12). */
export function handParts(a: Appearance): string[] {
  const sex = a.gender;
  const skin = `skin${a.skin}`;
  const outfit = data.lifestyle.appearance.outfitParts[a.outfit] ?? 'street';
  const handTattoo = a.tattoos.find((x) => x.slot === 'hand');
  const armTattoo = a.tattoos.find((x) => x.slot === 'forearm');
  const by: Record<string, string[]> = {
    hand: [`hand/${sex}/${skin}`],
    hand_scar: a.scars.includes('hand') ? [`hand_scar/${sex}/${skin}`] : [],
    tattoo_hand: handTattoo ? [`tattoo_hand/${sex}/${handTattoo.design}`] : [],
    tattoo_forearm: armTattoo && outfit === 'work' ? [`tattoo_forearm/${sex}/${armTattoo.design}`] : [],
    sleeve: [`sleeve/${sex}/${outfit}`],
    watch: [`watch/${sex}/${a.accessories.includes('acc_gold_watch') ? 'gold' : 'steel'}`],
    ring: a.accessories.includes('acc_rings') ? [`ring/${sex}/pinky`] : [],
  };
  return handAtlas.order.flatMap((k) => by[k] ?? []).filter((k) => !!handAtlas.parts[k]);
}

export class OfficeScene extends Phaser.Scene {
  private extras: Phaser.GameObjects.Image[] = [];
  private fg: Phaser.GameObjects.Image | null = null;
  private hand: Phaser.GameObjects.Image[] = [];
  private visitor: Phaser.GameObjects.Image | null = null;
  private note: Phaser.GameObjects.Graphics | null = null;
  private ring: Phaser.GameObjects.Text | null = null;
  private siren: Phaser.GameObjects.Rectangle | null = null;
  private layoutKey = '';
  private handKey = '';
  private visitKey = '';
  private lastPointer: { x: number; y: number; t: number } | null = null;
  private floaters = 0;
  private decor: Phaser.GameObjects.GameObject[] = [];
  private decorKey = '';
  private off: (() => void) | null = null;
  private condition: OfficeCondition | null = null;

  constructor() {
    super('office');
  }

  create(): void {
    this.cameras.main.setBackgroundColor(WALL);
    if (this.textures.exists('office_bg')) this.add.image(0, 0, 'office_bg').setOrigin(0).setDepth(0);
    this.siren = this.add
      .rectangle(0, 0, W, H, 0xff2020, 0)
      .setOrigin(0)
      .setDepth(900)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!hasGame()) return;
      this.lastPointer = { x: p.worldX, y: p.worldY, t: this.time.now };
      dispatch({ type: 'hustleClick' });
    });
    this.scale.on('resize', this.fitCamera, this);
    this.events.on(Phaser.Scenes.Events.WAKE, () => {
      this.fitCamera();
      this.sync(true);
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.off?.());
    this.off = onSimEvent((e) => this.onEvent(e));
    this.fitCamera();
    this.sync(true);
  }

  private fitCamera(): void {
    const cam = this.cameras.main;
    const vw = this.scale.width;
    const vh = this.scale.height;
    cam.setSize(vw, vh);
    const k = Math.max(1, Math.floor(Math.min(vw / W, vh / H)));
    cam.setZoom(k);
    cam.centerOn(W / 2, H / 2);
  }

  update(time: number): void {
    if (this.scene.isSleeping() || !hasGame()) return;
    this.sync(false);
    this.condition?.update(time);
  }

  /** Rebuilds only what changed since the last frame (owned extras, the hand, the visitor). */
  private sync(force: boolean): void {
    const s = S();
    const lay = officeLayout(s, data);
    const lk = `${lay.fg}|${lay.sprites.join(',')}`;
    if (force || lk !== this.layoutKey) {
      this.layoutKey = lk;
      this.extras.forEach((o) => o.destroy());
      this.extras = [];
      this.fg?.destroy();
      this.fg = this.textures.exists(lay.fg) ? this.add.image(0, 0, lay.fg).setOrigin(0).setDepth(300) : null;
      for (const key of lay.sprites) {
        const e = entry(key);
        if (!e || !this.textures.exists(key)) continue;
        const fgLayer = e.layer === 'fg';
        const img = this.add
          .image(e.x ?? 0, e.y ?? 0, key)
          .setOrigin(0)
          .setDepth((fgLayer ? 310 : 10) + (e.z ?? 0));
        this.extras.push(img);
      }
    }
    // The office's condition: defects, origin flavor, Boss touches (0.4.0 §9).
    this.condition ??= new OfficeCondition(this);
    this.condition.sync(officeOverlays(s, data), motionReduced(), force);
    // Desk items for the Hustle tiers you own (0.4.0).
    const owned = ownedClickUpgrades(s, data).map((u) => u.id);
    const dk = owned.join(',');
    if (force || dk !== this.decorKey) {
      this.decorKey = dk;
      this.decor.forEach((o) => o.destroy());
      this.decor = drawHustleItems(this, owned, data.office.hustleItems);
    }
    const a = s.player.appearance;
    const hk = JSON.stringify([a.gender, a.skin, a.outfit, a.accessories, a.tattoos, a.scars]);
    if (force || hk !== this.handKey) {
      this.handKey = hk;
      this.hand.forEach((o) => o.destroy());
      this.hand = [];
      if (this.textures.exists('player_hand_parts')) {
        handParts(a).forEach((name, i) => {
          const p = handAtlas.parts[name];
          this.hand.push(
            this.add
              .image(p.dx, p.dy, 'player_hand_parts', name)
              .setOrigin(0)
              .setDepth(400 + i),
          );
        });
      }
    }
    const v = s.visits.current;
    const card = v ? data.card.get(v.cardId) : undefined;
    const vk = v && card ? `${v.cardId}|${v.startedMs}|${card.kind}` : '';
    if (force || vk !== this.visitKey) {
      const arriving = vk && vk !== this.visitKey && !force;
      this.visitKey = vk;
      this.showVisit(
        card?.kind ?? null,
        card ? (s.npcs[card.speaker]?.portrait ?? speakerPortraitKey(data, card.speaker)) : null,
        !!arriving,
      );
    }
  }

  private showVisit(kind: string | null, portrait: string | null, animate: boolean): void {
    const reduce = motionReduced();
    if (this.visitor) {
      const old = this.visitor;
      this.visitor = null;
      this.tweens.add({
        targets: old,
        alpha: 0,
        duration: reduce ? 1 : 250,
        onComplete: () => old.destroy(),
      });
    }
    this.note?.destroy();
    this.note = null;
    this.ring?.destroy();
    this.ring = null;
    if (!kind) return;
    if (kind === 'note') {
      // A folded note on the blotter.
      const g = this.add.graphics().setDepth(320);
      g.fillStyle(0x0b0b0b, 1).fillRect(181, 214, 22, 14);
      g.fillStyle(0xefe3c2, 1).fillRect(182, 215, 20, 12);
      g.fillStyle(0x8a8f9e, 1).fillRect(185, 218, 14, 1).fillRect(185, 221, 10, 1).fillRect(185, 224, 12, 1);
      this.note = g;
      if (!reduce)
        this.tweens.add({ targets: g, y: -2, duration: 400, yoyo: true, repeat: 2, ease: 'Stepped' });
      return;
    }
    if (kind === 'phone') {
      this.ring = this.add
        .text(300, 196, 'RING!', {
          fontFamily: '"Press Start 2P"',
          fontSize: '8px',
          color: '#d4a64a',
          stroke: '#0b0b0b',
          strokeThickness: 2,
        })
        .setOrigin(0.5)
        .setDepth(500);
      if (!reduce)
        this.tweens.add({
          targets: this.ring,
          angle: { from: -6, to: 6 },
          duration: 90,
          yoyo: true,
          repeat: 9,
          onComplete: () => this.ring?.setAngle(0),
        });
      return;
    }
    const seated = portrait ? seatedKeyFor(portrait) : null;
    if (!seated || !this.textures.exists(seated)) return;
    const img = this.add.image(SEAT_X, SEAT_Y, seated).setOrigin(0).setDepth(100);
    this.visitor = img;
    if (animate && !reduce) {
      img.setAlpha(0).setY(SEAT_Y + 6);
      this.tweens.add({ targets: img, alpha: 1, y: SEAT_Y, duration: 420, ease: 'Quad.easeOut' });
    }
    if (!reduce)
      this.tweens.add({
        targets: img,
        y: SEAT_Y - 1,
        duration: 900,
        delay: 600,
        yoyo: true,
        repeat: -1,
        ease: 'Stepped',
      });
  }

  private onEvent(e: SimEvent): void {
    if (!this.scene.isActive()) return;
    if (e.type === 'hustle') this.floater(e.amount);
    else if (e.type === 'purchase') this.coinBurst();
    else if (e.type === 'raid' || e.type === 'crisis') this.policeLights();
  }

  private floater(amount: number): void {
    // Every click gets its +$; the cap only guards the frame budget against autoclickers.
    if (this.floaters > 40) return;
    const p =
      this.lastPointer && this.time.now - this.lastPointer.t < 400
        ? this.lastPointer
        : { x: 192 + (Math.random() * 60 - 30), y: 232 };
    const txt = this.add
      .text(Math.round(p.x), Math.round(p.y - 6), `+${money(amount)}`, {
        fontFamily: '"Press Start 2P"',
        fontSize: '8px',
        color: '#d4a64a',
        stroke: '#0b0b0b',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setDepth(800);
    this.floaters++;
    const reduce = motionReduced();
    this.tweens.add({
      targets: txt,
      y: txt.y - (reduce ? 0 : 20),
      alpha: 0,
      duration: 750,
      ease: 'Quad.easeOut',
      onComplete: () => {
        txt.destroy();
        this.floaters--;
      },
    });
  }

  private coinBurst(): void {
    if (motionReduced()) return;
    for (let i = 0; i < 10; i++) {
      const r = this.add.rectangle(192, 226, 3, 3, i % 3 ? 0xd4a64a : 0xefe3c2).setDepth(790);
      const ang = (Math.PI * 2 * i) / 10;
      this.tweens.add({
        targets: r,
        x: 192 + Math.cos(ang) * (24 + Math.random() * 16),
        y: 226 + Math.sin(ang) * 14 - 18,
        alpha: 0,
        duration: 520,
        ease: 'Quad.easeOut',
        onComplete: () => r.destroy(),
      });
    }
  }

  private policeLights(): void {
    const l = this.siren;
    if (!l || alarmsQuiet()) return;
    let n = 0;
    this.time.addEvent({
      delay: FLASH.policeSwapMs, // 2 Hz at most: see flashrate.ts
      repeat: 13,
      callback: () => {
        n++;
        // Turned on mid-siren (Settings or Calm mode): go dark at once.
        const off = n >= 14 || alarmsQuiet();
        l.setFillStyle(n % 2 ? 0xff2020 : 0x2040ff, off ? 0 : 0.22);
      },
    });
  }
}
