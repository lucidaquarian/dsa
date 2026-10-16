import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import { generateSquareInput, sideOf, square, squareSchema, type MatrixInput } from './input';

const source = `function rotateClockwise(m: number[][]): number[][] {
  const n = m.length;
  for (let r = 0; r < n; r++)                 // step one: reflect across the diagonal
    for (let c = r + 1; c < n; c++)
      [m[r][c], m[c][r]] = [m[c][r], m[r][c]];
  for (const row of m)                        // step two: reverse each row
    for (let i = 0, j = n - 1; i < j; i++, j--)
      [row[i], row[j]] = [row[j], row[i]];
  return m;
}
`;

const labels = (n: number): string[] => Array.from({ length: n }, (_, i) => String(i));

export const matrixRotate = defineAlgorithm({
  id: 'matrix-rotate',
  name: 'Rotate a matrix 90° in place',
  category: 'array',
  structure: 'grid',
  complexity: { time: { best: 'O(n²)', average: 'O(n²)', worst: 'O(n²)' }, space: 'O(1)' },
  tags: ['matrix', 'in-place', 'reflection', 'rotation'],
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
      t.note('A matrix with one cell looks the same whichever way up it is.');
      t.auxiliary('cost', 'map', { side: n, swaps: 0 });
      return t.finish();
    }

    t.line(2)
      .say(
        `Turning the matrix a quarter turn clockwise sends row r to column n−1−r. Working out ` +
          'where each cell lands and moving it there directly means chasing four-cell cycles. ' +
          'Two simpler passes do the same job: reflect, then reverse.',
      )
      // Emitted, not merely armed: the reflection below arms its own step before anything has
      // been emitted, so this opening was discarded unread.
      .note('two passes, not one');

    // The two passes are the run's phases, and the scrubber labels them.
    t.line(3)
      .say(
        'First the reflection across the main diagonal — the transpose. On its own this is a ' +
          'flip, not a rotation: it puts every column into the right row but in the wrong order.',
      )
      .phase('reflect');
    t.highlightCell(
      Array.from({ length: n }, (_, i): [number, number] => [i, i]),
      'sorted',
    );

    for (let r = 0; r < n; r++) {
      for (let c = r + 1; c < n; c++) {
        const here = t.cell(r, c);
        const there = t.cell(c, r);
        t.line(5)
          .say(`Swap (${String(r)}, ${String(c)}) with (${String(c)}, ${String(r)}).`)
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
        t.auxiliary('cost', 'map', { side: n, stage: 'reflect', swaps });
      }
    }

    t.line(6)
      .say(
        'Reflected. Now reverse each row, which flips the wrong order into the right one and ' +
          'completes the turn.',
      )
      .phase('reverse');
    t.highlightCell([], 'compare');
    t.highlightCell([], 'sorted');

    for (let r = 0; r < n; r++) {
      for (let i = 0, j = n - 1; i < j; i++, j--) {
        const left = t.cell(r, i);
        const right = t.cell(r, j);
        t.line(8)
          .say(
            `Row ${String(r)}: swap ${String(left)} at column ${String(i)} with ` +
              `${String(right)} at column ${String(j)}.`,
          )
          .highlightCell(
            [
              [r, i],
              [r, j],
            ],
            'swap',
          );
        t.setCell(r, i, right);
        t.setCell(r, j, left);
        swaps++;
        t.auxiliary('cost', 'map', { side: n, stage: 'reverse', swaps });
      }
      t.highlightCell(
        Array.from({ length: (r + 1) * n }, (_, k): [number, number] => [Math.floor(k / n), k % n]),
        'sorted',
      );
    }

    t.line(9)
      .say(
        `Turned a quarter clockwise in ${String(swaps)} swaps and no second matrix. Anticlockwise ` +
          'is the same two passes with the order flipped: reverse each row first, then reflect.',
      )
      .highlightCell([], 'swap');
    t.auxiliary('cost', 'map', { side: n, swaps, 'cells moved': swaps * 2 });
    return t.finish();
  },
});
