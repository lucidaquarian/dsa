import { describe, expect, it } from 'vitest';
import { catalanNumbers } from '@/algorithms/counting/catalan';
import { matrixPower } from '@/algorithms/counting/matrixPower';
import { pascalTriangle } from '@/algorithms/counting/pascal';
import { bracketSequences } from '@/algorithms/counting/input';
import type { Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const lastOf = (trace: Trace<'grid'>) =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

const result = (value: unknown): Record<string, unknown> =>
  (value ?? {}) as Record<string, unknown>;

const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);

/** n choose k by multiplying and dividing — no triangle, no additions. */
function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let total = 1;
  for (let i = 0; i < Math.min(k, n - k); i++) total = (total * (n - i)) / (i + 1);
  return Math.round(total);
}

describe("Pascal's triangle", () => {
  it('fills every cell with the coefficient it should hold', () => {
    for (const seed of SEEDS) {
      const input = pascalTriangle.generateInput(seed);
      const snapshot = lastOf(pascalTriangle.run(input));
      for (let n = 0; n < input.rows; n++)
        for (let k = 0; k <= n; k++)
          expect(snapshot.cells[n]?.[k], `seed ${String(seed)} at ${String(n)},${String(k)}`).toBe(
            choose(n, k),
          );
    }
  });

  it('reads the asked-for coefficient out, and its row adds to a power of two', () => {
    for (const seed of SEEDS) {
      const input = pascalTriangle.generateInput(seed);
      const reported = result(lastOf(pascalTriangle.run(input)).auxiliary.result?.state);
      expect(String(reported['n choose k']), `seed ${String(seed)}`).toBe(
        `${String(input.n)}C${String(input.k)} = ${String(choose(input.n, input.k))}`,
      );
      expect(Number(reported['row total'])).toBe(2 ** input.n);
      expect(Number(reported['two to the n'])).toBe(2 ** input.n);
    }
  });

  it('reports the ordered count as well as the unordered one', () => {
    // The row names combinations and permutations together, and one is the other times k!.
    for (const seed of SEEDS) {
      const input = pascalTriangle.generateInput(seed);
      const reported = result(lastOf(pascalTriangle.run(input)).auxiliary.result?.state);
      let ordered = choose(input.n, input.k);
      for (let i = 2; i <= input.k; i++) ordered *= i;
      expect(String(reported['n permute k']), `seed ${String(seed)}`).toBe(
        `${String(input.n)}P${String(input.k)} = ${String(ordered)}`,
      );
    }
  });

  it('asks for a coefficient away from the edges', () => {
    // Every edge of the triangle is 1, so a coefficient on one shows nothing of the rule that
    // each cell is the sum of the two above it.
    for (const seed of SEEDS) {
      const input = pascalTriangle.generateInput(seed);
      expect(input.k, `seed ${String(seed)}`).toBeGreaterThan(0);
      expect(input.k).toBeLessThan(input.n);
      expect(choose(input.n, input.k)).toBeGreaterThan(1);
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = pascalTriangle.generateInput(seed);
      const a = pascalTriangle.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(pascalTriangle.run(input).events));
      expectValidLineReferences(pascalTriangle, a);
    }
  });
});

describe('Catalan numbers', () => {
  it('counts what the brackets count', () => {
    // The recurrence is checked against actually enumerating the sequences it claims to count.
    for (let n = 0; n <= 6; n++) {
      const reported = result(lastOf(catalanNumbers.run({ n })).auxiliary.result?.state);
      expect(Number(reported['C(n)']), `n = ${String(n)}`).toBe(bracketSequences(n).length);
    }
  });

  it('agrees with the closed form it quotes', () => {
    for (const seed of SEEDS) {
      const input = catalanNumbers.generateInput(seed);
      const reported = result(lastOf(catalanNumbers.run(input)).auxiliary.result?.state);
      expect(Number(reported['from the closed form']), `seed ${String(seed)}`).toBe(
        Number(reported['C(n)']),
      );
    }
  });

  it('shows the whole sequence up to n, starting from one', () => {
    for (const seed of SEEDS) {
      const input = catalanNumbers.generateInput(seed);
      const reported = result(lastOf(catalanNumbers.run(input)).auxiliary.result?.state);
      const sequence = String(reported.sequence)
        .split(', ')
        .map((part) => Number(part));
      expect(sequence.length).toBe(input.n + 1);
      expect(sequence[0]).toBe(1);
      for (let i = 0; i <= input.n; i++) expect(sequence[i]).toBe(bracketSequences(i).length);
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = catalanNumbers.generateInput(seed);
      const a = catalanNumbers.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(catalanNumbers.run(input).events));
      expectValidLineReferences(catalanNumbers, a);
    }
  });
});

describe('Matrix exponentiation', () => {
  it('gives the Fibonacci number that counting up gives', () => {
    for (const seed of SEEDS) {
      const input = matrixPower.generateInput(seed);
      let [a, b] = [0, 1];
      for (let i = 0; i < input.n; i++) [a, b] = [b, a + b];
      const reported = result(lastOf(matrixPower.run(input)).auxiliary.result?.state);
      expect(Number(reported[`F(${String(input.n)})`]), `seed ${String(seed)}`).toBe(a);
    }
  });

  it('costs a product per binary digit plus one per set digit', () => {
    for (const seed of SEEDS) {
      const input = matrixPower.generateInput(seed);
      const digits = input.n.toString(2);
      const reported = result(lastOf(matrixPower.run(input)).auxiliary.result?.state);
      expect(String(reported['binary n']), `seed ${String(seed)}`).toBe(digits);
      expect(Number(reported['matrix products'])).toBe(
        digits.length + digits.split('').filter((d) => d === '1').length,
      );
      expect(Number(reported['matrix products'])).toBeLessThan(input.n);
    }
  });

  it('generates exponents with both kinds of binary digit', () => {
    for (const seed of SEEDS) {
      const digits = matrixPower.generateInput(seed).n.toString(2);
      expect(digits, `seed ${String(seed)}`).toContain('0');
      expect(digits.split('').filter((d) => d === '1').length).toBeGreaterThanOrEqual(2);
    }
  });

  it('leaves the running matrix holding consecutive Fibonacci numbers', () => {
    // The answer is one entry of it, but the whole matrix should be [[F(n+1), F(n)], [F(n),
    // F(n−1)]] — an entry read from the wrong place would still look plausible on its own.
    const n = 12;
    const snapshot = lastOf(matrixPower.run({ n }));
    const fib = (k: number): number => {
      let [a, b] = [0, 1];
      for (let i = 0; i < k; i++) [a, b] = [b, a + b];
      return a;
    };
    expect(snapshot.cells[0]).toEqual([fib(n + 1), fib(n), fib(n), fib(n - 1)]);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = matrixPower.generateInput(seed);
      const a = matrixPower.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(matrixPower.run(input).events));
      expectValidLineReferences(matrixPower, a);
    }
  });
});
