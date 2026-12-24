import { useMemo } from 'react';
import { ribbonOf } from '@/engine/ribbon';
import { useSessionStore } from '@/store/sessionStore';
import { stateColor } from '@/theme/tokens';

/**
 * The whole run, drawn as the scrubber's track.
 *
 * Bubble sort shows a dense band of swaps on the left that thins as it goes, with settled values
 * piling up from the right. Merge sort shows its passes. Binary search shows nine fat blocks,
 * because a nine-step run should look like a nine-step run. None of that was available anywhere
 * in the product before: a counter reading 123 of 275 says nothing about what the other 152
 * steps are going to be.
 *
 * Two decisions hold this together.
 *
 * It is drawn *behind* the range input rather than in place of it. The obvious version replaces
 * the slider with a strip you drag, and that version silently drops keyboard scrubbing, the
 * slider role every screen reader relies on, and the 44px coarse-pointer target that was put
 * there deliberately. Those are the hardest-won part of this page. The input keeps all of it and
 * loses only its painted track, which this draws instead; the thumb stays, and the thumb is the
 * one mark on the strip that is not a tick, which is what makes the playhead findable.
 *
 * And it is quiet, but not so quiet that it stops saying anything. The marks are the trace's own
 * colours at 55% against the recessed surface. At full strength a strip this wide wins the page,
 * and the thing it exists to serve is the 30px sentence above it; at a third strength the settled
 * greens disappeared altogether and it became a texture rather than a shape. Twelve pixels of
 * track cannot beat a 30px sentence, which is what leaves room for it to be legible.
 */
export function RunRibbon() {
  const trace = useSessionStore((s) => s.trace);
  const marks = useMemo(() => ribbonOf(trace), [trace]);
  if (marks.length === 0) return null;
  return (
    <span
      // Decorative: the input behind it carries the value, the role and the keyboard. Pointer
      // events pass straight through, so dragging anywhere on the strip still drags the slider.
      aria-hidden="true"
      data-testid="run-ribbon"
      className="pointer-events-none absolute inset-x-0 top-1/2 flex h-[12px] -translate-y-1/2 gap-px overflow-hidden rounded-[3px] pointer-coarse:h-[16px]"
    >
      {marks.map((token, i) => (
        <span
          // The index is the identity here: a mark is a position in the run, and the strip is
          // rebuilt whole whenever the trace changes.
          key={i}
          className="flex-1"
          style={{
            background:
              token === null
                ? 'var(--color-surface-alt)'
                : `color-mix(in srgb, ${stateColor(token)} 55%, var(--color-surface-alt))`,
          }}
        />
      ))}
    </span>
  );
}
