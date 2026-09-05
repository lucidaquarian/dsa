import { describe, expect, it } from 'vitest';
import { fenwickTree } from '@/algorithms/trees/fenwickTree';
import {
  lazyShape,
  referencePrefixSum,
  referenceRangeAdd,
  referenceRangeSum,
} from '@/algorithms/trees/segmentInput';
import { segmentTree } from '@/algorithms/trees/segmentTree';
import { segmentTreeLazy } from '@/algorithms/trees/segmentTreeLazy';
import { describeSnapshot } from '@/engine/describe';
import type { AlgorithmMeta } from '@/engine/registry';
import type { ArraySnapshot, Trace, TracedKind, TreeSnapshot } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const SEEDS = [1, 2, 3, 4, 5];

const lastOf = <K extends TracedKind>(trace: Trace<K>) => trace.snapshots.at(-1) ?? trace.initial;

/** The snapshot just after the step whose narration contains `needle`. */
function snapshotAfter<K extends TracedKind>(trace: Trace<K>, needle: string) {
  const index = trace.events.findIndex((e) => (e.message ?? '').includes(needle));
  expect(index, `no step narrated "${needle}"`).toBeGreaterThanOrEqual(0);
  return trace.snapshots[index] ?? trace.initial;
}

function auxOf(
  auxiliary: Record<string, { state: unknown }>,
  name: string,
): Record<string, unknown> {
  const state = auxiliary[name]?.state;
  expect(state, `auxiliary ${name}`).toBeTruthy();
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
}

/** Ids carrying a highlight of one style, in the snapshot's own order. */
const styled = (snapshot: TreeSnapshot, style: string): string[] =>
  snapshot.highlights.filter((h) => h.style === style).flatMap((h) => h.ids);

/** The inclusive span a node's `r` label names, read back off the picture. */
function metaSpan(snapshot: TreeSnapshot, id: string): [number, number] {
  const raw = String(snapshot.nodes[id]?.meta.r ?? '');
  const parts = raw.split('–').map(Number);
  const lo = parts[0] ?? Number.NaN;
  return [lo, parts[1] ?? lo];
}

/** Spans sorted and checked to cover `from..to` exactly once each: no gap, no double count. */
function expectTiles(spans: [number, number][], from: number, to: number, what: string): void {
  const sorted = [...spans].sort((a, b) => a[0] - b[0]);
  let at = from;
  for (const [lo, hi] of sorted) {
    expect(lo, `${what}: gap or overlap at ${lo}`).toBe(at);
    at = hi + 1;
  }
  expect(at, `${what}: does not reach ${to}`).toBe(to + 1);
}

/**
 * The two catalogue-wide invariants a new page most often trips, checked here because the
 * engine suite only sees a page once it is registered.
 */
function expectPageInvariants<I>(meta: AlgorithmMeta<TracedKind, I>): void {
  const trace = meta.run(meta.generateInput(3));
  expect(
    describeSnapshot(trace.structure, lastOf(trace)),
    `${meta.id} says the same thing at both ends`,
  ).not.toBe(describeSnapshot(trace.structure, trace.initial));
  for (const snapshot of [trace.initial, lastOf(trace)]) {
    const text = describeSnapshot(trace.structure, snapshot);
    expect(text.endsWith('.'), `${meta.id}: ${text}`).toBe(true);
    expect(text, meta.id).not.toMatch(/undefined|NaN/);
  }
  const singular = /\b1 (cells|edges|levels|nodes|steps|values)\b/;
  for (const seed of SEEDS) {
    for (const event of meta.run(meta.generateInput(seed)).events) {
      const message = event.message ?? '';
      expect(singular.test(message), `${meta.id}: ${message}`).toBe(false);
    }
  }
}

