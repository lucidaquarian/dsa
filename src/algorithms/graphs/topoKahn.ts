import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function kahn(graph: Graph): Node[] {
  const indeg = new Map(graph.nodes.map((u) => [u, 0]));
  for (const [u, v] of graph.edges) indeg.set(v, indeg.get(v)! + 1);
  const queue = graph.nodes.filter((u) => indeg.get(u) === 0);
  const order: Node[] = [];
  while (queue.length > 0) {
    const u = queue.shift()!;
    order.push(u);
    for (const v of graph.neighbors(u)) {
      indeg.set(v, indeg.get(v)! - 1);
      if (indeg.get(v) === 0) queue.push(v);
    }
  }
  return order.length === graph.nodes.length ? order : [];
}
`;

const OPTS = { kinds: ['dag'] as const, presets: ['dag-6'], directed: true };

export const topoKahn = defineAlgorithm({
  id: 'topological-sort-kahn',
  name: "Topological sort (Kahn's)",
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)' }, space: 'O(V)' },
  tags: ['dag', 'in-degree', 'queue'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], presets: OPTS.presets, directed: true }),
  generateInput: (seed) =>
    generateGraphInput(seed, { kinds: [...OPTS.kinds], presets: OPTS.presets, directed: true }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: true });
    const indeg = new Map<string, number>(t.ids().map((u) => [u, 0]));
    t.line(2).say('Start every in-degree at 0.').note('start');
    for (const id of t.edgeIds()) {
      const v = t.state.edges[id]?.to;
      if (!v) continue;
      indeg.set(v, (indeg.get(v) ?? 0) + 1);
    }
    // The step armed here is emitted by the loop below, which has no body on a graph with no
    // nodes: the sentence was then still pending at the next `line()`, which the tracer refuses
    // by design. An empty graph is no longer a legal input on this page, but a page should not
    // depend on its schema to keep it from throwing.
    t.line(3).say('Count incoming edges for each node.');
    if (indeg.size === 0) t.note('no nodes to count');
    for (const [u, d] of indeg) t.setNodeMeta(u, 'in', d);
    const queue = t.ids().filter((u) => indeg.get(u) === 0);
    const order: string[] = [];
    const done: string[] = [];
    t.line(4)
      .say(
        `Nodes with in-degree 0 start in the queue: ${queue.map((id) => t.label(id)).join(', ') || 'none'}.`,
      )
      .auxiliary(
        'queue',
        'queue',
        queue.map((id) => t.label(id)),
      );
    t.line(5).auxiliary('order', 'array', []);
    while (queue.length > 0) {
      const u = queue.shift();
      if (u === undefined) break;
      t.line(7)
        .say(`Dequeue ${t.label(u)}.`)
        .pointer('u', u);
      t.auxiliary(
        'queue',
        'queue',
        queue.map((id) => t.label(id)),
      );
      order.push(u);
      t.line(8)
        .say(`Append ${t.label(u)} to the order.`)
        .visit(u);
      t.auxiliary(
        'order',
        'array',
        order.map((id) => t.label(id)),
      );
      for (const { edgeId, to: v } of t.neighbors(u)) {
        const d = (indeg.get(v) ?? 0) - 1;
        indeg.set(v, d);
        done.push(edgeId);
        t.line(10)
          .say(`Remove edge ${t.label(u)} → ${t.label(v)}: ${t.label(v)} now has in-degree ${d}.`)
          .setNodeMeta(v, 'in', d);
        t.highlightEdge(done, 'muted');
        if (d === 0) {
          queue.push(v);
          t.line(11)
            .say(`${t.label(v)} has no incoming edges left: enqueue it.`)
            .auxiliary(
              'queue',
              'queue',
              queue.map((id) => t.label(id)),
            );
        }
      }
    }
    t.pointer('u', null);
    if (order.length === t.ids().length) {
      t.line(14)
        .say(`All nodes ordered: ${order.map((id) => t.label(id)).join(' → ')}.`)
        .auxiliary('result', 'map', { acyclic: true });
    } else {
      const stuck = t.ids().filter((id) => !order.includes(id));
      t.line(14)
        .say(
          'Some nodes never reached in-degree 0: the graph has a cycle, so no topological order exists.',
        )
        .highlightNode(stuck, 'error');
      t.auxiliary('result', 'map', { acyclic: false });
    }
    return t.finish();
  },
});
