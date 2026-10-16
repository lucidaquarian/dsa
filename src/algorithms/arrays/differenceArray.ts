import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateUpdateInput, parseUpdates, updateSchema, type UpdateInput } from './input';

const source = `apply(d, from, to, delta) {
  d[from] += delta;                         // one end lifts everything after it...
  d[to + 1] -= delta;                       // ...and the other puts it back down
}

materialise(d, a) {
  let running = 0;
  for (let i = 0; i < a.length; i++) {
    running += d[i];                        // a prefix sum of the deltas
    a[i] += running;
  }
}
`;

export const differenceArray = defineAlgorithm({
  id: 'difference-array',
  name: 'Difference array: range updates in one step',
  category: 'array',
  structure: 'array',
  complexity: { time: { best: 'O(1)', average: 'O(1)', worst: 'O(n)' }, space: 'O(n)' },
  tags: ['range-update', 'precomputation', 'cumulative', 'linear'],
  source: { ts: source },
  inputSchema: updateSchema(),
  generateInput: (seed) => generateUpdateInput(seed),
  run(input: UpdateInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    const updates = parseUpdates(input.updates, n);

    if (n === 0 || updates.length === 0) {
      t.line(2)
        .say(
          n === 0
            ? 'An empty array has nothing to update.'
            : 'No usable range updates were given, so the array is left as it is.',
        )
        .note('nothing to do');
      t.auxiliary('cost', 'map', { updates: 0, touched: 0 });
      return t.finish();
    }

    // one longer than the array, so an update ending on the last index has somewhere to close
    const diff = Array.from({ length: n + 1 }, () => 0);
    let touched = 0;

    t.line(2)
      .say(
        `Adding a number to every value in a range costs one write per value. With ` +
          `${String(updates.length)} such updates that adds up. Instead, record only where ` +
          'each range starts and where it stops: two writes, whatever the range is.',
      )
      .aux([...diff]);
    t.auxiliary('cost', 'map', { updates: updates.length, touched: 0, 'direct cost': 0 });

    let direct = 0;
    for (const { from, to, delta } of updates) {
      diff[from] = (diff[from] ?? 0) + delta;
      touched++;
      t.line(2).say(
        `Add ${String(delta)} from index ${String(from)}: lift the running total there, and ` +
          'everything from that point on inherits it.',
      );
      // The phases are the two halves of the source: recording the ends of every range, then
      // the single pass that turns the record into the array.
      if (touched === 1) t.phase('apply');
      t.range('updated', from, to);
      t.highlight([from], 'compare');
      t.aux([...diff]);

      diff[to + 1] = (diff[to + 1] ?? 0) - delta;
      touched++;
      t.line(3)
        .say(
          `And take it away again after index ${String(to)}, so the lift stops there rather ` +
            'than running to the end.',
        )
        .highlight(to + 1 < n ? [from, to + 1] : [from], 'compare');
      t.aux([...diff]);
      direct += to - from + 1;
      t.auxiliary('cost', 'map', {
        updates: updates.length,
        touched,
        'direct cost': direct,
      });
    }

    t.line(7)
      .say(
        `All ${String(updates.length)} updates are recorded in ${String(touched)} writes, ` +
          `against the ${String(direct)} a direct version would have made. Now one pass turns ` +
          'the record into the answer: a running total of the deltas is exactly how much each ' +
          'index has been lifted by.',
      )
      .phase('materialise');
    t.highlight([], 'compare');

    let running = 0;
    for (let i = 0; i < n; i++) {
      running += diff[i] ?? 0;
      t.line(9)
        .say(
          `The deltas up to here add to ${String(running)}, so ${String(t.get(i))} becomes ` +
            `${String(t.get(i) + running)}.`,
        )
        .highlight([i], 'compare');
      t.set(i, t.get(i) + running);
      t.markSorted([i]);
      t.auxiliary('cost', 'map', { updates: updates.length, touched, 'direct cost': direct });
    }

    t.line(10)
      .say(
        `Done in ${String(touched)} writes plus one pass, rather than ${String(direct)} writes. ` +
          'The saving grows with the size of the ranges, and disappears if every range is a ' +
          'single index — which is the honest limit of the trick.',
      )
      .highlight([], 'compare');
    // a range cannot be cleared, so leave it covering everything at least one update touched
    // rather than stranded on whichever update happened to come last
    t.range(
      'updated',
      Math.min(...updates.map((u) => u.from)),
      Math.max(...updates.map((u) => u.to)),
    );
    t.line(10).auxiliary('cost', 'map', {
      updates: updates.length,
      touched,
      'direct cost': direct,
      'plus one pass of': n,
    });
    return t.finish();
  },
});
