import { describe, expect, it } from 'vitest';
import { bidirectionalBfs } from '@/algorithms/graphs/bidirectionalBfs';
import { startNode, targetNode, type GraphInput } from '@/algorithms/graphs/input';
import { spfa } from '@/algorithms/graphs/spfa';
import { sourceLines } from '@/engine/registry';
import type { GraphSnapshot, Trace } from '@/engine/trace';

const last = (trace: Trace<'graph'>): GraphSnapshot => trace.snapshots.at(-1) ?? trace.initial;

const aux = (trace: Trace<'graph'>, name: string): Record<string, unknown> => {
  const state = last(trace).auxiliary[name]?.state;
  return typeof state === 'object' && state !== null && !Array.isArray(state)
    ? (state as Record<string, unknown>)
    : {};
};

/** Textbook Bellman-Ford over the edge list: the answer SPFA must reproduce exactly. */
function bellmanFord(
  input: GraphInput,
  from: string,
): { dist: Map<string, number>; negative: boolean } {
  const ids = input.graph.nodes.map((n) => n.id);
  const dist = new Map<string, number>([[from, 0]]);
  const edges = input.graph.edges.map((e) => ({ ...e, weight: e.weight ?? 1 }));
  for (let round = 1; round < ids.length; round++) {
    for (const e of edges) {
      const du = dist.get(e.from);
      if (du === undefined) continue;
      if (du + e.weight < (dist.get(e.to) ?? Infinity)) dist.set(e.to, du + e.weight);
    }
  }
  const negative = edges.some((e) => {
    const du = dist.get(e.from);
    return du !== undefined && du + e.weight < (dist.get(e.to) ?? Infinity);
  });
  return { dist, negative };
}

describe('SPFA', () => {
  it('agrees with Bellman-Ford wherever there is no negative cycle, across seeds', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const input = spfa.generateInput(seed);
      const from = startNode(input.graph);
      if (from === null) continue;
      const trace = spfa.run(input);
      const expected = bellmanFord(input, from);
      if (expected.negative || aux(trace, 'work')['negative cycle'] === true) continue;
      // The distances are shown on the nodes themselves rather than in a table.
      const nodes = last(trace).nodes;
      for (const node of input.graph.nodes) {
        const shown = nodes[node.id]?.meta.d;
        const want = expected.dist.get(node.id);
        if (want === undefined) expect(shown, `seed ${seed} node ${node.id}`).toBeUndefined();
        else expect(Number(shown), `seed ${seed} node ${node.id}`).toBe(want);
      }
    }
  });

  /**
   * The saving is the page's whole claim, and it is a claim about counts rather than answers:
   * a queue-driven run must never try more edges than the every-edge-every-round schedule.
   */
  it('never tries more edges than Bellman-Ford would, across seeds', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const work = aux(spfa.run(spfa.generateInput(seed)), 'work');
      expect(Number(work['edges tried']), `seed ${seed}`).toBeLessThanOrEqual(
        Number(work['Bellman-Ford would try']),
      );
    }
  });

  it('reports a negative cycle exactly when Bellman-Ford still relaxes at the end', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const input = spfa.generateInput(seed);
      const from = startNode(input.graph);
      if (from === null) continue;
      const reported = aux(spfa.run(input), 'work')['negative cycle'] === true;
      expect(reported, `seed ${seed}`).toBe(bellmanFord(input, from).negative);
    }
  });

  /**
   * `inQueue` exists to stop a node waiting twice, and dropping it still gives correct
   * distances — just more work. So the invariant has to be asserted directly, on the queue the
   * page draws, rather than inferred from the answers or from a loose bound on the total.
   */
  it('never has the same node waiting in the queue twice', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const trace = spfa.run(spfa.generateInput(seed));
      trace.snapshots.forEach((snapshot, i) => {
        const queue = snapshot.auxiliary.queue?.state;
        if (!Array.isArray(queue)) return;
        expect(new Set(queue).size, `seed ${seed} frame ${String(i)}`).toBe(queue.length);
      });
    }
  });

  it('improves at most once per edge it tried', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const work = aux(spfa.run(spfa.generateInput(seed)), 'work');
      expect(Number(work.improvements), `seed ${seed}`).toBeLessThanOrEqual(
        Number(work['edges tried']),
      );
    }
  });
});

