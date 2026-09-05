import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import {
  edgeKindSchema,
  generateEdgeKindInput,
  graphForKind,
  type EdgeKindInput,
} from './kindsInput';

const source = `function adjacency(nodes: string[], edges: Edge[], directed: boolean) {
  const list = new Map(nodes.map((n) => [n, [] as string[]]));
  const degree = new Map(nodes.map((n) => [n, 0]));
  for (const { from, to } of edges) {
    list.get(from)!.push(to);
    degree.set(from, degree.get(from)! + (from === to ? 2 : 1));
    if (from === to) continue;
    if (!directed) list.get(to)!.push(from);
    degree.set(to, degree.get(to)! + 1);
  }
  return { list, degree };
}
`;

export const edgeKinds = defineAlgorithm({
  id: 'edge-kinds',
  name: 'Kinds of edge',
  category: 'graph',
  structure: 'graph',
  complexity: {
    time: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)' },
    space: 'O(V + E)',
  },
  tags: ['representation', 'adjacency-list', 'degree', 'definitions'],
  source: { ts: source },
  inputSchema: edgeKindSchema,
  generateInput: (seed) => generateEdgeKindInput(seed),
  run(input: EdgeKindInput) {
    const spec = graphForKind(input.kind);
    const t = GraphTracer.fromSpec(spec);
    const directed = spec.directed;
    const list = new Map(spec.nodes.map((n) => [n.id, [] as string[]]));
    const degree = new Map(spec.nodes.map((n) => [n.id, 0]));
    const outDeg = new Map(spec.nodes.map((n) => [n.id, 0]));
    const inDeg = new Map(spec.nodes.map((n) => [n.id, 0]));

    const show = () => {
      const adjacency: Record<string, string> = {};
      for (const node of spec.nodes) {
        const entries = list.get(node.id) ?? [];
        adjacency[t.label(node.id)] = entries.length === 0 ? '—' : entries.join(' ');
      }
      t.auxiliary('adjacency', 'map', adjacency);
      const counts: Record<string, string | number> = {};
      for (const node of spec.nodes)
        counts[t.label(node.id)] = directed
          ? `${String(outDeg.get(node.id) ?? 0)}/${String(inDeg.get(node.id) ?? 0)}`
          : (degree.get(node.id) ?? 0);
      t.auxiliary(directed ? 'out/in' : 'degree', 'map', counts);
    };
    show();

    t.line(2)
      .say(
        directed
          ? 'Every node starts with an empty list and no arrows in or out.'
          : 'Every node starts with an empty list and a degree of zero.',
      )
      .note('empty');

    const edgeIds = t.edgeIds();
    spec.edges.forEach((edge, i) => {
      const id = edgeIds[i] ?? '';
      const from = t.label(edge.from);
      const to = t.label(edge.to);
      const loop = edge.from === edge.to;
      const weight = spec.weighted ? ` weight ${String(edge.weight ?? 1)}` : '';
      const already = (list.get(edge.from) ?? []).includes(to);

      t.line(4)
        .say(`Take the edge ${from}${directed ? '→' : '–'}${to}${weight}.`)
        .highlightEdge([id], 'compare');

      list.get(edge.from)?.push(spec.weighted ? `${to}(${String(edge.weight ?? 1)})` : to);
      degree.set(edge.from, (degree.get(edge.from) ?? 0) + (loop ? 2 : 1));
      outDeg.set(edge.from, (outDeg.get(edge.from) ?? 0) + 1);
      inDeg.set(edge.to, (inDeg.get(edge.to) ?? 0) + 1);
      t.line(5)
        .say(
          loop
            ? `${to} goes into ${from}'s own list — a loop is a neighbour of itself.`
            : already
              ? `${to} goes into ${from}'s list again. A multigraph keeps both edges, so the ` +
                `entry appears twice rather than being folded into one.`
              : `${to} goes into ${from}'s list.`,
        )
        .highlightNode([edge.from], 'active');
      show();

      if (loop) {
        t.line(6)
          .say(
            `The loop touches ${from} at both ends, so it adds two to ${from}'s degree while ` +
              `adding one entry to the list. That is the case that breaks a degree counted by ` +
              `list length.`,
          )
          .highlightNode([edge.from], 'found');
        show();
        t.line(7)
          .say('A loop has no other end to record, so the second half of the step is skipped.')
          .note('loop');
        return;
      }

      if (!directed) {
        list.get(edge.to)?.push(spec.weighted ? `${from}(${String(edge.weight ?? 1)})` : from);
        degree.set(edge.to, (degree.get(edge.to) ?? 0) + 1);
        t.line(8)
          .say(`Undirected, so ${from} goes into ${to}'s list as well: one edge, two entries.`)
          .highlightNode([edge.from, edge.to], 'active');
      } else {
        t.line(9)
          .say(
            `Directed, so ${to}'s list says nothing about ${from}. Only ${to}'s in-count moves, ` +
              `and following the edge backwards is not something the list can do.`,
          )
          .highlightNode([edge.to], 'active');
      }
      show();
    });

    t.highlightNode([], 'active');
    t.highlightNode([], 'found');
    t.highlightEdge([], 'compare');
    // The counts end up written on the nodes as well as in the panel: the drawing is what a
    // reader looks at, and the run should leave a mark on it rather than tidying itself away.
    for (const node of spec.nodes)
      t.setNodeMeta(
        node.id,
        directed ? 'out/in' : 'deg',
        directed
          ? `${String(outDeg.get(node.id) ?? 0)}/${String(inDeg.get(node.id) ?? 0)}`
          : (degree.get(node.id) ?? 0),
      );
    const edges = spec.edges.length;
    const loops = spec.edges.filter((edge) => edge.from === edge.to).length;
    const pairs = spec.edges.map((edge) => [edge.from, edge.to].sort().join('-'));
    const repeats = pairs.length - new Set(pairs).size;
    const totalDegree = [...degree.values()].reduce((a, b) => a + b, 0);
    const totalOut = [...outDeg.values()].reduce((a, b) => a + b, 0);
    t.line(11)
      .say(
        directed
          ? `${plural(edges, 'edge')} in, and every one added exactly one to some node's ` +
              `out-count and one to some node's in-count: ${totalOut} of each. A directed graph ` +
              `has two degrees per node, and only their totals have to agree.`
          : `${plural(edges, 'edge')} in, and the degrees add up to ${totalDegree} — twice the ` +
              `edge count, because each edge was recorded at both of its ends.` +
              (loops > 0
                ? ' That still holds here only because the loop counted two rather than one.'
                : repeats > 0
                  ? ' The repeated pair counted twice, as two edges rather than one.'
                  : ''),
      )
      .note('done');
    return t.finish();
  },
});
