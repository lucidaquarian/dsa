import { defineAlgorithm } from '@/engine/registry';
import { HeapView } from './heapView';
import { generateHeapInput, heapSchema, type HeapInput } from './input';

const source = `function buildHeap(heap: number[]): void {
  for (let i = Math.floor(heap.length / 2) - 1; i >= 0; i--) siftDown(heap, i);
}
function siftDown(heap: number[], i: number): void {
  for (;;) {
    const l = 2 * i + 1, r = l + 1;
    let smallest = i;
    if (l < heap.length && heap[l] < heap[smallest]) smallest = l;
    if (r < heap.length && heap[r] < heap[smallest]) smallest = r;
    if (smallest === i) return;
    [heap[i], heap[smallest]] = [heap[smallest], heap[i]];
    i = smallest;
  }
}
`;

export const buildHeap = defineAlgorithm({
  id: 'build-heap',
  name: 'Build min-heap (heapify)',
  category: 'heap',
  structure: 'composite',
  complexity: { time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' }, space: 'O(1)' },
  tags: ['binary-heap', 'min-heap', 'bottom-up'],
  source: { ts: source },
  inputSchema: heapSchema,
  generateInput: (seed) => generateHeapInput(seed),
  run(input: HeapInput) {
    const h = new HeapView(input.values);
    const n = h.size();
    const firstInternal = Math.floor(n / 2) - 1;
    /**
     * How far index `i` sits below the root, which is the phase of the build.
     *
     * Walking the internal nodes backwards walks the tree a row at a time — indices 2i+1 and
     * 2i+2 are always one row below i — so the run finishes the deepest row of parents before
     * it starts the row above, and "level 2" says which row is being heapified. That is the
     * thing a step number cannot say here, and it is the reason the whole build is O(n): almost
     * every node is on a deep row with almost nowhere to fall.
     */
    const levelOf = (i: number): number => {
      let levels = 0;
      for (let at = i; at > 0; at = Math.floor((at - 1) / 2)) levels++;
      return levels;
    };
    h.line(2)
      .say(
        // At n = 1 there is no internal node and firstInternal is -1, which must not be
        // interpolated: it would name an index that does not exist and read as a range
        // running forwards rather than an empty one.
        firstInternal < 0
          ? 'The one node is a leaf, so it is already a heap: the loop has no internal node to sift down.'
          : `Leaves (indices ${firstInternal + 1} to ${n - 1}) are already heaps. Sift down each internal node from index ${firstInternal} back to 0.`,
      )
      .note('start');
    // The level the last note named, so one tick is emitted per row rather than per subtree.
    let level = -1;
    for (let start = firstInternal; start >= 0; start--) {
      h.line(2)
        .say(`Sift down index ${start} (value ${h.get(start)}).`)
        .pointer('i', start);
      const at = levelOf(start);
      if (at !== level) {
        level = at;
        // On the step after the pointer, which is the first step of the row: the note moves
        // nothing, so a tick before the pointer would name a row while `i` still sat on the one
        // below. Hanging it on the stop step instead put the tick at the end of the row's first
        // subtree — seven steps into the root's ten-step sift at n = 15, which is nowhere near
        // where the row begins.
        h.line(2).phase(`level ${String(at)}`);
      }
      let i = start;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let smallest = i;
        if (l < n) {
          h.line(8)
            .say(`Is the left child ${h.get(l)} smaller than ${h.get(smallest)}?`)
            .compare(l, smallest);
          if (h.get(l) < h.get(smallest)) smallest = l;
        }
        if (r < n) {
          h.line(9)
            .say(`Is the right child ${h.get(r)} smaller than ${h.get(smallest)}?`)
            .compare(r, smallest);
          if (h.get(r) < h.get(smallest)) smallest = r;
        }
        if (smallest === i) {
          h.line(10)
            .say(
              // Nothing is removed on this page, so `n` is the whole array throughout and is the
              // bound both comparisons above are guarded by: it decides whether index i has two
              // children, one, or none.
              l >= n
                ? `Index ${i} is a leaf, so ${h.get(i)} has nowhere further to fall. Done with this subtree.`
                : r < n
                  ? `${h.get(i)} is already no larger than both children. Done with this subtree.`
                  : `${h.get(i)} is already no larger than its only child. Done with this subtree.`,
            )
            /**
             * A sentence-only step, as it has always been: one subtree coming to rest changes
             * nothing on screen, and `note('stop')` used to be what carried the sentence here.
             * The phase note moved to the row's first step, so the pointer is re-asserted
             * instead — the step needs an event to exist, and this is the one that leaves the
             * picture as the sentence found it, with the children it names still compared.
             */
            .pointer('i', i);
          break;
        }
        h.line(11)
          .say(`Swap ${h.get(i)} down with ${h.get(smallest)}.`)
          .swap(i, smallest);
        i = smallest;
        h.line(12).pointer('i', i);
      }
      h.clear();
    }
    h.pointer('i', null);
    h.line(1)
      .say(
        `Every subtree is a min-heap. The minimum, ${n > 0 ? h.get(0) : 'none'}, is at the root.`,
      )
      .highlight(n > 0 ? [0] : [], 'found');
    return h.finish();
  },
});
