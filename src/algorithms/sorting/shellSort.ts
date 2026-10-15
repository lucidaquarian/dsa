import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateSortInput, sortInputSchema } from './input';
import type { SortInput } from './types';

const source = `function shellSort(a: number[]): number[] {
  const n = a.length;
  for (let gap = n >> 1; gap > 0; gap >>= 1) {
    for (let i = gap; i < n; i++) {           // insertion sort, but stepping by gap
      const v = a[i];
      let j = i;
      while (j >= gap && a[j - gap] > v) {
        a[j] = a[j - gap];                    // shift a whole gap at a time
        j -= gap;
      }
      a[j] = v;
    }
  }
  return a;
}
`;

export const shellSort = defineAlgorithm({
  id: 'shell-sort',
  name: 'Shell sort',
  category: 'sorting',
  structure: 'array',
  complexity: {
    time: { best: 'O(n log n)', average: 'O(n^1.25)', worst: 'O(n²)' },
    space: 'O(1)',
  },
  tags: ['comparison', 'in-place', 'unstable', 'gap-sequence', 'adaptive'],
  source: { ts: source },
  inputSchema: sortInputSchema({ default: 14, max: 40 }),
  generateInput: (seed) => generateSortInput(seed, 14),
  run(input: SortInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    let shifts = 0;
    let comparisons = 0;

    t.line(2)
      .say(
        'Insertion sort moves a value one place at a time, so a small value stranded at the ' +
          'far right has to be carried the whole way. Shell sort fixes that first: it runs ' +
          'insertion sort on values a wide gap apart, so one move covers a lot of ground, then ' +
          'narrows the gap until it is 1 and the array is nearly sorted already.',
      )
      .note('start');

    for (let gap = n >> 1; gap > 0; gap >>= 1) {
      t.line(3)
        .say(
          gap === 1
            ? 'Gap of 1: this is plain insertion sort — but on an array where nothing is far ' +
                'from home any more, which is the case insertion sort is fastest on.'
            : `Gap of ${String(gap)}: sort the values ${String(gap)} apart, as if they were ` +
                'separate lists interleaved through the array.',
        )
        .phase(`gap ${String(gap)}`);

      for (let i = gap; i < n; i++) {
        const v = t.get(i);
        let j = i;
        // the chain this value belongs to, so the interleaved list it is joining is visible
        const chain: number[] = [];
        for (let k = i % gap; k <= i; k += gap) chain.push(k);
        t.line(4)
          .say(`Place ${String(v)} into its chain.`)
          .highlight(chain, 'path');
        t.pointer('i', i);

        while (j >= gap) {
          const above = t.get(j - gap);
          comparisons++;
          t.line(7)
            .say(`Is ${String(above)}, ${String(gap)} back, above ${String(v)}?`)
            .compare(j - gap, j);
          if (above <= v) break;
          t.line(8)
            .say(
              `It is, so shift it up ${String(gap)} ${gap === 1 ? 'place' : 'places'} and keep ` +
                'looking further back along the chain.',
            )
            .highlight([j], 'swap');
          t.set(j, above);
          shifts++;
          j -= gap;
        }
        t.line(11)
          .say(`${String(v)} belongs at index ${String(j)}.`)
          .highlight([j], 'swap');
        t.set(j, v);
        t.auxiliary('work', 'map', { gap, shifts, comparisons });
      }
      t.highlight([], 'path');
      t.highlight([], 'swap');
    }

    t.line(14)
      .say(
        `Sorted in ${String(shifts)} shifts. The wide gaps did the long-distance work cheaply, ` +
          'so by the time the gap reached 1 there was almost nothing left for it to do — which ' +
          'is the whole reason this beats the insertion sort it is built from.',
      )
      .markSorted(Array.from({ length: n }, (_, i) => i));
    t.pointer('i', null);
    t.line(14).auxiliary('work', 'map', { shifts, comparisons, 'of values': n });
    return t.finish();
  },
});
