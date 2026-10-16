import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef } from '@/engine/trace';
import { indexLabels } from './input';
import { generateKnapsack, items, knapsackSchema, trimNote, type KnapsackInput } from './input2d';

const source = `function knapsack(w: number[], v: number[], cap: number): number {
  const n = w.length;
  const dp = Array.from({ length: n + 1 }, () => new Array(cap + 1).fill(0));
  for (let i = 1; i <= n; i++) {
    for (let c = 0; c <= cap; c++) {
      dp[i][c] = dp[i - 1][c];
      if (w[i - 1] <= c) dp[i][c] = Math.max(dp[i][c], dp[i - 1][c - w[i - 1]] + v[i - 1]);
    }
  }
  return dp[n][cap];
}
`;

export const knapsack2d = defineAlgorithm({
  id: 'knapsack-01',
  name: '0/1 knapsack: 2D table',
  category: 'dp',
  structure: 'grid',
  complexity: {
    time: { best: 'O(n·W)', average: 'O(n·W)', worst: 'O(n·W)' },
    space: 'O(n·W)',
  },
  tags: ['bottom-up', '2d-table', 'take-or-skip', 'reconstruction'],
  source: { ts: source },
  inputSchema: knapsackSchema,
  generateInput: generateKnapsack,
  run(input: KnapsackInput) {
    const its = items(input);
    const n = its.length;
    const cap = input.capacity;
    const t = GridTracer.fromCells(
      Array.from({ length: n + 1 }, () => Array.from({ length: cap + 1 }, () => null)),
      {
        rowLabels: ['none', ...its.map((it) => `w${it.w} v${it.v}`)],
        colLabels: indexLabels(cap + 1),
      },
    );
    const dp: number[][] = Array.from({ length: n + 1 }, () =>
      Array.from({ length: cap + 1 }, () => 0),
    );
    t.line(3).say(`With no items, every capacity is worth 0.${trimNote(input)}`);
    for (let c = 0; c <= cap; c++) t.setCell(0, c, 0);
    t.highlightCell(
      Array.from({ length: cap + 1 }, (_, c) => [0, c]),
      'sorted',
    );
    // One phase per item: a row is the decision about that item alone, taken against the row
    // above it, so the axis names the item being decided rather than the step reached.
    for (let i = 1; i <= n; i++) {
      const it = its[i - 1] ?? { w: 1, v: 1 };
      t.line(4)
        .say(`Item ${i}: weight ${it.w}, value ${it.v}. Fill its row for every capacity.`)
        .phase(`item ${String(i)}`);
      t.pointer('item', [i, 0]);
      for (let c = 0; c <= cap; c++) {
        const skip = dp[i - 1]?.[c] ?? 0;
        t.line(6).say(`Capacity ${c}: skipping item ${i} keeps ${skip}.`).pointer('c', [i, c]);
        t.dependency([i, c], [[i - 1, c]]);
        let best = skip;
        if (it.w <= c) {
          const take = (dp[i - 1]?.[c - it.w] ?? 0) + it.v;
          best = Math.max(skip, take);
          t.line(7)
            .say(
              `Taking it: ${dp[i - 1]?.[c - it.w] ?? 0} (capacity ${c - it.w} without it) + ${it.v} = ${take}. Best ${best}.`,
            )
            .dependency([i, c], [[i - 1, c - it.w]]);
        } else {
          // Nothing to weigh up: the row above is copied straight down, so this sentence is
          // armed and the write below is the step it belongs to.
          t.line(7).say(`Item ${i} weighs ${it.w}, more than ${c}. It cannot fit.`);
        }
        const row = dp[i];
        if (row) row[c] = best;
        t.setCell(i, c, best);
      }
      t.pointer('c', null);
      t.highlightCell(
        Array.from({ length: cap + 1 }, (_, c) => [i, c]),
        'sorted',
      );
    }
    t.pointer('item', null);
    const chosen: number[] = [];
    const path: CellRef[] = [];
    let c = cap;
    for (let i = n; i >= 1; i--) {
      path.push([i, c]);
      if ((dp[i]?.[c] ?? 0) !== (dp[i - 1]?.[c] ?? 0)) {
        chosen.unshift(i);
        c -= its[i - 1]?.w ?? 0;
      }
    }
    path.push([0, c]);
    const total = dp[n]?.[cap] ?? 0;
    t.line(10)
      .say(
        `Best value ${total}. Walking back: a cell that differs from the one above means its item was taken. Items ${chosen.join(', ') || 'none'}.`,
      )
      .pathCell(path);
    t.auxiliary('result', 'map', {
      value: total,
      items: chosen,
      weight: chosen.reduce((sum, i) => sum + (its[i - 1]?.w ?? 0), 0),
    });
    return t.finish();
  },
});
