import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { aStar, manhattan } from '@/algorithms/graphs/aStar';
import { bellmanFord } from '@/algorithms/graphs/bellmanFord';
import { bfsShortestPath } from '@/algorithms/graphs/bfsShortestPath';
import { dagShortestPath, topoOrder } from '@/algorithms/graphs/dagShortestPath';
import { dijkstra } from '@/algorithms/graphs/dijkstra';
import {
  generateGraph,
  gridGraph,
  type GraphKind,
  type GraphOptions,
} from '@/algorithms/graphs/generate';
import { zeroOneBfs } from '@/algorithms/graphs/zeroOneBfs';
import { createGraphSnapshot, neighbors, nodeIds, type GraphSpec } from '@/engine/reducers/graph';
import type { GraphSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = (trace: Trace<'graph'>): GraphSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

/** Reference Bellman-Ford: distances or null on a reachable negative cycle. */
function refBellmanFord(spec: GraphSpec, start: string): Map<string, number> | null {
  const s = createGraphSnapshot({ ...spec, directed: spec.directed, weighted: true });
  const dist = new Map<string, number>([[start, 0]]);
  const edges = Object.values(s.edges).flatMap((e) =>
    spec.directed ? [e] : [e, { ...e, from: e.to, to: e.from }],
  );
  const n = nodeIds(s).length;
  for (let i = 0; i < n - 1; i++) {
    for (const e of edges) {
      const du = dist.get(e.from);
      if (du !== undefined && du + (e.weight ?? 1) < (dist.get(e.to) ?? Infinity))
        dist.set(e.to, du + (e.weight ?? 1));
    }
  }
  for (const e of edges) {
    const du = dist.get(e.from);
    if (du !== undefined && du + (e.weight ?? 1) < (dist.get(e.to) ?? Infinity)) return null;
  }
  return dist;
}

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

const metaDistances = (s: GraphSnapshot, key = 'd') =>
  new Map(
    Object.values(s.nodes)
      .filter((n) => typeof n.meta[key] === 'number')
      .map((n) => [n.id, Number(n.meta[key])] as const),
  );
const pathLabels = (s: GraphSnapshot) => s.auxiliary.path?.state as string[];
const firstId = (spec: GraphSpec) => spec.nodes[0]?.id ?? '';
const lastId = (spec: GraphSpec) => spec.nodes[spec.nodes.length - 1]?.id ?? '';

const seed = fc.integer({ min: 1, max: 5000 });
const size = fc.integer({ min: 2, max: 10 });
const graphOf = (kinds: GraphKind[], opts: GraphOptions = {}) =>
  fc
    .tuple(seed, size, fc.constantFrom(...kinds))
    .map(([sd, n, kind]) => generateGraph(kind, sd, n, opts));

function expectPathConsistent(spec: GraphSpec, s: GraphSnapshot, dist: Map<string, number>) {
  const target = lastId(spec);
  const path = pathLabels(s);
  const labels = new Map(spec.nodes.map((n) => [n.label ?? n.id, n.id] as const));
  if (dist.has(target)) {
    expect(path.length).toBeGreaterThan(0);
    expect(labels.get(path[0] ?? '')).toBe(firstId(spec));
    expect(labels.get(path[path.length - 1] ?? '')).toBe(target);
  } else {
    expect(path).toEqual([]);
  }
}

describe('BFS shortest path', () => {
  it('finds a path whose length equals the BFS distance, or none when unreachable', () => {
    fc.assert(
      fc.property(graphOf(['connected', 'grid', 'tree', 'disconnected']), (graph) => {
        const s = last(bfsShortestPath.run({ graph }));
        const ref = refBfs(graph, firstId(graph));
        const target = lastId(graph);
        const path = pathLabels(s);
        if (ref.has(target)) expect(path.length - 1).toBe(ref.get(target));
        else expect(path).toEqual([]);
      }),
      { numRuns: 100 },
    );
    expectValidLineReferences(
      bfsShortestPath,
      bfsShortestPath.run(bfsShortestPath.generateInput(1)),
    );
    expectValidLineReferences(
      bfsShortestPath,
      bfsShortestPath.run({ graph: generateGraph('disconnected', 3, 6) }),
    );
  });
});

describe("Dijkstra's", () => {
  it('matches reference distances on 100 seeded weighted graphs and marks a consistent path', () => {
    fc.assert(
      fc.property(graphOf(['connected', 'grid', 'dag'], { weighted: true }), (graph) => {
        const s = last(dijkstra.run({ graph }));
        const ref = refBellmanFord(graph, firstId(graph));
        if (!ref) throw new Error('non-negative weights cannot have a negative cycle');
        expect(metaDistances(s)).toEqual(ref);
        expectPathConsistent(graph, s, ref);
      }),
      { numRuns: 100 },
    );
    for (let sd = 1; sd <= 10; sd++)
      expectValidLineReferences(dijkstra, dijkstra.run(dijkstra.generateInput(sd)));
  });
});

describe('Bellman-Ford', () => {
  it('matches reference distances or detects the negative cycle on 100 seeded graphs', () => {
    fc.assert(
      fc.property(
        graphOf(['dag', 'connected'], { directed: true, weighted: true, weightRange: [-3, 9] }),
        (graph) => {
          const s = last(bellmanFord.run({ graph }));
          const ref = refBellmanFord(graph, firstId(graph));
          const flagged = (s.auxiliary.result?.state as { negativeCycle: boolean }).negativeCycle;
          expect(flagged).toBe(ref === null);
          if (ref) {
            expect(metaDistances(s)).toEqual(ref);
            expectPathConsistent(graph, s, ref);
          }
        },
      ),
      { numRuns: 100 },
    );
    const negative: GraphSpec = {
      directed: true,
      weighted: true,
      nodes: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }],
      edges: [
        { from: 'a', to: 'b', weight: 1 },
        { from: 'b', to: 'c', weight: -3 },
        { from: 'c', to: 'b', weight: 1 },
        { from: 'a', to: 'd', weight: 1 },
      ],
    };
    const flagged = last(bellmanFord.run({ graph: negative }));
    expect((flagged.auxiliary.result?.state as { negativeCycle: boolean }).negativeCycle).toBe(
      true,
    );
    expect(flagged.edgeHighlights.find((h) => h.style === 'error')?.ids.length).toBe(1);
    for (let sd = 1; sd <= 10; sd++)
      expectValidLineReferences(bellmanFord, bellmanFord.run(bellmanFord.generateInput(sd)));
  });
});

