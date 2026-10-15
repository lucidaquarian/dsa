import { createArraySnapshot } from '@/engine/reducers/array';
import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { CompositeTracer } from '@/engine/tracer';
import type { EventMap, PanelEvent } from '@/engine/trace';
import { generateHeapInput, type HeapInput } from './input';

const source = `function medianOfStream(values: number[]): number[] {
  const low = new MaxHeap();                  // the smaller half, largest on top
  const high = new MinHeap();                 // the larger half, smallest on top
  const out: number[] = [];
  for (const v of values) {
    if (low.size === 0 || v <= low.peek()) low.push(v); else high.push(v);
    if (low.size > high.size + 1) high.push(low.pop());        // rebalance
    else if (high.size > low.size) low.push(high.pop());
    out.push(low.size === high.size ? (low.peek() + high.peek()) / 2 : low.peek());
  }
  return out;
}
`;

const LOW = 'low';
const HIGH = 'high';

/** A plain binary heap over an array, with `better` deciding min or max. */
class Heap {
  readonly items: number[] = [];
  constructor(private readonly better: (a: number, b: number) => boolean) {}
  get size(): number {
    return this.items.length;
  }
  peek(): number {
    return this.items[0] ?? 0;
  }
  push(value: number): void {
    this.items.push(value);
    let i = this.items.length - 1;
    while (i > 0) {
      const parent = Math.floor((i - 1) / 2);
      if (!this.better(this.items[i] ?? 0, this.items[parent] ?? 0)) break;
      this.swap(i, parent);
      i = parent;
    }
  }
  pop(): number {
    const top = this.items[0] ?? 0;
    const last = this.items.pop();
    if (this.items.length > 0 && last !== undefined) {
      this.items[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let best = i;
        if (l < this.items.length && this.better(this.items[l] ?? 0, this.items[best] ?? 0))
          best = l;
        if (r < this.items.length && this.better(this.items[r] ?? 0, this.items[best] ?? 0))
          best = r;
        if (best === i) break;
        this.swap(i, best);
        i = best;
      }
    }
    return top;
  }
  private swap(i: number, j: number): void {
    const a = this.items[i];
    const b = this.items[j];
    if (a !== undefined && b !== undefined) {
      this.items[i] = b;
      this.items[j] = a;
    }
  }
}

