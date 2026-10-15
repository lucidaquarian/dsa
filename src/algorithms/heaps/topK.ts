import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { HeapView } from './heapView';
import { generateHeapInput, type HeapInput } from './input';

const source = `function topK(values: number[], k: number): number[] {
  const heap = new MinHeap();                 // holds the k best seen so far
  for (const v of values) {
    if (heap.size < k) {
      heap.insert(v);
    } else if (v > heap.peek()) {
      heap.extractMin();                      // the weakest of the k is beaten
      heap.insert(v);
    }
    // otherwise v cannot beat even the weakest, so it is dropped
  }
  return heap.values;
}
`;

export interface TopKInput extends HeapInput {
  k: number;
}

export const topK = defineAlgorithm({
  id: 'top-k',
  name: 'Top k with a heap',
  category: 'heap',
  structure: 'composite',
  complexity: { time: { best: 'O(n)', average: 'O(n log k)', worst: 'O(n log k)' }, space: 'O(k)' },
  tags: ['heap', 'selection', 'streaming'],
  source: { ts: source },
  inputSchema: {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: 'Values',
        size: { min: 3, max: 14, default: 10 },
        range: [1, 99],
      },
      { kind: 'int', key: 'k', label: 'How many (k)', range: [1, 8], default: 3 },
    ],
  },
  generateInput: (seed) => ({ ...generateHeapInput(seed, 10), k: 3 }),
  run(input: TopKInput) {
    const values = input.values;
    const k = Math.min(Math.max(input.k, 1), Math.max(1, values.length));
    const h = new HeapView([]);
    let inserted = 0;
    let evicted = 0;
    let dropped = 0;

    const siftUp = (start: number): void => {
      let i = start;
      while (i > 0) {
        const parent = Math.floor((i - 1) / 2);
        h.compare(i, parent);
        if (h.get(parent) <= h.get(i)) break;
        h.swap(i, parent);
        i = parent;
      }
    };

    const siftDown = (): void => {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let best = i;
        if (l < h.size() && h.get(l) < h.get(best)) best = l;
        if (r < h.size() && h.get(r) < h.get(best)) best = r;
        if (best === i) return;
        h.compare(i, best);
        h.swap(i, best);
        i = best;
      }
    };

    h.line(2).say(
      `The ${String(k)} largest values, without sorting everything. Sorting costs O(n log n) and ` +
        `answers a bigger question than was asked. Instead keep a min-heap of just ${String(k)}: ` +
        'its root is the weakest of the ones being kept, so one comparison decides whether a new ' +
        'value belongs among them.',
    );
    h.aux('seen', []);

    const seen: number[] = [];
    for (const value of values) {
      seen.push(value);
      h.aux('seen', seen.slice());
      if (h.size() < k) {
        inserted++;
        h.line(5)
          .say(
            `${String(value)} goes in: fewer than ${String(k)} values are being kept, so there is ` +
              'nothing to compare it against yet.',
          )
          .phase('fill');
        h.append(value);
        siftUp(h.size() - 1);
        continue;
      }

      const weakest = h.get(0);
      h.line(6)
        .say(
          `${String(value)} against ${String(weakest)}, the weakest of the ${String(k)} kept. ` +
            (value > weakest
              ? 'It is larger, so it takes that place.'
              : 'It cannot beat even the weakest, so it can never be in the best ' +
                `${String(k)} and is dropped without another thought.`),
        )
        .highlight([0], 'compare');
      if (value <= weakest) {
        dropped++;
        continue;
      }

      evicted++;
      inserted++;
      h.line(7)
        .say(`${String(weakest)} leaves the heap.`)
        .highlight([0], 'error');
      const last = h.size() - 1;
      if (last > 0) h.swap(0, last);
      h.removeLast();
      if (h.size() > 1) siftDown();
      h.line(8)
        .say(`${String(value)} takes its place.`)
        .phase('insert');
      h.append(value);
      siftUp(h.size() - 1);
    }

    const kept = h
      .values()
      .slice()
      .sort((a, b) => b - a);
    h.highlight([], 'compare');
    h.highlight([], 'error');
    h.line(12)
      .say(
        `The heap holds the top ${plural(k, 'value')}: ${kept.join(', ')}. Its root is the ` +
          `smallest of them, which is what made each decision a single comparison. ` +
          `${plural(dropped, 'value')} never entered at all, and the heap never grew past ` +
          `${String(k)} — that bound is the whole saving over sorting.`,
      )
      .highlight(
        h.values().map((_, i) => i),
        'found',
      );
    h.aux('seen', seen.slice());
    h.t.auxiliary('work', 'map', {
      k,
      inserted,
      evicted,
      'dropped at once': dropped,
      'heap never past': k,
    });
    return h.finish();
  },
});
