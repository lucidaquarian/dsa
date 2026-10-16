import { createArraySnapshot } from '@/engine/reducers/array';
import { gridFromCells } from '@/engine/reducers/grid';
import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { CompositeTracer } from '@/engine/tracer';
import { createRng } from '@/engine/random';
import type { CellValue, EventMap, PanelEvent } from '@/engine/trace';

const source = `function kWayMerge(lists: number[][]): number[] {
  const heap = new MinHeap();                 // one entry per list, its current front
  lists.forEach((list, i) => { if (list.length) heap.push({ value: list[0], list: i, at: 0 }); });
  const out: number[] = [];
  while (heap.size > 0) {
    const { value, list, at } = heap.extractMin();
    out.push(value);                          // smallest front anywhere
    if (at + 1 < lists[list].length)
      heap.push({ value: lists[list][at + 1], list, at: at + 1 });
  }
  return out;
}
`;

/** A heap entry carries where it came from; the array panel can only show the value. */
interface HeapEntry {
  value: number;
  list: number;
  at: number;
}

export interface MergeInput {
  lists: number[][];
}

const LISTS = 'lists';
const HEAP = 'heap';
const K = 4;
const PER_LIST = 5;

export const kWayMerge = defineAlgorithm({
  id: 'k-way-merge',
  name: 'K-way merge with a heap',
  category: 'heap',
  structure: 'composite',
  complexity: {
    time: { best: 'O(n log k)', average: 'O(n log k)', worst: 'O(n log k)' },
    space: 'O(k)',
  },
  tags: ['heap', 'merging', 'streaming'],
  source: { ts: source },
  inputSchema: { fields: [] },
  generateInput: (seed) => {
    const rng = createRng(seed);
    return {
      lists: Array.from({ length: K }, () => {
        const out: number[] = [];
        let v = rng.int(1, 12);
        for (let i = 0; i < PER_LIST; i++) {
          out.push(v);
          v += rng.int(2, 14);
        }
        return out;
      }),
    };
  },
  run(input: MergeInput) {
    const lists = input.lists;
    const k = lists.length;
    const width = Math.max(...lists.map((l) => l.length), 1);
    const cells: CellValue[][] = lists.map((list) =>
      Array.from({ length: width }, (_, i) => list[i] ?? null),
    );

    const t = CompositeTracer.of(
      [
        {
          name: LISTS,
          kind: 'grid',
          title: 'The sorted lists',
          state: gridFromCells(cells, {
            rowLabels: lists.map((_, i) => `list ${String(i)}`),
          }),
        },
        {
          name: HEAP,
          kind: 'array',
          title: 'Heap: one front per list',
          state: createArraySnapshot([]),
        },
      ],
      { weights: [3, 2] },
    );
    const g = (event: EventMap['grid']): PanelEvent => ({ name: LISTS, kind: 'grid', event });
    const a = (event: EventMap['array']): PanelEvent => ({ name: HEAP, kind: 'array', event });

    const heap: HeapEntry[] = [];
    const out: number[] = [];
    let comparisons = 0;

    /**
     * The panel is brought into line with the heap by the smallest set of edits, not rebuilt.
     * `clear` on an array panel drops highlights and pointers but keeps the elements, so
     * clear-and-re-append grows the panel without bound — which is what the first version did.
     */
    let shown: number[] = [];
    const heapEvents = (): PanelEvent[] => {
      const next = heap.map((e) => e.value);
      const events: PanelEvent[] = [];
      for (let i = shown.length; i > next.length; i--) events.push(a({ type: 'removeLast' }));
      for (let i = 0; i < Math.min(shown.length, next.length); i++) {
        if (shown[i] !== next[i]) events.push(a({ type: 'set', index: i, value: next[i] ?? 0 }));
      }
      for (let i = shown.length; i < next.length; i++) {
        events.push(a({ type: 'append', value: next[i] ?? 0 }));
      }
      shown = next;
      return events;
    };
    const siftUp = (start: number): void => {
      let i = start;
      while (i > 0) {
        const parent = Math.floor((i - 1) / 2);
        comparisons++;
        if ((heap[parent]?.value ?? 0) <= (heap[i]?.value ?? 0)) break;
        const tmp = heap[i];
        const p = heap[parent];
        if (tmp && p) {
          heap[i] = p;
          heap[parent] = tmp;
        }
        i = parent;
      }
    };

    const siftDown = (): void => {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let best = i;
        if (l < heap.length) {
          comparisons++;
          if ((heap[l]?.value ?? 0) < (heap[best]?.value ?? 0)) best = l;
        }
        if (r < heap.length) {
          comparisons++;
          if ((heap[r]?.value ?? 0) < (heap[best]?.value ?? 0)) best = r;
        }
        if (best === i) return;
        const tmp = heap[i];
        const b = heap[best];
        if (tmp && b) {
          heap[i] = b;
          heap[best] = tmp;
        }
        i = best;
      }
    };

    t.line(2).say(
      `${plural(k, 'list')}, each already sorted, to be merged into one. Concatenating and ` +
        'sorting throws away the order that is already there. Merging them all at once by ' +
        `scanning every front costs ${String(k)} comparisons per value; a heap of the fronts ` +
        'makes it log k instead, and the heap never holds more than one entry per list.',
    );
    t.auxiliary('merged', 'array', []);

    lists.forEach((list, i) => {
      const first = list[0];
      if (first === undefined) return;
      heap.push({ value: first, list: i, at: 0 });
      siftUp(heap.length - 1);
      t.line(3)
        .say(`The front of list ${String(i)} is ${String(first)}; it joins the heap.`)
        .panels(...heapEvents(), g({ type: 'highlightCell', cells: [[i, 0]], style: 'compare' }));
    });

    /**
     * The phase is the size of the heap, which is the number of lists still holding a value: it
     * starts at one entry per list and steps down only when a list runs out, never otherwise.
     * That is the one thing about this merge that changes over the run, so it is what the axis
     * has to label — the steps in between are all the same step.
     */
    if (heap.length > 0) {
      t.line(3)
        .say(
          // "At most one per list", not one per list: a list that arrived empty never handed
          // anything over, so the count is a ceiling rather than a headcount.
          `The fronts are all in, so the heap holds ${plural(heap.length, 'entry', 'entries')} — ` +
            'at most one per list, which is the most it will ever hold.',
        )
        .phase(`heap of ${String(heap.length)}`);
    }

    while (heap.length > 0) {
      const top = heap[0];
      if (!top) break;
      out.push(top.value);
      t.line(6)
        .say(
          `The heap's root is ${String(top.value)}, from list ${String(top.list)}. Nothing ` +
            'anywhere is smaller — every list is sorted, so no list can hide something smaller ' +
            'behind its own front.',
        )
        .panels(
          g({ type: 'highlightCell', cells: [[top.list, top.at]], style: 'found' }),
          ...heapEvents(),
        );
      t.auxiliary('merged', 'array', out.slice());

      const last = heap.pop();
      if (heap.length > 0 && last) {
        heap[0] = last;
        siftDown();
      }

      const nextAt = top.at + 1;
      const nextValue = lists[top.list]?.[nextAt];
      if (nextValue !== undefined) {
        heap.push({ value: nextValue, list: top.list, at: nextAt });
        siftUp(heap.length - 1);
        t.line(9)
          .say(
            `List ${String(top.list)} advances to ${String(nextValue)}, which takes its place in ` +
              'the heap. Only that one list advanced; the others were not touched.',
          )
          .panels(
            ...heapEvents(),
            g({ type: 'highlightCell', cells: [[top.list, nextAt]], style: 'compare' }),
          );
      } else {
        t.line(8)
          .say(
            `List ${String(top.list)} is exhausted, so the heap shrinks to ${plural(heap.length, 'entry', 'entries')}.`,
          )
          .panels(...heapEvents());
        // The note goes on the step after the panels, not with the sentence: a note changes no
        // picture, so a tick hung on the sentence step would name a size the heap panel does not
        // show until the redraw lands. The step it sits on has no sentence of its own and the
        // band walks back for the one above it, which is the sentence that announced the shrink.
        t.line(8).phase(heap.length === 0 ? 'heap empty' : `heap of ${String(heap.length)}`);
      }
    }

    t.line(11)
      .say(
        `Merged: ${out.join(', ')}. Every value was moved once and cost one heap operation of ` +
          `log ${String(k)}, ${plural(comparisons, 'comparison')} in all. Scanning all ` +
          `${String(k)} fronts each time would have cost about ${String(k * out.length)}.`,
      )
      .panels(
        /**
         * Every cell was consumed, so all of them are marked rather than whichever was taken
         * last — a single mark singles out a value the summary is not talking about. It also
         * leaves the closing picture different from the opening one, which it otherwise is not:
         * the grid is never emptied, and the merged output lives beside the canvas rather than
         * on it.
         */
        g({ type: 'highlightCell', cells: [], style: 'compare' }),
        g({ type: 'highlightCell', cells: [], style: 'found' }),
        g({
          type: 'highlightCell',
          cells: lists.flatMap((list, row) => list.map((_, col): [number, number] => [row, col])),
          style: 'muted',
        }),
      );
    t.auxiliary('merged', 'array', out.slice());
    t.auxiliary('work', 'map', {
      lists: k,
      values: out.length,
      comparisons,
      'a flat scan would cost': k * out.length,
    });
    return t.finish();
  },
});
