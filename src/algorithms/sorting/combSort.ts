import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateSortInput, sortInputSchema } from './input';
import type { SortInput } from './types';

const source = `function combSort(a: number[]): number[] {
  let gap = a.length, swapped = true;
  while (gap > 1 || swapped) {
    gap = Math.max(1, Math.floor(gap / 1.3));   // 1.3 is the shrink factor that works
    swapped = false;
    for (let i = 0; i + gap < a.length; i++)
      if (a[i] > a[i + gap]) {
        [a[i], a[i + gap]] = [a[i + gap], a[i]];
        swapped = true;
      }
  }
  return a;
}
`;

export const combSort = defineAlgorithm({
  id: 'comb-sort',
  name: 'Comb sort',
  category: 'sorting',
  structure: 'array',
  complexity: {
    time: { best: 'O(n log n)', average: 'O(n²/2^p)', worst: 'O(n²)' },
    space: 'O(1)',
  },
  tags: ['comparison', 'in-place', 'unstable', 'gap-sequence'],
  source: { ts: source },
  inputSchema: sortInputSchema({ default: 14, max: 40 }),
  generateInput: (seed) => generateSortInput(seed, 14),
  run(input: SortInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    let gap = n;
    let swapped = true;
    let comparisons = 0;
    let swaps = 0;
    let passes = 0;

    t.line(2)
      .say(
        'Bubble sort is slow because of turtles: small values near the end, which move only ' +
          'one place per pass. Comb sort is bubble sort with a gap that starts wide and shrinks ' +
          '— a wide gap moves a turtle a long way in a single swap, and by the time the gap is ' +
          '1 there are none left.',
      )
      .note('start');

    while (gap > 1 || swapped) {
      gap = Math.max(1, Math.floor(gap / 1.3));
      swapped = false;
      passes++;
      t.line(4)
        .say(
          gap === 1
            ? 'The gap has shrunk to 1, so this pass is ordinary bubble sort — but on an array ' +
                'the wide gaps already tidied.'
            : `Shrink the gap to ${String(gap)} and compare every pair that far apart.`,
        )
        .phase(`gap ${String(gap)}`);

      for (let i = 0; i + gap < n; i++) {
        comparisons++;
        t.line(6)
          .say(
            `Compare ${String(t.get(i))} at ${String(i)} with ${String(t.get(i + gap))} at ` +
              `${String(i + gap)}.`,
          )
          .compare(i, i + gap);
        if (t.get(i) > t.get(i + gap)) {
          t.line(8)
            .say(`Out of order across the gap, so swap them ${String(gap)} apart.`)
            .swap(i, i + gap);
          swaps++;
          swapped = true;
        }
      }
      t.auxiliary('work', 'map', { gap, passes, comparisons, swaps });
    }

    t.line(12)
      .say(
        `Sorted in ${String(passes)} passes, ${String(comparisons)} comparisons and ` +
          `${String(swaps)} swaps. The loop only ends when a gap of 1 completes with nothing ` +
          'to swap — the shrinking alone does not guarantee order, so that final clean pass is ' +
          'what actually proves it.',
      )
      .markSorted(Array.from({ length: n }, (_, i) => i));
    t.highlight([], 'compare');
    t.line(12).auxiliary('work', 'map', { gap, passes, comparisons, swaps, 'of values': n });
    return t.finish();
  },
});