export const medianStream = defineAlgorithm({
  id: 'median-stream',
  name: 'Median of a stream (two heaps)',
  category: 'heap',
  structure: 'composite',
  complexity: {
    time: { best: 'O(log n)', average: 'O(log n)', worst: 'O(log n)' },
    space: 'O(n)',
  },
  tags: ['heap', 'streaming', 'two-heaps'],
  source: { ts: source },
  inputSchema: {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: 'Stream',
        size: { min: 2, max: 12, default: 9 },
        range: [1, 99],
      },
    ],
  },
  generateInput: (seed) => generateHeapInput(seed, 9),
  run(input: HeapInput) {
    const low = new Heap((a, b) => a > b);
    const high = new Heap((a, b) => a < b);
    const medians: number[] = [];
    let rebalances = 0;

    const t = CompositeTracer.of(
      [
        {
          name: LOW,
          kind: 'array',
          title: 'Lower half — a max-heap',
          state: createArraySnapshot([]),
        },
        {
          name: HIGH,
          kind: 'array',
          title: 'Upper half — a min-heap',
          state: createArraySnapshot([]),
        },
      ],
      { weights: [1, 1] },
    );
    const l = (event: EventMap['array']): PanelEvent => ({ name: LOW, kind: 'array', event });
    const hi = (event: EventMap['array']): PanelEvent => ({ name: HIGH, kind: 'array', event });

    /**
     * Each panel is edited into line with its heap rather than rebuilt. `clear` on an array panel
     * drops highlights and pointers but keeps the elements, so clear-and-re-append grows the
     * panel without bound — which is what the first version of this did.
     */
    const shown: Record<string, number[]> = { low: [], high: [] };
    const sync = (
      key: 'low' | 'high',
      make: (event: EventMap['array']) => PanelEvent,
      next: readonly number[],
    ): PanelEvent[] => {
      const before = shown[key] ?? [];
      const events: PanelEvent[] = [];
      for (let i = before.length; i > next.length; i--) events.push(make({ type: 'removeLast' }));
      for (let i = 0; i < Math.min(before.length, next.length); i++) {
        if (before[i] !== next[i])
          events.push(make({ type: 'set', index: i, value: next[i] ?? 0 }));
      }
      for (let i = before.length; i < next.length; i++) {
        events.push(make({ type: 'append', value: next[i] ?? 0 }));
      }
      shown[key] = [...next];
      return events;
    };

    const redraw = (): PanelEvent[] => [
      ...sync('low', l, low.items),
      ...sync('high', hi, high.items),
    ];

    t.line(2).say(
      'The median of everything seen so far, updated as each value arrives. Keeping a sorted ' +
        'list costs O(n) per insertion. Instead split the values in half and keep each half in ' +
        'a heap facing the middle: the lower half as a max-heap, the upper half as a min-heap. ' +
        'The two roots are then the values either side of the median, both reachable at once.',
    );
    t.auxiliary('medians', 'array', []);

    for (const value of input.values) {
      // The branch is decided before the push, so the top it compared against has to be read
      // before it too: after `low.push(value)` the top of an empty half is the value itself.
      const lowTop = low.size > 0 ? low.peek() : null;
      const goesLow = lowTop === null || value <= lowTop;
      if (goesLow) low.push(value);
      else high.push(value);
      t.line(6)
        .say(
          goesLow
            ? lowTop === null
              ? `The lower half is empty, so there is nothing to compare ${String(value)} with: ` +
                'it starts that half.'
              : `${String(value)} is no larger than ${String(lowTop)}, the top of the lower half, ` +
                'so it belongs in that half.'
            : `${String(value)} is larger than the top of the lower half, so it belongs in the ` +
                'upper one.',
        )
        .panels(...redraw());

      if (low.size > high.size + 1) {
        rebalances++;
        const moved = low.pop();
        high.push(moved);
        t.line(7)
          .say(
            `The lower half is now two ahead, so its largest value ${String(moved)} moves across. ` +
              'Only the roots ever move between the heaps, which is why a rebalance is one ' +
              'operation and not a re-sort.',
          )
          .panels(...redraw());
      } else if (high.size > low.size) {
        rebalances++;
        const moved = high.pop();
        low.push(moved);
        t.line(8)
          .say(
            `The upper half has pulled ahead, so its smallest value ${String(moved)} moves back. ` +
              'The lower half is kept the same size or one larger, which is what makes an ' +
              'odd-length median a single lookup.',
          )
          .panels(...redraw());
      }

      const median = low.size === high.size ? (low.peek() + high.peek()) / 2 : low.peek();
      medians.push(median);
      t.line(9)
        .say(
          low.size === high.size
            ? `An even count, so the median is halfway between the two roots: ` +
                `(${String(low.peek())} + ${String(high.peek())}) ÷ 2 = ${String(median)}.`
            : `An odd count, so the median is the lower half's root: ${String(median)}. No scan, ` +
                'and nothing was sorted.',
        )
        .panels(
          l({ type: 'highlight', indices: low.size > 0 ? [0] : [], style: 'found' }),
          hi({
            type: 'highlight',
            indices: high.size > 0 && low.size === high.size ? [0] : [],
            style: 'found',
          }),
        );
      t.auxiliary('medians', 'array', medians.slice());
    }

    t.line(11)
      .say(
        `${plural(medians.length, 'value')} in, ${plural(medians.length, 'median')} out: ` +
          `${medians.join(', ')}. The halves finished ${String(low.size)} and ` +
          `${String(high.size)} — never differing by more than one, which ` +
          `${plural(rebalances, 'move')} between the roots was enough to maintain.`,
      )
      .panels();
    t.auxiliary('medians', 'array', medians.slice());
    t.auxiliary('halves', 'map', {
      lower: low.size,
      upper: high.size,
      rebalances,
      median: medians[medians.length - 1] ?? '—',
    });
    return t.finish();
  },
});
