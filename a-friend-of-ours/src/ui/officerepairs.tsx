// HQ → Office: the office's condition and this stage's repair projects (0.4.0 §9). Each one fixes something you
// can see in the office and gives a small, lasting bonus; finish them all to raise the stage. Getting made and
// making capo need a certain stage, so the header says which.
import type { OfficeProject } from '../content/types';
import {
  officeStage,
  projectCost,
  projectDone,
  projectLock,
  projectsAt,
  rankStageNeed,
  stageLock,
} from '../sim/office';
import { L, money, t } from '../i18n';
import { data, dispatch, S } from '../store';
import { assetUrl } from '../assets';
import { Btn, Icon } from './components';
import { Bar } from './goals';
import { rankGoal } from './locks';
import { effectWords } from './shopcards';

const C = () => data.office.condition;

export function stageName(n: number): string {
  return L(C().stages[Math.min(n, C().maxStage)]?.name);
}

/** "Needs a Plain office (yours: The Dump)", or null when the stage is fine. */
export function officeLockWhy(id: string): string | null {
  const s = S();
  const need = stageLock(s, data, id);
  return need === null
    ? null
    : t('office.needs', { need: stageName(need), have: stageName(officeStage(s, data)) });
}

/** The same effect words as the office items and pets ("Anxiety −0.05/min", "+1 Respect in visits"). */
function effectText(p: OfficeProject): string {
  return effectWords(p.effects).join(' · ');
}

/** 8×8 pixel glyphs until office_project_<id> icons exist: a hammer for repairs, a star for Boss touches. */
const GLYPH = {
  repair: ['..##....', '.####...', '..####..', '...#.##.', '....#...', '.....#..', '......#.', '.......#'],
  boss: ['...#....', '...#....', '#######.', '.#####..', '..###...', '.##.##..', '.#...#..', '........'],
};

function ProjectIcon({ p }: { p: OfficeProject }) {
  const key = `office_project_${p.id}`;
  if (assetUrl(key)) return <Icon k={key} />;
  const rows = GLYPH[p.stage >= 3 ? 'boss' : 'repair'];
  return (
    <svg class="icon" viewBox="0 0 8 8" shape-rendering="crispEdges" aria-hidden="true">
      {rows.flatMap((r, y) =>
        [...r].map((c, x) => (c === '#' ? <rect x={x} y={y} width={1} height={1} fill="#d4a64a" /> : null)),
      )}
    </svg>
  );
}

function ProjectRow({ p }: { p: OfficeProject }) {
  const s = S();
  const done = projectDone(s, data, p);
  const cost = projectCost(s, data, p);
  const eff = effectText(p);
  const tip = [L(p.desc), eff].filter(Boolean).join('\n');
  return (
    <div class={`biz office-project${done ? ' done' : ''}`} id={`project-${p.id}`} data-tip={tip}>
      <ProjectIcon p={p} />
      <div class="grow col" style={{ gap: '2px' }}>
        <div class="name">{L(p.name)}</div>
        <div class="meta">{L(p.desc)}</div>
        {eff && <div class="meta good">{eff}</div>}
      </div>
      {done ? (
        <span class="tag" data-tip={t('tip.office.done')} tabIndex={0}>
          {t('office.done')}
        </span>
      ) : (
        <Btn
          class="gold buy"
          disabled={!!projectLock(s, data, p) || s.cash < cost}
          why={t('why.need', { amount: money(cost) })}
          tip={t('tip.office.buy', { name: L(p.name), cost: money(cost), effect: eff || L(p.desc) })}
          onClick={() => dispatch({ type: 'repairOffice', id: p.id })}
        >
          {p.item && cost === 0 ? t('office.buy_item') : money(cost)}
        </Btn>
      )}
    </div>
  );
}

export function OfficeRepairs() {
  const s = S();
  const stage = officeStage(s, data);
  const max = C().maxStage;
  const list = stage < max ? projectsAt(data, stage) : [];
  const done = list.filter((p) => projectDone(s, data, p)).length;
  const made = rankStageNeed(data, 1);
  const capo = rankStageNeed(data, 2);
  const gates = t('tip.office.stage', {
    desc: L(C().stages[stage]?.desc),
    made: rankGoal(1),
    madeStage: stageName(made),
    capo: rankGoal(2),
    capoStage: stageName(capo),
  });
  return (
    <section class="col office-repairs" style={{ gap: '4px' }}>
      <div class="h-title" id="office-stage" tabIndex={0} data-tip={gates}>
        {t('office.stage', { name: stageName(stage), n: stage, max })}
      </div>
      {stage < max ? (
        <>
          <div class="row" data-tip={t('tip.office.progress', { next: stageName(stage + 1) })} tabIndex={0}>
            <span class="dim grow">
              {t('office.progress', { done, total: list.length, next: stageName(stage + 1) })}
            </span>
          </div>
          <Bar value={list.length ? done / list.length : 1} />
          <div class="col" style={{ gap: '4px' }}>
            {list.map((p) => (
              <ProjectRow key={p.id} p={p} />
            ))}
          </div>
        </>
      ) : (
        <div class="dim">{t('office.max')}</div>
      )}
    </section>
  );
}
