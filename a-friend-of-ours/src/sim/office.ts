// The office grows with you (0.4.0 §9). It starts in the shape the origin left it (a leaking dump, a dusty back
// room, a bare but clean office, your father's office) and each stage's repair projects fix one defect each;
// finishing a stage's projects raises the stage. Repairs never decay and nothing happens to the office while the
// player is away. Getting made and becoming capo need a certain stage (data office.condition.rankStage).
import type { GameData, OfficeProject } from '../content/types';
import type { SimContext } from './context';
import type { GameState } from './state';
import { lifestyleCost, buyOfficeItem } from './lifestyle';
import { hasItem, spend } from './helpers';

const C = (data: GameData) => data.office.condition;

/** The office stage; saves from before 0.4.0 (no office state) keep the office they had. */
export function officeStage(s: GameState, data: GameData): number {
  return s.office?.stage ?? C(data).legacyStage;
}

/** Where a new game starts, by origin. */
export function startStage(data: GameData, originId: string): number {
  return C(data).startByOrigin[originId] ?? C(data).legacyStage;
}

export function projectsAt(data: GameData, stage: number): OfficeProject[] {
  return C(data).projects.filter((p) => p.stage === stage);
}

/** Done: finished this game, or part of a stage already behind you (or an item project whose item you own). */
export function projectDone(s: GameState, data: GameData, p: OfficeProject): boolean {
  if (p.stage < officeStage(s, data)) return true;
  if (p.item) return hasItem(s, p.item);
  return s.office?.done.includes(p.id) ?? false;
}

export function projectCost(s: GameState, data: GameData, p: OfficeProject): number {
  if (p.item) return lifestyleCost(s, data, data.item.get(p.item)?.cost ?? 0);
  return p.cost;
}

/** Why a project can't be bought right now (null when it can). */
export function projectLock(s: GameState, data: GameData, p: OfficeProject): 'done' | 'later' | null {
  if (projectDone(s, data, p)) return 'done';
  if (p.stage > officeStage(s, data)) return 'later';
  return null;
}

/** Raises the stage while every project of the current stage is done. */
function settle(s: GameState, data: GameData, ctx?: SimContext): void {
  if (!s.office) return;
  while (
    s.office.stage < C(data).maxStage &&
    projectsAt(data, s.office.stage).every((p) => projectDone(s, data, p))
  ) {
    const next = s.office.stage + 1;
    s.office.done = s.office.done.filter(
      (id) => (C(data).projects.find((p) => p.id === id)?.stage ?? 0) >= next,
    );
    s.office.stage = next;
    ctx?.events.push({ type: 'officeStage', stage: next });
  }
}

export function repairOffice(s: GameState, ctx: SimContext, id: string): boolean {
  const data = ctx.data;
  const p = C(data).projects.find((x) => x.id === id);
  if (!p || projectLock(s, data, p)) return false;
  s.office ??= { stage: officeStage(s, data), done: [] };
  if (p.item) {
    if (!buyOfficeItem(s, ctx, p.item)) return false;
  } else {
    if (!spend(s, p.cost)) return false;
    s.office.done.push(p.id);
    ctx.events.push({ type: 'purchase', id: p.id, count: 1, cost: p.cost });
    ctx.events.push({ type: 'save' });
  }
  settle(s, data, ctx);
  return true;
}

/** Buying the oak desk in HQ also ticks off its Boss project. */
export function officeItemBought(s: GameState, ctx: SimContext): void {
  settle(s, ctx.data, ctx);
}

/** Why an office item or pet can't be bought yet: the stage it needs, or null. */
export function stageLock(s: GameState, data: GameData, id: string): number | null {
  const need = itemStageNeed(data, id);
  return officeStage(s, data) < need ? need : null;
}

/** Everything finished so far, for the passive bonuses. */
function finished(s: GameState, data: GameData): OfficeProject[] {
  return C(data).projects.filter((p) => projectDone(s, data, p));
}

export function officeAnxietyRelief(s: GameState, data: GameData): number {
  return finished(s, data).reduce((a, p) => a + (p.effects.anxietyRelief ?? 0), 0);
}

export function officeRespectInVisits(s: GameState, data: GameData): number {
  return finished(s, data).reduce((a, p) => a + (p.effects.respectInVisits ?? 0), 0);
}

/** The stage an office item or pet needs (0 when none). */
export function itemStageNeed(data: GameData, id: string): number {
  return C(data).requires.items[id] ?? C(data).requires.pets[id] ?? 0;
}

/** The stage a rank needs (factions.json rankGates). */
export function rankStageNeed(data: GameData, rank: number): number {
  return data.factions.rankGates.find((g) => g.rank === rank)?.officeStage ?? 0;
}

export interface Overlay {
  id: string;
  kind: 'defect' | 'upgrade' | 'origin';
}

/** What the scene draws over the base office: unfixed defects, origin flavor, finished Boss touches. */
export function officeOverlays(s: GameState, data: GameData): Overlay[] {
  const stage = officeStage(s, data);
  const out: Overlay[] = [];
  for (const d of C(data).originDecor[s.player.originId] ?? [])
    if (stage < d.untilStage && !(d.untilFlag && s.flags[d.untilFlag]))
      out.push({ id: d.id, kind: 'origin' });
  for (const p of C(data).projects) {
    const done = projectDone(s, data, p);
    if (p.defect && !done) out.push({ id: p.defect, kind: 'defect' });
    if (p.upgrade && done) out.push({ id: p.upgrade, kind: 'upgrade' });
  }
  return out;
}
