import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '@/App';
import { registry } from '@/algorithms';
import { CATEGORY_LABELS, CATEGORY_SUMMARIES } from '@/engine/registry';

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
    // Seventeen categories, each its own `h2`, so heading navigation walks the catalogue.
    const h2s = headings.filter((h) => h.tagName === 'H2');
    expect(h2s).toHaveLength(registry.byCategory().length);
  });

  it('leads with the curriculum and keeps the tools out of the button row', () => {
    render(<App initialPath="/" />);
    const main = screen.getByRole('main');
    const curriculum = within(main).getByRole('link', { name: /Follow the curriculum/ });
    const quick = within(main).getByRole('link', { name: /^Start with/ });
    // One primary, one secondary: four buttons of identical weight said nothing about where
    // to begin.
    expect(curriculum.className).toContain('btn-primary');
    expect(quick.className).not.toContain('btn-primary');
    expect(within(main).getByRole('link', { name: /Race the sorting/ }).className).not.toContain(
      'btn',
    );
  });
});
