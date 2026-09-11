import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, Outlet } from 'react-router';
import { applyTheme, useTheme } from '@/hooks/useTheme';
import { AlgorithmSidebar } from './AlgorithmSidebar';
import { ThemeToggle } from './ThemeToggle';

function Sprout() {
  return (
    <span
      className="bg-sprout-soft flex h-7 w-7 items-center justify-center rounded-[9px]"
      aria-hidden="true"
    >
      <svg
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="var(--color-sprout-ink)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 21v-8" />
        <path d="M12 13c-4 0-6-3-6-7 4 0 6 3 6 7z" />
        <path d="M12 13c4 0 6-3 6-7-4 0-6 3-6 7z" />
      </svg>
    </span>
  );
}

/** What a browser puts in the tab order, minus what a `[hidden]` ancestor takes back out. */
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Layout() {
  const { setting } = useTheme();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const sheet = useRef<HTMLDivElement | null>(null);
  // The attribute is already set before mount (index.html and initTheme); this keeps it in
  // sync when the setting changes from another tab, before the browser paints.
  useLayoutEffect(() => {
    applyTheme(setting);
  }, [setting]);

  const close = useCallback(() => {
    setOpen(false);
    trigger.current?.focus();
  }, []);

  /**
   * The drawer used to sit in the flow and push the page down, so it read as part of the page
   * rather than as something covering it — the hero stayed visible underneath and nothing said
   * which layer you were on. As a sheet it owes the three things a sheet owes: Escape closes
   * it, the scrim closes it, and the page behind it does not scroll away under your thumb.
   */
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
        return;
      }
      if (e.key !== 'Tab') return;
      // `aria-modal` tells a screen reader to ignore the rest of the page and does nothing
      // whatever to the tab order: Shift+Tab off the Close button walked onto the scrim and then
      // into the page underneath, where twenty-two controls sat behind a dimmed sheet, focusable
      // and invisible. A sheet that calls itself modal has to hold the keyboard too.
      const el = sheet.current;
      if (!el) return;
      const stops = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (node) => node.closest('[hidden]') === null,
      );
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (!first || !last) return;
      const active = document.activeElement;
      const inside = active instanceof Node && el.contains(active);
      if (!inside) {
        // Focus got out anyway — the scrim, an extension, a click on the page behind.
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && (active === first || active === el)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sheet.current?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, close]);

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
            <Sprout />
            <span className="text-[15px] font-semibold tracking-tight">AlgoGarden</span>
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button
              ref={trigger}
              type="button"
              className="btn lg:hidden"
              aria-expanded={open}
              aria-controls="algorithm-nav"
              onClick={() => {
                setOpen((v) => !v);
              }}
            >
              Browse
            </button>
          </div>
        </div>
        {/* Desktop: the list is simply there. */}
        <div
          id="algorithm-nav"
          className="scroll-thin hidden min-h-0 flex-1 overflow-y-auto lg:block"
        >
          <AlgorithmSidebar />
        </div>
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          {/* Clickable, never a tab stop: a full-screen button was the first thing Shift+Tab
              reached from inside the sheet, and a scrim is not a control worth a keystroke.
              Escape and the Close button are the keyboard's two ways out. */}
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            data-testid="sheet-scrim"
            className="absolute inset-0 h-full w-full"
            style={{ background: 'rgba(15, 23, 42, 0.45)' }}
            onClick={close}
          />
          <div
            ref={sheet}
            role="dialog"
            aria-modal="true"
            aria-label="Browse"
            tabIndex={-1}
            className="bg-surface-raised absolute inset-y-0 left-0 flex w-[330px] max-w-[88vw] flex-col shadow-2xl outline-none"
          >
            <div className="border-border flex shrink-0 items-center justify-between border-b px-4 py-3">
              <span className="flex items-center gap-2">
                <Sprout />
                <span className="text-[15px] font-semibold tracking-tight">AlgoGarden</span>
              </span>
              {/* 44px, at the top of the sheet where the thumb that opened it already is. */}
              <button
                type="button"
                onClick={close}
                aria-label="Close"
                className="bg-surface-alt text-ink flex h-11 w-11 items-center justify-center rounded-xl"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            <div
              className="scroll-thin min-h-0 flex-1 overflow-y-auto"
              onClick={(e) => {
                // Following any link out of the sheet closes it — the topic rows, the Explore
                // links and the search results alike.
                if (e.target instanceof HTMLElement && e.target.closest('a')) close();
              }}
            >
              <AlgorithmSidebar />
            </div>
          </div>
        </div>
      )}

      {/* `min-w-0` keeps a wide child (the editor canvas) from stretching the page. */}
      <main id="main" tabIndex={-1} className="min-h-0 w-full min-w-0 flex-1">
        <Outlet />
      </main>
    </div>
  );
}
