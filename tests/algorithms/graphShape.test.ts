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

  /**
   * Ordered pairs joined by a single edge, counted off the edge list. An undirected edge marks
   * reach[a][b] and reach[b][a], so this is twice the drawn edge count on an undirected input;
   * the page's own starting matrix is built the same way and the two must not be confused.
   */
  function adjacentPairs(input: ReturnType<typeof generateGraphInput>): number {
    const spec = input.graph;
    const ids = spec.nodes.map((n) => n.id);
    const at = new Map(ids.map((id, i) => [id, i] as const));
    const adj = ids.map(() => ids.map(() => false));
    for (const e of spec.edges) {
      const a = at.get(e.from);
      const b = at.get(e.to);
      if (a === undefined || b === undefined) continue;
      const row = adj[a];
      if (row) row[b] = true;
      if (!spec.directed) {
        const back = adj[b];
        if (back) back[a] = true;
      }
    }
    return adj.flatMap((row, i) => row.filter((v, j) => i !== j && v)).length;
  }

  /** Every sentence that makes the closing comparison, so none of them can drift unnoticed. */
  const comparisons = (trace: Trace<'composite'>): string[] =>
    trace.events.map((e) => e.message ?? '').filter((m) => m.includes('up from'));

  /**
   * The number the closing sentence compares against counts cells of the starting matrix, not
   * edges of the graph the reader is looking at: on an undirected input one drawn edge fills two
   * cells, so naming it an edge count overstates the picture twofold. Seeds 2, 5, 8 and 11 take
   * the undirected preset, where the two units differ. The sum is pinned too, because the panel
   * row invites the reader to add the first and last and get the middle one.
   */
  it('compares against the ordered pairs a single edge joined, not the edge count', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = transitiveClosure.generateInput(seed);
      const joined = adjacentPairs(input);
      const trace = transitiveClosure.run(input);
      const closure = aux(trace, 'closure');
      expect(closure['joined by one edge'], `seed ${seed}`).toBe(joined);
      expect(joined + Number(closure['added by composition']), `seed ${seed}`).toBe(
        Number(closure['reachable pairs']),
      );
      const said = comparisons(trace);
      expect(said.length, `seed ${seed}`).toBeGreaterThan(0);
      for (const message of said)
        expect(message, `seed ${seed}`).toContain(
          `${String(joined)} ${joined === 1 ? 'pair' : 'pairs'} a single edge joined`,
        );
    }
  });

  /**
   * The same claim on a hand-made input, so the pin does not rest on the classic-7 preset
   * staying undirected: a two-edge path, four ordered pairs, and nothing else to confuse them.
   */
  it('counts both cells of an undirected edge', () => {
    const input: ReturnType<typeof generateGraphInput> = {
      ...transitiveClosure.generateInput(1),
      graph: {
        directed: false,
        weighted: false,
        nodes: [{ id: 'n0' }, { id: 'n1' }, { id: 'n2' }],
        edges: [
          { from: 'n0', to: 'n1' },
          { from: 'n1', to: 'n2' },
        ],
      },
    };
    const joined = adjacentPairs(input);
    // Worth asserting: the case only bites where the two counts differ.
    expect(joined).not.toBe(input.graph.edges.length);
    const trace = transitiveClosure.run(input);
    const closure = aux(trace, 'closure');
    expect(closure['joined by one edge']).toBe(joined);
    expect(joined + Number(closure['added by composition'])).toBe(
      Number(closure['reachable pairs']),
    );
    const said = comparisons(trace);
    expect(said.length).toBeGreaterThan(0);
    for (const message of said)
      expect(message).toContain(`${String(joined)} pairs a single edge joined`);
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
