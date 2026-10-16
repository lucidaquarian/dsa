import { plural } from '@/engine/describe';
import { createArraySnapshot } from '@/engine/reducers/array';
import { createGridSnapshot } from '@/engine/reducers/grid';
import { defineAlgorithm } from '@/engine/registry';
import { CompositeTracer } from '@/engine/tracer';
import type { CellRef, EventMap, PanelEvent } from '@/engine/trace';
import { bucketsOf } from './distribution';
import { generateSortInput, sortInputSchema } from './input';
import type { SortInput } from './types';

const source = `function bucketSort(a: number[], k: number): number[] {
  const buckets = Array.from({ length: k }, () => []);
  const lo = Math.min(...a), hi = Math.max(...a);
  for (const v of a) {
    const at = Math.floor(((v - lo) / (hi - lo + 1)) * k);
    buckets[at].push(v);                      // spread by value, not by comparison
  }
  for (const b of buckets) insertionSort(b);  // each bucket is small, so this is cheap
  return buckets.flat();
}
`;

const VALUES = 'Values';
const BUCKETS = 'Buckets';
const COUNT = 5;

export const bucketSort = defineAlgorithm({
  id: 'bucket-sort',
  name: 'Bucket sort',
  category: 'sorting',
  structure: 'composite',
  complexity: {
    time: { best: 'O(n + k)', average: 'O(n + n²/k + k)', worst: 'O(n²)' },
    space: 'O(n + k)',
  },
  tags: ['non-comparison', 'distribution', 'requires-uniform', 'stable'],
  source: { ts: source },
  inputSchema: sortInputSchema({ min: 4, max: 24, default: 14 }),
  generateInput: (seed) => generateSortInput(seed, 14, [1, 99]),
  run(input: SortInput) {
    const values = [...input.values];
    const n = values.length;

    if (n === 0) {
      const empty = CompositeTracer.of([
        { name: VALUES, kind: 'array', title: 'Values', state: createArraySnapshot([]) },
        {
          name: BUCKETS,
          kind: 'grid',
          title: 'Buckets',
          state: createGridSnapshot(COUNT, 1, {}),
        },
      ]);
      empty.note('Nothing to sort.');
      empty.auxiliary('work', 'map', { values: 0 });
      return empty.finish();
    }

    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const span = hi - lo + 1;
    const slotOf = (v: number): number =>
      Math.min(COUNT - 1, Math.floor(((v - lo) / span) * COUNT));
    const { buckets, widest } = bucketsOf(values, slotOf, COUNT);
    const rangeOf = (slot: number): string => {
      const from = lo + Math.ceil((slot * span) / COUNT);
      const to = lo + Math.ceil(((slot + 1) * span) / COUNT) - 1;
      /**
       * A band narrower than one whole value holds nothing, and then `to` lands below `from`: on
       * a typed `5 5 5 5` four of the five rows read "6–5", a range no value could be in. Only an
       * empty band comes out backwards, and every band that can hold a value is labelled with an
       * interval containing it, so backwards is exactly how an empty band is recognised — and
       * 'empty' can never reach the 'falls in' or 'sorted:' lines, which only name an occupied one.
       */
      return to < from ? 'empty' : `${String(from)}–${String(to)}`;
    };

    const t = CompositeTracer.of(
      [
        { name: VALUES, kind: 'array', title: 'Values', state: createArraySnapshot(values) },
        {
          name: BUCKETS,
          kind: 'grid',
          title: 'Buckets, by range',
          state: createGridSnapshot(COUNT, widest, {
            rowLabels: Array.from({ length: COUNT }, (_, i) => rangeOf(i)),
            colLabels: Array.from({ length: widest }, (_, i) => String(i + 1)),
          }),
        },
      ],
      { weights: [3, 4] },
    );
    const a = (event: EventMap['array']): PanelEvent => ({ name: VALUES, kind: 'array', event });
    const g = (event: EventMap['grid']): PanelEvent => ({ name: BUCKETS, kind: 'grid', event });

    t.line(2)
      .say(
        `Split the range ${String(lo)} to ${String(hi)} into ${String(COUNT)} equal bands and ` +
          'drop each value into the band it belongs to. No comparisons are involved: the ' +
          'value itself says which bucket it goes in.' +
          (span < COUNT
            ? ` That range covers only ${plural(span, 'whole value')}, so every band is ` +
              `narrower than one of them: ${plural(span, 'band')} can hold a value and the ` +
              `other ${plural(COUNT - span, 'band')} nothing at all.`
            : ''),
      )
      .note('start');

    const heights = Array.from({ length: COUNT }, () => 0);
    const placed: CellRef[] = [];
    for (let i = 0; i < n; i++) {
      const v = values[i] ?? 0;
      const slot = slotOf(v);
      const col = heights[slot] ?? 0;
      heights[slot] = col + 1;
      placed.push([slot, col]);
      t.line(5)
        .say(`${String(v)} falls in ${rangeOf(slot)}, so it joins bucket ${String(slot + 1)}.`)
        .panels(
          a({ type: 'highlight', indices: [i], style: 'compare' }),
          g({ type: 'setCell', row: slot, col, value: v }),
        );
    }

    // Scatter, then sort each bucket, then read them out. The scatter is the stretch the axis's
    // own left end already is, so only the two turns after it are ticks.
    t.line(8)
      .say(
        'Every value is in a band. Now sort each bucket on its own — with the values spread ' +
          'evenly each bucket holds only a handful, so even a quadratic sort inside a bucket ' +
          'costs almost nothing.',
      )
      .phase('sort buckets');
    t.line(8).panels(a({ type: 'highlight', indices: [], style: 'compare' }));

    let comparisons = 0;
    for (let slot = 0; slot < COUNT; slot++) {
      const bucket = [...(buckets[slot] ?? [])];
      if (bucket.length < 2) continue;
      for (let i = 1; i < bucket.length; i++) {
        const v = bucket[i] ?? 0;
        let j = i - 1;
        while (j >= 0 && (bucket[j] ?? 0) > v) {
          comparisons++;
          bucket[j + 1] = bucket[j] ?? 0;
          j--;
        }
        if (j >= 0) comparisons++;
        bucket[j + 1] = v;
      }
      buckets[slot] = bucket;
      t.line(8)
        .say(
          `Bucket ${String(slot + 1)} (${rangeOf(slot)}) sorted: ` +
            `${bucket.map(String).join(', ')}.`,
        )
        .panels(
          ...bucket.map((v, col) => g({ type: 'setCell', row: slot, col, value: v })),
          g({
            type: 'highlightCell',
            cells: bucket.map((_, col): CellRef => [slot, col]),
            style: 'sorted',
          }),
        );
    }

    t.line(9)
      .say(
        'Finally, read the buckets out in order. Because the bands are already in order, ' +
          'joining them end to end is all the merging this needs.',
      )
      .phase('read out');
    t.line(9).panels(g({ type: 'highlightCell', cells: [], style: 'sorted' }));

    const out = buckets.flat();
    for (let i = 0; i < n; i++) {
      t.line(9).panels(a({ type: 'set', index: i, value: out[i] ?? 0 }));
    }

    t.line(9)
      .say(
        `Sorted with ${String(comparisons)} comparisons inside the buckets and none between ` +
          'them. That is the bargain: it is linear when the values spread evenly across the ' +
          'bands, and degrades to whatever the inner sort costs when they all land in one.',
      )
      .panels(a({ type: 'markSorted', indices: Array.from({ length: n }, (_, i) => i) }));
    t.auxiliary('work', 'map', {
      buckets: COUNT,
      'largest bucket': widest,
      'comparisons inside': comparisons,
      'of values': n,
    });
    return t.finish();
  },
});
