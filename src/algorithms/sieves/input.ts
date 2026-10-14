import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

export interface LimitInput {
  limit: number;
}

export const COLUMNS = 10;

export const sieveSchema: InputSchema = {
  fields: [{ kind: 'int', key: 'limit', label: 'Sieve up to', range: [4, 120], default: 60 }],
};

/** Primes up to n, by the definition: nothing below the root divides them. */
export function primesUpTo(n: number): number[] {
  const out: number[] = [];
  for (let candidate = 2; candidate <= n; candidate++) {
    let prime = true;
    for (let d = 2; d * d <= candidate; d++)
      if (candidate % d === 0) {
        prime = false;
        break;
      }
    if (prime) out.push(candidate);
  }
  return out;
}

export function generateLimit(seed: number): LimitInput {
  const rng = createRng(seed);
  // A whole number of rows, and large enough that starting at p squared skips visible work.
  return { limit: COLUMNS * rng.int(5, 9) };
}

export interface SegmentInput {
  low: number;
  high: number;
}

/**
 * The widest window the page can animate. Every step holds a snapshot of every cell in the
 * window, so the trace grows with the square of the width: measured at 109MB for 500 numbers
 * and 3.3GB for 4,000, and the 9,199 the two fields allow between them ran an 8GB heap out
 * after two minutes. The generator asks for 40 to 60, and the default is 60.
 */
export const MAX_SEGMENT_WIDTH = 200;

export const segmentSchema: InputSchema = {
  fields: [
    { kind: 'int', key: 'low', label: 'Window from', range: [2, 9000], default: 240 },
    { kind: 'int', key: 'high', label: 'Window to', range: [3, 9200], default: 299 },
  ],
  // Neither field can see the other, and it is the distance between them that has to be bounded.
  check: (input) => {
    const low = input.low;
    const high = input.high;
    if (typeof low !== 'number' || typeof high !== 'number') return null;
    const width = Math.round(high) - Math.round(low) + 1;
    return width > MAX_SEGMENT_WIDTH
      ? `The window holds ${String(width)} numbers; this page draws at most ` +
          `${String(MAX_SEGMENT_WIDTH)} at a time.`
      : null;
  },
};

/**
 * A window well away from zero, a whole number of rows wide, holding at least a few primes.
 * A window starting at 2 is just the plain sieve, and one with no primes in it ends on an
 * empty answer.
 */
export function generateSegment(seed: number): SegmentInput {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < 200; attempt++) {
    const width = COLUMNS * rng.int(4, 6);
    const low = COLUMNS * rng.int(12, 90);
    const high = low + width - 1;
    const found = primesUpTo(high).filter((p) => p >= low);
    if (found.length >= 4 && found.length <= 12) return { low, high };
  }
  return { low: 240, high: 299 };
}

export interface NumberInput {
  n: number;
}

export const numberSchema: InputSchema = {
  fields: [{ kind: 'int', key: 'n', label: 'Number to test', range: [2, 99999], default: 899 }],
};

export const isPrime = (n: number): boolean => {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
};

/**
 * Half the seeds are prime; the composites have no small factor, so trial division has to walk
 * most of the way to the square root instead of stopping at 2.
 */
export function generateCandidate(seed: number): NumberInput {
  const rng = createRng(seed);
  const wantPrime = rng.next() < 0.5;
  for (let attempt = 0; attempt < 400; attempt++) {
    const n = rng.int(300, 3000) | 1;
    const prime = isPrime(n);
    if (prime !== wantPrime) continue;
    if (prime) return { n };
    // Smallest factor above ten, so the walk is worth watching.
    let smallest = n;
    for (let d = 2; d * d <= n; d++)
      if (n % d === 0) {
        smallest = d;
        break;
      }
    if (smallest > 10) return { n };
  }
  return { n: 899 };
}

/** Writes an even number as d·2^s with d odd, which is what Miller-Rabin needs first. */
export function splitOdd(value: number): { d: number; s: number } {
  let d = value;
  let s = 0;
  while (d % 2 === 0) {
    d /= 2;
    s++;
  }
  return { d, s };
}

export function powerMod(base: number, exponent: number, modulus: number): number {
  let result = 1 % modulus;
  let b = base % modulus;
  let e = exponent;
  while (e > 0) {
    if (e % 2 === 1) result = (result * b) % modulus;
    b = (b * b) % modulus;
    e = Math.floor(e / 2);
  }
  return result;
}

/**
 * Odd numbers above 30, half of them prime and the composites chosen without a tiny factor —
 * a composite divisible by three is caught by the first base and shows nothing of the squaring.
 */
export function generateWitnessCandidate(seed: number): NumberInput {
  const rng = createRng(seed);
  const wantPrime = rng.next() < 0.5;
  for (let attempt = 0; attempt < 400; attempt++) {
    const n = rng.int(200, 2000) | 1;
    if (isPrime(n) !== wantPrime) continue;
    if (wantPrime) return { n };
    if (n % 3 !== 0 && n % 5 !== 0 && n % 7 !== 0) return { n };
  }
  return { n: 561 };
}
