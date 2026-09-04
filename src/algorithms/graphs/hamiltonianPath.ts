import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function hamiltonian(graph: Graph): Node[] | null {
  const path: Node[] = [], onPath = new Set<Node>();
  const extend = (u: Node): boolean => {
    path.push(u); onPath.add(u);
    if (path.length === graph.nodes.length) return true;   // every node used once
    for (const v of graph.neighbors(u)) {
      if (onPath.has(v)) continue;
      if (extend(v)) return true;
    }
    path.pop(); onPath.delete(u);                          // dead end: undo
    return false;
  };
  for (const s of graph.nodes) if (extend(s)) return path;
  return null;
}
`;

const OPTS = {
  kinds: ['complete', 'cycle', 'connected', 'grid', 'tree'] as const,
  size: { min: 4, max: 8, default: 6 },
};

export const hamiltonianPath = defineAlgorithm({
  id: 'hamiltonian-path',
  name: 'Hamiltonian path (backtracking)',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(V)', average: 'O(V!)', worst: 'O(V!)' }, space: 'O(V)' },
  tags: ['hamiltonian', 'backtracking', 'np-hard', 'exhaustive', 'small-n'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], size: OPTS.size }),
  generateInput: (seed) => generateGraphInput(seed, { kinds: [...OPTS.kinds], size: OPTS.size }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: false });
    const n = t.ids().length;
    const path: string[] = [];
    const onPath = new Set<string>();
    /** Steps are capped so a hard graph cannot produce an unusable trace. */
    const LIMIT = 4000;
    let steps = 0;
    let done = false;

    const show = () => {
      t.auxiliary(
        'path',
        'stack',
        path.map((id) => t.label(id)),
      );
    };
    const edgesOfPath = (): string[] => {
      const ids: string[] = [];
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1];
        const b = path[i];
        if (a === undefined || b === undefined) continue;
        const edgeId = t.edgeBetween(a, b);
        if (edgeId !== null) ids.push(edgeId);
      }
      return ids;
    };

    t.line(2)
      .say(
        `A Hamiltonian path visits all ${String(n)} nodes exactly once. There is no clever rule for ` +
          'finding one, so the search tries every order and undoes what fails.',
      )
      .note('start');

    const extend = (u: string): boolean => {
      if (steps++ > LIMIT) return false;
      path.push(u);
      onPath.add(u);
      t.line(4)
        .say(`Take ${t.label(u)}: the path is ${path.map((id) => t.label(id)).join(' → ')}.`)
        .highlightNode([...path], 'path');
      t.highlightEdge(edgesOfPath(), 'path');
      t.pointer('at', u);
      show();

      if (path.length === n) {
        t.line(5)
          .say(`All ${String(n)} nodes are on the path, so this is a Hamiltonian path.`)
          .highlightNode([...path], 'found');
        return true;
      }

      for (const { to: v } of t.neighbors(u)) {
        if (onPath.has(v)) {
          t.line(7)
            .say(`${t.label(v)} is already on the path: skip it.`)
            .note('used');
          continue;
        }
        t.line(8)
          .say(`Try ${t.label(v)} next.`)
          .note('try');
        if (extend(v)) return true;
        if (steps > LIMIT) return false;
        t.line(8)
          .say(`Nothing worked through ${t.label(v)}: back to ${t.label(u)}.`)
          .pointer('at', u);
      }

      path.pop();
      onPath.delete(u);
      t.line(10)
        .say(`${t.label(u)} leads nowhere from here: take it off the path.`)
        .highlightNode([...path], 'path');
      t.highlightEdge(edgesOfPath(), 'path');
      show();
      return false;
    };

    for (const s of t.ids()) {
      if (done) break;
      t.line(13)
        .say(`Start a fresh attempt from ${t.label(s)}.`)
        .note('root');
      if (extend(s)) done = true;
      if (steps > LIMIT) break;
    }

    t.pointer('at', null);
    if (done) {
      t.line(13)
        .say(`Found it: ${path.map((id) => t.label(id)).join(' → ')}.`)
        .highlightNode([...path], 'found');
      t.line(13).auxiliary('result', 'map', {
        found: true,
        path: path.map((id) => t.label(id)).join(' '),
      });
    } else {
      const stopped = steps > LIMIT;
      t.line(14)
        .say(
          stopped
            ? `The search was still going after ${String(LIMIT)} steps, which is what O(V!) looks like. ` +
                'Try a smaller or denser graph.'
            : 'Every order from every start was tried and every one failed: this graph has no ' +
                'Hamiltonian path.',
        )
        .highlightNode([], 'path');
      t.highlightEdge([], 'path');
      t.line(14).auxiliary('result', 'map', { found: false, stopped, steps });
    }
    return t.finish();
  },
});
