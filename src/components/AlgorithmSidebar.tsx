import { NavLink, useLocation } from 'react-router';
import { catalogue as registry } from '@/algorithms/catalogue';
import { CURRICULUM } from '@/engine/curriculum';
import { CATEGORY_LABELS, CATEGORY_SUMMARIES, type Category } from '@/engine/registry';
import { countWatched, isWatched, type Progress } from '@/engine/progress';
import { useOpenSections } from '@/hooks/useOpenSections';
import { useProgress } from '@/hooks/useProgress';
import { NavSearch } from './NavSearch';

/**
 * The stage each algorithm is first read in, by id. Every one of the 299 is in the curriculum,
 * so an open section can be grouped by stage rather than left as a flat run of names — nineteen
 * sorts in registration order say nothing about which three to read first.
 */
const STAGE_OF = new Map<string, { order: number; title: string }>();
CURRICULUM.forEach((stage, i) => {
  for (const id of stage.algorithms) {
    if (!STAGE_OF.has(id)) STAGE_OF.set(id, { order: i + 1, title: stage.title });
  }
});

interface StageGroup {
  key: string;
  label: string | null;
  algorithms: { id: string; name: string; category: Category }[];
  /** The same pages as ids, which is what the progress counters take. */
  ids: string[];
}

/** The category's pages, in curriculum order, under the stage each belongs to. */
function byStage(algorithms: { id: string; name: string; category: Category }[]): StageGroup[] {
  const groups = new Map<string, StageGroup>();
  const order: string[] = [];
  for (const a of algorithms) {
    const stage = STAGE_OF.get(a.id);
    const key = stage ? String(stage.order) : 'rest';
    if (!groups.has(key)) {
      // The title alone, no number. The curriculum numbers stages across the whole catalogue,
      // so Sorting's seven are 1, 18, 19, 20, 21, 22 and 30 — accurate, and unreadable as a
      // heading. Numbering them locally instead would invent a second, conflicting index for
      // the same stage, which the page footer and the curriculum page would both contradict.
      groups.set(key, { key, label: stage?.title ?? null, algorithms: [], ids: [] });
      order.push(key);
    }
    const group = groups.get(key);
    group?.algorithms.push(a);
    group?.ids.push(a.id);
  }
  return order
    .sort((x, y) => (x === 'rest' ? 1 : y === 'rest' ? -1 : Number(x) - Number(y)))
    .flatMap((k) => {
      const g = groups.get(k);
      return g ? [g] : [];
    });
}

/** The three pages that are not an algorithm. Listed here so the markup stays one loop. */
const EXPLORE: [string, string][] = [
  ['/curriculum', 'Curriculum'],
  ['/race', 'Sorting race'],
  ['/graph-editor', 'Graph editor'],
];

const exploreClass = ({ isActive }: { isActive: boolean }): string =>
  'flex items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-[13.5px] leading-snug transition-colors ' +
  (isActive ? 'bg-sprout-soft text-sprout-ink font-semibold' : 'text-ink hover:bg-surface-alt');

const linkClass = ({ isActive }: { isActive: boolean }): string =>
  'flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] leading-snug transition-colors ' +
  (isActive ? 'bg-sprout-soft text-sprout-ink font-semibold' : 'text-ink hover:bg-surface-alt');

/** The category of the page being viewed, read from the path rather than from the store so the
 *  sidebar does not re-render on every playback tick. Two shapes reach here: `/graph` — the
 *  category index — and `/graph/bfs`, an algorithm under it. */
function currentCategory(pathname: string): string | null {
  const [first, id] = pathname.split('/').filter(Boolean);
  if (id !== undefined) return registry.byId(id)?.category ?? null;
  if (first === undefined) return null;
  return registry.byCategory().some((g) => g.category === first) ? first : null;
}

interface SectionProps {
  category: Category;
  algorithms: { id: string; name: string; category: Category }[];
  open: boolean;
  /** The section holding the page being viewed, marked so you can see where you are at a glance. */
  current: boolean;
  progress: Progress;
  onToggle: (category: Category) => void;
}

