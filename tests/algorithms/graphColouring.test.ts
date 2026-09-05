import { describe, expect, it } from 'vitest';
import {
  adjacencyOf,
  bruteForceColourable,
  generateColourGraph,
  generateMColourInput,
  isProperColouring,
  maxDegree,
} from '@/algorithms/graphs/colourInput';
import { PRESETS } from '@/algorithms/graphs/generate';
import { greedyColouring } from '@/algorithms/graphs/greedyColouring';
import { generateGraphInput } from '@/algorithms/graphs/input';
import { mColouring } from '@/algorithms/graphs/mColouring';
import type { GraphSpec } from '@/engine/reducers/graph';
import type { GraphSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const SEEDS = Array.from({ length: 16 }, (_, i) => i + 1);

const last = (trace: Trace): GraphSnapshot =>
  (trace.snapshots[trace.snapshots.length - 1] ?? trace.initial) as GraphSnapshot;

const aux = (trace: Trace, name: string): Record<string, unknown> =>
  (last(trace).auxiliary[name]?.state ?? {}) as Record<string, unknown>;

const message = (trace: Trace): string => {
  for (let i = trace.events.length - 1; i >= 0; i--) {
    const text = trace.events[i]?.message;
    if (typeof text === 'string') return text;
  }
  return '';
};

/** The colour written on each node, read off the drawing rather than out of the page's state. */
const drawnColours = (trace: Trace): Map<string, number> => {
  const snapshot = last(trace);
  const out = new Map<string, number>();
  for (const [id, node] of Object.entries(snapshot.nodes)) {
    const value = node.meta.c;
    if (typeof value === 'number') out.set(id, value);
  }
  return out;
};

const undirected = (spec: GraphSpec): GraphSpec => ({ ...spec, directed: false });

describe('Greedy graph colouring', () => {
  it('produces a colouring no edge violates', () => {
    for (const seed of SEEDS) {
      const input = generateColourGraph(seed);
      const spec = undirected(input.graph);
      const colours = drawnColours(greedyColouring.run(input));
      expect(colours.size, `seed ${String(seed)}: every node coloured`).toBe(spec.nodes.length);
      expect(isProperColouring(spec, colours), `seed ${String(seed)}`).toBe(true);
    }
  });

  it('never uses more than one colour past the largest degree', () => {
    // The bound is the whole reason greedy is worth teaching, and it is not obvious from the code:
    // a node with d neighbours can be blocked from at most d colours, so the (d+1)th is free.
    for (const seed of SEEDS) {
      const input = generateColourGraph(seed);
      const trace = greedyColouring.run(input);
      const used = new Set(drawnColours(trace).values()).size;
      expect(used, `seed ${String(seed)}`).toBeLessThanOrEqual(
        maxDegree(undirected(input.graph)) + 1,
      );
      expect(Number(aux(trace, 'colouring')['colours used'])).toBe(used);
    }
  });

  it('gives each node the smallest colour its neighbours have left', () => {
    // Checked against the definition rather than the run: for every node, every colour below the
    // one it took must be taken by some neighbour, or greedy skipped a colour it could have used.
    for (const seed of SEEDS) {
      const input = generateColourGraph(seed);
      const spec = undirected(input.graph);
      const colours = drawnColours(greedyColouring.run(input));
      const adjacency = adjacencyOf(spec);
      const order = spec.nodes.map((node) => node.id);
      const placed = new Map<string, number>();
      for (const id of order) {
        const mine = colours.get(id) ?? 0;
        const taken = new Set(
          (adjacency.get(id) ?? []).flatMap((one) => {
            const c = placed.get(one);
            return c === undefined ? [] : [c];
          }),
        );
        for (let c = 0; c < mine; c++)
          expect(taken.has(c), `seed ${String(seed)}: ${id} skipped colour ${String(c)}`).toBe(
            true,
          );
        placed.set(id, mine);
      }
    }
  });

  it('is not always optimal: the crown graph needs two colours and greedy takes three', () => {
    // The standard witness. Listed A, B, C, D, E, F — alternating sides — first-fit paints itself
    // into a third colour on a graph two colours cover. The page's claim is "proper", not "fewest".
    const crown = PRESETS['crown-6'];
    expect(crown, 'the crown preset exists').toBeDefined();
    if (!crown) return;
    expect(bruteForceColourable(crown, 2), 'two colours are enough for a crown graph').toBe(true);
    const used = new Set(drawnColours(greedyColouring.run({ graph: crown })).values());
    expect(used.size, 'greedy takes a third colour it did not need').toBe(3);
    // Still a valid colouring, which is all greedy ever promises.
    expect(isProperColouring(crown, drawnColours(greedyColouring.run({ graph: crown })))).toBe(
      true,
    );
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4]) {
      const input = generateColourGraph(seed);
      const a = greedyColouring.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(greedyColouring.run(input).events));
      expectValidLineReferences(greedyColouring, a);
    }
    for (const kind of ['complete', 'tree', 'cycle', 'grid'])
      expectValidLineReferences(
        greedyColouring,
        greedyColouring.run(
          generateGraphInput(1, { kinds: [kind] as never, size: { min: 4, max: 9, default: 5 } }),
        ),
      );
  });
});