describe('Segment tree', () => {
  it('answers each range query with the sum a plain loop over the updated array gives', () => {
    for (const seed of SEEDS) {
      const input = segmentTree.generateInput(seed);
      const trace = segmentTree.run(input);
      const after = input.values.map((v, i) => (i === input.updateIndex ? input.updateValue : v));
      const query = auxOf(lastOf(trace).auxiliary, 'query');
      expect(query.answer, `seed ${seed}`).toBe(
        referenceRangeSum(after, input.queryFrom, input.queryTo),
      );
      // The root is the sum of everything, so it also pins the rebuild on the way back up.
      const root = lastOf(trace).root ?? '';
      expect(Number(lastOf(trace).nodes[root]?.value), `seed ${seed} root`).toBe(
        referenceRangeSum(after, 0, after.length - 1),
      );
    }
  });

  it('leaves the leaves reading as the updated array', () => {
    const input = segmentTree.generateInput(2);
    const last = lastOf(segmentTree.run(input));
    const leaves = Object.values(last.nodes)
      .filter((node) => node.left === null && node.right === null)
      .map((node) => [metaSpan(last, node.id)[0], Number(node.value)] as const)
      .sort((a, b) => a[0] - b[0])
      .map(([, value]) => value);
    expect(leaves).toEqual(
      input.values.map((v, i) => (i === input.updateIndex ? input.updateValue : v)),
    );
  });

  it('rewrites one node per level on a point update and no more', () => {
    for (const seed of SEEDS) {
      const input = segmentTree.generateInput(seed);
      const n = input.values.length;
      const update = auxOf(lastOf(segmentTree.run(input)).auxiliary, 'update');
      // Depth of the leaf holding the index, counted by halving the span the same way the
      // definition does — the rewritten nodes are exactly that root-to-leaf path.
      let lo = 0;
      let hi = n - 1;
      let depth = 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (input.updateIndex <= mid) hi = mid;
        else lo = mid + 1;
        depth++;
      }
      expect(update['nodes rewritten'], `seed ${seed}`).toBe(depth);
      expect(update['nodes left alone'], `seed ${seed}`).toBe(2 * n - 1 - depth);
    }
  });

  it('shows the query taking a set of nodes that tiles the range exactly', () => {
    for (const seed of SEEDS) {
      const input = segmentTree.generateInput(seed);
      const last = lastOf(segmentTree.run(input));
      const taken = styled(last, 'found').map((id) => metaSpan(last, id));
      expectTiles(taken, input.queryFrom, input.queryTo, `seed ${seed}`);
      // Two per level at most is the bound the page claims; a tiling alone would not catch a
      // walk that opened every node down to the leaves.
      expect(taken.length, `seed ${seed}`).toBeLessThanOrEqual(
        2 * Math.ceil(Math.log2(input.values.length)),
      );
    }
  });

  it('references executable lines, is deterministic, and keeps the catalogue invariants', () => {
    const input = segmentTree.generateInput(4);
    const trace = segmentTree.run(input);
    expectValidLineReferences(segmentTree, trace);
    expect(JSON.stringify(segmentTree.run(input).events)).toBe(JSON.stringify(trace.events));
    expectPageInvariants(segmentTree);
  });
});

describe('Segment tree with lazy propagation', () => {
  it('answers the query as if every value in the range really had been raised', () => {
    for (const seed of SEEDS) {
      const input = segmentTreeLazy.generateInput(seed);
      const raised = referenceRangeAdd(
        input.values,
        input.updateFrom,
        input.updateTo,
        input.addend,
      );
      const aux = auxOf(lastOf(segmentTreeLazy.run(input)).auxiliary, 'lazy');
      expect(aux.answer, `seed ${seed}`).toBe(
        referenceRangeSum(raised, input.queryFrom, input.queryTo),
      );
    }
  });

  it('leaves stale leaves behind: the range update stops above them', () => {
    for (const seed of SEEDS) {
      const input = segmentTreeLazy.generateInput(seed);
      const trace = segmentTreeLazy.run(input);
      const afterUpdate = snapshotAfter(trace, 'The range update is finished');
      const stale = Object.values(afterUpdate.nodes).filter((node) => {
        if (node.left !== null || node.right !== null) return false;
        const index = metaSpan(afterUpdate, node.id)[0];
        return (
          index >= input.updateFrom &&
          index <= input.updateTo &&
          Number(node.value) === (input.values[index] ?? 0)
        );
      });
      expect(stale.length, `seed ${seed}: nothing was left lazy`).toBeGreaterThan(0);
      expect(styled(afterUpdate, 'swap').length, `seed ${seed}: no tag parked`).toBeGreaterThan(0);
    }
  });

  /**
   * Counting the work, not the answer. A page that quietly walked to the leaves on the update,
   * or that descended without paying the tag, would still print the right number here; only
   * the counts catch it.
   */
  it('pushes tags down only when a query opens a tagged node, and no more often', () => {
    for (const seed of SEEDS) {
      const input = segmentTreeLazy.generateInput(seed);
      const n = input.values.length;
      const shape = lazyShape(n, input.updateFrom, input.updateTo, input.queryFrom, input.queryTo);
      const aux = auxOf(lastOf(segmentTreeLazy.run(input)).auxiliary, 'lazy');
      expect(shape.pushes, `seed ${seed}: input shows no push at all`).toBeGreaterThan(0);
      expect(aux['tags pushed down'], `seed ${seed}`).toBe(shape.pushes);
      expect(aux['nodes the update tagged'], `seed ${seed}`).toBe(shape.tagged);
      // A logarithmic walk, not a sweep: both operations stay well under the whole tree.
      expect(Number(aux['nodes read by the query']), `seed ${seed}`).toBeLessThan(2 * n - 1);
    }
  });

  it('references executable lines, is deterministic, and keeps the catalogue invariants', () => {
    const input = segmentTreeLazy.generateInput(4);
    const trace = segmentTreeLazy.run(input);
    expectValidLineReferences(segmentTreeLazy, trace);
    expect(JSON.stringify(segmentTreeLazy.run(input).events)).toBe(JSON.stringify(trace.events));
    expectPageInvariants(segmentTreeLazy);
  });
});

