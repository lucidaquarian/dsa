import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import {
  bitsOf,
  generateTrick,
  labels,
  TRICKS,
  trickSchema,
  WIDTH,
  type TrickInput,
} from './input';

const source = `function tricks(): void {
  const isPowerOfTwo = (n: number) => n > 0 && (n & (n - 1)) === 0;   // one 1, so nothing survives
  const single = (xs: number[]) => xs.reduce((acc, x) => acc ^ x, 0); // pairs cancel wherever they sit
  let a = 5, b = 9;
  a ^= b;   // a now records only how the two differ
  b ^= a;   // b recovers the original a from that difference
  a ^= b;   // and a recovers the original b, with no third variable
}
`;

const binary = (n: number): string => bitsOf(n).join('');

const row = (n: number): CellValue[] => bitsOf(n).map((bit) => bit);

export const bitTricks = defineAlgorithm({
  id: 'bit-tricks',
  name: 'Bit tricks: power of two, single number, swap',
  category: 'bits',
  structure: 'grid',
  complexity: { time: { best: 'O(1)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['bitwise', 'xor', 'power of two', 'swap'],
  source: { ts: source },
  inputSchema: trickSchema,
  generateInput: (seed) => generateTrick(seed),
  run(input: TrickInput) {
    const trick: string = (TRICKS as readonly string[]).includes(input.trick)
      ? input.trick
      : 'single number';
    const values = input.values.map((v) => Math.max(0, Math.min(255, Math.round(v))));

    if (trick === 'power of two') {
      const n = Math.max(1, values[0] ?? 8);
      const t = GridTracer.fromCells(
        [row(n), row(n - 1), Array.from({ length: WIDTH }, () => null)],
        // A row label gets 28px in the grid, so the operator alone goes there and the panel
        // underneath spells out `n & (n - 1)`.
        { rowLabels: ['n', 'n-1', 'and'], colLabels: labels() },
      );
      const nBits = bitsOf(n);
      const prevBits = bitsOf(n - 1);
      const set = nBits.filter((bit) => bit === 1).length;

      t.line(2)
        .say(
          `A power of two has exactly one 1 in it, because it is one column's place value and ` +
            `nothing else. ${String(n)} is ${binary(n)}, with ` +
            `${set === 1 ? 'a single 1' : `${String(set)} 1s`} in it. Rather than count them, the ` +
            'trick clears the lowest 1 and asks whether anything is left.',
        )
        .highlightCell(
          nBits.flatMap((bit, i): CellRef[] => (bit === 1 ? [[0, i]] : [])),
          'visited',
        );

      for (let i = 0; i < WIDTH; i++) {
        const bit = (nBits[i] ?? 0) & (prevBits[i] ?? 0);
        t.line(2)
          .say(
            `${String(nBits[i] ?? 0)} & ${String(prevBits[i] ?? 0)} = ${String(bit)} in the ` +
              `${String(2 ** (WIDTH - 1 - i))} column.`,
          )
          .highlightCell(
            [
              [0, i],
              [1, i],
              [2, i],
            ],
            'compare',
          );
        t.setCell(2, i, bit);
        t.dependency(
          [2, i],
          [
            [0, i],
            [1, i],
          ],
        );
      }

      const answer = (n & (n - 1)) === 0;
      t.line(2)
        .say(
          answer
            ? `Nothing is left, so ${String(n)} is a power of two. Subtracting 1 from a lone 1 ` +
                'turns every column below it on and that column off, so the two rows share no ' +
                'column at all.'
            : `${String(n & (n - 1))} is left, so ${String(n)} is not a power of two. Subtracting ` +
                '1 only rewrites the lowest 1 and the columns below it; every 1 above that survives ' +
                'the AND, and here there is at least one.',
        )
        // When the answer is no, mark the 1s that survived rather than the whole row: they are
        // the reason, and a row of red zeros says nothing.
        .highlightCell(
          answer
            ? Array.from({ length: WIDTH }, (_, i): CellRef => [2, i])
            : nBits.flatMap((bit, i): CellRef[] =>
                bit === 1 && (prevBits[i] ?? 0) === 1 ? [[2, i]] : [],
              ),
          answer ? 'found' : 'error',
        );
      t.auxiliary('result', 'map', {
        n: `${String(n)} = ${binary(n)}`,
        'n & (n - 1)': `${String(n & (n - 1))} = ${binary(n & (n - 1))}`,
        'ones in n': set,
        'power of two': answer ? 'yes' : 'no',
      });
      return t.finish();
    }

    if (trick === 'swap') {
      let a = values[0] ?? 5;
      // The values field is shared with the other two tricks, which are happy with one number,
      // so a swap can legally be asked for with only one. It is swapped with itself rather than
      // with an invented second operand: the panel used to report `b started as 9` on an input
      // that said nothing about 9, and 9 appeared on the grid as though the reader had typed it.
      const lone = values.length < 2;
      let b = values[1] ?? a;
      const originalA = a;
      const originalB = b;
      const t = GridTracer.fromCells([row(a), row(b)], {
        rowLabels: ['a', 'b'],
        colLabels: labels(),
      });
      const shown = [bitsOf(a), bitsOf(b)];

      const rewrite = (which: number, value: number, line: number, message: string): void => {
        const want = bitsOf(value);
        let first = true;
        for (let i = 0; i < WIDTH; i++) {
          const current = shown[which]?.[i] ?? 0;
          if (current === (want[i] ?? 0)) continue;
          t.line(line)
            .say(
              first
                ? message
                : `The ${String(2 ** (WIDTH - 1 - i))} column flips to ${String(want[i] ?? 0)} too.`,
            )
            .setCell(which, i, want[i] ?? 0);
          const target = shown[which];
          if (target) target[i] = want[i] ?? 0;
          first = false;
        }
        if (first) {
          // Emitted, not merely armed: this is the branch where no cell is written, so without
          // a step of its own the sentence explaining the non-event was discarded unread — which
          // is what the middle step does when a and b start out equal.
          t.line(line)
            .say(
              `${message} Here no column changes: row ${which === 0 ? 'a' : 'b'} already shows ` +
                `${String(value)}, so the XOR writes back the value it was already showing.`,
            )
            .note('no column changes');
        }
      };

      t.line(4)
        .say(
          (lone
            ? `Only one number was given, so there is nothing to swap ${String(a)} with but ` +
              'itself — which the trick survives. '
            : `Swapping ${String(a)} and ${String(b)} without a third variable. `) +
            'XOR is the key: it is its own inverse, so applying the same value twice undoes it, ' +
            'and a row can be used to store the difference between the two rows for a moment.',
        )
        .highlightCell(
          [
            [0, 0],
            [1, 0],
          ],
          'compare',
        );

      a = a ^ b;
      rewrite(
        0,
        a,
        5,
        `a becomes a ^ b = ${String(a)}. That is not either original number: it is a record of ` +
          'exactly which columns the two disagree in.',
      );
      b = b ^ a;
      rewrite(
        1,
        b,
        6,
        `b becomes b ^ (a ^ b) = ${String(b)}. The b cancels itself out, leaving the original a.`,
      );
      a = a ^ b;
      rewrite(
        0,
        a,
        7,
        `a becomes (a ^ b) ^ a = ${String(a)}. Now the a cancels, leaving the original b.`,
      );

      t.line(7)
        .say(
          `The two have swapped: a is ${String(a)} and b is ${String(b)}, with no third variable ` +
            'and no arithmetic that can overflow. It is a curiosity rather than an optimisation — ' +
            'a compiler does better with a temporary, and the trick silently zeroes both if a and ' +
            'b are the same storage.',
        )
        .highlightCell(
          [
            ...Array.from({ length: WIDTH }, (_, i): CellRef => [0, i]),
            ...Array.from({ length: WIDTH }, (_, i): CellRef => [1, i]),
          ],
          'found',
        );
      t.auxiliary('result', 'map', {
        'a started as': `${String(originalA)} = ${binary(originalA)}`,
        'b started as': `${String(originalB)} = ${binary(originalB)}`,
        'a is now': `${String(a)} = ${binary(a)}`,
        'b is now': `${String(b)} = ${binary(b)}`,
      });
      return t.finish();
    }

    const list = values.length > 0 ? values : [4, 1, 2, 1, 2];
    const cells: CellValue[][] = [
      ...list.map((v) => row(v)),
      Array.from({ length: WIDTH }, () => null),
    ];
    const xorRow = list.length;
    const t = GridTracer.fromCells(cells, {
      rowLabels: [...list.map((v) => String(v)), 'xor'],
      colLabels: labels(),
    });
    const shown: (number | null)[] = Array.from({ length: WIDTH }, () => null);

    // Both the opening sentence and the closing one describe the multiplicities, so they are
    // counted once here rather than promised up front and measured at the end.
    const counts = new Map<number, number>();
    for (const v of list) counts.set(v, (counts.get(v) ?? 0) + 1);
    const odd = [...counts.entries()].filter(([, c]) => c % 2 === 1).map(([v]) => v);

    t.line(3)
      .say(
        (odd.length === 1
          ? `Every value here appears an even number of times except ${String(odd[0] ?? 0)}. `
          : odd.length === 0
            ? 'Every value here appears an even number of times, so there is no lone value to ' +
              'find and the total will come back to 0. '
            : `${plural(odd.length, 'value')} here appear an odd number of times ` +
              `(${odd.join(', ')}), so the total will end on the XOR of just those values. `) +
          `XOR each of the ${plural(list.length, 'value')} into a running total: a column flips ` +
          'once per 1 above it, so a value seen an even number of times leaves its columns as ' +
          'they were. Order does not matter, and nothing needs to be stored but the total.',
      )
      .highlightCell(
        Array.from({ length: WIDTH }, (_, i): CellRef => [0, i]),
        'compare',
      );

    let acc = 0;
    const folded: CellRef[] = [];
    for (let v = 0; v < list.length; v++) {
      const value = list[v] ?? 0;
      acc ^= value;
      const want = bitsOf(acc);
      let first = true;
      for (let i = 0; i < WIDTH; i++) {
        if (shown[i] === (want[i] ?? 0)) continue;
        t.line(3)
          .say(
            first
              ? `XOR in ${String(value)} (${binary(value)}): the running total becomes ` +
                  `${String(acc)}.`
              : `And the ${String(2 ** (WIDTH - 1 - i))} column flips to ${String(want[i] ?? 0)}.`,
          )
          .setCell(xorRow, i, want[i] ?? 0);
        shown[i] = want[i] ?? 0;
        first = false;
      }
      if (first) {
        t.line(3).say(
          `XOR in ${String(value)} (${binary(value)}): no column changes, so the total stays ` +
            `${String(acc)}.`,
        );
      }
      // Highlights replace per style, so the rows already folded in have to be re-sent; marking
      // only the newest one would say the others had been skipped.
      folded.push(...Array.from({ length: WIDTH }, (_, i): CellRef => [v, i]));
      t.highlightCell([...folded], 'visited');
    }

    t.line(3)
      .say(
        odd.length === 1
          ? `The total is ${String(acc)}, which is the value that appeared an odd number of ` +
              'times. The paired values cancelled wherever they sat in the list, which is why the ' +
              'method needs no sorting, no set, and a single number of memory.'
          : `The total is ${String(acc)}. With ${plural(odd.length, 'value')} appearing an odd ` +
              'number of times, XOR no longer isolates one of them: it returns their combination, ' +
              'and separating them needs a second pass that splits the values by one differing bit.',
      )
      .highlightCell(
        Array.from({ length: WIDTH }, (_, i): CellRef => [xorRow, i]),
        odd.length === 1 ? 'found' : 'error',
      );
    t.auxiliary('result', 'map', {
      values: list.join(' '),
      'xor of all': `${String(acc)} = ${binary(acc)}`,
      'appearing an odd number of times': odd.length === 0 ? 'none' : odd.join(' '),
    });
    return t.finish();
  },
});
