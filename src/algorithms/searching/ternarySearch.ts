import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generatePeakInput, peakSchema, type PeakInput } from './input';

const source = `function peak(a: number[]): number {
  let lo = 0, hi = a.length - 1;
  while (hi - lo > 2) {
    const third = Math.floor((hi - lo) / 3);
    const m1 = lo + third, m2 = hi - third;
    if (a[m1] < a[m2]) lo = m1 + 1;           // rising at m1: the peak is to its right
    else hi = m2 - 1;                         // not rising: the peak is left of m2
  }
  let best = lo;                              // two or three left: just look
  for (let i = lo + 1; i <= hi; i++) if (a[i] > a[best]) best = i;
  return best;
}
`;

export const ternarySearch = defineAlgorithm({
  id: 'ternary-search',
  name: 'Ternary search on a unimodal sequence',
  category: 'searching',
  structure: 'array',
  complexity: {
    time: { best: 'O(log n)', average: 'O(log n)', worst: 'O(log n)' },
    space: 'O(1)',
  },
  tags: ['unimodal', 'thirds', 'no-order-required'],
  source: { ts: source },
  inputSchema: peakSchema(),
  generateInput: (seed) => generatePeakInput(seed),
  run(input: PeakInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();

    if (n === 0) {
      t.line(2).say('An empty sequence has no peak.').note('empty');
      t.auxiliary('peak', 'map', { at: '-' });
      return t.finish();
    }

    let lo = 0;
    let hi = n - 1;
    const discarded: number[] = [];
    let rounds = 0;
    // Two regimes with a single changeover between them: rounds that throw away a third, and
    // then a short walk of what is left. Naming each round instead would be one label per step,
    // and the round number is already the step number.
    let opening = true;

    t.line(2)
      .say(
        'These values rise to a single peak and then fall. Nothing is sorted, so binary search ' +
          'has nothing to bisect on: a single probe says whether a value is large, but not ' +
          'which way the peak lies. Two probes do — comparing them says which side is going up.',
      )
      .pointer('lo', lo);
    t.pointer('hi', hi);
    t.auxiliary('range', 'map', { from: lo, to: hi, width: hi - lo + 1 });

    while (hi - lo > 2) {
      const third = Math.floor((hi - lo) / 3);
      const m1 = lo + third;
      const m2 = hi - third;
      rounds++;

      t.line(5).say(
        `Split what is left into thirds: probe ${String(m1)} holding ${String(t.get(m1))} and ` +
          `${String(m2)} holding ${String(t.get(m2))}.`,
      );
      if (opening) t.phase('thirds');
      opening = false;
      t.highlight([m1, m2], 'compare');
      t.range('candidates', lo, hi);
      t.auxiliary('range', 'map', { from: lo, to: hi, width: hi - lo + 1, rounds });

      if (t.get(m1) < t.get(m2)) {
        for (let k = lo; k <= m1; k++) discarded.push(k);
        lo = m1 + 1;
        t.line(6)
          .say(
            `${String(t.get(m1))} is below ${String(t.get(m2))}, so the sequence is still ` +
              'climbing at the first probe. The peak cannot be at or before it — that whole ' +
              'left third goes.',
          )
          .highlight([...discarded], 'muted');
        t.pointer('lo', lo);
      } else {
        for (let k = m2; k <= hi; k++) discarded.push(k);
        hi = m2 - 1;
        t.line(7)
          .say(
            `${String(t.get(m1))} is not below ${String(t.get(m2))}, so by the time the second ` +
              'probe is reached the sequence has already turned. The peak is left of it, and ' +
              'the right third goes.',
          )
          .highlight([...discarded], 'muted');
        t.pointer('hi', hi);
      }
    }

    // the bracket and the panel are set at the top of each round, so without this they would
    // still be claiming the range as it stood before the last third was thrown away
    t.line(9)
      .say(
        `Down to ${String(hi - lo + 1)} ${hi - lo === 0 ? 'value' : 'values'}, which is few ` +
          'enough that thirds no longer help. Just look at them.',
      )
      .phase('last few');
    t.range('candidates', lo, hi);
    t.highlight([], 'compare');
    t.auxiliary('range', 'map', { from: lo, to: hi, width: hi - lo + 1, rounds });

    let best = lo;
    for (let i = lo + 1; i <= hi; i++) {
      t.line(10)
        .say(`Is ${String(t.get(i))} above ${String(t.get(best))}?`)
        .highlight([best, i], 'compare');
      if (t.get(i) > t.get(best)) best = i;
    }

    t.line(11)
      .say(
        `The peak is ${String(t.get(best))} at index ${String(best)}, found in ` +
          `${String(rounds)} ${rounds === 1 ? 'round' : 'rounds'} of thirds. Each round throws ` +
          'away a third rather than a half, which is why this is slower than binary search — ' +
          'but binary search cannot be used here at all.',
      )
      .highlight([best], 'found');
    t.highlight([], 'compare');
    t.pointer('lo', null);
    t.pointer('hi', null);
    t.line(11).auxiliary('peak', 'map', { at: best, value: t.get(best), rounds, 'of values': n });
    return t.finish();
  },
});
