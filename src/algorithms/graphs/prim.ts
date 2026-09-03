import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, startNode, type GraphInput } from './input';
import { byEdgeIndex, edgeLabel } from './mstShared';

const source = `function prim(graph: Graph, start: Node): Edge[] {
  const inTree = new Set([start]);
  const pq = new MinHeap<[number, Edge]>(graph.edges(start).map((e) => [e.weight, e]));
  const mst: Edge[] = [];
  while (pq.size > 0 && inTree.size < graph.nodes.length) {
    const [, e] = pq.pop();
    const v = inTree.has(e.from) ? e.to : e.from;
    if (inTree.has(v)) continue;
    inTree.add(v);
    mst.push(e);
    for (const f of graph.edges(v)) if (!inTree.has(f.other(v))) pq.push([f.weight, f]);
  }
  return mst;
}
`;

const OPTS = {
  kinds: ['connected', 'complete', 'grid'] as const,
  presets: ['classic-7'],
  weighted: true,
};

export const prim = defineAlgorithm({
  id: 'prim',
  name: "Prim's MST",
  category: 'graph',
  structure: 'graph',
  complexity: {
    time: { best: 'O(E log V)', average: 'O(E log V)', worst: 'O(E log V)' },
    space: 'O(V + E)',
  },
  tags: ['mst', 'greedy', 'priority-queue', 'grow-from-start'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], presets: OPTS.presets, weighted: true }),
  generateInput: (seed) =>
    generateGraphInput(seed, { kinds: [...OPTS.kinds], presets: OPTS.presets, weighted: true }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: false, weighted: true });
    const start = startNode(input.graph);
    if (start === null) return t.finish();
    const inTree = new Set<string>([start]);
    const pq: [number, string][] = [];
    const mst: string[] = [];
    let total = 0;
    const showPq = () => {
      t.auxiliary(
        'pq',
        'array',
        [...pq]
          .sort((a, b) => a[0] - b[0] || byEdgeIndex(a[1], b[1]))
          .map(([, id]) => edgeLabel(t, id)),
      );
    };
    const pushFrom = (v: string, line: number) => {
      const added: string[] = [];
      for (const { edgeId, to } of t.neighbors(v)) {
        if (!inTree.has(to)) {
          pq.push([t.weight(edgeId), edgeId]);
          added.push(edgeId);
        }
      }
      t.line(line)
        .say(
          added.length
            ? `Offer ${t.label(v)}'s ${added.length} edge${added.length === 1 ? '' : 's'} to nodes outside the tree.`
            : `${t.label(v)} has no edges leaving the tree.`,
        )
        .highlightEdge(added, 'compare');
      showPq();
      t.highlightEdge([], 'compare');
    };
    t.line(2)
      .say(`Start the tree at ${t.label(start)}.`)
      .visit(start);
    pushFrom(start, 3);
    while (pq.length > 0 && inTree.size < t.ids().length) {
      pq.sort((a, b) => a[0] - b[0] || byEdgeIndex(a[1], b[1]));
      const head = pq.shift();
      if (!head) break;
      const [, id] = head;
      const e = t.state.edges[id];
      if (!e) continue;
      t.line(6)
        .say(`Pop the cheapest offered edge: ${edgeLabel(t, id)}.`)
        .highlightEdge([id], 'compare');
      showPq();
      const v = inTree.has(e.from) ? e.to : e.from;
      if (inTree.has(v)) {
        t.line(8).say(`Both ends are already in the tree. Skip it.`).highlightEdge([], 'compare');
        continue;
      }
      inTree.add(v);
      mst.push(id);
      total += e.weight ?? 1;
      t.line(9)
        .say(`Add ${t.label(v)} to the tree.`)
        .visit(v);
      t.line(10)
        .say(`Keep ${edgeLabel(t, id)}. Total ${total}.`)
        .highlightEdge(mst, 'found');
      t.highlightEdge([], 'compare');
      t.auxiliary('mst', 'map', { edges: mst.length, total });
      pushFrom(v, 11);
    }
    const missing = t.ids().length - inTree.size;
    t.line(13)
      .say(
        missing === 0
          ? `All nodes connected. Minimum spanning tree weight: ${total}.`
          : `${missing} node${missing === 1 ? '' : 's'} unreachable from ${t.label(start)}; this is the minimum spanning tree of its component, weight ${total}.`,
      )
      .auxiliary('mst', 'map', { edges: mst.length, total });
    return t.finish();
  },
});
