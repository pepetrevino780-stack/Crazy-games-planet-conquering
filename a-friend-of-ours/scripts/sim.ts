// npm run sim -- --hours 4 [--origin kid] [--seed 7] [--cps 3] [--faction ferro] [--bot greedy|casual]
//                 [--costGrowth 1.10] [--no-extra100] [--compare]
// Headless balance simulation (SPEC §5.10): a player bot plays Chapter 1 and prints a pacing report. --compare
// runs both bots on both origins at the data's costGrowth and at --costGrowth, side by side (docs/RETENTION.md P2).
import type { GameData } from '../src/content/types';
import { loadGameData } from '../src/content/load';
import { makeContext } from '../src/sim/context';
import { createInitialState, DEFAULT_APPEARANCE, type GameState } from '../src/sim/state';
import { reduce, type Action } from '../src/sim/reducer';
import { step, STEP_MS } from '../src/sim/tick';
import { computeEconomy } from '../src/sim/economy';
import { formatMoney } from '../src/sim/formulas';
import { blocksOwned } from '../src/sim/helpers';
import { nextRankGate } from '../src/sim/ranks';
import { serialize } from '../src/sim/save';
import { BOTS, think, type BotKind } from './simbot';

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

/** The game data with the sim's what-if overrides (never written back: loadGameData's copy stays untouched). */
function simData(costGrowth?: number, extra100 = true): GameData {
  const base = loadGameData('portal12');
  if (costGrowth === undefined && extra100) return base;
  const strip = (d: GameData['economy']['businesses'][number]) =>
    extra100 ? d : { ...d, extraUpgradeAt: [] };
  const businesses = base.economy.businesses.map(strip);
  return {
    ...base,
    economy: { ...base.economy, costGrowth: costGrowth ?? base.economy.costGrowth, businesses },
    business: new Map(businesses.map((d) => [d.id, d])),
  };
}

export interface SimReport {
  milestones: Record<string, number>; // minutes
  beats: Record<number, number>;
  visits: number;
  /** What the bot holds when beat 12 starts: crew per role, copies per racket, soldiers, blocks. */
  atBeat12?: {
    crew: Record<string, number>;
    copies: Record<string, number>;
    soldiers: number;
    blocks: number;
  };
  wars: number;
  raids: number;
  final: {
    cash: number;
    lifetime: number;
    respect: number;
    blocks: number;
    netPerSec: number;
    day: number;
    faction: string | null;
    beat: number;
    /** Bytes of one save at the end (CrazyGames data module limit: 1 MB for all keys together). */
    saveBytes: number;
    /** Milliseconds per sim step over the whole run: mean, 99th percentile and worst. */
    stepMs: { avg: number; p99: number; max: number };
  };
}

