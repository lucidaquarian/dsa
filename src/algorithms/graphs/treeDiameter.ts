import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function diameter(tree: Tree): { path: Node[]; centre: Node[] } {
  const { far: a } = furthestFrom(tree.nodes[0], tree); // any node reaches an end of the diameter
  const { far: b, parent } = furthestFrom(a, tree);     // and that end reaches the other one
  const path = [];
  for (let at = b; at !== undefined; at = parent.get(at)) path.push(at);
  const mid = (path.length - 1) / 2;                    // the centre sits halfway along it
  return { path, centre: path.filter((_, i) => Math.abs(i - mid) < 1) };
}

function furthestFrom(s: Node, tree: Tree) {
  const seen = new Set([s]), parent = new Map(), queue = [s];
  let far = s;
  while (queue.length > 0) {
    const u = queue.shift();
    far = u;                                        // the last node out of the queue is furthest
    for (const v of tree.neighbours(u)) {
      if (seen.has(v)) continue;
      seen.add(v); parent.set(v, u); queue.push(v);
    }
  }
  return { far, parent };
}
`;

const OPTS = {
  kinds: ['tree'] as const,
  size: { min: 4, max: 14, default: 10 },
};

interface Sweep {
  far: string;
  parent: Map<string, string>;
  depth: Map<string, number>;
}

export const treeDiameter = defineAlgorithm({
  id: 'tree-diameter',
  name: 'Tree diameter and centre',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(V)', average: 'O(V)', worst: 'O(V)' }, space: 'O(V)' },
  tags: ['tree', 'diameter', 'centre', 'bfs', 'two-pass'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], size: OPTS.size }),
  generateInput: (seed) => generateGraphInput(seed, { kinds: [...OPTS.kinds], size: OPTS.size }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: false });
    const name = (id: string) => t.label(id);
    const ids = t.ids();
    const start = ids[0];

    if (start === undefined) {
      t.line(1).say('The tree has no nodes, so it has no diameter.').note('empty');
      t.auxiliary('result', 'map', { diameter: 0 });
      return t.finish();
    }

    /**
     * Breadth-first, narrating each layer, returning the last node reached.
     *
     * The phases are the page's four stages: the two sweeps, then the path, then the centre.
     */
    const sweep = (s: string, line: number, what: string, phase: string): Sweep => {
      const parent = new Map<string, string>();
      const depth = new Map<string, number>([[s, 0]]);
      const queue = [s];
      let far = s;
      const reached: string[] = [s];
      t.line(line).say(what).pointer('from', s);
      t.line(line).phase(phase);
      while (queue.length > 0) {
        const u = queue.shift();
        if (u === undefined) break;
        far = u;
        for (const { to: v } of t.neighbors(u)) {
          if (depth.has(v)) continue;
          const at = (depth.get(u) ?? 0) + 1;
          depth.set(v, at);
          parent.set(v, u);
          queue.push(v);
          reached.push(v);
          // line 18 of the listing is where the search records a newly reached node
          t.line(18)
            .say(`${name(v)} is ${String(at)} step${at === 1 ? '' : 's'} from ${name(s)}.`)
            .setNodeMeta(v, 'd', at);
          t.highlightNode([...reached], 'visited');
        }
      }
      return { far, parent, depth };
    };

    t.line(2)
      .say(
        'The two ends of the longest path in a tree can be found without trying every pair. ' +
          'Walk out from anywhere: the node you end up furthest from the start is always one ' +
          'end of a longest path. Walk out again from there and you reach the other.',
      )
      .setNodeMeta(start, 'd', 0);

    const first = sweep(
      start,
      2,
      `Sweep out from ${name(start)}, which was picked arbitrarily.`,
      'sweep 1',
    );
    t.line(2)
      .say(
        `${name(first.far)} is the furthest node from ${name(start)}, at ${String(
          first.depth.get(first.far) ?? 0,
        )} steps. That makes it one end of a longest path — whichever node we had started from.`,
      )
      .highlightNode([first.far], 'active');

    for (const id of ids) t.setNodeMeta(id, 'd', null);
    const second = sweep(first.far, 3, `Now sweep out from ${name(first.far)} itself.`, 'sweep 2');
    const length = second.depth.get(second.far) ?? 0;

    const path: string[] = [];
    for (let at: string | undefined = second.far; at !== undefined; at = second.parent.get(at))
      path.push(at);
    t.line(5)
      .say(
        `${name(second.far)} is ${String(length)} steps away, so the diameter is ${String(
          length,
        )} edges: ${path.map((id) => name(id)).join(' – ')}.`,
      )
      .highlightNode(path, 'path');
    t.line(5).phase('the path');
    const edges: string[] = [];
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1];
      const b = path[i];
      if (a === undefined || b === undefined) continue;
      const edge = t.edgeBetween(a, b);
      if (edge !== null) edges.push(edge);
    }
    t.highlightEdge(edges, 'path');
    t.auxiliary(
      'diameter',
      'array',
      path.map((id) => name(id)),
    );

    // the sweep's distances were working state; the finished picture is the path and centre
    for (const id of ids) t.setNodeMeta(id, 'd', null);

    // one node when the path has an even number of edges, two when it is odd
    const mid = (path.length - 1) / 2;
    const centre = path.filter((_, i) => Math.abs(i - mid) < 1);
    t.pointer('from', null);
    t.line(6)
      .say(
        centre.length === 1
          ? `Halfway along that path is ${name(centre[0] ?? '')}: the tree's centre, the node ` +
              'whose furthest node is as close as possible.'
          : `The path has an odd number of edges, so the middle falls between ${centre
              .map((id) => name(id))
              .join(' and ')} — a tree has one centre or two, never more.`,
      )
      .highlightNode(centre, 'found');
    t.line(6).phase('centre');
    t.line(6).auxiliary('result', 'map', {
      diameter: length,
      radius: Math.ceil(length / 2),
      centre: centre.map((id) => name(id)).join(' '),
    });
    return t.finish();
  },
});
