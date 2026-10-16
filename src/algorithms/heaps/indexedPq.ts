import { createArraySnapshot } from '@/engine/reducers/array';
import { gridFromCells } from '@/engine/reducers/grid';
import { plural } from '@/engine/describe';
import { createRng } from '@/engine/random';
import { defineAlgorithm } from '@/engine/registry';
import { CompositeTracer } from '@/engine/tracer';
import type { CellValue, EventMap, PanelEvent } from '@/engine/trace';

const source = `class IndexedPQ {
  keys: number[] = [];                        // the heap, by priority
  ids: number[] = [];                         // which item each heap slot holds
  where: number[] = [];                       // where[id] = its slot, or -1

  insert(id: number, key: number): void {
    this.keys.push(key);                      // the new item starts in the last slot
    this.ids.push(id);
    this.where[id] = this.ids.length - 1;     // the index learns that slot
    this.siftUp(this.ids.length - 1);         // then it rises to where it belongs
  }

  decreaseKey(id: number, key: number): void {
    const i = this.where[id];                 // found at once, with no scan
    this.keys[i] = key;
    this.siftUp(i);                           // a lower key can only rise
  }

  private swap(i: number, j: number): void {
    // the index has to move with the values, or it starts lying
    this.where[this.ids[i]] = j;
    this.where[this.ids[j]] = i;
  }
}
`;

export interface PqInput {
  keys: number[];
  lowerId: number;
  lowerTo: number;
}

const HEAP = 'heap';
const INDEX = 'index';

