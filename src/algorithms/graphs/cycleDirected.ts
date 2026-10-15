import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function hasCycle(graph: Graph): boolean {
  const color = new Map<Node, 'gray' | 'black'>();
  const dfs = (u: Node): boolean => {
    color.set(u, 'gray');
    for (const v of graph.neighbors(u)) {
      if (color.get(v) === 'gray') return true;
      if (!color.has(v) && dfs(v)) return true;
    }
    color.set(u, 'black');
    return false;
  };
  return graph.nodes.some((s) => !color.has(s) && dfs(s));
}
`;

const OPTS = { kinds: ['dag', 'connected', 'cycle'] as const, presets: ['dag-6'], directed: true };

export const cycleDirected = defineAlgorithm({
  id: 'cycle-detection-directed',
  name: 'Cycle detection (directed)',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)' }, space: 'O(V)' },
  tags: ['dfs', 'directed', 'white-gray-black'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], presets: OPTS.presets, directed: true }),
  generateInput: (seed) =>
    generateGraphInput(seed, { kinds: [...OPTS.kinds], presets: OPTS.presets, directed: true }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: true });
    const color = new Map<string, 'gray' | 'black'>();
    const gray = () => [...color].filter(([, c]) => c === 'gray').map(([id]) => id);
    const stackPath: string[] = [];
    t.line(2).say('Every node starts white (unvisited).').note('start');

    const dfs = (u: string): boolean => {
      color.set(u, 'gray');
      stackPath.push(u);
      t.line(4)
        .say(`Enter ${t.label(u)}: gray means "on the current path".`)
        .highlightNode(gray(), 'active');
      t.pointer('u', u);
      for (const { edgeId, to: v } of t.neighbors(u)) {
        t.line(5)
          .say(`Edge ${t.label(u)} → ${t.label(v)}.`)
          .highlightEdge([edgeId], 'compare');
        const c = color.get(v);
        if (c === 'gray') {
          const cycle = stackPath.slice(stackPath.indexOf(v));
          t.line(6)
            .say(
              `${t.label(v)} is gray, so this edge closes a cycle: ${[...cycle, v].map((id) => t.label(id)).join(' → ')}.`,
            )
            .highlightEdge([edgeId], 'error');
          t.highlightNode(cycle, 'error');
          t.highlightEdge([], 'compare');
          t.pointer('u', null);
          t.auxiliary('result', 'map', { cycle: true });
          return true;
        }
        // Neither is a note: one per edge examined is a step marker, and the pair of them under
        // the slider reads 'start, recurse' — the axis the tick rule exists to refuse. What is
        // left is the per-root 'start', which is one label however often it fires, so the page
        // is plain on every input. A single recursive search has no phases to name.
        if (c === undefined) {
          t.line(7)
            .say(`${t.label(v)} is white: recurse.`)
            .highlightEdge([edgeId], 'compare');
          if (dfs(v)) return true;
          t.pointer('u', u);
        } else {
          t.line(7)
            .say(`${t.label(v)} is black (finished): nothing to do.`)
            .highlightEdge([edgeId], 'compare');
        }
      }
      color.set(u, 'black');
      stackPath.pop();
      t.line(9)
        .say(`Leave ${t.label(u)}: black.`)
        .highlightNode(gray(), 'active');
      t.visit(u);
      return false;
    };

    for (const s of t.ids()) {
      if (color.has(s)) continue;
      t.line(12)
        .say(`Start from ${t.label(s)}.`)
        .note('start');
      if (dfs(s)) return t.finish();
    }
    t.highlightEdge([], 'compare');
    t.pointer('u', null);
    t.line(12)
      .say('No gray node was ever re-entered: the graph is acyclic.')
      .highlightNode(t.ids(), 'sorted');
    t.auxiliary('result', 'map', { cycle: false });
    return t.finish();
  },
});
