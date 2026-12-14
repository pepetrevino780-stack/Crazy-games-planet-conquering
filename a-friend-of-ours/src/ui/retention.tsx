// Engagement pieces (docs/RETENTION.md): the tip-off messenger (A1), the fuller "While you were away" (A2), the rest
// point (A4), the break nudge (A6). All numbers come from data/retention.json. None of these ever costs the player
// anything for being away: they report, offer and suggest; they never punish.
import { signal } from '@preact/signals';
import type { OfflineReport } from '../sim/offline';
import { awayRules, projectAway } from '../sim/offline';
import { greaseCost, tipoffPatienceMs, tipoffWaitedMs } from '../sim/tipoff';
import { computeEconomy, nextUpgradeCost } from '../sim/economy';
import { openGoals } from '../sim/goals';
import { L, money, t } from '../i18n';
import { data, dispatch, S, save, sim } from '../store';
import { Btn, Modal } from './components';
import { closeModal, modals, openModal, story, toast } from './uistate';
import { tutorialActive } from './tutorial';
import { chipGoal, Bar } from './goals';

const pct = (x: number) => Math.round(x * 100);
const agencyName = (a: string) => L(data.agency.get(a as 'cops')?.name) || a;
const bizName = (id: string) => L(data.business.get(id)?.name) || id;

function fmtTime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h ? t('time.hm', { h, m }) : t('time.m', { m: Math.max(1, m) });
}

/** Nothing else is asking for the player's attention (tutorial, a modal, a story panel). */
function quiet(): boolean {
  return !tutorialActive() && modals.value.length === 0 && !story.value;
}

/** A1: the messenger. Time-limited, never a trap: letting it ride (or letting it leave) changes nothing. */
export function TipoffPanel() {
  const { s, ctx } = sim();
  const tp = s.retention?.tipoff;
  if (!tp || !quiet()) return null;
  const T = data.retention.tipoff;
  const cost = greaseCost(s, ctx);
  const left = Math.max(0, 1 - tipoffWaitedMs(s, tp) / tipoffPatienceMs(s, ctx));
  const business = bizName(tp.businessId);
  return (
    <div class="offer-toast tipoff px-panel" id="tipoff" role="status">
      <div class="tip-col">
        <span class="offer-title">{t('tipoff.title')}</span>
        <span class="tip-text">{t('tipoff.text', { agency: agencyName(tp.agency), business })}</span>
        <div class="timer" aria-hidden="true">
          <div style={{ width: `${left * 100}%` }} />
        </div>
      </div>
      <div class="offer-btns">
        <Btn
          class="gold"
          id="tipoff-lielow"
          tip={t('tipoff.lie_low_tip', {
            business,
            minutes: T.lieLow.closeMinutes,
            drop: T.lieLow.suspicionDrop,
          })}
          onClick={() => answer('lieLow', business)}
        >
          {t('tipoff.lie_low', { minutes: T.lieLow.closeMinutes })}
        </Btn>
        <Btn
          class="navy"
          id="tipoff-grease"
          disabled={s.cash < cost}
          why={t('why.need', { amount: money(cost) })}
          tip={t('tipoff.grease_tip', { drop: T.grease.suspicionDrop })}
          onClick={() => answer('grease', business)}
        >
          {t('tipoff.grease', { cost: money(cost) })}
        </Btn>
        <button
          class="px-btn ghost close"
          id="tipoff-ignore"
          aria-label={t('tipoff.ignore')}
          data-tip={t('tipoff.ignore_tip')}
          onClick={() => dispatch({ type: 'answerTipoff', choice: 'ignore' })}
        >
          ✕
        </button>
      </div>
    </div>
  );
}

function answer(choice: 'lieLow' | 'grease', business: string): void {
  if (dispatch({ type: 'answerTipoff', choice })) toast(t(`tipoff.done_${choice}`, { business }), 'good');
}

