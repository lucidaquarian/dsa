import { describe, expect, it } from 'vitest';
import { explainers } from '@content/index';
import { articulationPoints } from '@/algorithms/graphs/articulationPoints';
import { biconnectedComponents } from '@/algorithms/graphs/biconnectedComponents';
import { bronKerbosch } from '@/algorithms/graphs/bronKerbosch';
import { flowNetwork } from '@/algorithms/graphs/generate';
import { costsOf, minCostMaxFlow } from '@/algorithms/graphs/minCostMaxFlow';
import { formulaOf, twoSat, type TwoSatFormula } from '@/algorithms/graphs/twoSat';
import { describeSnapshot } from '@/engine/describe';
import { createGraphSnapshot, nodeIds, type GraphSpec } from '@/engine/reducers/graph';
import type { AlgorithmMeta } from '@/engine/registry';
import type { GraphSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const SEEDS = [1, 2, 3, 4, 5, 6];

const last = (trace: Trace<'graph'>): GraphSnapshot => trace.snapshots.at(-1) ?? trace.initial;

const auxState = (trace: Trace<'graph'>, name: string): unknown =>
  last(trace).auxiliary[name]?.state;

const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

/** One field of an auxiliary map, as text — the panels hold strings and numbers only. */
const text = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
};

// ---------------------------------------------------------------------------
// Catalogue-wide invariants, replicated here because the engine suite only sees
// a page once it is registered.
// ---------------------------------------------------------------------------

const PLURALS = [
  'arcs',
  'blocks',
  'calls',
  'clauses',
  'cliques',
  'components',
  'edges',
  'nodes',
  'paths',
  'steps',
  'units',
  'values',
  'variables',
];
const singularPlural = new RegExp(`\\b1 (${PLURALS.join('|')})\\b`);

function expectPageInvariants(meta: AlgorithmMeta, seeds: number[]): void {
  for (const seed of seeds) {
    const input = meta.generateInput(seed);
    const trace = meta.run(input) as Trace<'graph'>;
    expectValidLineReferences(meta, trace);
    expect(meta.run(input), `${meta.id} seed ${seed} is deterministic`).toEqual(trace);

    for (const event of trace.events) {
      const message = event.message;
      if (message === undefined) continue;
      expect(singularPlural.test(message), `${meta.id} seed ${seed}: ${message}`).toBe(false);
      expect(message, `${meta.id} seed ${seed}`).not.toMatch(/undefined|NaN/);
    }

    for (const snapshot of [trace.initial, last(trace)]) {
      const text = describeSnapshot('graph', snapshot);
      expect(text.length, meta.id).toBeGreaterThan(0);
      expect(text.endsWith('.'), `${meta.id}: ${text}`).toBe(true);
      expect(text, meta.id).not.toMatch(/undefined|NaN/);
    }
    expect(
      describeSnapshot('graph', last(trace)),
      `${meta.id} seed ${seed} says the same thing at both ends`,
    ).not.toBe(describeSnapshot('graph', trace.initial));

    // A meta label sits beside its node; two long ones on neighbouring nodes overlap.
    for (const snapshot of [trace.initial, ...trace.snapshots]) {
      for (const node of Object.values(snapshot.nodes)) {
        for (const [key, value] of Object.entries(node.meta)) {
          expect(
            String(value).length,
            `${meta.id} meta ${node.label} ${key}=${String(value)}`,
          ).toBeLessThanOrEqual(4);
        }
      }
    }
  }
}

describe.each([
  ['2-SAT', twoSat],
  ['Biconnected components', biconnectedComponents],
  ['Bron-Kerbosch', bronKerbosch],
  ['Min-cost max flow', minCostMaxFlow],
])('%s', (_name, meta: AlgorithmMeta) => {
  it('references real lines, stays deterministic, and keeps the catalogue invariants', () => {
    expectPageInvariants(meta, SEEDS);
  });
});

// ---------------------------------------------------------------------------
// 2-SAT
// ---------------------------------------------------------------------------

/** A literal's value under an assignment, written from the definition. */
const holds = (literal: number, value: boolean[]): boolean =>
  literal > 0 ? (value[literal - 1] ?? false) : !(value[-literal - 1] ?? false);

/** Every assignment tried in turn: the reference the page is checked against. */
function bruteForceTwoSat(formula: TwoSatFormula): boolean[] | null {
  for (let mask = 0; mask < 1 << formula.vars; mask++) {
    const value = Array.from({ length: formula.vars }, (_, i) => ((mask >> i) & 1) === 1);
    if (formula.clauses.every(([a, b]) => holds(a, value) || holds(b, value))) return value;
  }
  return null;
}

/** How the page names a literal, restated here rather than imported. */
const literalName = (literal: number): string =>
  literal > 0 ? `x${String(literal)}` : `!x${String(-literal)}`;