describe('Fenwick tree', () => {
  const arrayPanel = (snapshot: { panels: { name: string; state: unknown }[] }): ArraySnapshot => {
    const panel = snapshot.panels.find((p) => p.name === 'tree');
    if (!panel) throw new Error('no array panel');
    return panel.state as ArraySnapshot;
  };
  const cells = (snapshot: { panels: { name: string; state: unknown }[] }): number[] =>
    arrayPanel(snapshot).elements.map((e) => e.value);

  it('answers the prefix sum a plain loop over the updated array gives', () => {
    for (const seed of SEEDS) {
      const input = fenwickTree.generateInput(seed);
      const after = input.values.map((v, i) => (i === input.updateIndex - 1 ? v + input.delta : v));
      const aux = auxOf(lastOf(fenwickTree.run(input)).auxiliary, 'prefix');
      expect(aux.answer, `seed ${seed}`).toBe(referencePrefixSum(after, input.prefixTo));
    }
  });

  it('builds cells that each hold their own block of the original array', () => {
    for (const seed of SEEDS) {
      const input = fenwickTree.generateInput(seed);
      const built = cells(snapshotAfter(fenwickTree.run(input), 'The array is now a Fenwick tree'));
      expect(built[0], `seed ${seed}`).toBe(0);
      for (let i = 1; i < built.length; i++) {
        const lsb = i & -i;
        // Block of `i` is the lsb values ending at i, in the one-based array: i-lsb+1 .. i.
        expect(built[i], `seed ${seed} cell ${i}`).toBe(
          referenceRangeSum(input.values, i - lsb, i - 1),
        );
      }
    }
  });

  it('walks up by i += i & -i on update and down by i -= i & -i on the query', () => {
    for (const seed of SEEDS) {
      const input = fenwickTree.generateInput(seed);
      const n = input.values.length;
      const last = lastOf(fenwickTree.run(input));
      const climb: number[] = [];
      for (let i = input.updateIndex; i <= n; i += i & -i) climb.push(i);
      expect(auxOf(last.auxiliary, 'update')['cells rewritten'], `seed ${seed}`).toBe(
        climb.join(' → '),
      );
      const descent: number[] = [];
      for (let i = input.prefixTo; i > 0; i -= i & -i) descent.push(i);
      expect(auxOf(last.auxiliary, 'prefix')['cells read'], `seed ${seed}`).toBe(descent.length);
      // The blocks drawn over the array are exactly the prefix, tiled once.
      const spans = Object.values(arrayPanel(last).ranges).map(
        ([from, to]) => [from, to] as [number, number],
      );
      expectTiles(spans, 1, input.prefixTo, `seed ${seed}`);
    }
  });

  it('shows both views at once, the array and the implicit tree', () => {
    const trace = fenwickTree.run(fenwickTree.generateInput(1));
    const panels = trace.initial.panels;
    expect(panels.map((p) => p.kind)).toEqual(['graph', 'array']);
    const graph = panels[0]?.state as { nodes: Record<string, { meta: Record<string, unknown> }> };
    // Every node carries the block it is responsible for; that label is what makes the
    // two panels one picture rather than two.
    for (const node of Object.values(graph.nodes)) expect(node.meta.r).toBeDefined();
  });

  it('references executable lines, is deterministic, and keeps the catalogue invariants', () => {
    const input = fenwickTree.generateInput(4);
    const trace = fenwickTree.run(input);
    expectValidLineReferences(fenwickTree, trace);
    expect(JSON.stringify(fenwickTree.run(input).events)).toBe(JSON.stringify(trace.events));
    expectPageInvariants(fenwickTree);
  });
});