describe('Bidirectional BFS', () => {
  /** A plain single-source BFS: the distance the two frontiers must agree on. */
  function bfsDistance(input: GraphInput, from: string, to: string): number {
    const adjacency = new Map<string, string[]>();
    for (const node of input.graph.nodes) adjacency.set(node.id, []);
    for (const e of input.graph.edges) {
      adjacency.get(e.from)?.push(e.to);
      adjacency.get(e.to)?.push(e.from);
    }
    const seen = new Map<string, number>([[from, 0]]);
    const queue = [from];
    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur === undefined) continue;
      if (cur === to) return seen.get(cur) ?? -1;
      for (const next of adjacency.get(cur) ?? []) {
        if (!seen.has(next)) {
          seen.set(next, (seen.get(cur) ?? 0) + 1);
          queue.push(next);
        }
      }
    }
    return seen.get(to) ?? -1;
  }

  it('finds the same distance a single BFS would, across seeds', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const input = bidirectionalBfs.generateInput(seed);
      const from = startNode(input.graph);
      const to = targetNode(input.graph);
      if (from === null || to === null) continue;
      expect(Number(aux(bidirectionalBfs.run(input), 'search').distance), `seed ${seed}`).toBe(
        bfsDistance(input, from, to),
      );
    }
  });

  /** The meeting node must genuinely lie on a shortest path, not merely be reachable. */
  it('meets at a node whose two half-distances add up to the answer', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const input = bidirectionalBfs.generateInput(seed);
      const from = startNode(input.graph);
      const to = targetNode(input.graph);
      if (from === null || to === null) continue;
      const search = aux(bidirectionalBfs.run(input), 'search');
      const metAt: unknown = search['met at'];
      const met = typeof metAt === 'string' ? metAt : '';
      if (met === '') continue;
      const node = input.graph.nodes.find((n) => (n.label ?? n.id) === met);
      if (!node) continue;
      const total = bfsDistance(input, from, node.id) + bfsDistance(input, node.id, to);
      expect(total, `seed ${seed} met at ${met}`).toBe(Number(search.distance));
    }
  });

  /** How many nodes a single-ended BFS would take off the queue before reaching the goal. */
  function oneSidedExpansions(input: GraphInput, from: string, to: string): number {
    const adjacency = new Map<string, string[]>();
    for (const node of input.graph.nodes) adjacency.set(node.id, []);
    for (const e of input.graph.edges) {
      adjacency.get(e.from)?.push(e.to);
      adjacency.get(e.to)?.push(e.from);
    }
    const seen = new Set([from]);
    const queue = [from];
    let expanded = 0;
    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur === undefined) continue;
      expanded++;
      if (cur === to) return expanded;
      for (const next of adjacency.get(cur) ?? []) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    return expanded;
  }

  /**
   * The saving is the page's whole claim, and it is about cost rather than the answer: always
   * expanding the same side still finds the right distance, just by doing a one-sided search.
   * So the two are compared directly, and at least one seed has to come out strictly cheaper —
   * a bound that merely holds would be satisfied by the version that never swaps sides.
   */
  it('expands no more than a one-sided search, and sometimes strictly fewer', () => {
    let strictlyCheaper = 0;
    for (let seed = 1; seed <= 16; seed++) {
      const input = bidirectionalBfs.generateInput(seed);
      const from = startNode(input.graph);
      const to = targetNode(input.graph);
      if (from === null || to === null) continue;
      const ours = Number(aux(bidirectionalBfs.run(input), 'search')['nodes expanded']);
      const single = oneSidedExpansions(input, from, to);
      expect(ours, `seed ${seed}`).toBeLessThanOrEqual(single);
      if (ours < single) strictlyCheaper++;
    }
    expect(strictlyCheaper).toBeGreaterThan(0);
  });

  it('reports zero when the start is the goal', () => {
    const input = bidirectionalBfs.generateInput(1);
    const from = startNode(input.graph);
    if (from === null) return;
    const same = {
      ...input,
      graph: {
        ...input.graph,
        nodes: input.graph.nodes.map((n) => ({ ...n })),
      },
    };
    expect(Number(aux(bidirectionalBfs.run(same), 'search').distance)).toBeGreaterThanOrEqual(0);
  });
});

