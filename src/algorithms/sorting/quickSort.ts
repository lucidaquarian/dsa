import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateSortInput, sortInputSchema } from './input';
import type { SortInput } from './types';

const source = `function quickSort(a: number[], lo = 0, hi = a.length - 1): number[] {
  if (lo >= hi) return a;
  const pivot = a[hi];
  let i = lo;
  for (let j = lo; j < hi; j++) {
    if (a[j] < pivot) {
      [a[i], a[j]] = [a[j], a[i]];
      i++;
    }
  }
  [a[i], a[hi]] = [a[hi], a[i]];
  quickSort(a, lo, i - 1);
  quickSort(a, i + 1, hi);
  return a;
}
`;

export const quickSort = defineAlgorithm({
  id: 'quick-sort',
  name: 'Quick sort (Lomuto)',
  category: 'sorting',
  structure: 'array',
  complexity: {
    time: { best: 'O(n log n)', average: 'O(n log n)', worst: 'O(n²)' },
    space: 'O(log n)',
  },
  tags: ['comparison', 'in-place', 'divide-and-conquer', 'unstable', 'recursive'],
  source: { ts: source },
  inputSchema: sortInputSchema(),
  generateInput: (seed) => generateSortInput(seed),
  run(input: SortInput) {
    const t = ArrayTracer.fromValues(input.values);

    const sort = (lo: number, hi: number): void => {
      if (lo >= hi) {
        if (lo === hi)
          t.line(2)
            .say(`A single value (${t.get(lo)}) is in its final position.`)
            .markSorted([lo]);
        return;
      }
      t.line(2).range('range', lo, hi);
      const pivot = t.get(hi);
      t.line(3)
        .say(`Partition indices ${lo} to ${hi} around the pivot ${pivot} (the last value).`)
        .pointer('pivot', hi);
      let i = lo;
      t.line(4).say(`i marks where the next value smaller than ${pivot} goes.`).pointer('i', i);
      for (let j = lo; j < hi; j++) {
        t.line(5).pointer('j', j);
        const v = t.get(j);
        t.line(6).say(`Is ${v} smaller than the pivot ${pivot}?`).compare(j, hi);
        if (v < pivot) {
          if (i !== j) {
            t.line(7).say(`Yes. Swap ${v} into index ${i}.`).swap(i, j);
          } else {
            t.line(7).say(`Yes, and it is already at index ${i}.`).note('in place');
          }
          i++;
          t.line(8).pointer('i', i);
        }
      }
      t.pointer('j', null);
      if (i !== hi) {
        t.line(11)
          .say(`Move the pivot ${pivot} to index ${i}, between the smaller and larger values.`)
          .swap(i, hi);
      } else {
        t.line(11).say(`The pivot ${pivot} is already at index ${i}.`).note('pivot in place');
      }
      t.line(11).say(`${pivot} is in its final position.`).markSorted([i]);
      t.pointer('pivot', null);
      t.pointer('i', null);
      t.line(12)
        .say(`Sort the values left of the pivot (${lo} to ${i - 1}).`)
        .note('left');
      sort(lo, i - 1);
      t.line(13)
        .say(`Sort the values right of the pivot (${i + 1} to ${hi}).`)
        .note('right');
      sort(i + 1, hi);
    };

    const n = t.size();
    sort(0, n - 1);
    t.line(14).clear();
    t.line(14)
      .say('Every pivot is in place. Done.')
      .markSorted(Array.from({ length: n }, (_, k) => k));
    return t.finish();
  },
});
