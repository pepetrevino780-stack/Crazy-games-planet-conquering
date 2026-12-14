// Crew tab (SPEC §9): who works for you, what they think of you, and what they cost.
import { hireGrowth, hirePrice, nextWage, roleCount } from '../sim/prices';
import { GuideButton } from './guides';
import { L, money, t } from '../i18n';
import { capoSlots, roleUnlocked } from '../sim/crew';
import { computeEconomy } from '../sim/economy';
import { activeCrew, npcName } from '../sim/helpers';
import { offerAvailable, offerCashCost } from '../sim/offers';
import type { NpcState } from '../sim/state';
import { speakerPortraitKey } from '../assets';
import { data, dispatch, S, sim } from '../store';
import { adsEnabled, rewardedAd } from '../platform';
import { Btn, Icon, VideoTag } from './components';
import { NpcFace } from './faces';
import { lockShort, lockText } from './locks';
import { openModal, toast } from './uistate';

export function roleName(id: string | undefined): string {
  return id ? L(data.role.get(id)?.name) : '';
}

function traitName(id: string): string {
  return L(data.trait.get(id)?.name) || id;
}

function traitTip(id: string): string {
  const key = `trait.desc.${id.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
  const desc = t(key);
  return desc === key ? t('tip.trait') : desc;
}

export function npcPortrait(n: NpcState): string {
  return n.portrait ?? speakerPortraitKey(data, n.id);
}

function loyaltyWord(l: number): string {
  if (l >= 80) return t('loyalty.devoted');
  if (l >= 60) return t('loyalty.loyal');
  if (l >= 40) return t('loyalty.steady');
  if (l >= 25) return t('loyalty.restless');
  return t('loyalty.dangerous');
}

function BailOffer({ npcId }: { npcId: string }) {
  const { s, ctx } = sim();
  if (!offerAvailable(s, ctx, 'bail', npcId)) return null;
  const cost = offerCashCost(s, ctx, 'bail');
  return (
    <div class="row wrap" style={{ gap: '4px' }}>
      <span class="dim">{t('offer.bail')}</span>
      {adsEnabled() && (
        <Btn
          class="navy"
          tip={t('tip.bail_watch')}
          onClick={async () => {
            const ok = await rewardedAd();
            if (ok) dispatch({ type: 'acceptOffer', offer: 'bail', viaAd: true, npcId });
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
        tip={t('tip.bail_cash')}
        onClick={() => dispatch({ type: 'acceptOffer', offer: 'bail', viaAd: false, npcId })}
      >
        {money(cost)}
      </Btn>
    </div>
  );
}

function CrewCard({ n }: { n: NpcState }) {
  const s = S();
  const name = npcName(s, data, n.id);
  const capoRole = data.role.get('capo');
  const capos = activeCrew(s).filter((x) => x.role === 'capo').length;
  const canPromote =
    n.status === 'active' && !!capoRole?.promoteFrom?.includes(n.role ?? '') && capos < capoSlots(s, data);
  return (
    <div class="px-panel card">
      <div class="row" style={{ alignItems: 'flex-start' }}>
        <button
          style={{
            width: '64px',
            height: '64px',
            border: '3px solid #0b0b0b',
            padding: 0,
            background: 'none',
            cursor: 'pointer',
            flex: 'none',
          }}
          aria-label={name}
          data-tip={t('tip.crew_member')}
          onClick={() => openModal({ kind: 'npc', npcId: n.id })}
        >
          <NpcFace npc={n} fallback={npcPortrait(n)} />
        </button>
        <div class="grow col" style={{ gap: '4px' }}>
          <div class="title">{name}</div>
          <div>
            {roleName(n.role)}
            {n.districtId ? ` · ${L(data.district.get(n.districtId)?.name)}` : ''}
          </div>
          <div class="row wrap" style={{ gap: '4px' }}>
            {n.traits.map((tr) => (
              <span class="tag" data-tip={traitTip(tr)}>
                {traitName(tr)}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div class="row" data-tip={t('tip.loyalty')}>
        <span style={{ width: '90px' }}>{t('crew.loyalty')}</span>
        <div class="bar grow">
          <div
            style={{
              width: `${n.loyalty}%`,
              background: n.loyalty < 25 ? '#c9583c' : n.loyalty < 40 ? '#e0c070' : '#5fbf6a',
            }}
          />
        </div>
        <span style={{ width: '80px', textAlign: 'right' }}>{loyaltyWord(n.loyalty)}</span>
      </div>
      {n.status === 'jailed' && (
        <>
          <div class="bad">{t('crew.jailed', { day: n.jailedUntilDay ?? s.clock.day })}</div>
          <BailOffer npcId={n.id} />
        </>
      )}
      {n.unpaidDays > 0 && <div class="bad">{t('crew.unpaid', { n: n.unpaidDays })}</div>}
      {n.role === 'earner' && n.status === 'active' && (
        <label class="row">
          <span>{t('crew.works')}</span>
          <select
            class="px-btn navy grow"
            style={{ textTransform: 'none', fontFamily: 'var(--body)', fontSize: '1.1rem' }}
            value={n.assignment}
            onChange={(e) =>
              dispatch({ type: 'assignCrew', npcId: n.id, target: (e.target as HTMLSelectElement).value })
            }
          >
            {computeEconomy(s, data)
              .rows.filter((r) => r.owned > 0)
              .map((r) => (
                <option value={r.def.id}>{L(r.def.name)}</option>
              ))}
          </select>
        </label>
      )}
      {(n.role === 'capo' || canPromote) && n.status === 'active' && (
        <label class="row">
          <span>{n.role === 'capo' ? t('crew.runs') : t('crew.promote')}</span>
          <select
            class="px-btn navy grow"
            style={{ textTransform: 'none', fontFamily: 'var(--body)', fontSize: '1.1rem' }}
            value={n.districtId ?? ''}
            onChange={(e) => {
              const v = (e.target as HTMLSelectElement).value;
              if (v) dispatch({ type: 'assignCapo', npcId: n.id, districtId: v });
            }}
          >
            {n.role !== 'capo' && <option value="">{t('crew.pick_district')}</option>}
            {data.city.districts.map((d) => (
              <option value={d.id}>{L(d.name)}</option>
            ))}
          </select>
        </label>
      )}
      <div class="row" style={{ justifyContent: 'flex-end' }}>
        <Btn
          class="red"
          tip={t('tip.fire')}
          onClick={() =>
            openModal({
              kind: 'confirm',
              title: t('crew.fire'),
              text: t('crew.fire_confirm', { name }),
              yes: t('crew.fire'),
              danger: true,
              onYes: () => dispatch({ type: 'fireCrew', npcId: n.id }),
            })
          }
        >
          {t('crew.fire')}
        </Btn>
      </div>
    </div>
  );
}

export function HireList({ roles }: { roles?: string[] }) {
  const s = S();
  const list = data.crew.roles.filter((r) => !r.promoteFrom && (!roles || roles.includes(r.id)));
  return (
    <div class="col" style={{ gap: '4px' }}>
      {list.map((r) => {
        const open = roleUnlocked(s, data, r.id);
        const lock = `rank:${r.unlock.rank}`;
        const price = hirePrice(s, data, r.id);
        const have = roleCount(s, r.id);
        const g = hireGrowth(data, r.id);
        const rose = have
          ? t('why.crew_rose', { n: have, role: L(r.name), g, w: data.economy.escalation.hire.wageGrowth })
          : t('why.crew_first', { role: L(r.name), g });
        return (
          <div class={`biz${open ? '' : ' locked'}`}>
            <Icon
              k={
                r.id === 'muscle'
                  ? 'meter_fear'
                  : r.id === 'earner'
                    ? 'meter_cash'
                    : r.id === 'lawyer'
                      ? 'meter_da'
                      : 'meter_feds'
              }
            />
            <div class="grow">
              <div class="name">{L(r.name)}</div>
              <div class="meta">
                {t(`role.${r.id}.desc`)} ·{' '}
                {have
                  ? t('crew.next_wage', { amount: money(nextWage(s, data, r.id)) })
                  : t('crew.wage', { amount: money(r.wagePerDay) })}
              </div>
              {r.id === 'bookkeeper' && (
                <div class="meta">
                  {t('role.bookkeeper.away', {
                    pct: Math.round(data.retention.bookkeeper.offlineEfficiency * 100),
                    h: data.retention.bookkeeper.capHours,
                  })}
                </div>
              )}
              {!open && <div class="meta lock-why">{lockText(lock)}</div>}
            </div>
            {/* A locked role says what opens it ("Get made"), not just "Locked". */}
            <Btn
              class={`buy${open ? ' gold' : ''}`}
              id={`hire-${r.id}`}
              disabled={!open || s.cash < price}
              why={open ? t('why.need', { amount: money(price) }) : lockText(lock)}
              tip={rose}
              onClick={() => dispatch({ type: 'hireCrew', roleId: r.id })}
            >
              {open ? money(price) : lockShort(lock)}
            </Btn>
          </div>
        );
      })}
    </div>
  );
}

export function Crew() {
  const s = S();
  const econ = computeEconomy(s, data);
  const crew = s.crew
    .map((id) => s.npcs[id])
    .filter((n): n is NpcState => !!n && n.status !== 'gone' && n.status !== 'defected');
  return (
    <div class="main">
      <div class="page scroll">
        <div class="px-panel card">
          <div class="row" style={{ justifyContent: 'space-between' }}>
            <div class="title">{t('crew.title')}</div>
            <GuideButton page="crew" />
          </div>
          <div>
            {t('crew.summary', { n: crew.length, wages: money(econ.wagesPerDay), soldiers: s.soldiers })}
          </div>
          <div class="dim">
            {t('crew.capos', {
              used: crew.filter((n) => n.role === 'capo').length,
              slots: capoSlots(s, data),
            })}
          </div>
        </div>
        <div class="cards" id="crew-list">
          {crew.map((n) => (
            <CrewCard key={n.id} n={n} />
          ))}
        </div>
        <div class="px-panel card" id="crew-hire">
          <div class="title">{t('crew.hire')}</div>
          <HireList />
        </div>
      </div>
    </div>
  );
}
