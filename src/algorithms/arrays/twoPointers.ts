import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateTargetInput, targetSchema, type ArrayInput } from './input';

const source = `function pairSum(a: number[], target: number): [number, number] | null {
  let lo = 0, hi = a.length - 1;
  while (lo < hi) {
    const sum = a[lo] + a[hi];
    if (sum === target) return [lo, hi];
    if (sum < target) lo++;                 // too small: the only way up is a bigger low
    else hi--;                              // too big: the only way down is a smaller high
  }
  return null;
}
`;

export const twoPointers = defineAlgorithm({
  id: 'two-pointers',
  name: 'Two pointers: pair sum',
  category: 'array',
  structure: 'array',
  complexity: { time: { best: 'O(1)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['two-pointers', 'requires-sorted', 'linear', 'in-place'],
  source: { ts: source },
  inputSchema: targetSchema(true, 'Target sum'),
  generateInput: (seed) => generateTargetInput(seed, true),
  run(input: ArrayInput) {
    const t = ArrayTracer.fromValues(input.values);
    const { target } = input;
    const n = t.size();
    let lo = 0;
    let hi = n - 1;

    if (n < 2) {
      t.line(2).say('Fewer than two values, so there is no pair to find.').note('too small');
      t.auxiliary('result', 'map', { found: false });
      return t.finish();
    }

    t.line(2)
      .say(
        `The values are sorted, which is what makes this work: start at both ends and let the ` +
          `sum tell you which way to move. Looking for a pair adding to ${String(target)}.`,
      )
      .pointer('lo', lo);
    t.pointer('hi', hi);

    /**
     * Everything outside the two pointers, which is the region the walk has ruled out. A
     * highlight replaces the ids for its style rather than adding to them, so the whole set
     * has to be re-sent each time it grows; sending only the value just discarded would leave
     * one pale bar standing where the point is that the dead region keeps widening. The span
     * between the pointers is untouched, because nothing has been said about it yet.
     */
    const ruledOut = (): number[] => [
      ...Array.from({ length: lo }, (_, i) => i),
      ...Array.from({ length: n - 1 - hi }, (_, i) => hi + 1 + i),
    ];

    while (lo < hi) {
      const sum = t.get(lo) + t.get(hi);
      t.line(4)
        .say(`${String(t.get(lo))} + ${String(t.get(hi))} = ${String(sum)}.`)
        .highlight([lo, hi], 'compare');
      t.auxiliary('sum', 'map', { lo: t.get(lo), hi: t.get(hi), sum, target });

      if (sum === target) {
        t.line(5)
          .say(`That is the target: indices ${String(lo)} and ${String(hi)}.`)
          .highlight([lo, hi], 'found');
        t.highlight([], 'compare');
        t.pointer('lo', null);
        t.pointer('hi', null);
        t.line(5).auxiliary('result', 'map', {
          found: true,
          pair: `${String(t.get(lo))} + ${String(t.get(hi))}`,
          at: `${String(lo)}, ${String(hi)}`,
        });
        return t.finish();
      }

      if (sum < target) {
        const dropped = t.get(lo);
        lo++;
        t.line(6)
          .say(
            `${String(sum)} is short of ${String(target)}. Every pair using ${String(dropped)} ` +
              'and something smaller than the high end is smaller still, so that low value is ' +
              'finished: move it up.',
          )
          .highlight(ruledOut(), 'muted');
        t.pointer('lo', lo);
      } else {
        const dropped = t.get(hi);
        hi--;
        t.line(7)
          .say(
            `${String(sum)} overshoots ${String(target)}. Every pair using ${String(dropped)} ` +
              'and anything bigger than the low end overshoots too, so move the high end down.',
          )
          .highlight(ruledOut(), 'muted');
        t.pointer('hi', hi);
      }
    }

    t.line(9)
      .say(
        `The two ends met without finding ${String(target)}. Every pair was ruled out by one of ` +
          'those two moves, so no pair sums to it.',
      )
      .highlight([], 'compare');
    // every value is out, not just the ones the two ends walked past
    t.highlight(
      Array.from({ length: n }, (_, i) => i),
      'muted',
    );
    t.pointer('lo', null);
    t.pointer('hi', null);
    t.line(9).auxiliary('result', 'map', { found: false });
    return t.finish();
  },
});
