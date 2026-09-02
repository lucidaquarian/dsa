import { useElementSize } from '@/hooks/useElementSize';
import { usePlaybackController, usePlaybackState } from '@/hooks/usePlayback';
import { renderStructure } from '@/renderers';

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
      {trace &&
        snapshot &&
        width > 0 &&
        height > 0 &&
        renderStructure(trace, snapshot, event, width - PADDING * 2, height - PADDING * 2)}
    </div>
  );
}
