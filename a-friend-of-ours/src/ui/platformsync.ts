// Tells CrazyGames where the player is in the story: the completion percentage (a forward-moving 0–100) and the
// game context attached to player feedback. Sent only when a value changes, never every frame.
import { effect } from '@preact/signals';
import { data, hasGame, S, version } from '../store';
import { reportProgress, setGameContext } from '../platform';
import { storyProgress } from '../sim/chapters';

let lastProgress = -1;
let lastContext = '';

export function watchStoryForPlatform(): void {
  effect(() => {
    void version.value;
    if (!hasGame()) return;
    const s = S();
    const pct = storyProgress(s, data);
    if (pct !== lastProgress) {
      lastProgress = pct;
      reportProgress(pct);
    }
    const ctx = {
      chapter: s.chapter.id,
      beat: s.chapter.beat,
      day: s.clock.day,
      rank: s.player.rankIndex,
      origin: s.player.originId,
      family: s.player.factionId ?? 'none',
    };
    const key = JSON.stringify(ctx);
    if (key !== lastContext) {
      lastContext = key;
      setGameContext(ctx);
    }
  });
}
