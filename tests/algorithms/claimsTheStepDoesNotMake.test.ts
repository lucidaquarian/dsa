import { describe, expect, it } from 'vitest';
import { bronKerbosch } from '@/algorithms/graphs/bronKerbosch';
import { COLOUR_STYLES } from '@/algorithms/graphs/colourInput';
import { graphTypes } from '@/algorithms/graphs/graphTypes';
import { heavyLightDecomposition } from '@/algorithms/graphs/heavyLight';
import { kruskal } from '@/algorithms/graphs/kruskal';
import { mColouring } from '@/algorithms/graphs/mColouring';
import { secondBestMst } from '@/algorithms/graphs/secondBestMst';
import { graphTranspose } from '@/algorithms/graphs/transpose';
import type { GraphSpec } from '@/engine/reducers/graph';
import { validateInput } from '@/engine/validate';
import { explainers } from '@content/index';

/**
 * Seven graph pages that asserted a relation the step beside them does not settle.
 *
 * None of them computes a wrong answer. The cliques, the chains, the spanning trees and the
 * degree counts are all right, and the tests already covering these pages check them against
 * references. What was wrong is the strength or the subject of the sentence printed next to the
 * answer: three loops that keep a running best under a strict `>` were narrated as if the best
 * were unique, so the pivot "neighbours more of P than any other candidate" and the heavy child
 * "carries the most" with the tie printed in the same breath; a maximum over the tree path was
 * called the heaviest edge of a cycle that also holds a heavier edge; an undo promised the next
 * colour on the last colour there was; a degree sequence was quoted one step after the swap that
 * moved it to the other row, marking cells that no longer read zero; and a space bound of O(V)
 * stood over a listing that copies the whole edge list.
 *
 * The class is worth a file because nothing else in the repository can see it. A catalogue-wide
 * invariant can check that a line reference is executable and that a trace is deterministic, and
 * `claimsTheRunSupports` pins sentences whose numbers were wrong. These sentences carry the right
 * numbers and point at the right line; it is the relation between them that does not hold. So
 * each test below derives that relation — from a second implementation of the definition, or from
 * the snapshot the reader is actually looking at — and asserts it against the wording, never the
 * wording against itself.
 */

const messages = (trace: { events: readonly { message?: string }[] }): string[] =>
  trace.events.flatMap((e) => (e.message === undefined ? [] : [e.message]));

const descending = (row: readonly number[]): string => [...row].sort((a, b) => b - a).join(', ');

