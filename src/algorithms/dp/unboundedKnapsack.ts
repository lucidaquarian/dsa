import { defineAlgorithm } from '@/engine/registry';
import type { CellRef } from '@/engine/trace';
import { tableTracer } from './input';
import { generateKnapsack, items, knapsackSchema, trimNote, type KnapsackInput } from './input2d';

const source = `function unbounded(w: number[], v: number[], cap: number): number {
  const dp = new Array(cap + 1).fill(0);
  for (let c = 1; c <= cap; c++) {
    for (let i = 0; i < w.length; i++) {
      if (w[i] <= c) dp[c] = Math.max(dp[c], dp[c - w[i]] + v[i]);
    }
  }
  return dp[cap];
}
`;

export const unboundedKnapsack = defineAlgorithm({
  id: 'knapsack-unbounded',
  name: 'Unbounded knapsack',
  category: 'dp',
  structure: 'grid',
  complexity: {
    time: { best: 'O(n·W)', average: 'O(n·W)', worst: 'O(n·W)' },
    space: 'O(W)',
  },
  tags: ['bottom-up', '1d-table', 'unlimited-copies', 'reconstruction'],
  source: { ts: source },
  inputSchema: knapsackSchema,
  generateInput: generateKnapsack,
  run(input: KnapsackInput) {
    const its = items(input);
    const cap = input.capacity;
    const t = tableTracer(
      ['best', 'item'],
      [Array.from({ length: cap + 1 }, () => null), Array.from({ length: cap + 1 }, () => null)],
    );
    const dp: number[] = Array.from({ length: cap + 1 }, () => 0);
    const used: number[] = Array.from({ length: cap + 1 }, () => 0);
    t.line(2)
      .say(`Capacity 0 holds nothing; every capacity starts at 0.${trimNote(input)}`)
      .setCell(0, 0, 0);
    t.auxiliary(
      'items',
      'map',
      Object.fromEntries(its.map((it, i) => [`item ${i + 1}`, `w${it.w} v${it.v}`])),
    );
    t.highlightCell([[0, 0]], 'sorted');
    for (let c = 1; c <= cap; c++) {
      t.line(3)
        .say(`Capacity ${c}: any item may be the last one packed, any number of times.`)
        .pointer('c', [0, c]);
      for (let i = 0; i < its.length; i++) {
        const it = its[i] ?? { w: 1, v: 1 };
        if (it.w > c) {
          t.line(5)
            .say(`Item ${i + 1} weighs ${it.w}: too heavy for ${c}.`)
            .note('heavy');
          continue;
        }
        const cand = (dp[c - it.w] ?? 0) + it.v;
        const cur = dp[c] ?? 0;
        t.line(5)
          .say(
            `Item ${i + 1}: dp[${c - it.w}] + ${it.v} = ${cand}${cand > cur ? ` beats ${cur}` : ` does not beat ${cur}`}.`,
          )
          .dependency([0, c], [[0, c - it.w]]);
        if (cand > cur) {
          dp[c] = cand;
          used[c] = i + 1;
          t.setCell(0, c, cand);
          t.setCell(1, c, i + 1);
        }
      }
      if (dp[c] === 0) t.setCell(0, c, 0);
      t.highlightCell(
        Array.from({ length: c + 1 }, (_, k) => [0, k]),
        'sorted',
      );
    }
    t.pointer('c', null);
    const chain: CellRef[] = [];
    const packed: number[] = [];
    for (let c = cap; c > 0 && (used[c] ?? 0) > 0;) {
      const i = used[c] ?? 0;
      chain.push([1, c]);
      packed.push(i);
      c -= its[i - 1]?.w ?? 1;
    }
    t.line(8)
      .say(
        `Best value ${dp[cap] ?? 0}. Following the last-item row back: items ${packed.join(', ') || 'none'}.`,
      )
      .highlightCell([[0, cap]], 'found');
    t.pathCell(chain);
    t.auxiliary('result', 'map', { value: dp[cap] ?? 0, items: packed });
    return t.finish();
  },
});
