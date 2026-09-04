import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateSortInput, sortInputSchema } from './input';
import type { SortInput } from './types';

const source = `function cocktailSort(a: number[]): number[] {
  let lo = 0, hi = a.length - 1, swapped = true;
  while (swapped && lo < hi) {
    swapped = false;
    for (let i = lo; i < hi; i++)             // forwards: carry the largest up
      if (a[i] > a[i + 1]) { [a[i], a[i + 1]] = [a[i + 1], a[i]]; swapped = true; }
    hi--;
    for (let i = hi; i > lo; i--)             // backwards: carry the smallest down
      if (a[i - 1] > a[i]) { [a[i - 1], a[i]] = [a[i], a[i - 1]]; swapped = true; }
    lo++;
  }
  return a;
}
`;

export const cocktailSort = defineAlgorithm({
  id: 'cocktail-sort',
  name: 'Cocktail shaker sort',
  category: 'sorting',
  structure: 'array',
  complexity: {
    time: { best: 'O(n)', average: 'O(n²)', worst: 'O(n²)' },
    space: 'O(1)',
  },
  tags: ['comparison', 'stable', 'in-place', 'adaptive', 'bidirectional'],
  source: { ts: source },
  inputSchema: sortInputSchema({ default: 14, max: 40 }),
  generateInput: (seed) => generateSortInput(seed, 14),
  run(input: SortInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    let lo = 0;
    let hi = n - 1;
    let swapped = true;
    let comparisons = 0;
    let swaps = 0;
    const settled: number[] = [];

    t.line(2)
      .say(
        'Bubble sort only ever sweeps left to right, so a large value near the front rides all ' +
          'the way up in one pass, but a small value near the back creeps down by one place per ' +
          'pass. Those stragglers are what make bubble sort slow. Sweeping both ways fixes them.',
      )
      .note('start');

    while (swapped && lo < hi) {
      swapped = false;
      t.line(5)
        .say(`Sweep up through ${String(lo)}–${String(hi)}, carrying the largest value with it.`)
        .range('active', lo, hi);
      for (let i = lo; i < hi; i++) {
        comparisons++;
        t.line(6)
          .say(`Compare ${String(t.get(i))} and ${String(t.get(i + 1))}.`)
          .compare(i, i + 1);
        if (t.get(i) > t.get(i + 1)) {
          t.swap(i, i + 1);
          swaps++;
          swapped = true;
        }
      }
      settled.push(hi);
      t.markSorted([hi]);
      hi--;
      t.auxiliary('work', 'map', { comparisons, swaps, settled: settled.length });
      if (lo >= hi) break;

      t.line(8)
        .say(
          `Now sweep back down through ${String(lo)}–${String(hi)}. This is the half bubble ` +
            'sort never does, and it is where the small stragglers get home.',
        )
        .range('active', lo, hi);
      for (let i = hi; i > lo; i--) {
        comparisons++;
        t.line(9)
          .say(`Compare ${String(t.get(i - 1))} and ${String(t.get(i))}.`)
          .compare(i - 1, i);
        if (t.get(i - 1) > t.get(i)) {
          t.swap(i - 1, i);
          swaps++;
          swapped = true;
        }
      }
      settled.push(lo);
      t.markSorted([lo]);
      lo++;
      t.auxiliary('work', 'map', { comparisons, swaps, settled: settled.length });
    }

    t.line(12)
      .say(
        swapped
          ? `Sorted in ${String(comparisons)} comparisons and ${String(swaps)} swaps. Each ` +
              'round settles a value at both ends, so the active stretch shrinks twice as fast ' +
              'as bubble sort narrows it.'
          : `A whole round passed without a single swap, so the array is in order. That took ` +
              `${String(comparisons)} comparisons and ${String(swaps)} swaps.`,
      )
      .markSorted(Array.from({ length: n }, (_, i) => i));
    t.highlight([], 'compare');
    t.line(12).auxiliary('work', 'map', { comparisons, swaps, 'of values': n });
    return t.finish();
  },
});
