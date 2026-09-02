import type { AlgorithmMeta } from '@/engine/registry';
import type { BaseEvent } from '@/engine/trace';
import { ComplexityBadge } from './ComplexityBadge';

interface Props {
  algorithm: AlgorithmMeta;
  event: (BaseEvent & { type: string }) | null;
  message: string | null;
  cursor: number;
  total: number;
}

export function ExplanationPanel({ algorithm, event, message, cursor, total }: Props) {
  const text = message ?? (cursor === 0 ? 'Press play or step forward to begin.' : null);
  return (
    <div className="flex flex-col gap-3 p-3">
      <div>
        <div className="text-ink-muted text-xs">
          Step {cursor} of {total}
          {event && (
            <span className="ml-2 font-mono" data-event-type={event.type}>
              {event.type}
            </span>
          )}
        </div>
        <p className="mt-1 min-h-10 text-sm" aria-live="polite">
          {text}
        </p>
      </div>
      <ComplexityBadge complexity={algorithm.complexity} />
      <div className="flex flex-wrap gap-1">
        {algorithm.tags.map((tag) => (
          <span
            key={tag}
            className="bg-surface-alt border-border rounded-full border px-2 py-0.5 text-[11px]"
          >
            {tag}
          </span>
        ))}
      </div>
    </div>
  );
}
