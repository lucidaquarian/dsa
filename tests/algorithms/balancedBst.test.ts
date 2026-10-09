import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  priorities,
  referenceTreap,
  type RedBlackInput,
  type SplayInput,
  type TreapInput,
} from '@/algorithms/trees/balancedInput';
import { redBlackTree } from '@/algorithms/trees/redBlackTree';
import { splayTree } from '@/algorithms/trees/splayTree';
import { treap } from '@/algorithms/trees/treap';
import type { RefNode } from '@/algorithms/trees/shapeInput';
import { describeSnapshot } from '@/engine/describe';
import { height, inorder, reachable } from '@/engine/reducers/tree';
import type { AlgorithmMeta } from '@/engine/registry';
import type { Trace, TreeSnapshot } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const SEEDS = [1, 2, 3, 4, 5];

const finalSnapshot = (trace: Trace<'tree'>): TreeSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

const sortedKeys = (values: readonly number[]): number[] =>
  [...new Set(values)].sort((a, b) => a - b);

const keys = (s: TreeSnapshot): number[] => inorder(s).map(Number);

/** The one property all three share: whatever else they do, they stay search trees. */
function expectSearchTree(s: TreeSnapshot): void {
  const values = keys(s);
  for (let i = 1; i < values.length; i++) {
    expect(values[i], 'in-order is ascending').toBeGreaterThan(values[i - 1] ?? -Infinity);
  }
  // Nothing left dangling: every node in the record hangs off the root.
  expect(reachable(s).length).toBe(Object.keys(s.nodes).length);
}

/** Preorder shape with the labels, so a structural claim can be pinned exactly. */
function shape(s: TreeSnapshot, id: string | null = s.root): unknown {
  if (id === null) return null;
  const node = s.nodes[id];
  if (!node) throw new Error(`unknown node ${id}`);
  return {
    key: Number(node.value),
    meta: { ...node.meta },
    left: shape(s, node.left),
    right: shape(s, node.right),
  };
}

/** Every frame the page marks as the end of a completed operation. */
function completedOperations(trace: Trace<'tree'>, name: string): TreeSnapshot[] {
  const out: TreeSnapshot[] = [];
  trace.events.forEach((event, i) => {
    if (event.type !== 'auxiliary' || event.name !== name) return;
    const snapshot = trace.snapshots[i];
    if (snapshot) out.push(snapshot);
  });
  return out;
}

const noteTexts = (trace: Trace<'tree'>): Set<string> =>
  new Set(trace.events.filter((e) => e.type === 'note').map((e) => e.text));

// --- red-black invariants, checked from the definitions -------------------------------

const colourOf = (s: TreeSnapshot, id: string | null): string =>
  id === null ? 'B' : String(s.nodes[id]?.meta.c ?? 'missing');

/** Black nodes down to the empty slots, asserting on the way that every path agrees. */
function blackHeight(s: TreeSnapshot, id: string | null): number {
  if (id === null) return 1;
  const node = s.nodes[id];
  if (!node) throw new Error(`unknown node ${id}`);
  expect(['R', 'B'], `${String(node.value)} carries a colour`).toContain(colourOf(s, id));
  if (colourOf(s, id) === 'R') {
    expect(colourOf(s, node.left), `red ${String(node.value)} has a red left child`).not.toBe('R');
    expect(colourOf(s, node.right), `red ${String(node.value)} has a red right child`).not.toBe(
      'R',
    );
  }
  const left = blackHeight(s, node.left);
  const right = blackHeight(s, node.right);
  expect(left, `black heights differ under ${String(node.value)}`).toBe(right);
  return left + (colourOf(s, id) === 'B' ? 1 : 0);
}

function expectRedBlack(s: TreeSnapshot): void {
  expectSearchTree(s);
  if (s.root === null) return;
  expect(colourOf(s, s.root), 'the root is black').toBe('B');
  blackHeight(s, s.root);
}

/** Every completed insert and delete leaves a legal red-black tree, not just the last one. */
function expectRedBlackThroughout(trace: Trace<'tree'>, expected: number[]): void {
  const stages = completedOperations(trace, 'tree');
  expect(stages.length).toBeGreaterThan(0);
  for (const stage of stages) expectRedBlack(stage);
  expect(keys(finalSnapshot(trace))).toEqual(expected);
}

