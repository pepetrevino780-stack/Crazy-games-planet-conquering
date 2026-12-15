// The Desk (SPEC §15.1/§15.2): the scene area (office or operation), visit dialogue, cash, news and the racket list.
import { computeEconomy, incomeSummary } from '../sim/economy';
import { offerAvailable, offerCashCost } from '../sim/offers';
import { L, money, perSec, t } from '../i18n';
import { data, dispatch, S, sim } from '../store';
import { adsEnabled, rewardedAd } from '../platform';
import { Btn, Icon, VideoTag } from './components';
import { layout, viewport } from './layout';
import { Stage } from './Stage';
import { modals, newsFresh, openModal, story, toast, visitDocked } from './uistate';
import { SceneVisit, VisitPanel, visitDockKey } from './visit';
import { BusinessList } from './racketlist';
import { OperationView, SceneToggle, showingOperation } from './operation';
import { GoalsChip } from './goals';
import { tutorialActive, visitHeld } from './tutorial';
import { signal } from '@preact/signals';

function streakLeft(): number | null {
  const { s } = sim();
  const boost = s.boosts.find((b) => b.id === 'hot_streak');
  if (!boost) return null;
  return Math.max(0, Math.ceil((boost.untilMs - s.clock.activeMs) / 1000));
}

/** Active-boost chip, pinned in the cash panel's corner so it never pushes anything. */
function StreakChip() {
  const left = streakLeft();
  if (left === null) return null;
  return (
    <span class="streak-chip">
      {t('offer.hot_on', { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` })}
    </span>
  );
}

export function CashPanel({ compact }: { compact?: boolean }) {
  const s = S();
  // Same selector as the Operation header: the "+$/s" here and there is always one number.
  const inc = incomeSummary(computeEconomy(s, data), data);
  const costs = inc.costsPerSec > 0 ? `−${perSec(inc.costsPerSec)}` : perSec(0);
  return (
    <div class={`px-panel felt cash${compact ? ' compact' : ''}`} id="cash">
      {!compact && <Icon k="meter_cash" />}
      <div class="grow col" style={{ gap: '4px' }}>
        <div class="big num" data-tip={t('tip.cash')}>
          {money(s.cash)}
        </div>
        <div class="cash-line">
          <span class="rate" id="cash-income" data-tip={t('cash.income_tip', { net: perSec(inc.netPerSec) })}>
            {perSec(inc.incomePerSec, true)}
          </span>
          <span
            // Red when wages eat more than the rackets bring in: the cash is shrinking.
            class={`wages${inc.netPerSec < 0 ? ' neg' : ''}`}
            id="cash-wages"
            data-tip={t('cash.wages_tip', { wages: money(inc.wagesPerDay), upkeep: money(inc.upkeepPerDay) })}
          >
            {t('cash.wages', { rate: costs })}
          </span>
        </div>
      </div>
      <StreakChip />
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
      data-tip={t('tip.news')}
      onClick={() => openModal({ kind: 'news' })}
    >
      <div class="paper">{t('news.paper')}</div>
      <div class="headline">{latest ? L(latest.text) : t('news.empty')}</div>
    </button>
  );
}

/** Offers dismissed with ✕ stay away for this long (active play time). */
const OFFER_SNOOZE_MS = 5 * 60_000;
const snoozedUntil = signal(0);

/**
 * Optional offers (the hot streak) ride at the top of the toast stack (toasts.tsx): never on the desk where the
 * player hustles, and the racket list never moves under the player's finger. Ads only show the video button when
 * they can play; the cash price is always there.
 */
export function OfferToast() {
  const { s, ctx } = sim();
  if (tutorialActive() || s.clock.activeMs < snoozedUntil.value) return null;
  if (!offerAvailable(s, ctx, 'hotStreak') || computeEconomy(s, data).gross <= 0) return null;
  // Never on top of a decision (a visit, a place encounter, a modal, a story panel) or next to the tip-off.
  if (s.visits.current || s.places.encounter || modals.value.length || story.value || s.retention?.tipoff)
    return null;
  const cost = offerCashCost(s, ctx, 'hotStreak');
  const hs = data.economy.rewarded.hotStreak;
  return (
    <div class="offer-toast px-panel" id="offer-hot" role="status">
      {/* One row (title, then the buttons) so the offer and two toasts still fit above the desk. */}
      <span class="offer-title">{t('offer.hot', { mult: hs.mult, minutes: hs.minutes })}</span>
      <div class="offer-btns">
        {adsEnabled() && (
          <Btn
            class="gold"
            tip={t('tip.hot_watch')}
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
          why={t('why.need', { amount: money(cost) })}
          tip={t('tip.hot_cash')}
          onClick={() => dispatch({ type: 'acceptOffer', offer: 'hotStreak', viaAd: false })}
        >
          {money(cost)}
        </Btn>
        <button
          class="px-btn ghost close"
          aria-label={t('ui.close')}
          data-tip={t('tip.hot_close')}
          onClick={() => (snoozedUntil.value = s.clock.activeMs + OFFER_SNOOZE_MS)}
        >
          ✕
        </button>
      </div>
    </div>
  );
}

/** The scene area: the office (where hustle clicks land) or the operation; the goals chip rides on top. */
function SceneArea({ portrait }: { portrait?: boolean }) {
  const op = showingOperation();
  return (
    <div
      class={`stage${op ? ' op-on' : ''}`}
      style={portrait ? { aspectRatio: '384 / 280', flex: 'none' } : undefined}
    >
      {op ? (
        <OperationView />
      ) : (
        <>
          <Stage which="office" />
          <SceneToggle floating />
        </>
      )}
      <GoalsChip />
    </div>
  );
}

export function Desk() {
  const s = S();
  const lo = layout.value;
  // During the first tutorial steps the first visitor waits; the panel shows at the Visitors step.
  const v = visitHeld() ? null : s.visits.current;
  const card = v ? data.card.get(v.cardId) : undefined;
  const scene = !!card?.scene;
  if (lo === 'portrait') {
    return (
      <div class="main">
        <SceneArea portrait />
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
  // Short landscape always, and a landscape office too small for this card under the visitor (visit.tsx).
  void viewport.value; // a resize re-tries a docked visit in the office
  const inColumn = short || (!!v && visitDocked.value === visitDockKey(v));
  return (
    <div class="main">
      <div class="landscape-left">
        <SceneArea />
        {v && !scene && !inColumn && <VisitPanel target="office" overlay />}
      </div>
      <div class="right-col">
        <CashPanel compact={short} />
        {inColumn && v && !scene ? (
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
