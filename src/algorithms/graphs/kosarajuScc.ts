import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function kosaraju(graph: Graph): Node[][] {
  const seen = new Set<Node>(), order: Node[] = [];
  const dfs1 = (u: Node) => {
    seen.add(u);
    for (const v of graph.neighbors(u)) if (!seen.has(v)) dfs1(v);
    order.push(u);                       // finished: push onto the order
  };
  for (const s of graph.nodes) if (!seen.has(s)) dfs1(s);

  const reversed = graph.reverse();
  const assigned = new Set<Node>(), components: Node[][] = [];
  const dfs2 = (u: Node, component: Node[]) => {
    assigned.add(u); component.push(u);
    for (const v of reversed.neighbors(u)) if (!assigned.has(v)) dfs2(v, component);
  };
  for (const u of [...order].reverse()) {
    if (assigned.has(u)) continue;
    const component: Node[] = [];
    dfs2(u, component);
    components.push(component);
  }
  return components;
}
`;

const OPTS = { kinds: ['connected', 'dag', 'cycle'] as const, presets: ['dag-6'], directed: true };

export const kosarajuScc = defineAlgorithm({
  id: 'kosaraju-scc',
  name: 'Kosaraju: strongly connected components',
  category: 'graph',
  structure: 'graph',
  complexity: {
    time: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)' },
    space: 'O(V + E)',
  },
  tags: ['scc', 'directed', 'two-passes', 'finish-order', 'transpose'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], presets: OPTS.presets, directed: true }),
  generateInput: (seed) =>
    generateGraphInput(seed, { kinds: [...OPTS.kinds], presets: OPTS.presets, directed: true }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: true });
    // 'active' is deliberately absent: these pages paint the search's own state with it, and a
    // highlight replaces the ids for its style, so a component given it would lose its colour.
    // Ordered by how far apart the colours are — blue, red, purple, teal, green, grey are six
    // unmistakable hues, and only a seventh component reaches the dark green that is close to
    // the green before it.
    const STYLES = ['compare', 'swap', 'visited', 'path', 'sorted', 'muted', 'found'] as const;
    /** Every component given a style stays in it, so colours are not stolen back. */
    const done = new Map<(typeof STYLES)[number], string[]>();

    // Pass one: finishing order on the graph as it is.
    const seen = new Set<string>();
    const order: string[] = [];
    const showOrder = () => {
      t.auxiliary(
        'finish order',
        'array',
        order.map((id) => t.label(id)),
      );
    };
    t.line(2).say('First pass: walk the graph and note the order nodes finish in.');
    showOrder();
    // The two passes are the phases, and there are only ever these two: one note each rather
    // than one per DFS tree or per component, so a graph of a dozen singleton components — a
    // dag — still gets them.
    t.line(2)
      .say(
        'Nothing about the components is decided here. All this pass produces is the order the ' +
          'nodes finish in, and the second pass reads that order backwards.',
      )
      .phase('finish order');

    const dfs1 = (u: string): void => {
      seen.add(u);
      t.line(4)
        .say(`Enter ${t.label(u)}.`)
        .highlightNode([...seen], 'active');
      t.pointer('u', u);
      for (const { edgeId, to: v } of t.neighbors(u)) {
        t.line(5)
          .say(`Edge ${t.label(u)} → ${t.label(v)}.`)
          .highlightEdge([edgeId], 'compare');
        if (!seen.has(v)) {
          dfs1(v);
          t.pointer('u', u);
        }
      }
      order.push(u);
      t.line(6)
        .say(`${t.label(u)} has no unvisited neighbours left: it finishes ${String(order.length)}.`)
        .setNodeMeta(u, 'f', order.length);
      showOrder();
      t.pointer('u', u);
    };

    for (const s of t.ids()) {
      if (seen.has(s)) continue;
      t.line(8)
        .say(`Start the first pass from ${t.label(s)}.`)
        .highlightNode([...seen], 'active');
      dfs1(s);
    }

    // Pass two: the same walk on the reversed graph, in reverse finishing order.
    const reversed = new Map<string, { edgeId: string; to: string }[]>();
    for (const id of t.ids()) reversed.set(id, []);
    for (const u of t.ids()) {
      for (const { edgeId, to: v } of t.neighbors(u)) reversed.get(v)?.push({ edgeId, to: u });
    }
    t.highlightEdge([], 'compare');
    t.highlightNode([], 'active');
    t.line(10)
      .say('Second pass: follow every edge backwards, taking nodes in reverse finishing order.')
      .phase('reverse');

    const assigned = new Set<string>();
    const components: string[][] = [];
    const showComponents = () => {
      t.auxiliary(
        'components',
        'array',
        components.map((c) => c.map((id) => t.label(id)).join(' ')),
      );
    };
    const dfs2 = (u: string, component: string[]): void => {
      assigned.add(u);
      component.push(u);
      const style = STYLES[components.length % STYLES.length] ?? 'compare';
      t.line(13)
        .say(`${t.label(u)} joins the component.`)
        .highlightNode([...(done.get(style) ?? []), ...component], style);
      t.visit(u);
      t.pointer('u', u);
      for (const { edgeId, to: v } of reversed.get(u) ?? []) {
        t.line(14)
          .say(`Backwards edge ${t.label(u)} ← ${t.label(v)}.`)
          .highlightEdge([edgeId], 'compare');
        if (!assigned.has(v)) {
          dfs2(v, component);
          t.pointer('u', u);
        }
      }
    };

    for (const u of [...order].reverse()) {
      if (assigned.has(u)) continue;
      const component: string[] = [];
      t.line(18).say(
        `${t.label(u)} finished latest of what is left: it starts the next component.`,
      );
      showComponents();
      dfs2(u, component);
      const style = STYLES[components.length % STYLES.length] ?? 'compare';
      done.set(style, [...(done.get(style) ?? []), ...component]);
      components.push(component);
      t.line(20).say(
        `Component ${String(components.length)}: ${component.map((id) => t.label(id)).join(', ')}.`,
      );
      showComponents();
    }

    t.highlightEdge([], 'compare');
    t.line(22)
      .say(
        `${components.length} strongly connected component${components.length === 1 ? '' : 's'}. ` +
          'Both passes agree on them, which is the point of the reversal.',
      )
      .pointer('u', null);
    return t.finish();
  },
});
