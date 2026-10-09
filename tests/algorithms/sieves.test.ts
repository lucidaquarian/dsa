import { describe, expect, it } from 'vitest';
import { millerRabin } from '@/algorithms/sieves/millerRabin';
import { segmentedSieve } from '@/algorithms/sieves/segmented';
import { sieveOfEratosthenes } from '@/algorithms/sieves/eratosthenes';
import { trialDivision } from '@/algorithms/sieves/trialDivision';
import { splitOdd } from '@/algorithms/sieves/input';
import type { Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const lastOf = <K extends 'array' | 'grid'>(trace: Trace<K>) =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

const result = (value: unknown): Record<string, unknown> =>
  (value ?? {}) as Record<string, unknown>;

const SEEDS = Array.from({ length: 14 }, (_, i) => i + 1);

/** Primality by definition, used as the reference for all four pages. */
function prime(n: number): boolean {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
}

/** The cells a page leaves marked with a given style, read back as numbers. */
function marked(trace: Trace<'grid'>, style: string): number[] {
  const snapshot = lastOf(trace);
  const out: number[] = [];
  for (const highlight of snapshot.highlights) {
    if (highlight.style !== style) continue;
    for (const [r, c] of highlight.cells) {
      const value = snapshot.cells[r]?.[c];
      if (typeof value === 'number') out.push(value);
    }
  }
  return out.sort((a, b) => a - b);
}

describe('Sieve of Eratosthenes', () => {
  it('leaves exactly the primes standing', () => {
    for (const seed of SEEDS) {
      const input = sieveOfEratosthenes.generateInput(seed);
      const trace = sieveOfEratosthenes.run(input);
      const expected: number[] = [];
      for (let n = 2; n <= input.limit; n++) if (prime(n)) expected.push(n);
      expect(marked(trace, 'found'), `seed ${String(seed)}`).toEqual(expected);
      expect(Number(result(lastOf(trace).auxiliary.result?.state).primes)).toBe(expected.length);
    }
  });

  it('crosses out every composite exactly once', () => {
    for (const seed of SEEDS) {
      const input = sieveOfEratosthenes.generateInput(seed);
      const trace = sieveOfEratosthenes.run(input);
      let composites = 0;
      for (let n = 2; n <= input.limit; n++) if (!prime(n)) composites++;
      const reported = result(lastOf(trace).auxiliary.result?.state);
      expect(Number(reported['numbers crossed out']), `seed ${String(seed)}`).toBe(composites);
      /**
       * The inner loop's step count is where starting at p² shows up at all: the set of
       * composites is the same whether the loop starts at p² or at 2p, so counting what was
       * crossed cannot tell the two apart. This counts the steps taken.
       */
      let steps = 0;
      for (let p = 2; p * p <= input.limit; p++)
        if (prime(p)) steps += Math.floor((input.limit - p * p) / p) + 1;
      expect(Number(reported['multiples visited']), `seed ${String(seed)}`).toBe(steps);
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = sieveOfEratosthenes.generateInput(seed);
      const a = sieveOfEratosthenes.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(sieveOfEratosthenes.run(input).events));
      expectValidLineReferences(sieveOfEratosthenes, a);
    }
  });
});

describe('Segmented sieve', () => {
  it('finds the primes in its window and no others', () => {
    for (const seed of SEEDS) {
      const input = segmentedSieve.generateInput(seed);
      const trace = segmentedSieve.run(input);
      const expected: number[] = [];
      for (let n = input.low; n <= input.high; n++) if (prime(n)) expected.push(n);
      expect(marked(trace, 'found'), `seed ${String(seed)}`).toEqual(expected);
    }
  });

  it('holds only the window, and uses only the primes below the root', () => {
    for (const seed of SEEDS) {
      const input = segmentedSieve.generateInput(seed);
      const reported = result(lastOf(segmentedSieve.run(input)).auxiliary.result?.state);
      const root = Math.floor(Math.sqrt(input.high));
      let base = 0;
      for (let n = 2; n <= root; n++) if (prime(n)) base++;
      expect(Number(reported['base primes']), `seed ${String(seed)}`).toBe(base);
      expect(Number(reported['entries held'])).toBe(input.high - input.low + 1);
      expect(Number(reported['entries held'])).toBeLessThan(input.high);
    }
  });

  it('sieves a window well away from zero', () => {
    // Starting at 2 would just be the plain sieve, and would show nothing about offsets.
    for (const seed of SEEDS) {
      const input = segmentedSieve.generateInput(seed);
      expect(input.low, `seed ${String(seed)}`).toBeGreaterThan(100);
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = segmentedSieve.generateInput(seed);
      const a = segmentedSieve.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(segmentedSieve.run(input).events));
      expectValidLineReferences(segmentedSieve, a);
    }
  });
});

