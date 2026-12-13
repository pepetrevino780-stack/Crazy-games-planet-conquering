// Title, "Who are you", origin picker and the story overlay (SPEC §13, §15.2).
import { useEffect, useState } from 'preact/hooks';
import { L, t } from '../i18n';
import { DEFAULT_APPEARANCE, type Appearance } from '../sim/state';
import {
  data,
  hasSave,
  loadSave,
  adoptState,
  screen,
  startNewGame,
  catchUp,
  awayReport,
  wipeSave,
} from '../store';
import { playMoment, sfx, unlockAudio } from '../audio';
import { Btn } from './components';
import { PixelImage } from './gfx';
import { layout } from './layout';
import { LookEditor, randomLook } from './look';
import { openModal, story, toast } from './uistate';
import { midgameAd } from '../platform';
import { cleanName, periodName } from './names';

/** Loads the save and lands in the game, with the away report if time passed. False when the save is unusable. */
export function continueGame(): boolean {
  const st = loadSave();
  if (!st) return false;
  const away = st.clock.lastSavedAt ? Date.now() - st.clock.lastSavedAt : 0;
  adoptState(st);
  screen.value = 'game';
  const r = away > 0 ? catchUp(away) : null;
  if (r) awayReport.value = r;
  return true;
}

export function Title() {
  useEffect(() => playMoment('title'), []);
  const portrait = layout.value === 'portrait';
  const saved = hasSave();
  const cont = () => {
    unlockAudio();
    if (!continueGame()) toast(t('title.save_broken'), 'bad');
  };
  const fresh = () => {
    unlockAudio();
    if (saved) {
      openModal({
        kind: 'confirm',
        title: t('title.new'),
        text: t('title.overwrite'),
        yes: t('title.new'),
        danger: true,
        onYes: () => {
          wipeSave();
          screen.value = 'creator';
        },
      });
    } else screen.value = 'creator';
  };
  return (
    <div class="screen">
      <div class="bg">
        <PixelImage
          k={portrait ? 'ui_title_bg_portrait' : 'ui_title_bg'}
          w={portrait ? 320 : 640}
          h={portrait ? 640 : 360}
          fit="cover"
          fill="#0b0b0b"
        />
      </div>
      <div class="title-ui">
        <div class="logo-box">
          <PixelImage k="ui_logo" w={314} h={23} fill="rgba(0,0,0,0)" />
        </div>
        <div class="sub">{t('title.tagline')}</div>
        <span class="grow" />
        <div class="buttons">
          {saved && (
            <Btn class="gold" id="btn-continue" onClick={cont}>
              {t('title.continue')}
            </Btn>
          )}
          <Btn class={saved ? '' : 'gold'} id="btn-new" onClick={fresh}>
            {t('title.new')}
          </Btn>
          <Btn id="btn-title-settings" class="navy" onClick={() => openModal({ kind: 'settings' })}>
            {t('ui.settings')}
          </Btn>
        </div>
        <div class="legal">{t('title.legal')}</div>
      </div>
    </div>
  );
}

/**
 * A first visit (no save) lands in gameplay at once, as CrazyGames' Full Launch asks ("land new users in gameplay
 * immediately"; a slow start also costs Basic Launch's conversion-to-gameplay score). The player starts as the
 * quick-start origin (data/origins.json) with a random look and their CrazyGames username, or a period name for
 * guests. No intro panels: the tutorial starts on the Desk. The name changes in Settings, the look in
 * HQ → Wardrobe, and New game on the title still offers the creator and every origin.
 */
export function quickStart(username: string | null): void {
  const look = randomLook(Math.random, data.lifestyle.appearance.startOutfits);
  const fromProfile = username ? cleanName(username) : '';
  const name = fromProfile.length >= 2 ? fromProfile : periodName(look.gender, Math.random);
  startNewGame({ name, appearance: look, originId: data.origins.quickStart });
  screen.value = 'game';
}

// The creator keeps its draft between the two setup screens.
let draft: { name: string; look: Appearance; origin: string } = {
  name: '',
  look: { ...DEFAULT_APPEARANCE },
  origin: data.origins.quickStart,
};