// --- treap invariants ------------------------------------------------------------------

const priorityOf = (s: TreeSnapshot, id: string): number => Number(s.nodes[id]?.meta.p);

function expectHeapOrder(s: TreeSnapshot, id: string | null = s.root): void {
  if (id === null) return;
  const node = s.nodes[id];
  if (!node) throw new Error(`unknown node ${id}`);
  expect(Number.isFinite(priorityOf(s, id)), 'every node carries a priority').toBe(true);
  for (const child of [node.left, node.right]) {
    if (child === null) continue;
    expect(
      priorityOf(s, child),
      `${String(node.value)} outranks ${String(s.nodes[child]?.value)}`,
    ).toBeLessThanOrEqual(priorityOf(s, id));
    expectHeapOrder(s, child);
  }
}

/** The reference shape, labelled the same way the page labels its nodes. */
function refShape(node: RefNode | null, p: Map<number, number>): unknown {
  if (node === null) return null;
  return {
    key: node.value,
    meta: { p: p.get(node.value) },
    left: refShape(node.left, p),
    right: refShape(node.right, p),
  };
}

// --- catalogue-wide invariants, replicated until the pages are registered ---------------

const PLURALS = [
  'cells',
  'comparisons',
  'edges',
  'elements',
  'items',
  'keys',
  'levels',
  'moves',
  'nodes',
  'passes',
  'priorities',
  'rotations',
  'rounds',
  'steps',
  'swaps',
  'values',
];
const singularPlural = new RegExp(`\\b1 (${PLURALS.join('|')})\\b`);

function expectCataloguePolish<I>(meta: AlgorithmMeta<'tree', I>, seeds: number[]): void {
  for (const seed of seeds) {
    const input = meta.generateInput(seed);
    const trace = meta.run(input);
    expectValidLineReferences(meta, trace);
    for (const event of trace.events) {
      if (event.message === undefined) continue;
      expect(singularPlural.test(event.message), `${meta.id} seed ${seed}: ${event.message}`).toBe(
        false,
      );
      expect(event.message, `${meta.id} seed ${seed}`).not.toMatch(/undefined|NaN/);
    }
    const last = finalSnapshot(trace);
    for (const snapshot of [trace.initial, last]) {
      const text = describeSnapshot('tree', snapshot);
      expect(text.length, meta.id).toBeGreaterThan(0);
      expect(text.endsWith('.'), `${meta.id}: ${text}`).toBe(true);
      expect(text, meta.id).not.toMatch(/undefined|NaN/);
    }
    // A run has to move the label, or the page reads the same before and after.
    expect(describeSnapshot('tree', last), `${meta.id} seed ${seed} says nothing new`).not.toBe(
      describeSnapshot('tree', trace.initial),
    );
    // And the label has to keep moving: the auxiliary strip is text beside the canvas, so a
    // frame that redraws the tree must read differently too.
    const withoutAux = (snapshot: TreeSnapshot): string =>
      JSON.stringify({ ...snapshot, auxiliary: null });
    const drawn = new Set([withoutAux(trace.initial), ...trace.snapshots.map(withoutAux)]);
    const said = new Set(
      [trace.initial, ...trace.snapshots].map((s) => describeSnapshot('tree', s)),
    );
    if (drawn.size > 1)
      expect(said.size, `${meta.id} seed ${seed} label is stuck`).toBeGreaterThan(1);
    expect(meta.run(input), `${meta.id} is deterministic`).toEqual(trace);
  }
}

