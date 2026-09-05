import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import {
  applyOp,
  bitsOf,
  generatePair,
  labels,
  OPS,
  pairSchema,
  WIDTH,
  type PairInput,
} from './input';

const source = `function apply(op: string, a: number, b: number): number {
  switch (op) {                            // eight-bit operands throughout
    case 'AND': return a & b;              // 1 only where both operands have a 1
    case 'OR': return a | b;                // 1 where either has a 1
    case 'XOR': return a ^ b;               // 1 where the two disagree
    case 'NOT a': return ~a & 0xff;         // flip every bit, keep the low byte
    case 'a << 1': return (a << 1) & 0xff;  // doubles; the top bit falls off
    default: return a >> 1;                 // halves, discarding the remainder
  }
}
`;

const LINES: Readonly<Record<string, number>> = {
  AND: 3,
  OR: 4,
  XOR: 5,
  'NOT a': 6,
  'a << 1': 7,
  'a >> 1': 8,
};

const ROW_LABEL: Readonly<Record<string, string>> = {
  AND: 'a & b',
  OR: 'a | b',
  XOR: 'a ^ b',
  'NOT a': '~a',
  'a << 1': 'a << 1',
  'a >> 1': 'a >> 1',
};

// The grid gives a row label 28px, so the label is the operator alone and the formula is spelled
// out in the panel underneath.
const ROW_MARK: Readonly<Record<string, string>> = {
  AND: 'and',
  OR: 'or',
  XOR: 'xor',
  'NOT a': 'not',
  'a << 1': '<<',
  'a >> 1': '>>',
};

const WHY: Readonly<Record<string, string>> = {
  AND: 'AND keeps a 1 only where both operands have one, which is why it is the tool for masking: whatever the mask has a 0 in is wiped out.',
  OR: 'OR keeps a 1 where either operand has one, which is why it is the tool for merging flags: nothing already set can be lost.',
  XOR: 'XOR keeps a 1 exactly where the two disagree, which makes it a difference: apply the same operand twice and you are back where you started.',
  'NOT a':
    'NOT flips every bit. On a fixed width the result is read back as an unsigned byte, so the answer is 255 minus the operand.',
  'a << 1':
    'A left shift moves every bit one column towards the high end, which multiplies by two. On eight bits the top bit has nowhere to go, so it is dropped.',
  'a >> 1':
    'A right shift moves every bit one column towards the low end, which divides by two. The bit pushed off the bottom is the remainder, and it is discarded.',
};

const binary = (n: number): string => bitsOf(n).join('');

export const bitOperations = defineAlgorithm({
  id: 'bit-operations',
  name: 'Binary representation and bitwise operators',
  category: 'bits',
  structure: 'grid',
  complexity: { time: { best: 'O(1)', average: 'O(1)', worst: 'O(1)' }, space: 'O(1)' },
  tags: ['bitwise', 'binary', 'and', 'or', 'xor', 'shift'],
  source: { ts: source },
  inputSchema: pairSchema,
  generateInput: (seed) => generatePair(seed),
  run(input: PairInput) {
    const a = Math.max(0, Math.min(255, Math.round(input.a)));
    const b = Math.max(0, Math.min(255, Math.round(input.b)));
    const op: string = (OPS as readonly string[]).includes(input.op) ? input.op : 'AND';
    const binaryOp = op === 'AND' || op === 'OR' || op === 'XOR';
    const result = applyOp(op, a, b);

    const aBits = bitsOf(a);
    const bBits = bitsOf(b);
    const outBits = bitsOf(result);
    const outRow = binaryOp ? 2 : 1;

    const cells: CellValue[][] = [aBits.map((bit) => bit)];
    if (binaryOp) cells.push(bBits.map((bit) => bit));
    cells.push(Array.from({ length: WIDTH }, () => null));

    const t = GridTracer.fromCells(cells, {
      rowLabels: binaryOp ? ['a', 'b', ROW_MARK[op] ?? 'out'] : ['a', ROW_MARK[op] ?? 'out'],
      colLabels: labels(),
    });

    const line = LINES[op] ?? 3;
    t.line(1).say(
      `A number is a row of bits, each column worth twice the one to its right. Reading the ` +
        `top row: ${String(a)} is ${binary(a)}, because the columns holding a 1 add up to ` +
        `${String(a)}. Bitwise operators work one column at a time, and no column ever looks ` +
        `at its neighbours` +
        (binaryOp ? '.' : ' except when the whole row slides sideways.'),
    );
    t.highlightCell(
      aBits.flatMap((bit, i): CellRef[] => (bit === 1 ? [[0, i]] : [])),
      'visited',
    );

    for (let i = 0; i < WIDTH; i++) {
      const place = 2 ** (WIDTH - 1 - i);
      const sources: CellRef[] = [];
      let story: string;

      if (binaryOp) {
        sources.push([0, i], [1, i]);
        const symbol = op === 'AND' ? '&' : op === 'OR' ? '|' : '^';
        story =
          `${String(aBits[i] ?? 0)} ${symbol} ${String(bBits[i] ?? 0)} = ` +
          `${String(outBits[i] ?? 0)} in the ${String(place)} column.`;
      } else if (op === 'NOT a') {
        sources.push([0, i]);
        story = `~${String(aBits[i] ?? 0)} = ${String(outBits[i] ?? 0)} in the ${String(place)} column.`;
      } else {
        const from = op === 'a << 1' ? i + 1 : i - 1;
        if (from >= 0 && from < WIDTH) {
          sources.push([0, from]);
          story =
            `The ${String(2 ** (WIDTH - 1 - from))} column slides across into the ` +
            `${String(place)} column, carrying its ${String(aBits[from] ?? 0)}.`;
        } else {
          story = `Nothing slides into the ${String(place)} column, so it is 0.`;
        }
      }

      t.line(line)
        .say(story)
        .highlightCell([...sources, [outRow, i] as CellRef], 'compare');
      t.setCell(outRow, i, outBits[i] ?? 0);
      if (sources.length > 0) t.dependency([outRow, i], sources);
    }

    // Only claim something was lost when something was: with a 0 at the edge the shift is an exact
    // doubling or halving, and saying otherwise would misdescribe the very row on screen.
    const lost =
      op === 'a << 1'
        ? (aBits[0] ?? 0) === 1
          ? ` The 1 that was in the 128 column has gone: on eight bits, doubling ${String(a)} cannot reach ${String(a * 2)}, so it wraps to ${String(result)}.`
          : ` The 128 column held a 0, so nothing fell off the end and the doubling is exact.`
        : op === 'a >> 1'
          ? (aBits[WIDTH - 1] ?? 0) === 1
            ? ` The 1 that was in the 1 column has gone: ${String(a)} is odd, and that bit was the remainder.`
            : ` The 1 column held a 0, so nothing was discarded and the halving is exact.`
          : '';

    t.line(line)
      .say(
        `${WHY[op] ?? ''} Reading the bottom row back as a number: ${binary(result)} is ` +
          `${String(result)}.${lost}`,
      )
      .highlightCell(
        Array.from({ length: WIDTH }, (_, i): CellRef => [outRow, i]),
        'found',
      );

    const summary: Record<string, string | number> = {
      a: `${String(a)} = ${binary(a)}`,
    };
    if (binaryOp) summary.b = `${String(b)} = ${binary(b)}`;
    summary[ROW_LABEL[op] ?? 'result'] = `${String(result)} = ${binary(result)}`;
    t.auxiliary('result', 'map', summary);
    return t.finish();
  },
});
