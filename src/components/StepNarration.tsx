import { useState } from 'react';
import type { BaseEvent } from '@/engine/trace';

interface Props {
  event: (BaseEvent & { type: string }) | null;
  message: string | null;
  cursor: number;
  total: number;
  /** While playing, steps are not announced: at speed the region would talk over itself. */
  playing: boolean;
}

/**
 * The sentence for the current step, in a band under the drawing it describes.
 *
 * It used to be a card in the side rail, below the code — so the words explaining what just
 * happened sat a column away from the thing that happened, and a reader following the animation
 * had to look away from it to read them. Here the eye travels down a few pixels instead of
 * across the page, which is the one layout change on this page that changes what the product
 * is like to use rather than how it looks.
 *
 * The accent edge is the only place that stroke is used, so the band reads as the page's one
 * live commentary rather than as another panel.
 */
export function StepNarration({ event, message, cursor, total, playing }: Props) {
  const text = message ?? (cursor === 0 ? 'Press play or step forward to begin.' : null);
  const live = text === null ? '' : `Step ${String(cursor)} of ${String(total)}. ${text}`;
  const [announced, setAnnounced] = useState(live);
  // Render-time update so the announcement catches up the moment playback stops.
  if (!playing && live !== announced) setAnnounced(live);
  return (
    <div
      className="card flex shrink-0 items-start gap-3 border-l-[3px] px-4 py-3"
      style={{ borderLeftColor: 'var(--color-accent)' }}
      data-testid="step-band"
    >
      <span
        className="bg-accent-soft text-accent-ink shrink-0 rounded-md px-2 py-1 font-mono text-[11px] tabular-nums"
        data-testid="step-counter"
      >
        Step {cursor} of {total}
      </span>
      <p className="min-h-10 flex-1 text-[15px] leading-normal text-pretty sm:min-h-5">{text}</p>
      {/* The line number is the join between this sentence and the listing in the panel, so it
          is repeated here rather than left only on the code panel's own header. */}
      {event?.line !== undefined && (
        <span
          className="text-ink-muted hidden shrink-0 font-mono text-[11px] sm:block"
          data-event-type={event.type}
          data-testid="step-line"
        >
          line {event.line}
        </span>
      )}
      <span role="status" aria-live="polite" className="sr-only" data-testid="step-announcement">
        {announced}
      </span>
    </div>
  );
}