describe('Primality by trial division', () => {
  it('agrees with the definition, and names a real factor when it says composite', () => {
    for (const seed of SEEDS) {
      const input = trialDivision.generateInput(seed);
      const reported = result(lastOf(trialDivision.run(input)).auxiliary.result?.state);
      expect(reported.prime, `seed ${String(seed)}: ${String(input.n)}`).toBe(prime(input.n));
      if (reported.prime === false) {
        const factor = Number(reported['smallest factor']);
        expect(input.n % factor).toBe(0);
        for (let d = 2; d < factor; d++) expect(input.n % d).not.toBe(0);
      }
    }
  });

  it('never tries a divisor past the square root, and stops at the first factor', () => {
    for (const seed of SEEDS) {
      const input = trialDivision.generateInput(seed);
      const reported = result(lastOf(trialDivision.run(input)).auxiliary.result?.state);
      const root = Math.floor(Math.sqrt(input.n));
      expect(Number(reported['divisors tried']), `seed ${String(seed)}`).toBeLessThanOrEqual(
        1 + Math.floor((root - 1) / 2),
      );
      if (reported.prime === false) expect(Number(reported['divisors tried'])).toBeLessThan(root);
    }
  });

  it('reaches both answers, and its composites have no tiny factor', () => {
    const answers = new Set<unknown>();
    for (const seed of SEEDS) {
      const input = trialDivision.generateInput(seed);
      const reported = result(lastOf(trialDivision.run(input)).auxiliary.result?.state);
      answers.add(reported.prime);
      // A composite divisible by 3 is settled on the second divisor and shows no walk.
      if (reported.prime === false)
        expect(Number(reported['smallest factor']), `seed ${String(seed)}`).toBeGreaterThan(10);
    }
    expect(answers).toEqual(new Set([true, false]));
  });

  it('calls two prime, and names no factor for the primes below nine', () => {
    /**
     * The root of 2 and of 3 is 1, so the loop has nothing to walk and the answer rests on the
     * parity test alone. Seeding the divisor list with 2 whatever the root was made the page
     * declare 2 composite, with 2 as its own smallest factor.
     */
    for (const n of [2, 3, 5, 7]) {
      const reported = result(lastOf(trialDivision.run({ n })).auxiliary.result?.state);
      expect(reported.prime, `n = ${String(n)}`).toBe(prime(n));
      expect(reported['smallest factor'], `n = ${String(n)}`).toBeUndefined();
    }
  });

  it('narrates no divisor the displayed loop would not reach', () => {
    /**
     * The loop on display starts at 3 and runs while d * d <= n, so a step pointing at its body
     * must name an odd divisor no larger than the root. Two belongs to the parity test on line 3;
     * when the loop claimed it instead, the page tried 2 against 3 and then concluded that
     * nothing up to 1 divides 3.
     */
    const named = /^(\d+) (?:divides|does not divide)/;
    const sizes = [
      2,
      3,
      4,
      5,
      9,
      25,
      899,
      ...SEEDS.map((seed) => trialDivision.generateInput(seed).n),
    ];
    for (const n of sizes) {
      for (const ev of trialDivision.run({ n }).events) {
        if (ev.line !== 5 || ev.message === undefined) continue;
        const match = named.exec(ev.message);
        if (match === null) continue;
        const d = Number(match[1] ?? Number.NaN);
        const where = `n = ${String(n)}, divisor ${String(d)}`;
        expect(d % 2, where).toBe(1);
        expect(d * d, where).toBeLessThanOrEqual(n);
      }
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = trialDivision.generateInput(seed);
      const a = trialDivision.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(trialDivision.run(input).events));
      expectValidLineReferences(trialDivision, a);
    }
  });
});

describe('Miller-Rabin witnesses', () => {
  it('splits n − 1 into an odd part and a power of two', () => {
    for (const value of [4, 10, 36, 560, 1008]) {
      const { d, s } = splitOdd(value);
      expect(d % 2, String(value)).toBe(1);
      expect(d * 2 ** s).toBe(value);
    }
  });

  it('calls composite exactly the composites, on these bases', () => {
    for (const seed of SEEDS) {
      const input = millerRabin.generateInput(seed);
      const reported = result(lastOf(millerRabin.run(input)).auxiliary.result?.state);
      expect(reported.composite === true, `seed ${String(seed)}: ${String(input.n)}`).toBe(
        !prime(input.n),
      );
    }
  });

  it('names a witness that really is one', () => {
    for (const seed of SEEDS) {
      const input = millerRabin.generateInput(seed);
      const reported = result(lastOf(millerRabin.run(input)).auxiliary.result?.state);
      if (reported.composite !== true) continue;
      const a = Number(reported.witness);
      const { d, s } = splitOdd(input.n - 1);
      // Recomputed here: a witness must miss 1 at a^d and n−1 at every squaring.
      let x = 1;
      for (let i = 0; i < d; i++) x = (x * a) % input.n;
      let allowed = x === 1 || x === input.n - 1;
      for (let r = 1; r < s && !allowed; r++) {
        x = (x * x) % input.n;
        if (x === input.n - 1) allowed = true;
      }
      expect(allowed, `seed ${String(seed)}: ${String(a)} is no witness`).toBe(false);
    }
  });

  it('is not fooled by a Carmichael number, which Fermat is', () => {
    // 561 = 3 · 11 · 17 passes the Fermat test for every base coprime to it.
    const reported = result(lastOf(millerRabin.run({ n: 561 })).auxiliary.result?.state);
    expect(reported.composite).toBe(true);
    const truePrime = result(lastOf(millerRabin.run({ n: 1009 })).auxiliary.result?.state);
    expect(truePrime['probably prime']).toBe(true);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = millerRabin.generateInput(seed);
      const a = millerRabin.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(millerRabin.run(input).events));
      expectValidLineReferences(millerRabin, a);
    }
  });
});
