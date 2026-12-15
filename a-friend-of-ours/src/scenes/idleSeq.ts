// The timing half of the office idles (0.4.0 §10), without Phaser so the unit tests can step it.
import type { IdleKey } from '../content/types';

export type Off = [number, number];

/** A key sequence in play: which [dx, dy, holdMs] key holds now, and until when. */
export class Seq {
  private i = 0;
  private until: number;
  constructor(
    private keys: IdleKey[],
    now: number,
  ) {
    this.until = now + keys[0][2];
  }
  /** The offset now, or null once the last key is reached (the sequence is over). */
  at(now: number): Off | null {
    while (now >= this.until && this.i < this.keys.length - 1) this.until += this.keys[++this.i][2];
    if (this.i === this.keys.length - 1 && now >= this.until) return null;
    return [this.keys[this.i][0], this.keys[this.i][1]];
  }
}

/** Share of each breath spent risen: the in-breath holds a little under half the cycle. */
export const BREATH_IN = 0.42;

/** The chest's lift now: -1 px while breathing in, else 0. `phase` (0-1) staggers animals apart. */
export function breathLift(now: number, periodMs: number, phase: number): number {
  return (now / periodMs + phase) % 1 < BREATH_IN ? -1 : 0;
}
