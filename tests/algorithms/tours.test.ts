import { describe, expect, it } from 'vitest';
import { eulerianPath } from '@/algorithms/graphs/eulerianPath';
import { hamiltonianPath } from '@/algorithms/graphs/hamiltonianPath';
import { createGraphSnapshot, neighbors, nodeIds, type GraphSpec } from '@/engine/reducers/graph';
import type { GraphSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = (trace: Trace<'graph'>): GraphSnapshot => trace.snapshots.at(-1) ?? trace.initial;

const result = (trace: Trace<'graph'>): Record<string, unknown> => {
  const state = last(trace).auxiliary.result?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

const names = (trace: Trace<'graph'>, panel: string): string[] => {
  const state = last(trace).auxiliary[panel]?.state;
  return Array.isArray(state) ? state.map((v) => String(v)) : [];
};

const undirected = (seed: number, meta: typeof eulerianPath): GraphSpec => ({
  ...meta.generateInput(seed).graph,
  directed: false,
});

const labels = (spec: GraphSpec): Map<string, string> => {
  const s = createGraphSnapshot(spec);
  return new Map(nodeIds(s).map((id) => [id, s.nodes[id]?.label ?? id]));
};

/** Adjacency by label, counting parallel edges, for checking a reported route. */
function adjacency(spec: GraphSpec): Map<string, string[]> {
  const s = createGraphSnapshot(spec);
  const name = labels(spec);
  const out = new Map<string, string[]>();
  for (const id of nodeIds(s)) {
    out.set(
      name.get(id) ?? id,
      neighbors(s, id).map((n) => name.get(n.to) ?? n.to),
    );
  }
  return out;
}

/** Whether an Euler trail exists, straight from the definition. */
function hasEulerTrail(spec: GraphSpec): boolean {
  const s = createGraphSnapshot(spec);
  const ids = nodeIds(s);
  const degree = new Map(ids.map((id) => [id, neighbors(s, id).length]));
  const odd = ids.filter((id) => (degree.get(id) ?? 0) % 2 === 1).length;
  if (odd !== 0 && odd !== 2) return false;
  // every edge must sit in one connected piece
  const start = ids.find((id) => (degree.get(id) ?? 0) > 0);
  if (start === undefined) return true;
  const seen = new Set([start]);
  const stack = [start];
  while (stack.length > 0) {
    const u = stack.pop();
    if (u === undefined) continue;
    for (const nb of neighbors(s, u)) {
      if (seen.has(nb.to)) continue;
      seen.add(nb.to);
      stack.push(nb.to);
    }
  }
  return ids.every((id) => (degree.get(id) ?? 0) === 0 || seen.has(id));
}

/** A Hamiltonian path exists: brute force over every ordering. */
function hasHamiltonianPath(spec: GraphSpec): boolean {
  const s = createGraphSnapshot(spec);
  const ids = nodeIds(s);
  const adj = new Map(ids.map((id) => [id, new Set(neighbors(s, id).map((n) => n.to))]));
  const used = new Set<string>();
  const extend = (u: string): boolean => {
    used.add(u);
    if (used.size === ids.length) {
      used.delete(u);
      return true;
    }
    for (const v of adj.get(u) ?? []) {
      if (used.has(v)) continue;
      if (extend(v)) {
        used.delete(u);
        return true;
      }
    }
    used.delete(u);
    return false;
  };
  return ids.some((id) => extend(id));
}

describe('Euler path and circuit (Hierholzer)', () => {
  it('agrees with the degree-and-connectivity definition on seeded graphs', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const spec = undirected(seed, eulerianPath);
      const trace = eulerianPath.run({ graph: spec });
      expect(result(trace).euler ?? false, `seed ${seed}`).toBe(hasEulerTrail(spec));
    }
  });

  it('reports a trail that really uses every edge exactly once', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const spec = undirected(seed, eulerianPath);
      const trace = eulerianPath.run({ graph: spec });
      if (result(trace).euler !== true) continue;
      const trail = names(trace, 'trail');
      const adj = adjacency(spec);
      const edges = Object.keys(createGraphSnapshot(spec).edges).length;
      expect(trail.length, `seed ${seed} trail length`).toBe(edges + 1);
      const left = new Map([...adj].map(([k, v]) => [k, [...v]]));
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1] ?? '';
        const b = trail[i] ?? '';
        const from = left.get(a) ?? [];
        const at = from.indexOf(b);
        expect(at, `seed ${seed}: ${a}–${b} is not an unused edge`).toBeGreaterThanOrEqual(0);
        from.splice(at, 1);
        const back = left.get(b) ?? [];
        back.splice(back.indexOf(a), 1);
      }
    }
  });

  it('is deterministic and references only real source lines', () => {
    const input = { graph: undirected(6, eulerianPath) };
    expect(eulerianPath.run(input)).toEqual(eulerianPath.run(input));
    expectValidLineReferences(eulerianPath, eulerianPath.run(input));
  });
});

describe('Hamiltonian path (backtracking)', () => {
  it('agrees with brute force on seeded graphs', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const spec = undirected(seed, hamiltonianPath);
      const trace = hamiltonianPath.run({ graph: spec });
      const found = result(trace);
      if (found.stopped === true) continue; // gave up on the step budget: no claim made
      expect(found.found, `seed ${seed}`).toBe(hasHamiltonianPath(spec));
    }
  });

  it('reports a path that really visits every node once', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const spec = undirected(seed, hamiltonianPath);
      const trace = hamiltonianPath.run({ graph: spec });
      if (result(trace).found !== true) continue;
      const path = String(result(trace).path).split(' ').filter(Boolean);
      const adj = adjacency(spec);
      expect(new Set(path).size, `seed ${seed} repeats a node`).toBe(path.length);
      expect(path.length, `seed ${seed} misses nodes`).toBe(adj.size);
      for (let i = 1; i < path.length; i++) {
        expect(adj.get(path[i - 1] ?? ''), `seed ${seed}: step ${String(i)}`).toContain(path[i]);
      }
    }
  });

  it('is deterministic and references only real source lines', () => {
    const input = { graph: undirected(6, hamiltonianPath) };
    expect(hamiltonianPath.run(input)).toEqual(hamiltonianPath.run(input));
    expectValidLineReferences(hamiltonianPath, hamiltonianPath.run(input));
  });
});

