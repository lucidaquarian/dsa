import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { ArrayTracer } from '@/engine/tracer';
import { createRng } from '@/engine/random';

const source = `// A binary heap is the case d = 2. Nothing else about it changes.
parent(i) = Math.floor((i - 1) / d);
children(i) = [d*i + 1, d*i + 2, ..., d*i + d];   // adjacent in the array

function siftDown(a: number[], i: number, d: number): void {
  for (;;) {
    let best = i;
    for (let c = d*i + 1; c <= d*i + d && c < a.length; c++)
      if (a[c] < a[best]) best = c;              // d comparisons, not 2
    if (best === i) return;
    swap(a, i, best);
    i = best;                                    // but only log_d n levels
  }
}

function build(a: number[], d: number): number[] {
  for (let i = Math.floor((a.length - 2) / d); i >= 0; i--)
    siftDown(a, i, d);                           // the rest are leaves: heaps of one
  return a;                                      // every parent now no larger than its children
}
`;

export interface DaryInput {
  values: number[];
  d: number;
}

export const daryHeap = defineAlgorithm({
  id: 'd-ary-heap',
  name: 'd-ary heap',
  category: 'heap',
  structure: 'array',
  complexity: {
    time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' },
    space: 'O(1)',
  },
  tags: ['heap', 'generalisation', 'cache'],
  source: { ts: source },
  inputSchema: {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: 'Values',
        size: { min: 4, max: 24, default: 20 },
        range: [1, 99],
      },
      { kind: 'int', key: 'd', label: 'Children per node (d)', range: [2, 5], default: 3 },
    ],
  },
  generateInput: (seed) => {
    const rng = createRng(seed);
    /**
     * Twenty values, not a dozen. The page compares its depth against a binary heap's, and below
     * about sixteen values a ternary heap is exactly as deep — so a smaller default would have
     * the narration claiming a saving the picture does not show.
     */
    return {
      values: Array.from({ length: 20 }, () => rng.int(1, 99)),
      d: 3,
    };
  },
  run(input: DaryInput) {
    const t = ArrayTracer.fromValues(input.values);
    const n = t.size();
    const d = Math.min(Math.max(input.d, 2), 5);
    let comparisons = 0;
    let swaps = 0;
    let deepest = 0;

    /** The children of i sit together, from d·i+1 to d·i+d. */
    const childrenOf = (i: number): number[] => {
      const out: number[] = [];
      for (let c = d * i + 1; c <= d * i + d && c < n; c++) out.push(c);
      return out;
    };

    const height = (() => {
      let levels = 0;
      for (let count = 1, covered = 1; covered < n; levels++) {
        count *= d;
        covered += count;
      }
      return levels;
    })();

    t.line(3).say(
      `A binary heap is the case d = 2, and nothing about the idea changes when d grows. Node i ` +
        `still has its children at fixed offsets — here ${String(d)} of them, at ` +
        `d·i+1 through d·i+${String(d)} — and they sit next to each other in the array. A ` +
        "binary heap's two children are adjacent as well; what d changes is the depth: a " +
        'sift-down still reads one run per level, but makes only log_d n of the far jumps ' +
        'between levels rather than log_2 n.',
    );
    t.auxiliary('shape', 'map', {
      d,
      values: n,
      levels: height,
      'a binary heap would need': Math.ceil(Math.log2(n + 1)) - 1,
    });

    const siftDown = (start: number): void => {
      let i = start;
      let depth = 0;
      for (;;) {
        const children = childrenOf(i);
        if (children.length === 0) break;
        let best = i;
        for (const c of children) {
          comparisons++;
          if (t.get(c) < t.get(best)) best = c;
        }
        t.line(9)
          .say(
            `Node ${String(i)} holds ${String(t.get(i))}; its ${plural(children.length, 'child', 'children')} ` +
              `${children.map((c) => String(t.get(c))).join(', ')} sit together at ` +
              `${children.map(String).join('–')}. ` +
              (best === i
                ? 'None is smaller, so this node is already in place.'
                : `The smallest is ${String(t.get(best))}, so it comes up.`),
          )
          .highlight(children, 'compare');
        t.pointer('i', i);
        if (best === i) break;
        swaps++;
        depth++;
        t.line(11)
          .say(`Swap ${String(t.get(i))} down and ${String(t.get(best))} up.`)
          .swap(i, best);
        i = best;
      }
      deepest = Math.max(deepest, depth);
    };

    /** How many jumps between levels it takes to reach index `i` from the root. */
    const levelOf = (i: number): number => {
      let levels = 0;
      for (let at = i; at > 0; at = Math.floor((at - 1) / d)) levels++;
      return levels;
    };

    const lastParent = Math.floor((n - 2) / d);
    t.line(17)
      .say(
        `Building the heap works the same way: sift down every node that has children, from ` +
          `the last one backwards. With ${String(d)} children each, only indices 0 to ` +
          `${String(lastParent)} have any — the rest are leaves and are already heaps of one.`,
      )
      /**
       * Emitted, not merely armed: the first sift-down arms its own step before anything has
       * been emitted, so this sentence was discarded unread.
       *
       * The note's text is the phase, because walking the parents backwards walks the tree a
       * level at a time: every index between d·i+1 and d·i+d is one level below i, so the run
       * finishes the deepest row of parents before it starts the one above. That is what the
       * page is about — d changes the depth and nothing else — and it is the one thing a step
       * number cannot say. It is few labels either way: the largest heap the schema allows, 24
       * values, has parents on four levels at d = 2 and on two at d = 5. At d = 5 and four
       * values there is one level of parents and so no phases, and the axis stays plain.
       */
      .phase(lastParent >= 0 ? `level ${String(levelOf(lastParent))}` : 'no parents');

    let level = lastParent >= 0 ? levelOf(lastParent) : -1;
    for (let i = lastParent; i >= 0; i--) {
      const at = levelOf(i);
      if (at !== level) {
        level = at;
        t.line(17)
          .say(
            at === 0
              ? 'Every level below is a heap now, so only the root is left to sift down.'
              : `Level ${String(at + 1)} is done. Up a level: the parents at level ${String(at)}, ` +
                  'each of them now sitting above subtrees that are already heaps.',
          )
          .phase(`level ${String(at)}`);
      }
      siftDown(i);
    }

    t.pointer('i', null);
    t.highlight([], 'compare');
    const values = t.values();
    const ok = values.every((v, i) => childrenOf(i).every((c) => v <= (values[c] ?? v)));
    /**
     * The depth a binary heap of the same size would have, and whether this one actually saved
     * anything against it. At d = 2 the two are the same heap, so there is no depth to save and
     * no extra child to compare — the page's own listing says so ("A binary heap is the case
     * d = 2"), and the closing sentence then claimed a saving over the very thing it was. The
     * same vacuity appears at d = 3 for small n (five values at d = 3 is two levels, as a binary
     * heap would also be), where the numbers were right and the comparison between them was not.
     */
    const binaryHeight = Math.ceil(Math.log2(n + 1)) - 1;
    const trade =
      d === 2
        ? `At d = 2 this is a binary heap — the same ${plural(height, 'level')} and the same two ` +
          `children at each — so nothing is traded either way: ` +
          `${plural(comparisons, 'comparison')} bought ${plural(swaps, 'swap')}.`
        : height < binaryHeight
          ? `The tree is ${plural(height, 'level')} deep rather than the ` +
            `${String(binaryHeight)} a binary heap would need, which is the trade: a sift-down ` +
            `walks fewer levels but compares ${String(d)} children at each, so ` +
            `${plural(comparisons, 'comparison')} bought ${plural(swaps, 'swap')}.`
          : `At this size the tree is ${plural(height, 'level')} deep, which is what a binary ` +
            `heap would be too, so there is no depth saved here — a sift-down still compares ` +
            `${String(d)} children at each level, and ${plural(comparisons, 'comparison')} ` +
            `bought ${plural(swaps, 'swap')}. The trade only appears once there are enough ` +
            `values for the extra width to buy a level.`;
    t.line(19)
      .say(
        `Every parent is now no larger than any of its ${plural(d, 'child', 'children')}. ` +
          `${trade} Raising d makes insertion and decrease-key cheaper and extraction dearer, ` +
          'which is why d = 4 suits a Dijkstra with many more edges than vertices.',
      )
      .highlight(
        values.map((_, i) => i),
        ok ? 'sorted' : 'error',
      );
    t.auxiliary('shape', 'map', {
      d,
      levels: height,
      comparisons,
      swaps,
      'is a heap': ok,
    });
    return t.finish();
  },
});