/** A2: what happened while the player was gone, and what is waiting for them. */
export function AwayDetails({ r }: { r: OfflineReport }) {
  const s = S();
  const cap = r.capSeconds ?? data.economy.offline.capHours * 3600;
  const eff = r.efficiency ?? data.economy.offline.efficiency;
  const next = openGoals(s, data, 1)[0];
  const goal = chipGoal(s);
  const ups = computeEconomy(s, data).rows.filter((row) => {
    const c = nextUpgradeCost(s, data, row.def.id);
    return c !== null && c <= s.cash;
  }).length;
  const B = data.retention.bookkeeper;
  return (
    <div class="col away-details" style={{ gap: '6px' }}>
      <div class="dim">
        {t('away.counted', { time: fmtTime(Math.min(r.seconds, cap)), cap: fmtTime(cap) })}
      </div>
      <Bar value={r.seconds / cap} />
      <div>{t(r.bookkeeper ? 'away.kept_bookkeeper' : 'away.kept', { pct: pct(eff) })}</div>
      {(r.heat ?? []).map((h) => (
        <div class={h.after < h.before ? 'good-t' : 'bad-t'}>
          {t('away.heat', {
            agency: agencyName(h.agency),
            before: Math.round(h.before),
            after: Math.round(h.after),
          })}
        </div>
      ))}
      {r.anxiety && Math.round(r.anxiety.before) !== Math.round(r.anxiety.after) && (
        <div class="good-t">
          {t('away.anxiety', { before: Math.round(r.anxiety.before), after: Math.round(r.anxiety.after) })}
        </div>
      )}
      <div class="dim">{t('away.safe')}</div>
      {goal && (
        <>
          <div>{t('away.next', { goal })}</div>
          {next && <Bar value={next.have / next.need} near={data.retention.progress.nearPct} />}
        </>
      )}
      {(s.visits.current || ups > 0) && <div class="h-title">{t('away.waiting')}</div>}
      {s.visits.current && <div>{t('away.waiting_visitor')}</div>}
      {ups > 0 && <div>{t('away.waiting_upgrades', { n: ups })}</div>}
      {!r.bookkeeper && (
        <div class="dim">{t('away.bookkeeper_hint', { pct: pct(B.offlineEfficiency), h: B.capHours })}</div>
      )}
    </div>
  );
}

/** A4: the rest point. Shows what time away is worth, then saves; it is never an ad break. */
export function RestModal() {
  const s = S();
  const rules = awayRules(s, data);
  const B = data.retention.bookkeeper;
  return (
    <Modal
      title={t('rest.title')}
      onClose={() => closeModal()}
      foot={
        <>
          <Btn class="navy" id="rest-keep" tip={t('rest.keep')} onClick={() => closeModal()}>
            {t('rest.keep')}
          </Btn>
          <Btn
            class="gold"
            id="rest-take"
            tip={t('rest.tip')}
            onClick={() => {
              save();
              closeModal();
              toast(t('rest.saved'), 'good');
            }}
          >
            {t('rest.take')}
          </Btn>
        </>
      }
    >
      <div>{t('rest.text')}</div>
      {data.retention.restPoint.projectHours.map((h) => (
        <div class="num gold-t">{t('rest.row', { h, amount: money(projectAway(s, data, h)) })}</div>
      ))}
      <div class="dim">{t('rest.rules', { pct: pct(rules.efficiency), cap: rules.capHours })}</div>
      {!rules.bookkeeper && (
        <div class="dim">{t('away.bookkeeper_hint', { pct: pct(B.offlineEfficiency), h: B.capHours })}</div>
      )}
    </Modal>
  );
}

/** The "Take a break" button for week summaries, the chapter end and the break nudge. */
export function RestButton({ before }: { before?: () => void }) {
  return (
    <Btn
      class="navy"
      id="btn-rest"
      tip={t('rest.tip')}
      onClick={() => {
        before?.();
        openModal({ kind: 'rest' });
      }}
    >
      {t('rest.take')}
    </Btn>
  );
}

// A6: a session is the play since the game was opened or the player came back from time away.
let sessionStartMs = -1;
const nudgeSnoozedUntil = signal(0);

/** Restarts the break-nudge clock (the store calls it on load and on return from time away). */
export function markSession(activeMs: number): void {
  sessionStartMs = activeMs;
  nudgeSnoozedUntil.value = 0;
}

export function BreakNudge() {
  const s = S();
  const N = data.retention.breakNudge;
  const at = s.clock.activeMs;
  if (sessionStartMs < 0 || sessionStartMs > at) sessionStartMs = at; // first look, or a new game
  const minutes = Math.floor((at - sessionStartMs) / 60000);
  if (minutes < N.afterMinutes || at < nudgeSnoozedUntil.value || !quiet() || s.retention?.tipoff)
    return null;
  return (
    <div class="offer-toast nudge px-panel" id="break-nudge" role="status">
      <span class="offer-title">{t('nudge.text', { m: minutes })}</span>
      <div class="offer-btns">
        <RestButton before={() => (nudgeSnoozedUntil.value = at + N.snoozeMinutes * 60000)} />
        <Btn
          class="gold"
          id="nudge-keep"
          tip={t('nudge.keep_tip', { m: N.snoozeMinutes })}
          onClick={() => (nudgeSnoozedUntil.value = at + N.snoozeMinutes * 60000)}
        >
          {t('rest.keep')}
        </Btn>
      </div>
    </div>
  );
}
