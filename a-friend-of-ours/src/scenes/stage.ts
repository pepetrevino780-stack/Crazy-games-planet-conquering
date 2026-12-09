// One Phaser game for the whole session (SPEC §3, §15.1). Its canvas moves into whichever stage slot is
// mounted (office on the Desk and HQ, map on City), sized in device pixels (Scale.NONE + zoom 1/dpr),
// and each scene draws its art at the largest integer scale. The loop sleeps when no slot is mounted.
import * as Phaser from 'phaser';
import { PreloadScene } from './preload';
import { OfficeScene } from './office';
import { CityScene } from './city';

export type StageName = 'office' | 'city';

let game: Phaser.Game | null = null;
let holder: HTMLDivElement | null = null;
let current: { el: HTMLElement; name: StageName } | null = null;
let ro: ResizeObserver | null = null;
let ready = false;

function ensureGame(): Phaser.Game {
  if (game) return game;
  holder = document.createElement('div');
  holder.style.cssText = 'position:fixed;left:-9999px;top:0;width:10px;height:10px;overflow:hidden;';
  document.body.appendChild(holder);
  game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: holder,
    width: 384,
    height: 280,
    pixelArt: true,
    roundPixels: true,
    backgroundColor: '#0b0b0b',
    banner: false,
    audio: { noAudio: true },
    input: { keyboard: false, gamepad: false },
    disableContextMenu: true,
    scale: { mode: Phaser.Scale.NONE, zoom: 1, expandParent: false, autoRound: true },
    scene: [PreloadScene, OfficeScene, CityScene],
  });
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__afooGame = game;
  game.events.once('afoo-ready', () => {
    ready = true;
    if (current) activate(current.name);
  });
  return game;
}

function activate(name: StageName): void {
  if (!game || !ready) return;
  const other: StageName = name === 'office' ? 'city' : 'office';
  if (game.scene.isActive(other) || game.scene.isSleeping(other)) game.scene.sleep(other);
  if (game.scene.isSleeping(name)) game.scene.wake(name);
  else if (!game.scene.isActive(name)) game.scene.run(name);
  fit();
}

function fit(): void {
  if (!game || !current) return;
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(16, Math.round(current.el.clientWidth * dpr));
  const h = Math.max(16, Math.round(current.el.clientHeight * dpr));
  game.scale.resize(w, h);
  game.scale.setZoom(1 / dpr);
  game.scale.refresh();
}

let fitTimer: ReturnType<typeof setTimeout> | null = null;
function fitSoon(): void {
  if (fitTimer) clearTimeout(fitTimer);
  fitTimer = setTimeout(fit, 30);
}

export function attachStage(el: HTMLElement, name: StageName): void {
  const g = ensureGame();
  current = { el, name };
  const canvas = g.canvas;
  if (canvas && canvas.parentElement !== el) el.appendChild(canvas);
  g.loop.wake();
  ro?.disconnect();
  ro = new ResizeObserver(fitSoon);
  ro.observe(el);
  fit();
  activate(name);
  // Chromium can keep a stale compositor layer for a WebGL canvas that just moved between parents (a white
  // patch over the art until the next relayout); a one-off relayout after the first frames clears it.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (!canvas || canvas.parentElement !== el) return;
      canvas.style.display = 'none';
      void canvas.offsetWidth;
      canvas.style.display = '';
    }),
  );
}

export function detachStage(el: HTMLElement): void {
  if (!game || !current || current.el !== el) return;
  ro?.disconnect();
  ro = null;
  current = null;
  if (holder && game.canvas) holder.appendChild(game.canvas);
  game.scene.getScenes(true).forEach((s) => {
    if (s.scene.key !== 'preload') s.scene.sleep();
  });
  game.loop.sleep();
}

/** The integer scale and offset for drawing w×h art centred in the current canvas. */
export function artFit(viewW: number, viewH: number, w: number, h: number): number {
  return Math.max(1, Math.floor(Math.min(viewW / w, viewH / h)));
}
