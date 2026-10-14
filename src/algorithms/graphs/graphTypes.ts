import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function classify(g: Graph) {
  const n = g.nodes.length, e = g.edges.length;
  const reached = walkFrom(g, g.nodes[0]);
  const connected = reached.size === n;
  const acyclic = !hasCycle(g);
  const colours = twoColour(g);
  const full = g.directed ? n * (n - 1) : (n * (n - 1)) / 2;
  const tree = connected && acyclic && e === n - 1;
  const complete = e === full;
  const dense = e > full / 2;
  return { connected, acyclic, tree, complete, bipartite: colours !== null, dense };
}
`;

const SHAPE_KINDS = [
  'connected',
  'tree',
  'dag',
  'bipartite',
  'complete',
  'cycle',
  'disconnected',
  'grid',
] as const;

export const graphTypes = defineAlgorithm({
  id: 'graph-types',
  name: 'What shape is this graph?',
  category: 'graph',
  structure: 'graph',
  complexity: {
    time: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)' },
    space: 'O(V)',
  },
  tags: ['classification', 'connectivity', 'bipartite', 'definitions'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...SHAPE_KINDS], size: { min: 4, max: 12, default: 8 } }),
  generateInput: (seed) =>
    generateGraphInput(seed, { kinds: [...SHAPE_KINDS], size: { min: 4, max: 12, default: 8 } }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec(input.graph);
    const ids = t.ids();
    const n = ids.length;
    const e = input.graph.edges.length;
    const directed = t.directed;

    /** Both ends of every edge, so connectivity and colouring ignore direction. */
    const both = new Map<string, { to: string; edgeId: string }[]>();
    for (const id of ids) both.set(id, []);
    for (const edge of t.edgeIds()) {
      const from = input.graph.edges[Number(edge.slice(1))];
      if (!from) continue;
      both.get(from.from)?.push({ to: from.to, edgeId: edge });
      if (from.from !== from.to) both.get(from.to)?.push({ to: from.from, edgeId: edge });
    }

    const verdict: Record<string, string> = {};
    const say = () => {
      t.auxiliary('verdict', 'map', { ...verdict });
    };
    const full = directed ? n * (n - 1) : (n * (n - 1)) / 2;
    t.auxiliary('counts', 'map', {
      nodes: n,
      edges: e,
      'edges if complete': full,
    });
    say();

    if (n === 0) {
      // Every verdict below is defined on the empty graph — nothing reached of nothing is one
      // piece, there is no cycle, two colours suffice vacuously — but the opening sentence asks
      // the tracer for the label of `ids[0] ?? ''`, which throws `Unknown node id: `. A graph
      // with no nodes is no longer a legal input here; this answers it rather than relying on
      // the schema to keep it away.
      t.line(2).say('The graph has no nodes, so there is no shape to describe.').note('empty');
      return t.finish();
    }

    // ---- connected? -------------------------------------------------------
    const start = ids[0] ?? '';
    const seen = new Set<string>([start]);
    const queue = [start];
    t.line(3)
      .say(
        `Start anywhere — ${t.label(start)} — and walk as far as the edges go. Direction is ` +
          `ignored here: an arrow you cannot follow backwards still joins its two nodes.`,
      )
      .visit(start);
    while (queue.length > 0) {
      const at = queue.shift();
      if (at === undefined) break;
      for (const next of both.get(at) ?? []) {
        if (seen.has(next.to)) continue;
        seen.add(next.to);
        queue.push(next.to);
        t.line(3)
          .say(`${t.label(next.to)} is reachable from ${t.label(at)}.`)
          .visit(next.to);
      }
    }
    const connected = seen.size === n;
    verdict.connected = connected ? 'yes' : `no — ${plural(n - seen.size, 'node')} unreachable`;
    t.line(4)
      .say(
        connected
          ? `Every node was reached, so the graph is in one piece.`
          : `${plural(seen.size, 'node')} of ${String(n)} reached, so the graph is disconnected: ` +
              `it is really more than one graph drawn together.`,
      )
      .highlightNode(connected ? [] : ids.filter((id) => !seen.has(id)), 'compare');
    say();

    // ---- acyclic? ---------------------------------------------------------
    // Directed and undirected need different tests, and the difference is the point: A→B with
    // B→A is a cycle when the arrows are real and a single edge walked twice when they are not.
    let cycleAt: string[] = [];
    const colour = new Map<string, number>();
    if (directed) {
      const walk = (id: string): boolean => {
        colour.set(id, 1);
        for (const next of t.neighbors(id)) {
          const c = colour.get(next.to) ?? 0;
          if (c === 1) {
            cycleAt = [id, next.to];
            return true;
          }
          if (c === 0 && walk(next.to)) return true;
        }
        colour.set(id, 2);
        return false;
      };
      for (const id of ids) if ((colour.get(id) ?? 0) === 0 && walk(id)) break;
    } else {
      const parentEdge = new Map<string, string>();
      const walk = (id: string): boolean => {
        colour.set(id, 1);
        for (const next of both.get(id) ?? []) {
          if (next.to === id) {
            cycleAt = [id];
            return true;
          }
          if (next.edgeId === parentEdge.get(id)) continue;
          if ((colour.get(next.to) ?? 0) === 1) {
            cycleAt = [id, next.to];
            return true;
          }
          if ((colour.get(next.to) ?? 0) === 0) {
            parentEdge.set(next.to, next.edgeId);
            if (walk(next.to)) return true;
          }
        }
        colour.set(id, 2);
        return false;
      };
      for (const id of ids) if ((colour.get(id) ?? 0) === 0 && walk(id)) break;
    }
    const acyclic = cycleAt.length === 0;
    verdict.acyclic = acyclic ? 'yes' : 'no';
    t.line(5)
      .say(
        acyclic
          ? directed
            ? 'No arrow leads back to a node still open on the walk, so this is a DAG.'
            : 'No edge leads back to a node already on the current path, so there is no cycle.'
          : `A ${directed ? 'walk of the arrows' : 'walk'} reached ${t.label(
              cycleAt[0] ?? start,
            )} and found ${t.label(
              cycleAt[1] ?? cycleAt[0] ?? start,
            )} still open on the walk, which closes a cycle.`,
      )
      .highlightNode(cycleAt, 'found');
    say();

    // ---- bipartite? -------------------------------------------------------
    const side = new Map<string, number>();
    let bipartite = true;
    let clash: string[] = [];
    for (const root of ids) {
      if (side.has(root)) continue;
      side.set(root, 0);
      const q = [root];
      while (q.length > 0) {
        const at = q.shift();
        if (at === undefined) break;
        for (const next of both.get(at) ?? []) {
          const mine = side.get(at) ?? 0;
          if (!side.has(next.to)) {
            side.set(next.to, 1 - mine);
            q.push(next.to);
          } else if (side.get(next.to) === mine) {
            bipartite = false;
            clash = [at, next.to];
          }
        }
      }
    }
    verdict.bipartite = bipartite ? 'yes' : 'no';
    t.line(6)
      .say(
        bipartite
          ? `Two colours were enough: every edge joins a node of one colour to a node of the ` +
              `other, so the graph splits into two sides with nothing inside either.`
          : `${t.label(clash[0] ?? start)} and ${t.label(
              clash[1] ?? start,
            )} are joined but came out the same colour, so two colours cannot be made to work — ` +
              `${directed ? 'ignoring direction, there' : 'there'} is an odd cycle somewhere.`,
      )
      .highlightNode(
        bipartite ? ids.filter((id) => side.get(id) === 0) : clash,
        bipartite ? 'active' : 'compare',
      );
    say();

    // ---- shape ------------------------------------------------------------
    const tree = connected && acyclic && e === n - 1;
    const complete = e === full && full > 0;
    const dense = e > full / 2;
    /**
     * Acyclic-but-not-a-tree has two different causes and only one of them is a forest. An
     * undirected graph that is in pieces is a tree per piece; a DAG can be in one piece and still
     * carry more arcs than a tree, because an arc only closes a cycle when the arrows agree.
     */
    const shape = (): string => {
      if (tree)
        return (
          `Connected, no cycle, and exactly one edge fewer than it has nodes: this is a tree. ` +
          `Any two of those three imply the third, which is why a tree is so often defined by ` +
          `whichever two are easiest to check.`
        );
      if (!acyclic) return `There is a cycle, so it is neither a tree nor a forest.`;
      if (!connected)
        return directed
          ? `No arrow closes a cycle, but the walk did not reach everything: several DAGs drawn ` +
              `together, not one tree.`
          : `No cycle but not one piece, so this is a forest: a tree per component.`;
      // Connected and acyclic with the wrong edge count is something only arrows can manage: an
      // undirected graph needs n - 1 edges to join up and any edge beyond that closes a cycle.
      return (
        `Every node was reached and no arrow closes a cycle, but a tree on ${plural(n, 'node')} ` +
        `has ${plural(n - 1, 'edge')} and this has ${String(e)}: the spare arcs do close loops, ` +
        `just not ones the arrows let you walk round. A DAG in one piece, then, not a tree.`
      );
    };
    verdict.tree = tree
      ? 'yes'
      : !acyclic
        ? 'no'
        : directed
          ? 'no — a DAG, not a tree'
          : 'no — a forest, not one tree';
    verdict.complete = complete ? 'yes' : 'no';
    verdict.density = full === 0 ? '—' : `${((e / full) * 100).toFixed(0)}% of ${String(full)}`;
    t.line(8).say(shape()).highlightNode([], 'found');
    say();
    t.line(10)
      .say(
        `${plural(e, 'edge')} out of the ${String(full)} a complete graph on ${plural(
          n,
          'node',
        )} would have — ${dense ? 'dense enough to' : 'sparse, so'} ${
          dense
            ? 'be worth a matrix; a list of neighbours would not save much.'
            : 'a list of neighbours is the cheaper representation.'
        }`,
      )
      .note('done');
    say();
    return t.finish();
  },
});
