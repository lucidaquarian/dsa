import { useState } from 'react';
import type { BaseEvent } from '@/engine/trace';
import type { QuizState } from '@/hooks/useQuiz';
import { QuizQuestion, QuizStatus } from './QuizPanel';

interface Props {
  event: (BaseEvent & { type: string }) | null;
  message: string | null;
  cursor: number;
  total: number;
  /** While playing, steps are not announced: at speed the region would talk over itself. */
  playing: boolean;
  /** The message from a run that failed. It is about the input, not about this step. */
  error: string | null;
  quiz: QuizState;
}

/**
 * The band under the drawing and the listing, and the one place the page speaks from.
 *
 * The sentence used to live in the right rail, beside the code and under the complexity grid, so
 * the three parts of a step — what moved, which line moved it, and why — sat in three boxes, and
 * the one that explains the other two was the narrowest. Here it spans both panes, because it
 * belongs to both: the drawing shows the move and the listing shows the line, and this says why.
 *
 * Three things can want the band and only one can have it:
 *
 *   - An error outranks everything. While it shows, the drawing belongs to an input that is no
 *     longer in the box, and nothing else on screen admits that.
 *   - A pending question outranks the sentence, because the question is about the step that has
 *     not run and the sentence is about the one that has.
 *   - Otherwise the sentence.
 *
 * The caption is not an occupant. The step number and the line it ran are the step's identity and
 * stay whatever is being said — a screen reader that has just heard "Step 12 of 48" should not
 * lose the count because the input went bad.
 */
export function StepBand({ event, message, cursor, total, playing, error, quiz }: Props) {
  const text = message ?? (cursor === 0 ? 'Press play or step forward to begin.' : null);
  const live = text === null ? '' : `Step ${String(cursor)} of ${String(total)}. ${text}`;
  const [announced, setAnnounced] = useState(live);
  // Render-time update so the announcement catches up the moment playback stops.
  if (!playing && live !== announced) setAnnounced(live);
  const asking = quiz.enabled && quiz.pending !== null;
  return (
    <div className="border-border border-t" data-testid="step-band">
      <QuizStatus quiz={quiz} />
      {error !== null ? (
        <div className="flex items-start gap-2.5 px-4 py-3" data-testid="band-error">
          <svg
            viewBox="0 0 24 24"
            width="15"
            height="15"
            fill="none"
            stroke="var(--color-state-error)"
            strokeWidth="2.3"
            className="mt-[3px] shrink-0"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v4.5" />
            <path d="M12 16h.01" />
          </svg>
          <p className="min-w-0 flex-1 text-[15px] leading-normal">
            <span style={{ color: 'var(--color-state-error)' }}>{error}</span>{' '}
            {/* The canvas keeps the last trace that ran rather than emptying on a typo, which
                would cost you your place. Say so: without this the drawing, the step counter and
                the transport all belong to an input that is no longer the one being edited, and
                nothing on screen admits it. */}
            <span className="text-ink-muted">
              Still showing the last input that ran, not the edited one.
            </span>
          </p>
          <Caption event={event} cursor={cursor} total={total} />
        </div>
      ) : asking ? (
        <>
          {/* The caption keeps its place above the question rather than beside it: the question
              is a block, and a step count tucked into its corner reads as part of the asking. */}
          <div className="flex justify-end px-4 pt-2.5">
            <Caption event={event} cursor={cursor} total={total} />
          </div>
          <QuizQuestion quiz={quiz} />
        </>
      ) : (
        <div className="flex items-start gap-3 px-4 py-3">
          <p className="min-w-0 flex-1 text-[24px] leading-snug tracking-[-0.01em] text-pretty lg:text-[30px]">
            {text}
          </p>
          <Caption event={event} cursor={cursor} total={total} />
        </div>
      )}
      <span role="status" aria-live="polite" className="sr-only" data-testid="step-announcement">
        {announced}
      </span>
    </div>
  );
}

/** Which step this is, and which line ran — the join between the band and the listing. */
function Caption({
  event,
  cursor,
  total,
}: {
  event: Props['event'];
  cursor: number;
  total: number;
}) {
  return (
    <span className="mt-[2px] flex shrink-0 flex-col items-end gap-0.5 text-right">
      <span
        className="text-ink-muted font-mono text-[11px] tabular-nums"
        data-testid="step-counter"
      >
        Step {cursor} of {total}
      </span>
      {event?.line !== undefined && (
        <span
          className="text-ink-muted font-mono text-[11px]"
          data-event-type={event.type}
          data-testid="step-line"
        >
          line {event.line}
        </span>
      )}
    </span>
  );
}
