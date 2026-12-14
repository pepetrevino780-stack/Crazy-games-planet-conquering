// Every modal (SPEC §15.2: full-width sheets in portrait). One at a time, from the queue in uistate.
import { L, money, num, t } from '../i18n';
import { GoalsSheet } from './goals';
import { HowToPlay } from './howto';
import { sceneHeadlineRect } from '../assets';
import { chapterSummary } from '../sim/chapters';
import { rankTitle } from '../sim/ranks';
import { tributeCost } from '../sim/rivals';
import { activeCrew, blocksOwned, npcName } from '../sim/helpers';
import { offerAvailable } from '../sim/offers';
import { data, dispatch, S, sim, hasGame } from '../store';
import { adsEnabled, midgameAd, rewardedAd } from '../platform';
import { Btn, Icon, Modal, VideoTag } from './components';
import { PixelImage } from './gfx';
import { NpcFace } from './faces';
import { closeModal, modals, openModal, toast, type ModalSpec } from './uistate';
import { SettingsModal } from './settings';
import { CreditsModal } from './credits';
import { BribeTable } from './hq';
import { LuxuryList, PetList } from './shopcards';
import { HireList, npcPortrait, roleName } from './crew';
import { ownerName } from './city';
import { NATURAL_BREAKS } from './adbreaks';
import { AwayDetails, RestButton, RestModal } from './retention';
import { EarnerPicker } from './earnerpicker';

function close(adBreak = true): void {
  const m = closeModal();
  if (adBreak && m && NATURAL_BREAKS.has(m.kind)) void midgameAd(performance.now());
}

function fmtDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h ? t('time.hm', { h, m }) : t('time.m', { m: Math.max(1, m) });
}

function Away({ m }: { m: Extract<ModalSpec, { kind: 'away' }> }) {
  const { s, ctx } = sim();
  const r = m.report;
  const canDouble = offerAvailable(s, ctx, 'double') && adsEnabled();
  return (
    <Modal
      title={t('away.title')}
      onClose={() => {
        dispatch({ type: 'acceptOffer', offer: 'double', viaAd: false });
        close();
      }}
      foot={
        <>
          {canDouble && (
            <Btn
              class="navy"
              onClick={async () => {
                const ok = await rewardedAd();
                if (ok) dispatch({ type: 'acceptOffer', offer: 'double', viaAd: true });
                else {
                  toast(t('ad.unavailable'));
                  dispatch({ type: 'acceptOffer', offer: 'double', viaAd: false });
                }
                close(false);
              }}
            >
              <VideoTag /> {t('away.double')}
            </Btn>
          )}
          <Btn
            class="gold"
            id="away-collect"
            onClick={() => {
              dispatch({ type: 'acceptOffer', offer: 'double', viaAd: false });
              close();
            }}
          >
            {t('away.collect')}
          </Btn>
        </>
      }
    >
      <div>{t('away.gone', { time: fmtDuration(r.seconds) })}</div>
      <div class="num gold-t" style={{ fontSize: 'var(--t-m)' }}>
        {r.earned >= 0 ? '+' : ''}
        {money(r.earned)}
      </div>
      <AwayDetails r={r} />
      {r.headlines.map((k) => (
        <div class="news" style={{ cursor: 'default' }}>
          <div class="headline">{t(k)}</div>
        </div>
      ))}
    </Modal>
  );
}

