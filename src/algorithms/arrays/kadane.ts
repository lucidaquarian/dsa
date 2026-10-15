import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateSignedInput, signedSchema, type PlainArrayInput } from './input';

const source = `function maxSubarray(a: number[]): number {
  let best = a[0], here = a[0];
  for (let i = 1; i < a.length; i++) {
    here = Math.max(a[i], here + a[i]);     // extend the run, or start again at i
    best = Math.max(best, here);
  }
  return best;
}
`;

export const kadane = defineAlgorithm({
  id: 'kadane',
  name: "Maximum subarray (Kadane's)",
  category: 'array',
  structure: 'array',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['maximum-subarray', 'dynamic-programming', 'linear', 'in-place'],
  source: { ts: source },
  inputSchema: signedSchema(),
  generateInput: (seed) => generateSignedInput(seed),
  run(input: PlainArrayInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();

    if (n === 0) {
      t.line(2).say('An empty array has no subarray to sum.').note('empty');
      t.auxiliary('result', 'map', { best: 0 });
      return t.finish();
    }

    let here = t.get(0);
    let best = here;
    let start = 0;
    let bestFrom = 0;
    let bestTo = 0;

    t.line(2)
      .say(
        `The best subarray ending at each index is either that value alone or the best ending ` +
          'just before it, extended. One pass and two numbers settle it — no need to try every ' +
          'pair of endpoints.',
      )
      .highlight([0], 'compare');
    t.auxiliary('running', 'map', { here, best });

    for (let i = 1; i < n; i++) {
      const value = t.get(i);
      const extended = here + value;
      const restart = value > extended;
      here = restart ? value : extended;
      if (restart) start = i;

      /**
       * `restart` is strict, so the equal case falls to the extend branch. It arrives exactly
       * when the run carried in sums to 0, and then the two candidates the frame prints side by
       * side are the same number — which is why the tie needs its own sentence rather than one
       * calling a figure better than itself.
       */
      t.line(4)
        .say(
          restart
            ? `Ending at ${String(value)}: carrying ${String(extended - value)} forward would ` +
                `only make it worse, so start again here.`
            : extended === value
              ? `Ending at ${String(value)}: the run carried in sums to 0, so extending gives ` +
                `${String(here)} — exactly what ${String(value)} alone gives. The tie counts as ` +
                'an extension, so the run on show keeps its earlier start.'
              : `Ending at ${String(value)}: extending gives ${String(here)}, better than ` +
                `${String(value)} alone.`,
        )
        .highlight([i], 'compare');
      t.range('run', start, i);

      if (here > best) {
        best = here;
        bestFrom = start;
        bestTo = i;
        t.line(5)
          .say(`${String(best)} is the best seen so far.`)
          .highlight(
            Array.from({ length: bestTo - bestFrom + 1 }, (_, k) => bestFrom + k),
            'found',
          );
      }
      t.auxiliary('running', 'map', { here, best });
    }

    t.line(7)
      .say(
        `The largest sum any run of neighbouring values reaches is ${String(best)}, from index ` +
          `${String(bestFrom)} to ${String(bestTo)}.` +
          (best < 0
            ? ' Every value is negative, so the best run is the single least-bad one.'
            : ''),
      )
      .highlight(
        Array.from({ length: bestTo - bestFrom + 1 }, (_, k) => bestFrom + k),
        'found',
      );
    // a range cannot be cleared, so leave it on the answer rather than on the last run
    t.range('run', bestFrom, bestTo);
    // the index the sweep stopped on is not part of the claim being made here
    t.highlight([], 'compare');
    t.line(7).auxiliary('result', 'map', { best, from: bestFrom, to: bestTo });
    return t.finish();
  },
});
