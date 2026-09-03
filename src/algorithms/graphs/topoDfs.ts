import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function topoDfs(graph: Graph): Node[] {
  const visited = new Set<Node>();
  const order: Node[] = [];
  const dfs = (u: Node): void => {
    visited.add(u);
    for (const v of graph.neighbors(u)) {
      if (!visited.has(v)) dfs(v);
    }
    order.push(u);
  };
  for (const s of graph.nodes) if (!visited.has(s)) dfs(s);
  return order.reverse();
}
`;

const OPTS = { kinds: ['dag'] as const, presets: ['dag-6'], directed: true };

export const topoDfs = defineAlgorithm({
  id: 'topological-sort-dfs',
  name: 'Topological sort (DFS)',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)' }, space: 'O(V)' },
  tags: ['dag', 'dfs', 'post-order'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], presets: OPTS.presets, directed: true }),
  generateInput: (seed) =>
    generateGraphInput(seed, { kinds: [...OPTS.kinds], presets: OPTS.presets, directed: true }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: true });
    const visited = new Set<string>();
    const order: string[] = [];
    t.line(3)
      .say('Post-order: a node is appended only after everything reachable from it.')
      .auxiliary('post-order', 'array', []);
    const dfs = (u: string) => {
      visited.add(u);
      t.line(5)
        .say(`Visit ${t.label(u)}.`)
        .pointer('u', u);
      t.highlightNode(
        [...visited].filter((id) => !order.includes(id)),
        'active',
      );
      for (const { edgeId, to: v } of t.neighbors(u)) {
        t.line(6)
          .say(`Edge ${t.label(u)} → ${t.label(v)}.`)
          .highlightEdge([edgeId], 'compare');
        if (!visited.has(v)) {
          t.line(7)
            .say(`${t.label(v)} is unvisited: recurse.`)
            .note('recurse');
          dfs(v);
          t.pointer('u', u);
        }
      }
      order.push(u);
      t.line(9)
        .say(`All of ${t.label(u)}'s successors are done: append it.`)
        .visit(u);
      t.highlightNode(
        [...visited].filter((id) => !order.includes(id)),
        'active',
      );
      t.auxiliary(
        'post-order',
        'array',
        order.map((id) => t.label(id)),
      );
    };
    for (const s of t.ids()) {
      if (visited.has(s)) continue;
      t.line(11)
        .say(`Start from ${t.label(s)}.`)
        .note('start');
      dfs(s);
    }
    t.highlightEdge([], 'compare');
    t.pointer('u', null);
    const topo = [...order].reverse();
    t.line(12)
      .say(`Reverse the post-order: ${topo.map((id) => t.label(id)).join(' → ')}.`)
      .auxiliary(
        'order',
        'array',
        topo.map((id) => t.label(id)),
      );
    return t.finish();
  },
});
