import { useElementSize } from '@/hooks/useElementSize';
import { usePlaybackController, usePlaybackState } from '@/hooks/usePlayback';
import { RENDERERS } from '@/renderers';

const PADDING = 16;

/** Measures its container and hands the current snapshot to the structure's renderer. */
export function Canvas() {
  const controller = usePlaybackController();
  usePlaybackState();
  const { ref, width, height } = useElementSize<HTMLDivElement>();
  const trace = controller.getTrace();
  const snapshot = controller.currentSnapshot();
  const event = controller.currentEvent();
  return (
    <div ref={ref} className="h-full w-full" style={{ padding: PADDING }} data-testid="canvas">
      {trace && snapshot && width > 0 && height > 0 && (
        <RENDERERS.array
          snapshot={snapshot}
          event={event}
          width={width - PADDING * 2}
          height={height - PADDING * 2}
        />
      )}
    </div>
  );
}