function NewsArchive() {
  const s = S();
  const latest = s.news[0];
  const rect = sceneHeadlineRect('scene_newspaper');
  return (
    <Modal title={t('news.archive')} onClose={() => close()}>
      <div style={{ aspectRatio: '256 / 144', width: '100%' }}>
        <PixelImage
          k="scene_newspaper"
          w={256}
          h={144}
          fill="#0b0b0b"
          redrawKey={latest?.text.en}
          overlay={(g) => {
            if (!rect || !latest) return;
            const [x, y, w, h] = rect;
            g.fillStyle = '#0b0b0b';
            g.textBaseline = 'middle';
            g.textAlign = 'center';
            let size = 9;
            const text = L(latest.text).toUpperCase();
            do {
              g.font = `${size}px "VT323", monospace`;
              size -= 1;
            } while (g.measureText(text).width > w && size > 5);
            g.fillText(text, x + w / 2, y + h / 2, w);
          }}
        />
      </div>
      {s.news.slice(0, 10).map((n) => (
        <div class="row" style={{ alignItems: 'flex-start' }}>
          <span class="tag">{t('news.day', { n: n.day })}</span>
          <span>{L(n.text)}</span>
        </div>
      ))}
      {!s.news.length && <div class="dim">{t('news.empty')}</div>}
    </Modal>
  );
}

function WarResultModal({ m }: { m: Extract<ModalSpec, { kind: 'war' }> }) {
  const r = m.result;
  const block = data.block.get(r.blockId)?.name ?? r.blockId;
  const enemy = r.playerAttacked ? r.defender : r.attacker;
  return (
    <Modal
      title={r.won ? t('war.won') : t('war.lost')}
      onClose={() => close()}
      foot={
        <Btn class="gold" onClick={() => close()}>
          {t('ui.continue')}
        </Btn>
      }
    >
      <div style={{ aspectRatio: '256 / 144', width: '100%' }}>
        <PixelImage k="scene_war" w={256} h={144} fill="#0b0b0b" />
      </div>
      <div>
        {t(
          r.playerAttacked
            ? r.won
              ? 'war.text_took'
              : 'war.text_failed'
            : r.won
              ? 'war.text_held'
              : 'war.text_lost',
          { block, family: ownerName(enemy) },
        )}
      </div>
      <div class="row wrap">
        <span class="tag">{t('war.losses_you', { n: r.lossesPlayer })}</span>
        <span class="tag">{t('war.losses_them', { n: r.lossesEnemy })}</span>
        {r.respect > 0 && (
          <span class="tag good">
            +{Math.round(r.respect)} {t('meter.respect')}
          </span>
        )}
        {r.won && r.playerAttacked && <span class="tag">{t('war.garrison', { n: r.garrison })}</span>}
      </div>
    </Modal>
  );
}

function WeekModal({ m }: { m: Extract<ModalSpec, { kind: 'week' }> }) {
  const w = m.summary;
  return (
    <Modal
      title={t('week.title', { n: w.week })}
      onClose={() => close()}
      foot={
        <>
          <RestButton before={() => close(false)} />
          <Btn class="gold" onClick={() => close()}>
            {t('ui.continue')}
          </Btn>
        </>
      }
    >
      <div class="row wrap">
        <span class="tag good">{t('week.earned', { amount: money(w.earned) })}</span>
        <span class="tag">{t('week.wages', { amount: money(w.wages) })}</span>
        <span class="tag">{t('week.bribes', { amount: money(w.bribes) })}</span>
        <span class="tag">{t('week.raids', { n: w.raids })}</span>
        <span class="tag">{t('week.wars', { n: w.wars })}</span>
      </div>
      <div>{t('week.rate', { rate: money(w.incomePerSec) })}</div>
    </Modal>
  );
}

function CrewFace({ id }: { id: string }) {
  const s = S();
  const n = s.npcs[id];
  const key = n ? npcPortrait(n) : 'portrait_civilian_generic';
  return (
    <div class="col" style={{ alignItems: 'center', width: '72px', gap: '4px' }}>
      <div style={{ width: '64px', height: '64px', border: '3px solid #0b0b0b' }}>
        <NpcFace npc={n} fallback={key} />
      </div>
      <span style={{ fontSize: '1.125rem', textAlign: 'center' }}>{npcName(s, data, id).split(' ')[0]}</span>
    </div>
  );
}

