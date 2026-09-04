import { describe, expect, it } from 'vitest';
import type { generateGraphInput } from '@/algorithms/graphs/input';
import { transitiveClosure } from '@/algorithms/graphs/transitiveClosure';
import { graphTranspose } from '@/algorithms/graphs/transpose';
import type { CompositeSnapshot, Trace } from '@/engine/trace';

const last = (trace: Trace<'composite'>): CompositeSnapshot =>
  trace.snapshots.at(-1) ?? trace.initial;

const aux = (trace: Trace<'composite'>, name: string): Record<string, unknown> => {
  const state = last(trace).auxiliary[name]?.state;
  return typeof state === 'object' && state !== null && !Array.isArray(state)
    ? (state as Record<string, unknown>)
    : {};
};

const cells = (trace: Trace<'composite'>, panelName: string): number[][] => {
  const state = last(trace).panels.find((p) => p.name === panelName)?.state as
    { cells?: (number | string | null)[][] } | undefined;
  return (state?.cells ?? []).map((row) => row.map((v) => Number(v)));
};

describe('Transitive closure', () => {
  /**
   * Breadth-first search from every node: the O(V·(V+E)) definition Warshall's triple loop
   * replaces. It shares no code with the page and works from the edge list directly.
   */
  function reachableBySearch(input: ReturnType<typeof generateGraphInput>): boolean[][] {
    const spec = input.graph;
    const ids = spec.nodes.map((n) => n.id);
    const at = new Map(ids.map((id, i) => [id, i] as const));
    const out = ids.map((): number[] => []);
    for (const e of spec.edges) {
      const a = at.get(e.from);
      const b = at.get(e.to);
      if (a === undefined || b === undefined) continue;
      out[a]?.push(b);
      if (!spec.directed) out[b]?.push(a);
    }
    return ids.map((_, start) => {
      const seen = ids.map(() => false);
      const queue = [start];
      seen[start] = true;
      while (queue.length > 0) {
        const cur = queue.shift();
        if (cur === undefined) continue;
        for (const next of out[cur] ?? []) {
          if (!seen[next]) {
            seen[next] = true;
            queue.push(next);
          }
        }
      }
      return seen;
    });
  }

  it('agrees with a search from every node, across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = transitiveClosure.generateInput(seed);
      const expected = reachableBySearch(input).map((row) => row.map((v) => (v ? 1 : 0)));
      expect(cells(transitiveClosure.run(input), 'matrix'), `seed ${seed}`).toEqual(expected);
    }
  });

  /** A node reaches itself by a path of length zero, which is not a special case bolted on. */
  it('marks the whole diagonal', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const grid = cells(transitiveClosure.run(transitiveClosure.generateInput(seed)), 'matrix');
      grid.forEach((row, i) => {
        expect(row[i], `seed ${seed} node ${String(i)}`).toBe(1);
      });
    }
  });

  /** Reachability is transitive: if the matrix says i→k and k→j, it must say i→j. */
  it('leaves a matrix that is closed under composition', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const g = cells(transitiveClosure.run(transitiveClosure.generateInput(seed)), 'matrix');
      const n = g.length;
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < n; k++) {
          for (let j = 0; j < n; j++) {
            if (g[i]?.[k] === 1 && g[k]?.[j] === 1) {
              expect(g[i]?.[j], `seed ${seed}: ${String(i)}→${String(k)}→${String(j)}`).toBe(1);
            }
          }
        }
      }
    }
  });

  it('counts the pairs it says it added', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const trace = transitiveClosure.run(transitiveClosure.generateInput(seed));
      const g = cells(trace, 'matrix');
      const offDiagonal = g.flatMap((row, i) => row.filter((v, j) => i !== j && v === 1)).length;
      expect(aux(trace, 'closure')['reachable pairs'], `seed ${seed}`).toBe(offDiagonal);
    }
  });
});

describe('Transpose and degree sequences', () => {
  const degrees = (input: ReturnType<typeof generateGraphInput>) => {
    const spec = input.graph;
    const ids = spec.nodes.map((n) => n.id);
    const at = new Map(ids.map((id, i) => [id, i] as const));
    const out = ids.map(() => 0);
    const inn = ids.map(() => 0);
    for (const e of spec.edges) {
      const a = at.get(e.from);
      const b = at.get(e.to);
      if (a === undefined || b === undefined) continue;
      out[a] = (out[a] ?? 0) + 1;
      inn[b] = (inn[b] ?? 0) + 1;
    }
    return { out, inn };
  };

  /** The transpose swaps the two rows exactly — that is the whole claim of the last frame. */
  it('ends with the two degree rows swapped, across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = graphTranspose.generateInput(seed);
      const { out, inn } = degrees(input);
      const grid = cells(graphTranspose.run(input), 'degrees');
      expect(grid[0], `seed ${seed} out row`).toEqual(inn);
      expect(grid[1], `seed ${seed} in row`).toEqual(out);
    }
  });

  /** Every edge is counted once at each end, so both sums are the edge count. */
  it('has both degree sums equal to the number of edges', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = graphTranspose.generateInput(seed);
      const { out, inn } = degrees(input);
      const edges = input.graph.edges.length;
      expect(
        out.reduce((a, b) => a + b, 0),
        `seed ${seed}`,
      ).toBe(edges);
      expect(
        inn.reduce((a, b) => a + b, 0),
        `seed ${seed}`,
      ).toBe(edges);
      expect(aux(graphTranspose.run(input), 'shape').edges, `seed ${seed}`).toBe(edges);
    }
  });

  it('reports the out-degree sequence in descending order', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = graphTranspose.generateInput(seed);
      const reported = String(aux(graphTranspose.run(input), 'shape')['out-degrees'])
        .split(' ')
        .map(Number);
      expect(reported, `seed ${seed}`).toEqual([...degrees(input).out].sort((a, b) => b - a));
    }
  });

  it('counts sources and sinks as the nodes with nothing arriving or leaving', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = graphTranspose.generateInput(seed);
      const { out, inn } = degrees(input);
      const shape = aux(graphTranspose.run(input), 'shape');
      expect(shape.sources, `seed ${seed}`).toBe(inn.filter((d) => d === 0).length);
      expect(shape.sinks, `seed ${seed}`).toBe(out.filter((d) => d === 0).length);
    }
  });
});

describe('both pages', () => {
  it('are deterministic', () => {
    const a = transitiveClosure.generateInput(4);
    expect(transitiveClosure.run(a)).toEqual(transitiveClosure.run(a));
    const b = graphTranspose.generateInput(4);
    expect(graphTranspose.run(b)).toEqual(graphTranspose.run(b));
  });
});

describe('what the closure leaves on the last frame', () => {
  /** The run is over, so a marker still pointing at some k is claiming a round is in progress. */
  it('clears the k marker once every round has been done', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const grid = last(transitiveClosure.run(transitiveClosure.generateInput(seed))).panels.find(
        (p) => p.name === 'matrix',
      )?.state as { pointers?: Record<string, unknown> } | undefined;
      expect(Object.keys(grid?.pointers ?? {}), `seed ${seed}`).toEqual([]);
    }
  });
});
