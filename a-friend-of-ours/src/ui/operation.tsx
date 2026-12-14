// The Operation view (docs/STRIPS.md): an OFFICE | OPERATION toggle in the scene area. OPERATION swaps the office
// for every owned racket stacked as full-width streets, with the total income on top. Same strips as the list.
import { computeEconomy, incomeSummary } from '../sim/economy';
import { L, perSec, t } from '../i18n';
import { GuideButton } from './guides';
import { effect } from '@preact/signals';
import { data, hasGame, S, version } from '../store';
import { Btn } from './components';
import { visitHeld } from './tutorial';
import { stripFit, StripChip } from './racketlist';
import { StripCanvas } from './strips/StripCanvas';
import { stripsUsable } from './strips/atlas';
import { sceneView } from './uistate';

/** A visitor is in the office (or on the phone) waiting for an answer. Visits only ever open over the office, so
 *  while one is open the scene shows the office and OPERATION waits. */
export function visitOpen(): boolean {
  return hasGame() && !!S().visits.current && !visitHeld();
}

export function SceneToggle({ floating }: { floating?: boolean }) {
  if (!stripsUsable()) return null;
  const busy = visitOpen();
  const v = busy ? 'office' : sceneView.value;
  return (
    <div class={`scene-toggle${floating ? ' floating' : ''}`} role="group" aria-label={t('scene.view')}>
      {(['office', 'operation'] as const).map((k) => (
        <Btn
          id={`scene-${k}`}
          class={v === k ? 'gold' : 'navy'}
          pressed={v === k}
          disabled={k === 'operation' && busy}
          why={t('scene.visit_first')}
          tip={t(`tip.scene.${k}`)}
          onClick={() => (sceneView.value = k)}
        >
          {t(`scene.${k}`)}
        </Btn>
      ))}
    </div>
  );
}

let watching = false;
/** When a visit starts (or is already waiting) while the player looks at the Operation, go back to the office:
 *  the dialogue is never drawn over the strips. */
export function watchVisitsForScene(): void {
  if (watching) return;
  watching = true;
  effect(() => {
    void version.value;
    if (sceneView.peek() === 'operation' && visitOpen()) sceneView.value = 'office';
  });
}

export function OperationView() {
  const s = S();
  const econ = computeEconomy(s, data);
  // Same selector as the cash panel, so the two "+$/s" can never disagree.
  const inc = incomeSummary(econ, data);
  const owned = [...econ.rows].filter((r) => r.owned > 0).sort((a, b) => a.def.baseCost - b.def.baseCost);
  const fit = stripFit();
  return (
    <div class="operation" id="operation">
      <div class="op-head">
        <span class="h-title">{t('op.title')}</span>
        <GuideButton page="operation" />
        <span class="op-income" id="op-income">
          {t(inc.copies === 1 ? 'op.income_one' : 'op.income', {
            rate: perSec(inc.incomePerSec, true),
            n: inc.copies,
          })}
        </span>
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
              fit={fit}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

/** What the scene area shows on the Desk: the office (where hustle clicks work) or the operation. */
export function showingOperation(): boolean {
  return sceneView.value === 'operation' && stripsUsable() && !visitOpen();
}
