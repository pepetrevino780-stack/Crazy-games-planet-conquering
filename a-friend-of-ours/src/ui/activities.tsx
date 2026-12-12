// Coping activities (SPEC §6.4, §12) as a row: used by places on the City map. HQ shows them as cards.
import { L, money, t } from '../i18n';
import { activityBlockReason, activityPrice } from '../sim/lifestyle';
import { computeEconomy } from '../sim/economy';
import { data, dispatch, S } from '../store';
import { Btn, Icon } from './components';
import { activityWhy, signed } from './shopcards';

export function ActivityButton({ id }: { id: string }) {
  const s = S();
  const a = data.activity.get(id);
  if (!a) return null;
  const net = computeEconomy(s, data).netPerSec;
  const reason = activityBlockReason(s, data, id, net);
  const price = activityPrice(s, data, a, net);
  const why = activityWhy(a, reason);
  return (
    <div class={`biz${reason === 'locked' ? ' locked' : ''}`}>
      <Icon k={a.icon} />
      <div class="grow">
        <div class="name">{L(a.name)}</div>
        <div class="meta">
          {t('eff.anxiety', { n: signed(a.anxiety) })}
          {why ? <span class="closed"> · {why}</span> : null}
        </div>
      </div>
      <Btn
        class="buy gold"
        disabled={!!reason}
        why={why ?? t('why.need', { amount: money(price) })}
        onClick={() => dispatch({ type: 'doActivity', id })}
      >
        {reason === 'locked' ? t('ui.locked') : price > 0 ? money(price) : t('ui.go')}
      </Btn>
    </div>
  );
}
