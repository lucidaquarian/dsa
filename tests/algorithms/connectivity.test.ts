import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { articulationPoints } from '@/algorithms/graphs/articulationPoints';
import { bridges } from '@/algorithms/graphs/bridges';
import { generateGraph, type GraphKind } from '@/algorithms/graphs/generate';
import { kosarajuScc } from '@/algorithms/graphs/kosarajuScc';
import { tarjanScc } from '@/algorithms/graphs/tarjanScc';
import { createGraphSnapshot, neighbors, nodeIds, type GraphSpec } from '@/engine/reducers/graph';
import type { AlgorithmMeta } from '@/engine/registry';
import type { GraphSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = (trace: Trace<'graph'>): GraphSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

/** Reference SCC: Kosaraju on plain structures, as a set of sorted label groups. */
function refScc(spec: GraphSpec): string[][] {
  const s = createGraphSnapshot({ ...spec, directed: true });
  const ids = nodeIds(s);
  const seen = new Set<string>();
  const order: string[] = [];
  const walk = (u: string): void => {
    seen.add(u);
    for (const nb of neighbors(s, u)) if (!seen.has(nb.to)) walk(nb.to);
    order.push(u);
  };
  for (const id of ids) if (!seen.has(id)) walk(id);
  const back = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const u of ids) for (const nb of neighbors(s, u)) back.get(nb.to)?.push(u);
  const assigned = new Set<string>();
  const out: string[][] = [];
  for (const root of [...order].reverse()) {
    if (assigned.has(root)) continue;
    const group: string[] = [];
    const stack = [root];
    assigned.add(root);
    while (stack.length > 0) {
      const u = stack.pop();
      if (u === undefined) continue;
      group.push(u);
      for (const v of back.get(u) ?? []) {
        if (assigned.has(v)) continue;
        assigned.add(v);
        stack.push(v);
      }
    }
    out.push(group.map((id) => s.nodes[id]?.label ?? id).sort());
  }
  return out.sort((a, b) => (a[0] ?? '').localeCompare(b[0] ?? ''));
}

/** Number of connected components of an undirected graph, optionally without one node. */
function componentCount(spec: GraphSpec, without: string | null = null, withoutEdge = ''): number {
  const s = createGraphSnapshot({ ...spec, directed: false });
  const ids = nodeIds(s).filter((id) => id !== without);
  const seen = new Set<string>();
  let count = 0;
  for (const id of ids) {
    if (seen.has(id)) continue;
    count += 1;
    const stack = [id];
    seen.add(id);
    while (stack.length > 0) {
      const u = stack.pop();
      if (u === undefined) continue;
      for (const nb of neighbors(s, u)) {
        if (nb.to === without || nb.edgeId === withoutEdge || seen.has(nb.to)) continue;
        seen.add(nb.to);
        stack.push(nb.to);
      }
    }
  }
  return count;
}

/** Cut vertices by definition: removing one raises the number of components. */
function refCutVertices(spec: GraphSpec): string[] {
  const s = createGraphSnapshot({ ...spec, directed: false });
  const base = componentCount(spec);
  return nodeIds(s)
    .filter((id) => componentCount(spec, id) > base)
    .map((id) => s.nodes[id]?.label ?? id)
    .sort();
}

/** Bridges by definition: removing one raises the number of components. */
function refBridges(spec: GraphSpec): string[] {
  const s = createGraphSnapshot({ ...spec, directed: false });
  const base = componentCount(spec);
  return Object.values(s.edges)
    .filter((e) => componentCount(spec, null, e.id) > base)
    .map((e) => [s.nodes[e.from]?.label ?? e.from, s.nodes[e.to]?.label ?? e.to].sort().join('–'))
    .sort();
}

/** The components an SCC algorithm reports, from the auxiliary panel it fills in. */
function sccFromTrace(trace: Trace<'graph'>): string[][] {
  const aux = last(trace).auxiliary.components;
  const state = aux?.state;
  const groups = Array.isArray(state) ? state.map((g) => String(g)) : [];
  return groups
    .map((g) => g.split(' ').filter(Boolean).sort())
    .sort((a, b) => (a[0] ?? '').localeCompare(b[0] ?? ''));
}

