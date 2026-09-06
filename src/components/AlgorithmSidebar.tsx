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
 *  sidebar does not re-render on every playback tick. */
function currentCategory(pathname: string): string | null {
  const id = pathname.split('/').filter(Boolean)[1];
  return id === undefined ? null : (registry.byId(id)?.category ?? null);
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
  return (
    <div>
      <h2>
        {/* The summary is deliberately outside the button. Inside, it would become part of the
            button's accessible name, so a screen reader would read the whole sentence before
            saying whether the section is expanded — and two sections whose text overlaps could
            not be told apart by name. As a description it is announced after the name instead. */}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-describedby={summaryId}
          onClick={() => {
            onToggle(category);
          }}
          className="hover:bg-surface-alt flex w-full items-baseline gap-1.5 rounded-md px-2 py-1.5 text-left transition-colors"
        >
          <svg
            viewBox="0 0 12 12"
            className={
              'text-ink-muted h-2.5 w-2.5 shrink-0 transition-transform ' +
              (open ? 'rotate-90' : '')
            }
            aria-hidden="true"
          >
            <path d="M4 2l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.75" />
          </svg>
          <span className="panel-title">{CATEGORY_LABELS[category]}</span>
          <span className="text-ink-muted ml-auto text-[10px] tabular-nums">
            {algorithms.length}
          </span>
        </button>
      </h2>
      {/* Kept visible when the section is closed: it is what a collapsed heading has to say. */}
      <p id={summaryId} className="text-ink-muted mt-0.5 px-2 pl-6 text-[11px] leading-snug">
        {CATEGORY_SUMMARIES[category]}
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
    </nav>
  );
}
