import { useMemo } from 'react';
import { bubbleSort } from '@/algorithms/sorting/bubbleSort';
import type { TraceEvent } from '@/engine/trace';

/**
 * The picture behind the sign-in screen: the app itself, mid-run, with the lights down.
 *
 * It is a real trace, not a drawing of one — the catalogue's own bubble sort at a fixed input,
 * read at a fixed step, exactly the way `HomePreview` does it beside the hero. That matters for
 * one reason beyond tidiness: a hand-authored still of a sorting algorithm is very easy to get
 * wrong, and a wrong one is worse than none, because the first thing a visitor sees would be a
 * picture of something the algorithm cannot do. Running it means the settled tail, the pair in
 * flight and the colour each is drawn in are decided by the algorithm rather than by taste.
 *
 * Twenty-eight values to fill a screen's width, against `HomePreview`'s ten for a narrow card.
 * The step was chosen by walking the trace for a frame with three things in it at once: a tail
 * of settled values long enough to read as a tail, a swap far enough to its left to be clear of
 * it, and a pair tall enough that the amber is visible at all. Step 658 has ten settled and the
 * pair at 14 and 15, which keeps both in the right-hand half of the picture — the half the card
 * does not cover on a wide screen.
 */
export const BACKDROP_VALUES = [
  62, 18, 94, 41, 7, 77, 33, 55, 12, 88, 26, 70, 49, 3, 81, 37, 59, 23, 96, 44, 15, 68, 30, 85, 52,
  9, 73, 40,
];
export const BACKDROP_STEP = 658;

interface Still {
  values: number[];
  sorted: Set<number>;
  /** The pair the step is acting on, and the state token it is drawn in. */
  active: Set<number>;
  activeToken: string;
  step: number;
  total: number;
}

export function backdropStill(): Still | null {
  const trace = bubbleSort.run({ values: BACKDROP_VALUES });
  const step = Math.min(BACKDROP_STEP, trace.events.length - 1);
  const snapshot = trace.snapshots[step];
  const event = trace.events[step];
  if (!snapshot || !event) return null;

  // Taken from the event rather than assumed: a swap is amber and a comparison is blue on every
  // algorithm page in the catalogue, so reading the type here is what keeps this frame speaking
  // the same colour language as the page it is a picture of.
  const active = new Set<number>();
  const e: TraceEvent<'array'> = event;
  if (e.type === 'compare' || e.type === 'swap') for (const i of e.indices) active.add(i);
  const activeToken = e.type === 'swap' ? 'var(--color-state-swap)' : 'var(--color-state-compare)';

  return {
    values: snapshot.elements.map((el) => el.value),
    sorted: new Set(snapshot.sorted),
    active,
    activeToken,
    step: step + 1,
    total: trace.events.length,
  };
}

/**
 * Decoration, start to finish: the whole subtree is `aria-hidden`, so a screen reader is handed
 * the card and nothing else. That is also why there is so little prose in here. Behind a scrim
 * strong enough to keep the card legible, any sentence becomes a smudge — readable enough to
 * invite the eye, not readable enough to reward it — so the only words left are a panel title
 * and a step counter, both of which read as texture at a glance. The code line went the same
 * way, and for a sharper reason: its text disappeared under the scrim while its bordered box
 * did not, so what the page actually drew was an empty rectangle, which reads as something
 * still loading rather than as something running.
 */
export function SignInBackdrop() {
  const data = useMemo(() => backdropStill(), []);
  if (!data) return null;
  const high = Math.max(1, ...data.values);

  return (
    <div
      aria-hidden="true"
      data-testid="sign-in-backdrop"
      className="pointer-events-none absolute inset-0 flex select-none flex-col overflow-hidden"
    >
      {/* The app's own header, rail and canvas card, at the sizes the shell really uses. */}
      <div className="border-border bg-surface-raised flex shrink-0 items-center gap-2 border-b px-3 py-2.5 lg:px-4">
        <span className="bg-sprout-soft flex h-7 w-7 items-center justify-center rounded-[4px]">
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="var(--color-sprout-ink)"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 21v-8" />
            <path d="M12 13c-4 0-6-3-6-7 4 0 6 3 6 7z" />
            <path d="M12 13c4 0 6-3 6-7-4 0-6 3-6 7z" />
          </svg>
        </span>
        <span className="text-[15px] font-semibold tracking-tight">AlgoGarden</span>
      </div>

      <div className="flex min-h-0 flex-1">
        <div className="border-border bg-surface-raised hidden w-14 shrink-0 flex-col items-center gap-1.5 border-r py-3 lg:flex">
          {[
            <path key="c" d="M4 5h16v14H4zM9 5v14" />,
            <path key="r" d="M5 19V9M12 19V5M19 19v-7" />,
          ].map((glyph, i) => (
            <span key={i} className="text-ink-muted flex h-9 w-9 items-center justify-center">
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {glyph}
              </svg>
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1 p-3 lg:p-4">
          <div className="plate flex h-full flex-col gap-3 p-4">
            <div className="flex items-center justify-between">
              <span className="panel-title">Bubble sort, {data.values.length} values</span>
              <span className="text-ink-muted font-mono text-[11px] tabular-nums">
                step {data.step} / {data.total}
              </span>
            </div>

            <div className="flex min-h-0 flex-1 items-end gap-[0.4%]">
              {data.values.map((value, i) => (
                <div
                  key={i}
                  className="flex-1 rounded-t-[4px] rounded-b-[2px]"
                  style={{
                    height: `${String(Math.max(5, (value / high) * 100))}%`,
                    background: data.sorted.has(i)
                      ? 'var(--color-sprout)'
                      : data.active.has(i)
                        ? data.activeToken
                        : 'var(--color-state-muted)',
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
