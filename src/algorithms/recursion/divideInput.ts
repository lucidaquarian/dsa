import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

/**
 * Inputs for the divide-and-conquer pages. They share nothing but this file: each page splits a
 * different thing, so the only common part is the shape of the panel that sets it up.
 */

export interface QueensInput {
  n: number;
}

export const queensSchema: InputSchema = {
  fields: [{ kind: 'int', key: 'n', label: 'Queens', range: [3, 7], default: 6 }],
};

/**
 * Board sizes whose first solution is worth watching. Five walks straight down to an answer
 * without ever backing out, which is the one thing a backtracking page has to show.
 */
const QUEEN_SIZES = [4, 6, 6, 7];

export function generateQueens(seed: number): QueensInput {
  const rng = createRng(seed);
  return { n: QUEEN_SIZES[rng.int(0, QUEEN_SIZES.length - 1)] ?? 6 };
}

export interface KaratsubaInput {
  a: number;
  b: number;
}

export const karatsubaSchema: InputSchema = {
  fields: [
    { kind: 'int', key: 'a', label: 'First factor', range: [10, 9999], default: 1234 },
    { kind: 'int', key: 'b', label: 'Second factor', range: [10, 9999], default: 5678 },
  ],
};

/** Digits in a whole number, at least one. */
export function digits(x: number): number {
  return Math.max(1, Math.abs(x)).toString().length;
}

/**
 * The width both factors are padded to: a power of two, so every split is exactly even and the
 * recursion bottoms out on single digits rather than on a ragged remainder.
 */
export function splitWidth(a: number, b: number): number {
  const wanted = Math.max(digits(a), digits(b));
  let width = 1;
  while (width < wanted) width *= 2;
  return width;
}

export function generateKaratsuba(seed: number): KaratsubaInput {
  const rng = createRng(seed);
  // Four digits each: two splits, nine digit products against the sixteen long multiplication
  // writes down. Two-digit factors show the same trick but only one level of it.
  return { a: rng.int(1000, 9999), b: rng.int(1000, 9999) };
}

export interface StrassenInput {
  values: number[];
}

export const strassenSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'values',
      label: 'A then B, row by row',
      size: { min: 8, max: 8, default: 8 },
      range: [1, 9],
    },
  ],
};

export function generateStrassen(seed: number): StrassenInput {
  const rng = createRng(seed);
  return { values: Array.from({ length: 8 }, () => rng.int(1, 9)) };
}

export interface InversionsInput {
  values: number[];
}

export const inversionsSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'values',
      label: 'Values',
      size: { min: 2, max: 24, default: 10 },
      range: [1, 99],
    },
  ],
};

/** Pairs out of order, counted the slow and obvious way. Used only to reject dull inputs. */
function inversionsOf(values: readonly number[]): number {
  let total = 0;
  for (let i = 0; i < values.length; i++)
    for (let j = i + 1; j < values.length; j++) if ((values[i] ?? 0) > (values[j] ?? 0)) total++;
  return total;
}

/**
 * Ten distinct values that are neither sorted nor reversed. A run on an almost-sorted list
 * counts nothing at most merges, and a reversed one counts a block at every single step; both
 * hide the thing the page is about, which is one step standing for several pairs.
 */
export function generateInversions(seed: number): InversionsInput {
  const rng = createRng(seed);
  const pool = Array.from({ length: 99 }, (_, i) => i + 1);
  for (let attempt = 0; attempt < 200; attempt++) {
    const values = rng.shuffle(pool).slice(0, 10);
    const count = inversionsOf(values);
    if (count >= 15 && count <= 35) return { values };
  }
  return { values: [42, 7, 63, 15, 88, 24, 51, 3, 70, 36] };
}
