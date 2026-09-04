import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { describeSnapshot } from '@/engine/describe';
import { createArraySnapshot } from '@/engine/reducers/array';
import { applyArrayEvent } from '@/engine/reducers/array';
import type { Trace } from '@/engine/trace';

describe('describeSnapshot', () => {
  it('reads an array with its pointers, sorted tail, and auxiliary buffer', () => {
    let s = createArraySnapshot([5, 3, 9]);
    expect(describeSnapshot('array', s)).toBe('Array of 3 values: 5, 3, 9.');
    s = applyArrayEvent(s, { type: 'pointer', name: 'i', index: 1 });
    s = applyArrayEvent(s, { type: 'markSorted', indices: [2] });
    s = applyArrayEvent(s, { type: 'range', name: 'unsorted', from: 0, to: 1 });
    s = applyArrayEvent(s, { type: 'aux', values: [3, 5] });
    expect(describeSnapshot('array', s)).toBe(
      'Array of 3 values: 5, 3, 9. 1 of them in final position. unsorted covers indices 0 to 1. ' +
        'Pointers: i at index 1. Auxiliary array: 3, 5.',
    );
  });

  it('counts large arrays instead of listing every value', () => {
    const values = Array.from({ length: 40 }, (_, i) => i + 1);
    expect(describeSnapshot('array', createArraySnapshot(values))).toContain('and 16 more');
  });

  it('reads a string as text with the pattern window', () => {
    let s = createArraySnapshot(
      Array.from('abcab', (c) => c.codePointAt(0) ?? 0),
      { mode: 'chars' },
    );
    s = applyArrayEvent(s, { type: 'window', values: [97, 98], offset: 3 });
    expect(describeSnapshot('array', s)).toBe(
      'Text of 5 characters: "abcab". Pattern "ab" aligned at index 3.',
    );
  });

  it('handles the empty structure of every kind', () => {
    expect(describeSnapshot('array', createArraySnapshot([]))).toBe('Empty array.');
    expect(
      describeSnapshot('tree', {
        root: null,
        nodes: {},
        pointers: {},
        visited: [],
        highlights: [],
        edgeHighlights: [],
        showNullSlots: false,
        auxiliary: {},
      }),
    ).toBe('Empty tree.');
    expect(
      describeSnapshot('composite', {
        direction: 'row',
        weights: [],
        panels: [],
        auxiliary: {},
      }),
    ).toBe('No panels.');
  });

  it('describes the initial and final snapshot of every algorithm without throwing', () => {
    for (const algorithm of registry.all) {
      const trace: Trace = algorithm.run(algorithm.generateInput(3));
      const last = trace.snapshots.at(-1) ?? trace.initial;
      for (const snapshot of [trace.initial, last]) {
        const text = describeSnapshot(trace.structure, snapshot);
        expect(text.length, algorithm.id).toBeGreaterThan(0);
        expect(text.endsWith('.'), `${algorithm.id}: ${text}`).toBe(true);
        expect(text, algorithm.id).not.toContain('undefined');
        expect(text, algorithm.id).not.toContain('NaN');
      }
    }
  });

  /**
   * "A pair did not match after 1 comparisons" is the shape of the bug: a count interpolated
   * into a noun written plural because the common case is plural. It reads as a typo, and it
   * lands on exactly the frames a reader stops at, since counts are smallest at the ends of a
   * run. `plural` in describe.ts exists to avoid it; this checks nobody hand-rolled it wrongly.
   *
   * The nouns are listed rather than matched by shape because the values being traced are
   * numbers too, so "1 is the new minimum" and "1 belongs at index 0" are everywhere and a
   * general "1 <word>s" pattern is almost all false positives. The same collision happens with
   * identifiers: "list 1 moves on" is a verb, not a count, and the page was reworded rather than
   * the noun dropped. Add a noun here when a page starts counting something new.
   */
  it('never narrates a count of one with a plural noun', () => {
    const nouns = [
      'buckets',
      'cells',
      'characters',
      'comparisons',
      'copies',
      'digits',
      'duplicates',
      'edges',
      'elements',
      'items',
      'levels',
      'moves',
      'nodes',
      'passes',
      'probes',
      'reads',
      'rounds',
      'rows',
      'shifts',
      'steps',
      'swaps',
      'switches',
      'values',
      'ways',
      'writes',
    ];
    const singularPlural = new RegExp(`\\b1 (${nouns.join('|')})\\b`);
    for (const algorithm of registry.all) {
      for (const seed of [1, 2, 3, 4, 5]) {
        const trace: Trace = algorithm.run(algorithm.generateInput(seed));
        for (const event of trace.events) {
          const message: string | undefined = event.message;
          if (message === undefined) continue;
          expect(singularPlural.test(message), `${algorithm.id} seed ${seed}: ${message}`).toBe(
            false,
          );
        }
      }
    }
  });

  it('counts only the nodes that hang off the root, and never reports an empty list with nodes', () => {
    const nodes = {
      a: { id: 'a', value: 1, left: 'b', right: null, meta: {} },
      b: { id: 'b', value: 2, left: null, right: null, meta: {} },
      // Detached: the renderer draws it in a row of its own, so the label counts it separately.
      z: { id: 'z', value: 9, left: null, right: null, meta: {} },
    };
    expect(
      describeSnapshot('tree', {
        root: 'a',
        nodes,
        pointers: {},
        visited: [],
        highlights: [],
        edgeHighlights: [],
        showNullSlots: false,
        auxiliary: {},
      }),
    ).toBe('Binary tree of 2 nodes, root 1, height 2: 2, 1. 1 node not linked in yet: 9.');
    // A node created before it is linked to the tree is drawn on its own.
    expect(
      describeSnapshot('tree', {
        root: null,
        nodes: { t0: { id: 't0', value: 84, left: null, right: null, meta: {} } },
        pointers: {},
        visited: [],
        highlights: [],
        edgeHighlights: [],
        showNullSlots: false,
        auxiliary: {},
      }),
    ).toBe('No tree yet. 1 node not linked in yet: 84.');
    // A list whose root pointer has been cleared mid-operation still has nodes on screen.
    expect(
      describeSnapshot('linked', {
        mode: 'list',
        doubly: false,
        circular: false,
        nodes: { n1: { id: 'n1', value: 7 } },
        next: { n1: null },
        pointers: {},
        layout: null,
        visited: [],
        highlights: [],
        edgeHighlights: [],
        auxiliary: {},
      }),
    ).toBe('Linked list of 1 node (singly linked): 7.');
  });

  it('reports the marked parts, so the text changes as a graph algorithm makes progress', () => {
    const kruskal = registry.byId('kruskal');
    if (!kruskal) throw new Error('missing kruskal');
    const trace = kruskal.run(kruskal.generateInput(4));
    const early = describeSnapshot(trace.structure, trace.initial);
    const end = describeSnapshot(trace.structure, trace.snapshots.at(-1) ?? trace.initial);
    expect(early).not.toContain('marked');
    expect(end).toMatch(/\d+ edges marked\./);
    expect(end).not.toBe(early);
  });

  it('says something different at the end of a run that changed the structure', () => {
    const drawn = (snapshot: object) => JSON.stringify({ ...snapshot, auxiliary: null });
    const same: string[] = [];
    for (const algorithm of registry.all) {
      const trace = algorithm.run(algorithm.generateInput(3));
      const last = trace.snapshots.at(-1) ?? trace.initial;
      if (drawn(last) === drawn(trace.initial)) continue;
      if (
        describeSnapshot(trace.structure, last) === describeSnapshot(trace.structure, trace.initial)
      ) {
        same.push(algorithm.id);
      }
    }
    expect(same).toEqual([]);
  });

  it('changes whenever the drawn structure changes', () => {
    // The auxiliary panel is rendered as text next to the canvas, so the label only has to
    // track the structure itself; everything else about a run has to move the text.
    const withoutAux = (snapshot: object) => JSON.stringify({ ...snapshot, auxiliary: null });
    const stuck: string[] = [];
    for (const algorithm of registry.all) {
      const trace = algorithm.run(algorithm.generateInput(3));
      const drawn = new Set([withoutAux(trace.initial), ...trace.snapshots.map(withoutAux)]);
      const said = new Set([
        describeSnapshot(trace.structure, trace.initial),
        ...trace.snapshots.map((s) => describeSnapshot(trace.structure, s)),
      ]);
      if (drawn.size > 1 && said.size < 2) stuck.push(`${algorithm.id} (${said.size})`);
    }
    expect(stuck).toEqual([]);
  });

  it('describes a linked list, a tree, a graph, a grid, and a hash table from real traces', () => {
    const run = (id: string) => {
      const algorithm = registry.byId(id);
      if (!algorithm) throw new Error(`missing ${id}`);
      const trace = algorithm.run(algorithm.generateInput(5));
      return describeSnapshot(trace.structure, trace.snapshots.at(-1) ?? trace.initial);
    };
    expect(run('linked-list-traverse')).toMatch(/^Linked list of \d+ nodes \(singly linked\): /);
    expect(run('stack-operations')).toMatch(/^Stack (of \d+ nodes|is empty)/);
    // A search tree in order is its values sorted, which is the useful thing to hear.
    expect(run('bst-insert')).toMatch(/^Binary tree of \d+ nodes, root \d+, height \d+: [\d, ]+\./);
    expect(run('bfs')).toMatch(/^Undirected graph with \d+ nodes and \d+ edges\. \d+ visited\./);
    expect(run('hash-double-hashing')).toMatch(/\d+ tombstones?\./);
    expect(run('edit-distance')).toMatch(
      /^Table of \d+ rows and \d+ columns, \d+ of \d+ cells filled: [-\d, ]+/,
    );
    expect(run('hash-chaining')).toMatch(
      /^Chained hash table with \d+ slots holding \d+ keys, load factor \d+%\. Contents: slot \d+: \d+.*Longest chain: \d+\./,
    );
    expect(run('hash-linear-probing')).toMatch(/Open addressing hash table .* \d+ tombstones\./);
    expect(run('heap-sort')).toMatch(/^Array\b.*Tree\b/s);
  });
});
