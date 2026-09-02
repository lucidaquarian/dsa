import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateSortInput, sortInputSchema } from './input';
import type { SortInput } from './types';

const source = `function bubbleSort(a: number[]): number[] {
  const n = a.length;
  for (let i = 0; i < n - 1; i++) {
    let swapped = false;
    for (let j = 0; j < n - i - 1; j++) {
      if (a[j] > a[j + 1]) {
        [a[j], a[j + 1]] = [a[j + 1], a[j]];
        swapped = true;
      }
    }
    if (!swapped) break;
  }
  return a;
}
`;

export const bubbleSort = defineAlgorithm({
  id: 'bubble-sort',
  name: 'Bubble sort',
  category: 'sorting',
  structure: 'array',
  complexity: {
    time: { best: 'O(n)', average: 'O(n²)', worst: 'O(n²)' },
    space: 'O(1)',
  },
  tags: ['comparison', 'stable', 'in-place', 'adaptive'],
  source: { ts: source },
  inputSchema: sortInputSchema(),
  generateInput: (seed) => generateSortInput(seed),
  run(input: SortInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    t.line(2)
      .say(`There are ${n} values. Each pass bubbles the largest unsorted value to the end.`)
      .note('start');
    for (let i = 0; i < n - 1; i++) {
      const last = n - i - 1;
      t.line(3)
        .say(`Pass ${i + 1}: the unsorted part is indices 0 to ${last}.`)
        .range('unsorted', 0, last);
      let swapped = false;
      for (let j = 0; j < last; j++) {
        t.line(5).pointer('j', j);
        const x = t.get(j);
        const y = t.get(j + 1);
        t.line(6)
          .say(`Compare ${x} and ${y}.`)
          .compare(j, j + 1);
        if (x > y) {
          t.line(7)
            .say(`${x} > ${y}, so swap them.`)
            .swap(j, j + 1);
          swapped = true;
        }
      }
      t.line(3)
        .say(`${t.get(last)} is now at index ${last}, its final position.`)
        .markSorted([last]);
      if (!swapped) {
        const rest = Array.from({ length: last }, (_, k) => k);
        t.line(11)
          .say('No swaps happened in this pass, so the rest is already sorted. Stop early.')
          .markSorted(rest);
        break;
      }
    }
    t.line(13).clear();
    t.line(13)
      .say('Every value is in place. Done.')
      .markSorted(Array.from({ length: n }, (_, k) => k));
    return t.finish();
  },
});
