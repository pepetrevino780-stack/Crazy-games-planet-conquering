// Photosensitivity (WCAG 2.3.1, "three flashes"): nothing in the game flashes more than 3 times a second.
// Every repeating light change reads its timing from here, and tests/unit/flashrate.test.ts checks them all,
// along with the CSS animations in pixel.css and the looping map sprites.

export const MAX_FLASH_HZ = 3;

/** One flash is a pair of opposite changes (on, then off): its rate is one per full cycle. */
export function flashHz(cycleMs: number): number {
  return 1000 / cycleMs;
}

export const FLASH = {
  /** Office police lights after a raid or crisis: red and blue swap this often (a full cycle is two swaps). */
  policeSwapMs: 250,
  /** City war: one muzzle flash on the war block this often. */
  warShotMs: 350,
  /** Strip neon: the flicker ticker. A sign goes dark for one tick and is never dark two ticks running. */
  neonTickMs: 250,
  /** City (0.4.0): a family's move pings its block; one pulse this often, two pulses per ping. */
  pingPulseMs: 600,
  /** City (0.4.0): a block changing hands; one muzzle flash this often while the colors swap. */
  handsShotMs: 350,
  /** City (0.4.0): the warning plaque on a threatened border block brightens and dims once per cycle. */
  threatCycleMs: 1200,
  /** Full-screen hit flash (raid, crisis, rank-up, war won): at most one this often; extra ones are dropped. */
  screenFlashGapMs: 400,
} as const;

/** The next neon state: dark for one tick at most, then lit again (so a cycle is at least two ticks). */
export function nextNeonDark(wasDark: boolean, roll: number, chance = 0.05): boolean {
  return !wasDark && roll < chance;
}

/** Whether a new full-screen flash may start, given when the last one did. */
export function screenFlashAllowed(lastAtMs: number | null, nowMs: number): boolean {
  return lastAtMs === null || nowMs - lastAtMs >= FLASH.screenFlashGapMs;
}

/** Which effects may play (docs/RETENTION.md F5, A6). Reduced motion, from Settings or the system, stops every
 *  flash and blinking light; Calm mode stops the alarms (raid flash, police light bars, war muzzle flashes). */
export function effectsAllowed(
  p: { reducedMotion: boolean; calm?: boolean },
  systemReduce: boolean,
): { motion: boolean; alarms: boolean } {
  const motion = !(p.reducedMotion || systemReduce);
  return { motion, alarms: motion && !p.calm };
}
