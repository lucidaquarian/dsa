import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '@/App';
import { registry } from '@/algorithms';
import { recordProgress, resetProgress } from '@/engine/progress';
import type { Category } from '@/engine/registry';

/**
 * The sketch on a topic card, and what its colour says.
 *
 * The bar heights were always a per-topic signature, seeded off the category name so the eye has
 * something to tell two cards apart by. The colour was a three-tint cycle by index: it carried no
 * information, and it spent the accent blue on every third bar, which works against the rule
 * `src/index.css` states for that blue — reserved for the one primary action on a page, so the
 * sprout and the accent never compete. Now the watched share is grown in, and the sketch says
 * the same thing as the "3 of 31 watched" line beside it.
 */

/** The sketch for one topic, as a string: `G` for a grown bar, `.` for one still to come. */
function sketchOf(topic: Category): string {
  const el = screen.getAllByTestId('topic-sketch').find((n) => n.dataset.topic === topic);
  if (el === undefined) throw new Error(`no sketch for ${topic}`);
  return [...el.children]
    .map((bar) => ((bar as HTMLElement).style.background.includes('sprout') ? 'G' : '.'))
    .join('');
}

function watch(ids: readonly string[]): void {
  // `isWatched` wants `furthest >= total`, so a cursor short of the end is not a watched page.
  for (const id of ids) recordProgress(id, 100, 100);
}

const sortingIds = registry.all.filter((a) => a.category === 'sorting').map((a) => a.id);

describe('a topic sketch grows as the topic is watched', () => {
  beforeEach(() => {
    resetProgress();
  });

  it('is entirely ungrown before anything has been watched', () => {
    render(<App initialPath="/" />);
    const sketch = sketchOf('sorting');
    expect(sketch.length).toBeGreaterThan(0);
    expect(sketch).toBe('.'.repeat(sketch.length));
  });

  it('grows the share watched, rounded to the nearest bar', () => {
    const watched = 9;
    watch(sortingIds.slice(0, watched));
    render(<App initialPath="/" />);
    const sketch = sketchOf('sorting');
    // Computed from the data rather than hard-coded, so the pin survives a page being added to
    // the topic or the card being drawn with a different number of bars.
    const want = Math.round((watched / sortingIds.length) * sketch.length);
    expect(sketch.split('G').length - 1, sketch).toBe(want);
    expect(sketch).toBe('G'.repeat(want) + '.'.repeat(sketch.length - want));
  });

  it('shows a bar for a single watched page rather than staying blank', () => {
    // Rounding, not flooring: one of nineteen is 0.6 of a bar, and a sketch left entirely grey
    // would contradict the "1 of 19 watched" count printed beside it.
    watch(sortingIds.slice(0, 1));
    render(<App initialPath="/" />);
    expect(sketchOf('sorting')).toMatch(/^G\.*$/);
  });

  it('is fully grown once every page in the topic has been watched', () => {
    watch(sortingIds);
    render(<App initialPath="/" />);
    const sketch = sketchOf('sorting');
    expect(sketch).toBe('G'.repeat(sketch.length));
  });

  it('leaves the accent blue to the primary action, on every card', () => {
    watch(sortingIds.slice(0, 4));
    render(<App initialPath="/" />);
    const bars = screen
      .getAllByTestId('topic-sketch')
      .flatMap((el) => [...el.children])
      .map((bar) => (bar as HTMLElement).style.background);
    expect(bars.length).toBeGreaterThan(20);
    expect(bars.filter((b) => b.includes('accent'))).toEqual([]);
    // And every bar is one of the two the sketch is allowed to use.
    expect(bars.filter((b) => !b.includes('sprout') && !b.includes('state-muted'))).toEqual([]);
  });
});
