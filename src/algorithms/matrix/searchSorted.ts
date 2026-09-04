import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import { generateSearchInput, searchSchema, sortedRect, type SearchInput } from './input';

const source = `function search(m: number[][], target: number) {
  let r = 0, c = m[0].length - 1;             // start at the top-right corner
  while (r < m.length && c >= 0) {
    if (m[r][c] === target) return [r, c];
    if (m[r][c] > target) c--;                // too big: its whole column is too big
    else r++;                                 // too small: its whole row is too small
  }
  return null;
}
`;

export const matrixSearch = defineAlgorithm({
  id: 'matrix-search',
  name: 'Search a sorted matrix',
  category: 'array',
  structure: 'grid',
  complexity: { time: { best: 'O(1)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['matrix', 'staircase', 'requires-sorted', 'linear'],
  source: { ts: source },
  inputSchema: searchSchema(),
  generateInput: (seed) => generateSearchInput(seed),
  run(input: SearchInput) {
    const cells = sortedRect(input.values, input.cols);
    const rows = cells.length;
    const cols = cells[0]?.length ?? 0;
    const t = GridTracer.fromCells(cells, {
      rowLabels: Array.from({ length: rows }, (_, i) => String(i)),
      colLabels: Array.from({ length: cols }, (_, i) => String(i)),
    });
    const { target } = input;

    if (rows === 0 || cols === 0) {
      t.note('An empty matrix holds nothing to find.');
      t.auxiliary('search', 'map', { target, found: false });
      return t.finish();
    }

    let r = 0;
    let c = cols - 1;
    let steps = 0;
    /** Every cell ruled out so far. Highlights replace per style, so this is re-sent whole. */
    const dead: [number, number][] = [];

    t.line(2)
      .say(
        `Each row runs left to right and each column runs top to bottom, so the top-right ` +
          'corner is the only cell that is largest in its row and smallest in its column. That ' +
          `makes it the one place where a comparison rules out a whole line at once. Looking ` +
          `for ${String(target)}.`,
      )
      .pointer('at', [r, c]);
    t.auxiliary('search', 'map', { target, at: `0, ${String(cols - 1)}`, ruled_out: 0 });

    while (r < rows && c >= 0) {
      const value = t.cell(r, c) as number;
      steps++;
      if (value === target) {
        t.line(4)
          .say(`${String(value)} is the target, at row ${String(r)}, column ${String(c)}.`)
          .highlightCell([[r, c]], 'found');
        t.pointer('at', null);
        t.line(4).auxiliary('search', 'map', {
          target,
          found: true,
          at: `${String(r)}, ${String(c)}`,
          steps,
          'of cells': rows * cols,
        });
        return t.finish();
      }

      if (value > target) {
        for (let k = r; k < rows; k++) dead.push([k, c]);
        c--;
        t.line(5)
          .say(
            `${String(value)} overshoots ${String(target)}, and everything below it in column ` +
              `${String(c + 1)} is larger still. The whole column is out: step left.`,
          )
          .highlightCell([...dead], 'muted');
      } else {
        for (let k = 0; k <= c; k++) dead.push([r, k]);
        r++;
        t.line(6)
          .say(
            `${String(value)} falls short of ${String(target)}, and everything to its left in ` +
              `row ${String(r - 1)} is smaller still. The whole row is out: step down.`,
          )
          .highlightCell([...dead], 'muted');
      }
      if (r < rows && c >= 0) t.pointer('at', [r, c]);
      t.auxiliary('search', 'map', { target, at: `${String(r)}, ${String(c)}`, steps });
    }

    t.line(8)
      .say(
        `The walk left the matrix without finding ${String(target)}. Every step ruled out a ` +
          `whole row or column, so ${String(steps)} steps were enough to clear all ` +
          `${String(rows * cols)} cells — no need to look at most of them.`,
      )
      .pointer('at', null);
    t.highlightCell(
      Array.from({ length: rows * cols }, (_, k): [number, number] => [
        Math.floor(k / cols),
        k % cols,
      ]),
      'muted',
    );
    t.line(8).auxiliary('search', 'map', {
      target,
      found: false,
      steps,
      'of cells': rows * cols,
    });
    return t.finish();
  },
});
