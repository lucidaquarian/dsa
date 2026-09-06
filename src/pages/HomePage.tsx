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
        <div className="mt-4 flex flex-wrap gap-2">
          {first && (
            <Link
              to={`/${first.category}/${first.id}`}
              className="btn btn-primary px-3 py-2 text-[13px]"
            >
              Start with {first.name}
            </Link>
          )}
          <Link to="/curriculum" className="btn px-3 py-2 text-[13px]">
            Follow the curriculum
          </Link>
          <Link to="/race" className="btn px-3 py-2 text-[13px]">
            Race the sorting algorithms
          </Link>
          <Link to="/graph-editor" className="btn px-3 py-2 text-[13px]">
            Draw a graph
          </Link>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {groups.map(({ category, algorithms }) => {
          const lead = algorithms[0];
          return (
            <Link
              key={category}
              to={lead ? `/${lead.category}/${lead.id}` : '/'}
              className="card hover:border-border-strong flex flex-col gap-1 p-4 transition"
            >
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-semibold">{CATEGORY_LABELS[category]}</span>
                <span className="text-ink-muted text-[11px] tabular-nums">
                  {algorithms.length} algorithm{algorithms.length === 1 ? '' : 's'}
                </span>
              </div>
              <span className="text-ink-muted text-[13px]">{CATEGORY_SUMMARIES[category]}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
