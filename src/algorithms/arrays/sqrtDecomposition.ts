import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { clampSpan } from '@/algorithms/trees/segmentInput';
import { blockSize, generateSqrtInput, sqrtSchema, type SqrtInput } from './blockInput';

const source = `function build(a: number[]): number[] {
  const b = Math.ceil(Math.sqrt(a.length));            // block width
  const block = new Array(Math.ceil(a.length / b)).fill(0);
  for (let i = 0; i < a.length; i++) {
    block[Math.floor(i / b)] += a[i];                  // each value joins one block
  }
  return block;
}

function sum(a, block, b, l, r): number {
  let total = 0;
  while (l <= r && l % b !== 0) total += a[l++];        // partial block on the left
  while (l + b - 1 <= r) { total += block[l / b]; l += b; }   // whole blocks
  while (l <= r) total += a[l++];                      // partial block on the right
  return total;
}
`;

export const sqrtDecomposition = defineAlgorithm({
  id: 'sqrt-decomposition',
  name: 'Sqrt decomposition',
  category: 'array',
  structure: 'array',
  complexity: {
    time: { best: 'O(1)', average: 'O(√n)', worst: 'O(√n)' },
    space: 'O(√n)',
  },
  tags: ['range query', 'blocks', 'precomputation'],
  source: { ts: source },
  inputSchema: sqrtSchema,
  generateInput: (seed) => generateSqrtInput(seed),
  run(input: SqrtInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    if (n === 0) {
      t.line(2).say('There are no values, so there are no blocks to make.').note('empty');
      return t.finish();
    }

    const b = blockSize(n);
    const count = Math.ceil(n / b);
    const sums = Array.from({ length: count }, () => 0);
    const lastOf = (j: number) => Math.min(n - 1, j * b + b - 1);

    t.line(2)
      .say(
        `A range sum by hand costs one addition per value, and a segment tree costs a walk down log n levels. Between the two sits a much blunter idea: chop the array into ${plural(count, 'block')} of ${b} and remember one number per block. The width ${b} is ⌈√${n}⌉, and the reason for that choice only shows up at the end.`,
      )
      .auxiliary('blocks', 'array', [...sums]);
    for (let j = 0; j < count; j++) {
      t.line(3)
        .say(
          `Block ${j} owns indices ${j * b} to ${lastOf(j)}. Nothing is copied — the block is just a bracket over a stretch of the array, plus one number.`,
        )
        .range(`b${j}`, j * b, lastOf(j));
    }

    // ---- build: one pass, each value landing in exactly one block ---------------
    for (let j = 0; j < count; j++) {
      const from = j * b;
      const to = lastOf(j);
      for (let i = from; i <= to; i++) {
        sums[j] = (sums[j] ?? 0) + t.get(i);
        t.line(5).say(
          `${t.get(i)} at index ${i} belongs to block ${Math.floor(i / b)}, whose running total is now ${sums[j] ?? 0}.`,
        );
        // The phases the scrubber names: one per block of the build, then the query. The
        // query's own three bites are too few steps apart to label separately.
        if (i === from) t.phase(`block ${j}`);
        t.highlight(
          Array.from({ length: i - from + 1 }, (_, k) => from + k),
          'compare',
        );
      }
      t.line(3)
        .say(
          `Block ${j} is settled: the ${plural(to - from + 1, 'value')} under it add to ${sums[j] ?? 0}.`,
        )
        .auxiliary('blocks', 'array', [...sums]);
    }
    t.line(7)
      .say(
        `The whole summary is ${plural(count, 'number')}, built in one pass over the array. That is the entire structure: no tree, no pointers, nothing recursive.`,
      )
      .highlight([], 'compare');

    // ---- one range query -------------------------------------------------------
    const [l, r] = clampSpan(input.queryFrom, input.queryTo, n);
    const len = r - l + 1;
    const span = Array.from({ length: len }, (_, k) => l + k);
    t.line(10)
      .say(
        `Now the sum of [${l}, ${r}], which is ${plural(len, 'value')}. The trick is to take as much of it as possible in block-sized bites and only fall back to single values at the two ragged ends.`,
      )
      .phase('query');
    t.highlight(span, 'active');

    const cellsRead: number[] = [];
    const blockCells: number[] = [];
    let blocksTaken = 0;
    let total = 0;
    let at = l;

    while (at <= r && at % b !== 0) {
      total += t.get(at);
      cellsRead.push(at);
      t.line(12).say(
        `Index ${at} sits in the middle of block ${Math.floor(at / b)}, so that block's total is no use here — part of it lies outside [${l}, ${r}]. Read the value itself: ${t.get(at)}, running total ${total}.`,
      );
      t.highlight([...cellsRead], 'found');
      at++;
    }
    const partialLeft = cellsRead.length;

    while (at + b - 1 <= r) {
      const j = at / b;
      total += sums[j] ?? 0;
      blocksTaken++;
      for (let i = at; i < at + b; i++) blockCells.push(i);
      t.line(13).say(
        `Block ${j} lies entirely inside [${l}, ${r}], so its stored total ${sums[j] ?? 0} is taken whole — ${plural(b, 'value')} for one addition. Running total ${total}.`,
      );
      t.highlight([...blockCells], 'path');
      at += b;
    }

    while (at <= r) {
      total += t.get(at);
      cellsRead.push(at);
      t.line(14).say(
        `The right end is ragged too: index ${at} is inside the range but its block is not, so read ${t.get(at)} on its own. Running total ${total}.`,
      );
      t.highlight([...cellsRead], 'found');
      at++;
    }
    const partialRight = cellsRead.length - partialLeft;
    const reads = blocksTaken + cellsRead.length;

    t.auxiliary('query', 'map', {
      span: `${l}–${r}`,
      answer: total,
      'blocks taken': blocksTaken,
      'cells read': cellsRead.length,
      'a plain scan': len,
    });
    t.line(15)
      .say(
        `[${l}, ${r}] adds to ${total}, from ${plural(reads, 'read')} instead of ${len}: ${plural(blocksTaken, 'whole block')}, ${plural(partialLeft, 'value')} off the left end and ${plural(partialRight, 'value')} off the right. Each ragged end is shorter than a block, so it costs under ${b}, and there are at most ${count} whole blocks — both halves of the cost are about √n, which is why ⌈√n⌉ is the width to choose. Make the blocks wider and the ends get worse; narrower and there are more of them to add up.`,
      )
      .highlight([...cellsRead], 'found');
    return t.finish();
  },
});
