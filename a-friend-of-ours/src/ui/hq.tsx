// HQ tab (SPEC §12): the office and its picks, lifestyle, pets, wardrobe and the bribe ledger.
import { AGENCIES, type AgencyId } from '../content/types';
import { L, money, t } from '../i18n';
import { bribeCost, bribesActive } from '../sim/meters';
import { lifestyleCost } from '../sim/lifestyle';
import { data, dispatch, S } from '../store';
import { ActivityList } from './activities';
import { Btn, Icon } from './components';
import { LookEditor } from './look';
import { Stage } from './Stage';
import { hqPage } from './uistate';
import { layout } from './layout';

const PAGES = ['office', 'lifestyle', 'pets', 'wardrobe', 'bribes'] as const;

function OfficePage() {
  const s = S();
  const picks = Object.entries(data.lifestyle.officeSlots).filter(([, v]) => v.pick);
  return (
    <>
      <div
        class="stage"
        style={{
          aspectRatio: '384 / 280',
          maxHeight: layout.value === 'portrait' ? undefined : '46vh',
          flex: 'none',
        }}
      >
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
                onClick={() => dispatch({ type: 'setOfficePick', slot, id })}
              >
                {L(data.item.get(id)?.name ?? data.pet.get(id)?.name)}
              </Btn>
            ))}
          </div>
        );
      })}
      <div class="col" style={{ gap: '4px' }}>
        {data.lifestyle.officeItems.map((it) => {
          const owned = s.lifestyle.officeItems.includes(it.id);
          const cost = lifestyleCost(s, data, it.cost);
          return (
            <div class="biz">
              <Icon k={it.icon} />
              <div class="grow">
                <div class="name">{L(it.name)}</div>
                <div class="meta">
                  {t(`item.${it.id}.desc`)}
                  {it.upkeepPerDay ? ` · ${t('item.upkeep', { amount: money(it.upkeepPerDay) })}` : ''}
                </div>
              </div>
              <button
                class="px-btn buy gold"
                disabled={owned || s.cash < cost}
                onClick={() => dispatch({ type: 'buyOfficeItem', id: it.id })}
              >
                {owned ? t('ui.owned') : money(cost)}
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}

export function LuxuryList({ items }: { items?: string[] }) {
  const s = S();
  return (
    <div class="col" style={{ gap: '4px' }}>
      {data.lifestyle.luxury
        .filter((l) => !items || items.includes(l.id))
        .map((l) => {
          const owned = s.lifestyle.owned.includes(l.id);
          const later = s.chapter.id < l.chapter;
          const cost = lifestyleCost(s, data, l.cost);
          return (
            <div class={`biz${later ? ' locked' : ''}`}>
              <Icon k={l.icon} />
              <div class="grow">
                <div class="name">{L(l.name)}</div>
                <div class="meta">
                  {later ? t('lock.chapter', { chapter: l.chapter }) : t(`lux.${l.id}.desc`)}
                </div>
              </div>
              <button
                class="px-btn buy gold"
                disabled={owned || later || s.cash < cost}
                onClick={() => dispatch({ type: 'buyLuxury', id: l.id })}
              >
                {owned ? t('ui.owned') : later ? t('ui.locked') : money(cost)}
              </button>
            </div>
          );
        })}
    </div>
  );
}

export function PetList({ items }: { items?: string[] }) {
  const s = S();
  const hungry = Object.entries(s.lifestyle.pets).filter(([, p]) => p.unfedDays > 0);
  const feedCost = hungry.reduce((a, [id]) => a + (data.pet.get(id)?.upkeepPerDay ?? 0), 0);
  return (
    <div class="col" style={{ gap: '4px' }}>
      {hungry.length > 0 && (
        <Btn class="red block" disabled={s.cash < feedCost} onClick={() => dispatch({ type: 'feedPets' })}>
          {t('pets.feed', { cost: money(feedCost) })}
        </Btn>
      )}
      {data.lifestyle.pets
        .filter((p) => !items || items.includes(p.id))
        .map((p) => {
          const st = s.lifestyle.pets[p.id];
          const cost = lifestyleCost(s, data, p.cost);
          return (
            <div class="biz">
              <Icon k={p.icon} />
              <div class="grow">
                <div class="name">{L(p.name)}</div>
                <div class="meta">
                  {t(`pet.${p.id}.desc`)} · {t('item.upkeep', { amount: money(p.upkeepPerDay) })}
                  {st && st.unfedDays > 0 && <span class="closed"> · {t('pets.hungry')}</span>}
                </div>
              </div>
              <button
                class="px-btn buy gold"
                disabled={!!st || s.cash < cost}
                onClick={() => dispatch({ type: 'buyPet', id: p.id })}
              >
                {st ? t('ui.owned') : money(cost)}
              </button>
            </div>
          );
        })}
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
    <div class="col" style={{ gap: '6px' }}>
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
                  <Btn class="red" onClick={() => dispatch({ type: 'payBribe', agency: a, level: 0 })}>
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
        <div class="subtabs">
          {PAGES.map((p) => (
            <button class={`px-btn ${page === p ? 'on' : 'navy'}`} onClick={() => (hqPage.value = p)}>
              {t(`hq.${p}`)}
            </button>
          ))}
        </div>
        <div class="scroll col" style={{ gap: '6px' }}>
          {page === 'office' && <OfficePage />}
          {page === 'lifestyle' && (
            <>
              <div class="h-title">{t('hq.activities')}</div>
              <ActivityList />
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
