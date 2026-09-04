import { NavLink } from 'react-router';
import { registry } from '@/algorithms';
import { CATEGORY_LABELS } from '@/engine/registry';

const linkClass = ({ isActive }: { isActive: boolean }): string =>
  'relative block rounded-md px-2 py-1.5 text-[13px] leading-snug transition-colors ' +
  (isActive
    ? 'bg-accent-soft text-accent-ink font-medium before:absolute before:top-1.5 before:bottom-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-accent'
    : 'text-ink hover:bg-surface-alt');

export function AlgorithmSidebar() {
  return (
    <nav className="flex flex-col gap-5 px-3 py-4" aria-label="Algorithms">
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
        <div key={category}>
          <div className="mb-1.5 flex items-center justify-between px-2">
            <span className="panel-title">{CATEGORY_LABELS[category]}</span>
            <span className="text-ink-muted text-[10px] tabular-nums">{algorithms.length}</span>
          </div>
          <ul className="flex flex-col gap-px">
            {algorithms.map((a) => (
              <li key={a.id}>
                <NavLink to={`/${a.category}/${a.id}`} className={linkClass}>
                  {a.name}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
