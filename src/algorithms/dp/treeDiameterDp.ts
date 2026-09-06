import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { adjacency, postOrder, rootAt, withTreeLayout } from '@/algorithms/graphs/treeShape';
import type { GraphInput } from '@/algorithms/graphs/input';
import { DIAMETER_SIZE, generateDiameterTree, treeSchema } from './treeDpInput';

const source = `function diameter(tree: Tree, root: Node): number {
  const down = new Map<Node, number>();             // longest path from a node into its subtree
  let best = 0;
  for (const v of postOrder(tree, root)) {          // children settled before parents
    let first = 0, second = 0;                      // the two deepest branches below v
    for (const c of tree.children(v)) {
      const branch = down.get(c) + 1;
      if (branch > first) { second = first; first = branch; }
      else if (branch > second) second = branch;
    }
    down.set(v, first);
    best = Math.max(best, first + second);          // the longest path whose highest point is v
  }
  return best;
}
`;

export const treeDiameterDp = defineAlgorithm({
  id: 'tree-diameter-dp',
  name: 'Tree diameter by DP',
  category: 'dp',
  structure: 'graph',
  complexity: { time: { best: 'O(V)', average: 'O(V)', worst: 'O(V)' }, space: 'O(V)' },
  tags: ['tree', 'dynamic-programming', 'diameter', 'post-order', 'two-best-children'],
  source: { ts: source },
  inputSchema: treeSchema(DIAMETER_SIZE),
  generateInput: (seed) => generateDiameterTree(seed),
  run(input: GraphInput) {
    const spec = withTreeLayout({ ...input.graph, directed: false });
    const t = GraphTracer.fromSpec(spec);
    const name = (id: string) => t.label(id);
    const ids = t.ids();
    const root = ids[0];

    if (root === undefined) {
      t.line(3).say('The tree has no nodes, so it has no longest path.').note('none');
      t.auxiliary('cost', 'map', { 'one pass': 0, 'every pair': 0 });
      return t.finish();
    }

    const n = ids.length;
    const rooted = rootAt(spec, root);
    const adj = adjacency(spec);

    // The baseline, run rather than asserted: search out from every node and keep the furthest
    // anything ever got. Every sweep touches every node, so the total is n·n visits.
    let everyPair = 0;
    for (const start of ids) {
      const dist = new Map<string, number>([[start, 0]]);
      const queue = [start];
      for (const u of queue) {
        everyPair += 1;
        for (const v of adj.get(u) ?? []) {
          if (dist.has(v)) continue;
          dist.set(v, (dist.get(u) ?? 0) + 1);
          queue.push(v);
        }
      }
    }
    let onePass = 0;
    const showCost = () => {
      t.auxiliary('cost', 'map', { 'one pass': onePass, 'every pair': everyPair });
    };

    t.line(3)
      .say(
        `The diameter is the longest path in the tree. Measuring it by searching out from every ` +
          `node costs ${plural(everyPair, 'visit')} on ${plural(n, 'node')}. One post-order pass ` +
          `does it instead, because every path has a highest point: root the tree at ` +
          `${name(root)} and each path is then two branches meeting at one node.`,
      )
      .highlightNode(ids, 'compare');
    showCost();

    const down = new Map<string, number>();
    /** For the winning node, the two children whose branches make the longest path. */
    const branchOf = new Map<string, string[]>();
    let best = 0;
    let peak = root;
    const settled: string[] = [];

    for (const v of postOrder(rooted)) {
      const kids = rooted.children.get(v) ?? [];
      let first = 0;
      let second = 0;
      let firstChild: string | null = null;
      let secondChild: string | null = null;
      for (const c of kids) {
        const branch = (down.get(c) ?? 0) + 1;
        if (branch > first) {
          second = first;
          secondChild = firstChild;
          first = branch;
          firstChild = c;
        } else if (branch > second) {
          second = branch;
          secondChild = c;
        }
      }
      down.set(v, first);
      branchOf.set(
        v,
        [firstChild, secondChild].filter((c): c is string => c !== null),
      );
      onePass += 1;

      if (kids.length === 0) {
        t.line(5)
          .say(
            `${name(v)} is a leaf, so the longest path down from it has no edges at all. ` +
              `d is that depth.`,
          )
          .highlightNode([v], 'active');
      } else {
        t.line(6)
          .say(
            `${name(v)} joins ${plural(kids.length, 'branch', 'branches')}, of lengths ` +
              `${kids.map((c) => String((down.get(c) ?? 0) + 1)).join(', ')}.`,
          )
          .highlightNode(kids, 'compare');
        t.line(8)
          .say(
            second > 0
              ? `The two deepest are ${String(first)} through ` +
                  `${name(firstChild ?? v)} and ${String(second)} through ` +
                  `${name(secondChild ?? v)}. Glue them together and ${name(v)} is the top of a ` +
                  `path ${plural(first + second, 'edge')} long. Only the deeper branch, ` +
                  `${String(first)}, is passed to the parent — the other end is already used up.`
              : `Just the one branch, ${String(first)} long, so the longest path topped by ` +
                  `${name(v)} is that branch itself.`,
          )
          .highlightNode([v], 'active');
      }
      t.line(11).setNodeMeta(v, 'd', first);
      if (first + second > best) {
        best = first + second;
        peak = v;
        t.line(12)
          .say(
            `${plural(best, 'edge')} through ${name(v)} — the longest path seen so far, so ` +
              `${name(v)} becomes the candidate summit.`,
          )
          .highlightNode([v], 'found');
      }
      settled.push(v);
      t.highlightNode([...settled], 'visited');
      showCost();
    }

    /** Down the deepest child each time, which is the branch `down` measured. */
    const descend = (from: string): string[] => {
      const chain = [from];
      let at = from;
      for (;;) {
        const kids = rooted.children.get(at) ?? [];
        let next: string | null = null;
        for (const c of kids)
          if (next === null || (down.get(c) ?? 0) > (down.get(next) ?? 0)) next = c;
        if (next === null) break;
        chain.push(next);
        at = next;
      }
      return chain;
    };

    const branches = branchOf.get(peak) ?? [];
    const left = branches[0] === undefined ? [] : descend(branches[0]);
    const right = branches[1] === undefined ? [] : descend(branches[1]);
    const path = [...[...left].reverse(), peak, ...right];

    t.highlightNode([], 'compare');
    t.highlightNode([], 'visited');
    t.highlightNode([], 'active');
    t.line(12)
      .say(
        `${name(peak)} tops the longest path. Follow its deepest branch down one side and its ` +
          `second deepest down the other and the two ends are ${plural(best, 'edge')} apart: ` +
          `${path.map((id) => name(id)).join(' – ')}.`,
      )
      .highlightNode(path, 'path');
    const edges: string[] = [];
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1];
      const b = path[i];
      if (a === undefined || b === undefined) continue;
      const edge = t.edgeBetween(a, b);
      if (edge !== null) edges.push(edge);
    }
    t.highlightEdge(edges, 'path');
    t.line(14)
      .say(
        `The diameter is ${plural(best, 'edge')}. Each node was visited once and asked one ` +
          `question — which two of my branches are deepest — for ${plural(onePass, 'visit')} ` +
          `against ${plural(everyPair, 'visit')} for searching out from every node. Unlike the ` +
          `two-sweep trick, this recurrence keeps a number at every node, so it survives edge ` +
          `weights and composes with anything else the subtree has to report.`,
      )
      .highlightNode([peak], 'found');
    t.auxiliary('result', 'map', { diameter: best, top: name(peak) });
    showCost();
    return t.finish();
  },
});
