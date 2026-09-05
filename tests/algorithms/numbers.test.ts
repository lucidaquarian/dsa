import { describe, expect, it } from 'vitest';
import { extendedGcd } from '@/algorithms/numbers/gcd';
import { fastPower } from '@/algorithms/numbers/fastPower';
import { modularInverse } from '@/algorithms/numbers/modularInverse';
import { primeFactors } from '@/algorithms/numbers/primeFactors';
import type { Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const lastOf = <K extends 'array' | 'grid'>(trace: Trace<K>) =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

const result = (value: unknown): Record<string, unknown> =>
  (value ?? {}) as Record<string, unknown>;

const SEEDS = Array.from({ length: 14 }, (_, i) => i + 1);

/** The largest number dividing both, found by trying every candidate. */
function gcdByScan(a: number, b: number): number {
  let best = 1;
  for (let d = 1; d <= Math.min(a, b); d++) if (a % d === 0 && b % d === 0) best = d;
  return best;
}

describe('Euclid, extended', () => {
  it('finds the divisor a full scan finds', () => {
    for (const seed of SEEDS) {
      const input = extendedGcd.generateInput(seed);
      const reported = result(lastOf(extendedGcd.run(input)).auxiliary.result?.state);
      expect(Number(reported.gcd), `seed ${String(seed)}: ${JSON.stringify(input)}`).toBe(
        gcdByScan(input.a, input.b),
      );
    }
  });

  it('returns coefficients that really make the gcd', () => {
    // The extended part is the whole difference from plain Euclid, and it is invisible in the
    // gcd itself: x and y can be wrong while the divisor is right.
    for (const seed of SEEDS) {
      const input = extendedGcd.generateInput(seed);
      const reported = result(lastOf(extendedGcd.run(input)).auxiliary.result?.state);
      const combination = input.a * Number(reported.x) + input.b * Number(reported.y);
      expect(combination, `seed ${String(seed)}`).toBe(Number(reported.gcd));
      expect(Number(reported['a·x + b·y'])).toBe(combination);
    }
  });

  it('reports a lowest common multiple both numbers divide', () => {
    for (const seed of SEEDS) {
      const input = extendedGcd.generateInput(seed);
      const lcm = Number(result(lastOf(extendedGcd.run(input)).auxiliary.result?.state).lcm);
      expect(lcm % input.a, `seed ${String(seed)}`).toBe(0);
      expect(lcm % input.b).toBe(0);
      expect(lcm).toBe((input.a / gcdByScan(input.a, input.b)) * input.b);
    }
  });

  it('generates pairs that take several rounds to fall', () => {
    // A pair where b divides a finishes in one division and shows nothing of the descent.
    for (const seed of SEEDS) {
      const input = extendedGcd.generateInput(seed);
      const rounds = String(
        result(lastOf(extendedGcd.run(input)).auxiliary.result?.state).divisions,
      );
      expect(Number(rounds.split(' ')[0]), `seed ${String(seed)}`).toBeGreaterThanOrEqual(4);
      expect(input.a % input.b === 0).toBe(false);
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = extendedGcd.generateInput(seed);
      const a = extendedGcd.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(extendedGcd.run(input).events));
      expectValidLineReferences(extendedGcd, a);
    }
  });
});

describe('Fast exponentiation', () => {
  it('agrees with multiplying the base out one factor at a time', () => {
    for (const seed of SEEDS) {
      const input = fastPower.generateInput(seed);
      let slow = 1 % input.modulus;
      for (let i = 0; i < input.exponent; i++) slow = (slow * input.base) % input.modulus;
      const reported = result(lastOf(fastPower.run(input)).auxiliary.result?.state);
      expect(Number(reported.answer), `seed ${String(seed)}: ${JSON.stringify(input)}`).toBe(slow);
    }
  });

  it('costs one squaring per binary digit and one multiplication per set digit', () => {
    for (const seed of SEEDS) {
      const input = fastPower.generateInput(seed);
      const digits = input.exponent.toString(2);
      const reported = result(lastOf(fastPower.run(input)).auxiliary.result?.state);
      expect(String(reported['binary exponent']), `seed ${String(seed)}`).toBe(digits);
      expect(Number(reported.squarings)).toBe(digits.length);
      expect(Number(reported.multiplications)).toBe(
        digits.split('').filter((d) => d === '1').length,
      );
      expect(Number(reported.squarings)).toBeLessThan(input.exponent);
    }
  });

  it('generates exponents with both kinds of binary digit', () => {
    // A power of two never shows a step that squares without multiplying in.
    for (const seed of SEEDS) {
      const digits = fastPower.generateInput(seed).exponent.toString(2);
      expect(digits, `seed ${String(seed)}`).toContain('0');
      expect(digits.split('').filter((d) => d === '1').length).toBeGreaterThanOrEqual(3);
    }
  });

  it('handles an exponent of zero and a base larger than the modulus', () => {
    const zero = result(
      lastOf(fastPower.run({ base: 5, exponent: 0, modulus: 7 })).auxiliary.result?.state,
    );
    expect(Number(zero.answer)).toBe(1);
    const wrapped = result(
      lastOf(fastPower.run({ base: 30, exponent: 5, modulus: 7 })).auxiliary.result?.state,
    );
    expect(Number(wrapped.answer)).toBe(30 ** 5 % 7);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = fastPower.generateInput(seed);
      const a = fastPower.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(fastPower.run(input).events));
      expectValidLineReferences(fastPower, a);
    }
  });
});

