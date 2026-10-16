import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellValue } from '@/engine/trace';
import { bitsOf, fibPowerSchema, generateFibPower, type FibPowerInput } from './input';

const source = `function fib(n: number): number {
  let result = [[1, 0], [0, 1]];                  // the identity
  let m = [[1, 1], [1, 0]];                       // the Fibonacci step
  while (n > 0) {
    if (n % 2 === 1) result = multiply(result, m);
    m = multiply(m, m);                           // doubles how far one step goes
    n = Math.floor(n / 2);
  }
  return result[0][1];                            // the n-th Fibonacci number
}
`;

type Matrix = [[number, number], [number, number]];

const multiply = (a: Matrix, b: Matrix): Matrix => [
  [a[0][0] * b[0][0] + a[0][1] * b[1][0], a[0][0] * b[0][1] + a[0][1] * b[1][1]],
  [a[1][0] * b[0][0] + a[1][1] * b[1][0], a[1][0] * b[0][1] + a[1][1] * b[1][1]],
];

export const matrixPower = defineAlgorithm({
  id: 'matrix-exponentiation',
  name: 'Matrix exponentiation',
  category: 'maths',
  structure: 'grid',
  complexity: {
    time: { best: 'O(log n)', average: 'O(log n)', worst: 'O(log n)' },
    space: 'O(1)',
  },
  tags: ['linear-recurrence', 'halving', 'fibonacci'],
  source: { ts: source },
  inputSchema: fibPowerSchema,
  generateInput: (seed) => generateFibPower(seed),
  run(input: FibPowerInput) {
    const n = Math.max(1, Math.min(60, Math.round(input.n)));
    const digits = bitsOf(n);
    const rows = 2 + digits.length;
    const cells: CellValue[][] = Array.from({ length: rows }, () =>
      Array.from({ length: 4 }, () => null),
    );
    const t = GridTracer.fromCells(cells, {
      rowLabels: ['result', 'step', ...digits.map((_, k) => `2^${String(k)}`)],
      colLabels: ['a', 'b', 'c', 'd'],
    });

    let result: Matrix = [
      [1, 0],
      [0, 1],
    ];
    let step: Matrix = [
      [1, 1],
      [1, 0],
    ];
    const draw = (row: number, m: Matrix): void => {
      t.setCell(row, 0, m[0][0]);
      t.setCell(row, 1, m[0][1]);
      t.setCell(row, 2, m[1][0]);
      t.setCell(row, 3, m[1][1]);
    };

    t.line(3)
      .say(
        'One Fibonacci step is a matrix: [[1,1],[1,0]] turns the pair (F(k+1), F(k)) into the ' +
          'next pair. Taking n steps is that matrix to the n — and a power can be reached by ' +
          `squaring, so ${String(n)} steps cost ${plural(digits.length, 'squaring')}, not ` +
          `${plural(n, 'step')}.`,
      )
      .note('setup');
    draw(0, result);
    draw(1, step);

    let multiplies = 0;
    for (let k = 0; k < digits.length; k++) {
      const bit = digits[k] ?? 0;
      // One round per binary digit, each one drawing a whole 2×2 product cell by cell. The tick
      // names the power of the step matrix the round builds, which is the row it fills.
      t.line(4).phase(`2^${String(k)}`);
      draw(2 + k, step);
      if (bit === 1) {
        result = multiply(result, step);
        multiplies++;
        t.line(5)
          .say(
            `Bit ${String(k)} of ${String(n)} is set, so the matrix for ${plural(2 ** k, 'step')} ` +
              'is part of the product. Multiply it into the running result.',
          )
          .highlightCell([[2 + k, 0]], 'found');
        draw(0, result);
      } else {
        t.line(6)
          .say(
            `Bit ${String(k)} is clear: ${plural(2 ** k, 'step')} are not part of ${String(n)}, ` +
              'so square on without multiplying anything in.',
          )
          .highlightCell([[2 + k, 0]], 'muted');
      }
      step = multiply(step, step);
    }

    const answer = result[0][1];
    t.highlightCell([], 'muted');
    t.line(9)
      .say(
        `F(${String(n)}) = ${String(answer)}, read out of the top-right entry, from ` +
          `${plural(digits.length, 'squaring')} and ${plural(multiplies, 'multiplication')} — ` +
          `${String(digits.length + multiplies)} matrix products in place of ${plural(n, 'addition')}. ` +
          'Any linear recurrence can be advanced this way; only the matrix changes.',
      )
      .highlightCell([[0, 1]], 'found');
    t.auxiliary('result', 'map', {
      [`F(${String(n)})`]: answer,
      'binary n': [...digits].reverse().join(''),
      'matrix products': digits.length + multiplies,
      'additions avoided': n,
    });
    return t.finish();
  },
});
