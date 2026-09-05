import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

export type CaseShape = 'sorted' | 'random' | 'reversed';

export const SHAPES: CaseShape[] = ['sorted', 'random', 'reversed'];

export interface CaseInput {
  shape: string;
  size: number;
  seed: number;
}

export const caseSchema: InputSchema = {
  fields: [
    { kind: 'select', key: 'shape', label: 'Input shape', options: SHAPES, default: 'random' },
    { kind: 'int', key: 'size', label: 'Values', range: [4, 12], default: 8 },
    { kind: 'int', key: 'seed', label: 'Shuffle seed', range: [1, 99], default: 7 },
  ],
};

/**
 * The same multiset every time — 1..n — so the three cases differ only in arrangement. Using
 * different values as well would leave it open whether the counts moved because of the order or
 * because of the numbers.
 */
export function caseValues(input: CaseInput): number[] {
  const n = Math.max(2, Math.min(12, Math.round(input.size)));
  const ascending = Array.from({ length: n }, (_, i) => i + 1);
  const shape = input.shape;
  if (shape === 'sorted') return ascending;
  if (shape === 'reversed') return [...ascending].reverse();
  const rng = createRng(Math.round(input.seed));
  return rng.shuffle(ascending);
}

/** What the closed forms say the extremes should be, for n values. */
export function predictions(n: number): { best: number; worst: number } {
  return { best: Math.max(0, n - 1), worst: (n * (n - 1)) / 2 };
}

export function generateCaseInput(seed: number): CaseInput {
  return { shape: SHAPES[seed % SHAPES.length] ?? 'random', size: 8, seed: (seed % 99) + 1 };
}

/**
 * Insertion sort's comparisons and shifts, counted by a second implementation that does no
 * tracing. The page is checked against this rather than against itself.
 */
export function referenceCounts(values: readonly number[]): {
  comparisons: number;
  shifts: number;
  sorted: number[];
} {
  const a = [...values];
  let comparisons = 0;
  let shifts = 0;
  for (let i = 1; i < a.length; i++) {
    const v = a[i] ?? 0;
    let j = i - 1;
    while (j >= 0) {
      comparisons++;
      if ((a[j] ?? 0) <= v) break;
      a[j + 1] = a[j] ?? 0;
      shifts++;
      j--;
    }
    a[j + 1] = v;
  }
  return { comparisons, shifts, sorted: a };
}
