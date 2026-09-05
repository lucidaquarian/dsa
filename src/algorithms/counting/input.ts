import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

export interface ChooseInput {
  rows: number;
  n: number;
  k: number;
}

export const chooseSchema: InputSchema = {
  fields: [
    { kind: 'int', key: 'rows', label: 'Rows of the triangle', range: [2, 12], default: 9 },
    { kind: 'int', key: 'n', label: 'n (row to read)', range: [0, 11], default: 7 },
    { kind: 'int', key: 'k', label: 'k (position in it)', range: [0, 11], default: 3 },
  ],
};

/** Binomial coefficient by multiplying and dividing, which never builds a triangle. */
export function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let total = 1;
  for (let i = 0; i < Math.min(k, n - k); i++) total = (total * (n - i)) / (i + 1);
  return Math.round(total);
}

/**
 * A row deep enough that the coefficient is not on an edge, where every triangle reads 1 and
 * the rule that each cell is the sum of the two above shows nothing.
 */
export function generateChoose(seed: number): ChooseInput {
  const rng = createRng(seed);
  const rows = rng.int(8, 10);
  const n = rng.int(5, rows - 2);
  const k = rng.int(2, n - 2);
  return { rows, n, k };
}

export interface CatalanInput {
  n: number;
}

export const catalanSchema: InputSchema = {
  fields: [{ kind: 'int', key: 'n', label: 'n', range: [0, 12], default: 5 }],
};

export function catalan(n: number): number {
  const c = [1];
  for (let i = 1; i <= n; i++) {
    let total = 0;
    for (let j = 0; j < i; j++) total += (c[j] ?? 0) * (c[i - 1 - j] ?? 0);
    c[i] = total;
  }
  return c[n] ?? 1;
}

/** Every balanced bracket sequence of n pairs, which is what the number counts. */
export function bracketSequences(n: number): string[] {
  const out: string[] = [];
  const walk = (text: string, open: number, closed: number): void => {
    if (text.length === 2 * n) {
      out.push(text);
      return;
    }
    if (open < n) walk(`${text}(`, open + 1, closed);
    if (closed < open) walk(`${text})`, open, closed + 1);
  };
  walk('', 0, 0);
  return out;
}

export function generateCatalan(seed: number): CatalanInput {
  const rng = createRng(seed);
  // Four or five: the sequences still fit on the page, and the number is past the point where
  // it could be mistaken for something simpler.
  return { n: rng.int(4, 5) };
}

export interface FibPowerInput {
  n: number;
}

export const fibPowerSchema: InputSchema = {
  fields: [{ kind: 'int', key: 'n', label: 'Fibonacci index', range: [1, 60], default: 25 }],
};

export function fibonacci(n: number): number {
  let [a, b] = [0, 1];
  for (let i = 0; i < n; i++) [a, b] = [b, a + b];
  return a;
}

export const bitsOf = (n: number): number[] => {
  const out: number[] = [];
  let left = n;
  while (left > 0) {
    out.push(left % 2);
    left = Math.floor(left / 2);
  }
  return out.length === 0 ? [0] : out;
};

/**
 * An exponent with both kinds of binary digit, so the page shows a squaring that multiplies
 * nothing in as well as one that does. A power of two would only ever square.
 */
export function generateFibPower(seed: number): FibPowerInput {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < 100; attempt++) {
    const n = rng.int(11, 40);
    const digits = bitsOf(n);
    if (digits.includes(0) && digits.filter((d) => d === 1).length >= 2) return { n };
  }
  return { n: 25 };
}
