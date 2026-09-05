import { describe, expect, it } from 'vitest';
import { dinic } from '@/algorithms/graphs/dinic';
import { edmondsKarp } from '@/algorithms/graphs/edmondsKarp';
import { fordFulkerson } from '@/algorithms/graphs/fordFulkerson';
import { flowNetwork } from '@/algorithms/graphs/generate';
import { minCostMaxFlow } from '@/algorithms/graphs/minCostMaxFlow';
import { minCut } from '@/algorithms/graphs/minCut';
import { createGraphSnapshot, nodeIds, type GraphSpec } from '@/engine/reducers/graph';
import type { AlgorithmMeta } from '@/engine/registry';
import type { GraphSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = (trace: Trace<'graph'>): GraphSnapshot => trace.snapshots.at(-1) ?? trace.initial;

/**
 * Reference max flow: breadth-first augmenting over plain maps, written from the
 * definition rather than shared with the algorithms under test.
 */
function refMaxFlow(spec: GraphSpec): number {
  const ids = spec.nodes.map((n) => n.id);
  const s = ids[0] ?? '';
  const t = ids[ids.length - 1] ?? '';
  const cap = new Map<string, number>();
  for (const e of spec.edges) {
    if (e.from === e.to) continue;
    const key = `${e.from}|${e.to}`;
    cap.set(key, (cap.get(key) ?? 0) + (spec.weighted ? (e.weight ?? 1) : 1));
  }
  const left = (a: string, b: string) => cap.get(`${a}|${b}`) ?? 0;
  let total = 0;
  for (;;) {
    const prev = new Map<string, string>();
    const queue = [s];
    const seen = new Set([s]);
    while (queue.length > 0) {
      const u = queue.shift() ?? '';
      for (const v of ids) {
        if (seen.has(v) || left(u, v) <= 0) continue;
        seen.add(v);
        prev.set(v, u);
        queue.push(v);
      }
    }
    if (!seen.has(t)) return total;
    let spare = Infinity;
    for (let v = t; v !== s;) {
      const u = prev.get(v) ?? '';
      spare = Math.min(spare, left(u, v));
      v = u;
    }
    for (let v = t; v !== s;) {
      const u = prev.get(v) ?? '';
      cap.set(`${u}|${v}`, left(u, v) - spare);
      cap.set(`${v}|${u}`, left(v, u) + spare);
      v = u;
    }
    total += spare;
  }
}

/** Original capacity per ordered pair, summing parallel edges as the algorithms do. */
function capacities(spec: GraphSpec): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of spec.edges) {
    if (e.from === e.to) continue;
    const key = `${e.from}|${e.to}`;
    out.set(key, (out.get(key) ?? 0) + (spec.weighted ? (e.weight ?? 1) : 1));
  }
  return out;
}

/**
 * The flow the trace ended on, read off the residual arcs in the final snapshot:
 * an arc that started with capacity `c` and has `left` spare is carrying `c - left`.
 */
function flowOf(spec: GraphSpec, trace: Trace<'graph'>): Map<string, number> {
  const snapshot = last(trace);
  const cap = capacities(spec);
  const out = new Map<string, number>();
  for (const edge of Object.values(snapshot.edges)) {
    const key = `${edge.from}|${edge.to}`;
    const c = cap.get(key) ?? 0;
    if (c > 0) out.set(key, c - (edge.weight ?? 0));
  }
  return out;
}

/** Every rule a flow has to obey, checked against the network it was computed on. */
function violations(spec: GraphSpec, flow: Map<string, number>): string[] {
  const problems: string[] = [];
  const cap = capacities(spec);
  const ids = nodeIds(createGraphSnapshot(spec));
  const s = ids[0] ?? '';
  const t = ids[ids.length - 1] ?? '';
  for (const [key, f] of flow) {
    const c = cap.get(key) ?? 0;
    if (f < 0) problems.push(`${key} carries ${String(f)}, which is negative`);
    if (f > c) problems.push(`${key} carries ${String(f)} of ${String(c)}`);
  }
  for (const node of ids) {
    if (node === s || node === t) continue;
    let net = 0;
    for (const [key, f] of flow) {
      const [from = '', to = ''] = key.split('|');
      if (from === node) net -= f;
      if (to === node) net += f;
    }
    if (net !== 0) problems.push(`${node} keeps ${String(net)}`);
  }
  return problems;
}

