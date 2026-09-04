import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  bipartite,
  connectedGraph,
  dag,
  eulerianGraph,
  generateGraph,
  gridGraph,
  PRESETS,
} from '@/algorithms/graphs/generate';
import { createGraphSnapshot, neighbors, nodeIds, type GraphSpec } from '@/engine/reducers/graph';

function components(spec: GraphSpec): number {
  const s = createGraphSnapshot({ ...spec, directed: false });
  const seen = new Set<string>();
  let count = 0;
  for (const id of nodeIds(s)) {
    if (seen.has(id)) continue;
    count++;
    const stack = [id];
    while (stack.length) {
      const cur = stack.pop();
      if (!cur || seen.has(cur)) continue;
      seen.add(cur);
      for (const nb of neighbors(s, cur)) stack.push(nb.to);
    }
  }
  return count;
}

function isAcyclic(spec: GraphSpec): boolean {
  const s = createGraphSnapshot(spec);
  const color = new Map<string, number>();
  const dfs = (id: string): boolean => {
    color.set(id, 1);
    for (const nb of neighbors(s, id)) {
      const c = color.get(nb.to) ?? 0;
      if (c === 1) return false;
      if (c === 0 && !dfs(nb.to)) return false;
    }
    color.set(id, 2);
    return true;
  };
  return nodeIds(s).every((id) => (color.get(id) ?? 0) !== 0 || dfs(id));
}

function isBipartite(spec: GraphSpec): boolean {
  const s = createGraphSnapshot(spec);
  const side = new Map<string, number>();
  for (const start of nodeIds(s)) {
    if (side.has(start)) continue;
    side.set(start, 0);
    const queue = [start];
    while (queue.length) {
      const cur = queue.shift();
      if (!cur) break;
      for (const nb of neighbors(s, cur)) {
        if (!side.has(nb.to)) {
          side.set(nb.to, 1 - (side.get(cur) ?? 0));
          queue.push(nb.to);
        } else if (side.get(nb.to) === side.get(cur)) return false;
      }
    }
  }
  return true;
}

function noDuplicatesOrLoops(spec: GraphSpec): boolean {
  const seen = new Set<string>();
  for (const e of spec.edges) {
    if (e.from === e.to) return false;
    const k = spec.directed ? `${e.from}>${e.to}` : [e.from, e.to].sort().join('-');
    if (seen.has(k)) return false;
    seen.add(k);
  }
  return true;
}

const seedAndSize = fc.tuple(fc.integer({ min: 1, max: 10000 }), fc.integer({ min: 2, max: 14 }));

function isConnected(spec: GraphSpec): boolean {
  const snap = createGraphSnapshot({ ...spec, directed: false });
  const ids = nodeIds(snap);
  const seen = new Set<string>(ids.slice(0, 1));
  const stack = [...seen];
  while (stack.length > 0) {
    const u = stack.pop() ?? '';
    for (const { to } of neighbors(snap, u)) {
      if (!seen.has(to)) {
        seen.add(to);
        stack.push(to);
      }
    }
  }
  return seen.size === ids.length;
}

