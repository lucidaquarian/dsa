import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { clampInt } from '@/engine/validate';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import { gcdSchema, generatePair, type PairInput } from './input';

const source = `function extendedGcd(a: number, b: number): [number, number, number] {
  const rows: [number, number, number][] = [];              // a, b, and a ÷ b at each step
  while (b !== 0) {
    rows.push([a, b, Math.floor(a / b)]);
    [a, b] = [b, a % b];                                    // the remainder becomes the new b
  }
  let [x, y] = [1, 0];                                      // gcd = 1·gcd + 0·0
  for (const [, , q] of rows.reverse()) {
    [x, y] = [y, x - q * y];                                // undo one division
  }
  return [a, x, y];                                         // a is the gcd; ax + by = gcd
}
`;

export const extendedGcd = defineAlgorithm({
  id: 'gcd-euclid',
  name: 'Euclid, extended',
  category: 'maths',
  structure: 'grid',
  complexity: {
    time: { best: 'O(1)', average: 'O(log min(a,b))', worst: 'O(log min(a,b))' },
    space: 'O(log min(a,b))',
  },
  tags: ['number-theory', 'gcd', 'bezout'],
  source: { ts: source },
  inputSchema: gcdSchema,
  generateInput: (seed) => generatePair(seed),
  run(input: PairInput) {
    // `clampInt`, not `Math.max`: an input that omits a field is legal (see engine/validate.ts),
    // and `Math.max(1, NaN)` is NaN, which the loop below never leaves — `NaN !== 0` for ever.
    const a0 = clampInt(input.a, 1, 9999, 1071);
    const b0 = clampInt(input.b, 1, 9999, 462);
    const rows: [number, number, number, number][] = [];
    {
      let a = a0;
      let b = b0;
      while (b !== 0) {
        rows.push([a, b, Math.floor(a / b), a % b]);
        [a, b] = [b, a % b];
      }
    }
    const columns = Math.max(1, rows.length);
    const cells: CellValue[][] = Array.from({ length: 6 }, () =>
      Array.from({ length: columns }, () => null),
    );
    const t = GridTracer.fromCells(cells, {
      rowLabels: ['a', 'b', 'a ÷ b', 'a mod b', 'x', 'y'],
      colLabels: Array.from({ length: columns }, (_, i) => String(i + 1)),
    });

    t.line(3)
      .say(
        `The greatest common divisor of ${String(a0)} and ${String(b0)}. Anything dividing both ` +
          'also divides their remainder, so the pair can be replaced by the smaller pair ' +
          '(b, a mod b) without changing the answer — and the numbers fall fast.',
      )
      .note('start');

    rows.forEach(([a, b, q, r], i) => {
      t.line(4)
        .say(
          `${String(a)} = ${String(q)} × ${String(b)} + ${String(r)}${
            r === 0 ? '. The remainder is zero, so this is the last division.' : '.'
          }`,
        )
        .setCell(0, i, a);
      // The run has two halves — the divisions down to the gcd, then the same divisions undone
      // to get the coefficients — and the first division is where the first of them starts. The
      // note is an emit of its own with the line armed again, so neither it nor the division it
      // marks reaches the page without a source line to point at.
      if (i === 0) t.line(4).phase('divide');
      t.setCell(1, i, b);
      t.setCell(2, i, q);
      t.setCell(3, i, r);
      t.highlightCell([[3, i]], r === 0 ? 'found' : 'compare');
    });

    const gcd = rows[rows.length - 1]?.[1] ?? a0;
    t.line(11)
      .say(
        `The last non-zero remainder is ${String(gcd)}, and that is the gcd — every earlier pair ` +
          'shares exactly the divisors this one does.',
      )
      .highlightCell([[1, columns - 1]], 'found');

    /**
     * Back-substitution. Written as a pair of coefficients carried up the rows rather than as
     * the usual forward recurrence, because the point on this page is that each division can be
     * undone: the coefficients for one row follow from the row below it and its quotient.
     */
    let x = 1;
    let y = 0;
    t.line(7)
      .say(
        `Now read the divisions backwards. At the bottom the gcd is ${String(gcd)} = 1 × ` +
          `${String(gcd)} + 0 × 0, so the coefficients start at 1 and 0.`,
      )
      .phase('undo');
    t.line(7).setCell(4, columns - 1, x);
    t.setCell(5, columns - 1, y);

    for (let i = rows.length - 1; i >= 0; i--) {
      const q = rows[i]?.[2] ?? 0;
      const next: [number, number] = [y, x - q * y];
      [x, y] = next;
      t.line(9)
        .say(
          `Undo the division by ${String(q)}: the coefficients become ${String(x)} and ` +
            `${String(y)}, so ${String(rows[i]?.[0] ?? 0)} × ${String(x)} + ` +
            `${String(rows[i]?.[1] ?? 0)} × ${String(y)} = ${String(gcd)}.`,
        )
        .setCell(4, i, x);
      t.setCell(5, i, y);
      t.highlightCell(
        [
          [4, i],
          [5, i],
        ],
        'active',
      );
    }

    t.highlightCell([], 'compare');
    t.highlightCell([], 'active');
    const lcm = (a0 / gcd) * b0;
    const check = a0 * x + b0 * y;
    const answer: CellRef[] = [
      [4, 0],
      [5, 0],
    ];
    t.line(11)
      .say(
        `${String(a0)} × ${String(x)} + ${String(b0)} × ${String(y)} = ${String(check)}, which is ` +
          `the gcd. Those two numbers are what the extended version is for: the plain algorithm ` +
          `finds ${String(gcd)}, this one also finds how to make it. And the lowest common ` +
          `multiple comes free: ${String(a0)} × ${String(b0)} ÷ ${String(gcd)} = ${String(lcm)}.`,
      )
      .highlightCell(answer, 'found');
    t.auxiliary('result', 'map', {
      gcd,
      x,
      y,
      'a·x + b·y': check,
      lcm,
      divisions: plural(rows.length, 'round'),
    });
    return t.finish();
  },
});