describe('Modular inverse', () => {
  it('finds the residue that multiplies back to one', () => {
    for (const seed of SEEDS) {
      const input = modularInverse.generateInput(seed);
      // Every residue tried in turn — the definition, not the shortcut.
      let expected = -1;
      for (let x = 1; x < input.modulus; x++)
        if ((input.value * x) % input.modulus === 1) expected = x;
      const reported = result(lastOf(modularInverse.run(input)).auxiliary.result?.state);
      expect(Number(reported.inverse), `seed ${String(seed)}`).toBe(expected);
      expect(Number(reported['a × inverse mod p'])).toBe(1);
    }
  });

  it('refuses a modulus that is not prime rather than answering wrongly', () => {
    // Fermat's route needs a prime modulus; 12 has factors, so 4 has no inverse modulo 12.
    const reported = result(
      lastOf(modularInverse.run({ value: 4, modulus: 12 })).auxiliary.result?.state,
    );
    expect(reported['prime modulus']).toBe(false);
    expect(reported.inverse).toBe('—');
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = modularInverse.generateInput(seed);
      const a = modularInverse.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(modularInverse.run(input).events));
      expectValidLineReferences(modularInverse, a);
    }
  });
});

describe('Prime factorisation', () => {
  it('reports factors that multiply back and are each prime', () => {
    const prime = (n: number): boolean => {
      if (n < 2) return false;
      for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
      return true;
    };
    for (const seed of SEEDS) {
      const input = primeFactors.generateInput(seed);
      const reported = result(lastOf(primeFactors.run(input)).auxiliary.result?.state);
      const factors = String(reported.factors)
        .split(' × ')
        .map((part) => Number(part));
      expect(
        factors.reduce((a, b) => a * b, 1),
        `seed ${String(seed)}: ${String(input.n)}`,
      ).toBe(input.n);
      for (const factor of factors)
        expect(prime(factor), `${String(factor)} is not prime`).toBe(true);
      expect([...factors].sort((a, b) => a - b)).toEqual(factors);
    }
  });

  it('never tries a divisor beyond the square root', () => {
    for (const seed of SEEDS) {
      const input = primeFactors.generateInput(seed);
      const reported = result(lastOf(primeFactors.run(input)).auxiliary.result?.state);
      expect(Number(reported['divisors tried']), `seed ${String(seed)}`).toBeLessThanOrEqual(
        Math.floor(Math.sqrt(input.n)),
      );
    }
  });

  it('generates numbers with a repeated factor and a large one', () => {
    // Without a repeat the inner loop never runs twice; without a large factor the leftover is
    // never the interesting case.
    for (const seed of SEEDS) {
      const input = primeFactors.generateInput(seed);
      const reported = result(lastOf(primeFactors.run(input)).auxiliary.result?.state);
      const factors = String(reported.factors)
        .split(' × ')
        .map((part) => Number(part));
      expect(factors.length, `seed ${String(seed)}`).toBeGreaterThan(Number(reported.distinct));
      expect(factors[factors.length - 1]).toBeGreaterThan(20);
    }
  });

  it('handles a prime and a power of two', () => {
    const prime = result(lastOf(primeFactors.run({ n: 97 })).auxiliary.result?.state);
    expect(prime.factors).toBe('97');
    const power = result(lastOf(primeFactors.run({ n: 64 })).auxiliary.result?.state);
    expect(power.factors).toBe('2 × 2 × 2 × 2 × 2 × 2');
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = primeFactors.generateInput(seed);
      const a = primeFactors.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(primeFactors.run(input).events));
      expectValidLineReferences(primeFactors, a);
    }
  });
});
