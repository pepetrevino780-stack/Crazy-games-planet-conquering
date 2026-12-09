// The Desk (SPEC §15.1/§15.2): office scene, visit dialogue, cash, news and the business list.
import type { BuyMode } from '../sim/economy';
import { computeEconomy, nextUpgradeCost, quoteBuy, type BizRow } from '../sim/economy';
import { offerAvailable, offerCashCost } from '../sim/offers';
import { calendarDate, chapterDef, currentBeat } from '../sim/chapters';
import { rankTitle } from '../sim/ranks';
import { L, money, rate, t } from '../i18n';
import { data, dispatch, S, sim } from '../store';
import { adsEnabled, rewardedAd } from '../platform';
import { Btn, Icon, VideoTag } from './components';
import { layout } from './layout';
import { Stage } from './Stage';
import { buyMode, newsFresh, openModal, rowFx, toast } from './uistate';
import { SceneVisit, VisitPanel } from './visit';
import { lang } from '../i18n';

export function lockText(reason: string): string {
  const [kind, arg] = reason.split(':');
  if (kind === 'rank') {
    const s = S();
    const f = data.faction.get(s.player.factionId ?? 'ferro') ?? data.factions.factions[0];
    return t('lock.rank', { rank: L(f.ladder[Number(arg)]) });
  }
  if (kind === 'chapter') return t('lock.chapter', { chapter: arg });
  if (kind === 'faction') return t('lock.faction', { family: L(data.faction.get(arg as 'ferro')?.name) });
  if (kind === 'lots') return t('lock.lots');
  if (kind === 'cash') return t('lock.cash');
  return t('lock.story');
}

