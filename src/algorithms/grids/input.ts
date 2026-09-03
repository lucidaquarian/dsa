import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';
import type { CellValue } from '@/engine/trace';

export interface GridInput {
  rows: number;
  cols: number;
  /** Pattern seed; the grid is derived from rows, cols, and seed so edits stay reproducible. */
  seed: number;
}

export const gridInputSchema: InputSchema = {
  fields: [
    { kind: 'int', key: 'rows', label: 'Rows', range: [2, 10], default: 6 },
    { kind: 'int', key: 'cols', label: 'Columns', range: [2, 12], default: 8 },
    { kind: 'int', key: 'seed', label: 'Pattern', range: [1, 9999], default: 7 },
  ],
};

export function generateGridInput(seed: number): GridInput {
  const rng = createRng(seed);
  return { rows: rng.int(4, 7), cols: rng.int(5, 9), seed: rng.int(1, 9999) };
}

/** Blobby regions with values 0..colors-1, grown from random seeds so fills have shape. */
export function regionGrid(input: GridInput, colors = 3): CellValue[][] {
  const rng = createRng(input.seed);
  const { rows, cols } = input;
  const grid: number[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => -1),
  );
  const frontier: [number, number, number][] = [];
  const seeds = Math.max(colors, Math.floor((rows * cols) / 6));
  for (let k = 0; k < seeds; k++)
    frontier.push([rng.int(0, rows - 1), rng.int(0, cols - 1), k % colors]);
  while (frontier.length > 0) {
    const idx = rng.int(0, frontier.length - 1);
    const [r, c, v] = frontier.splice(idx, 1)[0] ?? [0, 0, 0];
    if ((grid[r]?.[c] ?? 0) !== -1) continue;
    const row = grid[r];
    if (row) row[c] = v;
    for (const [dr, dc] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nr = r + (dr ?? 0);
      const nc = c + (dc ?? 0);
      if (nr >= 0 && nc >= 0 && nr < rows && nc < cols && (grid[nr]?.[nc] ?? 0) === -1)
        frontier.push([nr, nc, v]);
    }
  }
  return grid.map((row) => row.map((v) => (v === -1 ? 0 : v)));
}

/** Water (0) and land (1) with about 45% land. */
export function landGrid(input: GridInput): CellValue[][] {
  const rng = createRng(input.seed);
  return Array.from({ length: input.rows }, () =>
    Array.from({ length: input.cols }, () => (rng.next() < 0.45 ? 1 : 0)),
  );
}
