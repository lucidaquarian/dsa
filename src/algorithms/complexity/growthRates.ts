import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import {
  bearable,
  generateGrowthInput,
  GROWTH,
  growthSchema,
  humanTime,
  rateOf,
  SIZES,
} from './growthInput';

const source = `function table(rates: Growth[], sizes: number[], perSecond: number) {
  const cells: string[][] = [];
  for (const f of rates) {
    const row: string[] = [];
    for (const n of sizes)
      row.push(humanTime(f.steps(n) / perSecond));
    cells.push(row);
  }
  return cells;
}
`;

/** Column headings: 1e6 rather than 1000000, which no cell has room for. */
const heading = (n: number): string => (n >= 10_000 ? `1e${String(Math.log10(n))}` : String(n));

export const growthRates = defineAlgorithm({
  id: 'growth-rates',
  name: 'How growth rates feel',
  category: 'complexity',
  structure: 'grid',
  complexity: {
    time: { best: 'O(1)', average: 'O(1)', worst: 'O(1)' },
    space: 'O(1)',
  },
  tags: ['big-o', 'asymptotics', 'growth', 'orders-of-magnitude'],
  source: { ts: source },
  inputSchema: growthSchema,
  generateInput: (seed) => generateGrowthInput(seed),
  run(input: { rate: string }) {
    const rate = rateOf(input);
    const t = GridTracer.empty(GROWTH.length, SIZES.length, {
      rowLabels: GROWTH.map((f) => f.label),
      colLabels: SIZES.map(heading),
      fill: null,
    });
    const spoken = input.rate;

    t.setCell(0, 0, humanTime(GROWTH[0]?.steps(SIZES[0] ?? 10) ?? 0, rate));
    t.line(2)
      .say(
        `Big-O says how the work grows, not how long it takes. Put a machine behind it — ` +
          `${spoken} steps a second — and the growth becomes a wait you can picture.`,
      )
      .highlightCell([[0, 0]], 'active');

    // Column by column, so each pass is "the input got ten times bigger; what happened?".
    SIZES.forEach((n, col) => {
      GROWTH.forEach((f, row) => {
        const steps = f.steps(n);
        t.setCell(row, col, humanTime(steps, rate));
        t.line(6).say(
          `${f.name} at n = ${n.toLocaleString('en-GB')}: ` +
            `${Number.isFinite(steps) ? Math.round(steps).toLocaleString('en-GB') : 'more than a double can hold'} steps.`,
        );
        // The column is the pass, so its first row carries the label: a position along this run
        // is a size of input, which is the only coordinate the table has.
        if (row === 0) t.phase(`n = ${heading(n)}`);
        t.highlightCell([[row, col]], 'compare');
      });
      const fine = GROWTH.filter((f) => bearable(f.steps(n), rate));
      const gone = GROWTH.filter((f) => !bearable(f.steps(n), rate));
      t.line(7)
        .say(
          gone.length === 0
            ? `At n = ${n.toLocaleString('en-GB')} every one of them finishes inside a minute. ` +
                `Small inputs hide everything.`
            : `At n = ${n.toLocaleString('en-GB')}, ${fine.map((f) => f.name).join(', ')} still ` +
                `finish inside a minute; ${gone.map((f) => f.name).join(', ')} no longer do.`,
        )
        .highlightCell(
          GROWTH.flatMap((f, row) =>
            bearable(f.steps(n), rate) ? [] : [[row, col] as [number, number]],
          ),
          'error',
        );
    });

    t.highlightCell([], 'compare');
    t.highlightCell([], 'active');
    const survivors = GROWTH.filter((f) => bearable(f.steps(SIZES[SIZES.length - 1] ?? 1), rate));
    t.line(9)
      .say(
        `At a million items only ${survivors.map((f) => f.name).join(' and ')} are still ` +
          `usable. That is the whole reason for caring which order an algorithm is: not the ` +
          `constant factor, but which column of this table you can still afford to be in.`,
      )
      .note('done');
    t.auxiliary('at a million', 'map', {
      'still usable': survivors.map((f) => f.name).join(', '),
      'ruled out': GROWTH.filter((f) => !bearable(f.steps(1_000_000), rate))
        .map((f) => f.name)
        .join(', '),
    });
    return t.finish();
  },
});