/** What the trace says the total is, from the auxiliary table it fills in. */
function reportedTotal(trace: Trace<'graph'>): number {
  const state = last(trace).auxiliary.flow?.state;
  if (typeof state !== 'object' || state === null) return NaN;
  return Number((state as Record<string, unknown>).total);
}

const value = (spec: GraphSpec, flow: Map<string, number>): number => {
  const s = nodeIds(createGraphSnapshot(spec))[0] ?? '';
  let out = 0;
  for (const [key, f] of flow) {
    const [from = '', to = ''] = key.split('|');
    if (from === s) out += f;
    if (to === s) out -= f;
  }
  return out;
};

describe.each([
  ['Ford-Fulkerson', fordFulkerson],
  ['Edmonds-Karp', edmondsKarp],
  ['Dinic', dinic],
  ['Minimum cut', minCut],
  ['Min-cost max flow', minCostMaxFlow],
])('%s', (_name, meta: AlgorithmMeta) => {
  it('sends as much as an independent reference does, on seeded networks', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const spec = flowNetwork(seed, 7);
      const trace = meta.run({ graph: spec }) as Trace<'graph'>;
      const flow = flowOf(spec, trace);
      expect(value(spec, flow), `seed ${seed}`).toBe(refMaxFlow(spec));
      expect(reportedTotal(trace), `seed ${seed} reported total`).toBe(refMaxFlow(spec));
    }
  });

  it('respects every capacity and lets no node keep anything', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const spec = flowNetwork(seed, 7);
      const trace = meta.run({ graph: spec }) as Trace<'graph'>;
      expect(violations(spec, flowOf(spec, trace)), `seed ${seed}`).toEqual([]);
    }
  });

  it('is deterministic and references only real source lines', () => {
    const input = { graph: flowNetwork(6, 7) };
    expect(meta.run(input)).toEqual(meta.run(input));
    expectValidLineReferences(meta, meta.run(input));
  });
});

describe('Minimum cut', () => {
  it('reports a cut whose capacity is the maximum flow, and which really separates the two', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const spec = flowNetwork(seed, 7);
      const trace = minCut.run({ graph: spec });
      const snapshot = last(trace);
      const state = snapshot.auxiliary.flow?.state;
      const cutCapacity =
        typeof state === 'object' && state !== null
          ? Number((state as Record<string, unknown>).cut)
          : NaN;
      expect(cutCapacity, `seed ${seed} cut capacity`).toBe(refMaxFlow(spec));

      // removing the reported arcs must leave the sink unreachable from the source
      const names = snapshot.auxiliary.cut?.state;
      const cut = new Set(Array.isArray(names) ? names.map((n) => String(n)) : []);
      const label = new Map(Object.values(snapshot.nodes).map((n) => [n.id, n.label]));
      const ids = nodeIds(snapshot);
      const s = ids[0] ?? '';
      const t = ids[ids.length - 1] ?? '';
      const seen = new Set([s]);
      const stack = [s];
      while (stack.length > 0) {
        const u = stack.pop() ?? '';
        for (const e of Object.values(snapshot.edges)) {
          if (e.from !== u || (capacities(spec).get(`${e.from}|${e.to}`) ?? 0) === 0) continue;
          const arc = `${label.get(e.from) ?? ''}→${label.get(e.to) ?? ''}`;
          if (cut.has(arc) || seen.has(e.to)) continue;
          seen.add(e.to);
          stack.push(e.to);
        }
      }
      expect(seen.has(t), `seed ${seed}: the cut does not separate them`).toBe(false);
    }
  });
});