describe('Backtracking m-colouring', () => {
  const succeeded = (trace: Trace): boolean => message(trace).startsWith('Coloured with');

  it('agrees with trying every assignment of m colours', () => {
    for (const seed of SEEDS) {
      const input = generateMColourInput(seed);
      const spec = undirected(input.graph);
      expect(
        succeeded(mColouring.run(input)),
        `seed ${String(seed)} with ${String(input.colours)}`,
      ).toBe(bruteForceColourable(spec, input.colours));
    }
  });

  it('the colouring it reports is a real one', () => {
    // Backtracking that forgot to undo a choice can still answer "yes" while leaving a drawing
    // that breaks an edge, so the answer and the picture are checked separately.
    for (const seed of SEEDS) {
      const input = generateMColourInput(seed);
      const trace = mColouring.run(input);
      if (!succeeded(trace)) continue;
      const spec = undirected(input.graph);
      const colours = drawnColours(trace);
      expect(colours.size, `seed ${String(seed)}`).toBe(spec.nodes.length);
      expect(isProperColouring(spec, colours), `seed ${String(seed)}`).toBe(true);
      expect(Math.max(...colours.values())).toBeLessThan(input.colours);
    }
  });

  it('leaves nothing coloured when it proves no colouring exists', () => {
    // Every choice has to be taken back, including the last one at the top of the search.
    const oddCycle: GraphSpec = {
      directed: false,
      weighted: false,
      nodes: ['A', 'B', 'C'].map((id) => ({ id, label: id })),
      edges: [
        { from: 'A', to: 'B' },
        { from: 'B', to: 'C' },
        { from: 'C', to: 'A' },
      ],
    };
    const trace = mColouring.run({ graph: oddCycle, colours: 2 });
    expect(succeeded(trace)).toBe(false);
    expect(drawnColours(trace).size).toBe(0);
    expect(Number(aux(trace, 'search').placed)).toBe(0);
    // It did not give up early: with three nodes and two colours there are choices to exhaust.
    expect(Number(aux(trace, 'search')['taken back'])).toBeGreaterThan(0);
  });

  it('two colours suffice exactly when the graph is bipartite', () => {
    for (const seed of SEEDS) {
      const spec = undirected(generateColourGraph(seed).graph);
      const twoColourable = bruteForceColourable(spec, 2);
      expect(succeeded(mColouring.run({ graph: spec, colours: 2 })), `seed ${String(seed)}`).toBe(
        twoColourable,
      );
    }
    const triangle: GraphSpec = {
      directed: false,
      weighted: false,
      nodes: ['A', 'B', 'C'].map((id) => ({ id, label: id })),
      edges: [
        { from: 'A', to: 'B' },
        { from: 'B', to: 'C' },
        { from: 'C', to: 'A' },
      ],
    };
    expect(succeeded(mColouring.run({ graph: triangle, colours: 2 }))).toBe(false);
    expect(succeeded(mColouring.run({ graph: triangle, colours: 3 }))).toBe(true);
  });

  it('undoes a choice and still succeeds, on the graph greedy gets wrong', () => {
    // Backtracking earns its keep here: the same crown graph that costs greedy a third colour is
    // coloured with two, but only after choices are taken back. A search that never undid would
    // report failure on a graph that is plainly two-colourable.
    const crown = PRESETS['crown-6'];
    expect(crown).toBeDefined();
    if (!crown) return;
    const trace = mColouring.run({ graph: crown, colours: 2 });
    expect(succeeded(trace)).toBe(true);
    expect(Number(aux(trace, 'search')['taken back']), 'it had to backtrack').toBeGreaterThan(0);
    const colours = drawnColours(trace);
    expect(colours.size).toBe(crown.nodes.length);
    expect(isProperColouring(crown, colours)).toBe(true);
  });

  it('prunes rather than enumerating every assignment', () => {
    // The point of checking before recursing: a search that placed a colour and only then looked
    // would try mᵛ placements. Pruning keeps it far below that on graphs with real constraints.
    for (const seed of SEEDS) {
      const input = generateMColourInput(seed);
      const spec = undirected(input.graph);
      const tries = Number(aux(mColouring.run(input), 'search')['placements tried']);
      expect(tries).toBeLessThan(input.colours ** spec.nodes.length);
    }
  });

  it('generates budgets that are sometimes met and sometimes not', () => {
    const met = SEEDS.filter((seed) => succeeded(mColouring.run(generateMColourInput(seed))));
    expect(met.length).toBeGreaterThan(0);
    expect(met.length).toBeLessThan(SEEDS.length);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4]) {
      const input = generateMColourInput(seed);
      const a = mColouring.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(mColouring.run(input).events));
      expectValidLineReferences(mColouring, a);
    }
    for (const colours of [1, 2, 3, 4])
      expectValidLineReferences(mColouring, mColouring.run({ ...generateColourGraph(2), colours }));
  });
});
