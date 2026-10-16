import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { generateQueryInput, querySchema, type QueryInput } from './input';

const source = `build(a) {
  const p = new Array(a.length + 1);
  p[0] = 0;
  for (let i = 0; i < a.length; i++)
    p[i + 1] = p[i] + a[i];                 // one pass, one addition each
  return p;
}

sum(p, from, to) {
  return p[to + 1] - p[from];               // any range, one subtraction
}
`;

export const prefixSums = defineAlgorithm({
  id: 'prefix-sums',
  name: 'Prefix sums: range totals in one step',
  category: 'array',
  structure: 'array',
  complexity: { time: { best: 'O(1)', average: 'O(1)', worst: 'O(n)' }, space: 'O(n)' },
  tags: ['precomputation', 'range-query', 'linear', 'cumulative'],
  source: { ts: source },
  inputSchema: querySchema(),
  generateInput: (seed) => generateQueryInput(seed),
  run(input: QueryInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    const from = Math.min(Math.max(0, input.from), Math.max(0, n - 1));
    const to = Math.min(Math.max(from, input.to), Math.max(0, n - 1));

    if (n === 0) {
      t.line(3).say('An empty array has nothing to total.').note('empty');
      t.auxiliary('query', 'map', { total: 0 });
      return t.finish();
    }

    const prefix = [0];
    t.line(3)
      .say(
        'Adding up a stretch of values costs one addition per value, and a page full of ' +
          'questions costs that every time. One pass up front replaces all of them: store the ' +
          'running total after each index, and every range becomes a subtraction.',
      )
      .aux(prefix);
    t.auxiliary('query', 'map', { from, to, answer: '-' });

    for (let i = 0; i < n; i++) {
      const running = (prefix[i] ?? 0) + t.get(i);
      prefix.push(running);
      t.line(5).say(
        `Everything up to and including index ${String(i)} adds to ${String(running)}, which ` +
          `is the total before it plus ${String(t.get(i))}.`,
      );
      // The two halves of the page are its phases: one pass to build the table, then the
      // question it was built for.
      if (i === 0) t.phase('build');
      t.highlight([i], 'compare');
      t.aux([...prefix]);
    }

    t.line(6)
      .say('The table is built. It cost one pass, and it is the only pass needed.')
      .highlight([], 'compare');

    const total = (prefix[to + 1] ?? 0) - (prefix[from] ?? 0);
    t.line(10)
      .say(
        `Now the question: what do indices ${String(from)} to ${String(to)} add to? Everything ` +
          `up to ${String(to)} is ${String(prefix[to + 1] ?? 0)}, and everything before ` +
          `${String(from)} is ${String(prefix[from] ?? 0)}. Subtracting leaves exactly the ` +
          `stretch in between: ${String(total)}.`,
      )
      .phase('query');
    t.range('range', from, to);
    t.highlight(
      Array.from({ length: to - from + 1 }, (_, k) => from + k),
      'found',
    );
    t.line(10).auxiliary('query', 'map', {
      from,
      to,
      answer: total,
      'without the table': `${String(to - from + 1)} additions`,
      'with it': '1 subtraction',
    });
    return t.finish();
  },
});
