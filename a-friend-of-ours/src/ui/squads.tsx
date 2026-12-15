// Muscle grades and squads on the Crew page (0.4.0 §11): the hire row with its odds (never the result), a card per
// squad with its members' faces, grade badges, chief, post and strength, and the grade line on each Muscle's card.
import type { GradeId } from '../content/types';
import { L, lang, money, t } from '../i18n';
import { blocksOwned } from '../sim/helpers';
import { hirePrice, hireGrowth, nextWage, roleCount, topDollarPrice } from '../sim/prices';
import {
  capoMaterial,
  gradeDef,
  hireOdds,
  maxSquads,
  memberStrength,
  squadActive,
  squadName,
  squadOf,
  squadStrength,
} from '../sim/squads';
import type { NpcState, Squad } from '../sim/state';
import { data, dispatch, S } from '../store';
import { Btn, Icon } from './components';
import { NpcFace } from './faces';
import { openModal } from './uistate';

const pct = (x: number) => Math.round(x * 100);
const mult = (x: number) => (Math.round(x * 100) / 100).toString();

/** "Regular 70% · Tough 25% · Heavy hitter 5%". */
export function oddsText(odds: readonly number[]): string {
  return data.crew.muscle.grades.map((g, i) => `${L(g.name)} ${pct(odds[i])}%`).join(' · ');
}

function gradeTip(id: GradeId | undefined): string {
  const g = gradeDef(data, id);
  return t('tip.grade', { grade: L(g.name), mult: mult(g.mult) });
}

export function GradeBadge({ grade }: { grade: GradeId | undefined }) {
  const g = gradeDef(data, grade);
  return (
    <span class={`tag grade grade-${g.id}`} data-tip={gradeTip(grade)}>
      {L(g.name)}
    </span>
  );
}

/** The Muscle row of the hire list: two ways to hire, the odds of each, the price and why it rose. */
export function MuscleHireRow() {
  const s = S();
  const role = data.role.get('muscle');
  if (!role) return null;
  const price = hirePrice(s, data, 'muscle');
  const top = topDollarPrice(s, data);
  const have = roleCount(s, 'muscle');
  const g = hireGrowth(data, 'muscle');
  const rose = have
    ? t('why.crew_rose', { n: have, role: L(role.name), g, w: data.economy.escalation.hire.wageGrowth })
    : t('why.crew_first', { role: L(role.name), g });
  const regular = oddsText(hireOdds(s, data, false));
  const best = oddsText(hireOdds(s, data, true));
  return (
    <div class="biz muscle-hire">
      <Icon k="meter_fear" />
      <div class="grow">
        <div class="name">{L(role.name)}</div>
        <div class="meta">
          {t('role.muscle.desc')} ·{' '}
          {have
            ? t('crew.next_wage', { amount: money(nextWage(s, data, 'muscle')) })
            : t('crew.wage', { amount: money(role.wagePerDay) })}
        </div>
        <div
          class="meta"
          id="muscle-odds"
          data-tip={t('tip.muscle.odds', {
            tough: mult(gradeDef(data, 'tough').mult),
            heavy: mult(gradeDef(data, 'heavy').mult),
          })}
        >
          {t('muscle.odds', { odds: regular })}
        </div>
      </div>
      <div class="col" style={{ gap: '4px' }}>
        <Btn
          class="buy gold"
          id="hire-muscle"
          disabled={s.cash < price}
          why={t('why.need', { amount: money(price) })}
          tip={`${rose}\n${t('tip.hire.odds', { odds: regular })}`}
          onClick={() => dispatch({ type: 'hireCrew', roleId: 'muscle' })}
        >
          {money(price)}
        </Btn>
        <Btn
          class="buy navy"
          id="hire-muscle-top"
          disabled={s.cash < top}
          why={t('why.need', { amount: money(top) })}
          tip={t('tip.hire.top', { x: data.crew.muscle.topDollarCostMult, odds: best })}
          onClick={() => dispatch({ type: 'hireCrew', roleId: 'muscle', topDollar: true })}
        >
          {t('hire.top', { amount: money(top) })}
        </Btn>
      </div>
    </div>
  );
}

/** On a Muscle's crew card: grade, the men they brought, and their squad. */
export function MuscleLine({ n }: { n: NpcState }) {
  const s = S();
  const g = gradeDef(data, n.grade);
  const q = squadOf(s, n.id);
  const men = n.brought ?? Number(data.role.get('muscle')?.effect.soldiers ?? 0);
  return (
    <div class="row wrap" style={{ gap: '4px' }}>
      <GradeBadge grade={n.grade} />
      <span
        data-tip={t('tip.muscle.men', { men, mult: mult(memberStrength(s, data, n) / Math.max(1, men)) })}
      >
        {t('crew.men', { men, mult: mult(g.mult) })}
      </span>
      <span class="dim" data-tip={t('tip.squad.of', { size: data.crew.muscle.squad.size })}>
        {q ? t('crew.in_squad', { squad: squadName(s, data, q, lang.value) }) : t('crew.no_squad')}
      </span>
    </div>
  );
}