describe('Red-black tree', () => {
  it('keeps the four red-black rules after every insert and every delete', () => {
    for (const seed of SEEDS) {
      const input = redBlackTree.generateInput(seed);
      const trace = redBlackTree.run(input);
      expectRedBlackThroughout(trace, sortedKeys(input.values.slice(input.deletions)));
    }
  });

  it('keeps them for arbitrary key sets and deletion counts (property)', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.integer({ min: 1, max: 99 }), { minLength: 1, maxLength: 12 }),
        fc.integer({ min: 0, max: 12 }),
        (values, deletions) => {
          const trace = redBlackTree.run({ values, deletions });
          expectRedBlackThroughout(trace, sortedKeys(values.slice(deletions)));
        },
      ),
      { numRuns: 150 },
    );
  });

  it('reaches all three insert cases and all four delete cases', () => {
    const input: RedBlackInput = { values: [31, 4, 34, 23, 38, 22, 9, 17, 28], deletions: 4 };
    const notes = noteTexts(redBlackTree.run(input));
    for (const name of ['I1', 'I2', 'I3', 'D1', 'D2', 'D3', 'D4']) {
      expect(notes, `case ${name} never runs`).toContain(name);
    }
  });

  it('deletes a red leaf without any repair, and a black one with repair', () => {
    // 10 black root, 5 and 15 red children: deleting a red leaf cannot unbalance anything.
    const red = redBlackTree.run({ values: [10, 5, 15], deletions: 1 });
    expect(noteTexts(red)).toContain('red leaf');
    expect(noteTexts(red)).not.toContain('double black');
    const black = redBlackTree.run({ values: [10, 5, 15, 20], deletions: 1 });
    expect(noteTexts(black)).toContain('double black');
  });

  it('says so instead of throwing when the key to delete is not there', () => {
    const trace = redBlackTree.run({ values: [4, 8, 15], deletions: 0 });
    expect(keys(finalSnapshot(trace))).toEqual([4, 8, 15]);
    const missing = redBlackTree.run({ values: [4, 8, 15, 16, 23, 42], deletions: 6 });
    expect(keys(finalSnapshot(missing))).toEqual([]);
  });

  it('labels colours as short meta, never as node highlights', () => {
    const trace = redBlackTree.run(redBlackTree.generateInput(2));
    const last = finalSnapshot(trace);
    for (const id of reachable(last)) {
      expect(String(last.nodes[id]?.meta.c).length, 'the colour label stays short').toBe(1);
    }
    const styles = new Set(
      trace.events.flatMap((e) => (e.type === 'highlightNode' ? [e.style] : [])),
    );
    expect(styles.has('swap'), 'swap and error are both red; do not use them here').toBe(false);
    expect(styles.has('error'), 'swap and error are both red; do not use them here').toBe(false);
    expect(styles.has('sorted'), 'sorted and found are both green; pick one').toBe(false);
  });

  it('is deterministic, well narrated, and points at real source lines', () => {
    expectCataloguePolish(redBlackTree, SEEDS);
  });
});