function twoSatResult(trace: Trace<'graph'>): { verdict: string; assignment: string } {
  const state = record(auxState(trace, 'result'));
  return { verdict: text(state.verdict), assignment: text(state.assignment) };
}

/** The assignment the page reports, read back off `x1=T x2=F ...`. */
function reportedValues(trace: Trace<'graph'>): boolean[] {
  return twoSatResult(trace)
    .assignment.split(' ')
    .filter(Boolean)
    .map((part) => part.endsWith('=T'));
}

describe('2-SAT', () => {
  it('agrees with brute force on satisfiability, and reaches both answers', () => {
    const verdicts = new Set<string>();
    for (const seed of SEEDS) {
      const input = twoSat.generateInput(seed);
      const formula = formulaOf(input);
      const trace = twoSat.run(input);
      const expected = bruteForceTwoSat(formula);
      const { verdict } = twoSatResult(trace);
      verdicts.add(verdict);
      expect(verdict, `seed ${String(seed)}`).toBe(
        expected === null ? 'unsatisfiable' : 'satisfiable',
      );
    }
    expect([...verdicts].sort()).toEqual(['satisfiable', 'unsatisfiable']);
  });

  it('reports an assignment that really satisfies every clause', () => {
    for (const seed of SEEDS) {
      const input = twoSat.generateInput(seed);
      const formula = formulaOf(input);
      const trace = twoSat.run(input);
      if (twoSatResult(trace).verdict !== 'satisfiable') continue;
      const value = reportedValues(trace);
      expect(value, `seed ${String(seed)} assignment length`).toHaveLength(formula.vars);
      for (const [a, b] of formula.clauses)
        expect(
          holds(a, value) || holds(b, value),
          `seed ${String(seed)}: ${literalName(a)} or ${literalName(b)} is unsatisfied`,
        ).toBe(true);
    }
  });

  it('draws both implications of every clause, not just one', () => {
    // Half a clause still leaves many instances with the right answer, so the graph itself
    // has to be checked: a clause is two arcs, and the page must draw both of them.
    for (const seed of SEEDS) {
      const input = twoSat.generateInput(seed);
      const formula = formulaOf(input);
      const snapshot = last(twoSat.run(input));
      const label = (id: string): string => snapshot.nodes[id]?.label ?? id;
      const arcs = new Set(
        Object.values(snapshot.edges).map((e) => `${label(e.from)}>${label(e.to)}`),
      );
      for (const [a, b] of formula.clauses) {
        expect(
          arcs,
          `seed ${String(seed)}: missing ${literalName(-a)} to ${literalName(b)}`,
        ).toContain(`${literalName(-a)}>${literalName(b)}`);
        expect(
          arcs,
          `seed ${String(seed)}: missing ${literalName(-b)} to ${literalName(a)}`,
        ).toContain(`${literalName(-b)}>${literalName(a)}`);
      }
      expect(Object.keys(snapshot.nodes)).toHaveLength(2 * formula.vars);
    }
  });
});

// ---------------------------------------------------------------------------
// Biconnected components
// ---------------------------------------------------------------------------

/** Connected components of an undirected edge list, optionally with one node removed. */
function pieces(nodes: string[], edges: [string, string][], without: string | null): number {
  const live = nodes.filter((id) => id !== without);
  const near = new Map<string, string[]>(live.map((id) => [id, []]));
  for (const [a, b] of edges) {
    if (a === without || b === without) continue;
    near.get(a)?.push(b);
    near.get(b)?.push(a);
  }
  const seen = new Set<string>();
  let count = 0;
  for (const id of live) {
    if (seen.has(id)) continue;
    count += 1;
    const stack = [id];
    seen.add(id);
    while (stack.length > 0) {
      const u = stack.pop();
      if (u === undefined) continue;
      for (const v of near.get(u) ?? []) {
        if (seen.has(v)) continue;
        seen.add(v);
        stack.push(v);
      }
    }
  }
  return count;
}

/** Cut vertices straight from the definition: removing one leaves more pieces behind. */
function refCutVertices(nodes: string[], edges: [string, string][]): string[] {
  const base = pieces(nodes, edges, null);
  return nodes.filter((id) => pieces(nodes, edges, id) > base).sort();
}

/** The graph as label pairs, which identify an edge as long as no pair is joined twice. */
function labelEdges(spec: GraphSpec): { nodes: string[]; edges: [string, string][] } {
  const snapshot = createGraphSnapshot(spec);
  const label = (id: string): string => snapshot.nodes[id]?.label ?? id;
  return {
    nodes: nodeIds(snapshot).map(label),
    edges: spec.edges.map((e) => [label(e.from), label(e.to)] as [string, string]),
  };
}

const edgeKey = (a: string, b: string): string => [a, b].sort().join('|');

/** The last thing the page says to the reader, once the search and the summary are done. */
function closingSentence(trace: Trace<'graph'>): string {
  for (const event of [...trace.events].reverse())
    if (event.message !== undefined) return event.message;
  return '';
}

