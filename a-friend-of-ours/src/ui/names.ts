// Player names: 12 characters, letters/spaces/apostrophes/hyphens, and a short block list (SPEC §13).
// The list is deliberately small and mild; it only keeps obvious slurs and swearing off the HUD.
import { data } from '../store';
const BLOCKED = [
  'fuck',
  'shit',
  'cunt',
  'bitch',
  'dick',
  'cock',
  'pussy',
  'whore',
  'slut',
  'nigg',
  'fag',
  'retard',
  'nazi',
  'hitler',
  'puta',
  'puto',
  'pendej',
  'verga',
  'mierda',
  'cabron',
  'chinga',
  'culero',
  'marica',
  'joto',
  'coño',
];

export function cleanName(raw: string): string {
  const name = raw
    .normalize('NFC')
    .replace(/[^\p{L}\p{M} '.-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 12);
  const flat = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zñ]/g, '');
  if (BLOCKED.some((w) => flat.includes(w))) return '';
  return name;
}

/** A 1970s Port Haven name from the crew name pools, at most 12 characters: "Sal Rizzo", or just "Domenico". */
export function periodName(gender: 'man' | 'woman', rand: () => number): string {
  const P = data.crew.namePools;
  const firsts = gender === 'woman' && P.women?.length ? P.women : P.first;
  const pick = (a: string[]) => a[Math.floor(rand() * a.length)] ?? '';
  const first = pick(firsts);
  const full = `${first} ${pick(P.last)}`;
  return cleanName(full.length <= 12 ? full : first) || P.first[0];
}
