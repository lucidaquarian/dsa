import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import { bitsOf, countSchema, generateCount, labels, WIDTH, type NumberInput } from './input';

const source = `function countSetBits(n: number): number {
  let count = 0;
  while (n !== 0) {     // one round per 1, not one round per column
    n = n & (n - 1);    // subtracting 1 flips the lowest 1 and every 0 below it
    count++;            // so the AND clears exactly one bit and nothing else
  }
  return count;
}
`;

const binary = (n: number): string => bitsOf(n).join('');

export const countSetBits = defineAlgorithm({
  id: 'count-set-bits',
  name: "Count set bits (Brian Kernighan's method)",
  category: 'bits',
  structure: 'grid',
  complexity: { time: { best: 'O(1)', average: 'O(1)', worst: 'O(1)' }, space: 'O(1)' },
  tags: ['bitwise', 'popcount', 'kernighan'],
  source: { ts: source },
  inputSchema: countSchema,
  generateInput: (seed) => generateCount(seed),
  run(input: NumberInput) {
    // 0 is a legal input (`countSchema` declares 0 to 255) and the one that shows the loop's
    // cost is the number of 1s rather than the width of the number: it makes no rounds at all.
    // Clamping it up to 1 made the whole page — grid, narration and panel — about 1 instead,
    // and the trace was byte-identical to the trace for 1.
    const start = Math.max(0, Math.min(255, Math.round(input.n)));
    const startBits = bitsOf(start);
    const cells: CellValue[][] = [startBits.map((bit) => bit), bitsOf(start - 1).map((bit) => bit)];
    const t = GridTracer.fromCells(cells, { rowLabels: ['n', 'n-1'], colLabels: labels() });

    t.line(2)
      .say(
        `Counting the 1s in ${String(start)} (${binary(start)}) by testing all ` +
          `${String(WIDTH)} columns would take ${String(WIDTH)} steps whatever the number is. ` +
          "Kernighan's loop takes one step per 1 instead, by clearing the lowest 1 each round.",
      )
      .highlightCell(
        startBits.flatMap((bit, i): CellRef[] => (bit === 1 ? [[0, i]] : [])),
        'visited',
      );

    let value = start;
    let count = 0;
    const shown = bitsOf(start - 1);
    const rounds: string[] = [];

    while (value !== 0) {
      const low = WIDTH - 1 - bitsOf(value).lastIndexOf(1);
      const lowCol = bitsOf(value).lastIndexOf(1);
      const trailing = WIDTH - 1 - lowCol;

      // One round per 1, so the rounds are the phases — and a round is named by the column it
      // clears rather than by its number, because that is the part the step count cannot say.
      t.line(3)
        .say(
          `n is ${String(value)}, not 0, so there is at least one 1 left. The lowest of them is ` +
            `in the ${String(2 ** low)} column.`,
        )
        .phase(`clear ${String(2 ** low)}`);
      t.highlightCell(
        Array.from({ length: trailing + 1 }, (_, k): CellRef => [0, lowCol + k]),
        'compare',
      );

      const want = bitsOf(value - 1);
      let first = true;
      for (let i = 0; i < WIDTH; i++) {
        if ((shown[i] ?? 0) === (want[i] ?? 0)) continue;
        const columnPlace = 2 ** (WIDTH - 1 - i);
        t.line(4)
          .say(
            first
              ? `Subtracting 1 borrows from that lowest 1: the ${String(2 ** low)} column drops ` +
                  `to 0 and every 0 below it becomes a 1. Here the ${String(columnPlace)} column ` +
                  `changes to ${String(want[i] ?? 0)}.`
              : `And the ${String(columnPlace)} column changes to ${String(want[i] ?? 0)}.`,
          )
          .setCell(1, i, want[i] ?? 0);
        shown[i] = want[i] ?? 0;
        first = false;
      }

      value = value & (value - 1);
      count++;
      rounds.push(`${String(2 ** low)} column`);

      t.line(4)
        .say(
          `The two rows agree everywhere above the ${String(2 ** low)} column and disagree from ` +
            'there down, so the AND keeps the top and wipes the bottom. Exactly one 1 has gone, ' +
            `and n is now ${String(value)}.`,
        )
        .setCell(0, lowCol, 0);
      t.line(5)
        .say(`That is ${plural(count, 'round')}, so the running count is ${String(count)}.`)
        .auxiliary('progress', 'map', {
          n: `${String(value)} = ${binary(value)}`,
          count,
          'cleared so far': rounds.join(', '),
        });
    }

    t.line(7)
      .say(
        count === 0
          ? 'n is 0 before the loop is reached, so it makes no rounds at all and the count ' +
              'stays 0. That is the cheapest this method can be, and it is the clearest case ' +
              'of what makes it cheap: the work is one round per 1, and here there are none, ' +
              `while a scan of all ${String(WIDTH)} columns would still have read ` +
              `${String(WIDTH)} of them.`
          : `n is 0, so the loop stops: ${String(start)} has ${plural(count, 'bit')} set. The ` +
              `count and the number of rounds are the same number, which is the point — the ` +
              'work depends on how many 1s there are, not on how wide the number is. The last ' +
              'round also shows why: once a single 1 is left, subtracting 1 turns everything ' +
              'below it on, and the AND leaves nothing at all.',
      )
      .highlightCell(
        Array.from({ length: WIDTH }, (_, i): CellRef => [0, i]),
        'found',
      );
    t.auxiliary('progress', 'map', {
      n: `${String(start)} = ${binary(start)}`,
      'bits set': count,
      rounds: count,
      'columns a naive scan would test': WIDTH,
    });
    return t.finish();
  },
});
