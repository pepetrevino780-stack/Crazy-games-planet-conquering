// HQ tab (SPEC §12): the office and its picks, lifestyle, pets, wardrobe and the bribe ledger.
import { AGENCIES, type AgencyId } from '../content/types';
import { GuideButton } from './guides';
import { L, money, t } from '../i18n';
import { bribeCost, bribesActive } from '../sim/meters';
import { bribeMult } from '../sim/prices';
import { data, dispatch, S } from '../store';
import { Btn, Icon } from './components';
import { ActivityCards, LuxuryList, OfficeItemList, PetList } from './shopcards';
import { LookEditor } from './look';
import { OfficeRepairs } from './officerepairs';
import { Stage } from './Stage';
import { hqPage } from './uistate';

const PAGES = ['office', 'lifestyle', 'pets', 'wardrobe', 'bribes'] as const;

function OfficePage() {
  const s = S();
  const picks = Object.entries(data.lifestyle.officeSlots).filter(([, v]) => v.pick);
  // Landscape: the office on the left, the item cards beside it, so a whole row of cards is on screen (stacked,
  // the page edge cut every card after its first line). Portrait stacks them (CSS).
  return (
    <div class="hq-office">
      <div class="hq-office-view">
        <div class="stage" style={{ aspectRatio: '384 / 280', flex: 'none' }}>
          <Stage which="office" />
        </div>
        {picks.map(([slot]) => {
          const owned = [
            ...s.lifestyle.officeItems.filter((id) => data.item.get(id)?.office?.slot === slot),
            ...Object.keys(s.lifestyle.pets).filter(
              (id) => data.pet.get(id)?.office.slot === slot || data.pet.get(id)?.office.grown?.slot === slot,
            ),
          ];
          if (owned.length < 2) return null;
          return (
            <div class="row wrap">
              <span>{t(`slot.${slot}`)}</span>
              {owned.map((id) => (
                <Btn
                  class={s.lifestyle.picks[slot] === id ? 'gold' : 'navy'}
                  tip={t('tip.office_pick')}
                  onClick={() => dispatch({ type: 'setOfficePick', slot, id })}
                >
                  {L(data.item.get(id)?.name ?? data.pet.get(id)?.name)}
                </Btn>
              ))}
            </div>
          );
        })}
      </div>
      <div class="hq-office-items">
        <OfficeRepairs />
        <div class="h-title">{t('hq.items')}</div>
        <OfficeItemList />
      </div>
    </div>
  );
}

function WardrobePage() {
  const s = S();
  const outfits = Object.keys(data.lifestyle.appearance.outfitParts).filter((o) => s.unlocked[o]);
  const accessories = Object.keys(data.lifestyle.appearance.accessories)
    .filter((k) => k !== 'default' && s.unlocked[k])
    .map((id) => ({ id, on: s.player.appearance.accessories.includes(id) }));
  return (
    <LookEditor
      value={s.player.appearance}
      outfits={outfits}
      accessories={accessories}
      onChange={(a) => dispatch({ type: 'setAppearance', appearance: a })}
    />
  );
}

export function BribeTable({ agencies }: { agencies?: AgencyId[] }) {
  const s = S();
  const open = bribesActive(s);
  return (
    <div class="col" style={{ gap: '8px' }}>
      {!open && <div class="tag bad">{t('bribe.silence')}</div>}
      {AGENCIES.filter((a) => !agencies || agencies.includes(a)).map((a) => {
        const def = data.agency.get(a);
        const b = s.bribes[a];
        if (!def) return null;
        return (
          <div class="px-panel card">
            <div class="row">
              <Icon k={`meter_${a}`} />
              <div class="grow">
                <div class="title">{L(def.name)}</div>
                <div class="dim">
                  {t('bribe.suspicion', { n: Math.round(s.suspicion[a]) })}
                  {b.level > 0 ? ` · ${t('bribe.paid_until', { level: b.level, day: b.paidUntilDay })}` : ''}
                </div>
              </div>
            </div>
            {def.bribe ? (
              <div class="row wrap" style={{ gap: '4px' }}>
                {Array.from({ length: def.bribe.maxLevel }, (_, i) => i + 1).map((lv) => {
                  const cost = bribeCost(s, data, a, lv);
                  return (
                    <Btn
                      class={b.level === lv ? 'gold' : 'navy'}
                      disabled={!open || b.level === lv || s.cash < cost}
                      why={t('why.need', { amount: money(cost) })}
                      tip={t('why.bribe_rose', { mult: bribeMult(s, data, a).toFixed(2) })}
                      onClick={() => dispatch({ type: 'payBribe', agency: a, level: lv })}
                    >
                      {t('bribe.level', { n: lv, pct: Math.round(def.bribe!.reductionPerLevel * lv * 100) })}
                      <span class="sub">
                        {money(cost)}/{t('bribe.week')}
                      </span>
                    </Btn>
                  );
                })}
                {b.level > 0 && (
                  <Btn
                    class="red"
                    tip={t('tip.bribe_stop')}
                    onClick={() => dispatch({ type: 'payBribe', agency: a, level: 0 })}
                  >
                    {t('bribe.stop')}
                  </Btn>
                )}
              </div>
            ) : (
              <div class="dim">{t('bribe.feds')}</div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function HQ() {
  const page = hqPage.value;
  return (
    <div class="main">
      <div class="page">
        <div class="subtabs" id="hq-tabs">
          <GuideButton page="hq" />
          {PAGES.map((p) => (
            <button
              id={`hq-page-${p}`}
              data-tip={t(`tip.hq.${p}`)}
              class={`px-btn ${page === p ? 'on' : 'navy'}`}
              onClick={() => (hqPage.value = p)}
            >
              {t(`hq.${p}`)}
            </button>
          ))}
        </div>
        <div class="scroll col" style={{ gap: '8px' }}>
          {page === 'office' && <OfficePage />}
          {page === 'lifestyle' && (
            <>
              <div class="h-title">{t('hq.activities')}</div>
              <ActivityCards />
              <div class="h-title">{t('hq.luxury')}</div>
              <LuxuryList />
            </>
          )}
          {page === 'pets' && <PetList />}
          {page === 'wardrobe' && <WardrobePage />}
          {page === 'bribes' && <BribeTable />}
        </div>
      </div>
    </div>
  );
}
