import { useMemo } from 'react';
import { Link } from 'react-router';
import { bubbleSort } from '@/algorithms/sorting/bubbleSort';
import { sourceLines } from '@/engine/registry';
import type { TraceEvent } from '@/engine/trace';

/**
 * A fixed input and a fixed step, so the home page is the same picture on every visit. Ten
 * values because the panel is narrow; the seeded generator makes sixteen, which is the right
 * number for the algorithm page and too many for a card this size. The step was found by
 * walking the real trace for a swap where two bars have already settled and the pair being
 * compared is tall enough to read — an earlier candidate was honest and useless, because the
 * two bars it highlighted were the shortest on the chart and the blue all but vanished.
 */
export const PREVIEW_VALUES = [42, 17, 93, 8, 61, 35, 74, 26, 50, 12];
export const PREVIEW_STEP = 65;

interface Still {
  values: number[];
  sorted: Set<number>;
  comparing: Set<number>;
  line: number | null;
  source: string | null;
  message: string | null;
  step: number;
  total: number;
}

/**
 * The panel beside the hero is a real trace, not a drawing of one. It runs the catalogue's own
 * bubble sort at a fixed seed and reads one snapshot out of it, so the bars, the highlighted
 * code line and the sentence under them are the same three things the algorithm page shows, and
 * they cannot drift away from what the product actually does. Nothing animates: it is a still.
 */
function still(): Still | null {
  const trace = bubbleSort.run({ values: PREVIEW_VALUES });
  const step = Math.min(PREVIEW_STEP, trace.events.length - 1);
  const snapshot = trace.snapshots[step];
  const event = trace.events[step];
  if (!snapshot || !event) return null;

  const comparing = new Set<number>();
  const e: TraceEvent<'array'> = event;
  if (e.type === 'compare' || e.type === 'swap') for (const i of e.indices) comparing.add(i);

  const line = event.line ?? null;
  const source = line === null ? null : (sourceLines(bubbleSort.source.ts)[line - 1] ?? null);
  // Walk back for the message the same way the explanation panel does: not every event carries
  // one, and the last one written is the one still on screen.
  let message: string | null = null;
  for (let i = step; i >= 0 && message === null; i--) message = trace.events[i]?.message ?? null;

  return {
    values: snapshot.elements.map((el) => el.value),
    sorted: new Set(snapshot.sorted),
    comparing,
    line,
    source: source === null ? null : source.trim(),
    message,
    step: step + 1,
    total: trace.events.length,
  };
}

export function HomePreview() {
  const data = useMemo(() => still(), []);
  if (!data) return null;
  const high = Math.max(1, ...data.values);

  return (
    <Link
      to="/sorting/bubble-sort"
      aria-label="Open bubble sort"
      className="plate hover:border-border-strong flex flex-col gap-3.5 p-4 transition sm:p-5"
    >
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-semibold">Bubble sort</span>
        <span className="text-ink-muted font-mono text-[11px] tabular-nums">
          step {data.step} / {data.total}
        </span>
      </div>

      <div className="flex h-[110px] items-end gap-1.5" aria-hidden="true">
        {data.values.map((value, i) => (
          <div
            key={i}
            className="flex-1 rounded-t-[4px] rounded-b-[2px]"
            style={{
              height: `${String(Math.max(6, (value / high) * 100))}%`,
              // The same hairline the canvas draws, for the same reason: without it a row of
              // muted bars is one region rather than a row of values.
              boxShadow: 'inset 0 0 0 1.5px color-mix(in srgb, var(--color-ink) 55%, transparent)',
              background: data.sorted.has(i)
                ? 'var(--color-sprout)'
                : data.comparing.has(i)
                  ? // The comparing state, not the accent. This drew the one interactive colour
                    // on a bar, which is the blue double-booking the review named: the primary
                    // button and a compared value were the same hue four inches apart.
                    'var(--color-state-compare)'
                  : 'var(--color-state-muted)',
            }}
          />
        ))}
      </div>

      {data.source !== null && (
        <div className="border-border bg-surface-alt/60 text-ink truncate rounded-[3px] border px-3 py-2 font-mono text-[13px]">
          {data.line !== null && <span className="text-ink-muted">{data.line} </span>}
          {data.source}
        </div>
      )}
      {data.message !== null && (
        <p className="text-ink-muted text-[13px] leading-relaxed">{data.message}</p>
      )}
    </Link>
  );
}