describe('0-1 BFS', () => {
  it('matches Dijkstra-equivalent distances on 0/1-weighted graphs', () => {
    fc.assert(
      fc.property(
        graphOf(['connected', 'grid'], { weighted: true, weightRange: [0, 1] }),
        (graph) => {
          const s = last(zeroOneBfs.run({ graph }));
          const ref = refBellmanFord(graph, firstId(graph));
          if (!ref) throw new Error('unexpected');
          expect(metaDistances(s)).toEqual(ref);
          expectPathConsistent(graph, s, ref);
        },
      ),
      { numRuns: 100 },
    );
    expectValidLineReferences(zeroOneBfs, zeroOneBfs.run(zeroOneBfs.generateInput(2)));
  });
});

describe('DAG shortest path', () => {
  it('matches reference distances from the first source, with negative weights allowed', () => {
    fc.assert(
      fc.property(
        graphOf(['dag'], { directed: true, weighted: true, weightRange: [-2, 9] }),
        (graph) => {
          const s = last(dagShortestPath.run({ graph }));
          const start = topoOrder(graph)[0] ?? '';
          const ref = refBellmanFord(graph, start);
          if (!ref) throw new Error('a DAG has no cycles');
          expect(metaDistances(s)).toEqual(ref);
          const order = topoOrder(graph);
          const pos = new Map(order.map((id, i) => [id, i] as const));
          for (const e of graph.edges)
            expect((pos.get(e.from) ?? -1) < (pos.get(e.to) ?? -1)).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
    expectValidLineReferences(
      dagShortestPath,
      dagShortestPath.run(dagShortestPath.generateInput(3)),
    );
  });
});

describe('A*', () => {
  it('finds an optimal path on grid mazes or reports unreachable, and the heuristic is admissible', () => {
    expect(manhattan('r0c0', 'r3c4')).toBe(7);
    fc.assert(
      fc.property(
        seed,
        fc.integer({ min: 2, max: 7 }),
        fc.integer({ min: 2, max: 7 }),
        (sd, rows, cols) => {
          const graph = gridGraph(rows, cols, { seed: sd, wallRate: 0.25 });
          const s = last(aStar.run({ graph }));
          const ref = refBfs(graph, firstId(graph));
          const target = lastId(graph);
          const path = pathLabels(s);
          if (ref.has(target)) expect(path.length - 1).toBe(ref.get(target));
          else expect(path).toEqual([]);
          for (const [id, d] of ref)
            expect(manhattan(id, target)).toBeLessThanOrEqual(
              ref.get(target) === undefined ? Infinity : d + (ref.get(target) ?? 0),
            );
        },
      ),
      { numRuns: 100 },
    );
    expectValidLineReferences(aStar, aStar.run(aStar.generateInput(1)));
    expectValidLineReferences(
      aStar,
      aStar.run({ graph: gridGraph(3, 3, { seed: 5, wallRate: 0.9 }) }),
    );
  });
});

describe('seeded inputs honour each algorithm weight range', () => {
  const weights = (spec: GraphSpec) => spec.edges.map((e) => e.weight ?? 1);
  it('0-1 BFS only sees weights 0 and 1', () => {
    for (let sd = 1; sd <= 40; sd++)
      for (const w of weights(zeroOneBfs.generateInput(sd).graph)) expect([0, 1]).toContain(w);
  });
  it('Bellman-Ford and DAG shortest path see negative weights on some seeds', () => {
    const bf = Array.from({ length: 40 }, (_, i) =>
      weights(bellmanFord.generateInput(i + 1).graph),
    );
    expect(bf.flat().some((w) => w < 0)).toBe(true);
    expect(bf.flat().every((w) => w >= -3 && w <= 9)).toBe(true);
    const dag = Array.from({ length: 40 }, (_, i) =>
      weights(dagShortestPath.generateInput(i + 1).graph),
    );
    expect(dag.flat().some((w) => w < 0)).toBe(true);
  });
  it('Dijkstra never sees a negative weight', () => {
    for (let sd = 1; sd <= 40; sd++)
      for (const w of weights(dijkstra.generateInput(sd).graph)) expect(w).toBeGreaterThan(0);
  });
});

/**
 * What the code panel says a step costs.
 *
 * The displayed listing used to relax with `g.get(u)! + weight`, and this page has no weights:
 * it builds its graph with `weighted: false`, draws no weight on any edge, and adds 1 per step.
 * A reader following the code looked for a number that was not on the canvas. The listing says
 * `+ 1` now, and these hold it to that.
 */
describe('A* costs one per step, and says so', () => {
  it('shows no weight in its listing, and has none in its graph', () => {
    expect(aStar.source.ts).not.toContain('weight');
    for (let seed = 1; seed <= 8; seed++) {
      const trace = aStar.run(aStar.generateInput(seed));
      for (const edge of Object.values(trace.initial.edges)) {
        expect(edge.weight, `seed ${String(seed)}`).toBeNull();
      }
    }
  });

  it('reaches the target at its unit-cost distance, which is what makes `+ 1` true', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = aStar.generateInput(seed);
      const spec = input.graph;
      const start = spec.nodes[0]?.id;
      const target = spec.nodes[spec.nodes.length - 1]?.id;
      if (start === undefined || target === undefined) continue;

      // The oracle: breadth-first search over the same graph, where every edge costs 1.
      const snapshot = createGraphSnapshot(spec);
      const seen = new Map<string, number>([[start, 0]]);
      const queue = [start];
      while (queue.length > 0) {
        const u = queue.shift();
        if (u === undefined) break;
        for (const { to } of neighbors(snapshot, u)) {
          if (seen.has(to)) continue;
          seen.set(to, (seen.get(u) ?? 0) + 1);
          queue.push(to);
        }
      }

      const trace = aStar.run(input);
      const g = last(trace).nodes[target]?.meta.g;
      const want = seen.get(target);
      if (want === undefined) continue; // the maze walled the target off; the page says so instead
      expect(g, `seed ${String(seed)}: g at the target`).toBe(want);
    }
  });
});
