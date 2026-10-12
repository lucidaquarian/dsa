import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { bPlusTree } from '@/algorithms/trees/bPlusTree';
import { bTree } from '@/algorithms/trees/bTree';
import {
  buildTree,
  nodeOf,
  readOrder,
  unique,
  type MultiwayTree,
  type MultiwayVariant,
  type ScanInput,
} from '@/algorithms/trees/multiwayInput';
import { twoThreeFourTree } from '@/algorithms/trees/twoThreeFourTree';
import { twoThreeTree } from '@/algorithms/trees/twoThreeTree';
import { describeSnapshot } from '@/engine/describe';
import type { AlgorithmMeta } from '@/engine/registry';
import type { GraphSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const SEEDS = [1, 2, 3, 4, 5];

const finalSnapshot = (trace: Trace<'graph'>): GraphSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

const sortedKeys = (values: readonly number[]): number[] =>
  [...new Set(values)].sort((a, b) => a - b);

// --- the invariants, written from the definition of a multi-way search tree -----------------
//
// None of these walks the tree with the page's own helpers: each one recurses over the raw
// `keys` and `children` arrays, so a broken traversal in the page cannot hide a broken tree.

/** Keys of the subtree under `id`, left to right, taken straight from the arrays. */
function walk(tree: MultiwayTree, id: number): number[] {
  const node = nodeOf(tree, id);
  if (node.children.length === 0) return [...node.keys];
  const out: number[] = [];
  for (let i = 0; i < node.children.length; i++) {
    out.push(...walk(tree, node.children[i] ?? -1));
    const key = node.keys[i];
    if (key !== undefined) out.push(key);
  }
  return out;
}

/** Depth of every leaf, counted from the root. "Balanced" for these trees means one value here. */
function leafDepths(tree: MultiwayTree, id = tree.root, depth = 1, out: number[] = []): number[] {
  const node = nodeOf(tree, id);
  if (node.children.length === 0) out.push(depth);
  else for (const child of node.children) leafDepths(tree, child, depth + 1, out);
  return out;
}

function everyNode(tree: MultiwayTree, id = tree.root, out: number[] = []): number[] {
  out.push(id);
  for (const child of nodeOf(tree, id).children) everyNode(tree, child, out);
  return out;
}

/**
 * The five structural promises of a multi-way search tree, checked on a whole tree:
 * every leaf at one depth, keys in order, occupancy inside the bounds the order sets,
 * one more child than keys, and separators that really do bound the subtrees between them.
 */
function expectMultiway(tree: MultiwayTree, expected: readonly number[]): void {
  const order = tree.order;
  const bplus = tree.variant === 'bplus';
  const keys = bplus
    ? everyNode(tree)
        .filter((id) => nodeOf(tree, id).children.length === 0)
        .flatMap((id) => nodeOf(tree, id).keys)
    : walk(tree, tree.root);

  // In-order is the sorted key set, with nothing lost and nothing invented.
  expect(keys, 'an in-order walk gives the keys in order').toEqual([...expected]);

  // Every leaf at the same depth: the property the whole design is paying for.
  expect(new Set(leafDepths(tree)).size, 'every leaf sits at one depth').toBe(1);

  const internalMin = Math.ceil(order / 2) - 1;
  const leafMin = bplus ? Math.floor(order / 2) : internalMin;
  for (const id of everyNode(tree)) {
    const node = nodeOf(tree, id);
    const leaf = node.children.length === 0;
    expect(node.keys.length, `node ${id} is not over the limit`).toBeLessThanOrEqual(order - 1);
    if (id !== tree.root) {
      expect(node.keys.length, `node ${id} is not under-filled`).toBeGreaterThanOrEqual(
        leaf ? leafMin : internalMin,
      );
    } else if (expected.length > 0) {
      expect(node.keys.length, 'the root holds at least one key').toBeGreaterThanOrEqual(1);
    }
    for (let i = 1; i < node.keys.length; i++) {
      expect(node.keys[i], `node ${id} keeps its keys sorted`).toBeGreaterThan(
        node.keys[i - 1] ?? Infinity,
      );
    }
    if (leaf) continue;

    // One more child than keys, exactly.
    expect(node.children.length, `node ${id} has one child per gap`).toBe(node.keys.length + 1);

    // And the keys either side of a child really do bound everything inside it.
    node.children.forEach((child, i) => {
      const inside = walk(tree, child);
      const low = node.keys[i - 1];
      const high = node.keys[i];
      for (const key of inside) {
        if (low !== undefined) {
          if (bplus)
            expect(key, `${key} is at or above separator ${low}`).toBeGreaterThanOrEqual(low);
          else expect(key, `${key} is above separator ${low}`).toBeGreaterThan(low);
        }
        if (high !== undefined) expect(key, `${key} is below separator ${high}`).toBeLessThan(high);
      }
    });
  }
}

/** The leaves in chain order, following `next` and refusing to loop. */
function chainLeaves(tree: MultiwayTree): number[] {
  const first = everyNode(tree).find((id) => nodeOf(tree, id).children.length === 0);
  const out: number[] = [];
  const seen = new Set<number>();
  let cursor = first ?? null;
  while (cursor !== null && !seen.has(cursor)) {
    seen.add(cursor);
    out.push(cursor);
    cursor = nodeOf(tree, cursor).next;
  }
  return out;
}

/** The B+ promise: internal keys are only copies, and the chain alone reaches every key. */
function expectBPlus(tree: MultiwayTree, expected: readonly number[]): void {
  const leaves = everyNode(tree).filter((id) => nodeOf(tree, id).children.length === 0);
  const inLeaves = new Set(leaves.flatMap((id) => nodeOf(tree, id).keys));
  for (const key of expected) expect(inLeaves.has(key), `${key} lives in a leaf`).toBe(true);
  for (const id of everyNode(tree)) {
    const node = nodeOf(tree, id);
    if (node.children.length === 0) continue;
    for (const key of node.keys) {
      expect(inLeaves.has(key), `separator ${key} is a copy of a leaf key`).toBe(true);
    }
  }
  // Walking the chain, and nothing else, must produce the whole sorted key set.
  const chain = chainLeaves(tree);
  expect(chain.length, 'the chain reaches every leaf').toBe(leaves.length);
  expect(
    chain.flatMap((id) => nodeOf(tree, id).keys),
    'the chain is the sorted key set',
  ).toEqual([...expected]);
}

// --- what the pages narrate ---------------------------------------------------------------

const notesOf = (trace: Trace<'graph'>): string[] =>
  trace.events.flatMap((e) => (e.type === 'note' ? [e.text] : []));

/** Height after each insert, paired with whether that insert narrated a root split. */
function heightPerInsert(trace: Trace<'graph'>): { levels: number; rootSplit: boolean }[] {
  const out: { levels: number; rootSplit: boolean }[] = [];
  let open = false;
  let rootSplit = false;
  for (const event of trace.events) {
    if (event.type === 'note' && event.text === 'insert') {
      open = true;
      rootSplit = false;
    } else if (event.type === 'note' && event.text === 'root split') {
      rootSplit = true;
    } else if (event.type === 'auxiliary' && event.name === 'tree' && open) {
      const state = event.state as { levels: number };
      out.push({ levels: state.levels, rootSplit });
      open = false;
    }
  }
  return out;
}

/** The one claim the row exists to make: only a split that reaches the root adds a level. */
function expectHeightMovesOnlyAtRootSplits(trace: Trace<'graph'>): void {
  const steps = heightPerInsert(trace);
  expect(steps.length, 'every insert reports the height it left behind').toBeGreaterThan(0);
  expect(
    steps.some((s) => s.rootSplit),
    'the default input reaches at least one root split',
  ).toBe(true);
  let previous = 0;
  for (const [i, step] of steps.entries()) {
    if (i > 0) {
      expect(step.levels, `insert ${i} never loses a level`).toBeGreaterThanOrEqual(previous);
      expect(step.levels - previous, `insert ${i} adds at most one level`).toBeLessThanOrEqual(1);
      expect(step.levels > previous, `insert ${i}: height moved iff the root split`).toBe(
        step.rootSplit,
      );
    }
    previous = step.levels;
  }
}

/** Every circle on the canvas carries a key, a fixed position, and a label short enough to read. */
function expectDrawingIsReadable(trace: Trace<'graph'>, keys: readonly number[]): void {
  for (const snapshot of [trace.initial, ...trace.snapshots]) {
    for (const node of Object.values(snapshot.nodes)) {
      expect(node.pos, `${node.id} is placed, so the renderer never runs a force layout`).not.toBe(
        null,
      );
      expect(node.pos?.x ?? 0).toBeGreaterThanOrEqual(0.08);
      expect(node.pos?.x ?? 1).toBeLessThanOrEqual(0.92);
      expect(node.pos?.y ?? 0).toBeGreaterThanOrEqual(0.08);
      expect(node.pos?.y ?? 1).toBeLessThanOrEqual(0.92);
      // A 16px circle with a 12px monospace font holds about four characters.
      expect(node.label.length, `label "${node.label}" fits inside a circle`).toBeLessThanOrEqual(
        4,
      );
      expect(Object.keys(node.meta).length, 'no meta labels to overlap into gibberish').toBe(0);
    }
  }
  const last = finalSnapshot(trace);
  const labels = new Set(Object.values(last.nodes).map((n) => Number(n.label)));
  expect(
    [...labels].sort((a, b) => a - b),
    'every key is drawn',
  ).toEqual([...keys]);
}

// --- catalogue-wide invariants, replicated until the pages are registered -------------------

const PLURALS = [
  'cells',
  'children',
  'comparisons',
  'edges',
  'elements',
  'items',
  'keys',
  'leaves',
  'levels',
  'moves',
  'nodes',
  'passes',
  'rotations',
  'rounds',
  'splits',
  'steps',
  'stretches',
  'swaps',
  'values',
];
const singularPlural = new RegExp(`\\b1 (${PLURALS.join('|')})\\b`);

function expectCataloguePolish<I>(meta: AlgorithmMeta<'graph', I>, seeds: number[]): void {
  for (const seed of seeds) {
    const input = meta.generateInput(seed);
    const trace = meta.run(input);
    expectValidLineReferences(meta, trace);
    for (const event of trace.events) {
      if (event.message === undefined) continue;
      expect(singularPlural.test(event.message), `${meta.id} seed ${seed}: ${event.message}`).toBe(
        false,
      );
      expect(event.message, `${meta.id} seed ${seed}`).not.toMatch(/undefined|NaN|Infinity/);
    }
    const last = finalSnapshot(trace);
    for (const snapshot of [trace.initial, last]) {
      const text = describeSnapshot('graph', snapshot);
      expect(text.length, meta.id).toBeGreaterThan(0);
      expect(text.endsWith('.'), `${meta.id}: ${text}`).toBe(true);
      expect(text, meta.id).not.toMatch(/undefined|NaN/);
    }
    expect(describeSnapshot('graph', last), `${meta.id} seed ${seed} says nothing new`).not.toBe(
      describeSnapshot('graph', trace.initial),
    );
    const withoutAux = (snapshot: GraphSnapshot): string =>
      JSON.stringify({ ...snapshot, auxiliary: null });
    const drawn = new Set([trace.initial, ...trace.snapshots].map(withoutAux));
    const said = new Set(
      [trace.initial, ...trace.snapshots].map((s) => describeSnapshot('graph', s)),
    );
    if (drawn.size > 1)
      expect(said.size, `${meta.id} seed ${seed} label is stuck`).toBeGreaterThan(1);
    expect(meta.run(input), `${meta.id} is deterministic`).toEqual(trace);
    // `found` and `sorted` are two greens, `swap` and `error` two reds: a page using both of a
    // pair reads as one colour.
    const styles = new Set(
      trace.events.flatMap((e) => (e.type === 'highlightNode' ? [e.style] : [])),
    );
    expect(styles.has('sorted'), `${meta.id} uses both greens`).toBe(false);
    expect(styles.has('swap'), `${meta.id} uses both reds`).toBe(false);
  }
}

// --- the pages ------------------------------------------------------------------------------

interface Page {
  meta: AlgorithmMeta<'graph', { values: number[] }>;
  order: number;
  variant: MultiwayVariant;
}

const pages: Page[] = [
  { meta: twoThreeTree, order: 3, variant: 'btree' },
  { meta: twoThreeFourTree, order: 4, variant: 'btree' },
  { meta: bTree, order: 5, variant: 'btree' },
  { meta: bPlusTree, order: 4, variant: 'bplus' },
];

describe.each(pages)('$meta.id', ({ meta, order, variant }) => {
  it('builds a legal multi-way tree with every leaf at the same depth', () => {
    for (const seed of SEEDS) {
      const { values } = meta.generateInput(seed);
      expectMultiway(buildTree(values, order, variant), sortedKeys(values));
    }
  });

  it('stays legal for any key set and any order (property)', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.integer({ min: 1, max: 99 }), { minLength: 1, maxLength: 40 }),
        fc.integer({ min: 3, max: 7 }),
        (values, m) => {
          expectMultiway(buildTree(values, m, variant), sortedKeys(values));
        },
      ),
      { numRuns: 200 },
    );
  });

  it('grows a level only on the insert it calls a root split', () => {
    for (const seed of SEEDS) expectHeightMovesOnlyAtRootSplits(meta.run(meta.generateInput(seed)));
  });

  it('splits without reaching the root as well, so the default shows both cases', () => {
    for (let seed = 0; seed < 8; seed++) {
      const notes = notesOf(meta.run(meta.generateInput(seed)));
      const roots = notes.filter((n) => n === 'root split').length;
      const inserts = notes.filter((n) => n === 'insert').length;
      expect(roots, `seed ${seed} splits the root`).toBeGreaterThanOrEqual(1);
      expect(inserts, `seed ${seed} inserts every key`).toBeGreaterThan(roots);
      // Height moved once per root split, and the tree ended taller than a single leaf.
      const steps = heightPerInsert(meta.run(meta.generateInput(seed)));
      expect(steps[steps.length - 1]?.levels).toBe(roots + 1);
      expect(
        steps.filter((s) => !s.rootSplit).length,
        `seed ${seed} has quiet inserts`,
      ).toBeGreaterThan(0);
    }
  });

  it('draws one placed, short-labelled circle per key', () => {
    for (const seed of SEEDS) {
      const input = meta.generateInput(seed);
      expectDrawingIsReadable(meta.run(input), sortedKeys(input.values));
    }
  });

  it('ties the keys of a node together instead of writing them in one circle', () => {
    const input = meta.generateInput(2);
    const last = finalSnapshot(meta.run(input));
    const spine = last.edgeHighlights.find((h) => h.style === 'visited');
    expect(spine, 'the spine group exists').toBeDefined();
    expect(
      spine?.ids.length,
      'some node holds more than one key, and it is drawn joined',
    ).toBeGreaterThan(0);
  });

  it('is deterministic, well narrated, and points at real source lines', () => {
    expectCataloguePolish(meta, SEEDS);
  });
});

