// Boot (SPEC §3, §17): platform init, fonts, prefs, layout, UI, the loop and the lifecycle hooks.
import { effect } from '@preact/signals';
import { render, h } from 'preact';
import './ui/pixel.css';
import { initPlatform, loadingStart, loadingStop, adPlaying, setMidgameGuardMinutes } from './platform';
import { continueGame } from './ui/screens';
import {
  data,
  hasGame,
  hasSave,
  initPrefs,
  installLifecycle,
  pauseReasons,
  prefs,
  S,
  screen,
  setPaused,
  startLoop,
  tab,
  awayReport,
} from './store';
import { installLayout } from './ui/layout';
import { App } from './ui/app';
import { installEventHandlers } from './ui/events';
import { modals, openModal, showDebug, story } from './ui/uistate';
import { playMood, setVolumes, unlockAudio, type Mood } from './audio';
import { lang } from './i18n';
import { t } from './i18n';

async function loadFonts(): Promise<void> {
  // Press Start 2P and VT323 are self-hosted (@font-face in pixel.css); wait briefly so the first frame is crisp.
  const fonts = document.fonts;
  if (!fonts) return;
  await Promise.race([
    Promise.all([fonts.load('16px "VT323"'), fonts.load('12px "Press Start 2P"')]),
    new Promise((r) => setTimeout(r, 1500)),
  ]).catch(() => undefined);
}

function pickMood(): Mood {
  if (screen.value !== 'game' || !hasGame()) return 'title';
  const s = S();
  const v = s.visits.current;
  const card = v ? data.card.get(v.cardId) : undefined;
  if (story.value || card?.scene || (card && card.priority > 0)) return 'story';
  if (s.war) return 'tension';
  if (s.meters.anxiety >= data.agencies.meters.anxiety.thresholds.penalty) return 'sad';
  if (tab.value === 'city') {
    const place = s.places.current ? data.place.get(s.places.current) : undefined;
    return place?.district === 'midtown' ? 'club' : 'city';
  }
  if (Object.values(s.suspicion).some((x) => x >= data.agencies.thresholds.warning)) return 'tension';
  return 'office';
}

async function boot(): Promise<void> {
  installLayout();
  const env = await initPlatform();
  loadingStart();
  initPrefs();
  setMidgameGuardMinutes(data.economy.midgameGuardMinutes);
  await loadFonts();
  document.documentElement.lang = lang.value;
  document.title = t('game.title');

  // Settings that apply everywhere.
  effect(() => {
    const p = prefs.value;
    setVolumes(p.music, p.sfx);
    document.documentElement.classList.toggle('reduced-motion', p.reducedMotion);
    document.documentElement.style.fontSize = `calc(16px * var(--ui) * ${p.textScale})`;
    document.documentElement.lang = p.lang;
  });
  // Ads, story panels and modals stop the clock (SPEC §17: gameplayStop on every pause).
  effect(() => setPaused('ad', adPlaying.value));
  effect(() => setPaused('story', !!story.value));
  effect(() => setPaused('modal', modals.value.length > 0));
  effect(() => setPaused('menu', screen.value !== 'game'));
  effect(() => {
    const r = awayReport.value;
    if (r) {
      awayReport.value = null;
      openModal({ kind: 'away', report: r });
    }
  });
  void pauseReasons;

  installEventHandlers();
  installLifecycle();

  const debugAllowed =
    import.meta.env.VITE_DEBUG === '1' || new URLSearchParams(location.search).has('debug');
  if (debugAllowed && new URLSearchParams(location.search).get('debug') !== '0') {
    showDebug.value = new URLSearchParams(location.search).has('debug');
    window.addEventListener('keydown', (e) => {
      if (e.key === '`' || e.key === 'F2') showDebug.value = !showDebug.value;
    });
  }

  // Browsers only start audio after a gesture.
  let audioOn = false;
  const gesture = () => {
    audioOn = true;
    unlockAudio();
    playMood(pickMood());
  };
  window.addEventListener('pointerdown', gesture, { passive: true });
  window.addEventListener('keydown', gesture);
  setInterval(() => audioOn && playMood(pickMood()), 1000);

  document.getElementById('boot')?.remove();
  // Returning players on CrazyGames land straight in their game (SPEC §23); elsewhere the title greets them.
  if (!(env === 'crazygames' && hasSave() && continueGame())) screen.value = 'title';
  render(h(App, {}), document.getElementById('app')!);
  startLoop();
  loadingStop();
  console.info(
    `[afoo] ${data.profile} · ${import.meta.env.VITE_PLATFORM} (${env}) · ads ${import.meta.env.VITE_ADS}`,
  );
}

void boot();
