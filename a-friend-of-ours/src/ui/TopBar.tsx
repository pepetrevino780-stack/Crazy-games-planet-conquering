// Top bar (SPEC §15.1): meters, rival tags, the four police bars, settings gear. Two rows in portrait.
import { AGENCIES } from '../content/types';
import { assetUrl } from '../assets';
import { L, t } from '../i18n';
import { nextRankGate } from '../sim/ranks';
import { data, S, tab, type Tab } from '../store';
import { Meter } from './components';
import { layout } from './layout';
import { openModal } from './uistate';
import { sfx } from '../audio';

function RivalTags({ compact }: { compact?: boolean }) {
  const s = S();
  const list = Object.values(s.rivals).filter((r) => r.factionId !== s.player.factionId);
  if (compact) {
    // Four tiny faces in one square button; the full list opens in a sheet.
    return (
      <button
        class="rival-mini"
        data-tip={t('tip.rivals')}
        aria-label={t('ui.rivals')}
        onClick={() => openModal({ kind: 'rival', rivalId: '' })}
      >
        {list.slice(0, 4).map((r) => {
          const def = data.rival.get(r.id);
          const npc = def ? data.npc.get(def.npc) : undefined;
          const url = npc ? assetUrl(npc.portrait) : null;
          return url ? <img class={r.phase} src={url} alt="" draggable={false} /> : <span />;
        })}
      </button>
    );
  }
  return (
    <div class="rivals">
      {list.map((r) => {
        const def = data.rival.get(r.id);
        const npc = def ? data.npc.get(def.npc) : undefined;
        const url = npc ? assetUrl(npc.portrait) : null;
        const fac = data.faction.get(r.factionId);
        return (
          <button
            class={`rival-tag ${r.phase}`}
            style={{ borderColor: r.phase === 'rising' ? undefined : fac?.color }}
            data-tip={t('tip.rival', {
              name: npc?.name ?? r.id,
              family: L(fac?.name),
              phase: t(`rival.phase.${r.phase}`),
            })}
            aria-label={npc?.name ?? r.id}
            onClick={() => openModal({ kind: 'rival', rivalId: r.id })}
          >
            {url && <img src={url} alt="" draggable={false} />}
          </button>
        );
      })}
    </div>
  );
}

function Gear() {
  return (
    <button
      id="btn-settings"
      class="px-btn navy icon-btn"
      aria-label={t('ui.settings')}
      data-tip={t('ui.settings')}
      onClick={() => openModal({ kind: 'settings' })}
    >
      ⚙
    </button>
  );
}

function Help() {
  return (
    <button
      id="btn-help"
      class="px-btn navy icon-btn"
      aria-label={t('howto.title')}
      data-tip={t('howto.title')}
      onClick={() => openModal({ kind: 'howto' })}
    >
      ?
    </button>
  );
}

export function TopBar() {
  const s = S();
  const gate = nextRankGate(s, data);
  const respectLevel = gate ? gate.progress * 100 : 100;
  const lo = layout.value;
  const meter = (id: string, value: number, label: string, extra?: { warnAt?: number; shown?: number }) => (
    <Meter
      id={id}
      value={value}
      label={label}
      tip={t(`meter.${id}.tip`, { raid: data.agencies.thresholds.raid })}
      warnAt={extra?.warnAt}
      shown={extra?.shown}
      onClick={() => openModal({ kind: 'meter', id })}
    />
  );
  // YOU: how you are doing; HEAT: how close each agency is to coming through the door.
  const you = (
    <div class="group" id="you-group" role="group" aria-label={t('topbar.you')}>
      <span class="glabel" data-tip={t('tip.topbar.you')}>
        {t('topbar.you')}
      </span>
      {meter('fear', s.meters.fear, t('meter.fear'))}
      {meter('respect', respectLevel, t('meter.respect'), { shown: Math.floor(s.respect) })}
      {meter('greed', s.meters.greed, t('meter.greed'))}
      {meter('anxiety', s.meters.anxiety, t('meter.anxiety'), {
        warnAt: data.agencies.meters.anxiety.thresholds.paranoid,
      })}
    </div>
  );
  const heat = (
    <div class="group" id="heat-group" role="group" aria-label={t('topbar.heat')}>
      <span class="glabel" data-tip={t('tip.topbar.heat', { raid: data.agencies.thresholds.raid })}>
        {t('topbar.heat')}
      </span>
      {AGENCIES.map((a) =>
        meter(a, s.suspicion[a], `${t(`agency.short.${a}`)} (${L(data.agency.get(a)?.name)})`, {
          warnAt: data.agencies.thresholds.raid,
        }),
      )}
    </div>
  );
  if (lo === 'portrait') {
    return (
      <header class="topbar">
        <div class="line">
          {you}
          <Help />
          <Gear />
        </div>
        <div class="line">
          {heat}
          <RivalTags compact />
        </div>
      </header>
    );
  }
  return (
    <header class="topbar">
      {lo === 'landscape' && <span class="brand">{t('game.title')}</span>}
      {you}
      {heat}
      <span class="grow" />
      <RivalTags compact={lo === 'short'} />
      <Help />
      <Gear />
    </header>
  );
}

const TABS: Tab[] = ['desk', 'city', 'crew', 'hq'];

export function TabBar() {
  const s = S();
  const cityOpen = !!s.flags.city_unlocked;
  const badge: Partial<Record<Tab, boolean>> = {
    desk: tab.value !== 'desk' && !!s.visits.current && s.visits.current.stage === 'waiting',
    city: !!s.war || !!s.places.encounter,
    crew: s.crew.some((id) => s.npcs[id]?.status === 'jailed'),
  };
  return (
    <nav class="tabbar" id="tabbar">
      {TABS.map((id) => {
        const locked = id === 'city' && !cityOpen;
        return (
          <button
            id={`tab-${id}`}
            class={tab.value === id ? 'on' : ''}
            disabled={locked}
            data-tip={locked ? t('tab.city_locked') : t(`tip.tab.${id}`)}
            onClick={() => {
              sfx('click');
              tab.value = id;
            }}
          >
            {locked ? '🔒 ' : ''}
            {t(`tab.${id}`)}
            {badge[id] && <span class="badge" />}
          </button>
        );
      })}
    </nav>
  );
}
