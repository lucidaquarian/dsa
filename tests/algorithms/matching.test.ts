import { describe, expect, it } from 'vitest';
import { bipartiteMatching } from '@/algorithms/graphs/bipartiteMatching';
import { hopcroftKarp } from '@/algorithms/graphs/hopcroftKarp';
import { bipartite } from '@/algorithms/graphs/generate';
import { konigCover } from '@/algorithms/graphs/konigCover';
import { nodeIds, type GraphSpec } from '@/engine/reducers/graph';
import type { AlgorithmMeta } from '@/engine/registry';
import type { GraphSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = (trace: Trace<'graph'>): GraphSnapshot => trace.snapshots.at(-1) ?? trace.initial;

const result = (trace: Trace<'graph'>): Record<string, unknown> => {
  const state = last(trace).auxiliary.result?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

/** Everything the trace says, in order, for assertions about the page's teaching voice. */
const messages = (trace: Trace<'graph'>): string[] =>
  trace.events.flatMap((e) => (e.message === undefined ? [] : [e.message]));

const names = (trace: Trace<'graph'>, panel: string): string[] => {
  const state = last(trace).auxiliary[panel]?.state;
  return Array.isArray(state) ? state.map((v) => String(v)) : [];
};

/** Reference maximum matching: brute force over every subset of edges. */
function refMatching(spec: GraphSpec): number {
  const edges = spec.edges;
  let best = 0;
  const walk = (i: number, used: Set<string>, size: number): void => {
    if (size + (edges.length - i) <= best) return;
    if (i === edges.length) {
      best = Math.max(best, size);
      return;
    }
    const e = edges[i];
    if (e !== undefined && !used.has(e.from) && !used.has(e.to)) {
      used.add(e.from);
      used.add(e.to);
      walk(i + 1, used, size + 1);
      used.delete(e.from);
      used.delete(e.to);
    }
    walk(i + 1, used, size);
  };
  walk(0, new Set(), 0);
  return best;
}

/** Reference minimum vertex cover: brute force over subsets of nodes, smallest first. */
function refCover(spec: GraphSpec): number {
  const ids = spec.nodes.map((n) => n.id);
  const covers = (chosen: Set<string>) =>
    spec.edges.every((e) => chosen.has(e.from) || chosen.has(e.to));
  for (let size = 0; size <= ids.length; size++) {
    const pick = (at: number, chosen: Set<string>): boolean => {
      if (chosen.size === size) return covers(chosen);
      if (at === ids.length) return false;
      const id = ids[at];
      if (id === undefined) return false;
      chosen.add(id);
      if (pick(at + 1, chosen)) return true;
      chosen.delete(id);
      return pick(at + 1, chosen);
    };
    if (pick(0, new Set())) return size;
  }
  return ids.length;
}

const seeded = (seed: number): GraphSpec => bipartite(seed, 8, { density: 0 });

describe('Bipartite matching (Kuhn)', () => {
  it('finds as many pairs as an exhaustive search does, on seeded graphs', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const spec = seeded(seed);
      const trace = bipartiteMatching.run({ graph: spec });
      expect(result(trace).size, `seed ${seed}`).toBe(refMatching(spec));
    }
  });

  it('reports pairs that are real edges and share no node', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const spec = seeded(seed);
      const trace = bipartiteMatching.run({ graph: spec });
      const snapshot = last(trace);
      const label = new Map(Object.values(snapshot.nodes).map((n) => [n.label, n.id]));
      const seen = new Set<string>();
      for (const pair of names(trace, 'pairs')) {
        const [a = '', b = ''] = pair.split('–');
        const from = label.get(a) ?? '';
        const to = label.get(b) ?? '';
        expect(
          spec.edges.some(
            (e) => (e.from === from && e.to === to) || (e.from === to && e.to === from),
          ),
          `seed ${seed}: ${pair} is not an edge`,
        ).toBe(true);
        expect(seen.has(from) || seen.has(to), `seed ${seed}: ${pair} reuses a node`).toBe(false);
        seen.add(from);
        seen.add(to);
      }
      expect(names(trace, 'pairs').length).toBe(refMatching(spec));
    }
  });
});

