// The Operation view (docs/STRIPS.md): an OFFICE | OPERATION toggle in the scene area. OPERATION swaps the office
// for every owned racket stacked as full-width streets, with the total income on top. Same strips as the list.
import { computeEconomy } from '../sim/economy';
import { L, rate, t } from '../i18n';
import { data, S } from '../store';
import { stripMaxCss, StripChip } from './racketlist';
import { StripCanvas } from './strips/StripCanvas';
import { stripsUsable } from './strips/atlas';
import { sceneView } from './uistate';
import { sfx } from '../audio';

export function SceneToggle({ floating }: { floating?: boolean }) {
  if (!stripsUsable()) return null;
  const v = sceneView.value;
  return (
    <div class={`scene-toggle${floating ? ' floating' : ''}`} role="group" aria-label={t('scene.view')}>
      {(['office', 'operation'] as const).map((k) => (
        <button
          id={`scene-${k}`}
          class={`px-btn ${v === k ? 'gold' : 'navy'}`}
          aria-pressed={v === k}
          onClick={() => {
            sfx('click');
            sceneView.value = k;
          }}
        >
          {t(`scene.${k}`)}
        </button>
      ))}
    </div>
  );
}

export function OperationView() {
  const s = S();
  const econ = computeEconomy(s, data);
  const owned = [...econ.rows].filter((r) => r.owned > 0).sort((a, b) => a.def.baseCost - b.def.baseCost);
  const copies = owned.reduce((n, r) => n + r.owned, 0);
  const maxCss = stripMaxCss();
  return (
    <div class="operation" id="operation">
      <div class="op-head">
        <span class="h-title">{t('op.title')}</span>
        <span class="op-income">{t('op.income', { rate: rate(econ.gross), n: copies })}</span>
        <SceneToggle />
      </div>
      <div class="op-list scroll">
        {owned.length === 0 && <div class="op-empty">{t('op.empty')}</div>}
        {owned.map((r) => (
          <div class="op-row" key={r.def.id}>
            <div class="op-label">
              <span class="name">{L(r.def.name)}</span>
              <StripChip row={r} />
              <span class="owned num">{r.owned}</span>
            </div>
            <StripCanvas
              id={r.def.id}
              owned={r.owned}
              inactive={r.closed + r.shuttered}
              board={r.closed > 0 && (s.businesses[r.def.id]?.closedUntilMs ?? 0) > s.clock.activeMs}
              maxCss={maxCss}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

/** What the scene area shows on the Desk: the office (where hustle clicks work) or the operation. */
export function showingOperation(): boolean {
  return sceneView.value === 'operation' && stripsUsable();
}
