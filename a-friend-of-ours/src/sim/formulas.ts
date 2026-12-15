// Every number formula in the SPEC lives here as one named, pure, tested function.

// ---------- §5.2 costs and income ----------
export function nextCost(base: number, owned: number, growth = 1.15): number {
  return base * Math.pow(growth, owned);
}

export function bulkCost(base: number, owned: number, k: number, growth = 1.15): number {
  if (k <= 0) return 0;
  return (base * Math.pow(growth, owned) * (Math.pow(growth, k) - 1)) / (growth - 1);
}

export function maxAffordable(cash: number, base: number, owned: number, growth = 1.15): number {
  if (cash <= 0) return 0;
  const first = base * Math.pow(growth, owned);
  let k = Math.floor(Math.log((cash * (growth - 1)) / first + 1) / Math.log(growth));
  // Floating error at the boundary can land one off either way: exactly enough cash must buy exactly k.
  const fits = (n: number) => bulkCost(base, owned, n, growth) <= cash * (1 + 1e-9);
  if (k > 0 && !fits(k)) k -= 1;
  else if (fits(k + 1)) k += 1;
  return Math.max(0, k);
}

export function upgradeCost(base: number, index: number, baseMult = 12, growthPerUpgrade = 6): number {
  return base * baseMult * Math.pow(growthPerUpgrade, index);
}

/** How many ×2 upgrades the owned count has made available (thresholds 1, 10, 25, 50). */
export function upgradesAvailable(owned: number, thresholds: readonly number[]): number {
  return thresholds.filter((t) => owned >= t).length;
}

export function businessIncome(
  ownedActive: number,
  baseIncome: number,
  upgrades: number,
  mult = 1,
  incomeMult = 2,
): number {
  return Math.max(0, ownedActive) * baseIncome * Math.pow(incomeMult, upgrades) * mult;
}

// ---------- §5.3 hustle ----------
export function clickValue(
  clickFlat: number,
  clickMult: number,
  grossIncome: number,
  clickPct: number,
): number {
  return (1 + clickFlat) * clickMult + grossIncome * clickPct;
}

// ---------- §5.5 number formatting ----------
const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc'];

/** Truncates (never rounds up) so a shown price is never lower than the real one. */
function sig3(n: number): { text: string; suffix: string } {
  let tier = Math.floor(Math.log10(n) / 3);
  tier = Math.min(tier, SUFFIXES.length - 1);
  let scaled = n / Math.pow(1000, tier);
  if (scaled >= 1000 && tier < SUFFIXES.length - 1) {
    tier += 1;
    scaled /= 1000;
  }
  const digits = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
  const f = Math.pow(10, digits);
  const truncated = Math.floor(scaled * f + 1e-9) / f;
  return { text: truncated.toFixed(digits), suffix: SUFFIXES[tier] };
}

export function formatMoney(n: number, lang: 'en' | 'es' = 'en'): string {
  if (!Number.isFinite(n)) return '$∞';
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs < 1000) return `${sign}$${Math.floor(abs + 1e-9)}`;
  const { text, suffix } = sig3(abs);
  return `${sign}$${lang === 'es' ? text.replace('.', ',') : text}${suffix}`;
}

/** Income per second: one decimal below $10 so a single protection route still reads as income. */
export function formatRate(n: number, lang: 'en' | 'es' = 'en'): string {
  const abs = Math.abs(n);
  if (abs > 0 && abs < 10) {
    const t = (Math.floor(abs * 10 + 1e-9) / 10).toFixed(1);
    return `${n < 0 ? '-' : ''}$${lang === 'es' ? t.replace('.', ',') : t}`;
  }
  return formatMoney(n, lang);
}

// ---------- §6.1 suspicion ----------
export function suspicionTarget(pressure: number, halfPoint: number): number {
  const p = Math.max(0, pressure);
  if (p <= 0) return 0;
  return (100 * p) / (p + Math.max(1e-6, halfPoint));
}

export function suspicionStep(
  current: number,
  target: number,
  ratePerSecond: number,
  dtSeconds: number,
): number {
  return current + (target - current) * Math.min(1, ratePerSecond * dtSeconds);
}