function ChapterEnd() {
  const s = S();
  const sum = chapterSummary(s);
  return (
    <Modal
      title={L(data.chapters.chapters.find((c) => c.id === sum.chapter)?.title)}
      wide
      onClose={() => close()}
      foot={
        <>
          <RestButton before={() => close(false)} />
          <Btn class="gold" onClick={() => close()}>
            {t('chapter.keep_playing')}
          </Btn>
        </>
      }
    >
      <div style={{ aspectRatio: '256 / 144', width: '100%' }}>
        <PixelImage k="scene_chapter_end" w={256} h={144} fill="#0b0b0b" />
      </div>
      <div class="stamp-big" style={{ alignSelf: 'center' }}>
        {t('chapter.complete')}
      </div>
      <div class="row wrap">
        <span class="tag">{t('chapter.days', { n: sum.days })}</span>
        <span class="tag">{t('chapter.earned', { amount: money(sum.earned) })}</span>
        <span class="tag">{t('chapter.respect', { n: num(sum.respect) })}</span>
        <span class="tag">{t('chapter.blocks', { n: sum.blocks })}</span>
        <span class="tag">{t('chapter.wars', { won: sum.warsWon, lost: sum.warsLost })}</span>
        <span class="tag">{t('chapter.raids', { n: sum.raids })}</span>
      </div>
      {sum.trusted.length > 0 && (
        <>
          <div class="h-title">{t('chapter.trusted')}</div>
          <div class="row wrap">
            {sum.trusted.map((id) => (
              <CrewFace id={id} />
            ))}
          </div>
        </>
      )}
      {sum.crossed.length > 0 && (
        <>
          <div class="h-title">{t('chapter.crossed')}</div>
          <div class="row wrap">
            {sum.crossed.map((id) => (
              <CrewFace id={id} />
            ))}
          </div>
        </>
      )}
      <div class="px-panel cream" style={{ padding: '10px', textAlign: 'center' }}>
        {t('chapter.next_soon')}
      </div>
    </Modal>
  );
}

function Silence() {
  const s = S();
  const cost = tributeCost(s, data);
  const hasCapo = activeCrew(s).some((n) => n.role === 'capo');
  return (
    <Modal title={t('silence.title')} onClose={() => close()}>
      <div style={{ width: '96px', height: '96px', alignSelf: 'center' }}>
        <PixelImage k="portrait_shepherd_hands" w={64} h={64} fill="#16352a" />
      </div>
      <div>{t('silence.text', { day: s.silence?.untilDay ?? s.clock.day })}</div>
      {s.silence && (
        <div class="col" style={{ gap: '4px' }}>
          <Btn
            class="gold block"
            disabled={s.cash < cost}
            onClick={() => dispatch({ type: 'payTribute', kind: 'cash' }) && close()}
          >
            {t('silence.pay', { amount: money(cost) })}
          </Btn>
          <Btn
            class="navy block"
            disabled={blocksOwned(s).length <= 1}
            onClick={() => dispatch({ type: 'payTribute', kind: 'block' }) && close()}
          >
            {t('silence.block')}
          </Btn>
          <Btn
            class="navy block"
            disabled={!hasCapo}
            onClick={() => dispatch({ type: 'payTribute', kind: 'capo' }) && close()}
          >
            {t('silence.capo')}
          </Btn>
          <Btn class="red block" onClick={() => close()}>
            {t('silence.wait')}
          </Btn>
        </div>
      )}
    </Modal>
  );
}

function MeterHelp({ id }: { id: string }) {
  const s = S();
  const agency = data.agency.get(id as 'cops');
  const value = agency
    ? s.suspicion[agency.id]
    : id === 'respect'
      ? s.respect
      : (s.meters as Record<string, number>)[id];
  return (
    <Modal title={agency ? L(agency.name) : t(`meter.${id}`)} onClose={() => close()}>
      <div class="row">
        <Icon k={`meter_${id}`} />
        <span class="num gold-t">{Math.round(value ?? 0)}</span>
      </div>
      <div>{t(`meter.${id}.help`)}</div>
      {id === 'respect' && <div class="dim">{L(rankTitle(s, data))}</div>}
      {agency?.bribe && (
        <Btn
          class="navy"
          onClick={() => (close(false), openModal({ kind: 'bribes', agencies: [agency.id] }))}
        >
          {t('place.bribe')}
        </Btn>
      )}
    </Modal>
  );
}

