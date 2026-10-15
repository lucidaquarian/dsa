import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';
import { adjacency, rootAt, subtreeSizes, withTreeLayout } from './treeShape';

const source = `function decompose(part: Node[], level: number) {
  const size = subtreeSizes(part, part[0]);          // sizes within this piece only
  let v = part[0];
  for (;;) {
    const heaviest = biggestChild(part, size, v);     // the piece hanging below v
    if (size.get(heaviest) * 2 <= part.length) break; // nothing below v holds over half
    v = heaviest;                                     // so step towards whatever does
  }
  mark(v, level);                                     // v is the centroid of this piece
  for (const piece of componentsWithout(part, v))     // each one is at most half as big
    decompose(piece, level + 1);                      // which is why the depth is log n
}
`;

const OPTS = {
  kinds: ['tree'] as const,
  size: { min: 4, max: 15, default: 11 },
};

interface Piece {
  nodes: string[];
  level: number;
}

export const centroidDecomposition = defineAlgorithm({
  id: 'centroid-decomposition',
  name: 'Centroid decomposition',
  category: 'graph',
  structure: 'graph',
  complexity: {
    time: { best: 'O(V log V)', average: 'O(V log V)', worst: 'O(V log V)' },
    space: 'O(V)',
  },
  tags: ['tree', 'divide-and-conquer', 'centroid', 'decomposition', 'logarithmic-depth'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], size: OPTS.size }),
  generateInput: (seed) => generateGraphInput(seed, { kinds: [...OPTS.kinds], size: OPTS.size }),
  run(input: GraphInput) {
    const spec = withTreeLayout({ ...input.graph, directed: false });
    const t = GraphTracer.fromSpec(spec);
    const name = (id: string) => t.label(id);
    const ids = t.ids();
    const n = ids.length;
    const first = ids[0];

    if (first === undefined) {
      t.line(1).say('An empty tree has nothing to decompose.').note('empty');
      t.auxiliary('depth', 'map', { depth: 0, bound: 0 });
      return t.finish();
    }

    const adj = adjacency(spec);
    const bound = Math.floor(Math.log2(n)) + 1;
    const removed = new Set<string>();
    const cut: string[] = [];
    let deepest = 0;
    const showDepth = () => {
      t.auxiliary('depth', 'map', { depth: deepest + 1, bound });
    };

    t.line(1)
      .say(
        `Splitting a tree in half is not as simple as cutting an edge: one side can be far ` +
          `bigger than the other. Cutting at a *node* can always balance it. The centroid is ` +
          `the node whose removal leaves no piece with more than half of the ${plural(
            n,
            'node',
          )} behind.`,
      )
      .highlightNode(ids, 'active');
    showDepth();

    /** The remaining nodes of `within` that are reachable from `from`, ignoring removed nodes. */
    const componentOf = (from: string, within: Set<string>): string[] => {
      const seen = new Set([from]);
      const queue = [from];
      for (const u of queue) {
        for (const v of adj.get(u) ?? []) {
          if (!within.has(v) || removed.has(v) || seen.has(v)) continue;
          seen.add(v);
          queue.push(v);
        }
      }
      return ids.filter((id) => seen.has(id));
    };

    const queue: Piece[] = [{ nodes: ids, level: 0 }];
    // One phase per level: the pieces come off the queue in level order, and each level holds
    // pieces at most half the size of the one above it, so there are log n of them.
    let marked = -1;
    for (const piece of queue) {
      const { nodes, level } = piece;
      const k = nodes.length;
      const inside = new Set(nodes);
      const start = nodes[0];
      if (start === undefined) continue;
      if (level > deepest) {
        deepest = level;
        showDepth();
      }

      t.line(2)
        .say(
          level === 0
            ? `The whole tree is the first piece: ${plural(k, 'node')}.`
            : `A piece of ${plural(k, 'node')} at level ${level}, split off by the ` +
                `${plural(level, 'centroid')} already removed above it.`,
        )
        .highlightNode(nodes, 'active');
      if (level > marked) {
        marked = level;
        t.line(2).phase(`level ${String(level)}`);
      }

      // Sizes rooted anywhere in the piece; the walk below turns them into the centroid.
      const rooted = rootAt(
        {
          ...spec,
          nodes: spec.nodes.filter((node) => inside.has(node.id)),
          edges: spec.edges.filter((e) => inside.has(e.from) && inside.has(e.to)),
        },
        start,
      );
      const size = subtreeSizes(rooted);

      let at = start;
      for (;;) {
        const kids = rooted.children.get(at) ?? [];
        let heaviest: string | null = null;
        for (const c of kids)
          if (heaviest === null || (size.get(c) ?? 0) > (size.get(heaviest) ?? 0)) heaviest = c;
        const below = heaviest === null ? 0 : (size.get(heaviest) ?? 0);
        const above = k - (size.get(at) ?? 0);
        if (below * 2 <= k) {
          t.line(6)
            .say(
              `Removing ${name(at)} would leave pieces of at most ${Math.max(below, above)}, and ` +
                `half of ${k} is ${(k / 2).toFixed(1)}. Nothing is over half, so ${name(at)} is ` +
                `the centroid.`,
            )
            .highlightNode([at], 'compare');
          break;
        }
        t.line(7)
          .say(
            `Below ${name(at)} hangs a piece of ${plural(below, 'node')}, over half of ${k}. The ` +
              `centroid has to be inside that piece, so step into it.`,
          )
          .highlightNode([at], 'compare');
        if (heaviest === null) break;
        at = heaviest;
      }

      removed.add(at);
      t.line(9)
        .say(`${name(at)} is removed at level ${level}. Everything still joined to it splits.`)
        .setNodeMeta(at, 'L', level);
      for (const v of adj.get(at) ?? []) {
        const edge = t.edgeBetween(at, v);
        if (edge !== null && !cut.includes(edge)) cut.push(edge);
      }
      t.highlightEdge([...cut], 'muted');
      t.highlightNode([...removed], 'found');

      const rest = nodes.filter((id) => !removed.has(id));
      const pieces: string[][] = [];
      const placed = new Set<string>();
      for (const id of rest) {
        if (placed.has(id)) continue;
        const component = componentOf(id, inside);
        for (const member of component) placed.add(member);
        pieces.push(component);
      }
      for (const component of pieces) queue.push({ nodes: component, level: level + 1 });
      if (pieces.length > 0)
        t.line(11)
          .say(
            `That leaves ${plural(pieces.length, 'piece')} of ${pieces
              .map((component) => component.length)
              .join(', ')} — every one at most ${Math.floor(k / 2)}, half of ${k} rounded down. ` +
              'Each is decomposed the same way.',
          )
          .highlightNode([], 'active');
    }

    t.highlightNode([], 'compare');
    t.line(10)
      .say(
        `Every node has been a centroid exactly once, and the ${plural(n, 'node')} needed only ` +
          `${plural(deepest + 1, 'level')} to get through. Halving at every step caps that at ` +
          `${bound} for ${n}: the depth is logarithmic whatever shape the tree has, which is the ` +
          'whole point of cutting at the centroid rather than anywhere convenient.',
      )
      .highlightNode([...removed], 'found');
    showDepth();
    return t.finish();
  },
});
