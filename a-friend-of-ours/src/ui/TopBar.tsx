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
        title={t('ui.rivals')}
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
            title={`${npc?.name ?? r.id} · ${L(fac?.name)} · ${t(`rival.phase.${r.phase}`)}`}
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
      class="px-btn navy"
      style={{ minHeight: '40px', minWidth: '40px', padding: 0 }}
      aria-label={t('ui.settings')}
      title={t('ui.settings')}
      onClick={() => openModal({ kind: 'settings' })}
    >
      ⚙
    </button>
  );
}

export function TopBar() {
  const s = S();
  const gate = nextRankGate(s, data);
  const respectLevel = gate ? gate.progress * 100 : 100;
  const lo = layout.value;
  const meters = (
    <div class="group">
      <Meter
        id="fear"
        value={s.meters.fear}
        label={t('meter.fear')}
        onClick={() => openModal({ kind: 'meter', id: 'fear' })}
      />
      <Meter
        id="respect"
        value={respectLevel}
        label={`${t('meter.respect')} ${Math.floor(s.respect)}`}
        onClick={() => openModal({ kind: 'meter', id: 'respect' })}
      />
      <Meter
        id="greed"
        value={s.meters.greed}
        label={t('meter.greed')}
        onClick={() => openModal({ kind: 'meter', id: 'greed' })}
      />
      <Meter
        id="anxiety"
        value={s.meters.anxiety}
        label={t('meter.anxiety')}
        warnAt={data.agencies.meters.anxiety.thresholds.paranoid}
        onClick={() => openModal({ kind: 'meter', id: 'anxiety' })}
      />
    </div>
  );
  const police = (
    <div class="group">
      {AGENCIES.map((a) => (
        <Meter
          id={a}
          value={s.suspicion[a]}
          label={L(data.agency.get(a)?.name)}
          warnAt={data.agencies.thresholds.raid}
          onClick={() => openModal({ kind: 'meter', id: a })}
        />
      ))}
    </div>
  );
  if (lo === 'portrait') {
    return (
      <header class="topbar">
        <div class="line">
          {meters}
          <Gear />
        </div>
        <div class="line">
          {police}
          <RivalTags compact />
        </div>
      </header>
    );
  }
  return (
    <header class="topbar">
      <span class="brand">{t('game.title')}</span>
      {meters}
      <span class="grow" />
      <RivalTags compact={lo === 'short'} />
      {police}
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
    <nav class="tabbar">
      {TABS.map((id) => {
        const locked = id === 'city' && !cityOpen;
        return (
          <button
            id={`tab-${id}`}
            class={tab.value === id ? 'on' : ''}
            disabled={locked}
            title={locked ? t('tab.city_locked') : undefined}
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
