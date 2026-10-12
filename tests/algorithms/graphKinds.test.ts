import { describe, expect, it } from 'vitest';
import { edgeKinds } from '@/algorithms/graphs/edgeKinds';
import { graphTypes } from '@/algorithms/graphs/graphTypes';
import { generateGraphInput } from '@/algorithms/graphs/input';
import {
  EDGE_KINDS,
  generateEdgeKindInput,
  graphForKind,
  referenceAdjacency,
  referenceDegrees,
  referenceInOut,
  type EdgeKind,
} from '@/algorithms/graphs/kindsInput';
import type { GraphSpec } from '@/engine/reducers/graph';
import type { GraphSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const SEEDS = Array.from({ length: 16 }, (_, i) => i + 1);

const last = (trace: Trace): GraphSnapshot =>
  (trace.snapshots[trace.snapshots.length - 1] ?? trace.initial) as GraphSnapshot;

const aux = (trace: Trace, name: string): Record<string, unknown> =>
  (last(trace).auxiliary[name]?.state ?? {}) as Record<string, unknown>;

const message = (trace: Trace): string => {
  for (let i = trace.events.length - 1; i >= 0; i--) {
    const text = trace.events[i]?.message;
    if (typeof text === 'string') return text;
  }
  return '';
};

/** The page's adjacency panel, read back as label -> neighbour labels with weights stripped. */
const shownAdjacency = (kind: EdgeKind): Record<string, string[]> => {
  const panel = aux(edgeKinds.run({ kind }), 'adjacency');
  const out: Record<string, string[]> = {};
  for (const [node, entries] of Object.entries(panel)) {
    const text = String(entries);
    out[node] = text === '—' ? [] : text.split(' ').map((one) => one.replace(/\(\d+\)$/, ''));
  }
  return out;
};

/** The same, keyed by label, from the reference built straight from the definitions. */
const referenceByLabel = (spec: GraphSpec): Record<string, string[]> => {
  const label = new Map(spec.nodes.map((n) => [n.id, n.label ?? n.id]));
  const out: Record<string, string[]> = {};
  for (const [id, list] of Object.entries(referenceAdjacency(spec)))
    out[label.get(id) ?? id] = list.map((one) => label.get(one) ?? one);
  return out;
};

describe('Kinds of edge', () => {
  it('builds the adjacency list the definitions call for, on every kind', () => {
    for (const kind of EDGE_KINDS)
      expect(shownAdjacency(kind), kind).toEqual(referenceByLabel(graphForKind(kind)));
  });

  it('records an undirected edge twice and a directed edge once', () => {
    // The distinction the whole page exists for, checked by counting entries rather than by
    // reading the narration: an undirected edge list is twice the length of the edge list.
    for (const kind of EDGE_KINDS) {
      const spec = graphForKind(kind);
      const entries = Object.values(shownAdjacency(kind)).reduce((a, b) => a + b.length, 0);
      const loops = spec.edges.filter((e) => e.from === e.to).length;
      expect(entries, kind).toBe(spec.directed ? spec.edges.length : spec.edges.length * 2 - loops);
    }
  });

  it('keeps both of a multigraph’s parallel edges instead of folding them into one', () => {
    const shown = shownAdjacency('multigraph');
    expect(shown.A?.filter((one) => one === 'B')).toHaveLength(2);
    expect(shown.B?.filter((one) => one === 'A')).toHaveLength(2);
  });

  it('counts a loop twice in the degree but once in the list', () => {
    // The case that catches a degree implemented as "length of the neighbour list".
    const trace = edgeKinds.run({ kind: 'self-loop' });
    expect(
      String(aux(trace, 'adjacency').A)
        .split(' ')
        .filter((one) => one === 'A'),
    ).toHaveLength(1);
    expect(Number(aux(trace, 'degree').A)).toBe(3);
  });

  it('agrees with a separate degree count, and the totals obey the handshake lemma', () => {
    for (const kind of EDGE_KINDS) {
      const spec = graphForKind(kind);
      const label = new Map(spec.nodes.map((n) => [n.id, n.label ?? n.id]));
      const trace = edgeKinds.run({ kind });
      if (spec.directed) {
        const ref = referenceInOut(spec);
        const shown = aux(trace, 'out/in');
        for (const node of spec.nodes)
          expect(String(shown[label.get(node.id) ?? '']), `${kind} ${node.id}`).toBe(
            `${String(ref.out[node.id])}/${String(ref.in[node.id])}`,
          );
        const totalOut = Object.values(ref.out).reduce((a, b) => a + b, 0);
        const totalIn = Object.values(ref.in).reduce((a, b) => a + b, 0);
        expect(totalOut).toBe(spec.edges.length);
        expect(totalIn).toBe(spec.edges.length);
      } else {
        const ref = referenceDegrees(spec);
        const shown = aux(trace, 'degree');
        for (const node of spec.nodes)
          expect(Number(shown[label.get(node.id) ?? '']), `${kind} ${node.id}`).toBe(ref[node.id]);
        // Every edge contributes two to the total, a loop included — that is why a loop is two.
        expect(Object.values(ref).reduce((a, b) => a + b, 0)).toBe(spec.edges.length * 2);
      }
    }
  });

  it('leaves the counts written on the drawing, not only in the panel', () => {
    for (const kind of EDGE_KINDS) {
      const spec = graphForKind(kind);
      const snapshot = last(edgeKinds.run({ kind }));
      const key = spec.directed ? 'out/in' : 'deg';
      for (const node of spec.nodes)
        expect(snapshot.nodes[node.id]?.meta?.[key], `${kind} ${node.id}`).toBeDefined();
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const input = generateEdgeKindInput(seed);
      const a = edgeKinds.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(edgeKinds.run(input).events));
      expectValidLineReferences(edgeKinds, a);
    }
    for (const kind of EDGE_KINDS) expectValidLineReferences(edgeKinds, edgeKinds.run({ kind }));
  });

  it('offers every kind the catalogue names, and the generator reaches all of them', () => {
    expect(EDGE_KINDS).toEqual(['undirected', 'directed', 'weighted', 'multigraph', 'self-loop']);
    const reached = new Set(SEEDS.map((seed) => generateEdgeKindInput(seed).kind));
    expect([...reached].sort()).toEqual([...EDGE_KINDS].sort());
  });
});

