import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import { generateSubset, grayCode, subsetSchema, type SubsetInput } from './input';

const source = `function subsets(items: number[], gray: boolean): void {
  const n = items.length;
  for (let i = 0; i < 1 << n; i++) {              // 2^n numbers, one per subset
    const mask = gray ? i ^ (i >> 1) : i;         // Gray code: neighbours differ in one bit
    const chosen = [];
    for (let j = 0; j < n; j++) {
      if (mask & (1 << j)) chosen.push(items[j]); // bit j says whether item j is in
    }
    report(mask, chosen);
  }
}
`;

const binary = (mask: number, n: number): string =>
  Array.from({ length: n }, (_, i) => String((mask >> (n - 1 - i)) & 1)).join('');

const setOf = (mask: number, items: readonly number[]): number[] =>
  items.filter((_, j) => ((mask >> j) & 1) === 1);

const show = (subset: readonly number[]): string =>
  subset.length === 0 ? '{}' : `{${subset.join(', ')}}`;

export const bitmaskSubsets = defineAlgorithm({
  id: 'bitmask-subsets',
  name: 'Subset enumeration and Gray code',
  category: 'bits',
  structure: 'grid',
  complexity: {
    time: { best: 'O(n·2^n)', average: 'O(n·2^n)', worst: 'O(n·2^n)' },
    space: 'O(1)',
  },
  tags: ['bitwise', 'subsets', 'gray code', 'enumeration'],
  source: { ts: source },
  inputSchema: subsetSchema,
  generateInput: (seed) => generateSubset(seed),
  run(input: SubsetInput) {
    const items = input.values.slice(0, 4).map((v) => Math.max(0, Math.round(v)));
    const n = Math.max(2, items.length);
    const total = 1 << n;
    const gray = input.order === 'Gray code';

    // Column c is bit n-1-c, so a row reads left to right as the mask's binary, matching the
    // other pages in this section. That puts the last item in the leftmost column.
    const columnItem = (c: number): number => items[n - 1 - c] ?? 0;

    const t = GridTracer.fromCells(
      Array.from({ length: total }, () => Array.from({ length: n }, (): CellValue => null)),
      {
        rowLabels: Array.from({ length: total }, (_, i) => binary(gray ? grayCode(i) : i, n)),
        colLabels: Array.from({ length: n }, (_, c) => String(columnItem(c))),
      },
    );

    t.line(3)
      .say(
        `There are ${String(total)} subsets of ${plural(n, 'item')}, and there are ` +
          `${String(total)} numbers from 0 to ${String(total - 1)}. That is not a coincidence: a ` +
          'number has one bit per item, and a subset has one yes-or-no per item, so counting up ' +
          `enumerates every subset exactly once. ${
            gray
              ? 'Gray code visits the same subsets in a different order, chosen so each one differs ' +
                'from the last by a single item.'
              : 'Counting order is the simplest, and the price shows up in how much changes between ' +
                'one subset and the next.'
          }`,
      )
      // Emitted, not merely set. `line()` and `say()` arm the next event; the first row of the
      // loop below armed its own before anything had been emitted, so this whole opening — the
      // sentence that says why counting enumerates subsets at all — was silently discarded, and
      // the highlight never rested on line 3 either.
      .note('one number per subset');

    let flips = 0;
    let previous: number | null = null;

    for (let i = 0; i < total; i++) {
      const mask = gray ? grayCode(i) : i;
      t.line(4)
        .say(
          gray
            ? `Row ${String(i)}: ${String(i)} ^ (${String(i)} >> 1) is ${String(mask)}, so the mask ` +
                `is ${binary(mask, n)}.`
            : `Row ${String(i)}: the mask is ${String(i)} itself, which is ${binary(mask, n)}.`,
        )
        // Same again: the bit loop below armed line 7 before this had been emitted, so the row's
        // own sentence — and the line that computes the mask — went unread.
        .note(`row ${String(i)}`);
      for (let c = 0; c < n; c++) {
        const bit = (mask >> (n - 1 - c)) & 1;
        t.line(7)
          .say(
            `Bit ${String(n - 1 - c)} is ${String(bit)}, so item ${String(columnItem(c))} is ` +
              `${bit === 1 ? 'in' : 'out'}.`,
          )
          .setCell(i, c, bit);
      }

      const subset = setOf(mask, items);
      const sum = subset.reduce((a, b) => a + b, 0);
      const changedMask = previous === null ? 0 : mask ^ previous;
      const changed: CellRef[] = [];
      for (let c = 0; c < n; c++)
        if (((changedMask >> (n - 1 - c)) & 1) === 1) changed.push([i, c]);
      flips += changed.length;

      t.line(9)
        .say(
          `${binary(mask, n)} names ${subset.length === 0 ? 'the empty subset' : show(subset)}` +
            `${subset.length === 0 ? '' : `, which sums to ${String(sum)}`}. ` +
            (previous === null
              ? 'Nothing has changed yet — this is where the walk starts.'
              : `${plural(changed.length, 'item')} changed since the row above.`),
        )
        .highlightCell(changed, 'swap');
      t.auxiliary('walk', 'map', {
        mask: `${binary(mask, n)} = ${String(mask)}`,
        subset: show(subset),
        sum,
        'single-item changes so far': flips,
      });
      previous = mask;
    }

    // Counting flips one bit for every carry, and a carry out of k low bits flips k+1 columns; the
    // total comes to 2^(n+1) − n − 2. Gray code flips one column per step, and no more.
    const other = gray ? 2 ** (n + 1) - n - 2 : total - 1;
    t.line(9)
      .say(
        `${plural(total, 'subset')}, each listed once, using ${plural(flips, 'change')} of a ` +
          `single item. ${
            gray
              ? `Counting order would have taken ${String(other)}: adding 1 flips the lowest 0 and ` +
                'every 1 below it, so a carry can rewrite most of the row at once. Gray code pays ' +
                'exactly one change per step, which is what makes it worth the extra expression — ' +
                'if visiting a subset means adding or removing an item from something real, that ' +
                'is the difference between one update and several.'
              : `Gray code would have taken ${String(other)}, one per step, because ` +
                'i ^ (i >> 1) is designed so neighbours differ in a single bit. The order here is ' +
                'simpler to write and enumerates exactly the same subsets.'
          }`,
      )
      .highlightCell(
        Array.from({ length: n }, (_, c): CellRef => [total - 1, c]),
        'found',
      );
    t.auxiliary('walk', 'map', {
      subsets: total,
      'single-item changes': flips,
      [gray ? 'counting order would take' : 'Gray code would take']: other,
      'items in the largest subset': n,
    });
    return t.finish();
  },
});
