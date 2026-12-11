// How to Play (the "?" in the top bar): short sections and a glossary. Text lives in data/strings (en + es).
import { t } from '../i18n';
import { data } from '../store';

const SECTIONS = ['goal', 'money', 'rackets', 'heat', 'visits', 'crew', 'city', 'hq'] as const;
const GLOSSARY = ['made', 'capo', 'front', 'feds', 'turf', 'tribute'] as const;

export function HowToPlay() {
  const raid = data.agencies.thresholds.raid;
  return (
    <div class="col howto" id="howto" style={{ gap: '16px' }}>
      {SECTIONS.map((k) => (
        <section>
          <div class="h-title">{t(`howto.${k}.title`)}</div>
          <p>{t(`howto.${k}.text`, { raid })}</p>
        </section>
      ))}
      <section>
        <div class="h-title">{t('howto.glossary')}</div>
        <dl class="glossary">
          {GLOSSARY.map((k) => (
            <>
              <dt>{t(`gloss.${k}.term`)}</dt>
              <dd>{t(`gloss.${k}.text`)}</dd>
            </>
          ))}
        </dl>
      </section>
    </div>
  );
}
