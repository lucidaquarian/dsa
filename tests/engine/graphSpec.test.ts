import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { generateGraph } from '@/algorithms/graphs/generate';
import {
  addEdge,
  addNode,
  emptyGraph,
  hasEdge,
  keepOrder,
  keepPositions,
  moveNode,
  nextLabel,
  parseAdjacencyList,
  parseEdgeList,
  parseMatrix,
  parseText,
  removeEdge,
  removeNode,
  sanitise,
  setDirected,
  setWeight,
  setWeighted,
  toAdjacencyList,
  toEdgeList,
  toMatrix,
  toText,
  type View,
} from '@/engine/graphSpec';
import { createGraphSnapshot, type GraphSpec } from '@/engine/reducers/graph';

/** Compares two graphs by what they mean: names and the set of edges between names. */
function meaning(spec: GraphSpec): { nodes: string[]; edges: string[]; directed: boolean } {
  const label = (id: string) => spec.nodes.find((n) => n.id === id)?.label ?? id;
  const edges = spec.edges.map((e) => {
    const pair = spec.directed ? [label(e.from), label(e.to)] : [label(e.from), label(e.to)].sort();
    return `${pair.join('>')}${spec.weighted ? `:${e.weight ?? 1}` : ''}`;
  });
  return {
    nodes: spec.nodes.map((n) => n.label ?? n.id),
    edges: edges.sort(),
    directed: spec.directed,
  };
}

const sample = (directed: boolean, weighted: boolean): GraphSpec =>
  generateGraph('connected', 7, 6, { directed, weighted });

describe('graph text views', () => {
  it('writes an adjacency list, a matrix, and an edge list of the same graph', () => {
    let spec = emptyGraph(false, true);
    spec = addNode(spec);
    spec = addNode(spec);
    spec = addNode(spec);
    spec = addEdge(spec, 'n0', 'n1', 4);
    spec = addEdge(spec, 'n1', 'n2', 2);
    expect(toAdjacencyList(spec)).toBe('A: B(4)\nB: A(4), C(2)\nC: B(2)');
    expect(toEdgeList(spec)).toBe('A B 4\nB C 2');
    expect(toMatrix(spec)).toBe(['  A B C', 'A . 4 .', 'B 4 . 2', 'C . 2 .'].join('\n'));
  });

  it('keeps direction and lists a node with no edges', () => {
    let spec = emptyGraph(true, false);
    spec = addNode(spec);
    spec = addNode(spec);
    spec = addNode(spec);
    spec = addEdge(spec, 'n0', 'n1');
    expect(toAdjacencyList(spec)).toBe('A: B\nB:\nC:');
    expect(toEdgeList(spec)).toBe('A B\nC');
    expect(toMatrix(spec)).toBe(['  A B C', 'A . 1 .', 'B . . .', 'C . . .'].join('\n'));
  });

  it('round-trips every view for generated graphs, directed or not, weighted or not', () => {
    const views: View[] = ['list', 'matrix', 'edges'];
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.boolean(),
        fc.constantFrom(...views),
        fc.integer({ min: 1, max: 40 }),
        (directed, weighted, view, seed) => {
          const spec = generateGraph('connected', seed, 6, { directed, weighted });
          const back = parseText(view, toText(view, spec), directed, weighted);
          expect('spec' in back, `parse failed: ${'error' in back ? back.error : ''}`).toBe(true);
          // The edge list has no node order of its own, so the editor restores the old one.
          if ('spec' in back) expect(meaning(keepOrder(back.spec, spec))).toEqual(meaning(spec));
        },
      ),
      { numRuns: 40 },
    );
  });

  it('produces a graph the reducer accepts', () => {
    const parsed = parseAdjacencyList('A: B(3)\nB: A(3), C(1)\nC: B(1)', false, true);
    expect('spec' in parsed).toBe(true);
    if (!('spec' in parsed)) return;
    const snapshot = createGraphSnapshot(parsed.spec);
    expect(Object.keys(snapshot.nodes)).toHaveLength(3);
    expect(Object.values(snapshot.edges).map((e) => e.weight)).toEqual([3, 1]);
  });
});

