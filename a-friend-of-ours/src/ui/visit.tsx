// The visit dialogue (SPEC §8, §15.1): portrait, name, text, numbered options with effect arrows,
// then the result. Used for office visits and city encounters; scene cards get a cinematic frame.
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { Card, Condition } from '../content/types';
import { speakerPortraitKey } from '../assets';
import { L, money, t } from '../i18n';
import { previewEffects } from '../sim/storylets/preview';
import {
  getVisit,
  optionAllowed,
  optionVisible,
  visitWaitedMs,
  type VisitTarget,
} from '../sim/storylets/visits';
import type { GameState, VisitState } from '../sim/state';
import { offerAvailable, offerCashCost } from '../sim/offers';
import { npcName } from '../sim/helpers';
import { lastChoiceWith } from '../sim/memory';
import type { ChoiceRef } from '../sim/state';
import { data, dispatch, S, sim } from '../store';
import { adsEnabled, rewardedAd } from '../platform';
import { Arrows, Btn, VideoTag } from './components';
import { PixelImage } from './gfx';
import { NpcFace } from './faces';
import { toast, visitDocked } from './uistate';
import { viewport } from './layout';
import { sfx } from '../audio';
import { officeArtRect, SHOULDERS_Y } from '../scenes/officeArt';

/** Player-facing reason for a locked option (the common shapes; anything else is "not possible yet"). */
export function reqText(c: Condition | undefined): string {
  if (!c) return '';
  const o = c as Record<string, unknown>;
  if ('stat' in o && typeof o.gte === 'number') {
    if (o.stat === 'cash') return t('req.cash', { amount: money(o.gte) });
    if (String(o.stat).startsWith('crew.'))
      return t('req.role', { role: L(data.role.get(String(o.stat).slice(5))?.name) });
    return t('req.stat', { stat: t(`meter.${String(o.stat)}`), value: o.gte });
  }
  if ('hasItem' in o) return t('req.item', { item: L(data.item.get(String(o.hasItem))?.name) });
  if ('hasPet' in o) return t('req.item', { item: L(data.pet.get(String(o.hasPet))?.name) });
  if ('all' in o) return (o.all as Condition[]).map(reqText).filter(Boolean)[0] ?? t('req.locked');
  return t('req.locked');
}

export function speakerName(s: GameState, card: Card, v: VisitState): string {
  if (card.speaker.startsWith('generic:') || card.speaker === 'exCrew')
    return v.context?.name ?? t('speaker.someone');
  const def = data.npc.get(card.speaker);
  const name = npcName(s, data, card.speaker);
  return def?.nickname ? `${name} "${def.nickname}"` : name;
}

export function visitParams(s: GameState, v: VisitState): Record<string, string> {
  return { player: s.player.name, ...(v.context ?? {}) };
}

/** A generated speaker with a `look` (npcs.json) gets a face from the parts atlas, seeded by the drawn name. */
function generatedFace(card: Card, v: VisitState) {
  if (!card.speaker.startsWith('generic:') || !v.context?.name) return undefined;
  const look = data.npcs.generated[card.speaker.slice(8)]?.look;
  return look ? { name: v.context.name, look } : undefined;
}

function portraitKey(s: GameState, card: Card): string {
  const st = s.npcs[card.speaker];
  return st?.portrait ?? speakerPortraitKey(data, card.speaker);
}

function kindLabel(card: Card): string | null {
  if (card.kind === 'note') return t('visit.kind_note');
  if (card.kind === 'phone') return t('visit.kind_phone');
  return null;
}

/** "Send them away, no hard feelings" (rewarded ad or cash): the visitor leaves with no ignore effects and someone
 *  new comes in 90–150 s later. Hidden on story, follow-up and crisis visits (favorAllowed). */
