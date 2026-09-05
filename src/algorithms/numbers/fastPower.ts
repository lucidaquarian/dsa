import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellValue } from '@/engine/trace';
import { bits, generatePower, powerSchema, type PowerInput } from './input';

const source = `function power(base: number, exp: number, mod: number): number {
  let result = 1, b = base % mod;
  while (exp > 0) {
    if (exp % 2 === 1) result = (result * b) % mod;   // this bit of the exponent is set
    b = (b * b) % mod;                                // the next bit is worth b squared
    exp = Math.floor(exp / 2);
  }
  return result;
}
`;

export const fastPower = defineAlgorithm({
  id: 'fast-exponentiation',
  name: 'Fast exponentiation',
  category: 'maths',
  structure: 'grid',
  complexity: {
    time: { best: 'O(log e)', average: 'O(log e)', worst: 'O(log e)' },
    space: 'O(1)',
  },
  tags: ['number-theory', 'halving', 'modular'],
  source: { ts: source },
  inputSchema: powerSchema,
  generateInput: (seed) => generatePower(seed),
  run(input: PowerInput) {
    const base = Math.max(0, Math.round(input.base));
    const exponent = Math.max(0, Math.round(input.exponent));
    const modulus = Math.max(2, Math.round(input.modulus));
    const digits = bits(exponent);
    const columns = digits.length;
    const cells: CellValue[][] = Array.from({ length: 3 }, () =>
      Array.from({ length: columns }, () => null),
    );
    const t = GridTracer.fromCells(cells, {
      rowLabels: ['bit', 'base^2^k', 'result'],
      colLabels: digits.map((_, k) => `2^${String(k)}`),
    });

    let result = 1 % modulus;
    let square = base % modulus;
    let multiplies = 0;

    t.line(2)
      .say(
        `${String(base)}^${String(exponent)} mod ${String(modulus)}. Multiplying ` +
          `${String(exponent)} times would work, but the exponent written in binary is ` +
          `${[...digits].reverse().join('')}, and that says the same power is a product of just ` +
          `${plural(digits.filter((d) => d === 1).length, 'piece')}.`,
      )
      .note('start');

    for (let k = 0; k < columns; k++) {
      const bit = digits[k] ?? 0;
      t.setCell(0, k, bit);
      t.setCell(1, k, square);
      if (bit === 1) {
        result = (result * square) % modulus;
        multiplies++;
        t.line(4)
          .say(
            `Bit ${String(k)} is set, so ${String(base)}^${String(2 ** k)} — which is ` +
              `${String(square)} here — is one of the pieces. Multiply it in: the running ` +
              `answer becomes ${String(result)}.`,
          )
          .setCell(2, k, result);
        t.highlightCell(
          [
            [0, k],
            [2, k],
          ],
          'found',
        );
      } else {
        t.line(5)
          .say(
            `Bit ${String(k)} is clear, so ${String(base)}^${String(2 ** k)} is not part of the ` +
              'product. Square anyway — the next bit needs it.',
          )
          .setCell(2, k, result);
        t.highlightCell([[0, k]], 'muted');
      }
      square = (square * square) % modulus;
    }

    t.highlightCell([], 'muted');
    t.line(8)
      .say(
        `${String(base)}^${String(exponent)} mod ${String(modulus)} = ${String(result)}, from ` +
          `${plural(columns, 'squaring')} and ${plural(multiplies, 'multiplication')} instead of ` +
          `${plural(exponent, 'multiplication')}. Every squaring doubles the exponent it stands ` +
          'for, so the work is the number of binary digits, not the number itself.',
      )
      .highlightCell([[2, columns - 1]], 'found');
    t.auxiliary('result', 'map', {
      answer: result,
      'binary exponent': [...digits].reverse().join(''),
      squarings: columns,
      multiplications: multiplies,
      'naive multiplications': exponent,
    });
    return t.finish();
  },
});
