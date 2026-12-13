import { Link } from 'react-router';
import { catalogue as registry } from '@/algorithms/catalogue';
import { countWatched } from '@/engine/progress';
import {
  CATEGORY_GLYPH,
  CATEGORY_LABELS,
  CATEGORY_SUMMARIES,
  type Category,
} from '@/engine/registry';
import { FEATURED, rankTopics, type RankedTopic, type TopicState } from '@/engine/topics';
import { useProgress } from '@/hooks/useProgress';

const EYEBROW: Readonly<Record<TopicState, string>> = {
  continue: 'Carry on',
  complete: 'Finished',
  start: 'Start here',
};

/**
 * A sketch of a chart, not a chart. The heights are derived from the topic's own three-bar
 * glyph so that a topic looks the same wherever it appears, spread over twelve bars for the
 * featured card because three bars marooned in a 300px box read as a mistake rather than a mark.
 */
function sketch(category: Category, count: number): number[] {
  const base = CATEGORY_GLYPH[category].map((h) => Number.parseInt(h, 10));
  // A tiny deterministic hash, so a topic's sketch never changes between renders or visits.
  let seed = 0;
  for (const ch of category) seed = (seed * 31 + ch.charCodeAt(0)) % 9973;
  return Array.from({ length: count }, (_, i) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    const anchor = base[i % base.length] ?? 60;
    const jitter = ((seed % 100) / 100 - 0.5) * 44;
    return Math.max(18, Math.min(100, Math.round(anchor + jitter)));
  });
}

/**
 * Bars whose heights differ per topic, so the eye has something to travel down — and whose
 * colour says how far through the topic you are.
 *
 * The heights were already a per-topic signature. The colour was a three-tint cycle by index,
 * which carried nothing and spent the accent blue on every third bar: this file's own tokens
 * reserve that blue for the one primary action on a page, so a decorative use of it worked
 * against the rule. Growing the watched share in instead gives the sketch the job the name
 * promises, and leaves the blue alone.
 */
function Glyph({
  category,
  size,
  done,
  total,
}: {
  category: Category;
  size: 'sm' | 'lg';
  done: number;
  total: number;
}) {
  const large = size === 'lg';
  const heights = sketch(category, large ? 12 : 3);
  // Round rather than floor, so one watched page out of sixty still shows as a bar: the count
  // beside it already says "1 of 60", and a sketch that stayed entirely grey would contradict it.
  const grown = total > 0 ? Math.round((done / total) * heights.length) : 0;
  return (
    <span
      className={
        'bg-surface-alt flex shrink-0 items-end justify-center rounded-[10px] ' +
        (large ? 'h-16 w-full gap-[5px] px-4 py-2.5' : 'h-[34px] w-[34px] gap-[3px] p-2')
      }
      aria-hidden="true"
      data-testid="topic-sketch"
      data-topic={category}
      data-grown={grown}
    >
      {heights.map((h, i) => (
        <span
          key={i}
          className={'rounded-sm ' + (large ? 'flex-1' : 'w-[5px]')}
          style={{
            height: `${String(h)}%`,
            background: i < grown ? 'var(--color-sprout)' : 'var(--color-state-muted)',
          }}
        />
      ))}
    </span>
  );
}

function FeaturedCard({ topic }: { topic: RankedTopic<Category> }) {
  const { category, ids, done, state } = topic;
  return (
    <Link
      to={`/${category}`}
      className="card hover:border-border-strong flex flex-col gap-3 p-5 transition"
    >
      <span className="flex items-center justify-between gap-2">
        <span className="text-sprout-ink text-[11px] font-bold tracking-[0.1em] uppercase">
          {EYEBROW[state]}
        </span>
        <span className="bg-surface-alt text-ink-muted shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums">
          {ids.length} algorithms
        </span>
      </span>
      <Glyph category={category} size="lg" done={done} total={ids.length} />
      <span className="flex flex-col gap-1">
        <h3 className="text-[17px] font-bold tracking-[-0.01em]">{CATEGORY_LABELS[category]}</h3>
        <span className="text-ink-muted text-[13px] leading-snug">
          {CATEGORY_SUMMARIES[category]}
        </span>
      </span>
      <span className="border-border text-ink-muted mt-auto flex items-center justify-between border-t pt-2.5 text-[12px]">
        <span className="tabular-nums">{done} done</span>
        <span className="text-accent-ink font-semibold">
          {state === 'start' ? 'Open' : 'Continue'} →
        </span>
      </span>
    </Link>
  );
}

/**
 * The catalogue as a grid: three topics led with, the rest as a compact run underneath, and one
 * line saying how much of the whole thing has been watched.
 */
export function TopicGrid() {
  const progress = useProgress();
  const groups = registry.byCategory();
  const ranked = rankTopics(
    groups.map((g) => ({ category: g.category, ids: g.algorithms.map((a) => a.id) })),
    progress,
  );
  const featured = ranked.slice(0, FEATURED);
  const rest = ranked.slice(FEATURED);
  const total = registry.all.length;
  const watched = countWatched(
    progress,
    registry.all.map((a) => a.id),
  );

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <div className="flex items-baseline gap-3">
          <h2 className="text-[20px] font-bold tracking-[-0.02em]">Topics</h2>
          <span className="text-ink-muted text-[13px] tabular-nums">
            {groups.length} topics · {total} algorithms
          </span>
        </div>
        {/* Held back until something has been watched. "0 / 299" on a first visit is a progress
            bar whose only message is that you have not started. */}
        {watched > 0 && (
          <div className="text-ink-muted flex items-center gap-2.5 text-[13px]">
            <span>Your progress</span>
            <span
              className="bg-surface-alt h-1.5 w-28 overflow-hidden rounded-full"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={watched}
              aria-label="Algorithms watched"
            >
              <span
                className="bg-sprout block h-full rounded-full"
                style={{ width: `${String((watched / total) * 100)}%` }}
              />
            </span>
            <span className="text-ink font-semibold tabular-nums">
              {watched} / {total}
            </span>
          </div>
        )}
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {featured.map((topic) => (
          <FeaturedCard key={topic.category} topic={topic} />
        ))}
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {rest.map(({ category, ids, done }) => (
          <Link
            key={category}
            to={`/${category}`}
            className="card hover:border-border-strong flex items-center gap-3 p-3 transition"
          >
            <Glyph category={category} size="sm" done={done} total={ids.length} />
            <span className="flex min-w-0 flex-1 flex-col">
              <h3 className="truncate text-[14px] font-semibold">{CATEGORY_LABELS[category]}</h3>
              <span className="text-ink-muted text-[12px] tabular-nums">
                {done > 0
                  ? `${String(done)} of ${String(ids.length)} watched`
                  : `${String(ids.length)} algorithms`}
              </span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
