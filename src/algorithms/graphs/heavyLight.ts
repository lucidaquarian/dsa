import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';
import { adjacency, postOrder, rootAt, subtreeSizes, withTreeLayout } from './treeShape';

const source = `function decompose(tree: Tree, root: Node) {
  const size = subtreeSizes(tree, root), heavy = new Map<Node, Node>();
  for (const v of postOrder(tree, root)) {
    let best = null;
    for (const c of tree.children(v))
      if (best === null || size.get(c) > size.get(best)) best = c;
    if (best !== null) heavy.set(v, best);           // the child carrying the most below it
  }
  const head = new Map([[root, root]]);              // top of the chain a node sits on
  for (const v of preOrder(tree, root).slice(1))
    head.set(v, heavy.get(parent.get(v)) === v ? head.get(parent.get(v)) : v);
  return { heavy, head };
}

function pathLength(a: Node, b: Node, head, depth, parent): number {
  let edges = 0;
  while (head.get(a) !== head.get(b)) {              // not on one chain yet
    if (depth.get(head.get(a)) < depth.get(head.get(b))) [a, b] = [b, a];
    edges += depth.get(a) - depth.get(head.get(a)) + 1;
    a = parent.get(head.get(a));                     // one light edge, one chain higher
  }
  return edges + Math.abs(depth.get(a) - depth.get(b));
}
`;

const OPTS = {
  kinds: ['tree'] as const,
  size: { min: 5, max: 14, default: 11 },
};

