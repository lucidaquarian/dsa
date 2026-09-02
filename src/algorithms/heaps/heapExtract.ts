import { defineAlgorithm } from '@/engine/registry';
import { HeapView } from './heapView';
import { generateHeapInput, heapify, heapSchema, type HeapInput } from './input';

const source = `function extractMin(heap: number[]): number {
  const min = heap[0];
  const last = heap.pop()!;
  if (heap.length === 0) return min;
  heap[0] = last;
  let i = 0;
  for (;;) {
    const l = 2 * i + 1, r = l + 1;
    let smallest = i;
    if (l < heap.length && heap[l] < heap[smallest]) smallest = l;
    if (r < heap.length && heap[r] < heap[smallest]) smallest = r;
    if (smallest === i) break;
    [heap[i], heap[smallest]] = [heap[smallest], heap[i]];
    i = smallest;
  }
  return min;
}
`;

export const heapExtract = defineAlgorithm({
  id: 'heap-extract-min',
  name: 'Min-heap extract (sift down)',
  category: 'heap',
  structure: 'composite',
  complexity: { time: { best: 'O(1)', average: 'O(log n)', worst: 'O(log n)' }, space: 'O(1)' },
  tags: ['binary-heap', 'min-heap', 'sift-down'],
  source: { ts: source },
  inputSchema: heapSchema,
  generateInput: (seed) => generateHeapInput(seed),
  run(input: HeapInput) {
    const h = new HeapView(heapify(input.values));
    const extracted: number[] = [];
    h.line(1)
      .say('Start from a valid min-heap and extract every value in order.')
      .aux('extracted', extracted.slice());
    while (h.size() > 0) {
      const min = h.get(0);
      h.line(2).say(`The minimum is the root, ${min}.`).highlight([0], 'found');
      const lastIndex = h.size() - 1;
      if (lastIndex === 0) {
        extracted.push(min);
        h.line(4)
          .say(`It was the last value. Extracted: ${extracted.join(', ')}.`)
          .removeLast();
        h.aux('extracted', extracted.slice());
        break;
      }
      h.line(3)
        .say(`Move the last value (${h.get(lastIndex)}) to the root and shrink the heap.`)
        .swap(0, lastIndex);
      extracted.push(min);
      h.line(5).removeLast();
      h.aux('extracted', extracted.slice());
      h.highlight([], 'found');
      let i = 0;
      h.line(6).pointer('i', i);
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let smallest = i;
        h.line(8)
          .say(`Children of index ${i} are at ${l}${r < h.size() ? ` and ${r}` : ''}.`)
          .note('children');
        if (l < h.size()) {
          h.line(10)
            .say(`Is the left child ${h.get(l)} smaller than ${h.get(smallest)}?`)
            .compare(l, smallest);
          if (h.get(l) < h.get(smallest)) smallest = l;
        }
        if (r < h.size()) {
          h.line(11)
            .say(`Is the right child ${h.get(r)} smaller than ${h.get(smallest)}?`)
            .compare(r, smallest);
          if (h.get(r) < h.get(smallest)) smallest = r;
        }
        if (smallest === i) {
          h.line(12)
            .say(`${h.get(i)} is not larger than its children. Stop.`)
            .note('stop');
          break;
        }
        h.line(13)
          .say(`Swap ${h.get(i)} down with ${h.get(smallest)}.`)
          .swap(i, smallest);
        i = smallest;
        h.line(14).pointer('i', i);
      }
      h.pointer('i', null);
      h.line(16)
        .say(`Extracted ${min}. So far: ${extracted.join(', ')}.`)
        .clear();
    }
    h.line(16)
      .say(`Heap empty. Values came out in ascending order: ${extracted.join(', ')}.`)
      .note('done');
    return h.finish();
  },
});
