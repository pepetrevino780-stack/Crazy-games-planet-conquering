// The slot the one Phaser game re-parents its canvas into (office on the Desk, the map on City).
import { useEffect, useRef } from 'preact/hooks';
import { attachStage, detachStage, type StageName } from '../scenes/stage';

export function Stage({ which }: { which: StageName }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    attachStage(el, which);
    return () => detachStage(el);
  }, [which]);
  return <div class="stage-slot" id={`stage-${which}`} ref={ref} />;
}
