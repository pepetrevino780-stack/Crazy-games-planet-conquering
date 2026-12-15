// City tab (SPEC §11): the map, place panels, block/attack panels, soldiers and the war in progress.
import type { PlaceAction } from '../content/types';
import { L, money, t } from '../i18n';
import { soldierPrice } from '../sim/turf';
import { soldierHeldMult } from '../sim/prices';
import { placeVisitReason } from '../sim/storylets/visits';
import { evalCondition } from '../sim/storylets/conditions';
import { blocksOwned } from '../sim/helpers';
import { data, dispatch, S } from '../store';
import { Btn, Icon } from './components';
import { ActivityButton } from './activities';
import { layout } from './layout';
import { Stage } from './Stage';
import { GuideButton } from './guides';
import { citySel, openModal } from './uistate';
import { ZoomControls } from './citymap';
import { SceneVisit, VisitPanel } from './visit';
import { BlockPanel, ownerName } from './cityblock';
import { Legend } from './families';

export { ownerName };

function PlaceActionView({ action, placeId }: { action: PlaceAction; placeId: string }) {
  const s = S();
  if (action.when && !evalCondition(s, data, action.when, { roll: false })) return null;
  switch (action.type) {
    case 'visit': {
      const reason = placeVisitReason(s, data, placeId);
      return (
        <Btn
          class="gold block"
          id="place-visit"
          disabled={!!reason}
          tip={t('tip.place_visit')}
          onClick={() => dispatch({ type: 'visitPlace', placeId })}
        >
          {reason ? t(`place.${reason}`) : t('place.visit')}
        </Btn>
      );
    }
    case 'activity':
      return action.id ? <ActivityButton id={action.id} /> : null;
    case 'shop':
      return (
        <Btn
          class="navy block"
          tip={t('tip.place_shop')}
          onClick={() => openModal({ kind: 'shop', shop: action.kind ?? 'luxury', items: action.items })}
        >
          {t(action.kind === 'pets' ? 'place.shop_pets' : 'place.shop')}
        </Btn>
      );
    case 'bribe':
      return (
        <Btn
          class="navy block"
          tip={t('tip.place_bribes')}
          onClick={() => openModal({ kind: 'bribes', agencies: action.agencies })}
        >
          {t('place.bribe')}
        </Btn>
      );
    case 'recruit':
      return (
        <Btn
          class="navy block"
          tip={t('tip.place_hire')}
          onClick={() => openModal({ kind: 'hire', roles: action.roles })}
        >
          {t('place.recruit')}
        </Btn>
      );
  }
}

function PlacePanel({ id }: { id: string }) {
  const s = S();
  const p = data.place.get(id);
  if (!p) return null;
  const owner = s.blocks[p.block]?.owner ?? 'neutral';
  const locked = p.unlock && !evalCondition(s, data, p.unlock, { roll: false });
  const enc = s.places.encounter;
  return (
    <div class="col">
      <div class="row">
        <Icon k={p.icon} />
        <div class="grow">
          <div class="h-title" style={{ margin: 0 }}>
            {L(p.name)}
          </div>
          <div class="dim">
            {L(data.district.get(p.district)?.name)} · {ownerName(owner)}
          </div>
        </div>
      </div>
      <div>{L(p.blurb)}</div>
      {enc && enc.place === id ? (
        <VisitPanel target="encounter" />
      ) : locked ? (
        <div class="tag" data-tip={t('tip.place.locked')}>
          🔒 {t('place.locked_rank')}
        </div>
      ) : (
        <div class="col" style={{ gap: '4px' }}>
          {p.actions.map((a) => (
            <PlaceActionView action={a} placeId={id} />
          ))}
        </div>
      )}
    </div>
  );
}

function Soldiers() {
  const s = S();
  const price = soldierPrice(s, data);
  const rose = t('why.soldier_rose', {
    n: blocksOwned(s).length,
    pct: Math.round((soldierHeldMult(s, data) - 1) * 100),
  });
  return (
    <div class="px-panel card" id="city-soldiers">
      <div class="row">
        <Icon k="meter_fear" />
        <div class="grow">
          <div class="title">{t('soldiers.title')}</div>
          <div>{t('soldiers.count', { n: s.soldiers, blocks: blocksOwned(s).length })}</div>
        </div>
      </div>
      <div class="row wrap">
        {[1, 5, 10].map((n) => (
          <Btn
            class="gold"
            disabled={s.cash < price}
            why={t('why.need', { amount: money(price) })}
            tip={rose}
            onClick={() => dispatch({ type: 'recruitSoldiers', count: n })}
          >
            +{n}
            <span class="sub">{n === 1 ? money(price) : ''}</span>
          </Btn>
        ))}
      </div>
    </div>
  );
}

