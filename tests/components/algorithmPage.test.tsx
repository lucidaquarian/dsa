import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/App';
import { resetProgress } from '@/engine/progress';
import { resetCoachMarks } from '@/hooks/useCoachMarks';
import { createArraySnapshot } from '@/engine/reducers/array';
import type { ArrayEvent } from '@/engine/trace';
import { ArrayRenderer } from '@/renderers/ArrayRenderer';

beforeEach(() => {
  localStorage.clear();
  resetProgress();
});

afterEach(() => {
  localStorage.clear();
  resetProgress();
});

async function openBubbleSort(): Promise<void> {
  render(<App initialPath="/sorting/bubble-sort?seed=2" />);
  await screen.findByRole('heading', { name: 'Bubble sort' });
}

describe('the algorithm page header says where you are', () => {
  it('offers a breadcrumb up to the topic and the catalogue', async () => {
    await openBubbleSort();
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(crumbs).getByRole('link', { name: 'Topics' })).toHaveAttribute('href', '/');
    expect(within(crumbs).getByRole('link', { name: 'Sorting' })).toHaveAttribute(
      'href',
      '/sorting',
    );
  });

  it('keeps the shortcut list behind one button, and announces the keys either way', async () => {
    await openBubbleSort();
    // The keys work whether or not the panel has been opened, so the sentence is always present.
    expect(screen.getByText(/space plays or pauses/i)).toBeInTheDocument();
    const help = screen.getByRole('button', { name: 'Keyboard shortcuts' });
    expect(help).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Play or pause')).toBeNull();
    fireEvent.click(help);
    expect(help).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Play or pause')).toBeInTheDocument();
  });

  it('closes the shortcut panel on Escape without also driving the playback', async () => {
    await openBubbleSort();
    const help = screen.getByRole('button', { name: 'Keyboard shortcuts' });
    fireEvent.click(help);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(help).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByTestId('step-counter')).toHaveTextContent(/^Step 0 of \d+$/);
  });

  it('links the stage pill at the curriculum, and the foot of the rail at the next page', async () => {
    await openBubbleSort();
    expect(screen.getByRole('link', { name: 'Stage 1 · 1 of 3' })).toHaveAttribute(
      'href',
      '/curriculum#first-sorts',
    );
    const nav = screen.getByRole('navigation', { name: 'Curriculum' });
    expect(within(nav).getByRole('link', { name: /^Next: Insertion sort/ })).toHaveAttribute(
      'href',
      '/sorting/insertion-sort',
    );
  });
});

describe('the canvas carries its own key', () => {
  it('names the states this algorithm reaches, and no others', async () => {
    await openBubbleSort();
    const legend = screen.getByTestId('canvas-legend');
    expect(within(legend).getByText('Comparing')).toBeInTheDocument();
    expect(within(legend).getByText('Settled')).toBeInTheDocument();
    expect(within(legend).getByText('Unsorted')).toBeInTheDocument();
    expect(within(legend).queryByText('On the path')).toBeNull();
  });

  it('puts the settled cap on the swatch that explains it', async () => {
    // Otherwise the key accounts for a colour and leaves the mark on the bars unexplained.
    await openBubbleSort();
    expect(
      within(screen.getByTestId('canvas-legend')).getByTestId('legend-settled-cap'),
    ).toBeInTheDocument();
  });
});

/**
 * The chart's own furniture is asserted against the renderer rather than the page: the canvas
 * measures its container, and in jsdom that container has no size, so nothing is drawn at all.
 */
describe('the chart furniture', () => {
  const draw = (event: ArrayEvent | null) => {
    render(
      <ArrayRenderer
        snapshot={createArraySnapshot([5, 2, 9, 1])}
        event={event}
        width={800}
        height={400}
      />,
    );
  };

  it('gives the bars a floor and gridlines to be measured against', () => {
    draw(null);
    expect(screen.getByTestId('chart-floor')).toBeInTheDocument();
    expect(screen.getByTestId('chart-grid')).toBeInTheDocument();
  });

  it('marks exactly the indices the current step touched', () => {
    draw({ type: 'compare', indices: [0, 1] });
    expect(screen.getAllByTestId('compare-mark')).toHaveLength(2);
  });

  it('marks nothing when the step is not about any particular index', () => {
    draw({ type: 'note', text: 'starting' });
    expect(screen.queryAllByTestId('compare-mark')).toHaveLength(0);
  });

  it('caps a settled bar, so colour is not the only thing saying it is settled', () => {
    // Amber against lime is ΔE 46 for normal vision and about 6 for a red-green dichromat, who
    // sees both as olive. On a sorting page those are the two states the legend promises you
    // can tell apart, so the cap is what actually does the telling.
    const snapshot = createArraySnapshot([5, 2, 9, 1]);
    render(
      <ArrayRenderer
        snapshot={{ ...snapshot, sorted: [2, 3] }}
        event={null}
        width={800}
        height={400}
      />,
    );
    const bars = screen.getAllByTestId('bar');
    expect(bars.filter((b) => b.dataset.state === 'sorted')).toHaveLength(2);
    expect(screen.getAllByTestId('settled-cap')).toHaveLength(2);
  });

  it('caps nothing while nothing has settled', () => {
    draw(null);
    expect(screen.queryAllByTestId('settled-cap')).toHaveLength(0);
  });
});

describe('progress', () => {
  it('remembers a page once it has been watched to the end', async () => {
    await openBubbleSort();
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    // The sidebar reads the same record back, so the tick is proof it was stored.
    const sorting = screen.getByRole('button', { name: /^Sorting/ });
    expect(within(sorting.parentElement ?? sorting).queryByTestId('watched-tick')).not.toBeNull();
  });
});

describe('the first visit', () => {
  beforeEach(() => {
    localStorage.removeItem('algogarden.coached');
    resetCoachMarks();
  });

  afterEach(() => {
    localStorage.setItem('algogarden.coached', '1');
    resetCoachMarks();
    localStorage.setItem('algogarden.coached', '1');
  });

  it('teaches two things, in order, and then stops', async () => {
    await openBubbleSort();
    expect(screen.getByTestId('coach-mark-1')).toHaveTextContent('Press play, or tap Space');
    expect(screen.queryByTestId('coach-mark-2')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.queryByTestId('coach-mark-1')).toBeNull();
    expect(screen.getByTestId('coach-mark-2')).toHaveTextContent('Read along as it runs');
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(screen.queryByTestId('coach-mark-2')).toBeNull();
  });

  it('never shows them again once dismissed', async () => {
    await openBubbleSort();
    fireEvent.click(screen.getByRole('button', { name: 'Skip tips' }));
    expect(screen.queryByTestId('coach-mark-1')).toBeNull();
    cleanup();
    await openBubbleSort();
    expect(screen.queryByTestId('coach-mark-1')).toBeNull();
  });

  it('stays out of the way when storage cannot remember the dismissal', async () => {
    // A visitor who cannot be remembered would otherwise be taught the same two things on every
    // page of the catalogue, which is worse than never being taught them at all.
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage is off');
    });
    resetCoachMarks();
    await openBubbleSort();
    expect(screen.queryByTestId('coach-mark-1')).toBeNull();
    getItem.mockRestore();
  });
});