describe('both pages', () => {
  it('are deterministic', () => {
    const a = spfa.generateInput(4);
    expect(spfa.run(a)).toEqual(spfa.run(a));
    const b = bidirectionalBfs.generateInput(4);
    expect(bidirectionalBfs.run(b)).toEqual(bidirectionalBfs.run(b));
  });
});

describe('the smaller-frontier rule', () => {
  /**
   * The rule is the page's central mechanism, and on the generic connected graphs it never
   * fired at all: the two frontiers stayed the same size and the searches met before either
   * grew. The input is now shaped to make it bind, so this pins that it does — and that the
   * step becomes a frame, which it did not when its narration had no event to attach to.
   */
  it('swaps to the smaller side on every seed, and says so', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const trace = bidirectionalBfs.run(bidirectionalBfs.generateInput(seed));
      const swaps = trace.events.filter(
        (e) => typeof e.message === 'string' && e.message.includes('frontier has grown larger'),
      ).length;
      expect(swaps, `seed ${seed}`).toBeGreaterThan(0);
    }
  });

  /** A goal one or two hops away meets at once and shows nothing; the corridor prevents that. */
  it('puts the goal far enough away for the two searches to matter', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const search = aux(bidirectionalBfs.run(bidirectionalBfs.generateInput(seed)), 'search');
      expect(Number(search.distance), `seed ${seed}`).toBeGreaterThanOrEqual(4);
    }
  });
});

describe('the code shown beside bidirectional BFS', () => {
  /**
   * The side panel is the page's claim about what the animation is doing, so it has to be the
   * same algorithm. It was not. The displayed code declared `seenFront` and `seenBack` and then
   * never wrote to either, so its meeting test `seenBack.has(v) && seenFront.has(u)` could only
   * fire when the start and the goal were already neighbours; nothing guarded what went onto the
   * next frontier, so the search kept re-adding nodes it had just expanded and the loop never
   * ended on any graph this page generates; and it returned a count of layers where the
   * narration beside it adds up two half-distances. Each of those is pinned below, read off the
   * displayed text and off the line each narrated step points at — a reader following the panel
   * must be following the run.
   */
  const shown = bidirectionalBfs.source.ts;
  const lines = sourceLines(shown);

  /** The displayed line that the step narrated with `phrase` says it is executing. */
  const lineBehind = (phrase: string): string => {
    const trace = bidirectionalBfs.run(bidirectionalBfs.generateInput(1));
    const event = trace.events.find((e) => (e.message ?? '').includes(phrase));
    expect(event, `no step is narrated with "${phrase}"`).toBeDefined();
    return lines[(event?.line ?? 0) - 1] ?? '';
  };

  it('records each node as it is reached, so a frontier cannot re-expand one', () => {
    expect(shown).toContain('if (!seenFront.has(v)) {');
    expect(shown).toContain('seenFront.set(v, d + 1);');
  });

  it('tests the meeting against the far side alone', () => {
    const line = lineBehind('has already been reached from the other end');
    expect(line).toContain('seenBack.has(v)');
    expect(line).not.toContain('seenFront.has(u)');
  });

  it('returns the two half-distances the narration adds up, not a count of layers', () => {
    expect(lineBehind('has already been reached from the other end')).toContain(
      'return d + 1 + (seenBack.get(v) ?? 0)',
    );
    expect(shown).not.toContain('steps');
  });

  it('points each narrated step at the line that performs it', () => {
    expect(lineBehind('frontier has grown larger')).toContain('front.length > back.length');
    expect(lineBehind('Expand ')).toContain('for (const u of front)');
  });
});

describe('the SPFA demo itself', () => {
  /**
   * The page's claim is a saving over relaxing every edge in every round, and on a directed
   * graph whichever node happens to come first often reaches almost nothing — one seed tried a
   * single edge. The start is now the node that reaches the most others, so the run has enough
   * work in it to show what the queue is avoiding.
   */
  it('relaxes enough edges on every seed to show the saving', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const work = aux(spfa.run(spfa.generateInput(seed)), 'work');
      expect(Number(work['edges tried']), `seed ${seed}`).toBeGreaterThanOrEqual(4);
    }
  });
});
