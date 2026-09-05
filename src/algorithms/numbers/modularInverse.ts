import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellValue } from '@/engine/trace';
import { bits, generateInverse, inverseSchema, type InverseInput } from './input';

const source = `function inverse(a: number, p: number): number {
  return power(a, p - 2, p);              // Fermat: a^(p−1) ≡ 1, so a^(p−2) is the inverse
}

function power(base: number, exp: number, mod: number): number {
  let result = 1, b = base % mod;
  while (exp > 0) {
    if (exp % 2 === 1) result = (result * b) % mod;
    b = (b * b) % mod;
    exp = Math.floor(exp / 2);
  }
  return result;
}
`;

const isPrime = (n: number): boolean => {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
};

export const modularInverse = defineAlgorithm({
  id: 'modular-inverse',
  name: 'Modular inverse',
  category: 'maths',
  structure: 'grid',
  complexity: {
    time: { best: 'O(log p)', average: 'O(log p)', worst: 'O(log p)' },
    space: 'O(1)',
  },
  tags: ['number-theory', 'modular', 'fermat'],
  source: { ts: source },
  inputSchema: inverseSchema,
  generateInput: (seed) => generateInverse(seed),
  run(input: InverseInput) {
    const modulus = Math.max(2, Math.round(input.modulus));
    const value = ((Math.round(input.value) % modulus) + modulus) % modulus;

    if (!isPrime(modulus)) {
      const t = GridTracer.fromCells([[value, modulus]], {
        rowLabels: ['a, p'],
        colLabels: ['a', 'p'],
      });
      t.line(2)
        .say(
          `${String(modulus)} is not prime, and Fermat's route needs it to be: it is only for a ` +
            'prime modulus that raising to p − 2 inverts. Extended Euclid still works here, and ' +
            'finds an inverse exactly when a and p share no factor.',
        )
        .highlightCell([[0, 1]], 'error');
      t.auxiliary('result', 'map', { 'prime modulus': false, inverse: '—' });
      return t.finish();
    }
    if (value === 0) {
      const t = GridTracer.fromCells([[0, modulus]], {
        rowLabels: ['a, p'],
        colLabels: ['a', 'p'],
      });
      t.line(2)
        .say('Zero has no inverse: nothing multiplied by it gives 1.')
        .highlightCell([[0, 0]], 'error');
      t.auxiliary('result', 'map', { inverse: '—', 'prime modulus': true });
      return t.finish();
    }

    const exponent = modulus - 2;
    const digits = bits(exponent);
    const columns = digits.length;
    const cells: CellValue[][] = Array.from({ length: 3 }, () =>
      Array.from({ length: columns }, () => null),
    );
    const t = GridTracer.fromCells(cells, {
      rowLabels: ['bit', 'a^2^k', 'result'],
      colLabels: digits.map((_, k) => `2^${String(k)}`),
    });

    let result = 1 % modulus;
    let square = value % modulus;

    t.line(2)
      .say(
        `The inverse of ${String(value)} modulo ${String(modulus)} is the number that multiplies ` +
          `it to 1. Since ${String(modulus)} is prime, Fermat gives it away: ` +
          `${String(value)}^${String(modulus - 1)} ≡ 1, so ${String(value)}^${String(exponent)} ` +
          'is the inverse — and that power is one fast exponentiation.',
      )
      .note('fermat');

    for (let k = 0; k < columns; k++) {
      const bit = digits[k] ?? 0;
      t.setCell(0, k, bit);
      t.setCell(1, k, square);
      if (bit === 1) {
        result = (result * square) % modulus;
        t.line(8)
          .say(`Bit ${String(k)} is set: multiply in ${String(square)}, giving ${String(result)}.`)
          .setCell(2, k, result);
        t.highlightCell([[2, k]], 'active');
      } else {
        t.line(9)
          .say(`Bit ${String(k)} is clear: square only, and carry the answer forward.`)
          .setCell(2, k, result);
        t.highlightCell([[0, k]], 'muted');
      }
      square = (square * square) % modulus;
    }

    const product = (value * result) % modulus;
    t.highlightCell([], 'muted');
    t.highlightCell([], 'active');
    t.line(2)
      .say(
        `The inverse is ${String(result)}, and the check is immediate: ${String(value)} × ` +
          `${String(result)} = ${String(value * result)}, which is ${String(product)} modulo ` +
          `${String(modulus)}. Dividing by ${String(value)} in this arithmetic means multiplying ` +
          `by ${String(result)}.`,
      )
      .highlightCell([[2, columns - 1]], 'found');
    t.auxiliary('result', 'map', {
      inverse: result,
      'a × inverse mod p': product,
      'prime modulus': true,
      exponent,
    });
    return t.finish();
  },
});
