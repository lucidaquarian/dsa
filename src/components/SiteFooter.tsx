/**
 * The one line of site chrome that is not about an algorithm. It sits at the foot of every page
 * as a band of its own rather than inside the scrolling pages, because every page here is
 * `h-full` and owns its own scroll — appended to the content it would only be reachable on the
 * four pages that scroll as documents, and never on the three that are a workbench.
 *
 * Its height is `--footer-h` rather than whatever the padding works out to, because the
 * algorithm page's transport is pinned to the foot of the screen on a phone and has to sit on
 * top of this band rather than over it. One number, read by both.
 */

/**
 * Read once, at module scope. A copyright line that still says last year is a small broken
 * thing on an otherwise cared-for page, and the alternative — remembering to edit a string
 * every January — is the kind of maintenance that never happens.
 */
const YEAR = new Date().getFullYear();

export function SiteFooter() {
  return (
    <footer
      className="border-border bg-surface-raised text-ink-muted flex h-[var(--footer-h)] shrink-0 items-center border-t px-3 text-[11.5px] tracking-[0.02em] lg:px-4"
      data-testid="site-footer"
    >
      <span>© {YEAR} Abinesh Solairaj</span>
    </footer>
  );
}
