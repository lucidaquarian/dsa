import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateSortInput, sortInputSchema } from './input';
import type { SortInput } from './types';

const source = `function insertionSort(a: number[]): number[] {
  for (let i = 1; i < a.length; i++) {
    let j = i;
    while (j > 0 && a[j - 1] > a[j]) {
      [a[j - 1], a[j]] = [a[j], a[j - 1]];
      j--;
    }
  }
  return a;
}
`;

export const insertionSort = defineAlgorithm({
  id: 'insertion-sort',
  name: 'Insertion sort',
  category: 'sorting',
  structure: 'array',
  complexity: {
    time: { best: 'O(n)', average: 'O(n²)', worst: 'O(n²)' },
    space: 'O(1)',
  },
  tags: ['comparison', 'stable', 'in-place', 'adaptive', 'online'],
  source: { ts: source },
  inputSchema: sortInputSchema(),
  generateInput: (seed) => generateSortInput(seed),
  run(input: SortInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    for (let i = 1; i < n; i++) {
      t.line(2)
        .say(`Indices 0 to ${i - 1} are sorted. Insert ${t.get(i)} into them.`)
        .range('sorted prefix', 0, i - 1);
      t.line(2).pointer('i', i);
      let j = i;
      t.line(3).pointer('j', j);
      while (j > 0) {
        const left = t.get(j - 1);
        const right = t.get(j);
        t.line(4)
          .say(`Is ${left} greater than ${right}?`)
          .compare(j - 1, j);
        if (left <= right) {
          t.line(4).say(`${left} ≤ ${right}, so ${right} is in place.`).note('stop');
          break;
        }
        t.line(5)
          .say(`${left} > ${right}, so shift ${right} left.`)
          .swap(j - 1, j);
        j--;
        t.line(6).pointer('j', j);
      }
    }
    t.line(9).clear();
    t.line(9)
      .say('The sorted prefix covers the whole array. Done.')
      .markSorted(Array.from({ length: n }, (_, k) => k));
    return t.finish();
  },
});
