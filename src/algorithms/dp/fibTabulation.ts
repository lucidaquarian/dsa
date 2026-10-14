import { defineAlgorithm } from '@/engine/registry';
import { clampInt } from '@/engine/validate';
import { generateN, nSchema, rowTracer, type NInput } from './input';

const source = `function fib(n: number): number {
  const dp = [0, 1];
  for (let i = 2; i <= n; i++) {
    dp[i] = dp[i - 1] + dp[i - 2];
  }
  return dp[n];
}
`;

export const fibTabulation = defineAlgorithm({
  id: 'fibonacci-tabulation',
  name: 'Fibonacci: tabulation',
  category: 'dp',
  structure: 'grid',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(n)' },
  tags: ['bottom-up', 'tabulation', '1d-table'],
  source: { ts: source },
  inputSchema: nSchema(20, 10),
  generateInput: (seed) => generateN(seed, 5, 15),
  run(input: NInput) {
    // Clamped, not trusted: an input that omits the field is legal (see engine/validate.ts)
    // and `undefined` here reached the recursion and the grid as NaN — `k <= 1` false for
    // ever, one event per call until the engine's ceiling stopped it, ten seconds later.
    const n = clampInt(input.n, 0, 20, 10);
    const t = rowTracer('dp', n + 1);
    const dp: number[] = [0, 1];
    t.line(2)
      .say(n >= 1 ? 'Base cases: dp[0] = 0 and dp[1] = 1.' : 'Base case: dp[0] = 0.')
      .setCell(0, 0, 0);
    if (n >= 1) t.setCell(0, 1, 1);
    t.highlightCell(
      n >= 1
        ? [
            [0, 0],
            [0, 1],
          ]
        : [[0, 0]],
      'sorted',
    );
    for (let i = 2; i <= n; i++) {
      const a = dp[i - 1] ?? 0;
      const b = dp[i - 2] ?? 0;
      t.line(4)
        .say(`dp[${i}] = dp[${i - 1}] + dp[${i - 2}] = ${a} + ${b} = ${a + b}.`)
        .pointer('i', [0, i]);
      t.dependency(
        [0, i],
        [
          [0, i - 1],
          [0, i - 2],
        ],
      );
      dp[i] = a + b;
      t.setCell(0, i, a + b);
      t.highlightCell(
        Array.from({ length: i + 1 }, (_, k) => [0, k]),
        'sorted',
      );
    }
    t.pointer('i', null);
    t.line(6)
      .say(`fib(${n}) = ${dp[n] ?? 0}. Every value was computed once, left to right.`)
      .highlightCell([[0, n]], 'found');
    t.auxiliary('result', 'map', { n, fib: dp[n] ?? 0 });
    return t.finish();
  },
});