/** Every node that carries any highlight in the final snapshot. */
function highlighted(trace: Trace<'graph'>): string[] {
  const snapshot = last(trace);
  return [...new Set(snapshot.highlights.flatMap((h) => h.ids))]
    .map((id) => snapshot.nodes[id]?.label ?? id)
    .sort();
}

/** Distinct colours each SCC page cycles through before repeating one. */
const PALETTE = 7;

const KINDS: GraphKind[] = ['connected', 'dag', 'cycle', 'tree', 'disconnected', 'bipartite'];

describe.each([
  ['Tarjan', tarjanScc],
  ['Kosaraju', kosarajuScc],
])('%s SCC', (_name, meta: AlgorithmMeta) => {
  it('finds the same components as a reference implementation, on seeded graphs', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const input = meta.generateInput(seed) as { graph: GraphSpec };
      const spec = { ...input.graph, directed: true };
      expect(
        sccFromTrace(meta.run({ ...input, graph: spec }) as Trace<'graph'>),
        `seed ${seed}`,
      ).toEqual(refScc(spec));
    }
  });

  it('finds the same components on random directed graphs (property)', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...KINDS),
        fc.integer({ min: 1, max: 200 }),
        fc.integer({ min: 3, max: 9 }),
        (kind, seed, size) => {
          const graph = generateGraph(kind, seed, size, { directed: true });
          const spec = { ...graph, directed: true };
          expect(sccFromTrace(meta.run({ graph: spec }) as Trace<'graph'>)).toEqual(refScc(spec));
        },
      ),
      { numRuns: 60 },
    );
  });

  it('puts every node in exactly one component, and colours all of them', () => {
    const input = meta.generateInput(4) as { graph: GraphSpec };
    const trace = meta.run(input) as Trace<'graph'>;
    const labels = sccFromTrace(trace).flat();
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels.length).toBe(input.graph.nodes.length);
    // Colours cycle, so a later component must not steal the colour of an earlier one.
    expect(highlighted(trace)).toEqual([...labels].sort());
  });

  /**
   * Reading the colours per style rather than as one set. Unioning them can only find a
   * node with no colour at all; it cannot see a node wearing another component's colour,
   * or two components sharing one. Both were possible while the component palette held a
   * style the search also used for its own state.
   */
  it('gives each component a colour of its own, across kinds, seeds and sizes', () => {
    const problems: string[] = [];
    for (const kind of KINDS) {
      for (let seed = 1; seed <= 12; seed++) {
        for (const size of [5, 7, 9]) {
          const spec = generateGraph(kind, seed, size, { directed: true });
          const trace = meta.run({ graph: spec }) as Trace<'graph'>;
          const snapshot = last(trace);
          const where = `${kind}/${String(seed)}/${String(size)}`;

          const styleOf = new Map<string, string[]>();
          for (const group of snapshot.highlights)
            for (const id of group.ids) {
              const label = snapshot.nodes[id]?.label ?? id;
              styleOf.set(label, [...(styleOf.get(label) ?? []), group.style]);
            }
          const components = sccFromTrace(trace);
          for (const label of components.flat()) {
            const styles = styleOf.get(label) ?? [];
            if (styles.length === 0) problems.push(`${where}: ${label} has no colour`);
            else if (styles.length > 1) problems.push(`${where}: ${label} has ${styles.join('+')}`);
          }
          // every node of one component wears one style
          const used = new Set<string>();
          components.forEach((component, index) => {
            const styles = new Set(component.map((label) => (styleOf.get(label) ?? []).join()));
            if (styles.size > 1)
              problems.push(`${where}: component ${String(index)} is two colours`);
            for (const style of styles) used.add(style);
          });
          // the palette holds seven, so colours repeat only once there are more components
          // than that — never before, which is what a style shared with the search would do
          const expected = Math.min(components.length, PALETTE);
          if (used.size !== expected)
            problems.push(
              `${where}: ${String(components.length)} components wear ${String(used.size)} ` +
                `colours, expected ${String(expected)}`,
            );
        }
      }
    }
    expect(problems.slice(0, 5)).toEqual([]);
  });

  it('references only real, executable source lines, and is deterministic', () => {
    const input = meta.generateInput(5);
    expectValidLineReferences(meta, meta.run(input));
    expect(meta.run(input)).toEqual(meta.run(input));
  });

  it('handles a single node and a graph with no edges', () => {
    const alone: GraphSpec = {
      directed: true,
      weighted: false,
      nodes: [{ id: 'n0', label: 'A' }],
      edges: [],
    };
    expect(sccFromTrace(meta.run({ graph: alone }) as Trace<'graph'>)).toEqual([['A']]);
    const loose: GraphSpec = {
      directed: true,
      weighted: false,
      nodes: [
        { id: 'n0', label: 'A' },
        { id: 'n1', label: 'B' },
      ],
      edges: [],
    };
    expect(sccFromTrace(meta.run({ graph: loose }) as Trace<'graph'>)).toEqual([['A'], ['B']]);
  });
});

