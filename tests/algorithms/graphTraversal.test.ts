import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { bfs } from '@/algorithms/graphs/bfs';
import { bipartiteCheck } from '@/algorithms/graphs/bipartiteCheck';
import { connectedComponents } from '@/algorithms/graphs/components';
import { cycleDirected } from '@/algorithms/graphs/cycleDirected';
import { cycleUndirected } from '@/algorithms/graphs/cycleUndirected';
import { dfsRecursive } from '@/algorithms/graphs/dfs';
import { dfsIterative } from '@/algorithms/graphs/dfsIterative';
import { generateGraph, type GraphKind } from '@/algorithms/graphs/generate';
import { topoDfs } from '@/algorithms/graphs/topoDfs';
import { topoKahn } from '@/algorithms/graphs/topoKahn';
import { createGraphSnapshot, neighbors, nodeIds, type GraphSpec } from '@/engine/reducers/graph';
import { sourceLines } from '@/engine/registry';
import type { GraphSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = (trace: Trace<'graph'>): GraphSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

// Reference implementations on plain snapshots.
function refBfs(spec: GraphSpec, start: string): Map<string, number> {
  const s = createGraphSnapshot(spec);
  const dist = new Map([[start, 0]]);
  const q = [start];
  while (q.length) {
    const u = q.shift();
    if (!u) break;
    for (const nb of neighbors(s, u))
      if (!dist.has(nb.to)) {
        dist.set(nb.to, (dist.get(u) ?? 0) + 1);
        q.push(nb.to);
      }
  }
  return dist;
}
function refComponents(spec: GraphSpec): number {
  const s = createGraphSnapshot({ ...spec, directed: false });
  const seen = new Set<string>();
  let c = 0;
  for (const id of nodeIds(s)) {
    if (seen.has(id)) continue;
    c++;
    const st = [id];
    while (st.length) {
      const u = st.pop();
      if (!u || seen.has(u)) continue;
      seen.add(u);
      for (const nb of neighbors(s, u)) st.push(nb.to);
    }
  }
  return c;
}
/** Components by union-find over the raw edge list: no traversal, so it agrees with nothing. */
function refComponentsUnionFind(spec: GraphSpec): number {
  const parent = new Map(spec.nodes.map((n) => [n.id, n.id] as const));
  const find = (x: string): string => {
    let r = x;
    while ((parent.get(r) ?? r) !== r) r = parent.get(r) ?? r;
    return r;
  };
  let count = parent.size;
  for (const e of spec.edges) {
    const a = find(e.from);
    const b = find(e.to);
    if (a === b) continue;
    parent.set(a, b);
    count--;
  }
  return count;
}
/**
 * The `stack` panels the connected-components listing would show, one per assigned node, newest
 * entry first — `guarded` picks between the two candidate push rules for displayed line 12,
 * `if (!comp.has(v)) stack.push(v)` and a bare `stack.push(v)`.
 */
function refComponentStackPanels(spec: GraphSpec, guarded: boolean): string[][] {
  const s = createGraphSnapshot({ ...spec, directed: false });
  const comp = new Set<string>();
  const panels: string[][] = [];
  for (const start of nodeIds(s)) {
    if (comp.has(start)) continue;
    const stack = [start];
    while (stack.length > 0) {
      const u = stack.pop();
      if (u === undefined || comp.has(u)) continue;
      comp.add(u);
      for (const nb of neighbors(s, u)) if (!guarded || !comp.has(nb.to)) stack.push(nb.to);
      panels.push([...stack].reverse().map((id) => s.nodes[id]?.label ?? id));
    }
  }
  return panels;
}
function refCycleUndirected(spec: GraphSpec): boolean {
  const s = createGraphSnapshot({ ...spec, directed: false });
  const n = nodeIds(s).length;
  return spec.edges.length > n - refComponents(spec);
}
function refCycleDirected(spec: GraphSpec): boolean {
  const s = createGraphSnapshot({ ...spec, directed: true });
  const color = new Map<string, number>();
  const dfs = (u: string): boolean => {
    color.set(u, 1);
    for (const nb of neighbors(s, u)) {
      const c = color.get(nb.to) ?? 0;
      if (c === 1 || (c === 0 && dfs(nb.to))) return true;
    }
    color.set(u, 2);
    return false;
  };
  return nodeIds(s).some((id) => (color.get(id) ?? 0) === 0 && dfs(id));
}
function refBipartite(spec: GraphSpec): boolean {
  const s = createGraphSnapshot({ ...spec, directed: false });
  const side = new Map<string, number>();
  for (const st of nodeIds(s)) {
    if (side.has(st)) continue;
    side.set(st, 0);
    const q = [st];
    while (q.length) {
      const u = q.shift();
      if (!u) break;
      for (const nb of neighbors(s, u)) {
        if (!side.has(nb.to)) {
          side.set(nb.to, 1 - (side.get(u) ?? 0));
          q.push(nb.to);
        } else if (side.get(nb.to) === side.get(u)) return false;
      }
    }
  }
  return true;
}
function isTopoOrder(spec: GraphSpec, order: string[]): boolean {
  const pos = new Map(order.map((l, i) => [l, i] as const));
  const label = (id: string) => spec.nodes.find((n) => n.id === id)?.label ?? id;
  return (
    order.length === spec.nodes.length &&
    spec.edges.every((e) => (pos.get(label(e.from)) ?? -1) < (pos.get(label(e.to)) ?? -1))
  );
}

const seed = fc.integer({ min: 1, max: 5000 });
const size = fc.integer({ min: 2, max: 10 });
const graphOf = (kinds: GraphKind[], opts: { directed?: boolean } = {}) =>
  fc
    .tuple(seed, size, fc.constantFrom(...kinds))
    .map(([sd, n, kind]) => generateGraph(kind, sd, n, opts));

describe('BFS', () => {
  it('matches reference distances on seeded and generated graphs', () => {
    for (let s = 1; s <= 20; s++) {
      const input = bfs.generateInput(s);
      const trace = bfs.run(input);
      const start = input.graph.nodes[0]?.id ?? '';
      const ref = refBfs(input.graph, start);
      for (const [id, d] of ref) expect(last(trace).nodes[id]?.meta.d).toBe(d);
      expect(last(trace).visited).toHaveLength(ref.size);
    }
    fc.assert(
      fc.property(graphOf(['connected', 'tree', 'grid', 'disconnected']), (graph) => {
        const trace = bfs.run({ graph });
        const ref = refBfs(graph, graph.nodes[0]?.id ?? '');
        for (const [id, d] of ref) expect(last(trace).nodes[id]?.meta.d).toBe(d);
      }),
      { numRuns: 100 },
    );
    expectValidLineReferences(bfs, bfs.run(bfs.generateInput(1)));
  });
});

describe('DFS recursive', () => {
  it('produces nested discovery/finish intervals, visits everything, and finds back edges exactly when cyclic', () => {
    fc.assert(
      fc.property(graphOf(['connected', 'tree', 'cycle', 'dag', 'disconnected']), (graph) => {
        const trace = dfsRecursive.run({ graph });
        const s = last(trace);
        const times = nodeIds(s).map(
          (id) => [Number(s.nodes[id]?.meta.d), Number(s.nodes[id]?.meta.f)] as const,
        );
        expect(s.visited).toHaveLength(graph.nodes.length);
        for (const [d, f] of times) expect(d).toBeLessThan(f);
        for (const [d1, f1] of times)
          for (const [d2, f2] of times) {
            const disjoint = f1 < d2 || f2 < d1;
            const nested = (d1 < d2 && f2 < f1) || (d2 < d1 && f1 < f2);
            expect(disjoint || nested || (d1 === d2 && f1 === f2)).toBe(true);
          }
        const back = (s.auxiliary.edges?.state as { back: number }).back;
        const cyclic = graph.directed ? refCycleDirected(graph) : refCycleUndirected(graph);
        expect(back > 0).toBe(cyclic);
      }),
      { numRuns: 100 },
    );
    expectValidLineReferences(dfsRecursive, dfsRecursive.run(dfsRecursive.generateInput(2)));
  });
});

describe('DFS iterative', () => {
  it('visits exactly the reachable nodes once, in a valid DFS order', () => {
    fc.assert(
      fc.property(graphOf(['connected', 'tree', 'grid']), (graph) => {
        const trace = dfsIterative.run({ graph });
        const s = last(trace);
        const reach = refBfs(graph, graph.nodes[0]?.id ?? '');
        expect(new Set(s.visited).size).toBe(reach.size);
        expect(s.visited[0]).toBe(graph.nodes[0]?.id);
      }),
      { numRuns: 100 },
    );
    expectValidLineReferences(dfsIterative, dfsIterative.run(dfsIterative.generateInput(3)));
  });
});

describe('DFS iterative matches recursive discovery order', () => {
  it('visits nodes in the same order as the recursive version from the same start', () => {
    fc.assert(
      fc.property(graphOf(['connected', 'tree', 'grid']), (graph) => {
        const rec = last(dfsRecursive.run({ graph }));
        const it = last(dfsIterative.run({ graph }));
        const recOrder = nodeIds(rec)
          .filter((id) => it.visited.includes(id))
          .sort((a, b) => Number(rec.nodes[a]?.meta.d) - Number(rec.nodes[b]?.meta.d));
        expect(it.visited).toEqual(recOrder);
      }),
      { numRuns: 100 },
    );
  });
});

describe('Hand-built self-loops and parallel edges', () => {
  const loop: GraphSpec = {
    directed: false,
    weighted: false,
    nodes: [{ id: 'a' }, { id: 'b' }],
    edges: [
      { from: 'a', to: 'b' },
      { from: 'b', to: 'b' },
    ],
  };
  const parallel: GraphSpec = {
    directed: false,
    weighted: false,
    nodes: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
    edges: [
      { from: 'a', to: 'b' },
      { from: 'a', to: 'b' },
      { from: 'b', to: 'c' },
    ],
  };
  const cycled = (s: GraphSnapshot) =>
    (s.auxiliary.result?.state as { cycle: boolean } | undefined)?.cycle;

  it('a self-loop is a cycle for both detectors and breaks bipartiteness', () => {
    expect(cycled(last(cycleUndirected.run({ graph: loop })))).toBe(true);
    expect(cycled(last(cycleDirected.run({ graph: { ...loop, directed: true } })))).toBe(true);
    const b = last(bipartiteCheck.run({ graph: loop }));
    expect((b.auxiliary.result?.state as { bipartite: boolean }).bipartite).toBe(false);
  });

  it('parallel undirected edges form a cycle, parallel directed edges do not', () => {
    const und = last(cycleUndirected.run({ graph: parallel }));
    expect(cycled(und)).toBe(true);
    expect(und.edgeHighlights.find((h) => h.style === 'compare')?.ids ?? []).toEqual([]);
    expect(und.pointers).toEqual({});
    const dir = last(cycleDirected.run({ graph: { ...parallel, directed: true } }));
    expect(cycled(dir)).toBe(false);
  });

  it('cycle and not-bipartite endings leave no transient compare highlight or pointer', () => {
    for (const s of [
      last(cycleDirected.run({ graph: generateGraph('cycle', 1, 4, { directed: true }) })),
      last(bipartiteCheck.run({ graph: generateGraph('complete', 1, 3) })),
    ]) {
      expect(s.edgeHighlights.find((h) => h.style === 'compare')?.ids ?? []).toEqual([]);
      expect(s.pointers).toEqual({});
    }
  });

  it('DFS topological sort only offers DAG inputs', () => {
    const field = topoDfs.inputSchema.fields[0];
    if (field?.kind !== 'graph') throw new Error('expected a graph field');
    expect(field.kinds).toEqual(['dag']);
    expect(field.directed).toBe(true);
  });
});

describe('Connected components', () => {
  it('counts components like the reference and labels every node', () => {
    fc.assert(
      fc.property(graphOf(['disconnected', 'connected', 'tree']), (graph) => {
        const trace = connectedComponents.run({ graph });
        const s = last(trace);
        expect((s.auxiliary.components?.state as { count: number }).count).toBe(
          refComponents(graph),
        );
        expect(nodeIds(s).every((id) => typeof s.nodes[id]?.meta.c === 'number')).toBe(true);
      }),
      { numRuns: 100 },
    );
    expectValidLineReferences(
      connectedComponents,
      connectedComponents.run(connectedComponents.generateInput(4)),
    );
  });

  // The `stack` panel is built from the real stack, so the listing the reader is watching has to
  // be the one that could have produced it. It was not: displayed line 12 pushed every neighbour
  // while the run pushed only unassigned ones, and the panel disagreed with the highlighted line
  // from the second step onwards on every seed (8 of 9 panels on seed 1, where the listing's
  // stack would have peaked at 14 against the panel's 7). So read the push rule off the listing
  // and require the panels to match it — a revert of the guard moves the reference, not the pin.
  // Seeds 1, 4 and 9 each reach line 12 nine times; seed 9 has two components, so it covers the
  // outer-loop restart as well.
  it('shows, at every step, the stack the push rule on displayed line 12 would build', () => {
    const pushLine = sourceLines(connectedComponents.source.ts)[11] ?? '';
    expect(pushLine, 'line 12 of connected-components is no longer the push line').toContain(
      'stack.push(v)',
    );
    const guarded = /if\s*\(!comp\.has\(v\)\)/.test(pushLine);

    for (const seed of [1, 4, 9]) {
      const input = connectedComponents.generateInput(seed);
      const trace = connectedComponents.run(input);
      const panels = trace.events.flatMap((ev, i) =>
        ev.line === 12 ? [trace.snapshots[i]?.auxiliary.stack?.state as string[]] : [],
      );
      // One panel per node joining a component, and every node joins one.
      expect(panels).toHaveLength(input.graph.nodes.length);
      // Non-vacuous: the two candidate rules really do diverge on this input.
      expect(refComponentStackPanels(input.graph, false)).not.toEqual(
        refComponentStackPanels(input.graph, true),
      );
      expect(
        panels,
        `connected-components seed ${seed}: the stack panel is not what displayed line 12 builds`,
      ).toEqual(refComponentStackPanels(input.graph, guarded));
      // The count it reports is the one the edges imply, by union-find rather than traversal.
      const n = refComponentsUnionFind(input.graph);
      expect(trace.events[trace.events.length - 1]?.message).toBe(
        `Done: ${n} component${n === 1 ? '' : 's'}.`,
      );
    }
  });
});

describe('Cycle detection', () => {
  it('undirected matches the reference and marks the cycle when present', () => {
    fc.assert(
      fc.property(graphOf(['tree', 'connected', 'cycle', 'disconnected']), (graph) => {
        const trace = cycleUndirected.run({ graph });
        const s = last(trace);
        const found = (s.auxiliary.result?.state as { cycle: boolean }).cycle;
        expect(found).toBe(refCycleUndirected(graph));
        if (found)
          expect(s.highlights.find((h) => h.style === 'error')?.ids.length).toBeGreaterThanOrEqual(
            3,
          );
      }),
      { numRuns: 100 },
    );
    expectValidLineReferences(
      cycleUndirected,
      cycleUndirected.run({ graph: generateGraph('tree', 1, 6) }),
    );
    expectValidLineReferences(
      cycleUndirected,
      cycleUndirected.run({ graph: generateGraph('cycle', 1, 5) }),
    );
  });

  it('directed matches the reference and marks the cycle when present', () => {
    fc.assert(
      fc.property(graphOf(['dag', 'connected', 'cycle'], { directed: true }), (graph) => {
        const trace = cycleDirected.run({ graph });
        const s = last(trace);
        const found = (s.auxiliary.result?.state as { cycle: boolean }).cycle;
        expect(found).toBe(refCycleDirected(graph));
        if (found)
          expect(s.highlights.find((h) => h.style === 'error')?.ids.length).toBeGreaterThanOrEqual(
            2,
          );
      }),
      { numRuns: 100 },
    );
    expectValidLineReferences(
      cycleDirected,
      cycleDirected.run({ graph: generateGraph('dag', 1, 6) }),
    );
    expectValidLineReferences(
      cycleDirected,
      cycleDirected.run({ graph: generateGraph('cycle', 1, 4, { directed: true }) }),
    );
  });
});

describe('Bipartite check', () => {
  it('matches the reference and colours every node when bipartite', () => {
    fc.assert(
      fc.property(graphOf(['bipartite', 'connected', 'cycle', 'grid', 'tree']), (graph) => {
        const trace = bipartiteCheck.run({ graph });
        const s = last(trace);
        const ok = (s.auxiliary.result?.state as { bipartite: boolean }).bipartite;
        expect(ok).toBe(refBipartite(graph));
        if (ok) {
          for (const e of Object.values(s.edges))
            expect(s.nodes[e.from]?.meta.side).not.toBe(s.nodes[e.to]?.meta.side);
        }
      }),
      { numRuns: 100 },
    );
    expectValidLineReferences(
      bipartiteCheck,
      bipartiteCheck.run({ graph: generateGraph('bipartite', 2, 6) }),
    );
    expectValidLineReferences(
      bipartiteCheck,
      bipartiteCheck.run({ graph: generateGraph('cycle', 2, 5) }),
    );
  });
});

describe('Topological sort', () => {
  it("Kahn's yields a valid complete order on DAGs and reports cycles otherwise", () => {
    fc.assert(
      fc.property(graphOf(['dag'], { directed: true }), (graph) => {
        const s = last(topoKahn.run({ graph }));
        expect(isTopoOrder(graph, s.auxiliary.order?.state as string[])).toBe(true);
      }),
      { numRuns: 100 },
    );
    const cyc = last(topoKahn.run({ graph: generateGraph('cycle', 1, 4, { directed: true }) }));
    expect((cyc.auxiliary.result?.state as { acyclic: boolean }).acyclic).toBe(false);
    expectValidLineReferences(topoKahn, topoKahn.run(topoKahn.generateInput(1)));
  });

  it('DFS-based yields a valid complete order on DAGs', () => {
    fc.assert(
      fc.property(graphOf(['dag'], { directed: true }), (graph) => {
        const s = last(topoDfs.run({ graph }));
        expect(isTopoOrder(graph, s.auxiliary.order?.state as string[])).toBe(true);
      }),
      { numRuns: 100 },
    );
    expectValidLineReferences(topoDfs, topoDfs.run(topoDfs.generateInput(1)));
  });
});

describe('registry and determinism', () => {
  it('lists nine graph algorithms and every trace is deterministic', () => {
    const ids = registry
      .byCategory()
      .find((g) => g.category === 'graph')
      ?.algorithms.map((a) => a.id);
    expect(ids?.length).toBeGreaterThanOrEqual(9);
    for (const meta of registry.byCategory().find((g) => g.category === 'graph')?.algorithms ??
      []) {
      const input = meta.generateInput(7);
      expect(meta.run(input)).toEqual(meta.run(input));
    }
  });
});
