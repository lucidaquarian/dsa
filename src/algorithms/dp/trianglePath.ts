import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import {
  generateTriangle,
  triangleRows,
  triangleSchema,
  type TriangleInput,
} from './gridPathInput';
import { indexLabels } from './input';

const source = `function minimumTotal(tri: number[][]): number {
  const rows = tri.length;
  for (let r = rows - 2; r >= 0; r--) {
    for (let c = 0; c <= r; c++) {
      const below = tri[r + 1][c];
      const right = tri[r + 1][c + 1];
      tri[r][c] += Math.min(below, right);
    }
  }
  let c = 0;
  for (let r = 0; r + 1 < rows; r++) {
    if (tri[r + 1][c + 1] < tri[r + 1][c]) c++;
  }
  return tri[0][0];
}
`;

export const trianglePath = defineAlgorithm({
  id: 'triangle-path',
  name: 'Triangle minimum path',
  category: 'dp',
  structure: 'grid',
  complexity: {
    time: { best: 'O(n²)', average: 'O(n²)', worst: 'O(n²)' },
    space: 'O(1)',
  },
  tags: ['bottom-up', 'in-place', 'grid-paths', 'reconstruction'],
  source: { ts: source },
  inputSchema: triangleSchema,
  generateInput: generateTriangle,
  run(input: TriangleInput) {
    const triangle = triangleRows(input);
    const n = triangle.length;
    const cells: CellValue[][] = Array.from({ length: n }, (_, r) =>
      Array.from({ length: n }, (_, c) => (c <= r ? (triangle[r]?.[c] ?? 0) : null)),
    );
    const t = GridTracer.fromCells(cells, {
      rowLabels: indexLabels(n),
      colLabels: indexLabels(n),
    });
    // The one array the algorithm owns: the triangle itself, rewritten in place.
    const tri = triangle.map((row) => row.slice());

    const bottom: CellRef[] = Array.from({ length: n }, (_, c): CellRef => [n - 1, c]);
    t.line(2)
      .say(
        `A triangle of ${plural(n, 'row')}. From (r, c) the next step lands on (r+1, c) or (r+1, c+1). Read it bottom-up: the last row already holds the best total from each of its cells, because there is nothing below them.`,
      )
      .highlightCell(bottom, 'visited');

    const done: CellRef[] = [...bottom];
    // The phases are the rows, bottom-up, and then the walk back down the route they settled.
    //
    // 'row 0' and 'walk down' crowd each other by construction: row 0 is the apex, one cell, so
    // the two markers are always a handful of events apart. Measured, that gap is 9.8% of the
    // track at the rows the generator picks and 7.3% at `Rows` 7 — under the 9% StepAxis wants,
    // so the biggest triangle drops 'walk down' below `lg` and keeps all seven on a desktop.
    // One label hidden on a phone, not a plain axis, which is the rule degrading as intended.
    for (let r = n - 2; r >= 0; r--) {
      t.line(3)
        .say(
          `Row ${r}. Every cell below is settled, so each cell here can be overwritten with its own best total and nothing else is ever needed from row ${r + 1}.`,
        )
        .phase(`row ${r}`);
      t.pointer('row', [r, 0]);
      for (let c = 0; c <= r; c++) {
        const own = tri[r]?.[c] ?? 0;
        const below = tri[r + 1]?.[c] ?? 0;
        const right = tri[r + 1]?.[c + 1] ?? 0;
        t.line(5)
          .say(`(${r}, ${c}) costs ${own}. Below it: ${below} on the left, ${right} on the right.`)
          .pointer('cur', [r, c]);
        t.dependency(
          [r, c],
          [
            [r + 1, c],
            [r + 1, c + 1],
          ],
        );
        const keep = Math.min(below, right);
        const total = own + keep;
        const row = tri[r];
        if (row) row[c] = total;
        t.line(7)
          .say(
            `Keep the cheaper ${keep}: ${own} + ${keep} = ${total}, written straight over the ${own} that was here.`,
          )
          .setCell(r, c, total);
        done.push([r, c]);
        t.highlightCell(done, 'visited');
      }
    }
    t.pointer('row', null);
    t.pointer('cur', null);

    const best = tri[0]?.[0] ?? 0;
    const path: CellRef[] = [[0, 0]];
    t.line(10)
      .say(
        `The apex now holds ${best}, the cheapest total of any route down. The original numbers are gone, but the route can still be read off: at each step go to whichever child is smaller.`,
      )
      .phase('walk down');
    t.pathCell(path);
    let c = 0;
    for (let r = 0; r + 1 < n; r++) {
      const below = tri[r + 1]?.[c] ?? 0;
      const right = tri[r + 1]?.[c + 1] ?? 0;
      if (right < below) c++;
      path.push([r + 1, c]);
      t.line(12)
        .say(
          `Row ${r + 1}: ${Math.min(below, right)} is the smaller child, so step to (${r + 1}, ${c}).`,
        )
        .pathCell(path);
    }
    t.line(14)
      .say(
        `Cheapest total ${best}, over a route of ${plural(n, 'cell')}. No extra table was ever allocated: the triangle now holds the answer where the input used to be.`,
      )
      .highlightCell([[0, 0]], 'found');
    t.auxiliary('result', 'map', {
      total: best,
      columns: path.map(([, col]) => col),
    });
    return t.finish();
  },
});
