// The Earner picker (0.4.0 §5): every racket type you own, with what this Earner would add there, so the best
// spot is obvious. "Best money" is where a new hire goes; "Least heat" is the coolest racket that still pays.
// Moving is free. The numbers come from sim/earners.ts, which measures the real economy.
import { earnerGain, earnerOptions, type EarnerOption } from '../sim/earners';
import { npcName } from '../sim/helpers';
import { L, perSec, t } from '../i18n';
import { data, dispatch, S } from '../store';
import { Btn, Icon, Modal } from './components';
import { heatDots } from './racketlist';
import { closeModal, openModal } from './uistate';

function boostPct(): number {
  return Math.round((Number(data.role.get('earner')?.effect.assignBusinessIncomeMult ?? 1.25) - 1) * 100);
}

function OptionRow({ o, npcId, name }: { o: EarnerOption; npcId: string; name: string }) {
  const def = data.business.get(o.id);
  if (!def) return null;
  const racket = L(def.name);
  const gain = perSec(o.gain);
  const tip = t('tip.earner.row', {
    racket,
    owned: o.owned,
    perSec: perSec(o.perSec),
    name,
    gain,
    perLot: perSec(o.perLot),
    heat: heatDots(def),
  });
  return (
    <div class={`biz earner-opt${o.current ? ' current' : ''}`} data-tip={tip}>
      <Icon k={`biz_${o.id}`} />
      <div class="grow col" style={{ gap: '2px' }}>
        <div class="name">
          {racket}
          {o.best && (
            <span class="tag gold-tag" data-tip={t('tip.earner.best', { name })}>
              {t('earner.best')}
            </span>
          )}
          {o.leastHeat && (
            <span class="tag cool-tag" data-tip={t('tip.earner.least_heat', { name })}>
              {t('earner.least_heat')}
            </span>
          )}
        </div>
        <div class="meta">
          {t('earner.row_now', { owned: o.owned, perSec: perSec(o.perSec) })} ·{' '}
          <span class="good">{t('earner.row_gain', { gain, name })}</span>
        </div>
        <div class="meta">
          {t('earner.row_lot', { perLot: perSec(o.perLot) })} · {heatDots(def)}
        </div>
      </div>
      {o.current ? (
        <span class="tag">{t('earner.here')}</span>
      ) : (
        <Btn
          class="gold"
          tip={tip}
          onClick={() => {
            dispatch({ type: 'assignCrew', npcId, target: o.id });
            closeModal();
          }}
        >
          {t('earner.put')}
        </Btn>
      )}
    </div>
  );
}

export function EarnerPicker({ npcId }: { npcId: string }) {
  const s = S();
  const name = npcName(s, data, npcId);
  const opts = earnerOptions(s, data, npcId);
  return (
    <Modal title={t('earner.title', { name })} onClose={() => closeModal()} wide>
      <div class="dim">{t('earner.free', { pct: boostPct() })}</div>
      {opts.length ? (
        <div class="col" style={{ gap: '4px' }}>
          {opts.map((o) => (
            <OptionRow key={o.id} o={o} npcId={npcId} name={name} />
          ))}
        </div>
      ) : (
        <div class="dim">{t('earner.none')}</div>
      )}
    </Modal>
  );
}

/** On the Crew card: where this Earner works, what that adds, and a button to the picker. */
export function EarnerLine({ npcId }: { npcId: string }) {
  const s = S();
  const npc = s.npcs[npcId];
  const name = npcName(s, data, npcId);
  const racket = npc?.assignment ? L(data.business.get(npc.assignment)?.name) : '—';
  const gain = perSec(earnerGain(s, data, npcId));
  return (
    <div class="row earner-line">
      <span class="grow" data-tip={t('tip.earner.works', { name, racket, gain })}>
        {t('earner.works', { racket, gain })}
      </span>
      <Btn
        class="navy"
        tip={t('tip.earner.change', { name })}
        onClick={() => openModal({ kind: 'earner', npcId })}
      >
        {t('earner.change')}
      </Btn>
    </div>
  );
}