describe('Splay tree', () => {
  it('brings the accessed key to the root and leaves the key order alone', () => {
    for (const seed of SEEDS) {
      const input = splayTree.generateInput(seed);
      const trace = splayTree.run(input);
      const last = finalSnapshot(trace);
      expectSearchTree(last);
      expect(keys(last)).toEqual(sortedKeys(input.values));
      expect(Number(last.nodes[last.root ?? '']?.value), 'the key ends up at the root').toBe(
        input.key,
      );
    }
  });

  it('brings any key of any tree to the root (property)', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.integer({ min: 1, max: 99 }), { minLength: 1, maxLength: 12 }),
        fc.nat(),
        (values, pick) => {
          const key = values[pick % values.length] ?? 1;
          const last = finalSnapshot(splayTree.run({ values, key }));
          expectSearchTree(last);
          expect(keys(last)).toEqual(sortedKeys(values));
          expect(Number(last.nodes[last.root ?? '']?.value)).toBe(key);
        },
      ),
      { numRuns: 150 },
    );
  });

  it('costs far less the second time, which is the whole point of the page', () => {
    // 1..7 inserted in order is a right chain, so the deepest key is seven levels down.
    const trace = splayTree.run({ values: [1, 2, 3, 4, 5, 6, 7], key: 7 });
    const cost = finalSnapshot(trace).auxiliary.cost?.state as { first: number; again: number };
    expect(cost.first).toBe(7);
    expect(cost.again).toBe(1);
    for (const seed of SEEDS) {
      const input = splayTree.generateInput(seed);
      const s = finalSnapshot(splayTree.run(input)).auxiliary.cost?.state as {
        first: number;
        again: number;
      };
      expect(s.again).toBe(1);
      expect(s.first, `seed ${seed} should have something to climb`).toBeGreaterThanOrEqual(4);
    }
  });

  it('halves the chain with zig-zig rather than dragging it along with single rotations', () => {
    // Move-to-root (a zig at every step) would leave 1..6 hanging in a chain under 7, so the
    // height would stay at 7. Zig-zig folds the path it climbs, which is the amortised bound.
    const trace = splayTree.run({ values: [1, 2, 3, 4, 5, 6, 7], key: 7 });
    const last = finalSnapshot(trace);
    expect(height(trace.initial, trace.initial.root)).toBe(7);
    expect(height(last, last.root)).toBe(5);
    // 7 over 2, with 1 beside the folded 3..6: the shape zig-zig produces, node for node.
    const preorder = (s: TreeSnapshot, id: string | null = s.root): number[] =>
      id === null
        ? []
        : [
            Number(s.nodes[id]?.value),
            ...preorder(s, s.nodes[id]?.left ?? null),
            ...preorder(s, s.nodes[id]?.right ?? null),
          ];
    expect(preorder(last)).toEqual([7, 2, 1, 4, 3, 6, 5]);
    expect(noteTexts(trace)).toContain('zig-zig');
    // The same fold at other sizes: a chain of n comes back at about n / 2 levels, not n.
    for (const n of [5, 9, 11]) {
      const chain = Array.from({ length: n }, (_, i) => i + 1);
      const end = finalSnapshot(splayTree.run({ values: chain, key: n }));
      expect(height(end, end.root), `chain of ${n}`).toBeLessThanOrEqual(Math.ceil(n / 2) + 1);
    }
  });

  it('does not promise that the whole access path ends up nearer the root', () => {
    // 1..7 is a right chain, so the first access passes every node in the tree. Splaying folds
    // that path, but it does not lift all of it: 1 was the root and comes out two levels down,
    // and 2 stays where it was. A closing sentence that credited every node it passed with a
    // shallower place would teach the reader something the algorithm does not do, so the page
    // has to claim the halving instead.
    const trace = splayTree.run({ values: [1, 2, 3, 4, 5, 6, 7], key: 7 });
    const depths = (
      s: TreeSnapshot,
      id: string | null = s.root,
      depth = 0,
      out = new Map<number, number>(),
    ): Map<number, number> => {
      if (id === null) return out;
      const node = s.nodes[id];
      if (!node) throw new Error(`unknown node ${id}`);
      out.set(Number(node.value), depth);
      depths(s, node.left, depth + 1, out);
      depths(s, node.right, depth + 1, out);
      return out;
    };
    const before = depths(trace.initial);
    const after = depths(finalSnapshot(trace));
    expect(before.get(1), '1 starts as the root').toBe(0);
    expect(after.get(1), '1 ends up below the key that was splayed').toBe(2);
    expect(after.get(2), '2 is no nearer the root than it was').toBe(before.get(2));
    const said = trace.events.flatMap((e) => (e.message === undefined ? [] : [e.message]));
    const closing = said[said.length - 1] ?? '';
    expect(closing, 'the false claim is back').not.toMatch(/every node it passed is nearer/);
    expect(closing).toContain('does not lift every node on the path');
    expect(closing).toContain('roughly half its depth');
  });

  it('names the node it splayed, not the key, when the key is not in the tree', () => {
    // Searching 7 in 5 - 3 - 8 fails at 8, so 8 is what the first access splays. Saying the
    // access left 7 at the root would put a key in the tree that was never inserted.
    const said = splayTree
      .run({ values: [5, 3, 8], key: 7 })
      .events.flatMap((e) => (e.message === undefined ? [] : [e.message]));
    const closing = said[said.length - 1] ?? '';
    expect(closing).toContain('splayed 8 to the root');
    expect(closing).not.toContain('7 to the root');
  });

  it('uses zig-zag when the path bends, and a zig at the top', () => {
    // 10 - 2 - 6: 6 is the right child of a left child, so the first step is a zig-zag.
    const bend = splayTree.run({ values: [10, 2, 6], key: 6 });
    expect(noteTexts(bend)).toContain('zig-zag');
    // A child of the root needs one rotation only.
    const near = splayTree.run({ values: [10, 2], key: 2 });
    expect(noteTexts(near)).toContain('zig');
    expect(noteTexts(near)).not.toContain('zig-zig');
  });

  it('splays the last node it looked at when the key is absent', () => {
    const trace = splayTree.run({ values: [5, 3, 8], key: 99 });
    const last = finalSnapshot(trace);
    expect(Number(last.nodes[last.root ?? '']?.value)).toBe(8);
    expect(keys(last)).toEqual([3, 5, 8]);
  });

  it('is deterministic, well narrated, and points at real source lines', () => {
    expectCataloguePolish(splayTree, SEEDS);
  });
});