/** Closed-form relaxation over a long gap (offline): S → T geometrically. */
export function suspicionAfter(
  current: number,
  target: number,
  ratePerSecond: number,
  seconds: number,
): number {
  return target + (current - target) * Math.pow(1 - ratePerSecond, seconds);
}

export function raidCopies(owned: number, pct: number, minCopies: number): number {
  if (owned <= 0) return 0;
  return Math.min(owned, Math.max(minCopies, Math.ceil(owned * pct)));
}

// ---------- §6.2 bribes ----------
export function bribeWeeklyCost(
  base: number,
  level: number,
  lifetime: number,
  divisor = 1e6,
  exponent = 0.5,
  mult = 1,
): number {
  if (level <= 0) return 0;
  return base * (1 + level) * Math.pow(1 + lifetime / divisor, exponent) * mult;
}

export function bribeReduction(level: number, perLevel = 0.15): number {
  return Math.max(0, level) * perLevel;
}

// ---------- §6.3 greed ----------
export function fedsHalfPoint(halfPoint: number, greed: number): number {
  return halfPoint * (1 - greed / 250);
}

export function betrayalMult(greed: number): number {
  return 1 + greed / 100;
}

// ---------- §6.4 anxiety ----------
export function anxietyPerMinute(
  avgSuspicion: number,
  activeThreats: number,
  p: { perTenSuspicionOver30: number; perActiveThreat: number; calmWhenBelow30: number },
): number {
  let v = (p.perTenSuspicionOver30 * Math.max(0, avgSuspicion - 30)) / 10 + p.perActiveThreat * activeThreats;
  if (avgSuspicion < 30) v += p.calmWhenBelow30;
  return v;
}

export function toleranceFactor(recentUses: number, base = 0.7): number {
  return Math.pow(base, Math.max(0, recentUses));
}

// ---------- §6.5 fear ----------
export function fearStep(fear: number, resting: number, decayPerMinute: number, dtMinutes: number): number {
  const delta = decayPerMinute * dtMinutes;
  if (fear > resting) return Math.max(resting, fear - delta);
  if (fear < resting) return Math.min(resting, fear + delta);
  return fear;
}

// ---------- §9 crew ----------
export function wageScale(lifetime: number, divisor = 2e6, exponent = 0.4): number {
  return Math.pow(1 + lifetime / divisor, exponent);
}

export function loyaltyDrift(loyalty: number, base: number, perDay: number): number {
  const diff = base - loyalty;
  if (Math.abs(diff) <= perDay) return base;
  return loyalty + Math.sign(diff) * perDay;
}

// ---------- §10 rivals ----------
export function rivalAggression(
  base: number,
  traitMod: number,
  playerStrength: number,
  rivalStrength: number,
): number {
  return base * traitMod * (1 + playerStrength / Math.max(1, rivalStrength) - 1);
}

// ---------- §11 turf wars ----------
export function soldierCost(
  soldiers: number,
  base = 300,
  growthDivisor = 20,
  exponent = 1.3,
  mult = 1,
): number {
  return base * Math.pow(1 + soldiers / growthDivisor, exponent) * mult;
}

export function attackStrength(
  sent: number,
  fear: number,
  factionMod = 1,
  capoInDistrict = false,
  traitMult = 1,
): number {
  return sent * (1 + fear / 200) * factionMod * (capoInDistrict ? 1.1 : 1) * traitMult;
}

export function defenseStrength(defenders: number, safehouse: boolean, rivalMod = 1, capoMult = 1): number {
  return defenders * (safehouse ? 1.25 : 1) * rivalMod * capoMult;
}

export function winProbability(attack: number, defense: number): number {
  if (attack <= 0) return 0;
  if (defense <= 0) return 1;
  const a = Math.pow(attack, 1.2);
  const d = Math.pow(defense, 1.2);
  return a / (a + d);
}

/** roll is the 0.7–1.3 random factor. */
export function attackerLosses(sent: number, pWin: number, roll: number): number {
  return Math.min(sent, Math.max(0, Math.round(sent * (0.15 + 0.35 * (1 - pWin)) * roll)));
}

