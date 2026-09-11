import { createArraySnapshot } from '@/engine/reducers/array';
import { createGridSnapshot } from '@/engine/reducers/grid';
import { defineAlgorithm } from '@/engine/registry';
import { CompositeTracer } from '@/engine/tracer';
import type { CellRef, EventMap, PanelEvent } from '@/engine/trace';
import { digitAt, digitsIn } from './distribution';
import { generateSortInput, sortInputSchema } from './input';
import type { SortInput } from './types';

const source = `function radixSortMSD(a: number[], place: number): number[] {
  if (a.length <= 1 || place < 0) return a;   // one value, or no digits left
  const buckets = Array.from({ length: 10 }, () => []);
  for (const v of a)
    buckets[digitAt(v, place)].push(v);       // split on the most significant digit first
  return buckets
    .map((b) => radixSortMSD(b, place - 1))   // then sort each bucket on the next digit down
    .flat();
}
`;

const VALUES = 'Values';
const BUCKETS = 'Buckets';

export const radixMsd = defineAlgorithm({
  id: 'radix-msd',
  name: 'Radix sort (most significant digit)',
  category: 'sorting',
  structure: 'composite',
  complexity: {
    time: { best: 'O(n + b)', average: 'O(d(n + b))', worst: 'O(d(n + b))' },
    space: 'O(n + b·d)',
  },
  tags: ['non-comparison', 'digits', 'recursive', 'prefix'],
  source: { ts: source },
  // Three digits, as the generator makes: a most-significant-digit pass needs digits to pass.
  inputSchema: sortInputSchema({ min: 4, max: 16, default: 10 }, [1, 999]),
  generateInput: (seed) => generateSortInput(seed, 10, [1, 999]),
  run(input: SortInput) {
    const values = [...input.values];
    const n = values.length;
    const top = digitsIn(values) - 1;

    const t = CompositeTracer.of(
      [
        { name: VALUES, kind: 'array', title: 'Values', state: createArraySnapshot(values) },
        {
          name: BUCKETS,
          kind: 'grid',
          title: 'Buckets, by digit',
          state: createGridSnapshot(10, Math.max(1, n), {
            rowLabels: Array.from({ length: 10 }, (_, i) => String(i)),
            colLabels: Array.from({ length: Math.max(1, n) }, (_, i) => String(i + 1)),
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
        `LSD radix starts at the last digit and needs every pass before anything is in order. ` +
          `MSD starts at the first, so after one split the array is already in rough order — ` +
          'and each bucket can then be finished on its own, without the others.',
      )
      .note('start');

    let placements = 0;
    let deepest = 0;
    let filled: CellRef[] = [];
    const order: number[] = [];

    /** Sort one stretch of the array in place, splitting on `place`, then recursing. */
    const split = (group: number[], place: number, at: number, depth: number): void => {
      deepest = Math.max(deepest, depth);
      if (group.length <= 1 || place < 0) {
        for (const v of group) order.push(v);
        if (group.length > 0) {
          t.line(2)
            .say(
              group.length === 1
                ? `${String(group[0])} is alone in its bucket, so it is already in place.`
                : `${group.map(String).join(', ')} share every digit, so their order is settled.`,
            )
            .panels(
              a({
                type: 'highlight',
                indices: group.map((_, i) => at + i),
                style: 'sorted',
              }),
            );
        }
        return;
      }

      const name = place === 0 ? 'units' : place === 1 ? 'tens' : 'hundreds';
      // emptying the buckets rides along with the narration as one step, rather than a dozen
      // silent frames of cells disappearing one at a time
      t.line(4)
        .say(
          `Split ${group.map(String).join(', ')} on the ${name} digit` +
            (depth === 0 ? '.' : ` — these all share the digits above it.`),
        )
        .panels(
          a({ type: 'range', name: 'group', from: at, to: at + group.length - 1 }),
          ...filled.map(([row, col]) => g({ type: 'setCell', row, col, value: null })),
        );
      filled = [];

      const heights = Array.from({ length: 10 }, () => 0);
      const buckets: number[][] = Array.from({ length: 10 }, () => []);
      for (const v of group) {
        const d = digitAt(v, place);
        const col = heights[d] ?? 0;
        heights[d] = col + 1;
        buckets[d]?.push(v);
        filled.push([d, col]);
        placements++;
        t.line(5)
          .say(`${String(v)} has ${name} digit ${String(d)}.`)
          .panels(g({ type: 'setCell', row: d, col, value: v }));
      }

      let cursor = at;
      for (const bucket of buckets) {
        split(bucket, place - 1, cursor, depth + 1);
        cursor += bucket.length;
      }
    };

    split(values, top, 0, 0);
    for (let i = 0; i < n; i++)
      t.line(6).panels(a({ type: 'set', index: i, value: order[i] ?? 0 }));

    t.line(8)
      .say(
        `Sorted in ${String(placements)} placements, ${String(deepest)} levels deep. Unlike the ` +
          'least-significant version, this one can stop early: two values that differ on the ' +
          'first digit are never looked at again, which is why MSD is what you use on strings ' +
          'of very different lengths.',
      )
      .panels(
        a({ type: 'highlight', indices: [], style: 'sorted' }),
        a({ type: 'markSorted', indices: Array.from({ length: n }, (_, i) => i) }),
      );
    t.auxiliary('work', 'map', {
      placements,
      'levels deep': deepest,
      'digits in the largest': top + 1,
      'of values': n,
    });
    return t.finish();
  },
});
