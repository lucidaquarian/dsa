import { Link } from 'react-router';
import { registry } from '@/algorithms';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { CATEGORY_LABELS, CATEGORY_SUMMARIES } from '@/engine/registry';

export function HomePage() {
  useDocumentTitle('AlgoGarden');
  const groups = registry.byCategory();
  const first = registry.all[0];
  return (
    <div className="scroll-thin flex h-full flex-col gap-8 overflow-y-auto p-6 lg:p-10">
      <div className="max-w-2xl">
        <h1 className="text-2xl font-semibold tracking-tight">AlgoGarden</h1>
        <p className="text-ink-muted mt-2 text-[15px] leading-relaxed">
          Watch data structures and algorithms run step by step, with the code line and a plain
          explanation for every move. Play, pause, scrub, and change the input to see what changes.
        </p>
        {/* Three tiers rather than four buttons of equal weight. The curriculum is the ordered
            way through the catalogue, so it leads; one named algorithm is the quick look; the
            race and the editor are tools you go to on purpose, not ways in. */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Link to="/curriculum" className="btn btn-primary px-3 py-2 text-[13px]">
            Follow the curriculum
          </Link>
          {first && (
            <Link to={`/${first.category}/${first.id}`} className="btn px-3 py-2 text-[13px]">
              Start with {first.name}
            </Link>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-4 text-[13px]">
          <Link to="/race" className="text-accent-ink hover:underline underline-offset-2">
            Race the sorting algorithms →
          </Link>
          <Link to="/graph-editor" className="text-accent-ink hover:underline underline-offset-2">
            Draw a graph →
          </Link>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {groups.map(({ category, algorithms }) => (
          <Link
            key={category}
            // The category index, not its first algorithm. A card saying "60 algorithms" that
            // opened exactly one of them — whichever registration order happened to put first —
            // was making a promise the destination did not keep.
            to={`/${category}`}
            className="card hover:border-border-strong flex flex-col gap-1 p-4 transition"
          >
            <div className="flex items-center justify-between gap-2">
              {/* A heading, so the seventeen categories are reachable by heading navigation.
                  They were spans, which left the main region with a single `h1` and no
                  structure under it. */}
              <h2 className="text-[14px] font-semibold">{CATEGORY_LABELS[category]}</h2>
              <span className="text-ink-muted shrink-0 text-[11px] tabular-nums">
                {algorithms.length} algorithm{algorithms.length === 1 ? '' : 's'}
              </span>
            </div>
            <span className="text-ink-muted text-[13px]">{CATEGORY_SUMMARIES[category]}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