describe('graph generators', () => {
  it('connectedGraph is connected, simple, deterministic, and weighted on request', () => {
    fc.assert(
      fc.property(seedAndSize, ([seed, n]) => {
        const g = connectedGraph(seed, n, { weighted: true });
        expect(g.nodes).toHaveLength(n);
        expect(components(g)).toBe(1);
        expect(noDuplicatesOrLoops(g)).toBe(true);
        expect(g.edges.every((e) => (e.weight ?? 0) >= 1 && (e.weight ?? 0) <= 9)).toBe(true);
        expect(connectedGraph(seed, n, { weighted: true })).toEqual(g);
      }),
      { numRuns: 100 },
    );
    expect(components(connectedGraph(3, 9, { directed: true }))).toBe(1);
  });

  it('dag is acyclic, directed, connected as an undirected graph, and simple', () => {
    fc.assert(
      fc.property(seedAndSize, ([seed, n]) => {
        const g = dag(seed, n);
        expect(g.directed).toBe(true);
        expect(isAcyclic(g)).toBe(true);
        expect(components(g)).toBe(1);
        expect(noDuplicatesOrLoops(g)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  it('bipartite graphs are two-colourable with every node touched', () => {
    fc.assert(
      fc.property(seedAndSize, ([seed, n]) => {
        const g = bipartite(seed, n);
        expect(isBipartite(g)).toBe(true);
        const touched = new Set(g.edges.flatMap((e) => [e.from, e.to]));
        expect(touched.size).toBe(n);
        expect(noDuplicatesOrLoops(g)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  it('gridGraph has positions, four-neighbour edges, and keeps the corners when walls are cut', () => {
    const g = gridGraph(3, 4);
    expect(g.nodes).toHaveLength(12);
    expect(g.edges).toHaveLength(3 * 3 + 2 * 4);
    expect(g.nodes.every((n) => n.pos !== undefined)).toBe(true);
    const maze = gridGraph(5, 5, { seed: 2, wallRate: 0.3 });
    expect(maze.nodes.some((n) => n.id === 'r0c0')).toBe(true);
    expect(maze.nodes.some((n) => n.id === 'r4c4')).toBe(true);
    expect(maze.nodes.length).toBeLessThan(25);
  });

  it('the grid kind yields exactly n connected nodes and walls never split a grid', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 500 }), fc.integer({ min: 3, max: 30 }), (seed, n) => {
        const g = generateGraph('grid', seed, n, { weighted: true });
        expect(g.nodes).toHaveLength(n);
        expect(isConnected(g)).toBe(true);
        expect(g.nodes.some((node) => node.id === 'r0c0')).toBe(true);
      }),
      { numRuns: 150 },
    );
    const maze = gridGraph(6, 6, { seed: 3, wallRate: 0.5 });
    expect(maze.nodes.length).toBeLessThan(36);
    expect(isConnected(maze)).toBe(true);
    expect(gridGraph(6, 6, { seed: 3, wallRate: 0.5 })).toEqual(maze);
  });

  it('tiny sizes do not throw', () => {
    expect(bipartite(1, 1).nodes).toHaveLength(1);
    expect(bipartite(1, 1).edges).toHaveLength(0);
    expect(bipartite(1, 2).edges.length).toBeGreaterThan(0);
    for (const kind of ['connected', 'dag', 'complete', 'cycle', 'tree'] as const)
      expect(() => generateGraph(kind, 1, 1)).not.toThrow();
  });

  it('eulerianGraph is connected with no more than two odd degrees, so a trail exists', () => {
    fc.assert(
      fc.property(seedAndSize, ([seed, n]) => {
        const g = eulerianGraph(seed, n);
        const snap = createGraphSnapshot({ ...g, directed: false });
        const odd = nodeIds(snap).filter((id) => neighbors(snap, id).length % 2 === 1).length;
        expect(isConnected(g)).toBe(true);
        expect(odd === 0 || odd === 2).toBe(true);
        // parallel edges would be drawn on top of each other, so the walk would look wrong
        expect(noDuplicatesOrLoops(g)).toBe(true);
        expect(eulerianGraph(seed, n)).toEqual(g);
      }),
      { numRuns: 100 },
    );
  });

  it('generateGraph dispatches every kind and presets build valid snapshots', () => {
    for (const kind of [
      'connected',
      'dag',
      'bipartite',
      'grid',
      'complete',
      'cycle',
      'tree',
      'eulerian',
    ] as const) {
      const g = generateGraph(kind, 5, 7);
      expect(() => createGraphSnapshot(g)).not.toThrow();
      expect(g.nodes.length).toBeGreaterThan(1);
    }
    expect(generateGraph('tree', 4, 8).edges).toHaveLength(7);
    for (const p of Object.values(PRESETS)) expect(() => createGraphSnapshot(p)).not.toThrow();
  });
});