function FavorButton() {
  const { s, ctx } = sim();
  if (!offerAvailable(s, ctx, 'favor')) return null;
  const cost = offerCashCost(s, ctx, 'favor');
  return (
    <div class="row wrap" style={{ gap: '4px' }}>
      <span class="dim" style={{ fontSize: 'var(--b-s)' }}>
        {t('offer.favor')}
      </span>
      {adsEnabled() && (
        <Btn
          class="navy"
          tip={t('tip.favor')}
          onClick={async () => {
            const ok = await rewardedAd();
            if (ok) dispatch({ type: 'acceptOffer', offer: 'favor', viaAd: true });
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
        tip={t('tip.favor')}
        onClick={() => dispatch({ type: 'acceptOffer', offer: 'favor', viaAd: false })}
      >
        {money(cost)}
      </Btn>
    </div>
  );
}

/** A7: "Last time: …" / "Because you chose …", so a visitor's history with the player shows. */
function Callback({ k, ref: c, params }: { k: string; ref: ChoiceRef; params: Record<string, string> }) {
  const label = data.card.get(c.card)?.options[c.option]?.label;
  if (!label) return null;
  return <div class="callback">{t(k, { label: L(label, params), day: c.day })}</div>;
}

/** Which visit, at which window size: a docked box goes back to the office after a resize or a new visitor. */
export function visitDockKey(v: VisitState): string {
  const vp = viewport.peek();
  return `${v.cardId}:${v.startedMs}:${vp.w}x${vp.h}`;
}

/**
 * Landscape draws the visit box over the office, capped so its top stays under the seated visitor's shoulders
 * (SHOULDERS_Y in the art). If the card still does not fit there, the visit moves to the right column (desk.tsx)
 * rather than hide answers behind a scroll bar.
 */
function useFitUnderVisitor(key: string | null): (el: HTMLDivElement | null) => void {
  const el = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const box = el.current;
      const slot = document.getElementById('stage-office')?.getBoundingClientRect();
      if (!box || !slot || !slot.width) return;
      const art = officeArtRect(slot);
      const line = art.top + SHOULDERS_Y * art.px;
      box.style.maxHeight = `${Math.max(120, box.getBoundingClientRect().bottom - line)}px`;
      if (key && box.scrollHeight > box.clientHeight + 1) visitDocked.value = key;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  });
  return (node) => {
    el.current = node;
  };
}

export function VisitPanel({ target, overlay }: { target: VisitTarget; overlay?: boolean }) {
  const s = S();
  const v = getVisit(s, target);
  const fitRef = useFitUnderVisitor(overlay && v && !v.empty ? visitDockKey(v) : null);
  if (!v) return null;
  if (v.empty) return <EmptyVisit v={v} overlay={overlay} />;
  const card = data.card.get(v.cardId);
  if (!card) return null;
  const params = visitParams(s, v);
  const label = kindLabel(card);
  // Calm mode: visitors wait as long as it takes, so there is no patience bar.
  const waitLeft =
    card.priority <= 0 && target === 'office' && !s.settings.calm
      ? 1 - visitWaitedMs(s, v) / data.economy.visits.waitMs
      : null;
  const speaker = v.speakerId ?? card.speaker;
  const last = v.stage === 'waiting' && !v.cause ? lastChoiceWith(s, speaker, card.id) : null;
  let n = 0;
  return (
    <div
      class={`visit px-panel${overlay ? ' visit-overlay' : ''}`}
      id="visit"
      ref={overlay ? fitRef : undefined}
    >
      <div class="who">
        <div class="portrait">
          <NpcFace
            npc={s.npcs[v.speakerId ?? card.speaker]}
            fallback={portraitKey(s, card)}
            generated={generatedFace(card, v)}
          />
        </div>
        <div class="grow">
          <div class="speaker">
            {label ? `${label} · ` : ''}
            {speakerName(s, card, v)}
          </div>
          <div class="text">{L(card.text, params)}</div>
          {v.cause && <Callback k="visit.because" ref={v.cause} params={params} />}
          {last && <Callback k="visit.last_time" ref={last} params={params} />}
        </div>
      </div>
      <div class="visit-body">
        {v.stage === 'waiting' ? (
          <>
            <div class="col opts" style={{ gap: '4px' }}>
              {card.options.map((opt, i) => {
                if (!optionVisible(s, data, card, i)) return null;
                const num = ++n;
                const ok = optionAllowed(s, data, card, i);
                return (
                  <button
                    class="px-btn opt block"
                    data-tip={ok ? t('tip.option') : reqText(opt.requires)}
                    disabled={!ok}
                    data-opt={num}
                    onClick={() => {
                      sfx('click');
                      dispatch({ type: 'chooseOption', target, index: i });
                    }}
                  >
                    <span class="lbl">
                      <span class="gold-t">{num}</span>
                      <span>
                        {L(opt.label, params)}
                        {!ok && <span class="why"> · {reqText(opt.requires)}</span>}
                      </span>
                    </span>
                    <Arrows arrows={previewEffects(opt.effects)} />
                  </button>
                );
              })}
            </div>
            <div class="row wrap" style={{ justifyContent: 'space-between' }}>
              {target === 'office' && <FavorButton />}
              {card.priority <= 0 && (
                <Btn
                  class="ghost"
                  tip={card.kind === 'note' ? t('tip.ignore_note') : t('tip.ignore')}
                  onClick={() => dispatch({ type: 'ignoreVisit', target })}
                >
                  {card.kind === 'note' ? t('visit.ignore_note') : t('visit.send_away')}
                </Btn>
              )}
            </div>
            {waitLeft !== null && (
              <div class="timer" aria-hidden="true">
                <div style={{ width: `${Math.max(0, Math.min(1, waitLeft)) * 100}%` }} />
              </div>
            )}
          </>
        ) : (
          <>
            <div class="result">{L(card.options[v.chosen ?? 0]?.result, params)}</div>
            <Btn
              class="gold block"
              id="visit-continue"
              tip={t('tip.continue')}
              onClick={() => dispatch({ type: 'dismissVisit', target })}
            >
              {t('ui.continue')}
            </Btn>
          </>
        )}
      </div>
    </div>
  );
}

function EmptyVisit({ v, overlay }: { v: VisitState; overlay?: boolean }) {
  const place = v.place ? data.place.get(v.place) : undefined;
  const lines = place?.emptyLines ?? [];
  const line = lines.length ? lines[(S().clock.day + (place?.id.length ?? 0)) % lines.length] : null;
  return (
    <div class={`visit px-panel${overlay ? ' visit-overlay' : ''}`}>
      <div class="speaker">{L(place?.name)}</div>
      <div class="text">{line ? L(line) : t('place.quiet')}</div>
      <Btn class="gold block" tip={t('tip.leave_place')} onClick={() => dispatch({ type: 'leavePlace' })}>
        {t('ui.continue')}
      </Btn>
    </div>
  );
}

/** A card with a `scene` plays full-screen over its illustration (beats: ceremony, war, raid, sit-down). */
export function SceneVisit({ target }: { target: VisitTarget }) {
  const s = S();
  const v = getVisit(s, target);
  const card = v ? data.card.get(v.cardId) : undefined;
  if (!v || !card?.scene) return null;
  return (
    <div class="story" style={{ cursor: 'default' }}>
      <div class="art">
        <PixelImage k={`scene_${card.scene}`} w={256} h={144} fill="#0b0b0b" />
      </div>
      <div style={{ padding: '8px', maxHeight: '60%', overflowY: 'auto' }}>
        <div style={{ maxWidth: '900px', margin: '0 auto' }}>
          <VisitPanel target={target} />
        </div>
      </div>
    </div>
  );
}

/** Keyboard 1–4 picks the matching visible option of whichever visit is open (§15.5). */
export function chooseByNumber(num: number): boolean {
  const el = document.querySelector<HTMLButtonElement>(
    `#visit button[data-opt="${num}"], .story button[data-opt="${num}"]`,
  );
  if (el && !el.disabled) {
    el.click();
    return true;
  }
  return false;
}
