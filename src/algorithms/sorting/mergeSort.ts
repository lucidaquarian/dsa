import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateSortInput, sortInputSchema } from './input';
import type { SortInput } from './types';

const source = `function mergeSort(a: number[], lo = 0, hi = a.length - 1): number[] {
  if (lo >= hi) return a;
  const mid = Math.floor((lo + hi) / 2);
  mergeSort(a, lo, mid);
  mergeSort(a, mid + 1, hi);
  const merged: number[] = [];
  let i = lo, j = mid + 1;
  while (i <= mid && j <= hi) {
    if (a[i] <= a[j]) merged.push(a[i++]);
    else merged.push(a[j++]);
  }
  while (i <= mid) merged.push(a[i++]);
  while (j <= hi) merged.push(a[j++]);
  for (let k = 0; k < merged.length; k++) a[lo + k] = merged[k];
  return a;
}
`;

export const mergeSort = defineAlgorithm({
  id: 'merge-sort',
  name: 'Merge sort',
  category: 'sorting',
  structure: 'array',
  complexity: {
    time: { best: 'O(n log n)', average: 'O(n log n)', worst: 'O(n log n)' },
    space: 'O(n)',
  },
  tags: ['comparison', 'stable', 'divide-and-conquer', 'recursive'],
  source: { ts: source },
  inputSchema: sortInputSchema({ max: 64 }),
  generateInput: (seed) => generateSortInput(seed),
  run(input: SortInput) {
    const t = ArrayTracer.fromValues(input.values);

    const sort = (lo: number, hi: number, depth: number): void => {
      if (lo >= hi) {
        if (lo === hi)
          t.line(2)
            .say(`A single value (${t.get(lo)}) is already sorted.`)
            // A range rather than a note: there is one leaf per value, so a note here named a
            // step n times over and left no room for the phases below.
            .range('range', lo, lo);
        return;
      }
      const mid = Math.floor((lo + hi) / 2);
      t.line(3)
        .say(
          `Split indices ${lo} to ${hi} at ${mid}: left half ${lo} to ${mid}, right half ${mid + 1} to ${hi}.`,
        )
        .range('range', lo, hi);
      t.line(3).pointer('mid', mid);
      // The run's phases are the top level's three stages — the whole left half, then the whole
      // right half, then the merge that joins them. Below the top these same three sentences
      // repeat once per split, which marks a step rather than a place, so only depth 0 is
      // noted. The range the note replaces is redundant there: the recursive call's own first
      // step sets the identical one.
      t.line(4).say(`Sort the left half (${lo} to ${mid}) first.`);
      if (depth === 0) t.phase('left half');
      else t.range('range', lo, mid);
      sort(lo, mid, depth + 1);
      t.line(5).say(`Now sort the right half (${mid + 1} to ${hi}).`);
      if (depth === 0) t.phase('right half');
      else t.range('range', mid + 1, hi);
      sort(mid + 1, hi, depth + 1);

      const merged: number[] = [];
      const merging = `Merge the two sorted halves of ${lo} to ${hi} into a scratch array.`;
      if (depth === 0) {
        // Here the range is not redundant — the right half's recursion left it somewhere
        // deeper — so it follows the note instead of being replaced by it.
        t.line(6).say(merging).phase('final merge');
        t.line(6).range('range', lo, hi);
      } else {
        t.line(6).say(merging).range('range', lo, hi);
      }
      t.line(6).aux(merged);
      let i = lo;
      let j = mid + 1;
      t.line(7).pointer('i', i);
      t.line(7).pointer('j', j);
      while (i <= mid && j <= hi) {
        const left = t.get(i);
        const right = t.get(j);
        t.line(8).say(`Compare ${left} (left) with ${right} (right).`).compare(i, j);
        if (left <= right) {
          merged.push(left);
          i++;
          t.line(9).say(`${left} is smaller or equal, so take it from the left.`).aux(merged);
          t.line(9).pointer('i', i <= mid ? i : null);
        } else {
          merged.push(right);
          j++;
          t.line(10).say(`${right} is smaller, so take it from the right.`).aux(merged);
          t.line(10).pointer('j', j <= hi ? j : null);
        }
      }
      while (i <= mid) {
        merged.push(t.get(i));
        i++;
        t.line(12).say('The right half is used up. Take the rest of the left half.').aux(merged);
        t.line(12).pointer('i', i <= mid ? i : null);
      }
      while (j <= hi) {
        merged.push(t.get(j));
        j++;
        t.line(13).say('The left half is used up. Take the rest of the right half.').aux(merged);
        t.line(13).pointer('j', j <= hi ? j : null);
      }
      for (let k = 0; k < merged.length; k++) {
        const value = merged[k];
        if (value === undefined) throw new Error(`merge sort: missing merged value at ${k}`);
        t.line(14)
          .say(`Copy ${value} back to index ${lo + k}.`)
          .set(lo + k, value);
      }
      t.line(14).aux(null);
      if (depth === 0) {
        t.line(15).clear();
        t.line(15)
          .say('The whole array is merged. Done.')
          .markSorted(Array.from({ length: t.size() }, (_, k) => k));
      } else {
        t.line(15)
          .say(`Indices ${lo} to ${hi} are now sorted.`)
          .highlight(
            Array.from({ length: hi - lo + 1 }, (_, k) => lo + k),
            'visited',
          );
      }
    };

    const n = t.size();
    if (n <= 1) {
      t.line(2)
        .say('Zero or one value is already sorted.')
        .markSorted(n === 1 ? [0] : []);
      return t.finish();
    }
    sort(0, n - 1, 0);
    return t.finish();
  },
});
