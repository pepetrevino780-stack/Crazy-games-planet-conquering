// Shared fixtures: the real portal12 content and a fresh game state.
import { loadGameData } from '../../src/content/load';
import { makeContext, type SimContext } from '../../src/sim/context';
import { createInitialState, DEFAULT_APPEARANCE, type GameState } from '../../src/sim/state';

export const data = loadGameData('portal12');

export function fresh(seed = 1, originId = 'heir'): { s: GameState; ctx: SimContext } {
  const ctx = makeContext(data);
  const s = createInitialState({ name: 'Test', appearance: DEFAULT_APPEARANCE, originId }, data, seed);
  return { s, ctx };
}
