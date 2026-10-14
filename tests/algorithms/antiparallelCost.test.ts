import { describe, expect, it } from 'vitest';
import { minCostMaxFlow } from '@/algorithms/graphs/minCostMaxFlow';
import { buildResidual, flowTable } from '@/algorithms/graphs/flow';
import { fordFulkerson } from '@/algorithms/graphs/fordFulkerson';
import type { GraphSpec } from '@/engine/reducers/graph';
import { validateInput } from '@/engine/validate';

/**
 * One residual number per ordered pair, and what it cannot carry.
 *
 * The five flow pages share `buildResidual`, which gives each ordered pair a single number and
 * adds what is pushed one way to the arc going the other. With a real arc in both directions
 * that number becomes cap(v,u) − f(v,u) + f(u,v) — exactly the residual capacity, which is why
 * the four max-flow pages agree with a reference on every antiparallel network tried.
 *
 * A price cannot share a number that way. Traversing B→A is either sending real flow at B→A's
 * own cost or undoing flow on A→B at minus A→B's cost, and `min-cost-max-flow` had one number
 * to put either in: on the smallest antiparallel network it published a cost of −5 where the
 * only maximum flow costs 4, with every price positive. 175 of 316 antiparallel graphs
 * disagreed with the reference on cost and 36 of them published a negative total.
 */

const spec = (
  nodes: string[],
  edges: [string, string, number][],
  over: Partial<GraphSpec> = {},
): GraphSpec => ({
  directed: true,
  weighted: true,
  nodes: nodes.map((id, i) => ({ id, label: String.fromCharCode(65 + i) })),
  edges: edges.map(([from, to, weight]) => ({ from, to, weight })),
  ...over,
});

const panel = (
  trace: { snapshots: readonly { auxiliary: Record<string, { state: unknown } | undefined> }[] },
  name: string,
): Record<string, unknown> => {
  const state = trace.snapshots[trace.snapshots.length - 1]?.auxiliary[name]?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

describe('min-cost max-flow: a pair joined both ways', () => {
  const twoWay = spec(
    ['n0', 'n1', 'n2', 'n3'],
    [
      ['n0', 'n1', 1],
      ['n1', 'n0', 1],
      ['n1', 'n3', 2],
      ['n0', 'n2', 2],
      ['n2', 'n3', 2],
    ],
  );

  it('is refused, with a reason rather than a wrong price', () => {
    const error = validateInput(minCostMaxFlow.inputSchema, { graph: twoWay });
    expect(error).toMatch(/both directions/);
    expect(error).toMatch(/cannot price/);
  });

  it('is still accepted by the pages that only count units', () => {
    // Their answers are right on such a network: the shared residual number is the residual
    // capacity. Only the cost page needs the two directions apart.
    expect(validateInput(fordFulkerson.inputSchema, { graph: twoWay })).toBeNull();
  });

  it('never refuses the networks it generates for itself', () => {
    for (let seed = 0; seed < 60; seed++) {
      const input = minCostMaxFlow.generateInput(seed);
      expect(validateInput(minCostMaxFlow.inputSchema, input), `seed ${String(seed)}`).toBeNull();
    }
  });

  it('prices every network it does accept as the sum of flow times price', () => {
    for (let seed = 0; seed < 25; seed++) {
      const input = minCostMaxFlow.generateInput(seed);
      const trace = minCostMaxFlow.run(input);
      const shown = panel(trace, 'flow');
      // The cost of a flow is the sum over the instance's own arcs of flow × price — which is
      // what the table beside the number spells out, arc by arc. With every price positive and
      // every flow at least zero it cannot come out negative, whatever the network.
      let reference = 0;
      let arcs = 0;
      for (const [name, value] of Object.entries(shown)) {
        if (!name.includes('→')) continue;
        const parsed = /^(\d+)\/(\d+) @(\d+)$/.exec(String(value));
        expect(parsed, `seed ${String(seed)} ${name} = ${String(value)}`).not.toBeNull();
        reference += Number(parsed?.[1]) * Number(parsed?.[3]);
        expect(Number(parsed?.[1]), `seed ${String(seed)} ${name}`).toBeLessThanOrEqual(
          Number(parsed?.[2]),
        );
        arcs++;
      }
      expect(arcs, `seed ${String(seed)} draws arcs`).toBeGreaterThan(2);
      expect(Number(shown.cost), `seed ${String(seed)}`).toBe(reference);
      expect(Number(shown.total), `seed ${String(seed)}`).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('the flow table on a pair joined both ways', () => {
  it('never shows a negative flow over a positive capacity', () => {
    const pair = spec(
      ['n0', 'n1'],
      [
        ['n0', 'n1', 1],
        ['n1', 'n0', 1],
      ],
    );
    const r = buildResidual(pair);
    r.push('n0', 'n1', 1);
    for (const [name, value] of Object.entries(flowTable(r))) {
      expect(value, name).toMatch(/^\d+\/\d+$/);
    }
    // The unit that was sent is reported on the side that carries it.
    expect(flowTable(r)['A→B']).toBe('1/1');
    expect(flowTable(r)['B→A']).toBe('0/1');
  });
});