export const heavyLightDecomposition = defineAlgorithm({
  id: 'heavy-light-decomposition',
  name: 'Heavy-light decomposition',
  category: 'graph',
  structure: 'graph',
  complexity: {
    time: { best: 'O(V)', average: 'O(V + log V)', worst: 'O(V + log V)' },
    space: 'O(V)',
  },
  tags: ['tree', 'decomposition', 'path-query', 'chains', 'logarithmic'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], size: OPTS.size }),
  generateInput: (seed) => generateGraphInput(seed, { kinds: [...OPTS.kinds], size: OPTS.size }),
  run(input: GraphInput) {
    const spec = withTreeLayout({ ...input.graph, directed: false });
    const t = GraphTracer.fromSpec(spec);
    const name = (id: string) => t.label(id);
    const ids = t.ids();
    const n = ids.length;
    const root = ids[0];

    if (root === undefined || n < 2) {
      t.line(1).say('A tree of one node has nothing to chain together.').note('empty');
      t.auxiliary('chains', 'map', { chains: n, light: 0, bound: 0 });
      return t.finish();
    }

    const adj = adjacency(spec);
    const rooted = rootAt(spec, root);
    const size = subtreeSizes(rooted);
    const bound = Math.floor(Math.log2(n));

    t.line(1)
      .say(
        `Root the tree at ${name(root)}. From each node, one child carries more of the tree ` +
          'below it than any other: call the edge to that child heavy, and every other edge ' +
          'light. The heavy edges fall into chains, and a path query becomes a walk over chains.',
      )
      .highlightNode([root], 'active');
    // Three phases, in the order of the three sections below: pick the heavy child of every node,
    // read the chains off those edges, then answer one path query with them.
    t.line(1)
      .say(
        'First of three parts: one heavy child chosen below every node that has children. ' +
          'Nothing is grouped into a chain yet, and no query has been asked.',
      )
      .phase('heavy edges');

    // ---- heavy children -----------------------------------------------------
    const heavy = new Map<string, string>();
    const heavyEdges: string[] = [];
    for (const v of postOrder(rooted)) {
      const kids = rooted.children.get(v) ?? [];
      if (kids.length === 0) continue;
      let best: string | null = null;
      for (const c of kids)
        if (best === null || (size.get(c) ?? 0) > (size.get(best) ?? 0)) best = c;
      if (best === null) continue;
      heavy.set(v, best);
      const edge = t.edgeBetween(v, best);
      if (edge !== null) heavyEdges.push(edge);
      // `best` is replaced only on a strict `>`, so when children tie at the top it ends as the
      // first of them in `kids` order rather than a unique largest. The sentence prints the
      // sizes, so it has to say which of the two it is looking at.
      const top = size.get(best) ?? 0;
      const tied = kids.filter((c) => (size.get(c) ?? 0) === top).length;
      t.line(6)
        .say(
          `Below ${name(v)} the children hold ${kids
            .map((c) => `${name(c)} ${size.get(c) ?? 0}`)
            .join(', ')}. ` +
            (tied > 1
              ? `${plural(tied, 'child', 'children')} carry ${top}, and no child carries more, ` +
                `so the first of them takes the heavy edge: ${name(v)}–${name(best)}. Which ` +
                `one is arbitrary — the bound only needs the heavy child to be no smaller than ` +
                `its siblings.`
              : `${name(best)} carries the most, so ${name(v)}–${name(best)} is heavy.`),
        )
        .highlightEdge([...heavyEdges], 'active');
    }

    const lightEdges = t.edgeIds().filter((id) => !heavyEdges.includes(id));
    t.line(7)
      .say(
        `That is ${plural(heavyEdges.length, 'heavy edge')}, one out of every node that has a ` +
          `child. The other ${plural(lightEdges.length, 'edge')} are light.`,
      )
      .highlightEdge(lightEdges, 'muted');

    // ---- chains, and the light edges above each node ------------------------
    t.line(11)
      .say(
        'Second of three parts: the heavy edges are all chosen, so the chains can be read ' +
          'straight off them, and each node can be told how many light edges lie above it.',
      )
      .phase('chains');
    const head = new Map<string, string>([[root, root]]);
    const light = new Map<string, number>([[root, 0]]);
    let firstLight = true;
    for (const v of rooted.order) {
      if (v === root) continue;
      const p = rooted.parent.get(v) ?? root;
      const onChain = heavy.get(p) === v;
      head.set(v, onChain ? (head.get(p) ?? p) : v);
      light.set(v, (light.get(p) ?? 0) + (onChain ? 0 : 1));
      const explained = firstLight && !onChain;
      firstLight = firstLight && onChain;
      t.line(11)
        .say(
          onChain
            ? `${name(v)} continues the chain that starts at ${name(head.get(v) ?? v)}.`
            : `${name(p)}–${name(v)} is light, so ${name(v)} starts a chain of its own` +
                (explained
                  ? `. Stepping down a light edge more than halves what is below: the light ` +
                    `child holds no more than the heavy one beside it, so at most half of what ` +
                    `is below ${name(p)} — a root path can cross at most ` +
                    `${plural(bound, 'light edge')}.`
                  : `, ${plural(light.get(v) ?? 0, 'light edge')} down from the root.`),
        )
        .setNodeMeta(v, 'l', light.get(v) ?? 0);
    }
    t.setNodeMeta(root, 'l', 0);

    const chains = new Set(head.values()).size;
    const worst = Math.max(...[...light.values()]);
    t.auxiliary('chains', 'map', { chains, light: worst, bound });

    // ---- one path query -----------------------------------------------------
    /** Furthest node from `from`, so the query crosses as much of the tree as it can. */
    const furthest = (from: string): string => {
      const seen = new Set([from]);
      const queue = [from];
      let far = from;
      for (const u of queue) {
        far = u;
        for (const v of adj.get(u) ?? []) {
          if (seen.has(v)) continue;
          seen.add(v);
          queue.push(v);
        }
      }
      return far;
    };
    const from = furthest(root);
    const to = furthest(from);
    let a = from;
    let b = to;
    const depth = rooted.depth;
    const covered: string[] = [];
    /** Walks `at` up to `stop`, collecting the edges it crosses. */
    const climb = (at: string, stop: string): string => {
      let cursor = at;
      while (cursor !== stop) {
        const p = rooted.parent.get(cursor);
        if (p === undefined) break;
        const edge = t.edgeBetween(cursor, p);
        if (edge !== null) covered.push(edge);
        cursor = p;
      }
      return cursor;
    };

    t.line(15)
      .say(
        `The query: how far apart are ${name(from)} and ${name(to)}? Neither the chains nor the ` +
          'answer needed the pair in advance.',
      )
      .highlightNode([from, to], 'compare');
    t.line(15)
      .say(
        'Last of three parts. Everything above was the decomposition and none of it knew the ' +
          'pair; from here the run only walks the chains it already has.',
      )
      .phase('query');

    let jumps = 0;
    while ((head.get(a) ?? a) !== (head.get(b) ?? b)) {
      const ha = head.get(a) ?? a;
      const hb = head.get(b) ?? b;
      if ((depth.get(ha) ?? 0) < (depth.get(hb) ?? 0)) [a, b] = [b, a];
      const top = head.get(a) ?? a;
      const above = rooted.parent.get(top);
      climb(a, top);
      const step = t.edgeBetween(top, above ?? top);
      if (above !== undefined && step !== null) covered.push(step);
      jumps += 1;
      t.line(19)
        .say(
          `${name(a)} sits on the chain headed by ${name(top)}, the deeper of the two heads. ` +
            `Take the whole chain in one go, then the single light edge above ${name(top)}: ` +
            `${plural(covered.length, 'edge')} of the path settled so far.`,
        )
        .highlightEdge([...covered], 'path');
      if (above === undefined) break;
      a = above;
    }
    // One chain left: the shallower of the two is an ancestor of the other along it.
    const deeper = (depth.get(a) ?? 0) >= (depth.get(b) ?? 0) ? a : b;
    climb(deeper, deeper === a ? b : a);

    const answer = covered.length;
    t.line(22)
      .say(
        `${name(a)} and ${name(b)} are on one chain now, so the rest of the path is a single ` +
          `stretch of it. ${name(from)} to ${name(to)} is ${plural(answer, 'edge')}, found in ` +
          `${plural(jumps + 1, 'chain')} rather than by walking node by node.`,
      )
      .highlightEdge([...covered], 'path');
    t.highlightNode([from, to], 'found');
    t.auxiliary('query', 'map', {
      from: name(from),
      to: name(to),
      edges: answer,
      chains: jumps + 1,
    });
    return t.finish();
  },
});
