// npm run sim -- --hours 4 [--origin kid] [--seed 7] [--cps 3] [--faction ferro]
// Headless balance simulation (SPEC §5.10): a "normal player" bot plays Chapter 1 and prints a pacing report.
import { loadGameData } from '../src/content/load';
import { makeContext } from '../src/sim/context';
import { createInitialState, DEFAULT_APPEARANCE, type GameState } from '../src/sim/state';
import { reduce, type Action } from '../src/sim/reducer';
import { step, STEP_MS } from '../src/sim/tick';
import { computeEconomy, nextUpgradeCost, quoteBuy } from '../src/sim/economy';
import { attackOdds, attackBlockReason, soldierPrice } from '../src/sim/turf';
import { optionAllowed } from '../src/sim/storylets/visits';
import { bribeCost } from '../src/sim/meters';
import { formatMoney } from '../src/sim/formulas';
import { blocksOwned } from '../src/sim/helpers';
import { roleUnlocked } from '../src/sim/crew';
import { serialize } from '../src/sim/save';

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

export interface SimReport {
  milestones: Record<string, number>; // minutes
  beats: Record<number, number>;
  visits: number;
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
}): SimReport {
  const data = loadGameData('portal12');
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
      if (e.type === 'rankUp') mark(`rank ${e.rank}`);
      if (e.type === 'chapterEnd') mark('chapter end');
    }
    ctx.events.length = 0;
    // Clicking: busy at the start, occasional later (like the reference sim).
    const cps = mins() < 20 ? opts.cps : mins() < 60 ? 1 : 0.3;
    clickDebt += cps * (STEP_MS / 1000);
    while (clickDebt >= 1) {
      act({ type: 'hustleClick' });
      clickDebt -= 1;
    }
    if (i % 10 !== 0) continue; // the bot thinks once a second
    const econ = computeEconomy(s, data);

    // Visits: read for ~6 s, pick an allowed option (prefers the first), read the result for 3 s.
    for (const target of ['office', 'encounter'] as const) {
      const v = target === 'office' ? s.visits.current : s.places.encounter;
      if (!v) continue;
      const age = s.clock.activeMs - v.startedMs;
      if (v.empty) act({ type: 'leavePlace' });
      else if (v.stage === 'waiting' && age > 6000) {
        const card = data.card.get(v.cardId)!;
        const allowed = card.options.map((_, k) => k).filter((k) => optionAllowed(s, data, card, k));
        // The family offer joins the family asked for (--faction), so both families' paths get simulated.
        const joins = allowed.find((k) =>
          card.options[k].effects.some((e) => 'setFaction' in e && e.setFaction === opts.faction),
        );
        const pick =
          joins ??
          (allowed.length > 1 && botRand() < 0.35
            ? allowed[1 + Math.floor(botRand() * (allowed.length - 1))]
            : allowed[0]);
        if (pick !== undefined) act({ type: 'chooseOption', target, index: pick });
      } else if (v.stage === 'result' && age > 9000) act({ type: 'dismissVisit', target });
    }

    // Buying: best payback first (businesses and upgrades), within 1.6× of the best, like the reference.
    for (let n = 0; n < 20; n++) {
      const opts2: { ratio: number; cost: number; a: Action }[] = [];
      for (const row of econ.rows) {
        if (!row.unlocked) continue;
        const q = quoteBuy(s, data, row.def.id, 1);
        const per = row.def.baseIncome * Math.pow(2, row.upgrades) * row.mult;
        if (q.count > 0 || q.reason === 'cash')
          opts2.push({
            ratio: q.cost / per,
            cost: q.cost,
            a: { type: 'buyBusiness', id: row.def.id, mode: 1 },
          });
        const uc = nextUpgradeCost(s, data, row.def.id);
        if (uc !== null && row.gross > 0)
          opts2.push({ ratio: uc / row.gross, cost: uc, a: { type: 'buyUpgrade', id: row.def.id } });
      }
      for (const u of data.economy.click.upgrades) {
        if (!s.unlocked[`click:${u.id}`] && u.cost < s.cash * 0.25)
          opts2.push({ ratio: 0, cost: u.cost, a: { type: 'buyClickUpgrade', id: u.id } });
      }
      if (!opts2.length) break;
      opts2.sort((a, b) => a.ratio - b.ratio);
      const best = opts2[0].ratio;
      const choice = opts2.find((o) => o.cost <= s.cash && o.ratio <= best * 1.6);
      if (!choice || !act(choice.a)) break;
    }
    for (const row of econ.rows) if (s.businesses[row.def.id]?.owned) mark(`first ${row.def.id}`);

    // Turf: expand when the lots are nearly full.
    if (s.flags.city_unlocked && !s.war && econ.lotsUsed >= econ.capacity * 0.75) {
      const targets = Object.keys(s.blocks)
        .filter((id) => !attackBlockReason(s, data, id) || attackBlockReason(s, data, id) === 'no_soldiers')
        .sort((a, b) => s.blocks[a].defenders - s.blocks[b].defenders);
      const t = targets[0];
      if (t) {
        let need = 1;
        while (need < 200 && attackOdds(s, data, t, need).pWin < 0.75) need++;
        if (s.soldiers < need) {
          const price = soldierPrice(s, data);
          if (price * (need - s.soldiers) < s.cash * 0.5)
            act({ type: 'recruitSoldiers', count: need - s.soldiers });
        }
        if (s.soldiers >= need) act({ type: 'startAttack', blockId: t, soldiers: need });
      }
    }
    // Bribes and crew: simple thresholds.
    for (const a of ['cops', 'vice', 'da'] as const) {
      if (
        s.suspicion[a] > 45 &&
        s.bribes[a].level < 2 &&
        bribeCost(s, data, a, s.bribes[a].level + 1) < s.cash * 0.2
      ) {
        act({ type: 'payBribe', agency: a, level: s.bribes[a].level + 1 });
      }
    }
    const crewCap = 2 + s.player.rankIndex * 2 + blocksOwned(s).length / 4;
    for (const role of ['earner', 'muscle']) {
      const r = data.role.get(role)!;
      if (
        s.crew.length < crewCap &&
        roleUnlocked(s, data, role) &&
        r.hireCost < s.cash * 0.1 &&
        r.wagePerDay * 3 < econ.netPerSec * 120
      ) {
        act({ type: 'hireCrew', roleId: role });
      }
    }
    if (s.lifestyle.pets && s.meters.anxiety > 70) act({ type: 'doActivity', id: 'church' });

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

function stepStats(t: Float64Array): { avg: number; p99: number; max: number } {
  const sorted = Float64Array.from(t).sort();
  const sum = t.reduce((a, b) => a + b, 0);
  return {
    avg: sum / t.length,
    p99: sorted[Math.floor(sorted.length * 0.99)],
    max: sorted[sorted.length - 1],
  };
}

if (process.argv[1]?.includes('sim')) {
  const hours = Number(arg('hours', '4'));
  const origin = arg('origin', 'heir');
  const r = runSim({
    hours,
    origin,
    seed: Number(arg('seed', '7')),
    cps: Number(arg('cps', '3')),
    faction: arg('faction', 'ferro') as 'ferro',
  });
  console.log('\nMilestones (active minutes):');
  for (const [k, v] of Object.entries(r.milestones)) console.log(`  ${k.padEnd(22)} ${v}`);
  console.log('Beats reached (minute):', JSON.stringify(r.beats));
  console.log(`Visits: ${r.visits}  wars: ${r.wars}  raids: ${r.raids}`);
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
  console.log(
    '\nTargets (SPEC §5.10): protection <10 s · numbers <1 min · bar 5–8 min · made 25–40 min · capo 80–110 min · chapter 3–4 h · 60–90 visits',
  );
}
