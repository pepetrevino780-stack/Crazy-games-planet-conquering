// Settings (SPEC §15.5, §18, §19): language, sound, volumes, text size, reduced motion, your name, save
// export/import/reset, and the way to the credits screen.
import { resetFirstHints } from './guides';
import { useState } from 'preact/hooks';
import { t } from '../i18n';
import { exportSave, importSave } from '../sim/save';
import { adoptState, dispatch, hasGame, prefs, S, save, screen, setPrefs, wipeSave } from '../store';
import { platformMuted } from '../platform';
import { Btn, Modal } from './components';
import { openModal, toast } from './uistate';
import { resetHints } from './hints';
import { replayTutorial } from './tutorial';
import { cleanName } from './names';

function Seg<T extends string | number | boolean>({
  value,
  options,
  onPick,
}: {
  value: T;
  options: { v: T; label: string }[];
  onPick: (v: T) => void;
}) {
  return (
    <div class="row wrap" style={{ gap: '4px' }}>
      {options.map((o) => (
        <Btn class={o.v === value ? 'gold' : 'navy'} onClick={() => onPick(o.v)}>
          {o.label}
        </Btn>
      ))}
    </div>
  );
}

function Slider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label class="col" style={{ gap: '4px' }}>
      <span>
        {label}: {Math.round(value * 100)}%
      </span>
      <input
        type="range"
        min={0}
        max={100}
        value={Math.round(value * 100)}
        onInput={(e) => onChange(Number((e.target as HTMLInputElement).value) / 100)}
        style={{ width: '100%', minHeight: '44px', accentColor: '#d4a64a' }}
      />
    </label>
  );
}

/** A first visit starts with a given name and look (screens.tsx → quickStart): both can change here and in HQ. */
function NameSection() {
  const current = S().player.name;
  const [name, setName] = useState(current);
  const clean = cleanName(name);
  const rename = () => {
    if (!clean) toast(t('creator.need_name'), 'bad');
    else if (dispatch({ type: 'setName', name: clean })) {
      setName(clean);
      toast(t('settings.renamed'), 'good');
    }
  };
  return (
    <div class="col">
      <div class="h-title">{t('settings.you')}</div>
      <div class="row wrap">
        <input
          class="name-input"
          id="settings-name"
          maxLength={12}
          value={name}
          autoComplete="off"
          spellcheck={false}
          aria-label={t('creator.name')}
          onInput={(e) => setName((e.target as HTMLInputElement).value)}
          onKeyDown={(e) => e.key === 'Enter' && rename()}
        />
        <Btn class="navy" id="btn-rename" disabled={!clean || clean === current} onClick={rename}>
          {t('settings.rename')}
        </Btn>
      </div>
      <div class="dim">
        {t('settings.you_hint', { hq: t('tab.hq'), wardrobe: t('hq.wardrobe'), newGame: t('title.new') })}
      </div>
    </div>
  );
}

function SaveSection() {
  const [text, setText] = useState('');
  return (
    <div class="col">
      <div class="h-title">{t('settings.save')}</div>
      <div class="row wrap">
        <Btn
          class="navy"
          onClick={() => {
            save();
            const code = exportSave(S());
            setText(code);
            void navigator.clipboard?.writeText(code).then(
              () => toast(t('settings.copied'), 'good'),
              () => undefined,
            );
          }}
        >
          {t('settings.export')}
        </Btn>
        <Btn
          class="navy"
          disabled={!text.trim()}
          onClick={() => {
            try {
              const st = importSave(text.trim());
              adoptState(st);
              save();
              toast(t('settings.imported'), 'good');
            } catch {
              toast(t('settings.import_bad'), 'bad');
            }
          }}
        >
          {t('settings.import')}
        </Btn>
      </div>
      <textarea
        value={text}
        onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
        rows={3}
        placeholder={t('settings.paste')}
        style={{
          width: '100%',
          fontFamily: 'var(--body)',
          fontSize: 'var(--b-s)',
          background: '#efe3c2',
          color: '#0b0b0b',
          border: '4px solid #0b0b0b',
          userSelect: 'text',
        }}
      />
      <Btn
        class="red"
        onClick={() =>
          openModal({
            kind: 'confirm',
            title: t('settings.reset'),
            text: t('settings.reset_1'),
            yes: t('settings.reset'),
            danger: true,
            onYes: () =>
              openModal({
                kind: 'confirm',
                title: t('settings.reset'),
                text: t('settings.reset_2'),
                yes: t('settings.reset_final'),
                danger: true,
                onYes: () => {
                  wipeSave();
                  resetHints();
                  location.reload();
                },
              }),
          })
        }
      >
        {t('settings.reset')}
      </Btn>
    </div>
  );
}

