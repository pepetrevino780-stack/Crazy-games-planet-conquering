// Loads the office and city art (bundled, self-hosted URLs) and cuts atlas frames from the sheets.
import * as Phaser from 'phaser';
import { assetUrl, handAtlas, keysOfKind, mapAtlas } from '../assets';

export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('preload');
  }

  preload(): void {
    const keys = [
      ...keysOfKind('office'),
      ...keysOfKind('seated'),
      'player_hand_parts',
      'city_map',
      'map_sprites',
      ...keysOfKind('icons').filter((k) => k.startsWith('place_')),
    ];
    for (const k of keys) {
      const url = assetUrl(k);
      if (url) this.load.image(k, url);
    }
    // Missing files never block the game: the scene simply draws without them.
    this.load.on('loaderror', (f: { key: string }) => console.warn('[stage] missing art', f.key));
  }

  create(): void {
    const hand = this.textures.exists('player_hand_parts') ? this.textures.get('player_hand_parts') : null;
    if (hand) for (const [name, p] of Object.entries(handAtlas.parts)) hand.add(name, 0, p.x, p.y, p.w, p.h);
    const map = this.textures.exists('map_sprites') ? this.textures.get('map_sprites') : null;
    if (map) {
      for (const [name, sp] of Object.entries(mapAtlas.sprites)) {
        sp.frames.forEach(([x, y, w, h], i) => map.add(`${name}#${i}`, 0, x, y, w, h));
        if (sp.frames.length > 1 && !this.anims.exists(name)) {
          this.anims.create({
            key: name,
            frames: sp.frames.map((_, i) => ({ key: 'map_sprites', frame: `${name}#${i}` })),
            frameRate: sp.fps || 4,
            repeat: sp.loop ? -1 : 0,
          });
        }
      }
    }
    this.game.events.emit('afoo-ready');
  }
}
