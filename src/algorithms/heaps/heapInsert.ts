import { defineAlgorithm } from '@/engine/registry';
import { HeapView } from './heapView';
import { generateHeapInput, heapSchema, type HeapInput } from './input';

const source = `function insert(heap: number[], value: number): void {
  heap.push(value);
  let i = heap.length - 1;
  while (i > 0) {
    const parent = Math.floor((i - 1) / 2);
    if (heap[parent] <= heap[i]) break;
    [heap[parent], heap[i]] = [heap[i], heap[parent]];
    i = parent;
  }
}
`;

export const heapInsert = defineAlgorithm({
  id: 'heap-insert',
  name: 'Min-heap insert (sift up)',
  category: 'heap',
  structure: 'composite',
  complexity: { time: { best: 'O(1)', average: 'O(log n)', worst: 'O(log n)' }, space: 'O(1)' },
  tags: ['binary-heap', 'min-heap', 'sift-up'],
  source: { ts: source },
  inputSchema: heapSchema,
  generateInput: (seed) => generateHeapInput(seed),
  run(input: HeapInput) {
    const h = new HeapView([]);
    for (const value of input.values) {
      h.line(2)
        .say(`Append ${value} at the end of the array, which is the next free leaf.`)
        .append(value);
      let i = h.size() - 1;
      h.line(3).pointer('i', i);
      while (i > 0) {
        const parent = Math.floor((i - 1) / 2);
        h.line(5)
          .say(`Its parent is at index ${parent} (value ${h.get(parent)}).`)
          .pointer('parent', parent);
        h.line(6)
          .say(`Is the parent ${h.get(parent)} ≤ ${h.get(i)}?`)
          .compare(parent, i);
        if (h.get(parent) <= h.get(i)) {
          h.line(6).say('Yes, so the heap property holds. Stop.').note('ok');
          break;
        }
        h.line(7)
          .say(`No. Swap ${h.get(i)} up past ${h.get(parent)}.`)
          .swap(parent, i);
        i = parent;
        h.line(8).pointer('i', i);
      }
      if (i === 0)
        h.line(4).say(`${value} reached the root, or the heap property holds.`).note('top');
      h.pointer('i', null);
      h.pointer('parent', null);
      h.clear();
    }
    h.line(10)
      .say(`All values inserted. The minimum, ${h.get(0)}, is at the root.`)
      .highlight([0], 'found');
    return h.finish();
  },
});
