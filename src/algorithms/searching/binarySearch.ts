import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateSearchInput, searchInputSchema } from './input';
import type { SearchInput } from './types';

const source = `function binarySearch(a: number[], target: number): number {
  let lo = 0;
  let hi = a.length - 1;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (a[mid] === target) return mid;
    if (a[mid] < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}
`;

export const binarySearch = defineAlgorithm({
  id: 'binary-search',
  name: 'Binary search',
  category: 'searching',
  structure: 'array',
  complexity: {
    time: { best: 'O(1)', average: 'O(log n)', worst: 'O(log n)' },
    space: 'O(1)',
  },
  tags: ['divide-and-conquer', 'requires-sorted'],
  source: { ts: source },
  inputSchema: searchInputSchema(true),
  generateInput: (seed) => generateSearchInput(seed, true),
  run(input: SearchInput) {
    const t = ArrayTracer.fromValues(input.values);
    const { target } = input;
    const n = t.size();
    let lo = 0;
    let hi = n - 1;
    const discarded: number[] = [];
    if (n > 0) {
      t.line(2).say(`Search the whole array (indices 0 to ${hi}) for ${target}.`).pointer('lo', lo);
      t.line(3).pointer('hi', hi);
    }
    let first = true;
    while (lo <= hi) {
      if (first)
        t.line(4).say(`Candidates are indices ${lo} to ${hi}.`).range('candidates', lo, hi);
      first = false;
      const mid = Math.floor((lo + hi) / 2);
      t.line(5).say(`Look at the middle, index ${mid}.`).pointer('mid', mid);
      const v = t.get(mid);
      t.line(6).say(`Is ${v} equal to ${target}?`).highlight([mid], 'compare');
      if (v === target) {
        t.pointer('lo', null);
        t.pointer('hi', null);
        t.line(6).say(`Yes. ${target} is at index ${mid}.`).highlight([mid], 'found');
        return t.finish();
      }
      if (v < target) {
        for (let k = lo; k <= mid; k++) discarded.push(k);
        lo = mid + 1;
        const msg = `${v} < ${target}, so the target can only be to the right. Discard indices up to ${mid}.`;
        if (lo <= hi) {
          t.line(7).say(msg).range('candidates', lo, hi);
          t.line(7).highlight(discarded.slice(), 'muted');
          t.line(7).pointer('lo', lo);
        } else {
          t.line(7).say(msg).note('no candidates left');
        }
      } else {
        for (let k = mid; k <= hi; k++) discarded.push(k);
        hi = mid - 1;
        const msg = `${v} > ${target}, so the target can only be to the left. Discard indices from ${mid} up.`;
        if (lo <= hi) {
          t.line(8).say(msg).range('candidates', lo, hi);
          t.line(8).highlight(discarded.slice(), 'muted');
          t.line(8).pointer('hi', hi);
        } else {
          t.line(8).say(msg).note('no candidates left');
        }
      }
    }
    t.line(10).clear();
    t.line(10)
      .say(`No candidates remain; ${target} is not in the array.`)
      .highlight(
        Array.from({ length: n }, (_, k) => k),
        'error',
      );
    return t.finish();
  },
});
