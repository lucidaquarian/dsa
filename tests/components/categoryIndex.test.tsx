import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '@/App';
import { registry } from '@/algorithms';
import { bubbleSort } from '@/algorithms/sorting/bubbleSort';
import { PREVIEW_STEP, PREVIEW_VALUES } from '@/components/HomePreview';
import { recordProgress, resetProgress } from '@/engine/progress';
import { CATEGORY_LABELS, CATEGORY_SUMMARIES, sourceLines } from '@/engine/registry';

/**
 * A home page card carries a count — "Graphs, 60 algorithms". It used to open one of the sixty,
 * whichever registration order put first, because nothing listed a category; the rest were
 * reachable only by finding that section in the sidebar. So the card advertised an index and
 * delivered a page, and its summary and its destination could disagree outright: "Mathematics:
 * primes, factors and modular arithmetic" landed on Karatsuba multiplication.
 */
describe('a category card and the page behind it', () => {
  it('links to the index rather than to one algorithm', () => {
    render(<App initialPath="/" />);
    const main = screen.getByRole('main');
    const card = within(main).getByRole('link', { name: /^Graphs/ });
    expect(card).toHaveAttribute('href', '/graph');
  });

  it('delivers exactly the number of algorithms the card promises, for every category', () => {
    for (const { category, algorithms } of registry.byCategory()) {
      const { unmount } = render(<App initialPath={`/${category}`} />);
      const main = screen.getByRole('main');
      expect(within(main).getByRole('heading', { level: 1 })).toHaveTextContent(
        CATEGORY_LABELS[category],
      );
      const listed = within(main).getAllByRole('listitem');
      expect(listed).toHaveLength(algorithms.length);
      // Each row goes to a real page in that category, not to a neighbour's.
      for (const a of algorithms) {
        expect(within(main).getByRole('link', { name: a.name })).toHaveAttribute(
          'href',
          `/${category}/${a.id}`,
        );
      }
      unmount();
    }
  });

  it('says what the category is about, in the same words as the card', () => {
    render(<App initialPath="/maths" />);
    const main = screen.getByRole('main');
    expect(within(main).getByText(new RegExp(CATEGORY_SUMMARIES.maths))).toBeInTheDocument();
    expect(within(main).getByText(/14 algorithms/)).toBeInTheDocument();
  });

  it('opens that section of the sidebar, so the index and the list agree', () => {
    render(<App initialPath="/heap" />);
    fireEvent.click(screen.getByRole('button', { name: 'Browse' }));
    const nav = screen.getByRole('navigation', { name: 'Algorithms' });
    expect(within(nav).getByRole('button', { name: /^Heaps/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('does not swallow the static routes that sit beside it', () => {
    // `:category` and `race` are siblings; react-router ranks the static segment higher, but a
    // regression here would silently turn a working page into "No such category".
    render(<App initialPath="/race" />);
    expect(screen.queryByText(/No such category/)).toBeNull();
  });

  it('says so plainly when the path is not a category at all', () => {
    render(<App initialPath="/nonsense" />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('No such category');
    expect(screen.getByRole('link', { name: /Back to the categories/ })).toHaveAttribute(
      'href',
      '/',
    );
  });
});

describe('the home page', () => {
  it('gives every category a heading, under the page title', () => {
    render(<App initialPath="/" />);
    const main = screen.getByRole('main');
    const headings = within(main).getAllByRole('heading');
    expect(headings[0]?.tagName).toBe('H1');
    // The catalogue is one section now that three topics are featured ahead of the rest, so the
    // outline is h1, then "Topics", then a heading per category under it — and heading
    // navigation still walks all seventeen.
    const h2s = headings.filter((h) => h.tagName === 'H2');
    expect(h2s.map((h) => h.textContent)).toEqual(['Topics']);
    const h3s = headings.filter((h) => h.tagName === 'H3');
    expect(h3s).toHaveLength(registry.byCategory().length);
  });

  it('gives the hero exactly one button, and it is the named algorithm', () => {
    render(<App initialPath="/" />);
    const main = screen.getByRole('main');
    // Four buttons of identical weight said nothing about where to begin. The design review
    // settled which one wins: the named algorithm you can be inside in one click, with the
    // curriculum and the two tools as text links beside it.
    const start = within(main).getByRole('link', { name: /^Start with/ });
    expect(start.className).toContain('btn-primary');
    for (const name of [/Follow the curriculum/, /Race the sorters/, /Draw a graph/]) {
      expect(within(main).getByRole('link', { name }).className).not.toContain('btn');
    }
  });

  it('counts the catalogue rather than quoting a number at it', () => {
    render(<App initialPath="/" />);
    const main = screen.getByRole('main');
    // The mock said "329 algorithms"; the catalogue holds 299. Counting it means the line
    // cannot go stale the next time a category grows. It used to be a tracked-out uppercase
    // eyebrow with a middle dot; it is a sentence now, and still counted rather than typed.
    const total = registry.all.length;
    expect(
      within(main).getByText(
        new RegExp(
          `${String(total)} algorithms across ${String(registry.byCategory().length)} topics`,
        ),
      ),
    ).toBeInTheDocument();
    expect(total).toBe(registry.byCategory().reduce((sum, g) => sum + g.algorithms.length, 0));
  });

  it('shows a real trace beside the promise, not a drawing of one', () => {
    render(<App initialPath="/" />);
    const preview = screen.getByRole('link', { name: 'Open bubble sort' });
    // The panel runs the catalogue's own bubble sort, so the code line it highlights has to be
    // a line of the source the algorithm page displays, and the sentence has to be the one the
    // engine wrote for that step — not copy invented for a mock.
    const trace = bubbleSort.run({ values: PREVIEW_VALUES });
    const event = trace.events[PREVIEW_STEP];
    if (!event?.line || event.message === undefined) throw new Error('expected a described step');
    const line = sourceLines(bubbleSort.source.ts)[event.line - 1];
    if (line === undefined) throw new Error('line out of range');
    expect(preview).toHaveTextContent(line.trim());
    expect(preview).toHaveTextContent(event.message);
    expect(preview).toHaveTextContent(
      `step ${String(PREVIEW_STEP + 1)} / ${String(trace.events.length)}`,
    );
  });

  it('picks a step worth showing: something settled, and a readable pair being compared', () => {
    // The panel is the product's promise in one picture, so the still has to earn its place.
    // An earlier candidate was perfectly honest and useless — the two bars it highlighted were
    // the shortest on the chart, so the comparison it was meant to show all but vanished.
    const trace = bubbleSort.run({ values: PREVIEW_VALUES });
    const snapshot = trace.snapshots[PREVIEW_STEP];
    const event = trace.events[PREVIEW_STEP];
    if (!snapshot || !event) throw new Error('step out of range');
    expect(snapshot.sorted.length).toBeGreaterThanOrEqual(2);
    expect(event.type).toBe('swap');
    if (event.type !== 'swap') throw new Error('unreachable');
    const pair = event.indices.map((i) => snapshot.elements[i]?.value ?? 0);
    expect(Math.max(...pair)).toBeGreaterThan(Math.max(...PREVIEW_VALUES) * 0.5);
  });
});

describe('the topic grid leads with three', () => {
  beforeEach(() => {
    localStorage.clear();
    resetProgress();
  });

  it('gives the featured cards a description and the rest a count', () => {
    render(<App initialPath="/" />);
    const main = screen.getByRole('main');
    const first = registry.byCategory()[0]?.category;
    if (first === undefined) throw new Error('expected a category');
    // Named by its own label rather than by an eyebrow: "Start here" sat on all three featured
    // cards at once, so it never said anything about which card you were looking at.
    const featured = within(main).getByRole('link', {
      name: new RegExp(CATEGORY_LABELS[first]),
    });
    expect(featured).toHaveTextContent(CATEGORY_SUMMARIES[first]);
    expect(featured).toHaveTextContent('0 done');
    // Everything past the third card is the compact row: a name and a count, no summary.
    const last = registry.byCategory().at(-1)?.category;
    if (last === undefined) throw new Error('expected a category');
    expect(
      within(main).getByRole('link', { name: new RegExp(CATEGORY_LABELS[last]) }),
    ).not.toHaveTextContent(CATEGORY_SUMMARIES[last]);
  });

  it('holds the progress bar back until something has been watched', () => {
    render(<App initialPath="/" />);
    expect(screen.queryByRole('progressbar', { name: 'Algorithms watched' })).toBeNull();
  });

  it('leads with a topic that has been started, and reports it', () => {
    recordProgress('kmp', 20, 100);
    render(<App initialPath="/" />);
    const main = screen.getByRole('main');
    // Every topic card carries its own count, which is what makes it a topic card now that the
    // eyebrow is gone. The preview link ("Open bubble sort") is not one and does not match.
    const cards = within(main).getAllByRole('link', { name: /algorithms/ });
    expect(cards[0]).toHaveTextContent(CATEGORY_LABELS.string);
    expect(cards[0]).toHaveTextContent('Continue');
  });
});
