import { NavLink, useLocation } from 'react-router';
import { registry } from '@/algorithms';
import { CATEGORY_LABELS, CATEGORY_SUMMARIES, type Category } from '@/engine/registry';
import { useOpenSections } from '@/hooks/useOpenSections';

const linkClass = ({ isActive }: { isActive: boolean }): string =>
  'relative block rounded-md px-2 py-1.5 text-[13px] leading-snug transition-colors ' +
  (isActive
    ? 'bg-accent-soft text-accent-ink font-medium before:absolute before:top-1.5 before:bottom-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-accent'
    : 'text-ink hover:bg-surface-alt');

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
  onToggle: (category: Category) => void;
}

function Section({ category, algorithms, open, onToggle }: SectionProps) {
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
        className="hover:bg-surface-alt flex w-full items-baseline gap-1.5 rounded-md px-2 py-1.5 text-left transition-colors"
      >
        <svg
          viewBox="0 0 12 12"
          className={
            'text-ink-muted h-2.5 w-2.5 shrink-0 transition-transform ' + (open ? 'rotate-90' : '')
          }
          aria-hidden="true"
        >
          <path d="M4 2l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.75" />
        </svg>
        <span className="panel-title">{CATEGORY_LABELS[category]}</span>
        <span className="text-ink-muted ml-auto text-[10px] tabular-nums">{algorithms.length}</span>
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
      <ul id={panelId} className="mt-1 flex flex-col gap-px" hidden={!open}>
        {algorithms.map((a) => (
          <li key={a.id}>
            <NavLink to={`/${a.category}/${a.id}`} className={linkClass}>
              {a.name}
            </NavLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AlgorithmSidebar() {
  const { pathname } = useLocation();
  const { open, toggle } = useOpenSections();
  const here = currentCategory(pathname);
  return (
    <nav className="flex flex-col gap-4 px-3 py-4" aria-label="Algorithms">
      <div>
        <div className="mb-1.5 px-2">
          <span className="panel-title">Explore</span>
        </div>
        <ul className="flex flex-col gap-px">
          <li>
            <NavLink to="/curriculum" className={linkClass}>
              Curriculum
            </NavLink>
          </li>
          <li>
            <NavLink to="/race" className={linkClass}>
              Sorting race
            </NavLink>
          </li>
          <li>
            <NavLink to="/graph-editor" className={linkClass}>
              Graph editor
            </NavLink>
          </li>
        </ul>
      </div>
      {/* Tighter than the gap above it on purpose: closed, these are seventeen rows of one line
          each, and a 16px gutter between them turned the list into something you had to scroll. */}
      <div className="flex flex-col gap-0.5">
        {registry.byCategory().map(({ category, algorithms }) => (
          <Section
            key={category}
            category={category}
            algorithms={algorithms}
            // The section holding the current page is open whether or not it was opened by hand,
            // so arriving by link or by Share URL never lands you inside a collapsed section.
            open={open.has(category) || category === here}
            onToggle={toggle}
          />
        ))}
      </div>
    </nav>
  );
}
