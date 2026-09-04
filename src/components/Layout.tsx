import { useLayoutEffect, useState } from 'react';
import { Link, Outlet } from 'react-router';
import { applyTheme, useTheme } from '@/hooks/useTheme';
import { AlgorithmSidebar } from './AlgorithmSidebar';
import { ThemeToggle } from './ThemeToggle';

export function Layout() {
  const { setting } = useTheme();
  const [open, setOpen] = useState(false);
  // The attribute is already set before mount (index.html and initTheme); this keeps it in
  // sync when the setting changes from another tab, before the browser paints.
  useLayoutEffect(() => {
    applyTheme(setting);
  }, [setting]);
  return (
    <div className="flex h-full flex-col lg:flex-row">
      <a
        href="#main"
        className="btn bg-surface-raised sr-only z-50 focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <aside
        aria-label="Browse"
        className="border-border bg-surface-raised flex shrink-0 flex-col border-b lg:h-full lg:w-60 lg:border-r lg:border-b-0"
      >
        <div className="border-border flex items-center justify-between gap-2 border-b px-4 py-3">
          <Link to="/" className="flex items-center gap-2 rounded-md">
            <span
              className="bg-accent-soft flex h-7 w-7 items-center justify-center rounded-lg text-base"
              aria-hidden="true"
            >
              🌱
            </span>
            <span className="text-[15px] font-semibold tracking-tight">AlgoGarden</span>
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button
              type="button"
              className="btn lg:hidden"
              aria-expanded={open}
              aria-controls="algorithm-nav"
              onClick={() => {
                setOpen((v) => !v);
              }}
            >
              {open ? 'Close' : 'Browse'}
            </button>
          </div>
        </div>
        <div
          id="algorithm-nav"
          onClick={(e) => {
            // Following a link closes the mobile drawer; on desktop the list is always visible.
            if (e.target instanceof HTMLElement && e.target.closest('a')) setOpen(false);
          }}
          className={
            'scroll-thin min-h-0 flex-1 overflow-y-auto lg:block lg:max-h-none ' +
            (open ? 'max-h-[60vh]' : 'hidden')
          }
        >
          <AlgorithmSidebar />
        </div>
      </aside>
      {/* `min-w-0` keeps a wide child (the editor canvas) from stretching the page. */}
      <main id="main" tabIndex={-1} className="min-h-0 w-full min-w-0 flex-1">
        <Outlet />
      </main>
    </div>
  );
}
