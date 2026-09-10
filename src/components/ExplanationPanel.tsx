import { useState } from 'react';
import type { AlgorithmMeta } from '@/engine/registry';
import type { BaseEvent } from '@/engine/trace';
import { ComplexityBadge } from './ComplexityBadge';

interface Props {
  algorithm: AlgorithmMeta;
  event: (BaseEvent & { type: string }) | null;
  message: string | null;
  cursor: number;
  total: number;
  /** While playing, steps are not announced: at speed the region would talk over itself. */
  playing: boolean;
}

/**
 * The narration, and the facts that do not change.
 *
 * This card is the product's pitch — every move explained in plain words — so it is the one the
 * rail leads with, and its sentence is set two points larger than anything around it. The step
 * number and the line it ran are the caption; the complexity grid and the tags sit under a rule
 * because they belong to the algorithm rather than to the step.
 */
export function ExplanationPanel({ algorithm, event, message, cursor, total, playing }: Props) {
  const text = message ?? (cursor === 0 ? 'Press play or step forward to begin.' : null);
  const live = text === null ? '' : `Step ${String(cursor)} of ${String(total)}. ${text}`;
  const [announced, setAnnounced] = useState(live);
  // Render-time update so the announcement catches up the moment playback stops.
  if (!playing && live !== announced) setAnnounced(live);
  return (
    <div className="flex flex-col gap-3 p-4">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="panel-title tabular-nums" data-testid="step-counter">
            Step {cursor} of {total}
          </span>
          {/* The line number is the join between this sentence and the listing above it, so it
              is repeated here rather than left only on the code panel's own header. */}
          {event?.line !== undefined && (
            <span
              className="text-ink-muted font-mono text-[11px]"
              data-event-type={event.type}
              data-testid="step-line"
            >
              line {event.line}
            </span>
          )}
        </div>
        <p className="mt-2 min-h-12 text-[15px] leading-normal text-pretty">{text}</p>
        <span role="status" aria-live="polite" className="sr-only" data-testid="step-announcement">
          {announced}
        </span>
      </div>
      <ComplexityBadge complexity={algorithm.complexity} />
      <div className="flex flex-wrap gap-1.5">
        {algorithm.tags.map((tag) => (
          <span
            key={tag}
            className="bg-surface-alt text-ink-muted rounded-full px-2.5 py-0.5 text-[11px]"
          >
            {tag}
          </span>
        ))}
      </div>
    </div>
  );
}
