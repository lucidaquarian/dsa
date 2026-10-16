import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import {
  generateSparseInput,
  sparseSchema,
  type SparseInput,
} from '@/algorithms/arrays/blockInput';
import { clampSpan } from './segmentInput';

const source = `function build(a: number[]): number[][] {
  const K = Math.floor(Math.log2(a.length));
  const table = [a.slice()];                       // row 0 is the array itself
  for (let k = 1; k <= K; k++) {
    const half = 1 << (k - 1);
    const row: number[] = [];
    for (let i = 0; i + (1 << k) <= a.length; i++) {
      row[i] = Math.min(table[k - 1][i], table[k - 1][i + half]);
    }
    table.push(row);
  }
  return table;
}

function min(table: number[][], l: number, r: number): number {
  const k = Math.floor(Math.log2(r - l + 1));      // widest block that still fits
  const size = 1 << k;
  return Math.min(table[k][l], table[k][r - size + 1]);
}
`;

/** Every cell of an inclusive span in one row: highlight groups are replaced, so they go whole. */
function spanCells(row: number, from: number, to: number): CellRef[] {
  const out: CellRef[] = [];
  for (let i = from; i <= to; i++) out.push([row, i]);
  return out;
}

export const sparseTable = defineAlgorithm({
  id: 'sparse-table',
  name: 'Sparse table (range minimum)',
  category: 'array',
  structure: 'grid',
  complexity: {
    // Per query, as on the other range-query pages: two reads whatever the span. The n log n
    // of the build is the space figure, since every cell of it is kept.
    time: { best: 'O(1)', average: 'O(1)', worst: 'O(1)' },
    space: 'O(n log n)',
  },
  tags: ['range query', 'precomputation', 'idempotent', 'rmq'],
  source: { ts: source },
  inputSchema: sparseSchema,
  generateInput: (seed) => generateSparseInput(seed),
  run(input: SparseInput) {
    const values = input.values.slice();
    const n = values.length;
    if (n === 0) {
      const empty = GridTracer.empty(1, 1, { rowLabels: ['k=0'], colLabels: ['0'] });
      empty.line(2).say('There are no values, so there is no table to build.').setCell(0, 0, '-');
      return empty.finish();
    }

    const K = Math.floor(Math.log2(n));
    const rows = K + 1;
    // Row 0 is the array itself, so it starts in place and every step after this is a doubling.
    const cells: CellValue[][] = Array.from({ length: rows }, (_, k) =>
      Array.from({ length: n }, (_, i): CellValue => (k === 0 ? (values[i] ?? 0) : null)),
    );
    const t = GridTracer.fromCells(cells, {
      rowLabels: Array.from({ length: rows }, (_, k) => `k=${k}`),
      colLabels: Array.from({ length: n }, (_, i) => `${i}`),
    });
    const at = (k: number, i: number) => Number(t.cell(k, i));
    const filled = (K + 1) * (n + 1) - (Math.pow(2, K + 1) - 1);
    // Row 0 holds n cells and costs nothing: only the cells above it are comparisons.
    const computed = filled - n;

    t.line(3)
      .say(
        `One row per power of two, one column per starting index: cell (k, i) is the smallest value in the block [i, i + 2^k). Row 0 is blocks of one, so it is the array unchanged, and each row above it doubles the block width.`,
      )
      .highlightCell(spanCells(0, 0, n - 1), 'visited');

    // ---- build, each row read off the row above it -----------------------------
    for (let k = 1; k <= K; k++) {
      const half = 1 << (k - 1);
      const width = 1 << k;
      for (let i = 0; i + width <= n; i++) {
        const left = at(k - 1, i);
        const right = at(k - 1, i + half);
        const best = Math.min(left, right);
        t.line(k === 1 && i === 0 ? 5 : 8).say(
          `Cell (${k}, ${i}) wants the smallest of the ${plural(width, 'value')} in [${i}, ${i + width}). Split that block in half and both halves are already in the row below: [${i}, ${i + half}) holds ${left} and [${i + half}, ${i + width}) holds ${right}. So the cell costs one comparison, not ${width}.`,
        );
        // One phase per row, which is one per doubling of the block width. The closing step —
        // the same two blocks added up instead of minimised — is not one of them: it is a
        // single terminal event spanning no stretch of the run, and on a range-minimum page a
        // tick reading 'sums' would invite the reader to think that stretch computes them,
        // which is the opposite of what the step is there to show. It stays a plain note.
        if (i === 0) t.phase(`k=${k}`);
        t.dependency(
          [k, i],
          [
            [k - 1, i],
            [k - 1, i + half],
          ],
        );
        t.line(8).setCell(k, i, best);
      }
      t.line(10)
        .say(
          `Row ${k} is finished: ${plural(n - width + 1, 'cell')}, each covering ${width} values. A block of ${width} starting later than index ${n - width} would run off the end, so every row is shorter than the one below it — which is where the log n factor in the space goes.`,
        )
        .highlightCell(spanCells(k, 0, n - width), 'visited');
    }
    t.line(12)
      .say(
        `The table is done: ${plural(filled, 'cell')} across ${plural(rows, 'row')} — row 0 is the array copied in, and the ${plural(computed, 'cell')} above it were each filled by one comparison. None of them will ever be written again. That is the bargain — n log n of build, and no updates ever.`,
      )
      .clear();

    // ---- one query, answered by two overlapping blocks -------------------------
    const [l, r] = clampSpan(input.queryFrom, input.queryTo, n);
    const len = r - l + 1;
    const k = Math.floor(Math.log2(len));
    const size = 1 << k;
    const second = r - size + 1;
    // size is the largest power of two at most len, so 2 * size > len: the blocks always overlap.
    const overlap = 2 * size - len;

    t.line(15)
      .say(
        `Now the question the table was built for: the smallest value in [${l}, ${r}], a span of ${plural(len, 'value')}. A segment tree would open log n nodes for this. The table reads two cells and stops.`,
      )
      .highlightCell(spanCells(0, l, r), 'active');
    t.line(16)
      .say(
        `Take the widest block that still fits inside the span: k = ⌊log₂ ${len}⌋ = ${k}, a block of ${size}. Doubling once more would give ${size * 2}, which is wider than ${len}, so ${size} is more than half the span. That single fact is what makes two blocks enough.`,
      )
      .highlightCell([[k, l]], 'found');
    t.line(17)
      .say(
        `Anchor one block at each end: [${l}, ${l + size}) from row ${k} column ${l}, and [${second}, ${r + 1}) from row ${k} column ${second}. Together they cover [${l}, ${r}] with nothing missed, because each is more than half of it — and being more than half each, they must also share ${plural(overlap, 'value')} in the middle.`,
      )
      .highlightCell(
        [
          [k, l],
          [k, second],
        ],
        'found',
      );
    t.line(17)
      .say(
        `Those shared values, [${second}, ${l + size - 1}], are inside both blocks and so are read twice. A minimum does not care: min(x, x) is x, so asking about a value twice cannot change the answer. The overlap is what lets any span at all be covered by exactly two precomputed blocks.`,
      )
      .highlightCell(spanCells(0, second, l + size - 1), 'compare');

    const answer = Math.min(at(k, l), at(k, second));
    let blockSum = 0;
    for (let i = l; i < l + size; i++) blockSum += values[i] ?? 0;
    for (let i = second; i <= r; i++) blockSum += values[i] ?? 0;
    let trueSum = 0;
    for (let i = l; i <= r; i++) trueSum += values[i] ?? 0;

    t.auxiliary('query', 'map', {
      span: `${l}–${r}`,
      blocks: `[${l},${l + size}) + [${second},${r + 1})`,
      overlap: `${second}–${l + size - 1}`,
      minimum: answer,
    });
    t.line(18)
      .say(
        `min(${at(k, l)}, ${at(k, second)}) = ${answer}. Two reads, and it would still be two reads if the span were the whole array — the query does not depend on the span's length at all.`,
      )
      .highlightCell(
        [
          [k, l],
          [k, second],
        ],
        'found',
      );

    t.auxiliary('sum check', 'map', {
      'the two blocks add to': blockSum,
      'the span truly': trueSum,
    });
    t.line(18)
      .say(
        `Now try the same two blocks with addition. They add to ${blockSum}, but [${l}, ${r}] really adds to ${trueSum}: the ${plural(overlap, 'value')} in the overlap were counted twice, and the error is exactly their total. Overlapping only works for an operation that is happy to see the same value twice — minimum, maximum, gcd, bitwise and. Sums need a Fenwick or segment tree instead.`,
      )
      .note('idempotent operations only');
    return t.finish();
  },
});