function WarStatus() {
  const s = S();
  const w = s.war;
  if (!w) return null;
  const left = Math.max(0, Math.ceil((w.resolveAtMs - s.clock.activeMs) / 1000));
  return (
    <div class="px-panel card" style={{ background: 'var(--oxblood)' }}>
      <div class="title">{t('war.in_progress')}</div>
      <div>
        {t('war.at', {
          block: data.block.get(w.blockId)?.name ?? w.blockId,
          family: ownerName(w.attacker === 'player' ? w.defender : w.attacker),
        })}
      </div>
      <div class="dim">{t('war.left', { s: left })}</div>
    </div>
  );
}

function PlaceList() {
  const s = S();
  return (
    <div class="col" style={{ gap: '4px' }} id="city-places">
      <div class="h-title">{t('city.places')}</div>
      {data.city.places.map((p) => {
        const locked = p.unlock && !evalCondition(s, data, p.unlock, { roll: false });
        return (
          <button
            class="biz"
            data-tip={t('tip.place', { name: L(p.name), district: L(data.district.get(p.district)?.name) })}
            style={{ cursor: 'pointer', textAlign: 'left', color: 'inherit' }}
            onClick={() => (citySel.value = { kind: 'place', id: p.id })}
          >
            <Icon k={p.icon} />
            <div class="grow">
              <div class="name">{L(p.name)}</div>
              <div class="meta">
                {L(data.district.get(p.district)?.name)}
                {locked ? ' · 🔒' : ''}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

function SelPanel() {
  const sel = citySel.value;
  if (!sel) return null;
  return (
    <div class="px-panel card" id="city-panel">
      <div class="row" style={{ justifyContent: 'flex-end' }}>
        <button
          class="px-btn ghost"
          style={{ minHeight: '36px' }}
          aria-label={t('ui.close')}
          data-tip={t('tip.close_panel')}
          onClick={() => (citySel.value = null)}
        >
          ✕
        </button>
      </div>
      {sel.kind === 'place' ? <PlacePanel id={sel.id} /> : <BlockPanel id={sel.id} />}
    </div>
  );
}

export function City() {
  const s = S();
  const lo = layout.value;
  const enc = s.places.encounter;
  const encCard = enc ? data.card.get(enc.cardId) : undefined;
  const encOutsidePanel =
    enc && (!citySel.value || citySel.value.kind !== 'place' || citySel.value.id !== enc.place);
  if (lo === 'portrait') {
    return (
      <div class="main">
        <div class="stage city" style={{ aspectRatio: '384 / 280', flex: 'none' }}>
          <Stage which="city" />
          <div class="guide-corner">
            <GuideButton page="city" />
          </div>
        </div>
        <Legend zoom />
        <WarStatus />
        {encOutsidePanel && !encCard?.scene && <VisitPanel target="encounter" />}
        <Soldiers />
        <PlaceList />
        {citySel.value && (
          <div class="modal-back" onClick={(e) => e.target === e.currentTarget && (citySel.value = null)}>
            <div class="modal scroll" style={{ maxHeight: '60%' }}>
              <SelPanel />
            </div>
          </div>
        )}
        {encCard?.scene && <SceneVisit target="encounter" />}
      </div>
    );
  }
  return (
    <div class="main">
      <div class="landscape-left">
        <div class="stage city">
          <Stage which="city" />
          <div class="guide-corner">
            <ZoomControls />
            <GuideButton page="city" />
          </div>
        </div>
        {encOutsidePanel && !encCard?.scene && lo !== 'short' && <VisitPanel target="encounter" overlay />}
      </div>
      <div class="right-col scroll">
        {/* In landscape the legend sits here: under the map it would cost the map its ×2 scale. */}
        {!citySel.value && <Legend />}
        <WarStatus />
        {encOutsidePanel && !encCard?.scene && lo === 'short' && <VisitPanel target="encounter" />}
        <SelPanel />
        {!citySel.value && <Soldiers />}
        {!citySel.value && <PlaceList />}
      </div>
      {encCard?.scene && <SceneVisit target="encounter" />}
    </div>
  );
}
