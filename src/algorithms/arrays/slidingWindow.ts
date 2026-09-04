import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateTargetInput, targetSchema, type ArrayInput } from './input';

const source = `function longestAtMost(a: number[], limit: number): number {
  let best = 0, sum = 0, lo = 0;
  for (let hi = 0; hi < a.length; hi++) {
    sum += a[hi];                           // grow the window on the right
    while (sum > limit) {
      sum -= a[lo];                         // too heavy: shrink it on the left
      lo++;
    }
    best = Math.max(best, hi - lo + 1);
  }
  return best;
}
`;

export const slidingWindow = defineAlgorithm({
  id: 'sliding-window',
  name: 'Sliding window: longest run under a limit',
  category: 'array',
  structure: 'array',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['sliding-window', 'two-pointers', 'linear', 'amortised'],
  source: { ts: source },
  inputSchema: targetSchema(false, 'Limit'),
  generateInput: (seed) => generateTargetInput(seed, false),
  run(input: ArrayInput) {
    const t = ArrayTracer.fromValues(input.values);
    const limit = input.target;
    const n = t.size();
    let best = 0;
    let bestAt: [number, number] | null = null;
    let sum = 0;
    let lo = 0;

    t.line(2)
      .say(
        `Find the longest run of neighbouring values adding to at most ${String(limit)}. Rather ` +
          'than trying every run, keep one window: grow it on the right, and shrink it on the ' +
          'left only when it gets too heavy.',
      )
      .note('start');

    for (let hi = 0; hi < n; hi++) {
      sum += t.get(hi);
      t.line(4)
        .say(`Take in ${String(t.get(hi))}; the window holds ${String(sum)}.`)
        .range('window', lo, hi);
      t.highlight([hi], 'compare');
      t.auxiliary('window', 'map', { from: lo, to: hi, sum, limit });

      while (sum > limit && lo <= hi) {
        t.line(6)
          .say(
            `${String(sum)} is over the limit of ${String(limit)}, so drop ` +
              `${String(t.get(lo))} from the left.`,
          )
          .highlight([lo], 'muted');
        sum -= t.get(lo);
        lo++;
        if (lo <= hi) t.range('window', lo, hi);
        t.auxiliary('window', 'map', { from: lo, to: hi, sum, limit });
      }

      const width = hi - lo + 1;
      if (width > best && sum <= limit) {
        best = width;
        bestAt = [lo, hi];
        t.line(9)
          .say(
            `That is the longest run so far: ${plural(width, 'value')} adding to ${String(sum)}.`,
          )
          .highlight([...Array.from({ length: width }, (_, k) => lo + k)], 'found');
      }
    }

    t.line(11)
      .say(
        best === 0
          ? `No single value is within the limit of ${String(limit)}, so the longest run is empty.`
          : `The longest run under ${String(limit)} has ${String(best)} values. Each index was ` +
              'taken in once and dropped at most once, so the whole sweep is linear despite the ' +
              'inner loop.',
      )
      .highlight(
        bestAt ? Array.from({ length: best }, (_, k) => (bestAt?.[0] ?? 0) + k) : [],
        'found',
      );
    // a range cannot be cleared, so leave it on the answer rather than on the last window
    if (bestAt) t.range('window', bestAt[0], bestAt[1]);
    // the last window examined is not the answer, and neither is the value last dropped from
    // it; leaving either on screen would argue with the run the final frame is pointing at
    t.highlight([], 'compare');
    t.highlight([], 'muted');
    if (bestAt) t.auxiliary('window', 'map', { from: bestAt[0], to: bestAt[1], best, limit });
    t.line(11).auxiliary('result', 'map', {
      longest: best,
      from: bestAt?.[0] ?? '-',
      to: bestAt?.[1] ?? '-',
    });
    return t.finish();
  },
});