function Section({ category, algorithms, open, current, progress, onToggle }: SectionProps) {
  const panelId = `section-${category}`;
  const summaryId = `summary-${category}`;
  const summary = CATEGORY_SUMMARIES[category];
  return (
    <div>
      {/* Not a heading. Seventeen `h2`s here preceded the page's only `h1`, so heading
          navigation began inside the navigation and reached the page's title eighteenth. A
          disclosure button inside the `nav` landmark carries the same structure without
          competing with the content for the heading outline. */}
      {/* The summary is deliberately outside the button. Inside, it would become part of the
          button's accessible name, so a screen reader would read the whole sentence before
          saying whether the section is expanded — and two sections whose text overlaps could
          not be told apart by name. As a description it is announced after the name instead. */}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-describedby={summaryId}
        title={summary}
        onClick={() => {
          onToggle(category);
        }}
        className={
          'flex w-full items-center gap-2 rounded-lg px-2.5 py-[7px] text-left transition-colors ' +
          (current ? 'bg-sprout-soft text-sprout-ink' : 'text-ink hover:bg-surface-alt')
        }
      >
        <svg
          viewBox="0 0 12 12"
          className={
            'h-3 w-3 shrink-0 transition-transform ' +
            (current ? 'text-sprout' : 'text-ink-muted') +
            (open ? ' rotate-90' : '')
          }
          aria-hidden="true"
        >
          <path d="M4 2l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.75" />
        </svg>
        <span className="flex-1 truncate text-[13.5px] font-medium">
          {CATEGORY_LABELS[category]}
        </span>
        <span className="bg-surface-alt text-ink-muted shrink-0 rounded-full px-[7px] py-px text-[11px] font-semibold tabular-nums">
          {algorithms.length}
        </span>
      </button>
      {/* Shown when the section is open, and read as the button's description either way. It
          used to sit here in ink at all times, which cost more than it bought: on the home page
          it repeated, word for word, the summary already on that category's card, and seventeen
          of them made the collapsed nav 1414px tall in an 845px viewport — so collapsing every
          section still did not let you see the list of categories, which is the one thing
          collapsing them was for. Closed, the sentence is a tooltip and a description; open, it
          is a lead-in to the pages under it. */}
      <p
        id={summaryId}
        className={open ? 'text-ink-muted mt-0.5 px-2 pl-6 text-[11px] leading-snug' : 'sr-only'}
      >
        {summary}
      </p>
      <div id={panelId} className="mt-1 flex flex-col gap-2 pl-1" hidden={!open}>
        {byStage(algorithms).map((group) => {
          const done = countWatched(progress, group.ids);
          return (
            <div key={group.key}>
              {group.label !== null && (
                <div className="text-ink-muted flex items-baseline justify-between gap-2 px-2.5 pb-1 text-[11px] font-semibold">
                  <span className="min-w-0 truncate">{group.label}</span>
                  {/* Only once something in the stage has been watched. A row of "0 / 6" against
                      every stage on a first visit is a wall of zeroes that says nothing. */}
                  {done > 0 && (
                    <span className="text-sprout-ink shrink-0 tabular-nums">
                      {done} / {group.ids.length}
                    </span>
                  )}
                </div>
              )}
              <ul className="flex flex-col gap-px">
                {group.algorithms.map((a) => {
                  const watched = isWatched(progress, a.id);
                  return (
                    <li key={a.id}>
                      <NavLink to={`/${a.category}/${a.id}`} className={linkClass}>
                        {({ isActive }) => (
                          <>
                            <span
                              className={
                                'h-1.5 w-1.5 shrink-0 rounded-full ' +
                                (isActive ? 'bg-sprout' : 'bg-border-strong')
                              }
                              aria-hidden="true"
                            />
                            <span className="min-w-0 flex-1">{a.name}</span>
                            {watched && (
                              // The glyph is hidden and the meaning goes in the link's own name.
                              // As an image with a label it became a second `role="img"` on the
                              // page — and the one that matters is the canvas.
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
                          </>
                        )}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AlgorithmSidebar() {
  const { pathname } = useLocation();
  const { open, toggle } = useOpenSections();
  const progress = useProgress();
  const here = currentCategory(pathname);
  return (
    <nav className="flex flex-col gap-4 px-3 py-4" aria-label="Algorithms">
      {/* Also on desktop, not just in the mobile sheet: 299 pages behind seventeen closed
          sections is 299 pages behind seventeen closed sections at any width. */}
      <NavSearch />
      <div>
        <div className="mb-1.5 px-2.5">
          <span className="panel-title">Explore</span>
        </div>
        <ul className="flex flex-col gap-px">
          {EXPLORE.map(([to, label]) => (
            <li key={to}>
              <NavLink to={to} className={exploreClass}>
                {({ isActive }) => (
                  <>
                    <span
                      className={
                        'h-1.5 w-1.5 shrink-0 rounded-full ' +
                        (isActive ? 'bg-sprout' : 'bg-border-strong')
                      }
                      aria-hidden="true"
                    />
                    {label}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </div>
      {/* Tighter than the gap above it on purpose: closed, these are seventeen rows of one line
          each, and a 16px gutter between them turned the list into something you had to scroll. */}
      <div className="flex flex-col gap-0.5">
        <div className="mb-1 flex items-center justify-between px-2.5">
          <span className="panel-title">Topics</span>
          <span className="text-ink-muted text-[11px] tabular-nums">{registry.all.length}</span>
        </div>
        {registry.byCategory().map(({ category, algorithms }) => (
          <Section
            key={category}
            category={category}
            algorithms={algorithms}
            // The section holding the current page is open whether or not it was opened by hand,
            // so arriving by link or by Share URL never lands you inside a collapsed section.
            open={open.has(category) || category === here}
            current={category === here}
            progress={progress}
            onToggle={toggle}
          />
        ))}
      </div>
    </nav>
  );
}
