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
    <div className="flex flex-col gap-3 p-4">
      <div>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-ink-muted tabular-nums">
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
        <p className="mt-1.5 min-h-10 text-[13.5px] leading-relaxed" aria-live="polite">
          {text}
        </p>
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
    </div>
  );
}
