import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef } from '@/engine/trace';
import { generatePartition, partitionSchema, searchCost, type PartitionInput } from './subsetInput';

const source = `function canPartition(values: number[]): boolean {
  const total = values.reduce((a, b) => a + b, 0);
  if (total % 2 !== 0) return false;               // an odd total cannot split evenly
  const half = total / 2;
  const dp = table(values.length + 1, half + 1);
  for (let i = 0; i <= values.length; i++) dp[i][0] = true;   // zero needs nothing
  for (let i = 1; i <= values.length; i++)
    for (let s = 1; s <= half; s++)
      dp[i][s] = dp[i - 1][s] ||                   // reachable without values[i-1]
        (values[i - 1] <= s && dp[i - 1][s - values[i - 1]]);
  return dp[values.length][half];
}
`;

export const partitionEqualSubset = defineAlgorithm({
  id: 'partition-equal-subset',
  name: 'Equal partition by table',
  category: 'backtracking',
  structure: 'grid',
  complexity: {
    time: { best: 'O(n·S)', average: 'O(n·S)', worst: 'O(n·S)' },
    space: 'O(n·S)',
  },
  tags: ['dynamic-programming', 'subset', 'table', 'contrast'],
  source: { ts: source },
  inputSchema: partitionSchema,
  generateInput: (seed) => generatePartition(seed),
  run(input: PartitionInput) {
    const values = input.values;
    const total = values.reduce((a, b) => a + b, 0);

    if (total % 2 !== 0) {
      const t = GridTracer.fromCells([values.map((v) => v)], {
        rowLabels: ['values'],
        colLabels: values.map((_, i) => String(i)),
      });
      t.line(3)
        .say(
          `The values add to ${String(total)}, which is odd. Two equal halves would each be ` +
            `${String(total / 2)}, and no whole numbers add to that, so the answer is no before ` +
            'any table is built.',
        )
        .highlightCell(
          values.map((_, i): CellRef => [0, i]),
          'error',
        );
      t.auxiliary('result', 'map', { total, 'can split': false, 'cells filled': 0 });
      return t.finish();
    }

    const half = total / 2;
    const n = values.length;
    const t = GridTracer.fromCells(
      Array.from({ length: n + 1 }, () => Array.from({ length: half + 1 }, () => null)),
      {
        rowLabels: ['none', ...values.map((v) => `+${String(v)}`)],
        colLabels: Array.from({ length: half + 1 }, (_, s) => String(s)),
      },
    );
    const dp: boolean[][] = Array.from({ length: n + 1 }, () =>
      Array.from({ length: half + 1 }, () => false),
    );

    t.line(2)
      .say(
        `The values add to ${String(total)}, so each half must come to ${String(half)}. That is ` +
          'the subset sum question again, and this time it is answered by filling a table: row ' +
          'i, column s says whether the first i values can make s.',
      )
      .note('setup');

    for (let i = 0; i <= n; i++) {
      const row = dp[i];
      if (row) row[0] = true;
      t.setCell(i, 0, 1);
    }
    // With no values at all, nothing but zero is reachable. Written out rather than left blank,
    // so the top row reads as a row of answers rather than as cells nobody got to.
    for (let sum = 1; sum <= half; sum++) t.setCell(0, sum, 0);
    t.line(6)
      .say('Every row can make 0, by taking nothing at all. With no values, nothing else.')
      .highlightCell(
        Array.from({ length: n + 1 }, (_, i): CellRef => [i, 0]),
        'sorted',
      );

    let cells = 0;
    for (let i = 1; i <= n; i++) {
      const value = values[i - 1] ?? 0;
      t.line(7)
        .say(
          `Row ${String(i)}: the first ${plural(i, 'value')}, the newest being ${String(value)}.`,
        )
        .pointer('row', [i, 0]);
      /**
       * One row is one phase, which is the whole shape of a table this size: every cell in it
       * is decided from the row above and the row is never revisited, so a position on the
       * axis is a row and a column rather than a fraction of the fill. The row number, not
       * the value added — a multiset may hold the same value twice, and two ticks reading
       * '+ 4' would collapse into one and lose a row.
       *
       * After the pointer, not with the sentence: the note moves no pointer, so a tick on the
       * sentence step would scrub a reader to a picture still pointing at the row above.
       */
      t.line(7).phase(`row ${String(i)}`);
      for (let s = 1; s <= half; s++) {
        cells++;
        const without = dp[i - 1]?.[s] ?? false;
        const withIt = value <= s && (dp[i - 1]?.[s - value] ?? false);
        const row = dp[i];
        if (row) row[s] = without || withIt;
        t.setCell(i, s, without || withIt ? 1 : 0);
        if (without) t.dependency([i, s], [[i - 1, s]]);
        else if (withIt) t.dependency([i, s], [[i - 1, s - value]]);
      }
      const reached = Array.from({ length: half + 1 }, (_, sum): CellRef => [i, sum]).filter(
        (cell) => dp[i]?.[cell[1]] === true,
      );
      const best = reached.reduce((most, [, sum]) => Math.max(most, sum), 0);
      t.line(9)
        .say(
          `Row ${String(i)} is filled: ${plural(reached.length, 'sum')} up to ${String(best)} can ` +
            'be made from these values. Each cell was decided by looking at one or two cells in ' +
            'the row above — only the one straight up, where the column is smaller than ' +
            `${String(value)} — and it will never be asked again.`,
        )
        .highlightCell(reached, 'path');
    }
    t.pointer('row', null);

    const can = dp[n]?.[half] ?? false;
    /**
     * The same instance handed to the backtracking walk, so the two costs are comparable. It is
     * counted rather than drawn — the walk has its own page.
     */
    const walk = searchCost(values, half);

    t.line(11)
      .say(
        can
          ? `The bottom-right cell is set, so the values do split into two halves of ` +
              `${String(half)}. The table asked ${plural(cells, 'question')}, each exactly once; ` +
              `the backtracking walk on the same values looks at ${plural(walk.nodes, 'partial subset')}. ` +
              'Which is cheaper depends on the input — the walk can be lucky and stop early, or ' +
              'unlucky and explore nearly everything, while the table always costs n times the half.'
          : `The bottom-right cell is unset: no subset comes to ${String(half)}, so the values ` +
              `cannot be split evenly. The table asked ${plural(cells, 'question')} to prove it, ` +
              `against ${plural(walk.nodes, 'partial subset')} for the backtracking walk. The ` +
              'table costs the same whatever the values are; the walk swings with them.',
      )
      .highlightCell([[n, half]], can ? 'found' : 'error');
    t.auxiliary('result', 'map', {
      total,
      half,
      'can split': can,
      'cells filled': cells,
      'backtracking nodes': walk.nodes,
    });
    return t.finish();
  },
});
