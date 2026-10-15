import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import type { HighlightStyle } from '@/engine/trace';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function biconnected(graph: Graph): Edge[][] {
  const disc = new Map<Node, number>(), low = new Map<Node, number>();
  const stack: Edge[] = [], blocks: Edge[][] = [];
  let time = 0;
  const dfs = (u: Node, incoming: Edge | null) => {
    disc.set(u, time); low.set(u, time); time++;
    for (const [e, v] of graph.edgesFrom(u)) {
      if (e === incoming) continue;                    // not the edge we came in on
      if (disc.has(v)) {
        if (disc.get(v) < disc.get(u)) stack.push(e);  // a back edge, pushed from below only
        low.set(u, Math.min(low.get(u), disc.get(v)));
        continue;
      }
      stack.push(e);                                   // a tree edge, pushed before descending
      dfs(v, e);
      low.set(u, Math.min(low.get(u), low.get(v)));
      if (low.get(v) >= disc.get(u)) {
        const block: Edge[] = [];
        do { block.push(stack.pop()); } while (block.at(-1) !== e);
        blocks.push(block);                            // everything pushed above e, and e itself
      }
    }
  };
  for (const s of graph.nodes) if (!disc.has(s)) dfs(s, null);
  return blocks;
}
`;

const OPTS = {
  kinds: ['connected', 'tree', 'cycle', 'disconnected'] as const,
  presets: ['classic-7'],
};

/**
 * Six hues that no palette pair collapses: blue, purple, teal, green, grey, amber. Red is left
 * out on purpose — the nodes shared between blocks are painted red, and a block wearing the
 * other red would read as one of them.
 */
const BLOCK_STYLES: HighlightStyle[] = ['compare', 'visited', 'path', 'sorted', 'muted', 'active'];

export const biconnectedComponents = defineAlgorithm({
  id: 'biconnected-components',
  name: 'Biconnected components',
  category: 'graph',
  structure: 'graph',
  complexity: {
    time: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)' },
    space: 'O(V + E)',
  },
  tags: ['connectivity', 'undirected', 'low-link', 'dfs', 'edge-stack', 'blocks'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], presets: OPTS.presets }),
  generateInput: (seed) =>
    generateGraphInput(seed, { kinds: [...OPTS.kinds], presets: OPTS.presets }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: false });
    /** Ends per edge id: the tracer hands out `e0`, `e1`, ... in the order of the spec. */
    const ends = new Map<string, { from: string; to: string }>();
    input.graph.edges.forEach((e, i) => ends.set(`e${i}`, { from: e.from, to: e.to }));
    const edgeName = (id: string): string => {
      const e = ends.get(id);
      return e === undefined ? id : `${t.label(e.from)}–${t.label(e.to)}`;
    };

    const disc = new Map<string, number>();
    const low = new Map<string, number>();
    const stack: string[] = [];
    const blocks: string[][] = [];
    let time = 0;
    /** Ids already given to each style, because a highlight replaces its whole group. */
    const painted = new Map<HighlightStyle, string[]>();
    const paint = (block: string[]): void => {
      const style = BLOCK_STYLES[(blocks.length - 1) % BLOCK_STYLES.length] ?? 'compare';
      const all = [...(painted.get(style) ?? []), ...block];
      painted.set(style, all);
      t.highlightEdge(all, style);
    };
    const show = (): void => {
      t.auxiliary('edge stack', 'stack', stack.map(edgeName));
    };

    t.line(3)
      .say(
        'A biconnected component is a set of edges, not of nodes: every edge that lies on a ' +
          'common cycle belongs together. The search pushes each edge as it walks it, so the ' +
          'edges of a block are always sitting next to each other on one stack.',
      )
      .note('start');
    show();

    const dfs = (u: string, incoming: string | null): void => {
      disc.set(u, time);
      low.set(u, time);
      time += 1;
      t.setNodeMeta(u, 'd', disc.get(u) ?? 0);
      t.line(6)
        .say(`${t.label(u)} is discovered at ${String(disc.get(u))}.`)
        .setNodeMeta(u, 'low', low.get(u) ?? 0);
      t.pointer('u', u);
      t.visit(u);

      for (const { edgeId, to: v } of t.neighbors(u)) {
        if (edgeId === incoming) {
          t.line(8).say('That is the edge we arrived on: skip it.');
          show();
          continue;
        }
        if (disc.has(v)) {
          if ((disc.get(v) ?? 0) < (disc.get(u) ?? 0)) {
            stack.push(edgeId);
            t.line(10)
              .say(
                `${edgeName(edgeId)} runs back up to ${t.label(v)}, which is still above us, so ` +
                  `it joins the stack with the edges it closes a cycle with.`,
              )
              .highlightEdge([edgeId], 'compare');
            show();
          } else {
            t.line(9).say(
              `${t.label(v)} is below us, so ${edgeName(edgeId)} was already pushed from its ` +
                `other end. Pushing it twice would put one edge in two blocks.`,
            );
            show();
          }
          const next = Math.min(low.get(u) ?? 0, disc.get(v) ?? 0);
          low.set(u, next);
          t.line(11)
            .say(`${t.label(u)} can now reach back as far as ${String(next)}.`)
            .setNodeMeta(u, 'low', next);
          continue;
        }

        stack.push(edgeId);
        t.line(14)
          .say(`${edgeName(edgeId)} is a tree edge: push it, then walk down it.`)
          .highlightEdge([edgeId], 'compare');
        show();
        t.line(15)
          .say(`Down into ${t.label(v)}.`)
          .pointer('u', v);
        dfs(v, edgeId);
        const next = Math.min(low.get(u) ?? 0, low.get(v) ?? 0);
        low.set(u, next);
        t.pointer('u', u);
        t.line(16)
          .say(
            `Back at ${t.label(u)}: everything under ${t.label(v)} reaches back to ` +
              `${String(low.get(v) ?? 0)} at best.`,
          )
          .setNodeMeta(u, 'low', next);

        if ((low.get(v) ?? 0) >= (disc.get(u) ?? 0)) {
          const block: string[] = [];
          for (;;) {
            const popped = stack.pop();
            if (popped === undefined) break;
            block.push(popped);
            if (popped === edgeId) break;
          }
          blocks.push(block);
          t.line(19)
            .say(
              `Nothing under ${t.label(v)} reaches above ${t.label(u)}, so the edges pushed since ` +
                `${edgeName(edgeId)} can never be part of a cycle with anything still to come. ` +
                `Pop them off: ${block.map(edgeName).join(', ')}.`,
            )
            .highlightEdge([], 'compare');
          show();
          t.line(20).say(`Block ${String(blocks.length)}: ${plural(block.length, 'edge')}.`);
          paint(block);
        }
      }
    };

    // No phase labels here, deliberately. The blocks would be the obvious candidate and there
    // can be one per edge, and the DFS roots are a single root on every kind but `disconnected`.
    // Neither is a phase structure the scrubber can show. The per-step markers this search used
    // to emit ('root', 'recurse', 'incoming', 'seen', 'block') were worse than nothing: at the
    // smallest graph the schema allows they came to eight, which is inside the band the axis
    // labels, so a three-node draw filled the scrubber with eight step markers.
    for (const s of t.ids()) {
      if (disc.has(s)) continue;
      t.line(24)
        .say(`Start from ${t.label(s)}.`)
        .pointer('u', s);
      dfs(s, null);
    }

    // ---- what the blocks say about the nodes -------------------------------
    t.pointer('u', null);
    t.highlightEdge([], 'compare');
    const membership = new Map<string, number>(t.ids().map((id) => [id, 0]));
    for (const block of blocks) {
      const touched = new Set<string>();
      for (const id of block) {
        const e = ends.get(id);
        if (e === undefined) continue;
        touched.add(e.from);
        touched.add(e.to);
      }
      for (const id of touched) membership.set(id, (membership.get(id) ?? 0) + 1);
    }
    const shared = t.ids().filter((id) => (membership.get(id) ?? 0) > 1);
    t.line(25)
      .say(
        `${plural(blocks.length, 'block')}, and every edge is in exactly one of them. The nodes ` +
          `are a different matter: each one now shows how many blocks it belongs to.`,
      )
      .note('summary');
    for (const id of t.ids()) {
      t.setNodeMeta(id, 'd', null);
      t.setNodeMeta(id, 'low', null);
      t.setNodeMeta(id, 'b', membership.get(id) ?? 0);
    }
    t.line(25)
      .say(
        shared.length === 0
          ? `No node is in more than one block, so no node here is a cut vertex: a node ` +
              `separates the graph exactly when two blocks meet at it.`
          : `${shared.map((id) => t.label(id)).join(', ')} sit in more than one block. That is ` +
              `the same list as the articulation points: a node is a cut vertex exactly when the ` +
              `blocks meet at it, because losing it separates them.`,
      )
      .highlightNode(shared, 'error');
    t.line(25).auxiliary(
      'blocks',
      'array',
      blocks.map((block) => block.map(edgeName).join(' ')),
    );
    return t.finish();
  },
});