export function runSim(opts: {
  hours: number;
  origin: string;
  seed: number;
  cps: number;
  faction: 'ferro' | 'bellini';
  quiet?: boolean;
  /** Player bot (default greedy, the reference player the pacing tests pin). */
  bot?: BotKind;
  /** What-if business cost growth (default: data/economy.json). */
  costGrowth?: number;
  /** The low tiers' extra ×2 at 100 owned (default on, as in data). */
  extra100?: boolean;
}): SimReport {
  const data = simData(opts.costGrowth, opts.extra100 ?? true);
  const bot = opts.bot ?? 'greedy';
  const ctx = makeContext(data);
  const s: GameState = createInitialState(
    { name: 'Bot', appearance: DEFAULT_APPEARANCE, originId: opts.origin },
    data,
    opts.seed,
  );
  const act = (a: Action) => reduce(s, ctx, a);
  const milestones: Record<string, number> = {};
  const beats: Record<number, number> = { 1: 0 };
  let visits = 0;
  let atBeat12: SimReport['atBeat12'];
  let botRng = opts.seed * 7919 + 13;
  const botRand = () => (botRng = (botRng * 1103515245 + 12345) % 2147483648) / 2147483648;
  const totalSteps = Math.floor((opts.hours * 3600000) / STEP_MS);
  let clickDebt = 0;
  const log: string[] = [];
  const mins = () => s.clock.activeMs / 60000;
  const mark = (k: string) => {
    if (milestones[k] === undefined) milestones[k] = Math.round(mins() * 10) / 10;
  };

  // Sim step cost (SPEC §22: < 1 ms target, > 4 ms hard fail), timed on every step of the run.
  const stepTimes = new Float64Array(totalSteps);
  for (let i = 0; i < totalSteps; i++) {
    const t0 = performance.now();
    step(s, ctx);
    stepTimes[i] = performance.now() - t0;
    for (const e of ctx.events) {
      if (e.type === 'visitStarted') visits++;
      if (e.type === 'beat' && beats[e.beat] === undefined) beats[e.beat] = Math.round(mins() * 10) / 10;
      if (e.type === 'beat' && e.beat === 12 && !atBeat12) atBeat12 = holdings(s);
      if (e.type === 'rankUp') mark(`rank ${e.rank}`);
      if (e.type === 'chapterEnd') mark('chapter end');
      if (e.type === 'tipoff' && e.kind === 'arrived') mark('first tipoff');
      if (e.type === 'beat' && e.beat >= 3) mark('beat 3');
    }
    if (s.player.rankIndex === 0 && milestones['made 30%'] === undefined && i % 10 === 0) {
      if ((nextRankGate(s, data)?.progress ?? 0) >= 0.3) mark('made 30%');
    }
    ctx.events.length = 0;
    // Clicking: busy at the start, occasional later (per bot).
    clickDebt += BOTS[bot].cps(mins(), opts.cps) * (STEP_MS / 1000);
    while (clickDebt >= 1) {
      act({ type: 'hustleClick' });
      clickDebt -= 1;
    }
    if (i % BOTS[bot].thinkEvery !== 0) continue; // the bot looks at the game every second (casual: 5 s)
    const econ = think({ s, ctx, data, act, rand: botRand, faction: opts.faction }, bot);
    for (const row of econ.rows) if (s.businesses[row.def.id]?.owned) mark(`first ${row.def.id}`);

    if (i % (10 * 60 * Number(arg('every', '20'))) === 0 && !opts.quiet) {
      log.push(
        `${mins().toFixed(0).padStart(4)} min  day ${String(s.clock.day).padStart(3)}  beat ${String(s.chapter.beat).padStart(2)}  rank ${s.player.rankIndex}  net ${formatMoney(econ.netPerSec).padStart(7)}/s  cash ${formatMoney(s.cash).padStart(7)}  life ${formatMoney(s.lifetimeEarnings).padStart(7)}  resp ${Math.floor(s.respect).toString().padStart(5)}  blocks ${blocksOwned(s).length}  sold ${s.soldiers}  crew ${s.crew.length}  susp ${Object.values(
          s.suspicion,
        )
          .map((x) => Math.round(x))
          .join(
            '/',
          )}  anx ${Math.round(s.meters.anxiety)}  gm ${econ.globalMult.toFixed(2)}  gross ${formatMoney(econ.gross)}  owned ${econ.rows
          .filter((r) => r.owned)
          .map((r) => `${r.def.id.slice(0, 4)}:${r.owned}/${r.upgrades}`)
          .join(' ')}  greed ${Math.round(s.meters.greed)}`,
      );
    }
    if (
      s.chapter.completed &&
      milestones['chapter end'] !== undefined &&
      mins() > milestones['chapter end'] + 1
    )
      break;
  }
  const econ = computeEconomy(s, data);
  if (!opts.quiet) console.log(log.join('\n'));
  return {
    milestones,
    beats,
    visits,
    atBeat12,
    wars: s.stats.warsWon + s.stats.warsLost,
    raids: s.stats.raids,
    final: {
      cash: s.cash,
      lifetime: s.lifetimeEarnings,
      respect: s.respect,
      blocks: blocksOwned(s).length,
      netPerSec: econ.netPerSec,
      day: s.clock.day,
      faction: s.player.factionId ?? null,
      beat: s.chapter.beat,
      saveBytes: serialize(s).length,
      stepMs: stepStats(stepTimes),
    },
  };
}

