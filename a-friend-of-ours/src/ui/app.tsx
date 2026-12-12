// Root component: screen router, the game shell (top bar, tab, tab bar) and every overlay.
import { useEffect } from 'preact/hooks';
import { hasGame, screen, tab, version, dispatch } from '../store';
import { adPlaying } from '../platform';
import { TopBar, TabBar } from './TopBar';
import { Desk } from './desk';
import { City } from './city';
import { Crew } from './crew';
import { HQ } from './hq';
import { Creator, OriginPicker, StoryOverlay, Title } from './screens';
import { ModalHost } from './modals';
import { FakeAdOverlay, Flash, Toasts } from './components';
import { HintLayer } from './hints';
import { modals, showDebug, story } from './uistate';
import { chooseByNumber } from './visit';
import { DebugPanel } from '../debug/DebugPanel';
import { Tutorial, visitHeld } from './tutorial';
import { installTips, TipLayer } from './tips';
import { watchPurchases } from './strips/juice';
import { ensureStripSheet } from './strips/atlas';
import { watchGoals } from './goals';
import { showingOperation, watchVisitsForScene } from './operation';

function Game() {
  const which = tab.value;
  return (
    <div class="game">
      <TopBar />
      {which === 'desk' && <Desk />}
      {which === 'city' && <City />}
      {which === 'crew' && <Crew />}
      {which === 'hq' && <HQ />}
      <TabBar />
    </div>
  );
}

function blockedByOverlay(): boolean {
  return adPlaying.value || !!story.value || modals.value.length > 0;
}

/** Keyboard (SPEC §15.5): Space hustles on the Desk, 1–4 pick visit options, Esc closes (in Modal). */
function useKeys(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (screen.value !== 'game' || !hasGame() || blockedByOverlay()) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) return;
      // Hustle clicks only land on the office, never on the Operation view.
      if (e.code === 'Space' && tab.value === 'desk' && !showingOperation()) {
        e.preventDefault();
        dispatch({ type: 'hustleClick' });
        return;
      }
      if (!visitHeld() && (/^Digit[1-4]$/.test(e.code) || /^Numpad[1-4]$/.test(e.code))) {
        if (chooseByNumber(Number(e.code.slice(-1)))) e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

export function App() {
  void version.value; // re-render on sim ticks (at most 4×/s)
  useKeys();
  useEffect(() => {
    installTips();
    watchPurchases();
    watchGoals();
    watchVisitsForScene();
    ensureStripSheet();
  }, []);
  const sc = screen.value;
  return (
    <>
      {sc === 'title' && <Title />}
      {sc === 'creator' && <Creator />}
      {sc === 'origin' && <OriginPicker />}
      {sc === 'game' && hasGame() && <Game />}
      {sc === 'game' && hasGame() && <StoryOverlay />}
      <ModalHost />
      {sc === 'game' && hasGame() && <HintLayer />}
      {sc === 'game' && hasGame() && <Tutorial />}
      <Toasts />
      {hasGame() && <Flash />}
      <TipLayer />
      <FakeAdOverlay />
      {showDebug.value && sc === 'game' && hasGame() && <DebugPanel />}
      {adPlaying.value && <div style={{ position: 'fixed', inset: 0, zIndex: 99 }} aria-hidden="true" />}
    </>
  );
}
