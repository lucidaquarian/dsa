import { AuxiliaryPanel } from '@/components/AuxiliaryPanel';
import { describeSnapshot } from '@/engine/describe';
import { useElementSize } from '@/hooks/useElementSize';
import { usePlaybackController, usePlaybackState } from '@/hooks/usePlayback';
import { renderStructure } from '@/renderers';

const PADDING = 16;
/**
 * The auxiliary strip is sized to what it holds rather than to a fixed height. A fixed one is
 * wrong in both directions: pages reporting a handful of named results per row wrap to a third
 * line and lose half of it, which reads as missing output rather than as something to scroll,
 * while a page with a single counter gives away space the structure could have used. The floor
 * covers one row; the cap stops a page with a great many results from taking over the panel.
 */
const AUX_MIN = 44;
/**
 * The cap stops a page with a great deal to report from taking over the panel. It is set so
 * that a page's answer at its *default* input fits — an all-pairs table is five rows for five
 * nodes — and larger inputs scroll rather than every page paying for the largest one.
 */
const AUX_MAX = 176;
/** The gap above the strip, outside its box. */
const AUX_MARGIN = 8;
/** The strip's own top border and padding, inside its box and above the measured content. */
const AUX_INSET = 9;

/** Measures its container and hands the current snapshot to the structure's renderer. */
export function Canvas() {
  const controller = usePlaybackController();
  usePlaybackState();
  const { ref, width, height } = useElementSize<HTMLDivElement>();
  // A second measurement, of the auxiliary content at its natural height. The element being
  // measured is the one inside the scroll box, so it is never itself constrained by the box.
  const { ref: auxRef, height: auxContent } = useElementSize<HTMLDivElement>();
  const trace = controller.getTrace();
  const snapshot = controller.currentSnapshot();
  const event = controller.currentEvent();
  const hasAux = snapshot !== null && Object.keys(snapshot.auxiliary).length > 0;
  const auxHeight = hasAux
    ? Math.min(AUX_MAX, Math.max(AUX_MIN, auxContent + AUX_INSET + AUX_MARGIN))
    : 0;
  const innerHeight = height - PADDING * 2 - auxHeight;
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
      {/*
        Always rendered, collapsed to nothing when there is no auxiliary state. The measured
        element has to exist from the first render: the trace arrives a moment later, and a
        strip that only appears with it would never be observed, so it would keep the height it
        was given for an empty panel.
      */}
      <div
        className={hasAux ? 'border-border scroll-thin mt-2 border-t pt-2' : ''}
        style={{ height: hasAux ? Math.max(0, auxHeight - AUX_MARGIN) : 0, overflow: 'auto' }}
      >
        <div ref={auxRef}>
          {hasAux && snapshot && <AuxiliaryPanel auxiliary={snapshot.auxiliary} />}
        </div>
      </div>
    </div>
  );
}
