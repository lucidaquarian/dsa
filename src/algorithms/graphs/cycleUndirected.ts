import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function hasCycle(graph: Graph): boolean {
  const parentEdge = new Map<Node, Edge | null>();
  const dfs = (u: Node): boolean => {
    for (const { edge, to: v } of graph.neighbors(u)) {
      if (!parentEdge.has(v)) {
        parentEdge.set(v, edge);
        if (dfs(v)) return true;
      } else if (edge !== parentEdge.get(u)) {
        return true;
      }
    }
    return false;
  };
  for (const s of graph.nodes) {
    if (parentEdge.has(s)) continue;
    parentEdge.set(s, null);
    if (dfs(s)) return true;
  }
  return false;
}
`;

const OPTS = { kinds: ['tree', 'connected', 'cycle'] as const };

export const cycleUndirected = defineAlgorithm({
  id: 'cycle-detection-undirected',
  name: 'Cycle detection (undirected)',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)' }, space: 'O(V)' },
  tags: ['dfs', 'undirected', 'parent-check'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds] }),
  generateInput: (seed) => generateGraphInput(seed, { kinds: [...OPTS.kinds] }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: false });
    const parent = new Map<string, string | null>();
    const parentEdge = new Map<string, string | null>();
    const treeEdges: string[] = [];
    t.line(2).say('Track each node’s parent in the search tree.').note('start');

    const dfs = (u: string): boolean => {
      t.pointer('u', u);
      for (const { edgeId, to: v } of t.neighbors(u)) {
        if (edgeId === parentEdge.get(u)) continue;
        t.line(4)
          .say(`Edge ${t.label(u)} – ${t.label(v)}.`)
          .highlightEdge([edgeId], 'compare');
        if (!parent.has(v)) {
          parent.set(v, u);
          parentEdge.set(v, edgeId);
          treeEdges.push(edgeId);
          t.line(6)
            .say(`${t.label(v)} is new; its parent is ${t.label(u)}.`)
            .highlightEdge(treeEdges, 'path');
          t.visit(v);
          t.line(7)
            .say(`Recurse into ${t.label(v)}.`)
            .note('recurse');
          if (dfs(v)) return true;
          t.pointer('u', u);
        } else {
          t.line(8)
            .say(
              `${t.label(v)} was already seen and this is not the tree edge into ${t.label(u)}: a cycle.`,
            )
            .highlightEdge([edgeId], 'error');
          const cycle: string[] = [];
          let x: string | null = u;
          while (x !== null && x !== v) {
            cycle.push(x);
            x = parent.get(x) ?? null;
          }
          cycle.push(v);
          t.line(9)
            .say(`Cycle: ${[...cycle, u].map((id) => t.label(id)).join(' → ')}.`)
            .highlightNode(cycle, 'error');
          t.highlightEdge([], 'compare');
          t.pointer('u', null);
          t.auxiliary('result', 'map', { cycle: true });
          return true;
        }
      }
      t.line(12)
        .say(`No cycle through ${t.label(u)}.`)
        .note('back');
      return false;
    };

    for (const s of t.ids()) {
      if (parent.has(s)) continue;
      parent.set(s, null);
      parentEdge.set(s, null);
      t.line(16)
        .say(`Start from ${t.label(s)}.`)
        .visit(s);
      if (dfs(s)) return t.finish();
    }
    t.highlightEdge([], 'compare');
    t.pointer('u', null);
    t.line(19).say('Every edge was a tree edge: no cycle.').highlightNode(t.ids(), 'sorted');
    t.auxiliary('result', 'map', { cycle: false });
    return t.finish();
  },
});
