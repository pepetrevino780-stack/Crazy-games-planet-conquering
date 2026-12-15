// HQ shop cards (Lifestyle, Pets, Office items): the 32×32 icon, the name, the price and what it does in plain
// words ("Anxiety −10 · Greed +3"). Owned cards get a gold border and OWNED; locked ones say why.
import type { ComponentChildren } from 'preact';
import { L, money, t } from '../i18n';
import { activityRose } from './activities';
import { activityBlockReason, activityPrice, activityUnlocked, lifestyleCost } from '../sim/lifestyle';
import { computeEconomy } from '../sim/economy';
import { data, dispatch, S } from '../store';
import type { ActivityDef } from '../content/types';
import { Btn, Icon } from './components';
import { rankGoal } from './locks';
import { officeLockWhy } from './officerepairs';

/** "+5" / "−10" with a real minus sign. */
export function signed(n: number): string {
  const v = Math.round(n * 100) / 100;
  return v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : '0';
}

/** Passive relief points → anxiety per minute of play (lifestyle.passive). */
function perMinute(points: number): number {
  return -points * data.lifestyle.passive.anxietyReliefPerPointPerMinute;
}

type Effects = Record<string, number | boolean | undefined>;

/** Effect keys from data/lifestyle.json in words; unknown keys are skipped rather than shown raw. */
export function effectWords(e: Effects, upkeepPerDay?: number): string[] {
  const out: string[] = [];
  const n = (k: string) => (typeof e[k] === 'number' ? (e[k] as number) : undefined);
  if (n('anxiety') !== undefined) out.push(t('eff.anxiety', { n: signed(n('anxiety')!) }));
  if (n('greed') !== undefined) out.push(t('eff.greed', { n: signed(n('greed')!) }));
  if (n('fedsSpike') !== undefined) out.push(t('eff.feds', { n: signed(n('fedsSpike')!) }));
  if (n('respectInVisits') !== undefined)
    out.push(t('eff.respect_visits', { n: signed(n('respectInVisits')!) }));
  if (n('fearInVisits') !== undefined) out.push(t('eff.fear_visits', { n: signed(n('fearInVisits')!) }));
  if (n('respectWithRivals') !== undefined)
    out.push(t('eff.respect_rivals', { n: signed(n('respectWithRivals')!) }));
  if (n('anxietyRelief') !== undefined)
    out.push(t('eff.anxiety_min', { n: signed(perMinute(n('anxietyRelief')!)) }));
  if (n('ambushChanceMult') !== undefined)
    out.push(t('eff.ambush', { n: signed(Math.round((n('ambushChanceMult')! - 1) * 100)) }));
  if (n('raidCashLossMult') !== undefined)
    out.push(t('eff.raid_cash', { n: Math.round((1 - n('raidCashLossMult')!) * 100) }));
  if (e.blocksAmbushOutcomes) out.push(t('eff.no_ambush'));
  if (e.unlocksLastResortOptions) out.push(t('eff.last_resort'));
  if (e.unlocksMusicTracks) out.push(t('eff.music'));
  if (upkeepPerDay) out.push(t('eff.upkeep', { amount: money(upkeepPerDay) }));
  return out;
}

export function ShopCard(props: {
  id: string;
  icon: string;
  name: string;
  effects: string[];
  flavor?: string;
  owned?: boolean;
  lockedWhy?: string | null;
  note?: ComponentChildren;
  action?: ComponentChildren;
}) {
  const cls = `shop-card px-panel${props.owned ? ' owned' : ''}${props.lockedWhy ? ' locked' : ''}`;
  return (
    <div class={cls} id={`card-${props.id}`}>
      <Icon k={props.icon} />
      <div class="name">{props.name}</div>
      {props.effects.length > 0 && <div class="effects">{props.effects.join(' · ')}</div>}
      {props.flavor && <div class="flavor">{props.flavor}</div>}
      {props.note}
      <div class="foot">
        {props.owned ? (
          <span class="owned-tag">{t('ui.owned')}</span>
        ) : props.lockedWhy ? (
          <span class="lock">{props.lockedWhy}</span>
        ) : (
          props.action
        )}
      </div>
    </div>
  );
}

function BuyFor({
  cost,
  onBuy,
  effects,
  lock,
}: {
  cost: number;
  onBuy: () => void;
  effects: string[];
  /** Why it can't be bought yet, beyond cash (the office stage it needs). */
  lock?: string | null;
}) {
  const s = S();
  return (
    <Btn
      class="gold buy"
      disabled={!!lock || s.cash < cost}
      why={lock ?? t('why.need', { amount: money(cost) })}
      tip={t('tip.buy_item', { effects: effects.join(' · ') })}
      onClick={onBuy}
    >
      {money(cost)}
    </Btn>
  );
}