describe("Minimum vertex cover (König's theorem)", () => {
  it('is as small as an exhaustive search can make it, and equals the matching', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const spec = seeded(seed);
      const trace = konigCover.run({ graph: spec });
      expect(result(trace).cover, `seed ${seed}`).toBe(refCover(spec));
      expect(result(trace).matching, `seed ${seed}: the theorem`).toBe(refMatching(spec));
    }
  });

  it('reports a set that really touches every edge', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const spec = seeded(seed);
      const trace = konigCover.run({ graph: spec });
      const snapshot = last(trace);
      const label = new Map(Object.values(snapshot.nodes).map((n) => [n.label, n.id]));
      const chosen = new Set(names(trace, 'cover').map((n) => label.get(n) ?? n));
      for (const e of spec.edges)
        expect(
          chosen.has(e.from) || chosen.has(e.to),
          `seed ${seed}: ${e.from}–${e.to} is uncovered`,
        ).toBe(true);
      expect(result(trace).uncovered, `seed ${seed}: the page's own count`).toBe(0);
    }
  });
});

describe.each([
  ['Bipartite matching', bipartiteMatching],
  ['Hopcroft-Karp', hopcroftKarp],
  ['Minimum vertex cover', konigCover],
])('%s', (_name, meta: AlgorithmMeta) => {
  it('is deterministic and references only real source lines', () => {
    const input = { graph: seeded(6) };
    expect(meta.run(input)).toEqual(meta.run(input));
    expectValidLineReferences(meta, meta.run(input));
  });

  it('says so rather than guessing when the graph has an odd cycle', () => {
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
    const trace = meta.run({ graph: triangle }) as Trace<'graph'>;
    expect(result(trace).bipartite).toBe(false);
    expect(nodeIds(last(trace)).length).toBe(3);
  });
});

describe('the final picture', () => {
  it('keeps no colouring from the walk that found the answer', () => {
    const trace = konigCover.run({ graph: seeded(10) });
    const snapshot = last(trace);
    for (const style of ['active', 'visited', 'error', 'muted'] as const) {
      const group = snapshot.highlights.find((h) => h.style === style);
      expect(group?.ids ?? [], `${style} outlived its step`).toEqual([]);
    }
    const compare = snapshot.edgeHighlights.find((h) => h.style === 'compare');
    expect(compare?.ids ?? [], 'the walk left an edge coloured').toEqual([]);
  });
});

