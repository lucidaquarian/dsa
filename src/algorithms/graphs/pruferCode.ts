import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';
import { adjacency, withTreeLayout } from './treeShape';

const source = `function encode(tree: Tree): Node[] {
  const degree = new Map(tree.nodes.map((v) => [v, tree.degree(v)]));
  const code = [];
  for (let step = 0; step < tree.nodes.length - 2; step++) {
    const leaf = smallest(tree.nodes.filter((v) => degree.get(v) === 1));
    const up = tree.neighbours(leaf).find((v) => degree.get(v) > 0);
    code.push(up);                                   // the neighbour is recorded, not the leaf
    degree.set(leaf, 0);
    degree.set(up, degree.get(up) - 1);
  }
  return code;
}

function decode(code: Node[], nodes: Node[]): Edge[] {
  const need = new Map(nodes.map((v) => [v, 1]));
  for (const v of code) need.set(v, need.get(v) + 1);  // degree is the count in the code plus one
  const edges = [];
  for (const up of code) {
    const leaf = smallest(nodes.filter((v) => need.get(v) === 1));
    edges.push([leaf, up]);
    need.set(leaf, 0);
    need.set(up, need.get(up) - 1);
  }
  return edges.concat([nodes.filter((v) => need.get(v) === 1)]);
}
`;

const OPTS = {
  kinds: ['tree'] as const,
  size: { min: 4, max: 13, default: 9 },
};

export const pruferCode = defineAlgorithm({
  id: 'prufer-code',
  name: 'Prüfer code',
  category: 'graph',
  structure: 'graph',
  complexity: {
    // Each of the V − 2 steps hunts the smallest leaf by scanning the whole node list, in the
    // encoder and again in the decoder; a heap would make it O(V log V), a pointer walk O(V).
    time: { best: 'O(V²)', average: 'O(V²)', worst: 'O(V²)' },
    space: 'O(V)',
  },
  tags: ['tree', 'bijection', 'encoding', 'cayley', 'labelled-trees'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], size: OPTS.size }),
  generateInput: (seed) => generateGraphInput(seed, { kinds: [...OPTS.kinds], size: OPTS.size }),
  run(input: GraphInput) {
    const spec = withTreeLayout({ ...input.graph, directed: false });
    const t = GraphTracer.fromSpec(spec);
    const name = (id: string) => t.label(id);
    // Labels run A, B, C... in node order, so "the smallest label" is the earliest id here.
    const ids = t.ids();
    const n = ids.length;

    if (n < 2) {
      t.line(1).say('A tree of fewer than two nodes has no code to write down.').note('empty');
      t.auxiliary('code', 'array', []);
      return t.finish();
    }

    const adj = adjacency(spec);
    const degree = new Map(ids.map((id) => [id, (adj.get(id) ?? []).length]));
    const alive = new Set(ids);
    const code: string[] = [];
    const showCode = () => {
      t.auxiliary(
        'code',
        'array',
        code.map((id) => name(id)),
      );
    };

    t.line(1)
      .say(
        `Every labelled tree on ${plural(n, 'node')} can be written as a sequence of ` +
          `${plural(n - 2, 'label')}, and every such sequence is a tree. Strip the tree one ` +
          'leaf at a time, always the smallest, and write down what it was attached to.',
      )
      .highlightNode(ids, 'compare');
    showCode();

    // ---- encoding -----------------------------------------------------------
    // The two halves are the phases: strip the tree to a code, then build the tree back from it.
    t.line(4).phase('encode');
    for (let step = 0; step < n - 2; step++) {
      const leaf = ids.find((id) => alive.has(id) && degree.get(id) === 1);
      if (leaf === undefined) break;
      const up = (adj.get(leaf) ?? []).find((v) => alive.has(v));
      if (up === undefined) break;
      code.push(up);
      alive.delete(leaf);
      degree.set(leaf, 0);
      degree.set(up, (degree.get(up) ?? 1) - 1);
      const edge = t.edgeBetween(leaf, up);
      t.line(5)
        .say(
          `The smallest leaf left is ${name(leaf)}, hanging off ${name(up)}. ${name(up)} is what ` +
            `goes into the code — ${name(leaf)} is recoverable from the position alone.`,
        )
        .highlightNode([up], 'compare');
      if (edge !== null) t.removeEdge(edge);
      showCode();
    }

    const survivors = ids.filter((id) => alive.has(id));
    const lastEdge =
      survivors.length === 2 ? t.edgeBetween(survivors[0] ?? '', survivors[1] ?? '') : null;
    t.line(11)
      .say(
        `Two nodes left, and the code holds ${plural(code.length, 'label')} — ` +
          `${n} − 2 of them. Nothing else was needed: the leaves came off in label order, so ` +
          'the code alone says how to put them back.',
      )
      .highlightNode(survivors, 'active');

    // ---- decoding -----------------------------------------------------------
    if (lastEdge !== null) t.removeEdge(lastEdge);
    const counts = new Map(ids.map((id) => [id, 0]));
    for (const v of code) counts.set(v, (counts.get(v) ?? 0) + 1);
    const need = new Map(ids.map((id) => [id, (counts.get(id) ?? 0) + 1]));
    let busiest = ids[0] ?? '';
    for (const id of ids) if ((need.get(id) ?? 0) > (need.get(busiest) ?? 0)) busiest = id;
    const busiestNeed = need.get(busiest) ?? 1;
    t.line(16)
      .say(
        `Now forget the tree and keep only the code. A node listed k times had k leaves cut ` +
          `off it, and its own last edge is never recorded, so its degree is k + 1. ` +
          `${name(busiest)} is listed ${plural(busiestNeed - 1, 'time')} and so wants ` +
          `${plural(busiestNeed, 'edge')}; a node absent from the code wants exactly one, which ` +
          'is what makes it a leaf.',
      )
      .phase('decode');
    t.highlightNode([], 'compare');

    const used = new Set<string>();
    const rebuilt: string[] = [];
    let made = 0;
    for (const up of code) {
      const leaf = ids.find((id) => !used.has(id) && need.get(id) === 1);
      if (leaf === undefined) break;
      used.add(leaf);
      need.set(leaf, 0);
      need.set(up, (need.get(up) ?? 1) - 1);
      const id = `d${made}`;
      made += 1;
      t.line(20)
        .say(
          `${name(up)} is next in the code. The smallest node still needing exactly one edge is ` +
            `${name(leaf)}, so that pair is an edge — and ${name(up)} now needs one fewer.`,
        )
        .addEdge(id, leaf, up);
      rebuilt.push(id);
      t.highlightEdge([...rebuilt], 'path');
    }

    const left = ids.filter((id) => !used.has(id) && (need.get(id) ?? 0) === 1);
    const endA = left[0];
    const endB = left[1];
    if (endA !== undefined && endB !== undefined) {
      const id = `d${made}`;
      t.line(24)
        .say(
          `The code is spent and ${name(endA)} and ${name(endB)} are the only two still needing ` +
            'an edge, so they are joined. That is the whole tree back.',
        )
        .addEdge(id, endA, endB);
      rebuilt.push(id);
    }

    t.line(24)
      .say(
        `Same tree, edge for edge. The map runs both ways, so the labelled trees on ${plural(
          n,
          'node',
        )} are in step with the sequences of length ${n - 2} over ${plural(n, 'label')} — and ` +
          `there are ${n}^${n - 2} of those, which is Cayley's formula.`,
      )
      .highlightEdge([...rebuilt], 'path');
    t.highlightNode([], 'active');
    t.highlightNode(ids, 'found');
    return t.finish();
  },
});
