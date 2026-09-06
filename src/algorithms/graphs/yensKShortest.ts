import { plural } from '@/engine/describe';
import type { GraphSpec } from '@/engine/reducers/graph';
import { defineAlgorithm, type InputSchema } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, startNode, targetNode, type GraphInput } from './input';
import { specEdges, type SpecEdge } from './mstExtra';

const source = `function yen(g: Graph, s: Node, t: Node, K: number): Path[] {
  const A = [dijkstra(g, s, t)];
  const B: Path[] = [];
  for (let k = 1; k < K; k++) {
    const prev = A[k - 1];
    for (let i = 0; i < prev.nodes.length - 1; i++) {
      const spur = prev.nodes[i];
      const root = prev.upTo(i);
      const banned = A.filter((p) => p.sharesRoot(root)).map((p) => p.edges[i]);
      const tail = dijkstra(g, spur, t, banned, root.nodesBefore(spur));
      if (tail) B.push(root.concat(tail));
    }
    if (B.length === 0) break;
    A.push(popCheapest(B));
  }
  return A;
}
`;

export interface KShortestInput extends GraphInput {
  k: number;
}

export interface Path {
  nodes: string[];
  edges: string[];
  cost: number;
}

const OPTS = { kinds: ['connected'] as const, presets: ['classic-7'], weighted: true };

const schema: InputSchema = {
  fields: [
    ...graphSchema({
      kinds: [...OPTS.kinds],
      presets: OPTS.presets,
      weighted: true,
      size: { min: 5, max: 10, default: 7 },
    }).fields,
    { kind: 'int', key: 'k', label: 'How many paths (k)', range: [2, 5], default: 3 },
  ],
};

/** Outgoing edges per node, honouring direction. */
function adjacency(spec: GraphSpec): Map<string, SpecEdge[]> {
  const adj = new Map<string, SpecEdge[]>();
  for (const e of specEdges(spec)) {
    adj.set(e.from, [...(adj.get(e.from) ?? []), e]);
    if (!spec.directed) adj.set(e.to, [...(adj.get(e.to) ?? []), { ...e, from: e.to, to: e.from }]);
  }
  return adj;
}

/**
 * Dijkstra with two exclusions: edges Yen has already spent on this spur, and the nodes of the
 * root path, which is what keeps the result loopless. Ties break on the node's position in the
 * spec so the same input always gives the same path.
 */
export function shortestPath(
  spec: GraphSpec,
  adj: Map<string, SpecEdge[]>,
  from: string,
  to: string,
  bannedEdges: ReadonlySet<string>,
  bannedNodes: ReadonlySet<string>,
): Path | null {
  const order = new Map(spec.nodes.map((n, i) => [n.id, i]));
  const dist = new Map<string, number>([[from, 0]]);
  const parentEdge = new Map<string, SpecEdge>();
  const done = new Set<string>();
  for (;;) {
    let best: string | null = null;
    for (const [id, d] of dist) {
      if (done.has(id)) continue;
      const bd = best === null ? Number.POSITIVE_INFINITY : (dist.get(best) ?? 0);
      if (best === null || d < bd || (d === bd && (order.get(id) ?? 0) < (order.get(best) ?? 0))) {
        best = id;
      }
    }
    if (best === null) break;
    done.add(best);
    if (best === to) break;
    for (const e of adj.get(best) ?? []) {
      if (bannedEdges.has(e.id) || bannedNodes.has(e.to)) continue;
      const nd = (dist.get(best) ?? 0) + e.weight;
      if (nd < (dist.get(e.to) ?? Number.POSITIVE_INFINITY)) {
        dist.set(e.to, nd);
        parentEdge.set(e.to, e);
      }
    }
  }
  if (!dist.has(to)) return null;
  const nodes = [to];
  const edges: string[] = [];
  let cursor = to;
  while (cursor !== from) {
    const e = parentEdge.get(cursor);
    if (!e) return null;
    edges.unshift(e.id);
    cursor = e.from;
    nodes.unshift(cursor);
  }
  return { nodes, edges, cost: dist.get(to) ?? 0 };
}

const key = (p: Path): string => p.edges.join('>');

