import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';
import type { CellRef } from '@/engine/trace';

/** A rectangular grid whose contents are derived from `seed`, so hand edits stay reproducible. */
export interface GridPathInput {
  rows: number;
  cols: number;
  seed: number;
}

/** A triangle of `rows` rows, row r holding r + 1 numbers, derived from `seed`. */
export interface TriangleInput {
  rows: number;
  seed: number;
}

export function gridPathSchema(rows: number, cols: number, seed: number): InputSchema {
  return {
    fields: [
      { kind: 'int', key: 'rows', label: 'Rows', range: [1, 7], default: rows },
      { kind: 'int', key: 'cols', label: 'Columns', range: [1, 7], default: cols },
      { kind: 'int', key: 'seed', label: 'Pattern', range: [1, 9999], default: seed },
    ],
  };
}

export const triangleSchema: InputSchema = {
  fields: [
    { kind: 'int', key: 'rows', label: 'Rows', range: [1, 7], default: 5 },
    { kind: 'int', key: 'seed', label: 'Pattern', range: [1, 9999], default: 4 },
  ],
};

/** Is there at least one right/down route from the top-left corner to the bottom-right one? */
export function hasRoute(blocked: readonly (readonly boolean[])[]): boolean {
  const rows = blocked.length;
  const cols = blocked[0]?.length ?? 0;
  if (rows === 0 || cols === 0) return false;
  const open = Array.from({ length: rows }, () => Array.from({ length: cols }, () => false));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (blocked[r]?.[c] === true) continue;
      const row = open[r];
      if (!row) continue;
      if (r === 0 && c === 0) row[c] = true;
      else row[c] = (r > 0 && open[r - 1]?.[c] === true) || (c > 0 && row[c - 1] === true);
    }
  }
  return open[rows - 1]?.[cols - 1] === true;
}

/**
 * Blocked cells for a grid-path page. A layout with no obstacle teaches nothing, and one that
 * walls the corner off teaches only that the answer can be zero, so the placement is redrawn
 * until it has at least one obstacle and at least one surviving route. Only a grid too small to
 * hold an obstacle away from both corners comes back empty.
 */
export function blockedGrid(input: GridPathInput): boolean[][] {
  const { rows, cols } = input;
  const empty = (): boolean[][] =>
    Array.from({ length: rows }, () => Array.from({ length: cols }, () => false));
  const candidates: CellRef[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r === 0 && c === 0) continue;
      if (r === rows - 1 && c === cols - 1) continue;
      candidates.push([r, c]);
    }
  }
  if (candidates.length < 2) return empty();
  const rng = createRng(input.seed);
  const wanted = Math.min(Math.max(1, Math.round((rows * cols) / 7)), candidates.length - 1);
  for (let count = wanted; count >= 1; count--) {
    for (let attempt = 0; attempt < 40; attempt++) {
      const grid = empty();
      for (const [r, c] of rng.shuffle(candidates).slice(0, count)) {
        const row = grid[r];
        if (row) row[c] = true;
      }
      if (hasRoute(grid)) return grid;
    }
  }
  return empty();
}

/** The blocked cells of `blockedGrid`, in reading order. */
export function blockedCells(blocked: readonly (readonly boolean[])[]): CellRef[] {
  const cells: CellRef[] = [];
  blocked.forEach((row, r) => {
    row.forEach((isBlocked, c) => {
      if (isBlocked) cells.push([r, c]);
    });
  });
  return cells;
}

export function generateGridPath(seed: number): GridPathInput {
  const rng = createRng(seed);
  return { rows: rng.int(4, 6), cols: rng.int(4, 6), seed: rng.int(1, 9999) };
}

/** The cheapest downward route through a triangle, as the column index reached in each row. */
function bestRoute(triangle: readonly (readonly number[])[]): number[] {
  const rows = triangle.length;
  const dp = triangle.map((row) => row.slice());
  for (let r = rows - 2; r >= 0; r--) {
    for (let c = 0; c <= r; c++) {
      const row = dp[r];
      const below = dp[r + 1];
      if (!row || !below) continue;
      row[c] = (row[c] ?? 0) + Math.min(below[c] ?? 0, below[c + 1] ?? 0);
    }
  }
  const route = [0];
  let c = 0;
  for (let r = 0; r + 1 < rows; r++) {
    const below = dp[r + 1];
    if (!below) break;
    if ((below[c + 1] ?? 0) < (below[c] ?? 0)) c++;
    route.push(c);
  }
  return route;
}

/**
 * A triangle whose cheapest route bends: it takes both kinds of step at least once. A triangle
 * whose answer runs straight down the left edge, or straight down the right, makes the choice at
 * each cell look like it never mattered.
 */
export function triangleRows(input: TriangleInput): number[][] {
  const rows = Math.max(1, input.rows);
  const rng = createRng(input.seed);
  const draw = (): number[][] =>
    Array.from({ length: rows }, (_, r) => Array.from({ length: r + 1 }, () => rng.int(1, 9)));
  if (rows < 3) return draw();
  for (let attempt = 0; attempt < 200; attempt++) {
    const triangle = draw();
    const route = bestRoute(triangle);
    const steps = route.slice(1).map((c, i) => c - (route[i] ?? 0));
    if (steps.includes(0) && steps.includes(1)) return triangle;
  }
  // Reached only if 200 draws in a row run straight down an edge. Its cheapest route costs 17
  // and takes both kinds of step; every prefix of it does too. Taller triangles keep the last
  // draw rather than a triangle of the wrong height.
  const fallback = [[3], [7, 4], [2, 4, 6], [8, 5, 9, 3], [4, 1, 8, 2, 7]];
  if (rows > fallback.length) return draw();
  return fallback.slice(0, rows).map((row) => row.slice());
}

export function generateTriangle(seed: number): TriangleInput {
  const rng = createRng(seed);
  return { rows: rng.int(4, 6), seed: rng.int(1, 9999) };
}
