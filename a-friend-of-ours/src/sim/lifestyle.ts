import type { ActivityDef, GameData } from '../content/types';
import type { SimContext } from './context';
import type { GameState } from './state';
import * as F from './formulas';
import { activityTierMult } from './prices';
import { addMeter, addSuspicion, crewHasTrait, factionPerk, now, spend } from './helpers';
import { rand } from './rng';
import { evalCondition } from './storylets/conditions';
import { startEncounterFromPool } from './storylets/visits';
import { officeItemBought, stageLock } from './office';

export function activityUnlocked(s: GameState, data: GameData, a: ActivityDef): boolean {
  if (a.unlock.flag && !s.flags[a.unlock.flag]) return false;
  if (a.unlock.rank !== undefined && s.player.rankIndex < a.unlock.rank && !s.flags.never_made) return false;
  void data;
  return true;
}

export function activityPrice(s: GameState, data: GameData, a: ActivityDef, netPerSec: number): number {
  return F.activityCost(
    netPerSec,
    a.cost.incomeSeconds,
    a.cost.min,
    factionPerk(s, data, 'lifestyleCostMult', 1) * activityTierMult(data, netPerSec),
  );
}

export function recentUses(s: GameState, data: GameData, id: string): number {
  const window = data.lifestyle.tolerance.windowMinutes * 60000;
  return s.lifestyle.recentUses.filter((u) => u.id === id && now(s) - u.atMs < window).length;
}

/** Remaining cooldown, in ms or whole days; null when ready. */
export function activityCooldown(s: GameState, a: ActivityDef): { ms?: number; days?: number } | null {
  const cd = s.lifestyle.cooldownUntil[a.id];
  if (!cd) return null;
  if (cd.ms !== undefined && cd.ms > now(s)) return { ms: cd.ms - now(s) };
  if (cd.day !== undefined && cd.day > s.clock.day) return { days: cd.day - s.clock.day };
  return null;
}

export function activityBlockReason(
  s: GameState,
  data: GameData,
  id: string,
  netPerSec: number,
): string | null {
  const a = data.activity.get(id);
  if (!a) return 'unknown';
  if (!activityUnlocked(s, data, a)) return 'locked';
  if (activityCooldown(s, a)) return 'cooldown';
  if (activityPrice(s, data, a, netPerSec) > s.cash + 1e-9) return 'cash';
  return null;
}

export function doActivity(s: GameState, ctx: SimContext, id: string, netPerSec: number): boolean {
  const data = ctx.data;
  const a = data.activity.get(id);
  if (!a || activityBlockReason(s, data, id, netPerSec)) return false;
  if (!spend(s, activityPrice(s, data, a, netPerSec))) return false;
  const tol = F.toleranceFactor(recentUses(s, data, id), data.lifestyle.tolerance.base);
  const delta = a.anxiety * tol;
  addMeter(s, 'anxiety', delta);
  s.lifestyle.recentUses.push({ id, atMs: now(s) });
  const window = data.lifestyle.tolerance.windowMinutes * 60000;
  s.lifestyle.recentUses = s.lifestyle.recentUses.filter((u) => now(s) - u.atMs < window);
  s.lifestyle.cooldownUntil[id] = a.cooldownDays
    ? { day: s.clock.day + a.cooldownDays }
    : { ms: now(s) + (a.cooldownMinutes ?? 0) * 60000 };
  const side = a.side;
  if (side.suspicion)
    for (const [ag, v] of Object.entries(side.suspicion)) addSuspicion(s, ag as never, v as number);
  if (side.greed) addMeter(s, 'greed', side.greed);
  if (side.incomeMult && side.minutes)
    s.boosts.push({ id: `activity_${id}`, mult: side.incomeMult, untilMs: now(s) + side.minutes * 60000 });
  if (side.leakCardIfTrait && crewHasTrait(s, side.leakCardIfTrait) && rand(s) < (side.leakChance ?? 0)) {
    s.flags.therapy_leaked = true;
  }
  ctx.events.push({ type: 'activity', id, anxiety: delta });
  if (side.cardPool && side.cardChance && rand(s) < side.cardChance)
    startEncounterFromPool(s, ctx, side.cardPool, null);
  return true;
}

export function lifestyleCost(s: GameState, data: GameData, base: number): number {
  return base * factionPerk(s, data, 'lifestyleCostMult', 1);
}

export function buyLuxury(s: GameState, ctx: SimContext, id: string): boolean {
  const data = ctx.data;
  const l = data.luxury.get(id);
  if (!l || s.lifestyle.owned.includes(id) || s.chapter.id < l.chapter) return false;
  if (!spend(s, lifestyleCost(s, data, l.cost))) return false;
  s.lifestyle.owned.push(id);
  addMeter(s, 'anxiety', l.anxiety);
  addMeter(s, 'greed', l.greed);
  addSuspicion(s, 'feds', l.fedsSpike);
  for (const u of l.unlocks) s.unlocked[u] = true;
  // Wear new accessories right away: the player sees what they bought on their hand.
  const acc = s.player.appearance.accessories;
  for (const u of l.unlocks) if (u.startsWith('acc_') && !acc.includes(u)) acc.push(u);
  ctx.events.push({ type: 'purchase', id, count: 1, cost: l.cost });
  ctx.events.push({ type: 'save' });
  return true;
}

