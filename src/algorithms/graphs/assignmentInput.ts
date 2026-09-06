import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

export interface AssignmentInput {
  /** The square cost matrix, row by row. The panel edits one flat row of numbers. */
  costs: number[];
}

export const assignmentSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'costs',
      label: 'Costs, row by row (a square matrix)',
      size: { min: 9, max: 36, default: 25 },
      range: [1, 20],
    },
  ],
};

const FALLBACK = [
  9, 11, 14, 11, 7, 6, 15, 13, 13, 10, 12, 13, 6, 8, 8, 11, 9, 10, 12, 9, 7, 12, 14, 10, 14,
];

/** The flat list read back as a square matrix, trimmed or padded to the largest square it holds. */
export function costMatrix(input: AssignmentInput): number[][] {
  const raw = input.costs
    .filter((v) => Number.isFinite(v))
    .map((v) => Math.min(99, Math.max(0, Math.round(v))));
  const values = raw.length >= 4 ? raw : FALLBACK;
  const n = Math.max(2, Math.min(6, Math.floor(Math.sqrt(values.length))));
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => values[i * n + j] ?? 1),
  );
}

/**
 * A draw whose two reductions do not already leave a perfect matching of zeros, so the page
 * reaches the adjustment step at least once. Matrices where they do are common and make a page
 * that shows subtraction twice and then stops, which is the one part of the method nobody
 * needs explaining.
 */
export function generateAssignment(seed: number): AssignmentInput {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < 400; attempt++) {
    const costs = Array.from({ length: 25 }, () => rng.int(4, 16));
    if (adjustmentRounds({ costs }) >= 1) return { costs };
  }
  return { costs: FALLBACK };
}

/** How many times the δ adjustment runs — used to pin the generated default. */
export function adjustmentRounds(input: AssignmentInput): number {
  const a = costMatrix(input).map((row) => row.slice());
  const n = a.length;
  for (const row of a) {
    const m = Math.min(...row);
    for (let j = 0; j < n; j++) row[j] = (row[j] ?? 0) - m;
  }
  for (let j = 0; j < n; j++) {
    const m = Math.min(...a.map((row) => row[j] ?? 0));
    for (let i = 0; i < n; i++) {
      const row = a[i];
      if (row) row[j] = (row[j] ?? 0) - m;
    }
  }
  let rounds = 0;
  while (rounds < 50) {
    const cover = minimumCover(a);
    if (cover.rows.size + cover.cols.size >= n) return rounds;
    const d = minUncovered(a, cover.rows, cover.cols);
    applyDelta(a, cover.rows, cover.cols, d);
    rounds++;
  }
  return rounds;
}

export interface Cover {
  rows: Set<number>;
  cols: Set<number>;
  /** Column matched to each row in the maximum matching of zeros, or -1. */
  matchOfRow: number[];
}

/**
 * A maximum matching among the zeros, by Kuhn's augmenting search. The size of that matching is
 * also the size of the smallest set of lines that covers every zero — König's theorem — and the
 * alternating search below turns one into the other.
 */
export function zeroMatching(a: readonly (readonly number[])[]): number[] {
  const n = a.length;
  const matchOfRow = Array.from({ length: n }, () => -1);
  const matchOfCol = Array.from({ length: n }, () => -1);
  const augment = (row: number, seen: boolean[]): boolean => {
    for (let col = 0; col < n; col++) {
      if ((a[row]?.[col] ?? 1) !== 0 || seen[col]) continue;
      seen[col] = true;
      const holder = matchOfCol[col] ?? -1;
      if (holder === -1 || augment(holder, seen)) {
        matchOfCol[col] = row;
        matchOfRow[row] = col;
        return true;
      }
    }
    return false;
  };
  for (let row = 0; row < n; row++) {
    augment(
      row,
      Array.from({ length: n }, () => false),
    );
  }
  return matchOfRow;
}

/** The smallest set of rows and columns whose lines cover every zero. */
export function minimumCover(a: readonly (readonly number[])[]): Cover {
  const n = a.length;
  const matchOfRow = zeroMatching(a);
  const matchOfCol = Array.from({ length: n }, () => -1);
  matchOfRow.forEach((col, row) => {
    if (col !== -1) matchOfCol[col] = row;
  });
  // Alternating search from every unmatched row: out along a zero, back along a matched pair.
  const seenRow = Array.from({ length: n }, () => false);
  const seenCol = Array.from({ length: n }, () => false);
  const walk = (row: number): void => {
    if (seenRow[row]) return;
    seenRow[row] = true;
    for (let col = 0; col < n; col++) {
      if ((a[row]?.[col] ?? 1) !== 0 || matchOfRow[row] === col || seenCol[col]) continue;
      seenCol[col] = true;
      const back = matchOfCol[col] ?? -1;
      if (back !== -1) walk(back);
    }
  };
  for (let row = 0; row < n; row++) {
    if ((matchOfRow[row] ?? -1) === -1) walk(row);
  }
  const rows = new Set<number>();
  const cols = new Set<number>();
  for (let i = 0; i < n; i++) {
    if (!seenRow[i]) rows.add(i);
    if (seenCol[i]) cols.add(i);
  }
  return { rows, cols, matchOfRow };
}

export function minUncovered(
  a: readonly (readonly number[])[],
  rows: ReadonlySet<number>,
  cols: ReadonlySet<number>,
): number {
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < a.length; i++) {
    if (rows.has(i)) continue;
    for (let j = 0; j < a.length; j++) {
      if (cols.has(j)) continue;
      best = Math.min(best, a[i]?.[j] ?? 0);
    }
  }
  return Number.isFinite(best) ? best : 0;
}

/** Subtract δ from every uncovered cell and add it back to every twice-covered one. */
export function applyDelta(
  a: number[][],
  rows: ReadonlySet<number>,
  cols: ReadonlySet<number>,
  d: number,
): void {
  for (let i = 0; i < a.length; i++) {
    const row = a[i];
    if (!row) continue;
    for (let j = 0; j < row.length; j++) {
      const covered = (rows.has(i) ? 1 : 0) + (cols.has(j) ? 1 : 0);
      if (covered === 0) row[j] = (row[j] ?? 0) - d;
      else if (covered === 2) row[j] = (row[j] ?? 0) + d;
    }
  }
}