describe('Bron-Kerbosch: what the pivot is best at', () => {
  /**
   * The recursion from the spec, with its own neighbour sets and its own copy of the pivot rule,
   * recording for each pivot step the counts every eligible node attains and the two sizes the
   * sentence compares. The pivot labels it produces match the page's `Pivot on X` sentences in
   * order, which is what makes the steps line up at all.
   */
  interface PivotStep {
    pivot: string;
    counts: number[];
    best: number;
    inP: number;
    branching: number;
  }

  function replay(seed: number): PivotStep[] {
    const spec = bronKerbosch.generateInput(seed).graph;
    const ids = spec.nodes.map((node) => node.id);
    const label = new Map(spec.nodes.map((node) => [node.id, node.label ?? node.id]));
    const near = new Map<string, Set<string>>(ids.map((id) => [id, new Set<string>()]));
    for (const e of spec.edges) {
      if (e.from === e.to) continue;
      near.get(e.from)?.add(e.to);
      near.get(e.to)?.add(e.from);
    }
    const steps: PivotStep[] = [];
    const walk = (p: Set<string>, x: Set<string>): void => {
      if (p.size === 0 && x.size === 0) return;
      const counts: number[] = [];
      let best: string | null = null;
      let bestCount = -1;
      for (const u of ids) {
        if (!p.has(u) && !x.has(u)) continue;
        let count = 0;
        for (const v of p) if (near.get(u)?.has(v) === true) count += 1;
        counts.push(count);
        if (count > bestCount) {
          bestCount = count;
          best = u;
        }
      }
      if (best === null) return;
      const nearPivot = near.get(best) ?? new Set<string>();
      const candidates = ids.filter((v) => p.has(v) && !nearPivot.has(v));
      steps.push({
        pivot: label.get(best) ?? best,
        counts,
        best: bestCount,
        inP: p.size,
        branching: candidates.length,
      });
      for (const v of candidates) {
        if (!p.has(v)) continue;
        const nb = near.get(v) ?? new Set<string>();
        walk(new Set([...p].filter((u) => nb.has(u))), new Set([...x].filter((u) => nb.has(u))));
        p.delete(v);
        x.add(v);
      }
    };
    walk(new Set(ids), new Set<string>());
    return steps;
  }

  const SEEDS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

  const said = (seed: number): string[] =>
    messages(bronKerbosch.run(bronKerbosch.generateInput(seed))).filter((m) =>
      m.startsWith('Pivot on '),
    );

  it('meets both cases often enough for the two arms to mean something', () => {
    let tied = 0;
    let unreduced = 0;
    for (const seed of SEEDS) {
      for (const step of replay(seed)) {
        if (step.counts.filter((c) => c === step.best).length > 1) tied += 1;
        if (step.branching === step.inP) unreduced += 1;
      }
    }
    expect(tied).toBeGreaterThan(0);
    expect(unreduced).toBeGreaterThan(0);
  });

  it('claims only that no candidate beats the pivot, which ties allow', () => {
    for (const seed of SEEDS) {
      const steps = replay(seed);
      const sentences = said(seed);
      expect(
        sentences.map((m) => /^Pivot on (\S+?):/.exec(m)?.[1]),
        `seed ${seed}`,
      ).toEqual(steps.map((s) => s.pivot));
      steps.forEach((step, k) => {
        // The relation the code establishes: the pivot attains the maximum, nothing more.
        expect(step.best, `seed ${seed} step ${k}`).toBe(Math.max(...step.counts));
        if (step.counts.filter((c) => c === step.best).length > 1) {
          expect(sentences[k], `seed ${seed} step ${k}`).not.toMatch(
            /more of P than any other|than any other candidate/,
          );
        }
      });
    }
  });

  it('says branching narrowed only where it narrowed', () => {
    for (const seed of SEEDS) {
      const steps = replay(seed);
      const sentences = said(seed);
      steps.forEach((step, k) => {
        const said_ = sentences[k] ?? '';
        const where = `seed ${seed} step ${k}`;
        // No sentence may put two equal counts either side of a reduction.
        expect(said_, where).not.toMatch(/only (\d+) nodes? .* instead of \1 nodes?/);
        if (step.branching < step.inP) {
          expect(said_, where).toContain(
            `narrows from ${String(step.inP)} node${step.inP === 1 ? '' : 's'} to ` +
              `${String(step.branching)} node${step.branching === 1 ? '' : 's'}`,
          );
        } else if (step.inP === 0) {
          // Nothing in P to branch on at all, so no sentence about nodes being branched on can
          // be earned here. `emptyPool` below is the graph that reaches this.
          expect(said_, where).toContain('P is empty, so there is nothing to branch on');
          expect(said_, where).not.toMatch(/narrows from|branched on\./);
        } else {
          expect(step.branching, where).toBe(step.inP);
          expect(said_, where).toContain('Every node of P still has to be branched on');
          expect(said_, where).not.toMatch(/narrows from/);
        }
      });
    }
  });

  /**
   * Two disjoint edges: the smallest graph the page accepts that reaches a call with P empty and
   * X not, which is where neither size-quoting arm has anything to say. None of the default
   * seeds produces one, so the arm needs a graph written for it.
   */
  const emptyPool: GraphSpec = {
    directed: false,
    weighted: false,
    nodes: ['A', 'B', 'C', 'D'].map((id) => ({ id, label: id })),
    edges: [
      { from: 'A', to: 'D' },
      { from: 'B', to: 'C' },
    ],
  };

  it('says nothing is branched on where P is empty, and X is why the clique is not maximal', () => {
    expect(validateInput(bronKerbosch.inputSchema, { graph: emptyPool })).toBeNull();
    const near = new Map<string, Set<string>>(
      emptyPool.nodes.map((node) => [node.id, new Set<string>()]),
    );
    for (const e of emptyPool.edges) {
      near.get(e.from)?.add(e.to);
      near.get(e.to)?.add(e.from);
    }
    const said = messages(bronKerbosch.run({ graph: emptyPool }));
    const members = (set: string): string[] => (set === 'empty' ? [] : set.slice(1, -1).split(' '));
    let reached = 0;
    said.forEach((message, k) => {
      const call = /^Call \d+: R = (empty|\{[^}]*\}), P = empty, X = (empty|\{[^}]*\})\.$/.exec(
        message,
      );
      if (call === null) return;
      const r = members(call[1] ?? 'empty');
      const x = members(call[2] ?? 'empty');
      if (x.length === 0) return;
      reached += 1;
      const where = `the call at message ${k}`;
      // The reason the sentence gives has to hold: every node of X neighbours every node of R,
      // so any one of them extends R and R cannot be maximal.
      for (const u of x)
        for (const v of r) expect(near.get(u)?.has(v), `${where}: ${u} joined to ${v}`).toBe(true);
      const sentence = said[k + 1] ?? '';
      const pivot = /^Pivot on (\S+?):/.exec(sentence)?.[1] ?? '';
      expect(x, `${where}: the pivot comes out of X`).toContain(pivot);
      expect(sentence, where).toBe(
        `Pivot on ${pivot}: P is empty, so there is nothing to branch on. X is not, so ` +
          `{${r.join(' ')}} is not maximal — a node already dealt with here extends it.`,
      );
    });
    expect(reached, 'no call arrived with P empty and X not').toBeGreaterThan(0);
  });
});