// --- an independent classifier, written from the definitions ---------------

interface Ref {
  connected: boolean;
  acyclic: boolean;
  bipartite: boolean;
  tree: boolean;
  complete: boolean;
}

function classify(spec: GraphSpec): Ref {
  const ids = spec.nodes.map((n) => n.id);
  const n = ids.length;
  const e = spec.edges.length;
  const undirected = new Map(ids.map((id) => [id, [] as string[]]));
  for (const edge of spec.edges) {
    undirected.get(edge.from)?.push(edge.to);
    if (edge.from !== edge.to) undirected.get(edge.to)?.push(edge.from);
  }
  // Connected: reachable set from the first node, ignoring direction.
  const seen = new Set<string>([ids[0] ?? '']);
  const stack = [ids[0] ?? ''];
  while (stack.length > 0) {
    const at = stack.pop();
    if (at === undefined) continue;
    for (const to of undirected.get(at) ?? [])
      if (!seen.has(to)) {
        seen.add(to);
        stack.push(to);
      }
  }
  const connected = seen.size === n;

  // Acyclic: for an undirected graph a component with k nodes and k − 1 edges has no cycle, so
  // count edges per component; for a directed graph, a Kahn peel that empties is a DAG.
  let acyclic: boolean;
  if (spec.directed) {
    const indeg = new Map(ids.map((id) => [id, 0]));
    for (const edge of spec.edges) indeg.set(edge.to, (indeg.get(edge.to) ?? 0) + 1);
    const ready = ids.filter((id) => (indeg.get(id) ?? 0) === 0);
    let removed = 0;
    while (ready.length > 0) {
      const at = ready.pop();
      if (at === undefined) continue;
      removed++;
      for (const edge of spec.edges.filter((one) => one.from === at)) {
        indeg.set(edge.to, (indeg.get(edge.to) ?? 0) - 1);
        if ((indeg.get(edge.to) ?? 0) === 0) ready.push(edge.to);
      }
    }
    acyclic = removed === n;
  } else {
    const parent = new Map(ids.map((id) => [id, id]));
    const find = (x: string): string => {
      let at = x;
      while ((parent.get(at) ?? at) !== at) at = parent.get(at) ?? at;
      return at;
    };
    acyclic = true;
    for (const edge of spec.edges) {
      const a = find(edge.from);
      const b = find(edge.to);
      if (a === b) acyclic = false;
      else parent.set(a, b);
    }
  }

  // Bipartite: two-colour the underlying undirected graph.
  const side = new Map<string, number>();
  let bipartite = true;
  for (const root of ids) {
    if (side.has(root)) continue;
    side.set(root, 0);
    const q = [root];
    while (q.length > 0) {
      const at = q.shift();
      if (at === undefined) continue;
      for (const to of undirected.get(at) ?? []) {
        if (!side.has(to)) {
          side.set(to, 1 - (side.get(at) ?? 0));
          q.push(to);
        } else if (side.get(to) === side.get(at)) bipartite = false;
      }
    }
  }

  const full = spec.directed ? n * (n - 1) : (n * (n - 1)) / 2;
  return {
    connected,
    acyclic,
    bipartite,
    tree: connected && acyclic && e === n - 1,
    complete: e === full && full > 0,
  };
}

