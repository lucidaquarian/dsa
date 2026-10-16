import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { capacitySchema, generateCapacityInput, type CapacityInput } from './input';

const source = `function leastCapacity(w: number[], days: number): number {
  let lo = Math.max(...w);                    // one day must carry the heaviest alone
  let hi = w.reduce((a, b) => a + b, 0);      // one day could carry everything
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (fits(w, days, mid)) hi = mid;         // works, so nothing larger is needed
    else lo = mid + 1;                        // fails, so nothing smaller can work
  }
  return lo;
}

function fits(w: number[], days: number, cap: number): boolean {
  let used = 1, load = 0;
  for (const x of w) {
    if (load + x > cap) { used++; load = 0; } // start a new day
    load += x;
  }
  return used <= days;
}
`;

export const binarySearchAnswer = defineAlgorithm({
  id: 'binary-search-answer',
  name: 'Binary search on the answer',
  category: 'searching',
  structure: 'array',
  complexity: {
    time: { best: 'O(n)', average: 'O(n log S)', worst: 'O(n log S)' },
    space: 'O(1)',
  },
  tags: ['binary-search', 'monotone-predicate', 'answer-space'],
  source: { ts: source },
  inputSchema: capacitySchema(),
  generateInput: (seed) => generateCapacityInput(seed),
  run(input: CapacityInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    const days = Math.max(1, input.days);

    if (n === 0) {
      t.line(2).say('Nothing to ship.').note('empty');
      t.auxiliary('capacity', 'map', { answer: 0 });
      return t.finish();
    }

    const weights = t.values();
    let lo = Math.max(...weights);
    let hi = weights.reduce((a, b) => a + b, 0);

    /**
     * Which day each package ships on, under a given capacity. Returned as a parallel row
     * under the weights, which shows the whole split at once rather than one day at a time.
     */
    const split = (cap: number): { used: number; dayOf: number[] } => {
      let used = 1;
      let load = 0;
      const dayOf: number[] = [];
      for (const x of weights) {
        if (load + x > cap) {
          used++;
          load = 0;
        }
        load += x;
        dayOf.push(used);
      }
      return { used, dayOf };
    };

    t.line(2)
      .say(
        `There is no array to search here. The question is the smallest ship capacity that ` +
          `gets all ${String(n)} packages away in ${String(days)} ` +
          `${days === 1 ? 'day' : 'days'}, keeping them in order — and the thing being searched ` +
          'is the range of possible capacities.',
      )
      .note(`${String(days)} ${days === 1 ? 'day' : 'days'}`);
    t.line(3).say(
      `A capacity below ${String(lo)} could never carry the heaviest package, and ` +
        `${String(hi)} carries everything in one day. So the answer is somewhere in ` +
        `${String(lo)} to ${String(hi)}.`,
    );
    t.auxiliary('range', 'map', { low: lo, high: hi, days });

    let checks = 0;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      const { used, dayOf } = split(mid);
      checks++;
      const ok = used <= days;

      // Each capacity is a whole trial of the input — every package loaded in order — rather
      // than a single step, so the capacity under test is what tells a reader where in the
      // search they are. The step number cannot: the trials are all the same length. Abbreviated
      // because this is the densest labelled page in the catalogue — up to eight trials, so the
      // ticks sit about an eighth of the track apart, and `capacity 319` is too wide to fit
      // inside that on a phone where `cap 319` is not.
      t.line(5)
        .say(
          `Try a capacity of ${String(mid)}. Loading greedily in order takes ${String(used)} ` +
            `${used === 1 ? 'day' : 'days'}.`,
        )
        .phase(`cap ${String(mid)}`);
      t.aux(dayOf);
      t.highlight([], 'compare');
      t.auxiliary('capacity', 'map', { trying: mid, 'days needed': used, allowed: days });

      if (ok) {
        hi = mid;
        t.line(6).say(
          `${String(used)} is within ${String(days)}, so ${String(mid)} works — and so does ` +
            'every larger capacity, which is exactly why the whole upper half can go. Keep ' +
            `${String(mid)} as the best known and look lower.`,
        );
      } else {
        lo = mid + 1;
        t.line(7).say(
          `${String(used)} is over ${String(days)}, so ${String(mid)} is too small — and so is ` +
            'every capacity below it. Look higher.',
        );
      }
      t.auxiliary('range', 'map', { low: lo, high: hi, days, checks });
    }

    const { dayOf, used } = split(lo);
    t.line(9)
      .say(
        `${String(lo)} is the least capacity that fits: ${String(used)} ` +
          `${used === 1 ? 'day' : 'days'}, and one less would not. Note what made the search ` +
          'work — "does capacity c fit?" is false, false, false, then true and true forever. ' +
          'A yes/no question that flips exactly once is what binary search needs; the array ' +
          'was never the point.',
      )
      .aux(dayOf);
    t.markSorted(Array.from({ length: n }, (_, i) => i));
    // the answer replaces the candidate in the same panel rather than opening a third: two fill
    // the space, and a third pushed the answer itself out of view — and a panel still showing
    // the last capacity that failed would argue with the one beside it
    t.line(9).auxiliary('capacity', 'map', {
      answer: lo,
      'days used': used,
      allowed: days,
      'capacities tried': checks,
    });
    return t.finish();
  },
});
