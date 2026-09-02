import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateSortInput, sortInputSchema } from './input';
import type { SortInput } from './types';

const source = `function selectionSort(a: number[]): number[] {
  const n = a.length;
  for (let i = 0; i < n - 1; i++) {
    let min = i;
    for (let j = i + 1; j < n; j++) {
      if (a[j] < a[min]) min = j;
    }
    if (min !== i) [a[i], a[min]] = [a[min], a[i]];
  }
  return a;
}
`;

export const selectionSort = defineAlgorithm({
  id: 'selection-sort',
  name: 'Selection sort',
  category: 'sorting',
  structure: 'array',
  complexity: {
    time: { best: 'O(n²)', average: 'O(n²)', worst: 'O(n²)' },
    space: 'O(1)',
  },
  tags: ['comparison', 'in-place', 'unstable'],
  source: { ts: source },
  inputSchema: sortInputSchema(),
  generateInput: (seed) => generateSortInput(seed),
  run(input: SortInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    for (let i = 0; i < n - 1; i++) {
      t.line(3)
        .say(`Find the smallest value in indices ${i} to ${n - 1} and move it to index ${i}.`)
        .range('unsorted', i, n - 1);
      t.line(3).pointer('i', i);
      let min = i;
      t.line(4)
        .say(`Start with ${t.get(i)} as the current minimum.`)
        .pointer('min', min);
      for (let j = i + 1; j < n; j++) {
        t.line(5).pointer('j', j);
        t.line(6)
          .say(`Is ${t.get(j)} smaller than ${t.get(min)}?`)
          .compare(j, min);
        if (t.get(j) < t.get(min)) {
          min = j;
          t.line(6)
            .say(`Yes. ${t.get(j)} is the new minimum.`)
            .pointer('min', min);
        }
      }
      t.pointer('j', null);
      if (min !== i) {
        t.line(8)
          .say(`Swap ${t.get(min)} into index ${i}.`)
          .swap(i, min);
      } else {
        t.line(8)
          .say(`${t.get(i)} is already the smallest, so no swap.`)
          .note('no swap');
      }
      t.line(3)
        .say(`Index ${i} holds ${t.get(i)}, its final position.`)
        .markSorted([i]);
    }
    t.line(10).clear();
    if (n > 0)
      t.line(10)
        .say('The last value is in place. Done.')
        .markSorted([n - 1]);
    return t.finish();
  },
});
