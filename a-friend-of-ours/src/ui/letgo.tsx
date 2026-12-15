// Letting someone go (0.4.0 §8): the chance they talk, the reasons, and four ways to see them out. Every number
// comes from sim/letgo.ts, the same preview the roll uses, so what the player reads is what can happen.
import type { LetGoOption } from '../content/types';
import { letGoPreview, type LetGoPreview, type RiskFactor } from '../sim/letgo';
import { npcName } from '../sim/helpers';
import { L, money, t } from '../i18n';
import { Fragment } from 'preact';
import { useEffect } from 'preact/hooks';
import { data, dispatch, S } from '../store';
import { Btn, Modal } from './components';
import { closeModal } from './uistate';

const OPTIONS: LetGoOption[] = ['plain', 'envelope', 'word', 'away'];
const pct = (p: number) => Math.round(p * 100);
const bandClass = (b: LetGoPreview['band']) => (b === 'low' ? 'good' : b === 'high' ? 'bad' : 'gold-t');

function reason(f: RiskFactor): string {
  if (f.key === 'trait') return L(data.trait.get(String(f.params.trait))?.name) || String(f.params.trait);
  const one = f.params.n === 1 && ['days', 'rackets', 'wars', 'visits', 'unpaid'].includes(f.key);
  return t(`letgo.r.${f.key}${one ? '_one' : ''}`, f.params);
}

function OptionRow({ pv, name }: { pv: LetGoPreview; name: string }) {
  const s = S();
  const R = data.crew.letGo.options[pv.option];
  const label = t(`letgo.opt.${pv.option}`, { name });
  const cost = pv.cost > 0 ? money(pv.cost) : t('letgo.free');
  const short = pv.cost > s.cash;
  const desc = t(`letgo.opt.${pv.option}_desc`, { name, days: R.wageDays, n: R.fearAtLeast ?? 0 });
  // The description rides along in the tip: short landscape screens cut it to one line.
  const tip = [
    t('tip.letgo.option', {
      option: label,
      talk: pct(pv.talk),
      grudge: pct(pv.grudge),
      cost: pv.cost > 0 ? cost : '',
    }).trim(),
    desc,
  ].join('\n');
  return (
    <div class={`biz letgo-opt letgo-${pv.option}`} data-tip={tip}>
      <div class="grow col" style={{ gap: '2px' }}>
        <div class="name">{label}</div>
        <div class="meta">{desc}</div>
        {pv.backfire && (
          <div class="meta bad">
            {t('letgo.opt.word_backfire', { fear: Math.round(s.meters.fear), n: R.fearAtLeast ?? 0 })}
          </div>
        )}
        <div class="meta">
          <span class={bandClass(pv.band)}>{t('letgo.then', { band: t(`letgo.band.${pv.band}`) })}</span>
        </div>
      </div>
      <Btn
        class={pv.option === 'plain' ? 'red' : 'gold'}
        disabled={short}
        why={t('why.need', { amount: money(pv.cost) })}
        tip={tip}
        onClick={() => {
          if (dispatch({ type: 'letGo', npcId: pv.npcId, option: pv.option })) closeModal();
        }}
      >
        {cost}
      </Btn>
    </div>
  );
}

export function LetGoDialog({ npcId }: { npcId: string }) {
  const s = S();
  const base = letGoPreview(s, data, npcId, 'plain');
  // Already gone (a raid took them, or the dialog outlived them): nothing left to decide.
  const gone = !base;
  useEffect(() => {
    if (gone) closeModal();
  }, [gone]);
  if (!base) return null;
  const name = npcName(s, data, npcId);
  const rows = OPTIONS.map((o) => letGoPreview(s, data, npcId, o)).filter((p): p is LetGoPreview => !!p);
  const rackets = base.rackets.map((id) => L(data.business.get(id)?.name)).join(', ');
  return (
    <Modal title={t('letgo.title', { name })} onClose={() => closeModal()} wide>
      <div
        id="letgo-chance"
        class={bandClass(base.band)}
        tabIndex={0}
        data-tip={t('tip.letgo.chance', { name, talk: pct(base.talk), grudge: pct(base.grudge) })}
      >
        {t('letgo.chance', { name, band: t(`letgo.band.${base.band}`) })}
      </div>
      <div id="letgo-reasons" class="dim" tabIndex={0} data-tip={t('tip.letgo.reasons')}>
        {base.factors.map((f, i) => (
          // What lowers the risk reads green; the rest stays plain, so the reasons scan at a glance.
          <Fragment key={f.key + i}>
            {i > 0 && ' · '}
            <span class={f.delta < 0 ? 'good' : undefined}>{reason(f)}</span>
          </Fragment>
        ))}
      </div>
      {rackets && (
        <div class="dim" tabIndex={0} data-tip={t('tip.letgo.knows', { name })}>
          {t('letgo.knows', { list: rackets })}
        </div>
      )}
      <div class="col" style={{ gap: '4px' }}>
        {rows.map((pv) => (
          <OptionRow key={pv.option} pv={pv} name={name} />
        ))}
      </div>
      <div class="dim">{t('letgo.later', { name })}</div>
    </Modal>
  );
}