function RivalInfo({ id }: { id: string }) {
  const s = S();
  const ids = id ? [id] : Object.keys(s.rivals).filter((r) => s.rivals[r].factionId !== s.player.factionId);
  return (
    <Modal title={t('rival.title')} onClose={() => close()}>
      {ids.map((rid) => {
        const r = s.rivals[rid];
        const def = data.rival.get(rid);
        if (!r || !def) return null;
        const fac = data.faction.get(r.factionId);
        const npc = data.npc.get(def.npc);
        const blocks = Object.values(s.blocks).filter((b) => b.owner === r.factionId).length;
        return (
          <div class="row" style={{ alignItems: 'flex-start' }}>
            <div
              style={{
                width: '64px',
                height: '64px',
                border: `3px solid ${fac?.color ?? '#0b0b0b'}`,
                flex: 'none',
              }}
            >
              <PixelImage k={npc?.portrait ?? 'portrait_civilian_generic'} w={64} h={64} fill="#16352a" />
            </div>
            <div class="col" style={{ gap: '4px' }}>
              <div class="h-title" style={{ margin: 0 }}>
                {npc?.name}
              </div>
              <div>
                {L(fac?.name)} · {t(`rival.phase.${r.phase}`)}
              </div>
              <div class="dim">
                {t('rival.blocks', { n: blocks })} · {t(`rival.stat.${def.stat}`)}:{' '}
                {Math.round(r.stats[def.stat] ?? 0)}
              </div>
              <div class="dim">{L(fac?.feel)}</div>
            </div>
          </div>
        );
      })}
    </Modal>
  );
}

function NpcInfo({ id }: { id: string }) {
  const s = S();
  const n = s.npcs[id];
  if (!n) return null;
  const def = data.npc.get(id);
  return (
    <Modal title={npcName(s, data, id)} onClose={() => close()}>
      <div class="row" style={{ alignItems: 'flex-start' }}>
        <div style={{ width: '128px', height: '128px', border: '3px solid #0b0b0b', flex: 'none' }}>
          <NpcFace npc={n} fallback={npcPortrait(n)} />
        </div>
        <div class="col" style={{ gap: '4px' }}>
          <div>{roleName(n.role) || def?.role}</div>
          <div class="dim">
            {t('crew.loyalty')}: {Math.round(n.loyalty)}
          </div>
          {def?.voice && <div class="dim">{def.voice}</div>}
        </div>
      </div>
    </Modal>
  );
}

function Confirm({ m }: { m: Extract<ModalSpec, { kind: 'confirm' }> }) {
  return (
    <Modal
      title={m.title}
      onClose={() => close()}
      foot={
        <>
          <Btn class="navy" onClick={() => close()}>
            {t('ui.cancel')}
          </Btn>
          <Btn
            class={m.danger ? 'red' : 'gold'}
            id="confirm-yes"
            onClick={() => {
              close();
              m.onYes();
            }}
          >
            {m.yes}
          </Btn>
        </>
      }
    >
      <div>{m.text}</div>
    </Modal>
  );
}

