// City tab (SPEC §11): the map, place panels, block/attack panels, soldiers and the war in progress.
import { useState } from 'preact/hooks';
import type { Owner, PlaceAction } from '../content/types';
import { L, money, t } from '../i18n';
import { attackBlockReason, attackOdds, soldierPrice } from '../sim/turf';
import { safehousePrice, safehousesBuilt, soldierHeldMult } from '../sim/prices';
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
import { SceneVisit, VisitPanel } from './visit';

export function ownerName(o: Owner): string {
  if (o === 'player') return t('owner.you');
  if (o === 'neutral') return t('owner.neutral');
  return L(data.faction.get(o)?.name);
}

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

function AttackForm({ blockId }: { blockId: string }) {
  const s = S();
  const [sent, setSent] = useState(Math.max(1, Math.ceil(s.soldiers * 0.6)));
  const reason = attackBlockReason(s, data, blockId);
  if (reason)
    return (
      <div class="tag" data-tip={t('tip.attack.blocked')}>
        {t(`attack.${reason}`)}
      </div>
    );
  const n = Math.max(1, Math.min(sent, s.soldiers));
  const odds = attackOdds(s, data, blockId, n);
  return (
    <div class="col">
      <label class="row" style={{ justifyContent: 'space-between' }}>
        <span>{t('attack.send', { n, of: s.soldiers })}</span>
        <span class={odds.pWin >= 0.5 ? 'good num' : 'bad num'} style={{ fontSize: 'var(--t-s)' }}>
          {Math.round(odds.pWin * 100)}%
        </span>
      </label>
      <input
        type="range"
        min={1}
        max={s.soldiers}
        value={n}
        onInput={(e) => setSent(Number((e.target as HTMLInputElement).value))}
        style={{ width: '100%', minHeight: '44px', accentColor: '#d4a64a' }}
        aria-label={t('attack.soldiers')}
        data-tip={t('tip.attack', { n, pct: Math.round(odds.pWin * 100) })}
      />
      <Btn
        class="red block"
        id="attack-go"
        tip={t('tip.attack', { n, pct: Math.round(odds.pWin * 100) })}
        onClick={() => dispatch({ type: 'startAttack', blockId, soldiers: n })}
      >
        {t('attack.go')}
      </Btn>
      <div class="dim" style={{ fontSize: 'var(--b-s)' }}>
        {t('attack.heat')}
      </div>
    </div>
  );
}

function BlockPanel({ id }: { id: string }) {
  const s = S();
  const def = data.block.get(id);
  const b = s.blocks[id];
  if (!def || !b) return null;
  const places = data.city.places.filter((p) => p.block === id);
  return (
    <div class="col">
      <div class="h-title" style={{ margin: 0 }}>
        {def.name}
      </div>
      <div class="dim">
        {L(data.district.get(def.district)?.name)} · {ownerName(b.owner)}
      </div>
      <div class="row wrap">
        <span class="tag" data-tip={t('tip.block.defenders')}>
          {t('block.defenders', { n: b.defenders })}
        </span>
        <span class="tag" data-tip={t('tip.block.lots')}>
          {t('block.lots', { n: def.lots })}
        </span>
        <span class="tag" data-tip={t('tip.block.busy')}>
          {t('block.busy', { n: def.busyness })}
        </span>
        {b.safehouse && (
          <span class="tag" data-tip={t('tip.block.safehouse')}>
            {t('block.safehouse')}
          </span>
        )}
      </div>
      {places.map((p) => (
        <Btn
          class="navy block"
          tip={t('tip.place', { name: L(p.name), district: L(data.district.get(p.district)?.name) })}
          onClick={() => (citySel.value = { kind: 'place', id: p.id })}
        >
          {L(p.name)}
        </Btn>
      ))}
      {b.owner === 'player' ? (
        <div class="col">
          <div class="row">
            <Btn
              class="navy"
              disabled={b.defenders <= 0}
              tip={t('tip.garrison_less')}
              onClick={() => dispatch({ type: 'garrison', blockId: id, delta: -1 })}
            >
              −1
            </Btn>
            <span class="grow" style={{ textAlign: 'center' }}>
              {t('block.garrison')}
            </span>
            <Btn
              class="navy"
              disabled={s.soldiers <= 0}
              tip={t('tip.garrison_more')}
              onClick={() => dispatch({ type: 'garrison', blockId: id, delta: 1 })}
            >
              +1
            </Btn>
          </div>
          {!b.safehouse && (
            <Btn
              class="gold block"
              disabled={s.cash < safehousePrice(s, data)}
              why={t('why.need', { amount: money(safehousePrice(s, data)) })}
              tip={t('why.safehouse_rose', { built: safehousesBuilt(s), n: blocksOwned(s).length })}
              onClick={() => dispatch({ type: 'buildSafehouse', blockId: id })}
            >
              {t('block.build_safehouse', { cost: money(safehousePrice(s, data)) })}
            </Btn>
          )}
        </div>
      ) : (
        <AttackForm key={id} blockId={id} />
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
            <GuideButton page="city" />
          </div>
        </div>
        {encOutsidePanel && !encCard?.scene && lo !== 'short' && <VisitPanel target="encounter" overlay />}
      </div>
      <div class="right-col scroll">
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