describe('Tarjan and Kosaraju', () => {
  it('agree with each other on the same graphs', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const graph = generateGraph('connected', seed, 7, { directed: true });
      const spec = { ...graph, directed: true };
      expect(sccFromTrace(tarjanScc.run({ graph: spec }))).toEqual(
        sccFromTrace(kosarajuScc.run({ graph: spec })),
      );
    }
  });

  it('collapses a cycle into one component and keeps a DAG apart', () => {
    const cycle = generateGraph('cycle', 3, 5, { directed: true });
    expect(sccFromTrace(tarjanScc.run({ graph: { ...cycle, directed: true } }))).toHaveLength(1);
    const dag = generateGraph('dag', 3, 6, { directed: true });
    const groups = sccFromTrace(tarjanScc.run({ graph: { ...dag, directed: true } }));
    expect(groups).toHaveLength(6);
    expect(groups.every((g) => g.length === 1)).toBe(true);
  });
});

/** Labels in the final snapshot marked with the style the algorithm uses for its answer. */
function marked(trace: Trace<'graph'>, style: string): string[] {
  const snapshot = last(trace);
  return snapshot.highlights
    .filter((h) => h.style === style)
    .flatMap((h) => h.ids.map((id) => snapshot.nodes[id]?.label ?? id))
    .sort();
}

function markedEdges(trace: Trace<'graph'>, style: string): string[] {
  const snapshot = last(trace);
  return snapshot.edgeHighlights
    .filter((h) => h.style === style)
    .flatMap((h) =>
      h.ids.map((id) => {
        const e = snapshot.edges[id];
        if (!e) return id;
        return [snapshot.nodes[e.from]?.label ?? e.from, snapshot.nodes[e.to]?.label ?? e.to]
          .sort()
          .join('–');
      }),
    )
    .sort();
}

/** The first sentence a page narrates: its opening claim, before any step of the walk. */
function opening(trace: Trace<'graph'>): string {
  return trace.events.flatMap((e) => (typeof e.message === 'string' ? [e.message] : []))[0] ?? '';
}

describe('Articulation points', () => {
  it('matches removal by definition on seeded graphs', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const input = articulationPoints.generateInput(seed);
      expect(marked(articulationPoints.run(input), 'error'), `seed ${seed}`).toEqual(
        refCutVertices(input.graph),
      );
    }
  });

  it('matches removal by definition on random graphs (property)', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...KINDS),
        fc.integer({ min: 1, max: 200 }),
        fc.integer({ min: 3, max: 9 }),
        (kind, seed, size) => {
          const graph = generateGraph(kind, seed, size);
          expect(marked(articulationPoints.run({ graph }), 'error')).toEqual(refCutVertices(graph));
        },
      ),
      { numRuns: 60 },
    );
  });

  it('finds the middle of a path and nothing on a cycle', () => {
    const path: GraphSpec = {
      directed: false,
      weighted: false,
      nodes: [
        { id: 'n0', label: 'A' },
        { id: 'n1', label: 'B' },
        { id: 'n2', label: 'C' },
      ],
      edges: [
        { from: 'n0', to: 'n1' },
        { from: 'n1', to: 'n2' },
      ],
    };
    expect(marked(articulationPoints.run({ graph: path }), 'error')).toEqual(['B']);
    const triangle: GraphSpec = {
      ...path,
      edges: [...path.edges, { from: 'n2', to: 'n0' }],
    };
    expect(marked(articulationPoints.run({ graph: triangle }), 'error')).toEqual([]);
  });

  /**
   * The opening sentence used to promise a split "in two". The definition caps nothing at
   * two — a cut vertex of degree d can sit on d branches that meet only at it, so removing it
   * leaves up to d pieces — and the page's own first input is the counterexample, so the piece
   * counts here are measured from that graph rather than read off the page.
   */
  it('opens by promising more pieces than before, not a split in two', () => {
    const input = articulationPoints.generateInput(1);
    const spec = { ...input.graph, directed: false };
    const snapshot = createGraphSnapshot(spec);
    const base = componentCount(spec);
    const pieces = new Map(
      nodeIds(snapshot).map((id) => [snapshot.nodes[id]?.label ?? id, componentCount(spec, id)]),
    );
    const maxPieces = Math.max(...pieces.values());
    // Seed 1 is a three-branch tree, whole: removing its busiest node leaves three pieces, so
    // "in two" is already false on the first graph a reader of this page is shown.
    expect(base).toBe(1);
    expect(maxPieces).toBeGreaterThan(2);
    // And the page marks that node, so the sentence is describing one it goes on to flag.
    const worst = [...pieces].flatMap(([label, n]) => (n === maxPieces ? [label] : []));
    const reported = marked(articulationPoints.run(input), 'error');
    expect(reported).toEqual(refCutVertices(spec));
    expect(worst.filter((label) => !reported.includes(label))).toEqual([]);

    const first = opening(articulationPoints.run(input));
    expect(first).toMatch(/cut vertex/);
    expect(first).toMatch(/into more pieces/);
    expect(first).not.toMatch(/\bin(to)?\s+two\b/i);
  });

  it('references only real, executable source lines, and is deterministic', () => {
    const input = articulationPoints.generateInput(6);
    expectValidLineReferences(articulationPoints, articulationPoints.run(input));
    expect(articulationPoints.run(input)).toEqual(articulationPoints.run(input));
  });
});

