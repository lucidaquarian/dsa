import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { clampInt } from '@/engine/validate';
import { generateN, nSchema, rowTracer, type NInput } from './input';

const source = `function climbStairs(n: number): number {
  const ways = [1, 1];
  for (let i = 2; i <= n; i++) {
    ways[i] = ways[i - 1] + ways[i - 2];
  }
  return ways[n];
}
`;

export const climbingStairs = defineAlgorithm({
  id: 'climbing-stairs',
  name: 'Climbing stairs',
  category: 'dp',
  structure: 'grid',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(n)' },
  tags: ['bottom-up', '1d-table', 'counting'],
  source: { ts: source },
  inputSchema: nSchema(20, 8),
  generateInput: (seed) => generateN(seed, 4, 12),
  run(input: NInput) {
    // Clamped, not trusted: an input that omits the field is legal (see engine/validate.ts)
    // and `undefined` here reached the recursion and the grid as NaN — `k <= 1` false for
    // ever, one event per call until the engine's ceiling stopped it, ten seconds later.
    const n = clampInt(input.n, 0, 20, 8);
    const t = rowTracer('ways', n + 1);
    const ways: number[] = [1, 1];
    t.line(2)
      .say(
        n >= 1
          ? 'One way to stand at the bottom (step 0) and one way to reach step 1.'
          : 'One way to stand at the bottom (step 0).',
      )
      .setCell(0, 0, 1);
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
      const one = ways[i - 1] ?? 0;
      const two = ways[i - 2] ?? 0;
      t.line(4)
        .say(
          `Step ${i} is reached by a 1-step from ${i - 1} (${plural(one, 'way')}) or a 2-step from ${i - 2} (${plural(two, 'way')}): ${one + two}.`,
        )
        .pointer('i', [0, i]);
      t.dependency(
        [0, i],
        [
          [0, i - 1],
          [0, i - 2],
        ],
      );
      ways[i] = one + two;
      t.setCell(0, i, one + two);
      t.highlightCell(
        Array.from({ length: i + 1 }, (_, k) => [0, k]),
        'sorted',
      );
    }
    t.pointer('i', null);
    t.line(6)
      .say(
        `${ways[n] ?? 1} way${ways[n] === 1 ? '' : 's'} to climb ${n} step${n === 1 ? '' : 's'}.`,
      )
      .highlightCell([[0, n]], 'found');
    t.auxiliary('result', 'map', { n, ways: ways[n] ?? 1 });
    return t.finish();
  },
});