describe('parsing', () => {
  it('reads an adjacency list, and rejects what it cannot mean', () => {
    const ok = parseAdjacencyList('A: B, C\nB:\nC: A', false, false);
    expect('spec' in ok && meaning(ok.spec).edges).toEqual(['A>B', 'A>C']);
    expect(parseAdjacencyList('A B', false, false)).toEqual({
      error: 'Line "A B" needs a colon after the node name.',
    });
    expect(parseAdjacencyList('A: D', false, false)).toEqual({
      error: '"D" has no line of its own.',
    });
    expect(parseAdjacencyList('A: A', false, false)).toEqual({
      error: '"A" cannot link to itself.',
    });
    expect(parseAdjacencyList('A: B(x)\nB:', false, true)).toEqual({
      error: 'Cannot read "B(x)".',
    });
    expect(parseAdjacencyList('A: B\nA: C\nB:\nC:', false, false)).toEqual({
      error: 'Every node needs a different name.',
    });
  });

  it('reads an edge list, including a lone node and extra spacing', () => {
    const ok = parseEdgeList('  A   B  5 \n B C 2\nD', true, true);
    expect('spec' in ok).toBe(true);
    if (!('spec' in ok)) return;
    expect(meaning(ok.spec)).toEqual({
      nodes: ['A', 'B', 'C', 'D'],
      edges: ['A>B:5', 'B>C:2'],
      directed: true,
    });
    expect(parseEdgeList('A B C D', false, false)).toEqual({
      error: 'Line "A B C D" has too many parts.',
    });
    expect(parseEdgeList('A B x', false, true)).toEqual({ error: '"x" is not a number.' });
    expect(parseEdgeList('A A', false, false)).toEqual({ error: '"A" cannot link to itself.' });
  });

  it('reads a matrix, and checks its shape', () => {
    const ok = parseMatrix(['  A B C', 'A . 4 .', 'B 4 . 2', 'C . 2 .'].join('\n'), false, true);
    expect('spec' in ok && meaning(ok.spec).edges).toEqual(['A>B:4', 'B>C:2']);
    // An empty table is an empty graph: that is what `toMatrix` writes for one.
    expect(parseMatrix('', false, false)).toEqual({ spec: emptyGraph() });
    expect(parseMatrix('   \n \n', false, false)).toEqual({ spec: emptyGraph() });
    expect(parseMatrix('A B\nA . 1', false, false)).toEqual({
      error: 'Expected 2 rows after the header, found 1.',
    });
    expect(parseMatrix('A B\nB . 1\nA 1 .', false, false)).toEqual({
      error: 'Row 1 should start with "A".',
    });
    expect(parseMatrix('A B\nA . 1 1\nB 1 .', false, false)).toEqual({
      error: 'Row "A" needs 2 values, found 3.',
    });
    expect(parseMatrix('A B\nA 1 .\nB . .', false, false)).toEqual({
      error: '"A" cannot link to itself.',
    });
    expect(parseMatrix('A B\nA . x\nB . .', false, true)).toEqual({
      error: '"x" is not a number or ".".',
    });
    // Zero reads as "no edge", which is how most textbooks write an unweighted matrix.
    const zeros = parseMatrix('A B\nA 0 1\nB 1 0', false, false);
    expect('spec' in zeros && meaning(zeros.spec).edges).toEqual(['A>B']);
  });

  it('treats 0 as no edge only where there are no weights to confuse it with', () => {
    // Unweighted: 0 is the textbook way to write "no edge".
    const plain = parseMatrix('A B\nA 0 1\nB 1 0', false, false);
    expect('spec' in plain && meaning(plain.spec).edges).toEqual(['A>B']);
    // Weighted: 0 is a weight, and a weight of zero is a real edge.
    const weighted = parseMatrix('A B\nA . 0\nB 0 .', false, true);
    expect('spec' in weighted && meaning(weighted.spec).edges).toEqual(['A>B:0']);
    expect('spec' in weighted && toEdgeList(weighted.spec)).toBe('A B 0');
  });

  it('refuses a pair given two different weights, in every view', () => {
    expect(parseMatrix('A B\nA . 4\nB 7 .', false, true)).toEqual({
      error: 'B and A are given two weights, 4 and 7.',
    });
    expect(parseAdjacencyList('A: B(5)\nB: A(7)', false, true)).toEqual({
      error: 'B and A are given two weights, 5 and 7.',
    });
    expect(parseEdgeList('A B 5\nB A 7', false, true)).toEqual({
      error: 'B and A are given two weights, 5 and 7.',
    });
    // The same weight twice is just the symmetry an undirected graph has.
    const fine = parseMatrix('A B\nA . 4\nB 4 .', false, true);
    expect('spec' in fine && meaning(fine.spec).edges).toEqual(['A>B:4']);
    expect('spec' in parseAdjacencyList('A: B(4)\nB: A(4)', false, true)).toBe(true);
    // Directed keeps the two directions apart, so they may differ.
    const directed = parseAdjacencyList('A: B(5)\nB: A(7)', true, true);
    expect('spec' in directed && meaning(directed.spec).edges).toEqual(['A>B:5', 'B>A:7']);
  });

  it('reads weights the same way in every view', () => {
    // A missing weight means 1; these are attempts at a weight that no view could write.
    for (const bad of ['1e3', '0x10', '--2', 'Infinity', '1/2']) {
      expect('error' in parseEdgeList(`A B ${bad}`, false, true), bad).toBe(true);
      expect('error' in parseAdjacencyList(`A: B(${bad})\nB:`, false, true), bad).toBe(true);
      expect('error' in parseMatrix(`A B\nA . ${bad}\nB . .`, false, true), bad).toBe(true);
    }
    for (const good of ['0', '-3', '2.5']) {
      expect('spec' in parseEdgeList(`A B ${good}`, false, true), good).toBe(true);
      expect('spec' in parseAdjacencyList(`A: B(${good})\nB:`, false, true), good).toBe(true);
      expect('spec' in parseMatrix(`A B\nA . ${good}\nB . .`, false, true), good).toBe(true);
    }
  });

  it('refuses names and weights the views could not write back', () => {
    for (const text of ['My Node: B\nB:', 'A(1): B\nB:', 'A: B\nB:\nC D:']) {
      const parsed = parseAdjacencyList(text, false, false);
      expect('error' in parsed, text).toBe(true);
      if ('error' in parsed) expect(parsed.error).toMatch(/cannot be a name|Cannot read/);
    }
    expect(parseEdgeList('A B 1e999', false, true)).toEqual({ error: '"1e999" is not a number.' });
    expect(parseEdgeList('A B 2000000000', false, true)).toEqual({
      error: '"2000000000" is not a number.',
    });
    // A weight that prints plainly is fine, decimals and negatives included.
    const ok = parseEdgeList('A B -2.5', false, true);
    expect('spec' in ok && toEdgeList(ok.spec)).toBe('A B -2.5');
  });

  it('makes a graph from anywhere else safe to draw and to read back', () => {
    expect(sanitise(null)).toBeNull();
    expect(sanitise({ nodes: 5 })).toBeNull();
    expect(sanitise('nope')).toBeNull();
    const cleaned = sanitise({
      directed: false,
      weighted: true,
      nodes: [
        { id: 'n0', label: 'A' },
        { id: 'n1', label: 'has space' },
        { id: 'n1', label: 'B' },
        { label: 'no id' },
        { id: 'n2', label: 'C', pos: { x: 4, y: -1 } },
      ],
      edges: [
        { from: 'n0', to: 'n0', weight: 1 },
        { from: 'n0', to: 'n1', weight: 3 },
        { from: 'n1', to: 'n0', weight: 9 },
        { from: 'n0', to: 'nope' },
        { from: 'n1', to: 'n2', weight: Number.POSITIVE_INFINITY },
      ],
    });
    expect(cleaned).not.toBeNull();
    if (!cleaned) return;
    // The bad name is replaced, the duplicate id, the self-loop, the repeat and the dangling
    // edge are dropped, the position is clamped, and the unusable weight falls back to 1.
    expect(cleaned.nodes.map((n) => n.label)).toEqual(['A', 'B', 'C']);
    expect(cleaned.nodes[2]?.pos).toEqual({ x: 1, y: 0 });
    expect(toEdgeList(cleaned)).toBe('A B 3\nB C 1');
    // Whatever comes out can be written and read back.
    const back = parseAdjacencyList(toAdjacencyList(cleaned), false, true);
    expect('spec' in back).toBe(true);
  });

  it('reads a directed matrix as the asymmetric thing it is', () => {
    const ok = parseMatrix('A B\nA . 1\nB . .', true, false);
    expect('spec' in ok && meaning(ok.spec).edges).toEqual(['A>B']);
    const both = parseMatrix('A B\nA . 1\nB 1 .', true, false);
    expect('spec' in both && meaning(both.spec).edges).toEqual(['A>B', 'B>A']);
  });
});

