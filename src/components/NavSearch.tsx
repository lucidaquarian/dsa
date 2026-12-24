import { useId, useMemo, useState } from 'react';
import { NavLink } from 'react-router';
import { catalogue as registry } from '@/algorithms/catalogue';
import { CATEGORY_LABELS } from '@/engine/registry';
import { suggestFor } from '@/engine/suggest';

const LIMIT = 30;

/**
 * A real filter, not a decorative field. The design put a search box at the top of the mobile
 * sheet; with 299 pages behind seventeen collapsed sections, a box that did nothing would be
 * worse than no box, so this one matches on the algorithm name and on the name of the category
 * it sits in — "graph" finds the sixty under Graphs, "sort" finds the sorts and Sorting alike.
 */
export function NavSearch({ onNavigate }: { onNavigate?: () => void }) {
  // The sidebar renders once for the desktop rail and again inside the mobile sheet, so a
  // literal id would put two of them in the document and point one label at the wrong field.
  const id = useId();
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const matches = useMemo(() => {
    if (needle === '') return [];
    return registry.all
      .filter(
        (a) =>
          a.name.toLowerCase().includes(needle) ||
          CATEGORY_LABELS[a.category].toLowerCase().includes(needle),
      )
      .slice(0, LIMIT);
  }, [needle]);
  // Only worth computing on the dead end, which is also the only place it is shown.
  const suggestions = useMemo(
    () => (needle === '' || matches.length > 0 ? [] : suggestFor(needle, registry.all)),
    [needle, matches.length],
  );

  return (
    <div className="flex flex-col gap-1">
      <label className="sr-only" htmlFor={id}>
        Search algorithms
      </label>
      <input
        id={id}
        type="search"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
        }}
        placeholder={`Search ${String(registry.all.length)} algorithms`}
        className="bg-surface-alt text-ink placeholder:text-ink-muted pointer-coarse:min-h-11 w-full rounded-[4px] px-3 py-2.5 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
      />
      {needle !== '' && (
        <div role="status" className="text-ink-muted px-1 py-1 text-[11px]">
          {matches.length === 0
            ? `Nothing matches “${query.trim()}”.${suggestions.length > 0 ? ' Check the spelling, or try one of these.' : ''}`
            : `${String(matches.length)}${matches.length === LIMIT ? '+' : ''} match${matches.length === 1 ? '' : 'es'}`}
        </div>
      )}
      {matches.length === 0 && suggestions.length > 0 && (
        <>
          <div className="panel-title px-2.5 pt-1 pb-1">Did you mean</div>
          <ul className="flex flex-col gap-px" data-testid="search-suggestions">
            {suggestions.map((a) => (
              <li key={a.id}>
                <NavLink
                  to={`/${a.category}/${a.id}`}
                  onClick={onNavigate}
                  className="text-ink hover:bg-surface-alt flex items-baseline justify-between gap-2 rounded-[3px] px-2.5 py-2 text-[13px] leading-snug"
                >
                  <span className="truncate">{a.name}</span>
                  <span className="text-ink-muted shrink-0 text-[11px]">
                    {CATEGORY_LABELS[a.category]}
                  </span>
                </NavLink>
              </li>
            ))}
          </ul>
        </>
      )}
      {matches.length > 0 && (
        <ul className="flex flex-col gap-px">
          {matches.map((a) => (
            <li key={a.id}>
              <NavLink
                to={`/${a.category}/${a.id}`}
                onClick={onNavigate}
                className="text-ink hover:bg-surface-alt flex items-baseline justify-between gap-2 rounded-[3px] px-2.5 py-2 text-[13px] leading-snug"
              >
                <span className="truncate">{a.name}</span>
                <span className="text-ink-muted shrink-0 text-[11px]">
                  {CATEGORY_LABELS[a.category]}
                </span>
              </NavLink>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
