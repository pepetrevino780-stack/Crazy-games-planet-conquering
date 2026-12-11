// Player names: 12 characters, letters/spaces/apostrophes/hyphens, and a short block list (SPEC §13).
// The list is deliberately small and mild; it only keeps obvious slurs and swearing off the HUD.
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
