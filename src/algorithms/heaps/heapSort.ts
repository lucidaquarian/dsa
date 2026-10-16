import { defineAlgorithm } from '@/engine/registry';
import { HeapView } from './heapView';
import { generateHeapInput, heapSchema, type HeapInput } from './input';

const source = `function heapSort(a: number[]): number[] {
  for (let i = Math.floor(a.length / 2) - 1; i >= 0; i--) siftDown(a, i, a.length);
  for (let end = a.length - 1; end > 0; end--) {
    [a[0], a[end]] = [a[end], a[0]];
    siftDown(a, 0, end);
  }
  return a;
}
function siftDown(a: number[], i: number, size: number): void {
  for (;;) {
    const l = 2 * i + 1, r = l + 1;
    let largest = i;
    if (l < size && a[l] > a[largest]) largest = l;
    if (r < size && a[r] > a[largest]) largest = r;
    if (largest === i) return;
    [a[i], a[largest]] = [a[largest], a[i]];
    i = largest;
  }
}
`;

export const heapSort = defineAlgorithm({
  id: 'heap-sort',
  name: 'Heap sort',
  category: 'sorting',
  structure: 'composite',
  complexity: {
    time: { best: 'O(n log n)', average: 'O(n log n)', worst: 'O(n log n)' },
    space: 'O(1)',
  },
  tags: ['comparison', 'in-place', 'unstable', 'max-heap'],
  source: { ts: source },
  inputSchema: heapSchema,
  generateInput: (seed) => generateHeapInput(seed),
  run(input: HeapInput) {
    const h = new HeapView(input.values);
    const n = h.size();
    const siftDown = (start: number, size: number) => {
      let i = start;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let largest = i;
        if (l < size) {
          h.line(13)
            .say(`Is the left child ${h.get(l)} larger than ${h.get(largest)}?`)
            .compare(l, largest);
          if (h.get(l) > h.get(largest)) largest = l;
        }
        if (r < size) {
          h.line(14)
            .say(`Is the right child ${h.get(r)} larger than ${h.get(largest)}?`)
            .compare(r, largest);
          if (h.get(r) > h.get(largest)) largest = r;
        }
        if (largest === i) {
          h.line(15)
            .say(
              // `size` bounds both comparisons above, so it decides how many children the node
              // has here. In phase 2 the indices at or past it still show sorted values in the
              // array, which is why the leaf arm says "in the heap" rather than "no children".
              l >= size
                ? `Index ${i} has no children in the heap, so ${h.get(i)} stays where it is. Stop.`
                : r < size
                  ? `${h.get(i)} is at least as large as both children. Stop.`
                  : `${h.get(i)} is at least as large as its only child. Stop.`,
            )
            // A pointer already where it is put rather than a note: a sift stopping is a step,
            // and there is one per sift, so the scrubber would read 'stop' a dozen times over.
            .pointer('i', i);
          return;
        }
        h.line(16)
          .say(`Swap ${h.get(i)} down with ${h.get(largest)}.`)
          .swap(i, largest);
        i = largest;
        h.line(17).pointer('i', i);
      }
    };
    h.line(2).say('Phase 1: build a max-heap so the largest value sits at the root.').note('build');
    for (let i = Math.floor(n / 2) - 1; i >= 0; i--) {
      h.line(2)
        .say(`Sift down index ${i} (value ${h.get(i)}).`)
        .pointer('i', i);
      siftDown(i, n);
    }
    h.pointer('i', null);
    h.line(3)
      .say('Phase 2: repeatedly move the root (the maximum) to the end of the unsorted part.')
      .note('extract');
    // Phase 2 is n−1 near-identical rounds and none of them is a phase: a round differs from
    // the one before it only in the heap being one value shorter, so a note per round names a
    // step n−1 times over. The sizes that are powers of two are not a landmark either — they
    // are the last size at each sift depth, not the first, so a note there would say the sift
    // just got shorter at the one round where it did not. That leaves 'build' and 'extract',
    // and 'build' sits at the step the axis's own left end already is, so the axis stays plain.
    for (let end = n - 1; end > 0; end--) {
      h.line(4)
        .say(
          `Swap the root ${h.get(0)} with index ${end}; ${h.get(0)} is now in its final position.`,
        )
        .swap(0, end);
      h.line(4).markSorted([end]);
      h.shrinkTree();
      h.line(5)
        .say(`Restore the heap on indices 0 to ${end - 1}.`)
        .pointer('i', 0);
      siftDown(0, end);
      h.pointer('i', null);
    }
    h.clear();
    h.line(7)
      .say('Done. The array is sorted.')
      .markSorted(n > 0 ? [0] : []);
    return h.finish();
  },
});
