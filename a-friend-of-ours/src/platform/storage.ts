// Key-value storage for saves and settings. On CrazyGames it is the SDK data module (same API as localStorage,
// synced to the player's account); elsewhere localStorage, or memory when even that is blocked.
// The data module throws when it is turned off for the game (dataModuleDisabled) or full (dataLimitExcedeed,
// 1 MB): a read then falls back to localStorage, and a failed write is reported to the caller, so a save problem
// never stops the game from booting.

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

const memory = new Map<string, string>();
const memoryKV: KV = {
  getItem: (k) => memory.get(k) ?? null,
  setItem: (k, v) => void memory.set(k, v),
  removeItem: (k) => void memory.delete(k),
};

function local(): KV {
  try {
    const ls = window.localStorage;
    ls.getItem('afoo.probe');
    return ls;
  } catch {
    return memoryKV;
  }
}

let warned = false;
function warnOnce(e: unknown): void {
  if (warned) return;
  warned = true;
  console.warn('[storage] data module unavailable, using local storage', e);
}

export function safeKV(platform: KV | undefined): KV {
  if (!platform) return local();
  return {
    getItem(k) {
      try {
        return platform.getItem(k);
      } catch (e) {
        warnOnce(e);
        return local().getItem(k);
      }
    },
    // Writes go to the data module (CrazyGames: "fully rely on the Data Module save"). Only a module turned off
    // for the game falls back to localStorage; anything else (the 1 MB limit) reaches save(), which reports it.
    setItem(k, v) {
      try {
        platform.setItem(k, v);
      } catch (e) {
        if ((e as { code?: unknown } | null)?.code !== 'dataModuleDisabled') throw e;
        warnOnce(e);
        local().setItem(k, v);
      }
    },
    removeItem(k) {
      try {
        platform.removeItem(k);
      } catch (e) {
        warnOnce(e);
        local().removeItem(k);
      }
    },
  };
}
