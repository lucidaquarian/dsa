import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import { indexLabels } from './input';
import { generateKnapsack, items, knapsackSchema, trimNote, type KnapsackInput } from './input2d';

const source = `function knapsack(w: number[], v: number[], cap: number): number {
  const dp = new Array(cap + 1).fill(0);
  for (let i = 0; i < w.length; i++) {
    for (let c = cap; c >= w[i]; c--) {
      dp[c] = Math.max(dp[c], dp[c - w[i]] + v[i]);
    }
  }
  return dp[cap];
}
`;

export const knapsack1d = defineAlgorithm({
  id: 'knapsack-01-1d',
  name: '0/1 knapsack: one row',
  category: 'dp',
  structure: 'grid',
  complexity: {
    time: { best: 'O(n·W)', average: 'O(n·W)', worst: 'O(n·W)' },
    space: 'O(W)',
  },
  tags: ['bottom-up', 'space-optimized', 'reverse-loop', 'in-place'],
  source: { ts: source },
  inputSchema: knapsackSchema,
  generateInput: generateKnapsack,
  run(input: KnapsackInput) {
    const its = items(input);
    const n = its.length;
    const cap = input.capacity;
    // Each row is the single dp array after one item, so the in-place update stays visible.
    const t = GridTracer.fromCells(
      Array.from({ length: n + 1 }, () => Array.from({ length: cap + 1 }, () => null)),
      {
        rowLabels: ['start', ...its.map((it) => `w${it.w} v${it.v}`)],
        colLabels: indexLabels(cap + 1),
      },
    );
    const dp: number[] = Array.from({ length: cap + 1 }, () => 0);
    t.line(2).say(`One row of capacities, all worth 0 before any item.${trimNote(input)}`);
    for (let c = 0; c <= cap; c++) t.setCell(0, c, 0);
    t.highlightCell(
      Array.from({ length: cap + 1 }, (_, c) => [0, c]),
      'sorted',
    );
    its.forEach((it, idx) => {
      const row = idx + 1;
      t.line(3)
        .say(
          it.w > cap
            ? `Item ${row}: weight ${it.w}, value ${it.v}. It is heavier than the capacity ${cap}, so no cell can take it: the row is copied.`
            : `Item ${row}: weight ${it.w}, value ${it.v}. Go from capacity ${cap} down to ${it.w} so each dp[c − w] read is still the value before this item.`,
        )
        // The phases are the items: each row is the whole dp array after one more of them.
        .phase(`item ${row}`);
      t.pointer('item', [row, 0]);
      for (let c = 0; c < Math.min(it.w, cap + 1); c++) t.setCell(row, c, dp[c] ?? 0);
      for (let c = cap; c >= it.w; c--) {
        const keep = dp[c] ?? 0;
        const take = (dp[c - it.w] ?? 0) + it.v;
        const best = Math.max(keep, take);
        t.line(5)
          .say(
            `dp[${c}] = max(${keep}, dp[${c - it.w}] + ${it.v} = ${take}) = ${best}${take > keep ? ' (take)' : ' (keep)'}.`,
          )
          .pointer('c', [row, c]);
        t.dependency(
          [row, c],
          [
            [row - 1, c],
            [row - 1, c - it.w],
          ],
        );
        dp[c] = best;
        t.setCell(row, c, best);
      }
      t.pointer('c', null);
      t.highlightCell(
        Array.from({ length: cap + 1 }, (_, c) => [row, c]),
        'sorted',
      );
    });
    t.pointer('item', null);
    t.line(8)
      .say(
        `Best value ${dp[cap] ?? 0} with only ${cap + 1} cells of state. The descending loop is what keeps each item to a single use.`,
      )
      .highlightCell([[n, cap]], 'found');
    t.auxiliary('result', 'map', { value: dp[cap] ?? 0 });
    return t.finish();
  },
});