describe('What shape is this graph: which node the walk came back to', () => {
  /**
   * The same depth-first search from the definition, keeping the stack of nodes whose own call
   * has not returned. It reports the node the walk had just reached and the open node it found,
   * which are the two the page highlights.
   */
  function firstBackEdge(spec: GraphSpec): { at: string; open: string; stack: string[] } | null {
    const ids = spec.nodes.map((node) => node.id);
    const adj = new Map<string, { to: string; edge: string }[]>(ids.map((id) => [id, []]));
    spec.edges.forEach((e, i) => {
      adj.get(e.from)?.push({ to: e.to, edge: `e${String(i)}` });
      if (!spec.directed && e.from !== e.to)
        adj.get(e.to)?.push({ to: e.from, edge: `e${String(i)}` });
    });
    const colour = new Map<string, number>();
    const parentEdge = new Map<string, string>();
    const stack: string[] = [];
    let found: { at: string; open: string; stack: string[] } | null = null;
    const walk = (id: string): boolean => {
      colour.set(id, 1);
      stack.push(id);
      for (const next of adj.get(id) ?? []) {
        if (!spec.directed && next.to === id) {
          found = { at: id, open: id, stack: [...stack] };
          return true;
        }
        if (!spec.directed && next.edge === parentEdge.get(id)) continue;
        const seen = colour.get(next.to) ?? 0;
        if (seen === 1) {
          found = { at: id, open: next.to, stack: [...stack] };
          return true;
        }
        if (seen === 0) {
          if (!spec.directed) parentEdge.set(next.to, next.edge);
          if (walk(next.to)) return true;
        }
      }
      colour.set(id, 2);
      stack.pop();
      return false;
    };
    for (const id of ids) if ((colour.get(id) ?? 0) === 0 && walk(id)) break;
    return found;
  }

  function cycleStep(spec: GraphSpec): { message: string; marked: string[] } {
    const trace = graphTypes.run({ graph: spec });
    const event = trace.events.find((e) => e.message?.includes('a cycle') === true);
    if (event === undefined) throw new Error('no cycle step');
    return {
      message: event.message ?? '',
      marked: event.type === 'highlightNode' ? event.ids : [],
    };
  }

  const SPEC: GraphSpec = {
    directed: false,
    weighted: false,
    nodes: [
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
      { id: 'c', label: 'C' },
      { id: 'd', label: 'D' },
    ],
    edges: [
      { from: 'a', to: 'b' },
      { from: 'b', to: 'c' },
      { from: 'c', to: 'd' },
      { from: 'd', to: 'a' },
    ],
  };

  it('names the node it reached and the open node behind it, in that order', () => {
    const back = firstBackEdge(SPEC);
    if (back === null) throw new Error('fixture has no cycle');
    // Non-vacuity: the two nodes are different, so naming one cannot pass for naming the other.
    expect(back.open).not.toBe(back.at);
    expect(back.stack.slice(0, -1)).toContain(back.open);
    const label = new Map(SPEC.nodes.map((node) => [node.id, node.label ?? node.id]));
    const step = cycleStep(SPEC);
    expect(step.message).toContain(
      `reached ${label.get(back.at) ?? ''} and found ${label.get(back.open) ?? ''} still open`,
    );
    expect(step.marked).toEqual([back.at, back.open]);
    // The two it names are joined, which is what makes the cycle close.
    expect(
      SPEC.edges.some(
        (e) =>
          (e.from === back.at && e.to === back.open) || (e.from === back.open && e.to === back.at),
      ),
    ).toBe(true);
  });

  it('names the pair the same way on the default seeds that find a cycle', () => {
    let reached = 0;
    for (let seed = 0; seed < 16; seed++) {
      const spec = { ...graphTypes.generateInput(seed).graph, weighted: false };
      const back = firstBackEdge(spec);
      if (back === null) continue;
      reached += 1;
      const label = new Map(spec.nodes.map((node) => [node.id, node.label ?? node.id]));
      const step = cycleStep(spec);
      expect(step.message, `seed ${String(seed)}`).toContain(
        `reached ${label.get(back.at) ?? ''} and found ${label.get(back.open) ?? ''} still open`,
      );
      expect(step.marked, `seed ${String(seed)}`).toEqual([back.at, back.open]);
    }
    expect(reached).toBeGreaterThan(5);
  });

  it('still names one node when the back edge is a loop', () => {
    // A self-loop is refused at both input doors, so `generateInput` and the editor can never
    // produce the one-element form of `cycleAt` that the sentence falls back on. Calling `run`
    // directly is the only way to exercise it, and without this the fallback could name any node
    // at all without a test noticing.
    const loop: GraphSpec = {
      directed: false,
      weighted: false,
      nodes: [
        { id: 'a', label: 'A' },
        { id: 'b', label: 'B' },
      ],
      edges: [
        { from: 'a', to: 'b' },
        { from: 'b', to: 'b' },
      ],
    };
    const back = firstBackEdge(loop);
    if (back === null) throw new Error('fixture has no loop');
    expect(back.at).toBe(back.open);
    const step = cycleStep(loop);
    expect(step.message).toContain('reached B and found B still open');
    expect(step.marked).toEqual(['b']);
  });
});

