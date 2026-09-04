import { useState } from 'react';
import { Link } from 'react-router';
import { registry } from '@/algorithms';
import { CURRICULUM, nextInCurriculum, stageOf } from '@/engine/curriculum';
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

/** Where this algorithm sits in the curriculum, and what to read next. */
function CurriculumRow({ algorithmId }: { algorithmId: string }) {
  const stage = stageOf(algorithmId);
  if (!stage) return null;
  const number = CURRICULUM.indexOf(stage) + 1;
  const nextId = nextInCurriculum(algorithmId);
  const next = nextId === undefined ? undefined : registry.byId(nextId);
  return (
    <div className="border-border text-ink-muted flex flex-wrap items-baseline gap-x-2 border-t pt-2.5 text-[11px]">
      <Link
        to={`/curriculum#${stage.id}`}
        className="hover:text-ink underline-offset-2 hover:underline"
      >
        Stage {number}: {stage.title}
      </Link>
      {next && (
        <Link
          to={`/${next.category}/${next.id}`}
          className="hover:text-ink ml-auto underline-offset-2 hover:underline"
        >
          Next: {next.name} →
        </Link>
      )}
    </div>
  );
}

export function ExplanationPanel({ algorithm, event, message, cursor, total, playing }: Props) {
  const text = message ?? (cursor === 0 ? 'Press play or step forward to begin.' : null);
  const live = text === null ? '' : `Step ${cursor} of ${total}. ${text}`;
  const [announced, setAnnounced] = useState(live);
  // Render-time update so the announcement catches up the moment playback stops.
  if (!playing && live !== announced) setAnnounced(live);
  return (
    <div className="flex flex-col gap-3 p-4">
      <div>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-ink-muted tabular-nums" data-testid="step-counter">
            Step {cursor} of {total}
          </span>
          {event && (
            <span
              className="bg-surface-alt text-ink-muted rounded-full px-2 py-0.5 font-mono text-[10px]"
              data-event-type={event.type}
            >
              {event.type}
            </span>
          )}
        </div>
        <p className="mt-1.5 min-h-10 text-[13.5px] leading-relaxed">{text}</p>
        <span role="status" aria-live="polite" className="sr-only" data-testid="step-announcement">
          {announced}
        </span>
      </div>
      <ComplexityBadge complexity={algorithm.complexity} />
      <div className="flex flex-wrap gap-1">
        {algorithm.tags.map((tag) => (
          <span
            key={tag}
            className="border-border text-ink-muted rounded-full border px-2 py-0.5 text-[11px]"
          >
            {tag}
          </span>
        ))}
      </div>
      <CurriculumRow algorithmId={algorithm.id} />
    </div>
  );
}
