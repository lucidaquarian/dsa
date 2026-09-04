import { createRng } from '@/engine/random';
import { createArraySnapshot } from '@/engine/reducers/array';
import { defineAlgorithm } from '@/engine/registry';
import { CompositeTracer } from '@/engine/tracer';
import type { EventMap, PanelEvent } from '@/engine/trace';
import type { InputSchema } from '@/engine/registry';
import type { SortInput } from './types';

const source = `// Each value is written key·10 + arrival, and only the key is sorted on.
// The units digit is a label, not part of the comparison — it says where
// the value started, so equal keys can be told apart afterwards.

const key = (v: number) => Math.floor(v / 10);

insertionSort(a, (x, y) => key(x) - key(y));  // stable: never swaps equals
selectionSort(a, (x, y) => key(x) - key(y));  // unstable: swaps across them
`;

const STABLE = 'Insertion sort (stable)';
const UNSTABLE = 'Selection sort (unstable)';

const key = (v: number): number => Math.floor(v / 10);
const arrival = (v: number): number => v % 10;

const schema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'values',
      label: 'Values (tens digit is the key, units digit is the arrival order)',
      size: { min: 4, max: 16, default: 9 },
      range: [10, 59],
    },
  ],
};

/** Selection sort's result, so a candidate input can be checked before it is offered. */
function selectionByKey(values: number[]): number[] {
  const out = [...values];
  for (let i = 0; i < out.length - 1; i++) {
    let best = i;
    for (let j = i + 1; j < out.length; j++) if (key(out[j] ?? 0) < key(out[best] ?? 0)) best = j;
    if (best !== i) {
      const t = out[i] ?? 0;
      out[i] = out[best] ?? 0;
      out[best] = t;
    }
  }
  return out;
}

function keepsArrivalOrder(out: number[]): boolean {
  return out.every(
    (v, i) => i === 0 || key(out[i - 1] ?? 0) !== key(v) || arrival(out[i - 1] ?? 0) < arrival(v),
  );
}

/**
 * Keys repeat so there is something for stability to preserve, and each value carries the
 * position it arrived in as its units digit — without that the two sorts would draw identical
 * pictures. The input is then checked against selection sort before being offered, because a
 * demo whose unstable row happens to behave demonstrates nothing at all. Most random keys do
 * break it; the ones that do not are replaced by the smallest arrangement that always does —
 * two equal keys ahead of a smaller one, so the first is thrown past the second.
 */
function generateStabilityInput(seed: number, size = 9): SortInput {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < 12; attempt++) {
    const keys = Array.from({ length: size }, () => rng.int(1, 3));
    const values = keys.map((k, i) => k * 10 + i);
    if (!keepsArrivalOrder(selectionByKey(values))) return { values };
  }
  const forced = Array.from({ length: size }, (_, i) => (i < 2 ? 3 : rng.int(1, 2)));
  forced[size - 1] = 1;
  return { values: forced.map((k, i) => k * 10 + i) };
}