export function buyPet(s: GameState, ctx: SimContext, id: string): boolean {
  const data = ctx.data;
  const p = data.pet.get(id);
  if (!p || s.lifestyle.pets[id] || stageLock(s, data, id) !== null) return false;
  if (!spend(s, lifestyleCost(s, data, p.cost))) return false;
  s.lifestyle.pets[id] = { fedUntilDay: s.clock.day + 1, age: 0, unfedDays: 0 };
  if (p.effects.greed) addMeter(s, 'greed', p.effects.greed);
  const slot = p.office.slot;
  if (data.lifestyle.officeSlots[slot]?.pick) s.lifestyle.picks[slot] = id;
  ctx.events.push({ type: 'purchase', id, count: 1, cost: p.cost });
  ctx.events.push({ type: 'save' });
  return true;
}

export function buyOfficeItem(s: GameState, ctx: SimContext, id: string): boolean {
  const data = ctx.data;
  const it = data.item.get(id);
  if (!it || s.lifestyle.officeItems.includes(id) || stageLock(s, data, id) !== null) return false;
  if (!spend(s, lifestyleCost(s, data, it.cost))) return false;
  s.lifestyle.officeItems.push(id);
  officeItemBought(s, ctx);
  const slot = it.office?.slot;
  if (slot && data.lifestyle.officeSlots[slot]?.pick) s.lifestyle.picks[slot] = id;
  ctx.events.push({ type: 'purchase', id, count: 1, cost: it.cost });
  ctx.events.push({ type: 'save' });
  return true;
}

/** Pets are fed from the day's cash with the wages; unfed for 2 days → the escape card (§12). */
export function dailyPets(s: GameState, ctx: SimContext, upkeepPaid: boolean): void {
  const data = ctx.data;
  for (const [id, pet] of Object.entries(s.lifestyle.pets)) {
    const def = data.pet.get(id);
    if (!def) continue;
    pet.age += 1;
    if (upkeepPaid) {
      pet.fedUntilDay = s.clock.day + 1;
      pet.unfedDays = 0;
    } else {
      pet.unfedDays += 1;
      if (def.risks.unfedDays && pet.unfedDays >= def.risks.unfedDays && !s.flags[`pet_unfed_${id}`]) {
        s.flags[`pet_unfed_${id}`] = true;
        ctx.events.push({ type: 'pet', kind: 'unfed', petId: id });
      }
    }
    if (def.risks.growsAfterDays && pet.age >= def.risks.growsAfterDays && !s.flags.lion_grown) {
      s.flags.lion_grown = true;
      ctx.events.push({ type: 'pet', kind: 'grown', petId: id });
    }
  }
}

/** Pay a day's upkeep by hand for pets that went hungry. */
export function feedPets(s: GameState, ctx: SimContext): boolean {
  const hungry = Object.entries(s.lifestyle.pets).filter(([, p]) => p.unfedDays > 0);
  const cost = hungry.reduce((a, [id]) => a + (ctx.data.pet.get(id)?.upkeepPerDay ?? 0), 0);
  if (!hungry.length || !spend(s, cost)) return false;
  for (const [, p] of hungry) {
    p.unfedDays = 0;
    p.fedUntilDay = s.clock.day + 1;
  }
  return true;
}

export function setOfficePick(s: GameState, data: GameData, slot: string, id: string): boolean {
  if (!data.lifestyle.officeSlots[slot]?.pick) return false;
  const owned = s.lifestyle.officeItems.includes(id) || !!s.lifestyle.pets[id];
  if (!owned) return false;
  s.lifestyle.picks[slot] = id;
  return true;
}

export interface OfficeLayout {
  fg: string; // office_fg or office_fg_oak
  sprites: string[]; // office extras sprite keys to draw (positions come with the art metadata)
}

/** Which owned pets and items show in the office, honoring pick slots and the grown lion (§12). */
export function officeLayout(s: GameState, data: GameData): OfficeLayout {
  const bySlot = new Map<string, { id: string; sprite: string }[]>();
  const add = (slot: string, id: string, sprite: string) => {
    if (!bySlot.has(slot)) bySlot.set(slot, []);
    bySlot.get(slot)!.push({ id, sprite });
  };
  let fg = 'office_fg';
  for (const id of s.lifestyle.officeItems) {
    const it = data.item.get(id);
    if (!it?.office) continue;
    if (it.office.replaces === 'office_fg') fg = it.office.sprite;
    else if (it.office.slot) add(it.office.slot, id, it.office.sprite);
  }
  for (const id of Object.keys(s.lifestyle.pets)) {
    const p = data.pet.get(id);
    if (!p) continue;
    if (p.office.grown && s.flags.lion_grown && !s.flags.lion_donated)
      add(p.office.grown.slot, id, p.office.grown.sprite);
    else if (!(p.office.grown && s.flags.lion_donated)) add(p.office.slot, id, p.office.sprite);
  }
  const sprites: string[] = [];
  for (const [slot, list] of bySlot) {
    if (data.lifestyle.officeSlots[slot]?.pick && list.length > 1) {
      const chosen = list.find((x) => x.id === s.lifestyle.picks[slot]) ?? list[list.length - 1];
      sprites.push(chosen.sprite);
    } else sprites.push(...list.map((x) => x.sprite));
  }
  return { fg, sprites };
}

export function hasCondition(
  s: GameState,
  data: GameData,
  cond: Parameters<typeof evalCondition>[2],
): boolean {
  return evalCondition(s, data, cond, { roll: false });
}
