import { describe, expect, it } from 'vitest';
import { completeGraph } from '@/algorithms/graphs/generate';
import { heldKarp } from '@/algorithms/graphs/heldKarp';
import { createGraphSnapshot, type GraphSpec } from '@/engine/reducers/graph';
import type { CompositeSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = (trace: Trace<'composite'>): CompositeSnapshot =>
  trace.snapshots.at(-1) ?? trace.initial;

const result = (trace: Trace<'composite'>): Record<string, unknown> => {
  const state = last(trace).auxiliary.result?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

/** The cost of every road, by label, with a missing road costing Infinity. */
function costs(spec: GraphSpec): Map<string, number> {
  const snapshot = createGraphSnapshot({ ...spec, directed: false });
  const out = new Map<string, number>();
  for (const edge of Object.values(snapshot.edges)) {
    const a = snapshot.nodes[edge.from]?.label ?? edge.from;
    const b = snapshot.nodes[edge.to]?.label ?? edge.to;
    const w = edge.weight ?? 1;
    out.set(`${a}|${b}`, w);
    out.set(`${b}|${a}`, w);
  }
  return out;
}

/**
 * The cheapest tour by trying every order of the cities after the first — the definition,
 * which is exactly what Held-Karp exists to avoid doing.
 */
function refTour(spec: GraphSpec): number {
  const snapshot = createGraphSnapshot({ ...spec, directed: false });
  const ids = Object.keys(snapshot.nodes);
  const n = ids.length;
  const cost = ids.map(() => ids.map(() => Infinity));
  for (const edge of Object.values(snapshot.edges)) {
    const a = ids.indexOf(edge.from);
    const b = ids.indexOf(edge.to);
    const w = edge.weight ?? 1;
    (cost[a] ?? [])[b] = w;
    (cost[b] ?? [])[a] = w;
  }
  let best = Infinity;
  const walk = (left: number[], at: number, total: number): void => {
    if (total >= best) return;
    if (left.length === 0) {
      best = Math.min(best, total + ((cost[at] ?? [])[0] ?? Infinity));
      return;
    }
    for (const next of left)
      walk(
        left.filter((x) => x !== next),
        next,
        total + ((cost[at] ?? [])[next] ?? Infinity),
      );
  };
  walk(
    Array.from({ length: n - 1 }, (_, i) => i + 1),
    0,
    0,
  );
  return best;
}

const seeded = (seed: number, n: number): GraphSpec => completeGraph(n, { seed, weighted: true });

describe('Travelling salesman (Held-Karp)', () => {
  it('finds the same cost as trying every order, across seeds and sizes', () => {
    for (let seed = 1; seed <= 5; seed++) {
      for (const n of [4, 5, 6, 7]) {
        const spec = seeded(seed, n);
        expect(Number(result(heldKarp.run({ graph: spec })).tour), `seed ${seed}/${n}`).toBe(
          refTour(spec),
        );
      }
    }
  });

  it('reports an order that is a real tour, and costs what it says it does', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const spec = seeded(seed, 6);
      const trace = heldKarp.run({ graph: spec });
      const order = String(result(trace).order).split(' ').filter(Boolean);
      const road = costs(spec);
      const labels = Object.values(createGraphSnapshot(spec).nodes).map((node) => node.label);

      expect(new Set(order).size, `seed ${seed}: a city twice`).toBe(order.length);
      expect([...order].sort(), `seed ${seed}: not every city`).toEqual([...labels].sort());
      expect(order[0], `seed ${seed}: should start where it ends`).toBe(labels[0]);

      let total = 0;
      for (let i = 0; i < order.length; i++) {
        const step = road.get(`${order[i] ?? ''}|${order[(i + 1) % order.length] ?? ''}`);
        expect(step, `seed ${seed}: ${String(order[i])} has no road onward`).toBeDefined();
        total += step ?? 0;
      }
      expect(total, `seed ${seed}: the order does not cost what was reported`).toBe(
        Number(result(trace).tour),
      );
    }
  });

  /**
   * The point of the method is that a subproblem is a set, not a sequence. If it ever
   * degenerated into enumerating orders the answers would stay right and only the size of
   * the trace would betray it, so the size is what this checks.
   */
  it('solves each subproblem once, so the trace grows like 2^n and not like n!', () => {
    const sizes = [5, 6, 7, 8].map((n) => heldKarp.run({ graph: seeded(3, n) }).events.length);
    for (let i = 1; i < sizes.length; i++) {
      const ratio = (sizes[i] ?? 0) / (sizes[i - 1] ?? 1);
      expect(ratio, `step ${String(i)} grew ${ratio.toFixed(1)}x`).toBeLessThan(4);
    }
    expect(sizes[sizes.length - 1] ?? 0, 'the largest trace must stay watchable').toBeLessThan(700);
  });

  it('is deterministic and references only real source lines', () => {
    const input = { graph: seeded(6, 6) };
    expect(heldKarp.run(input)).toEqual(heldKarp.run(input));
    expectValidLineReferences(heldKarp, heldKarp.run(input));
  });

  it('highlights exactly the roads of the tour it reports, and no others', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const spec = seeded(seed, 6);
      const trace = heldKarp.run({ graph: spec });
      const panel = last(trace).panels.find((p) => p.name === 'graph');
      const graph = panel?.kind === 'graph' ? panel.state : null;
      const marked = graph?.edgeHighlights.find((h) => h.style === 'path')?.ids ?? [];
      const drawn = marked
        .map((id) => {
          const edge = graph?.edges[id];
          const a = graph?.nodes[edge?.from ?? '']?.label ?? '';
          const b = graph?.nodes[edge?.to ?? '']?.label ?? '';
          return [a, b].sort().join('-');
        })
        .sort();

      const order = String(result(trace).order).split(' ').filter(Boolean);
      const wanted = order
        .map((city, i) => [city, order[(i + 1) % order.length] ?? ''].sort().join('-'))
        .sort();
      expect(drawn, `seed ${seed}`).toEqual(wanted);
    }
  });
});