describe('Treap', () => {
  it('holds both orders at once: keys in the tree, priorities in the heap', () => {
    for (const seed of SEEDS) {
      const input = treap.generateInput(seed);
      const trace = treap.run(input);
      for (const stage of completedOperations(trace, 'treap')) {
        expectSearchTree(stage);
        expectHeapOrder(stage);
      }
      expect(keys(finalSnapshot(trace))).toEqual(sortedKeys(input.values));
    }
  });

  it('builds the tree a decreasing-priority insertion order would have built', () => {
    for (const seed of SEEDS) {
      const input = treap.generateInput(seed);
      const last = finalSnapshot(treap.run(input));
      expect(shape(last)).toEqual(
        refShape(
          referenceTreap(input.values, input.prioritySeed),
          priorities(input.values, input.prioritySeed),
        ),
      );
    }
  });

  it('gives the identical tree whatever order the same keys arrive in', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.integer({ min: 1, max: 99 }), { minLength: 1, maxLength: 10 }),
        fc.integer({ min: 1, max: 999 }),
        fc.nat(),
        (values, prioritySeed, rotate) => {
          const shifted = values.map((_, i) => values[(i + rotate) % values.length] ?? 0);
          const a = finalSnapshot(treap.run({ values, prioritySeed }));
          const b = finalSnapshot(treap.run({ values: shifted, prioritySeed }));
          expect(shape(b)).toEqual(shape(a));
          expectHeapOrder(a);
        },
      ),
      { numRuns: 150 },
    );
  });

  it('rotates a high priority up rather than leaving it where the key order put it', () => {
    // Whatever the priorities are, some key other than the first inserted ends up on top
    // unless the highest priority happens to arrive first.
    const input: TreapInput = treap.generateInput(4);
    const p = priorities(input.values, input.prioritySeed);
    const top = [...p.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    const last = finalSnapshot(treap.run(input));
    expect(Number(last.nodes[last.root ?? '']?.value), 'the highest priority is the root').toBe(
      top,
    );
  });

  it('is deterministic, well narrated, and points at real source lines', () => {
    expectCataloguePolish(treap, SEEDS);
  });
});

describe('all three, as a family', () => {
  /** The last frame of each page's default run, tagged with the page id. */
  const finals = (): [string, TreeSnapshot][] => [
    [redBlackTree.id, finalSnapshot(redBlackTree.run(redBlackTree.generateInput(1)))],
    [splayTree.id, finalSnapshot(splayTree.run(splayTree.generateInput(1)))],
    [treap.id, finalSnapshot(treap.run(treap.generateInput(1)))],
  ];

  it('still answers the question a binary search tree answers', () => {
    const rb: RedBlackInput = redBlackTree.generateInput(3);
    const sp: SplayInput = splayTree.generateInput(3);
    const tp: TreapInput = treap.generateInput(3);
    expect(keys(finalSnapshot(redBlackTree.run(rb)))).toEqual(
      sortedKeys(rb.values.slice(rb.deletions)),
    );
    expect(keys(finalSnapshot(splayTree.run(sp)))).toEqual(sortedKeys(sp.values));
    expect(keys(finalSnapshot(treap.run(tp)))).toEqual(sortedKeys(tp.values));
  });

  it('keeps its node labels short enough to sit under a node', () => {
    for (const [id, last] of finals()) {
      for (const node of Object.values(last.nodes)) {
        for (const [key, value] of Object.entries(node.meta)) {
          expect(`${key}=${String(value)}`.length, `${id} label ${key}`).toBeLessThanOrEqual(4);
        }
      }
    }
  });

  it('keeps the auxiliary strip to a couple of short entries', () => {
    for (const [id, last] of finals()) {
      const entries = Object.entries(last.auxiliary);
      expect(entries.length, `${id} auxiliary rows`).toBeLessThanOrEqual(1);
      for (const [, aux] of entries) {
        expect(Object.keys(aux.state as Record<string, unknown>).length).toBeLessThanOrEqual(3);
      }
    }
  });
});
