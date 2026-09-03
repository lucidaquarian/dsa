import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { boruvka } from '@/algorithms/graphs/boruvka';
import { generateGraph, PRESETS, type GraphKind } from '@/algorithms/graphs/generate';
import { kruskal } from '@/algorithms/graphs/kruskal';
import { Dsu } from '@/algorithms/graphs/mstShared';
import { prim } from '@/algorithms/graphs/prim';
import { generateUfOps, parseUfOps, unionFind } from '@/algorithms/graphs/unionFind';
import type { GraphSpec } from '@/engine/reducers/graph';
import type { GraphSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = (trace: Trace<'graph'>): GraphSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

function refMstWeight(spec: GraphSpec): number {
  const dsu = new Dsu(spec.nodes.map((n) => n.id));
  const edges = [...spec.edges].sort((a, b) => (a.weight ?? 1) - (b.weight ?? 1));
  let total = 0;
  for (const e of edges) if (dsu.union(e.from, e.to)) total += e.weight ?? 1;
  return total;
}

function foundEdges(s: GraphSnapshot): string[] {
  return s.edgeHighlights.find((h) => h.style === 'found')?.ids ?? [];
}

function expectSpanningTree(spec: GraphSpec, s: GraphSnapshot) {
  const ids = foundEdges(s);
  expect(ids).toHaveLength(spec.nodes.length - 1);
  const dsu = new Dsu(spec.nodes.map((n) => n.id));
  for (const id of ids) {
    const e = s.edges[id];
    if (!e) throw new Error('missing edge');
    expect(dsu.union(e.from, e.to)).toBe(true);
  }
  const total = ids.reduce((sum, id) => sum + (s.edges[id]?.weight ?? 1), 0);
  expect((s.auxiliary.mst?.state as { total: number }).total).toBe(total);
  expect(total).toBe(refMstWeight(spec));
}

const seed = fc.integer({ min: 1, max: 5000 });
const size = fc.integer({ min: 2, max: 10 });
const graphOf = (kinds: GraphKind[]) =>
  fc
    .tuple(seed, size, fc.constantFrom(...kinds))
    .map(([sd, n, k]) => generateGraph(k, sd, n, { weighted: true }));

describe.each([
  { meta: kruskal, kinds: ['connected', 'complete', 'tree'] as GraphKind[] },
  { meta: prim, kinds: ['connected', 'complete', 'tree'] as GraphKind[] },
  { meta: boruvka, kinds: ['connected', 'complete'] as GraphKind[] },
])('$meta.name', ({ meta, kinds }) => {
  it('produces a spanning tree of minimum total weight on 100 seeded graphs', () => {
    fc.assert(
      fc.property(graphOf(kinds), (graph) => {
        const s = last(meta.run({ graph }));
        expectSpanningTree(graph, s);
      }),
      { numRuns: 100 },
    );
  });
  it('handles the preset and references executable lines', () => {
    const preset = PRESETS['classic-7'];
    if (!preset) throw new Error('preset');
    const trace = meta.run({ graph: preset });
    expectSpanningTree(preset, last(trace));
    expect((last(trace).auxiliary.mst?.state as { total: number }).total).toBe(17);
    expectValidLineReferences(meta, trace);
    expectValidLineReferences(meta, meta.run(meta.generateInput(3)));
    expect(meta.run({ graph: preset })).toEqual(trace);
  });
});

describe('Kruskal skips cycle edges and Prim on a disconnected graph yields a forest', () => {
  it('kruskal mutes at least one rejected edge on a complete graph', () => {
    const s = last(kruskal.run({ graph: generateGraph('complete', 2, 5, { weighted: true }) }));
    expect(s.edgeHighlights.find((h) => h.style === 'muted')?.ids.length).toBeGreaterThan(0);
  });
  it('kruskal builds a minimum spanning forest on walled grids', () => {
    fc.assert(
      fc.property(seed, fc.integer({ min: 4, max: 12 }), (sd, n) => {
        const graph = generateGraph('grid', sd, n, { weighted: true });
        const s = last(kruskal.run({ graph }));
        const dsu = new Dsu(graph.nodes.map((node) => node.id));
        for (const e of graph.edges) dsu.union(e.from, e.to);
        const components = dsu.groups(graph.nodes.map((node) => node.id)).length;
        const ids = foundEdges(s);
        expect(ids).toHaveLength(graph.nodes.length - components);
        const check = new Dsu(graph.nodes.map((node) => node.id));
        for (const id of ids) {
          const e = s.edges[id];
          if (!e) throw new Error('missing edge');
          expect(check.union(e.from, e.to)).toBe(true);
        }
        const total = ids.reduce((sum, id) => sum + (s.edges[id]?.weight ?? 1), 0);
        expect(total).toBe(refMstWeight(graph));
      }),
      { numRuns: 50 },
    );
  });
  it('prim reports unreachable nodes', () => {
    const graph = generateGraph('disconnected', 4, 8, { weighted: true });
    const s = last(prim.run({ graph }));
    expect(foundEdges(s).length).toBeLessThan(graph.nodes.length - 1);
  });
});

describe('Union-find', () => {
  it('parses and validates operations', () => {
    expect(parseUfOps('union 0 1, Find 1', 3)).toEqual([
      { name: 'union', a: 0, b: 1 },
      { name: 'find', a: 1 },
    ]);
    expect(() => parseUfOps('union 0 5', 3)).toThrow(/not valid/);
    expect(() => parseUfOps('find', 3)).toThrow(/not valid/);
    expect(() => parseUfOps('', 3)).toThrow(/at least one/);
    expect(parseUfOps(generateUfOps(5, 6), 6).length).toBe(8);
  });

  it('ends with the same partition as a reference and correct find answers, with ranks bounded by log n', () => {
    fc.assert(
      fc.property(seed, fc.integer({ min: 2, max: 12 }), (sd, n) => {
        const ops = generateUfOps(sd, n, 10);
        const trace = unionFind.run({ n, ops });
        const s = last(trace);
        const ref = new Dsu(Array.from({ length: n }, (_, i) => `n${i}`));
        for (const op of parseUfOps(ops, n))
          if (op.name === 'union') ref.union(`n${op.a}`, `n${op.b ?? 0}`);
        // Same partition: two elements share a root in the trace iff they do in the reference.
        const rootOf = (i: number): string => {
          let cur = `n${i}`;
          const seen = new Set<string>();
          for (;;) {
            const out = Object.values(s.edges).find((e) => e.from === cur);
            if (!out || seen.has(cur)) return cur;
            seen.add(cur);
            cur = out.to;
          }
        };
        for (let i = 0; i < n; i++)
          for (let j = 0; j < n; j++)
            expect(rootOf(i) === rootOf(j)).toBe(ref.find(`n${i}`) === ref.find(`n${j}`));
        for (const node of Object.values(s.nodes))
          expect(Number(node.meta.r)).toBeLessThanOrEqual(Math.log2(n) + 1);
        expect(Object.values(s.edges).every((e) => e.from !== e.to)).toBe(true);
      }),
      { numRuns: 100 },
    );
    expectValidLineReferences(unionFind, unionFind.run(unionFind.generateInput(2)));
    expectValidLineReferences(
      unionFind,
      unionFind.run({ n: 4, ops: 'union 0 1, union 2 3, union 0 3, find 1, union 1 2' }),
    );
  });
});
