// The block panel (0.4.0 §6): who holds it, What you get, Risks, then defend (your block) or attack (theirs).
// For a family's block it opens with the family: emblem, boss, strength, mood and what they want.
import { useState } from 'preact/hooks';
import type { Owner } from '../content/types';
import { L, money, t } from '../i18n';
import { blockInfo, rivalAttitude, strengthTrend } from '../sim/families';
import { attackBlockReason, attackOdds } from '../sim/turf';
import { forceMult } from '../sim/squads';
import { safehousePrice, safehousesBuilt } from '../sim/prices';
import { blocksOwned } from '../sim/helpers';
import { factionBlocks, factionStrength, rivalForFaction } from '../sim/rivals';
import { data, dispatch, S } from '../store';
import { Btn } from './components';
import { PixelImage } from './gfx';
import { emblemUrl } from './emblems';
import { citySel, openModal } from './uistate';

export function ownerName(o: Owner): string {
  if (o === 'player') return t('owner.you');
  if (o === 'neutral') return t('owner.neutral');
  return L(data.faction.get(o)?.name);
}

export function Emblem({ faction }: { faction: string }) {
  const url = emblemUrl(faction);
  return url ? <img class="emblem" src={url} alt="" draggable={false} /> : null;
}

/** For a family's block: who they are, how strong, how they feel about you, what they want. */
function FamilyHeader({ faction }: { faction: string }) {
  const s = S();
  const r = rivalForFaction(s, data, faction);
  const def = r ? data.rival.get(r.id) : undefined;
  const fac = data.faction.get(faction as 'ferro');
  if (!r || !def || !fac) return null;
  const npc = data.npc.get(def.npc);
  const att = rivalAttitude(s, data, r);
  return (
    <div class="row family-head" style={{ alignItems: 'flex-start' }}>
      <div class="boss-face" style={{ borderColor: fac.color }}>
        <PixelImage k={npc?.portrait ?? 'portrait_civilian_generic'} w={64} h={64} fill="#16352a" />
      </div>
      <div class="col grow" style={{ gap: '2px' }}>
        <div class="row" style={{ gap: '4px' }}>
          <Emblem faction={faction} />
          <span class="title">{t('block.family', { family: L(fac.name) })}</span>
        </div>
        <div class="dim">{t('families.boss', { name: npc?.name ?? '' })}</div>
        <div>
          <span data-tip={t('tip.trend')}>
            {t('families.strength', { n: factionStrength(s, r.factionId) })} ·{' '}
            {trendText(strengthTrend(s, r))}
          </span>{' '}
          · <span data-tip={t(`tip.attitude.${att}`)}>{t(`attitude.${att}`)}</span>
        </div>
        <div class="dim">{t('families.wants', { text: t(`rival.${r.id}.wants`) })}</div>
        <Btn
          class="navy"
          tip={t('tip.family_file')}
          onClick={() => openModal({ kind: 'rival', rivalId: r.id })}
        >
          {t('block.family_file')}
        </Btn>
      </div>
    </div>
  );
}

export function trendText(n: number): string {
  if (n > 0) return t('families.trend_up', { n });
  if (n < 0) return t('families.trend_down', { n: -n });
  return t('families.trend_flat');
}

/** What you get and Risks: the same summary the attack dialog shows next to the odds. */
export function BlockSummary({ id }: { id: string }) {
  const s = S();
  const info = blockInfo(s, data, id);
  const def = data.block.get(id);
  const b = s.blocks[id];
  if (!info || !def || !b) return null;
  const mine = b.owner === 'player';
  const district = L(data.district.get(def.district)?.name);
  const fac = data.faction.get(s.player.factionId ?? 'ferro') ?? data.factions.factions[0];
  const rankName = info.rank ? L(fac.ladder[Math.min(info.rank.rank, fac.ladder.length - 1)]) : '';
  const owner = b.owner;
  return (
    <div class="col block-summary" style={{ gap: '4px' }}>
      <div class="sum-title" data-tip={t('tip.block.get')}>
        {t('block.get.title')}
      </div>
      <ul class="sum-list">
        <li data-tip={t('tip.block.lots')}>{t('block.get.lots', { lots: info.lots })}</li>
        {!mine && <li>{t('block.get.respect', { n: Math.round(info.respect) })}</li>}
        <li>
          {info.places.length
            ? t('block.get.places', { list: info.places.map((p) => L(data.place.get(p)?.name)).join(', ') })
            : t('block.get.no_places')}
        </li>
        <li>{t('block.get.capo', { district, pct: info.capoBonusPct })}</li>
        {info.rank && (
          <li>
            {t('block.get.rank', {
              rank: rankName,
              need: info.rank.need,
              have: Math.min(info.rank.have, info.rank.need),
            })}
          </li>
        )}
      </ul>
      <div class="sum-title" data-tip={t('tip.block.risk')}>
        {t('block.risk.title')}
      </div>
      <ul class="sum-list">
        <li>{t('block.risk.borders', { list: info.borders.map(ownerName).join(', ') })}</li>
        {info.ownerStrength !== null && owner !== 'player' && owner !== 'neutral' && (
          <li>
            {t('block.risk.strength', {
              family: L(data.faction.get(owner)?.name),
              n: info.ownerStrength,
              blocks: factionBlocks(s, owner).length,
            })}
          </li>
        )}
        <li>{t('block.risk.heat', { cops: Math.round(info.heat.cops), da: Math.round(info.heat.da) })}</li>
        {mine ? (
          <>
            <li>{t('block.risk.lose_mine', { lots: info.lots, n: info.idleIfLost })}</li>
            <li class={info.threat ? 'bad' : 'good'}>
              {info.threat
                ? t('block.risk.threat', {
                    family: L(data.faction.get(info.threat.faction as 'ferro')?.name),
                    pct: Math.round(info.threat.pRival * 100),
                  })
                : t('block.risk.safe')}
            </li>
          </>
        ) : (
          <li>{t('block.risk.lose_new')}</li>
        )}
      </ul>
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
    <div class="col attack-form">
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
      <div class="dim" style={{ fontSize: 'var(--b-s)' }} id="attack-force" data-tip={t('tip.attack.force')}>
        {t('attack.force', { mult: (Math.round(forceMult(s, data) * 100) / 100).toString() })}
      </div>
      <div class="dim" style={{ fontSize: 'var(--b-s)' }}>
        {t('attack.heat')}
      </div>
    </div>
  );
}

function DefendForm({ id }: { id: string }) {
  const s = S();
  const b = s.blocks[id];
  if (!b) return null;
  return (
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
  );
}

export function BlockPanel({ id }: { id: string }) {
  const s = S();
  const def = data.block.get(id);
  const b = s.blocks[id];
  if (!def || !b) return null;
  const places = data.city.places.filter((p) => p.block === id);
  const family = b.owner !== 'player' && b.owner !== 'neutral' ? b.owner : null;
  return (
    <div class="col">
      <div class="h-title" style={{ margin: 0 }}>
        {def.name}
      </div>
      <div class="dim">
        {L(data.district.get(def.district)?.name)} · {ownerName(b.owner)}
      </div>
      {family && <FamilyHeader faction={family} />}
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
      <BlockSummary id={id} />
      {places.map((p) => (
        <Btn
          class="navy block"
          tip={t('tip.place', { name: L(p.name), district: L(data.district.get(p.district)?.name) })}
          onClick={() => (citySel.value = { kind: 'place', id: p.id })}
        >
          {L(p.name)}
        </Btn>
      ))}
      {b.owner === 'player' ? <DefendForm id={id} /> : <AttackForm key={id} blockId={id} />}
    </div>
  );
}
