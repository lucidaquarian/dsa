import { describe, expect, it } from 'vitest';
import { BACKDROP_STEP, BACKDROP_VALUES, backdropStill } from '@/components/SignInBackdrop';

/**
 * The frame behind the sign-in screen is the first thing a visitor sees of this product, and a
 * hand-drawn one is very easy to get subtly wrong — the review of the four candidate screens
 * caught exactly that in another of them, a settled tail drawn on the wrong side of the chart,
 * captioned with the name of an algorithm that settles on the other one.
 *
 * Reading it out of a real trace is what makes that impossible, and this is what holds the
 * reading to it. Every assertion below is a thing bubble sort guarantees about any frame; none
 * of them is about taste, and all of them would fail on a drawing.
 */
describe('the frame behind the door', () => {
  const still = backdropStill();

  it('is a frame at all', () => {
    expect(still).not.toBeNull();
    expect(still?.values).toHaveLength(BACKDROP_VALUES.length);
  });

  it('settles a suffix, never a prefix and never a hole in the middle', () => {
    if (!still) throw new Error('no still');
    const sorted = [...still.sorted].sort((a, b) => a - b);
    expect(sorted.length).toBeGreaterThan(0);
    // Bubble sort carries the largest value to the right on each pass, so what is settled is
    // always a run that reaches the last index.
    expect(sorted[sorted.length - 1]).toBe(still.values.length - 1);
    for (let i = 1; i < sorted.length; i++) {
      expect(sorted[i]).toBe((sorted[i - 1] ?? -1) + 1);
    }
  });

  it('leaves nothing unsorted that is larger than the settled tail', () => {
    if (!still) throw new Error('no still');
    const tail = [...still.sorted].map((i) => still.values[i] ?? 0);
    const rest = still.values.filter((_, i) => !still.sorted.has(i));
    expect(Math.max(...rest)).toBeLessThanOrEqual(Math.min(...tail));
  });

  it('draws the settled tail ascending, the way the chart claims', () => {
    if (!still) throw new Error('no still');
    const sorted = [...still.sorted].sort((a, b) => a - b);
    const heights = sorted.map((i) => still.values[i] ?? 0);
    for (let i = 1; i < heights.length; i++) {
      expect(heights[i]).toBeGreaterThanOrEqual(heights[i - 1] ?? 0);
    }
  });

  it('acts on one adjacent pair, outside the tail', () => {
    if (!still) throw new Error('no still');
    const active = [...still.active].sort((a, b) => a - b);
    expect(active).toHaveLength(2);
    expect(active[1]).toBe((active[0] ?? 0) + 1);
    for (const i of active) expect(still.sorted.has(i)).toBe(false);
  });

  it('takes the colour from the event rather than from taste', () => {
    if (!still) throw new Error('no still');
    // Amber means a value in flight and blue means a comparison, on this screen and on all 299
    // pages. The still is a swap, so it has to be the amber one.
    expect(still.activeToken).toBe('var(--color-state-swap)');
  });

  it('keeps the pair clear of the tail, so the card cannot hide both', () => {
    if (!still) throw new Error('no still');
    const lastActive = Math.max(...still.active);
    const tailStart = Math.min(...still.sorted);
    expect(tailStart - lastActive).toBeGreaterThanOrEqual(2);
  });

  it('is far enough in to look like work already done', () => {
    if (!still) throw new Error('no still');
    expect(still.sorted.size).toBeGreaterThanOrEqual(8);
    expect(still.step).toBe(BACKDROP_STEP + 1);
    expect(still.total).toBeGreaterThan(still.step);
  });
});
