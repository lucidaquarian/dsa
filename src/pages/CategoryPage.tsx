import { Link, useParams } from 'react-router';
import { catalogue as registry } from '@/algorithms/catalogue';
import { curriculumOrder, stageOf } from '@/engine/curriculum';
import { countWatched, isStarted, isWatched } from '@/engine/progress';
import { CATEGORY_LABELS, CATEGORY_SUMMARIES, type Category } from '@/engine/registry';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useProgress } from '@/hooks/useProgress';

function isCategory(value: string): value is Category {
  return Object.prototype.hasOwnProperty.call(CATEGORY_LABELS, value);
}

/** The shape this page needs of a catalogue entry, and nothing more. */
interface Listed {
  id: string;
  name: string;
  category: Category;
}

/**
 * The category's pages in the order the curriculum teaches them, under the stage each belongs to.
 *
 * A flat grid sorted by registration order asks a reader to know which of sixty graph algorithms
 * comes first, which is the question they came here to have answered. The grouping is read off
 * `CURRICULUM` rather than written down per category: a hand-made grouping would be content
 * invented for seventeen categories and wrong the first time a page moved stage.
 *
 * Pages the curriculum does not place keep their own group at the end instead of being hidden or
 * scattered — a category is allowed to hold more than the course covers.
 */
function groupByStage(algorithms: readonly Listed[]): { title: string; items: Listed[] }[] {
  const rank = new Map(curriculumOrder().map((id, i) => [id, i]));
  const placed = new Map<string, { title: string; items: Listed[]; first: number }>();
  const rest: Listed[] = [];
  for (const algorithm of algorithms) {
    const stage = stageOf(algorithm.id);
    if (stage === undefined) {
      rest.push(algorithm);
      continue;
    }
    const at = rank.get(algorithm.id) ?? Number.POSITIVE_INFINITY;
    const group = placed.get(stage.id) ?? { title: stage.title, items: [], first: at };
    group.items.push(algorithm);
    group.first = Math.min(group.first, at);
    placed.set(stage.id, group);
  }
  const sections = [...placed.values()]
    .sort((a, b) => a.first - b.first)
    .map(({ title, items }) => ({
      title,
      items: [...items].sort(
        (a, b) =>
          (rank.get(a.id) ?? Number.POSITIVE_INFINITY) -
          (rank.get(b.id) ?? Number.POSITIVE_INFINITY),
      ),
    }));
  if (rest.length > 0) sections.push({ title: 'Beyond the curriculum', items: rest });
  return sections;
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
  const progress = useProgress();
  const label = isCategory(category) ? CATEGORY_LABELS[category] : null;
  useDocumentTitle(label === null ? 'Not found · AlgoGarden' : `${label} · AlgoGarden`);

  if (!isCategory(category)) {
    return (
      <div className="scroll-thin h-full overflow-y-auto p-6 lg:p-10">
        <h1 className="text-[24px] font-semibold tracking-tight">No such category</h1>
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
  const sections = groupByStage(algorithms);
  const watched = countWatched(
    progress,
    algorithms.map((a) => a.id),
  );
  return (
    <div className="scroll-thin flex h-full flex-col gap-6 overflow-y-auto p-6 lg:p-10">
      <div className="max-w-2xl">
        <Link to="/" className="text-ink-muted hover:text-ink tap text-[13px]">
          ← All categories
        </Link>
        <h1 className="mt-2 text-[24px] font-semibold tracking-tight">
          {CATEGORY_LABELS[category]}
        </h1>
        <p className="text-ink-muted mt-2 text-[15px] leading-relaxed">
          {CATEGORY_SUMMARIES[category]}{' '}
          <span className="tabular-nums">
            {algorithms.length} algorithm{algorithms.length === 1 ? '' : 's'}.
          </span>{' '}
          {watched > 0 && (
            <span className="text-sprout-ink font-semibold tabular-nums">{watched} watched.</span>
          )}
        </p>
      </div>
      {sections.map((section) => (
        <section key={section.title} className="flex flex-col gap-2.5">
          {/* Only where the category really divides. A heading over the whole list would be a
              label standing in for information. */}
          {sections.length > 1 && (
            <h2 className="text-[15px] font-semibold">
              {section.title}{' '}
              <span className="text-ink-muted font-normal tabular-nums">
                {section.items.length}
              </span>
            </h2>
          )}
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {section.items.map((a) => (
              <li key={a.id}>
                <Link
                  to={`/${a.category}/${a.id}`}
                  className="panel hover:border-border-strong flex h-full items-center gap-2 px-3 py-2.5 text-[13px] leading-snug transition"
                >
                  {/* A dot for a page begun and a tick for one finished, so the index answers
                  "where was I" without opening seventeen sections in the sidebar. */}
                  <span
                    className={
                      'h-1.5 w-1.5 shrink-0 rounded-full ' +
                      (isStarted(progress, a.id) ? 'bg-accent' : 'bg-transparent')
                    }
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">{a.name}</span>
                  {isWatched(progress, a.id) && (
                    <>
                      <span
                        className="text-sprout shrink-0 text-[11px] font-bold"
                        data-testid="watched-tick"
                        title="Watched to the end"
                        aria-hidden="true"
                      >
                        ✓
                      </span>
                      <span className="sr-only">(watched)</span>
                    </>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
