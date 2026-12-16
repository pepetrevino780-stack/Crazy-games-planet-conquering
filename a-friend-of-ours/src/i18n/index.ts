import { signal } from '@preact/signals';
import type { LocalizedText } from '../content/types';
import en from '../../data/strings/en.json';
import es from '../../data/strings/es.json';
import { formatMoney, formatRate } from '../sim/formulas';

export type Lang = 'en' | 'es';
const TABLES: Record<Lang, Record<string, string>> = { en, es };

export const lang = signal<Lang>('en');

/** Spanish for any Spanish locale, otherwise English (the CrazyGames rule: follow the locale, fall back to English). */
export function defaultLang(locale?: string): Lang {
  const n = locale ?? (typeof navigator !== 'undefined' ? navigator.language : 'en');
  return n.toLowerCase().startsWith('es') ? 'es' : 'en';
}

/** Replaces {key} with params[key] (or params[key_es] in Spanish when present). */
export function fill(str: string, params?: Record<string, string | number | undefined>): string {
  if (!params) return str;
  return str.replace(/\{(\w+)\}/g, (m, k: string) => {
    const v = (lang.value === 'es' ? params[`${k}_es`] : undefined) ?? params[k];
    return v === undefined ? m : String(v);
  });
}

/** UI string by key (data/strings), falling back to English and then to the key itself. */
export function t(key: string, params?: Record<string, string | number | undefined>): string {
  const s = TABLES[lang.value][key] ?? TABLES.en[key] ?? key;
  return fill(s, params);
}

/** Whether a UI string exists (English is the complete table). */
export const hasKey = (key: string): boolean => key in TABLES.en;

/** Content text object { en, es } with English fallback. */
export function L(
  text: LocalizedText | null | undefined,
  params?: Record<string, string | number | undefined>,
): string {
  if (!text) return '';
  return fill((lang.value === 'es' ? text.es : undefined) ?? text.en, params);
}

export const money = (n: number) => formatMoney(n, lang.value);
export const rate = (n: number) => formatRate(n, lang.value);
/** An income with its unit: "$3.4/s", or "+$3.4/s" with `signed`. Every per-second number on screen uses this. */
export const perSec = (n: number, signed = false) =>
  `${signed && n > 0 ? '+' : ''}${t('fmt.per_sec', { rate: formatRate(n, lang.value) })}`;
export const num = (n: number) => Math.floor(n).toLocaleString(lang.value === 'es' ? 'es-MX' : 'en-US');
