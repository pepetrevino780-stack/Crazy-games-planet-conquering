// Settings (SPEC §15.5, §18, §19): language, volumes, text size, reduced motion, save export/import/reset, credits.
import { useState } from 'preact/hooks';
import { t } from '../i18n';
import { exportSave, importSave } from '../sim/save';
import { adoptState, hasGame, prefs, S, save, screen, setPrefs, wipeSave } from '../store';
import { musicCredits } from '../audio';
import { Btn, Modal } from './components';
import { openModal, toast } from './uistate';
import { resetHints } from './hints';
import { replayTutorial } from './tutorial';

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

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const p = prefs.value;
  const [credits, setCredits] = useState(false);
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
      <Btn class="navy" onClick={() => setCredits(!credits)}>
        {t('settings.credits')}
      </Btn>
      {credits && (
        <div class="col" style={{ gap: '4px', fontSize: 'var(--b-s)' }}>
          <div>{t('credits.game')}</div>
          <div>{t('credits.fonts')}</div>
          <div>{t('credits.music_intro')}</div>
          {musicCredits.map((m) => (
            <div class="dim">
              “{m.title}” — {m.artist} (incompetech.com), CC BY 4.0
            </div>
          ))}
          <div class="dim">{t('credits.fiction')}</div>
        </div>
      )}
    </Modal>
  );
}
