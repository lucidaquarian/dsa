import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router';
import { applyTheme, useTheme } from '@/hooks/useTheme';
import { useVisitor } from '@/hooks/useVisitor';
import { AlgorithmSidebar } from './AlgorithmSidebar';
import { SignOutButton } from './SignOutButton';
import { SiteFooter } from './SiteFooter';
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

/** One icon in the rail, as a link to a page of its own. */
function RailLink({
  to,
  label,
  children,
}: {
  to: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <NavLink
      to={to}
      title={label}
      aria-label={label}
      className={({ isActive }) =>
        'tap pointer-coarse:h-11 pointer-coarse:w-11 flex h-9 w-9 items-center justify-center rounded-[10px] transition-colors ' +
        (isActive
          ? 'bg-surface-alt text-ink'
          : 'text-ink-muted hover:bg-surface-alt hover:text-ink')
      }
    >
      <svg
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {children}
      </svg>
    </NavLink>
  );
}

export function Layout() {
  const { setting } = useTheme();
  const { name } = useVisitor();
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
      const stops = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((node) => {
        if (node.closest('[hidden]') !== null) return false;
        /*
         * `display: none` is exactly as unfocusable as `[hidden]` and completely invisible to
         * the check above, which looks for an attribute. The sheet's sign-out row is hidden
         * that way — `sm:hidden`, a class — so from 640px up it was still matched by the
         * selector and still counted as the trap's last stop: a button that cannot take focus.
         * Shift+Tab from the Close button called `last.focus()` on it and dropped focus to the
         * body, and Tab forward never wrapped because `active === last` could never be true.
         * The trap leaked into the twenty-odd controls behind the scrim, which is the one
         * thing it exists to prevent.
         *
         * `checkVisibility` is the only cheap way to ask. Where it is missing — jsdom has no
         * layout and does not implement it — this falls back to the attribute check alone,
         * which is what the tests have always exercised.
         */
        return typeof node.checkVisibility === 'function' ? node.checkVisibility() : true;
      });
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
    <div className="flex h-full flex-col">
      <a
        href="#main"
        className="btn bg-surface-raised sr-only z-50 focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Skip to content
      </a>

      <header className="border-border bg-surface-raised flex shrink-0 items-center gap-3 border-b px-3 py-2.5 lg:px-4">
        <Link to="/" className="flex items-center gap-2 rounded-md">
          <Sprout />
          <span className="text-[15px] font-semibold tracking-tight">AlgoGarden</span>
        </Link>
        <div className="flex-1" />
        {/*
          The name the door asked for, doing the thing the door said it would. It is the only
          reason a visitor is asked for one at all — progress is kept per browser whether or not
          anybody is named — so leaving it unused anywhere in the product would have made the
          sign-in screen's own copy into a small lie.
        */}
        {name !== null && (
          <span className="hidden items-center gap-2 sm:flex">
            <span
              data-testid="visitor-name"
              className="text-ink-muted max-w-[22ch] truncate text-[13px]"
            >
              Hello, {name}
            </span>
            <SignOutButton
              testId="sign-out-header"
              className="btn pointer-coarse:min-h-11 text-ink-muted hover:text-ink gap-1.5"
            />
          </span>
        )}
        <button
          ref={trigger}
          type="button"
          className="btn pointer-coarse:min-h-11 gap-1.5"
          aria-expanded={open}
          aria-controls={open ? 'algorithm-nav' : undefined}
          onClick={() => {
            setOpen((v) => !v);
          }}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M4 7h16M4 12h16M4 17h10" />
          </svg>
          Browse
        </button>
        <ThemeToggle />
      </header>

      <div className="flex min-h-0 flex-1">
        {/*
          What is left of the sidebar: the three places that are not an algorithm page, at the
          width of their own icons. The catalogue used to stand here in a 240px column that could
          not be dismissed, which with the listing now inside the canvas card left the drawing
          competing with a nav it had no way to put away. On a phone there is no room for a column
          of any width, so Browse sits in the bar above instead.
        */}
        <nav
          aria-label="Sections"
          className="border-border bg-surface-raised hidden w-14 shrink-0 flex-col items-center gap-1.5 border-r py-3 lg:flex"
        >
          <RailLink to="/curriculum" label="Curriculum">
            <path d="M4 5h16v14H4z" />
            <path d="M9 5v14" />
          </RailLink>
          <RailLink to="/race" label="Sorting race">
            <path d="M5 19V9M12 19V5M19 19v-7" />
          </RailLink>
          <RailLink to="/graph-editor" label="Graph editor">
            <circle cx="6" cy="18" r="2.4" />
            <circle cx="18" cy="6" r="2.4" />
            <path d="M8 16L16 8" />
          </RailLink>
          <div className="flex-1" />
          <span className="text-ink-muted text-[9.5px] font-semibold tracking-[0.1em] [writing-mode:vertical-rl]">
            299 PAGES
          </span>
        </nav>

        {open && (
          <div className="fixed inset-0 z-40">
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
              className="bg-surface-raised absolute inset-y-0 left-0 flex w-[330px] max-w-[88vw] flex-col shadow-2xl outline-none lg:w-[380px]"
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
                id="algorithm-nav"
                className="scroll-thin min-h-0 flex-1 overflow-y-auto"
                onClick={(e) => {
                  // Following any link out of the sheet closes it — the topic rows, the Explore
                  // links and the search results alike.
                  if (e.target instanceof HTMLElement && e.target.closest('a')) close();
                }}
              >
                <AlgorithmSidebar />
              </div>
              {name !== null && (
                <div className="border-border flex shrink-0 items-center justify-between gap-3 border-t px-4 py-3 sm:hidden">
                  <span className="text-ink-muted min-w-0 truncate text-[13px]">
                    Signed in as {name}
                  </span>
                  <SignOutButton
                    testId="sign-out-sheet"
                    className="btn min-h-11 shrink-0 gap-1.5"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* `min-w-0` keeps a wide child (the editor canvas) from stretching the page. */}
        <main id="main" tabIndex={-1} className="min-h-0 w-full min-w-0 flex-1">
          <Outlet />
        </main>
      </div>

      <SiteFooter />
    </div>
  );
}
