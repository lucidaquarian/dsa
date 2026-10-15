import { defineAlgorithm } from '@/engine/registry';
import type { HighlightStyle } from '@/engine/trace';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function components(graph: Graph): Map<Node, number> {
  const comp = new Map<Node, number>();
  let count = 0;
  for (const s of graph.nodes) {
    if (comp.has(s)) continue;
    count++;
    const stack = [s];
    while (stack.length > 0) {
      const u = stack.pop()!;
      if (comp.has(u)) continue;
      comp.set(u, count);
      for (const v of graph.neighbors(u)) if (!comp.has(v)) stack.push(v);
    }
  }
  return comp;
}
`;

const STYLES: HighlightStyle[] = ['sorted', 'visited', 'path', 'found', 'compare', 'swap'];
const OPTS = {
  kinds: ['disconnected', 'connected', 'tree'] as const,
  size: { min: 4, max: 14, default: 9 },
};

export const connectedComponents = defineAlgorithm({
  id: 'connected-components',
  name: 'Connected components',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)' }, space: 'O(V)' },
  tags: ['traversal', 'undirected', 'components'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], size: OPTS.size }),
  generateInput: (seed) => generateGraphInput(seed, { kinds: [...OPTS.kinds], size: OPTS.size }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: false });
    const comp = new Map<string, number>();
    let count = 0;
    const members = (k: number) => [...comp].filter(([, c]) => c === k).map(([id]) => id);
    t.line(2).say('No node has a component yet.').note('start');
    // Each component is a sweep of its own, so the components are the phases — and a graph that
    // is all one piece has a single sweep and no phases to mark.
    for (const s of t.ids()) {
      if (comp.has(s)) continue;
      count++;
      t.line(6)
        .say(`${t.label(s)} is unassigned: start component ${count}.`)
        .pointer('s', s);
      t.line(6)
        .say(
          `Component ${String(count)} begins. The sweep below reaches everything joined to ` +
            `${t.label(s)} and nothing else, so it cannot touch a component already closed.`,
        )
        .phase(`comp ${String(count)}`);
      const stack: string[] = [s];
      while (stack.length > 0) {
        const u = stack.pop();
        if (u === undefined) break;
        if (comp.has(u)) continue;
        comp.set(u, count);
        t.line(11)
          .say(`${t.label(u)} joins component ${count}.`)
          .setNodeMeta(u, 'c', count);
        t.highlightNode(members(count), STYLES[(count - 1) % STYLES.length] ?? 'visited');
        for (const { to: v } of t.neighbors(u)) if (!comp.has(v)) stack.push(v);
        t.line(12).auxiliary(
          'stack',
          'stack',
          [...stack].reverse().map((id) => t.label(id)),
        );
      }
    }
    t.pointer('s', null);
    t.line(15)
      .say(`Done: ${count} component${count === 1 ? '' : 's'}.`)
      .auxiliary('components', 'map', { count });
    return t.finish();
  },
});