export function Creator() {
  const [name, setName] = useState(draft.name);
  const [look, setLook] = useState<Appearance>(draft.look);
  const outfits = data.lifestyle.appearance.startOutfits;
  const next = () => {
    const n = cleanName(name);
    if (!n) {
      toast(t('creator.need_name'), 'bad');
      return;
    }
    draft = { ...draft, name: n, look };
    screen.value = 'origin';
  };
  return (
    <div class="setup">
      <div class="inner">
        <h1 class="h-title" style={{ fontSize: 'var(--t-m)', textAlign: 'center' }}>
          {t('creator.title')}
        </h1>
        <label class="col" style={{ gap: '4px' }}>
          <span>{t('creator.name')}</span>
          <input
            class="name-input"
            id="name-input"
            maxLength={12}
            value={name}
            autoComplete="off"
            spellcheck={false}
            placeholder={t('creator.name_ph')}
            onInput={(e) => setName((e.target as HTMLInputElement).value)}
            onKeyDown={(e) => e.key === 'Enter' && next()}
          />
        </label>
        <LookEditor value={look} outfits={outfits} onChange={setLook} />
      </div>
      <div class="foot">
        <Btn class="navy" onClick={() => (screen.value = 'title')}>
          {t('ui.back')}
        </Btn>
        <Btn class="gold" id="btn-next" onClick={next}>
          {t('ui.next')}
        </Btn>
      </div>
    </div>
  );
}

export function OriginPicker() {
  const [pick, setPick] = useState(draft.origin);
  const start = (id: string) => {
    draft.origin = id;
    const origin = data.origin.get(id)!;
    startNewGame({ name: draft.name, appearance: draft.look, originId: id });
    screen.value = 'game';
    story.value = {
      art: `scene_origin_${id}`,
      panels: origin.introPanels,
      done: () => void midgameAd(performance.now()),
    };
    draft = {
      name: '',
      look: randomLook(Math.random, data.lifestyle.appearance.startOutfits),
      origin: data.origins.quickStart,
    };
  };
  return (
    <div class="setup">
      <div class="inner">
        <h1 class="h-title" style={{ fontSize: 'var(--t-m)', textAlign: 'center' }}>
          {t('origin.title')}
        </h1>
        <div class="origins">
          {data.origins.origins.map((o) => (
            <button
              class={`origin px-panel${pick === o.id ? ' on' : ''}`}
              id={`origin-${o.id}`}
              onClick={() => (sfx('click'), setPick(o.id))}
            >
              {/* A crop of the origin's intro scene, at an integer scale. */}
              <div class="origin-art" aria-hidden="true">
                <PixelImage k={`scene_origin_${o.id}`} w={256} h={144} fit="cover" fill="#0b0b0b" />
              </div>
              <div class="h-title" style={{ margin: 0 }}>
                {L(o.name)}
              </div>
              <div class="diff gold-t">{t(`origin.diff.${o.difficulty}`)}</div>
              <div>{L(o.pitch)}</div>
            </button>
          ))}
        </div>
      </div>
      <div class="foot">
        <Btn class="navy" onClick={() => (screen.value = 'creator')}>
          {t('ui.back')}
        </Btn>
        <Btn
          class="navy"
          onClick={() => {
            const list = data.origins.origins;
            start(list[Math.floor(Math.random() * list.length)].id);
          }}
        >
          {t('origin.surprise')}
        </Btn>
        <Btn class="gold" id="btn-start" onClick={() => start(pick)}>
          {t('origin.start')}
        </Btn>
      </div>
    </div>
  );
}

/** Full-screen text panels over an illustration; tap anywhere to advance, Skip to close. */
export function StoryOverlay() {
  const sp = story.value;
  const [i, setI] = useState(0);
  useEffect(() => setI(0), [sp]);
  if (!sp) return null;
  const close = () => {
    story.value = null;
    sp.done?.();
  };
  const next = () => {
    sfx('paper');
    if (i + 1 >= sp.panels.length) close();
    else setI(i + 1);
  };
  return (
    <div class="story" id="story" onClick={next} role="dialog">
      <div class="art">
        <PixelImage k={sp.art} w={256} h={144} fill="#0b0b0b" />
      </div>
      <div class="panel">
        <div class="line" key={i}>
          {L(sp.panels[i])}
        </div>
        <div class="row">
          <span class="hint">
            {i + 1}/{sp.panels.length} · {t('story.tap')}
          </span>
          <button
            class="px-btn ghost"
            id="story-skip"
            onClick={(e) => {
              e.stopPropagation();
              close();
            }}
          >
            {t('story.skip')}
          </button>
        </div>
      </div>
    </div>
  );
}
