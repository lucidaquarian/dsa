import { describe, expect, it } from 'vitest';
import { generateGraphInput } from '@/algorithms/graphs/input';
import { johnson } from '@/algorithms/graphs/johnson';
import { createGraphSnapshot, nodeIds, type GraphSpec } from '@/engine/reducers/graph';
import type { GraphSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const SEEDS = Array.from({ length: 16 }, (_, i) => i + 1);
const OPTS = {
  kinds: ['dag', 'connected'] as never,
  size: { min: 4, max: 7, default: 5 },
  directed: true,
  weighted: true,
  weightRange: [-3, 9] as [number, number],
};

const graph = (seed: number): GraphSpec => generateGraphInput(seed, OPTS).graph;

const last = (trace: Trace<'graph'>): GraphSnapshot => trace.snapshots.at(-1) ?? trace.initial;

const aux = (trace: Trace<'graph'>, name: string): unknown => last(trace).auxiliary[name]?.state;

const message = (trace: Trace<'graph'>): string => {
  for (let i = trace.events.length - 1; i >= 0; i--) {
    const text = trace.events[i]?.message;
    if (typeof text === 'string') return text;
  }
  return '';
};

/**
 * All-pairs shortest paths by Floyd-Warshall, and whether a negative cycle exists. Written from
 * the definition over plain arrays: it shares no idea with Johnson's beyond the problem itself.
 */
function reference(spec: GraphSpec): { dist: Map<string, number>; negativeCycle: boolean } {
  const ids = nodeIds(createGraphSnapshot(spec));
  const d = new Map<string, number>();
  const key = (a: string, b: string) => `${a}|${b}`;
  for (const a of ids) for (const b of ids) d.set(key(a, b), a === b ? 0 : Infinity);
  for (const e of spec.edges) {
    if (e.from === e.to) continue;
    const w = spec.weighted ? (e.weight ?? 1) : 1;
    if (w < (d.get(key(e.from, e.to)) ?? Infinity)) d.set(key(e.from, e.to), w);
  }
  for (const k of ids)
    for (const a of ids)
      for (const b of ids) {
        const through = (d.get(key(a, k)) ?? Infinity) + (d.get(key(k, b)) ?? Infinity);
        if (through < (d.get(key(a, b)) ?? Infinity)) d.set(key(a, b), through);
      }
  const negativeCycle = ids.some((a) => (d.get(key(a, a)) ?? 0) < 0);
  return { dist: d, negativeCycle };
}

/** The distance rows the page reports, parsed back into a lookup. */
function reported(trace: Trace<'graph'>): Map<string, number> {
  const rows = aux(trace, 'distances');
  const out = new Map<string, number>();
  if (!Array.isArray(rows)) return out;
  for (const row of rows) {
    const [from = '', rest = ''] = String(row).split(': ');
    for (const cell of rest.split(' ')) {
      const [to = '', value = ''] = cell.split('=');
      if (to === '' || value === '') continue;
      out.set(`${from}|${to}`, value === '∞' ? Infinity : Number(value));
    }
  }
  return out;
}

/** Labels, so the reported rows (which use labels) can be compared with the reference (ids). */
function labels(spec: GraphSpec): Map<string, string> {
  const snapshot = createGraphSnapshot(spec);
  return new Map(Object.values(snapshot.nodes).map((n) => [n.id, n.label]));
}

const refused = (trace: Trace<'graph'>): boolean => message(trace).includes('negative cycle');

describe("Johnson's algorithm", () => {
  it('gives the same distances as Floyd-Warshall, for every pair', () => {
    for (const seed of SEEDS) {
      const spec = graph(seed);
      const ref = reference(spec);
      const trace = johnson.run({ graph: spec });
      if (ref.negativeCycle) continue;
      const mine = reported(trace);
      const label = labels(spec);
      for (const a of nodeIds(createGraphSnapshot(spec)))
        for (const b of nodeIds(createGraphSnapshot(spec))) {
          const want = ref.dist.get(`${a}|${b}`) ?? Infinity;
          const got = mine.get(`${label.get(a) ?? a}|${label.get(b) ?? b}`) ?? Infinity;
          expect(got, `seed ${String(seed)}: ${a}→${b}`).toBe(want);
        }
    }
  });

  it('leaves every reweighted arc non-negative', () => {
    // The property the whole algorithm exists for: Dijkstra is only allowed to run afterwards
    // because of it, so it is checked on the drawing rather than trusted from the narration.
    for (const seed of SEEDS) {
      const spec = graph(seed);
      if (reference(spec).negativeCycle) continue;
      const snapshot = last(johnson.run({ graph: spec }));
      for (const edge of Object.values(snapshot.edges))
        expect(
          edge.weight ?? 0,
          `seed ${String(seed)}: ${edge.from}→${edge.to}`,
        ).toBeGreaterThanOrEqual(0);
    }
  });

  it('gives a potential that satisfies its defining inequality', () => {
    // h(v) <= h(u) + w for every arc is exactly what makes the reweighting non-negative, and it
    // is checked against the original weights rather than against the reweighted ones.
    for (const seed of SEEDS) {
      const spec = graph(seed);
      if (reference(spec).negativeCycle) continue;
      const trace = johnson.run({ graph: spec });
      const potential = aux(trace, 'potential h');
      expect(typeof potential, `seed ${String(seed)}`).toBe('object');
      const h = potential as Record<string, number>;
      const label = labels(spec);
      for (const e of spec.edges) {
        if (e.from === e.to) continue;
        const w = e.weight ?? 1;
        const hu = h[label.get(e.from) ?? ''] ?? 0;
        const hv = h[label.get(e.to) ?? ''] ?? 0;
        expect(hv, `seed ${String(seed)}: ${e.from}→${e.to}`).toBeLessThanOrEqual(hu + w);
      }
    }
  });

  it('takes the shift back off rather than reporting the reweighted distances', () => {
    // The step that is easiest to leave out: with the shift left on, every arc is non-negative
    // and every number looks plausible, but the distances are wrong by h(start) - h(end).
    let checked = 0;
    for (const seed of SEEDS) {
      const spec = graph(seed);
      const ref = reference(spec);
      if (ref.negativeCycle) continue;
      const trace = johnson.run({ graph: spec });
      const potential = aux(trace, 'potential h') as Record<string, number>;
      const label = labels(spec);
      const ids = nodeIds(createGraphSnapshot(spec));
      const mine = reported(trace);
      for (const a of ids)
        for (const b of ids) {
          const want = ref.dist.get(`${a}|${b}`) ?? Infinity;
          if (!Number.isFinite(want)) continue;
          const shift = (potential[label.get(a) ?? ''] ?? 0) - (potential[label.get(b) ?? ''] ?? 0);
          if (shift === 0) continue;
          const got = mine.get(`${label.get(a) ?? a}|${label.get(b) ?? b}`) ?? Infinity;
          expect(got, `seed ${String(seed)}: ${a}→${b} still carries the shift`).not.toBe(
            want + shift,
          );
          checked++;
        }
    }
    expect(checked, 'some pair actually had a shift to take off').toBeGreaterThan(0);
  });

  it('refuses a graph with a negative cycle instead of answering it', () => {
    const cycle: GraphSpec = {
      directed: true,
      weighted: true,
      nodes: ['A', 'B', 'C'].map((id) => ({ id, label: id })),
      edges: [
        { from: 'A', to: 'B', weight: 1 },
        { from: 'B', to: 'C', weight: -3 },
        { from: 'C', to: 'A', weight: 1 },
      ],
    };
    expect(reference(cycle).negativeCycle).toBe(true);
    const trace = johnson.run({ graph: cycle });
    expect(refused(trace)).toBe(true);
    // And it stops there rather than going on to report distances it cannot justify.
    expect(aux(trace, 'distances')).toEqual([]);
  });

  it('answers a graph whose negative arcs form no cycle', () => {
    const fine: GraphSpec = {
      directed: true,
      weighted: true,
      nodes: ['A', 'B', 'C'].map((id) => ({ id, label: id })),
      edges: [
        { from: 'A', to: 'B', weight: 1 },
        { from: 'B', to: 'C', weight: -3 },
        { from: 'A', to: 'C', weight: 4 },
      ],
    };
    const trace = johnson.run({ graph: fine });
    expect(refused(trace)).toBe(false);
    // A→C is 1 + (−3) = −2 through B, not the 4 the direct arc costs.
    expect(reported(trace).get('A|C')).toBe(-2);
  });

  it('offers inputs that reach all three cases', () => {
    // A page whose default graphs never shift a potential, or never meet a negative cycle, would
    // pass every test above while showing only the dull half of the algorithm.
    let shifted = 0;
    let flat = 0;
    let cycles = 0;
    for (const seed of SEEDS) {
      const spec = graph(seed);
      const trace = johnson.run({ graph: spec });
      if (refused(trace)) {
        cycles++;
        continue;
      }
      const h = aux(trace, 'potential h') as Record<string, number>;
      if (Object.values(h).some((v) => v !== 0)) shifted++;
      else flat++;
    }
    expect(shifted, 'graphs where the reweighting does something').toBeGreaterThan(0);
    expect(flat, 'graphs where every potential is zero').toBeGreaterThan(0);
    expect(cycles, 'graphs the algorithm has to refuse').toBeGreaterThan(0);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3, 4]) {
      const input = { graph: graph(seed) };
      const a = johnson.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(johnson.run(input).events));
      expectValidLineReferences(johnson, a);
    }
    expectValidLineReferences(
      johnson,
      johnson.run({
        graph: {
          directed: true,
          weighted: true,
          nodes: [{ id: 'A', label: 'A' }],
          edges: [],
        },
      }),
    );
  });
});
