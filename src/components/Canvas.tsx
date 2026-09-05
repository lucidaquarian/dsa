import { AuxiliaryPanel } from '@/components/AuxiliaryPanel';
import { describeSnapshot } from '@/engine/describe';
import { useElementSize } from '@/hooks/useElementSize';
import { usePlaybackController, usePlaybackState } from '@/hooks/usePlayback';
import { renderStructure } from '@/renderers';

const PADDING = 16;
const AUX_HEIGHT = 72;

/** Measures its container and hands the current snapshot to the structure's renderer. */
export function Canvas() {
  const controller = usePlaybackController();
  usePlaybackState();
  const { ref, width, height } = useElementSize<HTMLDivElement>();
  const trace = controller.getTrace();
  const snapshot = controller.currentSnapshot();
  const event = controller.currentEvent();
  const hasAux = snapshot !== null && Object.keys(snapshot.auxiliary).length > 0;
  const innerHeight = height - PADDING * 2 - (hasAux ? AUX_HEIGHT : 0);
  return (
    <div
      ref={ref}
      className="flex h-full w-full flex-col"
      style={{ padding: PADDING }}
      data-testid="canvas"
    >
      {trace && snapshot && (
        // role="img" prunes the subtree, so the label has to carry everything the renderer
        // draws: values, marks, and the numbers written next to nodes. It scrolls rather than
        // clips: a structure taller than the box used to paint straight over the panel below it,
        // which a tall grid on a narrow screen reaches easily. Focusable because a scrollable
        // region has to be reachable from the keyboard, and this one carries the description.
        <div
          className="scroll-thin"
          style={{ height: Math.max(0, innerHeight), overflow: 'auto' }}
          role="img"
          aria-label={describeSnapshot(trace.structure, snapshot)}
          tabIndex={0}
        >
          {width > 0 &&
            innerHeight > 0 &&
            renderStructure(trace, snapshot, event, width - PADDING * 2, innerHeight)}
        </div>
      )}
      {hasAux && (
        <div
          className="border-border scroll-thin mt-2 border-t pt-2"
          style={{ height: AUX_HEIGHT - 8, overflow: 'auto' }}
        >
          <AuxiliaryPanel auxiliary={snapshot.auxiliary} />
        </div>
      )}
    </div>
  );
}
