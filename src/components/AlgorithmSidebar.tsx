import { NavLink } from 'react-router';
import { registry } from '@/algorithms';
import { CATEGORY_LABELS } from '@/engine/registry';

export function AlgorithmSidebar() {
  return (
    <nav className="flex flex-col gap-4 p-3" aria-label="Algorithms">
      {registry.byCategory().map(({ category, algorithms }) => (
        <div key={category}>
          <div className="text-ink-muted mb-1 text-[11px] font-semibold uppercase tracking-wide">
            {CATEGORY_LABELS[category]}
          </div>
          <ul className="flex flex-col gap-0.5">
            {algorithms.map((a) => (
              <li key={a.id}>
                <NavLink
                  to={`/${a.category}/${a.id}`}
                  className={({ isActive }) =>
                    'block rounded-md px-2 py-1 text-sm ' +
                    (isActive ? 'bg-state-pointer text-white' : 'hover:bg-surface-alt')
                  }
                >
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
