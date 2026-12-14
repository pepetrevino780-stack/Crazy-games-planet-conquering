// Small shared pieces: icons, segmented meters, modal frame, effect arrows, flashes, ad overlay (toasts: toasts.tsx).
import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import { assetUrl } from '../assets';
import { t } from '../i18n';
import { fakeAd } from '../platform';
import type { PreviewArrow } from '../sim/storylets/preview';
import { data, prefs } from '../store';
import { flash, shaking } from './uistate';
import { alarmsQuiet, motionReduced } from './motion';
import { sfx } from '../audio';
import { showTip } from './tips';

export function Icon({ k, sm, alt = '' }: { k: string; sm?: boolean; alt?: string }) {
  const url = assetUrl(k);
  if (!url) return <span class={`icon${sm ? ' sm' : ''}`} />;
  return <img class={`icon${sm ? ' sm' : ''}`} src={url} alt={alt} draggable={false} />;
}

const SEG_COLORS: Record<string, string> = {
  fear: '#c9583c',
  respect: '#d4a64a',
  greed: '#5fbf6a',
  anxiety: '#9b7fd4',
  cops: '#7f9fe0',
  vice: '#d47fb4',
  da: '#e0c070',
  feds: '#e0e0e0',
};

/** 10-segment bar with icon and number (number in the tooltip and aria label; SPEC §15.5). */
export function Meter({
  id,
  value,
  label,
  onClick,
  warnAt,
  tip,
  shown,
}: {
  id: string;
  value: number;
  label: string;
  onClick?: () => void;
  warnAt?: number;
  /** What the meter does and what moves it (hover / long-press). */
  tip?: string;
  /** The number printed next to the bar (defaults to the value). */
  shown?: number;
}) {
  const lit = Math.round(Math.max(0, Math.min(100, value)) / 10);
  const pulse = warnAt !== undefined && value >= warnAt;
  const shakeAt = shaking.value[id] ?? 0;
  const shakingNow = Date.now() - shakeAt < 700;
  const color = SEG_COLORS[id] ?? '#d4a64a';
  return (
    <button
      id={`meter-${id}`}
      class={`meter${pulse ? ' pulse' : ''}${shakingNow ? ' shake' : ''}`}
      data-tip={tip ? `${label}: ${Math.round(shown ?? value)}. ${tip}` : undefined}
      aria-label={`${label}: ${Math.round(shown ?? value)}`}
      onClick={onClick}
    >
      <Icon k={`meter_${id}`} sm />
      <span class="segs">
        {Array.from({ length: 10 }, (_, i) => (
          <span
            class="seg"
            style={i < lit ? { background: i >= 7 && warnAt !== undefined ? '#c9583c' : color } : undefined}
          />
        ))}
      </span>
      <span class="mnum num">{Math.round(shown ?? value)}</span>
    </button>
  );
}

export function Modal({
  title,
  onClose,
  children,
  foot,
  wide,
}: {
  title: string;
  onClose?: () => void;
  children: ComponentChildren;
  foot?: ComponentChildren;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!onClose) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div class="modal-back" onClick={(e) => e.target === e.currentTarget && onClose?.()}>
      <div
        class="modal px-panel"
        role="dialog"
        aria-label={title}
        style={wide ? { width: 'min(760px, 100%)' } : undefined}
      >
        <div class="modal-title">
          <span>{title}</span>
          {onClose && (
            <button
              class="px-btn ghost"
              aria-label={t('ui.close')}
              data-tip={t('tip.close')}
              onClick={onClose}
            >
              ✕
            </button>
          )}
        </div>
        <div class="body">{children}</div>
        {foot && <div class="foot">{foot}</div>}
      </div>
    </div>
  );
}

function arrowIcon(key: string): string | null {
  if (key.startsWith('rival:') || key.startsWith('npc:')) return null;
  if (key === 'soldiers') return 'meter_fear';
  return `meter_${key}`;
}

/** Direction-only effect hints next to an option (never the size). */
export function Arrows({ arrows }: { arrows: PreviewArrow[] }) {
  if (!arrows.length) return null;
  return (
    <span class="arrows" aria-hidden="true">
      {arrows.slice(0, 4).map((a) => {
        const icon = arrowIcon(a.key);
        let label = '';
        if (a.key.startsWith('npc:')) label = (data.npc.get(a.key.slice(4))?.name ?? '').split(' ')[0];
        if (a.key.startsWith('rival:'))
          label = (data.npc.get(data.rival.get(a.key.slice(6))?.npc ?? '')?.name ?? '').split(' ')[0];
        return (
          <span class="arrow">
            {icon ? <Icon k={icon} sm /> : <span style={{ fontSize: 'var(--b-s)' }}>{label}</span>}
            <span class={`tri ${a.tone}`}>{a.up ? '▲' : '▼'}</span>
          </span>
        );
      })}
    </span>
  );
}

/** The full-screen hit flash. Read prefs.value so a Settings change re-renders it; red is an alarm (Calm mode). */
export function Flash() {
  const f = flash.value;
  const p = prefs.value;
  if (!f || p.reducedMotion || motionReduced() || (f.tone === 'red' && alarmsQuiet())) return null;
  return <div key={f.id} class={`screen-flash ${f.tone}`} />;
}

/** Dev builds stand in a 3-second fake ad so the flow can be tested without the SDK. */
export function FakeAdOverlay() {
  const kind = fakeAd.value;
  if (!kind) return null;
  return (
    <div class="ad-overlay">
      <div>{kind === 'rewarded' ? t('ad.fake_rewarded') : t('ad.fake_midgame')}</div>
      <div class="dim" style={{ fontFamily: 'var(--body)', fontSize: '1.3rem' }}>
        {t('ad.fake_note')}
      </div>
    </div>
  );
}

/**
 * Button that plays the click sound; all actions go through real <button>s (§15.5). A disabled button stays
 * focusable (aria-disabled) and always says why: `why` shows on hover, long-press, or when it is tapped.
 */
export function Btn(props: {
  class?: string;
  disabled?: boolean;
  onClick: () => void;
  children: ComponentChildren;
  title?: string;
  /** Why it is disabled ("Need $370", "Get made to unlock"). */
  why?: string;
  /** What it does, in 1–2 lines (hover, long-press, focus). Shown after `why` when disabled. */
  tip?: string;
  silent?: boolean;
  id?: string;
  style?: Record<string, string>;
  /** For toggle buttons: sets aria-pressed. */
  pressed?: boolean;
}) {
  const off = !!props.disabled;
  const does = props.tip ?? props.title;
  const tip = off ? [props.why, does].filter(Boolean).join('\n') || undefined : does;
  return (
    <button
      id={props.id}
      class={`px-btn ${props.class ?? ''}`}
      aria-disabled={off ? 'true' : undefined}
      aria-pressed={props.pressed}
      data-tip={tip}
      style={props.style}
      onClick={(e) => {
        if (off) {
          // A soft buzz with the reason, so a tap on a locked button never feels dead.
          if (!props.silent) sfx('error');
          if (tip) showTip(e.currentTarget, tip, 2200);
          return;
        }
        if (!props.silent) sfx('click');
        props.onClick();
      }}
    >
      {props.children}
      {off && props.why && <span class="sr-only">{props.why}</span>}
    </button>
  );
}

/** Rewarded-ad offer button: video icon, and it only shows when ads can play. */
export function VideoTag() {
  return (
    <span aria-label={t('ad.video')} title={t('ad.video')}>
      ▶
    </span>
  );
}
