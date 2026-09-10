import { Link, useParams } from 'react-router';
import { registry } from '@/algorithms';
import { CATEGORY_LABELS, CATEGORY_SUMMARIES, type Category } from '@/engine/registry';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

function isCategory(value: string): value is Category {
  return Object.prototype.hasOwnProperty.call(CATEGORY_LABELS, value);
}

/**
 * The index a home page card promises. A card reading "Graphs — 60 algorithms" used to open one
 * algorithm, chosen by registration order, because no page listed a category; the sixty were
 * reachable only by opening that section in the sidebar. That also meant the card's summary and
 * its destination could disagree — "Mathematics: primes, factors and modular arithmetic" landed
 * on Karatsuba multiplication.
 */
export function CategoryPage() {
  const { category = '' } = useParams();
  const label = isCategory(category) ? CATEGORY_LABELS[category] : null;
  useDocumentTitle(label === null ? 'Not found · AlgoGarden' : `${label} · AlgoGarden`);

  if (!isCategory(category)) {
    return (
      <div className="scroll-thin h-full overflow-y-auto p-6 lg:p-10">
        <h1 className="text-2xl font-semibold tracking-tight">No such category</h1>
        <p className="text-ink-muted mt-2 text-[15px]">
          There is nothing at “{category}”.{' '}
          <Link to="/" className="text-accent-ink underline underline-offset-2">
            Back to the categories
          </Link>
          .
        </p>
      </div>
    );
  }

  const algorithms = registry.byCategory().find((g) => g.category === category)?.algorithms ?? [];
  return (
    <div className="scroll-thin flex h-full flex-col gap-6 overflow-y-auto p-6 lg:p-10">
      <div className="max-w-2xl">
        <Link to="/" className="text-ink-muted hover:text-ink text-[12px]">
          ← All categories
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">{CATEGORY_LABELS[category]}</h1>
        <p className="text-ink-muted mt-2 text-[15px] leading-relaxed">
          {CATEGORY_SUMMARIES[category]}{' '}
          <span className="tabular-nums">
            {algorithms.length} algorithm{algorithms.length === 1 ? '' : 's'}.
          </span>
        </p>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {algorithms.map((a) => (
          <li key={a.id}>
            <Link
              to={`/${a.category}/${a.id}`}
              className="card hover:border-border-strong block h-full px-3 py-2.5 text-[13px] leading-snug transition"
            >
              {a.name}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