describe('editing', () => {
  it('adds nodes with the next free name, and removes their edges with them', () => {
    let spec = emptyGraph();
    spec = addNode(spec, { x: 0.2, y: 0.3 });
    spec = addNode(spec);
    expect(spec.nodes.map((n) => n.label)).toEqual(['A', 'B']);
    expect(spec.nodes[0]?.pos).toEqual({ x: 0.2, y: 0.3 });
    spec = addEdge(spec, 'n0', 'n1');
    spec = removeNode(spec, 'n0');
    expect(spec.nodes.map((n) => n.label)).toEqual(['B']);
    expect(spec.edges).toEqual([]);
    // The freed name comes back for the next node.
    expect(nextLabel(spec)).toBe('A');
  });

  it('refuses self-loops and duplicates, in both directions when undirected', () => {
    let spec = addNode(addNode(emptyGraph()));
    spec = addEdge(spec, 'n0', 'n0');
    expect(spec.edges).toEqual([]);
    spec = addEdge(spec, 'n0', 'n1');
    spec = addEdge(spec, 'n1', 'n0');
    expect(spec.edges).toHaveLength(1);
    expect(hasEdge(spec, 'n1', 'n0')).toBe(true);
    // Directed keeps both ways.
    const directed = addEdge(setDirected(spec, true), 'n1', 'n0');
    expect(directed.edges).toHaveLength(2);
  });

  it('merges antiparallel edges when direction is turned off', () => {
    let spec = addNode(addNode(emptyGraph(true, true)));
    spec = addEdge(spec, 'n0', 'n1', 3);
    spec = addEdge(spec, 'n1', 'n0', 8);
    expect(spec.edges).toHaveLength(2);
    const undirected = setDirected(spec, false);
    expect(undirected.edges).toEqual([{ from: 'n0', to: 'n1', weight: 3 }]);
    expect(setDirected(undirected, false)).toBe(undirected);
  });

  it('gives every edge a weight when weights are turned on, and drops them again', () => {
    let spec = addNode(addNode(emptyGraph()));
    spec = addEdge(spec, 'n0', 'n1');
    expect(spec.edges[0]).toEqual({ from: 'n0', to: 'n1' });
    const weighted = setWeighted(spec, true);
    expect(weighted.edges[0]).toEqual({ from: 'n0', to: 'n1', weight: 1 });
    const heavier = setWeight(weighted, 0, 9);
    expect(toEdgeList(heavier)).toBe('A B 9');
    expect(setWeighted(heavier, false).edges[0]).toEqual({ from: 'n0', to: 'n1' });
    expect(removeEdge(heavier, 0).edges).toEqual([]);
  });

  it('clamps a dragged node to the canvas and keeps positions across a text edit', () => {
    let spec = addNode(addNode(emptyGraph()));
    spec = moveNode(spec, 'n0', { x: 1.4, y: -0.2 });
    expect(spec.nodes[0]?.pos).toEqual({ x: 1, y: 0 });
    const edited = parseAdjacencyList('A: B\nB: A', false, false);
    expect('spec' in edited).toBe(true);
    if (!('spec' in edited)) return;
    const kept = keepPositions(edited.spec, spec);
    expect(kept.nodes[0]?.pos).toEqual({ x: 1, y: 0 });
    expect(kept.edges).toHaveLength(1);
  });

  it('names nodes past Z once the alphabet runs out', () => {
    let spec = emptyGraph();
    for (let i = 0; i < 27; i++) spec = addNode(spec);
    expect(spec.nodes.at(-1)?.label).toBe('N26');
    expect(nextLabel(spec)).toBe('N27');
  });

  it('round-trips a hand-built weighted directed graph through every view', () => {
    const spec = sample(true, true);
    for (const view of ['list', 'matrix', 'edges'] as View[]) {
      const back = parseText(view, toText(view, spec), true, true);
      expect('spec' in back).toBe(true);
      if ('spec' in back) expect(meaning(keepOrder(back.spec, spec))).toEqual(meaning(spec));
    }
  });

  it('keeps the node order of the two views that have one, and restores it for the third', () => {
    const spec = sample(false, false);
    const names = spec.nodes.map((n) => n.label);
    for (const view of ['list', 'matrix'] as View[]) {
      const back = parseText(view, toText(view, spec), false, false);
      expect('spec' in back && back.spec.nodes.map((n) => n.label), view).toEqual(names);
    }
    const edges = parseEdgeList(toEdgeList(spec), false, false);
    expect('spec' in edges).toBe(true);
    if (!('spec' in edges)) return;
    expect(keepOrder(edges.spec, spec).nodes.map((n) => n.label)).toEqual(names);
    // A name that was not there before goes to the end.
    const withNew = parseEdgeList(`${toEdgeList(spec)}\nZ`, false, false);
    expect('spec' in withNew).toBe(true);
    if (!('spec' in withNew)) return;
    expect(keepOrder(withNew.spec, spec).nodes.map((n) => n.label)).toEqual([...names, 'Z']);
  });
});
