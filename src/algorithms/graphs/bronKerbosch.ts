import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function bronKerbosch(g: Graph, R: Set, P: Set, X: Set, out: Set[]) {
  if (P.size === 0 && X.size === 0) {
    out.push(R);                                   // nothing extends R: it is maximal
    return;
  }
  const pivot = best([...P, ...X], (u) => count(P, g.near(u)));  // covers the most of P
  for (const v of [...P].filter((v) => !g.near(pivot).has(v))) {
    const near = g.near(v);
    bronKerbosch(g, R.with(v), P.and(near), X.and(near), out);
    P.delete(v);
    X.add(v);                                      // v is finished: later cliques must avoid it
  }
}
`;

const OPTS = {
  kinds: ['connected', 'complete', 'cycle', 'bipartite'] as const,
  presets: ['crown-6'],
  size: { min: 4, max: 8, default: 6 },
};

/** Neighbour sets, ignoring direction and self-loops: a clique is a question about adjacency. */
export function neighbourSets(
  ids: string[],
  edges: { from: string; to: string }[],
): Map<string, Set<string>> {
  const near = new Map<string, Set<string>>(ids.map((id) => [id, new Set<string>()]));
  for (const e of edges) {
    if (e.from === e.to) continue;
    near.get(e.from)?.add(e.to);
    near.get(e.to)?.add(e.from);
  }
  return near;
}

/**
 * The same recursion with the pivot line taken out, run silently so the page can put a number on
 * what the pivot saves instead of asserting that it saves something. Candidates are taken in node
 * order in both versions, which is what makes the two counts comparable at all.
 */
export function callsWithoutPivot(ids: string[], near: Map<string, Set<string>>): number {
  let calls = 0;
  const walk = (p: Set<string>, x: Set<string>): void => {
    calls += 1;
    if (p.size === 0 && x.size === 0) return;
    for (const v of ids.filter((id) => p.has(id))) {
      const nb = near.get(v) ?? new Set<string>();
      walk(new Set([...p].filter((u) => nb.has(u))), new Set([...x].filter((u) => nb.has(u))));
      p.delete(v);
      x.add(v);
    }
  };
  walk(new Set(ids), new Set<string>());
  return calls;
}

export const bronKerbosch = defineAlgorithm({
  id: 'bron-kerbosch',
  name: 'Bron-Kerbosch: maximal cliques',
  category: 'graph',
  structure: 'graph',
  complexity: {
    time: { best: 'O(V²)', average: 'O(3^(V/3))', worst: 'O(3^(V/3))' },
    space: 'O(V²)',
  },
  tags: ['clique', 'enumeration', 'backtracking', 'pivot', 'undirected'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], presets: OPTS.presets, size: OPTS.size }),
  generateInput: (seed) =>
    generateGraphInput(seed, { kinds: [...OPTS.kinds], presets: OPTS.presets, size: OPTS.size }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: false });
    const order = t.ids();
    const near = neighbourSets(order, input.graph.edges);
    const names = (ids: Iterable<string>): string[] => [...ids].map((id) => t.label(id));
    const listed = (ids: Iterable<string>): string => {
      const out = names(ids);
      return out.length === 0 ? 'empty' : `{${out.join(' ')}}`;
    };

    const cliques: string[][] = [];
    const without = callsWithoutPivot(order, near);
    let calls = 0;

    const work = (): void => {
      t.auxiliary('work', 'map', {
        calls,
        'no pivot': without,
        cliques: cliques.map((c) => names(c).join(' ')).join(', ') || '—',
      });
    };
    const show = (r: string[], p: Set<string>, x: Set<string>): void => {
      t.auxiliary('R', 'set', names(r));
      t.auxiliary('P', 'set', names(p));
      t.auxiliary('X', 'set', names(x));
    };
    /** Every edge with both ends inside the set, so a clique lights up as a solid blob. */
    const inside = (ids: string[]): string[] => {
      const out: string[] = [];
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
          const edge = t.edgeBetween(ids[i] ?? '', ids[j] ?? '');
          if (edge !== null) out.push(edge);
        }
      }
      return out;
    };

    t.line(1)
      .say(
        'R is the clique built so far, P the nodes that could still join it, and X the ones ' +
          'already tried here. A clique is maximal exactly when both P and X are empty: nothing ' +
          'can extend it, and nothing already dealt with could have.',
      )
      .note('start');
    show([], new Set(order), new Set());
    work();

    const walk = (r: string[], p: Set<string>, x: Set<string>): void => {
      calls += 1;
      t.line(1)
        .say(`Call ${String(calls)}: R = ${listed(r)}, P = ${listed(p)}, X = ${listed(x)}.`)
        .highlightNode([...r], 'active');
      t.highlightNode([...p], 'compare');
      t.highlightNode([...x], 'muted');
      show(r, p, x);
      work();

      if (p.size === 0 && x.size === 0) {
        cliques.push([...r]);
        t.line(3)
          .say(
            `P and X are both empty, so ${listed(r)} is a maximal clique — ` +
              `${plural(r.length, 'node')}, every pair of them joined.`,
          )
          .highlightNode([...r], 'found');
        t.highlightEdge(inside(r), 'found');
        t.line(4).note('return');
        work();
        return;
      }

      const pivot = pivotOf(p, x);
      const nearPivot = pivot === null ? new Set<string>() : (near.get(pivot) ?? new Set<string>());
      const candidates = order.filter((v) => p.has(v) && !nearPivot.has(v));
      t.line(6)
        .say(
          pivot === null
            ? 'Nothing is left to pivot on.'
            : // P can be empty here while X is not: the return above fires only when both are.
              // The pivot is then a node of X covering none of P, the loop below runs over
              // nothing, and the two arms that compare sizes would be talking about nodes that
              // are not there.
              p.size === 0
              ? `Pivot on ${t.label(pivot)}: P is empty, so there is nothing to branch on. X ` +
                `is not, so ${listed(r)} is not maximal — a node already dealt with here ` +
                `extends it.`
              : candidates.length < p.size
                ? `Pivot on ${t.label(pivot)}: no node in P or X neighbours more of P than it ` +
                  `does. Any maximal clique from here contains ${t.label(pivot)} or one of its ` +
                  `non-neighbours, so branching narrows from ${plural(p.size, 'node')} to ` +
                  `${plural(candidates.length, 'node')}.`
                : `Pivot on ${t.label(pivot)}: no node in P or X neighbours more of P than it ` +
                  `does, and it neighbours none of P at all. Any maximal clique from here ` +
                  `contains ${t.label(pivot)} or one of its non-neighbours, but with no edge ` +
                  `joining two nodes of P that rules nothing out. Every node of P still has to ` +
                  `be branched on.`,
        )
        .pointer('pivot', pivot);

      for (const v of candidates) {
        if (!p.has(v)) continue;
        const nb = near.get(v) ?? new Set<string>();
        t.line(8)
          .say(
            `Add ${t.label(v)} to R. Anything that joins the clique from here must neighbour ` +
              `${t.label(v)}, so P and X are both cut down to its neighbours.`,
          )
          .highlightNode([...r, v], 'active');
        t.line(9).note('recurse');
        walk(
          [...r, v],
          new Set([...p].filter((u) => nb.has(u))),
          new Set([...x].filter((u) => nb.has(u))),
        );
        p.delete(v);
        x.add(v);
        t.pointer('pivot', pivot);
        t.line(11)
          .say(
            `${t.label(v)} moves from P to X: every maximal clique through it has been listed, ` +
              `and any clique found later that could have used it is not maximal.`,
          )
          .highlightNode([...r], 'active');
        t.highlightNode([...p], 'compare');
        t.highlightNode([...x], 'muted');
        show(r, p, x);
      }
    };

    /** The candidate in P or X neighbouring the most of P; ties go to the earlier node. */
    function pivotOf(p: Set<string>, x: Set<string>): string | null {
      let best: string | null = null;
      let bestCount = -1;
      for (const u of order) {
        if (!p.has(u) && !x.has(u)) continue;
        const nb = near.get(u) ?? new Set<string>();
        let count = 0;
        for (const v of p) if (nb.has(v)) count += 1;
        if (count > bestCount) {
          bestCount = count;
          best = u;
        }
      }
      return best;
    }

    walk([], new Set(order), new Set());

    const largest = cliques.reduce<string[]>((best, c) => (c.length > best.length ? c : best), []);
    t.pointer('pivot', null);
    t.highlightNode([], 'compare');
    t.highlightNode([], 'muted');
    t.highlightNode([], 'active');
    t.line(3)
      .say(
        `${plural(cliques.length, 'maximal clique')} in all, the largest being ${listed(largest)}. ` +
          `The pivot brought the search down to ${plural(calls, 'call')} from the ` +
          `${plural(without, 'call')} the same recursion makes without it.`,
      )
      .highlightNode([...largest], 'found');
    t.highlightEdge(inside(largest), 'found');
    t.line(3).auxiliary('work', 'map', {
      calls,
      'no pivot': without,
      cliques: cliques.map((c) => names(c).join(' ')).join(', ') || '—',
    });
    return t.finish();
  },
});
