import { createArraySnapshot } from '@/engine/reducers/array';
import { createGridSnapshot } from '@/engine/reducers/grid';
import { defineAlgorithm } from '@/engine/registry';
import { CompositeTracer } from '@/engine/tracer';
import type { CellRef, EventMap, PanelEvent } from '@/engine/trace';
import { digitAt, digitsIn, widestAcrossPasses } from './distribution';
import { generateSortInput, sortInputSchema } from './input';
import type { SortInput } from './types';

const source = `function radixSortLSD(a: number[]): number[] {
  for (let place = 0; place < maxDigits(a); place++) {
    const buckets = Array.from({ length: 10 }, () => []);
    for (const v of a)
      buckets[digitAt(v, place)].push(v);     // in order, so equal digits keep their order
    a = buckets.flat();                       // read the buckets back out, 0 to 9
  }
  return a;
}
`;

const VALUES = 'Values';
const BUCKETS = 'Buckets';

export const radixSort = defineAlgorithm({
  id: 'radix-sort',
  name: 'Radix sort (least significant digit)',
  category: 'sorting',
  structure: 'composite',
  complexity: {
    time: { best: 'O(d(n + b))', average: 'O(d(n + b))', worst: 'O(d(n + b))' },
    space: 'O(n + b)',
  },
  tags: ['non-comparison', 'stable', 'digits', 'linear'],
  source: { ts: source },
  // Three digits, which is what its generator makes and what gives the sort more than one pass.
  inputSchema: sortInputSchema({ min: 4, max: 20, default: 12 }, [1, 999]),
  generateInput: (seed) => generateSortInput(seed, 12, [1, 999]),
  run(input: SortInput) {
    const values = [...input.values];
    const n = values.length;
    const passes = digitsIn(values);
    const widest = widestAcrossPasses(values);

    const t = CompositeTracer.of(
      [
        {
          name: VALUES,
          kind: 'array',
          title: 'Values',
          state: createArraySnapshot(values),
        },
        {
          name: BUCKETS,
          kind: 'grid',
          title: 'Buckets, by digit',
          state: createGridSnapshot(10, widest, {
            rowLabels: Array.from({ length: 10 }, (_, i) => String(i)),
            colLabels: Array.from({ length: widest }, (_, i) => String(i + 1)),
          }),
        },
      ],
      { weights: [3, 4] },
    );
    const a = (event: EventMap['array']): PanelEvent => ({ name: VALUES, kind: 'array', event });
    const g = (event: EventMap['grid']): PanelEvent => ({ name: BUCKETS, kind: 'grid', event });

    if (n === 0) {
      t.note('Nothing to sort.');
      t.auxiliary('work', 'map', { values: 0 });
      return t.finish();
    }

    t.line(2)
      .say(
        `Sort by the last digit, then the one before it, and so on. It only works because ` +
          `each pass is stable: sorting by tens never disturbs the order the units pass left ` +
          `behind, so after ${String(passes)} passes every digit is in order at once.`,
      )
      .note('start');

    let order = [...values];
    let filled: CellRef[] = [];
    let placements = 0;

    for (let place = 0; place < passes; place++) {
      // One pass per digit place, which is the whole structure of the sort: the note names the
      // place so a position on the scrubber says which digit is being sorted on.
      const name = place === 0 ? 'units' : place === 1 ? 'tens' : 'hundreds';
      t.line(3)
        .say(
          `Pass ${String(place + 1)} of ${String(passes)}: empty the buckets and sort by the ` +
            `${name} digit.`,
        )
        .phase(name);
      // emptying the buckets is one step, not one per cell: `panels` applies a whole list of
      // panel events together, and a dozen cells vanishing one at a time reads as a fault
      if (filled.length > 0) {
        t.line(3).panels(
          ...filled.map(([row, col]) => g({ type: 'setCell', row, col, value: null })),
        );
      }
      filled = [];

      const heights = Array.from({ length: 10 }, () => 0);
      for (let i = 0; i < order.length; i++) {
        const v = order[i] ?? 0;
        const d = digitAt(v, place);
        const col = heights[d] ?? 0;
        heights[d] = col + 1;
        filled.push([d, col]);
        placements++;
        t.line(5)
          .say(`${String(v)} has ${name} digit ${String(d)}, so it joins bucket ${String(d)}.`)
          .panels(
            a({ type: 'highlight', indices: [i], style: 'compare' }),
            g({ type: 'setCell', row: d, col, value: v }),
          );
      }

      order = Array.from({ length: 10 }, (_, d) =>
        order.filter((v) => digitAt(v, place) === d),
      ).flat();

      t.line(6)
        .say(
          'Now read the buckets out from 0 to 9, keeping each bucket in the order it was ' +
            'filled. That order is what the previous passes established, and keeping it is the ' +
            'whole reason this works.',
        )
        .panels(a({ type: 'highlight', indices: [], style: 'compare' }));
      for (let i = 0; i < order.length; i++) {
        t.line(6).panels(a({ type: 'set', index: i, value: order[i] ?? 0 }));
      }
      t.auxiliary('work', 'map', {
        pass: place + 1,
        of: passes,
        placements,
        buckets: 10,
      });
    }

    t.line(8)
      .say(
        `Sorted in ${String(passes)} passes and ${String(placements)} placements, with no two ` +
          `values ever compared. The cost follows the number of digits, not the number of ` +
          `values — and it needs only 10 buckets however large the numbers get, which is where ` +
          'it beats counting sort on a wide range.',
      )
      .panels(a({ type: 'markSorted', indices: Array.from({ length: n }, (_, i) => i) }));
    t.auxiliary('work', 'map', {
      passes,
      placements,
      buckets: 10,
      'largest value': Math.max(...values),
    });
    return t.finish();
  },
});