export function ModalHost() {
  const m = modals.value[0];
  if (!m) return null;
  const menuSafe =
    m.kind === 'settings' || m.kind === 'credits' || m.kind === 'confirm' || m.kind === 'howto';
  if (!menuSafe && !hasGame()) {
    closeModal();
    return null;
  }
  switch (m.kind) {
    case 'settings':
      return <SettingsModal onClose={() => close()} />;
    case 'credits':
      return <CreditsModal onClose={() => close()} />;
    case 'goals':
      return (
        <Modal title={t('goals.title')} onClose={() => close()}>
          <GoalsSheet />
        </Modal>
      );
    case 'howto':
      return (
        <Modal title={t('howto.title')} onClose={() => close()} wide>
          <HowToPlay />
        </Modal>
      );
    case 'away':
      return <Away m={m} />;
    case 'rest':
      return <RestModal />;
    case 'rankUp': {
      const s = S();
      return (
        <Modal
          title={t('rank.title')}
          onClose={() => close()}
          foot={
            <Btn class="gold" onClick={() => close()}>
              {t('ui.continue')}
            </Btn>
          }
        >
          <div class="stamp-big" style={{ alignSelf: 'center', margin: '16px 0' }}>
            {L(rankTitle(s, data))}
          </div>
          <div style={{ textAlign: 'center' }}>{t(`rank.text.${Math.min(m.rank, 4)}`)}</div>
        </Modal>
      );
    }
    case 'raid':
      return (
        <Modal
          title={t('raid.title', { agency: L(data.agency.get(m.agency)?.name) })}
          onClose={() => close()}
          foot={
            <Btn class="gold" onClick={() => close()}>
              {t('ui.continue')}
            </Btn>
          }
        >
          <div style={{ aspectRatio: '256 / 144', width: '100%' }}>
            <PixelImage k="scene_raid" w={256} h={144} fill="#0b0b0b" />
          </div>
          <div>
            {m.businessId
              ? t('raid.text', {
                  business: L(data.business.get(m.businessId)?.name),
                  n: m.copies,
                  cash: money(m.cashLost),
                })
              : t('raid.text_cash', { cash: money(m.cashLost) })}
          </div>
          <div class="dim">{t('raid.tip')}</div>
        </Modal>
      );
    case 'crisis':
      return (
        <Modal
          title={t(`crisis.${m.crisisId}.title`)}
          onClose={() => close()}
          foot={
            <Btn class="gold" onClick={() => close()}>
              {t('ui.continue')}
            </Btn>
          }
        >
          <div>
            {t(`crisis.${m.crisisId}.text`, {
              detail: m.detail ? L(data.business.get(m.detail)?.name) || npcNameSafe(m.detail) : '',
            })}
          </div>
        </Modal>
      );
    case 'news':
      return <NewsArchive />;
    case 'war':
      return <WarResultModal m={m} />;
    case 'week':
      return <WeekModal m={m} />;
    case 'chapterEnd':
      return <ChapterEnd />;
    case 'silence':
      return <Silence />;
    case 'ending': {
      const e = data.endings.endings.find((x) => x.id === m.id);
      return (
        <Modal title={L(e?.title)} onClose={() => close()}>
          {e?.scene && (
            <div style={{ aspectRatio: '256 / 144', width: '100%' }}>
              <PixelImage k={`scene_${e.scene}`} w={256} h={144} fill="#0b0b0b" />
            </div>
          )}
          <div>{L(e?.epilogue)}</div>
        </Modal>
      );
    }
    case 'meter':
      return <MeterHelp id={m.id} />;
    case 'rival':
      return <RivalInfo id={m.rivalId} />;
    case 'bribes':
      return (
        <Modal title={t('hq.bribes')} onClose={() => close()}>
          <BribeTable agencies={m.agencies} />
        </Modal>
      );
    case 'hire':
      return (
        <Modal title={t('crew.hire')} onClose={() => close()}>
          <HireList roles={m.roles} />
        </Modal>
      );
    case 'shop':
      return (
        <Modal title={t(m.shop === 'pets' ? 'hq.pets' : 'hq.luxury')} onClose={() => close()}>
          {m.shop === 'pets' ? <PetList items={m.items} /> : <LuxuryList items={m.items} />}
        </Modal>
      );
    case 'npc':
      return <NpcInfo id={m.npcId} />;
    case 'earner':
      return <EarnerPicker npcId={m.npcId} />;
    case 'confirm':
      return <Confirm m={m} />;
  }
}

function npcNameSafe(id: string): string {
  return hasGame() ? npcName(S(), data, id) : id;
}