export function LuxuryList({ items }: { items?: string[] }) {
  const s = S();
  return (
    <div class="card-grid">
      {data.lifestyle.luxury
        .filter((l) => !items || items.includes(l.id))
        .map((l) => {
          const cost = lifestyleCost(s, data, l.cost);
          return (
            <ShopCard
              id={l.id}
              icon={l.icon}
              name={L(l.name)}
              effects={effectWords({ anxiety: l.anxiety, greed: l.greed, fedsSpike: l.fedsSpike })}
              flavor={t(`lux.${l.id}.desc`)}
              owned={s.lifestyle.owned.includes(l.id)}
              lockedWhy={s.chapter.id < l.chapter ? t('lock.chapter', { chapter: l.chapter }) : null}
              action={
                <BuyFor
                  cost={cost}
                  effects={effectWords({ anxiety: l.anxiety, greed: l.greed, fedsSpike: l.fedsSpike })}
                  onBuy={() => dispatch({ type: 'buyLuxury', id: l.id })}
                />
              }
            />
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
    <div class="col" style={{ gap: '8px' }}>
      {hungry.length > 0 && (
        <Btn
          class="red block"
          disabled={s.cash < feedCost}
          why={t('why.need', { amount: money(feedCost) })}
          tip={t('tip.feed')}
          onClick={() => dispatch({ type: 'feedPets' })}
        >
          {t('pets.feed', { cost: money(feedCost) })}
        </Btn>
      )}
      <div class="card-grid">
        {data.lifestyle.pets
          .filter((p) => !items || items.includes(p.id))
          .map((p) => {
            const st = s.lifestyle.pets[p.id];
            return (
              <ShopCard
                id={p.id}
                icon={p.icon}
                name={L(p.name)}
                effects={effectWords(p.effects as Effects, p.upkeepPerDay)}
                flavor={t(`pet.${p.id}.desc`)}
                owned={!!st}
                note={st && st.unfedDays > 0 ? <div class="bad-t">{t('pets.hungry')}</div> : undefined}
                action={
                  <BuyFor
                    effects={effectWords(p.effects as Effects, p.upkeepPerDay)}
                    cost={lifestyleCost(s, data, p.cost)}
                    lock={officeLockWhy(p.id)}
                    onBuy={() => dispatch({ type: 'buyPet', id: p.id })}
                  />
                }
              />
            );
          })}
      </div>
    </div>
  );
}

export function OfficeItemList() {
  const s = S();
  return (
    <div class="card-grid">
      {data.lifestyle.officeItems.map((it) => (
        <ShopCard
          id={it.id}
          icon={it.icon}
          name={L(it.name)}
          effects={effectWords(it.effects as Effects, it.upkeepPerDay)}
          flavor={t(`item.${it.id}.desc`)}
          owned={s.lifestyle.officeItems.includes(it.id)}
          action={
            <BuyFor
              effects={effectWords(it.effects as Effects, it.upkeepPerDay)}
              cost={lifestyleCost(s, data, it.cost)}
              lock={officeLockWhy(it.id)}
              onBuy={() => dispatch({ type: 'buyOfficeItem', id: it.id })}
            />
          }
        />
      ))}
    </div>
  );
}

function cooldownWords(a: { cooldownMinutes?: number; cooldownDays?: number }): string | null {
  if (a.cooldownDays) return t('eff.cooldown_days', { n: a.cooldownDays });
  if (a.cooldownMinutes) return t('eff.cooldown_min', { n: a.cooldownMinutes });
  return null;
}

/** Why an activity can't be done right now, in words; null when only cash (or nothing) is missing. */
export function activityWhy(a: ActivityDef, reason: string | null): string | null {
  if (reason === 'locked')
    return a.unlock.rank !== undefined && a.unlock.rank > 0 ? rankGoal(a.unlock.rank) : t('lock.story_short');
  if (reason === 'cooldown') return t('activity.cooldown');
  if (reason === 'unknown') return t('activity.unknown');
  return null;
}

export function ActivityCards() {
  const s = S();
  const net = computeEconomy(s, data).netPerSec;
  return (
    <div class="card-grid">
      {data.lifestyle.activities
        .filter((a) => activityUnlocked(s, data, a) || !a.unlock.flag)
        .map((a) => {
          const reason = activityBlockReason(s, data, a.id, net);
          const price = activityPrice(s, data, a, net);
          const cd = cooldownWords(a);
          const why = activityWhy(a, reason);
          return (
            <ShopCard
              id={a.id}
              icon={a.icon}
              name={L(a.name)}
              effects={[t('eff.anxiety', { n: signed(a.anxiety) }), ...(cd ? [cd] : [])]}
              lockedWhy={why}
              action={
                <Btn
                  class="gold buy"
                  disabled={reason === 'cash'}
                  why={t('why.need', { amount: money(price) })}
                  tip={activityRose(net)}
                  onClick={() => dispatch({ type: 'doActivity', id: a.id })}
                >
                  {price > 0 ? money(price) : t('ui.go')}
                </Btn>
              }
            />
          );
        })}
    </div>
  );
}
