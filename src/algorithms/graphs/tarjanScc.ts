import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function tarjan(graph: Graph): Node[][] {
  const disc = new Map<Node, number>(), low = new Map<Node, number>();
  const stack: Node[] = [], onStack = new Set<Node>();
  const components: Node[][] = [];
  let time = 0;
  const dfs = (u: Node) => {
    disc.set(u, time); low.set(u, time); time++;
    stack.push(u); onStack.add(u);
    for (const v of graph.neighbors(u)) {
      if (!disc.has(v)) {
        dfs(v);
        low.set(u, Math.min(low.get(u), low.get(v)));
      } else if (onStack.has(v)) {
        low.set(u, Math.min(low.get(u), disc.get(v)));
      }
    }
    if (low.get(u) === disc.get(u)) {
      const component: Node[] = [];
      let v: Node;
      do { v = stack.pop(); onStack.delete(v); component.push(v); } while (v !== u);
      components.push(component);
    }
  };
  for (const s of graph.nodes) if (!disc.has(s)) dfs(s);
  return components;
}
`;

const OPTS = { kinds: ['connected', 'dag', 'cycle'] as const, presets: ['dag-6'], directed: true };

export const tarjanScc = defineAlgorithm({
  id: 'tarjan-scc',
  name: 'Tarjan: strongly connected components',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)' }, space: 'O(V)' },
  tags: ['scc', 'directed', 'low-link', 'dfs', 'one-pass'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], presets: OPTS.presets, directed: true }),
  generateInput: (seed) =>
    generateGraphInput(seed, { kinds: [...OPTS.kinds], presets: OPTS.presets, directed: true }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: true });
    const disc = new Map<string, number>();
    const low = new Map<string, number>();
    const stack: string[] = [];
    const onStack = new Set<string>();
    const components: string[][] = [];
    let time = 0;
    /** Seven colours before any repeat; a style carries every component that was given it. */
    // 'active' is deliberately absent: these pages paint the search's own state with it, and a
    // highlight replaces the ids for its style, so a component given it would lose its colour.
    // Ordered by how far apart the colours are — blue, red, purple, teal, green, grey are six
    // unmistakable hues, and only a seventh component reaches the dark green that is close to
    // the green before it.
    const STYLES = ['compare', 'swap', 'visited', 'path', 'sorted', 'muted', 'found'] as const;
    const coloured = new Map<(typeof STYLES)[number], string[]>();
    const colour = (component: string[], style: (typeof STYLES)[number]): string[] => {
      const all = [...(coloured.get(style) ?? []), ...component];
      coloured.set(style, all);
      return all;
    };

    const show = () => {
      t.auxiliary(
        'stack',
        'stack',
        stack.map((id) => t.label(id)),
      );
    };
    t.line(2)
      .say(
        'Every node gets a discovery number and a low-link: the earliest discovery number its ' +
          'subtree can reach, using tree edges and at most one edge back into the current search.',
      )
      .note('start');
    show();

    const dfs = (u: string): void => {
      disc.set(u, time);
      low.set(u, time);
      time += 1;
      stack.push(u);
      onStack.add(u);
      t.setNodeMeta(u, 'd', disc.get(u) ?? 0);
      t.line(7)
        .say(
          `${t.label(u)} is discovered at ${String(disc.get(u))}; its low-link starts there too.`,
        )
        .setNodeMeta(u, 'low', low.get(u) ?? 0);
      t.highlightNode([...onStack], 'active');
      t.pointer('u', u);
      show();

      /** The back edge drawn amber, so it can be cleared when attention moves off it. */
      let amber: string | null = null;
      for (const { edgeId, to: v } of t.neighbors(u)) {
        if (amber !== null) {
          t.highlightEdge([], 'active');
          amber = null;
        }
        t.line(9)
          .say(`Edge ${t.label(u)} → ${t.label(v)}.`)
          .highlightEdge([edgeId], 'compare');
        // Not a note, here or on the cross edge below: one per edge examined is a step marker,
        // and together they put 'root, recurse' under the slider on the seeds where few enough
        // of them fire. What is left is the per-root 'root', which is one label however often
        // it fires, so the page is plain on every input rather than on some of them.
        if (!disc.has(v)) {
          t.line(11)
            .say(`${t.label(v)} is undiscovered: go deeper.`)
            .highlightEdge([edgeId], 'compare');
          dfs(v);
          const next = Math.min(low.get(u) ?? 0, low.get(v) ?? 0);
          const changed = next !== low.get(u);
          low.set(u, next);
          t.pointer('u', u);
          t.line(12)
            .say(
              changed
                ? `${t.label(v)} reaches back to ${String(next)}, so ${t.label(u)} does too.`
                : `${t.label(u)} keeps its low-link of ${String(next)}.`,
            )
            .setNodeMeta(u, 'low', next);
        } else if (onStack.has(v)) {
          const next = Math.min(low.get(u) ?? 0, disc.get(v) ?? 0);
          const changed = next !== low.get(u);
          low.set(u, next);
          t.line(14)
            .say(
              `${t.label(v)} is still on the stack, so this is a back edge into the current component.` +
                (changed ? ` ${t.label(u)}'s low-link drops to ${String(next)}.` : ''),
            )
            .setNodeMeta(u, 'low', next);
          t.highlightEdge([edgeId], 'active');
          amber = edgeId;
        } else {
          t.line(13)
            .say(`${t.label(v)} is finished and in another component: ignore this edge.`)
            .highlightEdge([edgeId], 'compare');
        }
      }
      // the arrow belongs to the edge that was being examined, not to the pops that follow
      if (amber !== null) t.highlightEdge([], 'active');

      if (low.get(u) === disc.get(u)) {
        const component: string[] = [];
        let popped: string | undefined;
        do {
          popped = stack.pop();
          if (popped === undefined) break;
          onStack.delete(popped);
          component.push(popped);
        } while (popped !== u);
        components.push(component);
        const style = STYLES[(components.length - 1) % STYLES.length] ?? 'compare';
        t.line(17)
          .say(
            `${t.label(u)}'s low-link equals its discovery number, so it is the root of a component: ` +
              `${component.map((id) => t.label(id)).join(', ')}.`,
          )
          .highlightNode(colour(component, style), style);
        for (const id of component) t.visit(id);
        show();
      }
      t.highlightEdge([], 'compare');
    };

    for (const s of t.ids()) {
      if (disc.has(s)) continue;
      t.line(24)
        .say(`Start a search from ${t.label(s)}.`)
        .note('root');
      dfs(s);
    }

    t.pointer('u', null);
    // The last back edge stays amber otherwise, as if the search were still there, and the
    // nodes left on the stack keep the search's own colour on top of their component's.
    t.highlightEdge([], 'active');
    t.highlightNode([], 'active');
    t.line(25)
      .say(
        `${components.length} strongly connected component${components.length === 1 ? '' : 's'}: ` +
          `${components.map((c) => `{${c.map((id) => t.label(id)).join(', ')}}`).join(', ')}.`,
      )
      .auxiliary(
        'components',
        'array',
        components.map((c) => c.map((id) => t.label(id)).join(' ')),
      );
    return t.finish();
  },
});
