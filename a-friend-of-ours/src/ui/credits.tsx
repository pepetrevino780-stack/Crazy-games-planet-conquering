// Credits screen (SPEC §16, docs/CREDITS.md): every licence the build needs, in-game. CC BY 4.0 music must be
// credited by title, author, source and licence; only the tracks this build ships are listed. Plain text, no
// links: portal builds never open outbound URLs.
import type { ComponentChildren } from 'preact';
import { t } from '../i18n';
import { shippedTracks } from '../audio';
import { Btn, Modal } from './components';
import { openModal } from './uistate';

function Section({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <div class="col" style={{ gap: '4px' }}>
      <div class="h-title">{title}</div>
      {children}
    </div>
  );
}

export function CreditsModal({ onClose }: { onClose: () => void }) {
  const tracks = shippedTracks();
  return (
    <Modal
      title={t('settings.credits')}
      onClose={onClose}
      foot={
        <Btn
          class="navy"
          onClick={() => {
            onClose();
            openModal({ kind: 'settings' });
          }}
        >
          {t('ui.back')}
        </Btn>
      }
    >
      <div id="credits" class="col" style={{ gap: '12px', fontSize: 'var(--b-s)' }}>
        <Section title={t('credits.game_head')}>
          <div>{t('credits.game')}</div>
          <div class="dim">{t('credits.art')}</div>
        </Section>
        <Section title={t('credits.music_head')}>
          <div>{t('credits.music_intro')}</div>
          {tracks.length === 0 && <div class="dim">{t('credits.music_none')}</div>}
          {tracks.map((m) => (
            <div class="dim">
              “{m.title}” — {m.artist} (incompetech.com). {t('credits.cc_by')}
            </div>
          ))}
        </Section>
        <Section title={t('credits.sfx_head')}>
          <div>{t('credits.sfx')}</div>
        </Section>
        <Section title={t('credits.fonts_head')}>
          <div>{t('credits.fonts')}</div>
        </Section>
        <Section title={t('credits.code_head')}>
          <div>{t('credits.code')}</div>
        </Section>
        <div class="dim">{t('credits.fiction')}</div>
      </div>
    </Modal>
  );
}