describe('Heavy-light decomposition: the child that carries the most', () => {
  /**
   * Subtree sizes straight from the definition. The rooted shape of a tree is fixed by the tree
   * and the root, so these do not depend on the order anything is traversed in, which is what
   * lets them check the numbers the sentence prints.
   */
  function subtreeSizes(spec: GraphSpec, root: string): Map<string, number> {
    const ids = spec.nodes.map((node) => node.id);
    const adj = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const e of spec.edges) {
      adj.get(e.from)?.push(e.to);
      adj.get(e.to)?.push(e.from);
    }
    const size = new Map<string, number>();
    const measure = (at: string, from: string | null): number => {
      let total = 1;
      for (const next of adj.get(at) ?? []) if (next !== from) total += measure(next, at);
      size.set(at, total);
      return total;
    };
    measure(root, null);
    return size;
  }

  interface Printed {
    parent: string;
    kids: { name: string; size: number }[];
    chosen: string;
    message: string;
  }

  function printed(seed: number): Printed[] {
    const input = heavyLightDecomposition.generateInput(seed);
    const trace = heavyLightDecomposition.run(input);
    return messages(trace)
      .filter((m) => m.startsWith('Below '))
      .map((m) => {
        const head = /^Below (\S+) the children hold (.+?)\. /.exec(m);
        const chosen = /(?:takes the heavy edge: \S+–(\S+)\.|^.*?\. (\S+) carries the most)/.exec(
          m,
        );
        if (!head) throw new Error(`unparsed: ${m}`);
        return {
          parent: head[1] ?? '',
          kids: (head[2] ?? '').split(', ').map((pair) => {
            const [name = '', size = ''] = pair.split(' ');
            return { name, size: Number(size) };
          }),
          chosen: chosen?.[1] ?? chosen?.[2] ?? '',
          message: m,
        };
      });
  }

  const SEEDS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

  it('prints real subtree sizes, and meets both a tie and a unique largest', () => {
    let tied = 0;
    let unique = 0;
    for (const seed of SEEDS) {
      const spec = heavyLightDecomposition.generateInput(seed).graph;
      const root = spec.nodes[0]?.id ?? '';
      const size = subtreeSizes(spec, root);
      const byLabel = new Map(spec.nodes.map((node) => [node.label ?? node.id, node.id]));
      for (const row of printed(seed)) {
        for (const kid of row.kids) {
          expect(size.get(byLabel.get(kid.name) ?? ''), `seed ${String(seed)} ${kid.name}`).toBe(
            kid.size,
          );
        }
        const top = Math.max(...row.kids.map((k) => k.size));
        if (row.kids.filter((k) => k.size === top).length > 1) tied += 1;
        else unique += 1;
      }
    }
    expect(tied).toBeGreaterThan(0);
    expect(unique).toBeGreaterThan(0);
  });

  it('calls a child the largest only when no other child matches it', () => {
    for (const seed of SEEDS) {
      for (const row of printed(seed)) {
        const top = Math.max(...row.kids.map((k) => k.size));
        const atTop = row.kids.filter((k) => k.size === top);
        const where = `seed ${String(seed)} below ${row.parent}`;
        // Whichever arm it takes, the edge goes to the first child holding the maximum.
        expect(row.chosen, where).toBe(atTop[0]?.name);
        if (atTop.length > 1) {
          expect(row.message, where).not.toMatch(/carries the most/);
          expect(row.message, where).toContain(
            `${String(atTop.length)} children carry ${String(top)}`,
          );
          expect(row.message, where).toContain(
            `the first of them takes the heavy edge: ${row.parent}–${atTop[0]?.name ?? ''}`,
          );
        } else {
          expect(row.message, where).toContain(`${atTop[0]?.name ?? ''} carries the most`);
        }
      }
    }
  });
});

