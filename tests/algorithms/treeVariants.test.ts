import { describe, expect, it } from 'vitest';
import { explainers, REQUIRED_SECTIONS } from '@content/index';
import { cartesianTree } from '@/algorithms/trees/cartesianTree';
import { intervalTree } from '@/algorithms/trees/intervalTree';
import { mergeSortTree } from '@/algorithms/trees/mergeSortTree';
import { minimaxAlphaBeta } from '@/algorithms/trees/minimaxAlphaBeta';
import { threadedTree } from '@/algorithms/trees/threadedTree';
import { intervalsOf } from '@/algorithms/trees/variantInput';
import { describeSnapshot } from '@/engine/describe';
import { buildQuestions } from '@/engine/quiz';
import type { AlgorithmMeta } from '@/engine/registry';
import type { GridSnapshot, Trace, TreeSnapshot } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const SEEDS = [0, 1, 2, 3, 4, 5, 6, 7];

const PAGES: AlgorithmMeta[] = [
  cartesianTree,
  intervalTree,
  mergeSortTree,
  threadedTree,
  minimaxAlphaBeta,
];

function lastOf<K extends 'tree' | 'grid' | 'graph'>(
  trace: Trace<K>,
): Trace<K>['snapshots'][number] {
  return trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
}

function auxOf(
  snapshot: { auxiliary: Record<string, { state: unknown }> },
  name: string,
): Record<string, unknown> {
  return (snapshot.auxiliary[name]?.state ?? {}) as Record<string, unknown>;
}

// ---------------------------------------------------------------------------------------------
// Catalogue-wide invariants, replicated here so they hold before the pages are registered.
// ---------------------------------------------------------------------------------------------

/**
 * The same nouns the catalogue guard watches. "1 nodes" reads as a typo and lands on exactly
 * the frames a reader stops at, since counts are smallest at the ends of a run.
 */
const PLURAL_NOUNS = [
  'blocks',
  'cells',
  'cuts',
  'edges',
  'leaves',
  'levels',
  'moves',
  'nodes',
  'passes',
  'pops',
  'probes',
  'pushes',
  'slots',
  'steps',
  'subtrees',
  'threads',
  'values',
];
const SINGULAR_PLURAL = new RegExp(`\\b1 (${PLURAL_NOUNS.join('|')})\\b`);

