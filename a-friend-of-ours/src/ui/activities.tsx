// Coping activities (SPEC §6.4, §12): reachable from places on the map and from HQ.
import { L, money, t } from '../i18n';
import { activityBlockReason, activityPrice, activityUnlocked } from '../sim/lifestyle';
import { computeEconomy } from '../sim/economy';
import { data, dispatch, S } from '../store';
import { Icon } from './components';

export function ActivityButton({ id }: { id: string }) {
  const s = S();
  const a = data.activity.get(id);
  if (!a) return null;
  const net = computeEconomy(s, data).netPerSec;
  const reason = activityBlockReason(s, data, id, net);
  const price = activityPrice(s, data, a, net);
  return (
    <div class={`biz${reason === 'locked' ? ' locked' : ''}`}>
      <Icon k={a.icon} />
      <div class="grow">
        <div class="name">{L(a.name)}</div>
        <div class="meta">
          {t('activity.anxiety', { n: a.anxiety })}
          {reason && reason !== 'cash' ? <span class="closed"> · {t(`activity.${reason}`)}</span> : null}
        </div>
      </div>
      <button
        class="px-btn buy gold"
        disabled={!!reason}
        onClick={() => dispatch({ type: 'doActivity', id })}
      >
        {reason === 'locked' ? t('ui.locked') : price > 0 ? money(price) : t('ui.go')}
      </button>
    </div>
  );
}

export function ActivityList() {
  const s = S();
  return (
    <div class="col" style={{ gap: '4px' }}>
      {data.lifestyle.activities
        .filter((a) => activityUnlocked(s, data, a) || !a.unlock.flag)
        .map((a) => (
          <ActivityButton id={a.id} />
        ))}
    </div>
  );
}
