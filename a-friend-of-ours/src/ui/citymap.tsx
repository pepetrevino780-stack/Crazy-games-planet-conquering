// The City map's zoom buttons (−, +, fit) beside the page guide, and the minimap that appears when zoomed in
// (0.4.0). Both drive ui/cityview.ts; the Phaser scene follows. The minimap sits in the legend, not on the map,
// so it never hides a block.
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { data, S } from '../store';
import { t } from '../i18n';
import { assetUrl } from '../assets';
import { clampLevel } from '../scenes/cityZoom';
import { cityView, cityViewport, fitView, lookAt, stepZoom } from './cityview';
import type { GameState } from '../sim/state';

const V = data.city.view;
const [MW, MH] = data.city.map.native;
const [CW, CH] = data.city.map.cell;

function ZoomBtn(props: {
  id: string;
  off: boolean;
  why: string;
  tip: string;
  onClick: () => void;
  children: ComponentChildren;
}) {
  const tip = props.off ? `${props.why}\n${props.tip}` : props.tip;
  return (
    <button
      class="px-btn navy icon-btn"
      id={props.id}
      aria-disabled={props.off ? 'true' : undefined}
      aria-label={props.tip}
      data-tip={tip}
      onClick={() => !props.off && props.onClick()}
    >
      {props.children}
    </button>
  );
}

/** Four corner brackets: "the whole city". Drawn, not a font glyph, so it is crisp in every font. */
function FitIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 7 7" shape-rendering="crispEdges" aria-hidden="true">
      <path fill="currentColor" d="M0 0h3v1H1v2H0zM4 0h3v3H6V1H4zM0 4h1v2h2v1H0zM6 4h1v3H4V6h2z" />
    </svg>
  );
}

export function ZoomControls() {
  const level = clampLevel(cityView.value.level, V.levels);
  const max = V.levels.length;
  const next = V.levels[Math.min(max, level + 1) - 1];
  const prev = V.levels[Math.max(1, level - 1) - 1];
  return (
    <div class="city-zoom" id="city-zoom" data-level={level} data-zoom={cityViewport.value?.zoom ?? 0}>
      <ZoomBtn
        id="city-zoom-out"
        off={level <= 1}
        why={t('tip.zoom.min')}
        tip={level <= 2 ? t('tip.zoom.out_fit') : t('tip.zoom.out', { x: prev })}
        onClick={() => stepZoom(-1)}
      >
        −
      </ZoomBtn>
      <ZoomBtn
        id="city-zoom-in"
        off={level >= max}
        why={t('tip.zoom.max')}
        tip={t('tip.zoom.in', { x: next })}
        onClick={() => stepZoom(1)}
      >
        +
      </ZoomBtn>
      <ZoomBtn
        id="city-zoom-fit"
        off={level <= 1}
        why={t('tip.zoom.min')}
        tip={t('tip.zoom.fit')}
        onClick={fitView}
      >
        <FitIcon />
      </ZoomBtn>
    </div>
  );
}

// The map art for the minimap, loaded once (self-hosted URL); the minimap redraws when it arrives.
const mapImage = signal<HTMLImageElement | null>(null);
let mapLoading = false;
function loadMapImage(): void {
  if (mapLoading) return;
  mapLoading = true;
  const url = assetUrl(data.city.map.art);
  if (!url) return;
  const img = new Image();
  img.onload = () => (mapImage.value = img);
  img.src = url;
}

function ownerFill(owner: string): string | null {
  if (owner === 'player') return '#d4a64a';
  if (owner === 'neutral') return null;
  return data.faction.get(owner as 'ferro')?.color ?? null;
}

function draw(c: HTMLCanvasElement, s: GameState, w: number, h: number): void {
  const dpr = window.devicePixelRatio || 1;
  c.width = Math.round(w * dpr);
  c.height = Math.round(h * dpr);
  const g = c.getContext('2d');
  if (!g) return;
  const k = c.width / MW;
  g.fillStyle = '#1b2238';
  g.fillRect(0, 0, c.width, c.height);
  // Shrunk with smoothing on purpose: at this size the city reads better soft than as dropped pixels.
  g.imageSmoothingEnabled = true;
  if (mapImage.value) g.drawImage(mapImage.value, 0, 0, c.width, c.height);
  for (const b of data.city.blocks) {
    const fill = ownerFill(s.blocks[b.id]?.owner ?? 'neutral');
    if (!fill) continue;
    g.globalAlpha = 0.5;
    g.fillStyle = fill;
    g.fillRect(b.x * CW * k, b.y * CH * k, CW * k, CH * k);
  }
  g.globalAlpha = 1;
  const vp = cityViewport.value;
  if (vp) {
    const lw = Math.max(1, Math.round(1.5 * dpr));
    g.strokeStyle = '#efe3c2';
    g.lineWidth = lw;
    g.strokeRect(vp.x * k + lw / 2, vp.y * k + lw / 2, vp.w * k - lw, vp.h * k - lw);
  }
}

/** Where the zoomed view is on the whole city; a tap there jumps the view (keyboard: back home). */
export function Minimap() {
  const ref = useRef<HTMLCanvasElement>(null);
  const s = S();
  const level = clampLevel(cityView.value.level, V.levels);
  const vp = cityViewport.value;
  const w = V.minimapCssWidth;
  const h = Math.round((w * MH) / MW);
  const show = level > 1 && !!vp;
  useEffect(() => {
    if (!show) return;
    loadMapImage();
    if (ref.current) draw(ref.current, s, w, h);
  });
  if (!show) return null;
  return (
    <button
      class="minimap"
      id="city-minimap"
      aria-label={t('tip.minimap')}
      data-tip={t('tip.minimap')}
      onClick={(e) => {
        const c = ref.current;
        if (!c) return;
        if (e.detail === 0) {
          const home = data.city.blocks.find((b) => s.blocks[b.id]?.owner === 'player');
          if (home) lookAt((home.x + 0.5) * CW, (home.y + 0.5) * CH);
          return;
        }
        const r = c.getBoundingClientRect();
        lookAt(((e.clientX - r.left) / r.width) * MW, ((e.clientY - r.top) / r.height) * MH);
      }}
    >
      <canvas ref={ref} style={{ width: `${w}px`, height: `${h}px` }} />
    </button>
  );
}