function SquadCard({ q }: { q: Squad }) {
  const s = S();
  const M = data.crew.muscle;
  const name = squadName(s, data, q, lang.value);
  const full = squadActive(s, data, q);
  const owned = blocksOwned(s);
  const select = { textTransform: 'none', fontFamily: 'var(--body)', fontSize: '1.1rem' };
  return (
    <div class="px-panel card squad" id={`squad-${q.id}`}>
      <div class="row" style={{ justifyContent: 'space-between' }}>
        <div class="title" data-tip={t('tip.squad.name')}>
          {name}
        </div>
        <span class="tag" data-tip={t('tip.squad.strength')}>
          {t('squad.strength', { n: Math.round(squadStrength(s, data, q)) })}
        </span>
      </div>
      <div
        class={full ? 'good' : 'bad'}
        data-tip={t('tip.squad.bonus', {
          size: M.squad.size,
          pct: pct(M.squad.strengthBonus),
          guard: pct(M.squad.guardDefenseBonus),
        })}
      >
        {full
          ? t('squad.bonus_on', { pct: pct(M.squad.strengthBonus) })
          : t('squad.bonus_off', { n: q.members.length, size: M.squad.size })}
      </div>
      <div class="row wrap squad-members">
        {q.members.map((id) => {
          const n = s.npcs[id];
          if (!n) return null;
          const who = n.name ?? id;
          const g = gradeDef(data, n.grade);
          return (
            <div class="col squad-member">
              <button
                class="squad-face"
                aria-label={who}
                data-tip={t('tip.squad.member', {
                  name: who,
                  grade: L(g.name),
                  men: n.brought ?? 0,
                  mult: mult(g.mult),
                })}
                onClick={() => openModal({ kind: 'npc', npcId: id })}
              >
                <NpcFace npc={n} fallback="portrait_civilian_generic" />
              </button>
              {id === q.chief && (
                <span class="tag chief" data-tip={t('tip.squad.chief')}>
                  {t('squad.chief')}
                </span>
              )}
              <GradeBadge grade={n.grade} />
            </div>
          );
        })}
      </div>
      <label class="row">
        <span>{t('squad.chief')}</span>
        <select
          id={`chief-${q.id}`}
          class="px-btn navy grow"
          style={select}
          value={q.chief}
          data-tip={t('tip.squad.chief')}
          onChange={(e) =>
            dispatch({ type: 'setSquadChief', squadId: q.id, npcId: (e.target as HTMLSelectElement).value })
          }
        >
          {q.members.map((id) => (
            <option value={id}>{s.npcs[id]?.name ?? id}</option>
          ))}
        </select>
      </label>
      <label class="row">
        <span>{t('squad.guard')}</span>
        <select
          id={`guard-${q.id}`}
          class="px-btn navy grow"
          style={select}
          value={q.post ?? ''}
          data-tip={t('tip.squad.guard', { pct: pct(M.squad.guardDefenseBonus) })}
          onChange={(e) => {
            const v = (e.target as HTMLSelectElement).value;
            dispatch({ type: 'postSquad', squadId: q.id, blockId: v || null });
          }}
        >
          <option value="">{t('squad.guard_none')}</option>
          {owned.map((id) => (
            <option value={id}>{data.block.get(id)?.name ?? id}</option>
          ))}
        </select>
      </label>
      {capoMaterial(s, data, q) && (
        <span
          class="tag gold-tag"
          style={{ alignSelf: 'flex-start' }}
          data-tip={t('tip.squad.capo', { min: M.capoLoyalty })}
        >
          {t('squad.capo')}
        </span>
      )}
    </div>
  );
}

/** The squads, how many your rank allows, and the Muscle still waiting for one. */
export function Squads() {
  const s = S();
  const M = data.crew.muscle;
  const squads = s.squads ?? [];
  const muscle = s.crew.filter((id) => s.npcs[id]?.role === 'muscle');
  const free = muscle.filter((id) => !squadOf(s, id)).length;
  const max = maxSquads(s, data);
  if (!muscle.length) return null;
  return (
    <div class="px-panel card" id="crew-squads">
      <div class="row" style={{ justifyContent: 'space-between' }}>
        <div class="title">{t('squads.title')}</div>
        <span class="dim" data-tip={t('tip.squads.slots', { size: M.squad.size, max })}>
          {t('squads.slots', { used: squads.length, max })}
        </span>
      </div>
      {!squads.length && (
        <div class="dim" data-tip={t('tip.squads.slots', { size: M.squad.size, max })}>
          {t('squads.none', { n: muscle.length, size: M.squad.size })}
        </div>
      )}
      {free > 0 && squads.length > 0 && (
        <div class="dim" data-tip={t('tip.squads.free', { size: M.squad.size })}>
          {t('squads.free', { n: free })}
        </div>
      )}
      <div class="cards">
        {squads.map((q) => (
          <SquadCard key={q.id} q={q} />
        ))}
      </div>
    </div>
  );
}
