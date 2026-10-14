import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { bidirectionalBfs } from '@/algorithms/graphs/bidirectionalBfs';
import { dinic } from '@/algorithms/graphs/dinic';
import { edmondsKarp } from '@/algorithms/graphs/edmondsKarp';
import { buildResidual } from '@/algorithms/graphs/flow';
import { fordFulkerson } from '@/algorithms/graphs/fordFulkerson';
import { graphTypes } from '@/algorithms/graphs/graphTypes';
import { minCostMaxFlow } from '@/algorithms/graphs/minCostMaxFlow';
import { minCut } from '@/algorithms/graphs/minCut';
import { spfa } from '@/algorithms/graphs/spfa';
import { topoKahn } from '@/algorithms/graphs/topoKahn';
import type { GraphSpec } from '@/engine/reducers/graph';
import type { AlgorithmMeta } from '@/engine/registry';
import { validateInput } from '@/engine/validate';

/**
 * Graphs smaller than the page says it takes.
 *
 * Nine pages fell over on a graph with no nodes or with one, and every one of those inputs was
 * below the page's own declared minimum: `checkGraph` bounded the node count from above and
 * never from below, so a hand-written link carried what the Edit panel's size control cannot
 * reach. The floor is the fix at the door, and these also pin what each page does behind it,
 * because a page should not depend on its schema to keep it from throwing.
 *
 * `run` is called directly here, on purpose: it is the API the catalogue's tests and the gallery
 * use, and "the schema would have refused it" is not an answer to a call that reaches it anyway.
 */

const spec = (nodes: string[], over: Partial<GraphSpec> = {}): GraphSpec => ({
  directed: false,
  weighted: false,
  nodes: nodes.map((id) => ({ id, label: id.toUpperCase() })),
  edges: [],
  ...over,
});

const EMPTY_DIRECTED = spec([], { directed: true, weighted: true });
const ONE_DIRECTED = spec(['n0'], { directed: true, weighted: true });

const messages = (trace: { events: readonly { message?: string }[] }): string[] =>
  trace.events.flatMap((e) => (e.message === undefined ? [] : [e.message]));