/** The M key and the Sound setting. The site's own mute (CrazyGames settings.muteAudio) still wins over it. */
export function toggleMute(): void {
  const muted = !prefs.value.muted;
  setPrefs({ muted });
  toast(`${t('settings.sound')}: ${t(muted ? 'ui.off' : 'ui.on')}`);
}

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const p = prefs.value;
  return (
    <Modal title={t('ui.settings')} onClose={onClose}>
      <div class="h-title">{t('settings.language')}</div>
      <Seg
        value={p.lang}
        options={[
          { v: 'en', label: 'English' },
          { v: 'es', label: 'Español' },
        ]}
        onPick={(v) => setPrefs({ lang: v })}
      />
      <div class="h-title">{t('settings.sound')}</div>
      <Seg
        value={!p.muted}
        options={[
          { v: true, label: t('ui.on') },
          { v: false, label: t('ui.off') },
        ]}
        onPick={(v) => setPrefs({ muted: !v })}
      />
      <div class="dim" style={{ fontSize: 'var(--b-s)' }}>
        {platformMuted.value ? t('settings.sound_platform') : t('settings.sound_key')}
      </div>
      <Slider label={t('settings.music')} value={p.music} onChange={(v) => setPrefs({ music: v })} />
      <Slider label={t('settings.sfx')} value={p.sfx} onChange={(v) => setPrefs({ sfx: v })} />
      <div class="h-title">{t('settings.text')}</div>
      <Seg
        value={p.textScale}
        options={[1, 1.25, 1.5].map((v) => ({ v, label: `${Math.round(v * 100)}%` }))}
        onPick={(v) => setPrefs({ textScale: v })}
      />
      <div class="h-title">{t('settings.motion')}</div>
      <Seg
        value={p.reducedMotion}
        options={[
          { v: false, label: t('ui.off') },
          { v: true, label: t('ui.on') },
        ]}
        onPick={(v) => setPrefs({ reducedMotion: v })}
      />
      <div class="h-title">{t('settings.calm')}</div>
      <Seg
        value={!!p.calm}
        options={[
          { v: false, label: t('ui.off') },
          { v: true, label: t('ui.on') },
        ]}
        onPick={(v) => setPrefs({ calm: v })}
      />
      <div class="dim" style={{ fontSize: 'var(--b-s)' }}>
        {t('settings.calm_note')}
      </div>
      {hasGame() && screen.value === 'game' && <NameSection />}
      {hasGame() && screen.value === 'game' && (
        <Btn
          id="btn-replay-tutorial"
          class="navy"
          onClick={() => {
            onClose();
            replayTutorial();
          }}
        >
          {t('settings.replay_tutorial')}
        </Btn>
      )}
      <Btn
        id="btn-reset-hints"
        class="navy"
        tip={t('settings.guides_note')}
        onClick={() => {
          resetFirstHints();
          toast(t('toast.hints_reset'), 'good');
        }}
      >
        {t('settings.reset_hints')}
      </Btn>
      <div class="dim" style={{ fontSize: 'var(--b-s)' }}>
        {t('settings.guides_note')}
      </div>
      {hasGame() && screen.value === 'game' && <SaveSection />}
      {hasGame() && screen.value === 'game' && (
        <Btn
          class="navy"
          onClick={() => {
            save();
            onClose();
            screen.value = 'title';
          }}
        >
          {t('settings.to_title')}
        </Btn>
      )}
      <Btn
        id="btn-credits"
        class="navy"
        onClick={() => {
          onClose();
          openModal({ kind: 'credits' });
        }}
      >
        {t('settings.credits')}
      </Btn>
    </Modal>
  );
}
