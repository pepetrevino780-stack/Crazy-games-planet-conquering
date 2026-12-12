import { describe, expect, it } from 'vitest';
import { loadGameData } from '../../src/content/load';
import { createInitialState, DEFAULT_APPEARANCE } from '../../src/sim/state';
import { storyProgress } from '../../src/sim/chapters';
import { safeKV, type KV } from '../../src/platform/storage';
import { defaultLang } from '../../src/i18n';

const data = loadGameData('portal12');
const fresh = () =>
  createInitialState({ name: 'T', appearance: DEFAULT_APPEARANCE, originId: 'kid' }, data, 1);

describe('story progress for the CrazyGames completion report', () => {
  it('is 0 at the start, grows with the beats, and is 100 only when Chapter 1 is done', () => {
    const s = fresh();
    expect(storyProgress(s, data)).toBe(0);
    s.chapter.beat = 7;
    expect(storyProgress(s, data)).toBe(50); // 6 of 12 beats finished
    s.chapter.beat = 12;
    expect(storyProgress(s, data)).toBeLessThan(100);
    s.chapter.completed = true;
    expect(storyProgress(s, data)).toBe(100);
  });
});

describe('storage over the CrazyGames data module', () => {
  const thrower = (code: string): KV => ({
    getItem: () => {
      throw { code, message: code };
    },
    setItem: () => {
      throw { code, message: code };
    },
    removeItem: () => {
      throw { code, message: code };
    },
  });
  it('a data module turned off for the game falls back to local storage instead of crashing', () => {
    const kv = safeKV(thrower('dataModuleDisabled'));
    expect(() => kv.setItem('afoo.test', '1')).not.toThrow();
    expect(kv.getItem('afoo.test')).toBe('1');
    expect(() => kv.removeItem('afoo.test')).not.toThrow();
  });
  it('a full data module (1 MB) reports the failed write to the caller', () => {
    expect(() => safeKV(thrower('dataLimitExcedeed')).setItem('afoo.test', 'x')).toThrow();
  });
});

describe('language from the platform locale', () => {
  it('Spanish locales play in Spanish, everything else falls back to English', () => {
    expect(defaultLang('es-MX')).toBe('es');
    expect(defaultLang('es')).toBe('es');
    expect(defaultLang('en-US')).toBe('en');
    expect(defaultLang('pt-BR')).toBe('en');
  });
});
