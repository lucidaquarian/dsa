import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateSortInput, sortInputSchema } from './input';
import type { SortInput } from './types';

const source = `function gnomeSort(a: number[]): number[] {
  let i = 0;
  while (i < a.length) {
    if (i === 0 || a[i - 1] <= a[i]) i++;      // in order: step forward
    else {
      [a[i - 1], a[i]] = [a[i], a[i - 1]];     // out of order: swap...
      i--;                                     // ...and walk back with it
    }
  }
  return a;
}
`;

export const gnomeSort = defineAlgorithm({
  id: 'gnome-sort',
  name: 'Gnome sort',
  category: 'sorting',
  structure: 'array',
  complexity: {
    time: { best: 'O(n)', average: 'O(n²)', worst: 'O(n²)' },
    space: 'O(1)',
  },
  tags: ['comparison', 'stable', 'in-place', 'adaptive'],
  source: { ts: source },
  inputSchema: sortInputSchema({ default: 12, max: 30 }),
  generateInput: (seed) => generateSortInput(seed, 12),
  run(input: SortInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    let i = 0;
    let forwards = 0;
    let backwards = 0;
    let furthest = 0;

    t.line(2)
      .say(
        'Insertion sort has two nested loops: one walking forward, one shifting back. Gnome ' +
          'sort has one. Step forward while the pair behind you is in order; when it is not, ' +
          'swap and step back. That is the whole algorithm — and it sorts exactly what ' +
          'insertion sort sorts, in the same number of swaps.',
      )
      .note('start');

    while (i < n) {
      t.pointer('i', i);
      if (i === 0 || t.get(i - 1) <= t.get(i)) {
        if (i > 0) {
          t.line(4)
            .say(`${String(t.get(i - 1))} is not above ${String(t.get(i))}, so step forward.`)
            .compare(i - 1, i);
        } else {
          t.line(4).say('At the front, so there is nothing behind to compare with.').note('front');
        }
        i++;
        forwards++;
        if (i > furthest) {
          furthest = i;
          // a range, not a sorted mark: everything behind the walk is in order among itself,
          // but a value further on can still be small enough to be carried back into it, so
          // none of it is settled until the walk reaches the end
          t.range('in order so far', 0, Math.max(0, i - 1));
        }
      } else {
        t.line(6)
          .say(
            `${String(t.get(i - 1))} is above ${String(t.get(i))}, so swap them and walk back ` +
              'with the value that is out of place.',
          )
          .swap(i - 1, i);
        i--;
        backwards++;
      }
      t.auxiliary('walk', 'map', { at: i, forwards, backwards });
    }

    t.line(10)
      .say(
        `Sorted after ${String(forwards)} steps forward and ${String(backwards)} back. Every ` +
          'backward step is a swap and every swap is a backward step, so the two counts are the ' +
          'same as insertion sort would make — this is insertion sort, written without the ' +
          'inner loop.',
      )
      .markSorted(Array.from({ length: n }, (_, k) => k));
    t.pointer('i', null);
    t.highlight([], 'compare');
    t.line(10).auxiliary('walk', 'map', { forwards, backwards, 'of values': n });
    return t.finish();
  },
});
