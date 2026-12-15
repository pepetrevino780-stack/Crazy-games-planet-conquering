// Sim events → modals, toasts, flashes, sounds, platform moments (SPEC §15.4 juice, §17 happytime).
import type { SimEvent } from '../sim/context';
import { L, money, t } from '../i18n';
import { npcName } from '../sim/helpers';
import { data, onSimEvent, prefs, S, tab } from '../store';
import { happyTime } from '../platform';
import { sfx } from '../audio';
import { doFlash, markRow, newsFresh, openModal, shake, toast } from './uistate';
import { layout } from './layout';
import { meetFirst } from './guides';

let lastCoin = 0;

function agencyName(a: string): string {
  return L(data.agency.get(a as 'cops')?.name) || a;
}

function onEvent(e: SimEvent): void {
  const s = S();
  switch (e.type) {
    case 'visitStarted': {
      if (e.target !== 'office') return;
      sfx(e.kind === 'phone' ? 'phone' : e.kind === 'note' ? 'paper' : 'door');
      if (tab.value !== 'desk')
        toast(
          e.kind === 'note' ? t('toast.note') : e.kind === 'phone' ? t('toast.phone') : t('toast.visitor'),
        );
      return;
    }
    case 'visitResolved':
      sfx('paper');
      return;
    case 'visitEnded':
      if (e.sentAway) toast(t('offer.favor_done'));
      return;
    case 'purchase':
      sfx('buy');
      if (data.business.has(e.id)) markRow(e.id, 'buy');
      return;
    case 'upgrade':
      sfx('buy');
      return;
    case 'hustle': {
      const now = performance.now();
      if (now - lastCoin > 70) {
        lastCoin = now;
        sfx('coin');
      }
      return;
    }
    case 'raid':
      if (!prefs.peek().calm) sfx('siren'); // Calm mode: no alarms
      doFlash('red');
      meetFirst('raid');
      if (e.businessId) markRow(e.businessId, 'raid');
      if (s.stats.raids <= 1)
        openModal({
          kind: 'raid',
          agency: e.agency,
          businessId: e.businessId,
          copies: e.copies,
          cashLost: e.cashLost,
        });
      else
        toast(
          e.businessId
            ? t('toast.raid', {
                agency: agencyName(e.agency),
                business: L(data.business.get(e.businessId)?.name),
                cash: money(e.cashLost),
              })
            : t('toast.raid_cash', { agency: agencyName(e.agency), cash: money(e.cashLost) }),
          'bad',
          5000,
        );
      return;
    case 'crisis':
      if (!prefs.peek().calm) sfx('siren');
      doFlash('red');
      openModal({ kind: 'crisis', agency: e.agency, crisisId: e.crisisId, detail: e.detail });
      return;
    case 'threshold':
      shake(e.agency);
      if (e.level === 'warning') toast(t('toast.warning', { agency: agencyName(e.agency) }), 'bad');
      return;
    case 'news':
      newsFresh.value++;
      sfx('typewriter');
      if (layout.value === 'short' || tab.value !== 'desk') toast(`${t('news.paper')}: ${L(e.text)}`);
      return;
    case 'rankUp':
      sfx('stamp');
      doFlash('gold');
      happyTime();
      openModal({ kind: 'rankUp', rank: e.rank });
      return;
    case 'beat': {
      // The next step is the Goals chip's job (one source); only the city opening gets its own toast.
      if (e.beat === 3) toast(t('toast.city_open'), 'good');
      return;
    }
    case 'chapterEnd':
      happyTime();
      openModal({ kind: 'chapterEnd' });
      return;
    case 'ending':
      openModal({ kind: 'ending', id: e.id });
      return;
    case 'warStarted':
      if (!e.playerAttacked) {
        if (!prefs.peek().calm) sfx('siren');
        toast(t('toast.attacked', { block: data.block.get(e.blockId)?.name ?? e.blockId }), 'bad');
      } else sfx('thud');
      return;
    case 'warResolved':
      sfx(e.result.won ? 'stamp' : 'thud');
      if (e.result.won && e.result.playerAttacked) doFlash('gold');
      openModal({ kind: 'war', result: e.result });
      return;
    case 'crew': {
      const name = npcName(s, data, e.npcId);
      const bad = ['snitch', 'defect', 'jailed', 'unpaid'].includes(e.kind);
      if (e.kind === 'hired') meetFirst('hire');
      if (bad) sfx('thud');
      toast(t(`toast.crew.${e.kind}`, { name }), bad ? 'bad' : 'good');
      return;
    }
    case 'pet':
      toast(
        t(`toast.pet.${e.kind}`, { pet: L(data.pet.get(e.petId)?.name) }),
        e.kind === 'unfed' ? 'bad' : undefined,
      );
      return;
    case 'silence':
      if (e.on) {
        sfx('thud');
        openModal({ kind: 'silence' });
      } else toast(t('toast.silence_over'), 'good');
      return;
    case 'week':
      openModal({ kind: 'week', summary: e.summary });
      return;
    case 'tipoff':
      if (e.kind === 'arrived') sfx('paper');
      return;
    case 'remember':
      toast(t('remember.toast', { name: npcName(s, data, e.npcId) }));
      return;
    case 'toast': {
      const params = { ...(e.params ?? {}) };
      if (typeof params.agency === 'string') params.agency = agencyName(params.agency);
      toast(t(e.key, params), 'bad');
      return;
    }
    case 'activity':
      toast(
        t('toast.activity', { name: L(data.activity.get(e.id)?.name), n: Math.round(-e.anxiety) }),
        'good',
      );
      return;
    case 'boost':
      if (e.id === 'hot_streak') {
        if (e.on) sfx('coin');
        toast(e.on ? t('toast.hot_on') : t('toast.hot_off'), e.on ? 'good' : undefined);
      }
      return;
    default:
      return;
  }
}

export function installEventHandlers(): void {
  onSimEvent(onEvent);
}
