// The Hustle row (0.4.0): pinned at the top of the racket list, store-bar look. Working the street yourself:
// $ per click now, the next tier, what it adds and what a click would pay after buying it.
import type { ClickUpgrade } from '../content/types';
import type { EconomySnapshot } from '../sim/economy';
import { clickValueAfter, nextClickUpgrade } from '../sim/hustle';
import { L, money, t } from '../i18n';
import { data, dispatch, S } from '../store';
import { Btn, Icon } from './components';

export function hustleEffect(u: ClickUpgrade): string {
  return u.effect.flat
    ? t('hustle.effect_flat', { amount: money(u.effect.flat) })
    : t('hustle.effect_pct', { n: Math.round((u.effect.pct ?? 0) * 100) });
}

export function HustleRow({ econ }: { econ: EconomySnapshot }) {
  const s = S();
  const next = nextClickUpgrade(s, data);
  const after = next ? clickValueAfter(s, data, next, econ.gross) : econ.clickValue;
  const done = data.economy.click.upgrades.length - (next ? data.economy.click.upgrades.indexOf(next) : 0);
  return (
    <div class="store-bar hustle-row" id="hustle-row">
      <span data-tip={t('tip.hustle', { amount: money(econ.clickValue) })}>
        <Icon k="meter_cash" />
      </span>
      <div class="name-col" data-tip={t('tip.hustle', { amount: money(econ.clickValue) })}>
        <div class="name">
          {t('hustle.title')}{' '}
          <span class="hustle-per">{t('hustle.per_click', { amount: money(econ.clickValue) })}</span>
        </div>
        <div class="meta">
          {next
            ? t('hustle.next', { name: L(next.name), effect: hustleEffect(next), after: money(after) })
            : t('hustle.all', { n: done })}
        </div>
      </div>
      {next && (
        <Btn
          class="buy gold"
          disabled={s.cash < next.cost}
          why={t('why.need', { amount: money(next.cost) })}
          tip={`${L(next.name)}: ${L(next.desc)}\n${t('tip.hustle_buy', { effect: hustleEffect(next), after: money(after) })}`}
          onClick={() => dispatch({ type: 'buyClickUpgrade', id: next.id })}
        >
          <span class="lbl">{t('biz.buy')}</span>
          <span class="cost">{money(next.cost)}</span>
        </Btn>
      )}
    </div>
  );
}
