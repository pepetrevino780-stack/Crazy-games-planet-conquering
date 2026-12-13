// When a midgame ad may play (SPEC §17). Pure, so the rules are unit-tested: at natural breaks only (the callers),
// never in a session's first minutes, and at least a few minutes apart, on top of the portal's own cap.

export interface AdGuard {
  /** When this session started (page load, or the return from time away), in performance.now() ms. */
  sessionStartMs: number;
  /** When the last midgame ad was requested, or null for none this page load. */
  lastMidgameMs: number | null;
}

export interface AdGuardRules {
  /** No midgame ad until this long into a session. */
  sessionMs: number;
  /** At least this long between two midgame ads. */
  betweenMs: number;
}

export function midgameAllowed(g: AdGuard, nowMs: number, rules: AdGuardRules): boolean {
  if (nowMs - g.sessionStartMs < rules.sessionMs) return false;
  return g.lastMidgameMs === null || nowMs - g.lastMidgameMs >= rules.betweenMs;
}
