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

/**
 * The equal-key pairs a sort left in the other order from the one they went in, as the indices
 * of the second of each pair.
 *
 * Stability is a statement about the input's order. The generator always labels a value with
 * its own position, so there the units digit and the input order are the same thing — but a
 * hand-typed row need not be: `[11, 10, 20, 30]` says 10 arrived first and presents 11 first,
 * and the page, reading the labels alone, called that the sort's doing and named an index
 * nothing had moved to. Two identical values were worse: same key, same label, so neither
 * `arrival(prev) < arrival(v)` nor `arrival(prev) > arrival(v)` held of them, and the page
 * chose its sentence with the first predicate and filled the indices in from the second. On
 * `[10, 10, 20, 30]` it announced that the order "broke at indices" and then had nothing to
 * name. One function for both halves, measured against the input, cannot disagree with itself.
 */
function reorderedPairs(before: readonly number[], after: readonly number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < after.length; i++) {
    const prev = after[i - 1] ?? 0;
    const here = after[i] ?? 0;
    if (key(prev) !== key(here)) continue;
    // `indexOf` for both, so two copies of one value compare equal and count as in order:
    // nothing can tell them apart in the output either.
    if (before.indexOf(prev) > before.indexOf(here)) out.push(i);
  }
  return out;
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
    if (reorderedPairs(values, selectionByKey(values)).length > 0) return { values };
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
  /**
   * The page runs both sorts on every input, so its cost in each case is the worse of the two.
   * Insertion sort's O(n) best never shows through: the selection pass beside it scans n(n-1)/2
   * pairs whatever the data, and the single block a page carries has to name the one that shows.
   */
  complexity: {
    time: { best: 'O(n²)', average: 'O(n²)', worst: 'O(n²)' },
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

    // The two rows sort one after the other, and they are the run's two phases. Each is
    // introduced before it moves, so the scrubber can say which of the two sorts is running:
    // the panels are alike and a step number cannot tell them apart.
    t.line(7)
      .say(
        'The top row first. Insertion sort carries each value back over the keys above it and ' +
          'stops the moment the key behind is not greater.',
      )
      .phase('stable');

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

    t.line(8)
      .say(
        'Now the bottom row. Selection sort finds the smallest key left and swaps it into ' +
          'place from wherever it is — across the array, not one neighbour at a time.',
      )
      .phase('unstable');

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

    // One rule for the sentence and the indices in it: the list is empty exactly when the
    // sentence says nothing was disturbed.
    const broken = reorderedPairs(values, unstable);
    const stableKept = reorderedPairs(values, stable).length === 0;
    const unstableKept = broken.length === 0;

    t.line(8)
      .say(
        `Both rows are sorted by key, and both are correct — a sort is not required to be ` +
          `stable. But selection sort swaps across the array, so a value can be thrown past an ` +
          `equal key. ` +
          (unstableKept
            ? 'On this particular input nothing was disturbed; try another and it will be.'
            : `Here the arrival order broke at ${broken.length === 1 ? 'index' : 'indices'} ` +
              `${broken.join(', ')} — ${
                // True on every generated input, where a value's label is its own position. A
                // typed row need not be in label order, and then the pair is out of the order it
                // went in without the digits reading backwards, so the clause says which it is.
                broken.every((i) => arrival(unstable[i - 1] ?? 0) > arrival(unstable[i] ?? 0))
                  ? 'the units digits run backwards'
                  : 'those values came out in the other order from the one they went in'
              }.`),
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
