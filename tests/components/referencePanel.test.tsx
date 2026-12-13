import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/App';
import { resetReferencePanel } from '@/hooks/useReferencePanel';

/**
 * Whether the panel stays as it was left.
 *
 * `AlgorithmPage` renders 'Loading…' in place of the whole step card while the next trace is
 * built, so anything the panel holds in `useState` is lost the moment a reader moves to another
 * algorithm. Putting the panel away to watch the drawing, then walking the curriculum, meant
 * putting it away again on every page — the preference reasserted against the reader a few
 * hundred times through the catalogue.
 */
const bubbleSort = async () => {
  render(<App initialPath="/sorting/bubble-sort" />);
  await waitFor(() => {
    expect(screen.getByTestId('reference-panel')).toBeInTheDocument();
  });
  return screen.getByTestId('reference-panel');
};

const selectedTab = () =>
  screen
    .getAllByRole('tab')
    .find((t) => t.getAttribute('aria-selected') === 'true')
    ?.textContent?.trim() ?? null;

beforeEach(() => {
  localStorage.clear();
  resetReferencePanel();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  resetReferencePanel();
});

describe('the reference panel, between pages', () => {
  it('opens on the listing when nothing has been chosen', async () => {
    await bubbleSort();
    expect(selectedTab()).toBe('Code');
  });

  it('is still put away after the page it was put away on is left', async () => {
    const panel = await bubbleSort();
    fireEvent.click(within(panel).getByTestId('reference-hide'));
    expect(screen.queryByTestId('reference-panel')).toBeNull();

    // A second page, mounted from nothing, the way a move through the curriculum arrives.
    cleanup();
    resetReferencePanel();
    render(<App initialPath="/sorting/insertion-sort" />);
    await waitFor(() => {
      expect(screen.getByTestId('reference-show')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('reference-panel')).toBeNull();
  });

  it('is still on the tab it was left on', async () => {
    const panel = await bubbleSort();
    fireEvent.click(within(panel).getByRole('tab', { name: 'Input' }));
    expect(selectedTab()).toBe('Input');

    cleanup();
    resetReferencePanel();
    render(<App initialPath="/sorting/insertion-sort" />);
    await waitFor(() => {
      expect(screen.getByTestId('reference-panel')).toBeInTheDocument();
    });
    expect(selectedTab()).toBe('Input');
  });

  it('brings the panel back when a tab is chosen on a panel that is away', async () => {
    const panel = await bubbleSort();
    fireEvent.click(within(panel).getByTestId('reference-hide'));
    fireEvent.click(screen.getByTestId('reference-show'));
    expect(screen.getByTestId('reference-panel')).toBeInTheDocument();
  });

  it('ignores a stored tab that is not one of the three', async () => {
    // Whatever is in storage was put there by an older build or by hand; a panel on a tab that
    // does not exist renders no tabpanel at all, which is worse than the default.
    localStorage.setItem('algogarden.reference', 'open,explainer-v2');
    resetReferencePanel();
    await bubbleSort();
    expect(selectedTab()).toBe('Code');
  });

  it('still opens and closes when storage cannot be written', async () => {
    // Safari's private mode, or cookies switched off. The remembering is what is lost, not the
    // control: a panel that will not close because a write threw is the worse failure.
    const denied = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    try {
      const panel = await bubbleSort();
      fireEvent.click(within(panel).getByTestId('reference-hide'));
      expect(screen.queryByTestId('reference-panel')).toBeNull();
      fireEvent.click(screen.getByTestId('reference-show'));
      expect(screen.getByTestId('reference-panel')).toBeInTheDocument();
    } finally {
      denied.mockRestore();
    }
  });
});
