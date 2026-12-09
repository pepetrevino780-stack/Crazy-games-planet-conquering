// npm run check:size — fails the build when dist/ breaks the SPEC §22 budgets.
// "Initial download" is everything except lazily loaded music; sizes are gzipped as a CDN would serve them.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const DIST = join(import.meta.dirname, '..', process.argv[2] ?? 'dist');
const MB = 1024 * 1024;
const BUDGET = { initialGz: { target: 5 * MB, hard: 20 * MB }, total: { target: 25 * MB, hard: 50 * MB } };
// Already-compressed formats gain nothing from gzip; count them as-is.
const STORED = /\.(png|jpe?g|webp|gif|ogg|mp3|m4a|woff2?|zip)$/i;

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

let files: string[];
try {
  files = walk(DIST);
} catch {
  console.error(`check:size: ${DIST} not found — run a build first`);
  process.exit(1);
}

let total = 0;
let initialGz = 0;
const rows: { path: string; raw: number; gz: number; lazy: boolean }[] = [];
for (const f of files) {
  const buf = readFileSync(f);
  const path = relative(DIST, f).replace(/\\/g, '/');
  const gz = STORED.test(f) ? buf.length : gzipSync(buf, { level: 9 }).length;
  const lazy = /(^|\/)music\//.test(path) || /\.(ogg|mp3|m4a)$/i.test(path);
  total += buf.length;
  if (!lazy) initialGz += gz;
  rows.push({ path, raw: buf.length, gz, lazy });
}

const fmt = (n: number) => `${(n / MB).toFixed(2)} MB`;
rows.sort((a, b) => b.gz - a.gz);
console.log('Largest files (gzipped):');
for (const r of rows.slice(0, 8))
  console.log(`  ${fmt(r.gz).padStart(9)}  ${r.path}${r.lazy ? '  (lazy)' : ''}`);
console.log(
  `\nInitial download (gz): ${fmt(initialGz)}  target ≤ ${fmt(BUDGET.initialGz.target)}, hard fail > ${fmt(BUDGET.initialGz.hard)}`,
);
console.log(
  `Total build:           ${fmt(total)}  target ≤ ${fmt(BUDGET.total.target)}, hard fail > ${fmt(BUDGET.total.hard)}`,
);

let failed = false;
for (const [name, value, b] of [
  ['initial download', initialGz, BUDGET.initialGz],
  ['total build', total, BUDGET.total],
] as const) {
  if (value > b.hard) {
    console.error(`FAIL: ${name} ${fmt(value)} is over the hard limit`);
    failed = true;
  } else if (value > b.target) console.warn(`warning: ${name} ${fmt(value)} is over target`);
}
if (failed) process.exit(1);
console.log('check:size: OK');
