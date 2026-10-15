import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';
import { adjacency, postOrder, rootAt, withTreeLayout } from './treeShape';

const source = `function sumOfDistances(tree: Tree, root: Node): Map<Node, number> {
  const size = new Map<Node, number>(), down = new Map<Node, number>();
  for (const v of postOrder(tree, root)) {           // children settled before parents
    let s = 1, d = 0;
    for (const c of tree.children(v)) {
      s += size.get(c);                              // how many nodes hang below v
      d += down.get(c) + size.get(c);                // each is one edge further from v than from c
    }
    size.set(v, s);
    down.set(v, d);
  }
  const all = new Map([[root, down.get(root)]]);     // the root already sees the whole tree
  for (const v of preOrder(tree, root))              // now hand each answer downwards
    for (const c of tree.children(v)) {
      const rest = all.get(v) - (down.get(c) + size.get(c));
      all.set(c, down.get(c) + rest + (tree.size - size.get(c)));
    }
  return all;
}
`;

const OPTS = {
  kinds: ['tree'] as const,
  size: { min: 4, max: 14, default: 11 },
};

export const rerootingDp = defineAlgorithm({
  id: 'rerooting-dp',
  name: 'Rerooting DP on trees',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(V)', average: 'O(V)', worst: 'O(V)' }, space: 'O(V)' },
  tags: ['tree', 'dynamic-programming', 'rerooting', 'two-pass', 'all-roots'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], size: OPTS.size }),
  generateInput: (seed) => generateGraphInput(seed, { kinds: [...OPTS.kinds], size: OPTS.size }),
  run(input: GraphInput) {
    const spec = withTreeLayout({ ...input.graph, directed: false });
    const t = GraphTracer.fromSpec(spec);
    const name = (id: string) => t.label(id);
    const ids = t.ids();
    const root = ids[0];

    if (root === undefined) {
      t.line(1).say('The tree has no nodes, so there is nothing to root it at.').note('empty');
      t.auxiliary('cost', 'map', { naive: 0, rerooted: 0 });
      return t.finish();
    }

    const n = ids.length;
    const rooted = rootAt(spec, root);
    const adj = adjacency(spec);

    // ---- the baseline the page exists to beat -------------------------------
    // One breadth-first sweep per node, counted honestly: every sweep touches every node, so
    // the total is n·n. It is run rather than asserted so the number below is a real count.
    let naive = 0;
    for (const start of ids) {
      const dist = new Map<string, number>([[start, 0]]);
      const queue = [start];
      for (const u of queue) {
        naive += 1;
        for (const v of adj.get(u) ?? []) {
          if (dist.has(v)) continue;
          dist.set(v, (dist.get(u) ?? 0) + 1);
          queue.push(v);
        }
      }
    }
    let rerooted = 0;
    const showCost = () => {
      t.auxiliary('cost', 'map', { naive, rerooted });
    };

    t.line(1)
      .say(
        `The question is the total distance from each node to every other, for all ${plural(
          n,
          'node',
        )} as root. Answering one root is a sweep over the tree; answering every root that way ` +
          `costs ${plural(n, 'sweep')} of ${plural(n, 'node')}, which is ${plural(
            naive,
            'visit',
          )}. Two sweeps are enough.`,
      )
      .highlightNode(ids, 'compare');
    showCost();

    // ---- pass one: gather, deepest first ------------------------------------
    const size = new Map<string, number>();
    const down = new Map<string, number>();
    // The two passes are the phases: gather subtree totals upwards, then hand answers downwards.
    t.line(3)
      .say(
        `Root the tree at ${name(root)} and work upwards. For each node, once its children are ` +
          'settled, its own subtree total is one step for every node below it plus whatever ' +
          'those children already totalled.',
      )
      .phase('gather up');
    t.highlightNode([], 'compare');

    for (const v of postOrder(rooted)) {
      let s = 1;
      let d = 0;
      for (const c of rooted.children.get(v) ?? []) {
        s += size.get(c) ?? 0;
        d += (down.get(c) ?? 0) + (size.get(c) ?? 0);
      }
      size.set(v, s);
      down.set(v, d);
      rerooted += 1;
      t.line(7)
        .say(
          `${name(v)} covers ${plural(s, 'node')} counting itself, and the distances inside that ` +
            `subtree add up to ${d}.`,
        )
        .setNodeMeta(v, 's', s);
      t.visit(v);
    }

    const all = new Map<string, number>([[root, down.get(root) ?? 0]]);
    t.line(12)
      .say(
        `${name(root)} is done already: its subtree is the whole tree, so ${down.get(root) ?? 0} ` +
          'is its answer. Every other node is still missing everything above it.',
      )
      .highlightNode([root], 'found');
    showCost();

    // The sizes were working state for the second pass; the finished picture is the answers.
    for (const id of ids) t.setNodeMeta(id, 's', null);
    // The downward pass visits the root too; its answer is simply already known.
    rerooted += 1;
    t.setNodeMeta(root, 'a', down.get(root) ?? 0);

    // ---- pass two: hand the parent's answer down ----------------------------
    t.line(13)
      .say(
        "Now walk downwards. A child can borrow its parent's answer, but only after taking " +
          'off the part that came up out of the child itself — otherwise that side would be ' +
          'counted from both ends.',
      )
      .phase('hand down');
    t.highlightNode([], 'found');

    const answered = [root];
    for (const v of rooted.order) {
      for (const c of rooted.children.get(v) ?? []) {
        const sc = size.get(c) ?? 0;
        const dc = down.get(c) ?? 0;
        const rest = (all.get(v) ?? 0) - (dc + sc);
        const answer = dc + rest + (n - sc);
        all.set(c, answer);
        rerooted += 1;
        const edge = t.edgeBetween(v, c);
        t.line(15)
          .say(
            `${name(v)} totals ${all.get(v) ?? 0}, of which ${dc + sc} is the trip into ` +
              `${name(c)}'s side. Take that off and the ${plural(n - sc, 'node')} on ` +
              `${name(v)}'s side account for ${rest}; from ${name(c)} each of them is one ` +
              `edge further, so ${dc} + ${rest} + ${n - sc} = ${answer}.`,
          )
          .highlightEdge(edge === null ? [] : [edge], 'path');
        t.setNodeMeta(c, 'a', answer);
        answered.push(c);
        t.highlightNode([...answered], 'found');
      }
    }

    t.highlightEdge([], 'path');
    const best = ids.reduce((a, b) => ((all.get(b) ?? 0) < (all.get(a) ?? 0) ? b : a), root);
    t.line(18)
      .say(
        `Every root answered. The naive route would have cost ${plural(naive, 'visit')}; these ` +
          `two passes cost ${plural(rerooted, 'visit')} — two for each node, however big the ` +
          `tree gets. ` +
          `${name(best)} is the cheapest place to stand, at ${all.get(best) ?? 0}.`,
      )
      .highlightNode([best], 'active');
    showCost();
    return t.finish();
  },
});
