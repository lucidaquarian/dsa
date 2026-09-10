import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '@/App';
import { registry } from '@/algorithms';
import { CURRICULUM, curriculumOrder, nextInCurriculum, stageOf } from '@/engine/curriculum';

describe('curriculum page', () => {
  it('lists every stage in order under its level, with links to every page', () => {
    render(<App initialPath="/curriculum" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Curriculum' })).toBeInTheDocument();
    // The sidebar has headings of its own, so only the page's own headings count.
    const page = within(screen.getByRole('main'));
    const stages = page.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(stages).toEqual(CURRICULUM.map((s) => s.title));
    expect(page.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Beginner',
      'Intermediate',
      'Advanced',
    ]);
    const first = CURRICULUM[0];
    if (!first) throw new Error('no stages');
    const card = document.getElementById(first.id);
    expect(card).not.toBeNull();
    if (!card) return;
    const names = within(card)
      .getAllByRole('listitem')
      .map((li) => within(li).getByRole('link').textContent);
    for (const id of first.algorithms) {
      expect(names.some((n) => n?.includes(registry.byId(id)?.name ?? ''))).toBe(true);
    }
    expect(within(card).getAllByRole('link')[0]).toHaveAttribute('href', '/sorting/bubble-sort');
  });

  it('names the stages to read before one that has prerequisites', () => {
    render(<App initialPath="/curriculum" />);
    const card = document.getElementById('shortest-paths');
    // Each title is its own chip: several stage titles contain "and", so a sentence would be ambiguous.
    expect(card?.textContent).toContain(
      'Read first:Graph traversalHeaps and priority queuesDynamic programming',
    );
    expect(document.getElementById('first-sorts')?.textContent).not.toContain('Read first');
  });

  it('scrolls to the stage named in the fragment', () => {
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
      scrolled.push(this.id);
    };
    render(<App initialPath="/curriculum#heaps" />);
    expect(scrolled).toContain('heaps');
    expect(document.activeElement).toBe(document.getElementById('heaps'));
  });

  it('links to the first page of the whole order', () => {
    render(<App initialPath="/curriculum" />);
    const start = registry.byId(curriculumOrder()[0] ?? '');
    expect(screen.getByRole('link', { name: `Start with ${start?.name ?? ''}` })).toHaveAttribute(
      'href',
      '/sorting/bubble-sort',
    );
  });

  it('puts each algorithm page in its stage and points at the next page', async () => {
    render(<App initialPath="/sorting/selection-sort?seed=2" />);
    await screen.findByRole('heading', { name: 'Selection sort' });
    // The header pill carries the page's place in its stage, not the stage's title: "Stage 1"
    // alone never said how much of it was left, and the title is already the link's tooltip.
    expect(screen.getByRole('link', { name: 'Stage 1 · 3 of 3' })).toHaveAttribute(
      'href',
      '/curriculum#first-sorts',
    );
    // Which page comes next is the curriculum's business, not this test's: pinning the name here
    // churned when a stage was inserted after the sorts. What the page owes is a link to whatever
    // the curriculum says is next, pointing at that page's own route.
    const next = nextInCurriculum('selection-sort');
    expect(next, 'selection sort has a next page').toBeDefined();
    const meta = next === undefined ? undefined : registry.byId(next);
    expect(meta, `${String(next)} is a real page`).toBeDefined();
    expect(screen.getByRole('link', { name: /^Next: / })).toHaveAttribute(
      'href',
      `/${String(meta?.category)}/${String(next)}`,
    );
  });

  it('offers no next link on the last page of the order', async () => {
    // Derived rather than named: which page is last changes whenever the string stage grows.
    const last = curriculumOrder().at(-1) ?? '';
    const meta = registry.byId(last);
    render(<App initialPath={`/${meta?.category ?? ''}/${last}?seed=2`} />);
    await screen.findByRole('heading', { name: meta?.name ?? '' });
    expect(screen.getByRole('link', { name: /^Stage \d+ · \d+ of \d+$/ })).toHaveAttribute(
      'href',
      `/curriculum#${stageOf(last)?.id ?? ''}`,
    );
    expect(screen.queryByRole('link', { name: /^Next: / })).not.toBeInTheDocument();
  });

  it('offers a next link on a page that used to be last', async () => {
    render(<App initialPath="/string/kmp?seed=2" />);
    await screen.findByRole('heading', { name: 'Knuth-Morris-Pratt' });
    expect(screen.getByRole('link', { name: /^Next: Z-algorithm/ })).toBeInTheDocument();
  });
});
