import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function dfs(graph: Graph, u: Node, state: State): void {
  state.color.set(u, 'gray');
  state.discover.set(u, state.time++);
  for (const v of graph.neighbors(u)) {
    if (state.color.get(v) === undefined) {
      state.tree.push([u, v]);
      dfs(graph, v, state);
    } else if (state.color.get(v) === 'gray') {
      state.back.push([u, v]);
    }
  }
  state.color.set(u, 'black');
  state.finish.set(u, state.time++);
}
`;

const OPTS = { kinds: ['connected', 'tree', 'cycle', 'dag'] as const, presets: ['dag-6'] };

export const dfsRecursive = defineAlgorithm({
  id: 'dfs-recursive',
  name: 'Depth-first search (recursive)',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)' }, space: 'O(V)' },
  tags: ['traversal', 'recursion', 'discovery-finish-times', 'edge-classification'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], presets: OPTS.presets }),
  generateInput: (seed) =>
    generateGraphInput(seed, { kinds: [...OPTS.kinds], presets: OPTS.presets }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec(input.graph);
    const color = new Map<string, 'gray' | 'black'>();
    let time = 0;
    const tree: string[] = [];
    const back: string[] = [];
    const gray = () => [...color].filter(([, c]) => c === 'gray').map(([id]) => id);

    const visit = (u: string, inEdge: string | null) => {
      color.set(u, 'gray');
      t.line(2)
        .say(`Enter ${t.label(u)}: mark it gray (in progress).`)
        .highlightNode(gray(), 'active');
      t.pointer('u', u);
      t.line(3).say(`Discovery time ${time}.`).setNodeMeta(u, 'd', time++);
      for (const { edgeId, to: v } of t.neighbors(u)) {
        if (!t.directed && edgeId === inEdge) continue;
        t.line(4)
          .say(`Look at edge ${t.label(u)} → ${t.label(v)}.`)
          .highlightEdge([...tree, ...back, edgeId], 'compare');
        t.highlightEdge(tree, 'path');
        t.highlightEdge(back, 'error');
        const c = color.get(v);
        if (c === undefined) {
          tree.push(edgeId);
          t.line(6)
            .say(`${t.label(v)} is unvisited: this is a tree edge.`)
            .highlightEdge(tree, 'path');
          t.line(7)
            .say(`Recurse into ${t.label(v)}.`)
            .note('recurse');
          visit(v, edgeId);
          t.line(4)
            .say(`Back at ${t.label(u)}.`)
            .pointer('u', u);
        } else if (c === 'gray') {
          back.push(edgeId);
          t.line(9)
            .say(
              `${t.label(v)} is gray, an ancestor still in progress: a back edge, so there is a cycle.`,
            )
            .highlightEdge(back, 'error');
        } else {
          t.line(8)
            .say(
              `${t.label(v)} is black (finished): ${t.directed ? 'a forward or cross edge' : 'already handled'}.`,
            )
            .note('done');
        }
      }
      color.set(u, 'black');
      t.line(12)
        .say(`Every edge of ${t.label(u)} is explored: mark it black.`)
        .highlightNode(gray(), 'active');
      t.visit(u);
      t.line(13).say(`Finish time ${time}.`).setNodeMeta(u, 'f', time++);
    };

    for (const s of t.ids()) {
      if (color.has(s)) continue;
      t.line(1)
        .say(`Start a new search from ${t.label(s)}.`)
        .note('start');
      visit(s, null);
    }
    t.highlightEdge([], 'compare');
    t.pointer('u', null);
    t.line(13)
      .say(
        `Done. ${tree.length} tree edge${tree.length === 1 ? '' : 's'}, ${back.length} back edge${back.length === 1 ? '' : 's'}.`,
      )
      .auxiliary('edges', 'map', { tree: tree.length, back: back.length });
    return t.finish();
  },
});