const panel = (
  trace: { snapshots: readonly { auxiliary: Record<string, { state: unknown } | undefined> }[] },
  name: string,
): Record<string, unknown> => {
  const state = trace.snapshots[trace.snapshots.length - 1]?.auxiliary[name]?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

describe('the door: a graph field has a floor as well as a ceiling', () => {
  it('refuses an empty graph on every page that takes one', () => {
    const accepted: string[] = [];
    let checked = 0;
    for (const meta of registry.all) {
      const field = meta.inputSchema.fields.find((f) => f.kind === 'graph');
      if (field?.kind !== 'graph') continue;
      checked++;
      const directed = field.directed ?? false;
      const error = validateInput(meta.inputSchema, {
        [field.key]: spec([], { directed, weighted: field.weighted ?? false }),
      });
      if (error === null) accepted.push(meta.id);
    }
    expect(accepted).toEqual([]);
    // 55 pages take a graph. If this falls, the sweep is covering fewer than it reads as.
    expect(checked).toBeGreaterThanOrEqual(55);
  });

  it('refuses a one-node graph on every page that takes one', () => {
    const accepted: string[] = [];
    for (const meta of registry.all) {
      const field = meta.inputSchema.fields.find((f) => f.kind === 'graph');
      if (field?.kind !== 'graph') continue;
      const error = validateInput(meta.inputSchema, {
        [field.key]: spec(['n0'], {
          directed: field.directed ?? false,
          weighted: field.weighted ?? false,
        }),
      });
      if (error === null) accepted.push(meta.id);
    }
    expect(accepted).toEqual([]);
  });

  it('still accepts the smallest graph each page says it draws', () => {
    // The floor must not refuse the minimum itself, which is what an off-by-one here would do.
    const refused: string[] = [];
    for (const meta of registry.all) {
      const field = meta.inputSchema.fields.find((f) => f.kind === 'graph');
      if (field?.kind !== 'graph') continue;
      const nodes = Array.from({ length: field.size.min }, (_, i) => `n${String(i)}`);
      const error = validateInput(meta.inputSchema, {
        [field.key]: spec(nodes, {
          directed: field.directed ?? false,
          weighted: field.weighted ?? false,
        }),
      });
      if (error !== null) refused.push(`${meta.id}: ${error}`);
    }
    expect(refused).toEqual([]);
  });
});

describe('behind the door: the pages that used to throw', () => {
  /**
   * `t.line(3).say(...)` arms a step that the following loop emits — and that loop has no body
   * when the graph has no nodes, so the sentence was still pending at the next `line()`, which
   * the tracer refuses by design.
   */
  it('topological-sort-kahn answers an empty graph instead of throwing', () => {
    const trace = topoKahn.run({ graph: EMPTY_DIRECTED });
    expect(messages(trace).length).toBeGreaterThan(0);
    expect(panel(trace, 'order')).toEqual([]);
    expect(messages(trace).join(' ')).toMatch(/no nodes to count|in the queue: none/);
  });

  /** `ids[0] ?? ''` reached `label`, which throws for any id the snapshot does not hold. */
  it('graph-types answers an empty graph instead of throwing', () => {
    const trace = graphTypes.run({ graph: spec([]) });
    expect(messages(trace).at(-1)).toMatch(/no nodes/);
  });

  /**
   * The page wrote a branch for start === goal and could not reach it: the opening step was
   * armed and this branch returns before the call that would have emitted it.
   */
  it('bidirectional-bfs reports the distance it wrote code to report', () => {
    const trace = bidirectionalBfs.run({ graph: spec(['n0']) });
    expect(messages(trace).at(-1)).toMatch(/the distance is 0/);
    expect(panel(trace, 'search')).toEqual({ distance: 0, expanded: 0 });
  });

  /**
   * `seen >= n` counted the start's initial trip through the queue, which is its
   * initialisation and not an improvement: at n = 1 that single trip satisfied `1 >= 1`, so a
   * graph with no arcs at all was reported as a negative cycle.
   */
  it('spfa does not call a graph with no arcs a negative cycle', () => {
    const trace = spfa.run({ graph: ONE_DIRECTED });
    expect(panel(trace, 'work')['negative cycle']).toBe(false);
    expect(messages(trace).join(' ')).not.toMatch(/negative cycle/);
  });

  /**
   * One node is both the source and the sink. `push` then returns the room it was given without
   * consuming an arc — Infinity — so the blocking-flow loop never saw 0: 20,000 identical steps
   * and no trace at all.
   */
  it('dinic finishes when the source is also the sink', () => {
    const trace = dinic.run({ graph: ONE_DIRECTED });
    expect(trace.events.length).toBeLessThan(40);
    expect(panel(trace, 'flow').total).toBe(0);
  });

  /**
   * The augmenting route is the source on its own, so there is no arc to measure: `spare` kept
   * its initial Infinity and `total += spare` published a flow of Infinity in the panel, beside
   * a closing sentence that correctly said 0.
   */
  it('the augmenting pages publish a flow of 0, not Infinity, when the source is the sink', () => {
    for (const meta of [fordFulkerson, edmondsKarp, minCut] as AlgorithmMeta[]) {
      const trace = meta.run({ graph: ONE_DIRECTED });
      const flow = panel(trace, 'flow').total;
      expect(flow, `${meta.id} total`).toBe(0);
      expect(Number.isFinite(Number(flow)), `${meta.id} is finite`).toBe(true);
    }
  });

  /**
   * `source: ids[0] ?? ''` and `sink: ids[ids.length - 1] ?? ''` read as if an empty network
   * were handled; the first narration then asked the tracer for the label of the empty string
   * and five pages threw `RangeError: Unknown node id: ` before emitting anything.
   */
  it('a residual network says what is wrong with an empty graph', () => {
    expect(() => buildResidual(EMPTY_DIRECTED)).toThrow(/at least one node/);
    for (const meta of [fordFulkerson, edmondsKarp, dinic, minCut, minCostMaxFlow]) {
      expect(() => meta.run({ graph: EMPTY_DIRECTED }), meta.id).toThrow(/at least one node/);
      expect(() => meta.run({ graph: EMPTY_DIRECTED }), meta.id).not.toThrow(/Unknown node id/);
    }
  });
});
