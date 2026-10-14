import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';
import { byEdgeIndex, Dsu, edgeLabel, paintComponents } from './mstShared';

const source = `function kruskal(graph: Graph): Edge[] {
  const dsu = new DisjointSet(graph.nodes.length);
  const mst: Edge[] = [];
  const edges = [...graph.edges].sort((a, b) => a.weight - b.weight);
  for (const e of edges) {
    if (dsu.find(e.from) === dsu.find(e.to)) continue;
    dsu.union(e.from, e.to);
    mst.push(e);
    if (mst.length === graph.nodes.length - 1) break;
  }
  return mst;
}
`;

const OPTS = {
  kinds: ['connected', 'complete', 'grid'] as const,
  presets: ['classic-7'],
  weighted: true,
};

export const kruskal = defineAlgorithm({
  id: 'kruskal',
  name: "Kruskal's MST",
  category: 'graph',
  structure: 'graph',
  complexity: {
    time: { best: 'O(E log E)', average: 'O(E log E)', worst: 'O(E log E)' },
    // The sum of what the listing allocates, counted at its peak the way quick sort counts its
    // recursion stack: the disjoint set and `mst` are O(V), and `[...graph.edges]` is a copy of
    // the whole edge list, held for as long as the scan runs. E is not O(V) on this page's own
    // inputs — the complete-graph kind gives V = 7 with E = 21 — so neither term absorbs the
    // other.
    space: 'O(V + E)',
  },
  tags: ['mst', 'greedy', 'union-find', 'sorted-edges'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], presets: OPTS.presets, weighted: true }),
  generateInput: (seed) =>
    generateGraphInput(seed, { kinds: [...OPTS.kinds], presets: OPTS.presets, weighted: true }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: false, weighted: true });
    const ids = t.ids();
    const dsu = new Dsu(ids);
    const mst: string[] = [];
    const rejected: string[] = [];
    let total = 0;
    const edges = t.edgeIds().sort((a, b) => t.weight(a) - t.weight(b) || byEdgeIndex(a, b));
    t.line(2).say('Every node starts in its own set.').note('init');
    paintComponents(t, dsu.groups(ids));
    t.line(4)
      .say('Sort the edges by weight.')
      .auxiliary(
        'sorted edges',
        'array',
        edges.map((id) => edgeLabel(t, id)),
      );
    for (const [k, id] of edges.entries()) {
      const e = t.state.edges[id];
      if (!e) continue;
      t.line(5)
        .say(`Next cheapest edge: ${edgeLabel(t, id)}.`)
        .highlightEdge([id], 'compare');
      t.highlightEdge(rejected, 'muted');
      t.auxiliary(
        'sorted edges',
        'array',
        edges.slice(k + 1).map((x) => edgeLabel(t, x)),
      );
      if (dsu.find(e.from) === dsu.find(e.to)) {
        rejected.push(id);
        t.line(6)
          .say(
            `${t.label(e.from)} and ${t.label(e.to)} are already connected: adding it would close a cycle. Skip.`,
          )
          .highlightEdge(rejected, 'muted');
        t.highlightEdge([], 'compare');
        continue;
      }
      dsu.union(e.from, e.to);
      mst.push(id);
      total += e.weight ?? 1;
      t.line(7).say(`Different sets: merge them.`).note('union');
      paintComponents(t, dsu.groups(ids));
      t.line(8)
        .say(`Add ${edgeLabel(t, id)} to the tree. Total ${total}.`)
        .highlightEdge(mst, 'found');
      t.highlightEdge([], 'compare');
      t.auxiliary('mst', 'map', { edges: mst.length, total });
      if (mst.length === ids.length - 1) {
        t.line(9)
          .say(`${ids.length - 1} edges connect ${ids.length} nodes: the tree is complete.`)
          .note('done');
        break;
      }
    }
    const parts = dsu.groups(ids).length;
    t.line(11)
      .say(
        parts === 1
          ? `Minimum spanning tree weight: ${total}.`
          : `The graph has ${parts} components, so this is a minimum spanning forest of weight ${total}.`,
      )
      .auxiliary('mst', 'map', { edges: mst.length, total });
    return t.finish();
  },
});