function holdings(s: GameState): NonNullable<SimReport['atBeat12']> {
  const crew: Record<string, number> = {};
  for (const id of s.crew) {
    const n = s.npcs[id];
    if (n && n.status !== 'gone' && n.status !== 'defected')
      crew[n.role ?? '?'] = (crew[n.role ?? '?'] ?? 0) + 1;
  }
  const copies: Record<string, number> = {};
  for (const [id, b] of Object.entries(s.businesses)) if (b.owned) copies[id] = b.owned;
  return { crew, copies, soldiers: s.soldiers, blocks: blocksOwned(s).length };
}

function stepStats(t: Float64Array): { avg: number; p99: number; max: number } {
  const sorted = Float64Array.from(t).sort();
  const sum = t.reduce((a, b) => a + b, 0);
  return {
    avg: sum / t.length,
    p99: sorted[Math.floor(sorted.length * 0.99)],
    max: sorted[sorted.length - 1],
  };
}

const TARGETS =
  'Targets (SPEC §5.10): protection <10 s · numbers <1 min · bar 5–8 min · made 25–40 min · capo 80–110 min · chapter 3–4 h · 60–90 visits';

/** --compare: both bots × both origins at the data's growth and at --costGrowth, as one table. */
function compare(hours: number, alt: number): void {
  const keys = [
    'first numbers',
    'first bar',
    'first tipoff',
    'beat 3',
    'made 30%',
    'rank 1',
    'rank 2',
    'chapter end',
  ];
  const head = ['bot', 'origin', 'growth', ...keys, 'visits', 'raids'];
  console.log(head.join(' | '));
  for (const bot of ['greedy', 'casual'] as const)
    for (const origin of ['kid', 'heir'])
      for (const g of [loadGameData('portal12').economy.costGrowth, alt]) {
        const r = runSim({
          hours,
          origin,
          seed: Number(arg('seed', '7')),
          cps: 3,
          faction: 'ferro',
          quiet: true,
          bot,
          costGrowth: g,
        });
        const cells = keys.map((k) => (r.milestones[k] === undefined ? '—' : String(r.milestones[k])));
        console.log([bot, origin, g.toFixed(2), ...cells, r.visits, r.raids].join(' | '));
      }
  console.log(`\n${TARGETS} (minutes of active play; — = not reached in ${hours} h)`);
}

if (process.argv[1]?.includes('sim')) {
  const hours = Number(arg('hours', '4'));
  const growth = arg('costGrowth', '');
  if (process.argv.includes('--compare')) {
    compare(hours, Number(growth || '1.10'));
    process.exit(0);
  }
  const r = runSim({
    hours,
    origin: arg('origin', 'heir'),
    seed: Number(arg('seed', '7')),
    cps: Number(arg('cps', '3')),
    faction: arg('faction', 'ferro') as 'ferro',
    bot: arg('bot', 'greedy') as BotKind,
    costGrowth: growth ? Number(growth) : undefined,
    extra100: !process.argv.includes('--no-extra100'),
  });
  console.log('\nMilestones (active minutes):');
  for (const [k, v] of Object.entries(r.milestones)) console.log(`  ${k.padEnd(22)} ${v}`);
  console.log('Beats reached (minute):', JSON.stringify(r.beats));
  console.log(`Visits: ${r.visits}  wars: ${r.wars}  raids: ${r.raids}`);
  if (r.atBeat12) console.log('At beat 12:', JSON.stringify(r.atBeat12));
  const f = r.final;
  console.log(
    `Final: day ${f.day}, cash ${formatMoney(f.cash)}, lifetime ${formatMoney(f.lifetime)}, respect ${Math.floor(f.respect)}, blocks ${f.blocks}, net ${formatMoney(f.netPerSec)}/s`,
  );
  console.log(
    `Save size: ${(f.saveBytes / 1024).toFixed(1)} KB (save + backup must stay under the 1 MB data module limit)`,
  );
  const st = f.stepMs;
  console.log(
    `Sim step: avg ${st.avg.toFixed(3)} ms · p99 ${st.p99.toFixed(3)} ms · max ${st.max.toFixed(2)} ms (SPEC §22: < 1 ms, hard fail > 4 ms)`,
  );
  console.log(`\n${TARGETS}`);
}
