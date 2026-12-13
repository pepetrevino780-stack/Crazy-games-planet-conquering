// The panels whose closing is a natural break for a midgame ad (SPEC §17); platform/adguard.ts decides the rest.
import type { ModalSpec } from './uistate';

/** Never the "While you were away" report: a returning player goes straight back to their game. */
export const NATURAL_BREAKS: ReadonlySet<ModalSpec['kind']> = new Set<ModalSpec['kind']>([
  'war',
  'week',
  'chapterEnd',
]);
