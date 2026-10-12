import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import {
  applySetOp,
  bitsetSchema,
  generateBitset,
  SET_OPS,
  UNIVERSE,
  type BitsetInput,
} from './input';

const source = `function setOps(a: number, b: number): void {
  const union = a | b;            // one instruction, every element at once
  const intersect = a & b;
  const difference = a & ~b;      // in a, and not in b
  const symmetric = a ^ b;        // in exactly one of them
  const has = (s: number, x: number) => (s & (1 << x)) !== 0;
  const size = popcount(union);   // counting is the one operation still per element
  report(union, intersect, difference, symmetric, has, size);
}
`;

const LINES: Readonly<Record<string, number>> = {
  union: 2,
  intersection: 3,
  difference: 4,
  'symmetric difference': 5,
};

const MARK: Readonly<Record<string, string>> = {
  union: 'or',
  intersection: 'and',
  difference: 'and',
  'symmetric difference': 'xor',
};

const FORMULA: Readonly<Record<string, string>> = {
  union: 'a | b',
  intersection: 'a & b',
  difference: 'a & ~b',
  'symmetric difference': 'a ^ b',
};

const WHY: Readonly<Record<string, string>> = {
  union:
    'OR keeps an element that is in either set, which is exactly what a union is. Nothing already ' +
    'present can be lost, so merging sets never needs a membership test.',
  intersection:
    'AND keeps an element only when both sets have it, which is exactly an intersection — and it ' +
    'is the same instruction a mask uses to select fields.',
  difference:
    'The inverted second set is 1 everywhere B is absent, so ANDing keeps the elements of A that ' +
    'B does not have. Subtraction of sets is not a subtraction of numbers.',
  'symmetric difference':
    'XOR keeps an element in exactly one of the two sets, which is the symmetric difference. ' +
    'Applying it twice restores the original, so it also serves as a toggle.',
};

const listOf = (bits: readonly boolean[]): string => {
  const members = bits.flatMap((inSet, i) => (inSet ? [String(i)] : []));
  return members.length === 0 ? '{}' : `{${members.join(', ')}}`;
};

export const bitsetOperations = defineAlgorithm({
  id: 'bitset-operations',
  name: 'Bitset operations',
  category: 'bits',
  structure: 'grid',
  complexity: {
    time: { best: 'O(u / w)', average: 'O(u / w)', worst: 'O(u / w)' },
    space: 'O(u / w)',
  },
  tags: ['bitwise', 'sets', 'bitset', 'union', 'intersection'],
  source: { ts: source },
  inputSchema: bitsetSchema,
  generateInput: (seed) => generateBitset(seed),
  run(input: BitsetInput) {
    const clamp = (xs: number[]): number[] =>
      [...new Set(xs.map((x) => Math.max(0, Math.min(UNIVERSE - 1, Math.round(x)))))].sort(
        (p, q) => p - q,
      );
    const a = clamp(input.a);
    const b = clamp(input.b);
    const op: string = (SET_OPS as readonly string[]).includes(input.op) ? input.op : 'union';

    // Element i lives in column i, left to right: these are set members, not place values, so
    // counting up across the row is the reading that matters.
    const inA = Array.from({ length: UNIVERSE }, (_, i) => a.includes(i));
    const inB = Array.from({ length: UNIVERSE }, (_, i) => b.includes(i));
    const out = Array.from({ length: UNIVERSE }, (_, i) =>
      applySetOp(op, inA[i] ?? false, inB[i] ?? false),
    );

    const differencing = op === 'difference';
    const invRow = differencing ? 2 : -1;
    const outRow = differencing ? 3 : 2;
    const cells: CellValue[][] = [inA.map((v) => (v ? 1 : 0)), inB.map((v) => (v ? 1 : 0))];
    if (differencing) cells.push(Array.from({ length: UNIVERSE }, (): CellValue => null));
    cells.push(Array.from({ length: UNIVERSE }, (): CellValue => null));

    const t = GridTracer.fromCells(cells, {
      rowLabels: differencing
        ? ['A', 'B', 'inv', MARK[op] ?? 'out']
        : ['A', 'B', MARK[op] ?? 'out'],
      colLabels: Array.from({ length: UNIVERSE }, (_, i) => String(i)),
    });

    const line = LINES[op] ?? 2;

    t.line(1)
      .say(
        `A set over ${plural(UNIVERSE, 'element')} is one number: column i holds a 1 when element ` +
          `i is a member. A is ${listOf(inA)} and B is ${listOf(inB)}. Written this way, a set ` +
          'operation is a single bitwise operation on the whole row — the processor does every ' +
          'element in the same instruction, rather than one loop iteration each.',
      )
      .highlightCell(
        inA.flatMap((member, i): CellRef[] => (member ? [[0, i]] : [])),
        'visited',
      );

    if (differencing) {
      for (let i = 0; i < UNIVERSE; i++) {
        t.line(4)
          .say(
            (inB[i] ?? false)
              ? `Element ${String(i)} is in B, so the inverted row has a 0 there: whatever A says, ` +
                  'it will be excluded.'
              : `Element ${String(i)} is missing from B, so the inverted row has a 1: A decides ` +
                  'this column.',
          )
          .setCell(invRow, i, (inB[i] ?? false) ? 0 : 1);
      }
    }

    for (let i = 0; i < UNIVERSE; i++) {
      const sources: CellRef[] = [
        [0, i],
        [differencing ? invRow : 1, i],
      ];
      const member = out[i] ?? false;
      t.line(line)
        .say(
          `Element ${String(i)}: ${(inA[i] ?? false) ? 'in A' : 'not in A'}, ` +
            `${(inB[i] ?? false) ? 'in B' : 'not in B'} — so it is ` +
            `${member ? 'a member' : 'not a member'} of the result.`,
        )
        .highlightCell([...sources, [outRow, i] as CellRef], 'compare');
      t.setCell(outRow, i, member ? 1 : 0);
      t.dependency([outRow, i], sources);
    }

    const size = out.filter(Boolean).length;
    const overlap = inA.map((member, i) => member && (inB[i] ?? false));
    t.line(7)
      .say(
        `${WHY[op] ?? ''} The answer is ${listOf(out)}, with ${plural(size, 'element')}. All ` +
          `${String(UNIVERSE)} columns were settled by one operation on the row; the walk here is ` +
          'for looking at, not something the machine does. Counting the members is the exception — ' +
          'that is a popcount, and it is the one part that still depends on how many 1s there ' +
          `are. Marked in the top two rows is where the sets overlap, ${listOf(overlap)} — the ` +
          'columns both union and intersection keep, and both differences drop.',
      )
      .highlightCell(
        out.flatMap((member, i): CellRef[] => (member ? [[outRow, i]] : [])),
        'found',
      );
    // Ends on the overlap rather than on whichever column the walk happened to stop at.
    t.highlightCell(
      overlap.flatMap((both, i): CellRef[] =>
        both
          ? [
              [0, i],
              [1, i],
            ]
          : [],
      ),
      'compare',
    );
    t.auxiliary('sets', 'map', {
      A: listOf(inA),
      B: listOf(inB),
      [FORMULA[op] ?? 'result']: listOf(out),
      'elements in the result': size,
      'word operations': 1,
    });
    return t.finish();
  },
});
