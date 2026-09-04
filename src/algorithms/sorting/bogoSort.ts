import { createRng } from '@/engine/random';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { sortInputSchema } from './input';
import type { SortInput } from './types';

const source = `function bogoSort(a: number[]): number[] {
  while (!isSorted(a)) shuffle(a);            // that is the whole algorithm
  return a;
}

function isSorted(a: number[]): boolean {
  for (let i = 1; i < a.length; i++)
    if (a[i - 1] > a[i]) return false;        // one pass to check
  return true;
}
`;

/** Enough that most small inputs finish, few enough that the page never runs away. */
const LIMIT = 400;

/**
 * Deliberately tiny. Six values average 720 shuffles, which is already past the cap; at four
 * the page nearly always finishes, and the point lands either way.
 */
function generateBogoInput(seed: number, size = 5): SortInput {
  const rng = createRng(seed);
  const pool = Array.from({ length: 40 }, (_, i) => i + 1);
  return { values: rng.shuffle(pool).slice(0, size) };
}

export const bogoSort = defineAlgorithm({
  id: 'bogo-sort',
  name: 'Bogo sort',
  category: 'sorting',
  structure: 'array',
  complexity: {
    time: { best: 'O(n)', average: 'O(n · n!)', worst: 'unbounded' },
    space: 'O(1)',
  },
  tags: ['comparison', 'randomised', 'joke', 'unbounded'],
  source: { ts: source },
  inputSchema: sortInputSchema({ min: 2, max: 7, default: 5 }),
  generateInput: (seed) => generateBogoInput(seed),
  run(input: SortInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    // seeded from the values, so the same input always shuffles the same way
    const rng = createRng(input.values.reduce((a, b) => a * 31 + b, 7));
    let shuffles = 0;
    let comparisons = 0;

    const sorted = (): boolean => {
      for (let i = 1; i < n; i++) {
        comparisons++;
        t.line(7).compare(i - 1, i);
        if (t.get(i - 1) > t.get(i)) {
          t.line(8)
            .say(`${String(t.get(i - 1))} is above ${String(t.get(i))}, so this is not sorted.`)
            .highlight([i - 1, i], 'error');
          return false;
        }
      }
      return true;
    };

    const factorial = (m: number): number => (m <= 1 ? 1 : m * factorial(m - 1));

    t.line(2)
      .say(
        `Shuffle the array. Check whether it is sorted. If not, shuffle again. There are ` +
          `${String(factorial(n))} orderings of ${String(n)} values and exactly one of them is ` +
          'sorted, so each shuffle is a lottery ticket — and the expected number of tickets is ' +
          'the number of orderings.',
      )
      .note('start');

    while (shuffles < LIMIT) {
      if (sorted()) break;
      t.highlight([], 'error');
      const shuffled = rng.shuffle(t.values());
      for (let i = 0; i < n; i++) t.set(i, shuffled[i] ?? 0);
      shuffles++;
      t.line(2)
        .say(`Shuffle ${String(shuffles)}. Try again.`)
        .auxiliary('attempts', 'map', {
          shuffles,
          comparisons,
          orderings: factorial(n),
        });
    }

    const done = shuffles < LIMIT;
    t.line(3)
      .say(
        done
          ? `Sorted after ${String(shuffles)} ${shuffles === 1 ? 'shuffle' : 'shuffles'} and ` +
              `${String(comparisons)} comparisons, against ${String(factorial(n))} possible ` +
              `orderings. Add one value and the orderings multiply by ${String(n + 1)} — which ` +
              'is what factorial growth means in practice: not slow, but unusable.'
          : `Gave up after ${String(LIMIT)} shuffles. With ${String(factorial(n))} orderings ` +
              'and one of them sorted, this was always a lottery. It is a real algorithm in ' +
              'the sense that it terminates with probability 1, and useless in every other ' +
              'sense — which is the lesson.',
      )
      .highlight([], 'error');
    if (done) t.markSorted(Array.from({ length: n }, (_, i) => i));
    t.line(3).auxiliary('attempts', 'map', {
      shuffles,
      comparisons,
      orderings: factorial(n),
      finished: done,
    });
    return t.finish();
  },
});
