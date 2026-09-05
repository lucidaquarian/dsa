import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import {
  adjacencyOf,
  COLOUR_STYLES,
  generateColourGraph,
  greedyColourSchema,
  maxDegree,
} from './colourInput';
import type { GraphInput } from './input';

const source = `function greedy(graph: Graph): Map<Node, number> {
  const colour = new Map<Node, number>();
  for (const u of graph.nodes) {
    const taken = new Set<number>();
    for (const v of graph.neighbors(u))
      if (colour.has(v)) taken.add(colour.get(v)!);
    let c = 0;
    while (taken.has(c)) c++;
    colour.set(u, c);
  }
  return colour;
}
`;

export const greedyColouring = defineAlgorithm({
  id: 'greedy-colouring',
  name: 'Greedy graph colouring',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)' }, space: 'O(V)' },
  tags: ['colouring', 'greedy', 'undirected'],
  source: { ts: source },
  inputSchema: greedyColourSchema,
  generateInput: (seed) => generateColourGraph(seed),
  run(input: GraphInput) {
    const spec = { ...input.graph, directed: false };
    const t = GraphTracer.fromSpec(spec);
    const adjacency = adjacencyOf(spec);
    const colour = new Map<string, number>();

    // Highlights replace the whole group for a style, so every colour is re-sent on every step.
    const paint = (current: string | null) => {
      COLOUR_STYLES.forEach((style, c) => {
        t.highlightNode(
          [...colour].filter(([, taken]) => taken === c).map(([id]) => id),
          style,
        );
      });
      t.highlightNode(current === null ? [] : [current], 'compare');
    };
    const report = () => {
      const used = new Set(colour.values()).size;
      t.auxiliary('colouring', 'map', {
        'colours used': used,
        'largest degree': maxDegree(spec),
        'greedy never needs more than': maxDegree(spec) + 1,
      });
    };
    report();

    t.line(2)
      .say('No node has a colour yet. The nodes are taken in the order the graph lists them.')
      .note('start');

    for (const id of t.ids()) {
      t.line(3)
        .say(`At ${t.label(id)}.`)
        .pointer('u', id);
      paint(id);

      const taken = new Set<number>();
      for (const other of adjacency.get(id) ?? []) {
        const has = colour.get(other);
        if (has === undefined) continue;
        taken.add(has);
      }
      const neighbours = (adjacency.get(id) ?? []).filter((one) => colour.has(one));
      t.line(6)
        .say(
          neighbours.length === 0
            ? `No neighbour of ${t.label(id)} is coloured yet, so nothing is ruled out.`
            : `Coloured neighbours of ${t.label(id)}: ${neighbours
                .map((one) => `${t.label(one)} (${String(colour.get(one))})`)
                .join(', ')}. Those colours are out.`,
        )
        .highlightEdge(
          neighbours.flatMap((one) => {
            const edge = t.edgeBetween(id, one);
            return edge === null ? [] : [edge];
          }),
          'compare',
        );

      let c = 0;
      while (taken.has(c)) c++;
      colour.set(id, c);
      t.setNodeMeta(id, 'c', c);
      t.line(8)
        .say(
          taken.size === 0
            ? `Nothing is taken, so ${t.label(id)} gets colour 0 — the smallest there is.`
            : `The smallest colour no neighbour has is ${String(c)}, so ${t.label(id)} takes it.`,
        )
        .visit(id);
      paint(id);
      report();
    }

    t.pointer('u', null);
    t.highlightEdge([], 'compare');
    paint(null);
    const used = new Set(colour.values()).size;
    const bound = maxDegree(spec) + 1;
    t.line(11)
      .say(
        `${plural(used, 'colour')} used, and never more than ${String(bound)} were possible: a ` +
          `node with ${plural(maxDegree(spec), 'neighbour')} can be blocked from at most that ` +
          `many colours, so one more is always free. This is a proper colouring, but not ` +
          `necessarily the smallest one — a different order can do better or worse.`,
      )
      .note('done');
    report();
    return t.finish();
  },
});
