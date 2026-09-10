import { Link } from 'react-router';
import { registry } from '@/algorithms';
import { HomePreview } from '@/components/HomePreview';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { CATEGORY_GLYPH, CATEGORY_LABELS, CATEGORY_SUMMARIES } from '@/engine/registry';

export function HomePage() {
  useDocumentTitle('AlgoGarden');
  const groups = registry.byCategory();
  const first = registry.all[0];
  // Counted, never written down. The figure appears in three places, and a typed one goes stale
  // the first time a category grows.
  const total = registry.all.length;

  return (
    <div className="scroll-thin flex h-full flex-col gap-10 overflow-y-auto p-6 lg:p-10">
      <div className="grid items-center gap-8 xl:grid-cols-[minmax(0,1fr)_440px] xl:gap-10">
        <div className="flex max-w-2xl flex-col gap-4">
          <p className="text-sprout-ink flex items-center gap-2 text-[12px] font-bold tracking-[0.08em]">
            <span className="bg-sprout h-2 w-2 rounded-full" aria-hidden="true" />
            {total} ALGORITHMS · {groups.length} TOPICS
          </p>
          <h1 className="text-[32px] leading-[1.06] font-extrabold tracking-[-0.03em] text-balance lg:text-[44px]">
            Watch algorithms think, one step at a time.
          </h1>
          <p className="text-ink-muted max-w-[520px] text-[15px] leading-relaxed text-pretty lg:text-[17px]">
            Every move shows the code line that caused it and a plain explanation of why. Play,
            pause, scrub, and change the input to see what changes.
          </p>
          {/* The button on its own row and the three links on the next. Inline, as the mock has
              them, the fourth link orphans onto a second line at 1440px once the preview takes
              its 440 — and an orphan reads like a mistake rather than a tier. */}
          <div className="mt-1 flex flex-wrap items-center gap-3">
            {first && (
              <Link
                to={`/${first.category}/${first.id}`}
                className="btn btn-primary px-5 py-3 text-[15px]"
              >
                Start with {first.name}
              </Link>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[15px] font-semibold">
            {(
              [
                ['/curriculum', 'Follow the curriculum →'],
                ['/race', 'Race the sorters'],
                ['/graph-editor', 'Draw a graph'],
              ] as const
            ).map(([to, label]) => (
              <Link key={to} to={to} className="underline-offset-4 hover:underline">
                {label}
              </Link>
            ))}
          </div>
        </div>
        {/* Shown, not described: a real trace of the first algorithm, sitting beside the sentence
            that promises it. Hidden below xl, where stacking it would push the catalogue off
            the fold on the page whose job is to show the catalogue. */}
        <div className="hidden xl:block">
          <HomePreview />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {groups.map(({ category, algorithms }) => {
          const [b1, b2, b3] = CATEGORY_GLYPH[category];
          return (
            <Link
              key={category}
              to={`/${category}`}
              className="card hover:border-border-strong flex items-start gap-3.5 p-4 transition"
            >
              {/* Carries no data. Seventeen identical rectangles gave the eye nothing to travel
                  down; a shape that differs per card does. */}
              <span
                className="bg-surface-alt flex h-10 w-10 shrink-0 items-end justify-center gap-[3px] rounded-[10px] p-2"
                aria-hidden="true"
              >
                <span
                  className="w-[5px] rounded-sm"
                  style={{ height: b1, background: 'var(--color-sprout)' }}
                />
                <span
                  className="w-[5px] rounded-sm"
                  style={{ height: b2, background: 'var(--color-accent)' }}
                />
                <span
                  className="w-[5px] rounded-sm"
                  style={{ height: b3, background: 'var(--color-state-muted)' }}
                />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex items-center justify-between gap-2">
                  <h2 className="text-[15px] font-bold tracking-[-0.01em]">
                    {CATEGORY_LABELS[category]}
                  </h2>
                  <span className="bg-surface-alt text-ink-muted shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums">
                    {algorithms.length}
                  </span>
                </span>
                <span className="text-ink-muted text-[13px] leading-snug">
                  {CATEGORY_SUMMARIES[category]}
                </span>
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
