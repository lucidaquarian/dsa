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
