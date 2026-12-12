// Debug panel (SPEC §20): ?debug=1 or dev builds only. Not translated: it's a developer tool.
import { useEffect, useState } from 'preact/hooks';
import { AGENCIES } from '../content/types';
import { explainCard, type Explanation } from '../sim/storylets/explain';
import { cardEligible } from '../sim/storylets/selector';
import { data, dispatch, S, setTimeScale, wipeSave } from '../store';
import { showDebug } from '../ui/uistate';

function Tree({ e, depth = 0 }: { e: Explanation; depth?: number }) {
  return (
    <div style={{ paddingLeft: `${depth * 8}px`, color: e.pass ? '#5fbf6a' : '#e0573f' }}>
      {e.pass ? '✓' : '✗'} {e.text}
      {e.children?.map((c) => (
        <Tree e={c} depth={depth + 1} />
      ))}
    </div>
  );
}

function useFps(): number {
  const [fps, setFps] = useState(0);
  useEffect(() => {
    let frames = 0;
    let raf = 0;
    let start = performance.now();
    const loop = (t: number) => {
      frames++;
      if (t - start >= 1000) {
        setFps(Math.round((frames * 1000) / (t - start)));
        frames = 0;
        start = t;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return fps;
}

export function DebugPanel() {
  const s = S();
  const fps = useFps();
  const [scale, setScale] = useState(1);
  const [cardId, setCardId] = useState('');
  const [showCards, setShowCards] = useState(false);
  const b = (label: string, fn: () => void) => (
    <button class="px-btn navy" onClick={fn}>
      {label}
    </button>
  );
  const cards = [...data.cards].filter((c) => c.chapter <= s.chapter.id);
  return (
    <div class="debug px-panel scroll" style={{ padding: '6px' }}>
      <div class="row" style={{ justifyContent: 'space-between' }}>
        <b>DEBUG</b>
        <span>
          {fps} fps · seed {s.seed} · day {s.clock.day} · beat {s.chapter.beat}
        </span>
        {b('✕', () => (showDebug.value = false))}
      </div>
      <div class="row wrap" style={{ gap: '4px' }}>
        {b('$×10', () => dispatch({ type: 'debug', debug: { op: 'cash', mult: 10 } }))}
        {b('$×1000', () => dispatch({ type: 'debug', debug: { op: 'cash', mult: 1000 } }))}
        {[1, 10, 100].map((x) =>
          b(`${scale === x ? '▶' : ''}t×${x}`, () => {
            setScale(x);
            setTimeScale(x);
          }),
        )}
      </div>
      <div class="row wrap" style={{ gap: '4px' }}>
        {(['fear', 'greed', 'anxiety'] as const).map((m) =>
          [0, 50, 95].map((v) =>
            b(`${m} ${v}`, () => dispatch({ type: 'debug', debug: { op: 'meter', id: m, value: v } })),
          ),
        )}
      </div>
      <div class="row wrap" style={{ gap: '4px' }}>
        {AGENCIES.map((a) =>
          [0, 80].map((v) =>
            b(`${a} ${v}`, () =>
              dispatch({ type: 'debug', debug: { op: 'suspicion', agency: a, value: v } }),
            ),
          ),
        )}
        {AGENCIES.map((a) =>
          b(`raid ${a}`, () => dispatch({ type: 'debug', debug: { op: 'raid', agency: a } })),
        )}
      </div>
      <div class="row wrap" style={{ gap: '4px' }}>
        {[0, 1, 2].map((r) =>
          b(`rank ${r}`, () => dispatch({ type: 'debug', debug: { op: 'rank', value: r } })),
        )}
        {[2, 3, 5, 7, 9, 11].map((v) =>
          b(`beat ${v}`, () => dispatch({ type: 'debug', debug: { op: 'beat', value: v } })),
        )}
        {b('respect +500', () =>
          dispatch({ type: 'debug', debug: { op: 'respect', value: s.respect + 500 } }),
        )}
        {b('rival attack', () => dispatch({ type: 'debug', debug: { op: 'rivalAttack' } }))}
      </div>
      <div class="row" style={{ gap: '4px' }}>
        <select
          value={cardId}
          onChange={(e) => setCardId((e.target as HTMLSelectElement).value)}
          style={{ flex: 1, minHeight: '32px' }}
        >
          <option value="">— card —</option>
          {cards.map((c) => (
            <option value={c.id}>{c.id}</option>
          ))}
        </select>
        {b('spawn', () => cardId && dispatch({ type: 'debug', debug: { op: 'card', id: cardId } }))}
      </div>
      <div class="row wrap" style={{ gap: '4px' }}>
        {b(showCards ? 'hide eligibility' : 'eligibility', () => setShowCards(!showCards))}
        {b('reset save', () => {
          wipeSave();
          location.reload();
        })}
      </div>
      {showCards && (
        <div style={{ fontSize: 'var(--b-s)' }}>
          {cards.map((c) => {
            const ok = cardEligible(s, data, c, false);
            return (
              <details>
                <summary style={{ color: ok ? '#5fbf6a' : '#8a8f9e' }}>
                  {ok ? '●' : '○'} {c.id} <span class="dim">({c.pool})</span>
                </summary>
                <Tree e={explainCard(s, data, c)} />
              </details>
            );
          })}
        </div>
      )}
    </div>
  );
}
