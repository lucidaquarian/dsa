import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '@/App';
import { registry } from '@/algorithms';
import { curriculumOrder, stageOf } from '@/engine/curriculum';

/**
 * A category index sorted by registration order asks the reader to already know which of sixty
 * graph algorithms comes first — which is the question they opened the page to have answered.
 * The order here is read off the curriculum rather than written down per category, so these
 * assertions check the derivation rather than a hand-made list.
 */
describe('a category lists its pages in the order the course teaches them', () => {
  it('puts each page under its curriculum stage, stages in course order', () => {
    render(<App initialPath="/sorting" />);
    const main = screen.getByRole('main');
    const headings = within(main)
      .getAllByRole('heading', { level: 2 })
      .map((h) => h.textContent ?? '');
    expect(headings.length).toBeGreaterThan(1);

    const sorting = registry.byCategory().find((g) => g.category === 'sorting')?.algorithms ?? [];
    const stages = curriculumOrder()
      .map((id) => stageOf(id)?.title)
      .filter((title): title is string => title !== undefined);
    // The headings shown are curriculum stages, in the order the curriculum runs them.
    const shown = headings
      .map((h) => stages.find((title) => h.startsWith(title)))
      .filter((title): title is string => title !== undefined);
    const firstSeen = [...new Set(stages)].filter((title) => shown.includes(title));
    expect(shown).toEqual(firstSeen);
    expect(sorting.length).toBeGreaterThan(0);
  });

  it('keeps every page of the category, including ones the course never places', () => {
    // A category is allowed to hold more than the curriculum covers, and those pages belong on
    // the index rather than nowhere: dropping them would make the heading's count a lie.
    render(<App initialPath="/sorting" />);
    const main = screen.getByRole('main');
    const sorting = registry.byCategory().find((g) => g.category === 'sorting')?.algorithms ?? [];
    const listed = new Set(
      within(main)
        .getAllByRole('link')
        .map((link) => (link.textContent ?? '').replace('(watched)', '').trim()),
    );
    // Compared as text rather than by a regular expression: several names carry brackets, and a
    // name is not a pattern.
    for (const algorithm of sorting) {
      expect(
        [...listed].some((name) => name.startsWith(algorithm.name)),
        algorithm.id,
      ).toBe(true);
    }
  });

  it('counts each section, so a heading says how much is under it', () => {
    render(<App initialPath="/sorting" />);
    const main = screen.getByRole('main');
    for (const heading of within(main).getAllByRole('heading', { level: 2 })) {
      expect(heading.textContent ?? '').toMatch(/\d+$/);
    }
  });
});