describe('Backtracking m-colouring: the colour it promises next', () => {
  const SEEDS = [0, 2, 3, 6, 10];

  interface Undo {
    label: string;
    colour: number;
    /** Whether the sentence says another colour will be tried, however it words it. */
    promisesMore: boolean;
    /** The colour it promises by number, or null when it names none. */
    names: number | null;
    next: string;
    /**
     * Whether the closing line of the page follows this undo, which is what the reader sees
     * when the recording budget ran out here: every later `say()` sits behind `recording()`, so
     * the trace stops rather than narrating the step the undo led to.
     */
    cut: boolean;
  }

  function undos(seed: number): { m: number; rows: Undo[] } {
    const input = mColouring.generateInput(seed);
    const m = Math.max(1, Math.min(COLOUR_STYLES.length, Math.round(input.colours)));
    const said = messages(mColouring.run(input));
    const rows: Undo[] = [];
    said.forEach((message, k) => {
      const head = /^Nothing worked below (\S+) with colour (\d+)/.exec(message);
      if (!head) return;
      const named = /take it back and try colour (\d+)\./.exec(message);
      rows.push({
        label: head[1] ?? '',
        colour: Number(head[2]),
        promisesMore: message.includes('take it back and try'),
        names: named === null ? null : Number(named[1]),
        next: said[k + 1] ?? '',
        cut: k + 2 >= said.length,
      });
    });
    return { m, rows };
  }

  it('reaches the undo of a last colour, so the two arms are both exercised', () => {
    let last = 0;
    let more = 0;
    for (const seed of SEEDS) {
      const { m, rows } = undos(seed);
      for (const row of rows) {
        if (row.colour + 1 < m) more += 1;
        else last += 1;
      }
    }
    expect(last).toBeGreaterThan(0);
    expect(more).toBeGreaterThan(0);
  });

  it('promises a further colour exactly when the loop goes on to try one', () => {
    for (const seed of SEEDS) {
      const { m, rows } = undos(seed);
      for (const row of rows) {
        const where = `seed ${String(seed)} ${row.label} colour ${String(row.colour)}`;
        if (row.colour + 1 < m) {
          // The loop runs again, so the sentence promises that colour by number.
          expect(row.promisesMore, where).toBe(true);
          expect(row.names, where).toBe(row.colour + 1);
          // Past the recording budget there is no next step in the trace to compare against,
          // and the sentence is still the loop's own; only the step after it is missing.
          if (row.cut) continue;
          // The next thing said is that colour being judged.
          expect(row.next, where).toMatch(
            new RegExp(`^Colour ${String(row.colour + 1)} (?:is out|fits)`),
          );
        } else {
          // The loop ends here, so nothing further is promised.
          expect(row.promisesMore, where).toBe(false);
          if (row.cut) continue;
          // The next thing said is the dead end, so nothing was tried.
          expect(row.next, where).toBe(
            `Every colour is blocked at ${row.label}. Report failure to whoever called.`,
          );
        }
      }
    }
  });
});