describe('Articulation points and bridges', () => {
  /** Two edges between the same pair: the second is a genuine way round the first. */
  const doubled: GraphSpec = {
    directed: false,
    weighted: false,
    nodes: [
      { id: 'n0', label: 'A' },
      { id: 'n1', label: 'B' },
      { id: 'n2', label: 'C' },
    ],
    edges: [
      { from: 'n0', to: 'n1' },
      { from: 'n0', to: 'n1' },
      { from: 'n1', to: 'n2' },
    ],
  };

  it('treats a doubled edge as a way round, in both algorithms', () => {
    // Neither copy of A–B is a bridge, because the other one survives its removal.
    expect(markedEdges(bridges.run({ graph: doubled }), 'error')).toEqual(['B–C']);
    // B still holds C on, but A does not hold B on.
    expect(marked(articulationPoints.run({ graph: doubled }), 'error')).toEqual(['B']);
  });

  it('agrees on the low-link of every node', () => {
    const lows = (trace: Trace<'graph'>) => {
      const snapshot = last(trace);
      return Object.values(snapshot.nodes)
        .map((n) => `${n.label}:${String(n.meta.low ?? '')}`)
        .sort();
    };
    for (const graph of [doubled, generateGraph('connected', 9, 7), generateGraph('tree', 2, 6)]) {
      expect(lows(articulationPoints.run({ graph }))).toEqual(lows(bridges.run({ graph })));
    }
  });
});

describe('Bridges', () => {
  it('matches removal by definition on seeded graphs', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const input = bridges.generateInput(seed);
      expect(markedEdges(bridges.run(input), 'error'), `seed ${seed}`).toEqual(
        refBridges(input.graph),
      );
    }
  });

  it('matches removal by definition on random graphs (property)', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...KINDS),
        fc.integer({ min: 1, max: 200 }),
        fc.integer({ min: 3, max: 9 }),
        (kind, seed, size) => {
          const graph = generateGraph(kind, seed, size);
          expect(markedEdges(bridges.run({ graph }), 'error')).toEqual(refBridges(graph));
        },
      ),
      { numRuns: 60 },
    );
  });

  it('calls every edge of a tree a bridge and none of a cycle', () => {
    const tree = generateGraph('tree', 5, 6);
    expect(markedEdges(bridges.run({ graph: tree }), 'error')).toHaveLength(tree.edges.length);
    const cycle = generateGraph('cycle', 5, 6);
    expect(markedEdges(bridges.run({ graph: cycle }), 'error')).toEqual([]);
  });

  it('references only real, executable source lines, and is deterministic', () => {
    const input = bridges.generateInput(7);
    expectValidLineReferences(bridges, bridges.run(input));
    expect(bridges.run(input)).toEqual(bridges.run(input));
  });
});
