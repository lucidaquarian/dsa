import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import { generateRectInput, rect, rectSchema, type RectInput } from './input';

const source = `function spiral(m: number[][]): number[] {
  let top = 0, bottom = m.length - 1;
  let left = 0, right = m[0].length - 1;
  const out = [];
  while (top <= bottom && left <= right) {
    for (let c = left; c <= right; c++) out.push(m[top][c]);
    top++;
    for (let r = top; r <= bottom; r++) out.push(m[r][right]);
    right--;
    if (top <= bottom)                        // or a single row is read back
      for (let c = right; c >= left; c--) out.push(m[bottom][c]);
    bottom--;
    if (left <= right)                        // or a single column is
      for (let r = bottom; r >= top; r--) out.push(m[r][left]);
    left++;
  }
  return out;
}
`;

export const matrixSpiral = defineAlgorithm({
  id: 'matrix-spiral',
  name: 'Spiral traversal',
  category: 'array',
  structure: 'grid',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['matrix', 'traversal', 'boundaries'],
  source: { ts: source },
  inputSchema: rectSchema(),
  generateInput: (seed) => generateRectInput(seed),
  run(input: RectInput) {
    const cells = rect(input.values, input.cols);
    const rows = cells.length;
    const cols = cells[0]?.length ?? 0;
    const t = GridTracer.fromCells(cells, {
      rowLabels: Array.from({ length: rows }, (_, i) => String(i)),
      colLabels: Array.from({ length: cols }, (_, i) => String(i)),
    });

    if (rows === 0 || cols === 0) {
      t.note('An empty matrix has nothing to walk.');
      t.auxiliary('visited', 'map', { read: 0 });
      return t.finish();
    }

    let top = 0;
    let bottom = rows - 1;
    let left = 0;
    let right = cols - 1;
    const out: number[] = [];
    const walked: [number, number][] = [];

    /** Read one cell, extending the path so the spiral stays drawn behind the cursor. */
    const take = (r: number, c: number): void => {
      out.push(t.cell(r, c) as number);
      walked.push([r, c]);
      t.pathCell([...walked]);
      t.pointer('at', [r, c]);
      t.auxiliary('visited', 'map', { read: out.length, of: rows * cols, last: t.cell(r, c) });
    };

    t.line(2).say(
      `Four boundaries close in: a top, a bottom, a left and a right. Each pass reads one edge ` +
        'and pulls that boundary in by one, so the walk spirals inwards without ever needing to ' +
        'remember which cells it has already seen.',
    );

    while (top <= bottom && left <= right) {
      t.line(6).say(`Read row ${String(top)} from left to right.`);
      for (let c = left; c <= right; c++) take(top, c);
      top++;

      t.line(8).say(`Now the right column, ${String(right)}, downwards.`);
      for (let r = top; r <= bottom; r++) take(r, right);
      right--;

      if (top <= bottom) {
        t.line(11).say(`Back along row ${String(bottom)}, right to left.`);
        for (let c = right; c >= left; c--) take(bottom, c);
      }
      bottom--;

      if (left <= right) {
        t.line(14).say(`And up column ${String(left)}.`);
        for (let r = bottom; r >= top; r--) take(r, left);
      }
      left++;
    }

    t.line(17)
      .say(
        `All ${String(out.length)} cells read once, in spiral order. The two guards matter more ` +
          'than they look: without them a matrix one row or one column thick gets read back a ' +
          'second time in the opposite direction.',
      )
      .pointer('at', null);
    t.auxiliary('visited', 'map', { read: out.length, of: rows * cols, order: out.join(' ') });
    return t.finish();
  },
});
