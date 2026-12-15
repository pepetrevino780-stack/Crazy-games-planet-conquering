// Families (0.4.0 §6): every family in Port Haven with its emblem, boss, blocks, strength and trend, how it
// stands toward you, what it wants and its last moves. The legend under the map names each color and emblem.
import { Minimap, ZoomControls } from './citymap';
import { L, t } from '../i18n';
import { rivalAttitude, strengthTrend } from '../sim/families';
import { factionBlocks, factionStrength } from '../sim/rivals';
import { blocksOwned } from '../sim/helpers';
import type { RivalMove } from '../sim/state';
import { data, S } from '../store';
import { Btn, Modal } from './components';
import { PixelImage } from './gfx';
import { Emblem, trendText } from './cityblock';
import { closeModal, openModal } from './uistate';

function moveText(m: RivalMove): string {
  return t(`families.move.${m.kind}`, { day: m.day, block: data.block.get(m.blockId)?.name ?? m.blockId });
}

function FamilyCard({ rivalId }: { rivalId: string }) {
  const s = S();
  const r = s.rivals[rivalId];
  const def = data.rival.get(rivalId);
  const fac = r ? data.faction.get(r.factionId) : undefined;
  if (!r || !def || !fac) return null;
  const npc = data.npc.get(def.npc);
  const att = rivalAttitude(s, data, r);
  const moves = r.moves ?? [];
  return (
    <div class="px-panel card family-card" style={{ borderColor: fac.color }}>
      <div class="row" style={{ alignItems: 'flex-start' }}>
        <div class="boss-face" style={{ borderColor: fac.color }}>
          <PixelImage k={npc?.portrait ?? 'portrait_civilian_generic'} w={64} h={64} fill="#16352a" />
        </div>
        <div class="col grow" style={{ gap: '2px' }}>
          <div class="row" style={{ gap: '4px' }}>
            <Emblem faction={r.factionId} />
            <span class="title">{L(fac.name)}</span>
          </div>
          <div class="dim">
            {t('families.boss', { name: npc?.name ?? '' })} · {t(`rival.phase.${r.phase}`)}
          </div>
          <div>
            {t('families.blocks', { n: factionBlocks(s, r.factionId).length })} ·{' '}
            <span data-tip={t('tip.trend')}>
              {t('families.strength', { n: factionStrength(s, r.factionId) })}{' '}
              {trendText(strengthTrend(s, r))}
            </span>
          </div>
          <div>
            <span class={`attitude ${att}`} data-tip={t(`tip.attitude.${att}`)}>
              {t(`attitude.${att}`)}
            </span>{' '}
            · {t(`rival.stat.${def.stat}`)}: {Math.round(r.stats[def.stat] ?? 0)}
          </div>
          <div class="dim">{t('families.wants', { text: t(`rival.${r.id}.wants`) })}</div>
        </div>
      </div>
      <div class="sum-title">{t('families.moves')}</div>
      {moves.length ? (
        <ul class="sum-list">
          {moves.map((m) => (
            <li class={m.kind === 'took' ? 'bad' : m.kind === 'lost' ? 'good' : ''}>{moveText(m)}</li>
          ))}
        </ul>
      ) : (
        <div class="dim">{t('families.no_moves')}</div>
      )}
    </div>
  );
}

/** The Families panel; `focus` puts one family first (a block's "Family file", a top-bar rival tag). */
export function FamiliesModal({ focus }: { focus?: string }) {
  const s = S();
  const ids = Object.keys(s.rivals).sort((a, b) => (a === focus ? -1 : b === focus ? 1 : 0));
  return (
    <Modal title={t('families.title')} onClose={() => closeModal()} wide>
      {ids.map((id) => (
        <FamilyCard key={id} rivalId={id} />
      ))}
    </Modal>
  );
}

/** Under the map: each color and emblem named, and the way into the Families panel. */
/** The map's key. In portrait it also carries the zoom buttons, so they never cover the small map. */
export function Legend({ zoom }: { zoom?: boolean }) {
  const s = S();
  return (
    <div class="city-legend row wrap" id="city-legend">
      {zoom && <ZoomControls />}
      <Minimap />
      <span class="legend-item" data-tip={t('tip.legend.you', { n: blocksOwned(s).length })}>
        <span class="swatch" style={{ background: '#d4a64a' }} />
        {t('families.legend.you')}
      </span>
      {data.factions.factions.map((f) => (
        <span
          class="legend-item"
          data-tip={t('tip.legend', { family: L(f.name), n: factionBlocks(s, f.id).length })}
        >
          <Emblem faction={f.id} />
          {L(f.name)}
        </span>
      ))}
      <span class="legend-item" data-tip={t('tip.legend.neutral')}>
        <span class="swatch" style={{ background: 'transparent' }} />
        {t('families.legend.neutral')}
      </span>
      <Btn
        class="navy"
        id="families-open"
        tip={t('tip.families')}
        onClick={() => openModal({ kind: 'rival', rivalId: '' })}
      >
        {t('families.open')}
      </Btn>
    </div>
  );
}