export function defenderLosses(defenders: number, pWin: number, roll: number): number {
  return Math.min(defenders, Math.max(0, Math.round(defenders * (0.15 + 0.35 * pWin) * roll)));
}

// ---------- §5.9 offline ----------
export function offlineSeconds(elapsedMs: number, capHours: number): number {
  return Math.max(0, Math.min(elapsedMs / 1000, capHours * 3600));
}

export function offlineEarnings(netPerSecond: number, seconds: number, efficiency: number): number {
  return Math.max(0, netPerSecond) * seconds * efficiency;
}

// ---------- §12 lifestyle ----------
export function activityCost(
  netIncomePerSecond: number,
  incomeSeconds: number,
  min: number,
  mult = 1,
): number {
  return Math.max(min, Math.max(0, netIncomePerSecond) * incomeSeconds) * mult;
}

// ---------- 0.4.0 escalation: everything bought again costs more ----------
/** The (n+1)th of something: base × growth^n (crew hires per role, safehouses built). */
export function repeatCost(base: number, growth: number, n: number): number {
  return base * Math.pow(growth, Math.max(0, n));
}

/** A price that grows with how much you hold: base × (1 + per × n) (soldiers and safehouses per block owned). */
export function perHeldMult(per: number, n: number): number {
  return 1 + per * Math.max(0, n);
}

/** Bribes cost more as you rise and as the agency gets hotter. */
export function bribeEscalation(
  rank: number,
  heat: number,
  perRank: number,
  heatFrom: number,
  perHeat: number,
): number {
  return (1 + perRank * Math.max(0, rank)) * (1 + perHeat * Math.max(0, heat - heatFrom));
}

/** Income tier: 0 under $10/s, 1 under $100/s, 2 under $1K/s … */
export function incomeTier(netPerSecond: number): number {
  return netPerSecond < 10 ? 0 : Math.floor(Math.log10(netPerSecond));
}

/** 0.4.0 §8: the chance someone you let go talks. `factors` is the summed risk (base, loyalty, time, what they
 *  saw, traits, heat). Fear takes off up to fearWeight until the high-Fear line; past it Fear stops helping and the
 *  daily rat roll's multiplier applies instead (people who are terrified talk to get away from you). */
export function letGoTalkChance(
  factors: number,
  fear: number,
  r: { fearWeight: number; min: number; max: number },
  highFear: number,
  highFearMult: number,
): number {
  const terrified = fear > highFear;
  const p = Math.min(r.max, Math.max(r.min, factors - (terrified ? 0 : (fear / 100) * r.fearWeight)));
  return terrified ? Math.min(1, p * highFearMult) : p;
}

// ---------- 0.4.0 §11 Muscle grades and squads ----------
/** Grade odds [regular, tough, heavy] at a rank: each rank above Associate moves `shift` from regular. */
export function gradeOdds(
  base: readonly [number, number, number],
  rank: number,
  shift: { tough: number; heavy: number },
): [number, number, number] {
  const r = Math.max(0, rank);
  const tough = base[1] + shift.tough * r;
  const heavy = base[2] + shift.heavy * r;
  return [Math.max(0, 1 - tough - heavy), tough, heavy];
}

/** Which grade a 0-1 roll lands on, given the odds. */
export function rollGradeIndex(odds: readonly [number, number, number], roll: number): number {
  if (roll < odds[0]) return 0;
  if (roll < odds[0] + odds[1]) return 1;
  return 2;
}

/**
 * How hard the whole force hits per man: the Muscle's men at their grade (and squad) strength, every other
 * soldier at 1. `men` is every soldier you have (free and on blocks), `brought` the men the Muscle brought and
 * `strength` those men's summed strength. With fewer men than the Muscle brought (losses), the Muscle's average
 * strength stands for all of them.
 */
export function forceQuality(men: number, brought: number, strength: number): number {
  if (men <= 0 || brought <= 0) return 1;
  if (men < brought) return strength / brought;
  return (strength + (men - brought)) / men;
}
