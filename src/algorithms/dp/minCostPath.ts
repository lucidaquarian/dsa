import { gridFromCells } from '@/engine/reducers/grid';
import { createRng } from '@/engine/random';
import { defineAlgorithm, type InputSchema } from '@/engine/registry';
import { CompositeTracer } from '@/engine/tracer';
import type { CellRef, EventMap, PanelEvent } from '@/engine/trace';
import { indexLabels } from './input';

const source = `function minCostPath(cost: number[][]): number {
  const R = cost.length, C = cost[0].length;
  const dp = cost.map((row) => row.slice());
  for (let r = 0; r < R; r++) {
    for (let c = 0; c < C; c++) {
      if (r === 0 && c === 0) continue;
      const up = r > 0 ? dp[r - 1][c] : Infinity;
      const left = c > 0 ? dp[r][c - 1] : Infinity;
      dp[r][c] += Math.min(up, left);
    }
  }
  return dp[R - 1][C - 1];
}
`;

export interface MinCostInput {
  rows: number;
  cols: number;
  seed: number;
}

const schema: InputSchema = {
  fields: [
    { kind: 'int', key: 'rows', label: 'Rows', range: [1, 7], default: 4 },
    { kind: 'int', key: 'cols', label: 'Columns', range: [1, 8], default: 5 },
    { kind: 'int', key: 'seed', label: 'Pattern', range: [1, 9999], default: 3 },
  ],
};

/** Cost cells 1..9 derived from the seed so edits stay reproducible. */
export function costGrid(input: MinCostInput): number[][] {
  const rng = createRng(input.seed);
  return Array.from({ length: input.rows }, () =>
    Array.from({ length: input.cols }, () => rng.int(1, 9)),
  );
}

const COST = 'cost';
const DP = 'dp';
const cost = (event: EventMap['grid']): PanelEvent => ({ name: COST, kind: 'grid', event });
const dp = (event: EventMap['grid']): PanelEvent => ({ name: DP, kind: 'grid', event });

export const minCostPath = defineAlgorithm({
  id: 'min-cost-path',
  name: 'Minimum cost path',
  category: 'dp',
  structure: 'composite',
  complexity: {
    time: { best: 'O(R·C)', average: 'O(R·C)', worst: 'O(R·C)' },
    space: 'O(R·C)',
  },
  tags: ['bottom-up', '2d-table', 'grid-paths', 'reconstruction'],
  source: { ts: source },
  inputSchema: schema,
  generateInput: (seed) => {
    const rng = createRng(seed);
    return { rows: rng.int(3, 5), cols: rng.int(3, 6), seed: rng.int(1, 9999) };
  },
  run(input: MinCostInput) {
    const grid = costGrid(input);
    const R = grid.length;
    const C = grid[0]?.length ?? 0;
    const labels = { rowLabels: indexLabels(R), colLabels: indexLabels(C) };
    const t = CompositeTracer.of(
      [
        { name: COST, kind: 'grid', title: 'cost', state: gridFromCells(grid, labels) },
        {
          name: DP,
          kind: 'grid',
          title: 'dp (cheapest way to reach)',
          state: gridFromCells(grid, labels),
        },
      ],
      { weights: [1, 1], direction: 'row' },
    );
    const table: number[][] = grid.map((row) => row.slice());
    t.line(3)
      .say('dp starts as a copy of the costs; each cell will add the cheaper of its two ways in.')
      .panels(dp({ type: 'note', text: 'copy' }));
    // The phases are the rows of the fill, and then the walk back from the far corner.
    //
    // This page sits exactly on the axis's ceiling. `Rows` is capped at 7 by the schema, which
    // makes seven row labels plus 'walk back' — eight, the most ticks StepAxis will draw. One
    // more row and `phaseTicks` returns nothing at all, so the axis goes dark on the biggest
    // inputs instead of thinning out. Whoever widens that field has to coarsen these labels in
    // the same change: rows in pairs, or the fill marked once rather than per row.
    for (let r = 0; r < R; r++) {
      for (let c = 0; c < C; c++) {
        if (r === 0 && c === 0) {
          t.line(6)
            .say(`The start costs its own value, ${grid[0]?.[0] ?? 0}.`)
            .phase('row 0');
          t.panels(dp({ type: 'highlightCell', cells: [[0, 0]], style: 'sorted' }));
          continue;
        }
        const up = r > 0 ? (table[r - 1]?.[c] ?? Infinity) : Infinity;
        const left = c > 0 ? (table[r]?.[c - 1] ?? Infinity) : Infinity;
        const sources: CellRef[] = [];
        if (r > 0) sources.push([r - 1, c]);
        if (c > 0) sources.push([r, c - 1]);
        const own = grid[r]?.[c] ?? 0;
        const total = own + Math.min(up, left);
        const from = up <= left ? 'above' : 'the left';
        t.line(9).say(
          `(${r}, ${c}) costs ${own}; reach it from ${from} for ${Math.min(up, left)}: ${own} + ${Math.min(up, left)} = ${total}.`,
        );
        if (c === 0) t.phase(`row ${r}`);
        t.panels(
          cost({ type: 'pointer', name: 'cur', cell: [r, c] }),
          dp({ type: 'pointer', name: 'cur', cell: [r, c] }),
          dp({ type: 'dependency', target: [r, c], sources }),
        );
        const row = table[r];
        if (row) row[c] = total;
        t.panels(
          dp({ type: 'setCell', row: r, col: c, value: total }),
          dp({
            type: 'highlightCell',
            cells: Array.from({ length: r * C + c + 1 }, (_, k) => [Math.floor(k / C), k % C]),
            style: 'sorted',
          }),
        );
      }
    }
    const path: CellRef[] = [];
    let r = R - 1;
    let c = C - 1;
    while (r > 0 || c > 0) {
      path.unshift([r, c]);
      const up = r > 0 ? (table[r - 1]?.[c] ?? Infinity) : Infinity;
      const left = c > 0 ? (table[r]?.[c - 1] ?? Infinity) : Infinity;
      if (up <= left) r--;
      else c--;
    }
    path.unshift([0, 0]);
    const best = table[R - 1]?.[C - 1] ?? 0;
    t.line(12)
      .say(
        `Cheapest path costs ${best}. Walking back from the corner, always step to the cheaper neighbour: ${path
          .map(([a, b]) => `(${a},${b})`)
          .join(' → ')}.`,
      )
      .phase('walk back');
    t.panels(
      cost({ type: 'pointer', name: 'cur', cell: null }),
      dp({ type: 'pointer', name: 'cur', cell: null }),
      dp({ type: 'pathCell', cells: path }),
      cost({ type: 'pathCell', cells: path }),
    );
    t.auxiliary('result', 'map', { cost: best, steps: path.length - 1 });
    return t.finish();
  },
});
