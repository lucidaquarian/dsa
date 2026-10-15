import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, startNode, type GraphInput } from './input';

const source = `function dfsIterative(graph: Graph, start: Node): Node[] {
  const order: Node[] = [];
  const visited = new Set<Node>();
  const stack = [start];
  while (stack.length > 0) {
    const u = stack.pop()!;
    if (visited.has(u)) continue;
    visited.add(u);
    order.push(u);
    for (const v of [...graph.neighbors(u)].reverse()) {
      if (!visited.has(v)) stack.push(v);
    }
  }
  return order;
}
`;

const OPTS = { kinds: ['connected', 'tree', 'grid'] as const, presets: ['classic-7'] };

export const dfsIterative = defineAlgorithm({
  id: 'dfs-iterative',
  name: 'Depth-first search (iterative)',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)' }, space: 'O(V)' },
  tags: ['traversal', 'stack'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], presets: OPTS.presets }),
  generateInput: (seed) =>
    generateGraphInput(seed, { kinds: [...OPTS.kinds], presets: OPTS.presets }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec(input.graph);
    const start = startNode(input.graph);
    if (start === null) return t.finish();
    const order: string[] = [];
    const visited = new Set<string>();
    const stack: string[] = [start];
    const show = () => {
      t.auxiliary(
        'stack',
        'stack',
        [...stack].reverse().map((id) => t.label(id)),
      );
    };
    t.line(2).say('Start with an empty order.').auxiliary('order', 'array', []);
    t.line(4)
      .say(`Push the start node ${t.label(start)}.`)
      .auxiliary('stack', 'stack', [t.label(start)]);
    while (stack.length > 0) {
      const u = stack.pop();
      if (u === undefined) break;
      t.line(6)
        .say(`Pop ${t.label(u)}.`)
        .pointer('u', u);
      show();
      if (visited.has(u)) {
        // Not a note: one per already-visited pop is a step marker, and a handful of them plus
        // the closing 'done' is exactly the 'skip, done' axis the tick rule exists to refuse.
        // This page has one pass and no phases, so it is left plain on every input.
        t.line(7)
          .say(`${t.label(u)} was already visited. Skip it.`)
          .pointer('u', u);
        continue;
      }
      visited.add(u);
      order.push(u);
      t.line(8)
        .say(`Visit ${t.label(u)}.`)
        .visit(u);
      t.line(9).auxiliary(
        'order',
        'array',
        order.map((id) => t.label(id)),
      );
      const nbs = t.neighbors(u).reverse();
      for (const { edgeId, to: v } of nbs) {
        if (!visited.has(v)) {
          stack.push(v);
          t.line(11)
            .say(`Push unvisited neighbour ${t.label(v)}.`)
            .highlightEdge([edgeId], 'compare');
          show();
        }
      }
      t.highlightEdge([], 'compare');
    }
    t.pointer('u', null);
    t.line(14)
      .say(`Stack empty. Visit order: ${order.map((id) => t.label(id)).join(', ')}.`)
      .note('done');
    return t.finish();
  },
});