/**
 * Regressions from the review of the pull request that added these two pages. Each one
 * is a claim the page made that was not true of what it drew or computed.
 */
describe('what the pages say matches what they do', () => {
  const g = (nodes: string[], edges: [string, string][]): GraphSpec => ({
    directed: false,
    weighted: false,
    nodes: nodes.map((id) => ({ id, label: id })),
    edges: edges.map(([from, to]) => ({ from, to })),
  });
  const messages = (trace: Trace<'graph'>): string[] =>
    trace.events.flatMap((e) => ('message' in e && e.message !== undefined ? [e.message] : []));

  it('never claims a circuit exists on degrees alone, when the edges are in two pieces', () => {
    // two disjoint triangles: every degree even, yet no single trail covers both
    const two = g(
      ['A', 'B', 'C', 'D', 'E', 'F'],
      [
        ['A', 'B'],
        ['B', 'C'],
        ['C', 'A'],
        ['D', 'E'],
        ['E', 'F'],
        ['F', 'D'],
      ],
    );
    const trace = eulerianPath.run({ graph: two });
    expect(result(trace).euler).toBe(false);
    expect(result(trace).kind, 'no trail exists, so none should be named').toBe('none');
    for (const message of messages(trace))
      expect(message, 'existence asserted before the edges were shown to be reachable').not.toMatch(
        /circuit exists/i,
      );
  });

  it('lists odd-degree nodes as a sentence rather than joining them all with "and"', () => {
    // a path of five nodes has two odd ends; a star has four
    const star = g(
      ['A', 'B', 'C', 'D', 'E'],
      [
        ['A', 'B'],
        ['A', 'C'],
        ['A', 'D'],
        ['A', 'E'],
      ],
    );
    const said = messages(eulerianPath.run({ graph: star })).find((m) => m.includes('odd degree'));
    expect(said).toBeDefined();
    expect(said, 'four names strung together with "and"').not.toMatch(/and .* and /);
  });

  it('frees the odd-degree highlight once the walk starts, so visits are visible', () => {
    const trace = eulerianPath.run({ graph: undirected(2, eulerianPath) });
    const snapshot = last(trace);
    const active = snapshot.highlights.find((h) => h.style === 'active');
    expect(active?.ids ?? [], 'the degree colouring outlived its step').toEqual([]);
  });

  it('bounds the trace it emits, and leaves no stale path behind when it gives up', () => {
    // a complete graph with an unreachable extra node: no path, and a huge search
    const nodes = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'Z'];
    const edges: [string, string][] = [];
    for (let i = 0; i < 9; i++)
      for (let j = i + 1; j < 9; j++) edges.push([nodes[i] ?? '', nodes[j] ?? '']);
    const trace = hamiltonianPath.run({ graph: g(nodes, edges) });
    expect(result(trace).stopped, 'this shape is meant to exhaust the budget').toBe(true);
    expect(trace.events.length, 'the budget did not bound the trace').toBeLessThan(1500);

    // whatever the panel shows at the end, the canvas has to agree with it
    const snapshot = last(trace);
    const shown = names(trace, 'path');
    const marked = new Set(snapshot.highlights.flatMap((h) => h.ids));
    const labels = [...marked].map((id) => snapshot.nodes[id]?.label ?? id);
    expect(labels.sort(), 'the panel and the canvas disagree').toEqual([...shown].sort());
  });
});

describe('degrees on graphs the editor cannot draw but a link could carry', () => {
  it('counts a self-loop twice, as leaving and re-entering the node', () => {
    // A has a loop plus two ordinary edges: degree 4, so every degree here is even
    const looped: GraphSpec = {
      directed: false,
      weighted: false,
      nodes: ['A', 'B', 'C'].map((id) => ({ id, label: id })),
      edges: [
        { from: 'A', to: 'A' },
        { from: 'A', to: 'B' },
        { from: 'B', to: 'C' },
        { from: 'C', to: 'A' },
      ],
    };
    const trace = eulerianPath.run({ graph: looped });
    const snapshot = last(trace);
    expect(snapshot.nodes.A?.meta.deg, 'a loop counted once').toBe(4);
    expect(result(trace).euler, 'every degree is even and the edges are in one piece').toBe(true);
    expect(result(trace).kind).toBe('circuit');
  });
});

describe('an empty graph', () => {
  const nothing: GraphSpec = { directed: false, weighted: false, nodes: [], edges: [] };

  it('is not described as a search that tried every order and failed', () => {
    const trace = hamiltonianPath.run({ graph: nothing });
    const said = trace.events.flatMap((e) =>
      'message' in e && e.message !== undefined ? [e.message] : [],
    );
    for (const message of said)
      expect(message, 'an account of a search that never happened').not.toMatch(
        /every start|every order/i,
      );
    expect(result(trace).found).toBe(false);
  });

  it('leaves the Euler page with an empty trail rather than a claim', () => {
    const trace = eulerianPath.run({ graph: nothing });
    expect(names(trace, 'trail')).toEqual([]);
  });
});