export const yensKShortest = defineAlgorithm({
  id: 'yens-k-shortest',
  name: "Yen's k shortest paths",
  category: 'graph',
  structure: 'graph',
  complexity: {
    time: {
      best: 'O(k V (V + E) log V)',
      average: 'O(k V (V + E) log V)',
      worst: 'O(k V (V + E) log V)',
    },
    space: 'O(k V + E)',
  },
  tags: ['shortest-path', 'k-best', 'loopless', 'dijkstra'],
  source: { ts: source },
  inputSchema: schema,
  generateInput: (seed): KShortestInput => ({
    ...generateGraphInput(seed, {
      kinds: [...OPTS.kinds],
      presets: OPTS.presets,
      weighted: true,
      size: { min: 5, max: 10, default: 7 },
    }),
    k: 3,
  }),
  run(input: KShortestInput) {
    const spec: GraphSpec = { ...input.graph, weighted: true, directed: false };
    const t = GraphTracer.fromSpec(spec);
    const s = startNode(spec);
    const target = targetNode(spec);
    if (s === null || target === null || s === target) return t.finish();
    const adj = adjacency(spec);
    const K = Math.max(2, Math.min(5, Math.round(input.k)));
    const name = (ids: readonly string[]): string => ids.map((id) => t.label(id)).join(' → ');
    const none = new Set<string>();

    let searches = 1;
    const first = shortestPath(spec, adj, s, target, none, none);
    t.pointer('to', target);
    if (!first) {
      t.line(2)
        .say(`No path from ${t.label(s)} to ${t.label(target)} at all, so there is no first one.`)
        .highlightNode([s, target], 'error');
      return t.finish();
    }
    const found: Path[] = [first];
    t.line(2)
      .say(`The shortest path is ${name(first.nodes)}, costing ${String(first.cost)}.`)
      .highlightEdge(first.edges, 'found');
    t.highlightNode(first.nodes, 'found');

    const candidates: Path[] = [];
    const seen = new Set<string>([key(first)]);
    for (let k = 1; k < K; k++) {
      const prev = found[k - 1];
      if (!prev) break;
      for (let i = 0; i < prev.nodes.length - 1; i++) {
        const spur = prev.nodes[i];
        if (spur === undefined) continue;
        const rootNodes = prev.nodes.slice(0, i + 1);
        const rootEdges = prev.edges.slice(0, i);
        const rootCost = rootEdges.reduce((sum, id) => sum + (t.weight(id) ?? 0), 0);
        // Any path already kept that runs along this same root must not be found again, so the
        // step it took out of the spur node is closed off.
        const bannedEdges = new Set<string>();
        for (const p of found) {
          if (p.edges.slice(0, i).join('>') === rootEdges.join('>') && p.nodes[i] === spur) {
            const next = p.edges[i];
            if (next !== undefined) bannedEdges.add(next);
          }
        }
        const bannedNodes = new Set(rootNodes.slice(0, -1));
        t.line(7)
          .say(
            `Branch at ${t.label(spur)}: keep ${i === 0 ? 'nothing' : name(rootNodes)} in front, ` +
              `and look for a different way on to ${t.label(target)}.`,
          )
          .highlightEdge(rootEdges, 'path');
        t.highlightNode([spur], 'active');
        t.line(9)
          .say(
            `${plural(bannedEdges.size, 'edge')} out of ${t.label(spur)} would repeat a path ` +
              `already kept, and the ${plural(bannedNodes.size, 'node')} before it cannot be ` +
              `used again or the path would loop.`,
          )
          .highlightEdge([...bannedEdges], 'error');
        t.highlightNode([...bannedNodes], 'muted');
        searches++;
        const tail = shortestPath(spec, adj, spur, target, bannedEdges, bannedNodes);
        if (!tail) {
          t.line(10)
            .say(`Nothing gets from ${t.label(spur)} to ${t.label(target)} under those bans.`)
            .note('dead');
          continue;
        }
        const whole: Path = {
          nodes: [...rootNodes.slice(0, -1), ...tail.nodes],
          edges: [...rootEdges, ...tail.edges],
          cost: rootCost + tail.cost,
        };
        const fresh = !seen.has(key(whole));
        if (fresh) {
          seen.add(key(whole));
          candidates.push(whole);
        }
        t.line(11)
          .say(
            fresh
              ? `Candidate: ${name(whole.nodes)} at ${String(whole.cost)}.`
              : `That is ${name(whole.nodes)} again, which is already on the list.`,
          )
          .highlightEdge(whole.edges, 'compare');
      }
      t.highlightNode([], 'active');
      t.highlightNode([], 'muted');
      t.highlightEdge([], 'error');
      t.highlightEdge([], 'path');
      if (candidates.length === 0) {
        t.line(13)
          .say(`No candidates left: this graph has only ${plural(found.length, 'path')}.`)
          .highlightEdge([], 'compare');
        break;
      }
      candidates.sort((a, b) => a.cost - b.cost || a.edges.length - b.edges.length);
      const next = candidates.shift();
      if (!next) break;
      found.push(next);
      t.line(14)
        .say(
          `The cheapest candidate is ${name(next.nodes)} at ${String(next.cost)}. ` +
            `That is path ${String(found.length)}.`,
        )
        .highlightEdge(next.edges, 'found');
      t.highlightNode(next.nodes, 'found');
      t.highlightEdge([], 'compare');
    }

    // ---- the answer ---------------------------------------------------------------------------
    t.highlightNode([], 'active');
    t.highlightNode([], 'muted');
    t.highlightEdge([], 'error');
    t.highlightEdge([], 'compare');
    const last = found[found.length - 1];
    const union = [...new Set(found.flatMap((p) => p.edges))];
    t.line(16)
      .say(
        `${plural(found.length, 'path')}, cheapest first: ` +
          `${found.map((p) => String(p.cost)).join(', ')}. ` +
          `${plural(searches, 'shortest-path search', 'shortest-path searches')} found them, without ever listing every ` +
          `path in the graph.`,
      )
      .highlightEdge(union, 'path');
    if (last) {
      t.highlightEdge(last.edges, 'found');
      t.highlightNode(last.nodes, 'found');
    }
    t.auxiliary(
      'paths',
      'map',
      Object.fromEntries(
        found.map((p, i) => [`p${String(i + 1)}`, `${name(p.nodes)} = ${String(p.cost)}`]),
      ),
    );
    return t.finish();
  },
});
