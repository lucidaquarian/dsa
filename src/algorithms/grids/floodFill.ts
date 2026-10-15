import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef } from '@/engine/trace';
import { generateGridInput, gridInputSchema, regionGrid, type GridInput } from './input';

const source = `function floodFill(grid: number[][], r: number, c: number, color: number): void {
  const old = grid[r][c];
  if (old === color) return;
  const stack: [number, number][] = [[r, c]];
  while (stack.length > 0) {
    const [i, j] = stack.pop()!;
    if (i < 0 || j < 0 || i >= grid.length || j >= grid[0].length) continue;
    if (grid[i][j] !== old) continue;
    grid[i][j] = color;
    stack.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
}
`;

export const FILL_COLOR = 9;

export const floodFill = defineAlgorithm({
  id: 'flood-fill',
  name: 'Flood fill',
  category: 'graph',
  structure: 'grid',
  complexity: { time: { best: 'O(R·C)', average: 'O(R·C)', worst: 'O(R·C)' }, space: 'O(R·C)' },
  tags: ['grid', 'dfs', 'stack', 'implicit-graph'],
  source: { ts: source },
  inputSchema: gridInputSchema,
  generateInput: (seed) => generateGridInput(seed),
  run(input: GridInput) {
    const t = GridTracer.fromCells(regionGrid(input));
    const rows = t.rows;
    const cols = t.cols;
    const start: CellRef = [0, 0];
    const old = Number(t.cell(0, 0));
    const filled: CellRef[] = [];
    const key = ([r, c]: CellRef) => `${r},${c}`;
    t.line(2)
      .say(
        `Start at the top-left cell, whose value is ${old}. Every connected cell with value ${old} will become ${FILL_COLOR}.`,
      )
      .pointer('start', start);
    // No phase labels here, deliberately: one sweep of one stack, with nothing to be in the
    // middle of. The per-cell 'push' / 'oob' / 'filled' markers this loop used to emit were step
    // markers — usually dozens of them, which the axis drops, but on a draw whose region is a
    // handful of cells they thinned out to five and it labelled them.
    const stack: CellRef[] = [start];
    const show = () => {
      t.auxiliary('stack', 'stack', [...stack].reverse().map(key));
    };
    t.line(4)
      .say('Push the start cell.')
      .auxiliary('stack', 'stack', [key(start)]);
    while (stack.length > 0) {
      const cell = stack.pop();
      if (!cell) break;
      const [i, j] = cell;
      const inBounds = i >= 0 && j >= 0 && i < rows && j < cols;
      t.line(6)
        .say(`Pop (${i}, ${j}).`)
        .auxiliary('stack', 'stack', [...stack].reverse().map(key));
      if (!inBounds) {
        t.line(7).say(`(${i}, ${j}) is outside the grid. Skip.`);
        show();
        continue;
      }
      t.pointer('cur', cell);
      if (Number(t.cell(i, j)) === FILL_COLOR) {
        t.line(8).say(`(${i}, ${j}) is already filled. Skip.`);
        show();
        continue;
      }
      if (Number(t.cell(i, j)) !== old) {
        t.line(8)
          .say(`(${i}, ${j}) holds ${t.cell(i, j)}, not ${old}. Skip.`)
          .highlightCell([cell], 'muted');
        continue;
      }
      filled.push(cell);
      t.line(9).say(`Fill (${i}, ${j}) with ${FILL_COLOR}.`).setCell(i, j, FILL_COLOR);
      t.highlightCell(filled, 'path');
      stack.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
      t.line(10).say('Push the four neighbours.');
      show();
    }
    t.pointer('cur', null);
    t.line(5)
      .say(`Stack empty. ${filled.length} cell${filled.length === 1 ? '' : 's'} filled.`)
      .auxiliary('filled', 'map', { cells: filled.length });
    return t.finish();
  },
});