describe('tree variants: shared invariants', () => {
  for (const meta of PAGES) {
    describe(meta.name, () => {
      it('references only real, executable source lines', () => {
        for (const seed of SEEDS) {
          expectValidLineReferences(meta, meta.run(meta.generateInput(seed)));
        }
      });

      it('is deterministic for the same input', () => {
        for (const seed of [1, 4, 7]) {
          const input = meta.generateInput(seed);
          expect(JSON.stringify(meta.run(input).events)).toBe(
            JSON.stringify(meta.run(input).events),
          );
        }
      });

      it('describes every snapshot, and the description moves during the run', () => {
        const trace = meta.run(meta.generateInput(3));
        const said = new Set<string>();
        for (const snapshot of [trace.initial, ...trace.snapshots]) {
          const text = describeSnapshot(trace.structure, snapshot);
          expect(text.length, meta.id).toBeGreaterThan(0);
          expect(text.endsWith('.'), `${meta.id}: ${text}`).toBe(true);
          expect(text, meta.id).not.toContain('undefined');
          expect(text, meta.id).not.toContain('NaN');
          said.add(text);
        }
        expect(said.size, meta.id).toBeGreaterThan(1);
        expect(describeSnapshot(trace.structure, trace.snapshots.at(-1) ?? trace.initial)).not.toBe(
          describeSnapshot(trace.structure, trace.initial),
        );
      });

      it('never narrates a count of one with a plural noun', () => {
        for (const seed of SEEDS) {
          for (const event of meta.run(meta.generateInput(seed)).events) {
            const message = event.message;
            if (message === undefined) continue;
            expect(SINGULAR_PLURAL.test(message), `${meta.id}: ${message}`).toBe(false);
          }
        }
      });

      it('has an explainer with the required sections and a sane length', () => {
        const text = explainers[meta.id] ?? '';
        expect(text.startsWith('# '), `${meta.id} starts with a title`).toBe(true);
        expect([...text.matchAll(/^## (.+)$/gm)].map((m) => m[1]?.trim())).toEqual([
          ...REQUIRED_SECTIONS,
        ]);
        expect(/^## Pseudocode\r?\n(\r?\n)*```/m.test(text), `${meta.id} pseudocode`).toBe(true);
        const words = text.split(/\s+/).filter(Boolean).length;
        expect(words, `${meta.id} word count`).toBeGreaterThanOrEqual(150);
        expect(words, `${meta.id} word count`).toBeLessThanOrEqual(420);
        expect(text, `${meta.id} mentions no assistant`).not.toMatch(
          /\b(ai|assistant|chatgpt|claude|llm)\b/i,
        );
      });

      /**
       * The catalogue asks quiz questions of every trace, and two of its rules bite here: a
       * question must never be answerable from what is already on screen, and a run must not
       * produce a series of questions with the same answer.
       */
      it('produces quiz questions that are askable', () => {
        for (const seed of [1, 3, 7]) {
          const trace = meta.run(meta.generateInput(seed));
          const questions = buildQuestions(trace);
          for (const q of questions) {
            expect(q.revealTo, `${meta.id} ${q.pauseAt}`).toBeGreaterThan(q.pauseAt);
            expect(q.choices.map((c) => c.id)).toContain(q.answer);
            expect(q.choices.length).toBeGreaterThanOrEqual(2);
            if (q.kind === 'swap' || q.kind === 'cell') continue;
            const shown =
              q.pauseAt === 0 ? trace.initial : (trace.snapshots[q.pauseAt - 1] ?? trace.initial);
            if ('visited' in shown && 'pointers' in shown && 'highlights' in shown) {
              const ids = new Set<string>([
                ...Object.values(shown.pointers),
                ...shown.visited,
                ...shown.highlights.flatMap((h) => h.ids),
              ]);
              expect(ids.has(q.answer), `${meta.id} seed ${seed} at ${q.pauseAt}`).toBe(false);
            }
          }
          for (const [k, q] of questions.entries()) {
            const previous = questions[k - 1];
            if (previous) expect(q.pauseAt).toBeGreaterThan(previous.revealTo);
          }
          if (questions.length > 2) {
            expect(new Set(questions.map((q) => q.answer)).size, meta.id).toBeGreaterThan(1);
          }
        }
      });

      it('generates an input its own schema accepts', () => {
        const input = meta.generateInput(2) as Record<string, unknown>;
        for (const field of meta.inputSchema.fields) {
          const value = input[field.key];
          if (field.kind === 'intArray') {
            expect(Array.isArray(value), `${meta.id}.${field.key}`).toBe(true);
            const values = value as number[];
            expect(values.length).toBeGreaterThanOrEqual(field.size.min);
            expect(values.length).toBeLessThanOrEqual(field.size.max);
            for (const v of values) {
              expect(Number.isInteger(v)).toBe(true);
              expect(v).toBeGreaterThanOrEqual(field.range[0]);
              expect(v).toBeLessThanOrEqual(field.range[1]);
            }
            if (field.distinct) expect(new Set(values).size).toBe(values.length);
          } else if (field.kind === 'int') {
            expect(typeof value, `${meta.id}.${field.key}`).toBe('number');
            expect(value as number).toBeGreaterThanOrEqual(field.range[0]);
            expect(value as number).toBeLessThanOrEqual(field.range[1]);
          }
        }
      });
    });
  }
});

// ---------------------------------------------------------------------------------------------
// Cartesian tree
// ---------------------------------------------------------------------------------------------

interface RefNode {
  key: number;
  value: number;
  left: RefNode | null;
  right: RefNode | null;
}

/**
 * The definition, built the slow way: a treap over keys 0, 1, 2, … whose priority is the value
 * at that position, inserted one at a time and rotated up. Nothing here knows about a stack.
 */
function insertByRotation(node: RefNode | null, key: number, value: number): RefNode {
  if (node === null) return { key, value, left: null, right: null };
  if (key < node.key) {
    const child = insertByRotation(node.left, key, value);
    node.left = child;
    if (child.value > node.value) {
      node.left = child.right;
      child.right = node;
      return child;
    }
    return node;
  }
  const child = insertByRotation(node.right, key, value);
  node.right = child;
  if (child.value > node.value) {
    node.right = child.left;
    child.left = node;
    return child;
  }
  return node;
}

function byRepeatedInsertion(values: readonly number[]): RefNode | null {
  let root: RefNode | null = null;
  values.forEach((value, i) => {
    root = insertByRotation(root, i, value);
  });
  return root;
}

/** A traced tree as plain nested values, so two trees can be compared shape and all. */
interface Shape {
  value: number | string;
  left: Shape | null;
  right: Shape | null;
}

function shapeOfSnapshot(snapshot: TreeSnapshot, id: string | null): Shape | null {
  if (id === null) return null;
  const node = snapshot.nodes[id];
  if (!node) return null;
  return {
    value: node.value,
    left: shapeOfSnapshot(snapshot, node.left),
    right: shapeOfSnapshot(snapshot, node.right),
  };
}

function shapeOfRef(node: RefNode | null): Shape | null {
  if (node === null) return null;
  return { value: node.value, left: shapeOfRef(node.left), right: shapeOfRef(node.right) };
}

function inorderValues(snapshot: TreeSnapshot, id: string | null): (number | string)[] {
  if (id === null) return [];
  const node = snapshot.nodes[id];
  if (!node) return [];
  return [
    ...inorderValues(snapshot, node.left),
    node.value,
    ...inorderValues(snapshot, node.right),
  ];
}

describe('Cartesian tree', () => {
  it('reads back as the input sequence, in order', () => {
    for (const seed of SEEDS) {
      const input = cartesianTree.generateInput(seed);
      const snapshot = lastOf(cartesianTree.run(input));
      expect(inorderValues(snapshot, snapshot.root), `seed ${seed}`).toEqual(input.values);
    }
  });

  it('holds the heap order at every node', () => {
    for (const seed of SEEDS) {
      const snapshot = lastOf(cartesianTree.run(cartesianTree.generateInput(seed)));
      const check = (id: string | null): void => {
        if (id === null) return;
        const node = snapshot.nodes[id];
        if (!node) return;
        for (const child of [node.left, node.right]) {
          if (child === null) continue;
          expect(Number(snapshot.nodes[child]?.value ?? 0), `seed ${seed}`).toBeLessThan(
            Number(node.value),
          );
        }
        check(node.left);
        check(node.right);
      };
      check(snapshot.root);
    }
  });

  it('builds exactly the tree repeated insertion would have built', () => {
    for (const seed of SEEDS) {
      const input = cartesianTree.generateInput(seed);
      const snapshot = lastOf(cartesianTree.run(input));
      expect(shapeOfSnapshot(snapshot, snapshot.root), `seed ${seed}`).toEqual(
        shapeOfRef(byRepeatedInsertion(input.values)),
      );
    }
  });

  it('pushes each value once and pops at most once, and its default input pops more than once', () => {
    for (const seed of SEEDS) {
      const input = cartesianTree.generateInput(seed);
      const trace = cartesianTree.run(input);
      const work = auxOf(lastOf(trace), 'work');
      const n = input.values.length;
      expect(work.pushed, `seed ${seed}`).toBe(n);
      expect(Number(work.popped), `seed ${seed}`).toBeLessThanOrEqual(n - 1);
      // The point of the page: a step that pops several nodes at once, still paid for linearly.
      const perStep = trace.events.filter(
        (e) => e.type === 'highlightNode' && e.style === 'compare' && e.ids.length >= 2,
      );
      expect(perStep.length, `seed ${seed} never popped twice in one step`).toBeGreaterThan(0);
    }
  });

  it('handles a single value and a strictly increasing sequence', () => {
    const one = lastOf(cartesianTree.run({ values: [5] }));
    expect(inorderValues(one, one.root)).toEqual([5]);
    const rising = lastOf(cartesianTree.run({ values: [1, 2, 3, 4] }));
    expect(inorderValues(rising, rising.root)).toEqual([1, 2, 3, 4]);
    expect(shapeOfSnapshot(rising, rising.root)).toEqual(
      shapeOfRef(byRepeatedInsertion([1, 2, 3, 4])),
    );
  });
});

// ---------------------------------------------------------------------------------------------
// Interval tree
// ---------------------------------------------------------------------------------------------

const DASH = '–';

function labelsOfStyle(snapshot: TreeSnapshot, style: string): string[] {
  const ids = snapshot.highlights.find((h) => h.style === style)?.ids ?? [];
  return ids.map((id) => String(snapshot.nodes[id]?.value ?? '')).sort();
}

describe('Interval tree', () => {
  it('answers every stabbing query exactly as a scan over all the intervals does', () => {
    for (const seed of SEEDS) {
      const input = intervalTree.generateInput(seed);
      const intervals = intervalsOf(input);
      const expected = intervals
        .filter(([lo, hi]) => lo <= input.point && input.point <= hi)
        .map(([lo, hi]) => `${lo}${DASH}${hi}`)
        .sort();
      const snapshot = lastOf(intervalTree.run(input));
      expect(labelsOfStyle(snapshot, 'found'), `seed ${seed} point ${input.point}`).toEqual(
        expected,
      );
      expect(auxOf(snapshot, 'query').hits).toBe(expected.length);
    }
  });

  it('labels every node with the largest endpoint in its subtree', () => {
    for (const seed of SEEDS) {
      const snapshot = lastOf(intervalTree.run(intervalTree.generateInput(seed)));
      const maxBelow = (id: string | null): number => {
        if (id === null) return -Infinity;
        const node = snapshot.nodes[id];
        if (!node) return -Infinity;
        const [, hi] = String(node.value).split(DASH).map(Number);
        const largest = Math.max(hi ?? 0, maxBelow(node.left), maxBelow(node.right));
        expect(Number(node.meta.m), `seed ${seed}, node ${String(node.value)}`).toBe(largest);
        return largest;
      };
      maxBelow(snapshot.root);
    }
  });

  it('orders the tree by interval start', () => {
    for (const seed of SEEDS) {
      const snapshot = lastOf(intervalTree.run(intervalTree.generateInput(seed)));
      const starts = inorderValues(snapshot, snapshot.root).map((v) =>
        Number(String(v).split(DASH)[0] ?? 0),
      );
      expect(starts, `seed ${seed}`).toEqual([...starts].sort((a, b) => a - b));
    }
  });

  /**
   * Without this the page is a linear scan wearing a tree: every answer would still be right.
   * The count has to come from the run, and it has to be the cut the augmentation makes, not
   * the one the search-tree order makes on its own.
   */
  it('cuts whole subtrees away using the maximum-endpoint label', () => {
    for (const seed of SEEDS) {
      const input = intervalTree.generateInput(seed);
      const query = auxOf(lastOf(intervalTree.run(input)), 'query');
      expect(Number(query['max cut']), `seed ${seed} pruned nothing by max`).toBeGreaterThan(0);
      expect(Number(query.skipped), `seed ${seed}`).toBeGreaterThan(0);
      expect(Number(query.seen), `seed ${seed}`).toBeLessThan(intervalsOf(input).length);
    }
  });

  /**
   * Two intervals beginning together: the second hangs to the right, and the boundary in
   * "search right when p is at or past this node's start" is the only thing that reaches it.
   * Tightening that test to a strict comparison loses the answer and nothing else notices.
   */
  it('searches the right subtree when the query point sits exactly on a start', () => {
    const snapshot = lastOf(intervalTree.run({ starts: [10, 10], lengths: [5, 10], point: 10 }));
    expect(labelsOfStyle(snapshot, 'found')).toEqual(['10–15', '10–20']);
  });

  /**
   * The other cut, the one the plain search-tree order makes: the point falls before a node's
   * start, so nothing further right can begin early enough to reach it.
   */
  it('cuts the right subtree away by search-tree order alone', () => {
    const query = auxOf(
      lastOf(intervalTree.run({ starts: [10, 20, 22], lengths: [8, 4, 5], point: 15 })),
      'query',
    );
    expect(query['order cut']).toBe(1);
    expect(query['max cut']).toBe(0);
    expect(query.hits).toBe(1);
    expect(query.skipped).toBe(1);
  });

  it('handles one interval and a point nothing covers', () => {
    const single = lastOf(intervalTree.run({ starts: [4], lengths: [3], point: 5 }));
    expect(labelsOfStyle(single, 'found')).toEqual(['4–7']);
    const miss = lastOf(intervalTree.run({ starts: [4, 12], lengths: [3, 2], point: 30 }));
    expect(labelsOfStyle(miss, 'found')).toEqual([]);
    expect(auxOf(miss, 'query').hits).toBe(0);
  });
});

// ---------------------------------------------------------------------------------------------
// Merge sort tree
// ---------------------------------------------------------------------------------------------

/** The segments the halving recursion makes, written from the definition. */
function segments(lo: number, hi: number, depth = 0): { lo: number; hi: number; depth: number }[] {
  if (lo === hi) return [{ lo, hi, depth }];
  const mid = (lo + hi) >> 1;
  return [{ lo, hi, depth }, ...segments(lo, mid, depth + 1), ...segments(mid + 1, hi, depth + 1)];
}

const rowValues = (snapshot: GridSnapshot, depth: number, lo: number, hi: number): number[] =>
  Array.from({ length: hi - lo + 1 }, (_, k) => Number(snapshot.cells[depth]?.[lo + k] ?? 0));

describe('Merge sort tree', () => {
  it('counts what a scan over the range counts', () => {
    for (const seed of SEEDS) {
      const input = mergeSortTree.generateInput(seed);
      const expected = input.values
        .slice(input.from, input.to + 1)
        .filter((v) => v > input.threshold).length;
      const snapshot = lastOf(mergeSortTree.run(input));
      expect(auxOf(snapshot, 'query').answer, `seed ${seed}`).toBe(expected);
    }
  });

  it('stores every segment sorted, and stores exactly that segment', () => {
    for (const seed of SEEDS) {
      const input = mergeSortTree.generateInput(seed);
      const snapshot = lastOf(mergeSortTree.run(input));
      for (const { lo, hi, depth } of segments(0, input.values.length - 1)) {
        const stored = rowValues(snapshot, depth, lo, hi);
        expect(stored, `seed ${seed}, segment ${lo}-${hi}`).toEqual(
          [...stored].sort((a, b) => a - b),
        );
        expect(
          [...stored].sort((a, b) => a - b),
          `seed ${seed}, segment ${lo}-${hi}`,
        ).toEqual(input.values.slice(lo, hi + 1).sort((a, b) => a - b));
      }
    }
  });

  it('answers from a handful of blocks and a binary search inside each', () => {
    for (const seed of SEEDS) {
      const input = mergeSortTree.generateInput(seed);
      const query = auxOf(lastOf(mergeSortTree.run(input)), 'query');
      const n = input.values.length;
      expect(Number(query.blocks), `seed ${seed}`).toBeGreaterThan(0);
      expect(Number(query.blocks), `seed ${seed}`).toBeLessThanOrEqual(2 * Math.ceil(Math.log2(n)));
      expect(Number(query.probes), `seed ${seed}`).toBeGreaterThan(0);
      // A block of length L costs ceil(log2(L + 1)) probes, never L of them.
      expect(Number(query.probes), `seed ${seed}`).toBeLessThan(n * Math.ceil(Math.log2(n + 1)));
    }
  });

  /** The bound the page argues for only shows if the threshold sits on a value in the range. */
  it('generates a threshold some value in the range equals, and an answer at neither extreme', () => {
    for (const seed of SEEDS) {
      const input = mergeSortTree.generateInput(seed);
      const span = input.values.slice(input.from, input.to + 1);
      expect(span, `seed ${seed}`).toContain(input.threshold);
      const above = span.filter((v) => v > input.threshold).length;
      expect(above, `seed ${seed}`).toBeGreaterThan(0);
      expect(above, `seed ${seed}`).toBeLessThan(span.length);
    }
  });

  /**
   * The closing sentence of the build reports what the tree cost to store. `n` per row is only
   * right when `n` is a power of two: a split whose halves bottom out at different depths leaves
   * the deepest rows partly empty, so the true total is the sum of the segment lengths over the
   * halving recursion — which is also exactly what the reader can count in the grid. Every seed
   * generates `n = 8`, where the two agree, so the sizes the panel also admits are driven by hand.
   */
  it('counts the cells the build actually wrote, not n per level', () => {
    const pool = [5, 42, 79, 26, 63, 10, 91, 33, 17, 58, 2, 70];
    for (let n = 4; n <= pool.length; n++) {
      const values = pool.slice(0, n);
      const nodes = segments(0, n - 1);
      const reference = nodes.reduce((total, { lo, hi }) => total + (hi - lo + 1), 0);
      const levels = 1 + Math.max(...nodes.map(({ depth }) => depth));

      const trace = mergeSortTree.run({
        values,
        from: 1,
        to: n - 2,
        threshold: values[1] ?? 0,
      });
      const built = trace.events.flatMap((event, i) =>
        event.type === 'note' && event.text === 'built'
          ? [{ message: event.message ?? '', i }]
          : [],
      );
      expect(built.length, `n ${n}: one summary per build`).toBe(1);
      for (const { message, i } of built) {
        // The grid as the reader sees it there: one snapshot per event, so the indices agree.
        const snapshot = trace.snapshots[i] ?? trace.initial;
        const filled = snapshot.cells.flat().filter((cell) => cell !== null).length;
        expect(filled, `n ${n}`).toBe(reference);
        expect(snapshot.rows, `n ${n}`).toBe(levels);

        const stated = /holding (\d+) value/.exec(message)?.[1];
        expect(Number(stated), `n ${n}: ${message}`).toBe(reference);
        expect(Number(/(\d+) level/.exec(message)?.[1]), `n ${n}: ${message}`).toBe(levels);
      }
    }
  });

  it('handles a single-index range and a threshold above everything', () => {
    const one = lastOf(mergeSortTree.run({ values: [5, 9, 1, 7], from: 2, to: 2, threshold: 0 }));
    expect(auxOf(one, 'query').answer).toBe(1);
    const none = lastOf(mergeSortTree.run({ values: [5, 9, 1, 7], from: 0, to: 3, threshold: 99 }));
    expect(auxOf(none, 'query').answer).toBe(0);
  });
});

// ---------------------------------------------------------------------------------------------
// Threaded binary tree
// ---------------------------------------------------------------------------------------------

interface PlainNode {
  value: number;
  left: PlainNode | null;
  right: PlainNode | null;
}

function plainBst(values: readonly number[]): PlainNode | null {
  let root: PlainNode | null = null;
  for (const value of values) {
    const fresh: PlainNode = { value, left: null, right: null };
    if (root === null) {
      root = fresh;
      continue;
    }
    let at = root;
    for (;;) {
      const side = value < at.value ? 'left' : 'right';
      const next = at[side];
      if (next === null) {
        at[side] = fresh;
        break;
      }
      at = next;
    }
  }
  return root;
}

function recursiveInorder(node: PlainNode | null): number[] {
  if (node === null) return [];
  return [...recursiveInorder(node.left), node.value, ...recursiveInorder(node.right)];
}

/** Peak depth of the textbook stack walk, so the page's number has something to be wrong about. */
function stackWalkPeak(root: PlainNode | null): number {
  const stack: PlainNode[] = [];
  let node = root;
  let peak = 0;
  while (node !== null || stack.length > 0) {
    while (node !== null) {
      stack.push(node);
      peak = Math.max(peak, stack.length);
      node = node.left;
    }
    const top = stack.pop();
    if (!top) break;
    node = top.right;
  }
  return peak;
}

/** Visit order of each walk: the events before the `clear` are the threaded one. */
function walkOrders(trace: Trace<'graph'>): [number[], number[]] {
  const snapshot = lastOf(trace);
  const split = trace.events.findIndex((e) => e.type === 'clear');
  const first: number[] = [];
  const second: number[] = [];
  trace.events.forEach((event, i) => {
    if (event.type !== 'visit') return;
    const value = Number(snapshot.nodes[event.id]?.label ?? 0);
    (i < split ? first : second).push(value);
  });
  return [first, second];
}

describe('Threaded binary tree', () => {
  it('walks the tree in order with threads, and reaches the same order with a stack', () => {
    for (const seed of SEEDS) {
      const input = threadedTree.generateInput(seed);
      const expected = recursiveInorder(plainBst(input.values));
      const [threaded, stacked] = walkOrders(threadedTree.run(input));
      expect(threaded, `seed ${seed} threaded walk`).toEqual(expected);
      expect(stacked, `seed ${seed} stack walk`).toEqual(expected);
    }
  });

  it('uses no memory beyond its cursor, against a stack walk that needs the height', () => {
    for (const seed of SEEDS) {
      const input = threadedTree.generateInput(seed);
      const cost = auxOf(lastOf(threadedTree.run(input)), 'cost');
      expect(cost['extra cells'], `seed ${seed}`).toBe(0);
      expect(cost['stack peak'], `seed ${seed}`).toBe(stackWalkPeak(plainBst(input.values)));
      expect(Number(cost['stack peak']), `seed ${seed}`).toBeGreaterThan(2);
    }
  });

  it('fills every empty slot but the two ends', () => {
    for (const seed of SEEDS) {
      const input = threadedTree.generateInput(seed);
      const trace = threadedTree.run(input);
      const n = input.values.length;
      expect(auxOf(lastOf(trace), 'cost').threads, `seed ${seed}`).toBe(n - 1);
      // The threads are edges the tree did not have: n - 1 real edges plus n - 1 threads.
      expect(Object.keys(lastOf(trace).edges).length, `seed ${seed}`).toBe(2 * (n - 1));
    }
  });

  it('handles three keys in a chain', () => {
    const trace = threadedTree.run({ values: [3, 2, 1] });
    const [threaded, stacked] = walkOrders(trace);
    expect(threaded).toEqual([1, 2, 3]);
    expect(stacked).toEqual([1, 2, 3]);
    expect(auxOf(lastOf(trace), 'cost')['stack peak']).toBe(3);
  });
});

// ---------------------------------------------------------------------------------------------
// Minimax and alpha-beta
// ---------------------------------------------------------------------------------------------

/** Minimax from the definition, counting the positions it scores. */
function referenceMinimax(
  leaves: readonly number[],
  lo: number,
  hi: number,
  maximising: boolean,
  counter: { n: number },
): number {
  if (lo === hi) {
    counter.n += 1;
    return leaves[lo] ?? 0;
  }
  const mid = (lo + hi) >> 1;
  const a = referenceMinimax(leaves, lo, mid, !maximising, counter);
  const b = referenceMinimax(leaves, mid + 1, hi, !maximising, counter);
  return maximising ? Math.max(a, b) : Math.min(a, b);
}

/** The same search with a window, counting again. Written from the definition, not the page. */
function referenceAlphaBeta(
  leaves: readonly number[],
  lo: number,
  hi: number,
  maximising: boolean,
  alpha: number,
  beta: number,
  counter: { n: number },
): number {
  if (lo === hi) {
    counter.n += 1;
    return leaves[lo] ?? 0;
  }
  const mid = (lo + hi) >> 1;
  let a = alpha;
  let b = beta;
  let best = maximising ? -Infinity : Infinity;
  for (const [from, until] of [
    [lo, mid],
    [mid + 1, hi],
  ] as [number, number][]) {
    const value = referenceAlphaBeta(leaves, from, until, !maximising, a, b, counter);
    if (maximising) {
      best = Math.max(best, value);
      a = Math.max(a, best);
    } else {
      best = Math.min(best, value);
      b = Math.min(b, best);
    }
    if (a >= b) break;
  }
  return best;
}

/** Root value at the end of the first pass: the snapshot just before the trace clears it. */
function minimaxRootValue(trace: Trace<'tree'>): number {
  const split = trace.events.findIndex((e) => e.type === 'clear');
  const snapshot = trace.snapshots[split - 1] ?? trace.initial;
  return Number(snapshot.nodes[snapshot.root ?? '']?.value ?? NaN);
}

describe('Minimax with alpha-beta pruning', () => {
  it('returns the same value with and without pruning, on every seed', () => {
    for (const seed of SEEDS) {
      const input = minimaxAlphaBeta.generateInput(seed);
      const trace = minimaxAlphaBeta.run(input);
      const snapshot = lastOf(trace);
      const expected = referenceMinimax(input.leaves, 0, input.leaves.length - 1, true, { n: 0 });
      expect(minimaxRootValue(trace), `seed ${seed} minimax`).toBe(expected);
      expect(Number(snapshot.nodes[snapshot.root ?? '']?.value), `seed ${seed} alpha-beta`).toBe(
        expected,
      );
      expect(auxOf(snapshot, 'count').value, `seed ${seed}`).toBe(expected);
    }
  });

  it('scores every leaf without pruning and strictly fewer with it', () => {
    for (const seed of SEEDS) {
      const input = minimaxAlphaBeta.generateInput(seed);
      const count = auxOf(lastOf(minimaxAlphaBeta.run(input)), 'count');
      const plain = { n: 0 };
      referenceMinimax(input.leaves, 0, input.leaves.length - 1, true, plain);
      const pruned = { n: 0 };
      referenceAlphaBeta(
        input.leaves,
        0,
        input.leaves.length - 1,
        true,
        -Infinity,
        Infinity,
        pruned,
      );
      expect(count.minimax, `seed ${seed}`).toBe(plain.n);
      expect(count.minimax, `seed ${seed}`).toBe(input.leaves.length);
      expect(count['alpha-beta'], `seed ${seed}`).toBe(pruned.n);
      expect(Number(count['alpha-beta']), `seed ${seed} pruned nothing`).toBeLessThan(plain.n);
    }
  });

  it('mutes the nodes it never scores, and only those', () => {
    for (const seed of [1, 2, 3]) {
      const input = minimaxAlphaBeta.generateInput(seed);
      const snapshot = lastOf(minimaxAlphaBeta.run(input));
      const muted = new Set(snapshot.highlights.find((h) => h.style === 'muted')?.ids ?? []);
      const visited = new Set(snapshot.visited);
      for (const id of muted) expect(visited.has(id), `seed ${seed}`).toBe(false);
      const leaves = Object.values(snapshot.nodes).filter(
        (node) => node.left === null && node.right === null,
      );
      const scored = leaves.filter((node) => visited.has(node.id)).length;
      expect(scored, `seed ${seed}`).toBe(auxOf(snapshot, 'count')['alpha-beta']);
      expect(leaves.length, `seed ${seed}`).toBe(input.leaves.length);
    }
  });

  it('handles two leaves, where there is nothing to prune', () => {
    const snapshot = lastOf(minimaxAlphaBeta.run({ leaves: [3, 8] }));
    expect(Number(snapshot.nodes[snapshot.root ?? '']?.value)).toBe(8);
    expect(auxOf(snapshot, 'count')['alpha-beta']).toBe(2);
  });
});