describe('Hopcroft-Karp', () => {
  it('finds as many pairs as an exhaustive search does, on seeded graphs', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const spec = seeded(seed);
      const trace = hopcroftKarp.run({ graph: spec });
      expect(result(trace).size, `seed ${seed}`).toBe(refMatching(spec));
    }
  });

  it('agrees with Kuhn on the size of the matching, over many graphs', () => {
    const disagreements: string[] = [];
    for (let seed = 1; seed <= 30; seed++)
      for (const n of [6, 8, 10, 12]) {
        const spec = bipartite(seed, n, { density: 0 });
        const fast = result(hopcroftKarp.run({ graph: spec })).size;
        const slow = result(bipartiteMatching.run({ graph: spec })).size;
        if (fast !== slow)
          disagreements.push(`${String(seed)}/${String(n)}: ${String(fast)} vs ${String(slow)}`);
      }
    expect(disagreements).toEqual([]);
  });

  it('reports pairs that are real edges and share no node', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const spec = seeded(seed);
      const trace = hopcroftKarp.run({ graph: spec });
      const snapshot = last(trace);
      const label = new Map(Object.values(snapshot.nodes).map((n) => [n.label, n.id]));
      const seen = new Set<string>();
      for (const pair of names(trace, 'pairs')) {
        const [a = '', b = ''] = pair.split('–');
        const from = label.get(a) ?? '';
        const to = label.get(b) ?? '';
        expect(
          spec.edges.some(
            (e) => (e.from === from && e.to === to) || (e.from === to && e.to === from),
          ),
          `seed ${seed}: ${pair} is not an edge`,
        ).toBe(true);
        expect(seen.has(from) || seen.has(to), `seed ${seed}: ${pair} reuses a node`).toBe(false);
        seen.add(from);
        seen.add(to);
      }
    }
  });

  /**
   * The phase count is the whole reason this algorithm exists: it must not degenerate into
   * one phase per pair, which is what Kuhn does.
   */
  it('uses far fewer phases than there are pairs', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const spec = bipartite(seed, 12, { density: 0 });
      const trace = hopcroftKarp.run({ graph: spec });
      const state = last(trace).auxiliary.progress?.state;
      const phases =
        typeof state === 'object' && state !== null
          ? Number((state as Record<string, unknown>).phase)
          : NaN;
      const size = Number(result(trace).size);
      expect(
        phases,
        `seed ${seed}: ${String(phases)} phases for ${String(size)} pairs`,
      ).toBeLessThan(Math.max(2, size));
    }
  });

  it('clears the layer numbers it wrote on the nodes', () => {
    const snapshot = last(hopcroftKarp.run({ graph: seeded(3) }));
    for (const node of Object.values(snapshot.nodes))
      expect(node.meta.layer ?? null, `${node.label} kept a layer`).toBeNull();
  });

  /**
   * The sweep's `goal` counts layers of left nodes, not edges. A path spanning k layers
   * crosses an unmatched and a matched edge per layer and then one last unmatched edge, so
   * it is 2k - 1 edges long. Narrating `goal` as the length halves it: these two graphs
   * print paths of 3 and 9 edges, which the bug reported as 2 and 5.
   */
  it('narrates the real edge count of the paths it claims', () => {
    const cases: [GraphSpec, string, string][] = [
      [bipartite(1, 8, { density: 0 }), 'the path is 3 edges long', 'disjoint path of 3 edges,'],
      [bipartite(8, 10, { density: 0 }), 'the path is 9 edges long', 'disjoint path of 9 edges,'],
    ];
    for (const [spec, discovery, summary] of cases) {
      const said = messages(hopcroftKarp.run({ graph: spec }));
      expect(
        said.some((m) => m.includes(discovery)),
        discovery,
      ).toBe(true);
      expect(
        said.some((m) => m.includes(summary)),
        summary,
      ).toBe(true);
    }
  });

  /**
   * The length the page prints is checked against the walk it narrated rather than against
   * any internal count: a path of L edges is taken in (L + 1) / 2 steps, one for the free
   * right node at the end and one for each matched edge stepped back over. L must also be
   * odd, as an augmenting path's always is.
   */
  it('prints lengths that match the walks it narrates, and never an even one', () => {
    for (let seed = 1; seed <= 10; seed++)
      for (const n of [8, 10, 12]) {
        const said = messages(hopcroftKarp.run({ graph: bipartite(seed, n, { density: 0 }) }));
        let steps = 0;
        for (const m of said) {
          if (/^[A-Z] (?:takes the free|moved along)/.test(m)) steps++;
          const claimed = /^Phase \d+ claimed (\d+) disjoint paths? of (\d+) edge/.exec(m);
          if (claimed === null) continue;
          const paths = Number(claimed[1] ?? '');
          const edges = Number(claimed[2] ?? '');
          const where = `seed ${String(seed)}/${String(n)}: ${m}`;
          expect(edges % 2, where).toBe(1);
          if (paths > 0) expect(steps, where).toBe(paths * ((edges + 1) / 2));
          steps = 0;
        }
      }
  });
});
