import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/App';
import { registry } from '@/algorithms';
import { CATEGORY_LABELS, CATEGORY_SUMMARIES, type Category } from '@/engine/registry';
import { resetOpenSections } from '@/hooks/useOpenSections';

const STORAGE_KEY = 'algogarden.sections';

/**
 * The catalogue, opened if it is not already.
 *
 * It used to stand in a 240px column of its own at desktop width, so a test could read it
 * straight after rendering. It is a sheet at every width now — the drawing gets that column —
 * so reading it means opening it first. Idempotent, so a test that has already opened it gets
 * the same nav back.
 */
function catalogue(): HTMLElement {
  const open = screen.queryByRole('navigation', { name: 'Algorithms' });
  if (open) return open;
  fireEvent.click(screen.getByRole('button', { name: 'Browse' }));
  return screen.getByRole('navigation', { name: 'Algorithms' });
}

/** The section toggle for a category, found by its accessible name rather than by test id. */
function header(category: Category): HTMLElement {
  return within(catalogue()).getByRole('button', {
    name: new RegExp(`^${CATEGORY_LABELS[category]}`),
  });
}

describe('sidebar sections', () => {
  beforeEach(() => {
    localStorage.clear();
    // The hook hydrates from storage once and then keeps the set in memory, so a test that
    // clears storage has to clear that too or it would inherit the previous test's sections.
    resetOpenSections();
  });

  it('starts closed, so the sidebar is a list of sections rather than every page', () => {
    render(<App initialPath="/" />);
    const nav = catalogue();
    // Only the three Explore links are reachable; none of the 299 algorithm links are.
    expect(within(nav).getAllByRole('link')).toHaveLength(3);
    expect(within(nav).getAllByRole('button')).toHaveLength(registry.byCategory().length);
    expect(header('sorting')).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens one section without opening the others', () => {
    render(<App initialPath="/" />);
    fireEvent.click(header('sorting'));
    expect(header('sorting')).toHaveAttribute('aria-expanded', 'true');
    expect(header('graph')).toHaveAttribute('aria-expanded', 'false');
    const nav = catalogue();
    expect(within(nav).getByRole('link', { name: 'Bubble sort' })).toBeInTheDocument();
    // A closed section's links stay out of the accessibility tree, not merely out of sight.
    expect(within(nav).queryByRole('link', { name: 'Depth-first search' })).toBeNull();
  });

  it('remembers what was opened, and closing it forgets again', () => {
    const { unmount } = render(<App initialPath="/" />);
    fireEvent.click(header('heap'));
    expect(localStorage.getItem(STORAGE_KEY)).toBe('heap');
    unmount();

    resetOpenSections();
    render(<App initialPath="/" />);
    expect(header('heap')).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(header('heap'));
    expect(header('heap')).toHaveAttribute('aria-expanded', 'false');
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('opens the section holding the current page, even though nothing is stored', async () => {
    render(<App initialPath="/sorting/bubble-sort?seed=3" />);
    await screen.findByRole('heading', { name: 'Bubble sort' });
    expect(header('sorting')).toHaveAttribute('aria-expanded', 'true');
    expect(header('graph')).toHaveAttribute('aria-expanded', 'false');
    // Nothing was clicked, so nothing is remembered: this is about where you are, not a preference.
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('describes each section rather than naming it with the whole summary', () => {
    render(<App initialPath="/" />);
    // The name is the label and the count. Were the summary part of the name, "Strings" —
    // whose summary begins "Searching and comparing text" — would answer to /Searching/ too.
    expect(header('searching')).toHaveAccessibleName(
      `${CATEGORY_LABELS.searching} ${String(registry.byCategory().find((g) => g.category === 'searching')?.algorithms.length ?? 0)}`,
    );
    expect(header('searching')).toHaveAccessibleDescription(CATEGORY_SUMMARIES.searching);
    expect(header('string')).toHaveAccessibleDescription(CATEGORY_SUMMARIES.string);
  });

  /**
   * The summaries used to sit in ink under every heading, open or closed. That repeated, word
   * for word, the summary already on that category's home page card, and seventeen of them made
   * the collapsed nav 1414px tall in an 845px viewport — so collapsing every section still did
   * not fit the list of categories on screen, which is what collapsing them was for.
   */
  it('keeps a closed section to one row rather than repeating the card summary in ink', () => {
    render(<App initialPath="/" />);
    const nav = catalogue();
    for (const { category } of registry.byCategory()) {
      // jsdom loads no stylesheet, so `toBeVisible` cannot tell `sr-only` from ink. The class
      // is the mechanism that hides it, so assert on that rather than on a computed style
      // this environment does not compute.
      expect(within(nav).getByText(CATEGORY_SUMMARIES[category]).className).toContain('sr-only');
    }
  });

  it('still offers the summary of a closed section, by description and on hover', () => {
    render(<App initialPath="/" />);
    // Hidden from the layout is not hidden from the reader: the sentence is still the button's
    // description, and a tooltip for a pointer.
    expect(header('graph')).toHaveAccessibleDescription(CATEGORY_SUMMARIES.graph);
    expect(header('graph')).toHaveAttribute('title', CATEGORY_SUMMARIES.graph);
  });

  it('brings the summary into ink when its own section opens', () => {
    render(<App initialPath="/" />);
    fireEvent.click(header('heap'));
    const nav = catalogue();
    expect(within(nav).getByText(CATEGORY_SUMMARIES.heap).className).not.toContain('sr-only');
    // Opening one section does not bring back the other sixteen sentences.
    expect(within(nav).getByText(CATEGORY_SUMMARIES.graph).className).toContain('sr-only');
  });

  /**
   * The seventeen section labels were `h2`s, which put them all ahead of the page's only `h1`
   * in document order: heading navigation started inside the navigation and reached the page
   * title eighteenth.
   */
  it('leaves the heading outline to the page', () => {
    render(<App initialPath="/" />);
    const headings = screen.getAllByRole('heading');
    expect(headings[0]?.tagName).toBe('H1');
    expect(headings[0]).toHaveTextContent(/Watch algorithms/);
    const nav = catalogue();
    expect(within(nav).queryAllByRole('heading')).toHaveLength(0);
  });

  it('survives storage being unavailable', () => {
    const denied = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    try {
      render(<App initialPath="/" />);
      fireEvent.click(header('heap'));
      // The write failed, so the choice cannot outlive the page — but the section still opened.
      // Reading the set back from storage here instead of from memory would undo the click, and
      // no section could ever be opened with storage switched off.
      expect(header('heap')).toHaveAttribute('aria-expanded', 'true');
    } finally {
      denied.mockRestore();
    }
  });
});

describe('the search box on a dead end', () => {
  it('names the nearest page rather than leaving an empty panel', async () => {
    render(<App initialPath="/" />);
    catalogue();
    fireEvent.change(
      screen.getAllByRole('searchbox', { name: 'Search algorithms' })[0] as Element,
      {
        target: { value: 'dijkstar' },
      },
    );
    expect(await screen.findByText(/Nothing matches “dijkstar”/)).toBeInTheDocument();
    const list = screen.getByTestId('search-suggestions');
    expect(within(list).getByRole('link', { name: /Dijkstra/ })).toHaveAttribute(
      'href',
      '/graph/dijkstra',
    );
  });

  it('says only that nothing matched when nothing is close', () => {
    render(<App initialPath="/" />);
    catalogue();
    fireEvent.change(
      screen.getAllByRole('searchbox', { name: 'Search algorithms' })[0] as Element,
      {
        target: { value: 'qqqqzzzz' },
      },
    );
    expect(screen.getByText(/^Nothing matches “qqqqzzzz”\.$/)).toBeInTheDocument();
    expect(screen.queryByTestId('search-suggestions')).toBeNull();
  });
});