export const indexedPq = defineAlgorithm({
  id: 'indexed-pq',
  name: 'Indexed priority queue (decrease-key)',
  category: 'heap',
  structure: 'composite',
  complexity: {
    time: { best: 'O(1)', average: 'O(log n)', worst: 'O(log n)' },
    space: 'O(n)',
  },
  tags: ['heap', 'decrease-key', 'shortest-paths'],
  source: { ts: source },
  inputSchema: {
    fields: [
      {
        kind: 'intArray',
        key: 'keys',
        label: 'Priorities, one per item',
        size: { min: 4, max: 10, default: 7 },
        range: [5, 99],
      },
      { kind: 'int', key: 'lowerId', label: 'Item to improve', range: [0, 9], default: 5 },
      { kind: 'int', key: 'lowerTo', label: 'Its new priority', range: [1, 98], default: 3 },
    ],
  },
  generateInput: (seed) => {
    const rng = createRng(seed);
    const keys = Array.from({ length: 7 }, () => rng.int(20, 99));
    /**
     * The item improved is one sitting deep in the heap, and its new key beats everything.
     * Improving something already near the root, or to a value that does not move it, would
     * show a decrease-key that never demonstrates the sift.
     */
    return { keys, lowerId: keys.length - 1, lowerTo: rng.int(1, 9) };
  },
  run(input: PqInput) {
    const keys = input.keys.slice();
    const n = keys.length;

    /** heap[slot] = id; where[id] = slot. The two are inverses and must stay so. */
    const heap: number[] = [];
    const where: number[] = Array.from({ length: n }, () => -1);

    const slotOf = (id: number): CellValue => {
      const at = where[id];
      return at === undefined || at === -1 ? null : at;
    };
    const indexCells = (): CellValue[][] => [
      Array.from({ length: n }, (_, id): CellValue => id),
      Array.from({ length: n }, (_, id) => slotOf(id)),
    ];

    const t = CompositeTracer.of(
      [
        {
          name: HEAP,
          kind: 'array',
          title: 'The heap, by priority',
          state: createArraySnapshot([]),
        },
        {
          name: INDEX,
          kind: 'grid',
          title: 'where[id] — the slot each item is in',
          state: gridFromCells(indexCells(), { rowLabels: ['item', 'slot'] }),
        },
      ],
      { weights: [3, 3] },
    );
    const a = (event: EventMap['array']): PanelEvent => ({ name: HEAP, kind: 'array', event });
    const g = (event: EventMap['grid']): PanelEvent => ({ name: INDEX, kind: 'grid', event });

    let shown: number[] = [];
    const syncHeap = (): PanelEvent[] => {
      const next = heap.map((id) => keys[id] ?? 0);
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
    const syncIndex = (): PanelEvent[] =>
      Array.from({ length: n }, (_, id) =>
        g({
          type: 'setCell',
          row: 1,
          col: id,
          value: slotOf(id),
        }),
      );
    const redraw = (): PanelEvent[] => [...syncHeap(), ...syncIndex()];

    const swap = (i: number, j: number): void => {
      const x = heap[i];
      const y = heap[j];
      if (x === undefined || y === undefined) return;
      heap[i] = y;
      heap[j] = x;
      where[y] = i;
      where[x] = j;
    };

    const siftUp = (start: number): number => {
      let i = start;
      let moves = 0;
      while (i > 0) {
        const parent = Math.floor((i - 1) / 2);
        if ((keys[heap[parent] ?? 0] ?? 0) <= (keys[heap[i] ?? 0] ?? 0)) break;
        swap(i, parent);
        moves++;
        i = parent;
      }
      return moves;
    };

    // Both of these are emitted rather than merely armed: each was overwritten by the next
    // thing to arm a step, so the two sentences that say what an indexed priority queue is for
    // were never read.
    t.line(3)
      .say(
        'A plain heap can find its smallest key but cannot find a particular item, so lowering ' +
          'one item’s priority means scanning the whole heap for it — O(n), which is exactly ' +
          'the cost the heap was chosen to avoid. Dijkstra and Prim do this on nearly every ' +
          'edge.',
      )
      .note('the problem');

    t.line(4)
      .say(
        'The fix is a second array running the other way: where[id] says which slot holds that ' +
          'item. It is the inverse of the heap array, and every swap has to update both or it ' +
          'starts lying — a stale index sends a later lookup to the wrong slot, and nothing ' +
          'about the heap itself looks wrong.',
      )
      /**
       * Shortened from 'the index that fixes it', which is the one thing a note's text is read
       * for: the scrubber prints it, and twenty-three characters do not fit under a slider. The
       * page's two phases are this explanation and the decrease-key it exists to show, with the
       * run of inserts between them — so the axis gives a reader a way to reach the operation
       * rather than scrubbing through seven insertions to find it.
       */
      .phase('the index');

    for (let id = 0; id < n; id++) {
      heap.push(id);
      where[id] = heap.length - 1;
      siftUp(heap.length - 1);
      t.line(6)
        .say(`Item ${String(id)} joins with priority ${String(keys[id] ?? 0)}.`)
        .panels(...redraw());
    }

    const id = Math.min(Math.max(input.lowerId, 0), n - 1);
    const slot = where[id] ?? 0;
    const before = keys[id] ?? 0;
    const to = Math.min(input.lowerTo, before);

    t.line(14)
      .say(
        `Improve item ${String(id)} from ${String(before)} to ${String(to)}. Its slot is read ` +
          `straight out of the index — slot ${String(slot)} — with nothing scanned.`,
      )
      .panels(
        g({
          type: 'highlightCell',
          cells: [
            [0, id],
            [1, id],
          ],
          style: 'compare',
        }),
        a({ type: 'highlight', indices: [slot], style: 'compare' }),
      );
    // The note after the highlights, not with the sentence: a note draws nothing, so a tick on
    // the sentence step would land a reader on a picture with the item and its slot unmarked —
    // the two things the phase is named for. The step carries no sentence and the band walks
    // back to the one above it.
    t.line(14).phase('decrease-key');

    keys[id] = to;
    t.line(15)
      .say(`Write the new priority into that slot.`)
      .panels(...redraw());

    const moves = siftUp(slot);
    t.line(16)
      .say(
        moves === 0
          ? 'It is already no smaller than its parent, so nothing moves. A decrease can only ' +
              'ever move an item up, never down, which is why one sift in one direction is enough.'
          : `It rises ${plural(moves, 'level')} to its new place. A decrease can only move an ` +
              'item up, never down, so a single sift upwards is the whole operation — and every ' +
              'swap on the way carried the index along with it.',
      )
      .panels(...redraw());

    const finalSlot = where[id] ?? 0;
    const consistent = heap.every((heldId, i) => where[heldId] === i);
    t.line(21)
      .say(
        `Item ${String(id)} now sits in slot ${String(finalSlot)}, and the index says so. ` +
          `The whole operation was ${plural(moves + 1, 'step')} instead of a scan of ` +
          `${plural(n, 'slot')}, which is what makes Dijkstra O((V + E) log V) rather than ` +
          'something worse.',
      )
      .panels(
        // The compare mark sits on the slot the item started in. Left there it points at where
        // the item used to be, on the very frame that says where it is now.
        a({ type: 'highlight', indices: [], style: 'compare' }),
        g({ type: 'highlightCell', cells: [], style: 'compare' }),
        a({ type: 'highlight', indices: [finalSlot], style: 'found' }),
        g({
          type: 'highlightCell',
          cells: [
            [0, id],
            [1, id],
          ],
          style: 'found',
        }),
      );
    t.auxiliary('state', 'map', {
      item: id,
      was: before,
      now: to,
      rose: plural(moves, 'level'),
      'index agrees': consistent,
    });
    return t.finish();
  },
});