describe('2-3 tree', () => {
  it('holds one or two keys per node and two or three children', () => {
    for (const seed of SEEDS) {
      const tree = buildTree(twoThreeTree.generateInput(seed).values, 3, 'btree');
      for (const id of everyNode(tree)) {
        const node = nodeOf(tree, id);
        expect([1, 2]).toContain(node.keys.length);
        if (node.children.length > 0) expect([2, 3]).toContain(node.children.length);
      }
    }
  });

  it('splits at the median: 1, 2, 3 becomes 1 and 3 under 2', () => {
    const tree = buildTree([1, 2, 3], 3, 'btree');
    expect(nodeOf(tree, tree.root).keys).toEqual([2]);
    expect(nodeOf(tree, tree.root).children.map((id) => nodeOf(tree, id).keys)).toEqual([[1], [3]]);
    expect(leafDepths(tree)).toEqual([2, 2]);
  });

  it('reaches three levels from nine keys, however they arrive', () => {
    const keys = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    expect(leafDepths(buildTree(keys, 3, 'btree'))[0]).toBe(3);
    expect(leafDepths(buildTree([...keys].reverse(), 3, 'btree'))[0]).toBe(3);
  });
});

describe('2-3-4 tree', () => {
  it('holds up to three keys, and splits the moment a fourth arrives', () => {
    const tree = buildTree([10, 20, 30], 4, 'btree');
    expect(nodeOf(tree, tree.root).keys).toEqual([10, 20, 30]);
    expect(leafDepths(tree)).toEqual([1]);
    const split = buildTree([10, 20, 30, 40], 4, 'btree');
    expect(nodeOf(split, split.root).keys).toEqual([20]);
    expect(nodeOf(split, split.root).children.map((id) => nodeOf(split, id).keys)).toEqual([
      [10],
      [30, 40],
    ]);
  });

  it('never lets a fourth key sit in a node once the insert is over', () => {
    for (const seed of SEEDS) {
      const tree = buildTree(twoThreeFourTree.generateInput(seed).values, 4, 'btree');
      for (const id of everyNode(tree)) expect(nodeOf(tree, id).keys.length).toBeLessThanOrEqual(3);
    }
  });
});

