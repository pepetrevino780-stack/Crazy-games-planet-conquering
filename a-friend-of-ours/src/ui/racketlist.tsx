// The racket list (SPEC §15.1 → docs/STRIPS.md): each racket is a store bar (icon, name, owned count, BUY with the
// next cost) over its street, where every owned copy stands as its own sprite. Locked rackets collapse to a dimmed
// bar that says why. If the strip art is missing, the plain icon rows from before come back.
import type { BuyMode, BizRow } from '../sim/economy';
import {
  computeEconomy,
  nextUpgradeAt,
  nextUpgradeCost,
  quoteBuy,
  rowIncome,
  upgradeThresholds,
} from '../sim/economy';
import { L, money, perSec, t } from '../i18n';
import { data, dispatch, S } from '../store';
import { Btn, Icon } from './components';
import { lockText, lockShort } from './locks';
import { buyMode, rowFx } from './uistate';
import { layout } from './layout';
import { meetFirst } from './guides';
import { useEffect } from 'preact/hooks';
import { StripCanvas } from './strips/StripCanvas';
import { frameStyle, stripAtlas, stripsUsable } from './strips/atlas';
import { FIT_FULL, FIT_SHORT, type StripFit } from './strips/placement';

const MODES: BuyMode[] = [1, 10, 'max'];

/** Why a BUY button cannot be pressed, in words the player can act on. */
export function buyWhy(reason: string | null, cost: number): string | undefined {
  if (!reason) return undefined;
  if (reason === 'cash') return t('why.need', { amount: money(cost) });
  if (reason === 'lots') return lockText('lots');
  return lockText(reason);
}

function perUnitIncome(row: BizRow): number {
  return row.def.baseIncome * row.mult * Math.pow(data.economy.upgrade.incomeMult, row.upgrades);
}

const HEAT = ['cops', 'vice', 'da'] as const;

/** Heat dots per agency from the racket's pressure (0: ○○○ … 3+: ●●●). */
function heatDots(def: BizRow['def']): string {
  return HEAT.map((a) => {
    const p = def.pressure[a] ?? 0;
    const n = p <= 0 ? 0 : p < 1 ? 1 : p < 3 ? 2 : 3;
    return `${t(`heat.${a}`)} ${'●'.repeat(n)}${'○'.repeat(3 - n)}`;
  }).join(' · ');
}

/** The racket tooltip: what it is, $/s per copy and per lot, its heat, and what opens it if locked. */
export function racketTip(row: BizRow): string {
  const each = perUnitIncome(row);
  const lines = [
    t(`biz.${row.def.id}.desc`),
    t('tip.biz.stats', { each: money(each), perLot: money(each / row.def.lots), heat: heatDots(row.def) }),
  ];
  if (!row.unlocked && row.lockReason) lines.push(t('tip.biz.unlock', { why: lockText(row.lockReason) }));
  return lines.join('\n');
}

/** "$2.5/s" for an owned racket (after skim, the same number the cash panel adds up), else "$1.1/s each". */
function incomeText(row: BizRow): string {
  return row.owned ? perSec(rowIncome(row)) : `${perSec(perUnitIncome(row))} ${t('biz.each')}`;
}

/** Milestone badge + multiplier + income: under the racket's name (store bar) and in the Operation labels. */
export function StripChip({ row }: { row: BizRow }) {
  const n = row.upgrades;
  const badge = n > 0 && stripAtlas ? stripAtlas.badges[Math.min(n, stripAtlas.badges.length) - 1] : null;
  const style = badge ? frameStyle(badge, 1) : null;
  return (
    <span class="strip-chip">
      {style && <span class="badge-sprite" style={style} aria-hidden="true" />}
      {n > 0 && <span class="gold-t">×{Math.pow(data.economy.upgrade.incomeMult, n)}</span>}
      <span>{incomeText(row)}</span>
      {row.closed > 0 && <span class="bad-t">{t('biz.closed_n', { n: row.closed })}</span>}
      {row.shuttered > 0 && <span class="bad-t">{t('biz.shuttered_n', { n: row.shuttered })}</span>}
    </span>
  );
}

