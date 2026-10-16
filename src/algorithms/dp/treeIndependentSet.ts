import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { postOrder, rootAt, withTreeLayout } from '@/algorithms/graphs/treeShape';
import type { GraphInput } from '@/algorithms/graphs/input';
import { generateMisTree, MIS_SIZE, treeSchema } from './treeDpInput';

const source = `function maxIndependentSet(tree: Tree, root: Node): Node[] {
  const take = new Map<Node, number>(), skip = new Map<Node, number>();
  for (const v of postOrder(tree, root)) {           // children settled before parents
    let withV = 1, withoutV = 0;
    for (const c of tree.children(v)) {
      withV += skip.get(c);                          // using v rules its children out
      withoutV += Math.max(take.get(c), skip.get(c)); // not using v leaves them free
    }
    take.set(v, withV);
    skip.set(v, withoutV);
  }
  const chosen: Node[] = [];
  const walk = (v: Node, allowed: boolean): void => {
    const use = allowed && take.get(v) > skip.get(v);
    if (use) chosen.push(v);
    for (const c of tree.children(v)) walk(c, !use);
  };
  walk(root, true);
  return chosen;
}
`;

export const treeIndependentSet = defineAlgorithm({
  id: 'tree-max-independent-set',
  name: 'Maximum independent set on a tree',
  category: 'dp',
  structure: 'graph',
  complexity: { time: { best: 'O(V)', average: 'O(V)', worst: 'O(V)' }, space: 'O(V)' },
  tags: ['tree', 'dynamic-programming', 'independent-set', 'post-order', 'reconstruction'],
  source: { ts: source },
  inputSchema: treeSchema(MIS_SIZE),
  generateInput: (seed) => generateMisTree(seed),
  run(input: GraphInput) {
    const spec = withTreeLayout({ ...input.graph, directed: false });
    const t = GraphTracer.fromSpec(spec);
    const name = (id: string) => t.label(id);
    const ids = t.ids();
    const root = ids[0];

    if (root === undefined) {
      t.line(2).say('The tree has no nodes, so the largest independent set is empty.').note('none');
      t.auxiliary('result', 'map', { picked: 0, visits: 0 });
      return t.finish();
    }

    const n = ids.length;
    const rooted = rootAt(spec, root);
    const take = new Map<string, number>();
    const skip = new Map<string, number>();
    let visits = 0;

    t.line(2)
      .say(
        `Pick as many nodes as possible with no edge between any two of them. On a general ` +
          `graph that is NP-hard; on a tree one pass settles it, because a node's decision only ` +
          `ever collides with its own children. Root the tree at ${name(root)} and work upwards.`,
      )
      .highlightNode(ids, 'compare');
    // Two phases: the pass up that prices every subtree, then the walk back down that reads the
    // set out. Each label gets a step of its own with the line and the sentence that explain the
    // pass it opens, the same shape as 'walk down' below — a tick over a step that says nothing
    // is a label with no page behind it.
    t.line(3)
      .say(
        `The pass goes in post-order, so a node is reached only once all its children are ` +
          `settled: it starts at the leaves and works up to ${name(root)}.`,
      )
      .phase('work up');

    const settled: string[] = [];
    for (const v of postOrder(rooted)) {
      const kids = rooted.children.get(v) ?? [];
      let withV = 1;
      let withoutV = 0;
      for (const c of kids) {
        withV += skip.get(c) ?? 0;
        withoutV += Math.max(take.get(c) ?? 0, skip.get(c) ?? 0);
      }
      take.set(v, withV);
      skip.set(v, withoutV);
      visits += 1;
      if (kids.length === 0) {
        t.line(4)
          .say(
            `${name(v)} is a leaf. Taking it gives a set of one; leaving it out gives nothing. ` +
              `t is the best with the node, s the best without it.`,
          )
          .highlightNode([v], 'active');
      } else {
        t.line(5)
          .say(
            `${name(v)} has ${plural(kids.length, 'child', 'children')}: ` +
              `${kids.map((c) => name(c)).join(', ')}, all settled already.`,
          )
          .highlightNode(kids, 'compare');
        t.line(6)
          .say(
            `Take ${name(v)} and every child is barred, so the total is 1 + ` +
              `${kids.map((c) => String(skip.get(c) ?? 0)).join(' + ')} = ${String(withV)}. ` +
              `Leave ${name(v)} out and each child is free to do whichever is better for it: ` +
              `${kids
                .map((c) => String(Math.max(take.get(c) ?? 0, skip.get(c) ?? 0)))
                .join(' + ')} = ${String(withoutV)}.`,
          )
          .highlightNode([v], 'active');
      }
      t.line(9).setNodeMeta(v, 't', withV);
      t.line(10).setNodeMeta(v, 's', withoutV);
      settled.push(v);
      t.highlightNode([...settled], 'visited');
    }

    const best = Math.max(take.get(root) ?? 0, skip.get(root) ?? 0);
    t.line(12)
      .say(
        `Every node now carries both answers for its own subtree. The root's pair covers the ` +
          `whole tree, so the largest independent set has ${plural(best, 'node')} — but which ` +
          `nodes they are is still only implied. Walk back down to read them out.`,
      )
      .phase('walk down');
    t.highlightNode([], 'compare');
    t.highlightNode([], 'active');
    t.highlightNode([], 'visited');

    const chosen: string[] = [];
    const dropped: string[] = [];
    const allowed = new Map<string, boolean>([[root, true]]);
    for (const v of rooted.order) {
      const mayUse = allowed.get(v) ?? false;
      const use = mayUse && (take.get(v) ?? 0) > (skip.get(v) ?? 0);
      for (const c of rooted.children.get(v) ?? []) allowed.set(c, !use);
      if (use) chosen.push(v);
      else dropped.push(v);
      visits += 1;
      t.line(14)
        .say(
          use
            ? `${name(v)} is allowed and t = ${String(take.get(v) ?? 0)} beats s = ` +
                `${String(skip.get(v) ?? 0)}, so it goes in — and that bars every child of it.`
            : mayUse
              ? `${name(v)} is allowed but t = ${String(take.get(v) ?? 0)} is no better than ` +
                `s = ${String(skip.get(v) ?? 0)}, so leaving it out costs nothing and keeps its ` +
                `children free.`
              : `${name(v)} is barred: its parent is in the set. Its children are free again.`,
        )
        .highlightNode([...chosen], 'found');
      t.line(16).highlightNode([...dropped], 'muted');
    }

    t.line(19)
      .say(
        `${plural(chosen.length, 'node')} in the set — ${chosen
          .map((id) => name(id))
          .join(', ')} — and no edge joins two of them. Trying every subset of ` +
          `${plural(n, 'node')} would have meant looking at ${String(2 ** n)} of them; the two ` +
          `passes looked at each node twice.`,
      )
      .highlightNode([...chosen], 'found');
    t.auxiliary('result', 'map', { picked: chosen.length, visits, subsets: 2 ** n });
    return t.finish();
  },
});