function HotStreak() {
  const { s, ctx } = sim();
  const boost = s.boosts.find((b) => b.id === 'hot_streak');
  if (boost) {
    const left = Math.max(0, Math.ceil((boost.untilMs - s.clock.activeMs) / 1000));
    return (
      <div class="tag" style={{ color: 'var(--gold)' }}>
        {t('offer.hot_on', { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` })}
      </div>
    );
  }
  // Only worth offering once something is earning.
  if (!offerAvailable(s, ctx, 'hotStreak') || computeEconomy(s, data).gross <= 0) return null;
  const cost = offerCashCost(s, ctx, 'hotStreak');
  return (
    <div class="row wrap" style={{ gap: '4px' }}>
      <span class="dim" style={{ fontSize: '1rem' }}>
        {t('offer.hot', {
          mult: data.economy.rewarded.hotStreak.mult,
          minutes: data.economy.rewarded.hotStreak.minutes,
        })}
      </span>
      {adsEnabled() && (
        <Btn
          class="navy"
          onClick={async () => {
            const ok = await rewardedAd();
            if (ok) dispatch({ type: 'acceptOffer', offer: 'hotStreak', viaAd: true });
            else toast(t('ad.unavailable'));
          }}
        >
          <VideoTag /> {t('offer.watch')}
        </Btn>
      )}
      <Btn
        class="navy"
        disabled={s.cash < cost}
        onClick={() => dispatch({ type: 'acceptOffer', offer: 'hotStreak', viaAd: false })}
      >
        {money(cost)}
      </Btn>
    </div>
  );
}

export function CashPanel({ compact }: { compact?: boolean }) {
  const s = S();
  const econ = computeEconomy(s, data);
  const ch = chapterDef(s, data);
  const beat = currentBeat(s, data);
  return (
    <div class="px-panel felt cash" id="cash">
      {!compact && <Icon k="meter_cash" />}
      <div class="grow col" style={{ gap: '2px' }}>
        <div class="big num">{money(s.cash)}</div>
        <div class={`rate${econ.netPerSec < 0 ? ' neg' : ''}`}>
          {rate(econ.netPerSec)} · {t('cash.wages', { amount: money(econ.wagesPerDay + econ.upkeepPerDay) })}
        </div>
        {!compact && (
          <div style={{ fontSize: '1.05rem' }}>
            <span class="gold-t">{L(rankTitle(s, data))}</span>
            <span class="dim"> · {calendarDate(s.clock.day, ch?.year ?? 1972, lang.value)}</span>
          </div>
        )}
        {!compact && beat && !s.chapter.completed && (
          <div style={{ fontSize: '1.05rem' }} title={L(beat.title)}>
            <span class="dim">{t('cash.goal')} </span>
            {L(beat.goal)}
          </div>
        )}
        <HotStreak />
      </div>
    </div>
  );
}

export function NewsBox() {
  const s = S();
  const latest = s.news[0];
  return (
    <button
      class={`news${newsFresh.value ? ' fresh' : ''}`}
      key={newsFresh.value}
      id="news"
      onClick={() => openModal({ kind: 'news' })}
    >
      <div class="paper">{t('news.paper')}</div>
      <div class="headline">{latest ? L(latest.text) : t('news.empty')}</div>
    </button>
  );
}

const MODES: BuyMode[] = [1, 10, 'max'];

function BizRowView({ row }: { row: BizRow }) {
  const s = S();
  const mode = buyMode.value;
  const q = quoteBuy(s, data, row.def.id, mode);
  const fx = rowFx.value[row.def.id];
  const fresh = fx && Date.now() - fx.at < 600 && fx.kind === 'buy';
  const closedNow = row.closed > 0 && (s.businesses[row.def.id]?.closedUntilMs ?? 0) > s.clock.activeMs;
  const upCost = nextUpgradeCost(s, data, row.def.id);
  if (!row.unlocked) {
    return (
      <div class="biz locked">
        <Icon k={`biz_${row.def.id}`} />
        <div class="grow">
          <div class="name">{L(row.def.name)}</div>
          <div class="meta">{lockText(row.lockReason ?? '')}</div>
        </div>
        <button class="px-btn buy" disabled>
          {t('ui.locked')}
        </button>
      </div>
    );
  }
  const perUnit = row.def.baseIncome * row.mult * Math.pow(data.economy.upgrade.incomeMult, row.upgrades);
  return (
    <div class={`biz${fresh ? ' flash' : ''}`} id={`biz-${row.def.id}`}>
      <Icon k={`biz_${row.def.id}`} />
      <div class="grow">
        <div class="name">{L(row.def.name)}</div>
        <div class="meta">
          {t('biz.owned', { n: row.owned })} ·{' '}
          {row.owned ? rate(row.gross) : `${rate(perUnit)} ${t('biz.each')}`}
          {row.closed > 0 && <span class="closed"> · {t('biz.closed_n', { n: row.closed })}</span>}
          {row.shuttered > 0 && <span class="closed"> · {t('biz.shuttered_n', { n: row.shuttered })}</span>}
        </div>
      </div>
      {closedNow && <span class="stamp">{t('biz.closed')}</span>}
      {upCost !== null && (
        <button
          class="px-btn upg gold"
          title={t('biz.upgrade', { cost: money(upCost) })}
          disabled={s.cash < upCost}
          onClick={() => dispatch({ type: 'buyUpgrade', id: row.def.id })}
        >
          ×{data.economy.upgrade.incomeMult}
          <br />
          {money(upCost)}
        </button>
      )}
      <button
        class={`px-btn buy${q.reason ? '' : ' gold'}`}
        disabled={!!q.reason}
        title={q.reason === 'lots' ? t('lock.lots') : undefined}
        onClick={() => dispatch({ type: 'buyBusiness', id: row.def.id, mode })}
      >
        <span class="col" style={{ gap: '2px', alignItems: 'center' }}>
          <span>
            {t('biz.buy')}
            {q.count > 1 ? ` ×${q.count}` : ''}
          </span>
          <span>{q.reason === 'lots' ? t('biz.no_lots') : money(q.cost)}</span>
        </span>
      </button>
    </div>
  );
}

function visibleRows(rows: BizRow[]): BizRow[] {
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
      <button
        class="px-btn buy gold"
        disabled={s.cash < next.cost}
        onClick={() => dispatch({ type: 'buyClickUpgrade', id: next.id })}
      >
        <span class="col" style={{ gap: '2px', alignItems: 'center' }}>
          <span>{t('biz.buy')}</span>
          <span>{money(next.cost)}</span>
        </span>
      </button>
    </div>
  );
}

export function BusinessList() {
  const s = S();
  const econ = computeEconomy(s, data);
  // Rackets in price order (the sim's order), forbidden/faction rows filtered.
  const rows = visibleRows([...econ.rows].sort((a, b) => a.def.baseCost - b.def.baseCost));
  return (
    <div class="col" style={{ gap: '4px', minHeight: 0, flex: 1 }}>
      <div class="biz-head">
        <span class="h-title">
          {t('biz.title')}{' '}
          <span class="dim" style={{ fontFamily: 'var(--body)', fontSize: '1rem', textTransform: 'none' }}>
            {t('biz.lots', { used: econ.lotsUsed, cap: econ.capacity })}
          </span>
        </span>
        <div class="mode-toggle">
          {MODES.map((m) => (
            <button
              class={`px-btn ${buyMode.value === m ? 'gold' : 'navy'}`}
              onClick={() => (buyMode.value = m)}
            >
              {m === 'max' ? t('biz.max') : `×${m}`}
            </button>
          ))}
        </div>
      </div>
      <div class="biz-list scroll">
        {rows.map((r) => (
          <BizRowView key={r.def.id} row={r} />
        ))}
        <ClickUpgrades />
      </div>
    </div>
  );
}

export function Desk() {
  const s = S();
  const lo = layout.value;
  const v = s.visits.current;
  const card = v ? data.card.get(v.cardId) : undefined;
  const scene = !!card?.scene;
  if (lo === 'portrait') {
    return (
      <div class="main">
        <div class="stage" style={{ aspectRatio: '384 / 280', flex: 'none' }}>
          <Stage which="office" />
        </div>
        {v && !scene && <VisitPanel target="office" />}
        <div class="cash-news">
          <CashPanel compact />
          <NewsBox />
        </div>
        <BusinessList />
        {scene && <SceneVisit target="office" />}
      </div>
    );
  }
  const short = lo === 'short';
  return (
    <div class="main">
      <div class="landscape-left">
        <div class="stage">
          <Stage which="office" />
        </div>
        {v && !scene && !short && <VisitPanel target="office" overlay />}
      </div>
      <div class="right-col">
        <CashPanel compact={short} />
        {short && v && !scene ? (
          <div class="scroll" style={{ flex: 1, minHeight: 0 }}>
            <VisitPanel target="office" />
          </div>
        ) : (
          <>
            {!short && <NewsBox />}
            <BusinessList />
          </>
        )}
      </div>
      {scene && <SceneVisit target="office" />}
    </div>
  );
}