/** A3: how far to the next ×2 milestone (1/10/25/50, +100 for the low tiers); gold when close, never animated. */
function X2Bar({ row }: { row: BizRow }) {
  const need = nextUpgradeAt(row.def, data, row.owned);
  if (need === null) return null;
  const prev = [0, ...upgradeThresholds(row.def, data)].filter((n) => n <= row.owned).pop() ?? 0;
  const v = (row.owned - prev) / (need - prev);
  const label = t('biz.next_x2', { have: row.owned, need });
  return (
    <span
      class={`x2-bar${v >= data.retention.progress.nearPct ? ' near' : ''}`}
      data-tip={label}
      aria-label={label}
    >
      <span style={{ width: `${Math.round(Math.min(1, v) * 100)}%` }} />
    </span>
  );
}

function closedNow(row: BizRow): boolean {
  const s = S();
  return row.closed > 0 && (s.businesses[row.def.id]?.closedUntilMs ?? 0) > s.clock.activeMs;
}

function UpgradeBtn({ row }: { row: BizRow }) {
  const s = S();
  const cost = nextUpgradeCost(s, data, row.def.id);
  if (cost === null) return null;
  return (
    <Btn
      class="upg gold"
      tip={`${t('biz.upgrade', { cost: money(cost) })}\n${t('tip.upgrade')}`}
      disabled={s.cash < cost}
      why={t('why.need', { amount: money(cost) })}
      onClick={() => dispatch({ type: 'buyUpgrade', id: row.def.id })}
    >
      ×{data.economy.upgrade.incomeMult}
      <span class="cost">{money(cost)}</span>
    </Btn>
  );
}

function BuyBtn({ row }: { row: BizRow }) {
  const s = S();
  const mode = buyMode.value;
  const q = quoteBuy(s, data, row.def.id, mode);
  useEffect(() => {
    if (q.reason === 'lots') meetFirst('lots');
  }, [q.reason]);
  return (
    <Btn
      class={`buy${q.reason ? '' : ' gold'}`}
      disabled={!!q.reason}
      why={buyWhy(q.reason, q.cost)}
      tip={racketTip(row)}
      onClick={() => dispatch({ type: 'buyBusiness', id: row.def.id, mode })}
    >
      <span class="lbl">
        {t('biz.buy')}
        {q.count > 1 ? ` ×${q.count}` : ''}
      </span>
      <span class="cost">{q.reason === 'lots' ? t('biz.no_lots') : money(q.cost)}</span>
    </Btn>
  );
}

function LockedBar({ row }: { row: BizRow }) {
  return (
    <div class="racket locked" id={`biz-${row.def.id}`}>
      <div class="store-bar" data-tip={racketTip(row)}>
        <Icon k={`biz_${row.def.id}`} />
        <span class="name">{L(row.def.name)}</span>
        <span class="lock" title={lockText(row.lockReason ?? '')}>
          {t('biz.locked_reason', { reason: lockShort(row.lockReason ?? '') })}
        </span>
      </div>
    </div>
  );
}

function RacketRow({ row, fit }: { row: BizRow; fit: StripFit }) {
  if (!row.unlocked) return <LockedBar row={row} />;
  const fx = rowFx.value[row.def.id];
  const fresh = fx && Date.now() - fx.at < 600 && fx.kind === 'buy';
  return (
    <div class={`racket${fresh ? ' bought' : ''}`} id={`biz-${row.def.id}`}>
      <div class="store-bar">
        <Icon k={`biz_${row.def.id}`} />
        {/* The income sits under the name, not on the street, so the first copy is never hidden. */}
        <div class="name-col" data-tip={racketTip(row)}>
          <span class="name">{L(row.def.name)}</span>
          <StripChip row={row} />
          <X2Bar row={row} />
        </div>
        <span class="owned num" data-owned={row.owned} data-tip={t('tip.owned')}>
          {row.owned}
        </span>
        <UpgradeBtn row={row} />
        <BuyBtn row={row} />
      </div>
      <StripCanvas
        id={row.def.id}
        owned={row.owned}
        inactive={row.closed + row.shuttered}
        board={closedNow(row)}
        fit={fit}
      />
    </div>
  );
}