/**
 * Does the graph hold a cycle of odd length? Brute force over simple paths, written from the
 * definition and only fit for the small graphs here. `followArrows` walks the arcs as drawn;
 * otherwise every edge is walked both ways, which is the skeleton the two-colouring colours — and
 * the two answers can differ, which is the whole reason the colouring verdict needs qualifying.
 */
function hasOddCycle(spec: GraphSpec, followArrows: boolean): boolean {
  // A self-loop is a closed walk of length one, and one is odd.
  if (spec.edges.some((edge) => edge.from === edge.to)) return true;
  const bothWays = !(spec.directed && followArrows);
  const ids = spec.nodes.map((n) => n.id);
  const next = new Map(ids.map((id) => [id, [] as string[]]));
  for (const edge of spec.edges) {
    next.get(edge.from)?.push(edge.to);
    if (bothWays) next.get(edge.to)?.push(edge.from);
  }
  // Every cycle runs through some node, so a vertex-simple walk started at each node in turn and
  // closed back onto its start finds them all. Length two is one edge walked there and back when
  // direction is ignored, and is even in any case, so three is the shortest length that counts.
  const path: string[] = [];
  const onPath = new Set<string>();
  const walk = (root: string, at: string): boolean => {
    for (const to of next.get(at) ?? []) {
      if (to === root) {
        if (path.length >= 3 && path.length % 2 === 1) return true;
        continue;
      }
      if (onPath.has(to)) continue;
      onPath.add(to);
      path.push(to);
      if (walk(root, to)) return true;
      path.pop();
      onPath.delete(to);
    }
    return false;
  };
  for (const root of ids) {
    path.length = 0;
    path.push(root);
    onPath.clear();
    onPath.add(root);
    if (walk(root, root)) return true;
  }
  return false;
}

const KINDS = [
  'connected',
  'tree',
  'dag',
  'bipartite',
  'complete',
  'cycle',
  'disconnected',
  'grid',
];

