import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import { chooseSchema, generateChoose, type ChooseInput } from './input';

const source = `function pascal(rows: number): number[][] {
  const tri: number[][] = [[1]];
  for (let n = 1; n < rows; n++) {
    const row = [1];
    for (let k = 1; k < n; k++) {
      row.push(tri[n - 1][k - 1] + tri[n - 1][k]);  // the two cells above
    }
    row.push(1);
    tri.push(row);
  }
  return tri;                                       // tri[n][k] is n choose k
}
`;

export const pascalTriangle = defineAlgorithm({
  id: 'pascals-triangle',
  name: "Pascal's triangle",
  category: 'maths',
  structure: 'grid',
  complexity: { time: { best: 'O(n²)', average: 'O(n²)', worst: 'O(n²)' }, space: 'O(n²)' },
  tags: ['combinatorics', 'binomial', 'table'],
  source: { ts: source },
  inputSchema: chooseSchema,
  generateInput: (seed) => generateChoose(seed),
  run(input: ChooseInput) {
    const rows = Math.max(2, Math.min(12, Math.round(input.rows)));
    const n = Math.max(0, Math.min(rows - 1, Math.round(input.n)));
    const k = Math.max(0, Math.min(n, Math.round(input.k)));
    const cells: CellValue[][] = Array.from({ length: rows }, () =>
      Array.from({ length: rows }, () => null),
    );
    const t = GridTracer.fromCells(cells, {
      rowLabels: Array.from({ length: rows }, (_, r) => `n=${String(r)}`),
      colLabels: Array.from({ length: rows }, (_, c) => `k=${String(c)}`),
    });

    const tri: number[][] = [];

    t.line(2)
      .say(
        'Each cell is the number of ways to choose k things from n. The whole triangle follows ' +
          'from one fact: a choice from n either takes the newest item or leaves it, so the ' +
          'count is the sum of the two counts directly above.',
      )
      .setCell(0, 0, 1);
    tri.push([1]);
    t.highlightCell([[0, 0]], 'found');

    for (let row = 1; row < rows; row++) {
      const previous = tri[row - 1] ?? [1];
      const values = [1];
      t.line(4)
        .say(`Row ${String(row)} starts with 1 — there is one way to choose nothing.`)
        .setCell(row, 0, 1);
      for (let col = 1; col < row; col++) {
        const left = previous[col - 1] ?? 0;
        const right = previous[col] ?? 0;
        values.push(left + right);
        t.line(6)
          .say(
            `${String(left)} + ${String(right)} = ${String(left + right)}: choosing ` +
              `${String(col)} from ${String(row)} either takes the new item (and ` +
              `${String(col - 1)} from the rest) or does not (and ${String(col)} from the rest).`,
          )
          .setCell(row, col, left + right);
        t.dependency(
          [row, col],
          [
            [row - 1, col - 1],
            [row - 1, col],
          ],
        );
      }
      if (row > 0) {
        values.push(1);
        t.line(8).say(`And ends with 1 — one way to take everything.`).setCell(row, row, 1);
      }
      tri.push(values);
    }

    const answer = tri[n]?.[k] ?? 1;
    const rowTotal = (tri[n] ?? []).reduce((a, b) => a + b, 0);
    // Ordered choices: each unordered choice of k can be arranged in k! ways.
    let factorial = 1;
    for (let i = 2; i <= k; i++) factorial *= i;
    const ordered = answer * factorial;
    t.line(11)
      .say(
        `Reading row ${String(n)}, position ${String(k)}: ${String(n)} choose ${String(k)} is ` +
          `${String(answer)}. No multiplication or division was needed — every entry came from ` +
          `two additions. Row ${String(n)} adds to ${String(rowTotal)}, which is 2^${String(n)}: ` +
          'every subset of n things is counted exactly once across the row. And if the order ' +
          `within the choice matters, multiply by ${String(k)}! to get ${String(ordered)} — the ` +
          'same choices, each counted once per arrangement.',
      )
      // The row first, then the cell: later highlights win, so the answer must be marked last.
      .highlightCell(
        Array.from({ length: n + 1 }, (_, c): CellRef => [n, c]),
        'compare',
      );
    t.highlightCell([[n, k]], 'found');
    t.auxiliary('result', 'map', {
      'n choose k': `${String(n)}C${String(k)} = ${String(answer)}`,
      'n permute k': `${String(n)}P${String(k)} = ${String(ordered)}`,
      'row total': rowTotal,
      'two to the n': 2 ** n,
      'cells filled': plural(
        tri.reduce((sum, r) => sum + r.length, 0),
        'cell',
      ),
    });
    return t.finish();
  },
});