/** The rows from before the strips: icon, name, owned and income on one line. */
function IconRow({ row }: { row: BizRow }) {
  if (!row.unlocked) return <LockedBar row={row} />;
  return (
    <div class="biz" id={`biz-${row.def.id}`}>
      <Icon k={`biz_${row.def.id}`} />
      <div class="grow">
        <div class="name">{L(row.def.name)}</div>
        <div class="meta">
          {t('biz.owned', { n: row.owned })} · {incomeText(row)}
          {row.closed > 0 && <span class="closed"> · {t('biz.closed_n', { n: row.closed })}</span>}
        </div>
      </div>
      {closedNow(row) && <span class="stamp">{t('biz.closed')}</span>}
      <UpgradeBtn row={row} />
      <BuyBtn row={row} />
    </div>
  );
}

export function visibleRows(rows: BizRow[]): BizRow[] {
  const s = S();
  return rows
    .filter((r) => {
      if (r.unlocked || r.owned) return true;
      const u = r.def.unlock;
      if (u.faction) return false; // other families' rackets never open for you
      if (r.def.forbidden) return false; // the forbidden racket arrives as a story offer
      return true;
    })
    .filter((r, i, arr) => {
      // Show at most two locked rows ahead, so the list teases without flooding (and Chapter 2 stays a teaser).
      if (r.unlocked || r.owned) return true;
      const lockedBefore = arr.slice(0, i).filter((x) => !x.unlocked && !x.owned).length;
      return lockedBefore < 2 || s.flags.show_all_rackets === true;
    });
}

function ClickUpgrades() {
  const s = S();
  const next = data.economy.click.upgrades.find((u) => !s.unlocked[`click:${u.id}`]);
  if (!next) return null;
  return (
    <div class="biz" id="click-upgrade">
      <Icon k="meter_cash" />
      <div class="grow">
        <div class="name">{L(next.name)}</div>
        <div class="meta">
          {next.effect.flat
            ? t('click.flat', { n: next.effect.flat })
            : t('click.pct', { n: Math.round((next.effect.pct ?? 0) * 100) })}
        </div>
      </div>
      <Btn
        class="buy gold"
        disabled={s.cash < next.cost}
        why={t('why.need', { amount: money(next.cost) })}
        tip={t('tip.click_upgrade', { name: L(next.name), effect: '' })}
        onClick={() => dispatch({ type: 'buyClickUpgrade', id: next.id })}
      >
        <span class="lbl">{t('biz.buy')}</span>
        <span class="cost">{money(next.cost)}</span>
      </Btn>
    </div>
  );
}

/** Streets are ×2 on desktops and phones (80 CSS px on a 1× screen); short landscape phones get a lower row. */
/** Rows are sized for ×2 on desktop and phones; only the short landscape layout (a phone on its side, under 500 px
 *  tall) lets the street drop to ×1 so more than one racket fits. */
export function stripFit(): StripFit {
  return layout.value === 'short' ? FIT_SHORT : FIT_FULL;
}

export function BusinessList() {
  const s = S();
  const econ = computeEconomy(s, data);
  const rows = visibleRows([...econ.rows].sort((a, b) => a.def.baseCost - b.def.baseCost));
  const strips = stripsUsable();
  const fit = stripFit();
  return (
    <div class="col racket-list-wrap" style={{ gap: '8px', minHeight: 0, flex: 1 }}>
      <div class="biz-head">
        <span class="h-title">
          {t('biz.title')}{' '}
          <span class="lots" data-tip={t('tip.lots')}>
            {t('biz.lots', { used: econ.lotsUsed, cap: econ.capacity })}
          </span>
        </span>
        <div class="mode-toggle">
          {MODES.map((m) => (
            <button
              data-tip={t(`tip.mode.${m}`)}
              class={`px-btn ${buyMode.value === m ? 'gold' : 'navy'}`}
              onClick={() => (buyMode.value = m)}
            >
              {m === 'max' ? t('biz.max') : `×${m}`}
            </button>
          ))}
        </div>
      </div>
      <div class={`biz-list scroll${strips ? ' strips' : ''}`}>
        {rows.map((r) =>
          strips ? <RacketRow key={r.def.id} row={r} fit={fit} /> : <IconRow key={r.def.id} row={r} />,
        )}
        <ClickUpgrades />
      </div>
    </div>
  );
}
