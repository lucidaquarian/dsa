import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createArraySnapshot } from '@/engine/reducers/array';
import { ArrayRenderer } from '@/renderers/ArrayRenderer';

const W = 800;
const H = 400;

/** Bar geometry in draw order, read back off the rendered style. */
function bars(): { top: number; height: number; bottom: number }[] {
  return screen.getAllByTestId('bar').map((el) => {
    const top = Number.parseFloat(el.style.top);
    const height = Number.parseFloat(el.style.height);
    return { top, height, bottom: top + height };
  });
}

function draw(values: number[]): void {
  render(
    <ArrayRenderer snapshot={createArraySnapshot(values)} event={null} width={W} height={H} />,
  );
}

describe('array bars measure signed values', () => {
  it('draws a larger positive value taller, as before', () => {
    draw([1, 5, 3]);
    const [one, five, three] = bars();
    if (!one || !five || !three) throw new Error('expected three bars');
    expect(five.height).toBeGreaterThan(three.height);
    expect(three.height).toBeGreaterThan(one.height);
  });

  it('gives every all-positive bar the same foot, so nothing moved for existing pages', () => {
    draw([3, 9, 1, 7]);
    const feet = new Set(bars().map((b) => Math.round(b.bottom)));
    expect(feet.size).toBe(1);
    // No baseline is drawn when there is nothing below zero.
    expect(screen.queryByTestId('zero-line')).toBeNull();
  });

  it('never lets a negative value rise above the positives', () => {
    // The defect this guards. Scaling by magnitude drew -17 as a tall bar standing on the floor
    // beside the positives, so on Kadane's maximum subarray — a page about negative runs dragging
    // a total down — the negatives were among the tallest things on the chart. A long bar for -17
    // is right; it is further from zero. What was wrong is that it pointed *up*.
    draw([7, -17, 8, 12]);
    const line = screen.getByTestId('zero-line');
    const baseline = Number.parseFloat(line.style.top);
    const [seven, minusSeventeen, eight, twelve] = bars();
    if (!seven || !minusSeventeen || !eight || !twelve) throw new Error('expected four bars');
    // Every positive occupies the space above the line, and the negative none of it.
    for (const positive of [seven, eight, twelve]) {
      expect(positive.top).toBeLessThan(baseline);
      expect(minusSeventeen.top).toBeGreaterThanOrEqual(positive.bottom - 0.5);
    }
    // The tallest thing above the line is the largest value, not the most negative one.
    expect(twelve.top).toBeLessThan(seven.top);
    expect(twelve.top).toBeLessThan(eight.top);
  });

  it('hangs negatives below the baseline and stands positives on it', () => {
    draw([4, -6, 2]);
    const line = screen.getByTestId('zero-line');
    const baseline = Number.parseFloat(line.style.top);
    const [four, minusSix, two] = bars();
    if (!four || !minusSix || !two) throw new Error('expected three bars');
    // Positives rest their foot on the line; the negative starts there and drops.
    expect(Math.round(four.bottom)).toBe(Math.round(baseline));
    expect(Math.round(two.bottom)).toBe(Math.round(baseline));
    expect(Math.round(minusSix.top)).toBe(Math.round(baseline));
    expect(minusSix.bottom).toBeGreaterThan(baseline);
    // The baseline sits inside the chart, not on its floor, once something is below zero.
    expect(baseline).toBeLessThan(H);
  });

  it('scales both directions against one span, so equal magnitudes match', () => {
    draw([10, -10]);
    const [pos, neg] = bars();
    if (!pos || !neg) throw new Error('expected two bars');
    expect(Math.round(pos.height)).toBe(Math.round(neg.height));
  });

  it('keeps every value label in one row rather than following its bar', () => {
    draw([9, -9, 3]);
    const labels = screen.getAllByText(/^-?\d+$/).map((el) => {
      const bar = el.parentElement;
      if (!bar) throw new Error('label outside a bar');
      return Number.parseFloat(bar.style.top) + Number.parseFloat(el.style.top);
    });
    expect(new Set(labels.map((y) => Math.round(y))).size).toBe(1);
  });
});
