// One ad request, as a pure state machine (no SDK, no signals, no real timers), so the reward rule can be tested:
// a rewarded ad pays only when the video started and then finished. adError, a missing adStarted, or the safety
// timer giving up all resolve false, and nothing after the first answer can change it.
export type AdKind = 'midgame' | 'rewarded';

export interface AdCallbacks {
  adStarted: () => void;
  adFinished: () => void;
  adError: (e?: { code?: string }) => void;
}

export interface AdHooks {
  /** Requested, not yet playing (input blocked, sim paused). */
  pending: (on: boolean) => void;
  /** The video plays (muted, paused). */
  playing: (on: boolean) => void;
  /** adsDisabled or adblock: hide video buttons for the session. */
  unavailable: () => void;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (id: unknown) => void;
  log?: (msg: string, e: unknown) => void;
}

export function runAdRequest(
  request: (kind: AdKind, cb: AdCallbacks) => void,
  kind: AdKind,
  h: AdHooks,
  safety: { requestMs: number; playMs: number },
): Promise<boolean> {
  return new Promise((resolve) => {
    let started = false;
    let settled = false;
    let timer: unknown;
    const end = (ok: boolean) => {
      h.clearTimer(timer);
      h.pending(false);
      h.playing(false);
      if (!settled) {
        settled = true;
        resolve(ok);
      }
    };
    h.pending(true);
    timer = h.setTimer(() => end(false), safety.requestMs);
    try {
      request(kind, {
        adStarted: () => {
          if (settled) return;
          started = true;
          h.pending(false);
          h.playing(true);
          h.clearTimer(timer);
          timer = h.setTimer(() => end(false), safety.playMs);
        },
        // A reward is granted only here: never on adError, never after the safety timer gave up.
        adFinished: () => end(started || kind === 'midgame'),
        adError: (e) => {
          if (e?.code === 'adsDisabled' || e?.code === 'adblock') h.unavailable();
          end(false);
        },
      });
    } catch (e) {
      h.log?.('[platform] ad request failed', e);
      end(false);
    }
  });
}
