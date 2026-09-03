import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, HighlightStyle } from '@/engine/trace';
import { generateGridInput, gridInputSchema, landGrid, type GridInput } from './input';

const source = `function countIslands(grid: number[][]): number {
  const seen = new Set<string>();
  let count = 0;
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[0].length; c++) {
      if (grid[r][c] === 0 || seen.has(\`\${r},\${c}\`)) continue;
      count++;
      const queue: [number, number][] = [[r, c]];
      seen.add(\`\${r},\${c}\`);
      while (queue.length > 0) {
        const [i, j] = queue.shift()!;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ni = i + di, nj = j + dj;
          if (ni < 0 || nj < 0 || ni >= grid.length || nj >= grid[0].length) continue;
          if (grid[ni][nj] === 0 || seen.has(\`\${ni},\${nj}\`)) continue;
          seen.add(\`\${ni},\${nj}\`);
          queue.push([ni, nj]);
        }
      }
    }
  }
  return count;
}
`;

const STYLES: HighlightStyle[] = [
  'sorted',
  'visited',
  'path',
  'found',
  'compare',
  'swap',
  'active',
];

export const countIslands = defineAlgorithm({
  id: 'count-islands',
  name: 'Count islands',
  category: 'graph',
  structure: 'grid',
  complexity: { time: { best: 'O(R·C)', average: 'O(R·C)', worst: 'O(R·C)' }, space: 'O(R·C)' },
  tags: ['grid', 'bfs', 'components', 'implicit-graph'],
  source: { ts: source },
  inputSchema: gridInputSchema,
  generateInput: (seed) => generateGridInput(seed),
  run(input: GridInput) {
    const t = GridTracer.fromCells(landGrid(input));
    const rows = t.rows;
    const cols = t.cols;
    const seen = new Set<string>();
    const key = (r: number, c: number) => `${r},${c}`;
    let count = 0;
    const islands: CellRef[][] = [];
    // One highlight per style: islands that share a style are merged so none is overwritten.
    const paint = () => {
      const byStyle = new Map<HighlightStyle, CellRef[]>();
      islands.forEach((cells, k) => {
        const style = STYLES[k % STYLES.length] ?? 'visited';
        byStyle.set(style, [...(byStyle.get(style) ?? []), ...cells]);
      });
      for (const [style, cells] of byStyle) t.highlightCell(cells, style);
    };
    t.line(2)
      .say('1 is land, 0 is water. Scan every cell; each unseen land cell starts a new island.')
      .auxiliary('islands', 'map', { count: 0 });
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (Number(t.cell(r, c)) === 0 || seen.has(key(r, c))) continue;
        count++;
        const cells: CellRef[] = [[r, c]];
        islands.push(cells);
        t.line(7).say(`(${r}, ${c}) is unseen land: island ${count}.`).pointer('start', [r, c]);
        t.auxiliary('islands', 'map', { count });
        const queue: CellRef[] = [[r, c]];
        seen.add(key(r, c));
        t.line(9)
          .say('Explore it with BFS.')
          .auxiliary('queue', 'queue', [key(r, c)]);
        paint();
        while (queue.length > 0) {
          const cell = queue.shift();
          if (!cell) break;
          const [i, j] = cell;
          t.line(11).say(`Dequeue (${i}, ${j}).`).pointer('cur', cell);
          t.auxiliary(
            'queue',
            'queue',
            queue.map(([a, b]) => key(a, b)),
          );
          for (const [di, dj] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ] as const) {
            const ni = i + di;
            const nj = j + dj;
            if (ni < 0 || nj < 0 || ni >= rows || nj >= cols) continue;
            if (Number(t.cell(ni, nj)) === 0 || seen.has(key(ni, nj))) continue;
            seen.add(key(ni, nj));
            cells.push([ni, nj]);
            queue.push([ni, nj]);
            t.line(16)
              .say(`(${ni}, ${nj}) is land and unseen: it joins island ${count}.`)
              .dependency([ni, nj], [[i, j]]);
            paint();
            t.line(17).auxiliary(
              'queue',
              'queue',
              queue.map(([a, b]) => key(a, b)),
            );
          }
        }
        t.pointer('cur', null);
      }
    }
    t.pointer('start', null);
    t.line(22)
      .say(`Scan complete: ${count} island${count === 1 ? '' : 's'}.`)
      .auxiliary('islands', 'map', { count });
    return t.finish();
  },
});