describe("Kruskal's MST: the space the listing asks for", () => {
  it('counts the sorted copy of the edge list, as the listing still makes one', () => {
    expect(kruskal.source.ts).toMatch(/const edges = \[\.\.\.graph\.edges\]\.sort\(/);
    expect(kruskal.complexity.space).toBe('O(V + E)');
  });

  it('declares a bound that holds on its own inputs, which O(V) does not', () => {
    const worst = Array.from({ length: 12 }, (_, seed) => kruskal.generateInput(seed).graph).reduce(
      (best, graph) => Math.max(best, graph.edges.length - graph.nodes.length),
      Number.NEGATIVE_INFINITY,
    );
    // Some default input has more edges than nodes, so the edge-list copy is not absorbed by V.
    expect(worst).toBeGreaterThan(0);
  });

  it('says the same thing in the explainer the page shows beside it', () => {
    const space = /^- Space is `([^`]+)`/m.exec(explainers.kruskal ?? '');
    expect(space?.[1]).toBe(kruskal.complexity.space);
  });
});

describe('Second-best spanning tree: the heaviest edge on the cycle', () => {
  interface Swap {
    named: string;
    namedWeight: number;
    spare: string;
    spareWeight: number;
    pathWeights: number[];
    message: string;
  }

  /**
   * Kruskal and the tree path built from the definition, sharing no code with the page: the
   * weights of the unique tree path between a left-out edge's ends are the cycle's edges apart
   * from that edge itself, which is the set the page's `heaviest` maximises over.
   */
  function reference(spec: GraphSpec): {
    base: number;
    paths: Map<string, number[]>;
    weight: Map<string, number>;
  } {
    const ids = spec.nodes.map((node) => node.id);
    const label = new Map(spec.nodes.map((node) => [node.id, node.label ?? node.id]));
    const key = (from: string, to: string): string =>
      [label.get(from) ?? from, label.get(to) ?? to].sort().join('~');
    const edges = spec.edges.map((e, i) => ({
      key: key(e.from, e.to),
      from: e.from,
      to: e.to,
      weight: e.weight ?? 1,
      index: i,
    }));
    const parent = new Map(ids.map((id) => [id, id]));
    const find = (id: string): string => {
      let at = id;
      while ((parent.get(at) ?? at) !== at) at = parent.get(at) ?? at;
      return at;
    };
    const tree: typeof edges = [];
    for (const e of [...edges].sort((a, b) => a.weight - b.weight || a.index - b.index)) {
      const [ra, rb] = [find(e.from), find(e.to)];
      if (ra === rb) continue;
      parent.set(ra, rb);
      tree.push(e);
    }
    const inTree = new Set(tree.map((e) => e.key));
    const adj = new Map<string, typeof edges>(ids.map((id) => [id, []]));
    for (const e of tree) {
      adj.get(e.from)?.push(e);
      adj.get(e.to)?.push(e);
    }
    const paths = new Map<string, number[]>();
    for (const f of edges) {
      if (inTree.has(f.key)) continue;
      const via = new Map<string, (typeof edges)[number]>();
      const seen = new Set([f.from]);
      const queue = [f.from];
      while (queue.length > 0) {
        const at = queue.shift();
        if (at === undefined) break;
        for (const e of adj.get(at) ?? []) {
          const other = e.from === at ? e.to : e.from;
          if (seen.has(other)) continue;
          seen.add(other);
          via.set(other, e);
          queue.push(other);
        }
      }
      const weights: number[] = [];
      let cursor = f.to;
      while (cursor !== f.from) {
        const e = via.get(cursor);
        if (e === undefined) break;
        weights.push(e.weight);
        cursor = e.from === cursor ? e.to : e.from;
      }
      paths.set(f.key, weights);
    }
    return {
      base: tree.reduce((sum, e) => sum + e.weight, 0),
      paths,
      weight: new Map(edges.map((e) => [e.key, e.weight])),
    };
  }

  function swaps(seed: number): { base: number; rows: Swap[] } {
    const spec = { ...secondBestMst.generateInput(seed).graph, weighted: true, directed: false };
    const ref = reference(spec);
    const said = messages(secondBestMst.run({ graph: spec }));
    const rows: Swap[] = [];
    said.forEach((message, k) => {
      const put = /^Put (\S+)–(\S+) \((\d+)\) back\./.exec(message);
      if (!put) return;
      const spare = [put[1] ?? '', put[2] ?? ''].sort().join('~');
      const claim = said[k + 1] ?? '';
      const named = /(\S+)–(\S+) \((\d+)\)/.exec(claim);
      rows.push({
        named: [named?.[1] ?? '', named?.[2] ?? ''].sort().join('~'),
        namedWeight: Number(named?.[3] ?? NaN),
        spare,
        spareWeight: Number(put[3]),
        pathWeights: ref.paths.get(spare) ?? [],
        message: claim,
      });
    });
    return { base: ref.base, rows };
  }

  const SEEDS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

  it('meets a cycle whose spare edge is strictly heavier, and one with a tied tree path', () => {
    let heavier = 0;
    let tied = 0;
    for (const seed of SEEDS) {
      for (const row of swaps(seed).rows) {
        const top = Math.max(...row.pathWeights);
        if (row.spareWeight > top) heavier += 1;
        if (row.pathWeights.filter((w) => w === top).length > 1) tied += 1;
      }
    }
    expect(heavier).toBeGreaterThan(0);
    expect(tied).toBeGreaterThan(0);
  });

  it('names a heaviest tree edge and never calls it the heaviest of the cycle', () => {
    for (const seed of SEEDS) {
      const { base, rows } = swaps(seed);
      for (const row of rows) {
        const top = Math.max(...row.pathWeights);
        const where = `seed ${String(seed)} spare ${row.spare}`;
        // The relation the code computes: a maximum over the tree path, which is the cycle
        // without the spare edge.
        expect(row.namedWeight, where).toBe(top);
        expect(
          row.pathWeights.every((w) => w <= row.namedWeight),
          where,
        ).toBe(true);
        // The cycle property of a minimum spanning tree, checked against the reference tree.
        expect(row.spareWeight >= top, where).toBe(true);
        // So no sentence may call it the heaviest of anything: the spare edge is on the cycle
        // too, and two tree edges can hold the maximum together.
        expect(row.message, where).not.toMatch(/\bthe heaviest\b/);
        expect(row.message, where).toContain('No tree edge on that cycle is heavier than');
        const arithmetic =
          `${String(base)} − ${String(top)} + ${String(row.spareWeight)} = ` +
          String(base - top + row.spareWeight);
        expect(row.message, where).toContain(arithmetic);
      }
    }
  });
});

describe('Transpose: the row the degree sequence sits in', () => {
  interface Shown {
    message: string;
    quoted: string;
    rows: number[][];
    rowLabels: string[];
    marked: [number, number][];
  }

  function shown(seed: number): Shown {
    const spec = graphTranspose.generateInput(seed).graph;
    const trace = graphTranspose.run({ graph: spec });
    const at = trace.events.findIndex(
      (e) => e.message !== undefined && /largest first/i.test(e.message),
    );
    if (at < 0) throw new Error(`seed ${String(seed)}: no degree-sequence step`);
    const event = trace.events[at];
    const panel = trace.snapshots[at]?.panels.find((p) => p.name === 'degrees');
    const grid: unknown = panel?.state;
    const cells: unknown =
      typeof grid === 'object' && grid !== null ? Reflect.get(grid, 'cells') : [];
    const labels: unknown =
      typeof grid === 'object' && grid !== null ? Reflect.get(grid, 'rowLabels') : [];
    const message = event?.message ?? '';
    return {
      message,
      quoted: /(?:is|are) ((?:\d+)(?:, \d+)*)/.exec(message)?.[1] ?? '',
      rows: Array.isArray(cells)
        ? cells.map((row: unknown) => (Array.isArray(row) ? row.map((v) => Number(v)) : []))
        : [],
      rowLabels: Array.isArray(labels) ? labels.map((l: unknown) => String(l)) : [],
      marked:
        event?.type === 'panels'
          ? event.events.flatMap((p) =>
              p.event.type === 'highlightCell'
                ? p.event.cells.map(([r, c]) => [r, c] as [number, number])
                : [],
            )
          : [],
    };
  }

  /** Seeds whose two rows sort differently, so naming the wrong one cannot still be right. */
  const SEEDS = [0, 1, 3, 4, 7];

  it('quotes a sequence that tells the two rows apart', () => {
    for (const seed of SEEDS) {
      const panel = shown(seed);
      expect(descending(panel.rows[0] ?? []), `seed ${String(seed)}`).not.toBe(
        descending(panel.rows[1] ?? []),
      );
      expect(panel.quoted, `seed ${String(seed)}`).not.toBe('');
    }
  });

  it('names the row that actually holds the numbers it quotes', () => {
    for (const seed of SEEDS) {
      const panel = shown(seed);
      const named = /the row marked "([^"]+)"/.exec(panel.message)?.[1];
      const where = `seed ${String(seed)}`;
      expect(named, where).not.toBeUndefined();
      const row = panel.rowLabels.indexOf(named ?? '');
      expect(row, where).toBeGreaterThanOrEqual(0);
      expect(descending(panel.rows[row] ?? []), where).toBe(panel.quoted);
    }
  });

  it('marks only cells that read zero, and says so when there are none', () => {
    let marked = 0;
    let empty = 0;
    for (let seed = 0; seed < 8; seed++) {
      const panel = shown(seed);
      const where = `seed ${String(seed)}`;
      for (const [r, c] of panel.marked) {
        expect(panel.rows[r]?.[c], `${where} cell [${String(r)},${String(c)}]`).toBe(0);
      }
      if (panel.marked.length === 0) {
        empty += 1;
        expect(panel.message, where).toContain('there is no source or sink to mark');
      } else {
        marked += 1;
        expect(panel.message, where).toContain('are the zeroes marked here');
        // Every zero in the table is marked and nothing else is: a source is a zero in the row
        // holding in-degrees, a sink a zero in the other, and the step marks exactly those.
        const zeroes = panel.rows.reduce(
          (sum, row) => sum + row.filter((value) => value === 0).length,
          0,
        );
        expect(panel.marked.length, where).toBe(zeroes);
      }
    }
    expect(marked).toBeGreaterThan(0);
    expect(empty).toBeGreaterThan(0);
  });
});
