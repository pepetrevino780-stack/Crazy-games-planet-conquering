import type { BeatDef, ChapterDef, EndingDef, GameData } from '../content/types';
import type { GameState } from './state';
import { evalCondition } from './storylets/conditions';

export function chapterDef(s: GameState, data: GameData): ChapterDef | undefined {
  return data.chapters.chapters.find((c) => c.id === s.chapter.id);
}

export function currentBeat(s: GameState, data: GameData): BeatDef | undefined {
  return chapterDef(s, data)?.beats.find((b) => b.beat === s.chapter.beat);
}

export interface ChapterSummary {
  chapter: number;
  days: number;
  earned: number;
  respect: number;
  blocks: number;
  warsWon: number;
  warsLost: number;
  raids: number;
  trusted: string[]; // npc ids
  crossed: string[]; // npc ids
}

/** The end-of-chapter screen (§14): who trusts you, who you crossed. */
export function chapterSummary(s: GameState): ChapterSummary {
  const npcs = Object.values(s.npcs).filter((n) => !n.generated);
  const crossed = npcs
    .filter(
      (n) =>
        n.status === 'defected' ||
        n.loyalty <= 25 ||
        n.tags.some((t) => t.tag === 'crossed' || t.tag === 'ignored_me'),
    )
    .map((n) => n.id);
  const trusted = npcs
    .filter((n) => n.status === 'active' && n.loyalty >= 70 && !crossed.includes(n.id))
    .map((n) => n.id);
  return {
    chapter: s.chapter.id,
    days: s.clock.day,
    earned: s.lifetimeEarnings,
    respect: Math.floor(s.respect),
    blocks: Object.values(s.blocks).filter((b) => b.owner === 'player').length,
    warsWon: s.stats.warsWon,
    warsLost: s.stats.warsLost,
    raids: s.stats.raids,
    trusted: trusted.slice(0, 6),
    crossed: crossed.slice(0, 6),
  };
}

/** Highest-priority ending whose condition holds (§14). Chapter 1 can't reach any of them. */
export function evaluateEnding(s: GameState, data: GameData): EndingDef | null {
  const ok = data.endings.endings.filter((e) => evalCondition(s, data, e.when, { roll: false }));
  ok.sort((a, b) => b.priority - a.priority);
  return ok[0] ?? null;
}

const MONTHS = {
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
  es: [
    'enero',
    'febrero',
    'marzo',
    'abril',
    'mayo',
    'junio',
    'julio',
    'agosto',
    'septiembre',
    'octubre',
    'noviembre',
    'diciembre',
  ],
};
const WEEKDAYS = {
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  es: ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'],
};

/** Day 1 of Chapter 1 is Monday, March 6, 1972 (§19). Pure date math, no clock. */
export function calendarDate(day: number, year: number, lang: 'en' | 'es'): string {
  const start = year === 1972 ? Date.UTC(1972, 2, 6) : Date.UTC(year, 0, 5);
  const d = new Date(start + (day - 1) * 86400000);
  const wd = WEEKDAYS[lang][d.getUTCDay()];
  const m = MONTHS[lang][d.getUTCMonth()];
  return lang === 'es'
    ? `${wd} ${d.getUTCDate()} de ${m} de ${d.getUTCFullYear()}`
    : `${wd}, ${m} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

/**
 * Story progress for the platform's completion report, 0–100: beats finished out of every beat shipped so far
 * (chapters with no beats yet do not count). 100 only once the last shipped beat is done, so a new chapter later
 * lowers it again, as CrazyGames asks for updated games.
 */
export function storyProgress(s: GameState, data: GameData): number {
  const shipped = data.chapters.chapters.filter((c) => c.beats.length > 0);
  const total = shipped.reduce((n, c) => n + c.beats.length, 0);
  if (!total) return 0;
  let done = 0;
  for (const c of shipped) {
    if (c.id < s.chapter.id) done += c.beats.length;
    else if (c.id === s.chapter.id) done += s.chapter.completed ? c.beats.length : s.chapter.beat - 1;
  }
  return Math.round((100 * Math.min(done, total)) / total);
}