describe('Dinic', () => {
  /** The phase counter the page fills in, which is the claim the level graph exists to support. */
  const phaseCount = (trace: Trace<'graph'>): number => {
    const state = last(trace).auxiliary.phases?.state;
    if (typeof state !== 'object' || state === null) return NaN;
    return Number((state as Record<string, unknown>).phase);
  };

  /** Every "sink at level" the run reported, in order, read off its own auxiliary panel. */
  const sinkLevels = (trace: Trace<'graph'>): number[] => {
    const seen: number[] = [];
    for (const snapshot of trace.snapshots) {
      const state = snapshot.auxiliary.phases?.state;
      if (typeof state !== 'object' || state === null) continue;
      const level = (state as Record<string, unknown>)['sink at level'];
      if (typeof level !== 'number') continue;
      if (seen[seen.length - 1] !== level) seen.push(level);
    }
    return seen;
  };

  it('agrees with Edmonds-Karp on the same networks, not merely with the reference', () => {
    // Two algorithms and one reference: a bug shared by the page and the reference would have to
    // be shared by a third, independently written augmenting search as well.
    for (let seed = 1; seed <= 8; seed++) {
      const spec = flowNetwork(seed, 7);
      const mine = flowOf(spec, dinic.run({ graph: spec }));
      const theirs = flowOf(spec, edmondsKarp.run({ graph: spec }));
      expect(value(spec, mine), `seed ${seed}`).toBe(value(spec, theirs));
    }
  });

  it('needs fewer phases than there are nodes', () => {
    // The bound the level graph buys: each phase leaves the sink strictly further from the
    // source, and it cannot get further than V - 1 arcs away, so the phases cannot run away.
    for (let seed = 1; seed <= 8; seed++) {
      const spec = flowNetwork(seed, 7);
      const trace = dinic.run({ graph: spec });
      expect(phaseCount(trace), `seed ${seed}`).toBeLessThanOrEqual(spec.nodes.length);
      expect(phaseCount(trace)).toBeGreaterThan(0);
    }
  });

  it('pushes the sink further away with every phase', () => {
    // The reason the phase count is bounded, checked rather than assumed: if a phase left the
    // sink at the same distance, the blocking flow was not blocking and the bound would not hold.
    for (let seed = 1; seed <= 8; seed++) {
      const levels = sinkLevels(dinic.run({ graph: spec(seed) }));
      for (let i = 1; i < levels.length; i++)
        expect(levels[i], `seed ${seed}: level ${i} did not grow`).toBeGreaterThan(
          levels[i - 1] ?? 0,
        );
    }
  });

  it('strikes a dead end off once and never walks into it again', () => {
    // The optimisation that separates Dinic from a plain depth-first search inside each phase.
    // Without it the answer is still right, only slower — so it has to be checked as work done:
    // every dead-end report must be a different node, or the same one was walked into twice.
    for (let seed = 1; seed <= 8; seed++) {
      for (const snapshot of dinic.run({ graph: spec(seed) }).snapshots) {
        const state = snapshot.auxiliary.phases?.state;
        if (typeof state !== 'object' || state === null) continue;
        const reports = Number((state as Record<string, unknown>)['dead-end reports']);
        const nodes = Number((state as Record<string, unknown>)['nodes struck off']);
        expect(reports, `seed ${seed}: a dead end was reported twice`).toBe(nodes);
      }
    }
  });

  it('stops because the sink is unreachable, not because it ran out of patience', () => {
    // The page caps its phases so a pathological network cannot produce an unusable trace. That
    // cap must never be what ends a run on the inputs it actually offers.
    for (let seed = 1; seed <= 8; seed++) {
      const trace = dinic.run({ graph: spec(seed) });
      const closing = [...trace.events]
        .reverse()
        .map((event) => event.message)
        .find((text): text is string => typeof text === 'string');
      expect(closing, `seed ${seed}`).toContain('Maximum flow');
      expect(phaseCount(trace)).toBeLessThan(20);
    }
  });
});

const spec = (seed: number) => flowNetwork(seed, 7);
