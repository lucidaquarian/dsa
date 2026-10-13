import { defineAlgorithm } from '@/engine/registry';
import { clampInt } from '@/engine/validate';
import { GridTracer } from '@/engine/tracer';
import { generateN, indexLabels, nSchema, type NInput } from './input';

const source = `function fib(n: number): number {
  let a = 0, b = 1;
  for (let i = 2; i <= n; i++) {
    [a, b] = [b, a + b];
  }
  return n === 0 ? a : b;
}
`;

export const fibSpaceOptimized = defineAlgorithm({
  id: 'fibonacci-space-optimized',
  name: 'Fibonacci: two variables',
  category: 'dp',
  structure: 'grid',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['bottom-up', 'space-optimized', 'rolling-window'],
  source: { ts: source },
  inputSchema: nSchema(20, 10),
  generateInput: (seed) => generateN(seed, 5, 15),
  run(input: NInput) {
    // Clamped, not trusted: an input that omits the field is legal (see engine/validate.ts)
    // and `undefined` here reached the recursion and the grid as NaN — `k <= 1` false for
    // ever, one event per call until the engine's ceiling stopped it, ten seconds later.
    const n = clampInt(input.n, 0, 20, 10);
    // Top row: the conceptual full table, greyed as it is left behind. Bottom row: a and b.
    const t = GridTracer.fromCells(
      [Array.from({ length: n + 1 }, () => null), Array.from({ length: n + 1 }, () => null)],
      { rowLabels: ['fib', 'kept'], colLabels: indexLabels(n + 1) },
    );
    let a = 0;
    let b = 1;
    t.line(2).say('Only the last two values are kept: a = 0, b = 1.').setCell(0, 0, 0);
    if (n >= 1) t.setCell(0, 1, 1);
    t.setCell(1, 0, 'a');
    if (n >= 1) t.setCell(1, 1, 'b');
    t.highlightCell(
      n >= 1
        ? [
            [0, 0],
            [0, 1],
          ]
        : [[0, 0]],
      'active',
    );
    for (let i = 2; i <= n; i++) {
      const next = a + b;
      t.line(4)
        .say(`i = ${i}: a + b = ${a} + ${b} = ${next}. Shift the window: a = ${b}, b = ${next}.`)
        .pointer('i', [0, i]);
      t.dependency(
        [0, i],
        [
          [0, i - 1],
          [0, i - 2],
        ],
      );
      t.setCell(0, i, next);
      t.setCell(1, i - 2, null);
      t.setCell(1, i - 1, 'a');
      t.setCell(1, i, 'b');
      t.highlightCell(
        Array.from({ length: i - 1 }, (_, k) => [0, k]),
        'muted',
      );
      t.highlightCell(
        [
          [0, i - 1],
          [0, i],
        ],
        'active',
      );
      [a, b] = [b, next];
    }
    t.pointer('i', null);
    t.highlightCell([], 'active');
    t.highlightCell([], 'muted');
    const result = n === 0 ? a : b;
    t.line(6)
      .say(`fib(${n}) = ${result}, using two variables instead of a table.`)
      .highlightCell([[0, n]], 'found');
    t.auxiliary('result', 'map', { n, fib: result });
    return t.finish();
  },
});