// --- the occupancy bounds the B-tree page states above every insert ------------------------

/** The orders the B-tree page's select offers; `readOrder` falls back to 5 for anything else. */
const B_TREE_ORDERS = ['4', '5', '6'];

/** The header the page repeats above every insert: the one place it states the order's bounds. */
const insertHeader = (trace: Trace<'graph'>): string =>
  trace.events.find((e) => (e.message ?? '').startsWith('Insert '))?.message ?? '';

describe('B-tree occupancy bounds', () => {
  it('holds the minimum against every node but the root, which sits below it mid-run', () => {
    // Computed from the definition rather than read off the page. A split with no parent builds
    // the new root out of one lifted median, so the root holds a single key the instant the tree
    // gains a level — and none at all before the first key arrives. Both halves of a split, by
    // contrast, are born at or above the minimum and can only grow. The finished tree hides all
    // of this: every default seed ends with a three-key root, so the smallest occupancy has to be
    // taken across the whole run, prefix by prefix.
    for (const seed of SEEDS) {
      const input: ScanInput = bTree.generateInput(seed);
      const order = readOrder(input.order, B_TREE_ORDERS, 5);
      const minKeys = Math.ceil(order / 2) - 1;
      const keys = unique(input.values);
      let leastRoot = Infinity;
      let leastOther = Infinity;
      for (let n = 1; n <= keys.length; n++) {
        const tree = buildTree(keys.slice(0, n), order, 'btree');
        for (const id of everyNode(tree)) {
          const held = nodeOf(tree, id).keys.length;
          if (id === tree.root) leastRoot = Math.min(leastRoot, held);
          else leastOther = Math.min(leastOther, held);
        }
      }
      expect(
        leastOther,
        `seed ${seed}: no node but the root ever sits under the minimum`,
      ).toBeGreaterThanOrEqual(minKeys);
      expect(leastRoot, `seed ${seed}: the root holds one key the moment it splits`).toBe(1);
      if (minKeys > 1) {
        expect(
          leastRoot,
          `seed ${seed}: the root goes under the minimum, so the exemption is load-bearing`,
        ).toBeLessThan(minKeys);
      }
    }
  });

  it('scopes that minimum to the non-root nodes in the insert header', () => {
    // The claim is a sentence, so this half can only be a wording check — keyed off the bound
    // computed above, never off a fixed string.
    for (const seed of SEEDS) {
      const input: ScanInput = bTree.generateInput(seed);
      const order = readOrder(input.order, B_TREE_ORDERS, 5);
      const minKeys = Math.ceil(order / 2) - 1;
      const bound = new RegExp(`at least ${minKeys} keys?`);
      const header = insertHeader(bTree.run(input));

      expect(header, `seed ${seed}: the header still teaches the lower bound`).toMatch(bound);
      // ... and the clause stating it names the root as the exception. The header once put the
      // bound on "a node", with no exception, which the page's own next line then contradicted:
      // "1 key here (74) means 2 children to choose from".
      const clause = header.split(',').find((part) => bound.test(part)) ?? '';
      expect(clause, `seed ${seed}: the lower bound exempts the root`).toMatch(/\broot\b/);
      expect(header, `seed ${seed}: the lower bound is not asserted of "a node"`).not.toMatch(
        new RegExp(`a node holds[^,]*at least ${minKeys} keys?`),
      );
    }
  });
});