export const stabilityDemo = defineAlgorithm({
  id: 'stability-demo',
  name: 'Stable and unstable, side by side',
  category: 'sorting',
  structure: 'composite',
  complexity: {
    time: { best: 'O(n)', average: 'O(n²)', worst: 'O(n²)' },
    space: 'O(1)',
  },
  tags: ['stability', 'comparison', 'side-by-side'],
  source: { ts: source },
  inputSchema: schema,
  generateInput: (seed) => generateStabilityInput(seed),
  run(input: SortInput) {
    const values = [...input.values];
    const n = values.length;

    const t = CompositeTracer.of(
      [
        { name: STABLE, kind: 'array', title: STABLE, state: createArraySnapshot(values) },
        { name: UNSTABLE, kind: 'array', title: UNSTABLE, state: createArraySnapshot(values) },
      ],
      { direction: 'column' },
    );
    const s = (event: EventMap['array']): PanelEvent => ({ name: STABLE, kind: 'array', event });
    const u = (event: EventMap['array']): PanelEvent => ({ name: UNSTABLE, kind: 'array', event });

    if (n < 2) {
      t.note('Too few values to reorder.');
      t.auxiliary('order', 'map', { 'equal keys kept in order': 'n/a' });
      return t.finish();
    }

    t.line(5)
      .say(
        'Both rows hold the same values and both sort on the tens digit only. The units digit ' +
          'is not compared — it just records where each value started. A sort is stable when ' +
          'values with the same key come out in the order they went in, and the only way to ' +
          'see that is to label them.',
      )
      .note('start');

    // stable: insertion sort, which only ever swaps a strictly greater key past a smaller one
    const stable = [...values];
    for (let i = 1; i < n; i++) {
      const v = stable[i] ?? 0;
      let j = i;
      while (j > 0 && key(stable[j - 1] ?? 0) > key(v)) {
        t.line(7)
          .say(
            `Key ${String(key(stable[j - 1] ?? 0))} is above key ${String(key(v))}, so ` +
              `${String(stable[j - 1] ?? 0)} moves right.`,
          )
          .panels(s({ type: 'swap', indices: [j - 1, j] }));
        const prev = stable[j - 1] ?? 0;
        stable[j] = prev;
        stable[j - 1] = v;
        j--;
      }
    }
    t.line(7)
      .say(
        'Insertion sort stops the moment the key behind is not greater, so it never moves a ' +
          'value past an equal one. Equal keys keep their arrival order for free.',
      )
      .panels(s({ type: 'markSorted', indices: Array.from({ length: n }, (_, i) => i) }));

    // unstable: selection sort, which swaps the smallest remaining key into place from a distance
    const unstable = [...values];
    let jumps = 0;
    for (let i = 0; i < n - 1; i++) {
      let best = i;
      for (let j = i + 1; j < n; j++)
        if (key(unstable[j] ?? 0) < key(unstable[best] ?? 0)) best = j;
      if (best !== i) {
        // the value being swapped out lands beyond any equal key still between i and best
        const moved = unstable[i] ?? 0;
        const passedEqual = unstable.slice(i + 1, best).some((v) => key(v) === key(moved));
        if (passedEqual) jumps++;
        t.line(8)
          .say(
            `The smallest key left is ${String(key(unstable[best] ?? 0))} at index ` +
              `${String(best)}. Swapping it into ${String(i)} throws ${String(moved)} across ` +
              (passedEqual ? 'a value with the same key — that is the order lost.' : 'the gap.'),
          )
          .panels(u({ type: 'swap', indices: [i, best] }));
        const bi = unstable[best] ?? 0;
        unstable[best] = moved;
        unstable[i] = bi;
      }
    }

    const kept = (out: number[]): boolean =>
      out.every(
        (v, i) =>
          i === 0 || key(out[i - 1] ?? 0) !== key(v) || arrival(out[i - 1] ?? 0) < arrival(v),
      );

    const stableKept = kept(stable);
    const unstableKept = kept(unstable);
    const broken = unstable
      .map((_, i) => i)
      .filter(
        (i) =>
          i > 0 &&
          key(unstable[i - 1] ?? 0) === key(unstable[i] ?? 0) &&
          arrival(unstable[i - 1] ?? 0) > arrival(unstable[i] ?? 0),
      );

    t.line(8)
      .say(
        `Both rows are sorted by key, and both are correct — a sort is not required to be ` +
          `stable. But selection sort swaps across the array, so a value can be thrown past an ` +
          `equal key. ` +
          (unstableKept
            ? 'On this particular input nothing was disturbed; try another and it will be.'
            : `Here the arrival order broke at ${broken.length === 1 ? 'index' : 'indices'} ` +
              `${broken.join(', ')} — the units digits run backwards.`),
      )
      .panels(
        u({ type: 'markSorted', indices: Array.from({ length: n }, (_, i) => i) }),
        u({ type: 'highlight', indices: broken, style: 'error' }),
      );
    t.line(8).auxiliary('order', 'map', {
      'stable row kept arrival order': stableKept,
      'unstable row kept it': unstableKept,
      'equal keys thrown past': jumps,
    });
    return t.finish();
  },
});
