import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/App';
import { registry } from '@/algorithms';
import { CATEGORY_LABELS, CATEGORY_SUMMARIES, type Category } from '@/engine/registry';
import { resetOpenSections } from '@/hooks/useOpenSections';

const STORAGE_KEY = 'algogarden.sections';

/** The section toggle for a category, found by its accessible name rather than by test id. */
function header(category: Category): HTMLElement {
  const nav = screen.getByRole('navigation', { name: 'Algorithms' });
  return within(nav).getByRole('button', { name: new RegExp(`^${CATEGORY_LABELS[category]}`) });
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
    const nav = screen.getByRole('navigation', { name: 'Algorithms' });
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
    const nav = screen.getByRole('navigation', { name: 'Algorithms' });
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

  it('shows every summary while every section is closed', () => {
    render(<App initialPath="/" />);
    const nav = screen.getByRole('navigation', { name: 'Algorithms' });
    for (const { category } of registry.byCategory()) {
      expect(within(nav).getByText(CATEGORY_SUMMARIES[category])).toBeVisible();
    }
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