// --- the range scans, which is what the B-tree / B+ tree row is for -------------------------

const scanState = (trace: Trace<'graph'>): { hits: number; nodes: number } => {
  const state = finalSnapshot(trace).auxiliary.scan?.state;
  if (state === undefined) throw new Error('the page reported no scan');
  return state as { hits: number; nodes: number };
};

/** Keys the scan should report, from the definition of a closed range. */
const inRange = (values: readonly number[], lo: number, hi: number): number[] =>
  sortedKeys(values).filter((k) => k >= lo && k <= hi);

describe('B-tree range scan', () => {
  it('reports every key in the range, and pays for the internal nodes on the way', () => {
    for (const seed of SEEDS) {
      const input: ScanInput = bTree.generateInput(seed);
      const trace = bTree.run(input);
      const lo = Math.min(input.from, input.to);
      const hi = Math.max(input.from, input.to);
      const expected = inRange(input.values, lo, hi);
      expect(scanState(trace).hits, `seed ${seed}`).toBe(expected.length);
      expect(expected.length, 'the default range is worth scanning').toBeGreaterThan(2);

      // The count of nodes read, recomputed here from the definition of the pruned in-order
      // walk. An answer-only check would pass a scan that read the whole tree.
      const tree = buildTree(input.values, 5, 'btree');
      const count = (id: number): number => {
        const node = nodeOf(tree, id);
        let total = 1;
        for (let i = 0; i < node.children.length; i++) {
          const low = i === 0 ? -Infinity : (node.keys[i - 1] ?? -Infinity);
          const high = i === node.keys.length ? Infinity : (node.keys[i] ?? Infinity);
          if (low <= hi && high >= lo) total += count(node.children[i] ?? id);
        }
        return total;
      };
      expect(scanState(trace).nodes, `seed ${seed} node count`).toBe(count(tree.root));

      // Every finished subtree costs a climb back to the node above it: that is the cost the
      // B+ tree removes, and it has to be visible here or the contrast is a claim, not a fact.
      const climbs = trace.events.filter(
        (e) => typeof e.message === 'string' && e.message.startsWith('Back up into'),
      ).length;
      expect(climbs, `seed ${seed} climbs back up`).toBe(count(tree.root) - 1);
    }
  });
});

