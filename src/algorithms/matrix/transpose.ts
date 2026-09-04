import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import { generateSquareInput, sideOf, square, squareSchema, type MatrixInput } from './input';

const source = `function transpose(m: number[][]): number[][] {
  const n = m.length;
  for (let r = 0; r < n; r++)
    for (let c = r + 1; c < n; c++)           // above the diagonal only
      [m[r][c], m[c][r]] = [m[c][r], m[r][c]];
  return m;
}
`;

const labels = (n: number): string[] => Array.from({ length: n }, (_, i) => String(i));

export const matrixTranspose = defineAlgorithm({
  id: 'matrix-transpose',
  name: 'Matrix transpose',
  category: 'array',
  structure: 'grid',
  complexity: { time: { best: 'O(n²)', average: 'O(n²)', worst: 'O(n²)' }, space: 'O(1)' },
  tags: ['matrix', 'in-place', 'reflection'],
  source: { ts: source },
  inputSchema: squareSchema(),
  generateInput: (seed) => generateSquareInput(seed),
  run(input: MatrixInput) {
    const n = sideOf(input.values);
    const t = GridTracer.fromCells(square(input.values), {
      rowLabels: labels(n),
      colLabels: labels(n),
    });
    let swaps = 0;

    if (n < 2) {
      t.note('A matrix with one cell is its own transpose.');
      t.auxiliary('cost', 'map', { side: n, swaps: 0 });
      return t.finish();
    }

    const diagonal = Array.from({ length: n }, (_, i): [number, number] => [i, i]);
    t.line(2)
      .say(
        `Transposing reflects the matrix across its main diagonal: whatever sits at row r, ` +
          'column c ends up at row c, column r. The diagonal itself never moves, so only the ' +
          'cells above it need touching — walking the whole matrix would swap every pair twice ' +
          'and put it back as it started.',
      )
      .highlightCell(diagonal, 'sorted');

    for (let r = 0; r < n; r++) {
      for (let c = r + 1; c < n; c++) {
        const here = t.cell(r, c);
        const there = t.cell(c, r);
        t.line(5)
          .say(
            `Swap (${String(r)}, ${String(c)}) holding ${String(here)} with (${String(c)}, ` +
              `${String(r)}) holding ${String(there)}.`,
          )
          .highlightCell(
            [
              [r, c],
              [c, r],
            ],
            'compare',
          );
        t.setCell(r, c, there);
        t.setCell(c, r, here);
        swaps++;
        t.auxiliary('cost', 'map', { side: n, swaps, 'cells visited': swaps });
      }
    }

    t.line(6)
      .say(
        `Reflected in ${String(swaps)} swaps, which is one for every pair above the diagonal ` +
          `— n(n−1)/2 of them. Nothing was copied to one side, so the matrix was never held ` +
          'twice.',
      )
      .highlightCell([], 'compare');
    t.auxiliary('cost', 'map', { side: n, swaps, 'pairs above the diagonal': (n * (n - 1)) / 2 });
    return t.finish();
  },
});
