import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import {
  generateInversions,
  inversionsSchema,
  type InversionsInput,
} from '../recursion/divideInput';

const source = `function countInversions(a: number[], lo: number, hi: number): number {
  if (lo >= hi) return 0;                          // one value is out of order with nothing
  const mid = Math.floor((lo + hi) / 2);
  let total = countInversions(a, lo, mid) + countInversions(a, mid + 1, hi);
  const merged: number[] = [];
  let i = lo, j = mid + 1;
  while (i <= mid && j <= hi) {
    if (a[i] <= a[j]) merged.push(a[i++]);         // the left value goes first: no pair crosses
    else {
      total += mid - i + 1;                        // a[j] jumps every left value still waiting
      merged.push(a[j++]);
    }
  }
  while (i <= mid) merged.push(a[i++]);
  while (j <= hi) merged.push(a[j++]);
  for (let k = 0; k < merged.length; k++) a[lo + k] = merged[k];
  return total;
}
`;

export const countInversions = defineAlgorithm({
  id: 'count-inversions',
  name: 'Count inversions',
  category: 'sorting',
  structure: 'array',
  complexity: {
    time: { best: 'O(n log n)', average: 'O(n log n)', worst: 'O(n log n)' },
    space: 'O(n)',
  },
  tags: ['divide-and-conquer', 'merge', 'counting', 'recursive'],
  source: { ts: source },
  inputSchema: inversionsSchema,
  generateInput: (seed) => generateInversions(seed),
  run(input: InversionsInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    let total = 0;
    let counted = 0;

    const show = (): void => {
      t.auxiliary('count', 'map', { inversions: total });
    };

    t.line(2)
      .say(
        `An inversion is a pair that is out of order: a larger value sitting to the left of a ` +
          `smaller one. Comparing every pair would take ${String((n * (n - 1)) / 2)} ` +
          'comparisons. Merge sort already walks the values in a way that finds them, and ' +
          'counting them costs it nothing extra.',
      )
      .note('start');
    show();

    const sort = (lo: number, hi: number, depth: number): void => {
      if (lo >= hi) return;
      const mid = Math.floor((lo + hi) / 2);
      t.line(3)
        .say(
          `Split ${String(lo)}..${String(hi)} at ${String(mid)}. Every inversion is either ` +
            'inside the left half, inside the right half, or a pair with one value in each — ' +
            'and the halves take care of themselves, so only the crossing pairs are left to count.',
        )
        .range('half', lo, hi);
      // The run's phases are the top level's three stages — the whole left half, then the whole
      // right half, then the merge that counts the pairs crossing between them. Below the top
      // the same three repeat once per split, which marks a step rather than a place, so only
      // depth 0 is noted.
      if (depth === 0) {
        t.line(4)
          .say(`The left half first, ${String(lo)}..${String(mid)}, and the pairs inside it.`)
          .phase('left half');
      }
      t.line(4).range('half', lo, mid);
      sort(lo, mid, depth + 1);
      if (depth === 0) {
        t.line(4)
          .say(`Now the right half, ${String(mid + 1)}..${String(hi)}, and the pairs inside it.`)
          .phase('right half');
      }
      t.line(4).range('half', mid + 1, hi);
      sort(mid + 1, hi, depth + 1);

      const merged: number[] = [];
      let i = lo;
      let j = mid + 1;
      const before = total;
      const merging =
        `Both halves are sorted now. Merge ${String(lo)}..${String(mid)} with ` +
        `${String(mid + 1)}..${String(hi)}, and count the crossing pairs on the way through.`;
      if (depth === 0) {
        t.line(5).say(merging).phase('final merge');
        t.line(5).range('half', lo, hi);
      } else {
        t.line(5).say(merging).range('half', lo, hi);
      }
      t.line(6).aux(merged);

      while (i <= mid && j <= hi) {
        const left = t.get(i);
        const right = t.get(j);
        const waiting = mid - i + 1;
        if (left <= right) {
          t.line(8)
            .say(
              `${String(left)} on the left is not greater than ${String(right)} on the right, ` +
                'so it comes out first. It sits to the left of a value at least as big, which ' +
                'is what being in order means: no pair here is inverted.',
            )
            .compare(i, j);
          merged.push(left);
          i++;
        } else {
          total += waiting;
          counted++;
          t.line(10)
            .say(
              `${String(right)} beats ${String(left)}, so it comes out first — and it came from ` +
                `the right half. Every one of the ${plural(waiting, 'value')} still waiting on ` +
                `the left is at least ${String(left)}, and all of them start out to the left of ` +
                `${String(right)}. So this single step settles ${plural(waiting, 'pair')} at ` +
                `once, taking the count to ${String(total)}.`,
            )
            .compare(i, j);
          merged.push(right);
          j++;
        }
        // The waiting left values are always shown, so the step that counts them is visibly a
        // block being jumped rather than a number appearing from nowhere.
        t.line(7).highlight(
          i <= mid ? Array.from({ length: mid - i + 1 }, (_, k) => i + k) : [],
          'path',
        );
        t.line(7).aux(merged);
        if (left > right) show();
      }
      while (i <= mid) {
        merged.push(t.get(i));
        i++;
        t.line(14)
          .say('The right half is used up, so nothing is left to jump over. Take the rest.')
          .aux(merged);
      }
      while (j <= hi) {
        merged.push(t.get(j));
        j++;
        t.line(15)
          .say(
            'The left half is used up: these right-hand values have nothing left to their left, ' +
              'so they cross nothing.',
          )
          .aux(merged);
      }
      t.line(15).highlight([], 'path');
      for (let k = 0; k < merged.length; k++) {
        const value = merged[k];
        if (value === undefined) throw new Error(`count inversions: missing merged value at ${k}`);
        t.line(16).set(lo + k, value);
      }
      t.line(16).aux(null);
      t.line(17)
        .say(
          `${String(lo)}..${String(hi)} is sorted, and the merge that sorted it found ` +
            `${plural(total - before, 'crossing pair')}. The order is now wrong for counting ` +
            'anything else here — which is fine, because every pair inside this stretch has ' +
            'already been settled.',
        )
        .highlight(
          Array.from({ length: hi - lo + 1 }, (_, k) => lo + k),
          'visited',
        );
      show();
    };

    sort(0, n - 1, 0);
    t.line(17).clear();
    const max = (n * (n - 1)) / 2;
    t.line(17)
      .say(
        `${plural(total, 'inversion')} in all, found in ${plural(counted, 'counting step')} ` +
          `rather than the ${String(max)} comparisons a double loop needs. The most any list of ` +
          `${plural(n, 'value')} can hold is ${String(max)}, which a reversed list reaches; ` +
          `zero means sorted. It is also exactly the number of swaps bubble sort would make, ` +
          'since a swap of neighbours removes one inverted pair and no others.',
      )
      .markSorted(Array.from({ length: n }, (_, k) => k));
    t.auxiliary('result', 'map', {
      inversions: total,
      'counting steps': counted,
      'pairs a double loop checks': max,
    });
    return t.finish();
  },
});