describe('B+ tree', () => {
  it('keeps the data in the leaves, the separators above, and the chain in order', () => {
    for (const seed of SEEDS) {
      const { values } = bPlusTree.generateInput(seed);
      const tree = buildTree(values, 4, 'bplus');
      expectMultiway(tree, sortedKeys(values));
      expectBPlus(tree, sortedKeys(values));
    }
  });

  it('reaches every key through the chain alone, for any key set (property)', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.integer({ min: 1, max: 99 }), { minLength: 1, maxLength: 40 }),
        fc.integer({ min: 3, max: 7 }),
        (values, m) => {
          expectBPlus(buildTree(values, m, 'bplus'), sortedKeys(values));
        },
      ),
      { numRuns: 200 },
    );
  });

  it('scans the range by walking the chain, not by descending again', () => {
    for (const seed of SEEDS) {
      const input: ScanInput = bPlusTree.generateInput(seed);
      const trace = bPlusTree.run(input);
      const lo = Math.min(input.from, input.to);
      const hi = Math.max(input.from, input.to);
      const expected = inRange(input.values, lo, hi);
      expect(scanState(trace).hits, `seed ${seed}`).toBe(expected.length);
      expect(expected.length, 'the default range is worth scanning').toBeGreaterThan(2);

      // Recomputed here by walking the chain from the leaf that holds `lo`: the descent costs
      // one node per level above the leaves, and after that only leaves are read.
      const tree = buildTree(input.values, 4, 'bplus');
      let levels = 0;
      let cursor = tree.root;
      while (nodeOf(tree, cursor).children.length > 0) {
        const node = nodeOf(tree, cursor);
        let i = 0;
        while (i < node.keys.length && lo >= (node.keys[i] ?? Infinity)) i += 1;
        cursor = node.children[i] ?? cursor;
        levels += 1;
      }
      let leaves = 0;
      let done = false;
      let leaf: number | null = cursor;
      while (leaf !== null && !done) {
        leaves += 1;
        for (const key of nodeOf(tree, leaf).keys) if (key > hi) done = true;
        leaf = done ? null : nodeOf(tree, leaf).next;
      }
      expect(scanState(trace).nodes, `seed ${seed} reads the descent plus the leaves`).toBe(
        levels + leaves,
      );

      // And the chain links it followed are drawn, one fewer than the leaves it read.
      const followed = finalSnapshot(trace).edgeHighlights.find((h) => h.style === 'active');
      expect(followed?.ids.length ?? 0, `seed ${seed} chain links followed`).toBe(leaves - 1);
      for (const id of followed?.ids ?? []) expect(id.startsWith('ch:')).toBe(true);
    }
  });

  it('spans more than one leaf on every default input, or the chain proves nothing', () => {
    for (let seed = 0; seed < 8; seed++) {
      const input = bPlusTree.generateInput(seed);
      const followed = finalSnapshot(bPlusTree.run(input)).edgeHighlights.find(
        (h) => h.style === 'active',
      );
      expect(followed?.ids.length ?? 0, `seed ${seed}`).toBeGreaterThanOrEqual(1);
    }
  });

  it('copies a leaf separator upward and moves an internal one', () => {
    // Order 4: the leaf 10 20 30 40 splits at index 2, so 30 is copied and stays in the right leaf.
    const tree = buildTree([10, 20, 30, 40], 4, 'bplus');
    expect(nodeOf(tree, tree.root).keys).toEqual([30]);
    expect(nodeOf(tree, tree.root).children.map((id) => nodeOf(tree, id).keys)).toEqual([
      [10, 20],
      [30, 40],
    ]);
    // Every separator is still present below it, which is what "the data lives in the leaves" means.
    expectBPlus(tree, [10, 20, 30, 40]);
  });
});

describe('every page', () => {
  it('says something different at the end from what it said at the start', () => {
    for (const { meta } of pages) {
      const trace = meta.run(meta.generateInput(3));
      expect(describeSnapshot('graph', finalSnapshot(trace))).not.toBe(
        describeSnapshot('graph', trace.initial),
      );
    }
  });

  it('leaves no probe colour competing with the answer on the last frame', () => {
    for (const { meta } of pages) {
      const last = finalSnapshot(meta.run(meta.generateInput(3)));
      for (const style of ['compare', 'error', 'active']) {
        const group = last.highlights.find((h) => h.style === style);
        expect(group?.ids.length ?? 0, `${meta.id} still shows ${style}`).toBe(0);
      }
    }
  });

  it('handles an empty key list and a single key without throwing', () => {
    for (const { meta } of pages) {
      expect(() => meta.run({ ...meta.generateInput(1), values: [] })).not.toThrow();
      const one = meta.run({ ...meta.generateInput(1), values: [42] });
      expect(Object.values(finalSnapshot(one).nodes).map((n) => n.label)).toEqual(['42']);
    }
  });
});
