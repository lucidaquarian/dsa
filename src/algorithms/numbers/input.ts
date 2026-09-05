import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

export interface PairInput {
  a: number;
  b: number;
}

export const gcdSchema: InputSchema = {
  fields: [
    { kind: 'int', key: 'a', label: 'a', range: [1, 9999], default: 1071 },
    { kind: 'int', key: 'b', label: 'b', range: [1, 9999], default: 462 },
  ],
};

/** Rounds Euclid takes, counted by the definition rather than by the page. */
export function euclidRounds(a: number, b: number): number {
  let [x, y] = [a, b];
  let rounds = 0;
  while (y !== 0) {
    [x, y] = [y, x % y];
    rounds++;
  }
  return rounds;
}

export const gcdOf = (a: number, b: number): number => (b === 0 ? a : gcdOf(b, a % b));

/**
 * A pair that takes several rounds and does not divide evenly at the first step. Numbers where
 * b divides a exactly finish in one round and show nothing of the descent.
 */
export function generatePair(seed: number): PairInput {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < 300; attempt++) {
    const a = rng.int(200, 3000);
    const b = rng.int(60, a - 1);
    const rounds = euclidRounds(a, b);
    // Between four and seven rounds: enough to see the remainders fall, few enough to draw.
    if (rounds >= 4 && rounds <= 7) return { a, b };
  }
  return { a: 1071, b: 462 };
}

export interface PowerInput {
  base: number;
  exponent: number;
  modulus: number;
}

export const PRIMES = [
  101, 103, 107, 109, 113, 127, 131, 137, 139, 149, 151, 157, 163, 167, 173, 179, 181, 191, 193,
  197, 199, 211, 223, 227, 229, 233, 239, 241, 251, 257,
] as const;

export const powerSchema: InputSchema = {
  fields: [
    { kind: 'int', key: 'base', label: 'Base', range: [2, 99], default: 7 },
    { kind: 'int', key: 'exponent', label: 'Exponent', range: [0, 255], default: 45 },
    { kind: 'int', key: 'modulus', label: 'Modulus', range: [2, 9999], default: 199 },
  ],
};

/** Repeated multiplication, which is what the halving replaces. */
export function slowPower(base: number, exponent: number, modulus: number): number {
  let value = 1 % modulus;
  for (let i = 0; i < exponent; i++) value = (value * base) % modulus;
  return value;
}

export const bits = (n: number): number[] => {
  const out: number[] = [];
  let left = n;
  while (left > 0) {
    out.push(left % 2);
    left = Math.floor(left / 2);
  }
  return out.length === 0 ? [0] : out;
};

/**
 * An exponent whose binary form has both kinds of digit, so the page shows a step that squares
 * without multiplying as well as one that does both. A power of two would show only the first.
 */
export function generatePower(seed: number): PowerInput {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < 300; attempt++) {
    const exponent = rng.int(20, 120);
    const digits = bits(exponent);
    if (!digits.includes(0) || digits.filter((d) => d === 1).length < 3) continue;
    return {
      base: rng.int(3, 20),
      exponent,
      modulus: PRIMES[rng.int(0, PRIMES.length - 1)] ?? 199,
    };
  }
  return { base: 7, exponent: 45, modulus: 199 };
}

export interface InverseInput {
  value: number;
  modulus: number;
}

export const inverseSchema: InputSchema = {
  fields: [
    { kind: 'int', key: 'value', label: 'Value', range: [1, 9998], default: 40 },
    { kind: 'int', key: 'modulus', label: 'Modulus (prime)', range: [2, 9999], default: 101 },
  ],
};

/** An inverse found by trying every residue, which is the definition being computed faster. */
export function inverseBySearch(value: number, modulus: number): number | null {
  for (let x = 1; x < modulus; x++) if ((value * x) % modulus === 1) return x;
  return null;
}

export function generateInverse(seed: number): InverseInput {
  const rng = createRng(seed);
  const modulus = PRIMES[rng.int(0, 9)] ?? 101;
  // Not 1 and not its own inverse, so the answer is not something the reader can guess.
  for (let attempt = 0; attempt < 100; attempt++) {
    const value = rng.int(2, modulus - 2);
    const inverse = inverseBySearch(value, modulus);
    if (inverse !== null && inverse !== value) return { value, modulus };
  }
  return { value: 40, modulus: 101 };
}

export interface FactorInput {
  n: number;
}

export const factorSchema: InputSchema = {
  fields: [
    { kind: 'int', key: 'n', label: 'Number to factorise', range: [2, 99999], default: 360 },
  ],
};

export function factorsOf(n: number): number[] {
  const out: number[] = [];
  let left = n;
  for (let d = 2; d * d <= left; d++) {
    while (left % d === 0) {
      out.push(d);
      left /= d;
    }
  }
  if (left > 1) out.push(left);
  return out;
}

/**
 * A number with a repeated small factor and one prime larger than any tried before it, so the
 * page shows both the inner loop and the reason the leftover is prime.
 */
export function generateFactor(seed: number): FactorInput {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < 300; attempt++) {
    const n = rng.int(120, 9000);
    const factors = factorsOf(n);
    const repeated = factors.some((f, i) => factors[i + 1] === f);
    const big = (factors[factors.length - 1] ?? 0) > 20;
    if (repeated && big && factors.length >= 3) return { n };
  }
  return { n: 360 };
}
