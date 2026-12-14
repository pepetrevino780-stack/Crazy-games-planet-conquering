// One place that says whether motion and alarms may play, for the Preact overlay and both Phaser scenes. It reads
// the player's prefs (not the save's settings copy, which a new game can leave stale) plus the system setting.
import { prefs } from '../store';
import { effectsAllowed } from './flashrate';

const system = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

function allowed(): { motion: boolean; alarms: boolean } {
  return effectsAllowed(prefs.peek(), !!system?.matches);
}

/** Reduced motion (Settings or the system): no flashes, blinking lights, shakes or drifting text. */
export function motionReduced(): boolean {
  return !allowed().motion;
}

/** Alarms are off under reduced motion and in Calm mode: raid flash, police light bars, war muzzle flashes. */
export function alarmsQuiet(): boolean {
  return !allowed().alarms;
}
