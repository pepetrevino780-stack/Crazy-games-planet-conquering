// Goals (SPEC §13.6): a small chip on the Desk with the next short goal; tap it for the panel with the story goal,
// the next rank and how far along it you are, and the next few short goals.
import { effect } from '@preact/signals';
import type { GoalDef } from '../content/types';
import type { GameState } from '../sim/state';
import { currentBeat } from '../sim/chapters';
import { goalProgress, openGoals, type GoalProgress } from '../sim/goals';
import { nextRankGate } from '../sim/ranks';
import { stageName } from './officerepairs';
import { L, money, t } from '../i18n';
import { data, hasGame, S, version } from '../store';
import { sfx } from '../audio';
import { rankGoal } from './locks';
import { openModal, toast } from './uistate';

/** Kinds whose first step reads better in its own words ("Hire your first crew member", not "… 1 people"). */
const FIRST_WORDS = new Set(['visits', 'upgrades', 'crew', 'blocks']);

export function goalText(g: GoalDef): string {
  const name = g.biz ? L(data.business.get(g.biz)?.name) : '';
  if (g.kind === 'lifetime') return t('goal.lifetime', { amount: money(g.n) });
  if (g.kind === 'rank') return rankGoal(g.n);
  if (g.n === 1 && FIRST_WORDS.has(g.kind)) return t(`goal.${g.kind}_one`);
  return t(`goal.${g.kind}`, { n: g.n, name });
}

function progressText(p: GoalProgress): string {
  if (p.goal.kind === 'lifetime') return `${money(p.have)}/${money(p.need)}`;
  if (p.goal.kind === 'bribe' || p.goal.kind === 'rank') return '';
  return `${Math.floor(p.have)}/${p.need}`;
}

/** The one "what next" line: the next short goal, else the story goal. The chip and the goal toast both use it. */
export function chipGoal(s: GameState): string | null {
  const next = openGoals(s, data, 1)[0];
  if (next) return goalText(next.goal);
  const beat = currentBeat(s, data);
  return beat && !s.chapter.completed ? L(beat.goal) : null;
}

export function GoalsChip() {
  const s = S();
  const next = openGoals(s, data, 1)[0];
  const label = chipGoal(s) ?? t('goals.none');
  const prog = next ? progressText(next) : '';
  return (
    <button
      id="goals-chip"
      data-tip={t('tip.goals')}
      class="goals-chip"
      aria-label={`${t('goals.title')}: ${label}`}
      onClick={() => openModal({ kind: 'goals' })}
    >
      <span class="k">{t('goals.chip')}</span>
      <span class="v">{label}</span>
      {prog && <span class="p num">{prog}</span>}
      {next && next.need > 0 && (
        <span class="chip-bar">
          <Bar value={next.have / next.need} near={data.retention.progress.nearPct} />
        </span>
      )}
    </button>
  );
}

/** A progress bar; it turns gold (no animation) once past `near` (retention.json → progress.nearPct). */
export function Bar({ value, near }: { value: number; near?: number }) {
  return (
    <span class={`goal-bar${near !== undefined && value >= near ? ' near' : ''}`} aria-hidden="true">
      <span style={{ width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%` }} />
    </span>
  );
}

export function GoalsSheet() {
  const s = S();
  const beat = currentBeat(s, data);
  const gate = nextRankGate(s, data);
  const short = openGoals(s, data, 3);
  const parts: string[] = [];
  if (gate?.respect)
    parts.push(t('goals.respect', { have: Math.floor(gate.respect.have), need: gate.respect.need }));
  if (gate?.lifetime)
    parts.push(t('goals.earned', { have: money(gate.lifetime.have), need: money(gate.lifetime.need) }));
  if (gate?.blocks) parts.push(t('goals.blocks', { have: gate.blocks.have, need: gate.blocks.need }));
  if (gate?.office)
    parts.push(t('goals.office', { have: stageName(gate.office.have), need: stageName(gate.office.need) }));
  return (
    <div class="col goals-sheet" style={{ gap: '16px' }}>
      {beat && !s.chapter.completed && (
        <section>
          <div class="h-title">{t('goals.story')}</div>
          <div class="goal-line">{L(beat.goal)}</div>
        </section>
      )}
      <section>
        <div class="h-title">{t('goals.rank')}</div>
        {gate ? (
          <>
            <div class="goal-line">
              <b class="gold-t">{rankGoal(gate.gate.rank)}</b>: {parts.join(', ')}
            </div>
            <Bar value={gate.progress} />
          </>
        ) : (
          <div class="goal-line dim">{t('goals.rank_max')}</div>
        )}
      </section>
      <section>
        <div class="h-title">{t('goals.short')}</div>
        {short.length === 0 && <div class="goal-line dim">{t('goals.none')}</div>}
        {short.map((p) => (
          <div class="goal-item">
            <span class="goal-line">{goalText(p.goal)}</span>
            <span class="num">{progressText(p)}</span>
            <Bar value={p.have / p.need} />
          </div>
        ))}
      </section>
    </div>
  );
}

let watching = false;
/** A short toast when a goal is reached; loading a save or starting a game only sets the baseline. */
export function watchGoals(): void {
  if (watching) return;
  watching = true;
  let seen: unknown = null;
  let done = new Set<string>();
  effect(() => {
    void version.value;
    if (!hasGame()) return;
    const s = S();
    const now = new Set(data.chapters.goals.filter((g) => goalProgress(s, g).done).map((g) => g.id));
    if (s !== seen) {
      seen = s;
      done = now;
      return;
    }
    // One toast per update even if a big buy finishes several goals at once: a stack of toasts is noise.
    const fresh = data.chapters.goals.find((g) => now.has(g.id) && !done.has(g.id));
    if (fresh) {
      // "Next" is read from the same place as the Goals chip, so the toast and the chip always agree.
      const next = chipGoal(s);
      toast(
        next
          ? t('goals.done_next', { goal: goalText(fresh), next })
          : t('goals.done', { goal: goalText(fresh) }),
        'good',
      );
      sfx('coin');
    }
    done = now;
  });
}