describe('What shape is this graph?', () => {
  const verdictOf = (input: ReturnType<typeof generateGraphInput>) => {
    const panel = aux(graphTypes.run(input), 'verdict');
    return {
      connected: String(panel.connected).startsWith('yes'),
      acyclic: panel.acyclic === 'yes',
      bipartite: panel.bipartite === 'yes',
      tree: panel.tree === 'yes',
      complete: panel.complete === 'yes',
    };
  };

  it('agrees with a classifier written separately from the definitions', () => {
    for (const seed of SEEDS) {
      const input = generateGraphInput(seed, {
        kinds: KINDS as never,
        size: { min: 4, max: 12, default: 8 },
      });
      expect(verdictOf(input), `seed ${String(seed)} (${String(input.graphKind)})`).toEqual(
        classify(input.graph),
      );
    }
  });

  it('gets the shape right on graphs built to be each type', () => {
    // Naming the expected answer per generator, so a classifier that agreed with a matching bug
    // in the reference would still be caught.
    const expected: Record<string, Partial<Ref>> = {
      tree: { connected: true, acyclic: true, tree: true },
      dag: { acyclic: true },
      cycle: { connected: true, acyclic: false, tree: false },
      complete: { connected: true, complete: true },
      bipartite: { bipartite: true },
      disconnected: { connected: false, tree: false },
      grid: { connected: true, bipartite: true },
    };
    for (const [kind, want] of Object.entries(expected)) {
      const input = generateGraphInput(3, {
        kinds: [kind] as never,
        size: { min: 4, max: 12, default: 8 },
      });
      const got = verdictOf(input);
      for (const [key, value] of Object.entries(want))
        expect(got[key as keyof Ref], `${kind}: ${key}`).toBe(value);
    }
  });

  /** The narration on line 8 of the displayed source — the tree/forest/DAG verdict. */
  const shapeSentence = (trace: Trace): string => {
    for (const event of trace.events)
      if (event.line === 8 && typeof event.message === 'string') return event.message;
    return '';
  };

  /** The narration on line 6 of the displayed source — the two-colouring verdict. */
  const colourSentence = (trace: Trace): string => {
    for (const event of trace.events)
      if (event.line === 6 && typeof event.message === 'string') return event.message;
    return '';
  };

  it('calls a connected DAG a DAG rather than a forest', () => {
    // seed 2 is the dag generator at n = 8, which spans the nodes and then adds arcs, so it is
    // acyclic, weakly connected and well past n - 1 arcs — the one case where "not a tree" and
    // "in pieces" come apart. Calling it a forest contradicted line 4 in the same run.
    const input = generateGraphInput(2, {
      kinds: KINDS as never,
      size: { min: 4, max: 12, default: 8 },
    });
    expect(input.graphKind).toBe('dag');
    expect(input.graph.edges.length).toBeGreaterThan(input.graph.nodes.length - 1);
    const trace = graphTypes.run(input);
    const shape = shapeSentence(trace);
    expect(shape).not.toContain('forest');
    expect(shape).not.toContain('not one piece');
    expect(shape).toContain('DAG');
    expect(String(aux(trace, 'verdict').tree)).not.toContain('forest');
    // Whatever it says, it must not disagree with the connectivity step above it.
    const pieces = trace.events.filter(
      (event) => typeof event.message === 'string' && event.message.includes('one piece'),
    );
    expect(pieces).not.toHaveLength(0);
    for (const event of pieces) expect(String(event.message)).not.toContain('not one piece');
  });

  it('keeps the forest wording for a graph that really is several trees', () => {
    // Two disjoint paths: acyclic, in pieces, undirected — a forest, and the only shape the
    // forest sentence belongs to.
    const forest: GraphSpec = {
      directed: false,
      weighted: false,
      nodes: ['n0', 'n1', 'n2', 'n3', 'n4'].map((id) => ({ id })),
      edges: [
        { from: 'n0', to: 'n1' },
        { from: 'n2', to: 'n3' },
        { from: 'n3', to: 'n4' },
      ],
    };
    const trace = graphTypes.run({ graph: forest });
    expect(classify(forest)).toMatchObject({ connected: false, acyclic: true, tree: false });
    expect(shapeSentence(trace)).toContain('forest');
    expect(String(aux(trace, 'verdict').tree)).toContain('forest');
  });

  it('names the graph the odd cycle is in, when the arrows do not close one', () => {
    // A DAG whose skeleton is a triangle: n0, n1, n2 is a topological order, so no walk of the
    // arrows returns to its start, yet n0-n1-n2-n0 is a cycle of length three once direction is
    // dropped. The colouring walks both ends of every edge, so the clash it reports witnesses an
    // odd cycle of that skeleton — and an unqualified "there is an odd cycle" contradicts line 5
    // and the verdict panel of the same run, which both call the graph acyclic.
    const triangle: GraphSpec = {
      directed: true,
      weighted: false,
      nodes: ['n0', 'n1', 'n2'].map((id) => ({ id })),
      edges: [
        { from: 'n0', to: 'n1' },
        { from: 'n1', to: 'n2' },
        { from: 'n0', to: 'n2' },
      ],
    };
    // Computed here, never read off the page: the Kahn peel orders every node, so the arrows close
    // no cycle at all, while the skeleton has an odd one.
    expect(classify(triangle)).toMatchObject({ acyclic: true, bipartite: false });
    expect(hasOddCycle(triangle, true)).toBe(false);
    expect(hasOddCycle(triangle, false)).toBe(true);
    // The page agrees about both halves, which is what makes the bare sentence self-contradictory.
    expect(verdictOf({ graph: triangle })).toMatchObject({ acyclic: true, bipartite: false });
    const trace = graphTypes.run({ graph: triangle });
    expect(shapeSentence(trace)).toContain('DAG');
    const colour = colourSentence(trace);
    expect(colour).toContain('odd cycle');
    expect(colour).toMatch(/ignoring direction/);
  });

  it('claims an odd cycle exactly when there is one, and qualifies it only where direction hides it', () => {
    // The equivalence the sentence rests on, checked against an enumeration of odd cycles rather
    // than against the page's own colouring: two colours fail iff the skeleton holds an odd cycle.
    let qualified = 0;
    for (const seed of SEEDS) {
      const input = generateGraphInput(seed, {
        kinds: KINDS as never,
        size: { min: 4, max: 12, default: 8 },
      });
      const spec = input.graph;
      const where = `seed ${String(seed)} (${String(input.graphKind)})`;
      const colour = colourSentence(graphTypes.run(input));
      expect(colour.includes('odd cycle'), where).toBe(hasOddCycle(spec, false));
      if (!colour.includes('odd cycle')) continue;
      if (spec.directed && !hasOddCycle(spec, true)) {
        // Acyclic as drawn, so the odd cycle is the skeleton's alone and has to be labelled as such.
        qualified++;
        expect(colour, where).toMatch(/ignoring direction/);
      } else if (!spec.directed) {
        // Undirected: the odd cycle is a cycle of the graph itself, so there is nothing to ignore
        // and the qualifier would be noise on every non-bipartite verdict.
        expect(hasOddCycle(spec, true), where).toBe(true);
        expect(colour, where).not.toMatch(/ignoring direction/);
      }
    }
    // Seeds 2, 10 and 18 are the dag generator — directed, acyclic, not bipartite — so the case
    // the qualifier exists for is actually reached above.
    expect(qualified).toBeGreaterThan(0);
  });

  it('reports density against the number of edges a complete graph would have', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const input = generateGraphInput(seed, {
        kinds: KINDS as never,
        size: { min: 4, max: 12, default: 8 },
      });
      const trace = graphTypes.run(input);
      const n = input.graph.nodes.length;
      const full = input.graph.directed ? n * (n - 1) : (n * (n - 1)) / 2;
      expect(Number(aux(trace, 'counts')['edges if complete']), `seed ${String(seed)}`).toBe(full);
      expect(Number(aux(trace, 'counts').edges)).toBe(input.graph.edges.length);
      expect(message(trace)).toContain(String(full));
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const input = generateGraphInput(seed, {
        kinds: KINDS as never,
        size: { min: 4, max: 12, default: 8 },
      });
      const a = graphTypes.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(graphTypes.run(input).events));
      expectValidLineReferences(graphTypes, a);
    }
    for (const kind of KINDS)
      expectValidLineReferences(
        graphTypes,
        graphTypes.run(
          generateGraphInput(1, { kinds: [kind] as never, size: { min: 4, max: 12, default: 4 } }),
        ),
      );
  });
});