/** The blocks the page reports, each as a list of label pairs. */
function reportedBlocks(trace: Trace<'graph'>): [string, string][][] {
  const state = auxState(trace, 'blocks');
  const rows = Array.isArray(state) ? state.map((row) => String(row)) : [];
  return rows.map((row) =>
    row
      .split(' ')
      .filter(Boolean)
      .map((pair) => {
        const [a = '', b = ''] = pair.split('–');
        return [a, b] as [string, string];
      }),
  );
}

describe('Biconnected components', () => {
  it('splits the edges into blocks with none missed and none counted twice', () => {
    for (const seed of SEEDS) {
      const input = biconnectedComponents.generateInput(seed);
      const graph = labelEdges(input.graph);
      const blocks = reportedBlocks(biconnectedComponents.run(input));
      const seen = blocks.flatMap((block) => block.map(([a, b]) => edgeKey(a, b)));
      expect(seen.length, `seed ${String(seed)}: an edge was reported twice`).toBe(
        new Set(seen).size,
      );
      expect([...seen].sort(), `seed ${String(seed)}: the blocks are not a partition`).toEqual(
        graph.edges.map(([a, b]) => edgeKey(a, b)).sort(),
      );
    }
  });

  it('leaves no cut vertex inside a block of two edges or more', () => {
    // The defining property: within one block every edge lies on a cycle with every other, so
    // nothing inside it can be a single point of failure.
    for (const seed of SEEDS) {
      const input = biconnectedComponents.generateInput(seed);
      for (const block of reportedBlocks(biconnectedComponents.run(input))) {
        if (block.length < 2) continue;
        const inside = [...new Set(block.flat())];
        expect(refCutVertices(inside, block), `seed ${String(seed)} inside a block`).toEqual([]);
      }
    }
  });

  it('puts a node in more than one block exactly when it is an articulation point', () => {
    for (const seed of SEEDS) {
      const input = biconnectedComponents.generateInput(seed);
      const graph = labelEdges(input.graph);
      const blocks = reportedBlocks(biconnectedComponents.run(input));
      const count = new Map<string, number>();
      for (const block of blocks)
        for (const id of new Set(block.flat())) count.set(id, (count.get(id) ?? 0) + 1);
      const shared = [...count.entries()]
        .filter(([, n]) => n > 1)
        .map(([id]) => id)
        .sort();
      expect(shared, `seed ${String(seed)} against the definition`).toEqual(
        refCutVertices(graph.nodes, graph.edges),
      );

      // And against the page that computes them directly, on the same graph.
      const theirs = articulationPoints.run(articulationPoints.generateInput(seed));
      const reported = auxState(theirs, 'cut vertices');
      const names = (Array.isArray(reported) ? reported.map((n) => String(n)) : []).sort();
      expect(names, `seed ${String(seed)} against the articulation-points page`).toEqual(shared);
    }
  });

  it('shows the block count for every node once the search is over', () => {
    for (const seed of SEEDS) {
      const input = biconnectedComponents.generateInput(seed);
      const trace = biconnectedComponents.run(input);
      const blocks = reportedBlocks(trace);
      for (const node of Object.values(last(trace).nodes)) {
        const inBlocks = blocks.filter((block) => block.flat().includes(node.label)).length;
        expect(node.meta.b, `seed ${String(seed)}: ${node.label}`).toBe(inBlocks);
      }
    }
  });

  it('reads the shared nodes off the blocks without claiming the graph is a single block', () => {
    // Blocks that share no node mean no cut vertex, but they do not mean there is only one
    // block: the disconnected seeds finish with two or three blocks that meet nowhere. The
    // closing sentence has to say the first without asserting the second.
    const singular = /\b(?:is|are|as) (?:one|a single) block\b/;
    const counts = new Set<number>();
    for (const seed of [...SEEDS, 8, 13, 18, 23]) {
      const input = biconnectedComponents.generateInput(seed);
      const graph = labelEdges(input.graph);
      const trace = biconnectedComponents.run(input);
      const blocks = reportedBlocks(trace);
      const closing = closingSentence(trace);
      counts.add(blocks.length);

      const cuts = refCutVertices(graph.nodes, graph.edges);
      if (cuts.length > 0) {
        expect(closing, `seed ${String(seed)} should name its cut vertices`).toContain(
          `${cuts.join(', ')} sit in more than one block`,
        );
        continue;
      }
      expect(closing, `seed ${String(seed)}: ${closing}`).toMatch(/\bno\b.*\bcut vertex\b/i);
      if (blocks.length > 1)
        expect(
          closing,
          `seed ${String(seed)} reported ${String(blocks.length)} blocks: ${closing}`,
        ).not.toMatch(singular);
    }
    expect(
      [...counts].some((n) => n > 1),
      'no seed here has several blocks',
    ).toBe(true);
    expect(counts.has(1), 'no seed here is a single block').toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Bron-Kerbosch
// ---------------------------------------------------------------------------

function adjacencyOf(spec: GraphSpec): { ids: string[]; near: Map<string, Set<string>> } {
  const snapshot = createGraphSnapshot(spec);
  const ids = nodeIds(snapshot);
  const near = new Map<string, Set<string>>(ids.map((id) => [id, new Set<string>()]));
  for (const e of spec.edges) {
    if (e.from === e.to) continue;
    near.get(e.from)?.add(e.to);
    near.get(e.to)?.add(e.from);
  }
  return { ids, near };
}

/** Every subset tried in turn: a clique that nothing can be added to is maximal. */
function bruteForceMaximalCliques(ids: string[], near: Map<string, Set<string>>): string[][] {
  const isClique = (set: string[]): boolean =>
    set.every((a, i) => set.slice(i + 1).every((b) => near.get(a)?.has(b) ?? false));
  const out: string[][] = [];
  for (let mask = 0; mask < 1 << ids.length; mask++) {
    const set = ids.filter((_, i) => ((mask >> i) & 1) === 1);
    if (set.length === 0 || !isClique(set)) continue;
    const extendable = ids.some((v) => !set.includes(v) && set.every((u) => near.get(v)?.has(u)));
    if (!extendable) out.push(set);
  }
  return out;
}

/**
 * The recursion count, written from the description rather than shared with the page: candidates
 * in node order, and with the pivot the member of P or X neighbouring the most of P, ties to the
 * earlier node.
 */
function refCalls(ids: string[], near: Map<string, Set<string>>, pivoting: boolean): number {
  let calls = 0;
  const walk = (p: Set<string>, x: Set<string>): void => {
    calls += 1;
    if (p.size === 0 && x.size === 0) return;
    let candidates = ids.filter((id) => p.has(id));
    if (pivoting) {
      let pivot = '';
      let covered = -1;
      for (const u of ids) {
        if (!p.has(u) && !x.has(u)) continue;
        const n = [...p].filter((v) => near.get(u)?.has(v) ?? false).length;
        if (n > covered) {
          covered = n;
          pivot = u;
        }
      }
      candidates = candidates.filter((v) => !(near.get(pivot)?.has(v) ?? false));
    }
    for (const v of candidates) {
      const nb = near.get(v) ?? new Set<string>();
      walk(new Set([...p].filter((u) => nb.has(u))), new Set([...x].filter((u) => nb.has(u))));
      p.delete(v);
      x.add(v);
    }
  };
  walk(new Set(ids), new Set<string>());
  return calls;
}

const sortedCliques = (cliques: string[][]): string =>
  cliques
    .map((c) => [...c].sort().join(''))
    .sort()
    .join('|');

function reportedCliques(trace: Trace<'graph'>): string[][] {
  const listed = text(record(auxState(trace, 'work')).cliques);
  if (listed === '—' || listed === '') return [];
  return listed.split(', ').map((group) => group.split(' ').filter(Boolean));
}

const reportedCalls = (trace: Trace<'graph'>, key: string): number =>
  Number(record(auxState(trace, 'work'))[key]);

/**
 * Hand-made, because no seed in SEEDS reaches the case: at Call 9 (R = {C}, P = {D E}, X = {B})
 * the pivot is B, drawn from X, and the clique {C E D} found beneath that call leaves B out while
 * holding both of B's neighbours. That is the shape the pivot lemma has to survive.
 */
const PIVOT_SPLIT: GraphSpec = {
  directed: false,
  weighted: false,
  nodes: [
    { id: 'n0', label: 'A' },
    { id: 'n1', label: 'B' },
    { id: 'n2', label: 'C' },
    { id: 'n3', label: 'D' },
    { id: 'n4', label: 'E' },
    { id: 'n5', label: 'F' },
    { id: 'n6', label: 'G' },
  ],
  edges: [
    { from: 'n0', to: 'n4' },
    { from: 'n0', to: 'n5' },
    { from: 'n0', to: 'n6' },
    { from: 'n1', to: 'n2' },
    { from: 'n1', to: 'n3' },
    { from: 'n2', to: 'n3' },
    { from: 'n2', to: 'n4' },
    { from: 'n3', to: 'n4' },
  ],
};

/** One call of the recursion, kept so the pivot line can be checked against what it found. */
interface PivotCall {
  pool: string[];
  pivot: string | null;
  branch: string[];
  cliques: string[][];
}

/**
 * The search walked a second time from the definition rather than shared with the page: the pivot
 * is the member of P or X neighbouring the most of P, ties to the earlier node; the branch set is
 * P minus the pivot's neighbours; and each call keeps the maximal cliques found beneath it. Calls
 * come back in the order the page makes them, so the page's call n is the entry at index n - 1.
 */
function pivotCalls(ids: string[], near: Map<string, Set<string>>): PivotCall[] {
  const calls: PivotCall[] = [];
  const walk = (r: string[], p: Set<string>, x: Set<string>): string[][] => {
    const call: PivotCall = {
      pool: ids.filter((id) => p.has(id)),
      pivot: null,
      branch: [],
      cliques: [],
    };
    calls.push(call);
    if (p.size === 0 && x.size === 0) {
      call.cliques.push([...r]);
      return call.cliques;
    }
    let covered = -1;
    for (const u of ids) {
      if (!p.has(u) && !x.has(u)) continue;
      const n = [...p].filter((v) => near.get(u)?.has(v) ?? false).length;
      if (n > covered) {
        covered = n;
        call.pivot = u;
      }
    }
    const pivotNear = near.get(call.pivot ?? '') ?? new Set<string>();
    call.branch = ids.filter((v) => p.has(v) && !pivotNear.has(v));
    for (const v of call.branch) {
      const nb = near.get(v) ?? new Set<string>();
      call.cliques.push(
        ...walk(
          [...r, v],
          new Set([...p].filter((u) => nb.has(u))),
          new Set([...x].filter((u) => nb.has(u))),
        ),
      );
      p.delete(v);
      x.add(v);
    }
    return call.cliques;
  };
  walk([], new Set(ids), new Set<string>());
  return calls;
}

/** The pivot line of each call, in call order: index n - 1 is what the page said at call n. */
function pivotLines(trace: Trace<'graph'>): string[] {
  const lines: string[] = [];
  for (const event of trace.events) {
    const message = event.message;
    if (message === undefined) continue;
    if (/^Call \d+: /.test(message)) lines.push('');
    else if (/^(Pivot on |Nothing is left to pivot on)/.test(message) && lines.length > 0)
      lines[lines.length - 1] = message;
  }
  return lines;
}

/**
 * What a pivot line claims about the set it branches on, pulled back out of the sentence. The
 * page has two arms for a call with something in P: one quotes the two sizes, and one — for a
 * pivot that neighbours nothing in P, where there is no reduction to quote — says every node of
 * P is branched on instead.
 */
type PivotClaim =
  | { label: string; kind: 'narrows'; branch: number; pool: number }
  | { label: string; kind: 'all of P' };

function pivotCounts(line: string): PivotClaim | null {
  const narrowed =
    /^Pivot on (\S+): .*so branching narrows from (\d+) nodes? to (\d+) nodes?\.$/.exec(line);
  if (narrowed !== null) {
    return {
      label: narrowed[1] ?? '',
      kind: 'narrows',
      branch: Number(narrowed[3]),
      pool: Number(narrowed[2]),
    };
  }
  const all = /^Pivot on (\S+): .*Every node of P still has to be branched on\.$/.exec(line);
  return all === null ? null : { label: all[1] ?? '', kind: 'all of P' };
}

const labelsOf = (spec: GraphSpec): ((id: string) => string) => {
  const snapshot = createGraphSnapshot(spec);
  return (id) => snapshot.nodes[id]?.label ?? id;
};

/** The two inputs that tell the pivot lemma apart from the false one; measured, not guessed. */
const separatingInputs = (): { name: string; input: { graph: GraphSpec } }[] => [
  { name: 'the hand-made split graph', input: { graph: PIVOT_SPLIT } },
  { name: 'seed 15', input: bronKerbosch.generateInput(15) },
];

describe('Bron-Kerbosch', () => {
  it('lists exactly the maximal cliques a brute force over every subset finds', () => {
    for (const seed of SEEDS) {
      const input = bronKerbosch.generateInput(seed);
      const { ids, near } = adjacencyOf(input.graph);
      const snapshot = createGraphSnapshot(input.graph);
      const label = (id: string): string => snapshot.nodes[id]?.label ?? id;
      const expected = bruteForceMaximalCliques(ids, near).map((c) => c.map(label));
      expect(sortedCliques(reportedCliques(bronKerbosch.run(input))), `seed ${String(seed)}`).toBe(
        sortedCliques(expected),
      );
    }
  });

  it('reports only sets that really are cliques and really are maximal', () => {
    for (const seed of SEEDS) {
      const input = bronKerbosch.generateInput(seed);
      const snapshot = createGraphSnapshot(input.graph);
      const byLabel = new Map(Object.values(snapshot.nodes).map((n) => [n.label, n.id]));
      const { ids, near } = adjacencyOf(input.graph);
      for (const clique of reportedCliques(bronKerbosch.run(input))) {
        const set = clique.map((name) => byLabel.get(name) ?? name);
        for (const a of set)
          for (const b of set)
            if (a !== b)
              expect(
                near.get(a)?.has(b),
                `seed ${String(seed)}: ${a} and ${b} are not joined`,
              ).toBe(true);
        for (const v of ids)
          if (!set.includes(v))
            expect(
              set.every((u) => near.get(v)?.has(u) ?? false),
              `seed ${String(seed)}: ${v} could be added, so the clique is not maximal`,
            ).toBe(false);
      }
    }
  });

  it('counts its own calls, and the pivot really is what saves them', () => {
    // Dropping the pivot leaves every clique exactly where it was and only moves this number,
    // which is why it is the count and not the answer that has to be checked.
    let strictlyBetter = 0;
    for (const seed of SEEDS) {
      const input = bronKerbosch.generateInput(seed);
      const { ids, near } = adjacencyOf(input.graph);
      const trace = bronKerbosch.run(input);
      expect(reportedCalls(trace, 'calls'), `seed ${String(seed)} with the pivot`).toBe(
        refCalls(ids, near, true),
      );
      expect(reportedCalls(trace, 'no pivot'), `seed ${String(seed)} without it`).toBe(
        refCalls(ids, near, false),
      );
      expect(reportedCalls(trace, 'calls')).toBeLessThanOrEqual(reportedCalls(trace, 'no pivot'));
      if (reportedCalls(trace, 'calls') < reportedCalls(trace, 'no pivot')) strictlyBetter += 1;
    }
    expect(strictlyBetter, 'the pivot never saved a call on any seed').toBeGreaterThan(0);
  });

  it('pivots where it says it does, and branches on a set every clique under the call meets', () => {
    // What licenses the pruning the pivot line reports: P minus the pivot's neighbours is
    // guaranteed to hold a node of every maximal clique still to be found under that call, so
    // branching on it alone finds them all. Both counts the sentence quotes are computed here
    // from the pivot rule rather than read off the page.
    const inputs = [
      ...SEEDS.map((seed) => ({
        name: `seed ${String(seed)}`,
        input: bronKerbosch.generateInput(seed),
      })),
      ...separatingInputs(),
    ];
    for (const { name, input } of inputs) {
      const { ids, near } = adjacencyOf(input.graph);
      const label = labelsOf(input.graph);
      const lines = pivotLines(bronKerbosch.run(input));
      const calls = pivotCalls(ids, near);
      expect(lines.length, `${name}: one narrated call per call made`).toBe(calls.length);
      calls.forEach((call, i) => {
        const pivot = call.pivot;
        if (pivot === null || call.pool.length === 0) return;
        const at = `${name}, call ${String(i + 1)}`;
        const quoted = pivotCounts(lines[i] ?? '');
        expect(quoted, `${at}: the pivot line says what it branches on`).not.toBeNull();
        expect(quoted?.label, `${at} pivots on the member of P or X covering the most of P`).toBe(
          label(pivot),
        );
        if (quoted?.kind === 'narrows') {
          expect(quoted.branch, `${at} branches on P minus the pivot's neighbours`).toBe(
            call.branch.length,
          );
          expect(quoted.pool, `${at} compares that against the whole of P`).toBe(call.pool.length);
          expect(call.branch.length, `${at} says branching narrowed`).toBeLessThan(
            call.pool.length,
          );
        } else {
          // The arm that quotes no sizes says every node of P is branched on, and here it is.
          expect(call.branch.length, `${at} says every node of P is branched on`).toBe(
            call.pool.length,
          );
        }

        const pivotNear = near.get(pivot) ?? new Set<string>();
        const branch = new Set(call.branch);
        for (const clique of call.cliques) {
          const shown = `{${clique.map(label).join(' ')}}`;
          expect(
            clique.some((w) => branch.has(w)),
            `${at}: ${shown} meets none of the nodes branched on, so the pivot loses it`,
          ).toBe(true);
          expect(
            clique.includes(pivot) || clique.some((w) => w !== pivot && !pivotNear.has(w)),
            `${at}: ${shown} holds neither ${label(pivot)} nor a non-neighbour of it`,
          ).toBe(true);
        }
      });
    }
  });

  it('keeps the pivot lemma in the form a clique that holds every neighbour of the pivot obeys', () => {
    // The pruning rule is "contains the pivot or one of its non-neighbours", not "misses one of
    // its neighbours". The second is false, and these two inputs compute a witness: a call whose
    // pivot sits outside a maximal clique found beneath it while every neighbour of that pivot
    // sits inside. Of the seeds this file otherwise uses none reaches such a call, which is why
    // seed 15 and the hand-made graph are here.
    for (const { name, input } of separatingInputs()) {
      const { ids, near } = adjacencyOf(input.graph);
      const label = labelsOf(input.graph);
      const lines = pivotLines(bronKerbosch.run(input));
      const witnesses: string[] = [];
      pivotCalls(ids, near).forEach((call, i) => {
        const pivot = call.pivot;
        if (pivot === null) return;
        const pivotNear = near.get(pivot) ?? new Set<string>();
        for (const clique of call.cliques) {
          const held = new Set(clique);
          if (held.has(pivot) || ![...pivotNear].every((w) => held.has(w))) continue;
          const at = `${name}, call ${String(i + 1)}`;
          const shown = `{${clique.map(label).join(' ')}}`;
          // The clique omits the pivot and misses none of its neighbours, so the old rule fails
          // here; the lemma the page now states holds, by a non-neighbour inside the clique.
          expect(
            clique.some((w) => w !== pivot && !pivotNear.has(w)),
            `${at}: ${shown} holds no non-neighbour of ${label(pivot)}`,
          ).toBe(true);
          witnesses.push(`${at}: ${shown} omits ${label(pivot)} and holds every neighbour of it`);
          const line = lines[i] ?? '';
          expect(line, `${at} claims a clique must miss one of the pivot's neighbours`).not.toMatch(
            /misses one of its neighbours/,
          );
          expect(
            line,
            `${at} reads the disjunction back onto cliques already reported`,
          ).not.toMatch(/already contains/);
          expect(line, `${at} states the non-neighbour form`).toMatch(
            /contains \S+ or one of its non-neighbours/,
          );
        }
      });
      expect(
        witnesses.length,
        `${name} no longer separates the two forms, so it pins nothing`,
      ).toBeGreaterThan(0);
    }
    // The same lemma is stated once more in prose, under Intuition.
    const explainer = explainers['bron-kerbosch'] ?? '';
    expect(explainer, 'bron-kerbosch: the explainer states the non-neighbour form').toMatch(
      /contains `u` or one of its non-neighbours/,
    );
    expect(
      explainer,
      'bron-kerbosch: the explainer wants a clique to miss a neighbour',
    ).not.toMatch(/misses one of its neighbours/);
  });
});

// ---------------------------------------------------------------------------
// Min-cost max flow
// ---------------------------------------------------------------------------

/** Capacity per ordered pair, parallel edges summed, as every flow page reads the spec. */
function capacities(spec: GraphSpec): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of spec.edges) {
    if (e.from === e.to) continue;
    const key = `${e.from}|${e.to}`;
    out.set(key, (out.get(key) ?? 0) + (spec.weighted ? (e.weight ?? 1) : 1));
  }
  return out;
}

interface Network {
  ids: string[];
  cap: Map<string, number>;
  price: Map<string, number>;
}

/** The network the page is solving: capacities from the spec, costs from the instance. */
function networkOf(spec: GraphSpec): Network {
  const ids = nodeIds(createGraphSnapshot(spec));
  const cap = capacities(spec);
  const price = new Map<string, number>();
  for (const [key, cost] of costsOf(spec)) {
    const [from = '', to = ''] = key.split('>');
    price.set(`${from}|${to}`, cost);
    price.set(`${to}|${from}`, -cost);
  }
  return { ids, cap, price };
}

/** Any maximum flow, by breadth-first augmenting, ignoring cost entirely. */
function anyMaxFlow(net: Network): Map<string, number> {
  const flow = new Map<string, number>();
  const s = net.ids[0] ?? '';
  const t = net.ids[net.ids.length - 1] ?? '';
  const room = (a: string, b: string): number =>
    (net.cap.get(`${a}|${b}`) ?? 0) - (flow.get(`${a}|${b}`) ?? 0);
  for (;;) {
    const prev = new Map<string, string>();
    const queue = [s];
    const seen = new Set([s]);
    while (queue.length > 0) {
      const u = queue.shift() ?? '';
      for (const v of net.ids) {
        if (seen.has(v) || room(u, v) <= 0) continue;
        seen.add(v);
        prev.set(v, u);
        queue.push(v);
      }
    }
    if (!seen.has(t)) return flow;
    let spare = Infinity;
    for (let v = t; v !== s;) {
      const u = prev.get(v) ?? '';
      spare = Math.min(spare, room(u, v));
      v = u;
    }
    for (let v = t; v !== s;) {
      const u = prev.get(v) ?? '';
      flow.set(`${u}|${v}`, (flow.get(`${u}|${v}`) ?? 0) + spare);
      flow.set(`${v}|${u}`, (flow.get(`${v}|${u}`) ?? 0) - spare);
      v = u;
    }
  }
}

/** A negative-cost cycle in the residual network, by Bellman-Ford from every node at once. */
function negativeCycle(net: Network, flow: Map<string, number>): string[] | null {
  const room = (a: string, b: string): number =>
    (net.cap.get(`${a}|${b}`) ?? 0) - (flow.get(`${a}|${b}`) ?? 0);
  const arcs: [string, string, number][] = [];
  for (const a of net.ids)
    for (const b of net.ids)
      if (a !== b && room(a, b) > 0 && net.price.has(`${a}|${b}`))
        arcs.push([a, b, net.price.get(`${a}|${b}`) ?? 0]);

  const dist = new Map<string, number>(net.ids.map((id) => [id, 0]));
  const prev = new Map<string, string>();
  let touched: string | null = null;
  for (let round = 0; round <= net.ids.length; round++) {
    touched = null;
    for (const [a, b, w] of arcs) {
      if ((dist.get(a) ?? 0) + w >= (dist.get(b) ?? 0)) continue;
      dist.set(b, (dist.get(a) ?? 0) + w);
      prev.set(b, a);
      touched = b;
    }
    if (touched === null) return null;
  }
  if (touched === null) return null;
  let v = touched;
  for (let i = 0; i <= net.ids.length; i++) v = prev.get(v) ?? v;
  const back: string[] = [];
  let u = v;
  do {
    back.push(u);
    u = prev.get(u) ?? u;
  } while (u !== v && back.length <= net.ids.length + 1);
  return back.reverse();
}

/**
 * The cheapest maximum flow, by cycle cancelling: take any maximum flow, then keep pushing
 * round negative-cost cycles until none is left. A different algorithm from the page's, so
 * agreeing with it is evidence rather than a tautology.
 */
function refMinCost(spec: GraphSpec): { value: number; cost: number } {
  const net = networkOf(spec);
  const flow = anyMaxFlow(net);
  const room = (a: string, b: string): number =>
    (net.cap.get(`${a}|${b}`) ?? 0) - (flow.get(`${a}|${b}`) ?? 0);
  for (let guard = 0; guard < 5000; guard++) {
    const cycle = negativeCycle(net, flow);
    if (cycle === null) break;
    const arcs: [string, string][] = cycle.map((node, i) => [
      node,
      cycle[(i + 1) % cycle.length] ?? node,
    ]);
    let spare = Infinity;
    for (const [a, b] of arcs) spare = Math.min(spare, room(a, b));
    if (spare <= 0 || spare === Infinity) break;
    for (const [a, b] of arcs) {
      flow.set(`${a}|${b}`, (flow.get(`${a}|${b}`) ?? 0) + spare);
      flow.set(`${b}|${a}`, (flow.get(`${b}|${a}`) ?? 0) - spare);
    }
  }
  const s = net.ids[0] ?? '';
  let value = 0;
  let cost = 0;
  for (const [key, cap] of net.cap) {
    const [from = ''] = key.split('|');
    const sent = flow.get(key) ?? 0;
    if (sent > cap) throw new Error(`reference overflowed ${key}`);
    if (sent > 0) cost += sent * (net.price.get(key) ?? 0);
    if (from === s) value += sent;
  }
  return { value, cost };
}

/** What the page ended on, read off the residual arcs it drew. */
function pageFlow(spec: GraphSpec, trace: Trace<'graph'>): Map<string, number> {
  const cap = capacities(spec);
  const out = new Map<string, number>();
  for (const edge of Object.values(last(trace).edges)) {
    const key = `${edge.from}|${edge.to}`;
    const c = cap.get(key) ?? 0;
    if (c > 0) out.set(key, c - (edge.weight ?? 0));
  }
  return out;
}

const specs = SEEDS.map((seed) => flowNetwork(seed, 7));

describe('Min-cost max flow', () => {
  it('sends as much as a plain maximum flow does, at the cost cycle cancelling settles on', () => {
    for (const [i, spec] of specs.entries()) {
      const trace = minCostMaxFlow.run({ graph: spec });
      const reference = refMinCost(spec);
      const state = record(auxState(trace, 'flow'));
      expect(Number(state.total), `seed ${String(SEEDS[i])} flow`).toBe(reference.value);
      expect(Number(state.cost), `seed ${String(SEEDS[i])} cost`).toBe(reference.cost);
    }
  });

  it('reports a cost that matches the flows it actually left on the arcs', () => {
    for (const [i, spec] of specs.entries()) {
      const trace = minCostMaxFlow.run({ graph: spec });
      const costs = costsOf(spec);
      let total = 0;
      for (const [key, sent] of pageFlow(spec, trace)) {
        const [from = '', to = ''] = key.split('|');
        total += sent * (costs.get(`${from}>${to}`) ?? 0);
      }
      expect(total, `seed ${String(SEEDS[i])}`).toBe(Number(record(auxState(trace, 'flow')).cost));
    }
  });

  it('leaves no negative-cost cycle in the residual network', () => {
    // The optimality condition itself: a flow is cheapest for its value exactly when no cycle
    // of negative cost has room left. Taking the shortest route by arc count instead of by cost
    // still gives a maximum flow, and this is what notices.
    for (const [i, spec] of specs.entries()) {
      const net = networkOf(spec);
      const flow = new Map<string, number>();
      for (const [key, sent] of pageFlow(spec, minCostMaxFlow.run({ graph: spec }))) {
        const [from = '', to = ''] = key.split('|');
        flow.set(key, sent);
        flow.set(`${to}|${from}`, -sent);
      }
      expect(negativeCycle(net, flow), `seed ${String(SEEDS[i])}`).toBeNull();
    }
  });

  it('prices every arc of the network, and every reverse arc at minus that', () => {
    for (const spec of specs) {
      const costs = costsOf(spec);
      for (const e of spec.edges) expect(costs.get(`${e.from}>${e.to}`)).toBeGreaterThan(0);
      expect(costs.size).toBe(new Set(spec.edges.map((e) => `${e.from}>${e.to}`)).size);
    }
  });
});
