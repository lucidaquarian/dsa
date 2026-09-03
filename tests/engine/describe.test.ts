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
    s = applyArrayEvent(s, { type: 'aux', values: [3, 5] });
    expect(describeSnapshot('array', s)).toBe(
      'Array of 3 values: 5, 3, 9. 1 of them in final position. Pointers: i at index 1. Auxiliary array: 3, 5.',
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

  it('describes a linked list, a tree, a graph, a grid, and a hash table from real traces', () => {
    const run = (id: string) => {
      const algorithm = registry.byId(id);
      if (!algorithm) throw new Error(`missing ${id}`);
      const trace = algorithm.run(algorithm.generateInput(5));
      return describeSnapshot(trace.structure, trace.snapshots.at(-1) ?? trace.initial);
    };
    expect(run('linked-list-traverse')).toMatch(/^Linked list of \d+ nodes \(singly linked\): /);
    expect(run('stack-operations')).toMatch(/^Stack (of \d+ nodes|is empty)/);
    expect(run('bst-insert')).toMatch(/^Binary tree of \d+ nodes, root \d+, height \d+\./);
    expect(run('bfs')).toMatch(/^Undirected graph with \d+ nodes and \d+ edges\. \d+ visited\./);
    expect(run('edit-distance')).toMatch(/^Table of \d+ rows and \d+ columns, \d+ of \d+ cells/);
    expect(run('hash-chaining')).toMatch(
      /^Chained hash table with \d+ slots holding \d+ keys, load factor \d+%\. Longest chain: \d+\./,
    );
    expect(run('hash-linear-probing')).toMatch(/Open addressing hash table .* \d+ tombstones\./);
    expect(run('heap-sort')).toMatch(/^Array\b.*Tree\b/s);
  });
});
