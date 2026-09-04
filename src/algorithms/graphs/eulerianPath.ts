import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function hierholzer(graph: Graph): Node[] | null {
  const odd = graph.nodes.filter((u) => degree(u) % 2 === 1);
  if (odd.length !== 0 && odd.length !== 2) return null;   // no Euler path
  const used = new Set<Edge>();
  const start = odd[0] ?? graph.nodes.find((u) => degree(u) > 0);
  const stack = [start], trail: Node[] = [];
  while (stack.length > 0) {
    const u = stack[stack.length - 1];
    const e = graph.edgesFrom(u).find(([e]) => !used.has(e));
    if (e === undefined) {
      trail.push(stack.pop());                             // stuck: fall back
    } else {
      used.add(e[0]);
      stack.push(e[1]);                                    // walk on
    }
  }
  return used.size === graph.edges.length ? trail.reverse() : null;
}
`;

const OPTS = {
  kinds: ['eulerian', 'cycle', 'grid', 'connected'] as const,
  size: { min: 4, max: 10, default: 7 },
};

export const eulerianPath = defineAlgorithm({
  id: 'eulerian-path',
  name: 'Euler path and circuit (Hierholzer)',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)' }, space: 'O(E)' },
  tags: ['euler', 'undirected', 'degree', 'trail', 'hierholzer'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], size: OPTS.size }),
  generateInput: (seed) => generateGraphInput(seed, { kinds: [...OPTS.kinds], size: OPTS.size }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: false });
    // A self-loop leaves and re-enters the same node, so it counts twice towards its
    // degree; `neighbors` lists it once, which would make the parity test wrong.
    const degree = new Map<string, number>(
      t.ids().map((id) => [id, t.neighbors(id).reduce((n, e) => n + (e.to === id ? 2 : 1), 0)]),
    );

    t.line(2)
      .say(
        'An Euler trail uses every edge exactly once. Whether one exists is a matter of degrees.',
      )
      .note('start');
    for (const id of t.ids()) t.setNodeMeta(id, 'deg', degree.get(id) ?? 0);
    const odd = t.ids().filter((id) => (degree.get(id) ?? 0) % 2 === 1);
    const list = (ids: string[]): string => {
      const names = ids.map((id) => t.label(id));
      const last = names.pop() ?? '';
      return names.length === 0 ? last : `${names.join(', ')} and ${last}`;
    };
    t.line(2)
      .say(
        odd.length === 0
          ? 'No node has odd degree, so nothing rules out a closed circuit. Whether one really ' +
              'exists depends on the edges all being in one piece, which only the walk can show.'
          : `${list(odd)} ${odd.length === 1 ? 'has' : 'have'} odd degree.`,
      )
      .highlightNode(odd, 'active');

    if (odd.length !== 0 && odd.length !== 2) {
      t.line(3)
        .say(
          `A trail can only start and end at an odd-degree node, so ${String(odd.length)} of them ` +
            'is too many: there is no Euler path.',
        )
        .highlightNode(odd, 'error');
      t.auxiliary('result', 'map', { euler: false, odd: odd.length });
      return t.finish();
    }

    const used = new Set<string>();
    /**
     * Adjacency read once, with a cursor per node. Rescanning a node's edges on every
     * visit would make the walk quadratic; the cursor never goes backwards because an
     * edge, once used, stays used, so the whole walk really is O(V + E) as claimed.
     */
    const adjacent = new Map(t.ids().map((id) => [id, t.neighbors(id)]));
    const cursor = new Map<string, number>(t.ids().map((id) => [id, 0]));
    const nextUnused = (u: string) => {
      const near = adjacent.get(u) ?? [];
      let at = cursor.get(u) ?? 0;
      while (at < near.length && used.has(near[at]?.edgeId ?? '')) at++;
      cursor.set(u, at);
      return near[at];
    };
    const start = odd[0] ?? t.ids().find((id) => (degree.get(id) ?? 0) > 0) ?? t.ids()[0];
    if (start === undefined) {
      t.line(5).say('The graph has no edges, so the trail is empty.').note('empty');
      return t.finish();
    }
    const stack = [start];
    const trail: string[] = [];
    const show = () => {
      t.auxiliary(
        'stack',
        'stack',
        stack.map((id) => t.label(id)),
      );
      t.auxiliary(
        'trail',
        'array',
        [...trail].reverse().map((id) => t.label(id)),
      );
    };
    t.line(6)
      .say(
        odd.length === 2
          ? `Start at ${t.label(start)}, one of the odd-degree nodes: a trail has to begin at one.`
          : `Every degree is even, so any node will do. Start at ${t.label(start)}.`,
      )
      .pointer('at', start);
    t.highlightNode([], 'active'); // the degree colouring has done its job; let visits show
    show();

    while (stack.length > 0) {
      const u = stack[stack.length - 1];
      if (u === undefined) break;
      const next = nextUnused(u);
      t.line(8).pointer('at', u);
      if (next === undefined) {
        stack.pop();
        trail.push(u);
        t.line(11)
          .say(`No unused edge leaves ${t.label(u)}: it goes onto the trail and we fall back.`)
          .visit(u);
        show();
      } else {
        used.add(next.edgeId);
        stack.push(next.to);
        t.line(14)
          .say(`Walk ${t.label(u)} – ${t.label(next.to)} and cross that edge off.`)
          .highlightEdge([...used], 'path');
        t.pointer('at', next.to);
        show();
      }
    }

    const all = t.edgeIds().length;
    const complete = used.size === all;
    t.pointer('at', null);
    const names = [...trail].reverse().map((id) => t.label(id));
    t.line(17)
      .say(
        complete
          ? `Every one of the ${String(all)} edges is used exactly once: ${names.join(' → ')}.` +
              (odd.length === 0 ? ' It is a circuit: it ends where it began.' : '')
          : `Only ${String(used.size)} of ${String(all)} edges were reachable, so the graph is not ` +
              'connected enough for a single trail.',
      )
      .highlightNode(complete ? t.ids() : [], 'sorted');
    t.line(17).auxiliary('result', 'map', {
      euler: complete,
      // there is no circuit or path to name when the edges were not all reachable
      kind: complete ? (odd.length === 0 ? 'circuit' : 'path') : 'none',
      edges: `${String(used.size)}/${String(all)}`,
    });
    return t.finish();
  },
});
