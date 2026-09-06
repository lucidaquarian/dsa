import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

/* ------------------------------------------------------------------ digit DP */

export interface DigitInput {
  bound: number;
  maxSum: number;
}

/** Widest table the grid renderer stays readable at: 14 columns and four rows. */
export const MAX_SUM = 13;

export const digitSchema: InputSchema = {
  fields: [
    { kind: 'int', key: 'bound', label: 'Count from 0 up to N', range: [10, 999], default: 314 },
    { kind: 'int', key: 'maxSum', label: 'Digit sum at most', range: [1, MAX_SUM], default: 9 },
  ],
};

export interface DigitShape {
  bound: number;
  maxSum: number;
  digits: number[];
}

export function digitShape(input: DigitInput): DigitShape {
  const bound = Math.max(10, Math.min(999, Math.round(input.bound)));
  const maxSum = Math.max(1, Math.min(MAX_SUM, Math.round(input.maxSum)));
  return { bound, maxSum, digits: Array.from(String(bound), (c) => Number(c)) };
}

/** Digits of a non-negative integer, added up. */
export function digitSum(x: number): number {
  let sum = 0;
  for (let y = Math.abs(Math.trunc(x)); y > 0; y = Math.floor(y / 10)) sum += y % 10;
  return sum;
}

/**
 * How many of 0, 1, ..., N have a digit sum of at most `cap`, counted one number at a time.
 * Written from the definition — this is the thing digit DP exists to avoid doing, and it is
 * what the page is checked against.
 */
export function referenceCount(bound: number, cap: number): number {
  let total = 0;
  for (let x = 0; x <= bound; x++) if (digitSum(x) <= cap) total += 1;
  return total;
}

/**
 * A bound and a cap where the technique has something to show.
 *
 * Every digit of N is at least 1, so at every position there is a digit strictly below N's that
 * releases the tight constraint — the frame the whole page is built around. The cap sits just
 * above N's own digit sum, so the tight prefix survives to the last row (N itself is counted)
 * while the cap still excludes numbers below N, which is what makes the table worth filling.
 */
export function generateDigit(seed: number): DigitInput {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < 500; attempt++) {
    const digits = [rng.int(1, 4), rng.int(1, 4), rng.int(1, 4)];
    const bound = (digits[0] ?? 1) * 100 + (digits[1] ?? 1) * 10 + (digits[2] ?? 1);
    const own = digitSum(bound);
    const maxSum = own + rng.int(1, 3);
    if (maxSum > MAX_SUM) continue;
    const answer = referenceCount(bound, maxSum);
    // The cap has to exclude something (or the table counts every number) and admit something.
    if (answer <= 1 || answer > bound) continue;
    return { bound, maxSum };
  }
  // 314 has digit sum 8, so a cap of 9 keeps 314 itself and still rejects 199, 289, 379, ...
  return { bound: 314, maxSum: 9 };
}
