// Boot (SPEC §3, §17): platform init, fonts, prefs, layout, UI, the loop and the lifecycle hooks.
import { effect } from '@preact/signals';
import { render, h } from 'preact';
import './ui/pixel.css';
import {
  adPending,
  adPlaying,
  initPlatform,
  loadingStart,
  loadingStop,
  platformLocale,
  platformUsername,
  setMidgameGuardMinutes,
} from './platform';
import { continueGame, quickStart } from './ui/screens';
import {
  data,
  hasSave,
  initPrefs,
  installLifecycle,
  pauseReasons,
  prefs,
  screen,
  setPaused,
  startLoop,
  awayReport,
  S,
} from './store';
import { installLayout } from './ui/layout';
import { App } from './ui/app';
import { installEventHandlers } from './ui/events';
import { markSession } from './ui/retention';
import { watchFirstHints } from './ui/guides';
import { modals, openModal, showDebug, story } from './ui/uistate';
import { playMoment, setMuted, setVolumes, unlockAudio } from './audio';
import { pickMoment } from './ui/moments';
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

async function boot(): Promise<void> {
  installLayout();
  const env = await initPlatform();
  loadingStart();
  initPrefs(platformLocale());
  setMidgameGuardMinutes(data.economy.midgameGuardMinutes, data.economy.midgameSessionGuardMinutes);
  await loadFonts();
  document.documentElement.lang = lang.value;
  document.title = t('game.title');

  // Settings that apply everywhere.
  effect(() => {
    const p = prefs.value;
    setVolumes(p.music, p.sfx);
    setMuted(!!p.muted);
    document.documentElement.classList.toggle('reduced-motion', p.reducedMotion);
    document.documentElement.style.fontSize = `calc(16px * var(--ui) * ${p.textScale})`;
    document.documentElement.lang = p.lang;
  });
  // Ads, story panels and modals stop the clock (SPEC §17: gameplayStop on every pause).
  // While an ad is requested or playing the player cannot progress (CrazyGames ad requirements).
  effect(() => setPaused('ad', adPlaying.value || adPending.value));
  effect(() => setPaused('story', !!story.value));
  effect(() => setPaused('modal', modals.value.length > 0));
  effect(() => setPaused('menu', screen.value !== 'game'));
  effect(() => {
    const r = awayReport.value;
    if (r) {
      awayReport.value = null;
      openModal({ kind: 'away', report: r });
      markSession(S().clock.activeMs); // back from time away: a new session for the break nudge
    }
  });
  void pauseReasons;

  installEventHandlers();
  watchFirstHints();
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
    playMoment(pickMoment());
  };
  window.addEventListener('pointerdown', gesture, { passive: true });
  window.addEventListener('keydown', gesture);
  setInterval(() => audioOn && playMoment(pickMoment()), 1000);

  // A first visit starts a game at once (SPEC §23): asked here, while the loading screen is still up.
  const saved = hasSave();
  const username = saved ? null : await platformUsername();
  document.getElementById('boot')?.remove();
  // Loading ends before the first gameplayStart, which a new game or a returning player's Continue sends at once.
  loadingStop();
  // No save: straight into gameplay on every portal (CrazyGames Full Launch: "land new users in gameplay
  // immediately"). Returning players on CrazyGames land in their game; elsewhere the title greets them.
  // "local" is the SDK's localhost test mode, so the CrazyGames build behaves the same when tested locally.
  if (!saved) quickStart(username);
  else if (!(env !== 'none' && continueGame())) screen.value = 'title';
  render(h(App, {}), document.getElementById('app')!);
  startLoop();
  console.info(
    `[afoo] ${data.profile} · ${import.meta.env.VITE_PLATFORM} (${env}) · ads ${import.meta.env.VITE_ADS}`,
  );
}

void boot();
