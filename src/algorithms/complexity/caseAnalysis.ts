import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import {
  caseSchema,
  caseValues,
  generateCaseInput,
  predictions,
  type CaseInput,
} from './caseInput';

const source = `function insertionSort(a: number[]): number[] {
  for (let i = 1; i < a.length; i++) {
    const v = a[i];
    let j = i - 1;
    while (j >= 0 && a[j] > v) {      // one comparison per turn of this loop
      a[j + 1] = a[j];                // one shift
      j = j - 1;
    }
    a[j + 1] = v;
  }
  return a;
}
`;

export const caseAnalysis = defineAlgorithm({
  id: 'case-analysis',
  name: 'Best, average and worst case',
  category: 'complexity',
  structure: 'array',
  complexity: {
    time: { best: 'O(n)', average: 'O(n²)', worst: 'O(n²)' },
    space: 'O(1)',
  },
  tags: ['analysis', 'counting', 'best-case', 'worst-case', 'insertion-sort'],
  source: { ts: source },
  inputSchema: caseSchema,
  generateInput: (seed) => generateCaseInput(seed),
  run(input: CaseInput) {
    const values = caseValues(input);
    const n = values.length;
    const t = ArrayTracer.fromValues(values);
    const shape = input.shape;
    const guess = predictions(n);
    let comparisons = 0;
    let shifts = 0;

    const report = () => {
      t.auxiliary('counted', 'map', { comparisons, shifts });
      t.auxiliary('predicted', 'map', {
        'best n−1': guess.best,
        'worst n(n−1)/2': guess.worst,
      });
    };
    report();

    t.line(1)
      .say(
        `One algorithm, three inputs. Insertion sort on ${plural(n, 'value')} arranged ` +
          `${shape === 'sorted' ? 'in order — the best case' : shape === 'reversed' ? 'backwards — the worst case' : 'at random — the average case'}. ` +
          `The counters below are the point: the code never changes, only what it is given.`,
      )
      .range('unsorted', 0, n - 1);

    for (let i = 1; i < n; i++) {
      const v = t.get(i);
      t.line(3)
        .say(`Take ${String(v)} and find where it belongs to its left.`)
        .pointer('i', i);
      let j = i - 1;
      for (;;) {
        if (j < 0) break;
        comparisons++;
        t.line(5)
          .say(`Is ${String(t.get(j))} bigger than ${String(v)}?`)
          .compare(j, i < n ? i : j);
        report();
        if (t.get(j) <= v) break;
        shifts++;
        t.set(j + 1, t.get(j));
        t.line(6)
          .say(`Yes, so it shifts one place right.`)
          .highlight([j, j + 1], 'swap');
        report();
        j--;
      }
      t.set(j + 1, v);
      t.line(9)
        .say(`${String(v)} settles at index ${String(j + 1)}.`)
        .highlight([j + 1], 'sorted');
      report();
    }

    t.pointer('i', null);
    t.highlight([], 'swap');
    t.highlight(
      Array.from({ length: n }, (_, k) => k),
      'sorted',
    );
    const hit =
      shape === 'sorted'
        ? comparisons === guess.best
        : shape === 'reversed'
          ? comparisons === guess.worst
          : comparisons > guess.best && comparisons < guess.worst;
    /**
     * Where the count actually landed. A shuffle can come out on an endpoint, and 52 of the 891
     * (size, seed) pairs the fields allow do: at the minimum size of 4, 25 of the 99 seeds cost
     * exactly n(n−1)/2 and 5 cost exactly n−1. Neither endpoint pins the arrangement, though,
     * which is what an earlier draft of this sentence assumed: only 3 of those 25 are reversed
     * and only 2 of the 5 are in order, because an insertion can also end by running off the
     * front of the array rather than by meeting a value it does not have to move. So the
     * sentence names what the count means — every insertion at its own ceiling, or every
     * insertion stopping after one comparison — and names no arrangement at all.
     */
    const landed =
      comparisons === guess.best
        ? `the best case's ${String(guess.best)} exactly: one comparison for each value after ` +
          `the first, which is the floor, because no insertion can stop before it has compared ` +
          `once`
        : comparisons === guess.worst
          ? `the worst case's ${String(guess.worst)} exactly: every insertion made as many ` +
            `comparisons as its own position allows, which is the ceiling`
          : `between the best case's ${String(guess.best)} and the worst case's ` +
            String(guess.worst);
    t.line(11)
      .say(
        shape === 'sorted'
          ? `${plural(comparisons, 'comparison')} and ${plural(shifts, 'shift')}. Each value ` +
              `loses one comparison to the neighbour already smaller than it and stops, so the ` +
              `count is exactly n − 1 = ${String(guess.best)}. Sorted input makes this an O(n) sort.`
          : shape === 'reversed'
            ? `${plural(comparisons, 'comparison')} and ${plural(shifts, 'shift')}. Every value ` +
              `is smaller than everything to its left, so each walks the whole way: ` +
              `n(n−1)/2 = ${String(guess.worst)}. Nothing about the code changed.`
            : `${plural(comparisons, 'comparison')} and ${plural(shifts, 'shift')} — ${landed}. ` +
              `On average each value walks about half its prefix, which is n²/4 and still ` +
              `quadratic: the average case shares the worst case's order, not the best case's.`,
      )
      .note(hit ? 'as predicted' : 'counted');
    report();
    return t.finish();
  },
});
